// CLS-01 · Training: how a person moves from one profession to the next.
//
// Three things must come together (professions.js): the realm knows the profession, the person
// qualifies, and there is somewhere to learn it (a building of the right kind in a settled province
// of the realm, or a living teacher of the profession at home or retired). Training costs gold and
// months; the trainee is away from the road meanwhile. When it ends, the person changes profession
// and keeps everything else. The first of a realm to complete a profession founds its tradition
// there (the Chronicle remembers them), and a teacher who has trained three is remembered too.

import { PROFESSIONS, PROF_RULES, TIERS, KEEPERS_OF_THE_DEAD, art, isA, isAny, skill, knowsProfession, needsText, trainPlaces, placeLabel } from './professions.js';
import { ATTR_LABEL } from './sites.js';
import { log, post, settledProvinces } from './sim.js';
import { chronicle } from './legacy.js';
import { companyOf } from './ops.js';
import { notify } from './events.js';
import { rosterOf } from './mortal.js';
import { activeAmbitions } from './ambition.js';

const MONTH = 30;
export const profLabel = (id) => PROFESSIONS[id]?.label || id;

// At home in the realm (in service, training or retired): who can teach, and who keeps the dead.
const AT_HOME = new Set(['home', 'retired', 'guard', 'training']);
export const atHome = (c) => c.health !== 'dead' && AT_HOME.has(c.status);
// Masters of the realm at home: people at a master's rank in their profession (the retired teach best).
const mastersOf = (state, civ, not = null) => state.characters.filter(x => x.civ === civ.id && x !== not && atHome(x) && (x.prof[x.profession] || 0) >= PROF_RULES.mentorRank);
export const teachersOf = (state, civ, id, not = null) => mastersOf(state, civ, not).filter(x => isA(x, id));
// Where the realm could teach this profession: a building, or a teacher. Null when nowhere.
export function trainingPlace(state, civ, id, trainee = null) {
  const at = trainPlaces(id);
  for (const p of settledProvinces(state, civ)) {
    const b = p.settlement.buildings.find(x => at.includes(x.type));
    if (b) return { kind: 'building', type: b.type, prov: p.id, label: `the ${placeLabel(b.type).toLowerCase()} at ${p.name}` };
  }
  const t = teachersOf(state, civ, id, trainee)[0];
  if (t) return { kind: 'mentor', who: t.id, label: `${t.name}, ${profLabel(t.profession).toLowerCase()}` };
  return null;
}
const openedOutright = (civ, id) => (civ.classesOpen || []).includes(id);
const opened = (civ, id) => knowsProfession(civ, id) || openedOutright(civ, id);
// The professions a realm can raise from its own people beyond the foundational: known and teachable.
// (One pass over the realm's buildings and masters serves every profession.)
export function nativeTrained(state, civ) {
  const types = new Set(settledProvinces(state, civ).flatMap(p => p.settlement.buildings.map(b => b.type)));
  const masters = mastersOf(state, civ);
  return Object.keys(PROFESSIONS).filter(k => PROFESSIONS[k].tier > 1 && opened(civ, k)
    && (openedOutright(civ, k) || trainPlaces(k).some(b => types.has(b)) || masters.some(x => isA(x, k))));
}
// Who the hall may offer beyond the foundational: advanced professionals (masters are made, never
// hired), and an exceptional calling only where the realm has opened it outright (a pact, an origin).
export const hallTrained = (state, civ) => nativeTrained(state, civ).filter(k => PROFESSIONS[k].tier === 2 || (PROFESSIONS[k].tier === 4 && openedOutright(civ, k)));
// Knowledge diffusion: trained professionals of realms you hold a treaty with may come to your hall
// before you can train your own. Returns [profession, their realm] pairs.
export function foreignTrainers(state, civ) {
  const out = [];
  for (const t of state.treaties || []) {
    const o = t.a === civ.id ? t.b : t.b === civ.id ? t.a : null;
    const oc = o == null ? null : state.civs[o];
    if (!oc || oc.fallen) continue;
    for (const k of nativeTrained(state, oc)) if (PROFESSIONS[k].tier === 2) out.push([k, oc]);
  }
  return out;
}

