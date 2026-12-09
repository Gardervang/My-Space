// ORD-01, second slice: international situations. A development that touches several courts'
// interests becomes a dispute with a subject, involved powers each taking a stance from its own
// interests and beliefs, initiatives that cost real Authority and gold, a tension that rises and
// falls, and an outcome. War is one way it can end, not the purpose: most end in an accord, an
// inspection that settles the question, or by fading when the cause is gone.
//
//   dead      The Question of the Raised Dead in X: courts believe X raises the dead, and some
//             court's faith or security is threatened by it. Remedy: X forbids it, under inspection.
//   water     The Waters of a basin: in a drought, a court downstream goes short while a court
//             upstream waters its fields. Remedy: the upstream court leaves water in the river.
//   refugees  The Exodus from X: X's refugees crowd a foreign court's towns. Remedy: X pays its
//             hosts for their keep.
//   ambition  The Dispute of X's Grand Ambition: courts that know of its works fear the end of
//             the age. Remedy: X admits inspectors and shares its research on the works.
//
// Courts decide on what they believe, not on what is true: a court suspected of raising the dead
// that does not can clear its name by admitting inspectors, and one that does is unlikely to.
import { log, post, dateOf } from './sim.js';
import { permits } from './paths.js';
import { atWar, realmPower, bordering, hasTreaty, whyNotDeclare, warObjectives } from './war.js';
import { basins } from './water.js';
import { knownAmbitions, activeAmbitions } from './ambition.js';
import { threatOf } from './victories.js';
import { ORDER, beliefOf, interestsOf, truth, renewBeliefs } from './order.js';
import { makeAccord } from './accords.js';
import { WAR } from './data.js';
import { FOREIGN } from './migration.js';
import { patronOf, topKind, KINDS6 } from './influence.js';

export const SIT = {
  demand: { authority: 10 },
  coalition: { authority: 20, minTension: 40 },
  guarantee: { authority: 10 },
  investigate: { gold: 40 },
  answerDays: 180,
  demandEvery: 2 * 365,
  warTension: 100,
  fadeMonths: 12,
  refugeePay: 25,     // gold per thousand refugees sheltered
  memoryDays: 5 * 365,
  opinion: { against: -10, with: 10, guaranteed: 15, refused: -15, coalition: 10 },
};

