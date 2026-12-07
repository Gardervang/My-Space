// 02 HydrologyGenerator: every land cell drains to the water (priority flood from the coast);
// rain gathers into rivers with tributaries (Strahler order); deep closed hollows keep their
// lakes; the greatest rivers are named. Rivers are drawn from the flow, so they always run downhill
// to a sea or a lake.

import { Heap, cellNoise, nb4 } from './util.js';

const D8X = [-1, 1, 0, 0, -1, 1, -1, 1], D8Y = [0, 0, -1, 1, -1, -1, 1, 1];

function bfsNear(W, H, land, isSrc, maxD) {
  const N = W * H, d = new Uint8Array(N).fill(255), q = new Int32Array(N), o = [0, 0, 0, 0];
  let qh = 0, qt = 0;
  for (let c = 0; c < N; c++) if (land[c] && isSrc(c)) { d[c] = 0; q[qt++] = c; }
  while (qh < qt) {
    const c = q[qh++]; if (d[c] >= maxD) continue;
    for (const n of nb4(c, W, H, o)) if (n >= 0 && land[n] && d[n] > d[c] + 1) { d[n] = d[c] + 1; q[qt++] = n; }
  }
  return d;
}

export function makeHydrology(rng, W, H, L, C, meanArea, params = {}) {
  const { land, elev, features } = L, { rain } = C, N = W * H, o = [0, 0, 0, 0];
  let landArea = 0;
  for (let c = 0; c < N; c++) landArea += land[c];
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
    // eight directions, so rivers run at any angle instead of along the grid
    const x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 8; k++) {
      const dx = D8X[k], dy = D8Y[k];
      if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H) continue;
      const n = c + dy * W + dx;
      if (!land[n] || seen[n]) continue;
      // across a filled hollow the water wanders (a jittered rise) instead of running in ruled lines
      seen[n] = 1; down[n] = c; fill[n] = Math.max(elev[n], fill[c] + 2e-5 * (0.2 + cellNoise(n))); heap.push(fill[n], n);
    }
  }
  const acc = new Float32Array(N);
  let rainSum = 0;
  for (let c = 0; c < N; c++) if (land[c]) { acc[c] = Math.max(0.05, rain[c]); rainSum += acc[c]; }
  const avgRain = rainSum / landArea, T0 = meanArea * avgRain;
  // a river civilization's river is fed from far-off wet highlands
  for (const f of features) if (f.kind === 'rivervalley' || f.kind === 'heartland') {
    const c = Math.round(f.pts[0].y) * W + Math.round(f.pts[0].x);
    if (land[c]) acc[c] += T0 * (f.kind === 'heartland' ? 1.2 : 3 + rng() * 2);
  }
  for (let i = fo - 1; i >= 0; i--) { const c = flow[i], d = down[c]; if (d >= 0 && land[d]) acc[d] += acc[c]; }

  // lakes: deep closed hollows keep their water (the rivers run into them and out again)
  const lakeD = params.lakeDepth ?? 0.03, lake = new Uint8Array(N), lakes = [];
  const lmask = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (land[c] && fill[c] - elev[c] > lakeD) lmask[c] = 1;
  const lseen = new Uint8Array(N), stack = [];
  let lakeArea = 0;
  for (let c0 = 0; c0 < N; c0++) {
    if (!lmask[c0] || lseen[c0]) continue;
    const list = []; stack.length = 0; stack.push(c0); lseen[c0] = 1;
    while (stack.length) { const c = stack.pop(); list.push(c); for (const n of nb4(c, W, H, o)) if (n >= 0 && lmask[n] && !lseen[n]) { lseen[n] = 1; stack.push(n); } }
    if (list.length >= 25 && lakeArea + list.length <= landArea * 0.02) {
      lakeArea += list.length;
      let sx = 0, sy = 0; for (const c of list) { lake[c] = 1; sx += c % W; sy += (c / W) | 0; }
      lakes.push({ cells: list.length, x: sx / list.length, y: sy / list.length });
    }
  }
  for (let c = 0; c < N; c++) if (lake[c]) land[c] = 0;

  // Strahler order on the river network (cells that gather enough water)
  const Tlow = T0 * 0.35, ordIn = new Uint8Array(N), nIn = new Uint8Array(N), order = new Uint8Array(N);
  for (let i = fo - 1; i >= 0; i--) {
    const c = flow[i]; if (!land[c] || acc[c] < Tlow) continue;
    const v = ordIn[c] === 0 ? 1 : nIn[c] >= 2 ? ordIn[c] + 1 : ordIn[c];
    order[c] = v;
    const d = down[c];
    if (d >= 0 && land[d]) { if (v > ordIn[d]) { ordIn[d] = v; nIn[d] = 1; } else if (v === ordIn[d]) nIn[d]++; }
  }

  const nr = bfsNear(W, H, land, (c) => acc[c] >= T0, 5);
  const nb = bfsNear(W, H, land, (c) => acc[c] >= T0 * 2.5, 4);
  const nearBig = new Uint8Array(N);
  for (let c = 0; c < N; c++) nearBig[c] = nb[c] <= 4 ? 1 : 0;
  return { down, acc, fill, flow, fo, T0, avgRain, order, nr, nearBig, lake, lakes };
}

