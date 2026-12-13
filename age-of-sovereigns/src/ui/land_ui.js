// LGS-01: the land in the province inspector, and the Province Atlas (Government window, key S).
import { ANCESTRIES, TERRAIN } from '../sim/data.js';
import { FAMILIES, BIOMES, SOILS, FEATURES, BLOCKERS, HISTORY, DESIGNATIONS, RARITY, landSeen, landRead, landHab,
  whyNotRemedy, suggestDesignation, isSterile } from '../sim/land.js';
import { slotCap } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const TIER_CLS = ['', 'tier1', 'tier2', 'tier3'];
const rarityChip = (t) => `<span class="chip ${t >= 2 ? 'good' : ''}" title="Rarity: about 55% of land is ordinary, 30% distinctive, 12% rare, 3% exceptional">${RARITY[t]}</span>`;
const word = (v, lo, hi, a, b, c) => (v < lo ? a : v > hi ? c : b);

export function landChip(state, civ, p) {
  const L = p.land;
  return L && landSeen(civ, p) ? BIOMES[L.biome].label : null;
}

// the overview's few lines: where the province lies and what it is
export function landOverview(state, civ, p) {
  const L = p.land; if (!L || !landSeen(civ, p)) return '';
  const R = state.envRegions?.[L.envRegion];
  const read = landRead(civ, p);
  const marks = read ? [...L.features.map(k => FEATURES[k].label), ...L.history.map(k => HISTORY[k].label)] : [];
  const blocks = read ? L.blockers.map(k => BLOCKERS[k].label) : [];
  return `<h3>The land ${read ? rarityChip(L.tier) : ''}</h3><ul class="facts">
    <li><i>◍</i><span><b>${esc(BIOMES[L.biome].label)}</b> in ${esc(R?.name || 'the wild')} (${esc(FAMILIES[L.family].label.toLowerCase())})</span></li>
    ${read ? `<li><i>⁂</i><span>${esc(SOILS[L.soil].label)} soil${marks.length ? ` · ${marks.map(esc).join(', ')}` : ''}</span></li>` : '<li><i>?</i><span class="muted">Survey it to learn its soil, features and past.</span></li>'}
    ${blocks.length ? `<li><i>✕</i><span class="bad">${blocks.map(esc).join(', ')} <button class="linkbtn" ${act('itab', { tab: 'land' })}>see the land</button></span></li>` : ''}</ul>`;
}

