// 01 GeographyGenerator: landmasses, coastlines, mountain ranges and elevation.
//
// Guided, not random: a shape of world (topology) gives the large structure; geographical
// archetypes inspired by real places are stamped into it (a mountain barrier with passes, a
// peninsula on a narrow neck, a river civilization in dry country, an inland sea entered by a
// strait, an island chain, a continental crossroads, a defensible basin); mountain ranges are
// drawn as ridge paths with gaps, so they are continuous and their passes are real. Procedural
// noise then varies everything.

import { fbm, gridField, quantile, components, distanceField, rootName } from './util.js';

export const TOPOLOGIES = {
  pangaea: { label: 'Pangaea', land: 0.44, text: 'One great landmass: long land borders, overland trade and continental wars.' },
  continents: { label: 'Great Continents', land: 0.4, text: 'Two or three continents: regional powers first, then competition across the sea.' },
  archipelago: { label: 'Archipelago', land: 0.3, text: 'Many islands: navies, isolated peoples and straits worth holding.' },
  inland: { label: 'Inland Sea', land: 0.46, text: 'Land wrapped round one shared sea: ports, straits and the routes between them.' },
  twin: { label: 'Twin Worlds', land: 0.38, text: 'Two worlds far apart, joined only by long sea lanes: each grows alone until first contact.' },
  shattered: { label: 'Shattered World', land: 0.4, text: 'Land broken by the old Sundering into shards, rifts and narrow crossings.' },
};
export const TOPOLOGY_ORDER = Object.keys(TOPOLOGIES);

export const ARCHETYPES = {
  barrier: { label: 'Mountain barrier', text: 'Lowlands behind a wall of mountains; few ways through, each a pass worth a fortress.' },
  peninsula: { label: 'Peninsula', text: 'A land arm into the sea on a narrow neck: a natural border and a way to the sea.' },
  rivervalley: { label: 'River civilization', text: 'A great river through dry country: a ribbon of rich farmland in a hard land.' },
  inlandsea: { label: 'Inland sea', text: 'Water enclosed by land, entered by a strait (or a lake with no way out).' },
  islands: { label: 'Island chain', text: 'A string of islands offshore: naval bases and stepping stones.' },
  isthmus: { label: 'Continental crossroads', text: 'A narrow neck of land between two larger ones, contested by both.' },
  basin: { label: 'Defensible basin', text: 'A lowland ringed by hills and mountains, entered through gaps.' },
  heartland: { label: 'Heartland', text: 'A fertile river lowland with room to grow: where a realm is born. One for each realm, far apart.' },
};
// which archetypes each shape of world reaches for first
const PLAN = {
  pangaea: ['barrier', 'rivervalley', 'peninsula', 'basin', 'islands', 'inlandsea', 'peninsula', 'barrier', 'islands'],
  continents: ['isthmus', 'barrier', 'peninsula', 'rivervalley', 'islands', 'basin', 'peninsula', 'barrier', 'inlandsea'],
  archipelago: ['islands', 'barrier', 'islands', 'peninsula', 'basin', 'islands', 'peninsula'],
  inland: ['islands', 'barrier', 'peninsula', 'rivervalley', 'basin', 'peninsula', 'islands'],
  twin: ['barrier', 'rivervalley', 'barrier', 'peninsula', 'islands', 'basin', 'peninsula'],
  shattered: ['barrier', 'islands', 'peninsula', 'basin', 'rivervalley', 'islands'],
};
// WGN-03 (world gen 3): continents are never joined by a stamped land bridge
const PLAN3 = { ...PLAN, continents: ['islands', 'barrier', 'peninsula', 'rivervalley', 'islands', 'basin', 'peninsula', 'barrier', 'inlandsea'] };
const RANGE_NOUN = ['Mountains', 'Range', 'Spine', 'Teeth', 'Peaks', 'Wall', 'Heights'];
const RANGE_ADJ = ['Iron', 'Grey', 'Thunder', 'Storm', 'Silver', 'Ashen', 'White', 'Red', 'Broken', 'Dragon'];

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