// river lines for the map: the named great rivers first (each traced from its source down its
// main stem), then every other spring down to the water or the river it joins
export function traceRivers(W, H, land, cells, Hy, Tr, nameRoot) {
  const { down, acc, order } = Hy, N = W * H;
  const up = new Uint8Array(N), done = new Uint8Array(N), out = [];
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= Tr && down[c] >= 0 && land[down[c]]) up[down[c]] = 1;
  // mouths, largest first; the main stem runs up the larger branch at every fork
  const mouths = [];
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= Tr && !(down[c] >= 0 && land[down[c]])) mouths.push(c);
  mouths.sort((a, b) => acc[b] - acc[a] || a - b);
  const upMax = new Int32Array(N).fill(-1);
  for (let c = 0; c < N; c++) {
    const d = down[c];
    if (land[c] && d >= 0 && land[d] && acc[c] >= Tr && (upMax[d] < 0 || acc[c] > acc[upMax[d]])) upMax[d] = c;
  }
  const named = [];
  const nMajor = Math.min(mouths.length, Math.max(2, Math.round(Math.sqrt(mouths.length) * 0.9)));
  const trace = (c, name) => {
    const pts = [], provs = [];
    let k = 0, cur = c, ord = 0, len = 0;
    while (cur >= 0) {
      const x = cur % W, y = (cur / W) | 0, p = land[cur] ? cells[cur] : (pts.length ? pts[pts.length - 1].p : -1);
      if (k % 4 === 0 || !land[cur] || done[cur]) pts.push({ x: x + 0.5, y: y + 0.5, p });
      if (p >= 0 && !provs.includes(p)) provs.push(p);
      if (!land[cur] || done[cur]) break;
      done[cur] = 1; k++; len++; ord = Math.max(ord, order[cur]);
      cur = down[cur];
    }
    if (pts.length >= 2) out.push({ from: cells[c], pts, provs, order: ord, len, ...(name ? { name } : {}) });
    return provs;
  };
  for (let i = 0; i < nMajor; i++) {
    let head = mouths[i];
    while (upMax[head] >= 0) head = upMax[head];
    const name = nameRoot();
    const provs = trace(head, name);
    named.push({ name, provs, mouth: mouths[i], flow: acc[mouths[i]] });
  }
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= Tr && !up[c] && !done[c]) trace(c, null);
  // rivers leaving lakes start where the lake spills
  for (let c = 0; c < N; c++) if (land[c] && acc[c] >= Tr && !done[c]) trace(c, null);
  return { rivers: out, named };
}
