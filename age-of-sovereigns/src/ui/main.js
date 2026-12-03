// Age of Sovereigns — browser front end (Prototypes A–D).
// The UI only reads state and issues validated commands; the simulation lives in ../sim.

import {
  GOODS, LABEL, FIELDS, TECHS, TRADITIONS, BUILDINGS, BUILDING_ORDER, TIERS, TERRAIN, ANCESTRIES,
  THREATS, SPEEDS, FRONTIER, MILITARY, CAPS, MARKET,
} from '../sim/data.js';
import {
  newGame, applyCommand, formatDate, ageOf, settledProvinces, ownedProvinces, whyNotBuild, whyNotUpgrade,
  whyNotClaim, whyNotSettle, whyNotTradition, whyNotRecruit, whyNotClear, whyNotTrade, charterCost,
  settleCost, settleSource, staffing, productivity, housingCap, workers, jobs, slotsUsed, slotCap, countType,
  adminLoad, adminCapacity, charterSlots, nationalStability, totalPopulation, netFlow, threatOdds,
  marketPrice, marketRoom, traditionCost, has, hasNode, roundStrength, moveDays, findPath, surveyDays,
  storageCaps, lastFulfil, isConnected, buildCost, threatStrength, discoveryPrereq,
} from '../sim/sim.js';
import { CIV_DEFS } from '../sim/worldgen.js';
import {
  ATTRS, ATTR_LABEL, ATTR_NAME, PROFESSIONS, VARIANTS, NODES, POLICIES, nodeView, cohesion, chars, expeditionCost,
  whyNotExpedition, knownSites, siteSummary, xpForLevel, hireCost, discoveryAvailable, discoveryCost, situational,
  checkModifier, passChance, approachDc, whyNotApproach,
} from '../sim/sites.js';
import { advance } from '../sim/ai.js';
import { envForecast, envSources, stageOf, envOf, hybridName, methodEnvOk, methodEnvText, envHabDelta } from '../sim/env.js';
import { whyNotLaw, permits, TRANSFORM_STAGES, transformStage, totalUndead, pathProfile, whyNotLayToRest } from '../sim/paths.js';
import { BRANCHES, TALENTS, TALENT, whyNotTalent, branchAccess } from '../sim/talents.js';
import { INFLUENCES, INFLUENCE_ORDER, STAGES, DORMANT_GOODS, REANIMATION, ENV } from '../sim/data.js';
import { serialize, deserialize } from '../sim/save.js';
import { MapView } from './map.js';
import { ui, warPanel, diploPanel, provinceWarBlock, foreignBlock } from './war_ui.js';
import { warsOf } from '../sim/war.js';
import { opsPanel, opsDraft, opsAlert } from './ops_ui.js';

const SAVE_KEY = 'aos-proto-a-save';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let state = null, geo = null, map = null;
let speedIdx = 0, lastSpeed = 2, acc = 0, lastT = 0;
let tab = 'province', selected = null;
let panelDirty = true, hudDirty = true, lastSig = '', seenChron = null, lastPanelDay = -1;
// expedition UI state (not saved)
const plan = { site: null, members: new Set(), policy: 'balanced' };
let decisionKey = '', decisionHidden = false, decisionDirty = true;
const actorPick = {};