// the full reading: the Land tab of a surveyed province
export function landInspector(state, civ, p) {
  const L = p.land; if (!L) return '';
  const R = state.envRegions?.[L.envRegion], B = BIOMES[L.biome];
  const c = L.c;
  let h = `<h3>Environment ${rarityChip(L.tier)}</h3>
    <p class="small"><b>${esc(B.label)}</b>, ${esc(FAMILIES[L.family].label.toLowerCase())}, in <b>${esc(R?.name || '—')}</b> (${R ? R.provs.length : 0} province${R?.provs.length === 1 ? '' : 's'}). ${esc(B.text || FAMILIES[L.family].text)}</p>
    <dl class="kv"><dt>Elevation</dt><dd>${word(c.elev, 25, 60, 'low', 'middling', 'high')} (${c.elev})</dd>
    <dt>Warmth</dt><dd>${word(c.temp, 25, 65, 'cold', 'mild', 'hot')} (${c.temp})</dd>
    <dt>Rain</dt><dd>${word(c.rain, 30, 65, 'dry', 'moderate', 'wet')} (${c.rain})${p.river ? ' · river' : ''}${p.coastal ? ' · coast' : ''}</dd>
    <dt>Soil</dt><dd class="${L.soil === 'sterile' ? 'bad' : L.soil === 'rich' ? 'good' : ''}">${esc(SOILS[L.soil].label)}${SOILS[L.soil].farm ? ` (${SOILS[L.soil].farm > 0 ? '+' : ''}${SOILS[L.soil].farm} field)` : ''}${isSterile(p) ? ' — permanent: the land can be survived, not restored' : ''}</dd></dl>`;
  // developable land: room for each district kind, with the terrain's own share
  const room = ['farm', 'forest', 'quarry', 'mine', 'stud'].map(t => [t, slotCap(state, civ, p, t)]);
  const base = TERRAIN[p.terrain];
  const NOUN = { farm: 'fields', forest: 'forest districts', quarry: 'quarries', mine: 'mines', stud: 'studs' };
  h += `<h3>Developable land</h3><p class="small">${room.map(([t, n]) => `${NOUN[t]} <b>${n >= 99 ? '—' : n}</b>`).join(' · ')}</p>
    <p class="small muted">The terrain gives ${base.farm} field${base.farm === 1 ? '' : 's'}, ${base.forest} forest and ${base.quarry} quarr${base.quarry === 1 ? 'y' : 'ies'}; the river, the soil, the features and the blockers below change that, each once.</p>`;
  // habitability per people
  const peoples = Object.keys(ANCESTRIES).map(a => [a, Math.max(10, ANCESTRIES[a].hab[p.terrain] + landHab(p, a))]).sort((x, y) => y[1] - x[1]);
  const own = p.pop?.ancestry;
  h += `<h3>Habitability</h3><p class="small">${peoples.map(([a, v]) => `<span class="${a === own ? 'good' : ''}">${esc(ANCESTRIES[a].plural)} ${v}</span>`).join(' · ')}</p>`;
  const list = (title, keys, T, extra = () => '') => keys.length ? `<h3>${title}</h3><ul class="facts">${keys.map(k => `<li class="${TIER_CLS[T[k].tier]}"><i>${T[k].tier >= 3 ? '✦' : T[k].tier === 2 ? '◆' : '◇'}</i><span><b>${esc(T[k].label)}</b>. ${esc(T[k].text)}${extra(k)}</span></li>`).join('')}</ul>` : '';
  h += list('Features', L.features, FEATURES);
  const deposits = [p.deposits?.copper && `copper ×${p.deposits.copper}`, p.deposits?.tin && 'tin', p.deposits?.iron && `iron ×${p.deposits.iron}`, p.deposits?.stone && 'building stone',
    civ.coalSeen?.[p.id] && p.deposits?.coal && `coal ×${p.deposits.coal}`, civ.manaSeen?.[p.id] && p.deposits?.mana && `leyline crystal ×${p.deposits.mana}`].filter(Boolean);
  if (deposits.length) h += `<p class="small">Deposits: ${deposits.join(', ')}.</p>`;
  h += list('Restrictions', L.blockers, BLOCKERS, (k) => {
    const Rm = BLOCKERS[k].remedy;
    if (!Rm) return ' <span class="muted">(permanent)</span>';
    if (L.work?.blocker === k) return ` <span class="good">${esc(Rm.label)}: ${Math.max(0, L.work.days)} days left.</span>`;
    if (p.owner !== civ.id) return '';
    const why = whyNotRemedy(state, civ, p, k);
    const cost = Object.entries(Rm.cost).map(([r, v]) => `${v} ${r}`).join(', ') + (Rm.troops ? `, ${Rm.troops} soldiers${Rm.losses ? ` (about ${Rm.losses} lost)` : ''}` : '');
    return `<br><button class="btn" ${why ? `disabled title="${esc(why)}"` : ''} ${act('land', { op: 'remedy', prov: p.id, blocker: k })}>${esc(Rm.label)}</button> <span class="small muted">${esc(cost)}, ${Rm.days} days. ${esc(Rm.text)}${Rm.loses?.some(f => L.features.includes(f)) ? ` Loses: ${Rm.loses.filter(f => L.features.includes(f)).map(f => FEATURES[f].label.toLowerCase()).join(', ')}.` : ''}</span>`;
  });
  h += list('The old world', L.history, HISTORY);
  if (L.cleared?.length) h += `<p class="small muted">Cleared: ${L.cleared.map(k => BLOCKERS[k].label.toLowerCase()).join(', ')}.</p>`;
  // designation: what the council and the court build here first
  const sug = suggestDesignation(state, civ, p, (t) => slotCap(state, civ, p, t));
  if (p.owner === civ.id && p.settlement) {
    h += `<h3>Calling</h3><p class="small">The land suggests: <b>${esc(DESIGNATIONS[sug].label)}</b>. A calling steers what the council builds here first; it changes no output.</p>
      <div class="row">${Object.entries(DESIGNATIONS).map(([id, D]) => `<button class="btn ${L.designation === id ? 'on' : ''}" ${act('land', { op: 'designate', prov: p.id, value: L.designation === id ? null : id })} title="Builds first: ${esc(D.builds.join(', '))}">${esc(D.label)}</button>`).join('')}</div>`;
  } else if (sug) h += `<p class="small muted">Suited to be a ${esc(DESIGNATIONS[sug].label.toLowerCase())}.</p>`;
  return h;
}

