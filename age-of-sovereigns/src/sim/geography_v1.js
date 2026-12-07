// WGN-01 stage one generator, frozen: it rebuilds the maps of worlds made before Guided Procedural Geography (state.worldGen unset). Do not change.
//
// "Generate a world with a history, not a randomized map with civilizations placed on it."
// Stage one builds the physical world before any province exists:
//   01 continental structure (a topology: Pangaea, Great Continents, Archipelago, Inland Sea,
//      Twin Worlds, the Shattered World)   02 elevation from drifting plates (ranges where they meet)
//   03 hydrology (every cell drains to the sea; rivers where enough rain gathers)
//   04 climate (cold north, hot south, rain carried by westerly winds, rain shadows)
//   05 biomes    06 provinces drawn over the land: small in fertile valleys, large in deserts,
//      ice and mountains, with borders that follow ridges and rivers
//   07 crossings between provinces (river crossings, mountain passes, straits, sea lanes)
//   08 named regions and landmasses   09 starting realms placed by travel time and viability
//   10 validation, with a bounded number of attempts and a reason when none succeeds.
// A pure function of (seed, size, topology, attempt): the raster is regenerated on load.

import { makeLocalRng, hashString } from './rng.js';
import { ANCESTRIES, TERRAIN } from './data.js';

export const TOPOLOGIES = {
  pangaea: { label: 'Pangaea', land: 0.44, text: 'One great landmass: long land borders, overland trade and continental wars.' },
  continents: { label: 'Great Continents', land: 0.4, text: 'Two or three continents: regional powers first, then competition across the sea.' },
  archipelago: { label: 'Archipelago', land: 0.3, text: 'Many islands: navies, isolated peoples and straits worth holding.' },
  inland: { label: 'Inland Sea', land: 0.46, text: 'Land wrapped round one shared sea: ports, straits and the routes between them.' },
  twin: { label: 'Twin Worlds', land: 0.38, text: 'Two worlds far apart, joined only by long sea lanes: each grows alone until first contact.' },
  shattered: { label: 'Shattered World', land: 0.4, text: 'Land broken by the old Sundering into shards, rifts and narrow crossings.' },
};
export const TOPOLOGY_ORDER = Object.keys(TOPOLOGIES);

const TN = ['plains', 'forest', 'hills', 'mountains', 'marsh', 'desert', 'tundra'];
const T = Object.fromEntries(TN.map((t, i) => [t, i]));
// settlement potential of each kind of land: how densely provinces are drawn over it
const TW = [1, 0.62, 0.5, 0.16, 0.42, 0.13, 0.13];
export const CROSSING = {
  river: { label: 'river crossing', travel: 1 },
  pass: { label: 'mountain pass', travel: 1 },
  strait: { label: 'strait', travel: 1.5 },
  sea: { label: 'sea lane', travel: 3 },
};

// ------------------------------------------------------------------ noise
function valueNoise(rng, gw, gh) {
  const g = new Float32Array((gw + 1) * (gh + 1));
  for (let i = 0; i < g.length; i++) g[i] = rng();
  const W1 = gw + 1;
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = x0 % gw, xb = (x0 + 1) % gw, ya = y0 % gh, yb = (y0 + 1) % gh;
    const a = g[ya * W1 + xa], b = g[ya * W1 + xb], c = g[yb * W1 + xa], d = g[yb * W1 + xb];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
function fbm(rng, octaves, W, H, base = 4) {
  const fn = [], cl = [], am = [];
  for (let o = 0; o < octaves; o++) {
    const cells = base * 2 ** o;
    fn.push(valueNoise(rng, cells, Math.ceil(cells * H / W) + 1)); cl.push(cells); am.push(0.5 ** o);
  }
  const total = am.reduce((s, a) => s + a, 0), L = octaves;
  return (x, y) => {
    let v = 0;
    for (let i = 0; i < L; i++) v += fn[i]((x / W) * cl[i], (y / W) * cl[i]) * am[i];
    return v / total;
  };
}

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

function cellNoise(c) { let h = Math.imul(c ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function quantile(sorted, q) { return sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(q * sorted.length)))]; }

// connected components of cells where mask[c] === val (4-neighbourhood)
function components(mask, W, H, val) {
  const N = W * H, comp = new Int32Array(N).fill(-1), sizes = [], edge = [];
  const stack = new Int32Array(N);
  let id = 0;
  for (let i = 0; i < N; i++) {
    if (mask[i] !== val || comp[i] >= 0) continue;
    let sp = 0, size = 0, touches = false; stack[sp++] = i; comp[i] = id;
    while (sp) {
      const c = stack[--sp]; size++;
      const x = c % W, y = (c / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touches = true;
      if (x > 0 && mask[c - 1] === val && comp[c - 1] < 0) { comp[c - 1] = id; stack[sp++] = c - 1; }
      if (x < W - 1 && mask[c + 1] === val && comp[c + 1] < 0) { comp[c + 1] = id; stack[sp++] = c + 1; }
      if (y > 0 && mask[c - W] === val && comp[c - W] < 0) { comp[c - W] = id; stack[sp++] = c - W; }
      if (y < H - 1 && mask[c + W] === val && comp[c + W] < 0) { comp[c + W] = id; stack[sp++] = c + W; }
    }
    sizes.push(size); edge.push(touches); id++;
  }
  return { comp, sizes, edge, count: id };
}

// ------------------------------------------------------------------ 01 continental structure
function spread(rng, k, u0, u1, v0, v1, r0, r1, A) {
  const out = [];
  for (let i = 0; i < k; i++) {
    let best = null, bd = -1;
    for (let t = 0; t < 30; t++) {
      const c = { u: u0 + rng() * (u1 - u0), v: v0 + rng() * (v1 - v0), r: r0 + rng() * (r1 - r0) };
      const d = out.length ? Math.min(...out.map(o => Math.hypot((o.u - c.u) * A, o.v - c.v))) : 1;
      if (d > bd) { bd = d; best = c; }
    }
    out.push(best);
  }
  return out;
}

function shapeLand(rng, topo, W, H, P) {
  const A = W / H, N = W * H;
  const n1 = fbm(rng, 5, W, H), n2 = fbm(rng, 3, W, H), n3 = fbm(rng, 4, W, H, 6), qx = fbm(rng, 3, W, H, 3), qy = fbm(rng, 3, W, H, 3);
  let centers = [], chan = 0, chanW = 0.08, noiseW = 0.55;
  if (topo === 'pangaea' || topo === 'shattered') {
    centers = [{ u: 0.5 + (rng() - 0.5) * 0.1, v: 0.5 + (rng() - 0.5) * 0.1, r: 0.6 }];
    for (let i = 0; i < 3; i++) centers.push({ u: 0.5 + (rng() - 0.5) * 0.55, v: 0.5 + (rng() - 0.5) * 0.45, r: 0.26 + rng() * 0.12 });
  } else if (topo === 'continents') {
    centers = spread(rng, P >= 50 ? 3 : 2, 0.2, 0.8, 0.27, 0.73, 0.3, 0.36, A); chan = 1.1; chanW = 0.1;
  } else if (topo === 'archipelago') {
    centers = spread(rng, Math.max(10, Math.min(26, Math.round(P / 5))), 0.1, 0.9, 0.13, 0.87, 0.09, 0.15, A); chan = 0.35; chanW = 0.05; noiseW = 0.6;
  } else if (topo === 'twin') {
    centers = [{ u: 0.25, v: 0.5, r: 0.4 }, { u: 0.75, v: 0.5, r: 0.4 }];
    for (const s of [0.25, 0.75]) for (let i = 0; i < 2; i++) centers.push({ u: s + (rng() - 0.5) * 0.2, v: 0.5 + (rng() - 0.5) * 0.5, r: 0.2 + rng() * 0.08 });
  }
  const theta = rng() * Math.PI * 2, cx = Math.cos(theta), cy = Math.sin(theta);
  const V = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // the shapes are drawn on warped coordinates, so coasts and channels wander
    const u = x / W + (qx(x, y) - 0.5) * 0.22, v = y / H + (qy(x, y) - 0.5) * 0.22;
    let B;
    if (topo === 'inland') {
      const du = (u - 0.5) * A * 0.72, dv = v - 0.5, d = Math.hypot(du, dv);
      B = 1 - Math.abs(d - 0.37) / 0.24;
      // one narrow strait out to the ocean
      const along = du * cx + dv * cy, perp = Math.abs(-du * cy + dv * cx);
      if (along > 0.08 && perp < 0.01) B -= 2.5;
    } else {
      B = -1; let d1 = 9, d2 = 9;
      for (const c of centers) {
        const dd = Math.hypot((u - c.u) * A, v - c.v);
        B = Math.max(B, 1 - dd / c.r);
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      if (chan) B -= chan * Math.max(0, 1 - (d2 - d1) / chanW);
      if (topo === 'twin') B -= 1.4 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.12);
    }
    let val = B + (n1(x, y) - 0.5) * noiseW * 1.6 + (n2(x * 1.7, y * 1.7) - 0.5) * 0.3;
    if (topo === 'shattered') { const r = Math.abs(n3(x, y) - 0.5); if (r < 0.028) val -= (0.028 - r) / 0.028 * 1.1; }
    const e = Math.min(x / W, 1 - x / W, y / H, 1 - y / H);
    if (e < 0.07) val -= (0.07 - e) * 12;
    V[y * W + x] = val;
  }
  const sample = [];
  for (let i = 0; i < N; i += 5) sample.push(V[i]);
  sample.sort((a, b) => a - b);
  const thr = quantile(sample, 1 - TOPOLOGIES[topo].land);
  const land = new Uint8Array(N);
  for (let i = 0; i < N; i++) land[i] = V[i] > thr ? 1 : 0;
  return land;
}