// Each requirement in words, with whether it is met: for the interface and for why-not. The
// person's own checks come first; `quick` stops at the first unmet one, before the place is sought.
export function advanceChecks(state, civ, c, id, quick = false) {
  const P = PROFESSIONS[id];
  if (!P || !c) return [];
  const out = [];
  const known = opened(civ, id);
  out.push({ kind: 'knowledge', ok: known, text: known ? `${civ.short} knows the ${P.label.toLowerCase()}'s art` : needsText(id) || 'Unknown to the realm' });
  out.push({ kind: 'path', ok: P.from.includes(c.profession), text: `Trained from ${P.from.map(profLabel).join(' or ')}` });
  out.push({ kind: 'level', ok: c.level >= P.lvl, text: `Level ${P.lvl} (is ${c.level})` });
  if (P.rank) out.push({ kind: 'rank', ok: (c.prof[c.profession] || 0) >= P.rank, text: `Rank ${P.rank} as ${profLabel(c.profession).toLowerCase()} (is ${c.prof[c.profession] || 0})` });
  for (const [k, v] of Object.entries(P.line || {})) out.push({ kind: 'line', ok: skill(c, k) >= v, text: `${profLabel(k)} skill ${v} (is ${skill(c, k)})` });
  for (const [a, v] of Object.entries(P.req)) out.push({ kind: 'attr', ok: c.attrs[a] >= v, text: `${ATTR_LABEL[a]} ${v} (is ${c.attrs[a]})` });
  out.push({ kind: 'gold', ok: civ.stock.gold >= P.train.gold, text: `${P.train.gold} gold and ${P.train.months} months` });
  if (quick && out.some(x => !x.ok)) return out;
  const place = trainingPlace(state, civ, id, c);
  out.splice(out.length - 1, 0, { kind: 'place', ok: !!place, text: place ? `Taught by ${place.label}` : `A ${trainPlaces(id).map(b => placeLabel(b).toLowerCase()).join(' or ')}, or a ${P.label.toLowerCase()} of rank ${PROF_RULES.mentorRank} to teach` });
  return out;
}

export function whyNotAdvance(state, civ, c, id) {
  const P = PROFESSIONS[id];
  if (!P || P.tier === 1 || !P.train) return 'Not a profession one trains into';
  if (!c || c.civ !== civ.id || c.health === 'dead') return 'Not in your service';
  if (c.status === 'training') return `${c.name} is already in training`;
  if (c.status !== 'home') return `${c.name} is away`;
  if (c.health !== 'healthy') return `${c.name} must be well to train`;
  const k = companyOf(state, c);
  if (k?.assignment && k.assignment.kind !== 'rest') return `${k.name} is on assignment`;
  const bad = advanceChecks(state, civ, c, id, true).find(x => !x.ok);
  return bad ? bad.text : null;
}
// What this person could train into next (every branch, open or not).
export const advanceOptions = (c) => PROFESSIONS[c.profession]?.options || [];

export function startAdvance(state, civ, c, id) {
  const P = PROFESSIONS[id], place = trainingPlace(state, civ, id, c);
  post(civ, 'gold', -P.train.gold, 'training');
  c.training = { to: id, from: c.profession, days: P.train.months * MONTH, total: P.train.months * MONTH, place: `${place.kind === 'mentor' ? 'under' : 'at'} ${place.label}`, mentor: place.kind === 'mentor' ? place.who : null, since: state.day };
  c.status = 'training';
  log(state, civ.id, `${c.name} begins training as ${art(P.label)} ${P.label.toLowerCase()} ${c.training.place} (${P.train.months} months).`);
}

