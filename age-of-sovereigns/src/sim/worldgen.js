// Seeded world generation (ch. 3). Pure function of the seed: same seed → same map,
// same hidden facts. The raster is presentation geometry; province facts go into state.

import { makeLocalRng, hashString } from './rng.js';
import { ANCESTRIES } from './data.js';
import { buildGeography, placeRealms, placeFacts, scoreWorld, TOPOLOGIES, WORLD_GEN } from './geography.js';
import { buildGeography as buildGeographyV1 } from './geography_v1.js';
import { geoKey, getGeo } from './geocache.js';

// World sizes. 'small' is the first prototype map (old saves without a size use it, so their
// geography regenerates exactly); 'standard' is larger with about twice the provinces.
export const SIZES = {
  small: { w: 600, h: 400, provinces: 30, seas: 9 },
  standard: { w: 900, h: 600, provinces: 64, seas: 16 },
  // the vertical slice (GDD ch. 29): 150 provinces, 25 sea zones, eight civilizations
  vertical: { w: 1380, h: 920, provinces: 150, seas: 25, civs: 8 },
};
export const civCountFor = (size) => (SIZES[size] || SIZES.small).civs || 4;
let MAP_W = 600, MAP_H = 400, PROVINCE_COUNT = 30, SEA_MAX = 9, CIV_COUNT = 4;
function useSize(key) {
  const z = SIZES[key] || SIZES.small;
  MAP_W = z.w; MAP_H = z.h; PROVINCE_COUNT = z.provinces; SEA_MAX = z.seas; CIV_COUNT = z.civs || 4;
}

function valueNoise(rng, gw, gh) {
  const g = new Float32Array((gw + 1) * (gh + 1));
  for (let i = 0; i < g.length; i++) g[i] = rng();
  const W1 = gw + 1;
  // same arithmetic as before, without the inner closure (coordinates are never negative here)
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = x0 >= 0 ? x0 % gw : ((x0 % gw) + gw) % gw, xb = x0 + 1 >= 0 ? (x0 + 1) % gw : (((x0 + 1) % gw) + gw) % gw;
    const ya = y0 >= 0 ? y0 % gh : ((y0 % gh) + gh) % gh, yb = y0 + 1 >= 0 ? (y0 + 1) % gh : (((y0 + 1) % gh) + gh) % gh;
    const a = g[ya * W1 + xa], b = g[ya * W1 + xb], c = g[yb * W1 + xa], d = g[yb * W1 + xb];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function fbm(rng, octaves) {
  const layers = [];
  for (let o = 0; o < octaves; o++) {
    const cells = 4 * 2 ** o;
    layers.push({ n: valueNoise(rng, cells, Math.ceil(cells * MAP_H / MAP_W) + 1), cells, amp: 0.5 ** o });
  }
  const total = layers.reduce((s, l) => s + l.amp, 0);
  const fn = layers.map(l => l.n), cl = layers.map(l => l.cells), am = layers.map(l => l.amp), L = layers.length, MW = MAP_W;
  return (x, y) => {
    let v = 0;
    for (let i = 0; i < L; i++) v += fn[i]((x / MW) * cl[i], (y / MW) * cl[i]) * am[i];
    return v / total;
  };
}

// Simple binary heap for Dijkstra growth
class Heap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v; const topV = v[0], topK = k[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    this.lastKey = topK; return topV;
  }
  get size() { return this.k.length; }
}