// the large structure: a potential field whose upper part becomes land
function basePotential(rng, topo, W, H, P, gen = 2) {
  const A = W / H, N = W * H;
  const n1 = fbm(rng, 5, W, H), n2f = fbm(rng, 3, W, H), n3 = fbm(rng, 4, W, H, 6), qxf = fbm(rng, 3, W, H, 3), qyf = fbm(rng, 3, W, H, 3);
  const qx = gridField(qxf, W, H, 4), qy = gridField(qyf, W, H, 4), n2s = gridField(n2f, W, H, 3, 1.7);
  const n1s = gridField(n1, W, H, 2);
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
  const warp = topo === 'archipelago' ? 0.34 : 0.24;
  const V = new Float32Array(N), chanM = new Float32Array(N); // chanM: how deep in the sea between two continents
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W + (qx(x, y) - 0.5) * warp, v = y / H + (qy(x, y) - 0.5) * warp;
    let B;
    if (topo === 'inland') {
      const du = (u - 0.5) * A * 0.72, dv = v - 0.5, d = Math.hypot(du, dv);
      B = 1 - Math.abs(d - 0.37) / 0.24;
      const along = du * cx + dv * cy, perp = Math.abs(-du * cy + dv * cx);
      if (along > 0.08 && perp < 0.01) B -= 2.5;
    } else {
      B = -1; let d1 = 9, d2 = 9;
      // WGN-03: the seas between continents are measured through a busier warp, so they wind
      const cu = gen >= 3 ? u + 0.05 * (n1(x * 1.9 + 41, y * 1.9) - 0.5) + 0.025 * (n1(x * 4.4, y * 4.4 + 23) - 0.5) : u;
      const cv = gen >= 3 ? v + 0.05 * (n1(x * 1.9, y * 1.9 + 37) - 0.5) + 0.025 * (n1(x * 4.4 + 19, y * 4.4) - 0.5) : v;
      for (const c of centers) {
        const ex = (u - c.u) * A, ey = v - c.v, dd = Math.sqrt(ex * ex + ey * ey);
        B = Math.max(B, 1 - dd / c.r);
        const fx = (cu - c.u) * A, fy = cv - c.v, df = gen >= 3 ? Math.sqrt(fx * fx + fy * fy) : dd;
        if (df < d1) { d2 = d1; d1 = df; } else if (df < d2) d2 = df;
      }
      if (chan) { const m = Math.max(0, 1 - (d2 - d1) / chanW); B -= (gen >= 3 ? 0.75 : chan) * m; chanM[y * W + x] = m; }
      if (topo === 'twin') B -= 1.4 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.12);
    }
    let val = B + (n1s(x, y) - 0.5) * noiseW * 1.6 + (n2s(x, y) - 0.5) * 0.3;
    if (topo === 'shattered') { const r = Math.abs(n3(x, y) - 0.5); if (r < 0.028) val -= (0.028 - r) / 0.028 * 1.1; }
    // WGN-03: finer grain, so coasts break into capes and bays instead of tracing smooth blobs
    if (gen >= 3) val += 0.26 * (n1(x * 2.6 + 7, y * 2.6 + 3) - 0.5) + 0.12 * (n1(x * 6.2 + 1, y * 6.2 + 9) - 0.5);
    const e = gen >= 3 ? warpedEdge(x, y, W, H, qxf, qyf) : Math.min(x / W, 1 - x / W, y / H, 1 - y / H);
    if (e < 0.07) val -= (0.07 - e) * 12;
    V[y * W + x] = val;
  }
  return { V, centers, n1, n3, chanM, qxf, qyf };
}
// distance to the map's edge, measured through wandering coordinates, so that the sea the edge
// keeps does not leave a coast ruled straight along it (WGN-03)
function warpedEdge(x, y, W, H, qxf, qyf) {
  const xw = x / W + (qxf(x * 2.3 + 31, y * 2.3) - 0.5) * 0.07 + (qxf(x * 7.1 + 3, y * 7.1) - 0.5) * 0.035;
  const yw = y / H + (qyf(x * 2.3, y * 2.3 + 17) - 0.5) * 0.07 + (qyf(x * 7.1, y * 7.1 + 5) - 0.5) * 0.035;
  return Math.min(xw, 1 - xw, yw, 1 - yw);
}

