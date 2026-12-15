import { rc, RC } from './input.js';
const fmtK = (n) => n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));
// Map renderer: a muted political atlas (ch. 26). The province raster is painted once
// per change into an offscreen canvas; icons, labels and counters are drawn crisply on top.

import { drawLiving, townLook, roofOf, drawTownExtras, drawTownWalls, drawPlume, bannerMark } from './living.js';
import { THREATS, INFLUENCES, INFLUENCE_ORDER, STAGES, INFRA, GREAT_WORKS, MINOR_KINDS } from '../sim/data.js';
import { minorTip } from './minors_ui.js';
const MINOR_GLYPHS = Object.values(MINOR_KINDS).map(k => k.icon);
import { linkLevel } from '../sim/links.js';
import { STANCES, region } from '../sim/stances.js';
import { housingCap, workers, jobs } from '../sim/sim.js';
import { whyNotClaim, roundStrength } from '../sim/sim.js';
import { atWar, hasTreaty, armyPower, battleAt, truceUntil, isSeaLeg, stepDays, attritionHere, armyReach, controller } from '../sim/war.js';
import { drawArms, armsOf } from './heraldry.js';
import { buildRelief, fbm, RES, resFor, lowField, sampler, blur } from './relief.js';
import { seaHopDays, fleetReady, seaBattleAt, blockaded, inSeaBattle } from '../sim/navy.js';
import { seaCharted } from '../sim/sim.js';
import { anomaliesLeft } from '../sim/decisions.js';
import { BIOMES, biomeOf } from './biome.js';
import { buildInk, drawStamps, INK } from './ink.js';
import { buildBorders, borderPath } from './borders.js';
import { anchorAt } from '../sim/ambition.js';