export const STANCES = {
  claims:      { label: 'Claims its right', side: 'subject' },
  supports:    { label: 'Supports', side: 'subject' },
  profits:     { label: 'Profits from it', side: 'subject' },
  guarantees:  { label: 'Guarantees its sovereignty', side: 'subject' },
  demands:     { label: 'Demands a remedy', side: 'against' },
  contain:     { label: 'Seeks to contain it', side: 'against' },
  investigate: { label: 'Proposes joint investigation', side: 'neutral' },
  access:      { label: 'Requests access', side: 'neutral' },
  neutral:     { label: 'Neutral', side: 'neutral' },
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const alive = (state) => state.civs.filter(c => !c.fallen);
const contactOf = (state, a, b) => a.knowledge[b.capital] > 0 || bordering(state, a.id, b.id) || state.treaties.some(t => (t.a === a.id && t.b === b.id) || (t.b === a.id && t.a === b.id));
const interestOn = (civ, otherId, kinds, cap = null) => interestsOf(civ).find(i => i.civ === otherId && kinds.includes(i.kind) && (!cap || !i.cap || i.cap === cap || (cap === 'dead' && i.cap === 'necromancy')));
const MERCHANTS = ['merchant_republic', 'cartel'];
const AMB_NAME = { empire: 'Eternal Empire', mortality: 'End of Mortality', restoration: 'Great Restoration' };

// ------------------------------------------------------------------ the kinds of situation
export const KINDS = {
  dead: {
    label: 'The raised dead',
    title: (state, s) => `The Question of the Raised Dead in ${state.civs[s.subject].short}`,
    detect(state) {
      const out = [];
      for (const x of alive(state)) {
        const believers = alive(state).filter(o => o !== x && (beliefOf(o, x.id, 'dead')?.c || 0) >= ORDER.believe);
        const alarmed = believers.filter(o => interestOn(o, x.id, ['religious', 'security'], 'dead')?.w >= ORDER.react);
        if (believers.length >= 2 && alarmed.length) out.push({ key: `dead:${x.id}`, subject: x.id });
      }
      return out;
    },
    persists: (state, s) => alive(state).some(o => o.id !== s.subject && (beliefOf(o, s.subject, 'dead')?.c || 0) >= ORDER.suspect),
    stance(state, s, civ) {
      const x = state.civs[s.subject];
      if (civ.id === x.id) return ['claims', 'claims the right to rule its own dead'];
      if ((civ.path || '') === 'deathly' || permits(civ)) return ['supports', 'keeps the dead itself'];
      const rel = interestOn(civ, x.id, ['religious'], 'dead');
      if (rel && rel.w >= ORDER.react) return ['demands', rel.why];
      const sec = interestOn(civ, x.id, ['security'], 'dead');
      if (sec && sec.w >= ORDER.react) return ['contain', sec.why];
      if (MERCHANTS.includes(civ.authorityType) && state.treaties.some(t => t.kind === 'trade' && t.a === civ.id && t.b === x.id)) return ['profits', `sells to ${x.short}'s institutions`];
      const b = beliefOf(civ, x.id, 'dead');
      if (b && b.c >= ORDER.suspect && contactOf(state, civ, x)) return ['neutral', 'has heard of it'];
      return null;
    },
    remedy: (state, s) => [{ type: 'forbid', by: s.subject, what: 'dead' }, { type: 'inspections', by: s.subject, to: demandersOf(state, s) }],
    remedyText: 'forbid the raising of the dead, and admit inspectors',
    // what the subject would lose by complying (for the AI's answer)
    cost: (state, s) => { const x = state.civs[s.subject]; return !permits(x) ? 0 : (x.path === 'deathly' ? 3 : 1.5); },
    innocent: (state, s) => !truth(state, state.civs[s.subject], 'dead'),
  },
  water: {
    label: 'Shared water',
    title: (state, s) => `The Waters of ${s.basinName}`,
    detect(state) {
      const out = [];
      const b = basins(state);
      for (const r of Object.keys(state.droughts || {}).map(Number)) {
        const d = state.droughts[r];
        if (!d || d.until <= state.day) continue;
        const members = b.members[r] || [];
        // a short town downstream, and another court's watered fields upstream of it
        for (const i of members) {
          const t = state.provinces[i];
          if (!t.settlement || t.owner == null || !t.water || (t.water.fH >= 0.95 && t.water.fI >= 0.6)) continue;
          const up = members.filter(j => { let k = j; while (k >= 0 && k !== i) k = b.down[k]; return k === i && j !== i; })
            .map(j => state.provinces[j]).filter(p => p.owner != null && p.owner !== t.owner && p.settlement && (p.water?.I || 0) + (p.water?.W || 0) > 0);
          if (!up.length) continue;
          const by = {};
          for (const p of up) by[p.owner] = (by[p.owner] || 0) + (p.water.I || 0) + (p.water.W || 0);
          const U = Number(Object.entries(by).sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0]);
          out.push({ key: `water:${r}:${U}`, subject: U, data: { basin: r, down: t.owner, town: t.id }, basinName: b.names[r] });
          break;
        }
      }
      return out;
    },
    persists: (state, s) => !!state.droughts?.[s.data.basin] && state.droughts[s.data.basin].until > state.day,
    stance(state, s, civ) {
      if (civ.id === s.subject) return ['claims', 'waters its fields from the river first'];
      if (civ.id === s.data.down) return ['demands', `its towns downstream at ${state.provinces[s.data.town].name} go thirsty`];
      const b = basins(state);
      if ((b.members[s.data.basin] || []).some(i => state.provinces[i].owner === civ.id && state.provinces[i].settlement)) return ['neutral', 'has towns in the basin'];
      return null;
    },
    remedy: (state, s) => [{ type: 'water_share', by: s.subject, to: s.data.down, basin: s.data.basin }],
    remedyText: "leave 30% of its fields' and workshops' draw in the river while the drought lasts", // ACCORD.waterShare
    cost: () => 0.6,
    innocent: () => false,
  },
  refugees: {
    label: 'Refugees',
    title: (state, s) => `The Exodus from ${state.civs[s.subject].short}`,
    detect(state) {
      const out = [];
      for (const x of alive(state)) {
        // refugees sheltered abroad within the last half year
        const hosts = Object.entries(x.refugeeMemory || {}).filter(([, m]) => m.kind === 'sheltered' && m.n >= 500 && m.until - state.day > FOREIGN.memoryDays - 180);
        if (hosts.length) out.push({ key: `refugees:${x.id}`, subject: x.id, data: { hosts: Object.fromEntries(hosts.map(([id, m]) => [id, m.n])) } });
      }
      return out;
    },
    persists: (state, s) => Object.entries(state.civs[s.subject].refugeeMemory || {}).some(([, m]) => m.kind === 'sheltered' && m.until - state.day > FOREIGN.memoryDays - 365),
    stance(state, s, civ) {
      const x = state.civs[s.subject];
      if (civ.id === x.id) return ['claims', 'its people had nowhere else to go'];
      const n = x.refugeeMemory?.[civ.id];
      if (n && n.kind === 'sheltered') return ['demands', `shelters ${n.n.toLocaleString('en')} of its refugees`];
      if (n && n.kind === 'refused') return ['neutral', 'turned its refugees away'];
      if (atWar(state, civ.id, x.id)) return ['contain', 'is at war with it'];
      return null;
    },
    remedy(state, s) {
      const x = state.civs[s.subject];
      return Object.entries(x.refugeeMemory || {}).filter(([id, m]) => m.kind === 'sheltered' && s.parties[id])
        .map(([id, m]) => ({ type: 'payment', by: x.id, to: Number(id), gold: Math.max(10, Math.round(m.n / 1000 * SIT.refugeePay)), once: true }));
    },
    remedyText: `pay its hosts ${SIT.refugeePay} gold for every thousand refugees they shelter`,
    cost: () => 0.5,
    innocent: () => false,
  },
  ambition: {
    label: 'A Grand Ambition',
    title: (state, s) => `The Dispute of ${state.civs[s.subject].short}'s ${AMB_NAME[s.data.amb] || 'Ambition'}`,
    detect(state) {
      const out = [];
      for (const a of activeAmbitions(state)) {
        const knowers = (a.known || []).filter(id => id !== a.civ && !state.civs[id].fallen);
        if (knowers.length >= 2 && (a.anchors.some(x => x.done) || threatOf(a) >= 0.2)) out.push({ key: `ambition:${a.civ}`, subject: a.civ, data: { amb: a.kind || 'restoration' } });
      }
      return out;
    },
    persists: (state, s) => activeAmbitions(state).some(a => a.civ === s.subject),
    stance(state, s, civ) {
      const x = state.civs[s.subject];
      if (civ.id === x.id) return ['claims', 'claims the right to its works'];
      const a = activeAmbitions(state).find(y => y.civ === x.id);
      if (!a || !a.known.includes(civ.id)) return null;
      if (hasTreaty(state, 'alliance', civ.id, x.id)) return ['supports', `is allied to ${x.short}`];
      const ex = interestOn(civ, x.id, ['existential']);
      if (ex && ex.w >= 50) return ['demands', ex.why];
      if (civ.institutions?.mage_academy || interestOn(civ, x.id, ['scientific'])) return ['investigate', 'its scholars would study the works'];
      if (MERCHANTS.includes(civ.authorityType)) return ['access', 'would share in what the works bring'];
      return ['neutral', 'knows of the works'];
    },
    remedy: (state, s) => [{ type: 'inspections', by: s.subject, to: Object.keys(s.parties).map(Number).filter(id => id !== s.subject && ['demands', 'investigate', 'contain'].includes(s.parties[id].stance)) },
      ...Object.keys(s.parties).map(Number).filter(id => s.parties[id].stance === 'investigate').slice(0, 1).map(() => ({ type: 'research' }))],
    remedyText: 'admit inspectors to its works, and study them jointly',
    cost: () => 0.8,
    innocent: () => false,
  },
};
export const KIND_ORDER = Object.keys(KINDS);

