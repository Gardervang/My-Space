// Environmental influence (ENV-01, ch. 8). Every province holds sparse intensities
// (0–100) for Verdant, Deathly and Industrial. Each intensity is sustained by
// recorded sources; it changes once a year (staggered by province) by
//   Δ = source pressure + spillover − resistance − natural decay, clamped −6…+4.
// Effects act through existing systems (habitability, method eligibility, farm
// output, construction cost, happiness, births), never as free resources.

import { longNightAt, MORTALITY } from './victories.js';
import { INFLUENCES, INFLUENCE_ORDER, OPPOSED, STAGES, HYBRIDS, ENV, ENV_ACTORS, BUILDINGS } from './data.js';
import { staffing, fulfilOf, log, post } from './sim.js';

const r1 = (x) => Math.round(x * 10) / 10;

export function envOf(p, kind) { return (p.env && p.env[kind]) || 0; }
export function stageOf(p, kind) { return (p.envStage && p.envStage[kind]) || 0; }

// Stage with 5-point hysteresis: a stage is lost only 5 points below its threshold.
export function computeStage(value, prev = 0) {
  let st = 0;
  for (let i = STAGES.length - 1; i > 0; i--) if (value >= STAGES[i].min) { st = i; break; }
  if (st < prev && value >= STAGES[prev].min - ENV.hysteresis) return prev;
  return st;
}

// Recorded sources in a province: staffed institutions, methods, local actors and
// hosts of the dead. Pressure scales with staffing.
export function envSources(state, p) {
  const out = [];
  if (p.envActor) {
    const a = ENV_ACTORS[p.envActor];
    out.push({ kind: a.kind, pressure: a.pressure, label: a.label, owner: null });
  }
  if (state.crisis && state.crisis.provs.includes(p.id)) out.push({ kind: 'verdant', pressure: 3, label: 'The Weeping Forest', owner: null });
  const wc = state.reckoning?.crisis;
  if (wc && (wc.stage === 'raging' || wc.stage === 'waning')) {
    const kind = { deathless: 'deathly', reclaimed: 'verdant' }[wc.kind];
    if (kind && (wc.sources.some(x => x.prov === p.id) || wc.taint.includes(p.id))) out.push({ kind, pressure: wc.sources.some(x => x.prov === p.id) ? 4 : 2, label: 'The Reckoning', owner: null });
  }
  if (p.blight && p.blight.until > state.day) out.push({ kind: 'deathly', pressure: 2, label: `A cursed place (${p.blight.label})`, owner: null }); // DRD-01
  if (longNightAt(state, p.id)) out.push({ kind: 'deathly', pressure: MORTALITY.pressure, label: 'The Long Night', owner: null });
  if (p.settlement) {
    const st = staffing(p);
    for (const b of p.settlement.buildings) {
      const def = BUILDINGS[b.type];
      const m = def.methods[b.method] || def.methods.traditional;
      const env = { ...(def.env || {}), ...(m.env || {}) };
      const f = Math.min(1, (st.get(b.id) ?? 0) * fulfilOf(b));
      for (const k in env) if (f > 0.05) out.push({ kind: k, pressure: r1(env[k] * f), label: m.env ? `${def.label} (${m.label})` : def.label, owner: p.owner });
    }
    const undead = p.pop?.undead || 0;
    if (undead >= 300) out.push({ kind: 'deathly', pressure: Math.min(2, r1(undead / 1500)), label: 'Reanimated labourers', owner: p.owner });
  }
  return out;
}

export function sourcePressure(sources, kind) {
  return r1(sources.filter(s => s.kind === kind).reduce((a, s) => a + s.pressure, 0));
}

// Passive and funded resistance (ch. 8): staffed ordinary farms resist Verdant;
// a restoration project resists its chosen influence.
export function resistance(state, p, kind) {
  const items = [];
  if (kind === 'verdant' && p.settlement) {
    const st = staffing(p);
    if (p.settlement.buildings.some(b => b.type === 'farm' && b.method !== 'arcane' && (st.get(b.id) ?? 0) > 0.5)) items.push(['Ploughed fields', ENV.farmResistance]);
  }
  if (p.restore && p.restore.kind === kind && p.restore.paid) items.push(['Restoration project', ENV.restorePressure]);
  return items;
}

function barrier(a, b) {
  return a.terrain === 'mountains' || b.terrain === 'mountains' ? 0.5 : 1;
}

// Spillover into p from neighbours at 50+ in a self-propagating type, capped at 2.
export function spillover(state, p, kind, sourceCache) {
  const inf = INFLUENCES[kind];
  if (!inf.spreads) return 0;
  let s = 0;
  for (const n of p.neighbors) {
    const q = state.provinces[n];
    const I = envOf(q, kind);
    if (I < 50) continue;
    if (inf.spreads === 'sourced' && !sourcePressure(sourceCache(q), kind)) continue;
    s += ENV.spillRate * (I - 50) * barrier(p, q);
  }
  return Math.min(ENV.spillCap, r1(s));
}