// ------------------------------------------------------------------ Province Atlas
export const atlas = { q: '', sort: 'rarity', dir: -1, family: '' };
const COLS = [['name', 'Province'], ['biome', 'Land'], ['soil', 'Soil'], ['fields', 'Fields'], ['rarity', 'Rarity'], ['marks', 'Features']];
function rowsOf(state, civ) {
  const SO = { sterile: 0, thin: 1, fair: 2, rich: 3 };
  return state.provinces.filter(p => p.land && landSeen(civ, p)).map(p => {
    const L = p.land, read = landRead(civ, p);
    const marks = read ? [...L.history.map(k => HISTORY[k].label), ...L.features.map(k => FEATURES[k].label), ...L.blockers.map(k => '✕ ' + BLOCKERS[k].label)] : [];
    return {
      p, name: p.name, region: state.envRegions[L.envRegion]?.name || '', family: L.family, biome: BIOMES[L.biome].label,
      soil: read ? SOILS[L.soil].label : '?', soilN: read ? SO[L.soil] : -1, fields: read ? slotCap(state, civ, p, 'farm') : -1,
      rarity: read ? L.tier : -1, marks: marks.join(', '), owner: p.owner == null ? '' : state.civs[p.owner].short,
    };
  });
}
export function atlasRows(state) {
  const civ = state.civs[state.playerCiv];
  const q = atlas.q.trim().toLowerCase();
  let rows = rowsOf(state, civ).filter(r => (!atlas.family || r.family === atlas.family) &&
    (!q || [r.name, r.region, r.biome, r.soil, r.marks, r.owner, FAMILIES[r.family].label].some(s => s.toLowerCase().includes(q))));
  const key = atlas.sort === 'soil' ? 'soilN' : atlas.sort;
  rows.sort((a, b) => (typeof a[key] === 'number' ? a[key] - b[key] : String(a[key]).localeCompare(String(b[key]))) * atlas.dir || a.name.localeCompare(b.name));
  if (!rows.length) return `<tr><td colspan="${COLS.length}" class="muted">No known province matches.</td></tr>`;
  return rows.map(r => `<tr class="click" ${act('goto', { prov: r.p.id, tab: landRead(civ, r.p) ? 'land' : null })}><td><b>${esc(r.name)}</b>${r.owner ? `<br><span class="small muted">${esc(r.owner)}</span>` : ''}</td><td>${esc(r.biome)}<br><span class="small muted">${esc(r.region)}</span></td><td>${esc(r.soil)}</td><td class="num">${r.fields < 0 ? '?' : r.fields}</td><td>${r.rarity < 0 ? '<span class="muted">?</span>' : esc(RARITY[r.rarity])}</td><td class="small">${esc(r.marks)}</td></tr>`).join('');
}
export function atlasPanel(state) {
  const civ = state.civs[state.playerCiv];
  const regions = (state.envRegions || []).filter(R => R.provs.some(id => landSeen(civ, state.provinces[id])));
  if (!state.envRegions) return '<p class="muted">This world has no atlas.</p>';
  const known = state.provinces.filter(p => p.land && landSeen(civ, p)), read = known.filter(p => landRead(civ, p));
  let h = `<p class="small">${known.length} provinces known, ${read.length} surveyed, in ${regions.length} environmental regions. Exploring shows a province's biome and region; a survey reads its soil, features, restrictions and past.</p>`;
  const H = state.prehistory;
  const seenMetro = H?.metropolis != null && landRead(civ, state.provinces[H.metropolis]);
  if (H) h += `<p class="small">${seenMetro ? `<b>The old world.</b> ${H.lore.map(esc).join(' ')}` : '<span class="muted">The old world left traces in the land. Survey widely to read its story.</span>'}</p>`;
  h += `<div class="row"><input type="search" data-atlas="q" placeholder="Search: name, region, biome, feature…" value="${esc(atlas.q)}" aria-label="Search the atlas" style="flex:1;min-width:160px">
    <select data-act="atlasFamily" aria-label="Environmental family"><option value="">All families</option>${Object.entries(FAMILIES).map(([id, F]) => `<option value="${id}" ${atlas.family === id ? 'selected' : ''}>${esc(F.label)}</option>`).join('')}</select></div>`;
  h += `<div class="tablewrap"><table class="tbl atlas"><thead><tr>${COLS.map(([k, label]) => `<th><button class="linkbtn" ${act('atlasSort', { sort: k })}>${esc(label)}${atlas.sort === k ? (atlas.dir < 0 ? ' ▾' : ' ▴') : ''}</button></th>`).join('')}</tr></thead><tbody id="atlas-rows">${atlasRows(state)}</tbody></table></div>`;
  h += `<h3>Regions</h3><ul class="facts">${regions.map(R => `<li><i>◍</i><span><b>${esc(R.name)}</b> · ${esc(FAMILIES[R.family].label.toLowerCase())}, ${R.provs.length} province${R.provs.length === 1 ? '' : 's'}</span></li>`).join('')}</ul>`;
  return h;
}
export function atlasSort(k) {
  if (atlas.sort === k) atlas.dir = -atlas.dir;
  else { atlas.sort = k; atlas.dir = k === 'name' || k === 'region' || k === 'biome' || k === 'owner' ? 1 : -1; }
}
