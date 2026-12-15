import { rc, RC } from './input.js';
// Title screen, realm creation and the opening scene. The pictures are painted procedurally on
// a canvas (no image files): a dusk landscape with the ruins of the old world and, in the opening
// scene, the player's own banner over their capital.

import { ageStarts } from '../sim/ages.js';
import { storyView } from '../sim/origins.js';
import { ANCESTRIES, HERALDRY, ORIGINS, PLAYER_COLORS, START, DIVISIONS, SHIELDS, TINCTURES, sanitizeArms, AUTHORITIES, CIVICS, GOV } from '../sim/data.js';
import { sanitizeGovernment } from '../sim/government.js';
import { effectText } from './gov_ui.js';
import { armsSVG, drawArms } from './heraldry.js';
import { newGame } from '../sim/sim.js';
import { prebuildWorld, storeGeo } from './prebuild.js';
import { clearGeoCache } from '../sim/geocache.js';
import { CIV_DEFS, civCountFor } from '../sim/worldgen.js';
import { TOPOLOGIES, TOPOLOGY_ORDER } from '../sim/geography.js';
import { companiesOf } from '../sim/ops.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const RULERS = Object.fromEntries(Object.entries(ANCESTRIES).map(([k, a]) => [k, a.rulers]));
const SUFFIX = Object.fromEntries(Object.entries(ANCESTRIES).map(([k, a]) => [k, a.forms]));
const PLACES = Object.fromEntries(Object.entries(ANCESTRIES).map(([k, a]) => [k, a.places]));

let opts = null;
let draft = null;

const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const COLORS = [...new Set([...CIV_DEFS.map(d => d.color), ...PLAYER_COLORS])];

export function frontOpen() {
  return !$('#home').hidden || !$('#create').hidden || !$('#intro').hidden;
}

export function initFront(o) {
  opts = o;
  $('#home-new').onclick = () => openCreate();
  $('#home-load').onclick = () => { opts.onLoad(); };
  $('#home-settings').onclick = () => { opts.onSettings(); };
  $('#home-help').onclick = () => { $('#help').hidden = false; };
  $('#create-back').onclick = () => showHome();
  $('#create').addEventListener('click', onCreateClick);
  $('#create').addEventListener('input', onCreateInput);
  window.addEventListener('resize', () => {
    if (!$('#home').hidden) paintScene($('#home-art'), { seed: 7, wide: true });
    if (!$('#intro').hidden && lastIntro) paintScene($('#intro-art'), lastIntro);
  });
  window.addEventListener('keydown', (e) => {
    const overlay = !$('#help').hidden || !$('#slots').hidden || !$('#settings').hidden;
    if (!$('#home').hidden && !overlay && /^Digit[1-4]$/.test(e.code)) {
      $(['#home-new', '#home-load', '#home-settings', '#home-help'][+e.code.slice(5) - 1]).click(); return;
    }
    if (e.code !== 'Escape') return;
    if (!$('#slots').hidden || !$('#settings').hidden) { $('#slots').hidden = true; $('#settings').hidden = true; return; }
    if (!$('#help').hidden && frontOpen()) { $('#help').hidden = true; return; }
    if (!$('#create').hidden) showHome();
  });
}

function hideAll() { $('#home').hidden = true; $('#create').hidden = true; $('#intro').hidden = true; }

export function showHome() {
  hideAll();
  $('#home').hidden = false;
  const last = opts.lastSave();
  $('#home-last').hidden = !last;
  if (last) $('#home-last').textContent = `Last saved: ${last.title || 'a realm'}${last.sub ? ', ' + last.sub : ''}. Load Game to continue.`;
  paintScene($('#home-art'), { seed: 7, wide: true });
}

// ------------------------------------------------------------------ realm creation
function presetDraft(slot) {
  const d = CIV_DEFS[slot];
  return {
    slot, name: d.name, short: d.short, ruler: rnd(RULERS[d.ancestry]), ancestry: d.ancestry,
    color: d.color, heraldry: d.heraldry, origin: 'first_kingdom', seed: String(Math.floor(Math.random() * 99999) + 1),
    arms: sanitizeArms(d.arms, d.heraldry),
    authority: d.authority || 'hereditary_monarchy', civics: [...(d.civics || [])],
  };
}

