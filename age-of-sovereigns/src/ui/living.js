// ASP-9: the living map. What the realm has become, shown on the land itself:
//   towns      walls once they are built; a spire for a temple, a dome for a library or academy,
//              chimneys and smoke for industry, a sacred tree, a tomb, a crystal; roofs in the
//              colours of the realm's path (grey slate for the dead, green for the Verdant)
//   networks   caravans on the roads between trading capitals, travellers and refugees on theirs
//   magic      a turning ring of runes over a warded town, rain over a province called to rain,
//              green motes on a renewed town, gold over a blessed one, a miasma over a blight, and
//              for a few weeks the marks of a firestorm, a gate opened, the dead raised or a host summoned
//   wonders    scaffolding and a swinging crane where a great work rises; the finished wonder (or
//              doom weapon) as a landmark beside its town
//   armies     the banner carries the mark of what the army mostly is (horse, bow, siege, dead, mages...)
// Every mark is drawn from state the simulation keeps; nothing here changes it.
import { UNITS } from '../sim/units.js';
import { GREAT_WORKS } from '../sim/data.js';
import { progressOf } from '../sim/legend.js';

const has = (p, ...ts) => !!p.settlement?.buildings.some(b => ts.includes(b.type));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// what a town shows of itself
export function townLook(st, p) {
  const owner = p.owner != null ? st.civs[p.owner] : null;
  const w = Object.entries(st.wonders || {}).find(([, x]) => x.prov === p.id);
  return {
    walls: has(p, 'walls'),
    temple: has(p, 'temple'),
    learned: has(p, 'library', 'academy'),
    industry: (p.settlement?.buildings || []).filter(b => ['factory', 'colliery'].includes(b.type)).length,
    smithy: has(p, 'smithy', 'workshop'),
    grove: has(p, 'grove'),
    ossuary: has(p, 'ossuary'),
    crystal: has(p, 'crystal'),
    path: owner?.path || 'conventional',
    wonder: w ? w[0] : null,
  };
}

// the roof colours of a realm's path
export function roofOf(look) {
  return look.path === 'deathly' ? '#4a4456' : look.path === 'verdant' ? '#3f5a2e' : look.path === 'industrial' ? '#4a3f36' : '#3a3428';
}

// the mark an army carries on its banner: its most numerous family
const FAMILY_MARK = { Cavalry: ['♞', 'Horse'], Ranged: ['➶', 'Bows'], Siege: ['⚙', 'Siege train'], Undead: ['☠', 'The dead'], Arcane: ['✦', 'Battle mages'], Divine: ['✚', 'Holy warriors'], Verdant: ['❦', 'Grove-kin'], Construct: ['⚒', 'Constructs'], Air: ['⇮', 'Air'], Infantry: ['⚔', 'Foot'] };
export function bannerMark(a) {
  const by = {};
  for (const [k, n] of Object.entries(a.mix || {})) { const f = UNITS[k]?.family; if (f) by[f] = (by[f] || 0) + n; }
  const top = Object.entries(by).sort((x, y) => y[1] - x[1])[0];
  if (!top) return null;
  const tot = Object.values(by).reduce((s, v) => s + v, 0);
  // an army that is mostly foot shows its second arm if that is a third of it or more
  if (top[0] === 'Infantry') { const sec = Object.entries(by).filter(([f]) => f !== 'Infantry').sort((x, y) => y[1] - x[1])[0]; if (sec && sec[1] >= tot / 3) return { glyph: FAMILY_MARK[sec[0]]?.[0] || '⚔', label: FAMILY_MARK[sec[0]]?.[1] || sec[0] }; }
  return { glyph: FAMILY_MARK[top[0]]?.[0] || '⚔', label: FAMILY_MARK[top[0]]?.[1] || top[0] };
}