export const situationsOf = (state, civId) => (state.situations || []).filter(s => !s.ended && s.parties[civId]);
export const openSituations = (state) => (state.situations || []).filter(s => !s.ended);
export function demandersOf(state, s) { return Object.keys(s.parties).map(Number).filter(id => id !== s.subject && ['demands', 'contain'].includes(s.parties[id].stance)); }
const sideOf = (s, id) => (id === s.subject ? 'subject' : STANCES[s.parties[id]?.stance]?.side || 'neutral');
function note(state, s, text) { s.log.push({ day: state.day, text }); if (s.log.length > 30) s.log.shift(); }
function tell(state, s, text, pub = true) { for (const id of Object.keys(s.parties).map(Number)) log(state, id, text, pub); }

// the weight of each side: armies, and the courts behind them
export function balance(state, s) {
  const side = { subject: 0, against: 0 };
  for (const id of Object.keys(s.parties).map(Number)) {
    const c = state.civs[id];
    const w = realmPower(state, c) * (1 + (state.influence?.reach?.[id] || 0) / 300); // ORD-01: influence counts beside armies
    const sd = sideOf(s, id);
    if (sd === 'subject') side.subject += id === s.subject ? w : (s.parties[id].stance === 'guarantees' ? w * 0.8 : w * 0.3);
    else if (sd === 'against') side.against += (s.coalition || []).includes(id) ? w : w * 0.4;
  }
  return side;
}