const SYL_A = ['Ar', 'Bel', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ist', 'Kel', 'Lor', 'Mar', 'Nor', 'Os', 'Pel', 'Rav', 'Sal', 'Tor', 'Ul', 'Vey', 'Wen', 'Yr', 'Ash', 'Bryn', 'Cal', 'Dra', 'Ess', 'Gwen', 'Harn', 'Lys'];
const SYL_B = ['an', 'or', 'en', 'is', 'ow', 'ath', 'mer', 'ric', 'dal', 'wyn', 'mar', 'ost', 'el', 'ant', 'ung', 'iel'];
const SYL_C = ['mere', 'ford', 'holt', 'moor', 'reach', 'vale', 'crag', 'fell', 'wick', 'mark', 'dale', 'gate', 'barrow', 'heath', 'stead', 'marsh'];

function makeName(rng, used) {
  for (let t = 0; t < 50; t++) {
    const n = rng() < 0.5 ? rng.pick(SYL_A) + rng.pick(SYL_C) : rng.pick(SYL_A) + rng.pick(SYL_B) + (rng() < 0.4 ? rng.pick(SYL_C) : '');
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Province ' + used.size;
}

export const CIV_DEFS = [
  { name: 'Kingdom of Aldmere', short: 'Aldmere', color: '#3f6fa8', ancestry: 'human', heraldry: 'lion', path: 'conventional', authority: 'hereditary_monarchy', civics: ['rule_of_law', 'agrarian_commonwealth'], arms: { charge: 'lion', division: 'chief', tincture: 'or', chargeColor: 'or', shape: 'heater', motto: 'By right and by law' } },
  { name: 'Holds of Karak Dun', short: 'Karak Dun', color: '#a5473a', ancestry: 'dwarf', heraldry: 'hammer', path: 'industrial', authority: 'elective_monarchy', civics: ['mining_consortium', 'master_craftsmen'], arms: { charge: 'hammer', division: 'chequy', tincture: 'sable', chargeColor: 'or', shape: 'kite', motto: 'Stone remembers' } },
  { name: 'Free Cities of Vey', short: 'Vey', color: '#5f8a4a', ancestry: 'human', heraldry: 'tree', path: 'verdant', authority: 'merchant_republic', civics: ['merchant_guilds', 'regional_autonomy'], arms: { charge: 'tree', division: 'perBend', tincture: 'argent', chargeColor: 'argent', shape: 'round', motto: 'We grow' } },
  { name: 'Deepholt Compact', short: 'Deepholt', color: '#8f6bb0', ancestry: 'dwarf', heraldry: 'mountain', path: 'deathly', authority: 'theocracy', civics: ['ancestral_traditions', 'monastic_society'], arms: { charge: 'skull', division: 'chevron', tincture: 'sable', chargeColor: 'argent', shape: 'swallow', motto: 'Nothing is lost' } },
  // the vertical slice adds four more courts (only on maps with eight civilizations)
  { name: 'March of Ostrava', short: 'Ostrava', color: '#c08a2e', ancestry: 'human', heraldry: 'swords', path: 'martial', authority: 'military_autocracy', civics: ['standing_army', 'fortress_society'], arms: { charge: 'swords', division: 'pale', tincture: 'gules', chargeColor: 'argent', shape: 'heater', motto: 'Steel keeps faith' } },
  { name: 'Silverwood Court', short: 'Silverwood', color: '#2f8080', ancestry: 'elf', heraldry: 'moon', path: 'verdant', authority: 'hereditary_monarchy', civics: ['scholarly_society', 'divine_right'], arms: { charge: 'moon', division: 'plain', tincture: 'vert', chargeColor: 'argent', shape: 'round', motto: 'Before and after' } },
  { name: 'Hordes of Gragmar', short: 'Gragmar', color: '#b0546f', ancestry: 'orc', heraldry: 'wolf', path: 'martial', authority: 'tribal_confederation', civics: ['warrior_culture', 'frontier_rangers'], arms: { charge: 'wolf', division: 'perFess', tincture: 'sable', chargeColor: 'gules', shape: 'banner', motto: 'Blood and iron' } },
  { name: 'Marshes of Ssethka', short: 'Ssethka', color: '#6d7a2f', ancestry: 'lizardfolk', heraldry: 'eye', path: 'deathly', authority: 'theocracy', civics: ['court_intrigue', 'ancestral_traditions'], arms: { charge: 'eye', division: 'chevron', tincture: 'vert', chargeColor: 'or', shape: 'kite', motto: 'The cold remembers' } },
];

// `ancestries` (optional) overrides each starting realm's people, e.g. for a player-made faction;
// it only shapes the starting terrain, never the province geometry.
// `topology` (WGN-01): 'classic' is the original one-landmass generator, kept exactly for old saves
// and the reference test worlds; any other is a geography-first world (geography.js). `attempt`
// rebuilds the stored attempt of such a world when a save is loaded.
export function generateWorld(seed, ancestries = null, size = 'small', topology = 'classic', attempt = null, params = {}) {
  useSize(size);
  if (topology && topology !== 'classic' && TOPOLOGIES[topology]) return generateGeographic(seed, ancestries, size, topology, attempt, params);
  for (let attempt = 0; attempt < 40; attempt++) {
    const w = generateAttempt(seed, attempt, ancestries);
    if (w) return w;
  }
  throw new Error('worldgen: no valid world for seed ' + seed);
}

function generateAttempt(seed, attempt, ancestries) {
  const rng = makeLocalRng(hashString('world:' + seed + ':' + attempt));
  const W = MAP_W, H = MAP_H, N = W * H;

  // 1. Land mask: elliptical falloff + fBm, keep the largest connected landmass.
  const elev = fbm(rng, 5);
  const warp = fbm(rng, 3);
  const land = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const nx = (x / W - 0.5) * 2, ny = (y / H - 0.5) * 2;
    const d = Math.sqrt(nx * nx * 0.95 + ny * ny * 1.05);
    const v = elev(x, y) * 0.9 + warp(x * 1.7, y * 1.7) * 0.35 - d * 0.62;
    land[y * W + x] = v > 0.08 ? 1 : 0;
  }
  // largest component
  const comp = new Int32Array(N).fill(-1);
  let best = -1, bestSize = 0, cid = 0;
  const stack = [];
  for (let i = 0; i < N; i++) {
    if (!land[i] || comp[i] >= 0) continue;
    let size = 0; stack.push(i); comp[i] = cid;
    while (stack.length) {
      const c = stack.pop(); size++;
      const x = c % W, y = (c / W) | 0;
      if (x > 0 && land[c - 1] && comp[c - 1] < 0) { comp[c - 1] = cid; stack.push(c - 1); }
      if (x < W - 1 && land[c + 1] && comp[c + 1] < 0) { comp[c + 1] = cid; stack.push(c + 1); }
      if (y > 0 && land[c - W] && comp[c - W] < 0) { comp[c - W] = cid; stack.push(c - W); }
      if (y < H - 1 && land[c + W] && comp[c + W] < 0) { comp[c + W] = cid; stack.push(c + W); }
    }
    if (size > bestSize) { bestSize = size; best = cid; }
    cid++;
  }
  for (let i = 0; i < N; i++) land[i] = comp[i] === best ? 1 : 0;

  // 2. Province seeds: dart throwing on land with a shrinking minimum distance.
  const landCells = [];
  for (let i = 0; i < N; i++) if (land[i]) landCells.push(i);
  const seeds = [];
  let minD = Math.sqrt(bestSize / PROVINCE_COUNT) * 0.95;
  while (seeds.length < PROVINCE_COUNT) {
    let placed = false;
    for (let t = 0; t < 4000 && seeds.length < PROVINCE_COUNT; t++) {
      const c = rng.pick(landCells);
      const x = c % W, y = (c / W) | 0;
      if (seeds.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 >= minD * minD)) { seeds.push({ x, y, c }); placed = true; }
    }
    if (!placed || seeds.length < PROVINCE_COUNT) minD *= 0.92;
  }

  // 3. Grow provinces with noisy Dijkstra so borders are organic and contiguous.
  const cells = new Int16Array(N).fill(-1);
  const rough = fbm(rng, 4);
  const roughAt = new Float64Array(N).fill(NaN);
  const heap = new Heap();
  const K = PROVINCE_COUNT > 128 ? 256 : 128; // payload packing: cell * K + province
  seeds.forEach((s, i) => heap.push(0, s.c * K + i));
  const dist = new Float32Array(N).fill(Infinity);
  seeds.forEach(s => { dist[s.c] = 0; });
  while (heap.size) {
    const packed = heap.pop(); const d = heap.lastKey;
    const c = Math.floor(packed / K), p = packed % K;
    if (cells[c] >= 0) continue;
    cells[c] = p;
    const x = c % W, y = (c / W) | 0;
    const nb = [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1];
    for (const n of nb) {
      if (n < 0 || !land[n] || cells[n] >= 0) continue;
      let rv = roughAt[n];
      if (rv !== rv) { rv = roughAt[n] = rough((n % W) * 2.2, ((n / W) | 0) * 2.2); }
      const nd = d + 0.6 + rv * 1.6;
      if (nd < dist[n]) { dist[n] = nd; heap.push(nd, n * K + p); }
    }
  }

  // 4. Adjacency, area, coast, label points.
  const P = PROVINCE_COUNT;
  const adj = Array.from({ length: P }, () => new Set());
  const area = new Array(P).fill(0);
  const coastal = new Array(P).fill(false);
  const sx = new Array(P).fill(0), sy = new Array(P).fill(0);
  const border = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    const x = c % W, y = (c / W) | 0;
    area[p]++; sx[p] += x; sy[p] += y;
    const nb = [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1];
    for (const n of nb) {
      if (n < 0) { border[c] = 1; continue; }
      const q = cells[n];
      if (q < 0) { coastal[p] = true; border[c] = 1; }
      else if (q !== p) { adj[p].add(q); border[c] = 1; }
    }
  }
  const meanArea = area.reduce((a, b) => a + b, 0) / P;
  if (Math.min(...area) < meanArea * 0.25) return null;

  // distance-to-border transform → label point = most interior cell
  const dt = new Int32Array(N).fill(1e9);
  const queue = [];
  for (let c = 0; c < N; c++) if (cells[c] >= 0 && border[c]) { dt[c] = 0; queue.push(c); }
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi]; const x = c % W, y = (c / W) | 0;
    const nb = [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1];
    for (const n of nb) if (n >= 0 && cells[n] === cells[c] && dt[n] > dt[c] + 1) { dt[n] = dt[c] + 1; queue.push(n); }
  }
  const lx = new Array(P).fill(0), ly = new Array(P).fill(0), ld = new Array(P).fill(-1);
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    if (dt[c] > ld[p]) { ld[p] = dt[c]; lx[p] = c % W; ly[p] = (c / W) | 0; }
  }

  // 5. Terrain from an independent elevation/moisture field sampled at the label point.
  const height = fbm(rng, 3), moist = fbm(rng, 3);
  const used = new Set();
  const provinces = [];
  for (let p = 0; p < P; p++) {
    const h = height(lx[p] * 1.3, ly[p] * 1.3) + rng() * 0.12;
    const m = moist(lx[p] * 1.3 + 99, ly[p] * 1.3) + rng() * 0.1;
    let terrain;
    if (h > 0.66) terrain = 'mountains';
    else if (h > 0.56) terrain = 'hills';
    else if (m > 0.6) terrain = 'forest';
    else if (m < 0.3 && h < 0.42) terrain = 'marsh';
    else terrain = m > 0.5 && rng() < 0.5 ? 'forest' : 'plains';
    provinces.push({
      id: p, name: makeName(rng, used), terrain,
      river: (terrain === 'plains' || terrain === 'marsh') && rng() < 0.45,
      coastal: coastal[p], area: area[p],
      neighbors: [...adj[p]].sort((a, b) => a - b),
      lx: lx[p], ly: ly[p], cx: Math.round(sx[p] / area[p]), cy: Math.round(sy[p] / area[p]),
      deposits: { iron: 0, stone: false, deepIron: 0 },
      threat: null, ruin: false,
    });
  }

  // 6. Starting realms: four well-separated capitals, each with two neighbours.
  const graphDist = (from) => {
    const d = new Array(P).fill(Infinity); d[from] = 0; const q = [from];
    for (let i = 0; i < q.length; i++) for (const n of provinces[q[i]].neighbors) if (d[n] === Infinity) { d[n] = d[q[i]] + 1; q.push(n); }
    return d;
  };
  const allD = provinces.map(p => graphDist(p.id));
  const candidates = provinces.filter(p => p.neighbors.length >= 3).map(p => p.id);
  let bestSet = null, bestScore = -1;
  for (let t = 0; t < 400; t++) {
    const set = [rng.pick(candidates)];
    while (set.length < CIV_COUNT) {
      let far = -1, farD = -1;
      for (const c of candidates) {
        if (set.includes(c)) continue;
        const md = Math.min(...set.map(s => allD[s][c])) + rng() * 0.5;
        if (md > farD) { farD = md; far = c; }
      }
      set.push(far);
    }
    const minPair = Math.min(...set.flatMap((a, i) => set.slice(i + 1).map(b => allD[a][b])));
    if (minPair < 2) continue;
    // need two private neighbours per capital
    const taken = new Set(set);
    const realms = [];
    let ok = true;
    for (const cap of set) {
      const ns = provinces[cap].neighbors.filter(n => !taken.has(n) && !set.some(o => o !== cap && allD[o][n] <= 1))
        .sort((x, y) => provinces[y].neighbors.length - provinces[x].neighbors.length);
      if (ns.length < 2) { ok = false; break; }
      const two = ns.slice(0, 2); two.forEach(n => taken.add(n)); realms.push([cap, ...two]);
    }
    if (!ok) continue;
    const score = minPair * 10 + rng();
    if (score > bestScore) { bestScore = score; bestSet = realms; }
  }
  if (!bestSet) return null;

  // Starting geography supports the reference start economy (GDD ch. 29 fixture).
  bestSet.forEach((realm, i) => {
    const anc = (ancestries && ancestries[i]) || CIV_DEFS[i].ancestry;
    const [cap, a, b] = realm.map(id => provinces[id]);
    // one-province start: a river capital that can feed itself; good land waits next door
    const H = (ANCESTRIES[anc] || ANCESTRIES.human).home;
    cap.terrain = H.cap; cap.river = true;
    cap.deposits.iron = Math.max(1, cap.deposits.iron || 0);
    if (H.capStone) cap.deposits.stone = true;
    a.terrain = H.a; a.river = !!H.aRiver;
    b.terrain = H.b; b.river = false;
    b.deposits.iron = 2; b.deposits.stone = true;
  });
  const startSet = new Set(bestSet.flat());

  // 7. Hidden facts: deposits, independent threats, ancient ruins.
  for (const p of provinces) {
    if (startSet.has(p.id)) continue;
    const t = p.terrain;
    if (t === 'hills' || t === 'mountains') {
      if (rng() < 0.6) p.deposits.iron = rng.int(1, 3);
      if (rng() < 0.6) p.deposits.stone = true;
      if (rng() < 0.5) p.deposits.deepIron = rng.int(1, 2);
    } else if (rng() < 0.15) p.deposits.iron = 1;
    if (t === 'plains' && rng() < 0.25) p.deposits.stone = true;
  }
  const free = provinces.filter(p => !startSet.has(p.id));
  const shuffled = free.map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const scale = PROVINCE_COUNT / 30;
  const nThreats = Math.round(rng.int(5, 7) * scale);
  shuffled.slice(0, nThreats).forEach(p => {
    const kind = p.terrain === 'forest' || p.terrain === 'mountains' ? (rng() < 0.6 ? 'wolves' : 'bandits') : (rng() < 0.3 ? 'brigands' : 'bandits');
    p.threat = { kind, strength: kind === 'brigands' ? rng.int(600, 900) : rng.int(200, 550) };
  });
  shuffled.slice(nThreats, nThreats + Math.round(rng.int(3, 4) * scale)).forEach(p => { p.ruin = true; });

  // Hidden truth of each ruin (Prototype B): who built it. Drawn last so earlier
  // world facts are unchanged for existing seeds.
  const variants = ['engineers', 'wardens', 'archivists'];
  const ruins = provinces.filter(p => p.ruin);
  const offset = rng.int(0, 2);
  ruins.forEach((p, i) => { p.siteVariant = variants[(i + offset) % 3]; });

  // Prototype C, drawn after everything above so earlier facts are unchanged:
  // coal seams, and natural sources of environmental influence (local actors).
  for (const p of provinces) {
    p.deposits.coal = 0;
    const t = p.terrain;
    const chance = t === 'hills' ? 0.5 : t === 'mountains' ? 0.35 : t === 'marsh' ? 0.3 : t === 'forest' ? 0.2 : 0.1;
    if (rng() < chance) p.deposits.coal = rng.int(1, 2);
  }
  const wild = provinces.filter(p => !startSet.has(p.id) && !p.ruin && !p.threat);
  const pickActor = (pred, n) => {
    const pool = wild.filter(p => !p.envActor && pred(p)).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = [];
    for (const p of pool) {
      if (out.length >= n) break;
      if (out.some(q => q.neighbors.includes(p.id))) continue;
      out.push(p);
    }
    return out;
  };
  let groves = pickActor(q => q.terrain === 'forest' || q.terrain === 'marsh', 2);
  if (groves.length < 2) groves = groves.concat(pickActor(q => q.terrain !== 'mountains' && !groves.some(g => g === q || g.neighbors.includes(q.id)), 2 - groves.length));
  for (const p of groves) {
    p.envActor = 'grove'; const v = rng.int(55, 75);
    p.env = { verdant: v }; p.envStage = { verdant: v >= 60 ? 3 : 2 };
  }
  for (const p of pickActor(q => q.terrain !== 'mountains', 2)) {
    p.envActor = 'barrow'; const v = rng.int(40, 55);
    p.env = { deathly: v }; p.envStage = { deathly: 2 };
  }

  // 8. Sea zones, from their own random stream so every land fact above is unchanged.
  const seaInfo = makeSeas(seed, attempt, cells, provinces);

  // 9. Leyline crystal veins, from their own stream (the land above is unchanged).
  placeCrystals(seed, provinces);

  // 10. Copper and tin for bronze (GDD v1.6), from their own stream: every start has copper.
  placeOres(seed, provinces, bestSet);

  const geo = { w: W, h: H, cells, border, seaCells: seaInfo.seaCells, seaDist: seaInfo.dist };
  return { provinces, realms: bestSet, geo, seas: seaInfo.seas };
}

