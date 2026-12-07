// 05 ConnectionGenerator: movement is not the same as a shared border. Two provinces may touch
// along a mountain crest that no army can cross; a range of six provinces may have one pass.
//   borders   — provinces that touch on the map (geography)
//   neighbors — provinces one can move between (borders that are passable, plus straits and sea lanes)
// Then the strategic analysis: travel times over the movement graph, how much of the world's
// traffic (weighted by how many people live at either end) runs through each province and each
// crossing, and how far everyone must go round when a crossing is closed. A pass is important
// because the map makes it so, not because it was tagged.

import { Heap } from './util.js';
import { TERRAIN } from '../data.js';

const CROSS_TRAVEL = { strait: 1.5, sea: 3 };

export function makeConnections(W, H, provinces, cells, L, Hy, Tr, isSea, params = {}) {
  const N = W * H, P = provinces.length, { land, elev, T, lc } = L, { acc } = Hy, lm = lc.comp;
  const fail = (why) => ({ ok: false, why });
  // the shared border of each pair: its length, river cells, and its lowest point
  const bstat = new Map();
  for (let c = 0; c < N; c++) {
    const p = cells[c]; if (p < 0) continue;
    const x = c % W;
    for (const n of [x < W - 1 ? c + 1 : -1, c + W < N ? c + W : -1]) {
      if (n < 0) continue;
      const o = cells[n]; if (o < 0 || o === p) continue;
      const key = p < o ? p * 256 + o : o * 256 + p;
      let b = bstat.get(key); if (!b) { b = { n: 0, river: 0, low: Infinity, lc: -1 }; bstat.set(key, b); }
      b.n++; if (acc[c] >= Tr || acc[n] >= Tr) b.river++;
      const h = Math.max(elev[c], elev[n]);
      if (h < b.low) { b.low = h; b.lc = c; }
    }
  }
  for (const p of provinces) p.borders = [...p.neighbors];
  const link = (a, b, kind) => { provinces[a].cross[b] = kind; provinces[b].cross[a] = kind; };
  const unlink = (a, b) => {
    provinces[a].neighbors = provinces[a].neighbors.filter(n => n !== b);
    provinces[b].neighbors = provinces[b].neighbors.filter(n => n !== a);
  };
  // crests: borders whose lowest point is still above the mountain line
  const crestT = T.mtT + (params.crest ?? 0.15) * (T.peakT - T.mtT);
  const crests = [];
  for (const [key, b] of bstat) {
    const a = Math.floor(key / 256), o = key % 256, pa = provinces[a], po = provinces[o];
    if (b.low >= crestT) crests.push({ a, o, low: b.low });
    else if (pa.terrain === 'mountains' || po.terrain === 'mountains' || b.low >= T.mtT) link(a, o, 'pass');
    else if (b.river >= 3) link(a, o, 'river');
  }
  // the highest crests are closed first, as long as every landmass stays whole on foot and no
  // province is shut in; the crests that must stay open are the passes
  crests.sort((x, y) => y.low - x.low || x.a - y.a || x.o - y.o);
  const walkable = (from, skipA, skipB) => {
    const seen = new Set([from]), q = [from];
    for (let i = 0; i < q.length; i++) for (const n of provinces[q[i]].neighbors) {
      if ((q[i] === skipA && n === skipB) || (q[i] === skipB && n === skipA)) continue;
      if (!seen.has(n)) { seen.add(n); q.push(n); }
    }
    return seen;
  };
  const walls = [];
  for (const e of crests) {
    const pa = provinces[e.a], po = provinces[e.o];
    const minN = (p) => Math.min(2, p.borders.length);
    if (pa.neighbors.length - 1 < minN(pa) || po.neighbors.length - 1 < minN(po)) { link(e.a, e.o, 'pass'); continue; }
    if (!walkable(e.a, e.a, e.o).has(e.o)) { link(e.a, e.o, 'pass'); continue; }
    unlink(e.a, e.o); walls.push([e.a, e.o]);
  }

  // straits and sea lanes between landmasses: fronts spread over the sea from every coast
  const wl = new Int32Array(N).fill(-1), wd = new Uint16Array(N), wo = new Int32Array(N).fill(-1), q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let c = 0; c < N; c++) {
    if (!isSea[c]) continue;
    const x = c % W, y = (c / W) | 0;
    const ln = x > 0 && land[c - 1] ? c - 1 : x < W - 1 && land[c + 1] ? c + 1 : y > 0 && land[c - W] ? c - W : y < H - 1 && land[c + W] ? c + W : -1;
    if (ln >= 0 && cells[ln] >= 0) { wl[c] = lm[ln]; wo[c] = ln; wd[c] = 1; q[qt++] = c; }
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
    for (const n of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]) {
      if (n < 0) continue;
      if (land[n]) { if (cells[n] >= 0 && lm[n] !== wl[c]) meet(wo[c], n, wd[c]); continue; }
      if (!isSea[n]) continue;
      if (wl[n] < 0) { wl[n] = wl[c]; wo[n] = wo[c]; wd[n] = wd[c] + 1; q[qt++] = n; }
      else if (wl[n] !== wl[c]) meet(wo[c], wo[n], wd[c] + wd[n]);
    }
  }
  const straitMax = Math.max(8, Math.round(W * 0.016));
  const lanes = [];
  const lane = (e, kind) => {
    link(e.a, e.b, kind);
    for (const [u, v] of [[e.a, e.b], [e.b, e.a]]) if (!provinces[u].neighbors.includes(v)) provinces[u].neighbors.push(v);
    lanes.push({ a: e.a, b: e.b, kind, x1: e.oa % W + 0.5, y1: ((e.oa / W) | 0) + 0.5, x2: e.ob % W + 0.5, y2: ((e.ob / W) | 0) + 0.5 });
  };
  const per = new Array(P).fill(0);
  for (const e of [...gapP.values()].sort((a, b) => a.g - b.g || a.a - b.a)) {
    if (e.g > straitMax) break;
    if (per[e.a] >= 3 || per[e.b] >= 3) continue;
    lane(e, 'strait'); per[e.a]++; per[e.b]++;
  }
  const uf = Array.from({ length: lc.count }, (_, i) => i);
  const find = (i) => (uf[i] === i ? i : (uf[i] = find(uf[i])));
  for (const p of provinces) for (const n in p.cross) if (p.cross[n] === 'strait') uf[find(p.landmass)] = find(provinces[n].landmass);
  for (const e of [...gapL.values()].sort((a, b) => a.g - b.g || a.a - b.a)) {
    if (find(e.la) === find(e.lb)) continue;
    uf[find(e.la)] = find(e.lb);
    lane(e, e.g <= straitMax ? 'strait' : 'sea');
  }
  for (const p of provinces) p.neighbors.sort((a, b) => a - b);
  const reach = walkable(0, -1, -1);
  if (reach.size !== P) return fail('a landmass could not be reached');
  return { ok: true, lanes, walls, bstat };
}