// ------------------------------------------------------------------ the world
// dims: { w, h, provinces, seas }. Returns { ok: false, why } when this attempt is unusable.
export function buildGeography(seed, dims, topology, attempt) {
  const topo = TOPOLOGIES[topology] ? topology : 'continents';
  const W = dims.w, H = dims.h, N = W * H, P = dims.provinces;
  const rng = makeLocalRng(hashString(`geo:${topo}:${seed}:${attempt}`));
  const fail = (why) => ({ ok: false, why });

  // 01 land, small specks sunk, small enclosed water filled
  const land = shapeLand(rng, topo, W, H, P);
  let lc = components(land, W, H, 1);
  let landArea = lc.sizes.reduce((a, b) => a + b, 0);
  if (landArea < N * TOPOLOGIES[topo].land * 0.6) return fail('too little land');
  const minIsland = Math.max(60, (landArea / P) * 0.3);
  const order = lc.sizes.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  const keep = new Uint8Array(lc.count);
  order.forEach(([s, i], rank) => { if (s >= minIsland && rank < Math.floor(P / 2.5)) keep[i] = 1; });
  for (let i = 0; i < N; i++) if (land[i] && !keep[lc.comp[i]]) land[i] = 0;
  const wc = components(land, W, H, 0);
  for (let i = 0; i < N; i++) if (!land[i] && !wc.edge[wc.comp[i]] && wc.sizes[wc.comp[i]] < 40) land[i] = 1;
  lc = components(land, W, H, 1);
  landArea = lc.sizes.reduce((a, b) => a + b, 0);
  const lm = lc.comp, meanArea = landArea / P;
  if (lc.count > P / 2) return fail('the land breaks into too many pieces');

  // distance from the coast, inland
  const coastD = new Uint16Array(N).fill(65535), q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const x = c % W, y = (c / W) | 0;
    if ((x > 0 && !land[c - 1]) || (x < W - 1 && !land[c + 1]) || (y > 0 && !land[c - W]) || (y < H - 1 && !land[c + W]) || x === 0 || y === 0 || x === W - 1 || y === H - 1) { coastD[c] = 1; q[qt++] = c; }
  }
  while (qh < qt) {
    const c = q[qh++], x = c % W, y = (c / W) | 0, d = coastD[c] + 1;
    if (x > 0 && land[c - 1] && coastD[c - 1] > d) { coastD[c - 1] = d; q[qt++] = c - 1; }
    if (x < W - 1 && land[c + 1] && coastD[c + 1] > d) { coastD[c + 1] = d; q[qt++] = c + 1; }
    if (y > 0 && land[c - W] && coastD[c - W] > d) { coastD[c - W] = d; q[qt++] = c - W; }
    if (y < H - 1 && land[c + W] && coastD[c + W] > d) { coastD[c + W] = d; q[qt++] = c + W; }
  }

  // 02 elevation: plates drift; where they press together the land rises into ranges
  const Q = 8 + Math.round(P / 18);
  const plates = [];
  for (let i = 0; i < Q; i++) { const a = rng() * Math.PI * 2, s = 0.3 + rng() * 0.7; plates.push({ x: rng() * W, y: rng() * H, vx: Math.cos(a) * s, vy: Math.sin(a) * s }); }
  const wx = fbm(rng, 3, W, H), wy = fbm(rng, 3, W, H), rid = fbm(rng, 4, W, H, 8), det = fbm(rng, 4, W, H, 6);
  const bw = 0.04 * W, inl = 0.05 * W;
  const elev = new Float32Array(N), upl = new Float32Array(N), plate = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const x = c % W, y = (c / W) | 0;
    const px = x + (wx(x, y) - 0.5) * W * 0.12, py = y + (wy(x, y) - 0.5) * W * 0.12;
    let d1 = Infinity, d2 = Infinity, i1 = 0, i2 = 0;
    for (let i = 0; i < Q; i++) {
      const d = (plates[i].x - px) ** 2 + (plates[i].y - py) ** 2;
      if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2) { d2 = d; i2 = i; }
    }
    plate[c] = i1;
    const A = plates[i1], B = plates[i2], sep = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const pd = (d2 - d1) / (2 * sep);
    let u = 0;
    if (pd < bw) {
      const nx = (B.x - A.x) / sep, ny = (B.y - A.y) / sep;
      const conv = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny, f = 1 - pd / bw;
      u = Math.max(0, conv) * f * f + 0.22 * Math.abs(conv) * f * f * f;
    }
    upl[c] = u;
    elev[c] = 0.1 + 0.3 * Math.min(1, Math.sqrt(coastD[c] / inl)) + u * (0.3 + 0.9 * rid(x, y)) + (det(x, y) - 0.5) * 0.26;
  }
  const ls = [];
  for (let c = 0; c < N; c += 3) if (land[c]) ls.push(elev[c]);
  ls.sort((a, b) => a - b);
  const lowT = quantile(ls, 0.22), hillT = quantile(ls, 0.74), mtT = quantile(ls, 0.905), eMin = ls[0], eMax = ls[ls.length - 1];

  // 04 climate: temperature by latitude and height; westerly winds carry rain and drop it on slopes
  const tnz = fbm(rng, 3, W, H), rnz = fbm(rng, 3, W, H);
  const temp = new Float32Array(N), rain = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    let m = 1, prev = 0;
    const v = y / H, sub = 0.24 * Math.exp(-(((v - 0.8) / 0.1) ** 2));
    for (let x = 0; x < W; x++) {
      const c = y * W + x;
      if (!land[c]) { m = Math.min(1, m + 0.03); prev = 0.1; continue; }
      // slopes facing the wind take the rain (measured against the smoothed land behind)
      const climb = Math.max(0, elev[c] - prev);
      m = Math.max(0.03, m - m * (0.0032 + 0.6 * climb)); prev = prev * 0.9 + elev[c] * 0.1;
      const en = (elev[c] - eMin) / (eMax - eMin || 1);
      temp[c] = 0.04 + 0.96 * v - 0.4 * Math.max(0, en - 0.35) / 0.65 + (tnz(x, y) - 0.5) * 0.12;
      rain[c] = 0.62 * m + 0.25 * Math.exp(-coastD[c] / (0.03 * W)) + (rnz(x, y) - 0.5) * 0.35 - sub + 0.05;
    }
  }

  // 05 biomes, cell by cell
  const rs = [];
  for (let c = 0; c < N; c += 3) if (land[c]) rs.push(rain[c]);
  rs.sort((a, b) => a - b);
  const dryT = quantile(rs, 0.14), wetT = quantile(rs, 0.58), fenT = quantile(rs, 0.5);
  const ter = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const e = elev[c], t = temp[c], r = rain[c];
    let k;
    if (e >= mtT) k = T.mountains;
    else if (e >= hillT) k = T.hills;
    else if (t < 0.17) k = T.tundra;
    else if (r < dryT && t > 0.5) k = T.desert;
    else if (e <= lowT && r > fenT && det((c % W) * 1.9, ((c / W) | 0) * 1.9) > 0.5) k = T.marsh;
    else if (r > wetT) k = T.forest;
    else k = T.plains;
    ter[c] = k;
  }

  // 03 hydrology: priority-flood from the coast gives every land cell a way down to the water
  const down = new Int32Array(N).fill(-1), seen = new Uint8Array(N), fill = new Float32Array(N), flow = new Int32Array(landArea);
  let fo = 0;
  const heap = new Heap();
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const x = c % W, y = (c / W) | 0;
    const wn = x > 0 && !land[c - 1] ? c - 1 : x < W - 1 && !land[c + 1] ? c + 1 : y > 0 && !land[c - W] ? c - W : y < H - 1 && !land[c + W] ? c + W : -1;
    if (wn >= 0 || x === 0 || y === 0 || x === W - 1 || y === H - 1) { seen[c] = 1; down[c] = wn; fill[c] = elev[c]; heap.push(elev[c], c); }
  }
  while (heap.size) {
    const c = heap.pop(); flow[fo++] = c;
    const x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (x > 0 ? c - 1 : -1) : k === 1 ? (x < W - 1 ? c + 1 : -1) : k === 2 ? (y > 0 ? c - W : -1) : (y < H - 1 ? c + W : -1);
      if (n < 0 || !land[n] || seen[n]) continue;
      // across a filled basin the water wanders (a jittered rise) instead of running in ruled lines
      seen[n] = 1; down[n] = c; fill[n] = Math.max(elev[n], fill[c] + 2e-5 * (0.2 + cellNoise(n))); heap.push(fill[n], n);
    }
  }
  const acc = new Float32Array(N);
  let rainSum = 0;
  for (let c = 0; c < N; c++) if (land[c]) { acc[c] = Math.max(0.05, rain[c]); rainSum += acc[c]; }
  for (let i = fo - 1; i >= 0; i--) { const c = flow[i], d = down[c]; if (d >= 0 && land[d]) acc[d] += acc[c]; }
  const avgRain = rainSum / landArea, T0 = meanArea * avgRain;
  // nearness to a river, for settlement potential
  const nr = new Uint8Array(N).fill(255);
  qh = 0; qt = 0;
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= T0) { nr[c] = 0; q[qt++] = c; }
  while (qh < qt) {
    const c = q[qh++]; if (nr[c] >= 5) continue;
    const x = c % W, y = (c / W) | 0, d = nr[c] + 1;
    if (x > 0 && land[c - 1] && nr[c - 1] > d) { nr[c - 1] = d; q[qt++] = c - 1; }
    if (x < W - 1 && land[c + 1] && nr[c + 1] > d) { nr[c + 1] = d; q[qt++] = c + 1; }
    if (y > 0 && land[c - W] && nr[c - W] > d) { nr[c - W] = d; q[qt++] = c - W; }
    if (y < H - 1 && land[c + W] && nr[c + W] > d) { nr[c + W] = d; q[qt++] = c + W; }
  }
  const wgt = new Float32Array(N), landCells = new Int32Array(landArea);
  let li = 0;
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    landCells[li++] = c;
    wgt[c] = TW[ter[c]] * (1 + 1.2 * (nr[c] <= 4 ? 1 - nr[c] / 5 : 0)) * (1 + 0.5 * Math.exp(-coastD[c] / (0.02 * W)));
  }

  // 06 province seeds: a variable-radius scatter, dense where the land can feed many, sparse elsewhere
  const D = 160 * P, cand = new Int32Array(D);
  for (let i = 0; i < D; i++) cand[i] = landCells[Math.floor(rng() * landArea)];
  const scatter = (k, limit) => {
    const sx = [], sy = [], sr = [], sc = [];
    for (let i = 0; i < D && sc.length <= limit; i++) {
      const c = cand[i], x = c % W, y = (c / W) | 0, r = k / Math.sqrt(wgt[c]);
      let ok = true;
      for (let j = 0; j < sc.length; j++) { const m = (r + sr[j]) / 2; if ((sx[j] - x) ** 2 + (sy[j] - y) ** 2 < m * m) { ok = false; break; } }
      if (ok) { sx.push(x); sy.push(y); sr.push(r); sc.push(c); }
    }
    return sc.map((c, i) => ({ c, x: sx[i], y: sy[i], r: sr[i] }));
  };
  let lo = Math.sqrt(meanArea) * 0.08, hi = Math.sqrt(meanArea) * 2.5, seeds = null;
  for (let it = 0; it < 16; it++) {
    const mid = (lo + hi) / 2, s = scatter(mid, Math.ceil(P * 1.4));
    if (s.length >= P) { seeds = s; lo = mid; } else hi = mid;
  }
  if (!seeds) seeds = scatter(lo, Infinity);
  if (seeds.length < P) return fail('not enough room for provinces');
  const crowd = (s, list) => { let m = Infinity; for (const o of list) if (o !== s) m = Math.min(m, Math.hypot(o.x - s.x, o.y - s.y) / ((o.r + s.r) / 2)); return m; };
  const dropCrowded = (list, may) => {
    let bi = -1, bv = Infinity;
    list.forEach((s, i) => { if (!may(s)) return; const v = crowd(s, list); if (v < bv) { bv = v; bi = i; } });
    if (bi >= 0) list.splice(bi, 1);
  };
  while (seeds.length > P) dropCrowded(seeds, () => true);
  // every landmass holds at least one province: its most inland point
  for (let L = 0; L < lc.count; L++) {
    if (seeds.some(s => lm[s.c] === L)) continue;
    let bc = -1, bd = -1;
    for (let c = 0; c < N; c++) if (lm[c] === L && coastD[c] > bd) { bd = coastD[c]; bc = c; }
    const per = (l) => seeds.filter(s => lm[s.c] === l).length;
    dropCrowded(seeds, s => per(lm[s.c]) > 1);
    seeds.push({ c: bc, x: bc % W, y: (bc / W) | 0, r: 1 });
  }
  if (seeds.length !== P) return fail('provinces could not cover every landmass');

  // growth: costly across ridges and rivers, cheap across land that supports few
  const cells = new Int16Array(N).fill(-1);
  const rough = fbm(rng, 4, W, H);
  const dist = new Float32Array(N).fill(Infinity);
  const gh = new Heap(), Kp = 256;
  seeds.forEach((s, i) => { dist[s.c] = 0; gh.push(0, s.c * Kp + i); });
  const riv = (c) => acc[c] >= T0 * 2;
  while (gh.size) {
    const packed = gh.pop(), d = gh.lastKey;
    const c = Math.floor(packed / Kp), p = packed % Kp;
    if (cells[c] >= 0) continue;
    cells[c] = p;
    const x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (x > 0 ? c - 1 : -1) : k === 1 ? (x < W - 1 ? c + 1 : -1) : k === 2 ? (y > 0 ? c - W : -1) : (y < H - 1 ? c + W : -1);
      if (n < 0 || !land[n] || cells[n] >= 0) continue;
      const nd = d + (0.55 + rough((n % W) * 2.2, ((n / W) | 0) * 2.2) * 0.9) * (0.45 + 0.55 * Math.sqrt(wgt[n]))
        + Math.max(0, elev[n] - elev[c]) * 30 + (riv(c) !== riv(n) ? 2.5 : 0);
      if (nd < dist[n]) { dist[n] = nd; gh.push(nd, n * Kp + p); }
    }
  }

  // province facts
  const area = new Array(P).fill(0), coastal = new Array(P).fill(false), adj = Array.from({ length: P }, () => new Set());
  const sx = new Array(P).fill(0), sy = new Array(P).fill(0), se = new Array(P).fill(0), st = new Array(P).fill(0), sr = new Array(P).fill(0);
  const sw = new Array(P).fill(0), su = new Array(P).fill(0), mx = new Array(P).fill(0);
  const tc = Array.from({ length: P }, () => new Array(7).fill(0));
  const border = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    const x = c % W, y = (c / W) | 0;
    area[p]++; sx[p] += x; sy[p] += y; se[p] += elev[c]; st[p] += temp[c]; sr[p] += rain[c]; sw[p] += wgt[c]; su[p] += upl[c];
    tc[p][ter[c]]++; if (acc[c] > mx[p]) mx[p] = acc[c];
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (x > 0 ? c - 1 : -1) : k === 1 ? (x < W - 1 ? c + 1 : -1) : k === 2 ? (y > 0 ? c - W : -1) : (y < H - 1 ? c + W : -1);
      if (n < 0) { border[c] = 1; continue; }
      const o = cells[n];
      if (o < 0) { coastal[p] = true; border[c] = 1; } else if (o !== p) { adj[p].add(o); border[c] = 1; }
    }
  }
  if (Math.min(...area) < meanArea * 0.08) return fail('a province came out too small');
  // label point: the most interior cell
  const dt = new Int32Array(N).fill(1e9);
  qh = 0; qt = 0;
  for (let c = 0; c < N; c++) if (cells[c] >= 0 && border[c]) { dt[c] = 0; q[qt++] = c; }
  while (qh < qt) {
    const c = q[qh++], x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (x > 0 ? c - 1 : -1) : k === 1 ? (x < W - 1 ? c + 1 : -1) : k === 2 ? (y > 0 ? c - W : -1) : (y < H - 1 ? c + W : -1);
      if (n >= 0 && cells[n] === cells[c] && dt[n] > dt[c] + 1) { dt[n] = dt[c] + 1; q[qt++] = n; }
    }
  }
  const lx = new Array(P).fill(0), ly = new Array(P).fill(0), ld = new Array(P).fill(-1);
  for (let c = 0; c < N; c++) { const p = cells[c]; if (p >= 0 && dt[c] > ld[p]) { ld[p] = dt[c]; lx[p] = c % W; ly[p] = (c / W) | 0; } }

  // rivers that matter: about two provinces in five lie on one
  const mxs = [...mx].sort((a, b) => a - b);
  const Tr = Math.max(T0 * 0.35, quantile(mxs, 0.6));
  const avgW = sw.reduce((a, b) => a + b, 0) / landArea;
  const used = new Set();
  const provinces = [];
  for (let p = 0; p < P; p++) {
    const s = tc[p].map(n => n / area[p]);
    let terrain;
    if (s[T.mountains] >= 0.34) terrain = 'mountains';
    else if (s[T.mountains] + s[T.hills] >= 0.42) terrain = 'hills';
    else {
      let bk = T.plains, bv = -1;
      for (const k of [T.plains, T.forest, T.marsh, T.desert, T.tundra]) if (s[k] > bv) { bv = s[k]; bk = k; }
      terrain = TN[bk];
    }
    const river = mx[p] >= Tr;
    provinces.push({
      id: p, name: makeName(rng, used), terrain, river, coastal: coastal[p], area: area[p],
      neighbors: [...adj[p]].sort((a, b) => a - b),
      lx: lx[p], ly: ly[p], cx: Math.round(sx[p] / area[p]), cy: Math.round(sy[p] / area[p]),
      deposits: { iron: 0, stone: false, deepIron: 0 }, threat: null, ruin: false,
      landmass: lm[seeds[p].c], region: 0, cross: {},
      elev: Math.round(100 * Math.max(0, Math.min(1, (se[p] / area[p] - eMin) / (eMax - eMin || 1)))),
      temp: Math.round(100 * Math.max(0, Math.min(1, st[p] / area[p]))),
      rain: Math.round(100 * Math.max(0, Math.min(1, sr[p] / area[p]))),
      capacity: Math.max(1, Math.round(10 * sw[p] / (meanArea * avgW))),
      ...(terrain === 'desert' && river ? { oasis: true } : {}),
      _upl: su[p] / area[p], _plate: plate[seeds[p].c],
    });
  }

  // 07 crossings between neighbouring provinces: rivers and passes from the shared border
  const bstat = new Map();
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    const x = c % W;
    for (const n of [x < W - 1 ? c + 1 : -1, c + W < N ? c + W : -1]) {
      if (n < 0) continue;
      const o = cells[n]; if (o < 0 || o === p) continue;
      const key = p < o ? p * 256 + o : o * 256 + p;
      let b = bstat.get(key); if (!b) { b = { n: 0, river: 0, low: Infinity }; bstat.set(key, b); }
      b.n++; if (acc[c] >= Tr || acc[n] >= Tr) b.river++;
      b.low = Math.min(b.low, Math.max(elev[c], elev[n]));
    }
  }
  const link = (a, b, kind) => { provinces[a].cross[b] = kind; provinces[b].cross[a] = kind; };
  for (const [key, b] of bstat) {
    const a = Math.floor(key / 256), o = key % 256, pa = provinces[a], po = provinces[o];
    if (pa.terrain === 'mountains' || po.terrain === 'mountains' || b.low >= mtT) link(a, o, 'pass');
    else if (b.river >= 3) link(a, o, 'river');
  }
  // straits and sea lanes between landmasses: fronts spread over the water from every coast
  const wl = new Int32Array(N).fill(-1), wd = new Uint16Array(N), wo = new Int32Array(N).fill(-1);
  qh = 0; qt = 0;
  for (let c = 0; c < N; c++) {
    if (land[c]) continue;
    const x = c % W, y = (c / W) | 0;
    const ln = x > 0 && land[c - 1] ? c - 1 : x < W - 1 && land[c + 1] ? c + 1 : y > 0 && land[c - W] ? c - W : y < H - 1 && land[c + W] ? c + W : -1;
    if (ln >= 0) { wl[c] = lm[ln]; wo[c] = ln; wd[c] = 1; q[qt++] = c; }
  }
  const gapP = new Map(), gapL = new Map();
  const meet = (oa, ob, g) => {
    const pa = cells[oa], pb = cells[ob], la = lm[oa], lb = lm[ob];
    if (la === lb || pa < 0 || pb < 0) return;
    const kp = pa < pb ? pa * 256 + pb : pb * 256 + pa;
    const e = gapP.get(kp); if (!e || g < e.g) gapP.set(kp, { g, a: pa, b: pb, oa, ob });
    const kl = la < lb ? la * 4096 + lb : lb * 4096 + la;
    const f = gapL.get(kl); if (!f || g < f.g) gapL.set(kl, { g, a: pa, b: pb, la, lb, oa, ob });
  };
  while (qh < qt) {
    const c = q[qh++], x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (x > 0 ? c - 1 : -1) : k === 1 ? (x < W - 1 ? c + 1 : -1) : k === 2 ? (y > 0 ? c - W : -1) : (y < H - 1 ? c + W : -1);
      if (n < 0) continue;
      if (land[n]) { if (lm[n] !== wl[c]) meet(wo[c], n, wd[c]); continue; }
      if (wl[n] < 0) { wl[n] = wl[c]; wo[n] = wo[c]; wd[n] = wd[c] + 1; q[qt++] = n; }
      else if (wl[n] !== wl[c]) meet(wo[c], wo[n], wd[c] + wd[n]);
    }
  }
  const straitMax = Math.max(8, Math.round(W * 0.016));
  const lanes = []; // the water each strait or sea lane crosses, for the map
  const lane = (e, kind) => { link(e.a, e.b, kind); lanes.push({ a: e.a, b: e.b, kind, x1: e.oa % W + 0.5, y1: ((e.oa / W) | 0) + 0.5, x2: e.ob % W + 0.5, y2: ((e.ob / W) | 0) + 0.5 }); };
  const per = new Array(P).fill(0);
  for (const e of [...gapP.values()].sort((a, b) => a.g - b.g)) {
    if (e.g > straitMax) break;
    if (per[e.a] >= 3 || per[e.b] >= 3) continue;
    lane(e, 'strait'); per[e.a]++; per[e.b]++;
  }
  // every landmass reachable: the shortest crossings that join what is still apart become sea lanes
  const uf = Array.from({ length: lc.count }, (_, i) => i);
  const find = (i) => (uf[i] === i ? i : (uf[i] = find(uf[i])));
  for (const p of provinces) for (const n in p.cross) if (p.cross[n] === 'strait') uf[find(p.landmass)] = find(provinces[n].landmass);
  for (const e of [...gapL.values()].sort((a, b) => a.g - b.g)) {
    if (find(e.la) === find(e.lb)) continue;
    uf[find(e.la)] = find(e.lb);
    lane(e, e.g <= straitMax ? 'strait' : 'sea');
  }
  for (const p of provinces) {
    for (const n in p.cross) if (!p.neighbors.includes(+n)) p.neighbors.push(+n);
    p.neighbors.sort((a, b) => a - b);
  }
  // the whole world is one graph
  const reach = new Set([0]), rq = [0];
  for (let i = 0; i < rq.length; i++) for (const n of provinces[rq[i]].neighbors) if (!reach.has(n)) { reach.add(n); rq.push(n); }
  if (reach.size !== P) return fail('a landmass could not be reached');

  // 08 regions and landmasses
  const landmasses = nameLandmasses(rng, provinces, lc.count, P);
  const regions = makeRegions(rng, provinces, P, W, H);

  // seas: every large body of water, the enclosed inland sea included; small ones are lakes
  const seaInfo = makeSeas(rng, W, H, cells, provinces, dims.seas, meanArea);

  // rivers for the map: from each spring down to the water
  const rivers = traceRivers(W, H, land, cells, down, acc, Tr);
  const en = new Float32Array(N);
  for (let c = 0; c < N; c++) en[c] = land[c] ? (elev[c] - eMin) / (eMax - eMin || 1) : 0;

  const geo = { w: W, h: H, cells, border, seaCells: seaInfo.seaCells, seaDist: seaInfo.dist, elev: en, rivers, lanes, topology: topo };
  return { ok: true, provinces, geo, seas: seaInfo.seas, regions, landmasses, plates: Q };
}

