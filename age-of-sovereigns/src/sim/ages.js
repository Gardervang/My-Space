// World epochs (the five ages of the world). The world enters a new age because of what has happened
// in it, not because years have passed. Each transition has milestones drawn from the simulation;
// a milestone counts only when it is broad (at least two realms, or a quarter of the living realms,
// have reached it), so no single realm drags the world forward. Four of five milestones begin the
// next age, within a window: never before its earliest year (and a minimum time in the current age),
// and at the latest by its deadline, when the world drifts on regardless. Windows scale with the
// campaign's length (the 400-year reference: ages II–V reckoned at years 50, 120, 200 and 275;
// earliest at 60% of that, deadline at 135%, never after 85% of the campaign). An endless campaign
// follows the 300-year Standard windows.
//
// The Age of Reckoning has no milestones of its own: it begins when a Grand Ambition is set in
// motion (its heart raised, or an empire claimed), when a crisis breaks through (reckoning.js), or by
// its deadline.
//
// An age changes the world, never a realm's research: each age brings a wave of anomalies, wakes
// new kinds of lair in the wild and lets the old ones grow stronger, and opens the crises and
// politics of the later game. A realm can remain a conventional kingdom in the last age.

import { isAny, PROFESSIONS } from './professions.js';
import { chronicleAll } from './legacy.js';
import { makeLocalRng, hashString } from './rng.js';
import { DECISIONS, ANOMALY_KINDS, DREAD_ANOMALIES } from './decisions.js';
import { TECHS } from './data.js';
import { log, settledProvinces } from './sim.js';
import { notify } from './events.js';
import { crisisOnAge } from './crisis.js';
import { reckoningOnAge } from './reckoning.js';

export const AGE_REFERENCE = { years: 400, starts: [0, 50, 120, 200, 275] };
export const STANDARD_YEARS = 300;
export const AGES = [null,
  { name: 'Age of Embers', short: 'I · Embers', genre: 'Bronze Age', theme: 'Survival and foundation', question: 'What can we build?',
    text: 'civilization rises from the ashes of the Sundering; magic is myth, the ruins are unexplained, and survival rests on fields, crafts and land.' },
  { name: 'Age of Awakening', short: 'II · Awakening', genre: 'Low fantasy', theme: 'Discovery and wonder', question: 'What can we discover?',
    text: 'ancient knowledge resurfaces; adventurers meet strange creatures and relics, and magic is rare, mysterious and dangerous.' },
  { name: 'Age of Wonders', short: 'III · Wonders', genre: 'High fantasy', theme: 'Transformation and specialization', question: 'What can we become?',
    text: 'magic becomes reproducible; academies, holy orders, necromancers and engines reshape politics and war.' },
  { name: 'Age of Ascendancy', short: 'IV · Ascendancy', genre: 'Mythic fantasy', theme: 'Ambition and hubris', question: 'How powerful can we become?',
    text: 'civilizations challenge the limits of the world itself and set out after their ultimate ambitions.' },
  { name: 'Age of Reckoning', short: 'V · Reckoning', genre: 'Dark fantasy', theme: 'Consequences and survival', question: 'Can we survive what we have unleashed?',
    text: 'the consequences of ambition arrive: what slept wakes, what was sealed escapes, and the order of the world is threatened.' },
];
// a wave: the share of provinces that gain an anomaly when an age begins (at most 4 each, ANO-01)
export const AGE_WAVE = { share: 0.15, maxPerProvince: 4, ownAge: 3, pastAge: 1.5 };
// DRD-01: the share of provinces where something dreadful stirs as each age begins; the world darkens
export const DREAD_WAVE = { 2: 0.05, 3: 0.07, 4: 0.09, 5: 0.11 };
export const EPOCH = {
  floor: 0.6, deadline: 1.35, lastShare: 0.85, dwell: 0.06, // fractions of the reference year / of the campaign
  need: 4, breadth: { min: 2, share: 0.25 },
  lairs: { share: 0.06 },      // the share of wild land a new age wakes a lair in
  threatCap: [1, 1, 1.15, 1.3, 1.45, 1.6], // lairs grow stronger as the world ages
};

