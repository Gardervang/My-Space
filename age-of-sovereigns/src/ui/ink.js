// The inked land: pines, broadleaf woods, mountains, hills, reeds and dunes drawn as ink-and-wash
// stamps (lit from the upper left), once per world, into a canvas laid over the painted ground.
// Pure presentation: the simulation never sees it. Fog and borders are drawn over it.

import { fbm, RES } from './relief.js';

export const INK = 3; // ink canvas pixels per map raster unit

function hash(a, b, s = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 1 + s * 7919, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const INKC = '#1c1d18';

// The stamps, in ink canvas pixels; (x, y) is where the thing stands on the ground.
function pine(g, x, y, hgt, v) {
  const w = hgt * 0.42;
  g.fillStyle = 'rgba(20,16,10,.35)'; // its shadow, falling down and right
  g.beginPath(); g.ellipse(x + w * 0.5, y + hgt * 0.04, w * 0.75, hgt * 0.12, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = v < 0.5 ? '#1b231c' : '#222a1f';
  g.beginPath();
  g.moveTo(x, y - hgt);
  g.lineTo(x + w * 0.55, y - hgt * 0.45); g.lineTo(x + w * 0.32, y - hgt * 0.47);
  g.lineTo(x + w, y + hgt * 0.02); g.lineTo(x - w, y + hgt * 0.02);
  g.lineTo(x - w * 0.32, y - hgt * 0.47); g.lineTo(x - w * 0.55, y - hgt * 0.45);
  g.closePath(); g.fill();
  // the lit side, upper left
  g.fillStyle = v < 0.3 ? 'rgba(108,122,84,.55)' : 'rgba(86,100,68,.5)';
  g.beginPath();
  g.moveTo(x, y - hgt); g.lineTo(x - w * 0.55, y - hgt * 0.45); g.lineTo(x - w * 0.12, y - hgt * 0.5);
  g.lineTo(x - w * 0.9, y - hgt * 0.02); g.lineTo(x - w * 0.15, y - hgt * 0.06);
  g.closePath(); g.fill();
}

function broadleaf(g, x, y, r, v) {
  g.fillStyle = 'rgba(20,16,10,.32)';
  g.beginPath(); g.ellipse(x + r * 0.5, y + r * 0.1, r * 1.1, r * 0.35, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = v < 0.5 ? '#232b1c' : '#2a301e';
  g.beginPath();
  g.arc(x - r * 0.45, y - r * 0.55, r * 0.6, 0, Math.PI * 2);
  g.arc(x + r * 0.45, y - r * 0.6, r * 0.62, 0, Math.PI * 2);
  g.arc(x, y - r * 1.05, r * 0.65, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(122,132,82,.5)';
  g.beginPath(); g.arc(x - r * 0.35, y - r * 1.15, r * 0.32, 0, Math.PI * 2); g.arc(x - r * 0.7, y - r * 0.7, r * 0.22, 0, Math.PI * 2); g.fill();
}

// LOR-01: a flat-topped acacia of the savanna, and the butte of the mesa country
function acacia(g, x, y, r, v) {
  g.fillStyle = 'rgba(20,16,10,.28)';
  g.beginPath(); g.ellipse(x + r * 0.6, y + r * 0.05, r * 1.2, r * 0.22, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(40,28,16,.85)'; g.lineWidth = Math.max(0.5, r * 0.14); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x - r * 0.1, y - r * 0.9); g.moveTo(x - r * 0.05, y - r * 0.6); g.lineTo(x + r * 0.45, y - r * 1.0); g.stroke();
  g.fillStyle = v < 0.5 ? '#2a2f1c' : '#323520';
  g.beginPath(); g.ellipse(x + r * 0.15, y - r * 1.12, r * 1.1, r * 0.3, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(140,140,86,.45)';
  g.beginPath(); g.ellipse(x - r * 0.15, y - r * 1.22, r * 0.6, r * 0.14, 0, 0, Math.PI * 2); g.fill();
}
function butte(g, x, y, wd, v) {
  const ht = wd * (0.32 + v * 0.18), top = wd * 0.55;
  g.fillStyle = 'rgba(20,16,10,.3)';
  g.beginPath(); g.ellipse(x + wd * 0.3, y + 1, wd * 0.6, ht * 0.18, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - wd / 2, y); g.lineTo(x - top / 2, y - ht); g.lineTo(x + top / 2, y - ht); g.lineTo(x + wd / 2, y); g.closePath();
  g.fillStyle = '#9a5f40'; g.fill();
  g.beginPath(); g.moveTo(x + top * 0.1, y - ht); g.lineTo(x + top / 2, y - ht); g.lineTo(x + wd / 2, y); g.lineTo(x + wd * 0.15, y); g.closePath();
  g.fillStyle = 'rgba(40,22,14,.55)'; g.fill();
  g.strokeStyle = 'rgba(232,196,150,.45)'; g.lineWidth = Math.max(0.5, wd * 0.025);
  for (const f of [0.35, 0.62]) { g.beginPath(); g.moveTo(x - wd / 2 + (wd - top) / 2 * f, y - ht * (1 - f)); g.lineTo(x + top * 0.1, y - ht * (1 - f)); g.stroke(); }
  g.beginPath(); g.moveTo(x - wd / 2, y); g.lineTo(x - top / 2, y - ht); g.lineTo(x + top / 2, y - ht); g.lineTo(x + wd / 2, y);
  g.strokeStyle = INKC; g.lineWidth = Math.max(0.6, wd * 0.03); g.lineJoin = 'round'; g.stroke();
}

function mountain(g, x, y, wd, ht, k, snow, red) {
  const r = (i) => hash(Math.round(x * 13), Math.round(y * 7), k * 31 + i);
  const ax = x + (r(1) - 0.5) * wd * 0.25, ay = y - ht;
  const lx = x - wd / 2, rx = x + wd / 2;
  const rbx = x + wd * (0.05 + r(2) * 0.15); // where the ridge meets the ground
  // the silhouette: a jagged left shoulder, a steep right flank
  const sh = 0.35 + r(3) * 0.2; // a lower summit on the left shoulder
  const left = [[ax, ay], [ax - wd * 0.1, ay + ht * 0.2], [ax - wd * 0.16, ay + ht * (sh - 0.08)], [ax - wd * 0.24, ay + ht * (sh - 0.14)],
    [ax - wd * 0.3, ay + ht * (sh + 0.05)], [lx + wd * 0.14, y - ht * (0.16 + r(4) * 0.1)], [lx, y]];
  const right = [[rx, y], [rx - wd * 0.12, y - ht * (0.22 + r(5) * 0.12)], [ax + wd * 0.2, ay + ht * (0.34 + r(6) * 0.1)], [ax + wd * 0.12, ay + ht * 0.22], [ax + wd * 0.05, ay + ht * 0.08]];
  g.fillStyle = 'rgba(16,14,10,.38)'; // the cast shadow on the plain
  g.beginPath(); g.ellipse(x + wd * 0.35, y + 1, wd * 0.6, Math.max(1.5, ht * 0.08), 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(...left[0]); for (const p of left.slice(1)) g.lineTo(...p); for (const p of right) g.lineTo(...p); g.closePath();
  g.fillStyle = red ? '#2f1d16' : '#20201c'; g.fill();
  // the lit face, from the peak along the ridge to the ground
  const ridge = [[ax, ay], [ax + wd * 0.02, ay + ht * 0.3], [rbx - wd * 0.06, y - ht * 0.35], [rbx, y]];
  const lit = g.createLinearGradient(0, ay, 0, y);
  if (red) { lit.addColorStop(0, '#d9a27a'); lit.addColorStop(1, '#8a5a40'); }
  else { lit.addColorStop(0, snow ? '#efe9d8' : '#d6c89c'); lit.addColorStop(0.4, '#bcae82'); lit.addColorStop(1, '#6f6a4c'); }
  g.beginPath(); g.moveTo(...left[0]); for (const p of left.slice(1)) g.lineTo(...p); for (let i = ridge.length - 1; i >= 0; i--) g.lineTo(...ridge[i]); g.closePath();
  g.fillStyle = lit; g.fill();
  // ink hatching: dark strokes down the lit face, pale streaks down the shadowed one
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(28,26,20,.55)'; g.lineWidth = Math.max(0.6, wd * 0.02);
  const n = Math.max(2, Math.round(wd / 9));
  for (let i = 1; i < n; i++) {
    const t = i / n, sx = ax + (lx - ax) * t * 0.85 + wd * 0.04, sy = ay + ht * t * 0.55;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + wd * (0.08 + r(10 + i) * 0.06), sy + ht * (0.2 + r(20 + i) * 0.15)); g.stroke();
  }
  g.strokeStyle = red ? 'rgba(200,140,100,.3)' : 'rgba(214,204,170,.28)';
  for (let i = 1; i < n + 1; i++) {
    const t = i / (n + 1), sx = ax + (rx - ax) * t * 0.6 + wd * 0.05, sy = ay + ht * (0.15 + t * 0.4);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + wd * 0.06, sy + ht * (0.25 + r(30 + i) * 0.2)); g.stroke();
  }
  if (snow && !red) { // snow on the shadowed side near the summit
    g.fillStyle = 'rgba(214,214,206,.55)';
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + wd * 0.06, ay + ht * 0.12); g.lineTo(ax + wd * 0.02, ay + ht * 0.22); g.lineTo(ax - wd * 0.02, ay + ht * 0.12); g.closePath(); g.fill();
  }
  // the outline
  g.beginPath(); g.moveTo(...left[0]); for (const p of left.slice(1)) g.lineTo(...p); for (const p of right) g.lineTo(...p); g.closePath();
  g.strokeStyle = INKC; g.lineWidth = Math.max(0.7, wd * 0.025); g.lineJoin = 'round'; g.stroke();
  g.beginPath(); g.moveTo(...ridge[0]); for (const p of ridge.slice(1)) g.lineTo(...p);
  g.lineWidth = Math.max(0.5, wd * 0.015); g.stroke();
}

function mound(g, x, y, wd, v, tone) {
  const ht = wd * 0.38;
  g.fillStyle = 'rgba(20,16,10,.28)';
  g.beginPath(); g.ellipse(x + wd * 0.2, y, wd * 0.55, ht * 0.25, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - wd / 2, y); g.quadraticCurveTo(x - wd * 0.1, y - ht * 2, x + wd / 2, y); g.closePath();
  g.fillStyle = tone; g.fill();
  g.beginPath(); g.moveTo(x + wd * 0.02, y - ht * 0.95); g.quadraticCurveTo(x + wd * 0.35, y - ht * 0.8, x + wd / 2, y); g.lineTo(x + wd * 0.1, y); g.closePath();
  g.fillStyle = 'rgba(24,24,18,.55)'; g.fill();
  g.beginPath(); g.moveTo(x - wd / 2, y); g.quadraticCurveTo(x - wd * 0.1, y - ht * 2, x + wd / 2, y);
  g.strokeStyle = 'rgba(28,26,20,.85)'; g.lineWidth = Math.max(0.6, wd * 0.05); g.stroke();
  if (v > 0.5) { g.beginPath(); g.moveTo(x - wd * 0.25, y - ht * 0.2); g.lineTo(x - wd * 0.15, y - ht * 0.55); g.strokeStyle = 'rgba(28,26,20,.5)'; g.lineWidth = Math.max(0.5, wd * 0.03); g.stroke(); }
}

function reeds(g, x, y, s) {
  g.strokeStyle = 'rgba(26,30,20,.8)'; g.lineWidth = Math.max(0.5, s * 0.12); g.lineCap = 'round';
  for (const [dx, a] of [[-0.5, -0.3], [0, 0], [0.45, 0.25], [0.2, 0.1]]) { g.beginPath(); g.moveTo(x + dx * s, y); g.lineTo(x + dx * s + a * s, y - s * (1 + Math.abs(a))); g.stroke(); }
}

function dune(g, x, y, s) {
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x, y - s * 0.6, x + s, y);
  g.strokeStyle = 'rgba(70,52,28,.45)'; g.lineWidth = Math.max(0.6, s * 0.12); g.stroke();
  g.beginPath(); g.moveTo(x - s * 0.9, y - s * 0.05); g.quadraticCurveTo(x - s * 0.2, y - s * 0.55, x + s * 0.2, y - s * 0.38);
  g.strokeStyle = 'rgba(250,236,196,.45)'; g.lineWidth = Math.max(0.5, s * 0.08); g.stroke();
}

// Build the ink layer for a world. pix/height are the relief painting (RES per raster unit).
export function buildInk(geo, provinces, relief, biome, pix) {
  const { w, h, cells } = geo;
  const W = w * RES;
  const cv = document.createElement('canvas');
  cv.width = w * INK; cv.height = h * INK;
  const g = cv.getContext('2d');
  const land = (x, y) => { const X = Math.round(x * RES), Y = Math.round(y * RES); return X >= 0 && Y >= 0 && X < W && Y < h * RES && pix[Y * W + X] >= 0; };
  const heightAt = (x, y) => relief.height[Math.min(h * RES - 1, Math.round(y * RES)) * W + Math.min(W - 1, Math.round(x * RES))];
  // rivers and town sites stay clear of trees and peaks
  const clear = new Uint8Array(w * h);
  for (const rv of relief.rivers) for (let i = 1; i < rv.pts.length; i++) {
    const a = rv.pts[i - 1], b = rv.pts[i], d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d * 2) + 1, rad = 1.2 + 1.2 * i / rv.pts.length;
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.round(x + dx), yy = Math.round(y + dy);
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && dx * dx + dy * dy <= rad * rad) clear[yy * w + xx] = 1;
      }
    }
  }
  for (const p of provinces) {
    const t = relief.townPt[p.id]; if (!t) continue;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const xx = Math.round(t.x + dx), yy = Math.round(t.y + dy);
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && dx * dx + dy * dy <= 20) clear[yy * w + xx] = 2;
    }
  }
  const stamps = [];
  const at = (x, y) => { const xi = Math.round(x), yi = Math.round(y); if (xi < 0 || yi < 0 || xi >= w || yi >= h) return -1; return cells[yi * w + xi]; };
  // trees and small things on a fine jittered grid
  const step = 1.7;
  for (let gy = 0; gy < h; gy += step) for (let gx = 0; gx < w; gx += step) {
    const jx = gx + (hash(gx * 10, gy * 10, 1) - 0.5) * step, jy = gy + (hash(gx * 10, gy * 10, 2) - 0.5) * step;
    const p = at(jx, jy); if (p < 0 || !land(jx, jy)) continue;
    const ci = Math.round(jy) * w + Math.round(jx);
    if (clear[ci]) continue;
    const t = provinces[p].terrain, b = biome[p], v = hash(gx * 10, gy * 10, 3);
    const cl = fbm(jx / 9, jy / 9, 101, 3); // copses and glades
    let kind = null;
    const wet = b === 'jungle' || b === 'rainwood' || b === 'mangrove' || b === 'bamboo';
    if (b === 'glacier' || b === 'saltflat' || b === 'deadland') kind = null; // nothing grows
    else if (wet && t !== 'mountains') kind = cl > (b === 'mangrove' ? 0.45 : 0.26) ? 'broad' : null; // dense evergreen canopy
    else if (b === 'savanna') kind = cl > 0.55 && v < 0.35 ? 'acacia' : null;
    else if (t === 'forest') kind = cl > 0.34 ? (b === 'broadleaf' && v > 0.35 ? 'broad' : 'pine') : null;
    else if (t === 'plains') kind = (b === 'steppe' ? cl > 0.74 : cl > 0.63) && v < 0.8 ? (b === 'grassland' && v > 0.6 ? 'broad' : 'pine') : null;
    else if (t === 'hills') kind = cl > 0.58 && v < 0.85 ? 'pine' : null;
    else if (t === 'marsh') kind = v < 0.35 ? 'reed' : cl > 0.7 ? 'pine' : null;
    else if (t === 'tundra') kind = b === 'lichen' && cl > 0.7 && v < 0.5 ? 'pine' : null;
    else if (t === 'mountains') kind = heightAt(jx, jy) < 0.5 && cl > 0.6 && v < 0.6 ? 'pine' : null;
    if (kind) stamps.push({ kind, x: jx, y: jy, v, s: 1.55 + hash(gx * 10, gy * 10, 4) * 0.8 });
  }
  // peaks, mounds and dunes on a coarser grid
  for (let gy = 0; gy < h; gy += 6) for (let gx = 0; gx < w; gx += 6) {
    const jx = gx + (hash(gx * 3, gy * 3, 5) - 0.5) * 6, jy = gy + (hash(gx * 3, gy * 3, 6) - 0.5) * 6;
    const p = at(jx, jy); if (p < 0 || !land(jx, jy) || clear[Math.round(jy) * w + Math.round(jx)] === 1) continue;
    const t = provinces[p].terrain, b = biome[p], v = hash(gx * 3, gy * 3, 7);
    if (t === 'mountains') {
      const hh = heightAt(jx, jy);
      if (v < 0.35 && hh < 0.75) continue; // rocky ground between the peaks
      const big = Math.min(1, Math.max(0, hh - 0.35) * 1.4);
      const wd = 9 + big * 13 + v * 6;
      stamps.push({ kind: 'peak', x: jx, y: jy, v, wd, ht: wd * (0.55 + hash(gx, gy, 8) * 0.35 + big * 0.2), snow: b === 'snowpeaks' || b === 'glacier' || hh > 1.05, red: b === 'redrock' || b === 'volcanic' });
    } else if (t === 'hills' && v < 0.55) stamps.push({ kind: 'mound', x: jx, y: jy, v, wd: 4 + v * 3, tone: b === 'dryhills' ? '#8d7a52' : b === 'heath' ? '#6e5a5a' : b === 'badlands' ? '#8e5a42' : b === 'karst' ? '#8a8874' : b === 'fjord' ? '#5c665e' : b === 'volcanic' ? '#3e3430' : '#6f7448' });
    else if (b === 'mesa' && v < 0.4) stamps.push({ kind: 'butte', x: jx, y: jy, v, wd: 6 + v * 8 });
    else if (t === 'desert' && v < 0.5 && b !== 'oasis' && b !== 'saltflat' && b !== 'mesa') stamps.push({ kind: 'dune', x: jx, y: jy, v, s: 1.6 + v * 1.5 });
  }
  stamps.sort((a, b) => a.y - b.y || a.x - b.x);
  drawStamps(g, stamps, 0, stamps.length);
  return { canvas: cv, count: stamps.length, stamps };
}

// Draw stamps [from, to) in ink canvas units (INK per raster unit); a caller may scale the context
// to draw them sharper, at any resolution (MAP-HD: the zoomed-in view redraws them at screen pixels).
export function drawStamps(g, stamps, from, to) {
  const K = INK;
  for (let i = from; i < to; i++) {
    const s = stamps[i], x = s.x * K, y = s.y * K;
    if (s.kind === 'pine') pine(g, x, y, s.s * K * 1.25, s.v);
    else if (s.kind === 'broad') broadleaf(g, x, y, s.s * K * 0.55, s.v);
    else if (s.kind === 'reed') reeds(g, x, y, K * 0.9);
    else if (s.kind === 'peak') mountain(g, x, y, s.wd * K, s.ht * K, Math.round(s.x * 7 + s.y), s.snow, s.red);
    else if (s.kind === 'mound') mound(g, x, y, s.wd * K, s.v, s.tone);
    else if (s.kind === 'dune') dune(g, x, y, s.s * K);
    else if (s.kind === 'acacia') acacia(g, x, y, s.s * K * 0.7, s.v);
    else if (s.kind === 'butte') butte(g, x, y, s.wd * K, s.v);
  }
}