export const GEO_ATTEMPTS = 24;
// WGN-02: several valid candidates are made and scored by the validator; the best is kept. Not
// more than a few: the generator should pick a good world, not polish one look to death.
export const GEO_CANDIDATES = 2;
export function geographicCandidate(seed, ancestries, size, topology, attempt, params = {}) {
  useSize(size);
  const z = SIZES[size] || SIZES.small, count = z.civs || 4;
  const g = buildGeography(seed, z, topology, attempt, params);
  if (!g.ok) return { why: g.why, stage: g.stage };
  const r = placeRealms(g, ancestries, count, seed, attempt);
  if (!r.realms) return { why: r.why, stage: 'realms' };
  placeFacts(g, r.realms, seed, attempt);
  placeCrystals(seed, g.provinces);
  placeOres(seed, g.provinces, r.realms);
  const v = scoreWorld(g, r.realms);
  if (!v.ok) return { why: v.rules.find(x => !x.ok).name.toLowerCase(), stage: 'validate' };
  return { world: { provinces: g.provinces, realms: r.realms, geo: g.geo, seas: g.seas, regions: g.regions, landmasses: g.landmasses, strategy: g.strategy, landmarks: g.landmarks, topology, attempt, worldGen: WORLD_GEN, quality: v } };
}
function generateGeographic(seed, ancestries, size, topology, fixed, params = {}) {
  useSize(size);
  const why = {};
  let best = null, found = 0;
  for (let attempt = fixed ?? 0; attempt < (fixed != null ? fixed + 1 : GEO_ATTEMPTS); attempt++) {
    const c = geographicCandidate(seed, ancestries, size, topology, attempt, params);
    if (!c.world) { why[c.why] = (why[c.why] || 0) + 1; continue; }
    if (!best || c.world.quality.score > best.quality.score) best = c.world;
    if (++found >= GEO_CANDIDATES) break;
  }
  if (best) return best;
  // bounded: say which settings could not be satisfied instead of trying for ever
  const reasons = Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(', ');
  throw new Error(`No valid ${TOPOLOGIES[topology].label} world of this size for seed ${seed} in ${GEO_ATTEMPTS} attempts: ${reasons}`);
}
// the raster of a geography-first world, rebuilt from its seed and the attempt that made it
// (worlds from before WGN-02 have no worldGen and are rebuilt by the stage-one generator)
export function geographicGeo(seed, size, topology, attempt, worldGen = 0) {
  useSize(size);
  const gen = worldGen >= 2 ? Math.min(worldGen, WORLD_GEN) : 1;
  const cached = getGeo(geoKey(seed, SIZES[size] || SIZES.small, TOPOLOGIES[topology] ? topology : 'continents', attempt, gen));
  if (cached) return cached;
  return (gen === 1 ? buildGeographyV1(seed, SIZES[size] || SIZES.small, topology, attempt) : buildGeography(seed, SIZES[size] || SIZES.small, topology, attempt, {}, gen)).geo;
}