// ------------------------------------------------------------------ monthly
export function monthlySituations(state) {
  state.situations ||= [];
  const m = dateOf(state.day).month;
  // new situations arise; old ones update their parties
  if (m % 3 === 1) {
    for (const k of KIND_ORDER) {
      for (const d of KINDS[k].detect(state)) {
        if (state.situations.some(s => !s.ended && s.key === d.key)) continue;
        // a situation settled by an accord that still holds does not reopen
        if ((state.accords || []).some(x => x.situationKey === d.key)) continue;
        const s = { id: state.nextId++, kind: k, key: d.key, subject: d.subject, started: state.day, ended: null, outcome: null, tension: 10,
          parties: {}, coalition: [], log: [], data: d.data || {}, basinName: d.basinName, quiet: 0, demand: null, lastDemand: -9999, refused: [] };
        refreshParties(state, s);
        if (Object.keys(s.parties).length < 2) continue;
        s.title = KINDS[k].title(state, s);
        state.situations.push(s);
        note(state, s, `${s.title} begins.`);
        tell(state, s, `An international situation: ${s.title}. ${Object.keys(s.parties).length} courts are drawn in.`);
      }
    }
  }
  for (const s of state.situations) {
    if (s.ended) continue;
    if (state.civs[s.subject].fallen) { end(state, s, 'faded', `${state.civs[s.subject].short} has fallen.`); continue; }
    if (m % 3 === 1) refreshParties(state, s);
    if (!KINDS[s.kind].persists(state, s)) { end(state, s, s.settled ? 'resolved' : 'faded', s.settled ? 'The cause is settled.' : 'The cause has passed.'); continue; }
    // tension: pressed by those who demand a remedy, eased by guarantees and time
    const against = demandersOf(state, s).reduce((t, id) => t + Math.max(0, (interestsOf(state.civs[id]).find(i => i.civ === s.subject)?.w || 30)) / 60, 0);
    s.tension = clamp(s.tension + Math.min(3, against) + 0.5 * (s.coalition || []).length - 1 - (s.settled ? 3 : 0), 0, 100);
    s.quiet = demandersOf(state, s).length ? 0 : s.quiet + 1;
    if (s.quiet >= SIT.fadeMonths) { end(state, s, 'faded', 'No court presses the question any longer.'); continue; }
    // an unanswered demand lapses as a refusal
    if (s.demand && s.demand.until <= state.day) answerDemand(state, s, false, 'no answer came');
  }
}