// ------------------------------------------------------------------ stamping tools
function stampSegment(V, W, H, x1, y1, x2, y2, r, fn) {
  const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - r)), xa = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + r));
  const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - r)), ya = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + r));
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
  for (let y = y0; y <= ya; y++) for (let x = x0; x <= xa; x++) {
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L2));
    const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    if (d < r) { const c = y * W + x; V[c] = fn(V[c], d / r, c); }
  }
}
function stampPath(V, W, H, pts, r, fn) { for (let i = 1; i < pts.length; i++) stampSegment(V, W, H, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, typeof r === 'function' ? r(i / (pts.length - 1)) : r, fn); }

// walk across the field: from (x,y) with a heading that drifts, while `keep` holds
function walk(rng, x, y, a, step, maxLen, keep, wander = 0.25) {
  const pts = [{ x, y }];
  let len = 0, turn = 0;
  while (len < maxLen) {
    turn = turn * 0.7 + (rng() - 0.5) * wander; a += turn;
    const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
    if (!keep(nx, ny)) break;
    x = nx; y = ny; len += step; pts.push({ x, y });
  }
  return pts;
}

// ------------------------------------------------------------------ the land
export function makeLand(rng, topo, W, H, P, params = {}, gen = 2) {
  const N = W * H;
  const { V, centers, n1, n3, chanM, qxf, qyf } = basePotential(rng, topo, W, H, P, gen);
  const landShare = params.land ?? TOPOLOGIES[topo].land;
  const sample = new Float32Array(Math.ceil(N / 5));
  for (let i = 0, k = 0; i < N; i += 5) sample[k++] = V[i];
  sample.sort();
  const thr = quantile(sample, 1 - landShare);
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? V[(y | 0) * W + (x | 0)] : -9);
  const isLand = (x, y) => at(x, y) > thr;
  // downhill of the potential points out to sea
  const outward = (x, y) => {
    let bx = 0, by = 0;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, v = at(x + Math.cos(a) * 14, y + Math.sin(a) * 14); bx -= Math.cos(a) * v; by -= Math.sin(a) * v; }
    return Math.atan2(by, bx);
  };
  const pickCell = (pred, tries = 4000) => { for (let t = 0; t < tries; t++) { const x = 8 + rng() * (W - 16), y = 8 + rng() * (H - 16); if (pred(x, y)) return { x, y }; } return null; };
  const interior = (m) => (x, y) => at(x, y) > thr + m;
  const coastal = (x, y) => { const v = at(x, y); return v > thr && v < thr + 0.08; };

  const ranges = [], troughs = [], dry = [], features = [];
  const usedNames = new Set();
  const usedAdj = new Set();
  const rangeName = () => {
    const adj = RANGE_ADJ.filter(a => !usedAdj.has(a));
    if (adj.length && rng() < 0.5) { const a = rng.pick(adj); usedAdj.add(a); return `The ${a} ${rng.pick(RANGE_NOUN)}`; }
    return `The ${rootName(rng, usedNames)} ${rng.pick(RANGE_NOUN)}`;
  };
  const gapsFor = (n) => Array.from({ length: n }, () => 0.15 + rng() * 0.7);
  // heartlands first: one fertile lowland for each realm, as far apart as the world allows, so a
  // fair start is planned into the land rather than hoped for (on an archipelago each makes its home island)
  const civs = params.civs ?? 4, HR = Math.sqrt((4 * N * landShare / P) / Math.PI), hearts = [];
  // (only where land is scarce for the realms: with ten or more provinces each, ordinary islands hold them)
  const smallIsles = topo === 'archipelago' && P / civs < 10;
  for (let i = 0; i < civs; i++) {
    let best = null, bd = -1;
    for (let t = 0; t < 80; t++) {
      const x = W * (0.1 + rng() * 0.8), y = H * (0.24 + rng() * 0.58);
      if (topo !== 'archipelago' && at(x, y) < thr + 0.04) continue;
      if (topo === 'twin' && Math.abs(x / W - 0.5) < 0.12) continue;
      const d = hearts.length ? Math.min(...hearts.map(h => Math.hypot(h.x - x, h.y - y))) : W;
      if (d > bd) { bd = d; best = { x, y }; }
    }
    if (!best) continue;
    hearts.push(best);
    // on a small archipelago the heartland is the realm's home island, so it must hold a realm on its
    // own: wider, and above the sea over most of its disk
    const isl = smallIsles, hr = HR * (isl ? 1.75 : 1.15), lift = isl ? 0.02 : -0.12;
    stampSegment(V, W, H, best.x, best.y, best.x + 0.01, best.y, hr, (v, d, c) => Math.max(v, thr + lift + 0.45 * (1 - d) + 0.3 * (n1(((c % W) * 2.9), (((c / W) | 0) * 2.9)) - 0.5)));
    features.push({ kind: 'heartland', x: best.x, y: best.y, r: HR, pts: [{ x: best.x, y: best.y }] });
  }
  const nStamps = Math.max(2, Math.round((params.archetypes ?? (P >= 120 ? 7 : P >= 50 ? 5 : 3))));
  const plan = params.plan || (gen >= 3 ? PLAN3 : PLAN)[topo];
  for (let i = 0; i < nStamps; i++) {
    const kind = plan[i % plan.length];
    if (kind === 'peninsula') {
      const p = pickCell(coastal); if (!p) continue;
      const a = outward(p.x, p.y), L = (0.12 + rng() * 0.08) * W;
      const pts = walk(rng, p.x, p.y, a, W * 0.015, L, (x, y) => x > W * 0.06 && y > H * 0.06 && x < W * 0.94 && y < H * 0.94 && !(gen >= 3 && chanM[(y | 0) * W + (x | 0)] > 0.3), 0.3);
      if (pts.length < 4) continue;
      const neck = W * (0.014 + rng() * 0.006), body = W * (0.03 + rng() * 0.02);
      stampPath(V, W, H, pts, (t) => (t < 0.3 ? neck : body * (1 - 0.4 * (t - 0.3))), (v, d) => Math.max(v, thr + 0.55 * (1 - d) - 0.05));
      features.push({ kind, x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, neck: pts[1] });
    } else if (kind === 'islands') {
      const p = pickCell(coastal); if (!p) continue;
      const a = outward(p.x, p.y), off = W * (0.05 + rng() * 0.03);
      const sx = p.x + Math.cos(a) * off, sy = p.y + Math.sin(a) * off;
      const n = 4 + Math.floor(rng() * 4), bend = (rng() - 0.5) * 0.6;
      let h = a + Math.PI / 2 * (rng() < 0.5 ? 1 : -1), x = sx, y = sy;
      const isl = [];
      for (let k = 0; k < n; k++) {
        if (x < W * 0.06 || y < H * 0.06 || x > W * 0.94 || y > H * 0.94) break;
        const r = W * (0.012 + rng() * 0.012);
        { const e = 0.6 + rng() * 0.8, ang = rng() * Math.PI; stampSegment(V, W, H, x - Math.cos(ang) * r * e, y - Math.sin(ang) * r * e, x + Math.cos(ang) * r * e, y + Math.sin(ang) * r * e, r, (v, d, c) => Math.max(v, thr - 0.35 + 0.7 * (1 - d) + 0.9 * (n1(((c % W) * 3.3) % W, (((c / W) | 0) * 3.3) % H) - 0.5))); }
        isl.push({ x, y }); h += bend; x += Math.cos(h) * W * 0.04; y += Math.sin(h) * W * 0.04;
      }
      if (isl.length >= 3) features.push({ kind, x: isl[0].x, y: isl[0].y, pts: isl });
    } else if (kind === 'inlandsea') {
      const p = pickCell(interior(0.45)) || pickCell(interior(0.3)); if (!p) continue;
      // a few overlapping lobes along an axis, their shores bent by noise
      const r = W * (0.04 + rng() * 0.025), ax = rng() * Math.PI, lobes = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < lobes; k++) {
        const off = (k - (lobes - 1) / 2) * r * 0.9, lx = p.x + Math.cos(ax) * off + (rng() - 0.5) * r * 0.5, ly = p.y + Math.sin(ax) * off + (rng() - 0.5) * r * 0.5;
        const rr = r * (0.65 + rng() * 0.45);
        stampSegment(V, W, H, lx, ly, lx + 0.01, ly, rr * 1.4, (v, d, c) => Math.min(v, thr + 0.3 - 0.9 * (1 - d) + 0.9 * (n1(((c % W) * 3.1) % W, ((c / W) | 0) * 3.1 % H) - 0.5)));
      }
      let strait = false;
      if (rng() < 0.6) {
        const a = outward(p.x, p.y);
        const pts = walk(rng, p.x, p.y, a, W * 0.01, W * 0.5, (x, y) => at(x, y) > -8, 0.35);
        let cut = [];
        for (const q of pts) { cut.push(q); if (cut.length > r / (W * 0.01) + 2 && at(q.x, q.y) < thr - 0.05) break; }
        const sw = W * (0.004 + rng() * 0.003);
        stampPath(V, W, H, cut, (t) => sw * (0.7 + 0.9 * Math.abs(Math.sin(t * 9.4 + ax))), (v) => Math.min(v, thr - 0.4)); strait = true;
      }
      features.push({ kind, x: p.x, y: p.y, strait });
    } else if (kind === 'isthmus') {
      if (centers.length < 2 || topo === 'twin') continue;
      let best = null, bd = Infinity;
      for (let a = 0; a < centers.length; a++) for (let b = a + 1; b < centers.length; b++) { const d = Math.hypot((centers[a].u - centers[b].u) * W, (centers[a].v - centers[b].v) * H); if (d < bd) { bd = d; best = [centers[a], centers[b]]; } }
      const [A, B] = best;
      const pts = [{ x: A.u * W, y: A.v * H }, { x: (A.u + B.u) / 2 * W + (rng() - 0.5) * W * 0.05, y: (A.v + B.v) / 2 * H + (rng() - 0.5) * H * 0.05 }, { x: B.u * W, y: B.v * H }];
      stampPath(V, W, H, pts, W * 0.016, (v, d) => (v < thr + 0.2 ? Math.max(v, thr + 0.35 * (1 - d) - 0.02) : v));
      features.push({ kind, x: pts[1].x, y: pts[1].y });
    } else if (kind === 'barrier') {
      const p = pickCell(interior(0.35)) || pickCell(interior(0.2)); if (!p) continue;
      const a = rng() * Math.PI;
      const keep = (x, y) => at(x, y) > thr - 0.02;
      const one = walk(rng, p.x, p.y, a, W * 0.012, W * 0.3, keep, 0.18), two = walk(rng, p.x, p.y, a + Math.PI, W * 0.012, W * 0.3, keep, 0.18);
      const pts = [...two.reverse(), ...one.slice(1)];
      if (pts.length < 8) continue;
      const name = rangeName();
      ranges.push({ name, kind: 'barrier', pts, strength: 1.3, width: W * 0.026, gaps: gapsFor(1 + Math.floor(rng() * 2)) });
      features.push({ kind, name, x: p.x, y: p.y });
    } else if (kind === 'basin') {
      const p = pickCell(interior(0.5)) || pickCell(interior(0.3)); if (!p) continue;
      const R = W * (0.06 + rng() * 0.03), pts = [];
      for (let k = 0; k <= 28; k++) { const a = k / 28 * Math.PI * 2, rr = R * (0.85 + 0.3 * rng()); pts.push({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr }); }
      const name = rangeName();
      ranges.push({ name, kind: 'basin', pts, strength: 0.95, width: W * 0.016, gaps: gapsFor(2) });
      troughs.push({ pts: [{ x: p.x, y: p.y }, { x: p.x + 1, y: p.y }], width: R * 0.8, depth: 0.1 });
      features.push({ kind, name, x: p.x, y: p.y, r: R });
    } else if (kind === 'rivervalley') {
      const p = pickCell(interior(0.5)) || pickCell(interior(0.35)); if (!p) continue;
      // downhill along the potential to the sea: the valley the great river will take
      const pts = [{ x: p.x, y: p.y }];
      let x = p.x, y = p.y, h = outward(x, y);
      for (let k = 0; k < 200; k++) {
        const a = outward(x, y); h = h * 0.75 + a * 0.25 + (rng() - 0.5) * 0.15;
        x += Math.cos(h) * W * 0.012; y += Math.sin(h) * W * 0.012; pts.push({ x, y });
        if (at(x, y) < thr) break;
      }
      if (pts.length < 8) continue;
      troughs.push({ pts, width: W * 0.03, depth: 0.22, river: true });
      dry.push({ pts, width: W * 0.13, amount: 0.45 });
      features.push({ kind, x: p.x, y: p.y, pts });
    }
  }
  // the map's edge stays sea, whatever the stamps did
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = gen >= 3 ? warpedEdge(x, y, W, H, qxf, qyf) : Math.min(x / W, 1 - x / W, y / H, 1 - y / H);
    // WGN-03: the sea between continents stays sea: no heartland, peninsula or ridge fills it in
    if (gen >= 3 && topo === 'continents') {
      // read through wandering coordinates against a ragged threshold, so the far shores are not ruled straight
      const sx = Math.max(0, Math.min(W - 1, Math.round(x + W * (0.045 * (n1(x * 2.1 + 5, y * 2.1) - 0.5) + 0.02 * (n1(x * 6.3 + 1, y * 6.3) - 0.5)))));
      const sy = Math.max(0, Math.min(H - 1, Math.round(y + W * (0.045 * (n1(x * 2.1, y * 2.1 + 9) - 0.5) + 0.02 * (n1(x * 6.3, y * 6.3 + 4) - 0.5)))));
      const m = chanM[sy * W + sx], cut = 0.3 + 0.3 * (n1(x * 4.7 + 13, y * 4.7) - 0.5);
      // a soft fall first, so the shore follows the land's own grain; only deep water is ruled out outright
      const s = Math.max(0, Math.min(1, (m - cut + 0.15) / 0.3));
      V[y * W + x] -= 0.4 * s * s * (3 - 2 * s);
      if (m > cut + 0.2) V[y * W + x] = Math.min(V[y * W + x], thr - 0.05 - 0.35 * (m - cut - 0.2) / (1 - cut));
    }
    if (gen >= 3 && e < 0.2) {
      // WGN-03: the same soft fall towards the map's edge, so the far coasts are not ruled straight either
      const lim = Math.max(0.025, Math.min(0.14, 0.02 + 0.45 * (n1(x * 2.7, y * 2.7) - 0.35)));
      const s = Math.max(0, Math.min(1, (lim + 0.05 - e) / 0.08));
      V[y * W + x] -= 0.5 * s * s * (3 - 2 * s);
      if (e < lim - 0.02) V[y * W + x] = Math.min(V[y * W + x], thr - (lim - 0.02 - e) * 8);
    } else if (e < 0.14) {
      const lim = Math.max(0.025, Math.min(0.14, 0.02 + 0.45 * (n1(x * 2.7, y * 2.7) - 0.35)));
      if (e < lim) V[y * W + x] = Math.min(V[y * W + x], thr - (lim - e) * 8);
    }
    // twin worlds stay far apart: no stamp may bridge the ocean between them
    if (topo === 'twin') {
      // WGN-03: the ocean between them still runs through wandering coordinates, with a soft shelf first
      const xw = gen >= 3 ? x / W + 0.05 * (n1(x * 1.7 + 3, y * 1.7 + 29) - 0.5) + 0.025 * (n1(x * 4.9 + 7, y * 4.9) - 0.5) : x / W;
      const dm = Math.abs(xw - 0.5);
      if (gen >= 3 && dm < 0.13) { const s = Math.min(1, (0.13 - dm) / 0.07); V[y * W + x] -= 0.35 * s * s * (3 - 2 * s); }
      if (dm < 0.07) V[y * W + x] = Math.min(V[y * W + x], thr - 0.3);
    }
    // the Sundering's rifts run through heartlands too (a heartland fills the land in, not the rifts)
    if (topo === 'shattered') {
      const r = Math.abs(n3(x, y) - 0.5);
      if (r < 0.018 && hearts.some(h => Math.hypot(h.x - x, h.y - y) < HR * 1.25)) V[y * W + x] = Math.min(V[y * W + x], thr - (0.018 - r) / 0.018 * 0.5);
    }
    // on a small archipelago each realm keeps its own home island: a winding channel runs midway between them
    if (smallIsles && hearts.length > 1) {
      // measured from wandering coordinates, so the channel winds instead of running straight, and
      // only near the home islands, so outlying land is not sliced into shards
      const wx = x + W * (0.09 * (n1(x * 1.3 + 17, y * 1.3) - 0.5) + 0.035 * (n1(x * 5.1 + 7, y * 5.1) - 0.5)), wy = y + W * (0.09 * (n1(x * 1.3, y * 1.3 + 41) - 0.5) + 0.035 * (n1(x * 5.1, y * 5.1 + 23) - 0.5));
      let d1 = Infinity, d2 = Infinity;
      for (const h of hearts) { const d = Math.hypot(h.x - wx, h.y - wy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const ch = W * (0.018 + 0.02 * n1(x * 3.3 + 50, y * 3.3));
      if (d2 - d1 < ch && d1 < HR * 3.2) V[y * W + x] = Math.min(V[y * W + x], thr - 0.25 * (1 - (d2 - d1) / ch) - 0.02);
    }
  }
  // ordinary ranges: ridges that wander across the larger lands
  const nR = Math.round((2 + P / 30) * (params.mountains ?? 1));
  for (let i = 0; i < nR; i++) {
    const p = pickCell(interior(0.25)); if (!p) break;
    const pts = walk(rng, p.x, p.y, rng() * Math.PI * 2, W * 0.012, W * (0.14 + rng() * 0.22), (x, y) => at(x, y) > thr + 0.02, 0.22);
    if (pts.length < 6) continue;
    ranges.push({ name: rangeName(), kind: 'range', pts, strength: 0.75 + rng() * 0.4, width: W * (0.016 + rng() * 0.012), gaps: gapsFor(Math.floor(rng() * 3)) });
  }

  // land, specks sunk, small puddles filled (archetype lakes are kept)
  const land = new Uint8Array(N);
  for (let i = 0; i < N; i++) land[i] = V[i] > thr ? 1 : 0;
  let lc = components(land, W, H, 1);
  let landArea = lc.sizes.reduce((a, b) => a + b, 0);
  const minIsland = Math.max(60, (landArea / P) * 0.3);
  const order = lc.sizes.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  const keepL = new Uint8Array(lc.count);
  order.forEach(([s, i], rank) => { if (s >= minIsland && rank < Math.floor(P / 2.5)) keepL[i] = 1; });
  for (let i = 0; i < N; i++) if (land[i] && !keepL[lc.comp[i]]) land[i] = 0;
  const wc = components(land, W, H, 0);
  for (let i = 0; i < N; i++) if (!land[i] && !wc.edge[wc.comp[i]] && wc.sizes[wc.comp[i]] < 40) land[i] = 1;
  lc = components(land, W, H, 1);
  landArea = lc.sizes.reduce((a, b) => a + b, 0);

  // distance from the coast, inland (Euclidean, so slopes and rivers do not follow the grid)
  const cdf = distanceField(W, H, (c) => !land[c], Infinity);
  const coastD = new Float32Array(N);
  for (let c = 0; c < N; c++) if (land[c]) coastD[c] = Math.max(1, Math.min(4000, cdf.dist[c]));

  // ridge paths → uplift: every segment of every range raises the land around it (a ridge profile
  // that falls away with distance, narrowing and widening along the range); a gap lowers the ridge
  // over a stretch about as long as the range is wide: the pass
  const rU = new Float32Array(N), rId = new Int16Array(N).fill(-1);
  const wob = fbm(rng, 2, W, H, 3);
  ranges.forEach((R, id) => {
    const L = R.pts.length - 1, step = W * 0.012;
    for (let i = 0; i < L; i++) {
      const a = R.pts[i], b = R.pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
      const w = R.width * (0.75 + 0.5 * wob(a.x, a.y)), r = w * 2.2;
      const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - r)), x1 = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x) + r));
      const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - r)), y1 = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y) + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const tt = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
        const ex = x - (a.x + tt * dx), ey = y - (a.y + tt * dy), d2 = ex * ex + ey * ey;
        if (d2 > r * r) continue;
        const t = (i + tt) / L;
        let g = 1; for (const gp of R.gaps) g = Math.min(g, 1 - 0.8 * Math.exp(-((((t - gp) * L * step) / (R.width * 1.2)) ** 2)));
        const v = R.strength * g * Math.exp(-d2 / (w * w)), c = y * W + x;
        if (v > rU[c]) { rU[c] = v; rId[c] = id; }
      }
    }
  });
  const tr = new Float32Array(N), trW = new Float32Array(N);
  for (const T of troughs) for (let i = 1; i < T.pts.length; i++) stampSegment(tr, W, H, T.pts[i - 1].x, T.pts[i - 1].y, T.pts[i].x, T.pts[i].y, T.width, (v, d) => Math.max(v, T.depth * (1 - d * d)));
  const dryF = new Float32Array(N);
  for (const D of dry) for (let i = 1; i < D.pts.length; i++) stampSegment(dryF, W, H, D.pts[i - 1].x, D.pts[i - 1].y, D.pts[i].x, D.pts[i].y, D.width, (v, d) => Math.max(v, D.amount * (1 - d * d)));

  const rid = fbm(rng, 4, W, H, 16), det = fbm(rng, 4, W, H, 6), hilf = fbm(rng, 3, W, H, 5);
  const detS = gridField(det, W, H, 2), hil = gridField(hilf, W, H, 3), hilHalf = gridField(hilf, W, H, 4, 0.5);
  const inl = 0.05 * W;
  // the heartlands stay low and gentle: ranges and hills fade out over them
  const heart = new Float32Array(N);
  for (const h of hearts) stampSegment(heart, W, H, h.x, h.y, h.x + 0.01, h.y, HR * 1.2, (v, d) => Math.max(v, 1 - d));
  const elev = new Float32Array(N), upl = new Float32Array(N), range = new Int16Array(N).fill(-1);
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const x = c % W, y = (c / W) | 0;
    let u = 0;
    if (rU[c] > 0) {
      const n = rid(x, y), ridged = 1 - Math.abs(2 * n - 1);
      u = rU[c] * (0.5 + 0.65 * ridged + 0.35 * n) * (1 - 0.85 * heart[c]);
      if (u > 0.08) range[c] = rId[c];
    }
    upl[c] = u;
    const hills = Math.max(0, hil(x, y) - 0.58) * 0.9 * (1 - heart[c]);
    elev[c] = 0.08 + 0.22 * Math.min(1, Math.sqrt(coastD[c] / inl)) * (0.6 + 0.8 * hilHalf(x, y)) + u + hills + (detS(x, y) - 0.5) * 0.24 + (det(x * 4.3, y * 4.3) - 0.5) * 0.05 - tr[c] - 0.06 * heart[c];
  }
  const ls0 = [];
  for (let c = 0; c < N; c += 3) if (land[c]) ls0.push(elev[c]);
  const ls = Float32Array.from(ls0).sort();
  const mtShare = 0.09 * (params.mountains ?? 1);
  const T = {
    lowT: quantile(ls, 0.22), hillT: quantile(ls, 1 - mtShare - 0.16), mtT: quantile(ls, 1 - mtShare),
    eMin: ls[0], eMax: ls[ls.length - 1],
  };
  T.peakT = T.mtT + 0.3 * (T.eMax - T.mtT);
  return { land, lc, landArea, coastD, elev, upl, range, ranges, troughs, dryF, trough: tr, features, T, det, heart, gen };
}
