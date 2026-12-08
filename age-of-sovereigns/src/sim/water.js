// NOD-01, second slice: water by river basin. Rain falls on every province and runs downhill
// to the sea; rivers carry what the land above them did not use. Each month the world's
// basins are worked from the headwaters down: every town draws from its river (or its local
// streams), its wells and any aqueduct, households first, then fields and workshops. What is
// drawn but not consumed flows on, so a thirsty city upstream leaves less for the farms below.
// Droughts are slow conditions of a whole basin, not single-month dice.
import { waterPledge } from './accords.js';
import { BUILDINGS } from './data.js';
import { rand } from './rng.js';
import { log, dateOf } from './sim.js';

export const WATER = {
  runoff: 600,          // per point of rain, for a province of the mean area, per month
  riverShare: 0.8,      // a river town may draw this share of the river and its own runoff
  streamShare: 0.6,     // a town without a river: springs and streams catch this share
  ground: 4000,         // every town has some groundwater
  spring: 3000,         // and a town away from any river grew up around its springs
  well: 3000,           // each well adds this much
  wellMax: 2,
  aqueduct: 8000,       // the most an aqueduct carries from a neighbouring river
  aqueductShare: 0.3,   // and never more than this share of that river's flow
  lake: 10000,
  oasis: 4000,
  classicInflow: 8000,  // maps without heights: a river brings water from beyond the province
  perPerson: 0.8,       // households, per resident
  irrigation: 3000,     // per staffed farm district in fully dry land
  industry: { workshop: 1500, smithy: 1500, factory: 3000, mine: 800, colliery: 800 },
  consume: { H: 0.3, I: 0.8, W: 0.2 }, // the rest returns to the river
  // the northern year: thaw and spring rain, dry high summer
  season: [1.1, 1.15, 1.2, 1.1, 1.0, 0.85, 0.7, 0.65, 0.8, 0.95, 1.05, 1.1],
  droughtChance: 0.003, // per basin per month
};
// rain where the map has none (classic maps): on the same scale as the generator's 0..100
const TERRAIN_RAIN = { plains: 30, forest: 45, hills: 30, mountains: 40, marsh: 60, desert: 5, tundra: 20 };

// land the map calls farmland or forest holds water whatever the rain gauge says (heartland
// lowlands are farmland by design): fertile terrain sets a floor on the moisture
const TERRAIN_FLOOR = { plains: 25, forest: 40, hills: 20, mountains: 20, marsh: 50, desert: 0, tundra: 15 };
export const rainOf = (p) => (p.rain == null ? TERRAIN_RAIN[p.terrain] ?? 30 : Math.max(p.rain, TERRAIN_FLOOR[p.terrain] ?? 0));
// how much a farm here needs watering: 0 in wet land, up to 0.9 in desert
export function dryness(p) {
  if (p.terrain === 'marsh') return 0;
  const d = Math.max(0, Math.min(0.9, (35 - rainOf(p)) / 35));
  return p.terrain === 'desert' ? Math.max(0.7, d) : d;
}

// ---- basins: derived from the map's heights, once per world (pure function of the provinces)
const CACHE = new WeakMap();
export function basins(state) {
  const P = state.provinces;
  let b = CACHE.get(P);
  if (b) return b;
  const heights = P.some(p => p.elev != null);
  const down = P.map(p => {
    if (!heights) return -1;
    let best = -1, be = p.elev;
    for (const n of p.borders || p.neighbors) {
      const q = P[n];
      if (!q || q.elev == null || (p.landmass != null && q.landmass !== p.landmass)) continue;
      if (q.elev < be || (q.elev === be && best >= 0 && n < best)) { best = n; be = q.elev; } // strictly downhill (be starts at p.elev)
    }
    return best;
  });
  const root = P.map((p, i) => { let k = i; while (down[k] >= 0) k = down[k]; return k; });
  // headwaters first: by height, then id
  const order = P.map((p, i) => i).sort((a, c) => heights ? (P[c].elev - P[a].elev) || a - c : a - c);
  const members = {};
  for (let i = 0; i < P.length; i++) (members[root[i]] ||= []).push(i);
  const names = {};
  for (const r in members) {
    const cnt = {};
    for (const i of members[r]) if (P[i].riverName) cnt[P[i].riverName] = (cnt[P[i].riverName] || 0) + (P[i].area || 1);
    const best = Object.entries(cnt).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0];
    names[r] = best ? `the ${best[0]} basin` : members[r].length > 1 ? `the ${P[r].name} basin` : `${P[r].name}`;
  }
  const areas = P.map(p => p.area).filter(a => a > 0);
  const meanArea = areas.length ? areas.reduce((s, a) => s + a, 0) / areas.length : 0;
  b = { down, root, order, members, names, meanArea, heights };
  CACHE.set(P, b);
  return b;
}
export const basinName = (state, pid) => { const b = basins(state); return b.names[b.root[pid]]; };

