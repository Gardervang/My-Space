// World Forge: the map-generation laboratory (Guided Procedural Geography). A developer window to
// look at what the generator makes before any of it reaches the game: seed and parameters, map
// layers, the candidates the generator chose between, the validator's report, landmarks and key
// crossings, a province inspector, and a batch view of many seeds side by side.

import { SIZES, geographicCandidate, GEO_CANDIDATES } from '../sim/worldgen.js';
import { TOPOLOGIES, TOPOLOGY_ORDER, SCORE_LABELS, FEATURES, VALUE_LABELS } from '../sim/geography.js';

const $ = (id) => document.getElementById(id);
const SIZE_LABEL = { small: 'Small (30)', standard: 'Standard (64)', vertical: 'Grand (150)' };
const TCOL = [null, [150, 162, 92], [62, 112, 58], [150, 128, 86], [132, 122, 116], [88, 118, 104], [214, 188, 124], [222, 228, 232]];
const XCOL = { pass: '#e8a13a', river: '#5fb0ff', strait: '#f4e04d', sea: '#ff6b6b', land: '#cfcfcf' };
const LAYERS = [
  ['terrain', 'Terrain', true], ['elevation', 'Elevation (relief)', true], ['regions', 'Regions', false], ['rivers', 'Rivers', true],
  ['provinces', 'Province borders', true], ['connections', 'Connections', false], ['strategic', 'Strategic value', false],
  ['resources', 'Resources', false], ['starts', 'Starting realms', true], ['landmarks', 'Landmark names', true],
];
const on = {};
let cands = [], cur = null, sel = -1;

// ------------------------------------------------------------------ controls
function setup() {
  for (const k of Object.keys(SIZES)) if (SIZE_LABEL[k]) $('size').add(new Option(SIZE_LABEL[k], k));
  $('size').value = 'vertical';
  for (const k of TOPOLOGY_ORDER) $('topo').add(new Option(TOPOLOGIES[k].label, k));
  $('topo').value = 'continents';
  const lay = $('layers');
  for (const [k, label, d] of LAYERS) {
    on[k] = d;
    const l = document.createElement('label');
    l.innerHTML = `<input type="checkbox" ${d ? 'checked' : ''}> ${label}`;
    l.firstChild.onchange = (e) => { on[k] = e.target.checked; draw(); };
    lay.append(l);
  }
  const sync = () => {
    $('landV').textContent = Math.round($('land').value * 100) + '%'; $('mtV').textContent = '×' + (+$('mt').value).toFixed(2);
    $('arcV').textContent = $('arc').value; $('crestV').textContent = (+$('crest').value).toFixed(2);
    $('topoText').textContent = TOPOLOGIES[$('topo').value].text;
  };
  const defaults = () => {
    const P = SIZES[$('size').value].provinces;
    $('land').value = TOPOLOGIES[$('topo').value].land; $('mt').value = 1; $('crest').value = 0.15;
    $('arc').value = P >= 120 ? 7 : P >= 50 ? 5 : 3; sync();
  };
  for (const id of ['land', 'mt', 'arc', 'crest']) $(id).oninput = sync;
  $('topo').onchange = () => { defaults(); };
  $('size').onchange = () => { defaults(); };
  $('reset').onclick = defaults;
  $('rand').onclick = () => { $('seed').value = Math.floor(Math.random() * 1e6); generate(); };
  $('go').onclick = generate;
  $('seed').onkeydown = (e) => { if (e.key === 'Enter') generate(); };
  $('batchGo').onclick = batch;
  $('batchClear').onclick = () => { $('batch').innerHTML = ''; };
  $('map').onclick = pick;
  $('legend').innerHTML = Object.entries(XCOL).map(([k, c]) => `<span><i style="background:${c}"></i>${k === 'land' ? 'land border' : k}</span>`).join('') + '<span><i style="background:#8a1c1c;height:5px"></i>impassable crest</span>';
  defaults();
  const q = new URLSearchParams(location.search);
  if (q.get('seed')) $('seed').value = q.get('seed');
  if (q.get('topo') && TOPOLOGIES[q.get('topo')]) { $('topo').value = q.get('topo'); defaults(); }
  if (q.get('size') && SIZES[q.get('size')]) { $('size').value = q.get('size'); defaults(); }
  generate();
}
const params = () => ({ land: +$('land').value, mountains: +$('mt').value, archetypes: +$('arc').value, crest: +$('crest').value });
const status = (t) => { $('status').textContent = t; };