function refreshParties(state, s) {
  const K = KINDS[s.kind];
  for (const c of alive(state)) {
    const cur = s.parties[c.id];
    if (cur && ['guarantees'].includes(cur.stance)) continue; // a guarantee holds until withdrawn
    if (cur?.chosen) continue;                                // so does a declared stance
    let st = K.stance(state, s, c);
    // ORD-01 influence: a court that depends heavily on the subject stands by it; one that depends on a demander follows it
    if (c.id !== s.subject && (!st || !['supports', 'claims'].includes(st[0]))) {
      const pat = patronOf(state, c);
      if (pat && pat.id === s.subject) st = ['supports', `depends on ${state.civs[s.subject].short} (${KINDS6[topKind(state, state.civs[pat.id], c)]?.label.toLowerCase() || 'in many ways'})`];
      else if (pat && (!st || st[0] === 'neutral') && ['demands', 'contain'].includes(s.parties[pat.id]?.stance)) st = [s.parties[pat.id].stance, `follows ${state.civs[pat.id].short}, on which it depends`];
    }
    if (!st) { if (cur && c.id !== s.subject) delete s.parties[c.id]; continue; }
    if (!cur || cur.stance !== st[0]) s.parties[c.id] = { stance: st[0], why: st[1], since: state.day };
    else cur.why = st[1];
  }
  s.coalition = (s.coalition || []).filter(id => s.parties[id] && sideOf(s, id) === 'against');
}

function end(state, s, outcome, why) {
  s.ended = state.day; s.outcome = outcome;
  note(state, s, `${s.title} ${outcome === 'resolved' ? 'is resolved' : outcome === 'war' ? 'ends in war' : 'fades'}: ${why}`);
  tell(state, s, `${s.title} ${outcome === 'resolved' ? 'is resolved' : outcome === 'war' ? 'has come to war' : 'has faded'}: ${why}`);
  // memories of who stood where
  for (const id of Object.keys(s.parties).map(Number)) {
    if (id === s.subject) continue;
    const sd = sideOf(s, id);
    if (sd === 'neutral') continue;
    const x = state.civs[s.subject];
    (x.sitMemory ||= {})[id] = { kind: sd === 'against' ? 'against' : (s.parties[id].stance === 'guarantees' ? 'guaranteed' : 'with'), title: s.title, until: state.day + SIT.memoryDays };
  }
  if (state.situations.filter(x => x.ended).length > 30) state.situations = state.situations.filter(x => !x.ended || state.day - x.ended < 10 * 365);
}

// ------------------------------------------------------------------ initiatives
export function whyNotInitiative(state, civ, s, act, o = {}) {
  if (!s || s.ended) return 'The situation has ended';
  const p = s.parties[civ.id];
  if (!p) return 'You are not involved';
  const subject = civ.id === s.subject;
  switch (act) {
    case 'demand':
      if (subject) return 'You are its subject';
      if (!['demands', 'contain'].includes(p.stance)) return 'Only a court that demands a remedy or seeks to contain it';
      if (s.demand) return 'A demand already awaits an answer';
      if (state.day - (s.lastDemand ?? -9999) < SIT.demandEvery) return 'Too soon after the last demand';
      if (civ.authority < SIT.demand.authority) return `Needs ${SIT.demand.authority} Authority`;
      return null;
    case 'coalition':
      if (subject) return 'You are its subject';
      if (!['demands', 'contain'].includes(p.stance)) return 'Only a court that demands a remedy or seeks to contain it';
      if ((s.coalition || []).includes(civ.id)) return 'Already in the coalition';
      if (!(s.coalition || []).length && s.tension < SIT.coalition.minTension && !(s.refused || []).length) return `Needs tension ${SIT.coalition.minTension} or a refused demand`;
      if (hasTreaty(state, 'alliance', civ.id, s.subject)) return `You are allied to ${state.civs[s.subject].short}`;
      if (civ.authority < SIT.coalition.authority) return `Needs ${SIT.coalition.authority} Authority`;
      return null;
    case 'guarantee':
      if (subject) return 'You are its subject';
      if (['demands', 'contain', 'guarantees'].includes(p.stance)) return p.stance === 'guarantees' ? 'You guarantee it already' : 'You stand against it';
      if (civ.authority < SIT.guarantee.authority) return `Needs ${SIT.guarantee.authority} Authority`;
      return null;
    case 'investigate':
      if (subject) return 'You are its subject';
      if (s.inspection && state.day - s.inspection < 365) return 'Inspected within the year';
      if (civ.stock.gold < SIT.investigate.gold) return `Needs ${SIT.investigate.gold} gold`;
      return null;
    case 'neutral':
      if (subject) return 'You are its subject';
      if (p.stance === 'neutral') return 'You are neutral already';
      return null;
    case 'comply':
      if (!subject) return 'Only its subject can';
      return null;
  }
  return 'Unknown initiative';
}