// ------------------------------------------------------------------ names
const SYL_A = ['Ar', 'Bel', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ist', 'Kel', 'Lor', 'Mar', 'Nor', 'Os', 'Pel', 'Rav', 'Sal', 'Tor', 'Ul', 'Vey', 'Wen', 'Yr', 'Ash', 'Bryn', 'Cal', 'Dra', 'Ess', 'Gwen', 'Harn', 'Lys', 'Mir', 'Tal', 'Quen', 'Zar', 'Oth', 'Sev'];
const SYL_B = ['an', 'or', 'en', 'is', 'ow', 'ath', 'mer', 'ric', 'dal', 'wyn', 'mar', 'ost', 'el', 'ant', 'ung', 'iel', 'ara', 'eth'];
const SYL_C = ['mere', 'ford', 'holt', 'moor', 'reach', 'vale', 'crag', 'fell', 'wick', 'mark', 'dale', 'gate', 'barrow', 'heath', 'stead', 'marsh', 'by', 'ton'];
function makeName(rng, used) {
  for (let t = 0; t < 60; t++) {
    const n = rng() < 0.5 ? rng.pick(SYL_A) + rng.pick(SYL_C) : rng.pick(SYL_A) + rng.pick(SYL_B) + (rng() < 0.4 ? rng.pick(SYL_C) : '');
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Province ' + used.size;
}
function rootName(rng, used) {
  for (let t = 0; t < 60; t++) {
    const n = rng.pick(SYL_A) + rng.pick(SYL_B);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Nameless';
}

function nameLandmasses(rng, provinces, count, P) {
  const used = new Set(), out = [];
  for (let L = 0; L < count; L++) {
    const ps = provinces.filter(p => p.landmass === L);
    const r = rootName(rng, used);
    const kind = ps.length >= Math.max(4, P * 0.12) ? 'continent' : 'island';
    const name = kind === 'continent' ? r + rng.pick(['ia', 'or', 'ane', 'eth', 'und', 'ara']) : ps.length <= 2 ? `${r} Isle` : `The Isle of ${r}`;
    out.push({ id: L, name, kind, provinces: ps.length });
  }
  return out;
}

const NOUN = {
  mountains: ['Spine', 'Peaks', 'Heights', 'Crown', 'Teeth'], hills: ['Uplands', 'Downs', 'Marches', 'Wolds'],
  forest: ['Weald', 'Wood', 'Greenwood', 'Wilds'], plains: ['Expanse', 'Fields', 'Plain', 'Reach'],
  marsh: ['Fens', 'Mire', 'Marshes', 'Sloughs'], desert: ['Waste', 'Sands', 'Barrens', 'Dunes'],
  tundra: ['Frostlands', 'Rime', 'Snowfields', 'White Reach'], river: ['Basin', 'Vale', 'Valley'],
  coast: ['Coast', 'Shore', 'Strand'], isles: ['Isles', 'Shoals', 'Skerries'],
};
const ADJ = {
  mountains: ['Iron', 'Grey', 'Thunder', 'Storm', 'Silver', 'Ashen'], hills: ['Hollow', 'Green', 'Windward', 'Copper'],
  forest: ['Emerald', 'Whispering', 'Elder', 'Shadow'], plains: ['Golden', 'Wide', 'Amber', 'Windswept'],
  marsh: ['Hollow', 'Drowned', 'Misty', 'Black'], desert: ['Red', 'Burning', 'Scarlet', 'Bleached'],
  tundra: ['Pale', 'White', 'Frozen', 'Silent'], river: ['Emerald', 'Silver', 'Fair', 'Green'],
  coast: ['Ashen', 'Amber', 'Sapphire', 'Gull'], isles: ['Shattered', 'Scattered', 'Sapphire', 'Storm'],
};

// Regions: provinces grouped by geography (crossing a pass or a strait is a boundary of its own),
// named for what defines them. They cross political borders and outlive every realm.
function makeRegions(rng, provinces, P, W, H) {
  const target = Math.max(4, Math.min(30, Math.round(P / 7)));
  const cost = (p, n) => { const k = p.cross[n]; return 1 + (k === 'pass' ? 2.5 : k === 'strait' ? 2 : 0) + (provinces[n].terrain !== p.terrain ? 0.8 : 0); };
  // groups joined without sea lanes
  const grp = new Array(P).fill(-1), groups = [];
  for (const p of provinces) {
    if (grp[p.id] >= 0) continue;
    const g = groups.length, list = [p.id]; grp[p.id] = g;
    for (let i = 0; i < list.length; i++) for (const n of provinces[list[i]].neighbors) if (grp[n] < 0 && provinces[list[i]].cross[n] !== 'sea') { grp[n] = g; list.push(n); }
    groups.push(list);
  }
  const seeds = [];
  for (const list of groups) {
    const k = Math.max(1, Math.round(target * list.length / P));
    const first = list[Math.floor(rng() * list.length)];
    const mine = [first];
    const hops = (from) => { const d = new Map([[from, 0]]), qq = [from]; for (let i = 0; i < qq.length; i++) for (const n of provinces[qq[i]].neighbors) if (!d.has(n) && grp[n] === grp[from]) { d.set(n, d.get(qq[i]) + 1); qq.push(n); } return d; };
    const dm = [hops(first)];
    while (mine.length < k) {
      let best = -1, bd = -1;
      for (const id of list) { const d = Math.min(...dm.map(m => m.get(id) ?? 0)) + rng() * 0.5; if (d > bd) { bd = d; best = id; } }
      if (best < 0 || mine.includes(best)) break;
      mine.push(best); dm.push(hops(best));
    }
    seeds.push(...mine);
  }
  const reg = new Array(P).fill(-1), dd = new Array(P).fill(Infinity), hp = new Heap();
  seeds.forEach((s, i) => { dd[s] = 0; hp.push(0, s * 256 + i); });
  while (hp.size) {
    const v = hp.pop(), d = hp.lastKey, id = Math.floor(v / 256), r = v % 256;
    if (reg[id] >= 0) continue;
    reg[id] = r;
    for (const n of provinces[id].neighbors) {
      if (reg[n] >= 0 || provinces[id].cross[n] === 'sea') continue;
      const nd = d + cost(provinces[id], n);
      if (nd < dd[n]) { dd[n] = nd; hp.push(nd, n * 256 + r); }
    }
  }
  const used = new Set(), roots = new Set(), regions = [];
  seeds.forEach((s, r) => {
    const ps = provinces.filter(p => reg[p.id] === r);
    const tot = ps.reduce((a, p) => a + p.area, 0) || 1;
    const share = (f) => ps.filter(f).reduce((a, p) => a + p.area, 0) / tot;
    const lmSize = provinces.filter(p => p.landmass === ps[0].landmass).length;
    let type;
    if (lmSize <= 3 || ps.every(p => provinces.filter(q => q.landmass === p.landmass).length <= 3)) type = 'isles';
    else if (share(p => p.terrain === 'mountains') >= 0.4) type = 'mountains';
    else if (share(p => p.terrain === 'desert') >= 0.4) type = 'desert';
    else if (share(p => p.terrain === 'tundra') >= 0.4) type = 'tundra';
    else if (share(p => p.terrain === 'marsh') >= 0.35) type = 'marsh';
    else if (share(p => p.river) >= 0.6 && share(p => p.terrain === 'hills' || p.terrain === 'mountains') < 0.3) type = 'river';
    else if (share(p => p.terrain === 'forest') >= 0.45) type = 'forest';
    else if (share(p => p.terrain === 'hills' || p.terrain === 'mountains') >= 0.5) type = 'hills';
    else if (share(p => p.coastal) >= 0.85) type = 'coast';
    else type = 'plains';
    const cy = ps.reduce((a, p) => a + p.ly, 0) / ps.length, cx = ps.reduce((a, p) => a + p.lx, 0) / ps.length;
    const dir = cy < H * 0.3 ? 'Northern' : cy > H * 0.7 ? 'Southern' : cx < W * 0.3 ? 'Western' : cx > W * 0.7 ? 'Eastern' : null;
    let name;
    for (let t = 0; t < 30; t++) {
      const noun = rng.pick(NOUN[type]), roll = rng();
      name = roll < 0.25 && dir ? `The ${dir} ${noun}` : roll < 0.65 ? `The ${rng.pick(ADJ[type])} ${noun}` : `The ${rootName(rng, roots)} ${noun}`;
      if (!used.has(name)) break;
    }
    used.add(name);
    for (const p of ps) p.region = r;
    regions.push({ id: r, name, type, landmass: ps[0].landmass, provinces: ps.map(p => p.id) });
  });
  return regions;
}

// ------------------------------------------------------------------ seas
const SEA_A = ['Mer', 'Gal', 'Ves', 'Tor', 'Sil', 'Cair', 'Lun', 'Ost', 'Brin', 'Hael', 'Myr', 'Sar', 'Ulth', 'Kes', 'Dov', 'Ael', 'Iro', 'Thal'];
const SEA_B = ['wen', 'ath', 'ora', 'is', 'eld', 'ane', 'mor', 'ith', 'el', 'und'];
const SEA_KIND = [(n) => `The ${n} Sea`, (n) => `${n} Sound`, (n) => `Bay of ${n}`, (n) => `${n} Strait`, (n) => `The ${n} Deep`, (n) => `Gulf of ${n}`];

function makeSeas(rng, W, H, cells, provinces, target, meanArea) {
  const N = W * H;
  const wmask = new Uint8Array(N);
  for (let c = 0; c < N; c++) wmask[c] = cells[c] < 0 ? 1 : 0;
  const wc = components(wmask, W, H, 1);
  const seaMin = Math.max(1200, meanArea * 1.5);
  const isSea = wc.sizes.map((s, i) => wc.edge[i] || s >= seaMin);
  const nb4 = (c) => { const x = c % W, y = (c / W) | 0; return [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]; };
  const dist = new Uint16Array(N).fill(65535), dq = [];
  for (let c = 0; c < N; c++) if (wmask[c] && nb4(c).some(n => n >= 0 && cells[n] >= 0)) { dist[c] = 1; dq.push(c); }
  for (let i = 0; i < dq.length; i++) for (const n of nb4(dq[i])) if (n >= 0 && wmask[n] && dist[n] > dist[dq[i]] + 1) { dist[n] = dist[dq[i]] + 1; dq.push(n); }
  const total = wc.sizes.reduce((a, s, i) => a + (isSea[i] ? s : 0), 0) || 1;
  const byBody = new Map();
  for (let c = 0; c < N; c++) if (wmask[c] && isSea[wc.comp[c]]) { const b = wc.comp[c]; if (!byBody.has(b)) byBody.set(b, []); byBody.get(b).push(c); }
  const seeds = [];
  for (const [b, list] of [...byBody].sort((x, y) => x[0] - y[0])) {
    const n = Math.max(1, Math.round(target * wc.sizes[b] / total));
    let pool = list.filter(c => dist[c] >= 6 && dist[c] <= 40);
    if (!pool.length) pool = list;
    let minD = Math.sqrt(wc.sizes[b] / n) * 0.9, mine = [];
    for (let t = 0; t < 6000 && mine.length < n; t++) {
      const c = pool[Math.floor(rng() * pool.length)], x = c % W, y = (c / W) | 0;
      if (mine.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 >= minD * minD)) mine.push({ x, y, c });
      if (t % 1000 === 999) minD *= 0.85;
    }
    if (!mine.length) { const c = pool[0]; mine.push({ x: c % W, y: (c / W) | 0, c }); }
    seeds.push(...mine);
  }
  if (seeds.length > 120) seeds.length = 120;
  const zone = new Int8Array(N).fill(-1), dd = new Float32Array(N).fill(Infinity), hp = new Heap();
  seeds.forEach((s, i) => { dd[s.c] = 0; hp.push(0, s.c * 128 + i); });
  const rough = fbm(rng, 3, W, H);
  while (hp.size) {
    const packed = hp.pop(), d = hp.lastKey, c = Math.floor(packed / 128), z = packed % 128;
    if (zone[c] >= 0) continue;
    zone[c] = z;
    for (const n of nb4(c)) {
      if (n < 0 || !wmask[n] || zone[n] >= 0 || !isSea[wc.comp[n]]) continue;
      const nd = d + 0.7 + rough((n % W) * 2, ((n / W) | 0) * 2) * 1.4;
      if (nd < dd[n]) { dd[n] = nd; hp.push(nd, n * 128 + z); }
    }
  }
  const Z = seeds.length;
  const coasts = Array.from({ length: Z }, () => new Set()), adj = Array.from({ length: Z }, () => new Set());
  const sx = new Array(Z).fill(0), sy = new Array(Z).fill(0), sn = new Array(Z).fill(0), edge = new Array(Z).fill(false);
  for (let c = 0; c < N; c++) {
    const z = zone[c]; if (z < 0) continue;
    const x = c % W, y = (c / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge[z] = true;
    if (dist[c] <= 30) { sx[z] += x; sy[z] += y; sn[z]++; }
    for (const n of nb4(c)) {
      if (n < 0) continue;
      if (cells[n] >= 0) coasts[z].add(cells[n]);
      else if (zone[n] >= 0 && zone[n] !== z) adj[z].add(zone[n]);
    }
  }
  const used = new Set(), seas = [];
  for (let z = 0; z < Z; z++) {
    const mx = sn[z] ? sx[z] / sn[z] : seeds[z].x, my = sn[z] ? sy[z] / sn[z] : seeds[z].y;
    let best = seeds[z].c, bd = Infinity;
    for (let c = 0; c < N; c++) if (zone[c] === z && dist[c] >= 5) { const e = (c % W - mx) ** 2 + (((c / W) | 0) - my) ** 2; if (e < bd) { bd = e; best = c; } }
    let name;
    for (let t = 0; t < 30; t++) { name = rng.pick(SEA_KIND)(rng.pick(SEA_A) + rng.pick(SEA_B)); if (!used.has(name)) break; }
    used.add(name);
    seas.push({ id: z, name, lx: best % W, ly: (best / W) | 0, coasts: [...coasts[z]].sort((a, b) => a - b), neighbors: [...adj[z]].sort((a, b) => a - b), ocean: edge[z], fish: 1 + Math.floor(rng() * 3) });
  }
  for (const p of provinces) p.seas = seas.filter(s => s.coasts.includes(p.id)).map(s => s.id);
  return { seas, seaCells: zone, dist };
}

// river lines for the map, from each spring to the water or the river it joins
function traceRivers(W, H, land, cells, down, acc, Tr) {
  const N = W * H, up = new Uint8Array(N), done = new Uint8Array(N), out = [];
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= Tr && down[c] >= 0 && land[down[c]]) up[down[c]] = 1;
  for (let c = 0; c < N; c++) {
    if (!land[c] || acc[c] < Tr || up[c]) continue;
    const pts = [], provs = [];
    let k = 0, cur = c;
    while (cur >= 0) {
      const x = cur % W, y = (cur / W) | 0, p = land[cur] ? cells[cur] : (pts.length ? pts[pts.length - 1].p : -1);
      if (k % 4 === 0 || !land[cur] || done[cur]) pts.push({ x: x + 0.5, y: y + 0.5, p });
      if (p >= 0 && !provs.includes(p)) provs.push(p);
      if (!land[cur] || done[cur]) break;
      done[cur] = 1; k++;
      cur = down[cur];
    }
    if (pts.length >= 2) out.push({ from: cells[c], pts, provs });
  }
  return out;
}

// ------------------------------------------------------------------ 09 starting realms
// Fairness, not symmetry: every capital can feed itself, has land to grow into and room from its
// rivals by travel time; each people is matched to the homeland that suits it best. Returns
// { realms } or { why } when this world cannot hold the realms asked for.
export const crossTravel = (p, n) => CROSSING[p.cross?.[n]]?.travel || 1;
export function placeRealms(world, ancestries, count, seed, attempt) {
  const rng = makeLocalRng(hashString(`realms:${seed}:${attempt}`));
  const prov = world.provinces, P = prov.length;
  const lmSize = {};
  for (const p of prov) lmSize[p.landmass] = (lmSize[p.landmass] || 0) + 1;
  const farm = (p) => TERRAIN[p.terrain].farm + (p.river ? 2 : 0);
  const cands = prov.filter(p => farm(p) >= 3 && p.neighbors.length >= 3 && lmSize[p.landmass] >= Math.min(5, Math.ceil(P / 10)) && !['mountains', 'desert', 'tundra'].includes(p.terrain)).map(p => p.id);
  if (cands.length < count * 2) return { why: 'too few fertile heartlands' };
  const travel = (from) => {
    const d = new Array(P).fill(Infinity); d[from] = 0;
    const hp = new Heap(); hp.push(0, from);
    while (hp.size) {
      const c = hp.pop(), k = hp.lastKey; if (k > d[c]) continue;
      for (const n of prov[c].neighbors) { const nd = k + TERRAIN[prov[n].terrain].move * crossTravel(prov[c], n); if (nd < d[n]) { d[n] = nd; hp.push(nd, n); } }
    }
    return d;
  };
  const D = {};
  for (const c of cands) D[c] = travel(c);
  let best = null, bestScore = -Infinity, why = 'capitals too crowded';
  for (let t = 0; t < 300; t++) {
    const set = [cands[Math.floor(rng() * cands.length)]];
    while (set.length < count) {
      let far = -1, fd = -1;
      for (const c of cands) { if (set.includes(c)) continue; const md = Math.min(...set.map(s => D[s][c])) * (0.9 + rng() * 0.2); if (md > fd) { fd = md; far = c; } }
      set.push(far);
    }
    const hops = (a, b) => prov[a].neighbors.includes(b);
    if (set.some((a, i) => set.some((b, j) => i < j && (a === b || hops(a, b) || prov[a].neighbors.some(n => prov[b].neighbors.includes(n)))))) continue;
    // land to grow into: provinces nearer this capital than any other, within three steps
    const near = set.map(() => 0);
    for (const p of prov) {
      let bi = -1, bd = Infinity;
      set.forEach((s, i) => { if (D[s][p.id] < bd) { bd = D[s][p.id]; bi = i; } });
      if (bi >= 0 && p.id !== set[bi] && bd <= 3 * 24) near[bi]++;
    }
    if (Math.min(...near) < 3) { why = 'a capital had no room to grow'; continue; }
    const minPair = Math.min(...set.flatMap((a, i) => set.slice(i + 1).map(b => D[a][b])));
    const score = minPair + 2 * Math.min(...set.map(s => prov[s].capacity)) + Math.min(...near);
    if (score > bestScore) { bestScore = score; best = set; }
  }
  if (!best) return { why };
  // each people to the homeland that suits it best, the player's slot first
  const left = [...best], realms = [];
  for (let i = 0; i < count; i++) {
    const anc = (ancestries && ancestries[i]) || 'human', A = ANCESTRIES[anc] || ANCESTRIES.human, Hm = A.home;
    const fit = (id) => { const p = prov[id]; return (A.hab[p.terrain] || 0) + (p.terrain === Hm.cap ? 15 : 0) + (p.neighbors.some(n => prov[n].terrain === Hm.a) ? 5 : 0) + (p.neighbors.some(n => prov[n].terrain === Hm.b) ? 5 : 0) + p.capacity; };
    left.sort((a, b) => fit(b) - fit(a));
    const cap = left.shift();
    const taken = new Set([...best, ...realms.flat()]);
    const others = best.filter(o => o !== cap);
    const priv = prov[cap].neighbors.filter(n => !taken.has(n) && !others.some(o => prov[o].neighbors.includes(n)) && prov[cap].cross[n] !== 'sea');
    if (priv.length < 2) return { why: 'a capital had no land of its own around it' };
    const a = [...priv].sort((x, y) => (farm(prov[y]) + (prov[y].terrain === Hm.a ? 3 : 0)) - (farm(prov[x]) + (prov[x].terrain === Hm.a ? 3 : 0)))[0];
    const hi = (p) => (p.terrain === 'hills' || p.terrain === 'mountains' ? 3 : 0) + (p.terrain === Hm.b ? 2 : 0);
    const b = priv.filter(n => n !== a).sort((x, y) => hi(prov[y]) - hi(prov[x]))[0];
    realms.push([cap, a, b]);
    // the starting deposits the reference economy needs
    const C = prov[cap], Bp = prov[b];
    C.deposits.iron = Math.max(1, C.deposits.iron || 0);
    if (Hm.capStone) C.deposits.stone = true;
    Bp.deposits.iron = 2; Bp.deposits.stone = true;
  }
  return { realms };
}

// ------------------------------------------------------------------ hidden facts
// Deposits follow geology: ores where plates pressed the land up, each plate richer or poorer in
// iron and coal, so deposits cluster. Threats keep to their habitats and away from capitals.
export function placeFacts(world, realms, seed, attempt) {
  const rng = makeLocalRng(hashString(`facts:${seed}:${attempt}`));
  const prov = world.provinces, P = prov.length;
  const start = new Set(realms.flat()), caps = new Set(realms.map(r => r[0]));
  const nearCap = new Set(); for (const c of caps) { nearCap.add(c); for (const n of prov[c].neighbors) nearCap.add(n); }
  const ironR = [], coalR = [];
  for (let i = 0; i < 64; i++) { ironR.push(0.5 + rng() * 1.1); coalR.push(0.5 + rng() * 1.1); }
  for (const p of prov) {
    const t = p.terrain, high = t === 'hills' || t === 'mountains', ir = ironR[p._plate % 64], cr = coalR[p._plate % 64];
    if (!start.has(p.id)) {
      if (high) {
        if (rng() < Math.min(0.9, (0.35 + p._upl * 1.2) * ir)) p.deposits.iron = rng.int(1, 3);
        if (rng() < 0.6) p.deposits.stone = true;
        if (rng() < (t === 'mountains' ? 0.55 : 0.35)) p.deposits.deepIron = rng.int(1, 2);
      } else if (rng() < 0.1 * ir) p.deposits.iron = 1;
      if ((t === 'plains' || t === 'desert') && rng() < 0.22) p.deposits.stone = true;
    }
    const chance = { hills: 0.5, mountains: 0.3, marsh: 0.35, forest: 0.2, tundra: 0.2, desert: 0.12, plains: 0.1 }[t] * cr;
    p.deposits.coal = rng() < chance ? rng.int(1, 2) : 0;
  }
  const wild = prov.filter(p => !start.has(p.id) && !nearCap.has(p.id)).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const scale = P / 30;
  const nT = Math.round(rng.int(5, 7) * scale);
  for (const p of wild.slice(0, nT)) {
    const t = p.terrain;
    const kind = t === 'forest' || t === 'mountains' || t === 'tundra' ? (rng() < 0.6 ? 'wolves' : 'bandits') : t === 'desert' ? (rng() < 0.4 ? 'brigands' : 'bandits') : (rng() < 0.3 ? 'brigands' : 'bandits');
    p.threat = { kind, strength: kind === 'brigands' ? rng.int(600, 900) : rng.int(200, 550) };
  }
  const variants = ['engineers', 'wardens', 'archivists'], off = rng.int(0, 2);
  wild.slice(nT, nT + Math.round(rng.int(3, 4) * scale)).forEach((p, i) => { p.ruin = true; p.siteVariant = variants[(i + off) % 3]; });
  const free = prov.filter(p => !start.has(p.id) && !p.ruin && !p.threat);
  const pickActor = (pred, n) => {
    const pool = free.filter(p => !p.envActor && pred(p)).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = [];
    for (const p of pool) { if (out.length >= n) break; if (out.some(o => o.neighbors.includes(p.id))) continue; out.push(p); }
    return out;
  };
  let groves = pickActor(p => p.terrain === 'forest' || p.terrain === 'marsh', 2);
  if (groves.length < 2) groves = groves.concat(pickActor(p => p.terrain !== 'mountains' && !groves.some(g => g === p || g.neighbors.includes(p.id)), 2 - groves.length));
  for (const p of groves) { p.envActor = 'grove'; const v = rng.int(55, 75); p.env = { verdant: v }; p.envStage = { verdant: v >= 60 ? 3 : 2 }; }
  for (const p of pickActor(p => p.terrain !== 'mountains', 2)) { p.envActor = 'barrow'; const v = rng.int(40, 55); p.env = { deathly: v }; p.envStage = { deathly: 2 }; }
  for (const p of prov) { delete p._upl; delete p._plate; }
}
