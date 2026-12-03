// World ages (GDD v1.6 ch. 2): a global historical label and a pacing mechanism, never a
// technological prerequisite. The calendar drives it deterministically. In the 400-year reference
// configuration ages II–V begin at years 50, 120, 200 and 275; a campaign of another length scales
// the windows proportionally (the 300-year Standard campaign: 38, 90, 150, 206; the 150-year
// vertical slice: 19, 45, 75, 103). An endless campaign follows the Standard windows.
//
// Age windows weight discovery and crisis opportunities. Each new age brings a wave of anomalies
// (ANO-01) into the world, weighted towards the kinds that belong to it, and the hidden crisis
// wakes within the Age of Discovery. Nothing is suppressed because the date is early: every kind
// of anomaly can still be found from the start.

import { chronicleAll } from './legacy.js';
import { makeLocalRng, hashString } from './rng.js';
import { DECISIONS, ANOMALY_KINDS } from './decisions.js';
import { log } from './sim.js';
import { notify } from './events.js';

export const AGE_REFERENCE = { years: 400, starts: [0, 50, 120, 200, 275] };
export const STANDARD_YEARS = 300;
export const AGES = [null,
  { name: 'Age of Mortals', short: 'I · Mortals', text: 'early communities, farming and bronze; rumours and ruins.' },
  { name: 'Age of Discovery', short: 'II · Discovery', text: 'unusual creatures, relics and unexplained phenomena emerge.' },
  { name: 'Age of Wonders', short: 'III · Wonders', text: 'extraordinary knowledge becomes institutional.' },
  { name: 'Age of Ascendancy', short: 'IV · Ascendancy', text: 'civilizations can overcome their original limits.' },
  { name: 'Age of Reckoning', short: 'V · Reckoning', text: 'world-changing powers and ambitions become possible.' },
];
// a wave: the share of provinces that gain an anomaly when an age begins (at most 4 each, ANO-01)
export const AGE_WAVE = { share: 0.15, maxPerProvince: 4, ownAge: 3, pastAge: 1.5 };

export function campaignYears(state) {
  const y = state.closure && state.closure.targetYear;
  return y > 0 ? y : STANDARD_YEARS;
}
// first year of each age, ages I–V (index 0–4)
export function ageStarts(state) {
  const k = campaignYears(state) / AGE_REFERENCE.years;
  return AGE_REFERENCE.starts.map(y => Math.round(y * k));
}
export function ageAt(state, day = state.day) {
  const s = ageStarts(state), y = day / 365;
  let a = 1;
  for (let i = 1; i < s.length; i++) if (y >= s[i]) a = i + 1;
  return a;
}
export const currentAge = (state) => state.age || ageAt(state);

export function monthlyAges(state) {
  const a = ageAt(state);
  state.age ||= 1;
  while (state.age < a) beginAge(state, state.age + 1);
}

function beginAge(state, n) {
  state.age = n;
  log(state, null, `The ${AGES[n].name} begins: ${AGES[n].text}`, true);
  chronicleAll(state, 'age', `The ${AGES[n].name}`, `The ${AGES[n].name} begins: ${AGES[n].text}`, { age: n }); // LEG-01
  if (state.civs[state.playerCiv]) notify(state, state.playerCiv, { kind: 'age', age: n });
  if (!(state.rules && state.rules.noEvents)) emergeAnomalies(state, n);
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