// Households first; what is left is shared by fields and workshops in proportion to need.
export function allocate(supply, H, I, W) {
  const gH = Math.min(H, supply);
  const rest = supply - gH, other = I + W;
  const k = other > 0 ? Math.min(1, rest / other) : 1;
  return { H: gH, I: I * k, W: W * k, unmet: H + I + W - gH - (I + W) * k };
}

const count = (p, t) => p.settlement ? p.settlement.buildings.filter(b => b.type === t && !(b.down > 0)).length : 0;
function demands(p) {
  if (!p.settlement || !p.pop) return { H: 0, I: 0, W: 0 };
  let farms = 0, W = 0;
  for (const b of p.settlement.buildings) {
    if (b.type === 'farm') farms += b.fulfil ?? 1;
    else if (WATER.industry[b.type]) W += WATER.industry[b.type];
  }
  return { H: p.pop.civilians * WATER.perPerson, I: farms * WATER.irrigation * dryness(p), W };
}
function localRunoff(state, p, b, month, drought) {
  const area = b.meanArea && p.area ? Math.max(0.4, Math.min(2.5, p.area / b.meanArea)) : 1;
  return WATER.runoff * rainOf(p) * area * WATER.season[month] * drought * (p.rain2 && p.rain2.until > state.day ? 2 : 1); // ASP-2: Summon Rain
}
export function droughtOf(state, pid) {
  const d = state.droughts?.[basins(state).root[pid]];
  return d && d.until > state.day ? d : null;
}

// Once a month, before the realms settle their accounts.
export function monthlyWater(state) {
  const P = state.provinces, b = basins(state);
  const month = dateOf(state.day).month;
  state.droughts ||= {};
  // droughts begin and end by basin (separate stream: other dice are untouched)
  for (const r of Object.keys(b.members).map(Number).sort((x, y) => x - y)) {
    const d = state.droughts[r];
    const owners = () => [...new Set(b.members[r].map(i => P[i]).filter(q => q.settlement && q.owner != null).map(q => q.owner))].sort((x, y) => x - y);
    if (d && d.until <= state.day) {
      delete state.droughts[r];
      for (const o of owners()) log(state, o, `The drought in ${b.names[r]} has broken: rivers and wells fill again.`);
    } else if (!d && rand(state, 'water') < WATER.droughtChance) {
      const f = Math.round((0.5 + 0.2 * rand(state, 'water')) * 100) / 100;
      const months = 6 + Math.floor(rand(state, 'water') * 13);
      state.droughts[r] = { f, start: state.day, until: state.day + months * 30 };
      for (const o of owners()) log(state, o, `Drought in ${b.names[r]}: the rains have failed and the rivers run at ${Math.round(f * 100)}%. It may last a year or more.`);
    }
  }
  // aqueducts: each draws from the neighbouring river that ran strongest last month
  const taps = {};
  for (const p of P) {
    if (!p.settlement || !count(p, 'aqueduct')) continue;
    let src = -1, best = 0;
    for (const n of p.neighbors) { const q = P[n]; const f = q.river ? (q.water?.flow || 0) : 0; if (f > best) { best = f; src = n; } }
    if (src >= 0) (taps[src] ||= []).push(p.id);
  }
  const inflow = new Float64Array(P.length), aqIn = {};
  for (const i of b.order) {
    const p = P[i];
    const d = state.droughts[b.root[i]], dr = d && d.until > state.day ? d.f : 1;
    const run = localRunoff(state, p, b, month, dr);
    const upstream = inflow[i] + (!b.heights && p.river ? WATER.classicInflow * WATER.season[month] * dr : 0);
    const surf = run + upstream;
    const surfAvail = surf * (p.river ? WATER.riverShare : WATER.streamShare);
    const extra = (p.settlement ? (WATER.ground + (p.river ? 0 : WATER.spring)) * dr + WATER.well * Math.min(WATER.wellMax, count(p, 'well')) : 0)
      + (p.lake ? WATER.lake * dr : 0) + (p.oasis ? WATER.oasis : 0) + (p.water?.aqNext || 0);
    const avail = surfAvail + extra;
    const dm = demands(p);
    // ORD-01: a court bound to share the water leaves part of its fields' and workshops' draw in the river
    if (dr < 1 && p.owner != null && state.accords?.length) { const k = 1 - waterPledge(state, p, b.root[i]); dm.I *= k; dm.W *= k; }
    const g = allocate(avail, dm.H, dm.I, dm.W);
    const drawn = g.H + g.I + g.W;
    const used = g.H * WATER.consume.H + g.I * WATER.consume.I + g.W * WATER.consume.W;
    // consumption falls on the river in proportion to what it supplied; returns flow on
    // (drawn from the river and not consumed goes back; groundwater drawn and not consumed joins it)
    const s = avail > 0 ? surfAvail / avail : 0;
    let flow = Math.max(0, surf - used * s + (drawn - used) * (1 - s));
    // aqueducts carry their share away (delivered next month)
    if (taps[i]) {
      const each = Math.min(WATER.aqueduct, flow * WATER.aqueductShare / taps[i].length);
      for (const t of taps[i]) { aqIn[t] = (aqIn[t] || 0) + each; flow -= each; }
    }
    if (b.down[i] >= 0) inflow[b.down[i]] += flow;
    const r2 = (x) => Math.round(x * 100) / 100;
    p.water = p.settlement ? {
      flow: Math.round(flow), sup: Math.round(avail), H: Math.round(dm.H), I: Math.round(dm.I), W: Math.round(dm.W),
      fH: dm.H ? r2(g.H / dm.H) : 1, fI: dm.I ? r2(g.I / dm.I) : 1, fW: dm.W ? r2(g.W / dm.W) : 1, dry: r2(dryness(p)),
      river: Math.round(surfAvail), up: Math.round(upstream), extra: Math.round(extra), aq: Math.round(p.water?.aqNext || 0),
    } : { flow: Math.round(flow) };
  }
  for (const k in aqIn) P[k].water.aqNext = Math.round(aqIn[k]);
}

