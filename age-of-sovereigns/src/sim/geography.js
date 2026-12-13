// WGN-02 · Guided Procedural Geography.
//
// Not a planet simulation: a generator with the look of natural geography and the strategic
// qualities of a designed map. Recognisable structures first (a shape of world, archetypes inspired
// by real places, mountain ranges drawn as ridge paths with passes), procedural variation after.
// Seven modules under geo/, run in order:
//   01 land.js         GeographyGenerator   landmasses, archetypes, ranges, elevation
//   02 hydro.js        HydrologyGenerator   drainage, lakes, river systems, named rivers
//   03 climate.js      ClimateGenerator     temperature, rain, rain shadows, dry bands, biomes
//   04 provinces.js    ProvinceGenerator    terrain-aware provinces, each with a reason to exist
//   05 connections.js  ConnectionGenerator  borders vs movement, passes, straits, strategic value
//   06 population.js   WorldPopulationGenerator  names, regions, seas, heartland starts, facts
//   07 validate.js     WorldValidator       hard rules and quality scores
// A pure function of (seed, size, topology, attempt, params): the raster is rebuilt on load.
// Worlds made by the stage-one generator (no state.worldGen) are rebuilt by geography_v1.js.

import { makeLocalRng, hashString } from './rng.js';
import { TERRAIN } from './data.js';
import { geoKey, takeBuilt } from './geocache.js';
import { components, rootName } from './geo/util.js';
import { TOPOLOGIES, TOPOLOGY_ORDER, ARCHETYPES, makeLand } from './geo/land.js';
import { makeClimate, makeBiomes, TN } from './geo/climate.js';
import { makeHydrology, traceRivers } from './geo/hydro.js';
import { makeProvinces, provinceFeatures, FEATURES } from './geo/provinces.js';
import { makeConnections, analyseStrategy, closureCost, CROSSING, crossTravel } from './geo/connections.js';
import { nameLandmasses, makeRegions, makeSeas, placeRealms, placeFacts } from './geo/population.js';
import { scoreWorld, SCORE_LABELS } from './geo/validate.js';

export { TOPOLOGIES, TOPOLOGY_ORDER, ARCHETYPES, CROSSING, crossTravel, placeRealms, placeFacts, scoreWorld, SCORE_LABELS, FEATURES };
export const WORLD_GEN = 3; // 3: WGN-03, no land bridges between continents, natural edges and biomes
export const VALUE_LABELS = { economic: 'Economic', defensive: 'Defensive', commercial: 'Commercial', logistical: 'Logistical' };

const DEF_BASE = { mountains: 55, hills: 35, marsh: 30, forest: 20, desert: 15, tundra: 15, plains: 5 };