// ------------------------------------------------------------------ generation
function candidates(seed, size, topo, prm) {
  const out = [], rejected = [];
  for (let attempt = 0; attempt < 24 && out.length < GEO_CANDIDATES; attempt++) {
    const t0 = performance.now();
    const c = geographicCandidate(seed, null, size, topo, attempt, prm);
    const ms = Math.round(performance.now() - t0);
    if (c.world) out.push({ ...c.world, ms }); else rejected.push({ attempt, why: c.why, stage: c.stage, ms });
  }
  return { out, rejected };
}
function generate() {
  status('Generating…');
  setTimeout(() => {
    const seed = +$('seed').value || 0, size = $('size').value, topo = $('topo').value;
    try {
      const r = candidates(seed, size, topo, params());
      cands = r.out; cands.rejected = r.rejected;
      if (!cands.length) { cur = null; status(`No valid world: ${r.rejected.map(x => `#${x.attempt} ${x.stage}: ${x.why}`).join('; ')}`); report(); draw(); return; }
      cur = cands.reduce((a, b) => (b.quality.score > a.quality.score ? b : a));
      sel = -1;
      status(`Seed ${seed} · ${TOPOLOGIES[topo].label} · ${SIZE_LABEL[size]} · ${cands.map(c => c.ms).reduce((a, b) => a + b, 0)} ms for ${cands.length} candidate(s)`);
      report(); draw(); $('info').innerHTML = '';
    } catch (e) { status('Error: ' + e.message); console.error(e); }
  }, 20);
}

// ------------------------------------------------------------------ drawing
function paint(ctx, w, opts, scale = 1) {
  const g = w.geo, W = g.w, H = g.h, prov = w.provinces;
  const Ws = Math.floor(W / scale), Hs = Math.floor(H / scale);
  const img = ctx.createImageData(Ws, Hs), d = img.data;
  const regHue = (r) => [(r * 97) % 255, (r * 57 + 80) % 255, (r * 151 + 40) % 255];
  const maxS = Math.max(1, ...prov.map(p => p.strategic || 0));
  for (let ys = 0; ys < Hs; ys++) for (let xs = 0; xs < Ws; xs++) {
    const x = xs * scale, y = ys * scale, c = y * W + x, p = g.cells[c], o = (ys * Ws + xs) * 4;
    let r, gg, b;
    if (p < 0) {
      const sd = g.seaDist[c] || 0, lake = g.lake && g.lake[c];
      if (lake) { r = 92; gg = 150; b = 190; } else { const t = Math.min(1, sd / 60); r = 46 - 26 * t; gg = 84 - 46 * t; b = 128 - 40 * t; }
    } else {
      let col;
      if (opts.regions) col = regHue(prov[p].region);
      else if (opts.terrain) col = TCOL[g.ter[c]] || [150, 150, 150];
      else { const e = g.elev[c]; col = [90 + 150 * e, 90 + 140 * e, 80 + 130 * e]; }
      [r, gg, b] = col;
      if (opts.elevation) {
        const e = g.elev[c], e2 = x > 0 && y > 0 ? g.elev[c - W - 1] : e;
        const sh = Math.max(0.55, Math.min(1.4, 1 + (e2 - e) * 9)) * (0.82 + 0.35 * e);
        r *= sh; gg *= sh; b *= sh;
      }
      if (opts.strategic) { const v = (prov[p].strategic || 0) / maxS; r = r * (1 - v * 0.7) + 255 * v * 0.7; gg *= 1 - v * 0.5; b *= 1 - v * 0.6; }
      if (opts.provinces && g.border[c]) { r *= 0.55; gg *= 0.55; b *= 0.55; }
      if (sel >= 0 && p === sel) { r = r * 0.6 + 102; gg = gg * 0.6 + 90; b *= 0.6; }
    }
    d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function draw() {
  const cv = $('map');
  if (!cur) { cv.width = 10; cv.height = 10; return; }
  const g = cur.geo, W = g.w, H = g.h, prov = cur.provinces;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  paint(ctx, cur, on);
  const line = (pts, w, col, dash = []) => { ctx.beginPath(); ctx.setLineDash(dash); ctx.lineWidth = w; ctx.strokeStyle = col; pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); ctx.setLineDash([]); };
  if (on.rivers) for (const r of g.rivers) line(r.pts, Math.min(4, 0.8 + 0.6 * (r.order || 1)), r.name ? '#7cc8ff' : '#4f95d6');
  if (on.connections) {
    for (const p of prov) for (const n of p.neighbors) if (n > p.id) {
      const q = prov[n], k = p.cross[n] || 'land';
      if (k === 'strait' || k === 'sea') continue;
      line([{ x: p.lx, y: p.ly }, { x: q.lx, y: q.ly }], k === 'land' ? 1 : 2, XCOL[k] + (k === 'land' ? '88' : ''));
    }
    for (const l of g.lanes) line([{ x: prov[l.a].lx, y: prov[l.a].ly }, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, { x: prov[l.b].lx, y: prov[l.b].ly }], 2, XCOL[l.kind], [6, 4]);
    for (const [a, b] of g.walls) {
      const A = prov[a], B = prov[b], mx = (A.lx + B.lx) / 2, my = (A.ly + B.ly) / 2;
      ctx.strokeStyle = '#8a1c1c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(mx - 5, my - 5); ctx.lineTo(mx + 5, my + 5); ctx.moveTo(mx + 5, my - 5); ctx.lineTo(mx - 5, my + 5); ctx.stroke();
    }
    for (const k of cur.strategy.crossings) {
      const A = prov[k.a], B = prov[k.b], mx = (A.lx + B.lx) / 2, my = (A.ly + B.ly) / 2;
      ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(mx, my - 8); ctx.lineTo(mx + 8, my); ctx.lineTo(mx, my + 8); ctx.lineTo(mx - 8, my); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  if (on.resources) for (const p of prov) {
    const marks = [];
    if (p.deposits.iron) marks.push('#9fb3c8'); if (p.deposits.coal) marks.push('#222'); if (p.deposits.stone) marks.push('#eee');
    if (p.deposits.copper) marks.push('#d0804a'); if (p.deposits.tin) marks.push('#b8c4b0'); if (p.crystal) marks.push('#c77dff');
    marks.forEach((c, i) => { ctx.fillStyle = c; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(p.lx - 10 + i * 7, p.ly + 10, 3.2, 0, 7); ctx.fill(); ctx.stroke(); });
  }
  if (on.starts) cur.realms.forEach((r, i) => {
    for (const id of r) { const p = prov[id]; ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.lx, p.ly, id === r[0] ? 11 : 6, 0, 7); ctx.stroke(); }
    const c = prov[r[0]]; ctx.fillStyle = '#ff4fd8'; ctx.font = 'bold 13px system-ui'; ctx.fillText(String(i + 1), c.lx - 4, c.ly + 5);
  });
  if (on.landmarks) {
    ctx.textAlign = 'center';
    const lab = (t, x, y, size, col, italic) => { ctx.font = `${italic ? 'italic ' : ''}600 ${size}px Georgia, serif`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); };
    for (const l of cur.landmarks) {
      if (l.kind === 'range') lab(l.name, l.x, l.y, 15, '#f1e4c4');
      else if (l.kind === 'river') { const r = g.rivers.find(v => v.name === l.name); const q = r ? r.pts[Math.floor(r.pts.length * 0.45)] : l; lab(l.name, q.x, q.y - 6, 12, '#9fd6ff', true); }
      else if (l.kind === 'lake' || l.kind === 'inlandsea') lab(l.name, l.x, l.y, 12, '#bfe3ff', true);
      else if (['peninsula', 'islands', 'basin', 'isthmus', 'rivervalley'].includes(l.kind)) lab(l.name, l.x, l.y + 18, 12, '#ffe7a8');
      else if (l.kind === 'crossing' && on.connections) lab(l.name, l.x, l.y - 11, 11, '#ffd34d');
    }
    ctx.textAlign = 'start';
  }
  if (sel >= 0) {
    const p = prov[sel];
    for (const n of p.borders) { const q = prov[n], ok = p.neighbors.includes(n); line([{ x: p.lx, y: p.ly }, { x: q.lx, y: q.ly }], 2.5, ok ? '#7cff9a' : '#ff3b3b', ok ? [] : [4, 3]); }
    for (const n of p.neighbors) if (!p.borders.includes(n)) line([{ x: p.lx, y: p.ly }, { x: prov[n].lx, y: prov[n].ly }], 2.5, '#f4e04d', [6, 4]);
  }
}

// ------------------------------------------------------------------ report
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
function report() {
  const R = $('report');
  if (!cur) { R.innerHTML = '<h2>Validation</h2>' + (cands.rejected || []).map(x => `<div class="rule bad">#${x.attempt} ${esc(x.stage)}: ${esc(x.why)}</div>`).join(''); return; }
  const q = cur.quality, prov = cur.provinces;
  let h = `<h2>Quality</h2><div class="big">${q.score}</div>`;
  h += '<div class="cands">' + cands.map((c, i) => `<button data-c="${i}" class="${c === cur ? 'on' : ''}">attempt ${c.attempt}: ${c.quality.score}</button>`).join('') + '</div>';
  h += `<p style="color:var(--dim);margin:4px 0">The game keeps the best of ${GEO_CANDIDATES} valid candidates.${(cands.rejected || []).length ? ` Rejected: ${cands.rejected.map(x => `#${x.attempt} (${esc(x.why)})`).join(', ')}.` : ''}</p>`;
  for (const k in SCORE_LABELS) h += `<div class="score"><span>${SCORE_LABELS[k]}</span><div class="bar"><i style="width:${q.scores[k]}%"></i></div><b>${q.scores[k]}</b></div>`;
  h += '<h2>Hard rules</h2>' + q.rules.map(r => `<div class="rule ${r.ok ? 'ok' : 'bad'}">${esc(r.name)}${r.detail ? ` <small style="color:var(--dim)">${esc(r.detail)}</small>` : ''}</div>`).join('');
  const ter = {}, feat = {};
  for (const p of prov) { ter[p.terrain] = (ter[p.terrain] || 0) + 1; feat[p.feature] = (feat[p.feature] || 0) + 1; }
  const walls = cur.geo.walls.length, cross = {};
  for (const p of prov) for (const n in p.cross) cross[p.cross[n]] = (cross[p.cross[n]] || 0) + 0.5;
  h += `<h2>World</h2><table>
    <tr><th>Provinces</th><td>${prov.length} on ${cur.landmasses.length} landmass(es), ${cur.regions.length} regions, ${cur.seas.length} sea zones</td></tr>
    <tr><th>Terrain</th><td>${Object.entries(ter).map(([k, v]) => `${k} ${v}`).join(', ')}</td></tr>
    <tr><th>Reasons</th><td>${Object.entries(feat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}</td></tr>
    <tr><th>Movement</th><td>${Object.entries(cross).map(([k, v]) => `${k} ${v}`).join(', ')}; ${walls} border(s) closed by crests</td></tr></table>`;
  h += '<h2>Key crossings</h2><table><tr><th>Crossing</th><th>Traffic</th><th>Detour</th><th>Closed</th></tr>' + cur.strategy.crossings.map((k, i) =>
    `<tr class="lm" data-p="${k.a}"><td>${esc(k.name)} <small>${k.kind}</small></td><td>${k.flow}%</td><td>${k.detour >= 99 ? 'none' : '×' + k.detour}</td><td>${k.closed != null ? (k.cuts ? 'cuts off' : '+' + k.closed + '%') : ''}</td></tr>`).join('') + '</table>';
  const groups = { continental: 'Continental', regional: 'Regional', provincial: 'Provincial' };
  for (const sc in groups) {
    const ls = cur.landmarks.filter(l => l.scale === sc && l.kind !== 'crossing');
    if (!ls.length) continue;
    h += `<h2>${groups[sc]} landmarks</h2>` + ls.map(l => `<div class="lm" data-p="${l.provinces[0]}">${esc(l.name)} <small>${l.kind}${l.provinces.length > 1 ? ` · ${l.provinces.length} provinces` : ''}${l.passes && l.passes.length ? ` · ${l.passes.length} key pass(es)` : ''}</small></div>`).join('');
  }
  R.innerHTML = h;
  R.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { cur = cands[+b.dataset.c]; sel = -1; report(); draw(); }; });
  R.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => select(+b.dataset.p); });
}