// The inked-map palette: olive grass, cream earth, ink-dark woods, grey-blue water (lit from the upper left)
const TERRAIN_TONE = {
  plains: [132, 134, 88], forest: [62, 72, 48], hills: [104, 104, 70], mountains: [96, 92, 76], marsh: [72, 82, 62], desert: [200, 178, 124], tundra: [164, 166, 148],
};
const BIOME_REF = { // the tones the climate tints are measured against
  plains: [104, 100, 66], forest: [52, 72, 46], hills: [108, 92, 64], mountains: [116, 110, 100], marsh: [66, 80, 66], desert: [170, 146, 98], tundra: [140, 140, 128],
};
const CREAM = [212, 194, 140], INKRGB = [28, 28, 22];
const SEA = [17, 24, 29];
const FOG = [30, 29, 24];

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function lighten(hex, t) { const c = mix(hexRgb(hex), [245, 236, 214], t); return `rgb(${c.map(Math.round).join(',')})`; }
// UX-02 e: the economic map modes read the same numbers the panels show, on a ramp from poor to good
const RAMP = [[150, 52, 40], [196, 150, 64], [92, 150, 78]];
export function ramp(v) { v = Math.max(0, Math.min(1, v)); return v < 0.5 ? mix(RAMP[0], RAMP[1], v * 2) : mix(RAMP[1], RAMP[2], (v - 0.5) * 2); }
const DENSE = [[60, 58, 50], [214, 186, 120]];
export const ECO_LAYERS = {
  population: ['Population', 'People living in each known settlement; brighter is larger. Your own towns and surveyed foreign towns.'],
  development: ['Development', 'Buildings standing against the room a town has for them.'],
  food: ['Food', 'Your towns: the share of food need met last month. Red is hunger.'],
  stability: ['Stability', 'Your towns: stability, red below 35, green above 65.'],
  work: ['Work', 'Your towns: red has idle hands without a building to work in, gold is balanced, blue lacks workers.'],
  resources: ['Resources', 'Surveyed deposits: iron, copper, tin, coal, stone and mana.'],
};
const DEP_COLOR = { mana: [150, 110, 210], coal: [70, 70, 76], tin: [170, 180, 190], copper: [196, 120, 70], iron: [150, 90, 70], deepIron: [150, 90, 70], stone: [176, 170, 150] };
export function ecoValue(st, me, p, layer) {
  const k = me.knowledge[p.id] || 0, own = p.owner === me.id;
  if (layer === 'resources') { if (k < 2 || !p.deposits) return null; const d = Object.keys(DEP_COLOR).find(x => p.deposits[x]); return d ? { c: DEP_COLOR[d], label: d } : null; }
  if (!p.settlement || !p.pop || (!own && k < 2)) return null;
  if (layer === 'population') { const top = st._popTop?.day === st.day ? st._popTop.n : (st._popTop = { day: st.day, n: Math.max(1, ...st.provinces.filter(q => q.settlement && q.pop).map(q => q.pop.civilians)) }).n; return { v: Math.sqrt(p.pop.civilians / top), n: p.pop.civilians }; }
  if (layer === 'development') { const n = p.settlement.buildings.length; return { v: Math.min(1, n / 12), n }; }
  if (!own || p.occupier != null) return null;
  if (layer === 'food') return { v: p.fed ?? 1, n: p.fed ?? 1 };
  if (layer === 'stability') return { v: p.stability / 100, n: p.stability };
  if (layer === 'work') { const w = workers(p), j = jobs(p); return { v: w ? (w - j) / w : 0, n: w - j, work: true }; }
  return null;
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

export class MapView {
  constructor(canvas, geo, state) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.geo = geo; this.state = state;
    this.base = document.createElement('canvas');
    this.base.width = geo.w * RES; this.base.height = geo.h * RES;
    this.mode = 'political';
    this.selected = null; this.hover = null;
    this.view = { scale: 1, ox: 0, oy: 0 };
    this.dirtyBase = true;
    this.glyphs = this.computeGlyphs();
    this.prepare();
  }

  setState(state, geo) {
    const fresh = geo && geo !== this.geo;
    this.state = state;
    if (geo) { this.geo = geo; this.glyphs = this.computeGlyphs(); }
    if (fresh || !this.relief) { this.base.width = this.geo.w * RES; this.base.height = this.geo.h * RES; this.prepare(); }
    this.dirtyBase = true; this._hlKey = null;
  }

  // Once per world: relief, the natural colour of every pixel (texture and hill shading), the sea.
  prepare() {
    const { w, h, cells } = this.geo, provs = this.state.provinces;
    resFor(this.geo);
    this.base.width = w * RES; this.base.height = h * RES;
    const R = this.relief = buildRelief(this.geo, provs);
    const q = RES / 2; // noise below is scaled in two-per-unit pixels, whatever the painting's resolution
    const { W, H, height, shade } = R;
    const ground = this.ground = new Uint8ClampedArray(W * H * 3);
    const field = this.field = new Int8Array(W * H);
    const sc = this.geo.seaCells, sd = this.geo.seaDist;
    const biome = this.biome = provs.map(p => biomeOf(p, h, this.state.seed));
    const tint = biome.map((b, i) => { const t = BIOME_REF[provs[i].terrain], o = BIOMES[b].tone; return [0, 1, 2].map(k => 1 + (o[k] / t[k] - 1) * 0.55); });
    // drifting cloud for the unknown, at raster resolution
    const cloud = this.cloud = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cloud[y * w + x] = fbm(x / 22, y / 22, 77, 3) * 255;
    const up = sampler();
    const N = { wave: lowField(w, h, 18, 41, 3), wx: lowField(w, h, 30, 3, 2), wy: lowField(w, h, 30, 9, 2), meadow: lowField(w, h, 40, 29, 3),
      big: lowField(w, h, 22, 17, 2), dry: lowField(w, h, 14, 87, 2), hill: lowField(w, h, 10, 31, 3) };
    // a smoothed shoreline: each painted pixel is land or water by the blended raster plus a little noise
    const pix = this.pix = new Int32Array(W * H), pz = this.pz = new Int16Array(W * H), LV = new Float32Array(W * H);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, gx = (X / RES) | 0, gy = (Y / RES) | 0, gi = gy * w + gx;
      const fx = (X + 0.5) / RES - 0.5, fy = (Y + 0.5) / RES - 0.5;
      const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
      const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
      let land = 0, bl = -1, bw = -1, bwat = -1, bww = -1;
      for (let k = 0; k < 4; k++) {
        const c = k === 0 ? y0 * w + x0 : k === 1 ? y0 * w + x1 : k === 2 ? y1 * w + x0 : y1 * w + x1;
        const wt = (k & 1 ? tx : 1 - tx) * (k & 2 ? ty : 1 - ty);
        if (cells[c] >= 0) { land += wt; if (wt > bl) { bl = wt; bw = c; } } else if (wt > bww) { bww = wt; bwat = c; }
      }
      const lvv = land >= 1 ? 1 : land <= 0 ? 0 : land + (fbm(X / (5 * q), Y / (5 * q), 51, 2) - 0.5) * 0.35;
      LV[i] = lvv;
      const isLand = lvv > 0.5;
      if (isLand) { pix[i] = cells[gi] >= 0 ? cells[gi] : cells[bw]; pz[i] = -1; }
      else { pix[i] = -1; const wc = cells[gi] < 0 ? gi : bwat; pz[i] = sc && wc >= 0 ? sc[wc] : -1; }
    }
    // each province's box in painting pixels, so a repaint can visit only the provinces that changed
    const pbox = this.pbox = provs.map(() => null);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const p = pix[Y * W + X]; if (p < 0) continue;
      const b = pbox[p]; if (!b) pbox[p] = [X, Y, X, Y]; else { if (X < b[0]) b[0] = X; if (X > b[2]) b[2] = X; if (Y > b[3]) b[3] = Y; }
    }
    this._img = null; this._seaKey = null;
    const water = (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && pix[Y * W + X] < 0;
    // distance out to sea, blended between raster cells (MAP-HD: no stepped squares in the shallows)
    const sd0 = new Float32Array(w * h);
    for (let c = 0; c < w * h; c++) sd0[c] = cells[c] >= 0 ? 0 : sd ? sd[c] : 20;
    // the raster's step distance, rounded by two blurs so the ripples along the coast curve, not stair-step
    const sdB = blur(blur(sd0, w, h, 2), w, h, 1);
    const sdc = (c) => sdB[c];
    const sdAt = (X, Y) => {
      const fx = Math.min(w - 1.001, Math.max(0, (X + 0.5) / RES - 0.5)), fy = Math.min(h - 1.001, Math.max(0, (Y + 0.5) / RES - 0.5));
      const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, c = y0 * w + x0;
      return (sdc(c) * (1 - tx) + sdc(c + 1) * tx) * (1 - ty) + (sdc(c + w) * (1 - tx) + sdc(c + w + 1) * tx) * ty;
    };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, o = i * 3, gx = (X / RES) | 0, gy = (Y / RES) | 0, gi = gy * w + gx;
      const p = pix[i];
      let c;
      if (p < 0) {
        // water: grey-blue shallows by the shore, slate further out, inked ripples along the coast
        const dist = sdAt(X, Y), lake = pz[i] < 0;
        const t = Math.min(1, dist / (lake ? 8 : 26));
        c = lake ? mix([108, 124, 118], [78, 94, 94], t) : mix([92, 110, 106], [34, 46, 50], Math.pow(t, 0.75));
        const n = up(N.wave, X, Y);
        c = mix(c, [24, 32, 34], (n - 0.5) * 0.45 * t);
        if (dist >= 1 && dist <= 10) {
          const wob = dist + (fbm(X / (9 * q), Y / (9 * q), 7, 2) - 0.5) * 2.2;
          const ring = Math.abs(wob % 3 - 1.5);
          // soft-edged ripples (MAP-HD: no stepped one-pixel rings when zoomed in)
          const lit = Math.max(0, Math.min(1, (0.2 - ring) / 0.08)), dark = Math.max(0, Math.min(1, (0.36 - ring) / 0.08)) - lit;
          if (lit > 0) c = mix(c, [176, 186, 172], 0.3 * lit * (1 - dist / 11));
          if (dark > 0) c = mix(c, [26, 30, 28], 0.12 * dark * (1 - dist / 11));
        }
        if (dist <= 1) c = mix(c, [150, 162, 146], 0.3);
        const wa = Math.max(0, 1 - (0.5 - LV[i]) / (0.12 / q)); // the shore's ink, feathered into the water
        if (wa > 0) c = mix(c, INKRGB, wa * 0.45);
      } else {
        const t = provs[p].terrain, hh = height[i];
        let sh = shade[i];
        if (t === 'hills' || t === 'mountains') sh = Math.max(0.45, Math.min(1.5, 1 + (sh - 1) * 1.5));
        c = TERRAIN_TONE[t].slice();
        const meadow = up(N.meadow, X, Y), grass = fbm(X / (2.5 * q), Y / (2.5 * q), 61, 1);
        if (t === 'forest') {
          const can = fbm(X / (3.2 * q), Y / (3.2 * q), 13, 2);
          c = mix(c, can > 0.5 ? [84, 92, 60] : [40, 48, 34], Math.abs(can - 0.5) * 2);
        } else if (t === 'plains') {
          const wx = X / q + (up(N.wx, X, Y) - 0.5) * 30, wy = Y / q + (up(N.wy, X, Y) - 0.5) * 30;
          const fx = Math.floor(wx / 15), fy = Math.floor(wy / 11);
          const r = ((fx * 73856093) ^ (fy * 19349663)) >>> 0;
          const v = (r % 1000) / 1000;
          // MAP-HD: hedgerows and baulks between the plots, so close up they read as fields, not pixels
          const ex = wx / 15 - fx, ey = wy / 11 - fy, hedge = Math.min(ex, 1 - ex) * 15 < 0.55 || Math.min(ey, 1 - ey) * 11 < 0.5;
          field[i] = hedge ? -64 : Math.round((v - 0.5) * 120 + (fbm(X / (1.6 * q), Y / (1.6 * q), 67, 1) - 0.5) * 30);
          c = mix(c, meadow > 0.5 ? [168, 160, 106] : [96, 106, 66], Math.min(1, Math.abs(meadow - 0.5) * 2.2));
          const dr = up(N.dry, X, Y);
          if (dr > 0.55) c = mix(c, CREAM, Math.min(0.6, (dr - 0.55) * 2.4)); // bare earth and worn ground
          c = mix(c, [58, 66, 40], (grass - 0.5) * 0.35);
        } else if (t === 'hills') {
          const g = up(N.hill, X, Y);
          c = mix(c, g > 0.5 ? [130, 126, 84] : [86, 84, 58], Math.abs(g - 0.5) * 1.4);
          c = mix(c, [58, 66, 40], (grass - 0.5) * 0.3);
        } else if (t === 'mountains') {
          const rock = fbm(X / (6 * q), Y / (6 * q), 37, 3);
          c = mix(c, rock > 0.45 ? [150, 140, 108] : [62, 60, 50], Math.min(1, Math.abs(rock - 0.45) * 1.6));
          const b = biome[p], line = b === 'snowpeaks' ? 1.08 : b === 'redrock' ? 9 : 1.3;
          const snow = Math.max(0, Math.min(1, (hh - line) * 6 + (rock - 0.5) * 1.5));
          if (b === 'redrock') c = mix(c, rock > 0.5 ? [150, 96, 66] : [90, 64, 50], Math.abs(rock - 0.5) * 1.4);
          c = mix(c, [232, 226, 210], snow * 0.8);
        } else if (t === 'desert') {
          const dn = fbm(X / (7 * q), Y / (3.5 * q), 91, 2), st = fbm(X / (4 * q), Y / (4 * q), 93, 2);
          c = mix(c, dn > 0.5 ? [222, 200, 146] : [164, 138, 94], Math.abs(dn - 0.5) * 1.4);
          if (biome[p] === 'stony') c = mix(c, [128, 112, 90], Math.max(0, st - 0.45) * 0.9);
          if (biome[p] === 'oasis') { const pool = fbm(X / (4 * q), Y / (4 * q), 95, 2); if (pool > 0.56) c = mix(c, [84, 104, 64], Math.min(0.8, (pool - 0.56) * 6)); }
        } else if (t === 'tundra') {
          const sn = fbm(X / (4 * q), Y / (4 * q), 97, 3);
          c = mix(c, [228, 228, 220], Math.max(0, Math.min(0.85, (sn - (biome[p] === 'frost' ? 0.35 : 0.55)) * 3)));
        } else if (t === 'marsh') {
          const pool = fbm(X / (5 * q), Y / (5 * q), 43, 3), reed = fbm(X / (2.2 * q), Y / (2.2 * q), 47, 1);
          c = mix(c, [86, 96, 62], (reed - 0.5) * 0.8);
          if (pool > 0.6) c = mix(c, [92, 108, 104], Math.min(1, (pool - 0.6) * 9));
        }
        // the climate: the same terrain looks different in the cold north and the dry south
        const bt = tint[p];
        c = [c[0] * bt[0], c[1] * bt[1], c[2] * bt[2]];
        const b = biome[p];
        if (b === 'tundra' || b === 'heath' || b === 'bog') {
          const fr = fbm(X / (3 * q), Y / (3 * q), 83, 1);
          if (fr > 0.62) c = mix(c, b === 'heath' ? [132, 96, 112] : [206, 206, 196], Math.min(0.5, (fr - 0.62) * 3));
        } else if (b === 'steppe' || b === 'dryhills' || b === 'savanna') {
          const dr = up(N.dry, X, Y);
          c = mix(c, b === 'savanna' ? [196, 168, 96] : [190, 170, 116], Math.max(0, dr - 0.4) * 0.9);
        } else if (b === 'glacier') { // LOR-01: ice with blue crevasses
          const cr = fbm(X / (2.5 * q), Y / (7 * q), 131, 2);
          c = mix(c, [226, 232, 236], 0.55);
          if (Math.abs(cr - 0.5) < 0.035) c = mix(c, [120, 150, 170], 0.6);
        } else if (b === 'saltflat') { // a white crust in cracked plates
          const cr = fbm(X / (3 * q), Y / (3 * q), 133, 2);
          c = mix(c, [236, 232, 218], 0.6);
          if (Math.abs(cr - 0.5) < 0.03) c = mix(c, [150, 140, 120], 0.5);
        } else if (b === 'mesa' || b === 'badlands') { // banded strata
          const band = Math.sin((Y / q) * 0.9 + fbm(X / (8 * q), Y / (8 * q), 135, 2) * 9);
          c = mix(c, band > 0 ? [200, 150, 104] : [120, 78, 60], Math.abs(band) * 0.35);
        } else if (b === 'volcanic') { // dark ash, a glint of fire in the fissures
          const fz = fbm(X / (4 * q), Y / (4 * q), 137, 3);
          c = mix(c, [44, 38, 36], 0.35);
          if (fz > 0.66) c = mix(c, [150, 64, 34], Math.min(0.7, (fz - 0.66) * 5));
        } else if (b === 'deadland') { // grey ash, cracked, nothing green left in it
          const g = (c[0] + c[1] + c[2]) / 3 * 0.72, cr = fbm(X / (2.2 * q), Y / (2.2 * q), 143, 2);
          c = mix(c, [g * 1.02, g * 0.97, g * 0.9], 0.85);
          if (Math.abs(cr - 0.5) < 0.03) c = mix(c, [40, 36, 32], 0.6);
        } else if (b === 'mangrove' || b === 'saltmarsh' || b === 'muskeg') { // standing water between the roots
          const pool = fbm(X / (3.5 * q), Y / (3.5 * q), 139, 3);
          if (pool > 0.58) c = mix(c, b === 'muskeg' ? [70, 74, 60] : [84, 106, 104], Math.min(0.8, (pool - 0.58) * 7));
        } else if (b === 'karst') { // pale limestone breaking through
          const rk = fbm(X / (2.5 * q), Y / (2.5 * q), 141, 2);
          if (rk > 0.6) c = mix(c, [196, 192, 172], Math.min(0.6, (rk - 0.6) * 4));
        }
        c = [c[0] * sh, c[1] * sh, c[2] * sh];
        // an inked shoreline, then a strip of sand (or shingle under the heights)
        // the shore's ink, anti-aliased along the blended land value (MAP-HD), over a thin dark rim
        const near1 = water(X - 1, Y) || water(X + 1, Y) || water(X, Y - 1) || water(X, Y + 1);
        const inkA = Math.max(0, 1 - (LV[i] - 0.5) / (0.16 / q));
        if (inkA > 0 || near1) c = mix(c, INKRGB, Math.max(inkA * 0.7, near1 ? 0.35 : 0));
        else if (water(X - 2, Y) || water(X + 2, Y) || water(X, Y - 2) || water(X, Y + 2) || water(X - 3, Y) || water(X, Y - 3)) {
          c = mix(c, t === 'mountains' || t === 'hills' ? [132, 126, 104] : [200, 182, 128], 0.6);
        }
      }
      ground[o] = c[0]; ground[o + 1] = c[1]; ground[o + 2] = c[2];
    }
    // the inked land: woods, peaks, hills, reeds and dunes, drawn once per world
    const inked = typeof document !== 'undefined' ? buildInk(this.geo, provs, R, biome, pix) : null;
    this.ink = inked ? inked.canvas : null; this.inkStamps = inked ? inked.stamps : null;
    this._hi = this._hiJob = null;
    this.borders = buildBorders(this.geo);
    // MAP-HD: the boundaries between sea zones, as smooth lines too (drawn dashed where both are charted)
    this.seaBorders = sc ? [...buildBorders({ w, h, cells: sc }).values()].filter(e => e.a >= 0 && e.b >= 0) : [];
    this.overlay = this.overlay || document.createElement('canvas');
    this.overlay.width = W; this.overlay.height = H;
  }

  computeGlyphs() {
    const { w, h, cells, border } = this.geo;
    const out = [];
    const step = 13;
    for (let y = 6; y < h - 6; y += step) for (let x = 6 + (Math.floor(y / step) % 2) * 6; x < w - 6; x += step) {
      const c = y * w + x; const p = cells[c];
      if (p < 0) continue;
      let ok = true;
      for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4]]) {
        const q = (y + dy) * w + (x + dx);
        if (cells[q] !== p || border[q]) { ok = false; break; }
      }
      if (ok) out.push({ p, x: x + ((x * 7 + y * 3) % 5) - 2, y: y + ((x * 3 + y * 5) % 5) - 2 });
    }
    return out;
  }

  fit() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.dpr = dpr;
    const s = Math.min(r.width / this.geo.w, r.height / this.geo.h) * 0.98;
    this.view = { scale: s, ox: (r.width - this.geo.w * s) / 2, oy: (r.height - this.geo.h * s) / 2 };
    this.minScale = s * 0.8;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.dpr = dpr;
  }

  toMap(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left - this.view.ox) / this.view.scale, y: (clientY - r.top - this.view.oy) / this.view.scale };
  }
  provinceAt(clientX, clientY) {
    const { x, y } = this.toMap(clientX, clientY);
    const xi = Math.floor(x), yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= this.geo.w || yi >= this.geo.h) return null;
    const p = this.geo.cells[yi * this.geo.w + xi];
    return p >= 0 ? p : null;
  }
  zoomAt(clientX, clientY, factor) {
    const r = this.canvas.getBoundingClientRect();
    const mx = clientX - r.left, my = clientY - r.top;
    const ns = Math.max(this.minScale, Math.min(this.minScale * 8, this.view.scale * factor));
    const f = ns / this.view.scale;
    this.view.ox = mx - (mx - this.view.ox) * f;
    this.view.oy = my - (my - this.view.oy) * f;
    this.view.scale = ns;
  }
  pan(dx, dy) { this.view.ox += dx; this.view.oy += dy; }
  // Bring a province into view; optionally zoom to a multiple of the fitted scale.
  centerOn(pid, zoom = null) {
    const p = this.state.provinces[pid];
    const r = this.canvas.getBoundingClientRect();
    if (zoom) this.view.scale = Math.max(this.minScale, Math.min(this.minScale * 8, this.minScale / 0.8 * zoom));
    const s = this.view.scale;
    const sx = this.view.ox + p.lx * s, sy = this.view.oy + p.ly * s;
    // on a phone the inspector is a sheet over the lower half: keep the place in the upper part
    const narrow = r.width < 860, top = narrow ? 0.12 : 0.2, bottom = narrow ? 0.42 : 0.8;
    if (!zoom && sx > r.width * 0.2 && sx < r.width * 0.75 && sy > r.height * top && sy < r.height * bottom) return;
    this.view.ox = r.width * (narrow ? 0.5 : 0.45) - p.lx * s; this.view.oy = r.height * (narrow ? 0.3 : 0.5) - p.ly * s;
  }
  // UX-02 minimap: the whole known world small, with the part in view outlined; click or drag on it
  // to look there. The political ground is the base already painted; only the frame is redrawn.
  drawMinimap(mc) {
    if (!mc || !this.base) return;
    const dpr = window.devicePixelRatio || 1, W = mc.clientWidth, H = mc.clientHeight;
    if (!W || !H) return;
    if (mc.width !== Math.round(W * dpr)) { mc.width = Math.round(W * dpr); mc.height = Math.round(H * dpr); }
    const g = mc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = Math.min(W / this.geo.w, H / this.geo.h), ox = (W - this.geo.w * k) / 2, oy = (H - this.geo.h * k) / 2;
    this._mini = { k, ox, oy };
    g.fillStyle = '#1b1d19'; g.fillRect(0, 0, W, H);
    g.drawImage(this.base, ox, oy, this.geo.w * k, this.geo.h * k);
    if (this.ink) { g.save(); g.globalAlpha = 0.6; g.drawImage(this.ink, ox, oy, this.geo.w * k, this.geo.h * k); g.restore(); }
    if (this.overlay) g.drawImage(this.overlay, ox, oy, this.geo.w * k, this.geo.h * k);
    const r = this.canvas.getBoundingClientRect(), v = this.view;
    const x0 = -v.ox / v.scale, y0 = -v.oy / v.scale, x1 = (r.width - v.ox) / v.scale, y1 = (r.height - v.oy) / v.scale;
    g.strokeStyle = 'rgba(240,215,140,.95)'; g.lineWidth = 1.5;
    g.strokeRect(ox + x0 * k, oy + y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    const me = this.state.civs[this.state.playerCiv];
    for (const a of this.state.armies) {
      if (a.civ !== me.id && (!me.knowledge[a.prov] || a.veil > this.state.day)) continue;
      const p = this.state.provinces[a.prov];
      g.fillStyle = a.civ === me.id ? '#f3ead2' : '#e0806e';
      g.fillRect(ox + p.lx * k - 1.5, oy + p.ly * k - 1.5, 3, 3);
    }
  }
  minimapLook(mc, clientX, clientY) {
    const m = this._mini; if (!m) return;
    const b = mc.getBoundingClientRect(), x = (clientX - b.left - m.ox) / m.k, y = (clientY - b.top - m.oy) / m.k;
    const r = this.canvas.getBoundingClientRect();
    this.view.ox = r.width / 2 - x * this.view.scale; this.view.oy = r.height / 2 - y * this.view.scale;
  }
  // Clickable markers drawn this frame (armies, surveyors, companies), topmost last.
  hitAt(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    for (let i = (this.hits || []).length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (Math.abs(x - h.x) <= h.w / 2 + 2 && Math.abs(y - h.y) <= h.h / 2 + 2) return { kind: h.kind, id: h.id };
    }
    return null;
  }
  objTooltip(o) {
    const st = this.state;
    if (o.kind === 'army') { const a = st.armies.find(x => x.id === o.id); return a ? `${a.name} · ${st.civs[a.civ].short} · ${a.men + a.dead} strong${a.path.length ? ' · marching' : ''}` : ''; }
    if (o.kind === 'explorer') { const e = st.explorers.find(x => x.id === o.id); return e ? `${e.name} · ${e.task ? (e.task.surveying ? 'surveying' : 'travelling') : `idle: click, then ${rc} a province`}` : ''; }
    if (o.kind === 'fleet') { const f = (st.fleets || []).find(x => x.id === o.id); return f ? `${f.name} · ${st.civs[f.civ].short} · ${f.ships} ships${!fleetReady(st, f) ? ' · fitting out' : inSeaBattle(st, f) ? ' · in battle' : f.path.length ? ' · under sail' : ''}` : ''; }
    if (o.kind === 'company') { const k = st.companies.find(x => x.id === o.id); return k ? `${k.name} · expedition` : ''; }
    if (o.kind === 'garrison') { const c = st.civs[o.id]; return `Garrison of ${st.provinces[c.capital].name} · ${c.troops} soldiers at home · click for orders`; }
    if (o.kind === 'settlement') { const p = st.provinces[o.id]; return `${p.name} · click to see the settlement`; }
    if (o.kind === 'site') { const p = st.provinces[o.id]; return `${p.name} · ${p.threat ? THREATS[p.threat.kind].label : ''}${p.threat && p.ruin ? ' · ' : ''}${p.ruin ? 'ancient ruin' : ''} · click for details`; }
    return '';
  }
  // Where a province's town (and what gathers there) stands: on the shore when it faces the sea.
  ax(p) { return p.settlement && this.relief ? this.relief.townPt[p.id].x : p.lx; }
  ay(p) { return p.settlement && this.relief ? this.relief.townPt[p.id].y : p.ly; }
  seaAt(clientX, clientY) {
    const { x, y } = this.toMap(clientX, clientY);
    const xi = Math.floor(x), yi = Math.floor(y), g = this.geo;
    if (xi < 0 || yi < 0 || xi >= g.w || yi >= g.h || !g.seaCells) return null;
    const i = yi * g.w + xi;
    return g.cells[i] < 0 && g.seaCells[i] >= 0 ? g.seaCells[i] : null;
  }
  isSel(kind, id) { return this.selObj && this.selObj.kind === kind && this.selObj.id === id; }

  paintBase() {
    const { w, h, cells, border } = this.geo;
    const sc = this.geo.seaCells;
    const st = this.state;
    const me = st.civs[st.playerCiv];
    const ctx = this.base.getContext('2d');
    const provColor = st.provinces.map(p => {
      const k = me.knowledge[p.id];
      if (k === 0) return { c: FOG, fog: true };
      let c = TERRAIN_TONE[p.terrain];
      if (this.mode === 'terrain') return { c: k === 1 ? mix(c, FOG, 0.35) : c };
      const owner = p.owner !== null ? st.civs[p.owner] : null;
      if (this.mode === 'environment') {
        // ENV-01 map mode: influence intensity over a muted ground; only surveyed land is known.
        const ground = mix(c, [46, 44, 40], 0.6);
        if (k < 2 || !p.env) return { c: k === 1 ? mix(ground, FOG, 0.4) : ground, owner };
        const present = INFLUENCE_ORDER.filter(x => (p.env[x] || 0) >= 5).sort((a, b) => p.env[b] - p.env[a]);
        if (!present.length) return { c: ground, owner };
        const tint = (x) => mix(ground, hexRgb(INFLUENCES[x].color), Math.min(0.9, 0.12 + p.env[x] / 105));
        return { c: tint(present[0]), c2: present[1] && p.env[present[1]] >= 20 ? tint(present[1]) : null, owner };
      }
      if (this.mode === 'expansion') {
        if (p.owner === me.id) c = mix(c, hexRgb(me.color), p.settlement ? 0.55 : 0.3);
        else if (me.charters.some(ch => ch.prov === p.id)) c = mix(c, [200, 170, 90], 0.45);
        else if (!whyNotClaim(st, me, p)) c = mix(c, [120, 190, 110], 0.5);
        else if (owner) c = mix(c, [40, 38, 34], 0.5);
        else c = mix(c, [40, 38, 34], 0.25);
        return { c, frontier: p.owner !== null && !p.settlement, owner };
      }
      if (this.mode === 'diplomacy') {
        // relations to you: allies green, pacts blue, trade gold, war red, truce grey
        const ground = mix(c, [46, 44, 40], 0.55);
        if (!owner) return { c: k === 1 ? mix(ground, FOG, 0.4) : ground };
        if (owner === me) c = mix(ground, hexRgb(me.color), 0.6);
        else if (atWar(st, me.id, owner.id)) c = mix(ground, [176, 52, 40], 0.65);
        else if (hasTreaty(st, 'alliance', me.id, owner.id)) c = mix(ground, [86, 150, 80], 0.6);
        else if (hasTreaty(st, 'nap', me.id, owner.id)) c = mix(ground, [80, 120, 170], 0.55);
        else if (st.treaties.some(t => t.kind === 'trade' && (t.a === me.id || t.b === me.id) && (t.a === owner.id || t.b === owner.id))) c = mix(ground, [200, 168, 80], 0.5);
        else if (truceUntil(st, me.id, owner.id)) c = mix(ground, [120, 116, 108], 0.5);
        else c = mix(ground, [70, 66, 60], 0.3);
        if (k === 1) c = mix(c, FOG, 0.3);
        return { c, owner, occ: p.occupier != null ? hexRgb(st.civs[p.occupier].color) : null };
      }
      if (this.mode === 'economy') {
        const ground = mix(c, [42, 40, 36], 0.66), L = this.ecoLayer || 'population';
        const e = ecoValue(st, me, p, L);
        let col = ground;
        if (e?.c) col = mix(ground, e.c, 0.75);
        else if (e && (L === 'population' || L === 'development')) col = mix(ground, mix(DENSE[0], DENSE[1], e.v), 0.85);
        else if (e?.work) col = mix(ground, e.v > 0.25 ? ramp(0.1) : e.v < -0.1 ? [80, 120, 170] : ramp(0.55), 0.7);
        else if (e) col = mix(ground, ramp(L === 'food' ? (e.v - 0.6) / 0.4 : e.v), 0.72);
        if (k === 1) col = mix(col, FOG, 0.35);
        return { c: col, owner };
      }
      if (this.mode === 'faith' || this.mode === 'culture') {
        // ASP-8: the faith (or culture) most of a town holds; stripes where a second holds a quarter
        const ground = mix(c, [44, 42, 38], 0.62), mixd = this.mode === 'faith' ? p.faith : p.culture;
        const book = this.mode === 'faith' ? st.faiths : st.cultures;
        if (k < 2 || !mixd) return { c: k === 1 ? mix(ground, FOG, 0.4) : ground, owner };
        const top = Object.entries(mixd).sort((a, b) => b[1] - a[1]);
        const tint = (id, v) => mix(ground, book?.[id]?.color || [128, 128, 128], Math.min(0.85, 0.35 + v * 0.5));
        return { c: tint(top[0][0], top[0][1]), c2: top[1] && top[1][1] >= 0.25 ? tint(top[1][0], top[1][1]) : null, owner };
      }
      if (this.mode === 'network') {
        // UX-01: the networks are drawn over a quiet ground, your land a little lighter
        const ground = mix(c, [42, 40, 36], 0.62);
        c = owner === me ? mix(ground, hexRgb(me.color), 0.28) : owner ? mix(ground, hexRgb(owner.color), 0.12) : ground;
        if (k === 1) c = mix(c, FOG, 0.3);
        return { c, owner };
      }
      if (owner) c = mix(c, hexRgb(owner.color), p.settlement ? 0.14 : 0.06);
      if (k === 2 && p.env) { // ASP-9: soot, the dead land and the green tide show on the political map too
        if (p.env.industrial >= 10) c = mix(c, [64, 60, 58], Math.min(0.35, p.env.industrial / 260));
        if (p.env.deathly >= 10) c = mix(c, [92, 78, 108], Math.min(0.4, p.env.deathly / 230));
        if (p.env.verdant >= 10) c = mix(c, [58, 118, 48], Math.min(0.35, p.env.verdant / 260));
      }
      if (k === 1) c = mix(c, FOG, 0.3);
      return { c, frontier: p.owner !== null && !p.settlement, owner, occ: p.occupier != null ? hexRgb(st.civs[p.occupier].color) : null };
    });
    const known = (pid) => me.knowledge[pid] > 0;
    const explorable = st.provinces.map(p => me.knowledge[p.id] === 0 && p.neighbors.some(n => known(n)));
    const ownerOf = (pid) => st.provinces[pid].owner;
    const political = this.mode === 'political' || this.mode === 'expansion';
    // hue of each province relative to its natural colour: keeps the texture and the relief beneath
    const ratio = provColor.map((pc, pid) => {
      const t = TERRAIN_TONE[st.provinces[pid].terrain];
      return pc.fog ? null : [pc.c[0] / t[0], pc.c[1] / t[1], pc.c[2] / t[2]];
    });
    const fieldAmt = st.provinces.map(p => p.settlement && p.terrain === 'plains' ? 0.55 + p.settlement.tier * 0.15 : p.owner !== null && p.terrain === 'plains' ? 0.25 : 0.1);
    const charted = (st.seas || []).map(sea => seaCharted(st, me, sea.id));
    // per raster cell: which sides carry a realm border (bits 1..8) or a province border (bits 16..128)
    const edge = new Uint8Array(w * h), band = new Uint8Array(w * h), fogN = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, p = cells[i];
      if (p < 0 || !known(p)) continue;
      const own = ownerOf(p);
      const sides = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      let m = 0;
      sides.forEach((j, b) => {
        if (j < 0) return; const q = cells[j]; if (q < 0 || q === p) return;
        if (!known(q)) fogN[i] = 1;
        if (ownerOf(q) !== own && own !== null && political) m |= 1 << b; else m |= 16 << b;
      });
      edge[i] = m;
      if (!m && own !== null && political) for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = cells[yy * w + xx]; if (q < 0) continue;
        if (!known(q)) fogN[i] = 1;
        if (q !== p && ownerOf(q) !== own) band[i] = 1;
      }
    }
    // the realms' coloured ribbons inside their borders, at raster resolution: smoothed when drawn larger
    const rb = this.ribbon || (this.ribbon = document.createElement('canvas'));
    rb.width = w; rb.height = h;
    const rctx = rb.getContext('2d'), rimg = rctx.createImageData(w, h), rd = rimg.data;
    for (let i = 0; i < w * h; i++) {
      const p = cells[i]; if (p < 0 || !known(p) || ownerOf(p) == null) continue;
      const a = edge[i] & 15 ? 0.62 : band[i] ? 0.3 : 0; if (!a) continue;
      const col = hexRgb(st.civs[ownerOf(p)].color), o = i * 4;
      rd[o] = col[0]; rd[o + 1] = col[1]; rd[o + 2] = col[2]; rd[o + 3] = a * 255;
    }
    rctx.putImageData(rimg, 0, 0);
    const W = w * RES, H = h * RES, G = this.ground, F = this.field;
    // the overlay above the inked land: fog, realm borders and ribbons, occupation, a light realm wash
    const oc = this.overlay.getContext('2d');
    // MAP-HD: the painting is kept between repaints; only provinces whose look changed (and their
    // neighbours, whose fog edges and borders follow them) are painted again
    let full = !this._img || this._img.width !== W || this._img.height !== H;
    if (full) { this._img = ctx.createImageData(W, H); this._oimg = oc.createImageData(W, H); this._pkey = []; }
    const img = this._img, d = img.data, oimg = this._oimg, od = oimg.data;
    const colorOf = st.civs.map(c => hexRgb(c.color));
    // the cleared, trodden ground around each town you know
    const clearing = st.provinces.map(p => p.settlement && known(p.id) ? { ...(this.relief ? this.relief.townPt[p.id] : { x: p.lx, y: p.ly }), r: 2.6 + p.settlement.tier * 1.3 } : null);
    // the edge of the unknown is cut along a bilinear field, so it reads as a soft diagonal line, not stairs
    const Uu = new Float32Array(w * h), Uk = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const q = cells[i]; Uu[i] = q < 0 || !known(q) ? 1 : 0; Uk[i] = q >= 0 && !known(q) ? 1 : 0; }
    const sampleU = (U, X, Y) => {
      const fx = Math.min(w - 1.001, Math.max(0, (X + 0.5) / RES - 0.5)), fy = Math.min(h - 1.001, Math.max(0, (Y + 0.5) / RES - 0.5));
      const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i0 = y0 * w + x0;
      return (U[i0] * (1 - tx) + U[i0 + 1] * tx) * (1 - ty) + (U[i0 + w] * (1 - tx) + U[i0 + w + 1] * tx) * ty;
    };
    const cut = (u) => Math.max(0, Math.min(1, (u - 0.3) / 0.4));
    // per pixel, with plain numbers (no arrays): this loop runs over millions of pixels on every repaint
    let or = 0, og = 0, ob = 0, oa = 0, cr = 0, cg = 0, cb = 0;
    const over = (col, a) => { const na = a + oa * (1 - a); if (na <= 0) return; const k = oa * (1 - a); or = (col[0] * a + or * k) / na; og = (col[1] * a + og * k) / na; ob = (col[2] * a + ob * k) / na; oa = na; };
    const tow = (col, t) => { cr += (col[0] - cr) * t; cg += (col[1] - cg) * t; cb += (col[2] - cb) * t; };
    const DARK = [12, 14, 14], EXPL = [46, 44, 36], MIST = [86, 78, 58], HATCH = [96, 86, 62], NIGHT = [10, 10, 8];
    const fogC = explorable.map(e => e ? EXPL : FOG);
    const PIX = this.pix, PZ = this.pz, CLOUD = this.cloud;
    // the common case (known land: its own hue, fields, a light realm wash) is painted on a fast path
    const nP = st.provinces.length, KN = new Uint8Array(nP), SIMPLE = new Uint8Array(nP), WASH = new Float32Array(nP);
    const WR = new Float32Array(nP), WG = new Float32Array(nP), WB = new Float32Array(nP), RR = new Float32Array(nP), RG = new Float32Array(nP), RB = new Float32Array(nP), FA = new Float32Array(nP);
    for (let q = 0; q < nP; q++) {
      KN[q] = known(q) ? 1 : 0; const pc = provColor[q], r = ratio[q];
      if (!KN[q]) continue;
      RR[q] = r[0]; RG[q] = r[1]; RB[q] = r[2]; FA[q] = fieldAmt[q];
      const own = political && pc.owner ? colorOf[pc.owner.id] : null;
      if (own) { WASH[q] = st.provinces[q].settlement ? 0.13 : 0.06; WR[q] = own[0]; WG[q] = own[1]; WB[q] = own[2]; }
      SIMPLE[q] = !clearing[q] && !pc.c2 && !pc.frontier && !pc.occ ? 1 : 0;
    }
    const paint = (X, Y, p) => {
        const gy = (Y / RES) | 0, gx = (X / RES) | 0, gi = gy * w + gx, i = Y * W + X, o = i * 4, go = i * 3;
        if (p >= 0 && SIMPLE[p] && !fogN[gi]) {
          let r = G[go] * RR[p], g = G[go + 1] * RG[p], b = G[go + 2] * RB[p];
          const fv = F[i]; if (fv) { const f = fv * FA[p]; r += f * 0.45; g += f * 0.38; b += f * 0.18; }
          d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
          const a = WASH[p];
          if (a) { od[o] = WR[p]; od[o + 1] = WG[p]; od[o + 2] = WB[p]; od[o + 3] = a * 255; } else od[o] = od[o + 1] = od[o + 2] = od[o + 3] = 0;
          return;
        }
        or = og = ob = oa = 0;
        if (p < 0) {
          cr = G[go]; cg = G[go + 1]; cb = G[go + 2];
          const z = PZ[i];
          if (z >= 0) {
            if (!charted[z]) tow(DARK, 0.42);
          }
        } else if (!known(p)) {
          // the unknown: dark, ink-hatched; land you could explore next is a little lighter
          const cl = CLOUD[gi] / 255, ex = explorable[p], fc = fogC[p];
          cr = fc[0]; cg = fc[1]; cb = fc[2];
          tow(MIST, Math.max(0, cl - 0.42) * (ex ? 1.3 : 0.9));
          if ((((X - Y) * 2 / RES + 8000) % 9) < 1) tow(HATCH, ex ? 0.45 : 0.22);
          if (border[gi] && cells[gi] === p) tow(NIGHT, 0.3);
          over([cr, cg, cb], cut(sampleU(Uu, X, Y)));
        } else {
          const pc = provColor[p], r = ratio[p];
          cr = G[go] * r[0]; cg = G[go + 1] * r[1]; cb = G[go + 2] * r[2];
          if (F[i]) { const f = F[i] * fieldAmt[p]; cr += f * 0.45; cg += f * 0.38; cb += f * 0.18; }
          const cl = clearing[p];
          if (cl) {
            const dx = X / RES - cl.x, dy = Y / RES - cl.y, d2 = dx * dx + dy * dy;
            if (d2 < cl.r * cl.r * 1.6) {
              const edge = cl.r * cl.r * (0.75 + fbm(X * 2 / RES / 4, Y * 2 / RES / 4, 131, 2) * 0.7);
              if (d2 < edge) tow(CREAM, 0.72);
              else if (d2 < edge * 1.25) tow(INKRGB, 0.25);
            }
          }
          if (pc.c2 && (((X + Y) * 2 / RES) % 18 < 7)) tow(pc.c2, 0.75);
          const own = political && pc.owner ? colorOf[pc.owner.id] : null;
          if (own) over(own, st.provinces[p].settlement ? 0.13 : 0.06);
          if (pc.frontier && (((X + Y) * 2 / RES) % 16 < 2)) over(colorOf[pc.owner.id], 0.28);
          if (pc.occ && (((X - Y) * 2 / RES + 2000) % 14 < 5)) over(pc.occ, 0.8);
          if (fogN[gi]) {
            over(FOG, 0.18 + CLOUD[gi] / 255 * 0.45);
            const a = cut(sampleU(Uk, X, Y)); if (a > 0) over(explorable[cells[gi]] ? EXPL : FOG, a);
          }
        }
        d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255;
        od[o] = or; od[o + 1] = og; od[o + 2] = ob; od[o + 3] = oa * 255;
    };
    // what each province looks like, in short: a repaint is needed where this changed
    const keyOf = (p) => { const pc = provColor[p], cl = clearing[p];
      return `${pc.c}|${pc.c2 || ''}|${pc.fog ? 1 : 0}|${pc.frontier ? 1 : 0}|${pc.occ || ''}|${pc.owner ? pc.owner.id : ''}|${explorable[p] ? 1 : 0}|${fieldAmt[p]}|${cl ? cl.r : 0}`; };
    const seaKey = `${this.mode}|${charted.join(',')}`;
    if (seaKey !== this._seaKey) { full = true; this._seaKey = seaKey; }
    const keys = st.provinces.map(q => keyOf(q.id));
    let rect = null;
    if (full) {
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) paint(X, Y, PIX[Y * W + X]);
      rect = [0, 0, W, H];
    } else {
      const dirty = new Uint8Array(keys.length);
      keys.forEach((k, p) => { if (k !== this._pkey[p]) { dirty[p] = 1; for (const n of st.provinces[p].neighbors) dirty[n] = 1; for (const n of st.provinces[p].borders || []) dirty[n] = 1; } });
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      dirty.forEach((on, p) => {
        if (!on) return;
        const b = this.pbox[p]; if (!b) return;
        for (let Y = b[1]; Y <= b[3]; Y++) for (let X = b[0]; X <= b[2]; X++) if (PIX[Y * W + X] === p) paint(X, Y, p);
        x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
      });
      if (x1 >= 0) rect = [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    }
    this._pkey = keys;
    if (rect) { oc.putImageData(oimg, 0, 0, ...rect); ctx.putImageData(img, 0, 0, ...rect); }
    this.dirtyBase = false;
  }

  // MAP-HD: zoomed in, the woods and peaks in view are drawn again as sharp vectors at screen pixels.
  // The redraw starts once the view has rested a moment and is spread over frames (a few ms each), so
  // it never stalls the game; until it is ready (and beyond its margin) the world-wide ink is shown.
  inkDetail(s, ox, oy, dpr) {
    const cw = this.canvas.width, ch = this.canvas.height;
    if (!this.inkStamps || s * dpr < INK * 1.4 || !cw || !ch) { this._hiJob = null; return null; }
    // a margin round the view for panning, kept within what every browser allows a canvas (~16M pixels)
    const mg = (cw * 1.5) * (ch * 1.5) <= 16e6 ? 0.25 : (cw * 1.2) * (ch * 1.2) <= 16e6 ? 0.1 : -1;
    if (mg < 0) { this._hiJob = null; return null; }
    const mW = Math.round(cw * mg), mH = Math.round(ch * mg), now = performance.now();
    const covers = (r) => r && r.s === s && r.dpr === dpr && r.cw === cw && r.ch === ch && Math.abs((ox - r.ox) * dpr) <= r.mW && Math.abs((oy - r.oy) * dpr) <= r.mH;
    // a view that has rested ~120 ms and is not covered starts a redraw
    const v = this._still;
    if (!v || v.s !== s || v.ox !== ox || v.oy !== oy || v.dpr !== dpr) this._still = { s, ox, oy, dpr, t: now };
    else if (!covers(this._hi) && now - v.t > 120 && !(this._hiJob && this._hiJob.s === s && this._hiJob.ox === ox && this._hiJob.oy === oy)) {
      const x0 = (-mW / dpr - ox) / s - 30, x1 = ((cw + mW) / dpr - ox) / s + 30, y0 = (-mH / dpr - oy) / s - 30, y1 = ((ch + mH) / dpr - oy) / s + 30;
      const list = this.inkStamps.filter(t => t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1);
      const canvas = document.createElement('canvas');
      canvas.width = cw + 2 * mW; canvas.height = ch + 2 * mH;
      const g = canvas.getContext('2d'), f = s * dpr / INK;
      g.setTransform(f, 0, 0, f, ox * dpr + mW, oy * dpr + mH);
      this._hiJob = { s, ox, oy, dpr, cw, ch, mW, mH, canvas, g, list, next: 0 };
    }
    // a slice of the redraw each frame
    const job = this._hiJob;
    if (job) {
      if (job.s !== s || job.dpr !== dpr || job.cw !== cw || job.ch !== ch) this._hiJob = null;
      else {
        const t0 = performance.now();
        while (job.next < job.list.length && performance.now() - t0 < 6) { const n = Math.min(job.list.length, job.next + 60); drawStamps(job.g, job.list, job.next, n); job.next = n; }
        if (job.next >= job.list.length) { job.g = null; this._hi = job; this._hiJob = null; }
      }
    }
    const r = this._hi;
    return covers(r) ? { canvas: r.canvas, dx: Math.round((ox - r.ox) * dpr) - r.mW, dy: Math.round((oy - r.oy) * dpr) - r.mH } : null;
  }

  draw(now = 0) {
    if (this.dirtyBase) this.paintBase();
    const ctx = this.ctx, dpr = this.dpr || 1;
    const { scale: s, ox, oy } = this.view;
    const st = this.state, me = st.civs[st.playerCiv];
    this.hits = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1b1d19';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, ox, oy, this.geo.w * s, this.geo.h * s);
    // the inked land over the painted ground (faint in the data map modes), then fog and borders over it
    if (this.ink) {
      const quiet = ['economy', 'environment', 'diplomacy', 'network'].includes(this.mode);
      ctx.save(); ctx.globalAlpha = quiet ? 0.35 : 1;
      const hi = this.inkDetail(s, ox, oy, dpr);
      if (hi) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(hi.canvas, hi.dx, hi.dy); }
      else ctx.drawImage(this.ink, ox, oy, this.geo.w * s, this.geo.h * s);
      ctx.restore();
    }
    if (this.ribbon) ctx.drawImage(this.ribbon, ox, oy, this.geo.w * s, this.geo.h * s);
    if (this.overlay) ctx.drawImage(this.overlay, ox, oy, this.geo.w * s, this.geo.h * s);
    // province and realm borders as smooth inked lines, crisp at any zoom
    if (this.borders) {
      const political = this.mode === 'political' || this.mode === 'expansion';
      const kn = (id) => me.knowledge[id] > 0;
      const prov = [], realm = [];
      const fogEdge = [], coast = [];
      for (const e of this.borders.values()) {
        if (e.b < 0) { if (kn(e.a)) coast.push(e); continue; }
        if (kn(e.a) !== kn(e.b)) { fogEdge.push(e); continue; }
        if (e.b < 0 || !kn(e.a) || !kn(e.b)) continue;
        const oa = st.provinces[e.a].owner, ob = st.provinces[e.b].owner;
        (political && oa !== ob ? realm : prov).push(e);
      }
      ctx.save();
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const px = 1 / s;
      ctx.strokeStyle = 'rgba(28,28,22,.5)'; ctx.lineWidth = Math.max(0.8, s * 0.16) * px;
      for (const e of prov) ctx.stroke(borderPath(e));
      // the coast you know, as a smooth inked shoreline over the painted one
      ctx.strokeStyle = 'rgba(20,21,17,.7)'; ctx.lineWidth = Math.max(1, s * 0.26) * px;
      for (const e of coast) ctx.stroke(borderPath(e));
      ctx.strokeStyle = 'rgba(16,16,12,.6)'; ctx.lineWidth = Math.max(1, s * 0.22) * px;
      for (const e of fogEdge) ctx.stroke(borderPath(e));
      // the bounds of the sea zones you have charted, dotted on the water
      if (this.seaBorders && this.seaBorders.length) {
        ctx.save(); ctx.strokeStyle = 'rgba(184,196,184,.4)'; ctx.lineWidth = Math.max(0.8, s * 0.12) * px; ctx.setLineDash([Math.max(1.2, s * 0.35) * px, Math.max(2, s * 0.6) * px]);
        for (const e of this.seaBorders) if (seaCharted(st, me, e.a) && seaCharted(st, me, e.b)) ctx.stroke(borderPath(e));
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(22,22,16,.95)'; ctx.lineWidth = Math.max(1.6, s * 0.5) * px;
      for (const e of realm) ctx.stroke(borderPath(e));
      ctx.strokeStyle = 'rgba(240,228,192,.35)'; ctx.lineWidth = Math.max(0.5, s * 0.12) * px;
      for (const e of realm) ctx.stroke(borderPath(e));
      // the selected and hovered province, outlined along its borders and its coast
      for (const [id, col, wd] of [[this.hover, 'rgba(255,248,226,.75)', 1.4], [this.selected, 'rgba(240,215,140,.95)', 2.4]]) {
        if (id == null) continue;
        ctx.strokeStyle = col; ctx.lineWidth = wd * px;
        for (const e of this.borders.values()) if (e.a === id || e.b === id) ctx.stroke(borderPath(e));
      }
      ctx.restore();
    }
    { // a dark vignette at the edges of the view, as on an old inked sheet
      const cw = this.canvas.clientWidth || this.canvas.width, ch = this.canvas.clientHeight || this.canvas.height;
      const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.hypot(cw, ch) * 0.62);
      vg.addColorStop(0, 'rgba(14,14,10,0)'); vg.addColorStop(1, 'rgba(14,14,10,.55)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
    }
    const X = (x) => ox + x * s, Y = (y) => oy + y * s;
    const z = s / (this.minScale / 0.8); // 1 at the fitted view

    // selection / hover outline via province mask
    const selSea = this.selObj && this.selObj.kind === 'sea' ? this.selObj.id : null;
    this.drawOvergrown(ctx, X, Y, s);
    if (this.selected !== null || this.hover !== null || selSea !== null || this.hoverSea != null) this.drawHighlight(ctx, X, Y, s);

    // rivers, from their springs to the sea, where your realm knows the land
    if (this.relief) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // each river as continuous strokes (sandy bank, inked edges, grey-blue water, pale riffles),
      // widening toward the sea in a few steps; only the stretches your realm knows
      const layers = [['rgb(176,164,116)', (wd) => wd + Math.max(2.6, s * 1.2)], ['rgb(26,28,22)', (wd) => wd + Math.max(1.4, s * 0.45)], ['rgb(118,134,128)', (wd) => wd]];
      for (const rv of this.relief.rivers) {
        const pts = rv.pts, n = pts.length, runs = [];
        let run = null;
        for (let i = 1; i < n; i++) {
          const ok = me.knowledge[pts[i - 1].p] !== 0 && me.knowledge[pts[i].p] !== 0;
          if (ok) { if (!run) runs.push(run = [i - 1]); run.push(i); } else run = null;
        }
        const chunks = [];
        for (const r of runs) for (let k = 0; k < r.length - 1; k += 6) chunks.push(r.slice(k, Math.min(r.length, k + 7)));
        const width = (c) => Math.max(1.2, s * (0.6 + 1.3 * c[c.length >> 1] / n));
        for (const [col, wf] of layers) {
          ctx.strokeStyle = col;
          for (const c of chunks) {
            ctx.beginPath(); ctx.moveTo(X(pts[c[0]].x), Y(pts[c[0]].y));
            for (let k = 1; k < c.length; k++) ctx.lineTo(X(pts[c[k]].x), Y(pts[c[k]].y));
            ctx.lineWidth = wf(width(c)); ctx.stroke();
          }
        }
        for (const c of chunks) {
          const wd = width(c); if (wd <= 3) continue;
          ctx.beginPath(); ctx.moveTo(X(pts[c[0]].x), Y(pts[c[0]].y));
          for (let k = 1; k < c.length; k++) ctx.lineTo(X(pts[c[k]].x), Y(pts[c[k]].y));
          ctx.strokeStyle = 'rgba(214,222,206,.35)'; ctx.lineWidth = Math.max(0.6, wd * 0.12); ctx.setLineDash([wd * 0.8, wd * 1.6]); ctx.stroke(); ctx.setLineDash([]);
        }
      }
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
    // WGN-01: straits and sea lanes, the crossings over water between landmasses
    if (this.geo.lanes) {
      ctx.save(); ctx.lineCap = 'round';
      for (const ln of this.geo.lanes) {
        if (me.knowledge[ln.a] === 0 || me.knowledge[ln.b] === 0) continue;
        ctx.setLineDash(ln.kind === 'sea' ? [Math.max(3, s * 2.2), Math.max(3, s * 2.2)] : [Math.max(2, s * 1.1), Math.max(2, s * 0.9)]);
        ctx.beginPath(); ctx.moveTo(X(ln.x1), Y(ln.y1)); ctx.lineTo(X(ln.x2), Y(ln.y2));
        ctx.strokeStyle = 'rgba(12,18,24,.6)'; ctx.lineWidth = Math.max(1.5, s * 0.55); ctx.stroke();
        ctx.strokeStyle = ln.kind === 'sea' ? 'rgba(214,226,236,.75)' : 'rgba(236,214,150,.9)'; ctx.lineWidth = Math.max(1, s * 0.3); ctx.stroke();
      }
      ctx.restore();
    }

    // INF-01 roads: every built link between provinces your realm knows, wider and brighter with its level
    if (this.relief && st.links) {
      ctx.save();
      ctx.lineCap = 'round';
      const ROAD = [null, 'rgba(214,194,140,.85)', 'rgba(222,202,148,.92)', 'rgba(230,212,160,.95)', 'rgba(240,224,176,.97)'];
      const SPECIAL = { railway: 'rgba(60,56,64,.95)', leyroad: 'rgba(150,170,255,.95)', 'living road': 'rgba(120,200,110,.95)' };
      for (const key in st.links) {
        const l = st.links[key];
        if (!l.level && !l.build) continue;
        if (l.level < 3 && z < 0.85 && !l.build) continue;
        const [ia, ib] = key.split('-').map(Number);
        if (me.knowledge[ia] === 0 || me.knowledge[ib] === 0) continue;
        const p = st.provinces[ia], q = st.provinces[ib];
        const b = this.relief.border(ia, ib); if (!b) continue;
        const path = () => { ctx.beginPath(); ctx.moveTo(X(this.ax(p)), Y(this.ay(p))); ctx.quadraticCurveTo(X(b.x), Y(b.y), X(this.ax(q)), Y(this.ay(q))); };
        if (l.level) {
          const w = Math.max(1, s * (0.3 + 0.13 * l.level));
          ctx.setLineDash([]); ctx.strokeStyle = 'rgba(26,24,18,.85)'; ctx.lineWidth = w + Math.max(1.2, s * 0.4); path(); ctx.stroke();
          if (l.level === 1) ctx.setLineDash([Math.max(3, s * 1.4), Math.max(2, s * 0.8)]);
          ctx.strokeStyle = l.level === 5 ? (SPECIAL[l.kind] || ROAD[4]) : ROAD[l.level]; ctx.lineWidth = w; path(); ctx.stroke();
          if (l.level === 5 && l.kind === 'railway') { ctx.setLineDash([Math.max(1, s * 0.25), Math.max(2, s * 0.6)]); ctx.strokeStyle = 'rgba(210,200,180,.9)'; ctx.lineWidth = w * 1.8; path(); ctx.stroke(); }
        }
        if (l.build && (p.owner === me.id || q.owner === me.id)) {
          ctx.setLineDash([Math.max(1.5, s * 0.5), Math.max(2, s * 0.9)]); ctx.strokeStyle = 'rgba(255,236,170,.75)'; ctx.lineWidth = Math.max(1, s * 0.3); path(); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // the land in detail when zoomed in: pines and broadleaf trees, peaks, hills, reeds
    const ga = Math.max(0, Math.min(1, (z - 1.15) / 0.45));
    const gs = Math.max(2.4, Math.min(8, s * 2.3));
    if (ga > 0 && this.detail !== 'low' && this.biome && !this.ink) {
      const cw = this.canvas.clientWidth || this.canvas.width, ch = this.canvas.clientHeight || this.canvas.height;
      ctx.save();
      ctx.globalAlpha = ga;
      for (const g of this.glyphs) {
        const p = st.provinces[g.p];
        if (me.knowledge[p.id] === 0 || p.terrain === 'plains') continue;
        const x = X(g.x), y = Y(g.y);
        if (x < -40 || y < -40 || x > cw + 40 || y > ch + 40) continue;
        const b = this.biome[p.id];
        if (p.terrain === 'forest') {
          for (const [dx, dy, k] of [[-0.95, 0.35, 0.9], [0.9, 0.5, 1], [0, -0.45, 1.1], [1.9, -0.6, 0.8], [-1.8, -0.5, 0.85]]) {
            const tx = x + dx * gs * 1.5, ty = y + dy * gs * 1.5, r = gs * k;
            if (b === 'taiga') {
              ctx.fillStyle = 'rgba(10,22,18,.75)';
              ctx.beginPath(); ctx.moveTo(tx, ty - r * 1.6); ctx.lineTo(tx - r * 0.55, ty + r * 0.5); ctx.lineTo(tx + r * 0.55, ty + r * 0.5); ctx.closePath(); ctx.fill();
              ctx.fillStyle = 'rgba(60,90,70,.5)';
              ctx.beginPath(); ctx.moveTo(tx, ty - r * 1.6); ctx.lineTo(tx - r * 0.55, ty + r * 0.5); ctx.lineTo(tx - r * 0.1, ty + r * 0.5); ctx.closePath(); ctx.fill();
            } else {
              ctx.fillStyle = 'rgba(40,28,16,.7)'; ctx.fillRect(tx - r * 0.1, ty, r * 0.2, r * 0.6);
              ctx.fillStyle = 'rgba(22,36,16,.72)'; ctx.beginPath(); ctx.arc(tx, ty - r * 0.15, r * 0.62, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = 'rgba(110,140,70,.45)'; ctx.beginPath(); ctx.arc(tx - r * 0.2, ty - r * 0.35, r * 0.3, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (p.terrain === 'mountains') {
          const r = gs * 1.5;
          const dark = b === 'redrock' ? 'rgba(70,36,24,.8)' : 'rgba(34,32,30,.78)', lit = b === 'redrock' ? 'rgba(196,128,92,.75)' : 'rgba(176,170,160,.7)';
          ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r, y + r * 0.5); ctx.lineTo(x - r, y + r * 0.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = lit; ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x - r, y + r * 0.5); ctx.lineTo(x - r * 0.15, y + r * 0.5); ctx.closePath(); ctx.fill();
          if (b !== 'redrock') { ctx.fillStyle = 'rgba(240,242,244,.9)'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * (b === 'snowpeaks' ? 0.5 : 0.3), y - r * (b === 'snowpeaks' ? 0.4 : 0.75)); ctx.lineTo(x - r * (b === 'snowpeaks' ? 0.5 : 0.3), y - r * (b === 'snowpeaks' ? 0.4 : 0.75)); ctx.closePath(); ctx.fill(); }
          ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(x + r * 1.1, y - r * 0.5); ctx.lineTo(x + r * 1.8, y + r * 0.5); ctx.lineTo(x + r * 0.5, y + r * 0.5); ctx.closePath(); ctx.fill();
        } else if (p.terrain === 'hills') {
          ctx.strokeStyle = b === 'dryhills' ? 'rgba(80,56,32,.7)' : b === 'heath' ? 'rgba(70,44,64,.7)' : 'rgba(40,46,24,.7)';
          ctx.lineWidth = Math.max(1, gs * 0.35);
          for (const [dx, dy] of [[-0.8, 0.2], [0.8, -0.3]]) { ctx.beginPath(); ctx.arc(x + dx * gs * 1.5, y + dy * gs * 1.5 + gs, gs * 1.1, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
        } else if (p.terrain === 'marsh') {
          ctx.strokeStyle = b === 'bog' ? 'rgba(54,48,30,.75)' : 'rgba(40,62,36,.75)'; ctx.lineWidth = Math.max(1, gs * 0.22);
          for (const dx of [-1.2, 0, 1.2]) for (const a of [-0.35, 0, 0.35]) { ctx.beginPath(); ctx.moveTo(x + dx * gs, y + gs * 0.6); ctx.lineTo(x + dx * gs + a * gs, y - gs * 0.7); ctx.stroke(); }
        }
      }
      ctx.restore();
    }

    // the names of the seas you have charted
    for (const sea of st.seas || []) {
      if (!seaCharted(st, me, sea.id)) continue;
      const size = Math.max(10, Math.min(19, s * 6));
      ctx.save();
      ctx.font = `italic 500 ${size}px Spectral, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * 0.22)}px`;
      ctx.fillStyle = this.isSel('sea', sea.id) ? 'rgba(240,215,140,.9)' : 'rgba(168,196,200,.55)';
      ctx.fillText(sea.name, X(sea.lx), Y(sea.ly));
      ctx.restore();
    }

    // question marks over the unknown land you could explore next
    const ls = Math.max(10, Math.min(16, s * 5.6)); // label size
    for (const p of st.provinces) {
      if (me.knowledge[p.id] !== 0 || !p.neighbors.some(n => me.knowledge[n] > 0)) continue;
      ctx.font = `700 ${ls * 1.3}px "Saira Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = this.hover === p.id || this.selected === p.id ? 'rgba(240,215,140,.85)' : 'rgba(214,190,130,.38)';
      ctx.fillText('?', X(this.ax(p)), Y(this.ay(p)));
    }

    // realm names when zoomed out: one big name per realm, over the land you know
    const realmA = Math.max(0, Math.min(1, (1.45 - z) / 0.35));
    if (realmA > 0) {
      for (const c of st.civs) {
        const ps = st.provinces.filter(p => p.owner === c.id && me.knowledge[p.id] > 0);
        if (!ps.length) continue;
        const cx = ps.reduce((a, p) => a + p.lx, 0) / ps.length, cy = ps.reduce((a, p) => a + p.ly, 0) / ps.length;
        const size = Math.max(13, Math.min(30, s * (6 + Math.sqrt(ps.length) * 2.4)));
        ctx.save();
        ctx.font = `800 ${size}px "Saira Condensed", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * 0.18)}px`;
        ctx.globalAlpha = realmA * 0.9;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,9,7,.8)';
        const label = c.short.toUpperCase();
        ctx.strokeText(label, X(cx), Y(cy) - size * 1.6);
        ctx.fillStyle = lighten(c.color, 0.45);
        ctx.fillText(label, X(cx), Y(cy) - size * 1.6);
        ctx.restore();
      }
    }

    // the towns themselves: inked clusters of houses in their clearings, once you are close enough to see them
    if (z >= 1.15 && this.relief) this.drawHouses(ctx, X, Y, s, Math.min(1, (z - 1.15) / 0.35), now);
    // province names, settlements, markers (decluttered by zoom)
    for (const p of st.provinces) {
      const k = me.knowledge[p.id];
      if (k === 0) continue;
      const x = X(this.ax(p)); let y = Y(this.ay(p));
      const owner = p.owner !== null ? st.civs[p.owner] : null;
      const isCap = owner && owner.capital === p.id;
      const focus = this.selected === p.id || this.hover === p.id;
      if (p.settlement) {
        const hovS = this.hoverObj && this.hoverObj.kind === 'settlement' && this.hoverObj.id === p.id;
        if (hovS) { ctx.beginPath(); ctx.arc(x, y - ls * 0.9, ls * 1.25, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.18)'; ctx.fill(); }
        const cp = this.relief && this.relief.coastPt[p.id];
        if (cp && (p.seas || []).length && z >= 0.9) {
          // a harbour: a boat moored at the waterline below the town
          const bx = X(cp.x), by = Y(cp.y);
          ctx.strokeStyle = 'rgba(217,201,154,.7)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x, y - ls * 0.5); ctx.lineTo(bx, by); ctx.stroke();
          this.drawBoat(ctx, bx, by, ls * 0.75, owner ? owner.color : '#999');
        }
        const look = townLook(st, p), housed = z >= 1.5 && !!this.relief;
        if (!housed && look.walls) { ctx.beginPath(); ctx.arc(x, y - ls * 0.75, ls * (0.95 + p.settlement.tier * 0.12), 0, Math.PI * 2); ctx.strokeStyle = 'rgba(20,20,14,.85)'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = '#cdbf96'; ctx.lineWidth = 1.8; ctx.stroke(); }
        this.drawSettlement(ctx, x, y - ls * 0.9, p.settlement.tier, owner ? owner.color : '#999', s, isCap, housed);
        if (!housed) drawPlume(ctx, x, y - ls * 0.9, ls * 0.6, look, now);
        this.hits.push({ kind: 'settlement', id: p.id, x, y: y - ls * 0.9, w: ls * 2.4, h: ls * 2 });
      }
      // the realm's home garrison stands beside its capital
      if (isCap && owner === me && me.troops > 0) {
        const gx = x - ls * 2.3, gy = y - ls * 0.95;
        const selG = this.isSel('garrison', me.id), hovG = this.hoverObj && this.hoverObj.kind === 'garrison';
        if (selG || hovG) { ctx.beginPath(); ctx.arc(gx, gy, ls * 1.3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.2)'; ctx.fill(); }
        drawArms(ctx, gx, gy, ls * (selG || hovG ? 2.1 : 1.85), me.color, armsOf(me), { sel: selG });
        const n = me.troops, txt = n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);
        ctx.font = `700 ${ls * 0.62}px "Space Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(txt).width + ls * 0.5;
        const ty = gy - ls * 1.45;
        ctx.fillStyle = 'rgba(12,11,9,.85)'; ctx.fillRect(gx - tw / 2, ty - ls * 0.39, tw, ls * 0.78);
        ctx.fillStyle = '#f3ead2'; ctx.fillText(txt, gx, ty + 0.5);
        this.hits.push({ kind: 'garrison', id: me.id, x: gx, y: gy - ls * 0.3, w: ls * 2, h: ls * 2.8 });
      }
      // semantic zoom: the world view keeps capitals and what is in focus; the local view adds detail
      const world = z < 0.86;
      const showName = focus || (world ? isCap : (z >= 1.25 || p.settlement || (z >= 0.95 && owner)));
      if (showName) {
        // when the houses are drawn the name hangs below the town instead of over it
        const hd = p.settlement && z >= 1.5 && this.relief ? Math.max(0, (2.6 + p.settlement.tier * 1.3) * 0.62 * Math.max(s, 8) - ls * 0.2) : 0;
        const y0 = y; y += hd;
        const size = p.settlement ? ls : ls * 0.86;
        ctx.font = `${p.settlement ? 700 : 600} ${size}px "Saira Condensed", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0.5px';
        ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(12,11,9,.9)';
        ctx.strokeText(p.name.toUpperCase(), x, y + ls * 0.55);
        ctx.fillStyle = focus ? '#f6e7b8' : k === 2 ? (p.settlement ? '#f1e8d2' : '#ddd3bb') : 'rgba(232,225,208,.6)';
        ctx.fillText(p.name.toUpperCase(), x, y + ls * 0.55);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        // close in, a town shows its people, and for your own its food and stability
        if (p.settlement && (z >= 1.8 || (focus && z >= 1.2))) {
          const mine = owner === me, sh = mine && (me.foodNet?.short || []).some(q => q.prov === p.id);
          const n = p.pop.civilians, ppl = mine ? fmtK(n) : '~' + fmtK(Math.round(n / 100) * 100);
          const bits = [[ppl, '#e8dfc8']];
          if (mine) { bits.push([sh ? 'short' : 'fed', sh ? '#e0806e' : '#9cc68e']); bits.push(['⚖' + Math.round(p.stability), p.stability < 40 ? '#e0806e' : '#d8cfb4']); }
          ctx.font = `600 ${ls * 0.62}px "Space Mono", monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          const parts = bits.map(([t]) => ctx.measureText(t).width), gap = ls * 0.45;
          const tw = parts.reduce((a, b) => a + b, 0) + gap * (bits.length - 1);
          let tx = x - tw / 2; const ty = y + ls * 1.35;
          ctx.fillStyle = 'rgba(12,11,9,.72)'; ctx.fillRect(tx - ls * 0.25, ty - ls * 0.38, tw + ls * 0.5, ls * 0.76);
          bits.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText(t, tx, ty + 0.5); tx += parts[i] + gap; });
        }
        y = y0;
      }
      // what the survey found
      const marks = [];
      if (k === 2 && p.threat) marks.push(['⚔', '#7E2B22']);
      const wc = st.reckoning?.crisis;
      if (wc && wc.stage !== 'ended' && k >= 1 && wc.sources.some(x => x.prov === p.id)) marks.push(['✹', '#b0352a']);
      else if (wc && wc.stage !== 'ended' && k >= 1 && wc.taint.includes(p.id)) marks.push([wc.kind === 'reclaimed' ? '❦' : '⁂', wc.kind === 'reclaimed' ? '#4f7a33' : '#8a6a2f']);
      else if (k >= 1 && p.omen && (me.omens || {})[p.omen]) marks.push(['⌖', { deathless: '#6d5f8a', reclaimed: '#4f7a33', sundering: '#8a6a2f' }[p.omen]]);
      if (k >= 1 && p.corrupt >= 30) marks.push(['☣', '#7a3a9a']); // MPA-01: corrupted by a mastered art
      if (k === 2 && p.ruin) {
        const ss = p.site;
        marks.push([ss && ss.sanctum === 'sealed' ? '▣' : '◈', !ss ? '#4f5f7a' : ss.sanctum === 'sealed' ? '#3a3a3a' : ss.flooded ? '#2f5f78' : ss.sanctum === 'taken' ? '#6b5a3a' : '#4f6f9a']);
      }
      if (z >= 1.3 || focus) {
        if (k === 2 && p.deposits.copper && !p.settlement) marks.push(['Cu', '#8a5a36']);
        if (k === 2 && p.deposits.tin && !p.settlement) marks.push(['Sn', '#6f7880']);
        if (k === 2 && p.deposits.iron && !p.settlement) marks.push(['Fe', '#5a554b']);
        if (k === 2 && p.envActor) marks.push([p.envActor === 'grove' ? '♣' : '⚱', p.envActor === 'grove' ? '#3f7a33' : '#5e4f73']);
      }
      if (k === 1 && z >= 1.1) marks.push(['?', '#5a5442']);
      if (k === 2 && anomaliesLeft(me, p)) marks.push(['✧', '#6a4f8e']);
      const anc = anchorAt(st, p.id);
      if (anc && (anc.amb.civ === me.id || anc.amb.known.includes(me.id))) marks.push([anc.amb.kind === 'mortality' ? '☠' : '⌬', st.civs[anc.amb.civ].color]);
      if (st.crisis && st.crisis.src === p.id && st.crisis.provs.includes(p.id) && k >= 1) marks.push(['❦', '#2f5a2a']);
      // ASP-4: a free people lives here
      if (k >= 1 && p.minor != null) { const mn = (st.minors || []).find(x => x.id === p.minor); if (mn) marks.push([MINOR_KINDS[mn.kind].icon, mn.patron != null ? st.civs[mn.patron].color : '#6b5a3a']); }
      // ASP-3: a wonder or doom weapon standing here, or being raised where we know of it
      if (k >= 1) {
        for (const [id, w] of Object.entries(st.wonders || {})) if (w.prov === p.id) marks.push([GREAT_WORKS[id].kind === 'doom' ? '✸' : '♜', GREAT_WORKS[id].kind === 'doom' ? '#8e2a1e' : '#a07a22']);
        for (const pr of st.works || []) if (pr.prov === p.id && (pr.civ === me.id || pr.known.includes(me.id))) marks.push([GREAT_WORKS[pr.id].kind === 'doom' ? '✸' : '♜', '#6b6453']);
      }
      if (world && !focus) for (let i = marks.length - 1; i >= 0; i--) if (!['⚔', '✹', '❦', '☠', '⌬', '♜', '✸', ...MINOR_GLYPHS].includes(marks[i][0])) marks.splice(i, 1);
      const detailY = p.settlement && (z >= 1.8 || (focus && z >= 1.2)) && showName ? ls * 0.75 : 0;
      let mx = x - (marks.length - 1) * ls * 0.7;
      for (const [t, col] of marks) {
        const clickable = t === '⚔' || t === '◈' || t === '▣';
        const hovB = clickable && this.hoverObj && this.hoverObj.kind === 'site' && this.hoverObj.id === p.id;
        this.badge(ctx, mx, y + ls * 1.75 + detailY, t, col, ls * (hovB ? 1.1 : 0.92));
        if (clickable) this.hits.push({ kind: 'site', id: p.id, x: mx, y: y + ls * 1.75 + detailY, w: ls * 1.4, h: ls * 1.4 });
        mx += ls * 1.4;
      }
      // charter progress ring
      for (const c of st.civs) for (const ch of c.charters) {
        if (ch.prov !== p.id) continue;
        const frac = 1 - ch.daysLeft / ch.total;
        ctx.beginPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.5)';
        ctx.arc(x, y - ls * 0.9, ls * 0.9, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.strokeStyle = c.color;
        ctx.arc(x, y - ls * 0.9, ls * 0.9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
      }
    }

    // surveyors (own always; others when in known land): to the right of the settlement mark
    const counts = {};
    for (const ex of st.explorers) {
      if (ex.civ !== me.id && me.knowledge[ex.prov] === 0) continue;
      const p = st.provinces[ex.prov];
      const n = (counts[ex.prov] = (counts[ex.prov] || 0) + 1);
      let x = X(this.ax(p)) + ls * (1.7 + (n - 1) * 1.4), y = Y(this.ay(p)) - ls * 0.9;
      if (ex.task && ex.path.length) {
        const next = st.provinces[ex.path[0]];
        const t = Math.max(0, Math.min(1, 1 - Math.max(1, ex.daysLeft) / 25)) * 0.5;
        x += (X(this.ax(next)) - X(this.ax(p))) * t; y += (Y(this.ay(next)) - Y(this.ay(p))) * t;
        if (ex.civ === me.id) {
          ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = this.isSel('explorer', ex.id) ? 'rgba(240,215,140,.9)' : 'rgba(232,225,208,.5)';
          ctx.beginPath(); ctx.moveTo(x, y);
          for (const id of ex.path) ctx.lineTo(X(this.ax(st.provinces[id])), Y(this.ay(st.provinces[id])));
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      const selx = this.isSel('explorer', ex.id), hov = this.hoverObj && this.hoverObj.kind === 'explorer' && this.hoverObj.id === ex.id;
      this.drawShield(ctx, x, y, ls * (selx || hov ? 1.1 : 0.95), st.civs[ex.civ].color, ex.task?.surveying ? '?' : '✦', selx, armsOf(st.civs[ex.civ]));
      if (ex.civ === me.id) this.hits.push({ kind: 'explorer', id: ex.id, x, y, w: ls * 1.7, h: ls * 2 });
    }
    // companies on expeditions: own always, others when the site is known
    for (const e of st.expeditions || []) {
      if (e.phase === 'done') continue;
      if (e.civ !== me.id && me.knowledge[e.site] !== 2) continue;
      const home = st.provinces[st.civs[e.civ].capital], site = st.provinces[e.site];
      let t = 1;
      if (e.phase === 'out') t = 1 - e.daysLeft / Math.max(1, e.travelDays);
      else if (e.phase === 'home') t = e.daysLeft / Math.max(1, e.travelDays);
      const x = X(this.ax(home)) + (X(this.ax(site)) - X(this.ax(home))) * t + (e.phase === 'site' ? -ls * 1.7 : 0);
      const y = Y(this.ay(home)) + (Y(this.ay(site)) - Y(this.ay(home))) * t - ls * 0.9;
      if (e.civ === me.id && e.phase !== 'site') {
        ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(214,178,94,.55)';
        ctx.beginPath(); ctx.moveTo(X(this.ax(home)), Y(this.ay(home))); ctx.lineTo(X(this.ax(site)), Y(this.ay(site))); ctx.stroke(); ctx.setLineDash([]);
      }
      const need = e.civ === me.id && e.decision;
      if (need) { // pulse: orders wanted
        const r = ls * (1.2 + 0.25 * Math.sin(now / 220));
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(240,215,140,.75)'; ctx.lineWidth = 2; ctx.stroke();
      }
      const selc = e.company != null && this.isSel('company', e.company);
      this.drawShield(ctx, x, y, ls * (selc ? 1.1 : 0.95), st.civs[e.civ].color, need ? '!' : '⚑', selc, armsOf(st.civs[e.civ]));
      if (e.civ === me.id && e.company != null) this.hits.push({ kind: 'company', id: e.company, x, y, w: ls * 1.7, h: ls * 2 });
    }
    // troops marching against threats
    for (const op of st.operations) {
      if (op.type !== 'clear' || op.civ !== me.id) continue;
      const p = st.provinces[op.prov];
      this.drawShield(ctx, X(this.ax(p)) - ls * 1.8, Y(this.ay(p)) - ls * 0.9, ls, me.color, '⚑');
    }
    drawLiving(this, ctx, X, Y, s, z, ls, now); // ASP-9: caravans, travellers, magic, wonders
    this.drawReach(ctx, X, Y, ls);
    this.drawArmies(ctx, X, Y, ls);
    this.drawFleets(ctx, X, Y, ls, now);
    if (this.mode === 'network') this.drawNetwork(ctx, X, Y, ls, now);
    this.drawPreview(ctx, X, Y, ls, now);
    for (const op of st.operations) {
      if (op.type !== 'settle' || me.knowledge[op.prov] === 0) continue;
      const p = st.provinces[op.prov];
      this.badge(ctx, X(this.ax(p)), Y(this.ay(p)) - ls * 0.9, '⌂', st.civs[op.civ].color, ls);
    }
  }

  // Review: with an army selected, where it can go and how long it takes. Each known province within
  // reach shows its marching days; a province with an enemy to fight (an army, or a town to besiege)
  // shows crossed swords in red; a neighbouring province it may not enter shows a muted cross.
  // Computed once per day and selection.
  drawReach(ctx, X, Y, ls) {
    const st = this.state, me = st.civs[st.playerCiv];
    const a = this.selArmy != null ? st.armies.find(x => x.id === this.selArmy && x.civ === me.id) : null;
    if (!a || this.selFleet != null) { this._reach = null; return; }
    const key = `${a.id}|${a.prov}|${st.day}|${a.path.length}`;
    if (!this._reach || this._reach.key !== key) {
      const dist = armyReach(st, me, a), chips = [];
      const foe = (pid) => st.armies.some(x => x.prov === pid && x.men + x.dead > 0 && atWar(st, x.civ, me.id));
      for (const p of st.provinces) {
        if (p.id === a.prov || !(me.knowledge[p.id] > 0)) continue;
        const d = dist[p.id];
        if (d === Infinity) { if (st.provinces[a.prov].neighbors.includes(p.id)) chips.push({ p, kind: 'blocked' }); continue; }
        const hostile = foe(p.id) || (p.settlement && controller(p) != null && atWar(st, controller(p), me.id));
        if (hostile ? d <= 90 : d <= 30) chips.push({ p, kind: hostile ? 'attack' : 'march', days: Math.max(1, Math.ceil(d)) });
      }
      this._reach = { key, chips };
    }
    ctx.save();
    ctx.font = `700 ${ls * 0.72}px "Space Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const c of this._reach.chips) {
      const x = X(this.ax(c.p)), y = Y(this.ay(c.p)) + ls * 1.9;
      const text = c.kind === 'blocked' ? '✕' : c.kind === 'attack' ? `⚔ ${c.days}d` : `${c.days}d`;
      const w = Math.max(ls * 1.6, ctx.measureText(text).width + ls * 0.8), h = ls * 1.15;
      ctx.fillStyle = c.kind === 'attack' ? 'rgba(150,40,28,.92)' : c.kind === 'blocked' ? 'rgba(20,18,14,.7)' : 'rgba(20,18,14,.78)';
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.lineWidth = 1; ctx.strokeStyle = c.kind === 'attack' ? '#f0b49a' : c.kind === 'blocked' ? 'rgba(232,225,208,.35)' : 'rgba(240,215,140,.8)';
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = c.kind === 'blocked' ? 'rgba(232,225,208,.55)' : c.kind === 'attack' ? '#fff' : '#f0d78c';
      ctx.fillText(text, x, y + 0.5);
    }
    ctx.restore();
  }
  // UX-01: what a right-click here would do: the route it would take (gold when it can be done,
  // red when it cannot), the destination ringed, and the box being dragged to select armies.
  drawPreview(ctx, X, Y, ls, now) {
    const st = this.state, pv = this.preview;
    if (pv && (pv.path || pv.seaPath || pv.at != null)) {
      const col = pv.ok ? 'rgba(240,215,140,.95)' : 'rgba(214,90,70,.9)';
      const pts = pv.path ? pv.path.map(id => [X(this.ax(st.provinces[id])), Y(this.ay(st.provinces[id]))])
        : pv.seaPath ? pv.seaPath.map(z => [X(st.seas[z].lx), Y(st.seas[z].ly)]) : [];
      if (pts.length > 1) {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(15,12,8,.55)'; ctx.lineWidth = 5; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
        ctx.setLineDash([8, 6]); ctx.lineDashOffset = -((now / 60) % 14);
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
        ctx.restore();
        for (const id of pv.danger || []) { const p = st.provinces[id]; if (!p) continue; ctx.beginPath(); ctx.arc(X(this.ax(p)), Y(this.ay(p)), ls * 0.9, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(214,90,70,.8)'; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      const end = pts.length ? pts[pts.length - 1] : pv.at != null ? [X(this.ax(st.provinces[pv.at])), Y(this.ay(st.provinces[pv.at]))] : null;
      if (end) { ctx.beginPath(); ctx.arc(end[0], end[1], ls * 1.1, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke(); }
    }
    // the order was given: a ring closes on its destination
    const pg = this.ping;
    if (pg && now - pg.at < 900 && st.provinces[pg.prov]) {
      const t = (now - pg.at) / 900, p = st.provinces[pg.prov];
      ctx.beginPath(); ctx.arc(X(this.ax(p)), Y(this.ay(p)), ls * (2.6 - 1.6 * t), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(240,215,140,${(1 - t).toFixed(2)})`; ctx.lineWidth = 2.5; ctx.stroke();
    } else if (pg) this.ping = null;
    const b = this.box;
    if (b) {
      const r = this.canvas.getBoundingClientRect();
      const x0 = Math.min(b.x0, b.x1) - r.left, y0 = Math.min(b.y0, b.y1) - r.top;
      ctx.fillStyle = 'rgba(240,215,140,.08)'; ctx.fillRect(x0, y0, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      ctx.strokeStyle = 'rgba(240,215,140,.8)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.strokeRect(x0, y0, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); ctx.setLineDash([]);
    }
  }
  // UX-01: the living networks of the realm, one layer at a time, from the simulation's own records:
  // supply (food carried between granaries, and the roads), migration (people on the road),
  // water (what each town gets of what it needs), military (supply capacity of the links, armies
  // and their reach), trade (contracts and whether their routes are open), wellbeing (towns).
  drawNetwork(ctx, X, Y, ls, now) {
    const st = this.state, me = st.civs[st.playerCiv], P = st.provinces, L = this.layer || 'supply';
    const at = (p) => [X(this.ax(p)), Y(this.ay(p))];
    const known = (pid) => me.knowledge[pid] > 0;
    const arrow = (a, b, w, col, t = null) => {
      const [x0, y0] = at(a), [x1, y1] = at(b), mx = (x0 + x1) / 2 - (y1 - y0) * 0.12, my = (y0 + y1) / 2 + (x1 - x0) * 0.12;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.strokeStyle = 'rgba(10,8,6,.55)'; ctx.lineWidth = w + 2.5; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
      const head = Math.atan2(y1 - my, x1 - mx), hs = 4 + w;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - hs * Math.cos(head - 0.45), y1 - hs * Math.sin(head - 0.45)); ctx.lineTo(x1 - hs * Math.cos(head + 0.45), y1 - hs * Math.sin(head + 0.45)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      // a small marker travels the route (restrained: one per route, slow)
      const u = t ?? ((now / 2600 + (a.id * 0.37 + b.id * 0.11)) % 1);
      const qx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, qy = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1;
      ctx.beginPath(); ctx.arc(qx, qy, 1.6 + w * 0.35, 0, Math.PI * 2); ctx.fillStyle = '#f4ead0'; ctx.fill();
    };
    const ring = (p, col, r = ls * 0.95, w = 3) => { const [x, y] = at(p); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(10,8,6,.6)'; ctx.lineWidth = w + 2; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
    const tag = (p, text, col) => { const [x, y] = at(p); ctx.font = `700 ${Math.round(ls * 0.72)}px "Space Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const tw = ctx.measureText(text).width + 6; ctx.fillStyle = 'rgba(14,12,9,.85)'; ctx.fillRect(x - tw / 2, y + ls * 1.15, tw, ls * 0.95); ctx.fillStyle = col; ctx.fillText(text, x, y + ls * 1.62); };
    const links = () => {
      for (const p of P) for (const n of p.neighbors) {
        if (n < p.id || !known(p.id) || !known(n)) continue;
        const lv = linkLevel(st, p.id, n); if (!lv) continue;
        const [x0, y0] = at(p), [x1, y1] = at(P[n]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        ctx.strokeStyle = ['', 'rgba(170,150,110,.55)', 'rgba(200,175,120,.7)', 'rgba(225,195,130,.8)', 'rgba(240,210,140,.9)', 'rgba(250,225,160,1)'][lv]; ctx.lineWidth = 1 + lv * 0.9; ctx.stroke();
      }
    };
    ctx.save(); ctx.lineCap = 'round';
    if (L === 'supply') {
      links();
      const flows = me._foodFlows || [];
      const max = Math.max(1, ...flows.map(f => f[2]));
      for (const [a, b, q] of flows) if (P[a] && P[b] && a !== b) arrow(P[a], P[b], 1.2 + 4 * Math.sqrt(q / max), 'rgba(214,186,96,.95)');
      for (const sh of me.foodNet?.short || []) { ring(P[sh.prov], sh.got < sh.need ? '#d0503c' : '#d6a23c'); tag(P[sh.prov], sh.got < sh.need ? 'hungry' : `${sh.months.toFixed(1)} mo`, '#f0b8a8'); }
    } else if (L === 'migration') {
      const js = (st.journeys || []).filter(j => (j.civ === me.id || P[j.to]?.owner === me.id) && known(j.from) && known(j.to));
      const max = Math.max(1, ...js.map(j => j.people));
      for (const j of js) { const t = Math.max(0, Math.min(1, (st.day - j.depart) / Math.max(1, j.arrive - j.depart))); arrow(P[j.from], P[j.to], 1 + 4 * Math.sqrt(j.people / max), j.kind === 'refugee' ? 'rgba(214,92,70,.9)' : 'rgba(110,160,210,.9)', t); }
      for (const [pid, r] of Object.entries(me.migration?.byProv || {})) if (r.fled > 0) tag(P[pid], `−${r.fled} fled`, '#f0b8a8');
    } else if (L === 'water') {
      for (const p of P) {
        if (p.owner !== me.id || !p.settlement || !p.water || p.water.fH == null) continue;
        const f = Math.min(p.water.fH, p.water.fI ?? 1);
        ring(p, f >= 0.999 ? '#5aa0c8' : f >= 0.7 ? '#d6a23c' : '#d0503c', ls * 0.95, 3.5);
        tag(p, `${Math.round(100 * p.water.fH)}%${p.water.I ? ` · fields ${Math.round(100 * p.water.fI)}%` : ''}`, f >= 0.999 ? '#bcdcef' : '#f0c8a0');
      }
    } else if (L === 'military') {
      links();
      for (const a of st.armies) {
        if (a.civ !== me.id && (!known(a.prov) || a.veil > st.day)) continue;
        const hostile = atWar(st, a.civ, me.id), mine = a.civ === me.id;
        if (!hostile && !mine) continue;
        const p = P[a.prov];
        for (const n of p.neighbors) { if (!known(n)) continue; const [x0, y0] = at(p), [x1, y1] = at(P[n]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * 0.55, y0 + (y1 - y0) * 0.55); ctx.strokeStyle = hostile ? 'rgba(214,80,60,.55)' : 'rgba(120,170,220,.45)'; ctx.lineWidth = 3; ctx.stroke(); }
        ring(p, hostile ? '#d0503c' : '#7aaee0', ls * 1.3, 2.5);
      }
    } else if (L === 'trade') {
      for (const t of st.treaties.filter(x => x.kind === 'trade' && (x.a === me.id || x.b === me.id))) {
        const seller = st.civs[t.a], buyer = st.civs[t.b];
        if (!seller || !buyer) continue;
        const open = !st.wars.some(w => !w.ended && [w.att, w.def].some(sd => sd.includes(t.a) && sd.includes(t.b)));
        arrow(P[seller.capital], P[buyer.capital], 2.5, open ? 'rgba(214,186,96,.95)' : 'rgba(214,92,70,.9)');
        const [x0, y0] = at(P[seller.capital]), [x1, y1] = at(P[buyer.capital]);
        ctx.font = `600 ${Math.round(ls * 0.75)}px var(--body, serif)`; ctx.textAlign = 'center'; ctx.fillStyle = '#f0e2b8'; ctx.fillText(`${t.good || 'goods'}${t.qty ? ' ' + t.qty : ''}`, (x0 + x1) / 2, (y0 + y1) / 2 - 6);
      }
    } else if (L === 'wellbeing') {
      for (const p of P) {
        if (p.owner !== me.id || !p.settlement || !p.pop) continue;
        const h = p.happiness ?? 50, crowded = p.pop.civilians > housingCap(p);
        ring(p, h >= 60 ? '#78be6e' : h >= 40 ? '#d6a23c' : '#d0503c', ls * (0.8 + 0.12 * p.settlement.tier), 3.5);
        tag(p, `☺ ${Math.round(h)} · ⚖ ${Math.round(p.stability)}${crowded ? ' · crowded' : ''}`, h >= 60 ? '#cfe8c8' : '#f0c8a0');
      }
    }
    ctx.restore();
  }
  // Markers of a kind inside a screen rectangle (client coordinates): for box selection
  hitsIn(kind, x0, y0, x1, y1) {
    const r = this.canvas.getBoundingClientRect();
    const lx = Math.min(x0, x1) - r.left, hx = Math.max(x0, x1) - r.left, ly = Math.min(y0, y1) - r.top, hy = Math.max(y0, y1) - r.top;
    return (this.hits || []).filter(h => h.kind === kind && h.x >= lx && h.x <= hx && h.y >= ly && h.y <= hy).map(h => h.id);
  }

  // Armies (own always; others where your realm knows the land), battles and sieges.
  // Banners stand above the settlement mark so they never cover a province's name.
  drawArmies(ctx, X, Y, ls) {
    const st = this.state, me = st.civs[st.playerCiv];
    for (const p of st.provinces) {
      if (p.siege && me.knowledge[p.id] > 0) {
        const x = X(this.ax(p)), y = Y(this.ay(p)) - ls * 0.9;
        const frac = Math.min(1, p.siege.progress / p.siege.need);
        ctx.beginPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.arc(x, y, ls * 1.15, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.strokeStyle = st.civs[p.siege.civ].color; ctx.setLineDash([3, 2]);
        ctx.arc(x, y, ls * 1.15, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    const per = {};
    for (const a of st.armies) if (a.civ === me.id || (me.knowledge[a.prov] > 0 && !(a.veil > st.day))) (per[a.prov] ||= []).push(a); // ASP-2: a veiled army is unseen
    for (const [pid, list] of Object.entries(per)) {
      const p = st.provinces[pid];
      list.forEach((a, i) => {
        const span = ls * 2.6;
        let x = X(this.ax(p)) + (i - (list.length - 1) / 2) * span, y = Y(this.ay(p)) - ls * 2.6;
        let afloat = false;
        if (a.path.length) {
          const next = st.provinces[a.path[0]];
          afloat = isSeaLeg(st, a.prov, a.path[0]);
          // at sea the fleet is shown along its whole crossing; on land halfway to the next province
          const t = afloat ? Math.max(0.08, Math.min(0.92, 1 - a.daysLeft / Math.max(1, stepDays(st, a, a.path[0])))) : Math.max(0, Math.min(0.5, 1 - a.daysLeft / 25));
          x += (X(this.ax(next)) - X(this.ax(p))) * t; y += (Y(this.ay(next)) - Y(this.ay(p))) * t;
          if (a.civ === me.id) {
            ctx.setLineDash([6, 4]); ctx.lineWidth = a.id === this.selArmy ? 2.5 : 1.5;
            ctx.strokeStyle = a.id === this.selArmy ? 'rgba(240,215,140,.9)' : 'rgba(232,225,208,.45)';
            ctx.beginPath(); ctx.moveTo(x, y);
            for (const id of a.path) ctx.lineTo(X(this.ax(st.provinces[id])), Y(this.ay(st.provinces[id])) - ls * 2.6);
            ctx.stroke(); ctx.setLineDash([]);
          }
        }
        // UX-01: queued orders follow the march, fainter, ending in a numbered waypoint
        if (a.civ === me.id && a.queue && a.queue.length) {
          const end = a.path.length ? st.provinces[a.path[a.path.length - 1]] : p;
          let qx = X(this.ax(end)), qy = Y(this.ay(end)) - ls * 2.6;
          ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(240,215,140,.55)';
          a.queue.forEach((q, k) => {
            const t = st.provinces[q.to], tx = X(this.ax(t)), ty = Y(this.ay(t)) - ls * 2.6;
            ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(tx, ty); ctx.stroke();
            this.badge(ctx, tx, ty + ls * 1.4, String(k + 1), q.task === 'clear' ? '#8a3a2a' : '#5a5040', ls * 0.8);
            qx = tx; qy = ty;
          });
          ctx.setLineDash([]);
        }
        const hov = this.hoverObj && this.hoverObj.kind === 'army' && this.hoverObj.id === a.id;
        if (afloat) this.drawBoat(ctx, x, y + ls * 1.05, ls * 1.5, st.civs[a.civ].color);
        const box = this.drawBanner(ctx, x, y, ls * (hov ? 1.08 : 1), st.civs[a.civ].color, a.men + a.dead, a.id === this.selArmy || (this.selArmy != null && !!this.selArmies?.has(a.id)) || this.isSel('army', a.id), a.dead > a.men, a.guns > 0, a.civ !== me.id && atWar(st, a.civ, me.id), a.civ === me.id, bannerMark(a)?.glyph);
        if (a.title && (a.civ === me.id || hov) && this.view.scale / (this.minScale / 0.8) >= 1.3) { ctx.font = `italic 600 ${Math.round(ls * 0.62)}px Spectral, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,11,9,.85)'; ctx.strokeText(a.title, x, y + box.h / 2 + 2); ctx.fillStyle = '#f0e2b8'; ctx.fillText(a.title, x, y + box.h / 2 + 2); }
        this.hits.push({ kind: 'army', id: a.id, x, y, w: Math.max(box.w + 8, 34), h: Math.max(box.h + 6, 24) });
        // UX-01: a standing order shows on the banner; for the selected army, the area it answers for
        if (a.civ === me.id && a.stance) {
          this.badge(ctx, x + box.w / 2 + ls * 0.5, y - ls * 0.6, STANCES[a.stance.kind].icon, '#3d5a7a', ls * 0.85);
          if (a.id === this.selArmy && a.stance.prov != null && (a.stance.kind === 'defend' || a.stance.kind === 'patrol')) {
            ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(122,174,224,.7)'; ctx.lineWidth = 1.5;
            for (const pid of region(st, me, a.stance.prov)) { const q = st.provinces[pid]; ctx.beginPath(); ctx.arc(X(this.ax(q)), Y(this.ay(q)), ls * 1.4, 0, Math.PI * 2); ctx.stroke(); }
            ctx.restore();
          }
        }
      });
    }
    for (const b of st.battles) {
      if (me.knowledge[b.prov] === 0) continue;
      const p = st.provinces[b.prov];
      this.badge(ctx, X(this.ax(p)), Y(this.ay(p)) - ls * 4, '⚔', '#a0302a', ls * 1.2);
    }
  }

  // Fleets: own always, others on seas you have charted. Sea battles and blockaded ports.
  drawFleets(ctx, X, Y, ls, now) {
    const st = this.state, me = st.civs[st.playerCiv];
    if (!st.fleets) return;
    for (const p of st.provinces) {
      if (!p.settlement || me.knowledge[p.id] === 0 || !blockaded(st, p)) continue;
      const x = X(this.ax(p)), y = Y(this.ay(p)) - ls * 0.9;
      ctx.beginPath(); ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,70,50,.9)';
      ctx.arc(x, y, ls * 1.35, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    const seen = (f) => f.civ === me.id || seaCharted(st, me, f.sea);
    const bySea = {};
    for (const f of st.fleets) if (seen(f)) (bySea[fleetReady(st, f) ? 's' + f.sea : 'p' + f.home] ||= []).push(f);
    for (const list of Object.values(bySea)) list.forEach((f, i) => {
      const c = st.civs[f.civ];
      let x, y;
      if (!fleetReady(st, f)) {
        const cp = this.relief && this.relief.coastPt[f.home] || st.provinces[f.home];
        x = X(cp.x ?? cp.lx) + (i + 1) * ls * 1.6; y = Y(cp.y ?? cp.ly) + ls * 0.4;
      } else {
        const sea = st.seas[f.sea];
        x = X(sea.lx) + (i - (list.length - 1) / 2) * ls * 3.2; y = Y(sea.ly) + ls * 1.7;
        if (f.path.length && !inSeaBattle(st, f)) {
          const nx = st.seas[f.path[0]];
          const t = Math.max(0, Math.min(1, 1 - f.daysLeft / Math.max(1, seaHopDays(st, f.sea, f.path[0]))));
          x += (X(nx.lx) - X(sea.lx)) * t; y += (Y(nx.ly) - Y(sea.ly)) * t;
          if (f.civ === me.id) {
            ctx.setLineDash([5, 5]); ctx.lineWidth = this.selFleet === f.id ? 2.2 : 1.4;
            ctx.strokeStyle = this.selFleet === f.id ? 'rgba(240,215,140,.9)' : 'rgba(190,220,230,.5)';
            ctx.beginPath(); ctx.moveTo(x, y);
            for (const z of f.path) ctx.lineTo(X(st.seas[z].lx), Y(st.seas[z].ly) + ls * 1.7);
            ctx.stroke(); ctx.setLineDash([]);
          }
        }
      }
      const sel = this.selFleet === f.id || this.isSel('fleet', f.id);
      const hov = this.hoverObj && this.hoverObj.kind === 'fleet' && this.hoverObj.id === f.id;
      if (sel || hov) { ctx.beginPath(); ctx.arc(x, y - ls * 0.2, ls * 1.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.18)'; ctx.fill(); if (sel) { ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(240,215,140,.9)'; ctx.stroke(); } }
      ctx.save(); if (!fleetReady(st, f)) ctx.globalAlpha = 0.6;
      this.drawBoat(ctx, x - ls * 0.35, y, ls * 1.7, c.color);
      // ship count
      const txt = String(f.ships) + (fleetReady(st, f) ? '' : ' ⚒');
      ctx.font = `700 ${ls * 0.68}px "Space Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width + ls * 0.45;
      ctx.fillStyle = c.color; ctx.fillRect(x + ls * 0.55, y - ls * 0.95, tw, ls * 0.85);
      ctx.lineWidth = 1; ctx.strokeStyle = '#e8dcb5'; ctx.strokeRect(x + ls * 0.55, y - ls * 0.95, tw, ls * 0.85);
      ctx.fillStyle = '#f3ead2'; ctx.fillText(txt, x + ls * 0.55 + tw / 2, y - ls * 0.52);
      ctx.restore();
      this.hits.push({ kind: 'fleet', id: f.id, x: x + ls * 0.3, y: y - ls * 0.4, w: ls * 3, h: ls * 2.2 });
    });
    for (const b of st.seaBattles || []) {
      if (!seaCharted(st, me, b.sea)) continue;
      const sea = st.seas[b.sea];
      const r = 1 + 0.08 * Math.sin(now / 200);
      this.badge(ctx, X(sea.lx), Y(sea.ly) - ls * 1.4, '⚔', '#a0302a', ls * 1.2 * r);
    }
  }

  drawBanner(ctx, x, y, size, color, n, sel, dead, guns, hostile = false, own = false, mark = null) {
    const text = n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n);
    ctx.save();
    ctx.font = `700 ${size * 0.8}px "Space Mono", monospace`;
    const w = Math.max(size * 2.6, ctx.measureText(text).width + size * 1.7), h = size * 1.35;
    ctx.translate(x, y);
    // an inked pennant: cream cloth with a swallow-tail, a band in the realm's colour, an ink outline
    const band = size * 0.55, tail = size * 0.4;
    const cloth = () => { ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2 + tail, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(w / 2 + tail, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); };
    ctx.save(); ctx.translate(1.5, 1.5); cloth(); ctx.fillStyle = 'rgba(10,9,7,.55)'; ctx.fill(); ctx.restore();
    cloth(); ctx.fillStyle = dead ? '#b8b3a0' : '#e8dbb2'; ctx.fill();
    ctx.save(); cloth(); ctx.clip(); ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, band, h);
    ctx.strokeStyle = 'rgba(28,28,22,.18)'; ctx.lineWidth = 1; for (let k = -w; k < w + h; k += 4) { ctx.beginPath(); ctx.moveTo(-w / 2 + band + k, h / 2); ctx.lineTo(-w / 2 + band + k + h, -h / 2); ctx.stroke(); }
    ctx.restore();
    if (mark) { ctx.save(); ctx.font = `700 ${size * 0.5}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,248,226,.95)'; ctx.fillText(mark, -w / 2 + band / 2, 0.5); ctx.restore(); } // ASP-9
    cloth(); ctx.lineJoin = 'round'; ctx.lineWidth = sel ? 2.6 : 1.3; ctx.strokeStyle = sel ? '#f0d78c' : '#1c1c16'; ctx.stroke();
    if (sel) { cloth(); ctx.lineWidth = 1; ctx.strokeStyle = '#1c1c16'; ctx.stroke(); }
    // the pole
    ctx.fillStyle = '#1c1c16'; ctx.fillRect(-w / 2 - 2.2, -h / 2 - size * 0.45, 2.2, h + size * 0.9);
    ctx.beginPath(); ctx.arc(-w / 2 - 1.1, -h / 2 - size * 0.5, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1c16'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((dead ? '☠' : '') + text, band / 2 + (guns ? -size * 0.15 : 0), 0.5);
    if (guns) { ctx.fillStyle = '#1b1914'; ctx.beginPath(); ctx.arc(w / 2 - size * 0.3, 0, size * 0.2, 0, Math.PI * 2); ctx.fill(); }
    // Review: an enemy at war wears a red frame and crossed swords; your own armies a small pennant
    if (hostile) {
      ctx.lineWidth = 2; ctx.strokeStyle = '#c23a2e'; ctx.strokeRect(-w / 2 - 2.5, -h / 2 - 2.5, w + 5 + tail, h + 5);
      ctx.fillStyle = '#9a2a20'; ctx.beginPath(); ctx.arc(w / 2 + 1, -h / 2 - 1, size * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.font = `700 ${size * 0.6}px sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText('⚔', w / 2 + 1, -h / 2 - 0.5);
    } else if (own) {
      ctx.fillStyle = '#f0d78c'; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 - size * 0.4); ctx.lineTo(-w / 2 + size * 0.6, -h / 2 - size * 0.2); ctx.lineTo(-w / 2, -h / 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return { w, h };
  }

  // The Weeping Forest: a dark, hatched green over the overgrown land the realm knows.
  drawOvergrown(ctx, X, Y, s) {
    const st = this.state, me = st.civs[st.playerCiv], c = st.crisis;
    const provs = c ? c.provs.filter(id => me.knowledge[id] >= 1) : [];
    if (!provs.length) return;
    const key = provs.join(',');
    if (this._ogKey !== key || !this._og) {
      const { w, h, cells } = this.geo;
      const set = new Set(provs);
      const cv = this._og || (this._og = document.createElement('canvas'));
      cv.width = w; cv.height = h;
      const oc = cv.getContext('2d'); const img = oc.createImageData(w, h);
      for (let i = 0; i < cells.length; i++) {
        const p = cells[i];
        if (p < 0 || !set.has(p)) continue;
        const x = i % w, y = (i / w) | 0, o = i * 4;
        const edge = cells[i - 1] !== p || cells[i + 1] !== p || cells[i - w] !== p || cells[i + w] !== p;
        const hatch = ((x + y) % 7) < 2;
        img.data[o] = 22; img.data[o + 1] = edge ? 70 : 52; img.data[o + 2] = 30;
        img.data[o + 3] = edge ? 150 : hatch ? 120 : 62;
      }
      oc.putImageData(img, 0, 0);
      this._ogKey = key;
    }
    ctx.drawImage(this._og, X(0), Y(0), this.geo.w * s, this.geo.h * s);
  }

  drawHighlight(ctx, X, Y, s) {
    const selSea = this.selObj && this.selObj.kind === 'sea' ? this.selObj.id : null;
    const key = `${this.selected}|${this.hover}|${selSea}|${this.hoverSea}`;
    const sc = this.geo.seaCells;
    if (this._hlKey !== key || !this._hl) {
      const { w, h, cells } = this.geo;
      const c = this._hl || (this._hl = document.createElement('canvas'));
      c.width = w; c.height = h;
      const hc = c.getContext('2d'); const img = hc.createImageData(w, h);
      for (let i = 0; i < cells.length; i++) {
        const p = cells[i];
        const o = i * 4;
        if (p < 0) {
          const z = sc ? sc[i] : -1;
          if (z < 0 || (z !== selSea && z !== this.hoverSea)) continue;
          const edge = sc[i - 1] !== z || sc[i + 1] !== z || sc[i - w] !== z || sc[i + w] !== z;
          const on = z === selSea;
          img.data[o] = on ? 240 : 220; img.data[o + 1] = on ? 215 : 236; img.data[o + 2] = on ? 140 : 240; img.data[o + 3] = edge ? (on ? 200 : 90) : (on ? 34 : 18);
          continue;
        }
        if (p === this.selected) {
          const edge = cells[i - 1] !== p || cells[i + 1] !== p || cells[i - w] !== p || cells[i + w] !== p;
          img.data[o] = 240; img.data[o + 1] = 215; img.data[o + 2] = 140; img.data[o + 3] = edge ? 40 : 26;
        } else if (p === this.hover) {
          const edge = cells[i - 1] !== p || cells[i + 1] !== p || cells[i - w] !== p || cells[i + w] !== p;
          img.data[o] = 255; img.data[o + 1] = 250; img.data[o + 2] = 230; img.data[o + 3] = edge ? 26 : 18;
        }
      }
      hc.putImageData(img, 0, 0);
      this._hlKey = key;
    }
    ctx.drawImage(this._hl, X(0), Y(0), this.geo.w * s, this.geo.h * s);
  }

  // Houses for every known town, laid out once per town and size: a deterministic scatter in its clearing,
  // larger towns denser and with a hall at the middle. Drawn as small inked gables, as on the old maps.
  drawHouses(ctx, X, Y, s, alpha, now = 0) {
    const st = this.state, me = st.civs[st.playerCiv];
    const cache = this._houses || (this._houses = new Map());
    const cw = this.canvas.clientWidth || this.canvas.width, ch = this.canvas.clientHeight || this.canvas.height;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    for (const p of st.provinces) {
      if (!p.settlement || me.knowledge[p.id] === 0) continue;
      const t = this.relief.townPt[p.id]; if (!t) continue;
      const cx = X(t.x), cy = Y(t.y), K = Math.max(s, 8); // never smaller than a legible house
      if (cx < -60 || cy < -60 || cx > cw + 60 || cy > ch + 60) continue;
      const tier = p.settlement.tier, key = `${p.id}:${tier}`;
      let hs = cache.get(p.id);
      if (!hs || hs.key !== key) {
        let a = (p.id * 2654435761) >>> 0;
        const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let q = a; q = Math.imul(q ^ (q >>> 15), q | 1); q ^= q + Math.imul(q ^ (q >>> 7), q | 61); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
        const r = 2.6 + tier * 1.3, n = 4 + tier * 5, list = [];
        for (let k = 0, tries = 0; k < n && tries < n * 12; tries++) {
          const ang = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * 0.82;
          const hx = t.x + Math.cos(ang) * d, hy = t.y + Math.sin(ang) * d * 0.8;
          const sz = 0.55 + rnd() * 0.3 + (d < r * 0.35 ? 0.15 : 0);
          if (list.some(o => Math.abs(o.x - hx) < (o.s + sz) * 1.05 && Math.abs(o.y - hy) < (o.s + sz) * 0.75)) continue;
          list.push({ x: hx, y: hy, s: sz, w: 0.9 + rnd() * 0.6, hall: false }); k++;
        }
        if (tier >= 2) list.push({ x: t.x, y: t.y - 0.3, s: 0.95 + tier * 0.12, w: 1.3, hall: true });
        list.sort((u, v) => u.y - v.y);
        hs = { key, list }; cache.set(p.id, hs);
      }
      const owner = p.owner !== null ? st.civs[p.owner] : null;
      const roof = owner ? owner.color : '#6a6150';
      const look = townLook(st, p), plain = roofOf(look); // ASP-9: what the town has become
      if (look.walls) drawTownWalls(ctx, cx, cy, K, tier, owner?.capital === p.id);
      for (const hh of hs.list) {
        const x = cx + (hh.x - t.x) * K, y = cy + (hh.y - t.y) * K, u = hh.s * K * 1.3, w = u * hh.w;
        // walls, then a gabled roof; the hall gets a tower
        ctx.fillStyle = '#e2d4a6'; ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = Math.max(0.7, u * 0.14);
        ctx.beginPath(); ctx.rect(x - w / 2, y - u * 0.55, w, u * 0.55); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - w / 2 - u * 0.12, y - u * 0.5); ctx.lineTo(x - w / 2 + u * 0.25, y - u * 1.05); ctx.lineTo(x + w / 2 - u * 0.25, y - u * 1.05); ctx.lineTo(x + w / 2 + u * 0.12, y - u * 0.5); ctx.closePath();
        ctx.fillStyle = hh.hall ? roof : plain; ctx.fill(); ctx.stroke();
        if (hh.hall) {
          ctx.fillStyle = '#e2d4a6'; ctx.beginPath(); ctx.rect(x - u * 0.22, y - u * 1.75, u * 0.44, u * 0.75); ctx.fill(); ctx.stroke();
          ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - u * 0.3, y - u * 1.72); ctx.lineTo(x, y - u * 2.15); ctx.lineTo(x + u * 0.3, y - u * 1.72); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (u > 4) { ctx.fillStyle = '#1c1c16'; ctx.fillRect(x - u * 0.08, y - u * 0.32, u * 0.16, u * 0.32); }
      }
      drawTownExtras(ctx, cx, cy, K, tier, look, now);
    }
    ctx.restore();
  }

  // the town marker: a small inked keep, cream walls, a flag in the owner's colour
  drawSettlement(ctx, x, y, tier, color, s, capital = false, housesShown = false) {
    const r = 3 + tier * 1.6 + Math.min(4, s);
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    if (housesShown) {
      // the houses are the town now: only its flag stands over them
      ctx.translate(0, r * 0.9);
      ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(0, -r * 2.1); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -r * 2.1); ctx.lineTo(r * 1.05, -r * 1.82); ctx.lineTo(0, -r * 1.5); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1.1; ctx.stroke();
      if (capital) { ctx.fillStyle = '#e8c76a'; ctx.beginPath(); ctx.arc(0, -r * 2.2, r * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
      return;
    }
    // the flag on its pole
    ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, -r * 1.7); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -r * 1.7); ctx.lineTo(r * 0.85, -r * 1.48); ctx.lineTo(0, -r * 1.22); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#e2d4a6'; ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 1.5;
    // a small keep: towers increase with tier
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.7); ctx.lineTo(-r, -r * 0.2);
    const towers = Math.min(4, tier + 1);
    const wseg = (2 * r) / (towers * 2 - 1);
    for (let i = 0; i < towers * 2 - 1; i++) {
      const xx = -r + i * wseg;
      const top = i % 2 === 0 ? -r * 0.75 : -r * 0.2;
      ctx.lineTo(xx, top); ctx.lineTo(xx + wseg, top);
    }
    ctx.lineTo(r, -r * 0.2); ctx.lineTo(r, r * 0.7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // stonework hatching and a dark gate
    ctx.strokeStyle = 'rgba(28,28,22,.45)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-r, r * 0.25); ctx.lineTo(r, r * 0.25); ctx.stroke();
    ctx.fillStyle = '#1c1c16'; ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.7); ctx.lineTo(-r * 0.25, r * 0.2); ctx.arc(0, r * 0.2, r * 0.25, Math.PI, 0); ctx.lineTo(r * 0.25, r * 0.7); ctx.closePath(); ctx.fill();
    if (capital) {
      ctx.fillStyle = '#e8c76a'; ctx.strokeStyle = '#1b1914'; ctx.lineWidth = 1;
      const cy = -r * 0.75 - r * 1.35, cw = r * 0.5;
      ctx.translate(-r * 0.75, 0);
      ctx.beginPath();
      ctx.moveTo(-cw, cy + r * 0.35); ctx.lineTo(-cw, cy); ctx.lineTo(-cw / 2, cy + r * 0.18); ctx.lineTo(0, cy - r * 0.12);
      ctx.lineTo(cw / 2, cy + r * 0.18); ctx.lineTo(cw, cy); ctx.lineTo(cw, cy + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawBoat(ctx, x, y, size, color) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#2a2219'; ctx.strokeStyle = '#d9c99a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-size * 0.7, 0); ctx.lineTo(size * 0.7, 0); ctx.lineTo(size * 0.45, size * 0.32); ctx.lineTo(-size * 0.45, size * 0.32); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -size * 0.75); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(size * 0.06, -size * 0.7); ctx.lineTo(size * 0.48, -size * 0.12); ctx.lineTo(size * 0.06, -size * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawShield(ctx, x, y, size, color, glyph, sel = false, arms = null) {
    if (arms) {
      if (sel) { ctx.beginPath(); ctx.arc(x, y, size * 1.35, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.22)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(240,215,140,.9)'; ctx.stroke(); }
      drawArms(ctx, x, y, size * 2, color, { ...arms, division: 'plain' }, { glyph, sel });
      return;
    }
    ctx.save(); ctx.translate(x, y);
    if (sel) { ctx.beginPath(); ctx.arc(0, 0, size * 1.35, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.22)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(240,215,140,.9)'; ctx.stroke(); }
    const w = size * 0.8, h = size;
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.8); ctx.lineTo(w, -h * 0.8); ctx.lineTo(w, h * 0.1);
    ctx.quadraticCurveTo(w * 0.8, h * 0.8, 0, h); ctx.quadraticCurveTo(-w * 0.8, h * 0.8, -w, h * 0.1); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#e8dcb5'; ctx.stroke();
    ctx.fillStyle = '#f3ead2'; ctx.font = `700 ${size * 0.9}px "Space Mono", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, 0, 0);
    ctx.restore();
  }

  badge(ctx, x, y, text, color, size) {
    ctx.save();
    ctx.font = `700 ${size * 0.75}px "Space Mono", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.beginPath(); ctx.arc(x, y, size * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#1c1c16'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, size * 0.62 - 1.6, 0, Math.PI * 2); ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(232,219,178,.55)'; ctx.stroke();
    ctx.fillStyle = '#f3ead2'; ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  seaTooltip(sid) {
    const st = this.state, me = st.civs[st.playerCiv], sea = st.seas[sid];
    if (!seaCharted(st, me, sid)) return 'Uncharted waters · survey a coast to chart them';
    const sb = seaBattleAt(st, sid);
    const ships = (st.fleets || []).filter(f => f.sea === sid && fleetReady(st, f));
    return `${sea.name} · ${sea.coasts.filter(c => me.knowledge[c] > 0).length} known coasts${ships.length ? ' · ' + ships.map(f => `${st.civs[f.civ].short} ${f.ships} ships`).join(', ') : ''}${sb ? ' · sea battle raging' : ''} · click for details`;
  }

  tooltip(pid) {
    const st = this.state, me = st.civs[st.playerCiv], p = st.provinces[pid];
    const k = me.knowledge[pid];
    if (k === 0) return p.neighbors.some(n => me.knowledge[n] > 0) ? `Unknown land · ${rc} to send surveyors` : 'Unknown land';
    const owner = p.owner !== null ? st.civs[p.owner].short : 'Unclaimed';
    let t = `${p.name} · ${owner} · ${this.biome ? BIOMES[this.biome[pid]].label : p.terrain}${k === 1 ? ' · not surveyed' : ''}`;
    if (this.mode === 'economy') {
      const L = this.ecoLayer || 'population', e = ecoValue(st, me, p, L);
      t += ' · ' + (!e ? 'no reading' : L === 'resources' ? Object.keys(DEP_COLOR).filter(x => p.deposits[x]).join(', ').replace('deepIron', 'deep iron')
        : L === 'population' ? `${Math.round(e.n).toLocaleString('en')} people` : L === 'development' ? `${e.n} buildings` : L === 'food' ? `${Math.round(e.n * 100)}% fed`
        : L === 'stability' ? `stability ${Math.round(e.n)}` : e.n >= 0 ? `${Math.round(e.n)} idle` : `${Math.round(-e.n)} workers short`);
    }
    if (k === 2 && anomaliesLeft(me, p)) t += ' · ✧ hides more: survey again';
    if (k === 2 && p.threat) t += ` · ${THREATS[p.threat.kind].label} (~${roundStrength(p.threat.strength)}${p.threat.kind !== 'haunting' ? ', growing' : ''})`;
    if (st.crisis && st.crisis.provs.includes(pid)) t += st.crisis.src === pid ? ' · heart of the Weeping Forest' : ' · overgrown by the Weeping Forest';
    const anc = anchorAt(st, pid);
    if (anc && (anc.amb.civ === me.id || anc.amb.known.includes(me.id))) t += ` · ${st.civs[anc.amb.civ].short} ${anc.amb.kind === 'mortality' ? 'Black Sanctum' : 'Restoration anchor'}${anc.anchor.done ? '' : ' (building)'}`;
    const ln = (st.ambitions || []).find(a => a.kind === 'mortality' && a.reach && a.reach.includes(pid) && a.known.includes(me.id));
    if (ln) t += ` · under the Long Night`;
    for (const [id, w] of Object.entries(st.wonders || {})) if (w.prov === pid) t += ` · ${GREAT_WORKS[id].label} (${st.civs[w.civ].short})`; // ASP-3
    t += minorTip(st, me, pid); // ASP-4
    for (const pr of st.works || []) if (pr.prov === pid && (pr.civ === me.id || pr.known.includes(me.id))) t += ` · ${st.civs[pr.civ].short} raising ${GREAT_WORKS[pr.id].label} (stage ${pr.stage + 1}/3)`;
    if (p.occupier != null) t += ` · occupied by ${st.civs[p.occupier].short}`;
    if (p.siege) t += ` · besieged by ${st.civs[p.siege.civ].short} (${Math.round(p.siege.progress / p.siege.need * 100)}%)`;
    if (battleAt(st, pid)) t += ' · battle raging';
    const here = st.armies.filter(a => a.prov === pid && (a.civ === me.id || (k > 0 && !(a.veil > st.day))));
    if (here.length) t += ' · ' + here.map(a => `${st.civs[a.civ].short} ${a.men + a.dead}${a.guns ? ` +${a.guns} guns` : ''}`).join(', ');
    const mine = here.find(a => a.civ === me.id);
    if (mine) { const at = attritionHere(st, mine); if (at.rate > 0) t += ` · attrition −${(at.rate * 100).toFixed(1)}%/month`; }
    if (k === 2 && p.env) t += ' · ' + INFLUENCE_ORDER.filter(x => p.env[x]).map(x => `${INFLUENCES[x].label} ${Math.round(p.env[x])} (${STAGES[(p.envStage || {})[x] || 0].name.toLowerCase()})`).join(', ');
    return t;
  }
}