// dims: { w, h, provinces, seas }. params (the World Forge): { land, mountains, archetypes, crest, lakeDepth }.
// Returns { ok: false, why, stage } when this attempt is unusable.
export function buildGeography(seed, dims, topology, attempt, params = {}, gen = WORLD_GEN) {
  const topo = TOPOLOGIES[topology] ? topology : 'continents';
  // built already (by a background worker): the same result, without the wait
  if (!params || !Object.keys(params).length) { const hit = takeBuilt(geoKey(seed, dims, topo, attempt, gen)); if (hit) return hit; }
  const W = dims.w, H = dims.h, N = W * H, P = dims.provinces;
  const rng = makeLocalRng(hashString(`geo2:${topo}:${seed}:${attempt}`));
  const fail = (why, stage) => ({ ok: false, why, stage });

  // 01 land
  const civs = dims.civs || 4;
  const L = makeLand(rng, topo, W, H, P, { civs, ...params }, gen);
  if (L.landArea < N * (params.land ?? TOPOLOGIES[topo].land) * 0.6) return fail('too little land', 'land');
  if (L.lc.count > P / 2) return fail('the land breaks into too many pieces', 'land');
  // 03a climate (the rain the rivers need)
  const C = makeClimate(rng, W, H, L);
  // 02 hydrology (lakes are carved out of the land)
  const Hy = makeHydrology(rng, W, H, L, C, L.landArea / P, params);
  const land = L.land;
  {
    const lc = components(land, W, H, 1), minIsland = Math.max(60, (L.landArea / P) * 0.3);
    for (let c = 0; c < N; c++) if (land[c] && lc.sizes[lc.comp[c]] < minIsland) land[c] = 0;
    L.lc = components(land, W, H, 1);
  }
  // 03b biomes
  const ter = makeBiomes(W, H, L, C, Hy);
  // the sea: water that reaches the edge of the map, or a body too large to be a lake
  let landArea = 0; for (let c = 0; c < N; c++) landArea += land[c];
  const meanArea = landArea / P;
  const wm = new Uint8Array(N); for (let c = 0; c < N; c++) wm[c] = land[c] ? 0 : 1;
  const wc = components(wm, W, H, 1), seaMin = Math.max(1200, meanArea * 1.5);
  const isSea = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (wm[c] && (wc.edge[wc.comp[c]] || wc.sizes[wc.comp[c]] >= seaMin)) isSea[c] = 1;

  // 04 provinces
  const Pv = makeProvinces(rng, W, H, P, L, Hy, C, ter, isSea);
  if (!Pv.ok) return { ...Pv, stage: 'provinces' };
  const { provinces, cells, border, Tr } = Pv;
  // early rejection: a world without room for the realms' capitals is dropped before the costly steps
  {
    const lmS = {}; for (const p of provinces) lmS[p.landmass] = (lmS[p.landmass] || 0) + 1;
    const fertile = provinces.filter(p => TERRAIN[p.terrain].farm + (p.river ? 2 : 0) >= 3 && !['mountains', 'desert', 'tundra'].includes(p.terrain) && lmS[p.landmass] >= Math.min(5, Math.ceil(P / 10))).length;
    if (fertile < civs * 2) return fail('too few fertile heartlands', 'provinces');
  }
  for (const f of L.features) {
    if (f.kind === 'basin') { f.provs = []; for (const p of provinces) if (Math.hypot(p.lx - f.x, p.ly - f.y) < f.r * 0.8 && p.terrain !== 'mountains') { p._basin = true; f.provs.push(p.id); } }
    if (f.kind === 'isthmus') { const c = Math.round(f.y) * W + Math.round(f.x); if (cells[c] >= 0) provinces[cells[c]]._isthmus = true; }
  }

  // 05 connections
  const Cn = makeConnections(W, H, provinces, cells, L, Hy, Tr, isSea, params);
  if (!Cn.ok) return { ...Cn, stage: 'connections' };
  const lmSize = {}; for (const p of provinces) lmSize[p.landmass] = (lmSize[p.landmass] || 0) + 1;
  provinceFeatures(provinces, L, lmSize);

  // 06 the names of the land
  const landmasses = nameLandmasses(rng, provinces, L.lc.count, P);
  const regions = makeRegions(rng, provinces, P, W, H);
  const seaInfo = makeSeas(rng, W, H, cells, provinces, dims.seas, meanArea);
  const roots = new Set();
  const rv = traceRivers(W, H, land, cells, Hy, Tr, () => `${rootName(rng, roots)} River`);
  for (const r of rv.named) for (const id of r.provs) if (!provinces[id].riverName && provinces[id].river) provinces[id].riverName = r.name;

  // 05b strategic value: from the routes, not from tags
  const st = analyseStrategy(provinces);
  for (const p of provinces) {
    const sv = Math.round(100 * Math.sqrt(st.nodeB[p.id] / st.maxB));
    p.strategic = sv;
    const walls = p.borders.length - p.borders.filter(n => p.neighbors.includes(n)).length;
    p.value = {
      economic: Math.min(100, p.capacity * 8 + (p.river ? 10 : 0)),
      defensive: Math.min(100, DEF_BASE[p.terrain] + Math.max(0, 5 - p.neighbors.length) * 8 + (lmSize[p.landmass] <= 2 ? 20 : 0) + walls * 4),
      commercial: Math.min(100, (p.coastal ? 25 : 0) + (p._harb >= 0.75 ? 20 : 0) + (p.river ? 15 : 0) + (p.feature === 'delta' ? 15 : 0) + Math.round(sv * 0.35)),
      logistical: sv,
    };
  }
  const nKey = Math.max(4, Math.round(P / 14));
  const usedNames = new Set();
  const crossName = (c) => {
    const A = provinces[c.a], B = provinces[c.b], hi = A.elev >= B.elev ? A : B;
    const nm = c.kind === 'pass' ? `${hi.name} Pass` : c.kind === 'strait' ? `Straits of ${A.name}` : c.kind === 'river' ? `${A.name} Bridge` : c.kind === 'sea' ? `${A.name} Passage` : `${A.name} Gap`;
    if (!usedNames.has(nm)) return nm;
    const alt = c.kind === 'strait' ? `Straits of ${B.name}` : `${B.name} ${nm.split(' ').pop()}`;
    return usedNames.has(alt) ? `${nm} ${usedNames.size}` : alt;
  };
  // a crossing is key when much traffic uses it and going round is long (or impossible)
  const keyCrossings = st.crossings.filter(c => c.detour >= 2.5).slice(0, nKey).map((c, i) => {
    const name = crossName(c); usedNames.add(name);
    const out = { a: c.a, b: c.b, kind: c.kind, name, flow: Math.round(c.flow * 100), detour: Math.round(c.detour * 10) / 10 };
    if (i < 5) { const cc = closureCost(provinces, c.a, c.b); out.closed = Math.round(cc.extra * 1000) / 10; if (cc.cut) out.cuts = true; }
    return out;
  });
  const hubs = [...provinces].sort((a, b) => b.strategic - a.strategic || a.id - b.id).slice(0, nKey).map(p => p.id);

  // landmarks at three scales
  const landmarks = [];
  const near = (x, y) => { let b = -1, bd = Infinity; for (const p of provinces) { const d = (p.lx - x) ** 2 + (p.ly - y) ** 2; if (d < bd) { bd = d; b = p.id; } } return b; };
  L.ranges.forEach((R, id) => {
    const ps = provinces.filter(p => p.range === id).map(p => p.id);
    if (!ps.length) return;
    const mid = R.pts[Math.floor(R.pts.length / 2)];
    landmarks.push({ kind: 'range', scale: 'continental', name: R.name, provinces: ps, x: mid.x, y: mid.y, passes: keyCrossings.filter(k => k.kind === 'pass' && (ps.includes(k.a) || ps.includes(k.b))).map(k => k.name) });
  });
  for (const r of rv.named) landmarks.push({ kind: 'river', scale: 'regional', name: r.name, provinces: r.provs, x: r.mouth % W, y: (r.mouth / W) | 0 });
  for (const lk of Hy.lakes) if (lk.cells >= 120 && !land[Math.round(lk.y) * W + Math.round(lk.x)]) landmarks.push({ kind: 'lake', scale: 'regional', name: `Lake ${rootName(rng, roots)}`, provinces: [near(lk.x, lk.y)], x: lk.x, y: lk.y });
  for (const f of L.features) {
    if (f.kind === 'barrier') continue; // the range itself is listed
    const id = near(f.x, f.y), nm = rootName(rng, roots);
    const name = { peninsula: `The ${nm} Peninsula`, islands: `The ${nm} Isles`, inlandsea: f.strait ? `The ${nm} Sea` : `Lake ${nm}`, basin: `The ${nm} Basin`, isthmus: `The Isthmus of ${nm}`, rivervalley: `The ${nm} Valley`, heartland: `The ${nm} Heartland` }[f.kind];
    if (!name) continue;
    const ps = f.kind === 'basin' ? f.provs || [] : f.kind === 'islands' ? [...new Set(f.pts.map(q => cells[Math.round(q.y) * W + Math.round(q.x)]).filter(v => v >= 0))] : [id];
    landmarks.push({ kind: f.kind, scale: 'regional', name, provinces: ps.length ? ps : [id], x: f.x, y: f.y });
  }
  for (const k of keyCrossings) landmarks.push({ kind: 'crossing', scale: 'provincial', name: k.name, provinces: [k.a, k.b], x: (provinces[k.a].lx + provinces[k.b].lx) / 2, y: (provinces[k.a].ly + provinces[k.b].ly) / 2 });
  for (const p of provinces) if (['oasis', 'harbour', 'delta'].includes(p.feature)) landmarks.push({ kind: p.feature, scale: 'provincial', name: p.name, provinces: [p.id], x: p.lx, y: p.ly });

  // shape of the provinces, for the validator
  const compactness = provinces.reduce((a, p) => a + p._perim / (2 * Math.sqrt(Math.PI * p.area)), 0) / P;
  for (const p of provinces) { delete p._harb; delete p._mouth; delete p._perim; delete p._basin; delete p._isthmus; }

  const eMin = L.T.eMin, eMax = L.T.eMax, en = new Float32Array(N), tcell = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (land[c]) { en[c] = (L.elev[c] - eMin) / (eMax - eMin || 1); tcell[c] = ter[c] + 1; }
  const geo = {
    w: W, h: H, cells, border, seaCells: seaInfo.seaCells, seaDist: seaInfo.dist, elev: en, rivers: rv.rivers, lanes: Cn.lanes, topology: topo,
    // for the World Forge's layers
    ter: tcell, walls: Cn.walls, riverNames: rv.named.map(r => r.name), ranges: L.ranges.map(R => ({ name: R.name, kind: R.kind, pts: R.pts })),
    features: L.features.map(f => ({ kind: f.kind, x: f.x, y: f.y })), lake: Hy.lake, rain: C.rain, temp: C.temp,
  };
  return {
    ok: true, provinces, geo, seas: seaInfo.seas, regions, landmasses,
    strategy: { crossings: keyCrossings, hubs }, landmarks, stats: { compactness, terrain: TN },
  };
}