const own = (c, n) => Object.keys(c.known).filter(k => TECHS[k]?.cost === n).length;
const EXTRAORDINARY = ['mage', 'warlock', 'necromancer', 'paladin', 'death_knight', 'druid', 'shaman', 'artificer', 'alchemist'];
const inst = (c) => Object.values(c.institutions || {});
const activated = (a) => a.stage === 'heart' || a.stage === 'running';
// Milestones for entering each age; `civ` milestones need breadth, `world` ones are met once.
export const MILESTONES = {
  2: [
    { id: 'kingdoms', label: 'Established kingdoms', desc: 'Realms of three settlements or more, with a town among them.',
      civ: (s, c) => { const sp = settledProvinces(s, c); return sp.length >= 3 && sp.some(p => p.settlement.tier >= 2); } },
    { id: 'metal', label: 'Iron in many hands', desc: 'Realms that work iron (Ironworking).', civ: (s, c) => !!c.known.ironworking },
    { id: 'phenomena', label: 'Verified supernatural phenomena', desc: 'Realms that have turned two pieces of evidence into knowledge.', civ: (s, c) => (c.discoveries || []).length >= 2 },
    { id: 'lore', label: 'Ancient knowledge recovered', desc: 'Realms holding a find from the ruins, or the lore of archives or ruins.',
      civ: (s, c) => (s.finds || []).some(f => f.civ === c.id) || !!c.known.public_archives || !!c.known.ruin_lore },
    { id: 'trade', label: 'Regional trade and institutions', desc: 'Realms with a trade agreement and an institution of some standing (influence 20).',
      civ: (s, c) => s.treaties.some(t => t.kind === 'trade' && (t.a === c.id || t.b === c.id)) && inst(c).some(i => i.influence >= 20) },
  ],
  3: [
    { id: 'magic', label: 'Reproducible magic', desc: 'Realms that know a magical art, crystal lore or warding circles.',
      civ: (s, c) => Object.keys(c.known).some(k => TECHS[k]?.path === 'magical') || !!c.known.crystal_lore || !!c.known.warding_circles },
    { id: 'state', label: 'Institutions of state', desc: 'Realms with a civil service.', civ: (s, c) => !!c.known.civil_service },
    { id: 'engineering', label: 'Engineering breakthroughs', desc: 'Realms that know mechanical principles.', civ: (s, c) => !!c.known.mechanical_principles },
    { id: 'vocations', label: 'Extraordinary vocations', desc: 'Realms served by a mage, paladin, necromancer, druid, artificer or another extraordinary calling.',
      civ: (s, c) => s.characters.some(x => x.civ === c.id && x.health !== 'dead' && (isAny(x, EXTRAORDINARY) || PROFESSIONS[x.profession]?.tier >= 3)) },
    { id: 'powers', label: 'Institutions as powers', desc: 'Realms where a guild, order or academy has grown powerful (influence 40).', civ: (s, c) => inst(c).some(i => i.influence >= 40) },
  ],
  4: [
    { id: 'deep', label: 'The deepest knowledge', desc: 'Realms that know four of the hardest techniques.', civ: (s, c) => own(c, 720) >= 4 },
    { id: 'mature', label: 'Mature institutions', desc: 'Realms where an institution has become a great power (influence 50).', civ: (s, c) => inst(c).some(i => i.influence >= 50) },
    { id: 'legends', label: 'Legendary heroes', desc: 'Realms served by a hero of level 9 or more.', civ: (s, c) => s.characters.some(x => x.civ === c.id && x.health !== 'dead' && x.level >= 9) },
    { id: 'works', label: 'Great works', desc: 'Realms with three pillars of mastery, ten tradition nodes or a city.',
      civ: (s, c) => (c.pillars || []).length >= 3 || Object.values(c.traditions || {}).reduce((t, x) => t + (x.nodes || []).length, 0) >= 10 || settledProvinces(s, c).some(p => p.settlement.tier >= 3) },
    { id: 'ambition', label: 'A Grand Ambition proclaimed', desc: 'Any realm has proclaimed a Grand Ambition.', world: (s) => (s.ambitions || []).length > 0 },
  ],
  5: [
    { id: 'unleashed', label: 'A world-scale ambition set in motion', desc: 'A Grand Ambition has raised its heart, or an empire is being claimed.',
      world: (s) => (s.ambitions || []).some(a => activated(a) || (a.kind === 'empire' && a.stage === 'running')) },
    { id: 'breach', label: 'A crisis breaks through', desc: 'The pressure behind one of the world\'s hidden dangers has broken through.', world: (s) => !!(s.reckoning && s.reckoning.breach) },
  ],
};
export const needFor = (n) => (n === 5 ? 1 : EPOCH.need);

