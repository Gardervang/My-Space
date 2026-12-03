import { rc, RC } from './input.js';
// Map renderer: a muted political atlas (ch. 26). The province raster is painted once
// per change into an offscreen canvas; icons, labels and counters are drawn crisply on top.

import { THREATS, INFLUENCES, INFLUENCE_ORDER, STAGES } from '../sim/data.js';
import { whyNotClaim, roundStrength } from '../sim/sim.js';
import { atWar, hasTreaty, armyPower, battleAt, truceUntil } from '../sim/war.js';
import { drawArms, armsOf } from './heraldry.js';

const TERRAIN_TONE = {
  plains: [96, 92, 66], forest: [62, 76, 54], hills: [104, 88, 66], mountains: [112, 106, 96], marsh: [70, 78, 68],
};
const SEA = [17, 24, 29];
const FOG = [24, 23, 20];

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function lighten(hex, t) { const c = mix(hexRgb(hex), [245, 236, 214], t); return `rgb(${c.map(Math.round).join(',')})`; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

export class MapView {
  constructor(canvas, geo, state) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.geo = geo; this.state = state;
    this.base = document.createElement('canvas');
    this.base.width = geo.w; this.base.height = geo.h;
    this.mode = 'political';
    this.selected = null; this.hover = null;
    this.view = { scale: 1, ox: 0, oy: 0 };
    this.dirtyBase = true;
    this.glyphs = this.computeGlyphs();
    this.noise = new Float32Array(geo.w * geo.h);
    let s = 1234567;
    for (let i = 0; i < this.noise.length; i++) { s = (s * 1103515245 + 12345) >>> 0; this.noise[i] = (s >>> 16) / 65536; }
  }

  setState(state, geo) { this.state = state; if (geo) { this.geo = geo; this.glyphs = this.computeGlyphs(); } this.dirtyBase = true; }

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
    if (o.kind === 'company') { const k = st.companies.find(x => x.id === o.id); return k ? `${k.name} · expedition` : ''; }
    if (o.kind === 'garrison') { const c = st.civs[o.id]; return `Garrison of ${st.provinces[c.capital].name} · ${c.troops} soldiers at home · click for orders`; }
    if (o.kind === 'settlement') { const p = st.provinces[o.id]; return `${p.name} · click to see the settlement`; }
    if (o.kind === 'site') { const p = st.provinces[o.id]; return `${p.name} · ${p.threat ? THREATS[p.threat.kind].label : ''}${p.threat && p.ruin ? ' · ' : ''}${p.ruin ? 'ancient ruin' : ''} · click for details`; }
    return '';
  }
  isSel(kind, id) { return this.selObj && this.selObj.kind === kind && this.selObj.id === id; }

  paintBase() {
    const { w, h, cells, border } = this.geo;
    const st = this.state;
    const me = st.civs[st.playerCiv];
    const ctx = this.base.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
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
      if (owner) c = mix(c, hexRgb(owner.color), p.settlement ? 0.62 : 0.32);
      if (k === 1) c = mix(c, FOG, 0.3);
      return { c, frontier: p.owner !== null && !p.settlement, owner, occ: p.occupier != null ? hexRgb(st.civs[p.occupier].color) : null };
    });
    const known = (pid) => me.knowledge[pid] > 0;
    const explorable = st.provinces.map(p => me.knowledge[p.id] === 0 && p.neighbors.some(n => known(n)));
    const ownerOf = (pid) => st.provinces[pid].owner;
    const N1 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const N2 = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]];
    const political = this.mode === 'political' || this.mode === 'expansion';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, o = i * 4;
      const p = cells[i];
      let c;
      const n = this.noise[i];
      if (p < 0) {
        // sea, slightly lighter near the coast
        let near = false;
        for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && cells[yy * w + xx] >= 0) { near = true; break; }
        }
        c = near ? [28, 38, 44] : SEA;
        c = [c[0] + n * 5, c[1] + n * 6, c[2] + n * 7];
      } else if (!known(p)) {
        // the unknown: dark, hatched; land you could explore next is a little lighter
        c = explorable[p] ? [40, 38, 32] : FOG;
        if (((x - y + 4000) % 9) === 0) c = mix(c, [70, 64, 50], explorable[p] ? 0.45 : 0.25);
        c = [c[0] + (n - 0.5) * 6, c[1] + (n - 0.5) * 6, c[2] + (n - 0.5) * 5];
        if (border[i]) c = mix(c, [10, 10, 8], 0.35);
      } else {
        const pc = provColor[p];
        c = pc.c;
        if (pc.frontier && ((x + y) % 7 < 2)) c = mix(c, hexRgb(pc.owner.color), 0.55);
        if (pc.c2 && ((x + y) % 10 < 4)) c = pc.c2;
        if (pc.occ && ((x - y + 1000) % 8 < 3)) c = mix(c, pc.occ, 0.85);
        c = [c[0] + (n - 0.5) * 10, c[1] + (n - 0.5) * 10, c[2] + (n - 0.5) * 8];
        // realm borders: a bright line in the realm's colour with a soft inner band
        const own = ownerOf(p);
        let d1 = false, d2 = false, fogNear = false;
        for (const [dx, dy] of N1) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = cells[yy * w + xx]; if (q < 0) continue;
          if (!known(q)) fogNear = true;
          if (q !== p && ownerOf(q) !== own) d1 = true;
        }
        if (!d1) for (const [dx, dy] of N2) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = cells[yy * w + xx]; if (q < 0) continue;
          if (!known(q)) fogNear = true;
          if (q !== p && ownerOf(q) !== own) d2 = true;
        }
        if (own !== null && political && (d1 || d2)) {
          const oc = hexRgb(st.civs[own].color);
          c = d1 ? mix(oc, [250, 240, 215], 0.28) : mix(c, oc, 0.55);
        } else if (border[i]) {
          c = d1 ? mix(c, [225, 210, 170], 0.35) : mix(c, [10, 10, 8], 0.42);
        }
        if (fogNear) c = mix(c, FOG, 0.4);
      }
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this.dirtyBase = false;
  }

  draw(now = 0) {
    if (this.dirtyBase) this.paintBase();
    const ctx = this.ctx, dpr = this.dpr || 1;
    const { scale: s, ox, oy } = this.view;
    const st = this.state, me = st.civs[st.playerCiv];
    this.hits = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0f1417';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, ox, oy, this.geo.w * s, this.geo.h * s);
    const X = (x) => ox + x * s, Y = (y) => oy + y * s;
    const z = s / (this.minScale / 0.8); // 1 at the fitted view

    // selection / hover outline via province mask
    if (this.selected !== null || this.hover !== null) this.drawHighlight(ctx, X, Y, s);

    // terrain glyphs (fade out when zoomed far out)
    ctx.lineWidth = 1;
    const gs = Math.max(2.2, Math.min(5, s * 2.2));
    const ga = Math.max(0, Math.min(1, (z - 0.7) / 0.6));
    if (ga > 0) for (const g of this.glyphs) {
      const p = st.provinces[g.p];
      if (me.knowledge[p.id] === 0) continue;
      const x = X(g.x), y = Y(g.y);
      ctx.strokeStyle = `rgba(20,18,14,${0.5 * ga})`; ctx.fillStyle = `rgba(20,18,14,${0.32 * ga})`;
      ctx.beginPath();
      switch (p.terrain) {
        case 'mountains': ctx.moveTo(x - gs * 1.3, y + gs); ctx.lineTo(x, y - gs * 1.2); ctx.lineTo(x + gs * 1.3, y + gs); ctx.stroke(); break;
        case 'hills': ctx.arc(x, y + gs * 0.6, gs, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); break;
        case 'forest': ctx.moveTo(x, y - gs); ctx.lineTo(x - gs * 0.8, y + gs * 0.5); ctx.lineTo(x + gs * 0.8, y + gs * 0.5); ctx.closePath(); ctx.fill(); break;
        case 'marsh': ctx.moveTo(x - gs, y); ctx.lineTo(x + gs, y); ctx.moveTo(x - gs * 0.6, y + gs * 0.6); ctx.lineTo(x + gs * 0.6, y + gs * 0.6); ctx.stroke(); break;
        default: if (p.river && (g.x + g.y) % 3 === 0) { ctx.strokeStyle = `rgba(90,130,150,${0.6 * ga})`; ctx.moveTo(x - gs, y); ctx.quadraticCurveTo(x - gs / 2, y - gs / 2, x, y); ctx.quadraticCurveTo(x + gs / 2, y + gs / 2, x + gs, y); ctx.stroke(); }
      }
    }

    // question marks over the unknown land you could explore next
    const ls = Math.max(10, Math.min(16, s * 5.6)); // label size
    for (const p of st.provinces) {
      if (me.knowledge[p.id] !== 0 || !p.neighbors.some(n => me.knowledge[n] > 0)) continue;
      ctx.font = `700 ${ls * 1.3}px "Saira Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = this.hover === p.id || this.selected === p.id ? 'rgba(240,215,140,.85)' : 'rgba(214,190,130,.38)';
      ctx.fillText('?', X(p.lx), Y(p.ly));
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

    // province names, settlements, markers (decluttered by zoom)
    for (const p of st.provinces) {
      const k = me.knowledge[p.id];
      if (k === 0) continue;
      const x = X(p.lx), y = Y(p.ly);
      const owner = p.owner !== null ? st.civs[p.owner] : null;
      const isCap = owner && owner.capital === p.id;
      const focus = this.selected === p.id || this.hover === p.id;
      if (p.settlement) {
        const hovS = this.hoverObj && this.hoverObj.kind === 'settlement' && this.hoverObj.id === p.id;
        if (hovS) { ctx.beginPath(); ctx.arc(x, y - ls * 0.9, ls * 1.25, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,215,140,.18)'; ctx.fill(); }
        this.drawSettlement(ctx, x, y - ls * 0.9, p.settlement.tier, owner ? owner.color : '#999', s, isCap);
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
      const showName = focus || z >= 1.25 || p.settlement || (z >= 0.95 && owner);
      if (showName) {
        const size = p.settlement ? ls : ls * 0.86;
        ctx.font = `${p.settlement ? 700 : 600} ${size}px "Saira Condensed", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0.5px';
        ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(12,11,9,.9)';
        ctx.strokeText(p.name.toUpperCase(), x, y + ls * 0.55);
        ctx.fillStyle = focus ? '#f6e7b8' : k === 2 ? (p.settlement ? '#f1e8d2' : '#ddd3bb') : 'rgba(232,225,208,.6)';
        ctx.fillText(p.name.toUpperCase(), x, y + ls * 0.55);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      }
      // what the survey found
      const marks = [];
      if (k === 2 && p.threat) marks.push(['⚔', '#7E2B22']);
      if (k === 2 && p.ruin) {
        const ss = p.site;
        marks.push([ss && ss.sanctum === 'sealed' ? '▣' : '◈', !ss ? '#4f5f7a' : ss.sanctum === 'sealed' ? '#3a3a3a' : ss.flooded ? '#2f5f78' : ss.sanctum === 'taken' ? '#6b5a3a' : '#4f6f9a']);
      }
      if (z >= 1.3 || focus) {
        if (k === 2 && p.deposits.iron && !p.settlement) marks.push(['Fe', '#5a554b']);
        if (k === 2 && p.envActor) marks.push([p.envActor === 'grove' ? '♣' : '⚱', p.envActor === 'grove' ? '#3f7a33' : '#5e4f73']);
      }
      if (k === 1 && z >= 1.1) marks.push(['?', '#5a5442']);
      let mx = x - (marks.length - 1) * ls * 0.7;
      for (const [t, col] of marks) {
        const clickable = t === '⚔' || t === '◈' || t === '▣';
        const hovB = clickable && this.hoverObj && this.hoverObj.kind === 'site' && this.hoverObj.id === p.id;
        this.badge(ctx, mx, y + ls * 1.75, t, col, ls * (hovB ? 1.1 : 0.92));
        if (clickable) this.hits.push({ kind: 'site', id: p.id, x: mx, y: y + ls * 1.75, w: ls * 1.4, h: ls * 1.4 });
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
      let x = X(p.lx) + ls * (1.7 + (n - 1) * 1.4), y = Y(p.ly) - ls * 0.9;
      if (ex.task && ex.path.length) {
        const next = st.provinces[ex.path[0]];
        const t = Math.max(0, Math.min(1, 1 - Math.max(1, ex.daysLeft) / 25)) * 0.5;
        x += (X(next.lx) - X(p.lx)) * t; y += (Y(next.ly) - Y(p.ly)) * t;
        if (ex.civ === me.id) {
          ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = this.isSel('explorer', ex.id) ? 'rgba(240,215,140,.9)' : 'rgba(232,225,208,.5)';
          ctx.beginPath(); ctx.moveTo(x, y);
          for (const id of ex.path) ctx.lineTo(X(st.provinces[id].lx), Y(st.provinces[id].ly));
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
      const x = X(home.lx) + (X(site.lx) - X(home.lx)) * t + (e.phase === 'site' ? -ls * 1.7 : 0);
      const y = Y(home.ly) + (Y(site.ly) - Y(home.ly)) * t - ls * 0.9;
      if (e.civ === me.id && e.phase !== 'site') {
        ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(214,178,94,.55)';
        ctx.beginPath(); ctx.moveTo(X(home.lx), Y(home.ly)); ctx.lineTo(X(site.lx), Y(site.ly)); ctx.stroke(); ctx.setLineDash([]);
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
      this.drawShield(ctx, X(p.lx) - ls * 1.8, Y(p.ly) - ls * 0.9, ls, me.color, '⚑');
    }
    this.drawArmies(ctx, X, Y, ls);
    for (const op of st.operations) {
      if (op.type !== 'settle' || me.knowledge[op.prov] === 0) continue;
      const p = st.provinces[op.prov];
      this.badge(ctx, X(p.lx), Y(p.ly) - ls * 0.9, '⌂', st.civs[op.civ].color, ls);
    }
  }

  // Armies (own always; others where your realm knows the land), battles and sieges.
  // Banners stand above the settlement mark so they never cover a province's name.
  drawArmies(ctx, X, Y, ls) {
    const st = this.state, me = st.civs[st.playerCiv];
    for (const p of st.provinces) {
      if (p.siege && me.knowledge[p.id] > 0) {
        const x = X(p.lx), y = Y(p.ly) - ls * 0.9;
        const frac = Math.min(1, p.siege.progress / p.siege.need);
        ctx.beginPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.arc(x, y, ls * 1.15, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.strokeStyle = st.civs[p.siege.civ].color; ctx.setLineDash([3, 2]);
        ctx.arc(x, y, ls * 1.15, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    const per = {};
    for (const a of st.armies) if (a.civ === me.id || me.knowledge[a.prov] > 0) (per[a.prov] ||= []).push(a);
    for (const [pid, list] of Object.entries(per)) {
      const p = st.provinces[pid];
      list.forEach((a, i) => {
        const span = ls * 2.6;
        let x = X(p.lx) + (i - (list.length - 1) / 2) * span, y = Y(p.ly) - ls * 2.6;
        if (a.path.length) {
          const next = st.provinces[a.path[0]];
          const t = Math.max(0, Math.min(0.5, 1 - a.daysLeft / 25));
          x += (X(next.lx) - X(p.lx)) * t; y += (Y(next.ly) - Y(p.ly)) * t;
          if (a.civ === me.id) {
            ctx.setLineDash([6, 4]); ctx.lineWidth = a.id === this.selArmy ? 2.5 : 1.5;
            ctx.strokeStyle = a.id === this.selArmy ? 'rgba(240,215,140,.9)' : 'rgba(232,225,208,.45)';
            ctx.beginPath(); ctx.moveTo(x, y);
            for (const id of a.path) ctx.lineTo(X(st.provinces[id].lx), Y(st.provinces[id].ly) - ls * 2.6);
            ctx.stroke(); ctx.setLineDash([]);
          }
        }
        const hov = this.hoverObj && this.hoverObj.kind === 'army' && this.hoverObj.id === a.id;
        const box = this.drawBanner(ctx, x, y, ls * (hov ? 1.08 : 1), st.civs[a.civ].color, a.men + a.dead, a.id === this.selArmy || this.isSel('army', a.id), a.dead > a.men, a.guns > 0);
        this.hits.push({ kind: 'army', id: a.id, x, y, w: Math.max(box.w + 8, 34), h: Math.max(box.h + 6, 24) });
      });
    }
    for (const b of st.battles) {
      if (me.knowledge[b.prov] === 0) continue;
      const p = st.provinces[b.prov];
      this.badge(ctx, X(p.lx), Y(p.ly) - ls * 4, '⚔', '#a0302a', ls * 1.2);
    }
  }

  drawBanner(ctx, x, y, size, color, n, sel, dead, guns) {
    const text = n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n);
    ctx.save();
    ctx.font = `700 ${size * 0.8}px "Space Mono", monospace`;
    const w = Math.max(size * 2.2, ctx.measureText(text).width + size * 1.2), h = size * 1.35;
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(10,9,7,.7)'; ctx.fillRect(-w / 2 + 1.5, -h / 2 + 1.5, w, h);
    ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.lineWidth = sel ? 2.5 : 1.2; ctx.strokeStyle = sel ? '#f0d78c' : '#e8dcb5'; ctx.strokeRect(-w / 2, -h / 2, w, h);
    // pole
    ctx.fillStyle = '#e8dcb5'; ctx.fillRect(-w / 2 - 2, -h / 2 - size * 0.4, 2, h + size * 0.8);
    ctx.fillStyle = '#f3ead2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((dead ? '☠' : '') + text, guns ? -size * 0.15 : 0, 0.5);
    if (guns) { ctx.fillStyle = '#1b1914'; ctx.beginPath(); ctx.arc(w / 2 - size * 0.35, 0, size * 0.22, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    return { w, h };
  }

  drawHighlight(ctx, X, Y, s) {
    const key = `${this.selected}|${this.hover}`;
    if (this._hlKey !== key || !this._hl) {
      const { w, h, cells } = this.geo;
      const c = this._hl || (this._hl = document.createElement('canvas'));
      c.width = w; c.height = h;
      const hc = c.getContext('2d'); const img = hc.createImageData(w, h);
      for (let i = 0; i < cells.length; i++) {
        const p = cells[i];
        if (p < 0) continue;
        const o = i * 4;
        if (p === this.selected) {
          const edge = cells[i - 1] !== p || cells[i + 1] !== p || cells[i - w] !== p || cells[i + w] !== p;
          img.data[o] = 240; img.data[o + 1] = 215; img.data[o + 2] = 140; img.data[o + 3] = edge ? 255 : 46;
        } else if (p === this.hover) {
          const edge = cells[i - 1] !== p || cells[i + 1] !== p || cells[i - w] !== p || cells[i + w] !== p;
          img.data[o] = 255; img.data[o + 1] = 250; img.data[o + 2] = 230; img.data[o + 3] = edge ? 120 : 30;
        }
      }
      hc.putImageData(img, 0, 0);
      this._hlKey = key;
    }
    ctx.drawImage(this._hl, X(0), Y(0), this.geo.w * s, this.geo.h * s);
  }

  drawSettlement(ctx, x, y, tier, color, s, capital = false) {
    const r = 3 + tier * 1.6 + Math.min(4, s);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#1b1914'; ctx.strokeStyle = '#d9c99a'; ctx.lineWidth = 1.4;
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
    ctx.fillStyle = color; ctx.fillRect(-r * 0.3, r * 0.05, r * 0.6, r * 0.65);
    if (capital) {
      ctx.fillStyle = '#e8c76a'; ctx.strokeStyle = '#1b1914'; ctx.lineWidth = 1;
      const cy = -r * 0.75 - r * 0.55, cw = r * 0.55;
      ctx.beginPath();
      ctx.moveTo(-cw, cy + r * 0.35); ctx.lineTo(-cw, cy); ctx.lineTo(-cw / 2, cy + r * 0.18); ctx.lineTo(0, cy - r * 0.12);
      ctx.lineTo(cw / 2, cy + r * 0.18); ctx.lineTo(cw, cy); ctx.lineTo(cw, cy + r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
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
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(232,225,208,.7)'; ctx.stroke();
    ctx.fillStyle = '#f3ead2'; ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  tooltip(pid) {
    const st = this.state, me = st.civs[st.playerCiv], p = st.provinces[pid];
    const k = me.knowledge[pid];
    if (k === 0) return p.neighbors.some(n => me.knowledge[n] > 0) ? `Unknown land · ${rc} to send surveyors` : 'Unknown land';
    const owner = p.owner !== null ? st.civs[p.owner].short : 'Unclaimed';
    let t = `${p.name} · ${owner}${k === 1 ? ' · not surveyed' : ''}`;
    if (k === 2 && p.threat) t += ` · ${THREATS[p.threat.kind].label} (~${roundStrength(p.threat.strength)})`;
    if (p.occupier != null) t += ` · occupied by ${st.civs[p.occupier].short}`;
    if (p.siege) t += ` · besieged by ${st.civs[p.siege.civ].short} (${Math.round(p.siege.progress / p.siege.need * 100)}%)`;
    if (battleAt(st, pid)) t += ' · battle raging';
    const here = st.armies.filter(a => a.prov === pid && (a.civ === me.id || k > 0));
    if (here.length) t += ' · ' + here.map(a => `${st.civs[a.civ].short} ${a.men + a.dead}${a.guns ? ` +${a.guns} guns` : ''}`).join(', ');
    if (k === 2 && p.env) t += ' · ' + INFLUENCE_ORDER.filter(x => p.env[x]).map(x => `${INFLUENCES[x].label} ${Math.round(p.env[x])} (${STAGES[(p.envStage || {})[x] || 0].name.toLowerCase()})`).join(', ');
    return t;
  }
}