export function initiative(state, civ, s, act, o = {}) {
  const x = state.civs[s.subject];
  switch (act) {
    case 'demand':
      post(civ, 'authority', -SIT.demand.authority, 'situations');
      s.demand = { by: civ.id, day: state.day, until: state.day + SIT.answerDays };
      s.lastDemand = state.day;
      s.tension = clamp(s.tension + 10, 0, 100);
      note(state, s, `${civ.short} demands that ${x.short} ${KINDS[s.kind].remedyText}.`);
      tell(state, s, `${civ.short} demands that ${x.short} ${KINDS[s.kind].remedyText} (${s.title}).`);
      if (!x.ai) state.offers.push({ id: state.nextId++, kind: 'situation', sit: s.id, from: civ.id, to: x.id, expires: s.demand.until });
      return null;
    case 'coalition': {
      post(civ, 'authority', -SIT.coalition.authority, 'situations');
      const first = !(s.coalition || []).length;
      (s.coalition ||= []).push(civ.id);
      s.tension = clamp(s.tension + 10, 0, 100);
      note(state, s, first ? `${civ.short} organises a containment coalition against ${x.short}.` : `${civ.short} joins the coalition against ${x.short}.`);
      tell(state, s, first ? `${civ.short} organises a containment coalition against ${x.short} (${s.title}).` : `${civ.short} joins the coalition against ${x.short}.`);
      return null;
    }
    case 'guarantee':
      post(civ, 'authority', -SIT.guarantee.authority, 'situations');
      s.parties[civ.id] = { stance: 'guarantees', why: `guaranteed ${x.short}'s sovereignty`, since: state.day, chosen: true };
      s.tension = clamp(s.tension - 10, 0, 100);
      note(state, s, `${civ.short} guarantees ${x.short}'s sovereignty.`);
      tell(state, s, `${civ.short} guarantees ${x.short}'s sovereignty: a war on it is a war with ${civ.short} (${s.title}).`);
      return null;
    case 'investigate':
      post(civ, 'gold', -SIT.investigate.gold, 'situations');
      s.inspection = state.day;
      note(state, s, `${civ.short} asks that inspectors be admitted to ${x.short}.`);
      if (!x.ai) { state.offers.push({ id: state.nextId++, kind: 'inspection', sit: s.id, from: civ.id, to: x.id, expires: state.day + SIT.answerDays }); return null; }
      answerInspection(state, s, civ.id, aiConsents(state, s, 'inspect'));
      return null;
    case 'neutral':
      s.parties[civ.id] = { stance: 'neutral', why: 'declared its neutrality', since: state.day, chosen: true };
      s.coalition = (s.coalition || []).filter(id => id !== civ.id);
      note(state, s, `${civ.short} declares its neutrality.`);
      return null;
    case 'comply':
      answerDemand(state, s, true, 'of its own accord');
      return null;
  }
  return 'Unknown initiative';
}