export function campaignYears(state) {
  const y = state.closure && state.closure.targetYear;
  return y > 0 ? y : STANDARD_YEARS;
}
// the reckoned first year of each age, ages I–V (index 0–4): the reference for the windows
export function ageStarts(state) {
  const k = campaignYears(state) / AGE_REFERENCE.years;
  return AGE_REFERENCE.starts.map(y => Math.round(y * k));
}
// the window of age n (2–5): its earliest year and its deadline
export function ageWindow(state, n) {
  const ref = ageStarts(state)[n - 1], C = campaignYears(state);
  const floor = Math.round(ref * EPOCH.floor);
  const deadline = Math.max(floor + 1, Math.min(Math.round(ref * EPOCH.deadline), Math.round(C * EPOCH.lastShare)));
  return { ref, floor, deadline, dwell: Math.max(2, Math.round(C * EPOCH.dwell)) };
}
// the calendar's age: used only to read the age of a save made before world epochs
export function ageAt(state, day = state.day) {
  const s = ageStarts(state), y = day / 365;
  let a = 1;
  for (let i = 1; i < s.length; i++) if (y >= s[i]) a = i + 1;
  return a;
}
export const currentAge = (state) => state.age || 1;

const living = (state) => state.civs.filter(c => !c.fallen);
export function breadthNeed(state) { return Math.max(EPOCH.breadth.min, Math.ceil(living(state).length * EPOCH.breadth.share)); }
// Progress toward age n: each milestone, the realms that have reached it, and whether it counts.
export function epochProgress(state, n = currentAge(state) + 1) {
  if (n > 5) return null;
  const need = breadthNeed(state), civs = living(state);
  const ms = MILESTONES[n].map(m => {
    if (m.world) { const met = !!m.world(state); return { id: m.id, label: m.label, desc: m.desc, met, realms: [], need: 1 }; }
    const realms = civs.filter(c => m.civ(state, c)).map(c => c.id);
    return { id: m.id, label: m.label, desc: m.desc, met: realms.length >= need, realms, need };
  });
  const w = ageWindow(state, n);
  const since = (state.ageBegan || {})[n - 1] ?? 0;
  const met = ms.filter(m => m.met).length;
  return { age: n, milestones: ms, met, need: needFor(n), ...w, earliest: Math.max(w.floor, Math.ceil(since / 365) + w.dwell) };
}

export function monthlyAges(state) {
  state.age ||= 1;
  state.ageBegan ||= { 1: 0 };
  if (state.age >= 5) return;
  const n = state.age + 1, pr = epochProgress(state, n), year = state.day / 365;
  // tell the world of each milestone as it is first reached
  state.epochMet ||= {};
  for (const m of pr.milestones) {
    const key = `${n}:${m.id}`;
    if (!m.met || state.epochMet[key]) continue;
    state.epochMet[key] = state.day;
    log(state, null, `The world changes: ${m.label.toLowerCase()} (${pr.milestones.filter(x => x.met).length} of ${pr.milestones.length} signs of the ${AGES[n].name}).`, true);
  }
  if (year < pr.earliest) return;
  if (pr.met >= pr.need) beginAge(state, n, 'signs');
  else if (year >= pr.deadline) beginAge(state, n, 'time');
}