// ---- effects read by the monthly settlement
export const waterFarm = (p) => { const w = p.water; return w && w.fI != null ? 1 - (w.dry || 0) * (1 - w.fI) : 1; };
export const waterWork = (p, type) => { const w = p.water; return w && w.fW != null && WATER.industry[type] ? 0.5 + 0.5 * w.fW : 1; };
export const waterHome = (p) => (p.water && p.water.fH != null ? p.water.fH : 1);

// what limits a town's water, and what could help (shown in the province panel)
export function waterReport(state, civ, p) {
  const w = p.water;
  if (!w || w.fH == null) return null;
  const short = w.fH < 0.999 || w.fI < 0.9 || w.fW < 0.9;
  const causes = [], actions = [];
  const d = droughtOf(state, p.id);
  if (d) causes.push(`Drought in ${basinName(state, p.id)}: water at ${Math.round(d.f * 100)}% until about ${Math.max(1, Math.round((d.until - state.day) / 30))} months from now.`);
  const up = basins(state).order.filter(i => basins(state).down[i] === p.id).map(i => state.provinces[i]).filter(q => q.water && q.water.H != null && (q.water.H + q.water.I + q.water.W) > 0);
  if (short && p.river && up.length) causes.push(`Towns upstream (${up.map(q => q.name).join(', ')}) draw from the same river.`);
  if (short && !p.river) causes.push('No river: the town lives on springs, streams and wells.');
  if (short && w.I > w.H) causes.push('Fields in dry land need irrigation more than the town needs drink.');
  if (short) {
    const wells = count(p, 'well');
    if (wells < WATER.wellMax) actions.push(`Dig a well: +${WATER.well.toLocaleString('en')} a month.`);
    if (!count(p, 'aqueduct') && p.neighbors.some(n => state.provinces[n].river)) actions.push(civ.known?.[BUILDINGS.aqueduct.needs] != null
      ? `Build an aqueduct from the neighbouring river: up to ${WATER.aqueduct.toLocaleString('en')} a month.`
      : `An aqueduct (needs Masonry) could bring water from the neighbouring river.`);
    if (w.I > 0 && w.fI < 0.9) actions.push('Fewer farm districts here, or farms in wetter land, ask less water.');
  }
  return { short, causes, actions };
}