// the subject answers a demand: comply (an accord with the remedy) or refuse
export function answerDemand(state, s, yes, why = '') {
  const x = state.civs[s.subject];
  const by = s.demand ? state.civs[s.demand.by] : null;
  state.offers = state.offers.filter(o => !(o.kind === 'situation' && o.sit === s.id));
  if (yes) {
    const clauses = KINDS[s.kind].remedy(state, s).filter(c => c.type !== 'inspections' || (c.to || []).length);
    const parties = [...new Set([x.id, ...clauses.flatMap(c => [c.by, ...(Array.isArray(c.to) ? c.to : c.to != null ? [c.to] : [])]).filter(id => id != null), ...demandersOf(state, s)])];
    if (parties.length >= 2 && clauses.length) makeAccord(state, parties, clauses, { name: `Settlement of ${s.title.replace(/^The /, 'the ')}`, situation: s.id, situationKey: s.key, years: 10 });
    s.settled = state.day; s.tension = clamp(s.tension - 40, 0, 100);
    for (const id of demandersOf(state, s)) { const c = state.civs[id]; c.trust ||= {}; c.trust[x.id] = clamp((c.trust[x.id] || 0) + 10, -100, 100); }
    note(state, s, `${x.short} agrees to ${KINDS[s.kind].remedyText}${why ? ` (${why})` : ''}.`);
    tell(state, s, `${x.short} agrees to ${KINDS[s.kind].remedyText}: ${s.title} is settled by accord.`);
    s.demand = null;
    end(state, s, 'resolved', `${x.short} agreed to ${KINDS[s.kind].remedyText}.`);
  } else {
    s.tension = clamp(s.tension + 20, 0, 100);
    (s.refused ||= []).push(state.day);
    if (by) (by.sitRefused ||= {})[x.id] = { title: s.title, until: state.day + SIT.memoryDays };
    note(state, s, `${x.short} refuses${why ? ` (${why})` : ''}.`);
    tell(state, s, `${x.short} refuses the demand${by ? ` of ${by.short}` : ''} (${s.title}).`);
    s.demand = null;
  }
}
// the subject admits inspectors, or refuses them; an innocent subject clears its name
export function answerInspection(state, s, fromId, yes) {
  const x = state.civs[s.subject];
  state.offers = state.offers.filter(o => !(o.kind === 'inspection' && o.sit === s.id));
  if (yes) {
    const inspectors = Object.keys(s.parties).map(Number).filter(id => id !== x.id);
    makeAccord(state, [x.id, ...inspectors], [{ type: 'inspections', by: x.id, to: inspectors }], { name: `Inspection of ${x.short}`, situation: s.id, years: 1 });
    for (const id of inspectors) renewBeliefs(state, state.civs[id]);
    s.tension = clamp(s.tension - 20, 0, 100);
    note(state, s, `${x.short} admits the inspectors. ${KINDS[s.kind].innocent(state, s) ? 'They find nothing of what was feared.' : 'They see the truth of it.'}`);
    tell(state, s, `${x.short} admits inspectors (${s.title}). ${KINDS[s.kind].innocent(state, s) ? 'They find nothing of what was feared.' : 'They see the truth of it.'}`);
  } else {
    s.tension = clamp(s.tension + 10, 0, 100);
    // refusing inspection deepens suspicion
    for (const id of Object.keys(s.parties).map(Number)) {
      if (id === x.id || s.kind !== 'dead') continue;
      const b = beliefOf(state.civs[id], x.id, 'dead');
      if (b) { b.c = Math.min(100, b.c + 10); b.why = `${x.short} refused our inspectors`; }
    }
    note(state, s, `${x.short} refuses the inspectors.`);
    tell(state, s, `${x.short} refuses to admit inspectors (${s.title}).`);
  }
}

// ------------------------------------------------------------------ war rules
// When `attacker` declares war on `target`: the target's guarantors join it, a coalition member
// attacked by the subject is joined by the rest of the coalition, and a coalition member that
// attacks the subject brings the rest of the coalition with it.
export function situationJoiners(state, attackerId, targetId) {
  const att = new Set(), def = new Set();
  for (const s of openSituations(state)) {
    if (s.subject === targetId) {
      for (const id of Object.keys(s.parties).map(Number)) if (s.parties[id].stance === 'guarantees' && id !== attackerId) def.add(id);
      if ((s.coalition || []).includes(attackerId)) for (const id of s.coalition) if (id !== attackerId) att.add(id);
    }
    if (s.subject === attackerId && (s.coalition || []).includes(targetId)) for (const id of s.coalition) if (id !== targetId) def.add(id);
  }
  for (const id of def) att.delete(id);
  return { att: [...att], def: [...def] };
}

// opinion: who stood with us, against us, or refused us
export function situationOpinion(state, civ, other) {
  const f = [];
  const m = civ.sitMemory?.[other.id];
  if (m && m.until > state.day) f.push(m.kind === 'against' ? [`Stood against us: ${m.title}`, SIT.opinion.against] : m.kind === 'guaranteed' ? [`Guaranteed us: ${m.title}`, SIT.opinion.guaranteed] : [`Stood with us: ${m.title}`, SIT.opinion.with]);
  for (const s of openSituations(state)) {
    if (s.subject === civ.id && s.parties[other.id]) {
      const st = s.parties[other.id].stance;
      if (st === 'guarantees') f.push([`Guarantees us: ${s.title}`, SIT.opinion.guaranteed]);
      else if (sideOf(s, other.id) === 'against') f.push([`Presses us: ${s.title}`, SIT.opinion.against]);
    }
    if ((s.coalition || []).includes(civ.id) && (s.coalition || []).includes(other.id)) f.push([`Coalition partners: ${s.title}`, SIT.opinion.coalition]);
  }
  const r = civ.sitRefused?.[other.id];
  if (r && r.until > state.day) f.push([`Refused our demand: ${r.title}`, SIT.opinion.refused]);
  return f;
}

