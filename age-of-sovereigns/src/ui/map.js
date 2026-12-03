// Map renderer: a muted political atlas (ch. 26). The province raster is painted once
// per change into an offscreen canvas; icons, labels and counters are drawn crisply on top.

import { THREATS, INFLUENCES, INFLUENCE_ORDER, STAGES } from '../sim/data.js';
import { whyNotClaim, roundStrength } from '../sim/sim.js';
import { atWar, hasTreaty, armyPower, battleAt, truceUntil } from '../sim/war.js';

const TERRAIN_TONE = {
  plains: [96, 92, 66], forest: [62, 76, 54], hills: [104, 88, 66], mountains: [112, 106, 96], marsh: [70, 78, 68],
};
const SEA = [17, 24, 29];
const FOG = [24, 23, 20];

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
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
      } else {
        const pc = provColor[p];
        c = pc.c;
        if (pc.frontier && ((x + y) % 7 < 2)) c = mix(c, hexRgb(pc.owner.color), 0.55);
        if (pc.c2 && ((x + y) % 10 < 4)) c = pc.c2;
        if (pc.occ && ((x - y + 1000) % 8 < 3)) c = mix(c, pc.occ, 0.85);
        c = [c[0] + (n - 0.5) * 10, c[1] + (n - 0.5) * 10, c[2] + (n - 0.5) * 8];
        if (border[i]) {
          // realm border vs province border
          let realm = false;
          for (const q of [i - 1, i + 1, i - w, i + w]) {
            const pq = cells[q];
            if (pq === undefined) continue;
            if (pq < 0) { realm = false; break; }
            if (pq !== p && st.provinces[pq].owner !== st.provinces[p].owner && me.knowledge[p] > 0) realm = true;
          }
          c = realm ? mix(c, [230, 215, 170], 0.55) : mix(c, [10, 10, 8], 0.45);
          if (pc.fog) c = mix(FOG, [10, 10, 8], 0.3);
        }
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0f1417';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, ox, oy, this.geo.w * s, this.geo.h * s);
    const X = (x) => ox + x * s, Y = (y) => oy + y * s;

    // selection / hover outline via province mask
    if (this.selected !== null || this.hover !== null) this.drawHighlight(ctx, X, Y, s);

    // terrain glyphs
    ctx.lineWidth = 1;
    const gs = Math.max(2.2, Math.min(5, s * 2.2));
    for (const g of this.glyphs) {
      const p = st.provinces[g.p];
      if (me.knowledge[p.id] === 0) continue;
      const x = X(g.x), y = Y(g.y);
      ctx.strokeStyle = 'rgba(20,18,14,.55)'; ctx.fillStyle = 'rgba(20,18,14,.35)';
      ctx.beginPath();
      switch (p.terrain) {
        case 'mountains': ctx.moveTo(x - gs * 1.3, y + gs); ctx.lineTo(x, y - gs * 1.2); ctx.lineTo(x + gs * 1.3, y + gs); ctx.stroke(); break;
        case 'hills': ctx.arc(x, y + gs * 0.6, gs, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); break;
        case 'forest': ctx.moveTo(x, y - gs); ctx.lineTo(x - gs * 0.8, y + gs * 0.5); ctx.lineTo(x + gs * 0.8, y + gs * 0.5); ctx.closePath(); ctx.fill(); break;
        case 'marsh': ctx.moveTo(x - gs, y); ctx.lineTo(x + gs, y); ctx.moveTo(x - gs * 0.6, y + gs * 0.6); ctx.lineTo(x + gs * 0.6, y + gs * 0.6); ctx.stroke(); break;
        default: if (p.river && (g.x + g.y) % 3 === 0) { ctx.strokeStyle = 'rgba(90,130,150,.6)'; ctx.moveTo(x - gs, y); ctx.quadraticCurveTo(x - gs / 2, y - gs / 2, x, y); ctx.quadraticCurveTo(x + gs / 2, y + gs / 2, x + gs, y); ctx.stroke(); }
      }
    }

    // province labels, settlements, markers
    const labelSize = Math.max(9, Math.min(15, s * 6));
    for (const p of st.provinces) {
      const k = me.knowledge[p.id];
      if (k === 0) continue;
      const x = X(p.lx), y = Y(p.ly);
      if (p.settlement) this.drawSettlement(ctx, x, y - labelSize * 0.9, p.settlement.tier, p.owner !== null ? st.civs[p.owner].color : '#999', s);
      ctx.font = `600 ${labelSize}px "Saira Condensed", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,11,9,.85)';
      ctx.strokeText(p.name.toUpperCase(), x, y + labelSize * 0.55);
      ctx.fillStyle = k === 2 ? '#efe6cf' : 'rgba(232,225,208,.6)';
      ctx.fillText(p.name.toUpperCase(), x, y + labelSize * 0.55);
      // markers known to the player
      let mx = x - labelSize * 1.4;
      const my = y + labelSize * 1.6;
      if (k === 2 && p.threat) { this.badge(ctx, mx, my, '⚔', '#7E2B22', labelSize); mx += labelSize * 1.4; }
      if (k === 2 && p.ruin) {
        const ss = p.site;
        const col = !ss ? '#4f5f7a' : ss.sanctum === 'sealed' ? '#3a3a3a' : ss.flooded ? '#2f5f78' : ss.sanctum === 'taken' ? '#6b5a3a' : '#4f5f7a';
        this.badge(ctx, mx, my, ss && ss.sanctum === 'sealed' ? '▣' : '◈', col, labelSize); mx += labelSize * 1.4;
      }
      if (k === 2 && p.deposits.iron && !p.settlement) { this.badge(ctx, mx, my, 'Fe', '#5a554b', labelSize); mx += labelSize * 1.4; }
      if (k === 2 && p.envActor) { this.badge(ctx, mx, my, p.envActor === 'grove' ? '♣' : '⚱', p.envActor === 'grove' ? '#3f7a33' : '#5e4f73', labelSize); mx += labelSize * 1.4; }
      const ch = st.civs.flatMap(c => c.charters.map(x => ({ c, x }))).filter(o => o.x.prov === p.id);
      for (const o of ch) {
        const frac = 1 - o.x.daysLeft / o.x.total;
        ctx.beginPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.5)';
        ctx.arc(x, y - labelSize * 0.9, labelSize * 0.9, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.strokeStyle = o.c.color;
        ctx.arc(x, y - labelSize * 0.9, labelSize * 0.9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
      }
    }

    // explorers (own always; others when in known land)
    const counts = {};
    for (const ex of st.explorers) {
      if (ex.civ !== me.id && me.knowledge[ex.prov] === 0) continue;
      const p = st.provinces[ex.prov];
      const n = (counts[ex.prov] = (counts[ex.prov] || 0) + 1);
      let x = X(p.lx) + labelSize * (1.6 + (n - 1) * 1.3), y = Y(p.ly) - labelSize * 0.9;
      if (ex.task && ex.path.length) {
        const next = st.provinces[ex.path[0]];
        const total = Math.max(1, ex.daysLeft);
        const t = Math.max(0, Math.min(1, 1 - total / 25)) * 0.5;
        x += (X(next.lx) - X(p.lx)) * t; y += (Y(next.ly) - Y(p.ly)) * t;
        // route line
        ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(232,225,208,.5)';
        ctx.beginPath(); ctx.moveTo(x, y);
        for (const id of ex.path) ctx.lineTo(X(st.provinces[id].lx), Y(st.provinces[id].ly));
        if (ex.civ === me.id) ctx.stroke();
        ctx.setLineDash([]);
      }
      this.drawShield(ctx, x, y, labelSize * 0.95, st.civs[ex.civ].color, ex.task?.surveying ? '?' : '✦');
    }
    // expedition parties: own always, others when the site is known
    for (const e of st.expeditions || []) {
      if (e.phase === 'done') continue;
      if (e.civ !== me.id && me.knowledge[e.site] !== 2) continue;
      const home = st.provinces[st.civs[e.civ].capital], site = st.provinces[e.site];
      let t = 1;
      if (e.phase === 'out') t = 1 - e.daysLeft / Math.max(1, e.travelDays);
      else if (e.phase === 'home') t = e.daysLeft / Math.max(1, e.travelDays);
      const x = X(home.lx) + (X(site.lx) - X(home.lx)) * t + (e.phase === 'site' ? -labelSize * 1.6 : 0);
      const y = Y(home.ly) + (Y(site.ly) - Y(home.ly)) * t - labelSize * 0.9;
      if (e.civ === me.id && e.phase !== 'site') {
        ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(214,178,94,.55)';
        ctx.beginPath(); ctx.moveTo(X(home.lx), Y(home.ly)); ctx.lineTo(X(site.lx), Y(site.ly)); ctx.stroke(); ctx.setLineDash([]);
      }
      this.drawShield(ctx, x, y, labelSize * 0.95, st.civs[e.civ].color, e.civ === me.id && e.decision ? '!' : '☖');
    }
    // troops marching against threats
    for (const op of st.operations) {
      if (op.type !== 'clear' || op.civ !== me.id) continue;
      const p = st.provinces[op.prov];
      this.drawShield(ctx, X(p.lx) - labelSize * 1.8, Y(p.ly) - labelSize * 0.9, labelSize, me.color, '⚑');
    }
    this.drawArmies(ctx, X, Y, labelSize);
    if (st.operations.some(o => o.type === 'settle')) {
      for (const op of st.operations) {
        if (op.type !== 'settle' || me.knowledge[op.prov] === 0) continue;
        const p = st.provinces[op.prov];
        this.badge(ctx, X(p.lx), Y(p.ly) - labelSize * 0.9, '⌂', st.civs[op.civ].color, labelSize);
      }
    }
  }

  // Armies (own always; others where your realm knows the land), battles and sieges.
  drawArmies(ctx, X, Y, labelSize) {
    const st = this.state, me = st.civs[st.playerCiv];
    const per = {};
    for (const p of st.provinces) {
      if (p.siege && me.knowledge[p.id] > 0) {
        const x = X(p.lx), y = Y(p.ly) - labelSize * 0.9;
        const frac = Math.min(1, p.siege.progress / p.siege.need);
        ctx.beginPath(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.arc(x, y, labelSize * 1.15, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.strokeStyle = st.civs[p.siege.civ].color; ctx.setLineDash([3, 2]);
        ctx.arc(x, y, labelSize * 1.15, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    for (const a of st.armies) {
      if (a.civ !== me.id && me.knowledge[a.prov] === 0) continue;
      const p = st.provinces[a.prov];
      const n = (per[a.prov] = (per[a.prov] || 0) + 1);
      let x = X(p.lx) - labelSize * (1.9 + (n - 1) * 1.7), y = Y(p.ly) - labelSize * 0.2;
      if (a.path.length) {
        const next = st.provinces[a.path[0]];
        const t = Math.max(0, Math.min(0.5, 1 - a.daysLeft / 25));
        x += (X(next.lx) - X(p.lx)) * t; y += (Y(next.ly) - Y(p.ly)) * t;
        if (a.civ === me.id) {
          ctx.setLineDash([6, 4]); ctx.lineWidth = a.id === this.selArmy ? 2.5 : 1.5;
          ctx.strokeStyle = a.id === this.selArmy ? 'rgba(240,215,140,.9)' : 'rgba(232,225,208,.45)';
          ctx.beginPath(); ctx.moveTo(x, y);
          for (const id of a.path) ctx.lineTo(X(st.provinces[id].lx), Y(st.provinces[id].ly));
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      this.drawBanner(ctx, x, y, labelSize, st.civs[a.civ].color, a.men + a.dead, a.id === this.selArmy, a.dead > a.men, a.guns > 0);
    }
    for (const b of st.battles) {
      if (me.knowledge[b.prov] === 0) continue;
      const p = st.provinces[b.prov];
      this.badge(ctx, X(p.lx), Y(p.ly) - labelSize * 2.3, '⚔', '#a0302a', labelSize * 1.2);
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
          img.data[o] = 240; img.data[o + 1] = 215; img.data[o + 2] = 140; img.data[o + 3] = edge ? 255 : 38;
        } else if (p === this.hover) {
          img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = 22;
        }
      }
      hc.putImageData(img, 0, 0);
      this._hlKey = key;
    }
    ctx.drawImage(this._hl, X(0), Y(0), this.geo.w * s, this.geo.h * s);
  }

  drawSettlement(ctx, x, y, tier, color, s) {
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
    ctx.restore();
  }

  drawShield(ctx, x, y, size, color, glyph) {
    ctx.save(); ctx.translate(x, y);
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
    if (k === 0) return 'Unknown land';
    const owner = p.owner !== null ? st.civs[p.owner].short : 'Unclaimed';
    let t = `${p.name} · ${owner}`;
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
