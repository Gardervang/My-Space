// ASP-7: international summits. When an international situation (situations.js) grows tense and
// draws in several courts, the most weighty court not under accusation convenes a congress in its
// capital. Up to three resolutions are put to the parties: the remedy itself, international
// inspections, and a defensive coalition. Each court votes from its stance and interests (the
// player votes in Diplomacy). After three months the congress closes; a resolution carried by a
// majority of the votes cast takes effect through the situation's own machinery: the subject is
// called on to comply (and answers as it would a demand, though a large majority weighs on it),
// inspectors are asked for, the coalition is formed without its usual price.
//
// After three congresses the courts keep a standing World Congress: it convenes sooner (tension 40)
// and every situation can be brought before it.
import { log, dateOf } from './sim.js';
import { realmPower } from './war.js';
import { KINDS, openSituations, demandersOf, answerDemand, answerInspection, aiConsents, balance } from './situations.js';
import { interestsOf } from './order.js';

export const SUMMIT = {
  tension: 60,          // a situation this tense calls for a congress...
  congressTension: 40,  // ...or this tense, once a World Congress stands
  parties: 3,           // ...with at least this many courts drawn in (the subject included)
  days: 90,             // the congress sits for three months
  every: 5 * 365,       // a situation comes before a congress at most once in five years
  worldAfter: 3,        // congresses before a standing World Congress
  ease: 10,             // convening eases the tension
  majority: 2 / 3,      // a resolution carried this strongly weighs on the subject's answer
};

