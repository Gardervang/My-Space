// Relief for the map: elevation with hill shading, per-biome texture, coast points (where a
// coastal town stands) and rivers. Pure presentation, computed once per world from its geometry.

// the base painting's pixels per province raster unit: three on small and standard worlds (sharper
// when zoomed), two on the largest, where a third would cost too much memory and time. Set per world
// by resFor() before anything is built; every scale below is given in two-per-unit pixels and scaled.
export let RES = 2;
export function resFor(geo) { RES = geo.w * geo.h <= 600000 ? 3 : 2; return RES; }

function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function fbm(x, y, s, oct = 4) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let o = 0; o < oct; o++) { v += vnoise(x * f, y * f, s + o * 17) * amp; tot += amp; amp *= 0.5; f *= 2; }
  return v / tot;
}

// Broad noise (features wider than a few pixels) is sampled on a coarse grid and interpolated:
// the painting has millions of pixels, so this saves most of the work. Grids are in painting pixels.
export function lowField(w, h, scale, seed, oct) {
  scale *= RES / 2;
  const c = Math.max(2, Math.floor(scale / 4)), W = w * RES, H = h * RES;
  const gw = Math.ceil(W / c) + 2, gh = Math.ceil(H / c) + 2;
  const F = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) F[y * gw + x] = fbm(x * c / scale, y * c / scale, seed, oct);
  return { F, gw, c };
}
export function sampler() {
  return (L, X, Y) => {
    const gx = X / L.c, gy = Y / L.c, x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, i = y0 * L.gw + x0, F = L.F;
    return (F[i] * (1 - fx) + F[i + 1] * fx) * (1 - fy) + (F[i + L.gw] * (1 - fx) + F[i + L.gw + 1] * fx) * fy;
  };
}
function rasterUp(w, h) {
  return (F, X, Y) => {
    const gx = Math.min(w - 1.001, X / RES), gy = Math.min(h - 1.001, Y / RES);
    const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, i = y0 * w + x0;
    return (F[i] * (1 - fx) + F[i + 1] * fx) * (1 - fy) + (F[i + w] * (1 - fx) + F[i + w + 1] * fx) * fy;
  };
}

const BASE_H = { plains: 0.18, marsh: 0.08, forest: 0.28, hills: 0.5, mountains: 0.82, desert: 0.22, tundra: 0.2 };
const ROUGH = { plains: 0.06, marsh: 0.03, forest: 0.1, hills: 0.28, mountains: 0.55, desert: 0.08, tundra: 0.05 };

export function blur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let acc = 0, n = 0;
    for (let x = -r; x < w + r; x++) {
      if (x + r < w) { acc += src[y * w + x + r]; n++; }
      if (x - r - 1 >= 0) { acc -= src[y * w + x - r - 1]; n--; }
      if (x >= 0 && x < w) tmp[y * w + x] = acc / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0, n = 0;
    for (let y = -r; y < h + r; y++) {
      if (y + r < h) { acc += tmp[(y + r) * w + x]; n++; }
      if (y - r - 1 >= 0) { acc -= tmp[(y - r - 1) * w + x]; n--; }
      if (y >= 0 && y < h) out[y * w + x] = acc / n;
    }
  }
  return out;
}