// ------------------------------------------------------------------ AI
export function aiConsents(state, s, what) {
  const K = KINDS[s.kind];
  const bal = balance(state, s);
  const ratio = bal.against / Math.max(1, bal.subject);
  if (what === 'inspect') return K.innocent(state, s) || (s.kind !== 'dead' && ratio >= 1) || ratio >= 2.5;
  const cost = K.cost(state, s);
  if (cost === 0) return true;
  if (s.kind === 'refugees') return state.civs[s.subject].stock.gold >= 200 + K.remedy(state, s).reduce((t, c) => t + (c.gold || 0), 0) || ratio >= 1.5;
  return ratio >= 1 + cost || (s.tension >= 80 && ratio >= cost);
}
export function aiSituations(state, civ, act) {
  if ((dateOf(state.day).month + civ.id) % 3 !== 0) return;
  for (const s of situationsOf(state, civ.id)) {
    const p = s.parties[civ.id];
    const go = (a, why, o = {}) => { if (whyNotInitiative(state, civ, s, a, o)) return false; const r = act(state, civ, { type: 'situation', id: s.id, act: a, ...o }, why); return r?.ok ?? r; };
    if (civ.id === s.subject) {
      if (s.demand) answerDemand(state, s, aiConsents(state, s, 'demand'), aiConsents(state, s, 'demand') ? 'the weight against it is too great' : 'it will not bow');
      continue;
    }
    const x = state.civs[s.subject];
    const w = interestsOf(civ).filter(i => i.civ === s.subject).reduce((m, i) => Math.max(m, i.w), 0);
    if (['demands', 'contain'].includes(p.stance)) {
      // make sure first, when it may be a misreading
      if (s.kind === 'dead' && (beliefOf(civ, x.id, 'dead')?.c || 0) < ORDER.sure && civ.stock.gold > 200 && go('investigate', `Ask that inspectors be admitted to ${x.short}: we must be sure.`)) continue;
      if (!s.demand && civ.authority >= SIT.demand.authority + 25 && go('demand', `Demand that ${x.short} ${KINDS[s.kind].remedyText}.`)) continue;
      if ((s.refused || []).length && civ.authority >= SIT.coalition.authority + 25 && w >= 40 && go('coalition', `Join the coalition against ${x.short}: it refused.`)) continue;
      // when the coalition is strong and patience is spent, the leader goes to war
      if ((s.coalition || [])[0] === civ.id && s.tension >= SIT.warTension) {
        const bal = balance(state, s);
        const obj = warObjectives(state, civ, x.id).find(q => q.id !== x.capital && !whyNotDeclare(state, civ, x.id, q.id));
        if (obj && bal.against >= 1.3 * bal.subject && civ.authority >= WAR.declareAuthority && !state.rules?.noWar) {
          const r = act(state, civ, { type: 'declare', target: x.id, objective: obj.id }, `Declare war on ${x.short}: the coalition's patience is spent (${s.title}).`);
          if (r?.ok ?? r) end(state, s, 'war', `${civ.short} and its coalition went to war with ${x.short}.`);
        }
      }
    } else if (['supports', 'profits', 'neutral', 'access', 'investigate'].includes(p.stance)) {
      if (p.stance === 'investigate' && civ.stock.gold > 200 && go('investigate', `Ask to study ${x.short}'s works jointly.`)) continue;
      const friend = (x.trust?.[civ.id] || 0) >= 0 && (civ.trust?.[x.id] || 0) >= 5;
      if ((p.stance === 'supports' || (p.stance === 'profits' && friend) || hasTreaty(state, 'alliance', civ.id, x.id)) && s.tension >= 40 && civ.authority >= SIT.guarantee.authority + 30)
        go('guarantee', `Guarantee ${x.short}'s sovereignty: ${p.why}.`);
    }
  }
}