function openCreate() {
  hideAll();
  if (!draft) draft = presetDraft(0);
  $('#create').hidden = false;
  renderCreate();
}

// WGN-01: the shape of the world (Classic is the original single landmass)
const TOPO_CHOICES = [...TOPOLOGY_ORDER.map(k => [k, TOPOLOGIES[k].label, TOPOLOGIES[k].text]), ['classic', 'Classic', 'The original world: one landmass, terrain scattered by province, as in the first chronicles.']];
const topoOf = (d) => d.topology || 'continents';
const SIZE_CHOICES = [['small', 'Small', '30 provinces, 4 realms: a quick game.'], ['standard', 'Standard', '64 provinces, 16 seas, 4 realms.'], ['vertical', 'Grand', '150 provinces, 25 seas, 8 realms: the full campaign, around 150 years.']];
const sizeOf = (d) => d.size || opts.mapSize() || 'standard';
const courtsFor = (d) => CIV_DEFS.slice(0, civCountFor(sizeOf(d)));
function renderCreate() {
  const d = draft;
  if (d.slot >= courtsFor(d).length) { const keep = d; draft = presetDraft(0); Object.assign(draft, { seed: keep.seed, origin: keep.origin, size: keep.size, years: keep.years, crisis: keep.crisis, sandbox: keep.sandbox, aiSkill: keep.aiSkill, peoples: keep.peoples, topology: keep.topology }); return renderCreate(); }
  const A = ANCESTRIES[d.ancestry];
  $('#create-form').innerHTML = `
    <div class="fset"><h4>Start position</h4>
      <div class="presets">${courtsFor(d).map((c, i) => `<button class="${d.slot === i ? 'on' : ''}" data-preset="${i}" title="Take the place of ${esc(c.name)} on the map"><i style="background:${c.color}"></i>${esc(c.short)}</button>`).join('')}</div>
      <p class="small muted">Your realm takes this court's place on the map. The other ${courtsFor(d).length - 1} remain your rivals.</p></div>
    <div class="fset"><h4>Name and ruler</h4>
      <div class="fields">
        <label>Realm<input id="f-name" maxlength="40" value="${esc(d.name)}" autocomplete="off"></label>
        <label>Short name<input id="f-short" maxlength="16" value="${esc(d.short)}" autocomplete="off"></label>
        <label>Ruler<input id="f-ruler" maxlength="40" value="${esc(d.ruler)}" autocomplete="off"></label>
        <label>&nbsp;<button class="ghost" data-roll="names" type="button">Suggest names ⚄</button></label>
      </div></div>
    <div class="fset"><h4>People</h4>
      <div class="cards">${Object.entries(ANCESTRIES).map(([k, a]) => `<button class="${d.ancestry === k ? 'on' : ''}" data-anc="${k}"><b>${a.plural}</b><span>${esc(a.note)} Growth ${(a.growth * 100).toFixed(1)}% a year; at home on ${Object.entries(a.hab).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([t]) => t).join(' and ')}. First callings: ${(a.classes || ['warrior', 'ranger']).join(' and ')}.</span></button>`).join('')}</div></div>
    <div class="fset"><h4>Origin · a story</h4>
      <p class="sub">An opening questline of three chapters, a starting situation on the map, and a legacy chosen at its end.</p>
      <div class="cards">${Object.entries(ORIGINS).filter(([, o]) => o.story).map(([k, o]) => `<button class="${d.origin === k ? 'on' : ''}" data-origin="${k}"><b>${o.mystery ? "🔮" : "📜"} ${esc(o.label)}</b><span>${esc(o.desc)}</span></button>`).join('')}</div>
      <p class="sub">Or a starting tradition: a bonus, no story.</p>
      <div class="cards">${Object.entries(ORIGINS).filter(([, o]) => !o.story).map(([k, o]) => `<button class="${d.origin === k ? 'on' : ''}" data-origin="${k}"><b>${esc(o.label)}</b><span>${esc(o.desc)}</span></button>`).join('')}</div></div>
    <div class="fset"><h4>Government</h4>
      <div class="cards">${Object.entries(AUTHORITIES).map(([k, a]) => `<button class="${d.authority === k ? 'on' : ''}" data-auth="${k}"><b>${esc(a.label)}</b><span>${esc(a.desc)}</span></button>`).join('')}</div>
      <p class="sub">Civics: choose ${GOV.slots} (${d.civics.length} chosen)</p>
      <div class="chips">${Object.entries(CIVICS).map(([k, c]) => { const ok = sanitizeGovernment(d.authority, [...d.civics.filter(x => x !== k), k]).civics.includes(k); const on = d.civics.includes(k); return `<button class="chip ${on ? 'on' : ''}" data-civic="${k}" ${!on && (!ok || d.civics.length >= GOV.slots) ? 'disabled' : ''} title="${esc(c.desc + ' ' + effectText(c.bonus))}">${esc(c.label)}</button>`; }).join('')}</div>
      ${d.civics.map(k => `<p class="small muted"><b>${esc(CIVICS[k].label)}</b>: ${esc(CIVICS[k].desc)}</p>`).join('')}</div>
    <div class="fset"><h4>Colours and arms <button class="ghost tiny" data-roll="arms" type="button">Random arms ⚄</button></h4>
      <p class="sub">Field colour</p>
      <div class="swatches">${COLORS.map(c => `<button class="${d.color === c ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <p class="sub">Charge</p>
      <div class="charges">${Object.entries(HERALDRY).map(([k, g]) => `<button class="${d.arms.charge === k ? 'on' : ''}" data-arms="${k}" aria-label="${k}" title="${k}">${g}</button>`).join('')}</div>
      <p class="sub">Division</p>
      <div class="divs">${Object.entries(DIVISIONS).map(([k, label]) => `<button class="${d.arms.division === k ? 'on' : ''}" data-div="${k}" title="${label}" aria-label="${label}">${armsSVG(d.color, { ...d.arms, division: k, charge: '' }, 40)}<span>${label}</span></button>`).join('')}</div>
      <div class="armsrow">
        <div><p class="sub">Second tincture</p><div class="swatches sm">${Object.entries(TINCTURES).map(([k, c]) => `<button class="${d.arms.tincture === k ? 'on' : ''}" data-tinc="${k}" style="background:${c}" title="${k}" aria-label="${k}"></button>`).join('')}</div></div>
        <div><p class="sub">Charge colour</p><div class="swatches sm">${Object.entries(TINCTURES).map(([k, c]) => `<button class="${d.arms.chargeColor === k ? 'on' : ''}" data-chc="${k}" style="background:${c}" title="${k}" aria-label="${k}"></button>`).join('')}</div></div>
      </div>
      <p class="sub">Shield</p>
      <div class="shapes">${Object.entries(SHIELDS).map(([k, label]) => `<button class="${d.arms.shape === k ? 'on' : ''}" data-shape="${k}" title="${label}">${armsSVG(d.color, { ...d.arms, shape: k }, 38)}<span>${label}</span></button>`).join('')}</div>
      <div class="fields" style="margin-top:10px"><label>Motto<input id="f-motto" maxlength="48" value="${esc(d.arms.motto)}" placeholder="e.g. Through fire, the dawn" autocomplete="off"></label></div></div>
    <div class="fset"><h4>World</h4>
      <div class="seedrow"><label class="small muted" for="f-seed">Seed</label><input id="f-seed" inputmode="numeric" maxlength="9" value="${esc(d.seed)}"><button data-roll="seed" type="button" aria-label="Random seed">⚄</button><span class="small muted">The same seed makes the same world.</span></div>
      <p class="sub">Size</p>
      <div class="presets">${SIZE_CHOICES.map(([k, l, t]) => `<button class="${sizeOf(d) === k ? 'on' : ''}" data-size="${k}" title="${t}" type="button">${l}</button>`).join('')}</div>
      <p class="small muted">${SIZE_CHOICES.find(x => x[0] === sizeOf(d))[2]}</p>
      <p class="sub">Shape of the world</p>
      <div class="presets">${TOPO_CHOICES.map(([k, l, t]) => `<button class="${topoOf(d) === k ? 'on' : ''}" data-topo="${k}" title="${esc(t)}" type="button">${l}</button>`).join('')}</div>
      <p class="small muted">${esc(TOPO_CHOICES.find(x => x[0] === topoOf(d))[2])}</p>
      <p class="sub">Rival peoples</p>
      <div class="presets">${[['mixed', 'Mixed peoples', 'Each rival court may be of any people: elves, orcs, halflings, lizardfolk, gnomes, goblins, centaurs, minotaurs, drakari, lynari, murrik, naga, vashkar, corvani, thurgar, skethari, humans or dwarves.'], ['classic', 'Classic', 'Two human and two dwarven courts, as in the first chronicles.']].map(([k, l, t]) => `<button class="${(d.peoples || 'mixed') === k ? 'on' : ''}" data-peoples="${k}" title="${t}" type="button">${l}</button>`).join('')}</div>
      <p class="sub">Closing year</p>
      <div class="presets">${[[60, 'Year 60'], [100, 'Year 100'], [150, 'Year 150'], [300, 'Year 300'], [0, 'None']].map(([y, l]) => `<button class="${(d.years ?? 100) === y ? 'on' : ''}" data-years="${y}" type="button" title="${y ? `In year ${y} the chronicle weighs the realms if no Grand Ambition has decided the age. You may play on. The five world ages begin in years ${ageStarts({ closure: { targetYear: y } }).slice(1).join(', ')}.` : 'Play until a Grand Ambition decides the age. The five world ages follow the Standard 300-year calendar.'}">${l}</button>`).join('')}</div>
      <p class="sub">Regional crisis</p>
      <div class="presets">${[[true, 'On'], [false, 'Off']].map(([v, l]) => `<button class="${(d.crisis ?? true) === v ? 'on' : ''}" data-crisis="${v}" type="button" title="${v ? 'Years in, a hidden danger wakes somewhere in the world.' : 'No regional crisis.'}">${l}</button>`).join('')}</div>
      <p class="sub">Rival courts</p>
      <div class="presets">${[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([v, l]) => `<button class="${(d.aiSkill || 'normal') === v ? 'on' : ''}" data-aiskill="${v}" type="button" title="${{ easy: 'The other courts review their plans every two years and misread others badly.', normal: 'The other courts review their plans each year.', hard: 'The other courts review their plans twice a year and read others closely. None of them is given anything you are not.' }[v]}">${l}</button>`).join('')}</div>
      <p class="sub">The Reckoning</p>
      <div class="presets">${[[false, 'The world is tested'], [true, 'Sandbox']].map(([v, l]) => `<button class="${!!d.sandbox === v ? 'on' : ''}" data-sandbox="${v}" type="button" title="${v ? 'The omens come, but in the last age the seals hold: no world crisis rises.' : 'In the last age one of three hidden dangers rises against the whole world.'}">${l}</button>`).join('')}</div></div>`;
  renderPreview();
  void A;
}

function renderPreview() {
  const d = draft;
  const A = ANCESTRIES[d.ancestry], O = ORIGINS[d.origin];
  $('#create-preview').innerHTML = `
    <div class="banner"><div class="banner__arms">${armsSVG(d.color, d.arms, 118)}</div>
      <div><b>${esc(d.name || 'Unnamed realm')}</b><span>${esc(d.ruler || 'A ruler without a name')}</span><span>${A.label} realm · ${esc(O.label)}</span><span>${esc(AUTHORITIES[d.authority].label)}${d.civics.length ? ' · ' + d.civics.map(k => esc(CIVICS[k].label)).join(', ') : ''}</span>${d.arms.motto ? `<i class="motto">“${esc(d.arms.motto)}”</i>` : ''}</div></div>
    <dl class="kv">
      <dt>Capital</dt><dd>one town, ~${(START.capitalPop + 500).toLocaleString('en')}</dd>
      <dt>Known land</dt><dd>the capital only</dd>
      <dt>Soldiers</dt><dd>${(START.troops + (O.troops || 0)).toLocaleString('en')}</dd>
      <dt>Adventurers</dt><dd>${O.adventurer ? 4 : 3}, in one company</dd>
      <dt>Rivals</dt><dd>${courtsFor(d).filter((c, i) => i !== d.slot).map(c => esc(c.short)).join(', ')}</dd></dl>
    <p class="small muted">${esc(O.desc)}</p>
    <p class="small muted">Everything beyond your walls is unknown. Send your surveyors out, claim and settle the land, and find what the old world left behind.</p>
    <div class="go"><button class="solid" id="create-begin">Found the realm</button></div>`;
}

function onCreateClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = draft;
  if (b.id === 'create-begin') return begin();
  if (b.dataset.preset !== undefined) { draft = presetDraft(+b.dataset.preset); Object.assign(draft, { seed: d.seed, origin: d.origin, size: d.size, years: d.years, crisis: d.crisis, sandbox: d.sandbox, aiSkill: d.aiSkill, peoples: d.peoples, topology: d.topology }); return renderCreate(); }
  if (b.dataset.size) { d.size = b.dataset.size; if (d.size === 'vertical' && (d.years ?? 100) === 100) d.years = 150; return renderCreate(); }
  if (b.dataset.topo) { d.topology = b.dataset.topo; return renderCreate(); }
  if (b.dataset.years) { d.years = +b.dataset.years; return renderCreate(); }
  if (b.dataset.sandbox) { d.sandbox = b.dataset.sandbox === 'true'; return renderCreate(); }
  if (b.dataset.aiskill) { d.aiSkill = b.dataset.aiskill; return renderCreate(); }
  if (b.dataset.crisis) { d.crisis = b.dataset.crisis === 'true'; return renderCreate(); }
  if (b.dataset.peoples) { d.peoples = b.dataset.peoples; return renderCreate(); }
  if (b.dataset.anc) { d.ancestry = b.dataset.anc; if (!RULERS[d.ancestry].includes(d.ruler)) d.ruler = rnd(RULERS[d.ancestry]); return renderCreate(); }
  if (b.dataset.origin) { d.origin = b.dataset.origin; return renderCreate(); }
  if (b.dataset.auth) { d.authority = b.dataset.auth; d.civics = sanitizeGovernment(d.authority, d.civics).civics; return renderCreate(); }
  if (b.dataset.civic) { const k = b.dataset.civic; d.civics = d.civics.includes(k) ? d.civics.filter(x => x !== k) : sanitizeGovernment(d.authority, [...d.civics, k]).civics; return renderCreate(); }
  if (b.dataset.color) { d.color = b.dataset.color; return renderCreate(); }
  if (b.dataset.arms) { d.heraldry = d.arms.charge = b.dataset.arms; return renderCreate(); }
  if (b.dataset.div) { d.arms.division = b.dataset.div; return renderCreate(); }
  if (b.dataset.tinc) { d.arms.tincture = b.dataset.tinc; return renderCreate(); }
  if (b.dataset.chc) { d.arms.chargeColor = b.dataset.chc; return renderCreate(); }
  if (b.dataset.shape) { d.arms.shape = b.dataset.shape; return renderCreate(); }
  if (b.dataset.roll === 'arms') {
    const metals = ['or', 'argent'], all = Object.keys(TINCTURES);
    const tinc = rnd(Math.random() < 0.7 ? metals : all);
    d.arms = { ...d.arms, charge: rnd(Object.keys(HERALDRY)), division: rnd(Object.keys(DIVISIONS)), tincture: tinc, chargeColor: rnd(metals.filter(m => m !== tinc).concat(tinc === 'sable' ? ['or'] : ['sable'])), shape: rnd(Object.keys(SHIELDS)) };
    d.heraldry = d.arms.charge; d.color = rnd(COLORS);
    return renderCreate();
  }
  if (b.dataset.roll === 'seed') { d.seed = String(Math.floor(Math.random() * 99999) + 1); return renderCreate(); }
  if (b.dataset.roll === 'names') {
    const place = rnd(PLACES[d.ancestry]);
    d.name = `${rnd(SUFFIX[d.ancestry])} ${place}`; d.short = place; d.ruler = rnd(RULERS[d.ancestry]);
    return renderCreate();
  }
}

function onCreateInput(e) {
  const t = e.target, d = draft;
  if (t.id === 'f-name') d.name = t.value;
  else if (t.id === 'f-short') d.short = t.value;
  else if (t.id === 'f-ruler') d.ruler = t.value;
  else if (t.id === 'f-seed') d.seed = t.value.replace(/\D/g, '');
  else if (t.id === 'f-motto') d.arms.motto = t.value;
  else return;
  renderPreview();
}

// a quiet overlay while the world is made (the page stays responsive: the work is in workers)
export function busy(text) {
  let el = document.getElementById('busy');
  if (!text) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'busy'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(10,9,7,.62);color:#e9dfc8;font:500 18px Spectral,Georgia,serif;letter-spacing:.02em';
    document.body.append(el);
  }
  el.textContent = text;
}
const SHAPING = ['Raising the mountains…', 'Filling the seas…', 'Tracing the rivers…', 'Drawing the provinces…', 'Finding the passes…', 'Weighing the land…'];

let beginning = false;
async function begin() {
  if (beginning) return;
  const d = draft;
  const name = d.name.trim() || 'New Realm';
  const short = (d.short.trim() || name.split(' ').pop()).slice(0, 16);
  const seed = parseInt(d.seed, 10) || 1;
  let g;
  beginning = true;
  try {
    const topo = topoOf(d);
    if (topo && topo !== 'classic') {
      busy(SHAPING[0]);
      await prebuildWorld(seed, sizeOf(d), topo, (n) => busy(SHAPING[Math.min(SHAPING.length - 1, n)]));
      busy('Founding the realms…');
      await new Promise(r => setTimeout(r, 20));
    }
    g = newGame(seed, { mapSize: sizeOf(d), topology: topoOf(d), peoples: d.peoples || 'mixed', campaignYears: d.years ?? 100, crisis: d.crisis ?? true, sandbox: !!d.sandbox, aiSkill: d.aiSkill || 'normal', playerCiv: d.slot, faction: { name, short, ruler: d.ruler.trim(), ancestry: d.ancestry, color: d.color, heraldry: d.arms.charge, arms: d.arms, origin: d.origin, authority: d.authority, civics: d.civics } });
  } catch (e) {
    // the generator gives up after a bounded number of attempts and says why
    busy(null); clearGeoCache(); beginning = false;
    window.alert(`${e.message}\n\nTry another seed, size or shape of world.`);
    return;
  }
  busy(null); clearGeoCache(); beginning = false;
  storeGeo(g.state, g.geo);
  hideAll();
  opts.onNew(g);
}

// ------------------------------------------------------------------ the opening scene
let lastIntro = null;
export function showIntro(state, onDone) {
  const m = state.civs[state.playerCiv];
  const cap = state.provinces[m.capital];
  const k = companiesOf(state, m.id)[0];
  const rivals = state.civs.filter(c => c !== m).length;
  const A = ANCESTRIES[m.ancestry];
  const O = m.origin ? ORIGINS[m.origin] : null;
  lastIntro = { seed: state.seed, color: m.color, arms: m.arms, dwarf: m.ancestry === 'dwarf' || m.ancestry === 'orc' };
  $('#intro-text').innerHTML = `
    <p class="eyebrow">Year 1 · Age of Embers</p>
    <div class="intro__h">${armsSVG(m.color, m.arms, 64)}<div><h2 id="intro-title">${esc(m.name)}</h2>${m.arms && m.arms.motto ? `<i class="motto">“${esc(m.arms.motto)}”</i>` : ''}</div></div>
    <p class="lore">The old world ended in the Sundering. Its cities fell silent, its roads were lost and its magic passed into rumour. Four generations on, the survivors are building again. Whoever restarts the engines of the old world will own the age.</p>
    <p>${m.ruler ? `<b>${esc(m.ruler)}</b> rules` : 'You rule'} <b>${esc(cap.name)}</b>, a ${A.label.toLowerCase()} town of about ${Math.round(cap.pop.civilians / 1000)},000 people on the ${cap.terrain}${cap.river ? ' beside a river' : ''}. No map survived the dark years: beyond your walls, every valley is unknown. Somewhere out there ${rivals} other courts are rising, and the ruins of the ancients still hold their secrets.${O ? ` ${esc(O.desc.split('. ')[0].replace(/\.$/, ''))}.` : ''}</p>
    ${storyIntro(state, m)}
    <ul class="intro__steps">
      <li><b>Explore</b>${RC} the dark land around ${esc(cap.name)} to send the Royal Surveyors.</li>
      <li><b>Expand</b>Claim surveyed land with Authority, then found villages with settlers from your capital.</li>
      <li><b>Delve</b>${k ? esc(k.name) : 'Your company'} can enter the ruins (◈) your surveyors find.</li>
    </ul>
    <div class="intro__go"><span class="small muted">The game is paused. Press Space when you are ready.</span><button class="solid" id="intro-go">Take up the crown</button></div>`;
  $('#intro').hidden = false;
  paintScene($('#intro-art'), lastIntro);
  $('#intro-go').onclick = () => { $('#intro').hidden = true; onDone && onDone(); };
  $('#intro-go').focus();
}

// ASP-1: a story origin's opening: its tale and the first chapter's objectives
function storyIntro(state, m) {
  const v = storyView(state, m);
  if (!v) return '';
  return `<div class="intro__story"><h3>${esc(v.title)}</h3><p class="lore">${esc(v.intro)}</p>
    <p><b>Chapter I · ${esc(v.chTitle)}.</b> ${esc(v.chText)}</p>
    <ul class="story__steps">${v.steps.map(x => `<li><i>○</i><span>${esc(x.text)}</span></li>`).join('')}</ul>
    <p class="small muted">The story is optional and can be set aside in the Chronicle window (Story tab).</p></div>`;
}

// ------------------------------------------------------------------ procedural paintings
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function paintScene(canvas, o) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(320, Math.round(r.width)), H = Math.max(180, Math.round(r.height));
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = rng(o.seed || 1);

  // dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0d1220'); sky.addColorStop(0.45, '#2a2433'); sky.addColorStop(0.72, '#7a4b34'); sky.addColorStop(0.86, '#c98a4a'); sky.addColorStop(1, '#3a2a20');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 140; i++) {
    const x = R() * W, y = R() * H * 0.5, a = 0.2 + R() * 0.6;
    ctx.fillStyle = `rgba(240,230,210,${a * (1 - y / (H * 0.55))})`;
    ctx.fillRect(x, y, R() < 0.1 ? 2 : 1, R() < 0.1 ? 2 : 1);
  }
  // the broken moon of the Sundering
  const mx = W * (o.wide ? 0.78 : 0.8), my = H * 0.22, mr = Math.min(W, H) * 0.07;
  ctx.save();
  const glow = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4);
  glow.addColorStop(0, 'rgba(240,210,160,.35)'); glow.addColorStop(1, 'rgba(240,210,160,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fillStyle = '#efdcb4'; ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.moveTo(mx + mr * 0.2, my - mr * 1.2); ctx.lineTo(mx - mr * 0.15, my); ctx.lineTo(mx + mr * 0.35, my + mr * 1.2); ctx.lineTo(mx + mr * 0.5, my + mr * 1.2); ctx.lineTo(mx + mr * 0.05, my); ctx.lineTo(mx + mr * 0.4, my - mr * 1.2); ctx.fill();
  ctx.restore();
  for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(239,220,180,.8)'; ctx.beginPath(); ctx.arc(mx + mr * (1.4 + i * 0.5), my + mr * (0.3 + i * 0.35), mr * (0.12 - i * 0.015), 0, Math.PI * 2); ctx.fill(); }

  // mountain ranges, far to near
  const ridge = (base, amp, rough, col, seedOff) => {
    const r2 = rng((o.seed || 1) + seedOff);
    ctx.beginPath(); ctx.moveTo(0, H);
    let y = base;
    for (let x = 0; x <= W; x += 6) {
      y += (r2() - 0.5) * rough; y = Math.max(base - amp, Math.min(base + amp * 0.3, y));
      const peak = Math.sin(x / W * Math.PI * (2 + seedOff % 3)) * amp * 0.5;
      ctx.lineTo(x, y - peak);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  ridge(H * 0.62, H * 0.16, 14, '#3b2c2e', 1);
  ridge(H * 0.7, H * 0.12, 10, '#2a2124', 2);
  // mist
  const mist = ctx.createLinearGradient(0, H * 0.6, 0, H * 0.8);
  mist.addColorStop(0, 'rgba(200,140,90,0)'); mist.addColorStop(1, 'rgba(200,140,90,.18)');
  ctx.fillStyle = mist; ctx.fillRect(0, H * 0.55, W, H * 0.3);
  ridge(H * 0.8, H * 0.08, 8, '#19151a', 3);

  // ruins of the old world: broken colonnade and a shattered tower on the left
  ctx.fillStyle = '#120f13';
  const bx = W * 0.08, by = H * 0.8;
  for (let i = 0; i < 6; i++) { const h = H * (0.08 + R() * 0.12); ctx.fillRect(bx + i * W * 0.025, by - h, W * 0.009, h); }
  ctx.fillRect(bx - W * 0.01, by - H * 0.2, W * 0.07, H * 0.012);
  ctx.beginPath(); ctx.moveTo(W * 0.27, by); ctx.lineTo(W * 0.275, by - H * 0.34); ctx.lineTo(W * 0.29, by - H * 0.3); ctx.lineTo(W * 0.3, by - H * 0.37); ctx.lineTo(W * 0.315, by - H * 0.28); ctx.lineTo(W * 0.32, by); ctx.fill();

  // the capital on its hill, with the player's banner (opening scene) or a lone watchfire
  const hx = W * (o.wide ? 0.6 : 0.62), hy = H * 0.86;
  ctx.fillStyle = '#0c0a0d';
  ctx.beginPath(); ctx.moveTo(hx - W * 0.28, H); ctx.quadraticCurveTo(hx, hy - H * 0.14, hx + W * 0.3, H); ctx.fill();
  const tw = W * 0.018, base = hy - H * 0.06;
  const towers = [[-3, 0.13], [-1.5, 0.19], [0, 0.26], [1.5, 0.17], [3, 0.12]];
  for (const [dx, th] of towers) {
    const x = hx + dx * tw * 1.6, h = H * th;
    ctx.fillRect(x - tw / 2, base - h, tw, h + H * 0.1);
    for (let c = 0; c < 3; c++) ctx.fillRect(x - tw / 2 + c * tw * 0.4, base - h - tw * 0.4, tw * 0.25, tw * 0.4);
  }
  ctx.fillRect(hx - tw * 5.6, base - H * 0.07, tw * 11.2, H * 0.12);
  // lit windows
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(255,${180 + Math.floor(R() * 40)},90,${0.5 + R() * 0.5})`;
    ctx.fillRect(hx - tw * 5 + R() * tw * 10, base - H * (0.02 + R() * 0.16), 2, 3);
  }
  if (o.color) {
    // banner on the keep
    const px = hx, py = base - H * 0.26;
    ctx.fillStyle = '#d8c79a'; ctx.fillRect(px - 1, py - H * 0.16, 2, H * 0.16);
    const fw = W * 0.06, fh = H * 0.12, t = 0;
    ctx.beginPath(); ctx.moveTo(px + 1, py - H * 0.16);
    for (let i = 0; i <= 10; i++) { const x = px + 1 + fw * i / 10; ctx.lineTo(x, py - H * 0.16 + Math.sin(i / 10 * Math.PI * 1.5 + t) * fh * 0.06); }
    for (let i = 10; i >= 0; i--) { const x = px + 1 + fw * i / 10; ctx.lineTo(x, py - H * 0.16 + fh + Math.sin(i / 10 * Math.PI * 1.5 + t) * fh * 0.06 - (i === 10 ? fh * 0.2 : 0)); }
    ctx.closePath(); ctx.fillStyle = o.color; ctx.fill();
    ctx.strokeStyle = 'rgba(230,215,170,.8)'; ctx.lineWidth = 1; ctx.stroke();
    drawArms(ctx, px + 1 + fw / 2, py - H * 0.16 + fh / 2, fh * 0.8, o.color, o.arms);
  }
  // foreground road and a small company setting out
  ctx.strokeStyle = 'rgba(200,160,110,.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(hx - W * 0.05, H); ctx.quadraticCurveTo(W * 0.45, H * 0.9, W * 0.18, H * 0.84); ctx.stroke();
  ctx.fillStyle = '#0a080b';
  for (let i = 0; i < 4; i++) {
    const x = W * (0.36 - i * 0.018), y = H * (0.905 - i * 0.008);
    ctx.fillRect(x, y - H * 0.03, W * 0.005, H * 0.03); ctx.beginPath(); ctx.arc(x + W * 0.0025, y - H * 0.035, W * 0.004, 0, Math.PI * 2); ctx.fill();
  }
  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