export function buildRelief(geo, provinces) {
  const { w, h, cells } = geo;
  const W = w * RES, H = h * RES;
  // smooth terrain height and roughness at raster resolution
  const bh = new Float32Array(w * h), br = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = cells[i];
    if (p < 0) { bh[i] = -0.1; br[i] = 0; continue; }
    const t = provinces[p].terrain;
    bh[i] = geo.elev ? BASE_H[t] * 0.5 + (0.04 + geo.elev[i] * 0.8) * 0.5 : BASE_H[t]; br[i] = ROUGH[t]; // WGN-01: the real elevation where the world has one
  }
  const sh = blur(blur(bh, w, h, 5), w, h, 4), sr = blur(br, w, h, 4);
  // height at painting resolution: smooth base + ridged detail scaled by roughness
  const height = new Float32Array(W * H);
  const up = rasterUp(w, h), lo = sampler(), RG = lowField(w, h, 34, 11, 3), RL = lowField(w, h, 60, 23, 3);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const r = up(sr, X, Y);
    const rg = 1 - Math.abs(lo(RG, X, Y) * 2 - 1);
    height[Y * W + X] = up(sh, X, Y) + r * (rg * rg * (0.25 + r * 1.3) + lo(RL, X, Y) * 0.5) + (r > 0.02 ? fbm(X / (4.5 * RES), Y / (4.5 * RES), 5, 2) * 0.012 : 0.006);
  }
  // hill shading: light from the north-west
  const shade = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = Y * W + X;
    const hx = height[Y * W + Math.min(W - 1, X + 1)] - height[Y * W + Math.max(0, X - 1)];
    const hy = height[Math.min(H - 1, Y + 1) * W + X] - height[Math.max(0, Y - 1) * W + X];
    shade[i] = Math.max(0.6, Math.min(1.4, 1 - (hx + hy) * 4 * RES));
  }

  // coast points: the shore cell of each sea-facing province nearest its centre
  const coastPt = provinces.map(() => null);
  const best = provinces.map(() => Infinity);
  const sc = geo.seaCells;
  if (sc) for (let i = 0; i < w * h; i++) {
    const p = cells[i]; if (p < 0) continue;
    const x = i % w, y = (i / w) | 0;
    const onSea = (x > 0 && sc[i - 1] >= 0) || (x < w - 1 && sc[i + 1] >= 0) || (y > 0 && sc[i - w] >= 0) || (y < h - 1 && sc[i + w] >= 0);
    if (!onSea) continue;
    const q = provinces[p];
    const d = (x - q.lx) ** 2 + (y - q.ly) ** 2;
    if (d < best[p]) { best[p] = d; coastPt[p] = { x, y }; }
  }
  // a town on the shore stands a few steps inland from the waterline
  const townPt = provinces.map((q, p) => {
    const c = coastPt[p];
    if (!c) return { x: q.lx, y: q.ly };
    const dx = q.lx - c.x, dy = q.ly - c.y, d = Math.hypot(dx, dy) || 1;
    const step = Math.min(7, d * 0.5);
    return { x: c.x + dx / d * step, y: c.y + dy / d * step };
  });

  // shared border midpoints between neighbouring provinces
  const pairs = new Map();
  for (let i = 0; i < w * h; i++) {
    const p = cells[i]; if (p < 0) continue;
    const x = i % w;
    for (const j of [x < w - 1 ? i + 1 : -1, i + w < w * h ? i + w : -1]) {
      if (j < 0) continue;
      const q = cells[j]; if (q < 0 || q === p) continue;
      const k = p < q ? p * 256 + q : q * 256 + p;
      let e = pairs.get(k); if (!e) { e = { n: 0, sx: 0, sy: 0, pts: [] }; pairs.set(k, e); }
      e.n++; e.sx += x; e.sy += (i / w) | 0; if (e.n % 3 === 1) e.pts.push([x, (i / w) | 0]);
    }
  }
  const borderPt = (a, b) => {
    const e = pairs.get(a < b ? a * 256 + b : b * 256 + a); if (!e) return null;
    const mx = (provinces[a].lx + provinces[b].lx) / 2, my = (provinces[a].ly + provinces[b].ly) / 2;
    let bp = e.pts[0], bd = Infinity;
    for (const pt of e.pts) { const d = (pt[0] - mx) ** 2 + (pt[1] - my) ** 2; if (d < bd) { bd = d; bp = pt; } }
    return { x: bp[0], y: bp[1] };
  };

  // rivers: from each river province, downhill through its neighbours to the nearest sea coast
  // WGN-01: rivers that drain the land, their stair-steps softened (two passes of corner cutting)
  const soften = (pts) => {
    let out = pts;
    for (let k = 0; k < 2; k++) {
      const nx = [out[0]];
      for (let i = 0; i < out.length - 1; i++) {
        const a = out[i], b = out[i + 1];
        nx.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25, p: a.p }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75, p: b.p });
      }
      nx.push(out[out.length - 1]); out = nx;
    }
    return out;
  };
  const rivers = geo.rivers ? geo.rivers.map(r => ({ from: r.from, pts: soften(r.pts), provs: r.provs })) : [];
  if (!geo.rivers) for (const q of provinces) {
    if (!q.river) continue;
    const prev = new Map([[q.id, -1]]), queue = [q.id];
    let end = (q.seas && q.seas.length) ? q.id : -1;
    for (let i = 0; i < queue.length && end < 0; i++) for (const n of provinces[queue[i]].neighbors) {
      if (prev.has(n)) continue; prev.set(n, queue[i]); queue.push(n);
      if (provinces[n].seas && provinces[n].seas.length && coastPt[n]) { end = n; break; }
    }
    if (end < 0) continue;
    const chain = [end]; for (let c = prev.get(end); c !== -1 && c !== undefined; c = prev.get(c)) chain.unshift(c);
    const pts = [{ x: q.lx, y: q.ly, p: q.id }];
    for (let i = 1; i < chain.length; i++) {
      const b = borderPt(chain[i - 1], chain[i]); if (b) pts.push({ ...b, p: chain[i] });
      if (i < chain.length - 1) pts.push({ x: provinces[chain[i]].lx, y: provinces[chain[i]].ly, p: chain[i] });
    }
    const c = coastPt[end]; pts.push({ x: c.x, y: c.y, p: end });
    // meander: displace midpoints sideways, three times over, smaller each time
    let out = pts;
    for (let lvl = 0; lvl < 3; lvl++) {
      const nx = [out[0]];
      for (let i = 1; i < out.length; i++) {
        const a = out[i - 1], b = out[i];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const off = (hash2(Math.round(a.x * 7), Math.round(b.y * 7), 3 + lvl) - 0.5) * d * (0.45 - lvl * 0.08);
        const mp = cells[Math.round((a.y + b.y) / 2) * w + Math.round((a.x + b.x) / 2)];
        nx.push({ x: (a.x + b.x) / 2 - dy / d * off, y: (a.y + b.y) / 2 + dx / d * off, p: mp >= 0 ? mp : b.p }, b);
      }
      out = nx;
    }
    rivers.push({ from: q.id, pts: out, provs: chain });
  }
  return { W, H, height, shade, coastPt, townPt, rivers, border: borderPt };
}