// Monthly: training advances; a trainee who falls ill or whose realm fails keeps their place.
export function tickTraining(state, civ) {
  for (const c of state.characters) {
    if (c.civ !== civ.id || c.status !== 'training' || !c.training) continue;
    if (c.health === 'dead') { c.training = null; continue; }
    c.training.days -= MONTH;
    if (c.training.days <= 0) completeAdvance(state, civ, c);
  }
}

export function completeAdvance(state, civ, c) {
  const t = c.training, P = PROFESSIONS[t.to];
  c.training = null;
  c.status = 'home';
  c.profession = t.to;
  c.prof[t.to] = Math.max(c.prof[t.to] || 0, PROF_RULES.startRank);
  (c.career ||= []).push({ day: state.day, from: t.from, to: t.to });
  c.deeds.push(`Trained as ${art(P.label)} ${P.label}`);
  const k = companyOf(state, c);
  if (k) k.history.push({ day: state.day, text: `${c.name} completed training and is now ${art(P.label)} ${P.label.toLowerCase()}.` });
  log(state, civ.id, `${c.name} has trained as ${art(P.label)} ${P.label.toLowerCase()}.`, P.tier >= 3);
  notify(state, civ.id, { kind: 'trained', char: c.id, to: t.to });
  // the first of the realm founds the tradition
  civ.founders ||= {};
  if (!civ.founders[t.to]) {
    civ.founders[t.to] = { id: c.id, name: c.name, day: state.day };
    chronicle(state, civ, 'tradition', `The First ${P.label} of ${civ.short}`, `${c.name}, once ${art(profLabel(t.from))} ${profLabel(t.from).toLowerCase()}, became the first ${P.label.toLowerCase()} trained in ${civ.short}: a ${TIERS[P.tier].toLowerCase()} tradition begins.`, { char: c.id, cls: t.to });
  }
  // a teacher who has trained three founds a school
  const m = t.mentor != null ? state.characters.find(x => x.id === t.mentor) : null;
  if (m) {
    m.taught = (m.taught || 0) + 1;
    if (m.taught === 3) {
      m.deeds.push(`Founder of a tradition of ${P.label}s`);
      chronicle(state, civ, 'tradition', `The School of ${m.name}`, `${m.name} has trained three ${P.label.toLowerCase()}s; the realm will remember them as the founder of a tradition.`, { char: m.id, cls: t.to });
    }
  }
}

// The AI: send those at home to train when the realm can teach and spare the gold, favouring what
// the realm's companies lack.
export function aiTraining(state, civ, act) {
  if (civ.stock.gold < 250) return;
  const roster = rosterOf(state, civ.id);
  if (roster.filter(x => x.status === 'training').length >= Math.max(1, Math.floor(roster.length / 4))) return;
  const have = new Set(roster.flatMap(x => PROFESSIONS[x.profession].caps));
  // a rival's Long Night known to the court: keepers of the dead come first
  const night = activeAmbitions(state).some(a => a.kind === 'mortality' && a.civ !== civ.id && a.known?.includes(civ.id));
  const keep = (id) => (night && isAny({ profession: id }, KEEPERS_OF_THE_DEAD) ? 40 : 0);
  for (const c of roster.filter(x => x.status === 'home')) {
    const opts = advanceOptions(c).filter(id => civ.stock.gold - PROFESSIONS[id].train.gold > 150 && !whyNotAdvance(state, civ, c, id));
    if (!opts.length) continue;
    const score = (id) => keep(id) + PROFESSIONS[id].tier * 10 + PROFESSIONS[id].caps.filter(x => !have.has(x)).length * 4 + PROFESSIONS[id].caps.length;
    const best = opts.sort((a, b) => score(b) - score(a) || (a < b ? -1 : 1))[0];
    act(state, civ, { type: 'advance', char: c.id, to: best }, `${c.name} trains as ${art(profLabel(best))} ${profLabel(best).toLowerCase()}.`);
    return; // one a month
  }
}