function beginAge(state, n, why = 'signs') {
  state.age = n;
  (state.ageBegan ||= { 1: 0 })[n] = state.day;
  (state.ageCause ||= {})[n] = why;
  const A = AGES[n];
  const cause = why === 'time' ? ' Long years have passed; the world drifts on.' : '';
  log(state, null, `The ${A.name} begins (${A.genre.toLowerCase()}): ${A.text}${cause}`, true);
  chronicleAll(state, 'age', `The ${A.name}`, `The ${A.name} begins: ${A.text}${cause}`, { age: n }); // LEG-01
  if (state.civs[state.playerCiv]) notify(state, state.playerCiv, { kind: 'age', age: n, why });
  if (!(state.rules && state.rules.noEvents)) { emergeAnomalies(state, n); stirDread(state, n); wakeLairs(state, n); }
  crisisOnAge(state, n); // the regional crisis wakes with the Awakening
  reckoningOnAge(state, n, why);
}

// New kinds of lair wake in the wild as the world ages.
export const AGE_LAIRS = { 2: 'beasts', 3: 'coven', 4: 'wyrm' };
export function wakeLairs(state, n) {
  const kind = AGE_LAIRS[n];
  if (!kind) return 0;
  const rng = makeLocalRng(hashString(`lairs:${state.seed}:${n}`));
  const caps = new Set(state.civs.flatMap(c => [c.capital, ...state.provinces[c.capital].neighbors]));
  let woke = 0;
  for (const p of state.provinces) {
    // deep wild only: not beside a settlement or a capital's land
    if (p.owner !== null || p.settlement || p.threat || caps.has(p.id) || p.neighbors.some(n => state.provinces[n].settlement || state.provinces[n].owner !== null)) continue;
    if (rng() >= EPOCH.lairs.share) continue;
    p.threat = { kind, strength: kind === 'wyrm' ? 700 : kind === 'coven' ? 350 : 300 };
    woke++;
  }
  if (woke) log(state, null, `${{ beasts: 'Monstrous beasts', coven: 'Rogue covens of sorcerers', wyrm: 'Ancient wyrms' }[kind]} have made lairs in ${woke} wild provinces.`, true);
  return woke;
}

// Anomalies in a province that no realm has yet found; the ANO-01 limit of four applies to these.
export function openAnomalies(state, p) {
  const found = Math.max(0, ...state.civs.map(c => (c.anomFound || {})[p.id] || 0));
  return Math.max(0, (p.anomalies || []).length - found);
}
const room = (state, p) => openAnomalies(state, p) < AGE_WAVE.maxPerProvince;

// Weight of an anomaly kind for an age: its own age most, kinds of past ages more than the rest.
function ageWeight(kind, n) {
  const a = DECISIONS[kind].age || 1;
  return a === n ? AGE_WAVE.ownAge : a < n && a > 1 ? AGE_WAVE.pastAge : 1;
}
export function pickAnomaly(rng, p, n) {
  const pool = ANOMALY_KINDS.filter(k => (!DECISIONS[k].terrain || DECISIONS[k].terrain.includes(p.terrain)) && !(p.anomalies || []).includes(k));
  if (!pool.length) return null;
  const total = pool.reduce((s, k) => s + ageWeight(k, n), 0);
  let x = rng() * total;
  for (const k of pool) { x -= ageWeight(k, n); if (x <= 0) return k; }
  return pool[pool.length - 1];
}

// A new age stirs the world: a wave of anomalies, appended so every realm's earlier finds still count.
export function emergeAnomalies(state, n) {
  const rng = makeLocalRng(hashString(`age:${state.seed}:${n}`));
  let added = 0;
  for (const p of state.provinces) {
    if (rng() >= AGE_WAVE.share) continue;
    p.anomalies ||= [];
    if (!room(state, p)) continue;
    const k = pickAnomaly(rng, p, n);
    if (k) { p.anomalies.push(k); added++; }
  }
  return added;
}