// The full annual change for one province, itemised for the interface and tests.
export function envForecast(state, p, cache = new Map()) {
  const src = (q) => { if (!cache.has(q.id)) cache.set(q.id, envSources(state, q)); return cache.get(q.id); };
  const sources = src(p);
  const out = {};
  for (const kind of INFLUENCE_ORDER) {
    const own = sourcePressure(sources, kind);
    const opp = OPPOSED[kind] ? sourcePressure(sources, OPPOSED[kind]) : 0;
    const pressure = Math.max(0, r1(own - opp / 2));
    const spill = spillover(state, p, kind, src);
    const res = resistance(state, p, kind);
    const resTotal = res.reduce((a, [, v]) => a + v, 0);
    // Decay applies only with no local source and no incoming spread.
    const decay = own > 0 || spill > 0 ? 0 : INFLUENCES[kind].decay;
    const raw = r1(pressure + spill - resTotal - decay);
    const delta = Math.max(ENV.clampDown, Math.min(ENV.clampUp, raw));
    const cur = envOf(p, kind);
    if (!cur && delta <= 0 && !own) continue;
    out[kind] = { cur, own, opp: r1(opp / 2), pressure, spill, res, decay, raw, delta, next: Math.max(0, Math.min(100, r1(cur + delta))) };
  }
  return out;
}

// Monthly hook: provinces whose id matches the month update this month (staggered).
export function monthlyEnvironment(state, month) {
  const cache = new Map();
  const due = state.provinces.filter(p => p.id % 12 === month);
  // compute first, then apply, so neighbours in the same batch read last year's values
  const plans = due.map(p => [p, envForecast(state, p, cache)]);
  for (const [p, f] of plans) applyForecast(state, p, f);
}

export function applyForecast(state, p, f) {
  for (const kind of INFLUENCE_ORDER) {
    const e = f[kind];
    if (!e) continue;
    p.env ||= {}; p.envStage ||= {};
    const prevStage = stageOf(p, kind);
    if (e.next <= 0) { delete p.env[kind]; delete p.envStage[kind]; }
    else { p.env[kind] = e.next; p.envStage[kind] = computeStage(e.next, prevStage); }
    const st = stageOf(p, kind);
    if (p.owner !== null && st !== prevStage) {
      const word = st > prevStage ? 'has become' : 'has receded to';
      log(state, p.owner, `${INFLUENCES[kind].label} land in ${p.name} ${word} ${STAGES[st].name.toLowerCase()} (${Math.round(e.next)}).`);
    }
  }
  if (p.env && !Object.keys(p.env).length) { delete p.env; delete p.envStage; }
}

// Monthly cost of restoration projects; a month unpaid adds no resistance.
export function payRestoration(state, civ) {
  for (const p of state.provinces) {
    if (!p.restore || p.restore.civ !== civ.id) continue;
    if (p.owner !== civ.id) { delete p.restore; continue; }
    const c = ENV.restoreCost;
    const ok = Object.entries(c).every(([k, v]) => civ.stock[k] >= v);
    if (ok) for (const k in c) post(civ, k, -c[k], 'restoration');
    p.restore.paid = ok;
  }
}

// ------------------------------------------------------------------ stage effects
export function stageName(p, kind) { return STAGES[stageOf(p, kind)].name; }

// Habitability points lost by living communities (pollution, death-taint).
export function envHabDelta(p) {
  return -5 * stageOf(p, 'industrial') - 5 * stageOf(p, 'deathly');
}

// Output factor of one building run.
export function envOutputFactor(p, b, method) {
  const t = b.type;
  if (t === 'farm') {
    let f = 1 - 0.05 * stageOf(p, 'industrial') - 0.1 * stageOf(p, 'deathly');
    if (method !== 'arcane') f -= 0.1 * Math.max(0, stageOf(p, 'verdant') - 2);
    return Math.max(0.3, f);
  }
  if (t === 'forest' && method !== 'living' && stageOf(p, 'verdant') >= 2) return 1.25;
  if ((t === 'factory' || t === 'colliery') && stageOf(p, 'industrial') >= 2) return 1.1;
  return 1;
}

// Construction on Verdant land costs more (clearance, roots, regrowth).
export function envBuildMult(p) {
  const v = stageOf(p, 'verdant');
  return v >= 3 ? 1.5 : v >= 2 ? 1.25 : 1;
}

export function envHappiness(p) {
  const v = stageOf(p, 'verdant');
  return -3 * stageOf(p, 'industrial') - 4 * stageOf(p, 'deathly') + (v === 1 || v === 2 ? 2 : 0);
}

export function envGrowth(p) { return Math.max(0.2, 1 - 0.2 * stageOf(p, 'deathly')); }

// Undead labourers persist only where death-lore or Deathly land sustains them.
export function sustainsDead(p) {
  return stageOf(p, 'deathly') >= 1 || !!p.settlement?.buildings.some(b => b.type === 'ossuary');
}

export function methodEnvOk(p, m) {
  if (!m.envNeeds) return true;
  return Object.entries(m.envNeeds).every(([k, v]) => envOf(p, k) >= v);
}
export function methodEnvText(m) {
  return m.envNeeds ? Object.entries(m.envNeeds).map(([k, v]) => `${INFLUENCES[k].label} ${v}+`).join(', ') : '';
}

export function hybridName(p) {
  const present = INFLUENCE_ORDER.filter(k => envOf(p, k) >= 40).sort();
  if (present.length < 2) return null;
  return HYBRIDS[present.slice(0, 2).join('+')] || null;
}

export function dominantInfluence(p) {
  let best = null, v = 0;
  for (const k of INFLUENCE_ORDER) if (envOf(p, k) > v) { v = envOf(p, k); best = k; }
  return best;
}