const SEA_A = ['Mer', 'Gal', 'Ves', 'Tor', 'Sil', 'Cair', 'Lun', 'Ost', 'Brin', 'Hael', 'Myr', 'Sar', 'Ulth', 'Kes', 'Dov', 'Ael'];
const SEA_B = ['wen', 'ath', 'ora', 'is', 'eld', 'ane', 'mor', 'ith', 'el', 'und'];
const SEA_KIND = [(n) => `The ${n} Sea`, (n) => `${n} Sound`, (n) => `Bay of ${n}`, (n) => `${n} Strait`, (n) => `The ${n} Deep`, (n) => `Gulf of ${n}`];

// Leyline crystal (mana): rare, mostly in mountains, hills and marsh; never at a realm's start.
export function placeCrystals(seed, provinces) {
  const rng = makeLocalRng(hashString('crystals:' + seed));
  for (const p of provinces) {
    const t = p.terrain;
    const chance = t === 'mountains' ? 0.3 : t === 'hills' ? 0.2 : t === 'marsh' ? 0.18 : t === 'forest' ? 0.08 : 0.04;
    p.deposits.mana = rng() < chance ? 1 + (rng() < 0.3 ? 1 : 0) : 0;
  }
}

// Copper is common in hills and mountains and found here and there elsewhere; tin is rare, so most
// realms cast bronze with tin bought from merchants or traded from a realm that has it. Every
// starting capital has copper, and the established start's mining province has two seams.
export function placeOres(seed, provinces, realms = []) {
  const rng = makeLocalRng(hashString('ores:' + seed));
  for (const p of provinces) {
    const t = p.terrain, high = t === 'hills' || t === 'mountains';
    p.deposits.copper = rng() < (high ? 0.55 : t === 'forest' ? 0.12 : 0.08) ? (high && rng() < 0.4 ? 2 : 1) : 0;
    p.deposits.tin = rng() < (high ? 0.16 : 0.03);
  }
  for (const realm of realms) {
    const [cap, , b] = realm.map(id => provinces[id]);
    cap.deposits.copper = Math.max(1, cap.deposits.copper);
    if (b) b.deposits.copper = 2;
  }
}