// DRD-01: with each age something dreadful wakes in a few places (own stream, so the wonders stay
// where they were). Only kinds whose age has come; the newest age's kinds are the likeliest.
export function stirDread(state, n) {
  const share = DREAD_WAVE[n];
  if (!share) return 0;
  const rng = makeLocalRng(hashString(`dread:${state.seed}:${n}`));
  let added = 0;
  for (const p of state.provinces) {
    const roll = rng(), pick = rng();
    if (roll >= share || !room(state, p)) continue;
    const pool = DREAD_ANOMALIES.filter(k => (DECISIONS[k].age || 1) <= n && (!DECISIONS[k].terrain || DECISIONS[k].terrain.includes(p.terrain)) && !(p.anomalies ||= []).includes(k));
    if (!pool.length) continue;
    const w = (k) => (DECISIONS[k].age === n ? 3 : 1), total = pool.reduce((s, k) => s + w(k), 0);
    let x = pick * total, k = pool[pool.length - 1];
    for (const c of pool) { x -= w(c); if (x <= 0) { k = c; break; } }
    p.anomalies.push(k); added++;
  }
  if (added) log(state, null, `Something stirs in ${added} provinces as the age turns; surveyors will find it.`, true);
  return added;
}

// ANO-01: at least three anomalies within five provinces of every capital.
export function guaranteeNearCapitals(state) {
  const rng = makeLocalRng(hashString('anomalies:capitals:' + state.seed));
  for (const civ of state.civs) {
    const dist = new Map([[civ.capital, 0]]), q = [civ.capital];
    for (let i = 0; i < q.length; i++) for (const nb of state.provinces[q[i]].neighbors) {
      if (dist.has(nb) || dist.get(q[i]) >= 5) continue;
      dist.set(nb, dist.get(q[i]) + 1); q.push(nb);
    }
    const near = q.map(id => state.provinces[id]);
    let count = near.reduce((s, p) => s + (p.anomalies || []).length, 0);
    for (const p of near) {
      if (count >= 3) break;
      if (p.id === civ.capital || !room(state, p)) continue;
      const k = pickAnomaly(rng, p, 1);
      if (k) { (p.anomalies ||= []).push(k); count++; }
    }
  }
}

// RES-02: a field that has exhausted its ordinary knowledge turns to targeted investigation.
// Its scholars comb old records and travellers' tales; each finished investigation traces a new
// anomaly (weighted by the age) to land the realm knows, to be surveyed like any other.
export const INVESTIGATION = { cost: 300 };
export function investigate(state, civ, field, work) {
  const r = civ.research[field];
  r.investigation = (r.investigation || 0) + work;
  if (r.investigation < INVESTIGATION.cost) return null;
  r.investigation -= INVESTIGATION.cost;
  const n = currentAge(state);
  const rng = makeLocalRng(hashString(`lead:${state.seed}:${civ.id}:${field}:${state.day}`));
  // nearest known land first: own provinces, then their neighbours
  const own = state.provinces.filter(p => p.owner === civ.id);
  const ring = [...new Set(own.flatMap(p => p.neighbors))].map(id => state.provinces[id]).filter(p => p.owner !== civ.id && civ.knowledge[p.id] >= 1);
  const cands = [...own, ...ring].filter(p => room(state, p));
  if (!cands.length) return null;
  const p = cands[Math.floor(rng() * cands.length)];
  const k = pickAnomaly(rng, p, n);
  if (!k) return null;
  (p.anomalies ||= []).push(k);
  (civ.leads ||= []).push({ prov: p.id, day: state.day, field });
  log(state, civ.id, `Your scholars' investigations point to something hidden in ${p.name}. Survey it to learn more.`);
  notify(state, civ.id, { kind: 'lead', prov: p.id, field });
  return p.id;
}
