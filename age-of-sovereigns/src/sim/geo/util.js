// Shared tools of the world generator (Guided Procedural Geography): noise, a binary heap,
// connected components, quantiles and a per-cell hash. No state, no DOM.

export function valueNoise(rng, gw, gh) {
  const g = new Float32Array((gw + 1) * (gh + 1));
  for (let i = 0; i < g.length; i++) g[i] = rng();
  const W1 = gw + 1;
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    let xa = x0 % gw, ya = y0 % gh;
    if (xa < 0) xa += gw;
    if (ya < 0) ya += gh;
    const xb = xa + 1 === gw ? 0 : xa + 1, yb = ya + 1 === gh ? 0 : ya + 1;
    const a = g[ya * W1 + xa], b = g[ya * W1 + xb], c = g[yb * W1 + xa], d = g[yb * W1 + xb];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
// fractal noise over the map, about 0..1; `base` cells across the map width at the first octave.
// (The same values as summing valueNoise octaves, written out flat because it is evaluated
// millions of times.)
export function fbm(rng, octaves, W, H, base = 4) {
  const G = [], GW = [], GH = [], SC = [], AM = [];
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = base * 2 ** o, gh = Math.ceil(cells * H / W) + 1;
    const g = new Float32Array((cells + 1) * (gh + 1));
    for (let i = 0; i < g.length; i++) g[i] = rng();
    G.push(g); GW.push(cells); GH.push(gh); SC.push(cells / W); AM.push(0.5 ** o); total += 0.5 ** o;
  }
  const L = octaves;
  return (x, y) => {
    let v = 0;
    for (let i = 0; i < L; i++) {
      const gw = GW[i], gh = GH[i], s = SC[i], px = x * s, py = y * s;
      const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      let xa = x0 % gw, ya = y0 % gh;
      if (xa < 0) xa += gw;
      if (ya < 0) ya += gh;
      const xb = xa + 1 === gw ? 0 : xa + 1, yb = ya + 1 === gh ? 0 : ya + 1, W1 = gw + 1, g = G[i];
      const a = g[ya * W1 + xa], b = g[ya * W1 + xb], c = g[yb * W1 + xa], d = g[yb * W1 + xb];
      v += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * AM[i];
    }
    return v / total;
  };
}

export class Heap {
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

export const quantile = (sorted, q) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(q * sorted.length)))];
export function cellNoise(c, s = 0) {
  let h = Math.imul((c ^ 0x9e3779b9) + s * 0x632be5ab, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// the four neighbours of cell c (−1 off the map)
export function nb4(c, W, H, out) {
  const x = c % W, y = (c / W) | 0;
  out[0] = x > 0 ? c - 1 : -1; out[1] = x < W - 1 ? c + 1 : -1; out[2] = y > 0 ? c - W : -1; out[3] = y < H - 1 ? c + W : -1;
  return out;
}

// connected components of cells where mask[c] === val (4-neighbourhood)
export function components(mask, W, H, val) {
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

// Euclidean distance to the nearest source cell (src[c] >= 0), by two passes that carry the
// nearest source along (vector propagation). Returns { dist, near } (near = the source cell).
export function distanceField(W, H, isSource, maxD = Infinity) {
  const N = W * H, near = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(Infinity);
  for (let c = 0; c < N; c++) if (isSource(c)) { near[c] = c; dist[c] = 0; }
  const tryFrom = (c, n) => {
    const s = near[n]; if (s < 0) return;
    const dx = (c % W) - (s % W), dy = ((c / W) | 0) - ((s / W) | 0), d = Math.sqrt(dx * dx + dy * dy);
    if (d < dist[c]) { dist[c] = d; near[c] = s; }
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = y * W + x;
    if (x > 0) tryFrom(c, c - 1);
    if (y > 0) { tryFrom(c, c - W); if (x > 0) tryFrom(c, c - W - 1); if (x < W - 1) tryFrom(c, c - W + 1); }
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const c = y * W + x;
    if (x < W - 1) tryFrom(c, c + 1);
    if (y < H - 1) { tryFrom(c, c + W); if (x < W - 1) tryFrom(c, c + W + 1); if (x > 0) tryFrom(c, c + W - 1); }
  }
  if (maxD < Infinity) for (let c = 0; c < N; c++) if (dist[c] > maxD) { dist[c] = Infinity; near[c] = -1; }
  return { dist, near };
}

// names
export const SYL_A = ['Ar', 'Bel', 'Cor', 'Dun', 'El', 'Fen', 'Gar', 'Hal', 'Ist', 'Kel', 'Lor', 'Mar', 'Nor', 'Os', 'Pel', 'Rav', 'Sal', 'Tor', 'Ul', 'Vey', 'Wen', 'Yr', 'Ash', 'Bryn', 'Cal', 'Dra', 'Ess', 'Gwen', 'Harn', 'Lys', 'Mir', 'Tal', 'Quen', 'Zar', 'Oth', 'Sev'];
export const SYL_B = ['an', 'or', 'en', 'is', 'ow', 'ath', 'mer', 'ric', 'dal', 'wyn', 'mar', 'ost', 'el', 'ant', 'ung', 'iel', 'ara', 'eth'];
export const SYL_C = ['mere', 'ford', 'holt', 'moor', 'reach', 'vale', 'crag', 'fell', 'wick', 'mark', 'dale', 'gate', 'barrow', 'heath', 'stead', 'marsh', 'by', 'ton'];
export function makeName(rng, used) {
  for (let t = 0; t < 60; t++) {
    const n = rng() < 0.5 ? rng.pick(SYL_A) + rng.pick(SYL_C) : rng.pick(SYL_A) + rng.pick(SYL_B) + (rng() < 0.4 ? rng.pick(SYL_C) : '');
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Province ' + used.size;
}
export function rootName(rng, used) {
  for (let t = 0; t < 60; t++) {
    const n = rng.pick(SYL_A) + rng.pick(SYL_B);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'Nameless' + used.size;
}

// A smooth field sampled once on a coarse grid (every `step` cells) and read back by bilinear
// interpolation: for low-frequency noise evaluated at every cell of the map, the same picture at a
// fraction of the cost. fn(x, y) is evaluated at (x * scale, y * scale).
export function gridField(fn, W, H, step, scale = 1) {
  const gw = Math.ceil(W / step) + 2, gh = Math.ceil(H / step) + 2, g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = fn(i * step * scale, j * step * scale);
  return (x, y) => {
    const fx = x / step, fy = y / step;
    let i = Math.floor(fx), j = Math.floor(fy);
    if (i < 0) i = 0; else if (i > gw - 2) i = gw - 2;
    if (j < 0) j = 0; else if (j > gh - 2) j = gh - 2;
    const tx = fx - i, ty = fy - j, o = j * gw + i;
    const a = g[o], b = g[o + 1], c = g[o + gw], d = g[o + gw + 1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}
