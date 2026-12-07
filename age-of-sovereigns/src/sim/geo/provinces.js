// 04 ProvinceGenerator: provinces drawn over the finished land. Seeds fall densely where the land
// can feed many people (river valleys, sheltered coasts) and sparsely over desert, ice and
// mountains; provinces grow cell by cell, and a ridge crest is costly to grow across, so borders
// follow the mountains and rivers. Every province then gets the reason it exists (its feature).

import { Heap, quantile, fbm, gridField, nb4, makeName } from './util.js';
import { TN, TI } from './climate.js';

// settlement potential of each kind of land: how densely provinces are drawn over it
const TW = [1, 0.62, 0.5, 0.16, 0.42, 0.13, 0.13];

export const FEATURES = {
  delta: 'River mouth: the river meets the sea here; trade and silt',
  floodplain: 'Floodplain: rich soil along a great river',
  oasis: 'Oasis: water in the desert, the only farmland for days',
  harbour: 'Natural harbour: deep, sheltered water',
  valley: 'River valley among hills',
  pass: 'Mountain pass: the way through the range',
  highland: 'Highland: high, poor and hard to take',
  basin: 'Basin: a lowland ringed by heights',
  isthmus: 'Isthmus: a neck of land between two seas',
  island: 'Island: the sea is its border',
  lakeshore: 'Lakeshore: fish, reeds and a road along the water',
  coast: 'Coast', plain: 'Open plain', forest: 'Forest', marsh: 'Marshland', desert: 'Desert', tundra: 'Frozen land', hills: 'Hill country', mountains: 'Mountains',
};