function select(id) {
  sel = id; draw();
  const p = cur.provinces[id], reg = cur.regions[p.region], lm = cur.landmasses[p.landmass];
  const name = (n) => esc(cur.provinces[n].name);
  const walls = p.borders.filter(n => !p.neighbors.includes(n));
  const keys = cur.strategy.crossings.filter(k => k.a === id || k.b === id);
  const dep = Object.entries(p.deposits).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k} ${v}`)).join(', ') || 'none';
  $('info').innerHTML = `<b style="font:600 15px Georgia,serif;color:var(--gold)">${esc(p.name)}</b> · ${p.terrain} · <i>${esc(FEATURES[p.feature] || p.feature)}</i><br>
    ${esc(reg ? reg.name : '')} (${reg ? reg.type : ''}) · ${esc(lm ? lm.name : '')}${p.riverName ? ' · on the ' + esc(p.riverName) : ''}<br>
    elevation ${p.elev} · temperature ${p.temp} · rain ${p.rain} · capacity ${p.capacity} · area ${p.area}<br>
    value: ${Object.entries(p.value || {}).map(([k, v]) => `${VALUE_LABELS[k]} ${v}`).join(' · ')} · strategic ${p.strategic}<br>
    moves to: ${p.neighbors.map(n => name(n) + (p.cross[n] ? ` <small>(${p.cross[n]})</small>` : '')).join(', ')}<br>
    ${walls.length ? `borders but cannot cross: ${walls.map(name).join(', ')}<br>` : ''}
    ${keys.length ? `key crossing: ${keys.map(k => esc(k.name)).join(', ')}<br>` : ''}deposits: ${esc(dep)}${p.threat ? ` · threat: ${p.threat.kind}` : ''}${p.ruin ? ' · ruin' : ''}`;
}
function pick(e) {
  if (!cur) return;
  const cv = $('map'), r = cv.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) * cv.width / r.width), y = Math.floor((e.clientY - r.top) * cv.height / r.height);
  const p = cur.geo.cells[y * cur.geo.w + x];
  if (p >= 0) select(p); else { sel = -1; draw(); $('info').innerHTML = ''; }
}

// ------------------------------------------------------------------ batch
function batch() {
  const base = +$('seed').value || 0, size = $('size').value, topo = $('topo').value, prm = params(), B = $('batch');
  B.innerHTML = ''; let i = 0;
  const next = () => {
    if (i >= 12) { status(`Batch done: seeds ${base}–${base + 11}`); return; }
    const seed = base + i++;
    status(`Batch: seed ${seed} (${i}/12)…`);
    setTimeout(() => {
      const r = candidates(seed, size, topo, prm), fig = document.createElement('figure');
      if (r.out.length) {
        const w = r.out.reduce((a, b) => (b.quality.score > a.quality.score ? b : a)), cv = document.createElement('canvas'), sc = 4;
        cv.width = Math.floor(w.geo.w / sc); cv.height = Math.floor(w.geo.h / sc);
        paint(cv.getContext('2d'), w, { terrain: true, elevation: true }, sc);
        const low = Object.entries(w.quality.scores).sort((a, b) => a[1] - b[1])[0];
        fig.append(cv);
        fig.insertAdjacentHTML('beforeend', `<figcaption>seed ${seed} · <b>${w.quality.score}</b> · weakest: ${SCORE_LABELS[low[0]].toLowerCase()} ${low[1]}</figcaption>`);
        fig.onclick = () => { $('seed').value = seed; generate(); };
      } else fig.innerHTML = `<figcaption>seed ${seed}: no valid world</figcaption>`;
      B.append(fig); next();
    }, 10);
  };
  next();
}

setup();