// ------------------------------------------------------------------ strategic analysis
export const edgeCost = (provinces, a, b) => ((TERRAIN[provinces[a].terrain].move + TERRAIN[provinces[b].terrain].move) / 2) * (CROSS_TRAVEL[provinces[a].cross[b]] || 1);

function dijkstra(provinces, s, skipA = -1, skipB = -1) {
  const P = provinces.length, d = new Float64Array(P).fill(Infinity), hp = new Heap();
  d[s] = 0; hp.push(0, s);
  while (hp.size) {
    const v = hp.pop(), k = hp.lastKey; if (k > d[v]) continue;
    for (const n of provinces[v].neighbors) {
      if ((v === skipA && n === skipB) || (v === skipB && n === skipA)) continue;
      const nd = k + edgeCost(provinces, v, n);
      if (nd < d[n]) { d[n] = nd; hp.push(nd, n); }
    }
  }
  return d;
}

// Brandes' betweenness on the weighted movement graph; each journey counts by the people at
// both ends (capacity), so routes between fertile lands matter most
export function analyseStrategy(provinces) {
  const P = provinces.length, wt = provinces.map(p => p.capacity);
  const nodeB = new Float64Array(P), edgeB = new Map(), eps = 1e-9;
  const ek = (a, b) => (a < b ? a * 256 + b : b * 256 + a);
  for (let s = 0; s < P; s++) {
    const d = new Float64Array(P).fill(Infinity), sig = new Float64Array(P), preds = Array.from({ length: P }, () => []), S = [], hp = new Heap();
    d[s] = 0; sig[s] = 1; hp.push(0, s);
    const done = new Uint8Array(P);
    while (hp.size) {
      const v = hp.pop(), k = hp.lastKey; if (done[v] || k > d[v] + eps) continue;
      done[v] = 1; S.push(v);
      for (const n of provinces[v].neighbors) {
        const nd = k + edgeCost(provinces, v, n);
        if (nd < d[n] - eps) { d[n] = nd; sig[n] = sig[v]; preds[n] = [v]; hp.push(nd, n); }
        else if (Math.abs(nd - d[n]) <= eps) { sig[n] += sig[v]; preds[n].push(v); }
      }
    }
    const delta = new Float64Array(P);
    for (let i = S.length - 1; i >= 0; i--) {
      const w = S[i];
      for (const v of preds[w]) {
        const c = (sig[v] / sig[w]) * (wt[w] + delta[w]);
        const key = ek(v, w); edgeB.set(key, (edgeB.get(key) || 0) + c * wt[s]);
        delta[v] += c;
      }
      if (w !== s) nodeB[w] += delta[w] * wt[s];
    }
  }
  const maxB = Math.max(...nodeB) || 1;
  // crossings: the busiest edges, and how far round one must go if each is closed
  const edges = [...edgeB.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const maxE = edges.length ? edges[0][1] : 1;
  const crossings = [];
  for (const [key, flow] of edges.slice(0, Math.min(edges.length, 40))) {
    const a = Math.floor(key / 256), b = key % 256, w = edgeCost(provinces, a, b);
    const alt = dijkstra(provinces, a, a, b)[b];
    const detour = Number.isFinite(alt) ? alt / w : 99;
    crossings.push({ a, b, kind: provinces[a].cross[b] || 'land', flow: flow / maxE, detour, score: (flow / maxE) * Math.log2(1 + Math.min(detour, 20)) });
  }
  crossings.sort((x, y) => y.score - x.score || x.a - y.a);
  return { nodeB, maxB, crossings };
}

// how much the world loses (extra travel over all weighted journeys) when this crossing is closed
export function closureCost(provinces, a, b) {
  const P = provinces.length, wt = provinces.map(p => p.capacity);
  let base = 0, more = 0, cut = 0;
  for (let s = 0; s < P; s++) {
    const d0 = dijkstra(provinces, s), d1 = dijkstra(provinces, s, a, b);
    for (let t = 0; t < P; t++) {
      if (t === s) continue;
      const w = wt[s] * wt[t]; base += w * d0[t];
      if (Number.isFinite(d1[t])) more += w * (d1[t] - d0[t]); else cut += w;
    }
  }
  return { extra: base ? more / base : 0, cut };
}

export const CROSSING = {
  river: { label: 'river crossing', travel: 1 },
  pass: { label: 'mountain pass', travel: 1 },
  strait: { label: 'strait', travel: 1.5 },
  sea: { label: 'sea lane', travel: 3 },
};
export const crossTravel = (p, n) => CROSSING[p.cross?.[n]]?.travel || 1;