// ------------------------------------------------------------------ formatting
function fmt(n) {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'k';
  if (a >= 100) return Math.round(n).toLocaleString('en');
  return (Math.round(n * 10) / 10).toLocaleString('en');
}
function signed(n) {
  if (Math.abs(n) < 0.05) return '<span class="flat">±0</span>';
  return `<span class="${n > 0 ? 'up' : 'down'}">${n > 0 ? '+' : '−'}${fmt(Math.abs(n))}</span>`;
}
function bar(frac, cls = '') { return `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`; }
function costLine(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k === 'civgoods' ? 'goods' : k}`).join(' · ');
}
const me = () => state.civs[state.playerCiv];
const SHORT = { food: 'Food', timber: 'Timber', stone: 'Stone', iron: 'Iron', equipment: 'Equip.', civgoods: 'Goods', coal: 'Coal' };
// Progressive resource discovery: a dormant good appears once the realm has a use for it.
const goodVisible = (m, g) => !DORMANT_GOODS[g] || has(m, DORMANT_GOODS[g]) || m.stock[g] > 0;

// ------------------------------------------------------------------ boot
function boot() {
  const pick = $('#realm-pick');
  let chosen = 0;
  pick.innerHTML = CIV_DEFS.map((d, i) => `
    <button class="realm${i === 0 ? ' on' : ''}" data-i="${i}">
      <div class="realm__shield" style="background:${d.color}"></div>
      <div><b>${esc(d.name)}</b><span>${ANCESTRIES[d.ancestry].label} · ${esc(ANCESTRIES[d.ancestry].note)}</span></div>
    </button>`).join('');
  pick.addEventListener('click', (e) => {
    const b = e.target.closest('.realm'); if (!b) return;
    chosen = +b.dataset.i;
    pick.querySelectorAll('.realm').forEach(x => x.classList.toggle('on', x === b));
  });
  const seedIn = $('#seed');
  const reroll = () => { seedIn.value = String(Math.floor(Math.random() * 99999) + 1); };
  reroll();
  $('#reroll').onclick = reroll;
  $('#begin').onclick = () => {
    const seed = parseInt(seedIn.value, 10) || 1;
    const g = newGame(seed, { playerCiv: chosen });
    start(g.state, g.geo);
  };
  let saved = null;
  try { saved = localStorage.getItem(SAVE_KEY); } catch (e) { saved = null; }
  if (saved) {
    $('#continue').hidden = false;
    $('#continue').onclick = () => {
      try { const g = deserialize(saved); start(g.state, g.geo); }
      catch (e) { toast('That save could not be read: ' + e.message, true); }
    };
  }
  $('#start').hidden = false;
  bindGlobal();
}

function start(s, g) {
  state = s; geo = g;
  seenChron = state.chronicle[state.chronicle.length - 1];
  selected = state.civs[state.playerCiv].capital;
  $('#start').hidden = true;
  if (!map) {
    map = new MapView($('#map'), geo, state);
    bindMap();
  } else map.setState(state, geo);
  map.selected = selected; map._hlKey = null;
  map.fit();
  setSpeed(0);
  tab = 'province'; setTab('province');
  plan.site = null; plan.members.clear(); decisionKey = ''; decisionHidden = false; decisionDirty = true;
  panelDirty = hudDirty = true;
  if (!lastT) requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ main loop
function frame(t) {
  const dt = lastT ? Math.min(0.25, (t - lastT) / 1000) : 0;
  lastT = t;
  if (state && speedIdx > 0) {
    acc += dt * SPEEDS[speedIdx - 1];
    let n = 0;
    while (acc >= 1 && n < 30) { advance(state); acc -= 1; n++; afterDay(); }
  }
  if (state) {
    const sig = signature();
    if (sig !== lastSig) { lastSig = sig; map.dirtyBase = true; panelDirty = true; }
    if (hudDirty) renderHud();
    if (panelDirty || (state.day - lastPanelDay >= 5 && speedIdx > 0)) renderPanel();
    if (decisionDirty) renderDecision();
    map.draw(t);
  }
  requestAnimationFrame(frame);
}

function afterDay() {
  hudDirty = true;
  const last = state.chronicle[state.chronicle.length - 1];
  if (last !== seenChron) {
    const idx = state.chronicle.lastIndexOf(seenChron);
    for (const e of state.chronicle.slice(idx + 1)) {
      if (e.civ !== state.playerCiv) continue;
      const grave = /declares war on |proposes|fell to .* occupied|Battle at /.test(e.text) && !e.text.startsWith(me().short + ' declares');
      toast(e.text, /failed|lapsed|died|turned back|declares war|fell to|surrender|Defeat|imprisoned|exposed|captured/.test(e.text));
      if (grave) setSpeed(0);
    }
    seenChron = last;
    panelDirty = true;
  }
  const pending = myDecision();
  const key = pending ? `${pending.id}:${pending.node}:${Object.keys(pending.attempted).length}:${pending.log.length}` : '';
  if (key !== decisionKey) {
    decisionKey = key; decisionDirty = true;
    if (pending) { decisionHidden = false; setSpeed(0); }
  }
  if (state.expeditions.some(e => e.civ === state.playerCiv && e.phase !== 'done')) decisionDirty = decisionDirty || state.day % 3 === 0;
  if (state.day % 365 === 0) autosave();
}

function myDecision() {
  return state.expeditions.find(e => e.civ === state.playerCiv && e.phase === 'site' && e.decision) || null;
}

function signature() {
  const m = me();
  let s = state.day >> 5;
  const parts = [m.knowledge.join(''), state.provinces.map(p => `${p.owner ?? '-'}${p.settlement ? p.settlement.tier : 0}${p.threat ? 't' : ''}${p.control >= 61 ? 'c' : ''}${p.site ? p.site.sanctum[0] + (p.site.flooded ? 'f' : '') : ''}`).join(''),
    state.civs.map(c => c.charters.map(x => x.prov).join(',')).join('|'), map.mode,
    state.provinces.map(p => p.occupier ?? '').join(','), state.wars.filter(w => !w.ended).length, state.treaties.length, state.offers.length];
  return parts.join('/') + (tab === 'economy' ? s : '');
}

// ------------------------------------------------------------------ commands
function cmd(c) {
  const r = applyCommand(state, { civ: state.playerCiv, ...c });
  if (!r.ok) toast(r.reason, true);
  panelDirty = hudDirty = decisionDirty = true; map.dirtyBase = true;
  return r.ok;
}

function setSpeed(i) {
  if (i > 0) lastSpeed = i;
  speedIdx = i;
  document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === i));
}

function toast(text, bad = false) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.textContent = text;
  box.prepend(el);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => el.remove(), 5200);
}

function autosave() {
  try { localStorage.setItem(SAVE_KEY, serialize(state)); } catch (e) { /* storage unavailable; ignore */ }
}

// ------------------------------------------------------------------ HUD
function renderHud() {
  hudDirty = false;
  const m = me();
  const caps = storageCaps(state, m);
  const items = GOODS.filter(g => goodVisible(m, g)).map(g => {
    const net = m.lastLedger ? netFlow(m, g) : 0;
    const warn = g === 'food' ? m.stock.food < (m.lastMonth?.foodNeed || 25000) * 2 : net < 0 && m.stock[g] < -net * 3;
    return `<div class="res${warn ? ' warn' : ''}" data-tipres="${g}"><span class="res__k">${SHORT[g]}</span><span class="res__v">${fmt(m.stock[g])}</span><span class="res__d">${signed(net)}</span></div>`;
  });
  const gnet = m.lastLedger ? netFlow(m, 'gold') : 0;
  items.unshift(`<div class="res${m.arrears > 0 ? ' warn' : ''}" data-tipres="gold"><span class="res__k">Gold</span><span class="res__v">${fmt(m.stock.gold)}</span><span class="res__d">${signed(gnet)}</span></div>`);
  items.push(`<div class="res res--sep" data-tipres="unity"><span class="res__k">Unity</span><span class="res__v">${Math.floor(m.unity)}<span class="muted">/${CAPS.unity}</span></span><span class="res__d">${signed(m.lastGains?.unity || 0)}</span></div>`);
  items.push(`<div class="res" data-tipres="authority"><span class="res__k">Authority</span><span class="res__v">${Math.floor(m.authority)}<span class="muted">/${CAPS.authority}</span></span><span class="res__d">${signed(m.lastGains?.authority || 0)}</span></div>`);
  items.push(`<div class="res res--sep" data-tipres="knowledge"><span class="res__k">Research</span><span class="res__v">${FIELDS.map(f => Math.round(m.lastGains?.[f] ?? 8)).join('·')}</span><span class="res__d muted">S · E · M</span></div>`);
  const stab = nationalStability(state, m);
  items.push(`<div class="res" data-tipres="stability"><span class="res__k">Stability</span><span class="res__v">${Math.round(stab)}</span><span class="res__d muted">national</span></div>`);
  $('#hud-res').innerHTML = items.join('');
  $('#hud-date').textContent = formatDate(state.day);
  const wt = document.querySelector('#tabs [data-tab=war]');
  if (wt) wt.classList.toggle('alert', warsOf(state, m.id).length > 0 || state.offers.some(o => o.to === m.id && o.kind === 'peace'));
  const dt = document.querySelector('#tabs [data-tab=diplomacy]');
  if (dt) dt.classList.toggle('alert', state.offers.some(o => o.to === m.id && o.kind === 'treaty'));
  const ot = document.querySelector('#tabs [data-tab=ops]');
  if (ot) ot.classList.toggle('alert', opsAlert(state));
  $('#age').textContent = ageOf(state.day).name;
  void caps;
}

function resTip(res) {
  const m = me();
  const l = m.lastLedger;
  if (res === 'knowledge') {
    return `<b>Knowledge</b><p class="small">Three separate monthly work flows. The capital's institutions give 8 each; staffed libraries add more.</p><table>${FIELDS.map(f => `<tr><td>${LABEL[f]}</td><td>${m.lastGains?.[f] ?? 8}/mo</td></tr>`).join('')}</table>`;
  }
  if (res === 'stability') {
    return `<b>Stability</b><p class="small">Population-weighted across your settlements. It moves 20% of the way to its target each month and sets productivity between 80% and 120%.</p><table>${settledProvinces(state, m).map(p => `<tr><td>${esc(p.name)}</td><td>${Math.round(p.stability)} · ×${productivity(p).toFixed(2)}</td></tr>`).join('')}</table>`;
  }
  if (!l) return `<b>${LABEL[res]}</b><p class="small">The first monthly settlement happens at the end of the month.</p>`;
  const flows = Object.entries(l.flows[res] || {}).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => b[1] - a[1]);
  let extra = '';
  if (res === 'food') extra = `<p class="small">Feeds ${fmt(m.lastMonth.foodNeed)} people a month · ${(m.stock.food / Math.max(1, m.lastMonth.foodNeed)).toFixed(1)} months in store · storage ${fmt(storageCaps(state, m).food)}</p>`;
  else if (GOODS.includes(res)) extra = `<p class="small">Warehouse capacity ${fmt(storageCaps(state, m)[res])}; stock above it decays.</p>`;
  else if (res === 'gold' && m.arrears > 0) extra = `<p class="small" style="color:var(--bad)">${fmt(m.arrears)} gold of bills went unpaid last month. Legitimacy is falling.</p>`;
  else if (res === 'unity') extra = '<p class="small">Earned by staffed temples and civic life. Spent on traditions. Capped at 1,000.</p>';
  else if (res === 'authority') extra = '<p class="small">Generated by recognised government and legitimacy. Spent on frontier charters. Capped at 500.</p>';
  return `<b>${LABEL[res]} — last month</b>${extra}<table><tr><td>Opening</td><td>${fmt(l.opening[res])}</td></tr>${flows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v > 0 ? '+' : ''}${fmt(v)}</td></tr>`).join('')}<tr><td><b style="font-size:11px">Closing</b></td><td>${fmt(l.closing[res])}</td></tr></table>`;
}

// ------------------------------------------------------------------ panels
function setTab(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  panelDirty = true;
}

function renderPanel() {
  panelDirty = false; lastPanelDay = state.day;
  const el = $('#panel');
  const scroll = el.scrollTop;
  const active = document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' ? document.activeElement.id : null;
  if (active) return; // don't clobber a field being typed in
  el.innerHTML = ({ province: provincePanel, realm: realmPanel, economy: economyPanel, knowledge: knowledgePanel, expeditions: expeditionsPanel, chronicle: chroniclePanel, war: () => warPanel(state), diplomacy: () => diploPanel(state), ops: () => opsPanel(state) })[tab]();
  el.scrollTop = scroll;
}

function act(a, arg = {}) { return `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`; }

function provincePanel() {
  if (selected === null) return '<p class="muted">Select a province on the map.</p>';
  const m = me(), p = state.provinces[selected], k = m.knowledge[p.id];
  const owner = p.owner !== null ? state.civs[p.owner] : null;
  if (k === 0) {
    return `<h2>Unknown land</h2><p class="muted">No one in your service has seen this place. Send an explorer to find out what lies here.</p>${explorerActions(p)}`;
  }
  let h = `<h2>${esc(p.name)}</h2><div class="chips">
    ${owner ? `<span class="chip owner" style="background:${owner.color}">${esc(owner.short)}</span>` : '<span class="chip">Unclaimed</span>'}
    <span class="chip">${TERRAIN[p.terrain].label}</span>${p.river ? '<span class="chip">River</span>' : ''}${p.coastal ? '<span class="chip">Coast</span>' : ''}
    ${k === 1 ? '<span class="chip warn">Not surveyed</span>' : ''}${p.settlement ? `<span class="chip">${TIERS[p.settlement.tier].name}</span>` : (owner ? '<span class="chip">Frontier</span>' : '')}</div>`;
  h += provinceWarBlock(state, p);

  // Survey knowledge
  if (k === 2) {
    const facts = [];
    if (p.deposits.iron) facts.push(`Iron deposit: room for ${p.deposits.iron} mine${p.deposits.iron > 1 ? 's' : ''}`);
    if (m.deepSurveyed[p.id] && p.deposits.deepIron) facts.push(`Deep iron seam: +${p.deposits.deepIron} mine${p.deposits.deepIron > 1 ? 's' : ''}`);
    if (p.deposits.stone) facts.push('Good building stone (+2 quarries)');
    if (p.deposits.coal && has(m, 'coal_prospecting')) facts.push(`Coal seam: room for ${p.deposits.coal} colliery${p.deposits.coal > 1 ? ' pits' : ''}`);
    if (p.envActor) facts.push(p.envActor === 'grove' ? 'An ancient grove: the trees here seem to listen (a natural Verdant source)' : 'A barrow field: the dead here do not lie quiet (a natural Deathly source)');
    const caps = [['farm', 'Farms'], ['forest', 'Forest camps'], ['quarry', 'Quarries'], ['mine', 'Mines']].map(([t, n]) => `${n} ${slotCap(state, m, p, t)}`).join(' · ');
    h += `<h3>Survey</h3><p class="small">District room: ${caps}</p>${facts.map(f => `<p class="small">• ${esc(f)}</p>`).join('') || '<p class="small muted">No notable deposits.</p>'}`;
    h += landBlock(p);
    if (p.threat) h += threatBlock(p);
    if (p.site) h += siteBlock(p);
  } else {
    h += `<p class="small muted">Its terrain is known but its resources and dangers are not. Survey it to find out.</p>`;
  }

  if (p.owner === m.id && p.settlement) h += settlementBlock(p);
  else if (p.owner === m.id) h += frontierBlock(p);
  else if (p.owner === null && k === 2) h += claimBlock(p);
  else if (owner) h += foreignBlock(state, p);

  const rivals = state.civs.filter(c => c.id !== m.id && c.charters.some(x => x.prov === p.id));
  if (rivals.length) h += `<p class="note">${rivals.map(c => esc(c.short)).join(', ')} ${rivals.length > 1 ? 'have' : 'has'} an open charter here. The first to finish secures it.</p>`;
  h += explorerActions(p);
  return h;
}

function threatBlock(p) {
  const m = me();
  const t = THREATS[p.threat.kind];
  const ops = state.operations.filter(o => o.type === 'clear' && o.prov === p.id && o.civ === m.id);
  let h = `<h3>Local threat</h3><p class="small"><b>${t.label}</b>, about ${roundStrength(p.threat.strength)} strong. It blocks any lawful claim and unsettles neighbouring provinces.</p>`;
  if (ops.length) return h + `<p class="note">${ops[0].people} soldiers are ${ops[0].phase === 'return' ? 'returning home' : `marching, about ${ops[0].daysLeft} days out`}.</p>`;
  const suggest = Math.min(m.troops, Math.max(100, Math.round(p.threat.strength * 3 / 50) * 50));
  const why = whyNotClear(state, m, p, suggest);
  h += `<div class="row"><input type="number" id="clear-n" min="100" step="50" value="${suggest}" aria-label="Troops to send">
    <button class="btn" ${act('clear', { prov: p.id })} ${why && why !== 'Send at least 100 troops' && !why.startsWith('Only') ? 'disabled' : ''}>Send troops</button>
    <span class="small muted">Officers' estimate: ${Math.round(threatOdds(m, suggest, threatStrength(state, m, p)) * 100)}% with ${suggest}</span></div>`;
  if (why) h += `<div class="why">${esc(why)}</div>`;
  return h;
}