// Coastal waters are split into named zones (noisy Dijkstra from seeds near the coast). Each zone
// knows the provinces on its shores and its neighbouring zones. Water enclosed by land is a lake (−1).
function makeSeas(seed, attempt, cells, provinces) {
  const W = MAP_W, H = MAP_H, N = W * H;
  const rng = makeLocalRng(hashString('seas:' + seed + ':' + attempt));
  const nb4 = (c) => { const x = c % W, y = (c / W) | 0; return [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]; };
  // water connected to the map edge is sea; distance from land in cells
  const sea = new Uint8Array(N);
  const q = [];
  for (let c = 0; c < N; c++) { const x = c % W, y = (c / W) | 0; if (cells[c] < 0 && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) { sea[c] = 1; q.push(c); } }
  for (let i = 0; i < q.length; i++) for (const n of nb4(q[i])) if (n >= 0 && !sea[n] && cells[n] < 0) { sea[n] = 1; q.push(n); }
  const dist = new Uint16Array(N).fill(65535);
  const dq = [];
  for (let c = 0; c < N; c++) if (sea[c] && nb4(c).some(n => n >= 0 && cells[n] >= 0)) { dist[c] = 1; dq.push(c); }
  for (let i = 0; i < dq.length; i++) for (const n of nb4(dq[i])) if (n >= 0 && sea[n] && dist[n] > dist[dq[i]] + 1) { dist[n] = dist[dq[i]] + 1; dq.push(n); }
  // seeds: water a little way off the coast, well apart
  const cand = [];
  for (let c = 0; c < N; c++) if (sea[c] && dist[c] >= 12 && dist[c] <= 34) cand.push(c);
  const seeds = [];
  let minD = 125;
  for (let t = 0; t < 6000 && seeds.length < SEA_MAX; t++) {
    const c = cand[Math.floor(rng() * cand.length)];
    const x = c % W, y = (c / W) | 0;
    if (seeds.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 >= minD * minD)) seeds.push({ x, y, c });
    if (t % 1500 === 1499) minD *= 0.9;
  }
  const rough = fbm(rng, 3);
  const zone = new Int8Array(N).fill(-1);
  const heap = new Heap();
  const dd = new Float32Array(N).fill(Infinity);
  seeds.forEach((s, i) => { dd[s.c] = 0; heap.push(0, s.c * 32 + i); });
  while (heap.size) {
    const packed = heap.pop(); const d = heap.lastKey;
    const c = Math.floor(packed / 32), z = packed % 32;
    if (zone[c] >= 0) continue;
    zone[c] = z;
    for (const n of nb4(c)) {
      if (n < 0 || !sea[n] || zone[n] >= 0) continue;
      const nd = d + 0.7 + rough((n % W) * 2, ((n / W) | 0) * 2) * 1.4;
      if (nd < dd[n]) { dd[n] = nd; heap.push(nd, n * 32 + z); }
    }
  }
  const Z = seeds.length;
  const coasts = Array.from({ length: Z }, () => new Set()), adj = Array.from({ length: Z }, () => new Set());
  const sx = new Array(Z).fill(0), sy = new Array(Z).fill(0), sn = new Array(Z).fill(0), edge = new Array(Z).fill(false);
  for (let c = 0; c < N; c++) {
    const z = zone[c]; if (z < 0) continue;
    { const x = c % W, y = (c / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge[z] = true; }
    if (dist[c] <= 30) { sx[z] += c % W; sy[z] += (c / W) | 0; sn[z]++; }
    for (const n of nb4(c)) {
      if (n < 0) continue;
      if (cells[n] >= 0) coasts[z].add(cells[n]);
      else if (zone[n] >= 0 && zone[n] !== z) adj[z].add(zone[n]);
    }
  }
  const used = new Set();
  const seas = [];
  for (let z = 0; z < Z; z++) {
    // label: the zone's near-shore water closest to its centre of mass
    const mx = sn[z] ? sx[z] / sn[z] : seeds[z].x, my = sn[z] ? sy[z] / sn[z] : seeds[z].y;
    let best = seeds[z].c, bd = Infinity;
    for (let c = 0; c < N; c++) if (zone[c] === z && dist[c] >= 8) { const e = (c % W - mx) ** 2 + (((c / W) | 0) - my) ** 2; if (e < bd) { bd = e; best = c; } }
    let name;
    for (let t = 0; t < 30; t++) { name = SEA_KIND[Math.floor(rng() * SEA_KIND.length)](SEA_A[Math.floor(rng() * SEA_A.length)] + SEA_B[Math.floor(rng() * SEA_B.length)]); if (!used.has(name)) break; }
    used.add(name);
    seas.push({ id: z, name, lx: best % W, ly: (best / W) | 0, coasts: [...coasts[z]].sort((a, b) => a - b), neighbors: [...adj[z]].sort((a, b) => a - b), ocean: edge[z], fish: 1 + Math.floor(rng() * 3) });
  }
  for (const p of provinces) p.seas = seas.filter(s => s.coasts.includes(p.id)).map(s => s.id);
  return { seas, seaCells: zone, dist };
}