export const RESOLUTIONS = {
  remedy:  { label: (state, s) => `Call on ${state.civs[s.subject].short} to ${KINDS[s.kind].remedyText}`, kinds: null },
  inspect: { label: (state, s) => `Permit international inspections of ${state.civs[s.subject].short}`, kinds: ['dead', 'ambition'] },
  coalition: { label: (state, s) => `Establish a defensive coalition against ${state.civs[s.subject].short}`, kinds: ['dead', 'ambition'] },
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const openSummits = (state) => (state.summits || []).filter(m => !m.closed);
export const summitOf = (state, id) => (state.summits || []).find(m => m.id === id) || null;
const sitOf = (state, m) => (state.situations || []).find(s => s.id === m.sit);
const sideOf = (s, id) => (id === s.subject ? 'subject' : ['demands', 'contain'].includes(s.parties[id]?.stance) ? 'against' : ['supports', 'profits', 'guarantees', 'claims'].includes(s.parties[id]?.stance) ? 'with' : 'neutral');

// ------------------------------------------------------------------ convening
export function monthlySummits(state, hooks = {}) {
  state.summits ||= [];
  for (const m of openSummits(state)) if (state.day >= m.closes) closeSummit(state, m, hooks);
  if (dateOf(state.day).month % 3 !== 2) return;
  const threshold = state.congress ? SUMMIT.congressTension : SUMMIT.tension;
  for (const s of openSituations(state)) {
    if (s.tension < threshold || Object.keys(s.parties).length < SUMMIT.parties) continue;
    if (s.demand || openSummits(state).some(m => m.sit === s.id)) continue;
    if (s.lastSummit != null && state.day - s.lastSummit < SUMMIT.every) continue;
    convene(state, s, hooks);
  }
}
export function convene(state, s, hooks = {}) {
  const ids = Object.keys(s.parties).map(Number);
  const hosts = ids.filter(id => id !== s.subject && !state.civs[id].fallen);
  if (!hosts.length) return null;
  const host = hosts.sort((a, b) => weight(state, b) - weight(state, a) || a - b)[0];
  const seat = state.provinces[state.civs[host].capital]?.name || state.civs[host].short;
  state.congress && (state.congress.sessions += 1);
  const m = {
    id: state.nextId++, sit: s.id, host, seat, opened: state.day, closes: state.day + SUMMIT.days, closed: null,
    title: state.congress ? `Session ${state.congress.sessions} of the World Congress at ${seat}` : `The Congress of ${seat}`,
    parties: ids, resolutions: Object.keys(RESOLUTIONS).filter(k => !RESOLUTIONS[k].kinds || RESOLUTIONS[k].kinds.includes(s.kind)).map(k => ({ k, text: RESOLUTIONS[k].label(state, s), votes: {} })),
    tension: Math.round(s.tension),
  };
  // the AI courts vote as they sit down; players vote in Diplomacy before it closes
  for (const r of m.resolutions) for (const id of ids) if (state.civs[id].ai) r.votes[id] = aiVote(state, s, state.civs[id], r.k, hooks);
  state.summits.push(m);
  if (state.summits.length > 30) state.summits = state.summits.filter(x => !x.closed || state.day - x.closed < 10 * 365);
  s.lastSummit = state.day;
  s.tension = clamp(s.tension - SUMMIT.ease, 0, 100);
  (s.log ||= []).push({ day: state.day, text: `${m.title} is convened by ${state.civs[host].short}.` });
  for (const id of ids) log(state, id, `${m.title} is convened over ${s.title}: ${ids.length} courts, ${m.resolutions.length} resolutions before them.`, true);
  return m;
}
function weight(state, id) { return realmPower(state, state.civs[id]) * (1 + (state.influence?.reach?.[id] || 0) / 300); }

// how an AI court votes: from where it stands in the situation and what it wants of the subject
export function aiVote(state, s, civ, k, hooks = {}) {
  const sd = sideOf(s, civ.id);
  const x = state.civs[s.subject];
  const op = hooks.opinion ? hooks.opinion(state, civ, x) : 0;
  const w = interestsOf(civ).filter(i => i.civ === s.subject).reduce((t, i) => Math.max(t, i.w), 0);
  const innocent = KINDS[s.kind].innocent(state, s);
  if (sd === 'subject') return k === 'inspect' && innocent ? 'yes' : 'no';
  if (sd === 'against') return k === 'coalition' && w < 40 && s.tension < 80 ? 'abstain' : 'yes';
  if (sd === 'with') return k === 'inspect' && s.parties[civ.id]?.stance === 'profits' ? 'yes' : 'no';
  // neutral courts: inspections are cheap; the remedy if they think ill of the subject; no coalitions
  if (k === 'inspect') return 'yes';
  if (k === 'remedy') return op < 10 ? 'yes' : 'abstain';
  return 'no';
}
export function whyNotVote(state, civ, m, k) {
  if (!m || m.closed) return 'The congress has closed';
  if (!m.parties.includes(civ.id)) return 'You do not sit in this congress';
  if (!m.resolutions.some(r => r.k === k)) return 'No such resolution';
  return null;
}
export function castVote(state, civ, m, k, v) { m.resolutions.find(r => r.k === k).votes[civ.id] = ['yes', 'no'].includes(v) ? v : 'abstain'; }
export function tally(r) {
  const t = { yes: 0, no: 0, abstain: 0 };
  for (const v of Object.values(r.votes)) t[v] = (t[v] || 0) + 1;
  return t;
}
export const carried = (r) => { const t = tally(r); return t.yes > t.no && t.yes >= 2; };

// ------------------------------------------------------------------ closing
function closeSummit(state, m, hooks) {
  m.closed = state.day;
  const s = sitOf(state, m);
  const results = m.resolutions.map(r => ({ r, ok: carried(r), t: tally(r) }));
  for (const { r, ok, t } of results) r.result = ok ? 'carried' : 'rejected', r.tally = t;
  for (const id of m.parties) log(state, id, `${m.title} closes: ${results.map(({ r, t }) => `“${r.text}” ${r.result} (${t.yes}–${t.no}${t.abstain ? `, ${t.abstain} abstaining` : ''})`).join('; ')}.`, true);
  if (s && !s.ended) {
    s.log.push({ day: state.day, text: `${m.title} closes: ${results.filter(x => x.ok).map(x => x.r.k).join(', ') || 'nothing'} carried.` });
    const x = state.civs[s.subject];
    for (const { r, ok, t } of results) {
      if (!ok || s.ended) continue;
      const strong = t.yes / Math.max(1, m.parties.length) >= SUMMIT.majority;
      if (r.k === 'remedy') {
        if (!x.ai) { s.demand = { by: m.host, day: state.day, until: state.day + 180, summit: m.id }; state.offers.push({ id: state.nextId++, kind: 'situation', sit: s.id, from: m.host, to: x.id, expires: s.demand.until }); }
        else { const yes = aiConsents(state, s, 'demand') || (strong && KINDS[s.kind].cost(state, s) < 3 && balance(state, s).against >= balance(state, s).subject); s.demand = { by: m.host, day: state.day, until: state.day + 180 }; answerDemand(state, s, yes, yes ? `by resolution of ${m.title}` : `it defies ${m.title}`); }
      } else if (r.k === 'inspect') {
        if (!x.ai) state.offers.push({ id: state.nextId++, kind: 'inspection', sit: s.id, from: m.host, to: x.id, expires: state.day + 180 });
        else answerInspection(state, s, m.host, aiConsents(state, s, 'inspect') || strong);
      } else if (r.k === 'coalition') {
        const join = Object.entries(r.votes).filter(([id, v]) => v === 'yes' && sideOf(s, Number(id)) === 'against').map(([id]) => Number(id));
        for (const id of join) if (!(s.coalition ||= []).includes(id)) s.coalition.push(id);
        if (join.length) s.log.push({ day: state.day, text: `By resolution of ${m.title}, ${join.map(id => state.civs[id].short).join(', ')} form a coalition against ${x.short}.` });
      }
    }
  }
  // a standing World Congress after enough congresses
  const held = state.summits.filter(q => q.closed).length;
  if (!state.congress && held >= SUMMIT.worldAfter) {
    state.congress = { founded: state.day, seat: m.seat, sessions: 0 };
    for (const c of state.civs) if (!c.fallen) log(state, c.id, `The courts agree to meet again and again: a standing World Congress is founded at ${m.seat}. Disputes will come before it sooner.`, true);
  }
  void hooks; void demandersOf;
}