function settlementBlock(p) {
  const m = me(), s = p.settlement;
  const tier = TIERS[s.tier];
  const w = workers(p), j = jobs(p);
  const K = housingCap(p);
  const st = staffing(p);
  let h = `<h3>${tier.name}</h3><dl class="kv">
    <dt>Residents</dt><dd>${p.pop.civilians.toLocaleString('en')} ${ANCESTRIES[p.pop.ancestry].label.toLowerCase()}s</dd>
    <dt>Housing</dt><dd>${K.toLocaleString('en')} (habitability ${ANCESTRIES[p.pop.ancestry].hab[p.terrain] + envHabDelta(p)}${envHabDelta(p) ? `, ${envHabDelta(p)} from the land` : ''})</dd>
    ${p.pop.undead ? `<dt>Reanimated</dt><dd>${p.pop.undead.toLocaleString('en')} labourers (not citizens)</dd>` : ''}
    <dt>Workers / jobs</dt><dd>${w.toLocaleString('en')} / ${j.toLocaleString('en')}${w > j ? ` · ${(w - j).toLocaleString('en')} idle` : ''}</dd>
    <dt>Happiness</dt><dd>${Math.round(p.happiness)}</dd>
    <dt>Stability</dt><dd>${Math.round(p.stability)} · output ×${productivity(p).toFixed(2)}</dd>
    <dt>Building slots</dt><dd>${slotsUsed(p)} / ${tier.slots}</dd></dl>`;
  if (p.pop.civilians > K) h += '<p class="note bad">Overcrowded: growth stops, people leave and happiness falls. Upgrade the settlement for more housing.</p>';
  if (j > w) h += '<p class="note bad">Not enough workers to staff every building. Farms are staffed first; everything else runs at reduced output.</p>';

  h += '<h3>Buildings</h3><div class="blist">';
  for (const b of s.buildings) {
    const def = BUILDINGS[b.type];
    // methods from discovered (ruin) techs stay hidden until the realm has found them
    const methods = Object.entries(def.methods).filter(([, mm]) => !mm.needs || !(TECHS[mm.needs].discovered || TECHS[mm.needs].evidence) || has(m, mm.needs) || (m.discoveries || []).some(d => d.tech === mm.needs) || m.research[TECHS[mm.needs].field]?.active === mm.needs);
    const envOff = !methodEnvOk(p, def.methods[b.method] || def.methods.traditional);
    const f = lastFulfil.get(b.id);
    const staff = st.get(b.id) ?? 0;
    const m0 = def.methods[b.method];
    const io = [Object.entries(m0.in).map(([k, v]) => `−${v} ${k === 'civgoods' ? 'goods' : k}`).join(' '), Object.entries(m0.out).map(([k, v]) => `+${v} ${k === 'civgoods' ? 'goods' : k}`).join(' ')].filter(Boolean).join(' → ');
    h += `<div class="bitem"><span class="ico">${def.icon}</span><div><div class="nm">${def.label}</div>
      <div class="sub">staffed ${Math.round(staff * 100)}%${f !== undefined && f < 0.999 ? ` · inputs ${Math.round(f * 100)}%` : ''} · ${io}</div>
      ${envOff ? `<div class="sub" style="color:var(--bad)">The land no longer supports this method; it runs as ${def.methods.traditional.label.toLowerCase()}.</div>` : ''}
      ${methods.length > 1 ? `<select ${act('method', { prov: p.id, id: b.id })} aria-label="Production method">${methods.map(([id, mm]) => { const lock = mm.needs && !has(m, mm.needs) ? TECHS[mm.needs].label : !methodEnvOk(p, mm) ? methodEnvText(mm) + ' land' : ''; return `<option value="${id}" ${id === b.method ? 'selected' : ''} ${lock ? 'disabled' : ''}>${mm.label}${lock ? ' (needs ' + lock + ')' : ''}</option>`; }).join('')}</select>` : ''}
      </div><button class="x" title="Demolish" ${act('demolish', { prov: p.id, id: b.id })}>×</button></div>`;
  }
  for (const c of s.construction) {
    h += `<div class="bitem"><span class="ico">${BUILDINGS[c.type].icon}</span><div><div class="nm">${BUILDINGS[c.type].label} <span class="muted small">under construction</span></div>
      <div class="sub">${c.daysLeft} days left</div>${bar(1 - c.daysLeft / c.total)}</div><button class="x" title="Cancel (unused materials return)" ${act('cancelBuild', { prov: p.id, id: c.id })}>×</button></div>`;
  }
  if (!s.buildings.length && !s.construction.length) h += '<p class="small muted">No buildings yet.</p>';
  h += '</div>';

  h += '<h3>Construct</h3><div class="grid2">';
  for (const t of BUILDING_ORDER) {
    const def = BUILDINGS[t];
    const why = whyNotBuild(state, m, p, t);
    const cap = slotCap(state, m, p, t);
    if (cap === 0 && countType(p, t) === 0 && (t === 'mine' || t === 'forest' || t === 'quarry' || t === 'farm' || t === 'colliery')) continue;
    if (def.needs && !has(m, def.needs)) continue; // dormant until the realm knows how
    h += `<button class="opt" ${act('build', { prov: p.id, building: t })} ${why ? 'disabled' : ''} data-tip="${esc(`<b>${def.label}</b><p class='small'>${def.desc}</p><p class='small'>${def.jobs} jobs · upkeep ${def.upkeep} gold/mo · ${Math.round(def.days / 30)} months to build</p>`)}">
      <b>${def.icon} ${def.label}</b><span>${costLine(buildCost(p, t))}${def.unityCost ? ` · ${def.unityCost} Unity` : ''}</span>${why ? `<em>${esc(why)}</em>` : ''}</button>`;
  }
  h += '</div>';
  const next = TIERS[s.tier + 1];
  if (s.upgrade) h += `<p class="note">Growing into a ${TIERS[s.upgrade.toTier].name.toLowerCase()}: ${s.upgrade.daysLeft} days left.</p>${bar(1 - s.upgrade.daysLeft / s.upgrade.total)}`;
  else if (next) {
    const why = whyNotUpgrade(state, m, p);
    h += `<div class="row"><button class="btn" ${act('upgrade', { prov: p.id })} ${why ? 'disabled' : ''}>Promote to ${next.name}</button><span class="small muted">${costLine(next.cost)} · ${next.slots} slots · ${next.needPop.toLocaleString('en')}+ residents</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  }
  return h;
}

function frontierBlock(p) {
  const m = me();
  const target = isConnected(state, m, p) ? (has(m, 'road_building') ? 80 : 70) : 45;
  let h = `<h3>Frontier</h3><p class="small">Owned wilderness with no settlement. It counts towards administrative load but produces nothing on its own.</p>
    <dl class="kv"><dt>Control</dt><dd>${Math.floor(p.control)} → ${p.threat ? target - 30 : target}</dd></dl>${bar(p.control / 100, p.control >= FRONTIER.connectedControl ? 'good' : '')}`;
  const op = state.operations.find(o => o.type === 'settle' && o.prov === p.id);
  if (op) return h + `<p class="note">${op.people.toLocaleString('en')} settlers from ${esc(state.provinces[op.from].name)} arrive in ${op.daysLeft} days.</p>${bar(1 - op.daysLeft / op.total)}`;
  const why = whyNotSettle(state, m, p);
  const src = settleSource(state, m, p);
  h += `<div class="row"><button class="btn solid" ${act('settle', { prov: p.id })} ${why ? 'disabled' : ''}>Found a village</button>
    <span class="small muted">${FRONTIER.settlers.toLocaleString('en')} settlers${src ? ' from ' + esc(src.name) : ''} · ${costLine(settleCost(m))} · 6 months</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  return h;
}

function claimBlock(p) {
  const m = me();
  const ch = m.charters.find(c => c.prov === p.id);
  if (ch) {
    const paused = !isConnected(state, m, p);
    return `<h3>Frontier charter</h3><p class="small">${paused ? 'Paused: no connected land next to it.' : `${ch.daysLeft} days until the charter completes.`}</p>${bar(1 - ch.daysLeft / ch.total)}
      <div class="row"><button class="btn" ${act('cancelClaim', { prov: p.id })}>Abandon charter</button><span class="small muted">The ${ch.cost} Authority already committed is lost.</span></div>`;
  }
  const why = whyNotClaim(state, m, p);
  return `<h3>Claim</h3><p class="small">A frontier charter extends your sovereignty without building anything. It takes a year of work by your charter office.</p>
    <div class="row"><button class="btn solid" ${act('claim', { prov: p.id })} ${why ? 'disabled' : ''}>Open charter</button><span class="small muted">${charterCost(state, m)} Authority · 12 months · load ${adminLoad(state, m)}/${adminCapacity(m)}</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
}

function explorerActions(p) {
  const m = me();
  const exs = state.explorers.filter(e => e.civ === m.id);
  if (!exs.length) return '';
  let h = '<h3>Explorers</h3>';
  for (const ex of exs) {
    const path = findPath(state, ex.prov, p.id);
    const days = path ? path.slice(1).reduce((s, id) => s + moveDays(state, id), 0) : 0;
    const where = state.provinces[ex.prov].name;
    const status = ex.task ? (ex.task.surveying ? `surveying ${esc(state.provinces[ex.prov].name)} (${ex.daysLeft} days)` : `travelling to ${esc(state.provinces[ex.task.target].name)}`) : `idle in ${esc(where)}`;
    const resurvey = m.knowledge[p.id] === 2 && has(m, 'deep_excavation') && !m.deepSurveyed[p.id] && (p.terrain === 'hills' || p.terrain === 'mountains');
    const label = m.knowledge[p.id] === 2 ? (resurvey ? 'Deep survey' : 'Travel here') : 'Survey';
    h += `<div class="row"><button class="btn" ${act('explore', { explorer: ex.id, target: p.id })}>${label}</button><span class="small"><b>${esc(ex.name)}</b>: ${status}. ${days} days away, plus ${surveyDays(m)} to survey.</span></div>`;
  }
  return h;
}

function realmPanel() {
  const m = me();
  const ps = settledProvinces(state, m), own = ownedProvinces(state, m);
  const lm = m.lastMonth;
  let h = `<h2>${esc(m.name)}</h2><div class="chips"><span class="chip owner" style="background:${m.color}">${ANCESTRIES[m.ancestry].label}</span><span class="chip">Capital: ${esc(state.provinces[m.capital].name)}</span></div>
  <dl class="kv"><dt>Population</dt><dd>${totalPopulation(state, m).toLocaleString('en')}</dd>
  <dt>Provinces</dt><dd>${own.length} (${ps.length} settled)</dd>
  <dt>Stability</dt><dd>${Math.round(nationalStability(state, m))}</dd>
  <dt>Legitimacy</dt><dd>${Math.round(m.legitimacy)}</dd>
  <dt>Births / deaths so far</dt><dd>${m.stats.births.toLocaleString('en')} / ${m.stats.deaths.toLocaleString('en')}</dd></dl>`;
  if (lm && lm.foodFulfil < 1) h += `<p class="note bad">Famine: only ${Math.round(lm.foodFulfil * 100)}% of food needs were met last month. People are dying. Buy food in the Economy tab or build farms.</p>`;
  if (lm && lm.cgFulfil < 1) h += `<p class="note bad">Households received ${Math.round(lm.cgFulfil * 100)}% of the civilian goods they expect. Happiness is falling.</p>`;
  if (m.arrears > 0) h += `<p class="note bad">The treasury could not pay ${fmt(m.arrears)} gold of bills. Legitimacy is falling each month this continues.</p>`;

  h += `<h3>Administration</h3><dl class="kv"><dt>Frontier load</dt><dd>${adminLoad(state, m)} / ${adminCapacity(m)}</dd><dt>Charter desks</dt><dd>${m.charters.length} busy / ${charterSlots(m)}</dd><dt>Next charter cost</dt><dd>${charterCost(state, m)} Authority</dd></dl>
  <p class="small muted">Above capacity, charters cost more. Each extra desk costs ${2} gold a month.</p>
  <div class="row"><button class="btn" ${act('office', { delta: 1 })}>Open a desk</button><button class="btn" ${act('office', { delta: -1 })} ${m.offices <= 1 ? 'disabled' : ''}>Close a desk</button></div>`;
  for (const ch of m.charters) h += `<p class="small">Charter: <b>${esc(state.provinces[ch.prov].name)}</b>, ${ch.daysLeft} days left</p>${bar(1 - ch.daysLeft / ch.total)}`;

  const away = state.operations.filter(o => o.civ === m.id && o.type === 'clear');
  const training = state.operations.filter(o => o.civ === m.id && o.type === 'recruit');
  h += `<h3>Army</h3><dl class="kv"><dt>Troops at home</dt><dd>${m.troops.toLocaleString('en')}</dd><dt>On campaign</dt><dd>${m.troopsAway.toLocaleString('en')}</dd><dt>Readiness</dt><dd>${Math.round(m.readiness * 100)}%</dd><dt>In training</dt><dd>${training.reduce((s, o) => s + o.people, 0)}</dd></dl>
  <p class="small muted">Soldiers eat like everyone else, cost ${0.03} gold a month each and wear out 1 equipment per 100 a month. Readiness follows equipment supply.</p>`;
  const whyR = whyNotRecruit(state, m);
  h += `<div class="row"><button class="btn" ${act('recruit')} ${whyR ? 'disabled' : ''}>Recruit ${MILITARY.recruitBatch}</button><button class="btn" ${act('disband', { n: 250 })} ${m.troops < 250 ? 'disabled' : ''}>Disband 250</button><span class="small muted">${costLine(MILITARY.recruitCost)} · 2 months</span></div>${whyR ? `<div class="why">${esc(whyR)}</div>` : ''}`;
  for (const o of away) h += `<p class="small">${o.people} soldiers ${o.phase === 'return' ? 'returning from' : 'marching on'} ${esc(state.provinces[o.prov].name)} (${o.daysLeft} days)</p>`;

  h += `<h3>Council</h3><div class="row"><button class="btn ${m.ai ? 'solid' : ''}" ${act('delegate', { on: !m.ai })}>${m.ai ? 'Autopilot on: council governs' : 'Hand the realm to your council'}</button></div>
    <p class="small muted">The council uses the same planner as rival realms. Its recent decisions:</p>
    ${m.aiLog.length ? `<ul class="chron">${m.aiLog.slice(-6).reverse().map(x => `<li><span class="d">${formatDate(x.day)}</span>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="small muted">None yet.</p>'}`;

  h += '<h3>Rival realms</h3>';
  for (const c of state.civs) {
    if (c.id === m.id) continue;
    const known = state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0);
    h += `<div class="row"><span class="chip owner" style="background:${c.color}">${esc(c.short)}</span><span class="small">${known ? `${ownedProvinces(state, c).filter(p => m.knowledge[p.id] > 0).length} known provinces · ${ANCESTRIES[c.ancestry].label}` : 'Not yet met'}</span></div>`;
  }

  h += pathBlock(m);
  const relics = state.items.filter(i => i.holder === m.id);
  if (relics.length) h += `<h3>Treasury of relics</h3>${relics.map(i => `<p class="small"><b>${esc(i.name)}</b> — from ${esc(state.provinces[i.origin].name)}. ${esc(i.desc)}</p>`).join('')}`;
  h += `<h3>Game</h3><div class="row"><button class="btn" ${act('save')}>Save</button><button class="btn" ${act('export')}>Export file</button><button class="btn" ${act('import')}>Import file</button><button class="btn" ${act('newgame')}>New game</button></div>
    <p class="small muted">Seed ${state.seed}. Autosaves every new year in this browser.</p>`;
  return h;
}

function economyPanel() {
  const m = me(), l = m.lastLedger, lm = m.lastMonth;
  if (!l) return '<h2>Economy</h2><p class="muted">The first monthly settlement happens at the end of this month. Unpause to let time run.</p>' + marketBlock();
  let h = `<h2>Economy</h2><p class="small muted">Last month's settlement. Every change to a stock is a recorded flow: opening + flows = closing. Hover a row in the top bar for details.</p>`;
  h += `<h3>Treasury</h3><dl class="kv"><dt>Taxes</dt><dd>+${fmt(lm.tax)}</dd>${lm.expenses.map(([c, a]) => `<dt>${esc(c)}</dt><dd>−${fmt(a)}</dd>`).join('')}<dt>Other (construction, trade…)</dt><dd>${signed(netFlow(m, 'gold') - lm.tax + lm.expenses.reduce((s, [, a]) => s + a, 0) - lm.unpaid)}</dd><dt><b>Net</b></dt><dd>${signed(netFlow(m, 'gold'))}</dd></dl>`;
  h += `<h3>Stocks</h3><table class="ledger"><tr><th>Good</th><th>Opening</th><th>In</th><th>Out</th><th>Closing</th></tr>`;
  for (const g of ['gold', ...GOODS, 'unity', 'authority']) {
    const f = Object.values(l.flows[g]);
    const inn = f.filter(v => v > 0).reduce((a, b) => a + b, 0), out = f.filter(v => v < 0).reduce((a, b) => a + b, 0);
    h += `<tr data-tipres="${g}"><td>${LABEL[g]}</td><td>${fmt(l.opening[g])}</td><td class="up">+${fmt(inn)}</td><td class="down">${fmt(out)}</td><td>${fmt(l.closing[g])}</td></tr>`;
  }
  h += '</table>';
  h += `<h3>Needs met last month</h3><dl class="kv"><dt>Food</dt><dd>${Math.round(lm.foodFulfil * 100)}% of ${fmt(lm.foodNeed)}</dd><dt>Civilian goods</dt><dd>${Math.round(lm.cgFulfil * 100)}% of ${fmt(lm.cgNeed)}</dd><dt>Army equipment</dt><dd>${Math.round(lm.eqFulfil * 100)}% of ${fmt(lm.eqNeed)}</dd></dl>`;
  h += marketBlock();
  return h;
}

function marketBlock() {
  const m = me();
  let h = `<h3>Merchants</h3><p class="small muted">Foreign merchants buy and sell at fixed prices, with limited volume each month. Full trade routes arrive in Prototype D.</p><div class="mkt">`;
  for (const g of GOODS) {
    const lot = g === 'food' ? 5000 : 20;
    const room = marketRoom(m, g);
    const bp = marketPrice(m, g, 'buy') * lot, sp = marketPrice(m, g, 'sell') * lot;
    h += `<span>${LABEL[g]} <span class="muted small">(${room.toLocaleString('en')} left)</span></span>
      <button class="btn" ${act('trade', { good: g, qty: lot })} ${whyNotTrade(state, m, g, lot) ? 'disabled' : ''} title="Buy ${lot} for ${bp.toFixed(1)} gold">Buy ${fmt(lot)}</button>
      <button class="btn" ${act('trade', { good: g, qty: -lot })} ${whyNotTrade(state, m, g, -lot) ? 'disabled' : ''} title="Sell ${lot} for ${sp.toFixed(1)} gold">Sell ${fmt(lot)}</button>
      <span class="num small muted">${bp.toFixed(0)}/${sp.toFixed(0)}g</span>`;
  }
  return h + '</div>';
}

function knowledgePanel() {
  const m = me();
  let h = '<h2>Knowledge</h2><p class="small muted">Three separate fields, one project each. Offers are drawn when a project completes and never reshuffle. Age I has no reliable magic: Mysticism means inquiry and folklore.</p>';
  for (const f of FIELDS) {
    const r = m.research[f];
    const rate = m.lastGains?.[f] ?? 8;
    h += `<div class="field"><div class="field__h"><span>${LABEL[f]}</span><span class="num">${(+rate).toFixed(1)}/mo</span></div>`;
    const discs = (m.discoveries || []).filter(d => TECHS[d.tech].field === f);
    if (r.active) {
      const t = TECHS[r.active];
      const cost = r.cost || t.cost;
      h += `<p class="small"><b>${t.label}</b>${t.discovered ? ' <span class="chip">discovered</span>' : ''}: ${Math.floor(r.progress)} / ${cost} work · about ${Math.ceil((cost - r.progress) / Math.max(1, rate))} months</p>${bar(r.progress / cost)}<p class="small muted">${esc(t.effect)}</p>`;
      for (const d of discs) h += `<p class="small">Waiting: <b>${TECHS[d.tech].label}</b> (discovered) can start when this field is free.</p>`;
    } else if (discs.length) {
      h += discs.map(d => {
        const ok = discoveryAvailable(state, m, d);
        const pre = discoveryPrereq(m, d);
        return `<button class="opt offer disc" ${act('researchDiscovery', { tech: d.tech })} ${ok && !pre ? '' : 'disabled'}><b>${TECHS[d.tech].label}<span class="badge">${d.foreign != null ? 'From ' + esc(state.civs[d.foreign].short) : 'Discovered'}</span></b><span>${discoveryCost(d)} work${d.costMult > 1 ? ' (from notes: ×' + d.costMult + ')' : ''} · ~${Math.ceil(discoveryCost(d) / Math.max(1, rate))} months</span><span style="font-family:var(--lore);font-size:12.5px">${esc(TECHS[d.tech].effect)}${ok ? '' : ' — suspended: the relic it depends on is not in your custody.'}${pre ? ` — ${esc(pre)}.` : ''}</span></button>`;
      }).join('') + r.offers.map(id => `<button class="opt offer" ${act('research', { field: f, tech: id })}><b>${TECHS[id].label}</b><span>${TECHS[id].cost} work</span></button>`).join('');
    } else if (r.offers.length) {
      h += r.offers.map(id => `<button class="opt offer" ${act('research', { field: f, tech: id })}><b>${TECHS[id].label}${TECHS[id].path ? `<span class="badge">${TECHS[id].path === 'industrial' ? 'Industrial' : 'Magic'}</span>` : ''}</b><span>${TECHS[id].cost} work · ~${Math.ceil(TECHS[id].cost / Math.max(1, rate))} months</span><span style="font-family:var(--lore);font-size:12.5px">${esc(TECHS[id].effect)}</span></button>`).join('');
    } else h += '<p class="small muted">This field has nothing more to offer from ordinary study. Further knowledge will come from discoveries, contact and investigation (Prototype B).</p>';
    const known = Object.keys(m.known).filter(id => TECHS[id].field === f);
    if (known.length) h += `<p class="small muted">Known: ${known.map(id => TECHS[id].label).join(', ')}</p>`;
    h += '</div>';
  }
  h += `<h3>Traditions</h3><p class="small muted">Spend Unity (${Math.floor(m.unity)}) on lasting institutional habits.</p>`;
  for (const [fam, def] of Object.entries(TRADITIONS)) {
    const t = m.traditions[fam];
    h += `<div class="field"><div class="field__h"><span>${def.label}</span><span class="num">${t ? t.nodes.length + 1 : 0}/4</span></div><div class="trad">`;
    const whyA = whyNotTradition(state, m, fam, 'adopt');
    h += `<button class="opt" ${act('tradition', { family: fam, node: 'adopt' })} ${t || whyA ? 'disabled' : ''} style="${t ? 'opacity:1;border-color:var(--brass)' : ''}"><b>${t ? '✓ ' : ''}${def.adopt.label}</b><span>${t ? 'Adopted' : traditionCost(m, 'adopt') + ' Unity'}</span><span style="font-family:var(--lore);font-size:12.5px">${esc(def.adopt.effect)}</span></button>`;
    def.nodes.forEach((n, i) => {
      const done = t && t.nodes.includes(n.id);
      const why = whyNotTradition(state, m, fam, i);
      h += `<button class="opt" ${act('tradition', { family: fam, node: i })} ${done || why ? 'disabled' : ''} style="${done ? 'opacity:1;border-color:var(--brass)' : ''}"><b>${done ? '✓ ' : ''}${n.label}</b><span>${done ? 'Taken' : traditionCost(m, i) + ' Unity'}</span><span style="font-family:var(--lore);font-size:12.5px">${esc(n.effect)}</span></button>`;
    });
    h += '</div></div>';
  }
  return h;
}

function chroniclePanel() {
  const m = me();
  const entries = state.chronicle.filter(e => e.civ === m.id || e.pub || e.civ === null).slice(-120).reverse();
  return `<h2>Chronicle</h2><ul class="chron">${entries.map(e => `<li class="${e.civ === m.id ? '' : 'pub'}"><span class="d">${formatDate(e.day)}</span>${esc(e.text)}</li>`).join('')}</ul>`;
}



// ------------------------------------------------------------------ land and paths (Prototype C)
function landBlock(p) {
  const m = me();
  const f = envForecast(state, p);
  const kinds = INFLUENCE_ORDER.filter(k => envOf(p, k) > 0 || f[k]);
  if (!kinds.length) return '<h3>Land</h3><p class="small muted">Ordinary land: no lasting influence.</p>';
  const hyb = hybridName(p);
  let h = `<h3>Land</h3>${hyb ? `<p class="small"><b>${esc(hyb)}</b>: two strong influences meet here.</p>` : ''}`;
  const srcs = envSources(state, p);
  for (const k of kinds) {
    const I = envOf(p, k), e = f[k];
    const st = stageOf(p, k);
    const parts = e ? [
      e.pressure ? `sources +${e.pressure}` : '', e.opp ? `opposed −${e.opp}` : '', e.spill ? `spread from neighbours +${e.spill}` : '',
      ...e.res.map(([n, v]) => `${n.toLowerCase()} −${v}`), e.decay ? `fading −${e.decay}` : '',
    ].filter(Boolean).join(', ') : '';
    h += `<div class="field"><div class="field__h"><span><span class="swatch" style="background:${INFLUENCES[k].color}"></span>${INFLUENCES[k].label} · ${STAGES[st].name}</span><span class="num">${Math.round(I)}${e && Math.round(e.next) !== Math.round(I) ? ` → ${Math.round(e.next)} next year` : ''}</span></div>
      ${bar(I / 100)}<p class="small muted">${parts ? 'Next year: ' + esc(parts) + (e.raw !== e.delta ? ` (limited to ${e.delta > 0 ? '+' : ''}${e.delta})` : '') : ''}</p>
      ${srcs.filter(s => s.kind === k).map(s => `<p class="small">• Source: ${esc(s.label)} (+${s.pressure}/yr)</p>`).join('')}
      <p class="small">${esc(envEffectText(k, st))}</p></div>`;
  }
  if (p.owner === m.id) {
    if (p.restore) h += `<p class="note">Restoration against ${INFLUENCES[p.restore.kind].label} land: −${ENV.restorePressure} a year for ${ENV.restoreCost.gold} gold and ${ENV.restoreCost.civgoods} goods a month${p.restore.paid ? '' : ' (unpaid last month)'}.</p><div class="row"><button class="btn" ${act('cancelRestore', { prov: p.id })}>Stop the project</button></div>`;
    else h += `<div class="row">${kinds.filter(k => envOf(p, k) > 0).map(k => `<button class="btn" ${act('restore', { prov: p.id, kind: k })}>Restore against ${INFLUENCES[k].label}</button>`).join('')}</div><p class="small muted">Restoration: −${ENV.restorePressure} a year for ${ENV.restoreCost.gold} gold and ${ENV.restoreCost.civgoods} goods a month.</p>`;
    if (p.pop?.undead) {
      const why = whyNotLayToRest(state, m, p);
      h += `<div class="row"><button class="btn" ${act('layToRest', { prov: p.id })} ${why ? 'disabled' : ''}>Lay ${p.pop.undead.toLocaleString('en')} reanimated to rest</button><span class="small muted">+2 legitimacy; their labour is lost.</span></div>`;
    }
  }
  return h;
}

function envEffectText(k, st) {
  if (st === 0) return 'Trace: signs only, no effect yet.';
  if (k === 'industrial') return `Pollution: −${3 * st} happiness, −${5 * st} habitability, farms −${5 * st}%${st >= 2 ? '; collieries and manufactories +10%' : ''}.`;
  if (k === 'deathly') return `Death-taint: −${4 * st} happiness, −${5 * st} habitability, farms −${10 * st}%, births −${20 * st}%. The raised dead are sustained here.`;
  return `Living land: arcane cultivation possible (20+)${st >= 2 ? ', living timber (40+), forest camps +25%, construction +' + (st >= 3 ? 50 : 25) + '%' : ''}${st >= 3 ? `, ordinary farms −${10 * (st - 2)}%` : ''}${st <= 2 ? ', +2 happiness' : ''}.`;
}

function pathBlock(m) {
  const pp = pathProfile(state, m);
  let h = `<h3>Development</h3><p class="small"><b>${esc(pp.identity)}</b> · institutions: ${pp.counts.conventional} conventional, ${pp.counts.industrial} industrial, ${pp.counts.magical} magical</p>
    <p class="small muted">Identity follows what your realm actually runs. Industry pollutes; magic changes the land and, sometimes, the people.</p>`;
  const magic = Object.keys(m.magic || {});
  h += `<p class="small">Magic: ${magic.length ? 'evidence of ' + magic.map(k => INFLUENCES[k].label.toLowerCase()).join(' and ') + ' power has been found' : 'dormant. No one in your service has seen anything folklore cannot explain.'}</p>`;
  // the transformation state machine
  const stg = transformStage(state, m);
  if (stg >= 1) {
    const undead = totalUndead(state, m);
    h += `<h3>Law · Reanimation</h3><ol class="stages">${TRANSFORM_STAGES.map((s, i) => `<li class="${i < stg ? 'done' : i === stg ? 'now' : ''}"><b>${s.label}</b>${i === stg + 1 || (i === stg && i < 6) ? ` <span class="muted">${esc(i === stg ? '' : s.need)}</span>` : ''}</li>`).join('')}</ol>
      <dl class="kv"><dt>Reanimated labourers</dt><dd>${undead.toLocaleString('en')}</dd><dt>Raised / crumbled / laid to rest</dt><dd>${(m.stats.raised || 0).toLocaleString('en')} / ${(m.stats.crumbled || 0).toLocaleString('en')} / ${(m.stats.laid || 0).toLocaleString('en')}</dd></dl>
      <p class="small muted">The raised work but eat nothing, pay no tax and have no voice. While the law permits raising, every province is ${-REANIMATION.happinessAll} less happy, and those where the dead outnumber a tenth of the living ${-REANIMATION.happinessHost} more. Away from deathly land or an ossuary they crumble quickly.</p>`;
    const want = permits(m) ? 'forbidden' : 'permitted';
    const why = whyNotLaw(state, m, want);
    h += `<div class="row"><button class="btn ${permits(m) ? '' : 'solid'}" ${act('law', { value: want })} ${why ? 'disabled' : ''}>${permits(m) ? `Forbid raising (${REANIMATION.repealAuthority} Authority)` : `Permit raising the dead (${REANIMATION.permitAuthority} Authority, legitimacy ${REANIMATION.permitLegitimacy})`}</button></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  }
  return h;
}

function talentBlock(c) {
  const learned = new Set(c.talents || []);
  let h = `<details class="talents"${c.talentPoints ? ' open' : ''}><summary>Talents · ${learned.size} learned${c.talentPoints ? ` · <b>${c.talentPoints} to spend</b>` : ''}</summary>`;
  for (const [bid, b] of Object.entries(BRANCHES)) {
    const acc = branchAccess(state, c, bid);
    const nodes = TALENTS.filter(t => t.branch === bid);
    if (acc && b.magic && !nodes.some(t => learned.has(t.id))) { h += `<div class="tb off"><span class="tb__n">${b.tree} · ${b.label}</span><span class="small muted">${esc(acc)}</span></div>`; continue; }
    h += `<div class="tb${acc ? ' off' : ''}"${acc ? ` title="${esc(acc)}"` : ''}><span class="tb__n">${b.tree} · ${b.label}</span><span class="nodes">${nodes.map(t => {
      const own = learned.has(t.id); const why = own ? null : whyNotTalent(state, c, t.id);
      return `<button class="node ${own ? 'on' : why ? '' : 'can'}" ${own || why ? 'aria-disabled="true"' : act('talent', { char: c.id, node: t.id })} data-tip="${esc(`<b>${t.letter} · ${t.label}</b><p class='small'>${t.effect}</p>${!own && why ? `<p class='small muted'>${why}</p>` : ''}`)}">${t.letter}</button>`;
    }).join('')}</span></div>`;
  }
  return h + '</details>';
}

// ------------------------------------------------------------------ expeditions (Prototype B)
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
function healthLabel(c) {
  return { healthy: 'healthy', injured: `injured (${c.healDays} days)`, grave: `gravely injured (${c.healDays} days)`, dead: 'dead' }[c.health];
}
function oddsClass(p) { return p >= 0.65 ? 'hi' : p >= 0.4 ? 'mid' : 'lo'; }

function siteBlock(p) {
  const m = me();
  const known = siteSummary(state, m, p);
  const ev = m.evidence[p.id] || {};
  let h = `<h3>Ancient site</h3><p class="small">${ev.hint ? esc(VARIANTS[p.site.variant].hint) : 'A ruin from before the Sundering. Its builders and purpose are unknown.'}</p>`;
  if (known.length) h += known.map(k => `<p class="small">• ${esc(k)}</p>`).join('');
  const mine = state.expeditions.find(e => e.civ === m.id && e.site === p.id && e.phase !== 'done');
  if (mine) h += `<p class="note">Your expedition is ${mine.phase === 'out' ? `on the road (${days(mine.daysLeft)})` : mine.phase === 'site' ? 'inside the ruin' : 'returning home'}.</p>`;
  else {
    const why = p.site.sanctum === 'sealed' ? 'The ruin has been sealed' : p.site.flooded ? 'The vault has flooded' : null;
    h += `<div class="row"><button class="btn solid" ${act('planHere', { prov: p.id })} ${why ? 'disabled' : ''}>Plan an expedition</button></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  }
  return h;
}

function heroCard(c, opts = {}) {
  const next = xpForLevel(c.level + 1), prev = xpForLevel(c.level);
  const profs = Object.entries(c.prof).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${PROFESSIONS[k].label} ${v}`).join(' · ');
  return `<div class="hero"><div class="hero__h"><b>${esc(c.name)}</b><span class="small muted">L${c.level} ${PROFESSIONS[c.profession].label} · ${ANCESTRIES[c.ancestry].label}</span></div>
    ${c.civ !== null ? bar((c.xp - prev) / Math.max(1, next - prev)) : ''}
    <div class="attrs">${ATTRS.map(a => `<div class="attr" title="${ATTR_NAME[a]}"><small>${ATTR_LABEL[a]}</small>${c.attrs[a]}${opts.train && c.attrPoints > 0 && c.attrs[a] < 20 ? `<button ${act('train', { char: c.id, attr: a })} aria-label="Train ${ATTR_NAME[a]}">+</button>` : ''}</div>`).join('')}</div>
    <div class="small">${esc(profs)}</div>
    <div class="small muted">${esc(c.trait)} · ${c.civ !== null ? `${{ away: state.ops.some(o => o.stage !== 'done' && o.members.includes(c.id)) ? 'on an operation' : 'on expedition', guard: 'on home duty', prisoner: 'imprisoned abroad' }[c.status] || c.status} · ${healthLabel(c)} · ` : ''}${c.civ !== null ? `${c.xp} XP` : `level ${c.level}`}${c.attrPoints ? ` · <b style="color:var(--brass-hi)">${c.attrPoints} attribute point${c.attrPoints > 1 ? 's' : ''}</b>` : ''}</div>
    ${c.deeds.length ? `<div class="small" style="margin-top:4px">${c.deeds.map(d => '★ ' + esc(d)).join('<br>')}</div>` : ''}
    ${opts.train ? talentBlock(c) : ''}
    ${opts.extra || ''}</div>`;
}

function expeditionsPanel() {
  const m = me();
  const roster = state.characters.filter(c => c.civ === m.id && c.health !== 'dead');
  const active = state.expeditions.filter(e => e.civ === m.id && e.phase !== 'done');
  let h = `<h2>Expeditions</h2><p class="small muted">Named adventurers explore ancient sites. Inside, you choose an approach for each obstacle: odds are exact, and unknown dangers stay unknown. Each adventurer is paid 1 gold a month.</p>`;

  for (const e of active) {
    const site = state.provinces[e.site];
    const members = chars(state, e.members);
    const coh = cohesion(state, members.filter(c => c.health !== 'dead'), e.shared || 0);
    const where = e.phase === 'out' ? `On the road to ${site.name}: ${days(e.daysLeft)}` : e.phase === 'home' ? `Returning home: ${days(e.daysLeft)}` : e.acting ? `${NODES[e.node].title}: attempt under way (${days(e.daysLeft)})` : `${NODES[e.node].title}: awaiting orders`;
    h += `<h3>${esc(site.name)}</h3><p class="small"><b>${esc(where)}</b> · supplies ${e.supplies} days${coh !== null ? ` · cohesion ${coh}` : ''}</p>
      <div class="party">${members.map(c => `<span class="pm ${c.health}">${esc(c.name.split(' ')[0])} · ${healthLabel(c)}</span>`).join('')}</div>
      <div class="elog">${e.log.slice(-4).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>
      <div class="row">${e.decision ? `<button class="btn solid" ${act('openDecision')}>Give orders</button>` : ''}${e.phase !== 'home' ? `<button class="btn" ${act('expRecall', { exp: e.id })}>Recall</button>` : ''}</div>`;
  }

  // planning
  const sites = knownSites(state, m);
  h += '<h3>Plan an expedition</h3>';
  if (!sites.length) h += '<p class="small muted">No ancient sites are known yet. Ruins (◈) appear when your surveyors survey a province that holds one.</p>';
  else {
    if (plan.site === null || !sites.some(p => p.id === plan.site)) plan.site = sites[0].id;
    const ready = roster.filter(c => c.status === 'home' && c.health === 'healthy');
    for (const id of [...plan.members]) if (!ready.some(c => c.id === id)) plan.members.delete(id);
    const memberIds = [...plan.members];
    const why = whyNotExpedition(state, m, plan.site, memberIds, plan.policy);
    const dist = findPath(state, m.capital, plan.site);
    const days = dist ? dist.slice(1).reduce((s, id) => s + moveDays(state, id), 0) : 0;
    h += `<select class="full" data-act="planSite" aria-label="Destination">${sites.map(p => `<option value="${p.id}" ${p.id === plan.site ? 'selected' : ''}>${esc(p.name)}${p.site.sanctum === 'sealed' ? ' (sealed)' : p.site.flooded ? ' (flooded)' : p.site.sanctum === 'taken' ? ' (emptied)' : ''}</option>`).join('')}</select>
      <p class="small muted">About ${days} days from your capital. ${siteSummary(state, m, state.provinces[plan.site]).join('. ') || 'Nothing is known of what lies inside.'}</p>`;
    h += ready.length ? ready.map(c => `<div class="pick ${plan.members.has(c.id) ? 'on' : ''}" ${act('planToggle', { id: c.id })}><input type="checkbox" ${plan.members.has(c.id) ? 'checked' : ''} tabindex="-1" aria-hidden="true"><span><b>${esc(c.name)}</b> <span class="muted small">L${c.level} ${PROFESSIONS[c.profession].label}</span></span></div>`).join('') : '<p class="small muted">No one is home and fit to travel.</p>';
    const sel = chars(state, memberIds);
    if (sel.length > 1) h += `<p class="small">Party cohesion: <b>${cohesion(state, sel, 0)}</b> <span class="muted">(60 + how well these people get on)</span></p>`;
    h += `<div class="seg">${Object.entries(POLICIES).map(([k, v]) => `<button class="${plan.policy === k ? 'on' : ''}" ${act('planPolicy', { policy: k })}>${v.label}<small>${v.supplies} days${v.note ? ' · ' + v.note : ''}</small></button>`).join('')}</div>
      <div class="row"><button class="btn solid" ${act('launch')} ${why ? 'disabled' : ''}>Set out</button><span class="small muted">${memberIds.length ? costLine(expeditionCost(memberIds.length, plan.policy)) : 'Choose adventurers'}</span></div>${why && memberIds.length ? `<div class="why">${esc(why)}</div>` : ''}`;
  }

  h += `<h3>Your adventurers (${roster.length})</h3>`;
  h += roster.map(c => heroCard(c, { train: true, extra: c.status === 'home' ? `<div class="row"><button class="btn" ${act('dismiss', { char: c.id })}>Dismiss</button></div>` : '' })).join('');
  const fallen = state.characters.filter(c => c.civ === m.id && c.health === 'dead');
  if (fallen.length) h += `<p class="small muted">Fallen: ${fallen.map(c => esc(c.name)).join(', ')}</p>`;

  h += '<h3>Adventurers\' hall</h3><p class="small muted">New candidates arrive each December. Hiring takes one person from your capital into your service.</p>';
  h += (m.hall || []).map((c, i) => heroCard(c, { extra: `<div class="row"><button class="btn" ${act('hire', { index: i })} ${m.stock.gold < hireCost(c) ? 'disabled' : ''}>Hire for ${hireCost(c)} gold</button></div>` })).join('') || '<p class="small muted">No candidates this year.</p>';

  const done = state.expeditions.filter(e => e.civ === m.id && e.phase === 'done').slice(-4).reverse();
  if (done.length) {
    h += '<h3>Past expeditions</h3>' + done.map(e => `<details class="small"><summary>${esc(state.provinces[e.site].name)} — ${esc(e.outcome || 'returned')} (${formatDate(e.ended)})</summary><div class="elog">${e.log.map(l => `<div>${esc(l.text)}</div>`).join('')}</div></details>`).join('');
  }
  return h;
}

function renderDecision() {
  decisionDirty = false;
  const el = $('#decision');
  const e = state ? myDecision() : null;
  if (!e || decisionHidden) { el.hidden = true; return; }
  const site = state.provinces[e.site];
  const view = nodeView(state, e);
  const members = chars(state, e.members);
  let h = `<p class="eyebrow"><span>Expedition · ${esc(site.name)}</span><span>${e.supplies} days of supplies</span></p><h2>${esc(view.title)}</h2>
    <p class="story">${esc(view.text)}</p>
    <div class="party">${members.map(c => `<span class="pm ${c.health}">${esc(c.name)} · ${PROFESSIONS[c.profession].label} ${c.prof[c.profession]}</span>`).join('')}</div>
    <div class="elog">${e.log.slice(-3).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>`;
  if (view.choices) {
    if (view.warning && site.site.sanctum === 'intact') h += `<p class="note">${esc(view.warning)}</p>`;
    for (const c of view.choices) {
      const disabled = site.site.sanctum !== 'intact' && c.id !== 'document';
      h += `<div class="appr ${disabled ? 'off' : ''}"><div><b>${esc(c.label)}</b></div><button class="btn solid" ${act('expChoose', { exp: e.id, option: c.id })} ${disabled ? 'disabled' : ''}>Choose</button><div class="meta">${esc(c.desc)}</div></div>`;
    }
  } else {
    for (const o of view.options) {
      const key = `${e.id}:${o.ap.id}`;
      let actor = o.actor, mod = o.mod, chance = o.chance;
      const eligible = o.ap.attr ? members.filter(c => !whyNotApproach(state, e, c, o.ap)) : [];
      if (o.ap.attr && actorPick[key] && eligible.some(c => c.id === actorPick[key])) {
        actor = members.find(c => c.id === actorPick[key]);
        mod = checkModifier(state, e, actor, o.ap); chance = passChance(mod, o.dc);
      }
      const sit = actor ? situational(state, e, actor, o.ap) : null;
      const pickSel = o.ap.attr && eligible.length > 1 ? `<select data-pick="${key}" aria-label="Who attempts it">${eligible.map(c => { const md = checkModifier(state, e, c, o.ap); return `<option value="${c.id}" ${actor && c.id === actor.id ? 'selected' : ''}>${esc(c.name.split(' ')[0])} (${Math.round(passChance(md, o.dc) * 100)}%)</option>`; }).join('')}</select>` : actor ? `<span>${esc(actor.name)}</span>` : '';
      h += `<div class="appr ${o.why ? 'off' : ''}"><div><b>${esc(o.ap.label)}</b><span class="tag">${esc(o.ap.tag)}</span></div>
        <div class="odds ${o.ap.attr ? oddsClass(chance) : 'hi'}">${o.ap.attr ? Math.round(chance * 100) + '%' : '—'}</div>
        <div class="meta">${o.ap.attr ? `${ATTR_LABEL[o.ap.attr]} + ${PROFESSIONS[o.ap.prof].label}${o.ap.altProf ? '/' + PROFESSIONS[o.ap.altProf].label : ''} · DC ${o.dc}${sit && sit.items.length ? ' · ' + sit.items.map(([n, v]) => `${n} ${v > 0 ? '+' : ''}${v}`).join(', ') : ''}` : 'No check'} · ${days(o.ap.days)} · <span class="${o.ap.lethal ? 'lethal' : ''}">${esc(o.risk)}</span>${pickSel ? ' · ' + pickSel : ''}${o.why ? ` · <span class="why">${esc(o.why)}</span>` : ''}</div>
        <div class="meta"><button class="btn solid" ${act('expChoose', { exp: e.id, option: o.ap.id })} ${o.why || (o.ap.attr && chance === 0) ? 'disabled' : ''}>Attempt</button></div></div>`;
    }
  }
  h += `<div class="row"><button class="btn" ${act('expChoose', { exp: e.id, option: 'withdraw' })}>Withdraw</button><button class="btn" ${act('hideDecision')}>Decide later</button><span class="small muted">While waiting, the party uses a day of supplies each day.</span></div>`;
  el.innerHTML = h;
  el.hidden = false;
}

// ------------------------------------------------------------------ events
function bindGlobal() {
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && state) setTab(b.dataset.tab); });
  $('#speed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && state) setSpeed(+b.dataset.speed); });
  document.querySelector('.modes').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !map) return;
    map.mode = b.dataset.mode; map.dirtyBase = true;
    const lg = $('#legend');
    lg.hidden = map.mode !== 'environment' && map.mode !== 'diplomacy';
    lg.innerHTML = map.mode === 'diplomacy'
      ? [['#4f8a48', 'Allied'], ['#4f6f98', 'Non-aggression pact'], ['#b89a52', 'Trade partner'], ['#a83a2e', 'At war'], ['#77736b', 'Truce']].map(([c, l]) => `<span><span class="swatch" style="background:${c}"></span>${l}</span>`).join('') + '<span class="muted">· stripes: occupied</span>'
      : INFLUENCE_ORDER.map(k => `<span><span class="swatch" style="background:${INFLUENCES[k].color}"></span>${INFLUENCES[k].label}</span>`).join('') + '<span class="muted">· surveyed land only</span>';
    document.querySelectorAll('.modes button').forEach(x => x.classList.toggle('on', x === b));
  });
  document.querySelector('.zoom').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !map) return;
    if (b.dataset.zoom === 'fit') map.fit();
    else { const r = map.canvas.getBoundingClientRect(); map.zoomAt(r.left + r.width / 2, r.top + r.height / 2, +b.dataset.zoom); }
  });
  window.addEventListener('keydown', (e) => {
    if (!state || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); setSpeed(speedIdx ? 0 : lastSpeed); }
    else if (/^Digit[1-4]$/.test(e.code)) setSpeed(+e.code.slice(5));
  });
  window.addEventListener('resize', () => { if (map) map.resize(); });

  const panel = $('#panel');
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.disabled) return;
    handle(b.dataset.act, JSON.parse(b.dataset.arg || '{}'));
  });
  panel.addEventListener('change', (e) => {
    const d = e.target.closest('input[data-draft]');
    if (d) {
      const v = Math.max(0, parseInt(d.value, 10) || 0);
      if (d.dataset.draft === 'trade') ui.trade.qty = v;
      else if (d.dataset.draft === 'peace') ui.peace.gold = v;
      else if (d.dataset.draft === 'muster') ui.muster = { men: Math.max(0, parseInt($('#mus-men')?.value, 10) || 0), dead: Math.max(0, parseInt($('#mus-dead')?.value, 10) || 0), guns: Math.max(0, parseInt($('#mus-guns')?.value, 10) || 0) };
      d.blur(); panelDirty = true; return;
    }
    const s = e.target.closest('select[data-act]');
    if (!s) return;
    if (s.dataset.act === 'planSite') { plan.site = s.value === '' ? null : +s.value; panelDirty = true; return; }
    if (s.dataset.act === 'opsDraft') { const f = s.dataset.field; opsDraft[f] = f === 'tech' ? s.value : +s.value; panelDirty = true; return; }
    if (s.dataset.act === 'joinCompany') { if (s.value !== '') cmd({ type: 'joinCompany', company: JSON.parse(s.dataset.arg).company, char: +s.value }); return; }
    if (s.dataset.act === 'armyPlan') { cmd({ type: 'plan', army: JSON.parse(s.dataset.arg).army, plan: s.value }); return; }
    if (s.dataset.act === 'tradeDraft') {
      const f = s.dataset.field;
      ui.trade[f] = f === 'good' ? s.value : f === 'sell' ? s.value === '1' : +s.value;
      if (f === 'good') ui.trade.qty = s.value === 'food' ? 6000 : 30;
      panelDirty = true; return;
    }
    handle('method', { ...JSON.parse(s.dataset.arg), method: s.value });
  });
  const dec = $('#decision');
  dec.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.disabled) return;
    handle(b.dataset.act, JSON.parse(b.dataset.arg || '{}'));
  });
  dec.addEventListener('change', (e) => {
    const s = e.target.closest('select[data-pick]');
    if (!s) return;
    actorPick[s.dataset.pick] = +s.value; decisionDirty = true;
  });

  // tooltips
  const tip = $('#tip');
  document.addEventListener('mouseover', (e) => {
    if (!state) return;
    const r = e.target.closest('[data-tipres],[data-tip]');
    if (!r) { tip.hidden = true; return; }
    tip.innerHTML = r.dataset.tipres ? resTip(r.dataset.tipres) : r.dataset.tip;
    tip.hidden = false;
    const rc = r.getBoundingClientRect();
    const tw = Math.min(300, window.innerWidth - 16);
    tip.style.left = Math.max(8, Math.min(window.innerWidth - tw - 8, rc.left)) + 'px';
    const below = rc.bottom + 6;
    tip.style.top = (below + tip.offsetHeight > window.innerHeight ? Math.max(8, rc.top - tip.offsetHeight - 6) : below) + 'px';
  });
}

function handle(a, arg) {
  switch (a) {
    case 'clear': cmd({ type: 'clear', prov: arg.prov, troops: parseInt($('#clear-n')?.value, 10) || 0 }); break;
    case 'method': cmd({ type: 'setMethod', prov: arg.prov, id: arg.id, method: arg.method }); break;
    case 'save': autosave(); toast('Saved in this browser.'); break;
    case 'export': {
      const blob = new Blob([serialize(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `age-of-sovereigns-${state.seed}-year${Math.floor(state.day / 365) + 1}.json`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case 'import': {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => {
        try { const g = deserialize(await inp.files[0].text()); start(g.state, g.geo); toast('Save loaded.'); }
        catch (e) { toast('Could not load that file: ' + e.message, true); }
      };
      inp.click();
      break;
    }
    case 'newgame': setSpeed(0); $('#start').hidden = false; break;
    case 'planHere': plan.site = arg.prov; setTab('expeditions'); break;
    case 'planToggle': plan.members.has(arg.id) ? plan.members.delete(arg.id) : plan.members.add(arg.id); panelDirty = true; break;
    case 'planPolicy': plan.policy = arg.policy; panelDirty = true; break;
    case 'launch':
      if (cmd({ type: 'expedition', site: plan.site, members: [...plan.members], policy: plan.policy })) { plan.members.clear(); toast('The expedition sets out.'); }
      break;
    case 'openDecision': decisionHidden = false; decisionDirty = true; break;
    case 'hideDecision': decisionHidden = true; decisionDirty = true; break;
    case 'selArmy': ui.selArmy = ui.selArmy === arg.id ? null : arg.id; map.selArmy = ui.selArmy; panelDirty = true;
      if (ui.selArmy !== null) toast('Click a province on the map, then “March here”.');
      break;
    case 'march': if (cmd({ type: 'march', army: arg.army, to: arg.to })) toast('The army marches.'); break;
    case 'muster': {
      const v = (id) => Math.max(0, parseInt($(id)?.value, 10) || 0);
      const o = { men: v('#mus-men'), dead: v('#mus-dead'), guns: v('#mus-guns') };
      const r = applyCommand(state, { civ: state.playerCiv, type: 'muster', ...o, army: arg.army });
      if (!r.ok) toast(r.reason, true);
      else { ui.selArmy = r.detail.army; map.selArmy = ui.selArmy; ui.muster = null; toast('Mustered. Select a province to march.'); }
      panelDirty = hudDirty = true;
      break;
    }
    case 'goto': selected = arg.prov; map.selected = arg.prov; setTab('province'); break;
    case 'peaceMode': ui.peace.mode = arg.mode; ui.peace.cede = []; panelDirty = true; break;
    case 'peaceToggle': { const c = ui.peace.cede; const i = c.indexOf(arg.prov); i >= 0 ? c.splice(i, 1) : c.push(arg.prov); panelDirty = true; break; }
    case 'peace': {
      const gold = arg.from == null ? 0 : Math.max(0, parseInt($('#peace-gold')?.value, 10) || 0);
      const r = applyCommand(state, { civ: state.playerCiv, type: 'peace', war: arg.war, from: arg.from, cede: arg.cede, gold });
      if (!r.ok) toast(r.reason, true); else toast(r.detail?.pending ? 'Your envoy carries the offer.' : 'Peace is signed.');
      panelDirty = hudDirty = true; map.dirtyBase = true;
      break;
    }
    case 'treaty': {
      const r = applyCommand(state, { civ: state.playerCiv, ...arg, type: 'treaty' });
      if (!r.ok) toast(r.reason, true); else toast(r.detail?.pending ? 'Proposal sent.' : 'Agreement signed.');
      panelDirty = true; map.dirtyBase = true;
      break;
    }
    case 'opsCmd': {
      const ok = cmd(arg);
      if (ok && arg.type === 'ransom') toast('The ransom is paid. They are on their way home.');
      if (ok && arg.type === 'guard') toast(arg.on ? 'The company is stationed at home.' : 'The company stands down.');
      break;
    }
    case 'opsSet': Object.assign(opsDraft, arg); panelDirty = true; break;
    case 'opsLaunch': {
      const { company, kind, target, tech, cover, method } = opsDraft;
      if (cmd({ type: 'operation', company, kind, target, tech, cover, method })) toast('The company begins its preparations.');
      break;
    }
    case 'opsAcquire': Object.assign(opsDraft, { kind: 'knowledge', target: arg.target, tech: arg.tech }); panelDirty = true; $('#panel').scrollTop = 0; break;
    case 'formToggle': { const f = opsDraft.form; const i = f.indexOf(arg.id); i >= 0 ? f.splice(i, 1) : f.push(arg.id); panelDirty = true; break; }
    case 'formCompany': if (cmd({ type: 'formCompany', members: [...opsDraft.form] })) { opsDraft.form = []; toast('A new company is founded.'); } break;
    case 'declare': if (cmd({ type: 'declare', target: arg.target, objective: arg.objective })) { toast('War is declared.', true); setTab('war'); } break;
    case 'expChoose': cmd({ type: 'expChoose', exp: arg.exp, option: arg.option, actor: actorPick[`${arg.exp}:${arg.option}`] || null }); break;
    default: cmd({ type: a, ...arg });
  }
}

function bindMap() {
  const c = map.canvas;
  let down = null, moved = false;
  const pointers = new Map();
  c.addEventListener('pointerdown', (e) => {
    c.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down = { x: e.clientX, y: e.clientY }; moved = false;
  });
  c.addEventListener('pointermove', (e) => {
    const tipEl = $('#maptip');
    if (pointers.has(e.pointerId)) {
      const prev = pointers.get(e.pointerId);
      if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 0) map.zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, d1 / d0);
      } else map.pan(e.clientX - prev.x, e.clientY - prev.y);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) moved = true;
      tipEl.hidden = true;
      return;
    }
    const pid = map.provinceAt(e.clientX, e.clientY);
    if (pid !== map.hover) { map.hover = pid; }
    if (pid === null) { tipEl.hidden = true; return; }
    const r = map.canvas.getBoundingClientRect();
    tipEl.textContent = map.tooltip(pid);
    tipEl.hidden = false;
    tipEl.style.left = (e.clientX - r.left + 14) + 'px'; tipEl.style.top = (e.clientY - r.top + 14) + 'px';
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (down && !moved && pointers.size === 0) {
      const pid = map.provinceAt(e.clientX, e.clientY);
      if (pid !== null) { selected = pid; map.selected = pid; setTab('province'); }
    }
    if (pointers.size === 0) down = null;
  };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); down = null; });
  c.addEventListener('pointerleave', () => { map.hover = null; $('#maptip').hidden = true; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); map.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
}

// Read-only handle for automated playtests and the browser console.
window.__aos = { get state() { return state; }, get map() { return map; }, select(pid) { selected = pid; map.selected = pid; setTab('province'); } };

boot();