// how sheltered each water cell next to the land is: of 8 rays cast over the water, how many meet land
function shelter(W, H, land, isSea) {
  const N = W * H, sh = new Float32Array(N), R = Math.max(12, Math.round(W * 0.03));
  const dirs = []; for (let k = 0; k < 8; k++) dirs.push([Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
  for (let c = 0; c < N; c++) {
    if (!isSea[c]) continue;
    const x = c % W, y = (c / W) | 0;
    if (!((x > 0 && land[c - 1]) || (x < W - 1 && land[c + 1]) || (y > 0 && land[c - W]) || (y < H - 1 && land[c + W]))) continue;
    let hit = 0;
    for (const [dx, dy] of dirs) {
      for (let s = 2; s <= R; s++) {
        const xx = Math.round(x + dx * s), yy = Math.round(y + dy * s);
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) break;
        if (land[yy * W + xx]) { hit++; break; }
      }
    }
    sh[c] = hit / 8;
  }
  return sh;
}

export function makeProvinces(rng, W, H, P, L, Hy, C, ter, isSea) {
  const N = W * H, { land, lc, coastD, elev, upl, range, T } = L, { acc, nr, T0 } = Hy, { temp, rain } = C;
  const lm = lc.comp, o = [0, 0, 0, 0];
  let landArea = 0; for (let c = 0; c < N; c++) landArea += land[c];
  const meanArea = landArea / P;
  const fail = (why) => ({ ok: false, why });
  const wgt = new Float32Array(N), landCells = new Int32Array(landArea);
  let li = 0;
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    landCells[li++] = c;
    wgt[c] = TW[ter[c]] * (1 + 1.2 * (nr[c] <= 4 ? 1 - nr[c] / 5 : 0)) * (1 + 0.5 * Math.exp(-coastD[c] / (0.02 * W)));
  }

  // seeds: a variable-radius scatter, dense where the land can feed many, sparse elsewhere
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
  const crowd = (s, list) => { let m = Infinity; for (const q of list) if (q !== s) m = Math.min(m, Math.hypot(q.x - s.x, q.y - s.y) / ((q.r + s.r) / 2)); return m; };
  const dropCrowded = (list, may) => {
    let bi = -1, bv = Infinity;
    list.forEach((s, i) => { if (!may(s)) return; const v = crowd(s, list); if (v < bv) { bv = v; bi = i; } });
    if (bi >= 0) list.splice(bi, 1);
  };
  while (seeds.length > P) dropCrowded(seeds, () => true);
  for (let Lm = 0; Lm < lc.count; Lm++) {
    if (seeds.some(s => lm[s.c] === Lm)) continue;
    let bc = -1, bd = -1;
    for (let c = 0; c < N; c++) if (lm[c] === Lm && coastD[c] > bd) { bd = coastD[c]; bc = c; }
    const per = (l) => seeds.filter(s => lm[s.c] === l).length;
    dropCrowded(seeds, s => per(lm[s.c]) > 1);
    seeds.push({ c: bc, x: bc % W, y: (bc / W) | 0, r: 1 });
  }
  if (seeds.length !== P) return fail('provinces could not cover every landmass');

  // growth: costly up a ridge and across a river, cheap across land that supports few
  const cells = new Int16Array(N).fill(-1);
  const roughF = gridField(fbm(rng, 4, W, H), W, H, 2, 2.2), rough = new Float32Array(N);
  for (let c = 0; c < N; c++) if (land[c]) rough[c] = roughF(c % W, (c / W) | 0);
  const dist = new Float32Array(N).fill(Infinity);
  const gh = new Heap(), Kp = 256;
  seeds.forEach((s, i) => { dist[s.c] = 0; gh.push(0, s.c * Kp + i); });
  const riv = (c) => acc[c] >= T0 * 2;
  while (gh.size) {
    const packed = gh.pop(), d = gh.lastKey;
    const c = Math.floor(packed / Kp), p = packed % Kp;
    if (cells[c] >= 0) continue;
    cells[c] = p;
    for (const n of nb4(c, W, H, o)) {
      if (n < 0 || !land[n] || cells[n] >= 0) continue;
      const nd = d + (0.55 + rough[n] * 0.9) * (0.45 + 0.55 * Math.sqrt(wgt[n]))
        + Math.max(0, elev[n] - elev[c]) * 30 + Math.max(0, upl[n] - upl[c]) * 45 + upl[n] * 2 + (riv(c) !== riv(n) ? 2.5 : 0);
      if (nd < dist[n]) { dist[n] = nd; gh.push(nd, n * Kp + p); }
    }
  }

  // facts
  const sh = shelter(W, H, land, isSea);
  const area = new Array(P).fill(0), coastal = new Array(P).fill(false), lakeside = new Array(P).fill(false), adj = Array.from({ length: P }, () => new Set());
  const sx = new Array(P).fill(0), sy = new Array(P).fill(0), se = new Array(P).fill(0), st = new Array(P).fill(0), sr = new Array(P).fill(0);
  const sw = new Array(P).fill(0), su = new Array(P).fill(0), mx = new Array(P).fill(0), harb = new Array(P).fill(0), perim = new Array(P).fill(0);
  const tc = Array.from({ length: P }, () => new Array(7).fill(0)), rc = Array.from({ length: P }, () => new Map());
  const mouth = new Array(P).fill(0);
  const border = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    const x = c % W, y = (c / W) | 0;
    area[p]++; sx[p] += x; sy[p] += y; se[p] += elev[c]; st[p] += temp[c]; sr[p] += rain[c]; sw[p] += wgt[c]; su[p] += upl[c];
    tc[p][ter[c]]++; if (acc[c] > mx[p]) mx[p] = acc[c];
    if (range[c] >= 0) rc[p].set(range[c], (rc[p].get(range[c]) || 0) + 1);
    nb4(c, W, H, o);
    for (const n of o) {
      if (n < 0) { border[c] = 1; continue; }
      const q = cells[n];
      if (q < 0) {
        border[c] = 1; perim[p]++;
        if (isSea[n]) { coastal[p] = true; if (sh[n] > harb[p]) harb[p] = sh[n]; if (acc[c] >= T0 * 2) mouth[p] = Math.max(mouth[p], acc[c]); } else lakeside[p] = true;
      } else if (q !== p) { adj[p].add(q); border[c] = 1; perim[p]++; }
    }
  }
  if (Math.min(...area) < meanArea * 0.08) return fail('a province came out too small');
  // label point: the most interior cell
  const dt = new Int32Array(N).fill(1e9), q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let c = 0; c < N; c++) if (cells[c] >= 0 && border[c]) { dt[c] = 0; q[qt++] = c; }
  while (qh < qt) {
    const c = q[qh++];
    for (const n of nb4(c, W, H, o)) if (n >= 0 && cells[n] === cells[c] && dt[n] > dt[c] + 1) { dt[n] = dt[c] + 1; q[qt++] = n; }
  }
  const lx = new Array(P).fill(0), ly = new Array(P).fill(0), ld = new Array(P).fill(-1);
  for (let c = 0; c < N; c++) { const p = cells[c]; if (p >= 0 && dt[c] > ld[p]) { ld[p] = dt[c]; lx[p] = c % W; ly[p] = (c / W) | 0; } }

  // rivers that matter: about two provinces in five lie on one
  const mxs = [...mx].sort((a, b) => a - b);
  const Tr = Math.max(T0 * 0.35, quantile(mxs, 0.6));
  const avgW = sw.reduce((a, b) => a + b, 0) / landArea;
  const used = new Set(), provinces = [];
  for (let p = 0; p < P; p++) {
    const s = tc[p].map(n => n / area[p]);
    let terrain;
    if (s[TI.mountains] >= 0.34) terrain = 'mountains';
    else if (s[TI.mountains] + s[TI.hills] >= 0.42) terrain = 'hills';
    else {
      let bk = TI.plains, bv = -1;
      for (const k of [TI.plains, TI.forest, TI.marsh, TI.desert, TI.tundra]) if (s[k] > bv) { bv = s[k]; bk = k; }
      terrain = TN[bk];
    }
    const river = mx[p] >= Tr;
    let rg = -1, rn = 0; for (const [k, n] of rc[p]) if (n > rn) { rn = n; rg = k; }
    provinces.push({
      id: p, name: makeName(rng, used), terrain, river, coastal: coastal[p], area: area[p],
      neighbors: [...adj[p]].sort((a, b) => a - b),
      lx: lx[p], ly: ly[p], cx: Math.round(sx[p] / area[p]), cy: Math.round(sy[p] / area[p]),
      deposits: { iron: 0, stone: false, deepIron: 0 }, threat: null, ruin: false,
      landmass: lm[seeds[p].c], region: 0, cross: {},
      elev: Math.round(100 * Math.max(0, Math.min(1, (se[p] / area[p] - T.eMin) / (T.eMax - T.eMin || 1)))),
      temp: Math.round(100 * Math.max(0, Math.min(1, st[p] / area[p]))),
      rain: Math.round(100 * Math.max(0, Math.min(1, sr[p] / area[p]))),
      capacity: Math.max(1, Math.round(10 * sw[p] / (meanArea * avgW))),
      ...(terrain === 'desert' && river ? { oasis: true } : {}),
      ...(lakeside[p] ? { lake: true } : {}),
      ...(rg >= 0 && rn >= area[p] * 0.15 ? { range: rg } : {}),
      _upl: su[p] / area[p], _plate: rg >= 0 ? rg + 1 : 40 + (lm[seeds[p].c] % 20),
      _harb: harb[p], _mouth: mouth[p] > 0, _perim: perim[p],
    });
  }
  return { ok: true, provinces, cells, border, Tr, meanArea, landArea, sh };
}

// the reason each province exists, once crossings and landmasses are known
export function provinceFeatures(provinces, L, lmSize) {
  for (const p of provinces) {
    const t = p.terrain;
    let f;
    if (lmSize[p.landmass] <= 2) f = 'island';
    else if (p.oasis) f = 'oasis';
    else if (p._mouth && p.river && p.coastal) f = 'delta';
    else if (t === 'mountains') f = Object.values(p.cross).includes('pass') && p.neighbors.length >= 2 ? 'pass' : 'highland';
    else if (p.coastal && p._harb >= 0.75) f = 'harbour';
    else if (p._isthmus) f = 'isthmus';
    else if (p.river && (t === 'plains' || t === 'marsh' || t === 'desert') && p.elev < 35) f = 'floodplain';
    else if (p.river && t === 'hills') f = 'valley';
    else if (p._basin) f = 'basin';
    else if (p.lake) f = 'lakeshore';
    else if (p.coastal) f = 'coast';
    else f = t === 'plains' ? 'plain' : t;
    p.feature = f;
  }
}