// ------------------------------------------------------------------ town extras (drawn with the houses, close in)
export function drawTownExtras(ctx, cx, cy, K, tier, look, now) {
  const r = (2.6 + tier * 1.3) * K;
  ctx.save(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c1c16';
  const lw = Math.max(0.8, K * 0.14);
  // landmarks stand at the edges of the town, so the houses do not hide them
  if (look.temple) { // a spire
    const x = cx - r * 0.55, y = cy - r * 0.05, u = K * 1.4;
    ctx.fillStyle = '#e8dcb4'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.rect(x - u * 0.35, y - u * 1.1, u * 0.7, u * 1.1); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6a5a3a'; ctx.beginPath(); ctx.moveTo(x - u * 0.42, y - u * 1.05); ctx.lineTo(x, y - u * 2.4); ctx.lineTo(x + u * 0.42, y - u * 1.05); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8c76a'; ctx.beginPath(); ctx.arc(x, y - u * 2.5, u * 0.12, 0, Math.PI * 2); ctx.fill();
  }
  if (look.learned) { // a dome
    const x = cx + r * 0.55, y = cy - r * 0.1, u = K * 1.3;
    ctx.fillStyle = '#e8dcb4'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.rect(x - u * 0.6, y - u * 0.7, u * 1.2, u * 0.7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5f7a86'; ctx.beginPath(); ctx.arc(x, y - u * 0.7, u * 0.55, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - u * 1.25); ctx.lineTo(x, y - u * 1.5); ctx.stroke();
  }
  if (look.industry || look.smithy) { // chimneys, and smoke drifting from them
    const n = look.industry ? Math.min(3, 1 + look.industry) : 1;
    for (let i = 0; i < n; i++) {
      const x = cx + r * (0.2 + i * 0.18), y = cy - r * 0.45, u = K * (look.industry ? 1.2 : 0.8);
      ctx.fillStyle = '#5a4a3e'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.rect(x - u * 0.16, y - u * 1.5, u * 0.32, u * 1.5); ctx.fill(); ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const t = ((now / 2400) + k / 4 + i * 0.3) % 1;
        ctx.fillStyle = `rgba(${look.path === 'industrial' ? '60,58,56' : '120,116,108'},${0.45 * (1 - t)})`;
        ctx.beginPath(); ctx.arc(x + t * u * 1.6 + Math.sin(t * 6 + i) * u * 0.2, y - u * 1.6 - t * u * 2.6, u * (0.25 + t * 0.55), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (look.grove) { // the sacred tree
    const x = cx - r * 0.2, y = cy + r * 0.55, u = K * 1.5;
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - u * 0.1, y - u * 0.6, u * 0.2, u * 0.6);
    ctx.fillStyle = '#2f5a26'; ctx.beginPath(); ctx.arc(x, y - u * 0.9, u * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = lw; ctx.stroke();
    ctx.fillStyle = 'rgba(160,220,120,.55)'; ctx.beginPath(); ctx.arc(x - u * 0.18, y - u * 1.05, u * 0.2, 0, Math.PI * 2); ctx.fill();
  }
  if (look.ossuary) { // a low tomb with a dark door
    const x = cx + r * 0.25, y = cy + r * 0.6, u = K * 1.1;
    ctx.fillStyle = '#8a8478'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - u * 0.7, y); ctx.lineTo(x - u * 0.7, y - u * 0.6); ctx.lineTo(x, y - u * 1.0); ctx.lineTo(x + u * 0.7, y - u * 0.6); ctx.lineTo(x + u * 0.7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1c1c16'; ctx.fillRect(x - u * 0.15, y - u * 0.45, u * 0.3, u * 0.45);
  }
  if (look.crystal) { // a crystal that glows
    const x = cx + r * 0.7, y = cy + r * 0.35, u = K * 1.2, g = 0.5 + 0.5 * Math.sin(now / 500);
    ctx.fillStyle = `rgba(170,130,240,${0.15 + g * 0.2})`; ctx.beginPath(); ctx.arc(x, y - u * 0.6, u * 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9a76d8'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y - u * 1.4); ctx.lineTo(x + u * 0.35, y - u * 0.5); ctx.lineTo(x, y); ctx.lineTo(x - u * 0.35, y - u * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// a ring wall with towers and a gate, drawn under the houses
export function drawTownWalls(ctx, cx, cy, K, tier, capital) {
  const rx = (2.6 + tier * 1.3) * K * 1.02, ry = rx * 0.78, towers = 6 + tier * 2, lw = Math.max(1.2, K * 0.32);
  ctx.save();
  ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = lw + Math.max(1, K * 0.18);
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = capital ? '#d8c89a' : '#bfb08a'; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = capital ? '#e2d4a6' : '#cdbf96'; ctx.lineWidth = Math.max(0.7, K * 0.12);
  for (let i = 0; i < towers; i++) {
    const a = (i / towers) * Math.PI * 2 + 0.2, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, u = K * (capital ? 0.62 : 0.5);
    if (Math.abs(a - Math.PI / 2) < 0.25) continue; // the gate
    ctx.beginPath(); ctx.rect(x - u / 2, y - u, u, u * 1.1); ctx.fill(); ctx.stroke();
  }
  // the gate at the south
  const gx = cx, gy = cy + ry, u = K * 0.9;
  ctx.fillStyle = '#e2d4a6'; ctx.beginPath(); ctx.rect(gx - u * 0.7, gy - u * 0.9, u * 1.4, u * 1.0); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1c1c16'; ctx.beginPath(); ctx.arc(gx, gy - u * 0.25, u * 0.28, Math.PI, 0); ctx.lineTo(gx + u * 0.28, gy + u * 0.1); ctx.lineTo(gx - u * 0.28, gy + u * 0.1); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ the land between the towns
// caravans walk the shortest open way between two trading capitals: cached a month at a time
function routeOf(map, st, a, b) {
  const key = `${a}-${b}`, cache = (map._routes ||= new Map()), hit = cache.get(key);
  if (hit && st.day - hit.day < 30) return hit.path;
  const start = st.civs[a].capital, goal = st.civs[b].capital, prev = new Map([[start, -1]]), q = [start];
  for (let i = 0; i < q.length && !prev.has(goal); i++) for (const n of st.provinces[q[i]].neighbors) if (!prev.has(n)) { prev.set(n, q[i]); q.push(n); }
  const path = [];
  if (prev.has(goal)) for (let c = goal; c !== -1; c = prev.get(c)) path.unshift(c);
  cache.set(key, { day: st.day, path });
  return path;
}
function along(map, st, path, t, X, Y) {
  const n = path.length - 1; if (n < 1) return null;
  const f = clamp(t, 0, 0.9999) * n, i = Math.floor(f), u = f - i;
  const p = st.provinces[path[i]], q = st.provinces[path[i + 1]];
  const x0 = X(map.ax(p)), y0 = Y(map.ay(p)), x1 = X(map.ax(q)), y1 = Y(map.ay(q));
  return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Math.atan2(y1 - y0, x1 - x0)];
}
function cart(ctx, x, y, size, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(10,9,7,.5)'; ctx.beginPath(); ctx.ellipse(0, size * 0.55, size * 0.9, size * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8c08a'; ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.rect(-size * 0.7, -size * 0.45, size * 1.4, size * 0.7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(-size * 0.7, -size * 0.45, size * 1.4, size * 0.22);
  ctx.fillStyle = '#1c1c16'; for (const dx of [-0.42, 0.42]) { ctx.beginPath(); ctx.arc(dx * size, size * 0.3, size * 0.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function walker(ctx, x, y, size, color, bob) {
  ctx.save(); ctx.translate(x, y + Math.sin(bob) * size * 0.08);
  ctx.fillStyle = color; ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-size * 0.35, size * 0.5); ctx.lineTo(0, -size * 0.2); ctx.lineTo(size * 0.35, size * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -size * 0.38, size * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ the main pass
export function drawLiving(map, ctx, X, Y, s, z, ls, now) {
  const st = map.state, me = st.civs[st.playerCiv], P = st.provinces;
  const known = (id) => (me.knowledge[id] || 0) > 0;
  const lively = ['political', 'terrain', 'faith', 'culture', 'expansion'].includes(map.mode);
  const cw = map.canvas.clientWidth || map.canvas.width, ch = map.canvas.clientHeight || map.canvas.height;
  const onScreen = (x, y, m = 80) => x > -m && y > -m && x < cw + m && y < ch + m;
  ctx.save();
  // caravans between trading capitals
  if (lively && z >= 0.8) {
    for (const t of st.treaties) {
      if (t.kind !== 'trade' || t.blocked) continue;
      const ca = st.civs[t.a], cb = st.civs[t.b];
      if (!known(ca.capital) || !known(cb.capital)) continue;
      const path = routeOf(map, st, t.a, t.b);
      if (path.length < 2 || !path.every(known)) continue;
      const days = path.length * 9000;
      for (let k = 0; k < 2; k++) {
        const u = ((now / days) + k * 0.5 + (t.a * 0.13 + t.b * 0.07)) % 1, back = k === 1;
        const pt = along(map, st, path, back ? 1 - u : u, X, Y);
        if (pt && onScreen(pt[0], pt[1])) cart(ctx, pt[0], pt[1] - ls * 0.2, ls * 0.55, (back ? cb : ca).color);
      }
    }
  }
  // travellers and refugees on their way
  if (lively && z >= 0.8) {
    let n = 0;
    for (const j of st.journeys || []) {
      if (n > 60) break;
      const a = P[j.from], b = P[j.to];
      if (!a || !b || !known(j.from) || !known(j.to)) continue;
      const t = clamp((st.day - j.depart) / Math.max(1, j.arrive - j.depart), 0, 1);
      const x = X(map.ax(a)) + (X(map.ax(b)) - X(map.ax(a))) * t, y = Y(map.ay(a)) + (Y(map.ay(b)) - Y(map.ay(a))) * t + ls * 0.4;
      if (!onScreen(x, y)) continue;
      const big = j.people >= 200 ? 3 : j.people >= 50 ? 2 : 1, col = j.kind === 'refugee' ? '#d88a74' : '#e8dcb8';
      for (let i = 0; i < big; i++) walker(ctx, x + (i - (big - 1) / 2) * ls * 0.42, y, ls * 0.48, col, now / 180 + i + j.id);
      n++;
    }
  }
  // magic over the land
  const mods = new Map();
  for (const c of st.civs) for (const m of c.mods || []) if (m.prov != null && m.until > st.day) (mods.get(m.prov) || mods.set(m.prov, []).get(m.prov)).push(m);
  for (const p of P) {
    if (!known(p.id)) continue;
    const x = X(map.ax(p)), y = Y(map.ay(p)) - ls * 0.9;
    if (!onScreen(x, y)) continue;
    if (p.ward && p.ward.until > st.day) { // a turning ring of runes
      const R = ls * 1.9, rot = now / 3000;
      ctx.strokeStyle = 'rgba(150,170,255,.75)'; ctx.lineWidth = 1.6; ctx.setLineDash([ls * 0.5, ls * 0.3]); ctx.lineDashOffset = -rot * ls * 4;
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(190,205,255,.9)'; ctx.font = `${Math.round(ls * 0.55)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 6; i++) { const a = rot + i * Math.PI / 3; ctx.fillText('ᛟᚱᛉᚦᛊᛞ'[i], x + Math.cos(a) * R, y + Math.sin(a) * R); }
    }
    if (p.deepWinter && p.deepWinter.until > st.day) { // snow falling on frozen ground
      ctx.fillStyle = 'rgba(232,240,252,.45)'; ctx.beginPath(); ctx.ellipse(x, y + ls * 1.2, ls * 5.4, ls * 2.8, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 28; i++) { const t = ((now / 3200) + i * 0.23) % 1, sx = x + ((i * 61) % 56 - 28) / 28 * ls * 4.5 + Math.sin(now / 700 + i) * ls * 0.3, sy = y - ls * 2 + t * ls * 4.5; ctx.fillStyle = `rgba(245,250,255,${0.9 * Math.sin(t * Math.PI)})`; ctx.beginPath(); ctx.arc(sx, sy, ls * 0.2, 0, Math.PI * 2); ctx.fill(); }
    }
    if (p.wildfire && p.wildfire.until > st.day) { // wildfire: a line of flame and smoke
      for (let i = 0; i < 12; i++) { const t = ((now / 650) + i * 0.27) % 1, fx = x + ((i * 47) % 50 - 25) / 25 * ls * 4, fy = y + ls * 1.4 - t * ls * 2.2; ctx.fillStyle = `rgba(${240 - t * 40},${150 - t * 110},30,${0.85 * (1 - t)})`; ctx.beginPath(); ctx.arc(fx, fy, ls * (0.4 - t * 0.25), 0, Math.PI * 2); ctx.fill(); }
      for (let i = 0; i < 4; i++) { const t = ((now / 2400) + i / 4) % 1; ctx.fillStyle = `rgba(60,55,50,${0.35 * (1 - t)})`; ctx.beginPath(); ctx.arc(x + (i - 1.5) * ls * 1.6, y - t * ls * 3, ls * (0.5 + t), 0, Math.PI * 2); ctx.fill(); }
    }
    if (p.firewall && p.firewall.until > st.day) { // a ring of flame
      const R = ls * 3.2;
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, f = 0.6 + 0.4 * Math.sin(now / 150 + i * 1.7); ctx.fillStyle = `rgba(250,${120 + f * 60},40,${0.75 * f})`; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * R, y + ls * 0.6 + Math.sin(a) * R * 0.5, ls * 0.28, ls * 0.6 * f, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    if (p.scorched && p.scorched.until > st.day) { // blackened fields
      ctx.fillStyle = 'rgba(30,22,16,.35)'; ctx.beginPath(); ctx.ellipse(x, y + ls * 1.2, ls * 4.5, ls * 2.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (p.taint >= 10) { // ashen land: grey ash drifting, embers in the deepest
      const k = Math.min(1, p.taint / 100);
      ctx.fillStyle = `rgba(35,28,24,${0.18 + 0.3 * k})`; ctx.beginPath(); ctx.ellipse(x, y + ls * 1.2, ls * 5, ls * 2.6, 0, 0, Math.PI * 2); ctx.fill(); // scorched ground
      for (let i = 0; i < 8 + Math.round(k * 12); i++) { const t = ((now / 2600) + i * 0.29) % 1, ax = x + ((i * 53) % 40 - 20) / 20 * ls * 4.5, ay = y - ls * 1.2 + t * ls * 4; ctx.fillStyle = `rgba(${p.taint >= 60 && i % 3 === 0 ? '230,110,40' : '170,165,158'},${(0.35 + 0.55 * k) * Math.sin(t * Math.PI)})`; ctx.beginPath(); ctx.arc(ax, ay, ls * 0.2, 0, Math.PI * 2); ctx.fill(); }
    }
    if (p.corrupt >= 10) { // MPA-01 corrupted land: a violet stain, and wisps rising from it
      const k = Math.min(1, p.corrupt / 100);
      ctx.fillStyle = `rgba(90,30,110,${0.15 + 0.3 * k})`; ctx.beginPath(); ctx.ellipse(x, y + ls * 1.2, ls * 5, ls * 2.6, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 5 + Math.round(k * 9); i++) { const t = ((now / 3200) + i * 0.37) % 1, ax = x + ((i * 47) % 40 - 20) / 20 * ls * 4 + Math.sin(now / 700 + i) * ls * 0.6, ay = y + ls * 1.5 - t * ls * 4; ctx.fillStyle = `rgba(190,90,230,${(0.3 + 0.5 * k) * Math.sin(t * Math.PI)})`; ctx.beginPath(); ctx.arc(ax, ay, ls * 0.25, 0, Math.PI * 2); ctx.fill(); }
    }
    if (p.threat?.kind === 'demons') { // the torn Veil: a burning green rent
      const g = 0.6 + 0.4 * Math.sin(now / 300);
      ctx.strokeStyle = `rgba(110,220,90,${g})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y - ls * 1.2, ls * 0.35, ls * 1.1, 0.2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(30,60,20,${0.5 * g})`; ctx.fill();
    }
    if (p.rain2 && p.rain2.until > st.day) { // rain called down
      ctx.strokeStyle = 'rgba(160,190,220,.6)'; ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) { const t = ((now / 700) + i * 0.37) % 1, rx = x + ((i * 37) % 30 - 15) / 15 * ls * 2.2, ry = y - ls * 1.5 + t * ls * 3; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - ls * 0.2, ry + ls * 0.5); ctx.stroke(); }
    }
    for (const m of mods.get(p.id) || []) {
      if (/Verdant Renewal|Weave the Land/.test(m.src)) { // green motes rising
        for (let i = 0; i < 6; i++) { const t = ((now / 2000) + i / 6) % 1, a = i * 1.05; ctx.fillStyle = `rgba(140,220,110,${0.8 * (1 - t)})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * ls * 1.2, y + ls * 0.6 - t * ls * 2, ls * 0.14, 0, Math.PI * 2); ctx.fill(); }
      } else if (/Divine Restoration/.test(m.src)) { // a gold halo
        const g = 0.5 + 0.5 * Math.sin(now / 600);
        ctx.strokeStyle = `rgba(240,210,120,${0.4 + g * 0.4})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - ls * 1.6, ls * 0.9, ls * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (/blight/.test(m.src)) { // a sickly miasma
        for (let i = 0; i < 5; i++) { const t = ((now / 3000) + i / 5) % 1; ctx.fillStyle = `rgba(90,110,60,${0.35 * Math.sin(t * Math.PI)})`; ctx.beginPath(); ctx.arc(x + Math.cos(i * 1.3) * ls * 1.3, y + Math.sin(i * 1.7) * ls * 0.6, ls * (0.6 + t * 0.6), 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
  // the marks a spell leaves for a few weeks
  for (const f of st.fx || []) {
    const age = st.day - f.day; if (age < 0 || age > 45) continue;
    const p = P[f.prov]; if (!p || !known(p.id)) continue;
    const x = X(map.ax(p)), y = Y(map.ay(p)) - ls * 0.9, fade = 1 - age / 45;
    if (f.spell === 'firestorm') {
      for (let i = 0; i < 9; i++) { const t = ((now / 500) + i / 9) % 1, fx = x + Math.cos(i * 2.4) * ls * 1.4, fy = y + ls * 0.5 - t * ls * 1.8; ctx.fillStyle = `rgba(${230 - t * 60},${120 - t * 80},40,${fade * 0.8 * (1 - t)})`; ctx.beginPath(); ctx.arc(fx, fy, ls * (0.35 - t * 0.2), 0, Math.PI * 2); ctx.fill(); }
    } else if (f.spell === 'arcane_gateway') {
      for (const id of [f.prov, f.to]) { const q = P[id]; if (!q || !known(id)) continue; const gx = X(map.ax(q)), gy = Y(map.ay(q)) - ls * 2.2; ctx.strokeStyle = `rgba(180,140,255,${fade})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(gx, gy, ls * 0.6 * (1 + 0.1 * Math.sin(now / 200)), ls * 1.0, 0, 0, Math.PI * 2); ctx.stroke(); }
    } else if (f.spell === 'raise_fallen') {
      for (let i = 0; i < 5; i++) { const t = ((now / 1400) + i / 5) % 1; ctx.fillStyle = `rgba(150,230,170,${fade * 0.6 * (1 - t)})`; ctx.beginPath(); ctx.arc(x + (i - 2) * ls * 0.5, y + ls - t * ls * 2.2, ls * 0.18, 0, Math.PI * 2); ctx.fill(); }
    } else if (f.spell === 'frostbite') { // ice crystals
      ctx.fillStyle = `rgba(200,230,255,${fade * 0.9})`; ctx.font = `${Math.round(ls * 0.8)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 6; i++) { const a = now / 2500 + i * 1.047; ctx.fillText('❄', x + Math.cos(a) * ls * 1.6, y + Math.sin(a) * ls * 0.8); }
    } else if (f.spell === 'brimfire') { // green-black fire
      for (let i = 0; i < 9; i++) { const t = ((now / 520) + i / 9) % 1, fx = x + Math.cos(i * 2.4) * ls * 1.4, fy = y + ls * 0.5 - t * ls * 1.8; ctx.fillStyle = `rgba(${60 + t * 30},${200 - t * 140},${50},${fade * 0.8 * (1 - t)})`; ctx.beginPath(); ctx.arc(fx, fy, ls * (0.35 - t * 0.2), 0, Math.PI * 2); ctx.fill(); }
    } else if (f.spell === 'great_sacrifice') { // smoke and a red glow over the altar
      for (let i = 0; i < 7; i++) { const t = ((now / 1800) + i / 7) % 1; ctx.fillStyle = `rgba(${150 - t * 90},${30 + t * 30},${30 + t * 30},${fade * 0.55 * (1 - t)})`; ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.1 + t * 3) * ls * 0.6, y + ls * 0.6 - t * ls * 2.4, ls * (0.25 + t * 0.45), 0, Math.PI * 2); ctx.fill(); }
    } else if (f.spell === 'read_entrails' || f.spell === 'battle_omen') { // altar smoke rising
      for (let i = 0; i < 4; i++) { const t = ((now / 2200) + i / 4) % 1; ctx.fillStyle = `rgba(200,190,170,${fade * 0.5 * (1 - t)})`; ctx.beginPath(); ctx.arc(x + Math.sin(t * 6 + i) * ls * 0.3, y + ls * 0.5 - t * ls * 2, ls * (0.2 + t * 0.35), 0, Math.PI * 2); ctx.fill(); }
    } else if (f.spell === 'summon_host' || f.spell === 'farsight') {
      ctx.fillStyle = `rgba(230,230,255,${fade * 0.8})`; ctx.font = `${Math.round(ls * 0.7)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 5; i++) { const a = now / 1500 + i * 1.256; ctx.fillText('✦', x + Math.cos(a) * ls * 1.5, y + Math.sin(a) * ls * 0.8); }
    }
  }
  // great works: scaffolding where one rises, the landmark where one stands
  if (z >= 0.75) {
    for (const pr of st.works || []) {
      if (!(pr.civ === me.id || (pr.known || []).includes(me.id)) || !known(pr.prov)) continue;
      const p = P[pr.prov], x = X(map.ax(p)) + ls * 2.4, y = Y(map.ay(p)) - ls * 0.6, u = ls * 0.9;
      if (!onScreen(x, y)) continue;
      const frac = clamp(progressOf(pr).share, 0, 1);
      ctx.strokeStyle = '#2a2418'; ctx.lineWidth = 1.4;
      ctx.fillStyle = '#c8b88e'; ctx.fillRect(x - u * 0.6, y - u * (0.3 + frac * 1.6), u * 1.2, u * (0.3 + frac * 1.6));
      ctx.beginPath(); for (const dx of [-0.75, 0.75]) { ctx.moveTo(x + dx * u, y); ctx.lineTo(x + dx * u, y - u * 2.2); } ctx.moveTo(x - u * 0.75, y - u * 1.1); ctx.lineTo(x + u * 0.75, y - u * 1.1); ctx.stroke();
      // the crane, its rope swinging
      ctx.beginPath(); ctx.moveTo(x + u * 0.75, y - u * 2.2); ctx.lineTo(x + u * 0.75, y - u * 2.9); ctx.lineTo(x - u * 0.9, y - u * 2.9); ctx.stroke();
      const sw = Math.sin(now / 700) * u * 0.25; ctx.beginPath(); ctx.moveTo(x - u * 0.6, y - u * 2.9); ctx.lineTo(x - u * 0.6 + sw, y - u * 2.1); ctx.stroke();
      ctx.fillStyle = '#8a7a5a'; ctx.fillRect(x - u * 0.72 + sw, y - u * 2.1, u * 0.24, u * 0.2);
    }
    for (const [id, w] of Object.entries(st.wonders || {})) {
      const p = P[w.prov]; if (!p || !known(p.id)) continue;
      const x = X(map.ax(p)) + ls * 2.4, y = Y(map.ay(p)) - ls * 0.4, u = ls * 1.0, doom = GREAT_WORKS[id]?.kind === 'doom';
      if (!onScreen(x, y)) continue;
      const g = 0.5 + 0.5 * Math.sin(now / 800);
      const glow = ctx.createRadialGradient(x, y - u * 1.5, 1, x, y - u * 1.5, u * 2.6);
      glow.addColorStop(0, doom ? `rgba(200,50,30,${0.35 + g * 0.25})` : `rgba(240,210,120,${0.25 + g * 0.15})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y - u * 1.5, u * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1c1c16'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      if (doom) { // a dark spire
        ctx.fillStyle = '#2e2a2c'; ctx.beginPath(); ctx.moveTo(x - u * 0.55, y); ctx.lineTo(x - u * 0.2, y - u * 3); ctx.lineTo(x, y - u * 3.5); ctx.lineTo(x + u * 0.2, y - u * 3); ctx.lineTo(x + u * 0.55, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = `rgba(230,70,40,${0.6 + g * 0.4})`; ctx.beginPath(); ctx.arc(x, y - u * 3.1, u * 0.18, 0, Math.PI * 2); ctx.fill();
      } else { // a golden tower on a stepped base
        ctx.fillStyle = '#e2d4a6'; ctx.beginPath(); ctx.rect(x - u * 0.8, y - u * 0.4, u * 1.6, u * 0.4); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.rect(x - u * 0.4, y - u * 2.6, u * 0.8, u * 2.2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c8a040'; ctx.beginPath(); ctx.moveTo(x - u * 0.5, y - u * 2.6); ctx.lineTo(x, y - u * 3.5); ctx.lineTo(x + u * 0.5, y - u * 2.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// industry seen from afar: a plume over the town marker
export function drawPlume(ctx, x, y, size, look, now) {
  if (!look.industry) return;
  for (let k = 0; k < 4; k++) {
    const t = ((now / 2600) + k / 4) % 1;
    ctx.fillStyle = `rgba(${look.path === 'industrial' ? '50,48,46' : '110,106,98'},${0.5 * (1 - t)})`;
    ctx.beginPath(); ctx.arc(x + size * 0.6 + t * size * 1.4, y - size * 1.2 - t * size * 2, size * (0.25 + t * 0.5), 0, Math.PI * 2); ctx.fill();
  }
}
