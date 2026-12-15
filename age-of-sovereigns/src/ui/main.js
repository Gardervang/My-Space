import { PATH_ARTS, ARCANA } from '../sim/arcana.js'; // MPA-01
import { CAPS as CAPABILITY } from '../sim/capabilities.js';
import { relicOwner, relicPrice, whyNotBuyRelic, findOwner, MORTAL, licenceFactor } from '../sim/mortal.js';
import { cue } from './sound.js';
import { rc, RC, TOUCH } from './input.js';
// Age of Sovereigns — browser front end (Prototypes A–D).
// Map first: the map fills the screen. Clicking a province, army, surveyor or company opens one
// compact inspector (overview first, details on tabs); realm screens open one at a time from the
// dock; alerts along the top say what needs attention. The UI only reads state and issues
// validated commands; the simulation lives in ../sim.

import { shortage } from '../sim/supply.js';
import { waterReport, basinName, droughtOf } from '../sim/water.js';
import { peopleReport, MOBILITY, ADMISSION, FOREIGN, onTheRoad } from '../sim/migration.js';
import { PRIVATE, MONEY, LEVY, whyNotLevy, savingsOf, employersOf } from '../sim/money.js';
import { PRICES } from '../sim/prices.js';
import { CREDIT, ABROAD, standingOf, rateOf, debtOf, debtCap, borrowRoom, whyNotBorrow, whyNotRepay, canLend, foreignRate, lenderAnswer, claimsOf } from '../sim/credit.js';
import {
  GOODS, LABEL, FIELDS, TECHS, TRADITIONS, BUILDINGS, BUILDING_ORDER, TIERS, TERRAIN, ANCESTRIES,
  THREATS, SPEEDS, WAR, FRONTIER, MILITARY, CAPS, HERALDRY,
} from '../sim/data.js';
import { armsSVG, armsOf } from './heraldry.js';
import { eventView, worthOf } from './events_ui.js';
import { paintEvent } from './scenes.js';
import {
  applyCommand, formatDate, settledProvinces, ownedProvinces, whyNotBuild, whyNotUpgrade,
  whyNotClaim, whyNotSettle, whyNotTradition, whyNotRecruit, whyNotClear, whyNotTrade, charterCost,
  settleCost, settleSource, staffing, productivity, housingCap, workers, jobs, slotsUsed, slotCap, countType,
  adminLoad, adminCapacity, charterSlots, nationalStability, totalPopulation, netFlow, threatOdds,
  marketPrice, marketRoom, traditionCost, has, roundStrength, routeDays, findPath, surveyDays, whyNotMethod, tinAccess,
  storageCaps, fulfilOf, isConnected, buildCost, threatStrength, discoveryPrereq, whyNotExplore, whyNotCompanyExpedition,
  seaCharted,
} from '../sim/sim.js';
import {
  ATTR_LABEL, PROFESSIONS, VARIANTS, NODES, nodeView, chars, knownSites, siteSummary, discoveryAvailable, discoveryCost,
} from '../sim/sites.js';
import { advance, mandateIncome } from '../sim/ai.js';
import { townNetwork, ROLE_TEXT, linkKindWord } from '../sim/nodes.js';
import { envForecast, envSources, stageOf, envOf, hybridName, methodEnvOk, methodEnvText, envHabDelta } from '../sim/env.js';
import { whyNotLaw, permits, TRANSFORM_STAGES, transformStage, totalUndead, pathProfile, whyNotLayToRest } from '../sim/paths.js';
import { INFLUENCES, INFLUENCE_ORDER, STAGES, DORMANT_GOODS, REANIMATION, ENV, techCost, INFRA, METAL, goodName, INSTITUTIONS, BRANCHES, ASCENSIONS, ASCEND, FIELD_INFO, SCHOLARS, AUTHORITIES } from '../sim/data.js';
import { diffusionView, DIFFUSION, whyNotSecrecy } from '../sim/diffusion.js';
import { linkOf, linkName, edgeFeature, featureLabel, whyNotBuildLink, linkCost, linkDays, whyNotDamageLink, roadPlan } from '../sim/links.js';
import { serialize, deserialize } from '../sim/save.js';
import { MapView, ECO_LAYERS, ramp } from './map.js';
import { nui, fleetInspector, shipyardBlock } from './navy_ui.js';
import { battleInspector, bui, openBattleFor, assessment } from './battle_ui.js';
import { worldPanel, dawnView } from './world_ui.js';
import { orderPanel } from './order_ui.js';
import { contextAction, contextActions, targetProvince, setRiskPref, getRiskPref, shortlist, menuFacts } from './context.js';
import { stanceLine, RISK_LABEL } from '../sim/stances.js';
import { supplyOf } from '../sim/attrition.js';
import { fleetReady, inSeaBattle, fleetPower } from '../sim/navy.js';
import { commanderOf } from '../sim/command.js';
import { ui, warPanel, diploPanel, provinceWarBlock, foreignBlock, armyCard, musterBlock, musterOrder, draftClause } from './war_ui.js';
import { uui } from './unions_ui.js'; // ASP-7
import { warsOf, atWar, hasTreaty, armyPower, seaLinks, isPort, sailDays, realmPower, pathDays, inBattle, scoreFor, warScore, exhaustionStage, demandAllowance, opponentLeader } from '../sim/war.js';
import { opsPanel, opsDraft, opsAlert } from './ops_ui.js';
import { KIND_LABEL } from '../sim/victories.js';
import { wishBlock, aheadBlock, opensLine, milestoneBadge, milestoneSummary, hybridBlock } from './catalogue_ui.js';
import { governmentBlock, govDraft, institutionsBlock, masteryBlock, postsBlock, reignAlert } from './gov_ui.js';
import { currentEra, entryTitle } from '../sim/legacy.js';
import { recruitCost, recruitDays, moodParts, expeditionMembers } from '../sim/sim.js';
import { councilAdvice } from '../sim/council.js';
import { DOMAINS, MANDATE } from '../sim/data.js';
import { cui, companiesScreen, profileCard, expeditionForm, expeditionCard, healthLabel, voyageDecisionHtml } from './company_ui.js';
import { voyNode, resolveRoles, whyNotChartSea, chartSeaDays, explorerDoing, chartTargets, voyageCharted } from '../sim/voyages.js';
import { companiesOf, readyMembers, prisonersOf, companyProfile } from '../sim/ops.js';
import { initFront, showHome, showIntro, frontOpen, busy } from './front.js';
import { prepareGeo, storeGeo } from './prebuild.js';
import { clearGeoCache } from '../sim/geocache.js';
import { decisionView, mysteryLine, dangers, settleImage } from './decide_ui.js';
import { settings, loadSettings, writeSlot, latestSlot } from './prefs.js';
import { initMenus, openSlots, openSettings } from './menu.js';
import { anomaliesLeft } from '../sim/decisions.js';
import { AGES, currentAge, INVESTIGATION, ageStarts } from '../sim/ages.js';
import { threatForecast } from '../sim/threats.js';
import { biomeLabel } from './biome.js';
import { politicsPanel, politicsTitle, polDraft } from './politics_ui.js';
import { ambitionPanel, provinceAmbitionLines, ambitionAlerts, ambitionDangers, endingView } from './ambition_ui.js';
import { endingFor, ackEnding } from '../sim/ambition.js';
import { currentAim, panelOpen, PANEL_RULES } from '../sim/guide.js';
import { storyPanel, storyAlert } from './origin_ui.js';
import { worksPanel, worksAlert } from './legend_ui.js';
import { minorsPanel, minorsAlert } from './minors_ui.js';
import { faithPanel, faithLine } from './faith_ui.js';
import { regionsPanel, regionLine, regionAlerts } from './regions_ui.js';
import { landOverview, landInspector, landChip, atlasPanel, atlasRows, atlasSort, atlas } from './land_ui.js';
import { landHab } from '../sim/land.js';
import { whyNotUnleash } from '../sim/legend.js';
import { GREAT_WORKS } from '../sim/data.js';
import { spellbookPanel } from './magic_ui.js';
import { courtsPanel, mindDebugPanel } from './mind_ui.js'; // LIS-01
import { enginesBlock } from './industry_ui.js'; // IND-01
import { masteryView } from '../sim/late.js'; // LATE-01
import { SPELLS, whyNotCast, costText, spellsKnown } from '../sim/magic.js';
import { ascensionsOf, ascendCost, roadOf, whyNotAscend, upkeepOf } from '../sim/ascension.js';
import { offerReason, directable, directCost, directMult, studyCost, breadthMult, branchesStudied, branchView, BREADTH, practiceGap, scholarSplit, drawsOnFields } from '../sim/knowledge.js';

const $ = (s) => document.querySelector(s);
function readMuster() {
  const v = (id) => Math.max(0, parseInt($(id)?.value, 10) || 0);
  const extra = {};
  for (const el of document.querySelectorAll('input[id^="mus-u-"]')) { const n = Math.max(0, parseInt(el.value, 10) || 0); if (n) extra[el.id.slice(6)] = n; }
  return { men: v('#mus-men'), dead: v('#mus-dead'), guns: v('#mus-guns'), extra };
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let state = null, geo = null, map = null;
let dawnAge = 0; // the last age whose dawn the player has seen
let speedIdx = 0, lastSpeed = 2, acc = 0, lastT = 0;
let screen = null;                 // the open realm screen, if any
let sel = null;                    // what the inspector shows: { kind: 'prov'|'army'|'explorer'|'company', id }
let inspTab = 'overview';
let inspOpen = false;               // UX-01: the full inspector (level 3) opens on request; the selection card is always there
let panelDirty = true, hudDirty = true, inspDirty = true, alertsDirty = true;
let lastSig = '', seenChron = null, lastPanelDay = -1, lastInspDay = -1;
let decisionKey = '', decisionHidden = false, decisionDirty = true;
let eventShown = null, eventResume = 0;
let decisionOpen = null, lookAway = null; // a decision opened from the alerts; one set aside to look at the map
let newsDirty = true;
const news = { tab: 'realm', folded: false, unread: { realm: 0, world: 0 }, top: { realm: null, world: null } };   // the story event on screen, and the speed to return to afterwards

const me = () => state.civs[state.playerCiv];
const SHORT = { food: 'Food', timber: 'Timber', stone: 'Stone', iron: 'Metal', equipment: 'Equip.', civgoods: 'Goods', coal: 'Coal', horses: 'Horses', mana: 'Mana', essence: 'Essence' };
// A special good shows once the realm holds some, makes some, or (coal) can use it; the HUD stays short.
const producing = (m, g) => settledProvinces(state, m).some(p => p.settlement.buildings.some(b => (BUILDINGS[b.type].methods[b.method] || BUILDINGS[b.type].methods.traditional).out[g]));
const goodVisible = (m, g) => !DORMANT_GOODS[g] || m.stock[g] > 0 || (g === 'coal' && has(m, DORMANT_GOODS[g])) || (has(m, DORMANT_GOODS[g]) && producing(m, g));
function act(a, arg = {}) { return `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`; }
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const TERRAIN_GLYPH = { plains: '≈', forest: '♣', hills: '◠', mountains: '▲', marsh: '≋', desert: '∴', tundra: '❄' };

const SCREENS = {
  realm: { label: 'Realm', tab: 'Realm', key: 'KeyR', fn: () => realmPanel() },
  economy: { label: 'Economy', key: 'KeyE', fn: () => economyPanel() },
  knowledge: { label: 'Knowledge', key: 'KeyK', fn: () => knowledgePanel() },
  companies: { label: 'Companies', key: 'KeyC', fn: () => companiesScreen(state) },
  ops: { label: 'Operations', key: 'KeyO', fn: () => opsPanel(state) },
  war: { label: 'War', tab: 'Armies & wars', key: 'KeyW', fn: () => warPanel(state) },
  diplomacy: { label: 'Diplomacy', key: 'KeyD', fn: () => diploPanel(state) },
  order: { label: 'World order', tab: 'World order', key: 'KeyI', fn: () => orderPanel(state) },
  ambition: { label: 'Ambition', key: 'KeyA', fn: () => ambitionPanel(state) },
  politics: { label: 'Politics', tab: 'Court & politics', key: 'KeyP', fn: () => politicsPanel(state) },
  chronicle: { label: 'Chronicle', key: 'KeyL', fn: () => chroniclePanel() },
  story: { label: 'Origin story', tab: 'Story', key: 'KeyY', fn: () => storyPanel(state) }, // ASP-1
  spells: { label: 'Spellbook', tab: 'Spellbook', key: 'KeyQ', fn: () => spellbookPanel(state) }, // ASP-2
  works: { label: 'Great works', tab: 'Great works', key: 'KeyV', fn: () => worksPanel(state) }, // ASP-3
  minors: { label: 'Free peoples', tab: 'Free peoples', key: 'KeyF', fn: () => minorsPanel(state) }, // ASP-4
  battle: { label: 'Battle Inspector', tab: 'Battles', key: 'KeyB', fn: () => battleInspector(state) },
  world: { label: 'The Ages of the World', tab: 'Ages', key: 'KeyG', fn: () => worldPanel(state) },
  people: { label: 'Population', tab: 'People', key: 'KeyH', fn: () => populationPanel() },
  faith: { label: 'Faith & culture', tab: 'Faith & culture', key: 'KeyX', fn: () => faithPanel(state) }, // ASP-8
  council: { label: 'Council advice', tab: 'Council', key: 'KeyU', fn: () => councilPanel() },
  admin: { label: 'Administration', tab: 'Administration', key: 'KeyJ', fn: () => adminPanel() },
  regions: { label: 'Regions', tab: 'Regions', key: 'KeyZ', fn: () => regionsPanel(state) }, // ASP-12
  atlas: { label: 'Province Atlas', tab: 'Atlas', key: 'KeyS', fn: () => atlasPanel(state) }, // LGS-01
  courts: { label: 'Foreign courts', tab: 'Courts', key: 'Digit5', fn: () => courtsPanel(state) }, // LIS-01
  minds: { label: 'AI minds (debug)', tab: 'AI minds', key: 'Digit0', fn: () => mindDebugPanel(state) }, // LIS-01
};
// UX-02: eight windows, each a set of tabs over the screens above (one look, one way to move about)
const WINDOWS = {
  government: { label: 'Government', tabs: ['council', 'realm', 'regions', 'atlas', 'politics', 'admin'] },
  economy: { label: 'Economy', tabs: ['economy', 'works'] },
  population: { label: 'Population', tabs: ['people', 'faith'] },
  knowledge: { label: 'Knowledge', tabs: ['knowledge', 'spells'] },
  military: { label: 'Military', tabs: ['war', 'battle'] },
  diplomacy: { label: 'Diplomacy', tabs: ['diplomacy', 'courts', 'minors', 'order', 'minds'] },
  adventuring: { label: 'Adventuring', tabs: ['companies', 'ops'] },
  chronicle: { label: 'Chronicle', tabs: ['story', 'chronicle', 'world', 'ambition'] },
};
const winOf = (id) => Object.keys(WINDOWS).find(w => WINDOWS[w].tabs.includes(id));
const lastTab = {}, shownTabs = {};
let frameN = 0;
let tabDots = {};
const tabOpen = (id) => settings.allPanels || panelOpen(state, me(), id);

// ------------------------------------------------------------------ boot
function boot() {
  loadSettings();
  news.folded = !!settings.newsFolded;
  initFront({
    lastSave: () => latestSlot(),
    mapSize: () => settings.mapSize,
    onNew: (g) => { start(g.state, g.geo); showIntro(state, () => { setSpeed(0); alertsDirty = true; }); },
    onLoad: () => openSlots('load'),
    onSettings: () => openSettings(),
  });
  initMenus({
    saveText: () => serialize(state),
    saveInfo: () => saveInfo(),
    load: (text) => loadText(text),
    importFile: () => importFile(),
    exportFile: () => handle('export', {}),
    toast: (t, bad) => toast(t, bad),
    changed: (k) => {
      if (k === 'newsFolded') { news.folded = settings.newsFolded; newsDirty = true; }
      if (k === 'mapDetail' && map) map.detail = settings.mapDetail;
      alertsDirty = true;
    },
  });
  bindGlobal();
  bindNews();
  showHome();
}

function start(s, g) {
  state = s; geo = g;
  seenChron = state.chronicle[state.chronicle.length - 1];
  news.top = { realm: null, world: null }; news.unread = { realm: 0, world: 0 }; newsDirty = true;
  if (!map) { map = new MapView($('#map'), geo, state); bindMap(); bindNav(); bindOutliner(); }
  else map.setState(state, geo);
  nav.hist = []; nav.i = -1; renderPins(); olWasPhone = olPhone(); toggleOutliner(uiStore()[olKey()] ?? olWasPhone); renderOutliner(); // on a phone the outliner starts folded: it would cover the map
  map.detail = settings.mapDetail;
  map.resize();
  map.selected = null; map._hlKey = null; ui.selArmy = null; map.selArmy = null;
  map.fit();
  map.centerOn(me().capital, 1.9);
  setSpeed(0);
  screen = null; sel = null; inspTab = 'overview';
  cui.member = null; cui.exp = { company: null, policy: 'balanced', site: null }; cui.form = [];
  decisionKey = ''; decisionHidden = false; decisionDirty = true;
  dawnAge = currentAge(state); $('#dawn').hidden = true;
  eventShown = null; eventResume = 0; $('#event').hidden = true; decisionOpen = null; lookAway = null;
  select({ kind: 'prov', id: me().capital });
  panelDirty = hudDirty = inspDirty = alertsDirty = true;
  if (!lastT) requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ campaign closure
let endingNow = null;
function showEnding(e) {
  endingNow = e;
  setSpeed(0);
  const v = endingView(state, e);
  $('#ending-title').textContent = v.title;
  $('#ending').className = `modal ending ${v.cls}`;
  $('#ending-body').innerHTML = v.html;
  $('#ending').hidden = false;
}
function closeEnding(choice) {
  ackEnding(state, state.playerCiv, endingNow);
  endingNow = null;
  $('#ending').hidden = true;
  if (choice === 'observe') { cmd({ type: 'delegate', on: true }); toast('Your council governs now. Watch the world go on.'); }
  if (choice === 'menu') { autosave(); showHome(); }
  panelDirty = hudDirty = alertsDirty = true;
}

// A new age: its painting, name and question, full screen, while the world waits.
function showDawn(n) {
  dawnAge = n;
  const v = dawnView(n), img = $('#dawn-img');
  img.hidden = !v.image; if (v.image) { img.onerror = () => { img.hidden = true; }; img.src = v.image; }
  $('#dawn-eye').textContent = v.eyebrow; $('#dawn-title').textContent = v.title;
  $('#dawn-q').textContent = v.question; $('#dawn-text').textContent = v.text[0].toUpperCase() + v.text.slice(1);
  $('#dawn').hidden = false; $('#dawn-go').focus();
}
function closeDawn() { $('#dawn').hidden = true; hudDirty = panelDirty = true; }

// ------------------------------------------------------------------ main loop
function frame(t) {
  const dt = lastT ? Math.min(0.25, (t - lastT) / 1000) : 0;
  lastT = t;
  if (state && speedIdx > 0 && !frontOpen() && !eventShown && $('#ending').hidden && $('#dawn').hidden) {
    acc += dt * SPEEDS[speedIdx - 1];
    let n = 0;
    while (acc >= 1 && n < 30) { advance(state); acc -= 1; n++; afterDay(); if ((me().inbox || []).length || (settings.pauseEvents && (me().pending || []).some(pe => pe.id !== lookAway))) { acc = 0; break; } }
  }
  if (state && !state.legacy && currentAge(state) > dawnAge && $('#ending').hidden && !frontOpen()) showDawn(currentAge(state));
  if (state && $('#ending').hidden && !frontOpen()) {
    const e = endingFor(state, state.playerCiv);
    if (e) showEnding(e);
  }
  if (state) {
    const sig = signature();
    if (sig !== lastSig) { lastSig = sig; map.dirtyBase = true; panelDirty = inspDirty = alertsDirty = true; }
    if (hudDirty) renderHud();
    if (screen && (panelDirty || (state.day - lastPanelDay >= 5 && speedIdx > 0))) renderScreen();
    if (inspDirty || (sel && state.day - lastInspDay >= 3 && speedIdx > 0)) renderInspector();
    if (alertsDirty) renderAlerts();
    if (newsDirty) renderNews();
    if (decisionDirty) renderDecision();
    renderEvent();
    map.draw(t);
    if (!(frameN++ % 3) && !document.body.classList.contains('mini-off')) map.drawMinimap($('#minimap'));
  }
  requestAnimationFrame(frame);
}

function afterDay() {
  hudDirty = true;
  if (state.day % 3 === 0) alertsDirty = true;
  const last = state.chronicle[state.chronicle.length - 1];
  if (last !== seenChron) {
    const idx = state.chronicle.lastIndexOf(seenChron);
    for (const e of state.chronicle.slice(idx + 1)) {
      const mine = e.civ === state.playerCiv;
      if (!mine && (!e.pub || (e.civ !== null && !state.provinces.some(p => p.owner === e.civ && me().knowledge[p.id] > 0)))) continue;
      news.unread[mine ? 'realm' : 'world']++;
      if (!mine) continue;
      const grave = /declares war on |proposes|fell to .* occupied/.test(e.text) && !e.text.startsWith(me().short + ' declares');
      if (grave) setSpeed(0);
    }
    seenChron = last;
    newsDirty = true;
    panelDirty = inspDirty = alertsDirty = true;
  }
  watchBattles();
  const pending = myDecision() || myVoyage();
  const key = pending ? `${pending.id}:${pending.node}:${Object.keys(pending.attempted).length}:${pending.log.length}` : '';
  if (key !== decisionKey) {
    decisionKey = key; decisionDirty = true; alertsDirty = true;
    if (pending) { decisionHidden = false; setSpeed(0); }
  }
  if ((settings.autosave === 'year' && state.day % 365 === 0) || (settings.autosave === 'season' && state.day % 91 === 0)) autosave();
}

// Major battles and the player's own: pause (and open the inspector) or slow down, as set.
const seenBattles = new Set();
function watchBattles() {
  if (!state.battles.length) return;
  const m = me();
  for (const b of state.battles) {
    if (seenBattles.has(b.id)) continue;
    seenBattles.add(b.id);
    if (settings.battlePause === 'off') continue;
    const mine = state.armies.filter(a => a.civ === m.id && (b.armies || []).includes(a.id)).reduce((s, a) => s + a.men + a.dead, 0);
    const total = (b.start?.att?.men || 0) + (b.start?.att?.dead || 0) + (b.start?.def?.men || 0) + (b.start?.def?.dead || 0);
    const own = mine > 0 && mine >= +settings.battleSize;
    const major = total >= 10000 && (m.knowledge[b.prov] || 0) > 0;
    if (!own && !major) continue;
    const p = state.provinces[b.prov];
    if (settings.battlePause === 'pause') {
      setSpeed(0);
      openBattleFor(b.prov); if (window.matchMedia('(max-width: 860px)').matches && sel) select(null); openScreen('battle', true);
      toast(`${major && !own ? 'A major battle' : 'Battle'} at ${p.name}: the game is paused. The inspector shows how it goes.`);
    } else { setSpeed(1); toast(`Battle at ${p.name}: slowed to the slowest speed.`); }
  }
}

// ------------------------------------------------------------------ the news box (bottom left)
const NEWS_TONE = [
  [/won|completed|finished|founded|signed|free of|retook|charted|discover|treasure|accept|grows to|complete/i, 'good'],
  [/lost|fell|defeat|surrender|died|failed|declares war|occupied|attrition|trapped|broke|exposed|arrested|captured|imprisoned|crumbl|silent|starv|refus|haunt/i, 'bad'],
];
const NEWS_ICON = [
  [/Sea battle|Squadron|ships|caught at sea|blockaded|fleet/i, '⛵'], [/Battle/, '⚔'], [/declares war|joins .* against/, '⚑'], [/peace|treaty|signed|pact|alliance|truce/i, '✉'], [/completed|built|upgraded/i, '⌂'],
  [/Survey|surveyors|charted/i, '✦'], [/ruin|relic|treasure|company|expedition/i, '◈'], [/attrition|starv|famine/i, '☠'], [/occupied|fell to|retook|besieg/i, '♜'],
];
function newsItems(tab) {
  const pid = state.playerCiv, m = me();
  // word reaches you only from the realms you have met
  const met = new Set(state.provinces.filter(p => p.owner !== null && m.knowledge[p.id] > 0).map(p => p.owner));
  const out = [];
  for (let i = state.chronicle.length - 1; i >= 0 && out.length < 40; i--) {
    const e = state.chronicle[i];
    if (tab === 'realm' ? e.civ === pid : (e.pub && e.civ !== pid && (e.civ === null || met.has(e.civ)))) out.push(e);
  }
  return out;
}
function newsPlace(text) {
  let best = null;
  for (const p of state.provinces) {
    if (me().knowledge[p.id] === 0) continue;
    const at = text.indexOf(p.name);
    if (at >= 0 && (!best || at < best.at)) best = { at, id: p.id };
  }
  return best ? best.id : null;
}
function renderNews() {
  newsDirty = false;
  const el = $('#news');
  if (!el) return;
  el.classList.toggle('folded', news.folded);
  if (!news.folded) news.unread[news.tab] = 0;
  el.querySelectorAll('[data-ntab]').forEach(b => {
    b.classList.toggle('on', b.dataset.ntab === news.tab);
    const n = b.querySelector('.news__n'), u = news.unread[b.dataset.ntab];
    n.hidden = !u; n.textContent = u > 99 ? '99+' : u;
  });
  $('#news-fold').textContent = news.folded ? '▴' : '▾';
  if (news.folded) return;
  const items = newsItems(news.tab);
  const fresh = news.top[news.tab];
  news.top[news.tab] = items[0] || null;
  let seenFresh = !fresh;
  $('#news-list').innerHTML = items.map((e, i) => {
    if (e === fresh) seenFresh = true;
    const won = /^(?:Sea battle in|Battle of) [^:]+: (.+?) won/.exec(e.text);
    const tone = won && news.tab === 'realm' ? (won[1].includes(me().short) ? 'good' : 'bad') : (NEWS_TONE.find(([r]) => r.test(e.text)) || [null, ''])[1];
    const icon = (NEWS_ICON.find(([r]) => r.test(e.text)) || [null, '·'])[1];
    const at = newsPlace(e.text);
    return `<li class="${tone} ${!seenFresh && fresh !== undefined ? 'new' : ''}" ${at !== null ? `data-goto="${at}" title="Go to ${esc(state.provinces[at].name)}"` : ''}><i>${icon}</i><span>${esc(e.text)}</span><time>${esc(formatDate(e.day))}</time></li>`;
  }).join('') || `<li class="muted"><span>${news.tab === 'realm' ? 'Nothing yet. What happens in your realm is written here.' : 'No word from abroad yet. Meet other realms to hear of them.'}</span></li>`;
}
function bindNews() {
  const el = $('#news');
  if (!el) return;
  if (window.matchMedia('(max-width: 860px)').matches) news.folded = true;
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ntab]');
    if (t) { if (news.folded || news.tab !== t.dataset.ntab) { news.tab = t.dataset.ntab; news.folded = false; } newsDirty = true; return; }
    if (e.target.closest('#news-fold')) { news.folded = !news.folded; newsDirty = true; return; }
    const li = e.target.closest('[data-goto]');
    if (li) { const pid = +li.dataset.goto; select({ kind: 'prov', id: pid }); map.centerOn(pid); }
  });
}

function myDecision() {
  return state.expeditions.find(e => e.civ === state.playerCiv && e.phase === 'site' && e.decision) || null;
}
function myVoyage() { // VOY-01: a voyage awaiting orders
  return (state.voyages || []).find(v => v.civ === state.playerCiv && v.phase === 'sea' && v.decision) || null;
}

function signature() {
  const m = me();
  const parts = [m.knowledge.join(''), state.provinces.map(p => `${p.owner ?? '-'}${p.settlement ? p.settlement.tier : 0}${p.threat ? 't' : ''}${p.control >= 61 ? 'c' : ''}${p.site ? p.site.sanctum[0] + (p.site.flooded ? 'f' : '') : ''}`).join(''),
    state.civs.map(c => c.charters.map(x => x.prov).join(',')).join('|'), map.mode,
    state.provinces.map(p => p.occupier ?? '').join(','), state.wars.filter(w => !w.ended).length, state.treaties.length, state.offers.length];
  return parts.join('/') + (screen === 'economy' ? state.day >> 5 : '') + (map.mode === 'economy' ? map.ecoLayer + (state.day >> 4) : '');
}

// ------------------------------------------------------------------ commands
function cmd(c) {
  const r = applyCommand(state, { civ: state.playerCiv, ...c });
  if (!r.ok) toast(r.reason, true);
  sound(!r.ok ? 'error' : c.type === 'declareWar' ? 'war' : /^(build|buildLink|upgrade|found|settle|charter|wonder)/.test(c.type) ? 'build' : 'order');
  // GOV-01: a measure the political body rejected waits in its window, to be carried by force or dropped
  if (!r.ok && / rejects? it \(/.test(r.reason || '') && !c.force) { polDraft.pending = { ...c }; openScreen('politics', true); }
  panelDirty = hudDirty = decisionDirty = inspDirty = alertsDirty = true; map.dirtyBase = true;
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
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => el.remove(), 5200);
}

function saveInfo() {
  const m = me();
  return { title: m.name, sub: `${formatDate(state.day)} · ${AGES[currentAge(state)].name} · ${settledProvinces(state, m).length} settlement${settledProvinces(state, m).length === 1 ? '' : 's'}` };
}
function autosave() {
  if (!state || settings.autosave === 'off') return;
  writeSlot('auto', serialize(state), saveInfo());
}
async function loadText(text) {
  try {
    // the map of a geography-first world: from the map store, or rebuilt in a worker
    let meta = null;
    try { meta = JSON.parse(text); } catch (e) { /* deserialize reports it */ }
    if (meta && meta.topology && meta.topology !== 'classic') {
      busy('Unrolling the map…');
      await prepareGeo({ seed: meta.seed, mapSize: meta.mapSize, topology: meta.topology, worldAttempt: meta.worldAttempt, worldGen: meta.worldGen });
    }
    meta = null;
    const g = deserialize(text);
    busy(null); clearGeoCache(); storeGeo(g.state, g.geo);
    $('#home').hidden = true; $('#create').hidden = true; $('#gamemenu').hidden = true;
    start(g.state, g.geo); toast('Game loaded.');
  } catch (e) { busy(null); clearGeoCache(); toast('That save could not be read: ' + e.message, true); }
}

function importFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => { if (inp.files[0]) loadText(await inp.files[0].text()); };
  inp.click();
}

// ------------------------------------------------------------------ HUD
// EU4-like war indicator in the top bar: score, verdict and the enemy's exhaustion at a glance.
function warPill(w) {
  const m = me(), opp = state.civs[opponentLeader(w, m.id)];
  const v = Math.round(scoreFor(state, w, m.id)), st = exhaustionStage(opp.exhaustion), mine = exhaustionStage(m.exhaustion);
  const s = warScore(state, w), sg = w.att.includes(m.id) ? 1 : -1, al = w.att[0] === m.id || w.def[0] === m.id ? demandAllowance(state, w, m.id) : null;
  const row = (k, x) => `<tr><td>${k}</td><td>${x > 0 ? '+' : ''}${x}</td></tr>`;
  const tip = `<b>War with ${esc(opp.short)}: ${scoreVerdict(v)}</b><table>${row('Objective held', sg * s.objective)}${row('Other occupied land', sg * s.occupation)}${row('Battles', sg * s.battles)}${row('Blockade', sg * s.blockade)}<tr><td><b>War score</b></td><td><b>${v > 0 ? '+' : ''}${v}</b></td></tr></table>`
    + `<p class="small">${esc(opp.short)}: <b>${st.name}</b> (${Math.round(opp.exhaustion || 0)}%). ${st.text}</p><p class="small">You: <b>${mine.name}</b> (${Math.round(m.exhaustion || 0)}%).</p>`
    + (al ? `<p class="small">You may demand ${al.total}${al.tired ? ` (score ${Math.max(0, al.score)} + ${al.tired} for their exhaustion)` : ''}.</p>` : '') + '<p class="small">→ Click for the war and the peace table.</p>';
  return `<div class="res res--sep war" ${act('screen', { id: 'war', focus: `[data-war="${w.id}"]` })} data-tip="${esc(tip)}" style="cursor:pointer"><span class="res__k">War · ${esc(opp.short)}</span><span class="res__v ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '+' : ''}${v}</span><span class="res__d muted">them: ${esc(st.name.toLowerCase())}</span></div>`;
}
function scoreVerdict(v) {
  return v >= 60 ? 'crushing victory in reach' : v >= 25 ? 'winning' : v >= 8 ? 'ahead' : v > -8 ? 'even' : v > -25 ? 'behind' : v > -60 ? 'losing' : 'crushing defeat';
}

function renderHud() {
  hudDirty = false;
  // UX-01: the interface takes on the age and the realm's path (colour accents in game.css)
  const B = document.body.dataset, ag = String(currentAge(state)), pa = me().path || 'conventional';
  if (B.age !== ag) B.age = ag;
  if (B.path !== pa) B.path = pa;
  document.documentElement.style.setProperty('--realm', me().color);
  const m = me();
  const items = GOODS.filter(g => goodVisible(m, g)).map(g => {
    const net = m.lastLedger ? netFlow(m, g) : 0;
    const warn = g === 'food' ? m.stock.food < (m.lastMonth?.foodNeed || 25000) * 2 : net < 0 && m.stock[g] < -net * 3;
    return `<div class="res${warn ? ' warn' : ''}" data-tipres="${g}"><span class="res__k">${SHORT[g]}</span><span class="res__v">${fmt(m.stock[g])}</span><span class="res__d">${signed(net)}</span></div>`;
  });
  const gnet = m.lastLedger ? netFlow(m, 'gold') : 0;
  items.unshift(`<div class="res${m.arrears > 0 ? ' warn' : ''}" data-tipres="gold"><span class="res__k">Gold</span><span class="res__v">${fmt(m.stock.gold)}</span><span class="res__d">${signed(gnet)}</span></div>`);
  items.push(`<div class="res res--sep" data-tipres="unity"><span class="res__k">Unity</span><span class="res__v">${Math.floor(m.unity)}<span class="muted">/${CAPS.unity}</span></span><span class="res__d">${signed(m.lastGains?.unity || 0)}</span></div>`);
  items.push(`<div class="res" data-tipres="authority"><span class="res__k">Authority</span><span class="res__v">${Math.floor(m.authority)}<span class="muted">/${CAPS.authority}</span></span><span class="res__d">${signed(m.lastGains?.authority || 0)}</span></div>`);
  items.push(`<div class="res res--sep" data-tipres="knowledge"><span class="res__k">Research</span><span class="res__v">${FIELDS.map(f => Math.round(m.lastGains?.[f] ?? 6)).join('·')}</span><span class="res__d muted">${FIELDS.map(f => FIELD_INFO[f].short).join(' · ')}</span></div>`);
  items.push(`<div class="res" data-tipres="stability"><span class="res__k">Stability</span><span class="res__v">${Math.round(nationalStability(state, m))}</span><span class="res__d muted">national</span></div>`);
  for (const w of warsOf(state, m.id)) items.push(warPill(w));
  $('#hud-res').innerHTML = items.join('');
  $('#hud-date').textContent = formatDate(state.day);
  $('#hud-date').title = `${AGES[currentAge(state)].name}: ${AGES[currentAge(state)].text}`;
  const crest = $('#crest');
  const sig = `${m.name}|${m.color}|${JSON.stringify(m.arms)}|${m.ruler}`;
  if (crest.dataset.sig !== sig) {
    crest.dataset.sig = sig;
    crest.dataset.gov = ''; crest.innerHTML = `<span class="crest__arms">${armsSVG(m.color, armsOf(m), 38)}</span><span class="txt"><b>${esc(m.name)}</b><small>${m.ruler ? esc(m.ruler) : ANCESTRIES[m.ancestry].label + ' realm'}</small></span>`;
  }
  // windows open on the left as their first tab comes to matter (the guide); a newly opened one is announced
  for (const [id, scr] of Object.entries(SCREENS)) {
    const open = tabOpen(id), was = shownTabs[id];
    if (was === false && open) toast(`New in ${WINDOWS[winOf(id)]?.label || 'the windows'}: ${SCREENS[id].label} (${SCREENS[id].key.replace(/Key|Digit/, '')}), opened because ${PANEL_RULES[id]?.why || 'it now matters'}.`);
    shownTabs[id] = open; void scr;
  }
  for (const b of document.querySelectorAll('#dock [data-win]')) b.hidden = !WINDOWS[b.dataset.win].tabs.some(t => shownTabs[t]);
  const dots = {
    war: warsOf(state, m.id).length > 0 || state.offers.some(o => o.to === m.id && o.kind === 'peace'),
    diplomacy: state.offers.some(o => o.to === m.id && ['treaty', 'loan', 'situation', 'inspection', 'accord'].includes(o.kind)),
    ops: opsAlert(state), companies: !!(myDecision() || myVoyage()),
    knowledge: FIELDS.some(f => !m.research[f].active && (m.research[f].offers.length || (m.discoveries || []).some(d => TECHS[d.tech].field === f))),
  };
  for (const b of document.querySelectorAll('#dock [data-win]')) b.classList.toggle('alert', WINDOWS[b.dataset.win].tabs.some(t => dots[t]));
  tabDots = dots;
  const gov = AUTHORITIES[m.authorityType]?.label;
  if (gov && crest.dataset.gov !== gov) { crest.dataset.gov = gov; const sm = crest.querySelector('small'); if (sm) sm.textContent = `${m.ruler || ANCESTRIES[m.ancestry].label + ' realm'} · ${gov}`; }
  $('#age').textContent = state.legacy ? 'Epilogue · Age of Legacy' : `${AGES[currentAge(state)].short.split(' · ')[0]} · ${AGES[currentAge(state)].name}`;
  $('#age').title = `${AGES[currentAge(state)].genre}: ${AGES[currentAge(state)].text} Click (G) for the signs of the next age.`;
}

// ------------------------------------------------------------------ realm screens (one at a time)
function openScreen(id, force = false) {
  screen = (!force && screen === id) || !SCREENS[id] ? null : id;
  if (screen) lastTab[winOf(screen)] = screen;
  document.querySelectorAll('#dock button').forEach(b => b.classList.toggle('on', !!screen && b.dataset.win === winOf(screen)));
  if (screen) { $('#panel').scrollTop = 0; panelDirty = true; renderScreen(); }
  else $('#screen').hidden = true;
}

function renderScreen() {
  panelDirty = false; lastPanelDay = state.day;
  const win = $('#screen'), el = $('#panel');
  if (!screen) { win.hidden = true; return; }
  const active = document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox';
  if (active) return; // don't clobber a field being typed in
  const scroll = el.scrollTop;
  const W = WINDOWS[winOf(screen)];
  $('#screen-title').textContent = W ? W.label : SCREENS[screen].label;
  const tabs = W ? W.tabs.filter(t => t === screen || tabOpen(t)) : [];
  $('#screen-tabs').innerHTML = tabs.length > 1 ? tabs.map(t => `<button class="${t === screen ? 'on' : ''}" data-wtab="${t}" ${tabDots[t] ? 'data-dot="1"' : ''} title="${esc(SCREENS[t].label)} (${SCREENS[t].key.replace(/Key|Digit/, '')})">${esc(t === 'politics' ? politicsTitle(me()) : SCREENS[t].tab || SCREENS[t].label)}</button>`).join('') : '';
  el.innerHTML = SCREENS[screen].fn();
  el.scrollTop = scroll;
  win.hidden = false;
}

// ------------------------------------------------------------------ selection and the inspector
function select(s, tab = null) {
  // map markers that stand for a province: its settlement, its ruin or lair
  if (s && (s.kind === 'settlement' || s.kind === 'site')) {
    const p = state.provinces[s.id];
    tab = s.kind === 'site' ? 'land' : (p.owner === me().id ? 'settlement' : null);
    s = { kind: 'prov', id: s.id };
  }
  const same = sel && s && sel.kind === s.kind && sel.id === s.id;
  sel = s;
  if (!same) { inspTab = 'overview'; inspOpen = false; }
  if (tab) { inspTab = tab; inspOpen = true; }
  map.selected = s && s.kind === 'prov' ? s.id : null;
  map.selObj = s && s.kind !== 'prov' ? s : null;
  if (s && s.kind === 'fleet') {
    const f = (state.fleets || []).find(x => x.id === s.id);
    if (f && f.civ === me().id) { nui.selFleet = f.id; map.selFleet = f.id; ui.selArmy = null; map.selArmy = null; }
  }
  if (s && s.kind === 'army') {
    const a = state.armies.find(x => x.id === s.id);
    if (a && a.civ === me().id) { ui.selArmy = a.id; map.selArmy = a.id; if (!(ui.group || []).includes(a.id)) { ui.group = [a.id]; map.selArmies = new Set([a.id]); } }
  }
  if (!same) $('#insp-body').scrollTop = 0;
  if (s && !same && !navMoving) navPush(s);
  if (!same) renderPins();
  if (s && !same) sound('select');
  inspDirty = true; panelDirty = true;
  updateHint();
}

function updateHint() {
  const h = $('#hint');
  if (!h || !state) return;
  const army = ui.selArmy != null && state.armies.find(a => a.id === ui.selArmy);
  // Waiting for an order on the map: keep the sheet small so the map stays in view (phones).
  $('#insp').classList.toggle('ordering', !!army || (sel && sel.kind === 'explorer'));
  if (tool && tool.kind === 'doom') { const D = GREAT_WORKS[tool.work]; h.innerHTML = `<b>${esc(D.icon)} ${esc(D.label)}</b> · click a province of a realm you are at war with · Esc or right-click to stand down`; return; }
  if (tool && tool.kind === 'spell') { const S = SPELLS[tool.spell]; h.innerHTML = `<b>${esc(S.icon)} ${esc(S.label)}</b> · ${tool.army != null ? 'now click the town to open the gate to' : `click ${esc(SPELL_TARGET[S.target])}`} · Esc or right-click to stop casting`; return; }
  if (tool) { h.innerHTML = tool.from == null ? '<b>Roads</b> · click the province where the road starts · Esc to put the tool away' : `<b>Roads</b> from <b>${esc(state.provinces[tool.from].name)}</b> · hover the destination for the route and cost, click to review · Esc to restart`; return; }
  const fleet = nui.selFleet != null && (state.fleets || []).find(f => f.id === nui.selFleet);
  if (fleet) $('#insp').classList.add('ordering');
  if (fleet) h.innerHTML = `<b>${esc(fleet.name)}</b> selected · ${rc} a sea (or a coast) to sail there · Esc to release`;
  else if (army && armySel().length > 1) h.innerHTML = `<b>${armySel().length} armies</b> selected · ${rc} to order them all · Shift+${rc} to queue · Shift+1–9 to make a group · Esc to release`;
  else if (army) h.innerHTML = `<b>${esc(army.name)}</b> selected · numbers on the map are marching days, ⚔ an enemy to fight · ${rc} to give the shown order · Shift+${rc} to queue · hold for more · Esc to release`;
  else if (sel && sel.kind === 'explorer') h.innerHTML = `<b>Surveyors</b> selected · ${rc} a province to survey it`;
  else h.textContent = `Click to select · drag to select armies · ${rc} for what you can do there · F2 outliner`;
}

function renderInspector() {
  inspDirty = false; lastInspDay = state.day;
  renderSelCard();
  const el = $('#insp'), body = $('#insp-body');
  document.body.classList.toggle('insp-open', !!(sel && (inspOpen || settings.autoInspect)));
  if (!sel || !(inspOpen || settings.autoInspect)) { el.hidden = true; return; }
  const active = document.activeElement && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox';
  if (active) return;
  const view = sel.kind === 'prov' ? provInspector(state.provinces[sel.id])
    : sel.kind === 'army' ? armyInspector(sel.id)
    : sel.kind === 'explorer' ? explorerInspector(sel.id)
    : sel.kind === 'company' ? companyInspector(sel.id)
    : sel.kind === 'garrison' ? garrisonInspector(sel.id)
    : sel.kind === 'sea' ? seaInspector(sel.id)
    : sel.kind === 'fleet' ? fleetInspector(state, sel.id) : null;
  if (!view) { sel = null; map.selected = null; map.selObj = null; el.hidden = true; return; }
  const tabs = view.tabs.filter(Boolean);
  if (!tabs.some(t => t.id === inspTab)) inspTab = tabs[0].id;
  $('#insp-h').innerHTML = `${view.arms ? `<div class="mark mark--arms">${armsSVG(view.color, view.arms, 46)}</div>` : `<div class="mark" style="background:${view.color || '#4a463c'}">${view.glyph || ''}</div>`}<div class="ttl"><h2>${esc(view.title)}</h2>${view.chips ? `<div class="chips">${view.chips}</div>` : ''}</div><button class="window__x" data-close="insp" aria-label="Close (Esc)">×</button>`;
  $('#insp-tabs').innerHTML = tabs.length > 1 ? tabs.map(t => `<button class="${t.id === inspTab ? 'on' : ''} ${t.dot ? 'dot' : ''}" data-itab="${t.id}">${t.label}</button>`).join('') : '';
  const scroll = body.scrollTop;
  body.innerHTML = tabs.find(t => t.id === inspTab).html();
  body.scrollTop = scroll;
  el.hidden = false;
}

// ------------------------------------------------------------------ UX-01: the selection card
// Whatever is selected, the same card at the bottom left: a mark, a name, a line on what it is
// doing, up to four figures (hover any for how it is made up) and the few things you would most
// often do with it. "Details" opens the full inspector. The quick layer of the three.
const stat = (k, v, tip = '', tone = '') => ({ k, v, tip, tone });
const cact = (label, a, arg = {}, o = {}) => ({ label, a, arg, ...o });
function cardModel() {
  const m = me();
  const armies = armySel().map(id => state.armies.find(a => a.id === id));
  if (armies.length > 1) {
    const men = armies.reduce((t, a) => t + a.men + a.dead, 0), pow = armies.reduce((t, a) => t + armyPower(state, a), 0);
    const low = armies.reduce((x, a) => Math.min(x, a.morale), 100);
    return { color: m.color, arms: armsOf(m), title: `${armies.length} armies`, sub: armies.map(a => a.name).join(', '),
      stats: [stat('Soldiers', fmt(men)), stat('Strength', fmt(pow), 'Combined fighting strength, with formations, experience and equipment'), stat('Morale', Math.round(low), 'The lowest among them: the army most likely to break first', low < 40 ? 'bad' : ''), stat('Marching', armies.filter(a => a.path.length).length)],
      actions: [cact(`${RC} to order all`, null, {}, { hint: true }), cact('Return home', 'armiesHome', { ids: armies.map(a => a.id) }), cact(`Risk: ${RISK_LABEL[getRiskPref()]}`, 'riskPref'), cact('Details', 'details')] };
  }
  if (armies.length === 1 && (!sel || sel.kind === 'army' || sel.kind === 'prov')) return armyCardModel(armies[0]);
  if (!sel) return null;
  if (sel.kind === 'army') { const a = state.armies.find(x => x.id === sel.id); return a ? armyCardModel(a) : null; }
  if (sel.kind === 'fleet') {
    const f = (state.fleets || []).find(x => x.id === sel.id); if (!f) return null;
    const c = state.civs[f.civ], mine = f.civ === m.id;
    return { color: c.color, glyph: '⛵', title: f.name, sub: `${c.short} · ${state.seas[f.sea]?.name || ''}${!fleetReady(state, f) ? ' · fitting out' : inSeaBattle(state, f) ? ' · in battle' : f.path.length ? ' · under sail' : ''}`,
      stats: [stat('Ships', f.ships), stat('Strength', fmt(Math.round(fleetPower(state, f) / (mine ? 1 : 50)) * (mine ? 1 : 50)), mine ? '' : 'An estimate'), stat('Relation', mine ? 'Yours' : atWar(state, m.id, c.id) ? 'At war' : 'At peace', '', !mine && atWar(state, m.id, c.id) ? 'bad' : '')],
      actions: mine ? [cact(`${RC} a sea to sail`, null, {}, { hint: true }), cact('Details', 'details')] : [cact('Relations', 'screen', { id: 'diplomacy' }), cact('Details', 'details')] };
  }
  if (sel.kind === 'explorer') {
    const ex = state.explorers.find(x => x.id === sel.id); if (!ex) return null;
    const near = ex.civ === m.id ? state.provinces.filter(p => m.knowledge[p.id] < 2 && !whyNotExplore(state, m, p.id)).map(p => { const path = findPath(state, ex.prov, p.id); return { p, d: path ? routeDays(state, path) : Infinity }; }).filter(x => x.d < Infinity).sort((a, b) => a.d - b.d)[0] : null;
    return { color: state.civs[ex.civ].color, glyph: '✦', title: ex.name, sub: explorerDoing(state, ex),
      stats: [stat('State', ex.task ? 'Busy' : m.delegate?.exploration && ex.civ === m.id ? 'Surveying on' : 'Idle', '', ex.task ? '' : 'good'), ex.task?.surveying ? stat('Days left', ex.daysLeft) : null, stat('Survey takes', `${surveyDays(m)} d`, 'Days spent on the ground in each province')].filter(Boolean),
      actions: ex.civ === m.id ? [near ? cact(`Survey ${m.knowledge[near.p.id] ? near.p.name : 'the nearest unknown'}`, 'explore', { explorer: ex.id, target: near.p.id }, { title: `${near.d + surveyDays(m)} days` }) : null, cact(m.delegate?.exploration ? 'Stop surveying on their own' : 'Keep surveying', 'delegate', { domain: 'exploration', on: !m.delegate?.exploration }, { title: m.delegate?.exploration ? 'You will send the surveyors yourself' : 'The surveyors go on to the nearest land not yet surveyed, again and again (Government → Administration: Surveyors)' }), cact(`${RC} land to survey`, null, {}, { hint: true }), cact('Details', 'details')].filter(Boolean) : [] };
  }
  if (sel.kind === 'company') {
    const k = state.companies.find(x => x.id === sel.id); if (!k) return null;
    const P = companyProfile(state, k), exp = state.expeditions.find(e => e.company === k.id && e.phase !== 'done');
    return { color: m.color, glyph: '⚑', title: k.name, sub: exp ? `On an expedition to ${state.provinces[exp.site]?.name || 'a ruin'}` : P.title,
      stats: [stat('Members', k.members.length), stat('Ready', readyMembers(state, k).length, 'Healthy and at home'), stat('State', exp ? 'Abroad' : 'At home')],
      actions: [cact(`${RC} a ruin to plan`, null, {}, { hint: true }), cact('Companies', 'screen', { id: 'companies' }), cact('Details', 'details')] };
  }
  if (sel.kind === 'garrison') {
    const whyR = whyNotRecruit(state, m);
    return { color: m.color, arms: armsOf(m), title: `Garrison of ${state.provinces[m.capital].name}`, sub: 'The reserve at home',
      stats: [stat('At home', fmt(m.troops)), stat('Readiness', Math.round(m.readiness * 100) + '%', '', m.readiness < 0.7 ? 'bad' : ''), stat('Equipment', fmt(m.stock.equipment), '', m.stock.equipment < 30 ? 'bad' : ''), stat('Armies', state.armies.filter(a => a.civ === m.id).length)],
      actions: [cact(`Recruit ${MILITARY.recruitBatch}`, 'recruit', {}, { why: whyR }), cact('Muster an army', 'details', { tab: 'overview' }), cact('Details', 'details')] };
  }
  if (sel.kind === 'sea') {
    const sea = state.seas[sel.id]; const ch = seaCharted(state, m, sel.id);
    return { color: '#1f3a44', glyph: '≈', title: ch ? sea.name : 'Uncharted waters', sub: ch ? 'Sea' : 'Beyond the maps',
      stats: [stat('Fishing', '◆'.repeat(sea.fish) + '◇'.repeat(3 - sea.fish)), stat('Ships here', (state.fleets || []).filter(f => f.sea === sel.id && (f.civ === m.id || ch)).length)], actions: [chartAct(sel.id), cact('Details', 'details')].filter(Boolean) };
  }
  if (sel.kind === 'prov') return provCardModel(state.provinces[sel.id]);
  return null;
}
function armyCardModel(a) {
  const m = me(), c = state.civs[a.civ], mine = a.civ === m.id, p = state.provinces[a.prov];
  if (!mine) {
    const war = atWar(state, m.id, c.id);
    return { color: c.color, arms: armsOf(c), title: a.title || a.name, sub: `${c.short} · at ${p.name}${a.path.length ? ' · marching' : ''}`,
      stats: [stat('Soldiers', '~' + fmt(roundStrength(a.men + a.dead))), stat('Strength', '~' + fmt(Math.round(armyPower(state, a) / 50) * 50), 'What your officers judge it at'), stat('Relation', war ? 'At war' : 'At peace', war ? 'Select your armies and right-click it to engage' : 'Engaging it needs a declaration of war', war ? 'bad' : '')],
      actions: [cact('Relations', 'screen', { id: 'diplomacy' }), cact('Details', 'details')] };
  }
  const su = supplyOf(state, a), cmd0 = commanderOf(state, a);
  const dest = a.path.length ? state.provinces[a.path[a.path.length - 1]] : null;
  const atCap = a.prov === m.capital;
  const supply = Math.round(100 * (1 - su.share));
  const fight = c.id === m.id ? state.battles.find(b => b.prov === a.prov && (b.armies || []).includes(a.id)) : null;
  return { color: c.color, arms: armsOf(c), title: a.title || a.name,
    sub: `${fmt(a.men + a.dead)} soldiers${cmd0 ? ` · ${cmd0.name}` : ''} · ${dest ? `to ${dest.name}, ${a.daysLeft + pathDays(state, a, a.path)} days` : `at ${p.name}`}${a.queue?.length ? ` · ${a.queue.length} more queued` : ''}${a.task?.kind === 'clear' ? ' · to attack the lair' : ''}${a.stance ? ` · ⚐ ${stanceLine(state, a)}` : ''}`,
    stats: [stat('Strength', fmt(armyPower(state, a)), 'Soldiers weighted by formation, experience, equipment and commander'),
      stat('Morale', Math.round(a.morale), 'Below 25 an army breaks', a.morale < 40 ? 'bad' : ''),
      stat('Supply', supply + '%', `${fmt(su.cap)} for ${fmt(su.need)}: ${su.parts.join(' + ')}${su.connected ? '' : ' · cut off'}`, supply < 100 ? 'bad' : ''),
      stat('Stores', Math.round(su.stores) + ' d', 'Days the army can live on what it carries', su.stores < 15 ? 'bad' : '')],
    actions: [...(fight ? [cact('⚑ Sound the retreat', 'battleRetreat', { battle: fight.id }, { title: 'Leave the field now; the enemy rides after your rear guard' }), cact('Watch the battle', 'openBattle', { prov: a.prov })] : []),
      cact(`${RC} to march`, null, {}, { hint: true }),
      cact(`Return to ${state.provinces[m.capital].name}`, 'armyHome', { army: a.id }, { why: atCap ? 'Already home' : dest && dest.id === m.capital ? 'Already on its way' : null }),
      atCap ? cact('Reinforce', 'details', { tab: 'reinforce' }) : null,
      a.stance ? cact('Release order', 'stance', { army: a.id }, { title: 'The commander stops its standing order and waits for yours' }) : cact('Withdraw', 'stance', { army: a.id, kind: 'withdraw', risk: getRiskPref() }, { title: 'Fighting withdrawal: falls back on the nearest safe town of yours, then defends it' }),
      cact(`Risk: ${RISK_LABEL[getRiskPref()]}`, 'riskPref', {}, { title: 'How much the commanders you give standing orders may risk: cautious engages only a clearly weaker enemy, bold one somewhat stronger. Hold right-click on the map for standing orders.' }),
      cact('Plan & commander', 'details', { tab: 'overview' })].filter(Boolean) };
}
function provCardModel(p) {
  const m = me(), k = m.knowledge[p.id], owner = p.owner !== null ? state.civs[p.owner] : null;
  if (!k) return { color: '#2a2925', glyph: '?', title: 'Unknown land', sub: 'Unexplored', stats: [], actions: [cact('Send surveyors', 'survey', { prov: p.id }), cact('Details', 'details')] };
  const sub = `${owner ? owner.short : 'Unclaimed'} · ${TERRAIN[p.terrain].label}${p.settlement ? ` · ${TIERS[p.settlement.tier].name}${owner && owner.capital === p.id ? ', capital' : ''}` : owner ? ' · frontier' : ''}`;
  const mark = owner ? { color: owner.color, arms: armsOf(owner) } : { color: '#4a463c', glyph: '◇' };
  const threat = p.threat && k >= 2 ? stat('Threat', THREATS[p.threat.kind].label, `About ${fmt(roundStrength(p.threat.strength))} strong. Select an army and right-click to attack it.`, 'bad') : null;
  if (p.owner === m.id && p.settlement) {
    const short = shortage(m, p.id), free = freeSlots(p), idle = idleWorkers(p);
    return { ...mark, title: p.name, sub,
      stats: [stat('Residents', fmt(p.pop.civilians), `Housing for ${fmt(housingCap(p))}`, p.pop.civilians > housingCap(p) ? 'bad' : ''),
        stat('Food', short ? 'Short' : 'Fed', short ? 'Its granary cannot cover what it eats: see the Settlement tab for why and what could help' : 'Its granary covers what it eats', short ? 'bad' : 'good'),
        { ...stat('Stability', Math.round(p.stability), '', p.stability < 40 ? 'bad' : ''), html: stabilityTip(p) },
        threat || stat('Slots', `${slotsUsed(p)}/${TIERS[p.settlement.tier].slots}`, idle < 0 ? `Short of ${fmt(-idle)} workers: not every building is staffed` : `${fmt(Math.max(0, idle))} idle workers`, idle < 0 ? 'bad' : free > 0 ? 'good' : '')],
      actions: [cact(free > 0 ? `Construct · ${free} free` : 'Buildings', 'details', { tab: 'settlement' }), owner.capital === p.id ? cact('Garrison', 'inspectGarrison') : null, cact('Details', 'details')].filter(Boolean) };
  }
  if (p.owner === m.id) return { ...mark, title: p.name, sub, stats: [threat, stat('Survey', k === 2 ? 'Done' : 'Not yet', '', k === 2 ? '' : 'bad')].filter(Boolean), actions: [cact('Found a settlement…', 'details', { tab: 'land' }, { why: whyNotSettle(state, m, p) }), k < 2 ? cact('Survey', 'survey', { prov: p.id }) : null, cact('Details', 'details')].filter(Boolean) };
  if (owner) {
    const war = atWar(state, m.id, owner.id);
    return { ...mark, title: p.name, sub, stats: [stat('Relation', war ? 'At war' : hasTreaty(state, 'alliance', m.id, owner.id) ? 'Ally' : 'At peace', '', war ? 'bad' : ''), p.settlement ? stat('People', '~' + fmt(roundStrength(p.pop.civilians))) : null, threat].filter(Boolean),
      actions: [cact(`Relations with ${owner.short}`, 'screen', { id: 'diplomacy' }), k < 2 ? cact('Survey', 'survey', { prov: p.id }) : null, cact('Details', 'details')].filter(Boolean) };
  }
  return { ...mark, title: p.name, sub, stats: [threat, p.ruin && k >= 1 ? stat('Ruin', 'Ancient', 'A company can explore it: select one and right-click the ruin') : null, stat('Survey', k === 2 ? 'Done' : 'Not yet', '', k === 2 ? '' : 'bad')].filter(Boolean),
    actions: [k < 2 ? cact('Survey', 'survey', { prov: p.id }) : cact('Claim…', 'details', { tab: 'overview' }), cact('Details', 'details')] };
}
function renderSelCard() {
  const el = $('#selcard');
  if (!el) return;
  const c = state ? cardModel() : null;
  document.body.classList.toggle('has-sel', !!c);
  if (!c) { el.hidden = true; return; }
  const mark = c.arms ? `<div class="mark mark--arms">${armsSVG(c.color, c.arms, 40)}</div>` : `<div class="mark" style="background:${c.color}">${c.glyph || ''}</div>`;
  el.innerHTML = `<header class="selcard__h">${mark}<div class="ttl"><h2>${esc(c.title)}</h2><p>${esc(c.sub || '')}</p></div>${sel ? `<button class="selcard__pin ${isPinned(sel) ? 'on' : ''}" data-act="pin" title="${isPinned(sel) ? 'Unpin' : 'Pin it to the top of the map'}">📌</button>` : ''}<button class="window__x" data-act="deselect" aria-label="Release (Esc)">×</button></header>
    ${c.stats.length ? `<div class="selcard__stats">${c.stats.map(x => `<div class="${x.tone}" ${x.html ? `data-tip="${esc(x.html)}"` : x.tip || GLOSSARY[x.k.toLowerCase()] ? `data-tip="${esc(statTip(x))}"` : ''}><small>${esc(x.k)}</small><b>${esc(String(x.v))}</b></div>`).join('')}</div>` : ''}
    <div class="selcard__acts">${c.actions.map(x => x.hint ? `<span class="selcard__hint">${esc(x.label)}</span>` : `<button class="btn ${x.a === 'details' && x.label === 'Details' ? 'ghost' : ''}" data-act="${x.a}" data-arg='${esc(JSON.stringify(x.arg))}' ${x.why ? `aria-disabled="true" data-tip="${esc(x.why)}"` : x.title ? `data-tip="${esc(x.title)}"` : ''}>${esc(x.label)}</button>`).join('')}</div>`;
  el.hidden = false;
}

function ownerChip(c) { return `<span class="chip owner" style="background:${c.color}">${esc(c.short)}</span>`; }

function provInspector(p) {
  const m = me(), k = m.knowledge[p.id];
  const owner = p.owner !== null ? state.civs[p.owner] : null;
  if (k === 0) {
    return { title: 'Unknown land', glyph: '?', color: '#2a2925', chips: '<span class="chip">Unexplored</span>', tabs: [{ id: 'overview', label: 'Overview', html: () => unknownOverview(p) }] };
  }
  const chips = `${owner ? ownerChip(owner) : '<span class="chip">Unclaimed</span>'}<span class="chip" title="${esc(TERRAIN[p.terrain].label)} terrain">${TERRAIN[p.terrain].label} · ${esc(landChip(state, m, p) || biomeLabel(state, p, geo))}</span>${p.river ? '<span class="chip">River</span>' : ''}${p.coastal ? '<span class="chip">Coast</span>' : ''}${p.settlement ? `<span class="chip">${TIERS[p.settlement.tier].name}${owner && owner.capital === p.id ? ' · capital' : ''}</span>` : (owner ? '<span class="chip">Frontier</span>' : '')}${k === 1 ? '<span class="chip warn">Not surveyed</span>' : ''}${k === 2 && anomaliesLeft(m, p) ? `<span class="chip good" title="This land hides more: survey it again">✧ ${anomaliesLeft(m, p)} to explore</span>` : ''}${k === 2 && !anomaliesLeft(m, p) ? '<span class="chip">Fully explored</span>' : ''}`;
  const mil = state.armies.some(a => a.prov === p.id) || p.siege || p.occupier != null || (owner && owner !== m);
  const mine = p.owner === m.id && p.settlement;
  return {
    title: p.name, chips,
    glyph: TERRAIN_GLYPH[p.terrain], arms: owner ? armsOf(owner) : null,
    color: owner ? owner.color : '#4a463c',
    tabs: [
      { id: 'overview', label: 'Overview', html: () => provOverview(p) },
      mine && { id: 'settlement', label: 'Settlement', html: () => { const wr = waterReport(state, m, p), urgent = shortage(m, p.id) || wr?.short; return (urgent ? foodBlock(p) + waterBlock(p) + settlementBlock(p) : settlementBlock(p) + foodBlock(p) + waterBlock(p)) + connectionsBlock(p) + householdsBlock(p) + peopleBlock(p); }, dot: (freeSlots(p) > 0 && idleWorkers(p) >= 250) || !!shortage(m, p.id) || !!waterReport(state, m, p)?.short },
      k === 2 && { id: 'land', label: p.site ? 'Land & ruin' : 'Land', html: () => landInspector(state, m, p) + surveyBlock(p) + (p.threat ? threatBlock(p) : '') + (p.site ? siteBlock(p) : '') + roadsBlock(p) + landBlock(p) },
      mil && { id: 'military', label: 'Military', html: () => (provinceWarBlock(state, p) || '') + (owner && owner !== m ? foreignBlock(state, p) : '') || '<p class="small muted">No armies here.</p>', dot: !!(p.siege || state.battles.some(b => b.prov === p.id)) },
    ],
  };
}

// NOD-01: the town's granary and what reached it this month
// Review: the town as a node in the realm's networks (roads, rivers, passes, sea lanes)
const PASS_WORD = { open: '', wild: 'wilderness', foreign: 'foreign land, closed to your carts', occupied: 'occupied by the enemy', besieged: 'under siege', enemy: 'an enemy army stands there' };
function connectionsBlock(p) {
  const m = me(), v = townNetwork(state, m, p);
  let h = `<h3>Connections <span class="badge role-${v.role.toLowerCase().replace(/\s+/g, '-')}" data-tip="${esc(ROLE_TEXT[v.role])}">${esc(v.role)}</span></h3>`;
  h += `<p class="small muted">${esc(ROLE_TEXT[v.role])}</p>`;
  if (v.cut?.length) h += `<p class="small down"><b>Without ${esc(p.name)}</b>, ${v.cut.length === 1 ? 'this town loses' : 'these towns lose'} their way to the capital: ${v.cut.map(id => `<button class="linkbtn" ${act('goto', { prov: id })}>${esc(state.provinces[id].name)}</button>`).join(', ')}. Guard it, or open a second road.</p>`;
  if (v.keys.length) h += `<p class="small">Key crossing: the ${v.keys.map(k => `${esc(linkKindWord(k.kind))} to ${esc(state.provinces[k.other].name)}`).join(', ')}.</p>`;
  h += `<table class="ledger links"><tr><th>To</th><th>Way</th><th data-tip="Food a month the link can carry">Carries</th><th data-tip="Food your carts moved along it last month">Last month</th></tr>`;
  for (const l of v.links) {
    const st = PASS_WORD[l.pass] || '', bad = !['open', 'wild'].includes(l.pass) || l.cap <= 0;
    h += `<tr class="rowlink ${bad ? 'down' : ''}" ${act('goto', { prov: l.to })}><td>${esc(l.name)}${l.town ? ' ⌂' : ''}${st ? ` <span class="small muted">(${esc(st)})</span>` : ''}</td>`
      + `<td class="small">${esc(linkKindWord(l.kind))}, ${esc(INFRA.names[l.level] || '')}${l.unsafe ? ' · <span class="down">a threat on the road</span>' : ''}${l.why === 'blockade' ? ' · <span class="down">blockaded</span>' : ''}</td>`
      + `<td>${fmt(l.cap)}</td><td>${l.carried ? fmt(l.carried) : '—'}</td></tr>`;
  }
  h += '</table>';
  const parts = [];
  if (v.feeds.length) parts.push(`Sends food to ${v.feeds.map(f => `${esc(state.provinces[f.to].name)} (${fmt(f.food)})`).join(', ')}.`);
  if (v.fedBy.length) parts.push(`Receives food from ${v.fedBy.map(f => `${esc(state.provinces[f.from].name)} (${fmt(f.food)})`).join(', ')}.`);
  if (v.transit > 0) parts.push(`About ${fmt(v.transit)} food a month passes through on its way elsewhere.`);
  if (!m.foodNet) parts.push('Food carriage is reckoned at the end of the month.');
  if (parts.length) h += `<p class="small">${parts.join(' ')}</p>`;
  return h;
}
function foodBlock(p) {
  const m = me(), a = m.foodNet?.prov?.[p.id];
  if (!a) return '<h3>Food</h3><p class="small muted">The first month\'s carriage is reckoned at the end of the month.</p>';
  const s = shortage(m, p.id), months = a.need ? a.store / a.need : Infinity;
  const row = (k, v, t) => `<div class="stat"${t ? ` title="${esc(t)}"` : ''}><small>${k}</small><b>${v}</b></div>`;
  let h = `<h3>Food</h3><div class="stats">${row('Eats', fmt(a.need) + '/mo')}${row('Harvest here', fmt(a.harvest))}${row('Brought in', fmt(a.in), 'Delivered from other granaries of the realm this month, after losses on the way')}${row('Sent out', fmt(a.out))}${row('In store', fmt(a.store), `Granary room ${fmt(a.cap)}: food above it rots fast`)}${row('Lasts', a.need ? (months > 99 ? '99+ mo' : months.toFixed(1) + ' mo') : '—')}</div>`;
  if (s) {
    h += `<div class="note ${s.got < s.need ? 'bad' : ''}"><b>${s.got < s.need ? `Going hungry: ${Math.round(100 * s.got / Math.max(1, s.need))}% of needs met` : `Running low: ${s.months.toFixed(1)} months left`}</b>`;
    h += `<ul class="small">${s.causes.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>`;
    if (s.actions.length) h += `<p class="small"><b>What could help</b> (estimates, not promises)</p><ul class="small">${s.actions.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>`;
    h += '</div>';
  } else h += `<p class="small muted">Food lies in the granaries of your towns and is carried between them over roads, passes and sea lanes. A town that is besieged or cut off lives on its own store.</p>`;
  return h;
}

// NOD-01: water by river basin: where it comes from, who draws on it, and what is short
function waterBlock(p) {
  const w = p.water, m = me();
  if (!w || w.fH == null) return '<h3>Water</h3><p class="small muted">The rivers are reckoned at the end of the month.</p>';
  const r = waterReport(state, m, p), pc = (x) => Math.round(100 * x) + '%';
  const row = (k, v, t, cls) => `<div class="stat"${t ? ` title="${esc(t)}"` : ''}><small>${k}</small><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`;
  const tone = (f) => (f >= 0.999 ? 'good' : f >= 0.8 ? '' : 'bad');
  let h = `<h3>Water</h3><div class="stats">${row('Available', fmt(w.sup) + '/mo', `${p.river ? 'River' : 'Springs and streams'} ${fmt(w.river)}${w.up ? ` (of which ${fmt(w.up)} came down from upstream)` : ''}; groundwater and wells ${fmt(w.extra - (w.aq || 0))}${w.aq ? `; aqueduct ${fmt(w.aq)}` : ''}`)}`
    + `${row('Households', pc(w.fH), `${fmt(w.H)} needed: drink, washing, cooking. Served first.`, tone(w.fH))}`
    + `${row('Irrigation', w.I ? pc(w.fI) : '—', w.I ? `${fmt(w.I)} needed: farm districts in ${w.dry >= 0.5 ? 'dry' : w.dry > 0 ? 'fairly dry' : 'wet'} land. A dry field without water yields ${Math.round(100 * (1 - w.dry))}%.` : 'The land here is wet enough: farms need no watering.', w.I ? tone(w.fI) : '')}`
    + `${row('Workshops', w.W ? pc(w.fW) : '—', w.W ? `${fmt(w.W)} needed by workshops, smithies, mines and factories; without it they work at half pace.` : 'No water-hungry works here.', w.W ? tone(w.fW) : '')}`
    + `${row('Flows on', fmt(w.flow) + '/mo', 'What leaves for the towns downstream, after this town has drawn its share and returned what it did not consume.')}</div>`;
  const d = droughtOf(state, p.id);
  if (r && r.short) {
    h += `<div class="note ${w.fH < 0.999 ? 'bad' : ''}"><b>${w.fH < 0.999 ? `Thirsty: households get ${pc(w.fH)} of their water` : 'Not enough water for fields and workshops'}</b>`;
    if (r.causes.length) h += `<ul class="small">${r.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`;
    if (r.actions.length) h += `<p class="small"><b>What could help</b></p><ul class="small">${r.actions.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    h += '</div>';
  } else h += `<p class="small muted">${d ? `Drought in ${esc(basinName(state, p.id))} (water at ${Math.round(d.f * 100)}%), but the town still has enough. ` : ''}${esc(basinName(state, p.id)).replace(/^t/, 'T')}: water runs from the headwaters down, and every town on the way draws its share first.</p>`;
  return h;
}

// NOD-01: the town's households and their purse
function householdsBlock(p) {
  const h = p.hh;
  if (!h) return '<h3>Households</h3><p class="small muted">The households\' accounts are reckoned at the end of the month.</p>';
  const row = (k, v, t, cls) => `<div class="stat"${t ? ` title="${esc(t)}"` : ''}><small>${k}</small><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`;
  const own = p.settlement.buildings.filter(b => b.private).map(b => BUILDINGS[b.type].label);
  let out = `<h3>Households</h3><div class="stats">${row('Savings', fmt(p.purse || 0), `They keep ${MONEY.reserveMonths} months of taxes in reserve (${fmt(MONEY.reserveMonths * h.due)}); beyond it they invest, and beyond ${MONEY.comfortMonths} months they spend on comfort.`)}${row('Earned', '+' + fmt(h.earned), 'Wages for work, and a living from their own plots and crafts when idle (less when hungry)')}${row('Taxes paid', `${fmt(h.paid)} of ${fmt(h.due)}`, 'Paid to the treasury out of their earnings and savings', h.poor ? 'bad' : '')}${row('Dues', fmt(h.dues || 0), 'Paid to the realm\'s institutions')}${row('Upkeep', fmt(h.upkeep || 0), 'Of the buildings they own')}${row('Comfort', fmt(h.comfort || 0), `Spent on better living: +${MONEY.comfortHappiness} happiness${h.goods ? `; ${fmt(h.goods)} of it on goods bought from the realm's stores` : ''}`)}${h.sale ? row('Sold to the crown', '+' + fmt(h.sale), `What the buildings they own made, bought by the crown at ${Math.round(MONEY.privateSale * 100)}% of the local price`) : ''}${h.guild ? row('Guild wages', '+' + fmt(h.guild), 'A premium paid from the treasury of the guild or order whose trade they work') : ''}</div>`;
  const e = employersOf(me(), p), EMP = { crown: 'the crown', townsfolk: 'the townsfolk', idle: 'idle' };
  const emp = Object.entries(e).filter(([, n]) => n > 0).map(([k, n]) => `${fmt(n)} ${k === 'idle' ? 'idle (living from their own plots)' : `for ${INSTITUTIONS[k]?.short ? 'the ' + INSTITUTIONS[k].short.toLowerCase() : EMP[k]}`}`);
  if (emp.length) out += `<p class="small muted">Who employs them: ${esc(emp.join('; '))}.</p>`;
  out += `<p class="small muted">${h.poor ? '<b>Too poor to pay their taxes in full</b> (−' + MONEY.poorHappiness + ' happiness). ' : ''}${own.length ? `They own: ${esc(own.join(', '))}. ` : ''}The treasury is not the town's wealth: what households earn, save and build is theirs.</p>`;
  return out;
}

// NOD-01: who came, who left, who is on the road, and why
const WHY_WORD = { 'no work': 'no work', overcrowded: 'overcrowding', hunger: 'hunger', thirst: 'thirst', siege: 'the siege', occupation: 'the occupation', 'enemy army': 'an enemy army', 'a threat nearby': 'a threat nearby', discontent: 'discontent' };
function peopleBlock(p) {
  const m = me(), { r, toward, away, foreign, newcomers } = peopleReport(state, m, p);
  const nc = newcomers ? Object.values(newcomers).reduce((s, x) => s + x, 0) : 0;
  const ncLine = nc ? `<p class="small muted">${fmt(nc)} newcomers of another people live here and are settling in (${Math.round(FOREIGN.integrate * 100)}% a month)${nc > p.pop.civilians * FOREIGN.friction ? `; while they are so many the town is unsettled (−${FOREIGN.frictionHappiness} happiness)` : ''}.</p>` : '';
  const fw = foreign.reduce((s, j) => s + j.people, 0);
  const fLine = fw ? `<p class="small muted">${fmt(fw)} people of other realms are on the way here: ${esc(foreign.map(j => `${fmt(j.people)} ${j.kind === 'refugee' ? 'refugees' : 'settlers'} from ${state.civs[j.civ].short}`).join('; '))}.</p>` : '';
  if (!r) return '<h3>People on the move</h3><p class="small muted">Movement between your towns is reckoned at the end of the month.</p>' + fLine + ncLine;
  const row = (k, v, t) => `<div class="stat"${t ? ` title="${esc(t)}"` : ''}><small>${k}</small><b>${v}</b></div>`;
  const tw = toward.reduce((s, j) => s + j.people, 0), aw = away.reduce((s, j) => s + j.people, 0);
  let h = `<h3>People on the move</h3><div class="stats">${row('Arrived', fmt(r.in), 'Settlers who reached this town last month')}${row('Sheltered', fmt(r.sheltered), 'Refugees who reached this town last month')}${row('Left', fmt(r.out), 'Moved to another town, yours or (when the way and the welcome allow) another realm\'s')}${r.abroad ? row('Abroad', fmt(r.abroad), 'Left for another realm this month') : ''}${row('Fled', fmt(r.fled), 'Refugees who left last month')}${row('On the way here', fmt(tw), toward.map(j => `${fmt(j.people)} from ${state.provinces[j.from].name}, about ${Math.max(0, j.arrive - state.day)} days`).join('; '))}${row('On the way out', fmt(aw), away.map(j => `${fmt(j.people)} to ${state.provinces[j.to].name}`).join('; '))}</div>`;
  const push = (r.why || []).map(w => WHY_WORD[w] || w), pull = r.draw || [];
  h += `<p class="small muted">${push.length ? `What drives people away: ${esc(push.join(', '))}. ` : 'Nothing much drives people away. '}${pull.length ? `What draws them here: ${esc(pull.join(', '))}.` : ''}${r.held ? ` ${fmt(r.held)} would leave this month but are bound to the land.` : ''}${r.cause ? ` They flee ${esc(r.cause)}.` : ''}${r.turnedAway != null ? ` ${esc(state.civs[r.turnedAway].short)} turned them away at the border.` : ''}</p>` + fLine + ncLine;
  return h;
}

const freeSlots = (p) => TIERS[p.settlement.tier].slots - slotsUsed(p);
const idleWorkers = (p) => workers(p) - jobs(p) - p.settlement.construction.reduce((s, c) => s + BUILDINGS[c.type].jobs, 0);

// The one-glance summary: what this place is, what is happening there and what you can do.
// WGN-01: where a province lies, what the land can carry, and the crossings that lead out of it
const CROSS_WORD = { river: 'river crossing', pass: 'mountain pass', strait: 'strait', sea: 'sea lane' };
function geographyBlock(p) {
  if (!state.regions || p.region == null) return '';
  const m = me(), R = state.regions[p.region], L = state.landmasses?.[p.landmass];
  const clim = p.temp < 20 ? 'cold' : p.temp > 70 ? 'hot' : 'temperate', wet = p.rain < 25 ? 'dry' : p.rain > 60 ? 'wet' : 'mild';
  const cap = p.capacity >= 14 ? 'rich land, able to feed many' : p.capacity >= 8 ? 'land of ordinary means' : p.capacity >= 4 ? 'thin land that feeds few' : 'land that barely feeds anyone';
  const out = Object.entries(p.cross || {}).filter(([n]) => m.knowledge[n] > 0)
    .map(([n, kind]) => `${CROSS_WORD[kind] || kind} to ${esc(state.provinces[n].name)}`);
  return `<h3>Land</h3><ul class="facts"><li><i>⛰</i><span>${esc(R.name)}${L ? `, ${L.kind === 'continent' ? 'on' : 'in'} ${esc(L.name)}` : ''}</span></li>
    <li><i>☁</i><span>A ${clim}, ${wet} climate; ${cap}${p.oasis ? ' (an oasis)' : ''}.</span></li>
    ${out.length ? `<li><i>⇄</i><span>${out.join('; ')}</span></li>` : ''}${guidedLines(p)}</ul>`;
}
// WGN-02: why the province is there, what it is worth, the crossings the whole world depends on
const FEATURE_LINE = {
  delta: 'Where a great river meets the sea', floodplain: 'Floodplain of a great river', oasis: 'Water in the desert',
  harbour: 'A deep, sheltered harbour', valley: 'A river valley among hills', pass: 'Holds a way through the mountains',
  highland: 'High, poor and hard to take', basin: 'A lowland ringed by heights', isthmus: 'A neck of land between two seas',
  island: 'An island: the sea is its border', lakeshore: 'On the shore of a lake',
};
function guidedLines(p) {
  if (!state.worldGen) return '';
  const m = me(), out = [];
  const why = FEATURE_LINE[p.feature];
  if (why || p.riverName) out.push(['✦', `${why || ''}${why && p.riverName ? ', on the ' : p.riverName ? 'On the ' : ''}${p.riverName ? esc(p.riverName) : ''}.`]);
  const walls = (p.borders || []).filter(n => !p.neighbors.includes(n) && m.knowledge[n] > 0);
  if (walls.length) out.push(['▲', `A mountain crest no army can cross divides it from ${walls.map(n => esc(state.provinces[n].name)).join(', ')}.`]);
  const keys = (state.strategy?.crossings || []).filter(k => (k.a === p.id || k.b === p.id) && m.knowledge[k.a] > 0 && m.knowledge[k.b] > 0);
  for (const k of keys) out.push(['◆', `<b>${esc(k.name)}</b>: a key crossing to ${esc(state.provinces[k.a === p.id ? k.b : k.a].name)}; ${k.cuts ? 'closing it cuts the world in two' : k.closed != null ? `closing it adds ${k.closed}% to every journey in the world` : `going round takes ${k.detour >= 99 ? 'forever' : `${k.detour}× as long`}`}.`]);
  if (p.value) {
    const v = p.value, word = (x) => (x >= 70 ? 'high' : x >= 40 ? 'fair' : 'low');
    out.push(['⚖', `Worth: economic ${word(v.economic)}, defensive ${word(v.defensive)}, commercial ${word(v.commercial)}, strategic ${word(p.strategic)}.`]);
  }
  return out.map(([i, t]) => `<li><i>${i}</i><span>${t}</span></li>`).join('');
}
function provOverview(p) {
  const m = me(), k = m.knowledge[p.id];
  const owner = p.owner !== null ? state.civs[p.owner] : null;
  let h = '';
  if (p.owner === m.id && p.settlement) {
    const K = housingCap(p), idle = idleWorkers(p), free = freeSlots(p);
    h += `<div class="stats">
      <div class="stat"><small>Residents</small><b>${fmt(p.pop.civilians)}</b></div>
      <div class="stat"><small>Housing</small><b class="${p.pop.civilians > K ? 'bad' : ''}">${fmt(K)}</b></div>
      <div class="stat"><small>${idle >= 0 ? 'Idle workers' : 'Short of workers'}</small><b class="${idle < 0 ? 'bad' : ''}">${fmt(Math.abs(idle))}</b></div>
      <div class="stat"><small>Stability</small><b>${Math.round(p.stability)}</b></div>
      <div class="stat"><small>Happiness</small><b>${Math.round(p.happiness)}</b></div>
      <div class="stat"><small>Building slots</small><b class="${free > 0 ? 'good' : ''}">${slotsUsed(p)}/${TIERS[p.settlement.tier].slots}</b></div></div>`;
    if (p.pop.civilians > K) h += '<p class="note bad">Overcrowded: growth stops and people leave. Promote the settlement for more housing.</p>';
    if (idle < 0) h += '<p class="note bad">Not enough workers to staff every building.</p>';
    const built = p.settlement.buildings.reduce((o, b) => (o[b.type] = (o[b.type] || 0) + 1, o), {});
    h += `<ul class="facts">${Object.entries(built).map(([t, n]) => `<li><i>${BUILDINGS[t].icon}</i>${n > 1 ? n + ' × ' : ''}${BUILDINGS[t].label}</li>`).join('')}${p.settlement.construction.map(c => `<li><i>${BUILDINGS[c.type].icon}</i>${BUILDINGS[c.type].label}: building, ${days(c.daysLeft)} left</li>`).join('')}${p.settlement.upgrade ? `<li><i>⌂</i>Growing into a ${TIERS[p.settlement.upgrade.toTier].name.toLowerCase()}: ${days(p.settlement.upgrade.daysLeft)} left</li>` : ''}</ul>`;
    h += `<div class="cta"><button class="btn ${free > 0 && idle >= 100 ? 'solid' : ''}" ${act('itab', { tab: 'settlement' })}>${free > 0 ? `Construct · ${free} free slot${free > 1 ? 's' : ''}` : 'Buildings and production'} →</button></div>`;
  } else if (p.owner === m.id) {
    h += frontierBlock(p);
  } else if (owner) {
    const rel = atWar(state, m.id, owner.id) ? 'You are at war.' : hasTreaty(state, 'alliance', m.id, owner.id) ? 'Your ally.' : hasTreaty(state, 'nap', m.id, owner.id) ? 'You have a non-aggression pact.' : '';
    h += `<p class="small">${esc(owner.name)} holds ${esc(p.name)}${p.settlement ? ` as a ${TIERS[p.settlement.tier].name.toLowerCase()} of about ${fmt(roundStrength(p.pop.civilians))} people` : ' as frontier land'}. ${rel}</p>`;
    h += `<div class="cta"><button class="btn" ${act('screen', { id: 'diplomacy' })}>Relations with ${esc(owner.short)} →</button></div>`;
  } else if (k === 2) {
    h += claimBlock(p);
  }

  // what the survey found, in a few lines
  if (k === 2) {
    const facts = [];
    if (!p.settlement) facts.push(['🌾', `Room for ${slotCap(state, m, p, 'farm')} farm${slotCap(state, m, p, 'farm') === 1 ? '' : 's'}${slotCap(state, m, p, 'forest') ? `, ${slotCap(state, m, p, 'forest')} forest camp${slotCap(state, m, p, 'forest') > 1 ? 's' : ''}` : ''}`]);
    if (p.deposits.copper) facts.push(['⛏', `Copper: room for ${p.deposits.copper} bronze mine${p.deposits.copper > 1 ? 's' : ''}${p.deposits.tin ? ', with tin' : ''}`]);
    else if (p.deposits.tin) facts.push(['⛏', 'Tin: bronze for the whole realm']);
    if (p.deposits.iron) facts.push(['⛏', `Iron ore: room for ${p.deposits.iron} mine${p.deposits.iron > 1 ? 's' : ''}${has(me(), 'ironworking') ? '' : ' (needs Ironworking)'}`]);
    if (p.deposits.stone) facts.push(['🪨', 'Good building stone']);
    if (p.taint >= 1) facts.push(`Ashen land (${Math.round(p.taint)}): demon-fire has scorched it; farms yield ${Math.round(p.taint * 0.6)}% less and its people are miserable`); // Demonology
    if (p.corrupt >= 1) facts.push(`Corrupted land (${Math.round(p.corrupt)}): ${PATH_ARTS[p.corruptArt]?.rot || 'a mastered art'} has taken it; growth ${Math.round(p.corrupt * ARCANA.corrupt.growth)}% lower, farms ${Math.round(p.corrupt * ARCANA.corrupt.farm)}% poorer, its people sicken${p.owner != null && state.civs[p.owner]?.bound?.fate === 'pawn' ? ', and it feeds the art that rules its realm' : ''}`); // MPA-01
  if (p.threat?.kind === 'demons') facts.push('A demon rift: the Veil is torn here. Clear it with an army, or cleanse it (Exorcism)');
  if (p.envActor) facts.push([p.envActor === 'grove' ? '♣' : '⚱', p.envActor === 'grove' ? 'An ancient grove' : 'A barrow field']);
    if (p.threat) facts.push(['⚔', `${THREATS[p.threat.kind].label}, about ${roundStrength(p.threat.strength)} strong <button class="linkbtn" ${act('itab', { tab: 'land' })}>deal with it</button>`]);
    if (p.site) {
      const mineExp = state.expeditions.find(e => e.civ === m.id && e.site === p.id && e.phase !== 'done');
      facts.push(['◈', `Ancient ruin${p.site.sanctum === 'sealed' ? ' (sealed)' : p.site.flooded ? ' (flooded)' : p.site.sanctum === 'taken' ? ' (emptied)' : ''} ${mineExp ? '· your company is there' : `<button class="linkbtn" ${act('itab', { tab: 'land' })}>send a company</button>`}`]);
    }
    const ml = mysteryLine(state, m, p);
    if (facts.length || ml) h += `<h3>Survey</h3><ul class="facts">${facts.map(([i, t]) => `<li><i>${i}</i><span>${t}</span></li>`).join('')}${ml}</ul>`;
  } else if (k === 1) {
    h += '<p class="small muted">You know its terrain, but not its resources, dangers or ruins. Survey it to find out.</p>';
  }
  h += landOverview(state, m, p) + geographyBlock(p); // LGS-01: what the land is, then where it lies

  // what is happening here
  const notes = [];
  if (p.occupier != null) notes.push(`Occupied by ${esc(state.civs[p.occupier].short)}.`);
  if (p.siege) notes.push(`Under siege by ${esc(state.civs[p.siege.civ].short)} (${Math.round(p.siege.progress / p.siege.need * 100)}%).`);
  if (state.battles.some(b => b.prov === p.id)) notes.push('A battle is raging.');
  const rivals = state.civs.filter(c => c.id !== m.id && c.charters.some(x => x.prov === p.id));
  if (rivals.length) notes.push(`${rivals.map(c => esc(c.short)).join(', ')} ${rivals.length > 1 ? 'have' : 'has'} an open charter here.`);
  const here = state.armies.filter(a => a.prov === p.id && (a.civ === m.id || k > 0));
  if (here.length) notes.push(here.map(a => `${esc(a.name)} (${esc(state.civs[a.civ].short)}, ${fmt(a.men + a.dead)})`).join(', ') + ' here.');
  if (notes.length) h += `<p class="note">${notes.join(' ')} ${state.armies.some(a => a.prov === p.id) || p.siege ? `<button class="linkbtn" ${act('itab', { tab: 'military' })}>details</button>` : ''}</p>`;

  // orders that use what you have selected
  const army = ui.selArmy != null && state.armies.find(a => a.id === ui.selArmy && a.civ === m.id);
  const ctas = [];
  if (army && army.prov !== p.id) ctas.push(`<button class="btn solid" ${act('march', { army: army.id, to: p.id })}>March the ${esc(army.name)} here</button>`);
  const sv = surveyCta(p);
  if (sv) ctas.push(sv);
  const pa = provinceAmbitionLines(state, p);
  if (pa.lines.length) h += `<ul class="facts">${pa.lines.map(([i, t]) => `<li><i>${i}</i><span>${t}</span></li>`).join('')}</ul>`;
  ctas.push(...pa.ctas);
  if (ctas.length) h += `<div class="cta">${ctas.join('')}</div>`;
  return h;
}

function unknownOverview(p) {
  const m = me();
  const why = whyNotExplore(state, m, p.id);
  let h = `<p class="small">No one in your service has seen this place. It could hold good land, iron, a ruin from before the Sundering, or something dangerous.</p>`;
  if (why) return h + `<p class="small muted">${esc(why)}.</p>`;
  return h + `<div class="cta">${surveyCta(p) || ''}</div><p class="small muted">Tip: ${rc} unknown land on the map to send your surveyors straight there.</p>`;
}

// the best surveyors for a province, as one button
function bestExplorer(pid) {
  const exs = state.explorers.filter(e => e.civ === me().id);
  const dist = (ex) => { const path = findPath(state, ex.prov, pid); return path ? routeDays(state, path) : Infinity; };
  return exs.map(ex => ({ ex, d: dist(ex), idle: !ex.task })).sort((a, b) => (b.idle - a.idle) || a.d - b.d)[0] || null;
}
function surveyCta(p) {
  const m = me(), k = m.knowledge[p.id];
  const deep = k === 2 && has(m, 'deep_excavation') && !m.deepSurveyed[p.id] && (p.terrain === 'hills' || p.terrain === 'mountains');
  const more = k === 2 && anomaliesLeft(m, p) > 0;
  const resurvey = deep || more;
  if (k === 2 && !resurvey) return '';
  if (whyNotExplore(state, m, p.id)) return '';
  const b = bestExplorer(p.id);
  if (!b) return '';
  if (b.ex.task && b.ex.task.type !== 'chart' && b.ex.task.target === p.id) return `<p class="small muted">${esc(b.ex.name)} ${b.ex.task.surveying ? `are surveying here: ${days(b.ex.daysLeft)} left` : 'are on their way here'}.</p>`;
  const busy = b.ex.task ? ` (now ${esc(explorerDoing(state, b.ex).toLowerCase())})` : '';
  return `<button class="btn ${b.idle ? 'solid' : ''}" ${act('explore', { explorer: b.ex.id, target: p.id })}>${deep ? 'Deep survey' : more ? 'Explore further' : 'Survey'} with ${esc(b.ex.name)}${busy} · ${b.d + surveyDays(m)} days</button>`;
}

function surveyBlock(p) {
  const m = me();
  const facts = [];
  if (p.deposits.copper) facts.push(`Copper: room for ${p.deposits.copper} bronze mine${p.deposits.copper > 1 ? 's' : ''}`);
  if (p.deposits.tin) facts.push('Tin: bronze without buying tin, for the whole realm (and its trade partners)');
  if (p.deposits.iron) facts.push(`Iron ore: room for ${p.deposits.iron} mine${p.deposits.iron > 1 ? 's' : ''}${has(m, 'ironworking') ? '' : ' (needs Ironworking)'}`);
  if (m.deepSurveyed[p.id] && p.deposits.deepIron) facts.push(`Deep iron seam: +${p.deposits.deepIron} mine${p.deposits.deepIron > 1 ? 's' : ''}`);
  if (p.deposits.stone) facts.push('Good building stone (+2 quarries)');
  if (p.deposits.coal && has(m, 'coal_prospecting')) facts.push(`Coal seam: room for ${p.deposits.coal} colliery${p.deposits.coal > 1 ? ' pits' : ''}`);
  if (p.deposits.mana && has(m, 'crystal_lore')) facts.push(`Leyline crystal: room for ${p.deposits.mana} delving${p.deposits.mana > 1 ? 's' : ''}`);
  if (p.envActor) facts.push(p.envActor === 'grove' ? 'An ancient grove: the trees here seem to listen (a natural Verdant source)' : 'A barrow field: the dead here do not lie quiet (a natural Deathly source)');
  const caps = [['farm', 'Farms'], ['forest', 'Forest camps'], ['quarry', 'Quarries'], ['mine', 'Mines']].map(([t, n]) => `${n} ${slotCap(state, m, p, t)}`).join(' · ');
  return `<h3>Survey</h3><p class="small">District room: ${caps}</p>${facts.map(f => `<p class="small">• ${esc(f)}</p>`).join('') || '<p class="small muted">No notable deposits.</p>'}`;
}

function siteBlock(p) {
  const m = me();
  const known = siteSummary(state, m, p);
  const ev = m.evidence[p.id] || {};
  let h = `<h3>Ancient site</h3><p class="small">${ev.hint ? esc(VARIANTS[p.site.variant].hint) : 'A ruin from before the Sundering. Its builders and purpose are unknown.'}</p>`;
  if (known.length) h += known.map(x => `<p class="small">• ${esc(x)}</p>`).join('');
  const mine = state.expeditions.find(e => e.civ === m.id && e.site === p.id && e.phase !== 'done');
  if (mine) return h + expeditionCard(state, mine);
  if (p.site.sanctum === 'sealed') return h + '<p class="why">The ruin has been sealed.</p>';
  if (p.site.flooded) return h + '<p class="why">The vault has flooded and cannot be entered.</p>';
  return h + `<h4>Send a company</h4>${expeditionForm(state, m, p.id)}`;
}

function armyInspector(id) {
  const a = state.armies.find(x => x.id === id);
  if (!a) return null;
  const m = me(), c = state.civs[a.civ];
  const p = state.provinces[a.prov];
  if (a.civ !== m.id && m.knowledge[a.prov] === 0) return null;
  const atCap = a.prov === m.capital;
  const html = a.civ === m.id
    ? () => armyCard(state, m, a) + `<div class="cta"><button class="btn" ${act('armyHome', { army: a.id })} ${atCap || a.path.length && a.path[a.path.length - 1] === m.capital ? 'disabled' : ''}>Return to ${esc(state.provinces[m.capital].name)}</button><button class="btn" ${act('goto', { prov: a.prov })}>Show where it stands</button></div>
      <p class="small muted">${RC} any province on the map to march there. Esc releases the army.</p>`
    : () => `<p class="small">${esc(c.name)}'s army at <button class="linkbtn" ${act('goto', { prov: a.prov })}>${esc(p.name)}</button>: ${fmt(a.men)} soldiers${a.dead ? `, ${fmt(a.dead)} raised dead` : ''}${a.guns ? `, ${a.guns} batteries` : ''}. Your officers judge its strength at about ${fmt(Math.round(armyPower(state, a) / 50) * 50)}.</p>${atWar(state, m.id, c.id) ? '<p class="note bad">You are at war with this realm.</p>' : ''}`;
  return { title: a.title || a.name, arms: armsOf(c), color: c.color, chips: ownerChip(c) + `<span class="chip">${fmt(a.men + a.dead)} strong</span>${a.path.length ? '<span class="chip">Marching</span>' : ''}`,
    tabs: [{ id: 'overview', label: 'Orders', html }, a.civ === m.id && atCap && { id: 'reinforce', label: 'Reinforce', html: () => musterBlock(state, m) }] };
}

// The soldiers kept at home: shown on the map as a banner over the capital.
// A sea zone: its coasts, its neighbours and the lanes your armies can sail from your ports.
// Charting a sea is a survey of the water: the surveyors take ship at a port, chart it and come back.
function chartExplorer() { const exs = state.explorers.filter(e => e.civ === me().id); return exs.find(e => !e.task) || exs[0] || null; }
function chartWhy(sid) {
  const m = me(), ex = chartExplorer();
  if (voyageCharted(m, sid)) return null;
  return !ex ? 'You have no surveyors' : whyNotChartSea(state, m, sid) || (ex.task ? `${ex.name} are busy: ${explorerDoing(state, ex).toLowerCase()}` : null);
}
function chartDaysFor(sid, ex) {
  const m = me(), c = chartSeaDays(state, m, sid, surveyDays(m));
  if (!c || !ex) return null;
  const path = findPath(state, ex.prov, c.port);
  return path ? routeDays(state, path) + c.sea : null;
}
function chartCta(sid) {
  const m = me();
  if (voyageCharted(m, sid)) return '<p class="small muted">Your surveyors have charted these waters.</p>';
  const ex = chartExplorer(), why = chartWhy(sid), d = why ? null : chartDaysFor(sid, ex);
  return `<h3>Chart these waters</h3><p class="small muted">Surveyors take ship at your port, sound and set down the sea's coasts (and beyond the open ocean, its far isles and wrecks), and sail home. No risk, only time.</p>
    <div class="cta"><button class="btn solid" ${act('chartSea', { explorer: ex ? ex.id : null, sea: sid })} ${why ? 'disabled' : ''}>Chart ${esc(state.seas[sid].name)}${d ? ` · about ${d} days` : ''}</button></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
}
function chartAct(sid) {
  if (voyageCharted(me(), sid)) return null;
  const ex = chartExplorer(), why = chartWhy(sid);
  return cact('Chart these waters', 'chartSea', { explorer: ex ? ex.id : null, sea: sid }, { why });
}
function seaInspector(sid) {
  const m = me(), sea = state.seas && state.seas[sid];
  if (!sea) return null;
  const charted = seaCharted(state, m, sid);
  const chips = `<span class="chip">Sea</span>${charted ? '<span class="chip">Charted</span>' : '<span class="chip warn">Uncharted</span>'}`;
  const html = () => {
    if (!charted) return `<p class="small">Grey water beyond the maps. Send your surveyors to chart it from a port, or survey a province on its shore.</p>${chartCta(sid)}`;
    const known = sea.coasts.filter(c => m.knowledge[c] > 0).map(c => state.provinces[c]);
    const ports = known.filter(p => isPort(state, m, p));
    let h = `<p class="small">${known.length} of its coasts are known to you. Armies can cross it between any two of its shores: they embark at a port you hold (one of your settlements on this sea) and land on any coast.</p>`;
    h += '<h3>Known coasts</h3><ul class="list">' + known.map(p => `<li><button class="linkbtn" ${act('goto', { prov: p.id })}>${esc(p.name)}</button> <span class="muted small">${p.owner !== null ? esc(state.civs[p.owner].short) : 'unclaimed'}${p.settlement ? ' · ' + TIERS[p.settlement.tier].name.toLowerCase() : ''}</span></li>`).join('') + '</ul>';
    if (ports.length) {
      h += '<h3>Your ports</h3>';
      for (const p of ports) {
        const lanes = seaLinks(state, p.id).filter(q => sea.coasts.includes(q) && m.knowledge[q] > 0).map(q => ({ q, d: sailDays(state, p.id, q) })).sort((a, b) => a.d - b.d).slice(0, 4);
        h += `<p class="small"><b>${esc(p.name)}</b>${lanes.length ? ': ' + lanes.map(l => `${esc(state.provinces[l.q].name)} ${days(l.d)}`).join(' · ') : ': no other known shore to sail to'}</p>`;
      }
      h += shipyardBlock(state, m, ports[0]);
    } else h += '<p class="small muted">You hold no port on this sea. Settle a coastal province on it to open sea lanes.</p>';
    const here = (state.fleets || []).filter(f => f.sea === sid && (f.civ === m.id || charted));
    if (here.length) h += '<h3>Ships in these waters</h3>' + here.map(f => `<p class="small"><button class="linkbtn" ${act('inspectFleet', { id: f.id })}>${esc(f.name)}</button> <span class="muted">${esc(state.civs[f.civ].short)} · ${f.ships} ships</span></p>`).join('');
    const nb = sea.neighbors.filter(z => seaCharted(state, m, z)).map(z => state.seas[z].name);
    if (nb.length) h += `<p class="small muted">Opens onto ${esc(nb.join(', '))}.</p>`;
    h += `<p class="small muted">Fishing grounds: ${'◆'.repeat(sea.fish)}${'◇'.repeat(3 - sea.fish)}</p>`;
    return h + chartCta(sid);
  };
  return { title: charted ? sea.name : 'Uncharted waters', glyph: '≈', color: '#1f3a44', chips, tabs: [{ id: 'overview', label: 'Overview', html }] };
}

function garrisonInspector(civId) {
  const m = me();
  if (civId !== m.id) return null;
  const cap = state.provinces[m.capital];
  const training = state.operations.filter(o => o.civ === m.id && o.type === 'recruit').reduce((t, o) => t + o.people, 0);
  const away = state.operations.filter(o => o.civ === m.id && o.type === 'clear');
  const whyR = whyNotRecruit(state, m);
  const html = () => `<div class="stats">
      <div class="stat"><small>At home</small><b>${fmt(m.troops)}</b></div><div class="stat"><small>Readiness</small><b class="${m.readiness < 0.7 ? 'bad' : ''}">${Math.round(m.readiness * 100)}%</b></div>
      <div class="stat"><small>In training</small><b>${fmt(training)}</b></div><div class="stat"><small>Against threats</small><b>${fmt(m.troopsAway)}</b></div>
      <div class="stat"><small>Armies</small><b>${state.armies.filter(a => a.civ === m.id).length}</b></div><div class="stat"><small>Equipment</small><b class="${m.stock.equipment < 30 ? 'bad' : ''}">${fmt(m.stock.equipment)}</b></div></div>
    <p class="small muted">The reserve guards ${esc(cap.name)}. Send part of it against a lair from that province's Land tab, or muster it into an army to march.</p>
    <div class="cta"><button class="btn" ${act('recruit')} ${whyR ? 'disabled' : ''} title="${esc(whyR || costLine(recruitCost(m)) + ` · ${Math.round(recruitDays(m) / 30 * 10) / 10} months`)}">Recruit ${MILITARY.recruitBatch}</button><button class="btn" ${act('disband', { n: 250 })} ${m.troops < 250 ? 'disabled' : ''}>Disband 250</button></div>
    ${whyR ? `<div class="why">${esc(whyR)}</div>` : ''}
    ${away.map(o => `<p class="small">${o.people} soldiers ${o.phase === 'return' ? 'returning from' : 'marching on'} ${esc(state.provinces[o.prov].name)} (${o.daysLeft} days)</p>`).join('')}
    ${musterBlock(state, m)}`;
  return { title: `Garrison of ${cap.name}`, arms: armsOf(m), color: m.color, chips: ownerChip(m) + `<span class="chip">${fmt(m.troops)} soldiers</span>`, tabs: [{ id: 'overview', label: 'Overview', html }] };
}

function explorerInspector(id) {
  const ex = state.explorers.find(x => x.id === id);
  if (!ex) return null;
  const m = me();
  const status = `${esc(explorerDoing(state, ex))}${ex.task && ex.task.surveying ? `: ${days(ex.daysLeft)} left` : ex.task ? '' : ' for orders'}.`;
  const html = () => {
    let h = `<p class="small">${status}</p><p class="small muted">Surveyors reveal a province's resources, threats and ruins, and the land around it. ${RC} any province on the map to send them, or pick one of the nearest:</p>`;
    // nearest unknown or unsurveyed land they could go to
    const cands = state.provinces.filter(p => m.knowledge[p.id] < 2 && !whyNotExplore(state, m, p.id))
      .map(p => { const path = findPath(state, ex.prov, p.id); return { p, d: path ? routeDays(state, path) : Infinity }; })
      .filter(x => x.d < Infinity).sort((a, b) => a.d - b.d).slice(0, 5);
    h += cands.length ? `<div class="cta">${cands.map(({ p, d }) => `<button class="btn" ${act('explore', { explorer: ex.id, target: p.id })}>${m.knowledge[p.id] ? esc(p.name) : 'Unknown land'} · ${d + surveyDays(m)} days</button>`).join('')}</div>` : '<p class="small muted">All the land you can reach is surveyed.</p>';
    // the water: seas they could chart from a port
    const seas = chartTargets(state, m).filter(z => !whyNotChartSea(state, m, z.id)).map(z => ({ z, d: chartDaysFor(z.id, ex) })).filter(x => x.d != null).sort((a, b) => a.d - b.d).slice(0, 4);
    if (seas.length) h += `<p class="small muted">Or take ship and chart a sea:</p><div class="cta">${seas.map(({ z, d }) => `<button class="btn" ${act('chartSea', { explorer: ex.id, sea: z.id })} ${ex.task ? 'disabled' : ''}>${esc(z.name)}${z.ocean ? ' (open ocean)' : ''} · ${d} days</button>`).join('')}</div>`;
    return h;
  };
  return { title: ex.name, glyph: '✦', color: state.civs[ex.civ].color, chips: ownerChip(state.civs[ex.civ]) + `<span class="chip">${ex.task ? 'Busy' : 'Idle'}</span>`, tabs: [{ id: 'overview', label: 'Overview', html: ex.civ === m.id ? html : () => `<p class="small">${esc(state.civs[ex.civ].name)}'s surveyors.</p>` }] };
}

function companyInspector(id) {
  const k = state.companies.find(x => x.id === id);
  if (!k) return null;
  const m = me();
  if (k.civ !== m.id) return null;
  const P = companyProfile(state, k);
  const exp = state.expeditions.find(e => e.company === k.id && e.phase !== 'done');
  return {
    title: k.name, glyph: '⚑', color: m.color, chips: `<span class="chip">${esc(P.title)}</span>`,
    tabs: [{ id: 'overview', label: 'Overview', html: () => (exp ? expeditionCard(state, exp) : '') + profileCard(state, k) + `<p class="small"><button class="linkbtn" ${act('screen', { id: 'companies' })}>All companies →</button></p>` }],
  };
}

// ------------------------------------------------------------------ alerts: what needs you now
function renderAlerts() {
  alertsDirty = false;
  const m = me(), A = [];
  const aim = settings.guide ? currentAim(state, m) : null;
  if (aim) {
    const go = aim.panel ? { a: 'screen', arg: { id: aim.panel } } : aim.id === 'explore' ? { a: 'mapMode', arg: { mode: 'terrain' } } : { a: 'mapMode', arg: { mode: 'expansion' } };
    A.push({ i: '➤', t: `Aim ${aim.step}/${aim.of} · ${aim.title}: ${aim.aim} (${aim.have}/${aim.n})`, ...go, tone: 'aim' });
  }
  const sa = storyAlert(state); // ASP-1: the origin story's chapter, above the general aims
  if (sa) A.unshift(sa);
  const wa = worksAlert(state); if (wa) A.push(wa); // ASP-3: the great work in hand
  const ma = minorsAlert(state); if (ma) A.push(ma); // ASP-4: a free people asks for help
  const ra = reignAlert(state); if (ra) A.push(ra);
  A.push(...regionAlerts(state)); // ASP-12: governors overmighty or in revolt, regions without one // ASP-10: the ruler's aim waits to be chosen
  for (const pe of m.pending || []) {
    const v = decisionView(state, pe);
    if (v) A.push({ i: '❖', t: `Decide: ${v.title.replace(/^\S+ /, '')}${pe.prov != null ? ' · ' + state.provinces[pe.prov].name : ''}`, a: 'openEvent', arg: { id: pe.id }, tone: v.kind === 'threat' ? 'bad' : 'good' });
  }
  A.push(...ambitionAlerts(state));
  const dz = settings.dangerEdge ? [...dangers(state), ...ambitionDangers(state)] : [];
  $('#danger').hidden = !dz.length;
  $('#danger-text').textContent = dz.length ? '⚠ ' + dz.slice(0, 2).join(' · ') : '';
  // an institution's demand waits for an answer in the Realm panel (unanswered, it costs loyalty)
  for (const [id, i] of Object.entries(m.institutions || {})) if (i?.demand && INSTITUTIONS[id]) A.push({ i: '⚖', t: `The ${INSTITUTIONS[id].label.toLowerCase()} demands: ${i.demand.text.toLowerCase()} (answer by ${formatDate(i.demand.due)})`, a: 'screen', arg: { id: 'realm' } });
  const pend = myDecision();
  if (pend) A.push({ i: '!', t: `Your company awaits orders at ${state.provinces[pend.site].name}`, a: 'openDecision', tone: 'bad' });
  const sail = myVoyage();
  if (sail && !pend) A.push({ i: '⚓', t: `Your company at sea awaits orders: ${voyNode(sail).title.toLowerCase()}`, a: 'openDecision', tone: 'bad' });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'peace')) A.push({ i: '✉', t: `${state.civs[o.from].short} offers peace`, a: 'screen', arg: { id: 'war' }, tone: 'good' });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'loan')) A.push({ i: '✉', t: `${state.civs[o.from].short} asks for a loan of ${o.amount} gold`, a: 'screen', arg: { id: 'diplomacy' } });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'situation')) A.push({ i: '⚖', t: `${state.civs[o.from].short} makes a demand of you`, a: 'screen', arg: { id: 'diplomacy' }, tone: 'bad' });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'inspection')) A.push({ i: '⚖', t: `${state.civs[o.from].short} asks to send inspectors`, a: 'screen', arg: { id: 'diplomacy' } });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'accord')) A.push({ i: '✉', t: `${state.civs[o.from].short} proposes an accord`, a: 'screen', arg: { id: 'diplomacy' }, tone: 'good' });
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'treaty')) A.push({ i: '✉', t: `${state.civs[o.from].short} sends a proposal`, a: 'screen', arg: { id: 'diplomacy' }, tone: 'good' });
  for (const w of warsOf(state, m.id)) {
    const foes = (w.att.includes(m.id) ? w.def : w.att).map(id => state.civs[id].short).join(', ');
    const v = Math.round(scoreFor(state, w, m.id)), oe = exhaustionStage(state.civs[opponentLeader(w, m.id)].exhaustion);
    A.push({ i: '⚔', t: `At war with ${foes}`, d: `War score ${v > 0 ? '+' : ''}${v} (${scoreVerdict(v)}) · they are ${oe.name.toLowerCase()} · you ${exhaustionStage(m.exhaustion).name.toLowerCase()}`, a: 'screen', arg: { id: 'war', focus: `[data-war="${w.id}"]` }, acts: [['War', 'screen', { id: 'war', focus: `[data-war="${w.id}"]` }]], tone: 'bad' });
  }
  const pris = prisonersOf(state, m.id);
  if (pris.length) A.push({ i: '⛓', t: `${pris.length} adventurer${pris.length > 1 ? 's' : ''} imprisoned abroad`, a: 'screen', arg: { id: 'ops' }, tone: 'bad' });
  const lm = m.lastMonth;
  // NOD-01: hunger is local; each town going short is named, with its first cause
  const shorts = m.foodNet?.short || [];
  for (const sh of shorts.slice(0, 4)) A.push({ i: '🌾', t: sh.got < sh.need ? `${state.provinces[sh.prov].name} is going hungry` : `${state.provinces[sh.prov].name}: food for ${sh.months.toFixed(1)} months`, d: [sh.got < sh.need ? `Reserves last about ${sh.months.toFixed(1)} months` : null, sh.causes?.[0]?.text].filter(Boolean).join('. '), fix: sh.actions?.[0]?.text, a: 'goto', arg: { prov: sh.prov, tab: 'settlement' }, acts: [['Inspect supply', 'goto', { prov: sh.prov, tab: 'settlement' }], ['Arrange imports', 'screen', { id: 'diplomacy' }]], place: sh.prov, s: sh.got < sh.need ? `hungry, ${sh.months.toFixed(1)} months of reserves` : `food for ${sh.months.toFixed(1)} months`, tone: sh.got < sh.need ? 'bad' : 'warn' });
  // NOD-01: people fleeing a town
  for (const [pid, r] of Object.entries(m.migration?.byProv || {})) if (r.fled > 0) A.push({ i: '⇢', t: `${fmt(r.fled)} flee ${state.provinces[pid].name}`, d: r.cause ? `Because of ${r.cause}` : '', a: 'goto', arg: { prov: +pid, tab: 'settlement' }, acts: [['See why', 'goto', { prov: +pid, tab: 'settlement' }]], place: +pid, s: `${fmt(r.fled)} have fled${r.cause ? ` (${r.cause})` : ''}`, tone: 'bad' });
  // NOD-01: thirsty towns (households short) and fields left dry
  for (const p of settledProvinces(state, m)) {
    const w = p.water;
    if (!w || w.fH == null) continue;
    if (w.fH < 0.999) A.push({ i: '💧', t: `${p.name} is short of water (${Math.round(100 * w.fH)}%)`, a: 'goto', arg: { prov: p.id, tab: 'settlement' }, acts: [['Inspect water', 'goto', { prov: p.id, tab: 'settlement' }]], place: p.id, s: `short of water (${Math.round(100 * w.fH)}%)`, tone: 'bad' });
    else if (w.I && w.fI < 0.7) A.push({ i: '💧', t: `${p.name}: fields are drying out`, d: `Irrigation gets ${Math.round(100 * w.fI)}% of what it needs`, a: 'goto', arg: { prov: p.id, tab: 'settlement' }, place: p.id, s: 'fields drying out', tone: 'warn' });
  }
  if (lm && lm.foodFulfil < 1 && !shorts.length) A.push({ i: '🌾', t: 'Famine: your people are starving', a: 'screen', arg: { id: 'economy' }, tone: 'bad' });
  if (m.arrears > 0) A.push({ i: '¤', t: 'The treasury cannot pay its bills', a: 'screen', arg: { id: 'economy' }, tone: 'bad' });
  for (const p of settledProvinces(state, m)) if (p.pop.civilians > housingCap(p)) A.push({ i: '⌂', t: `${p.name} is overcrowded`, d: `${fmt(p.pop.civilians)} people, housing for ${fmt(housingCap(p))}: growth stops and people leave`, a: 'goto', arg: { prov: p.id, tab: 'settlement' }, acts: [['Promote or build', 'goto', { prov: p.id, tab: 'settlement' }]], place: p.id, s: 'overcrowded', tone: 'bad' });
  for (const ex of state.explorers.filter(e => e.civ === m.id && !e.task)) A.push({ i: '✦', t: `${ex.name} await orders`, a: 'selExplorer', arg: { id: ex.id }, d: `Select them, then ${rc} land to survey`, g: 'survey', gt: (n) => `${n} groups of surveyors await orders` });
  const idleF = FIELDS.filter(f => !m.research[f].active && (m.research[f].offers.length || (m.discoveries || []).some(d => TECHS[d.tech].field === f)));
  if (idleF.length) A.push({ i: '✎', t: `Choose research: ${idleF.map(f => LABEL[f]).join(', ')}`, a: 'screen', arg: { id: 'knowledge' } });
  for (const p of ownedProvinces(state, m)) if (!p.settlement && !whyNotSettle(state, m, p)) A.push({ i: '⌂', t: `${p.name} is ready for settlers`, a: 'goto', arg: { prov: p.id, tab: 'overview' }, tone: 'good', g: 'settle', gt: (n) => `${n} provinces are ready for settlers` });
  for (const p of settledProvinces(state, m)) if (freeSlots(p) > 0 && idleWorkers(p) >= 250 && BUILDING_ORDER.some(t => !whyNotBuild(state, m, p, t))) A.push({ i: '⚒', t: `${p.name}: ${fmt(idleWorkers(p))} idle workers, free building slot`, a: 'goto', arg: { prov: p.id, tab: 'settlement' }, acts: [['Construct', 'goto', { prov: p.id, tab: 'settlement' }]], g: 'build', gt: (n) => `${n} towns have idle workers and a free slot` });
  const sites = knownSites(state, m);
  const readyK = companiesOf(state, m.id).find(k => !k.assignment && readyMembers(state, k).length && sites.some(p => !whyNotCompanyExpedition(state, m, p.id, k.id, 'balanced')));
  if (readyK && !state.expeditions.some(e => e.civ === m.id && e.phase !== 'done')) {
    const site = sites.find(p => !whyNotCompanyExpedition(state, m, p.id, readyK.id, 'balanced'));
    A.push({ i: '◈', t: `${readyK.name} could explore the ruin at ${site.name}`, a: 'goto', arg: { prov: site.id, tab: 'land' } });
  }
  if (!m.autoTrain && state.characters.some(c => c.civ === m.id && c.health !== 'dead' && (c.talentPoints || c.attrPoints))) A.push({ i: '★', t: 'Adventurers have points to spend', a: 'screen', arg: { id: 'companies' } });
  if (m.charters.length < charterSlots(m) && state.provinces.some(p => !whyNotClaim(state, m, p))) A.push({ i: '⚐', t: 'Land is ready to be claimed', a: 'mapMode', arg: { mode: 'expansion' }, tone: 'good' });
  const el = $('#alerts');
  const S = situations(A);
  $('#ol-sitn').textContent = S.length || '';
  renderOutliner();
  const shown = alertsMore ? S : S.slice(0, 6);
  el.innerHTML = shown.map(x => `<div class="sit ${x.tone || ''}"><button class="sit__h" ${act(x.a, x.arg || {})}><i>${x.i}</i><span>${esc(x.t)}</span></button>${x.d ? `<p>${esc(x.d)}</p>` : ''}${x.fix ? `<p class="sit__fix">${esc(x.fix)}</p>` : ''}${(x.acts || []).length ? `<div class="sit__a">${x.acts.map(([l, a, arg]) => `<button ${act(a, arg || {})}>${esc(l)}</button>`).join('')}</div>` : ''}</div>`).join('')
    + (S.length > 6 ? `<button class="sit__more" ${act('alertsMore')}>${alertsMore ? 'Fewer' : `${S.length - 6} more…`}</button>` : '');
}
// UX-01: the situation centre. What needs you is one entry per problem, not one per symptom:
// everything wrong in one town becomes that town's situation, with the causes and the ways out;
// many of the same small thing (surveyors waiting, towns ready to build) become one line.
let alertsMore = false;
function situations(A) {
  const out = [], byPlace = new Map(), byG = new Map();
  for (const x of A) {
    if (x.place != null && (x.tone === 'bad' || x.tone === 'warn')) { if (!byPlace.has(x.place)) byPlace.set(x.place, []); byPlace.get(x.place).push(x); out.push({ ref: 'p' + x.place }); }
    else if (x.g) { if (!byG.has(x.g)) byG.set(x.g, []); byG.get(x.g).push(x); out.push({ ref: 'g' + x.g }); }
    else out.push(x);
  }
  const seen = new Set(), res = [];
  for (const o of out) {
    if (!o.ref) { res.push(o); continue; }
    if (seen.has(o.ref)) continue; seen.add(o.ref);
    const list = o.ref[0] === 'p' ? byPlace.get(+o.ref.slice(1)) : byG.get(o.ref.slice(1));
    if (list.length === 1) { res.push(list[0]); continue; }
    if (o.ref[0] === 'p') {
      const p = state.provinces[+o.ref.slice(1)], bad = list.some(x => x.tone === 'bad');
      const acts = []; for (const x of list) for (const z of x.acts || []) if (!acts.some(y => y[0] === z[0])) acts.push(z);
      res.push({ i: '⚠', t: `${p.name}: ${list.length} problems`, d: list.map(x => x.s || x.t).join(' · '), fix: list.find(x => x.fix)?.fix, a: 'goto', arg: { prov: p.id, tab: 'settlement' }, acts: acts.slice(0, 3), tone: bad ? 'bad' : 'warn' });
    } else {
      const f = list[0];
      res.push({ ...f, t: f.gt(list.length), d: list.map(x => x.t.split(/ is | await |: /)[0]).slice(0, 5).join(', ') + (list.length > 5 ? '…' : ''), acts: f.acts ? [[f.acts[0][0] + ' (first)', f.acts[0][1], f.acts[0][2]]] : [] });
    }
  }
  const rank = (x) => x.tone === 'aim' ? 0 : x.tone === 'bad' ? 1 : x.tone === 'warn' ? 2 : 3;
  return res.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([x]) => x);
}

// ------------------------------------------------------------------ panels kept from earlier prototypes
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
  return Object.entries(cost).map(([k, v]) => `${v} ${k === 'civgoods' ? 'goods' : goodName(k)}`).join(' · ');
}

function resTip(res) {
  const m = me();
  const l = m.lastLedger;
  if (res === 'knowledge') {
    return `<b>Knowledge</b><p class="small">Four fields share one body of scholars (${fmt(m.scholarsN ?? SCHOLARS.base)}: the capital's institutions and staffed libraries), most of them on your two focus fields. Groves, ossuaries and academies add to their own field.</p><table>${FIELDS.map(f => `<tr><td>${LABEL[f]}</td><td>${Math.round(scholarSplit(m).now[f])}%</td><td>${m.lastGains?.[f] ?? 6}/mo</td></tr>`).join('')}</table>`;
  }
  if (res === 'stability') {
    return `<b>Stability</b><p class="small">Population-weighted across your settlements. It moves 20% of the way to its target each month and sets productivity between 80% and 120%. Hover a town for why.</p>` + whyRows(settledProvinces(state, m).map(p => [p.name, `${Math.round(p.stability)} · ×${productivity(p).toFixed(2)}`, stabilityTip(p)]));
  }
  if (!l) return `<b>${LABEL[res]}</b><p class="small">The first monthly settlement happens at the end of the month.</p>`;
  const flows = Object.entries(l.flows[res] || {}).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => b[1] - a[1]);
  let extra = '';
  if (res === 'food') {
    const fn = m.foodNet || {}, held = Object.values(m.granary || {}).filter(v => v >= 1).length;
    extra = `<p class="small">Food travels by road between granaries; see the supply layer of the Networks map. Feeds ${fmt(m.lastMonth.foodNeed)} people a month · ${(m.stock.food / Math.max(1, m.lastMonth.foodNeed)).toFixed(1)} months in store, held in ${held} granar${held === 1 ? 'y' : 'ies'} · ${fmt(fn.moved || 0)} carried between towns last month${fn.lost ? `, ${fmt(fn.lost)} lost on the way` : ''}${(fn.short || []).length ? ` · <span style="color:var(--bad)">${fn.short.length} town${fn.short.length > 1 ? 's' : ''} short, famine looms</span>` : ''}</p>`;
  }
  else if (GOODS.includes(res)) extra = `<p class="small">Warehouse capacity ${fmt(storageCaps(state, m)[res])}; stock above it decays.</p>`;
  else if (res === 'gold' && m.arrears > 0) extra = `<p class="small" style="color:var(--bad)">${fmt(m.arrears)} gold of bills went unpaid last month. Legitimacy is falling.</p>`;
  else if (res === 'unity') extra = '<p class="small">Earned by staffed temples and civic life. Spent on traditions. Capped at 1,000.</p>';
  else if (res === 'authority') extra = '<p class="small">Generated by recognised government and legitimacy. Spent on frontier charters. Capped at 500.</p>';
  return `<b>${LABEL[res]} — last month</b>${extra}<table><tr><td>Opening</td><td>${fmt(l.opening[res])}</td></tr>${flows.map(([k, v]) => { const d = flowCause(res, k); return `<tr><td ${d ? `data-tip="${esc(d)}"` : ''}>${esc(k)}</td><td>${v > 0 ? '+' : ''}${fmt(v)}</td></tr>`; }).join('')}<tr><td><b style="font-size:11px">Closing</b></td><td>${fmt(l.closing[res])}</td></tr></table>`;
}

function threatBlock(p) {
  const m = me();
  const t = THREATS[p.threat.kind];
  const ops = state.operations.filter(o => o.type === 'clear' && o.prov === p.id && o.civ === m.id);
  let h = `<h3>Local threat</h3><p class="small"><b>${t.label}</b>, about ${roundStrength(p.threat.strength)} strong. It blocks any lawful claim and unsettles neighbouring provinces.</p>`;
  const fc = threatForecast(p);
  if (fc) h += `<p class="note bad">Left alone it grows${fc.grow ? ` (about +${fc.grow} a month, up to ${fc.cap})` : ': it is as strong as it gets'}${p.threat.kind === 'bandits' ? ' and becomes a brigand stronghold' : ''}. ${fc.raids ? `It raids the settlements around it (about ${Math.round(fc.chance * 100)}% a month)` : 'Once stronger it will raid the settlements around it'}${fc.spreads ? ', and bands split off into the empty land next door' : ''}.</p>`;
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
  const pic = settleImage(s.tier);
  let h = `${pic ? `<img class="settle__img" src="${pic}" alt="" onerror="this.remove()">` : ''}<h3>${tier.name}</h3><dl class="kv">
    <dt>Residents</dt><dd>${p.pop.civilians.toLocaleString('en')} ${ANCESTRIES[p.pop.ancestry].plural.toLowerCase()}</dd>
    <dt>Housing</dt><dd>${K.toLocaleString('en')} (habitability ${ANCESTRIES[p.pop.ancestry].hab[p.terrain] + envHabDelta(p) + landHab(p, p.pop.ancestry)}${envHabDelta(p) ? `, ${envHabDelta(p)} from influences` : ''}${landHab(p, p.pop.ancestry) ? `, ${landHab(p, p.pop.ancestry) > 0 ? '+' : ''}${landHab(p, p.pop.ancestry)} from the place` : ''})</dd>
    ${p.pop.undead ? `<dt>Reanimated</dt><dd>${p.pop.undead.toLocaleString('en')} labourers (not citizens)</dd>` : ''}
    <dt>Workers / jobs</dt><dd>${w.toLocaleString('en')} / ${j.toLocaleString('en')}${w > j ? ` · ${(w - j).toLocaleString('en')} idle` : ''}</dd>
    <dt>Happiness</dt><dd>${Math.round(p.happiness)}</dd>
    <dt>Stability</dt><dd>${Math.round(p.stability)} · output ×${productivity(p).toFixed(2)}</dd>
    <dt>Building slots</dt><dd>${slotsUsed(p)} / ${tier.slots}</dd></dl>${faithLine(state, p)}${regionLine(state, p)}`;
  if (p.pop.civilians > K) h += '<p class="note bad">Overcrowded: growth stops, people leave and happiness falls. Upgrade the settlement for more housing.</p>';
  if (j > w) h += '<p class="note bad">Not enough workers to staff every building. Farms are staffed first; everything else runs at reduced output.</p>';

  h += '<h3>Buildings</h3><div class="blist">';
  for (const b of s.buildings) {
    const def = BUILDINGS[b.type];
    // methods from discovered (ruin) techs stay hidden until the realm has found them
    const methods = Object.entries(def.methods).filter(([, mm]) => !mm.needs || !(TECHS[mm.needs].discovered || TECHS[mm.needs].evidence) || has(m, mm.needs) || (m.discoveries || []).some(d => d.tech === mm.needs) || m.research[TECHS[mm.needs].field]?.active === mm.needs);
    const envOff = !methodEnvOk(p, def.methods[b.method] || def.methods.traditional);
    const f = b.fulfil;
    const staff = st.get(b.id) ?? 0;
    const m0 = def.methods[b.method];
    const io = [Object.entries(m0.in).map(([k, v]) => `−${v} ${k === 'civgoods' ? 'goods' : goodName(k)}`).join(' ') + (m0.tin && !tinAccess(state, m) ? ` −${METAL.tinImportGold} gold (merchant tin)` : ''), Object.entries(m0.out).map(([k, v]) => `+${v} ${k === 'civgoods' ? 'goods' : goodName(k)}`).join(' ')].filter(Boolean).join(' → ');
    h += `<div class="bitem"><span class="ico">${def.icon}</span><div><div class="nm">${def.label}</div>
      <div class="sub">staffed ${Math.round(staff * 100)}%${f !== undefined && f < 0.999 ? ` · inputs ${Math.round(f * 100)}%` : ''} · ${io}</div>
      ${envOff ? `<div class="sub" style="color:var(--bad)">The land no longer supports this method; it runs as ${def.methods.traditional.label.toLowerCase()}.</div>` : ''}
      ${methods.length > 1 ? `<select ${act('method', { prov: p.id, id: b.id })} aria-label="Production method">${methods.map(([id, mm]) => { const why = whyNotMethod(state, m, p, b, id), lock = id === b.method ? '' : why ? why.replace(/^Requires |^Needs /, '').replace(/ here$/, '') : ''; return `<option value="${id}" ${id === b.method ? 'selected' : ''} ${lock ? 'disabled' : ''}>${mm.label}${lock ? ' (needs ' + lock + ')' : ''}</option>`; }).join('')}</select>` : ''}
      </div><button class="x" title="Demolish" ${act('demolish', { prov: p.id, id: b.id })}>×</button></div>`;
  }
  for (const c of s.construction) {
    h += `<div class="bitem"><span class="ico">${BUILDINGS[c.type].icon}</span><div><div class="nm">${BUILDINGS[c.type].label} <span class="muted small">under construction${c.private ? ', by the townsfolk' : ''}</span></div>
      <div class="sub">${c.daysLeft} days left</div>${bar(1 - c.daysLeft / c.total)}</div>${c.private ? '' : `<button class="x" title="Cancel (unused materials return)" ${act('cancelBuild', { prov: p.id, id: c.id })}>×</button>`}</div>`;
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
      <b>${def.icon} ${def.label}</b><span>${costLine(buildCost(p, t, me()))}${def.unityCost ? ` · ${def.unityCost} Unity` : ''}</span>${why ? `<em>${esc(why)}</em>` : ''}</button>`;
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

const BONUS_WORDS = { combat: 'combat', defence: 'garrisons', tax: 'taxes', research: 'research work per field', legit: 'legitimacy', upkeep: 'military upkeep', buildUpkeep: 'building upkeep', happiness: 'happiness', unity: 'Unity a month', growth: 'growth', march: 'march time', survey: 'survey time', opinion: 'opinion of you', luck: 'Fortune' };
const PCT_KEYS = ['combat', 'defence', 'tax', 'upkeep', 'buildUpkeep', 'growth', 'march', 'survey'];
function bonusWords(b, v) {
  const sign = v > 0 ? '+' : '';
  if (b.startsWith('b_')) return `${BUILDINGS[b.slice(2)]?.label || b.slice(2)} output ${sign}${v}%`;
  return `${BONUS_WORDS[b] || b} ${sign}${v}${PCT_KEYS.includes(b) ? '%' : ''}`;
}
// EKP: what the realm becomes. Roads with nothing walked stay folded away until a first step is taken.
function ascensionBlock(m) {
  const have = ascensionsOf(m), cost = ascendCost(m);
  let h = `<h3>Ascension</h3><p class="small muted">What your realm ultimately becomes. Each ascension opens when your realm has walked its road: the branches it studied, the traditions it keeps, the deeds it has done. At most ${ASCEND.max}; the second costs more. Each needs upkeep every month, or its gifts fall silent.</p>`;
  if (have.length) h += have.map(k => `<p class="small"><b>${esc(ASCENSIONS[k].label)}</b>${m.ascStrained?.[k] ? ' <span class="chip bad">unsustained</span>' : ''}: ${esc(ASCENSIONS[k].desc)} <span class="muted">Upkeep ${Object.entries(upkeepOf(m, k)).map(([g, n]) => `${fmt(n)} ${LABEL[g] || g}`).join(', ')} a month.</span></p>`).join('');
  const roads = Object.keys(ASCENSIONS).filter(k => !have.includes(k)).map(k => ({ k, road: roadOf(state, m, k) }));
  const walked = roads.filter(r => r.road.some(x => x.ok)), unwalked = roads.filter(r => !r.road.some(x => x.ok));
  for (const { k, road } of walked) {
    const A = ASCENSIONS[k], why = whyNotAscend(state, m, k);
    h += `<div class="field"><div class="field__h"><span>${esc(A.label)}</span><span class="num">${road.filter(x => x.ok).length}/${road.length}</span></div><p class="small">${esc(A.desc)}</p>
      <p class="small">${road.map(x => `${x.ok ? '✓' : '·'} ${esc(x.text)}`).join('<br>')}</p>
      <p class="small muted">${Object.entries(A.bonus).map(([b, v]) => esc(bonusWords(b, v))).join(', ')} · upkeep ${Object.entries(upkeepOf(m, k)).map(([g, n]) => `${fmt(n)} ${LABEL[g] || g}`).join(', ')} a month${(A.opposes || []).length ? ` · offends ${A.opposes.map(o => esc(ASCENSIONS[o].label)).join(', ')}` : ''}${A.exclusive ? ' · stands alone' : ''}</p>
      <button class="btn" ${act('ascend', { ascension: k })} ${why ? 'disabled' : ''}>${why ? esc(why) : `Proclaim it · ${cost.unity} Unity, ${cost.authority} Authority`}</button></div>`;
  }
  if (unwalked.length) h += `<p class="small muted">Other roads, not yet begun: ${unwalked.map(r => esc(ASCENSIONS[r.k].label)).join(', ')}.</p>`;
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
  h += governmentBlock(state, m);
  h += postsBlock(state, m) + institutionsBlock(state, m) + masteryBlock(state, m);
  h += ascensionBlock(m);

  h += `<h3>Administration</h3><dl class="kv"><dt>Frontier load</dt><dd>${adminLoad(state, m)} / ${adminCapacity(m)}</dd><dt>Charter desks</dt><dd>${m.charters.length} busy / ${charterSlots(m)}</dd><dt>Next charter cost</dt><dd>${charterCost(state, m)} Authority</dd></dl>
  <p class="small muted">Above capacity, charters cost more. Each extra desk costs ${2} gold a month.</p>
  <div class="row"><button class="btn" ${act('office', { delta: 1 })}>Open a desk</button><button class="btn" ${act('office', { delta: -1 })} ${m.offices <= 1 ? 'disabled' : ''}>Close a desk</button></div>`;
  for (const ch of m.charters) h += `<p class="small">Charter: <b>${esc(state.provinces[ch.prov].name)}</b>, ${ch.daysLeft} days left</p>${bar(1 - ch.daysLeft / ch.total)}`;

  const away = state.operations.filter(o => o.civ === m.id && o.type === 'clear');
  const training = state.operations.filter(o => o.civ === m.id && o.type === 'recruit');
  h += `<h3>Army</h3><dl class="kv"><dt>Troops at home</dt><dd>${m.troops.toLocaleString('en')}</dd><dt>On campaign</dt><dd>${m.troopsAway.toLocaleString('en')}</dd><dt>Readiness</dt><dd>${Math.round(m.readiness * 100)}%</dd><dt>In training</dt><dd>${training.reduce((s, o) => s + o.people, 0)}</dd></dl>
  <p class="small muted">Soldiers eat like everyone else, cost ${0.03} gold a month each and wear out 1 equipment per 100 a month. Readiness follows equipment supply.</p>`;
  const whyR = whyNotRecruit(state, m);
  h += `<div class="row"><button class="btn" ${act('recruit')} ${whyR ? 'disabled' : ''}>Recruit ${MILITARY.recruitBatch}</button><button class="btn" ${act('disband', { n: 250 })} ${m.troops < 250 ? 'disabled' : ''}>Disband 250</button><span class="small muted">${costLine(recruitCost(m))} · ${Math.round(recruitDays(m) / 30 * 10) / 10} months</span></div>${whyR ? `<div class="why">${esc(whyR)}</div>` : ''}`;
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
  h += treasuryBlock(m);
  h += `<h3>Game</h3><div class="row"><button class="btn" ${act('save')}>Save</button><button class="btn" ${act('export')}>Export file</button><button class="btn" ${act('import')}>Load file</button><button class="btn" ${act('newgame')}>Title screen</button></div>
    <p class="small muted">Seed ${state.seed}. Autosaves every new year in this browser.</p>`;
  return h;
}

function treasuryBlock(m) {
  const relics = state.items.filter(i => i.holder === m.id);
  const finds = (state.finds || []).filter(f => f.holder === m.id).sort((a, b) => b.value - a.value);
  if (!relics.length && !finds.length) return '<h3>Treasury</h3><p class="small muted">Empty. Companies bring treasure home from the ruins they explore.</p>';
  let h = '<h3>Treasury</h3><div class="loot">';
  for (const i of relics) {
    const k = relicOwner(state, i), why = k ? whyNotBuyRelic(state, m, i) : null;
    h += `<div class="item item--relic"><b>${esc(i.name)}</b> <span class="chip">Relic</span><p class="small">${esc(i.desc)}</p>`
      + (k ? `<p class="small">Owned by <b>${esc(k.name)}</b>, who found it. The crown has the first right to buy; until then your scholars study it under licence, at a quarter more.</p><button class="btn" ${why ? 'disabled' : act('buyRelic', { item: i.id })}>Buy for ${relicPrice(i)} gold</button>${why ? `<div class="why">${esc(why)}</div>` : ''}`
        : `<p class="small muted">Relic ${i.where ? esc(i.where) : `from ${esc(state.provinces[i.origin].name)}`}, the crown's. Its knowledge stays open to you while you hold it.</p>`) + (i.lesson && TECHS[i.lesson] ? `<p class="small">Teaches: <b>${esc(TECHS[i.lesson].label)}</b> (${esc(TECHS[i.lesson].field)}).</p>` : '') + '</div>';
  }
  for (const f of finds) {
    const k = findOwner(state, f), crown = k ? Math.round(f.value * MORTAL.crownShare) : f.value;
    h += `<div class="item"><b>${esc(f.name)}</b> <span class="small muted">${worthOf(f.value)}</span><p class="small">${esc(f.desc)} ${f.where ? 'Found ' + esc(f.where) : 'From ' + esc(state.provinces[f.origin].name)}.${k ? ` Found by ${esc(k.name)}; they sell it within the year if you do not.` : ''}</p><button class="btn" ${act('sellFind', { id: f.id })}>Sell for ${f.value} gold${k ? ` (${crown} to the crown, ${f.value - crown} to the company)` : ''}</button></div>`;
  }
  return h + '</div>';
}

// UX-02: the Economy window keeps money and goods; needs, households and movement of people are
// read in the Population window (the same blocks, one place each)
const POP_SECTIONS = ['Needs met last month', 'Households', 'Movement of people'];
function splitSections(html) {
  const parts = html.split(/(?=<h3>)/);
  return parts.map(x => ({ title: (x.match(/^<h3>([^<]*)<\/h3>/) || [])[1] || null, html: x }));
}
function economyPanel() { return splitSections(economyAll()).filter(x => !POP_SECTIONS.includes(x.title)).map(x => x.html).join(''); }
// UX-02: the council reads the realm and says what it would do, ranked; each card opens the place to act
let adviceMemo = null;
const adviceNow = () => { const m = me(), k = [state.day, m.arrears || 0, Math.round(m.stock.gold), m.charters.length, JSON.stringify(m.delegate || {})].join(':'); if (adviceMemo?.k !== k || adviceMemo.s !== state) adviceMemo = { k, s: state, a: councilAdvice(state, me()) }; return adviceMemo.a; };
const TAG_TONE = { Urgent: 'bad', Important: 'warn', Recommended: 'good', Optional: '' };
function adviceCard(x) {
  return `<div class="advice advice--${TAG_TONE[x.tag] || 'plain'}"><div class="advice__h"><span class="chip chip--${TAG_TONE[x.tag] || 'plain'}">${x.tag}</span><span class="small muted">${esc(x.kind)}</span></div>`
    + `<b>${esc(x.title)}</b><p class="small">${linkTerms(esc(x.text))}</p><button class="btn" ${act(x.act.a, x.act.arg)}>${x.prov != null ? 'Go there' : 'Open'} →</button></div>`;
}
function councilPanel() {
  const m = me(), A = adviceNow(), dl = m.delegate || {};
  let h = `<h2>Council advice</h2><p class="small muted">Your councillors read the realm as it stands: granaries, water, work, deposits, threats, the treasury and the scholars. Advice disappears once its cause is gone. Nothing here acts by itself.</p>`;
  if (!A.length) h += '<p class="muted">The council has nothing pressing to report.</p>';
  else h += `<div class="advice-list">${A.map(adviceCard).join('')}</div>`;
  const auto = Object.keys(DOMAINS).filter(d => dl[d]);
  h += `<p class="small muted">${auto.length ? `Delegated to the council: ${auto.map(d => DOMAINS[d].label.toLowerCase()).join(', ')}.` : 'You manage every domain yourself.'} <button class="linkbtn" ${act('screen', { id: 'admin' })}>Administration →</button></p>`;
  return h;
}
function adminPanel() {
  const m = me(), dl = m.delegate || {};
  let h = `<h2>Administration</h2><p class="small muted">Choose which domains the council runs for you. An automated domain is handled each month by the same reasoning the other realms use; a manual one waits for your orders. Mix them as you like: run the wars and leave the granaries to the stewards.</p>`;
  h += '<table class="ledger admin"><tr><th>Domain</th><th>What the council would do</th><th>Mode</th></tr>';
  for (const [d, x] of Object.entries(DOMAINS)) h += `<tr><td><b>${esc(x.label)}</b></td><td class="small">${esc(x.desc)}</td><td><button class="btn ${dl[d] ? 'solid' : ''}" ${act('delegate', { domain: d, on: !dl[d] })}>${dl[d] ? 'Auto' : 'Manual'}</button></td></tr>`;
  h += '</table>';
  h += `<p class="small"><button class="linkbtn" ${act('delegateAll', { on: true })}>Automate all</button> · <button class="linkbtn" ${act('delegateAll', { on: false })}>All manual</button></p>`;
  h += mandateBlock(m);
  const log = (m.aiLog || []).slice(-12).reverse();
  if (log.length) h += `<h3>What the council did</h3><ul class="small chron">${log.map(e => `<li><span class="muted">${formatDate(e.day)}</span> ${esc(e.text)}</li>`).join('')}</ul>`;
  return h;
}
// Review: the council's mandate. Delegation carries the ruler's intentions: a priority for public
// works, how much of the month's income the council may spend, the gold it must leave alone, and
// whether great works wait for the ruler's seal.
function mandateBlock(m) {
  const md = { ...MANDATE.defaults, ...(m.mandate || {}) };
  const inc = mandateIncome(m);
  const pill = (on, a, arg, label, tip = '') => `<button class="btn ${on ? 'solid' : ''}" ${act(a, arg)}${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(label)}</button>`;
  let h = `<h3>The council's mandate</h3><p class="small muted">How the council governs what you delegate. It applies to public construction, settlement, trade and relief.</p>`;
  h += `<p class="small"><b>Priority for public works</b></p><div class="row wrap">${MANDATE.focusOrder.map(k => pill(md.focus === k, 'mandate', { focus: k }, MANDATE.focus[k].label, MANDATE.focus[k].desc)).join('')}</div>`;
  h += `<p class="small"><b>Most it may spend in a month</b> <span class="muted">(income last month ${fmt(Math.round(inc))} gold)</span></p><div class="row wrap">${MANDATE.budgets.map(b => pill(md.budget === b, 'mandate', { budget: b }, b == null ? 'No limit' : `${Math.round(b * 100)}%`, b == null ? '' : `About ${fmt(Math.round(b * inc))} gold at last month's income`)).join('')}</div>`;
  h += `<p class="small"><b>Treasury reserve it never touches</b></p><div class="row wrap">${MANDATE.reserves.map(r => pill(md.reserve === r, 'mandate', { reserve: r }, `${fmt(r)} gold`)).join('')}</div>`;
  h += `<p class="small"><label><input type="checkbox" ${md.approve ? 'checked' : ''} ${act('mandate', { approve: !md.approve })}> Great works (${MANDATE.major} gold or more, and promoting a town) wait for my approval</label></p>`;
  const focus = MANDATE.focus[md.focus];
  h += `<p class="small mandate-sum"><b>Mandate:</b> ${esc(focus.desc)} ${md.budget == null ? 'Spend as needed' : `Spend at most ${Math.round(md.budget * 100)}% of the month's income`}, keeping ${fmt(md.reserve)} gold in the treasury.${md.approve ? ' Ask before any great work.' : ''}</p>`;
  const props = m.proposals || [];
  if (md.approve) {
    h += `<h3>Awaiting your seal</h3>`;
    h += props.length ? `<ul class="small proposals">${props.map(x => `<li>${esc(x.text)} <span class="muted">${fmt(x.gold)} gold · proposed ${formatDate(x.day)}, stands ${Math.max(0, MANDATE.expires - (state.day - x.day))} more days</span> <button class="btn solid" ${act('proposal', { id: x.id, accept: true })}>Approve</button> <button class="btn" ${act('proposal', { id: x.id, accept: false })}>Refuse</button></li>`).join('')}</ul>`
      : '<p class="small muted">Nothing waits for you. The council proposes great works here when public construction is on Auto.</p>';
  }
  return h;
}
function populationPanel() {
  const m = me(), towns = settledProvinces(state, m);
  const total = towns.reduce((a, p) => a + p.pop.civilians, 0);
  let h = `<h2>Population</h2><p class="small muted">${fmt(total)} people in ${towns.length} settlement${towns.length === 1 ? '' : 's'}. Click a town to select it.</p>`;
  h += `<table class="ledger poptable"><tr><th>Town</th><th>People</th><th>Housing</th><th>Workers</th><th>Food</th><th>Water</th><th>Stability</th><th>Happiness</th></tr>`;
  for (const p of towns.slice().sort((a, b) => b.pop.civilians - a.pop.civilians)) {
    const idle = idleWorkers(p), short = shortage(m, p.id), wr = waterReport(state, m, p), cap = housingCap(p);
    h += `<tr class="rowlink" ${act('goto', { prov: p.id })}><td>${esc(p.name)}${p.id === m.capital ? ' ♜' : ''}</td><td>${fmt(p.pop.civilians)}</td><td class="${p.pop.civilians > cap ? 'down' : ''}">${fmt(cap)}</td>`
      + `<td class="${idle < 0 ? 'down' : ''}" data-tip="${idle < 0 ? `Short of ${fmt(-idle)} workers: not every building is staffed` : `${fmt(idle)} without work in a building (they live from their own plots)`}">${idle < 0 ? '−' + fmt(-idle) : fmt(idle) + ' idle'}</td>`
      + `<td class="${short ? 'down' : 'up'}">${short ? 'Short' : 'Fed'}</td><td class="${wr?.short ? 'down' : ''}" data-tip="${esc(wr?.short ? wr.causes.concat(wr.actions).join(' ') : 'Households have the water they need')}">${p.water?.fH != null ? Math.round(p.water.fH * 100) + '%' : '—'}</td>`
      + `<td class="${p.stability < 40 ? 'down' : ''}" data-tip="${esc(stabilityTip(p))}">${Math.round(p.stability)}</td><td data-tip="${esc(happinessTip(p))}">${Math.round(p.happiness ?? 50)}</td></tr>`;
  }
  h += '</table>';
  h += splitSections(economyAll()).filter(x => POP_SECTIONS.includes(x.title)).map(x => x.html).join('');
  return h;
}
function economyAll() {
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
  // NOD-01: the households' money, what they built, and the crown's claims on it
  const mn = m.money;
  if (mn) {
    const sv = savingsOf(state, m), lv = whyNotLevy(state, m), pb = m.privateBuilding || 'allowed';
    h += `<h3>Households</h3><dl class="kv"><dt>Savings in your towns</dt><dd>${fmt(sv)}</dd><dt>Earned last month</dt><dd>+${fmt(mn.earned)}</dd><dt>Taxes paid</dt><dd>${fmt(mn.taxPaid)} of ${fmt(mn.taxDue)} due</dd><dt>Dues to institutions</dt><dd>${fmt(mn.dues || 0)}</dd><dt>Upkeep of their buildings</dt><dd>${fmt(mn.upkeep)}${mn.upkeepState ? ` (the crown paid ${fmt(mn.upkeepState)} they could not)` : ''}</dd><dt>Invested</dt><dd>${fmt(mn.invested)}${mn.sold ? ` (${fmt(mn.sold)} to the treasury for materials)` : ''}</dd><dt>Spent on comfort</dt><dd>${fmt(mn.comfort || 0)}${mn.goods ? ` (${fmt(mn.goods)} on goods from your stores)` : ''}</dd>${mn.bought || mn.owed ? `<dt>Bought from townsfolk</dt><dd>${fmt(mn.bought)} gold for what their buildings made${mn.owed > 0.5 ? ` (${fmt(mn.owed)} the treasury could not pay)` : ''}</dd>` : ''}${Object.keys(mn.guild || {}).length ? `<dt>Guild wages</dt><dd>${esc(Object.entries(mn.guild).map(([k, v]) => `${INSTITUTIONS[k].short} ${fmt(v)}`).join(', '))}</dd>` : ''}${mn.poor.length ? `<dt>Too poor to pay</dt><dd>${mn.poor.map(id => esc(state.provinces[id].name)).join(', ')}</dd>` : ''}</dl>`;
    h += `<label class="small row">Private building: <select data-act="privateBuilding" aria-label="Private building">${Object.entries(PRIVATE).map(([k, v]) => `<option value="${k}" ${k === pb ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label><p class="small muted">${esc(PRIVATE[pb].desc)}</p>`;
    h += `<p><button class="btn" ${act('levy')} ${lv ? 'disabled' : ''} title="${esc(lv || `Take a quarter of every town's savings (about ${fmt(sv * LEVY.share)} gold). ${LEVY.happiness} happiness everywhere for ${LEVY.months} months, −${LEVY.legitimacy} legitimacy. Once a year at most.`)}">Levy on savings</button> <span class="small muted">${esc(lv || `about ${fmt(sv * LEVY.share)} gold, at a price in goodwill`)}</span></p>`;
  }
  h += creditBlock(m);
  // NOD-01: who may move, and how many are on the road
  const mg = m.migration, mob = m.mobility || 'free';
  h += `<h3>Movement of people</h3><label class="small row">Policy: <select data-act="mobility" aria-label="Movement policy">${Object.entries(MOBILITY).map(([k, v]) => `<option value="${k}" ${k === mob ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label><p class="small muted">${esc(MOBILITY[mob].desc)}</p>`;
  const adm = m.admission || 'capacity';
  h += `<label class="small row">Newcomers from other realms: <select data-act="admission" aria-label="Admission policy">${Object.entries(ADMISSION).map(([k, v]) => `<option value="${k}" ${k === adm ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label><p class="small muted">${esc(ADMISSION[adm].desc)}</p>`;
  const im = m.immigration && m.immigration.day > state.day - 31 ? m.immigration : null;
  if (mg && (mg.emigrated || mg.fledAbroad || im)) h += `<dl class="kv">${mg.emigrated ? `<dt>Emigrated last month</dt><dd>${fmt(mg.emigrated)}</dd>` : ''}${mg.fledAbroad ? `<dt>Fled abroad</dt><dd>${fmt(mg.fledAbroad)}</dd>` : ''}${im ? `<dt>Settled from abroad</dt><dd>${fmt(im.n + im.refugees)}${im.refugees ? ` (${fmt(im.refugees)} refugees)` : ''}: ${esc(Object.entries(im.from).map(([c, n]) => `${state.civs[c].short} ${fmt(n)}`).join(', '))}</dd>` : ''}</dl>`;
  if (mg) h += `<dl class="kv"><dt>Moved last month</dt><dd>${fmt(mg.moved)}</dd><dt>Fled last month</dt><dd>${fmt(mg.fled)}</dd><dt>Arrived last month</dt><dd>${fmt(mg.arrived)}</dd><dt>On the road now</dt><dd>${fmt(onTheRoad(state, m.id))} (fed from the capital)</dd>${mg.paid ? `<dt>Carts and land grants</dt><dd>−${fmt(mg.paid)} gold</dd>` : ''}</dl>`;
  h += marketBlock();
  return h;
}

const PRICE_WHY = { scarce: 'scarce', plentiful: 'plentiful', unmet: 'need not met', unused: 'little used', steady: 'steady' };
function priceArrow(m, g) {
  const v = m.prices?.[g];
  if (!v || Math.abs(v.idx - 1) < 0.05) return '';
  return ` <span class="${v.idx > 1 ? 'down' : 'up'}">${v.idx > 1 ? '▲' : '▼'}${v.idx.toFixed(2)}</span>`;
}
function priceTip(m, g) {
  const v = m.prices?.[g];
  if (!v) return 'Reference price';
  return `Price ×${v.idx} of the reference (${PRICE_WHY[v.why] || v.why}${v.cover != null ? `: ${v.cover} months in store at last month's use` : ''}); heading for ×${v.target}`;
}
// NOD-01: credit from the realm's own townsfolk and institutions
function creditBlock(m) {
  const st = standingOf(m), rate = rateOf(m), debt = debtOf(m), room = borrowRoom(state, m), C = m.credit || {};
  const stWord = st >= 80 ? 'excellent' : st >= 60 ? 'good' : st >= 40 ? 'doubtful' : st >= CREDIT.minStanding ? 'poor' : 'ruined';
  let h = `<h3>Credit</h3><p class="small muted">The crown borrows from its townsfolk's savings and its institutions' treasuries, never more than half of what they could spare, and at most ${CREDIT.capMonths} months of taxes in all. Interest is paid first each month, out of the taxes; the principal falls due after ${CREDIT.term} months. ${CREDIT.miss} months without interest is a default: the lenders lose everything.</p>`;
  h += `<dl class="kv"><dt>Standing with lenders</dt><dd>${Math.round(st)} (${stWord})${C.defaults ? ` · ${C.defaults} default${C.defaults > 1 ? 's' : ''}` : ''}</dd><dt>Rate offered</dt><dd>${(rate * 100).toFixed(2)}% a month${(m.pillars || []).includes('banks') ? ' (banking houses)' : ''}</dd><dt>Owed</dt><dd>${fmt(debt)} of at most ${fmt(debtCap(m))}${C.interest ? ` · interest last month ${C.interest.toFixed(1)}` : ''}${C.missed ? ` · <b class="down">${C.missed} payment${C.missed > 1 ? 's' : ''} missed</b>` : ''}</dd><dt>Could borrow now</dt><dd>${fmt(room)}</dd></dl>`;
  const sizes = [...new Set([100, 250, room].filter(a => a >= CREDIT.minLoan && a <= room).map(a => Math.floor(a)))];
  if (sizes.length) h += `<p>${sizes.map(a => { const w = whyNotBorrow(state, m, a); return `<button class="btn" ${act('borrow', { amount: a })} ${w ? 'disabled' : ''} title="${esc(w || `Borrow ${a} gold at ${(rate * 100).toFixed(2)}% a month: ${(a * rate).toFixed(1)} gold interest a month`)}">Borrow ${fmt(a)}</button>`; }).join(' ')}</p>`;
  else h += `<p class="small muted">${esc(whyNotBorrow(state, m, CREDIT.minLoan) || 'Nothing to borrow now.')}</p>`;
  for (const l of (m.loans || []).slice().sort((a, b) => a.id - b.id)) {
    const w = whyNotRepay(state, m, l.id, l.principal);
    h += `<p class="small">${fmt(l.principal)} gold${l.foreign != null ? ` from ${esc(state.civs[l.foreign].short)}` : ''} at ${(l.rate * 100).toFixed(2)}%, due ${formatDate(l.due)}${l.frozen ? ' · <b>frozen by war</b>' : ''}${l.missed ? ` · <b class="down">${l.missed} of ${CREDIT.miss} months unpaid</b>` : ''} <button class="btn" ${act('repay', { id: l.id, amount: l.principal })} ${w ? 'disabled' : ''} title="${esc(w || 'Repay in full: the money goes back to those who lent it')}">Repay</button></p>`;
  }
  // abroad: who would lend, and what others owe us
  const met = state.civs.filter(c => c !== m && !c.fallen && state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0));
  if (met.length) {
    h += `<p class="small muted">Abroad, a court at peace with you that thinks well of you lends from its treasury (beyond ${ABROAD.reserve} gold) and its townsfolk's savings, at ${(ABROAD.premium * 100).toFixed(1)}% a month more (${(foreignRate(m) * 100).toFixed(2)}% now). War freezes such a debt; a default is remembered for ${ABROAD.memory / 360} years.</p>`;
    for (const c of met) {
      const amt = Math.floor(Math.min(canLend(state, c), debtCap(m) - debtOf(m)));
      const ans = amt >= CREDIT.minLoan ? (c.ai ? lenderAnswer(state, c, m, amt) : { ok: true }) : { ok: false, why: `${c.short} could lend only ${Math.max(0, canLend(state, c))} gold, or you are at your limit` };
      h += `<p class="small">${esc(c.short)}: could lend ${fmt(Math.max(0, canLend(state, c)))} <button class="btn" ${act('borrowAbroad', { from: c.id, amount: amt })} ${ans.ok ? '' : 'disabled'} title="${esc(ans.ok ? `Ask ${c.short} for ${amt} gold at ${(foreignRate(m) * 100).toFixed(2)}% a month` : ans.why)}">Borrow ${amt >= CREDIT.minLoan ? fmt(amt) : ''}</button>${ans.ok ? '' : ` <span class="muted">${esc(ans.why)}</span>`}</p>`;
    }
  }
  const claims = claimsOf(state, m);
  if (claims.length) h += `<h4>Owed to us</h4>` + claims.map(({ civ, loan }) => `<p class="small">${esc(civ.short)} owes ${fmt(loan.principal)} gold at ${(loan.rate * 100).toFixed(2)}%, due ${formatDate(loan.due)}${loan.frozen ? ' · frozen by war' : ''}${loan.missed ? ` · <b class="down">${loan.missed} months unpaid</b>` : ''}</p>`).join('');
  return h;
}
function marketBlock() {
  const m = me();
  const t = tinAccess(state, m);
  const tin = `<p class="small muted">Metal: bronze from copper and tin, iron from iron ore with Ironworking. Tin: ${t === 'own' ? 'from your own deposit' : t === 'trade' ? 'through a trade contract with a realm that holds tin' : `none of your own, so merchants sell it for ${METAL.tinImportGold} gold a month per bronze mine`}.</p>`;
  let h = `<h3>Merchants</h3><p class="small muted">Foreign merchants buy and sell around your realm's own prices, with limited volume each month. A price follows how many months your stores would last at last month's use (${PRICES.norm} is normal): scarce goods and needs you could not meet cost more, gluts less, within ×${PRICES.min}–×${PRICES.max} of the reference and at most ${Math.round(PRICES.step * 100)}% a month. Trade contracts keep the reference price.</p>${tin}<div class="mkt">`;
  for (const g of GOODS) {
    const lot = g === 'food' ? 5000 : 20;
    const room = marketRoom(m, g);
    const bp = marketPrice(m, g, 'buy') * lot, sp = marketPrice(m, g, 'sell') * lot;
    h += `<span>${LABEL[g]} <span class="muted small">(${room.toLocaleString('en')} left)</span></span>
      <button class="btn" ${act('trade', { good: g, qty: lot })} ${whyNotTrade(state, m, g, lot) ? 'disabled' : ''} title="Buy ${lot} for ${bp.toFixed(1)} gold">Buy ${fmt(lot)}</button>
      <button class="btn" ${act('trade', { good: g, qty: -lot })} ${whyNotTrade(state, m, g, -lot) ? 'disabled' : ''} title="Sell ${lot} for ${sp.toFixed(1)} gold">Sell ${fmt(lot)}</button>
      <span class="num small muted" title="${esc(priceTip(m, g))}">${bp.toFixed(0)}/${sp.toFixed(0)}g${priceArrow(m, g)}</span>`;
  }
  return h + '</div>';
}

function knowledgePanel() {
  const m = me();
  let h = '<h2>Council of Knowledge</h2><p class="small muted">Four fields, four ways of understanding the world: Society, Natural Philosophy, Engineering and the Supernatural. One project and one offer each (two with Open Inquiry). The offer is drawn when a project completes; what your realm does (wars, coasts, mines, ruins, temples, forests, trade, libraries) makes related study more likely to be offered. Set the offer aside to draw another, or pursue any technique you could learn deliberately, at half again the cost. The strongest techniques draw on knowledge from other fields. Age I has no reliable magic: the Supernatural means folklore and documented anomalies.</p>';
  h += scholarBlock(m);
  h += milestoneSummary(state, m) + wishBlock(state, m) + hybridBlock(state, m); // ASP-5, ASP-11
  h += enginesBlock(state, m); // IND-01: the old world's machines
  for (const f of FIELDS) {
    const r = m.research[f];
    const rate = m.lastGains?.[f] ?? 6;
    h += `<div class="field"><div class="field__h"><span>${LABEL[f]} <span class="small muted">· ${esc(FIELD_INFO[f].motto)}</span></span><span class="num">${(+rate).toFixed(1)}/mo</span></div>`;
    const discs = (m.discoveries || []).filter(d => TECHS[d.tech].field === f);
    if (r.active) {
      const t = TECHS[r.active];
      const cost = r.cost || techCost(r.active);
      h += `<p class="small"><b>${esc(t.label)}</b>${milestoneBadge(r.active)}${t.discovered ? ' <span class="chip">discovered</span>' : ''}: ${Math.floor(r.progress)} / ${cost} work · about ${Math.ceil((cost - r.progress) / Math.max(1, rate))} months</p>${bar(r.progress / cost)}<p class="small muted">${esc(t.effect)}</p>${opensLine(r.active)}`;
      for (const d of discs) h += `<p class="small">Waiting: <b>${TECHS[d.tech].label}</b> (${d.route === 'diffusion' ? 'foreign route' : 'discovered'}) can start when this field is free.</p>`;
    } else if (discs.length) {
      h += discs.map(d => {
        const ok = discoveryAvailable(state, m, d);
        const pre = discoveryPrereq(m, d);
        return `<button class="opt offer disc" ${act('researchDiscovery', { tech: d.tech })} ${ok && !pre ? '' : 'disabled'}><b>${esc(TECHS[d.tech].label)}<span class="badge">${d.route === 'hybrid' ? 'Where two arts meet' : d.route === 'diffusion' ? 'Foreign route · ' + esc(state.civs[d.foreign].short) : d.foreign != null ? 'From ' + esc(state.civs[d.foreign].short) : 'Discovered'}</span></b><span>${Math.round(discoveryCost(d) * licenceFactor(state, m, d))} work${licenceFactor(state, m, d) > 1 ? ' (under licence: the relic is still its finders\')' : ''}${d.costMult > 1 ? ' (from notes: ×' + d.costMult + ')' : d.route === 'diffusion' ? ` (×${d.costMult}: known holders in contact)` : ''} · ~${Math.ceil(discoveryCost(d) * licenceFactor(state, m, d) / Math.max(1, rate))} months</span><span style="font-family:var(--lore);font-size:12.5px">${esc(TECHS[d.tech].effect)}${ok ? '' : ' — suspended: the relic it depends on is not in your custody.'}${pre ? ` — ${esc(pre)}.` : ''}</span></button>`;
      }).join('') + r.offers.map(id => techOffer(f, id, rate)).join('');
    } else if (r.offers.length) {
      h += r.offers.map(id => techOffer(f, id, rate)).join('');
    } else h += `<p class="small">This field has exhausted ordinary study. Its scholars now run <b>targeted investigations</b>: old records and travellers' tales, each traced to something hidden in land you know.</p>${bar((r.investigation || 0) / INVESTIGATION.cost)}<p class="small muted">${Math.floor(r.investigation || 0)} / ${INVESTIGATION.cost} work · about ${Math.ceil((INVESTIGATION.cost - (r.investigation || 0)) / Math.max(1, rate))} months to the next lead</p>${(() => { const mv = masteryView(m, f); return mv ? `<p class="small"><b>${esc(mv.label)}</b> ${mv.n} of ${mv.max} (each level ${esc(mv.each)})${mv.n < mv.max ? `: ${Math.floor(mv.work)} / ${mv.cost} work to the next` : ''}. The same work deepens it.</p>` : ''; })()}`; // LATE-01
    if (!r.active && r.offers.length) h += `<div class="row small shelve">Set aside and draw another: ${r.offers.map(id => `<button class="btn" ${act('shelve', { field: f, tech: id })} title="Not offered again; it can still be pursued deliberately">${esc(TECHS[id].label)}</button>`).join('')}</div>`;
    if ((r.shelved || []).length) h += `<p class="small muted">Set aside: ${r.shelved.filter(id => !m.known[id]).map(id => esc(TECHS[id].label)).join(', ')}.</p>`;
    if (!r.active) {
      const dir = directable(state, m, f);
      if (dir.length) h += `<label class="small row direct">Pursue deliberately (×${directMult(m)} cost): <select data-act="direct" data-field="${f}"><option value="">choose…</option>${dir.map(id => `<option value="${id}">${esc(TECHS[id].label)} · ${directCost(m, id)} work</option>`).join('')}</select></label>`;
    }
    if (r.active && r.directed) h += '<p class="small muted">Pursued deliberately, at half again the cost.</p>';
    const coming = diffusionView(state, m, f).slice(0, 3);
    if (coming.length) h += `<p class="small muted">Reaching you from abroad: ${coming.map(c => `${esc(TECHS[c.id].label)} ${Math.floor(c.pts)}/${DIFFUSION.threshold} (${c.from.map(x => esc(state.civs[x].short)).join(', ')})`).join(' · ')}</p>`;
    const known = Object.keys(m.known).filter(id => TECHS[id].field === f);
    if (known.length) h += `<p class="small muted">Known: ${known.map(id => esc(TECHS[id].label)).join(', ')}</p>`;
    h += aheadBlock(state, m, f); // ASP-5: future browsing and the wish list
    h += '</div>';
  }
  {
    const bv = branchView(state, m), found = bv.filter(b => b.found), hidden = bv.filter(b => !b.found);
    h += `<h3>Branches of knowledge</h3><p class="small muted">Some knowledge is hidden until your realm finds it: in a barrow, a grove, a ruin, a priesthood, a crystal vein. Finding a branch opens its first technique; studying it is a choice, never a duty. Each other branch your scholars study makes a branch technique ${Math.round(BREADTH * 100)}% dearer.</p>`;
    h += found.map(b => `<p class="small"><b>${esc(b.label)}</b> · ${b.known.length}/${b.techs.length} known${b.known.length ? `: ${b.known.map(id => esc(TECHS[id].label)).join(', ')}` : ''}</p>`).join('');
    if (hidden.length) h += `<p class="small muted">${hidden.length === bv.length ? 'No branch found yet.' : `${hidden.length} more unknown.`} Rumours: ${hidden.map(b => esc(b.hint)).join(' ')}</p>`;
  }
  {
    const why = whyNotSecrecy(state, m, !m.secrecy);
    h += `<h3>Knowledge abroad</h3><p class="small muted">Realms you border, trade with or are allied to learn what you know, and you learn from them (5, 10 and 15 points a year; a town taken in war gives its archives, 20 at once). At ${DIFFUSION.threshold} points a foreign-route opportunity appears, 10% cheaper for each holder you are in contact with (at most 40%).</p>
      <div class="row"><button class="btn" ${act('secrecy', { on: !m.secrecy })} ${why ? 'disabled' : ''}>${m.secrecy ? 'Lift guild secrecy' : 'Keep guild secrets'}</button><span class="small muted">${m.secrecy ? 'Active: ' : ''}${DIFFUSION.secrecy.gold} gold a month; half as much leaks abroad${(m.stats.diffused || 0) ? ` · ${m.stats.diffused} techniques reached you from abroad` : ''}</span></div>`;
  }
  h += `<h3>Traditions</h3><p class="small muted">Spend Unity (${Math.floor(m.unity)}) on lasting institutional habits: at most six. A tradition is the habit of something your realm already does, so each needs practice first: battles for Martial, a library for Scholarship, temples for Devotion.</p>`;
  for (const [fam, def] of Object.entries(TRADITIONS)) {
    const t = m.traditions[fam];
    const next = !t ? 'adopt' : def.nodes.findIndex(n => !t.nodes.includes(n.id));
    const gap = next === -1 ? null : practiceGap(state, m, fam, next);
    h += `<div class="field"><div class="field__h"><span>${def.label}</span><span class="num">${t ? t.nodes.length + 1 : 0}/4</span></div>${gap ? `<p class="small muted">Not yet practised: ${esc(gap)}.</p>` : ''}<div class="trad">`;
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

// National research allocation (v1.8): one body of scholars; the court picks two focus fields.
function scholarBlock(m) {
  const S = scholarSplit(m), n = m.scholarsN ?? SCHOLARS.base, focus = S.focus || [];
  const moving = FIELDS.some(f => Math.abs(S.want[f] - S.now[f]) > 0.05);
  let h = `<div class="field scholars"><div class="field__h"><span>Scholars</span><span class="num">${fmt(n)}</span></div><p class="small muted">Pick two focus fields: they take ${SCHOLARS.focusShare}% of the scholars each, the other two keep ${SCHOLARS.restShare}%. Without a focus the scholars are spread evenly. A fourth field does not add research, it divides it, and moved scholars retrain ${SCHOLARS.retrain} points a month.</p><div class="focus-row">`;
  for (const f of FIELDS) {
    const on = focus.includes(f);
    h += `<button class="btn focus${on ? ' on' : ''}" ${act('focus', { field: f })} title="${on ? 'Take the focus off' : focus.length >= SCHOLARS.focus ? `Focus here instead of ${LABEL[focus[0]]}` : 'Focus the scholars here'}">${on ? '★ ' : ''}${LABEL[f]}<small>${Math.round(S.now[f])}%${Math.abs(S.want[f] - S.now[f]) > 0.05 ? ` → ${Math.round(S.want[f])}%` : ''} · ${(n * S.now[f] / 100).toFixed(1)}</small></button>`;
  }
  h += `</div>${moving ? '<p class="small muted">Scholars are retraining.</p>' : focus.length < SCHOLARS.focus ? `<p class="small muted">${focus.length ? 'Pick one more field to focus.' : 'No focus chosen: scholars are spread evenly.'}</p>` : ''}</div>`;
  return h;
}

function techOffer(f, id, rate) {
  const T = TECHS[id], why = offerReason(state, me(), id);
  return `<button class="opt offer" ${act('research', { field: f, tech: id })}><b>${esc(T.label)}${milestoneBadge(id)}${T.branch ? `<span class="badge">${esc(BRANCHES[T.branch].label)}</span>` : T.path ? `<span class="badge">${T.path === 'industrial' ? 'Industrial' : 'Magic'}</span>` : ''}</b><span>${studyCost(me(), id)} work${breadthMult(me(), id) > 1 ? ` (×${breadthMult(me(), id)}: your scholars also study ${branchesStudied(me()).filter(b => b !== T.branch).map(b => BRANCHES[b].label).join(', ')})` : ''} · ~${Math.ceil(studyCost(me(), id) / Math.max(1, rate))} months</span><span style="font-family:var(--lore);font-size:12.5px">${esc(T.effect)}</span>${opensLine(id)}${drawsOnFields(id).length ? `<span class="small muted">Interdisciplinary: draws on ${drawsOnFields(id).map(x => LABEL[x]).join(' and ')}</span>` : ''}${why ? `<span class="small muted">${esc(why)}</span>` : ''}</button>`;
}

const ANNAL_KIND = { foundation: 'Foundation', contact: 'Contact', vocation: 'Vocation', institution: 'Institution', autonomy: 'Defiance', war: 'War', succession: 'Succession', crisis: 'Crisis', age: 'Age', era: 'Era', pillar: 'Mastery', mastery: 'Title', deed: 'Deed', invention: 'Invention', region: 'Region' };
function chroniclePanel() {
  const m = me();
  const entries = state.chronicle.filter(e => e.civ === m.id || e.pub || e.civ === null).slice(-120).reverse();
  // LEG-01: the national chronicle, then the day-by-day log
  const era = currentEra(m);
  const annals = (m.annals || []).slice().reverse();
  let h = `<h2>Chronicle</h2><h3>National chronicle${era ? ` <span class="small muted">· ${esc(entryTitle(era))}</span>` : ''}</h3>
    <p class="small muted">What history will remember of ${esc(m.short)}: first contacts, callings opened, institutions, wars concluded, crises, and the eras that sustained shifts of 25 years produce. Entries are tags for events, titles and memory, not rewards; recent victories and defeats sway legitimacy a little. You may rename any entry.</p>
    <ul class="chron annals">${annals.map(e => `<li><span class="d">Year ${Math.floor(e.day / 365) + 1}</span><span class="annal-kind">${ANNAL_KIND[e.kind] || e.kind}</span><b>${esc(entryTitle(e))}</b>${e.name ? ` <span class="muted small">(${esc(e.title)})</span>` : ''} <button class="linkbtn small rn" ${act('renameEntry', { id: e.id })} title="Rename this entry">rename</button><br><span class="small">${esc(e.text)}</span></li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul>`;
  h += `<h3>Day by day</h3><ul class="chron">${entries.map(e => `<li class="${e.civ === m.id ? '' : 'pub'}"><span class="d">${formatDate(e.day)}</span>${esc(e.text)}</li>`).join('')}</ul>`;
  return h;
}

// INF-01: the links from this province to each neighbour, with what the next level would cost
function roadsBlock(p) {
  const m = me();
  const rows = p.neighbors.filter(n => m.knowledge[n] > 0).map(n => {
    const q = state.provinces[n], l = linkOf(state, p.id, n), lv = l ? l.level : 0;
    const f = edgeFeature(state, p.id, n);
    const name = linkName(state, p.id, n) + (f ? ` · ${featureLabel(f, lv)}` : '');
    let h = `<div class="field"><div class="field__h"><span>→ ${esc(q.name)} <span class="muted small">${esc(name)}</span></span><span class="num" title="travel time · supply · upkeep a year">${Math.round(INFRA.travel[lv] * 100)}% · ×${INFRA.supply[lv]} · ${INFRA.upkeep[lv]}g</span></div>`;
    if (l && l.build) h += `<p class="small">Building level ${l.build.level}${l.build.kind ? ` (${esc(l.build.kind)})` : ''}: ${l.build.daysLeft} days left.</p>${bar(1 - l.build.daysLeft / l.build.total)}`;
    else if (lv < 5 && (p.owner === m.id || q.owner === m.id)) {
      const why = whyNotBuildLink(state, m, p.id, n);
      h += `<div class="row"><button class="btn" ${act('buildLink', { from: p.id, to: n })} ${why ? 'disabled' : ''}>Build level ${lv + 1}</button><span class="small muted">${costLine(linkCost(state, p.id, n, lv + 1))} · ${linkDays(state, p.id, n, lv + 1)} days · ${esc(INFRA.forms[lv + 1])}</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
    }
    if (l && l.lapse && lv > 1) h += `<p class="note bad">Unpaid for ${l.lapse} months: it falls a level after ${INFRA.decayYears} years.</p>`;
    if (!whyNotDamageLink(state, m, p.id, n)) h += `<div class="row"><button class="btn" ${act('damageLink', { from: p.id, to: n })}>Wreck the road</button><span class="small muted">lowers the enemy's link a level</span></div>`;
    return h + '</div>';
  });
  return `<h3>Roads</h3><p class="small muted">Links to each neighbour: travel time, supply and upkeep. Towns need good links to grow (town: level 1, city: 2, metropolis: 3 on two links, great city: 4 on two).</p>${rows.join('') || '<p class="small muted">Survey the neighbouring land to plan roads into it.</p>'}`;
}

function landBlock(p) {
  const m = me();
  const f = envForecast(state, p);
  const kinds = INFLUENCE_ORDER.filter(k => envOf(p, k) > 0 || f[k]);
  if (!kinds.length) return '<h3>Influences</h3><p class="small muted">No lasting Verdant, Deathly or Industrial influence.</p>';
  const hyb = hybridName(p);
  let h = `<h3>Influences</h3>${hyb ? `<p class="small"><b>${esc(hyb)}</b>: two strong influences meet here.</p>` : ''}`;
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
  h += `<p class="small">Hidden knowledge: ${magic.length ? 'branches found: ' + magic.map(k => esc(BRANCHES[k]?.label || INFLUENCES[k]?.label || k)).join(', ') + ' (Knowledge screen)' : 'dormant. No one in your service has seen anything folklore cannot explain.'}</p>`;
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

function oddsClass(p) { return p >= 0.65 ? 'hi' : p >= 0.4 ? 'mid' : 'lo'; }

// ------------------------------------------------------------------ expedition orders (Prototype B)
// The company acts as one group: each approach shows the group's odds, led by whoever is best at it.
function renderDecision() {
  decisionDirty = false;
  const el = $('#decision');
  const e = state ? myDecision() : null;
  const sea = state && !e ? myVoyage() : null; // VOY-01
  if (sea && !decisionHidden) { el.innerHTML = voyageDecisionHtml(state, sea, oddsClass); el.hidden = false; return; }
  if (!e || decisionHidden) { el.hidden = true; return; }
  const site = state.provinces[e.site];
  const view = nodeView(state, e);
  const members = chars(state, e.members);
  const k = e.company != null ? state.companies.find(x => x.id === e.company) : null;
  const hurt = members.filter(c => c.health !== 'healthy');
  let h = `<p class="eyebrow"><span>${esc(k ? k.name : 'Expedition')} · ${esc(site.name)}</span><span>${e.supplies} days of supplies</span></p><h2>${esc(view.title)}</h2>
    <p class="story">${esc(view.text)}</p>
    ${k ? `<p class="small muted">${esc(companyProfile(state, k).line)}${hurt.length ? ` <span class="down">${hurt.map(c => `${esc(c.name.split(' ')[0])} ${healthLabel(c)}`).join(', ')}.</span>` : ''}</p>` : ''}
    <div class="elog">${e.log.slice(-3).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>`;
  if (view.choices) {
    if (view.warning && site.site.sanctum === 'intact') h += `<p class="note">${esc(view.warning)}</p>`;
    for (const c of view.choices) {
      const disabled = site.site.sanctum !== 'intact' && c.id !== 'document';
      h += `<div class="appr ${disabled ? 'off' : ''}"><div><b>${esc(c.label)}</b></div><button class="btn solid" ${act('expChoose', { exp: e.id, option: c.id })} ${disabled ? 'disabled' : ''}>Choose</button><div class="meta">${esc(c.desc)}</div></div>`;
    }
  } else {
    for (const o of view.options) {
      h += `<div class="appr ${o.why ? 'off' : ''}"><div><b>${esc(o.ap.label)}</b><span class="tag">${esc(o.ap.tag)}</span>${o.cap ? `<span class="tag" title="${esc(CAPABILITY[o.cap].desc)}">needs ${esc(CAPABILITY[o.cap].label)}</span>` : ''}${o.warn ? `<div class="small down">${esc(o.warn)}</div>` : ''}</div>
        <div class="odds ${o.ap.attr ? oddsClass(o.chance) : 'hi'}">${o.ap.attr ? Math.round(o.chance * 100) + '%' : '—'}</div>
        <div class="meta">${o.ap.attr ? `${ATTR_LABEL[o.ap.attr]} + ${PROFESSIONS[o.ap.prof].label}${o.ap.altProf ? '/' + PROFESSIONS[o.ap.altProf].label : ''}${o.ap.tag === 'Mechanical' && o.ap.prof !== 'artificer' && o.ap.altProf !== 'artificer' ? '/Artificer' : ''} · DC ${o.dc}` : 'No check'} · ${days(o.ap.days)} · <span class="${o.ap.lethal ? 'lethal' : ''}">${esc(o.risk)}</span>${o.actor ? ` · <span class="who">led by ${esc(o.actor.name.split(' ')[0])}</span>` : ''}${o.why ? ` · <span class="why">${esc(o.why)}</span>` : ''}</div>
        <div class="meta"><button class="btn solid" ${act('expChoose', { exp: e.id, option: o.ap.id })} ${o.why || (o.ap.attr && o.chance === 0) ? 'disabled' : ''}>Attempt</button></div></div>`;
    }
  }
  h += `<div class="row"><button class="btn" ${act('expChoose', { exp: e.id, option: 'withdraw' })}>Withdraw</button><button class="btn" ${act('hideDecision')}>Decide later</button><button class="btn" ${act('goto', { prov: e.site })}>Show on map</button><span class="small muted">While waiting, the company uses a day of supplies each day.</span></div>`;
  el.innerHTML = h;
  el.hidden = false;
}

// ------------------------------------------------------------------ story events (pop-ups)
// The first event in the realm's inbox is shown over the map and pauses the game until answered.
function renderEvent() {
  const el = $('#event');
  const inbox = state && !frontOpen() ? me().inbox || [] : [];
  let ev = inbox[0], view = null;
  while (ev && !(view = eventView(state, ev))) { applyCommand(state, { civ: state.playerCiv, type: 'ackEvent', id: ev.id }); ev = inbox[0]; }
  // then the decisions of your society, unless they wait in the alerts
  const pend = state && !frontOpen() ? me().pending || [] : [];
  if (!ev) {
    const pe = pend.find(x => x.id === decisionOpen) || (settings.pauseEvents ? pend.find(x => x.id !== lookAway) : null);
    if (pe) { ev = pe; view = decisionView(state, pe); }
  }
  if (!ev) {
    if (eventShown) { el.hidden = true; eventShown = null; if (eventResume) setSpeed(eventResume); eventResume = 0; }
    return;
  }
  if (eventShown === ev.id) return;
  if (!eventShown && speedIdx > 0) eventResume = speedIdx;
  eventShown = ev.id;
  setSpeed(0);
  const left = inbox.length + (settings.pauseEvents ? pend.length : 0) - 1;
  el.className = `event event--${ev.kind}${view.great ? ' event--great' : ''}`;
  $('#event-body').innerHTML = `<p class="eyebrow"><span>${esc(view.eyebrow)}</span>${left ? `<span>${left} more waiting</span>` : ''}</p>
    <h2 id="event-title">${esc(view.title)}</h2><div class="story">${view.html}</div>
    ${view.decision
      ? `<div class="event__opts">${view.options.map(o => `<button class="event__opt" ${act('chooseEvent', { id: ev.id, option: o.i })} ${o.why ? 'disabled' : ''}><b>${esc(o.label)}</b><small>${esc(o.effect)}${o.why ? ` · <span class="why">${esc(o.why)}</span>` : ''}</small></button>`).join('')}</div>
        ${view.prov != null ? `<div class="event__btns"><button class="btn" ${act('evLook', { prov: view.prov })}>Show on the map</button></div>` : ''}`
      : `<div class="event__btns">${view.buttons.map(b => `<button class="btn ${b.primary ? 'solid' : ''}" ${act(b.act, b.arg)}>${esc(b.label)}</button>`).join('')}</div>`}`;
  el.hidden = false;
  const img = $('#event-img'), art = $('#event-art');
  if (view.image) {
    img.onerror = () => { img.hidden = true; art.hidden = false; paintEvent(art, view.art.kind, view.art); }; // missing file: the drawn scene
    img.src = view.image; img.hidden = false; art.hidden = true;
  } else { img.hidden = true; img.removeAttribute('src'); art.hidden = false; paintEvent(art, view.art.kind, view.art); }
  (el.querySelector('.event__btns .solid') || el.querySelector('.event__opt:not(:disabled)'))?.focus();
}

function eventAck(arg) {
  cmd({ type: 'ackEvent', id: arg.id });
  const t = arg.then;
  if (t) {
    if (t.sell != null) cmd({ type: 'sellFind', id: t.sell });
    if (t.answer != null) cmd({ type: 'answer', id: t.answer, accept: t.accept });
    if (t.screen) { eventResume = 0; openScreen(t.screen, true); }
    if (t.prov != null) { eventResume = 0; select({ kind: 'prov', id: t.prov }, t.tab || null); map.centerOn(t.prov); }
    if (t.company != null) { eventResume = 0; select({ kind: 'company', id: t.company }); }
  }
  hudDirty = panelDirty = inspDirty = alertsDirty = true;
  renderEvent();
}

// ------------------------------------------------------------------ input
function closeTop() {
  if (!$('#dawn').hidden) { closeDawn(); return true; }
  if (!$('#ending').hidden) { closeEnding('continue'); return true; }
  if (eventShown) return true; // a story event wants an answer
  if (!$('#slots').hidden) { $('#slots').hidden = true; return true; }
  if (!$('#settings').hidden) { $('#settings').hidden = true; return true; }
  if (!$('#gamemenu').hidden) { $('#gamemenu').hidden = true; return true; }
  if (!$('#help').hidden) { $('#help').hidden = true; return true; }
  if (!$('#decision').hidden) { decisionHidden = true; decisionDirty = true; return true; }
  if (screen) { openScreen(null); return true; }
  if (sel && inspOpen && !settings.autoInspect) { inspOpen = false; inspDirty = true; return true; }
  if (sel) { select(null); return true; }
  if (ui.selArmy != null) { ui.selArmy = null; map.selArmy = null; ui.group = []; map.selArmies = null; map.preview = null; pvKey = null; updateHint(); inspDirty = true; return true; }
  if (nui.selFleet != null) { nui.selFleet = null; map.selFleet = null; updateHint(); inspDirty = panelDirty = true; return true; }
  return false;
}

function bindGlobal() {
  $('#dawn-go').addEventListener('click', closeDawn);
  $('#ending').addEventListener('click', (e) => { const b = e.target.closest('[data-ending]'); if (b && state) closeEnding(b.dataset.ending); });
  $('#dock').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-win]'); if (!b || !state) return;
    const W = WINDOWS[b.dataset.win], cur = screen && winOf(screen) === b.dataset.win;
    if (cur) { openScreen(screen); return; } // the open window's button closes it
    openScreen(lastTab[b.dataset.win] && tabOpen(lastTab[b.dataset.win]) ? lastTab[b.dataset.win] : W.tabs.find(t => tabOpen(t)) || W.tabs[0], true);
  });
  { // the minimap: click or drag to look there
    const mc = $('#minimap'); let drag = false;
    mc.addEventListener('pointerdown', (e) => { if (!state) return; drag = true; mc.setPointerCapture(e.pointerId); map.minimapLook(mc, e.clientX, e.clientY); });
    mc.addEventListener('pointermove', (e) => { if (drag) map.minimapLook(mc, e.clientX, e.clientY); });
    mc.addEventListener('pointerup', () => { drag = false; });
    mc.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  $('#screen-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-wtab]'); if (b) { $('#panel').scrollTop = 0; openScreen(b.dataset.wtab, true); } });
  $('#age').addEventListener('click', () => { if (state) openScreen('world'); });
  $('#crest').addEventListener('click', () => { if (state) openScreen('realm'); });
  $('#menu').addEventListener('click', () => { if (state) { setSpeed(0); $('#gamemenu').hidden = false; } });
  $('#speed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && state) setSpeed(+b.dataset.speed); });
  document.querySelector('.modes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && map) setMode(b.dataset.mode); });
  $('#legend').addEventListener('click', (e) => { const eb = e.target.closest('[data-eco]'); if (eb && map) { map.ecoLayer = eb.dataset.eco; setMode('economy'); return; } const b = e.target.closest('[data-layer]'); if (b && map) { map.layer = b.dataset.layer; setMode('network'); } });
  $('#tool-road').addEventListener('click', () => { if (state) setTool(tool ? null : { kind: 'road', from: null }); });
  document.querySelector('.zoom').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !map) return;
    if (b.dataset.zoom === 'fit') map.fit();
    else { const r = map.canvas.getBoundingClientRect(); map.zoomAt(r.left + r.width / 2, r.top + r.height / 2, +b.dataset.zoom); }
  });
  $('#gamemenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu]'); if (!b) return;
    $('#gamemenu').hidden = true;
    const k = b.dataset.menu;
    if (k === 'save') openSlots('save');
    else if (k === 'load') openSlots('load');
    else if (k === 'settings') openSettings();
    else if (k === 'help') $('#help').hidden = false;
    else if (k === 'title') { autosave(); setSpeed(0); showHome(); }
  });
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-close]');
    if (c) {
      const w = c.dataset.close;
      if (w === 'screen') openScreen(null);
      else if (w === 'insp') { if (settings.autoInspect) select(null); else { inspOpen = false; inspDirty = true; renderInspector(); } }
      else $('#' + w).hidden = true;
      return;
    }
    const t = e.target.closest('[data-itab]');
    if (t) { inspTab = t.dataset.itab; $('#insp-body').scrollTop = 0; inspDirty = true; renderInspector(); return; }
    const b = e.target.closest('#panel [data-act], #insp [data-act], #selcard [data-act], #hud-res [data-act], #decision [data-act], #alerts [data-act], #event [data-act]');
    if (!b || b.tagName === 'SELECT' || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    if (b.tagName === 'A') e.preventDefault();
    handle(b.dataset.act, JSON.parse(b.dataset.arg || '{}'));
  });
  document.addEventListener('input', (e) => { // LGS-01: the atlas filters as you type, without redrawing the field
    const q = e.target.closest?.('input[data-atlas]'); if (!q || !state) return;
    atlas.q = q.value; const t = $('#atlas-rows'); if (t) t.innerHTML = atlasRows(state);
  });
  document.addEventListener('change', (e) => {
    if (!state) return;
    const sh = e.target.closest('input[data-ships]');
    if (sh) { nui.ships[sh.dataset.ships] = Math.max(1, Math.min(WAR.fleet.maxShips, parseInt(sh.value, 10) || 1)); sh.blur(); panelDirty = inspDirty = true; return; }
    const d = e.target.closest('input[data-draft]');
    if (d) {
      const v = Math.max(0, parseInt(d.value, 10) || 0);
      if (d.dataset.draft === 'trade') ui.trade.qty = v;
      else if (d.dataset.draft === 'peace') ui.peace.gold = v;
      else if (d.dataset.draft === 'muster') ui.muster = readMuster();
      else if (d.dataset.draft === 'accord-qty') ui.accord.p.qty = v;
      else if (d.dataset.draft === 'accord-gold') ui.accord.p.gold = v;
      else if (d.dataset.draft === 'accord-price') ui.accord.p.price = Math.max(0, parseFloat(d.value) || 0);
      d.blur(); panelDirty = inspDirty = true; return;
    }
    const s = e.target.closest('select[data-act]');
    if (!s) return;
    const a = s.dataset.act;
    if (a === 'opsDraft') { const f = s.dataset.field; opsDraft[f] = f === 'tech' ? s.value : +s.value; panelDirty = true; return; }
    if (a === 'expDraft') { cui.exp[s.dataset.field] = +s.value; panelDirty = inspDirty = true; return; }
    if (a === 'voyDraft') { cui.voy[s.dataset.field] = +s.value; panelDirty = true; return; } // VOY-01
    if (a === 'voyRole') { cui.voy.roles = { ...cui.voy.roles, [s.dataset.field]: +s.value }; panelDirty = true; return; } // VOY-02
    if (a === 'joinCompany') { if (s.value !== '') cmd({ type: 'joinCompany', company: JSON.parse(s.dataset.arg).company, char: +s.value }); return; }
    if (a === 'polSelect' && s.value !== '') { const g = JSON.parse(s.dataset.arg); cmd({ type: 'politics', action: g.action, bloc: g.bloc, [g.field]: +s.value }); panelDirty = true; return; }
    if (a === 'appoint') { cmd({ type: 'appoint', post: JSON.parse(s.dataset.arg).post, char: s.value === '' ? null : +s.value }); panelDirty = true; return; }
    if (a === 'armyCommander') { cmd({ type: 'command', army: JSON.parse(s.dataset.arg).army, char: s.value === '' ? null : +s.value }); panelDirty = true; return; }
    if (a === 'privateBuilding') { cmd({ type: 'setPrivateBuilding', value: s.value }); panelDirty = true; return; }
    if (a === 'atlasFamily') { atlas.family = s.value; panelDirty = true; return; }
    if (a === 'mobility') { cmd({ type: 'setMobility', value: s.value }); panelDirty = true; return; }
    if (a === 'admission') { cmd({ type: 'setAdmission', value: s.value }); panelDirty = true; return; }
    if (a === 'direct') { if (s.value) cmd({ type: 'directResearch', field: s.dataset.field, tech: s.value }); panelDirty = true; return; }
    if (a === 'doctrine') { const f = s.dataset.field; cmd({ type: 'doctrine', [f]: f === 'target' ? s.value : +s.value }); panelDirty = true; return; }
    if (a === 'designDraft') { const f = s.dataset.field; ui.design = { ...(ui.design || {}), [f]: s.value }; if (f === 'k') { delete ui.design.armour; const pp = (me().patterns || {})[s.value] || {}; ui.design.armour = pp.armour || 'standard'; ui.design.ench = pp.ench || 'none'; } panelDirty = true; return; } // ASP-6
    if (a === 'armyPlan') { cmd({ type: 'plan', army: JSON.parse(s.dataset.arg).army, plan: s.value }); return; }
    if (a === 'unionDraft') { uui.form = s.value; uui.with = []; panelDirty = true; return; } // ASP-7
    if (a === 'accordDraft') { // ORD-01 accord designer
      const f = s.dataset.field, P = ui.accord.p;
      if (f === 'add') ui.accord.add = s.value;
      else if (f === 'good') { P.good = s.value; P.qty = s.value === 'food' ? 6000 : 30; }
      else if (f === 'once') P.once = s.value === '1';
      else if (f === 'tech' || f === 'what') P[f] = s.value;
      else P[f] = +s.value;
      panelDirty = true; return;
    }
    if (a === 'tradeDraft') {
      const f = s.dataset.field;
      ui.trade[f] = f === 'good' ? s.value : f === 'sell' ? s.value === '1' : +s.value;
      if (f === 'good') ui.trade.qty = s.value === 'food' ? 6000 : 30;
      panelDirty = true; return;
    }
    handle('method', { ...JSON.parse(s.dataset.arg), method: s.value });
  });
  window.addEventListener('keydown', (e) => {
    if (!state || frontOpen()) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
    if (!$('#ctxmenu').hidden && /^Digit[1-5]$/.test(e.code) && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); const m = $('#ctxmenu'); if (+e.code.slice(5) <= m.querySelectorAll('kbd').length) pickCtx(+e.code.slice(5) - 1); return; }
    if (!$('#ctxmenu').hidden && e.code === 'Enter') { const ins = $('#ctxmenu .ctxmenu__insp'); if (ins) { e.preventDefault(); pickCtx(+ins.dataset.ctx); return; } }
    if (e.code === 'Escape') { if (closeCtxMenu()) return; if (tool && $('#confirm').hidden) { if (tool.from != null) { tool.from = null; map.preview = null; pvKey = null; updateHint(); } else setTool(null); return; } if (!$('#confirm').hidden) { $('#confirm').hidden = true; return; } if (!closeTop()) { setSpeed(0); $('#gamemenu').hidden = false; } return; }
    if (/^Digit[1-9]$/.test(e.code) && (e.ctrlKey || e.metaKey || e.shiftKey) && !e.altKey) { e.preventDefault(); groupKey(+e.code.slice(5), true); return; } // Shift: browsers keep Ctrl+digit for their tabs
    if (e.altKey && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); navStep(e.code === 'ArrowLeft' ? -1 : 1); renderPins(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^Digit[1-9]$/.test(e.code) && groupKey(+e.code.slice(5), false)) return;
    if (e.code === 'Slash') { e.preventDefault(); openSearch(); return; }
    if (e.code === 'F2') { e.preventDefault(); toggleOutliner(); return; }
    if (e.code === 'Backspace') { e.preventDefault(); navStep(-1); renderPins(); return; }
    if (e.code === 'Home') { map.centerOn(me().capital); return; }
    if (e.code === 'KeyT') { setTool(tool ? null : { kind: 'road', from: null }); return; }
    if (e.code === 'Enter' && sel) { inspOpen = !inspOpen; inspDirty = true; return; }
    if (/^Arrow/.test(e.code)) { e.preventDefault(); const d = 80; map.pan(e.code === 'ArrowLeft' ? d : e.code === 'ArrowRight' ? -d : 0, e.code === 'ArrowUp' ? d : e.code === 'ArrowDown' ? -d : 0); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!eventShown) setSpeed(speedIdx ? 0 : lastSpeed); return; }
    if (/^Digit[1-4]$/.test(e.code)) { setSpeed(+e.code.slice(5)); return; }
    if (e.code === 'KeyM') { const ms = [...document.querySelectorAll('.modes button[data-mode]')].map(b => b.dataset.mode); setMode(ms[(ms.indexOf(map.mode) + (e.shiftKey ? ms.length - 1 : 1)) % ms.length]); return; }
    if (e.code === 'KeyN') { news.folded = !news.folded; newsDirty = true; return; }
    const s = Object.entries(SCREENS).find(([, v]) => v.key === e.code);
    if (s) openScreen(s[0]);
  });
  window.addEventListener('resize', () => { if (map) map.resize(); });

  // tooltips, as deep as the causes go: a tip stays open while the pointer travels into it, and
  // anything underlined inside it (a glossary word, or a figure carrying its own data-tip) opens the
  // next tip beside it. Stability → happiness → unemployment → the town's workers and jobs.
  const levels = [$('#tip'), $('#tip2'), $('#tip3'), $('#tip4')];
  let anchor = null, hideT = 0, intentT = 0;
  const place = (el, rc, side) => {
    const tw = Math.min(320, window.innerWidth - 16);
    let left = side ? rc.right + 6 : rc.left;
    if (left + tw > window.innerWidth - 8) left = side ? Math.max(8, rc.left - tw - 6) : window.innerWidth - tw - 8;
    el.style.left = Math.max(8, left) + 'px';
    const top = side ? rc.top - 8 : rc.bottom + 6;
    el.style.top = (top + el.offsetHeight > window.innerHeight ? Math.max(8, (side ? rc.bottom : rc.top - 6) - el.offsetHeight) : top) + 'px';
  };
  const hideFrom = (i) => { for (let j = i; j < levels.length; j++) { levels[j].hidden = true; levels[j]._src = null; } if (i === 0) anchor = null; };
  document.addEventListener('mouseover', (e) => {
    if (!state) return;
    const lvl = levels.findIndex(el => el.contains(e.target));
    if (lvl >= 0) {
      // hover intent: the next level opens once the pointer rests on a line, so travelling across
      // other lines toward an open tip does not replace it
      clearTimeout(hideT); clearTimeout(intentT);
      const t = e.target.closest('[data-tip],[data-term]');
      if (!t || !levels[lvl].contains(t) || lvl + 1 >= levels.length) return;
      const nx = levels[lvl + 1];
      if (nx._src === t && !nx.hidden) return;
      intentT = setTimeout(() => {
        if (!t.isConnected) return;
        hideFrom(lvl + 1);
        nx.innerHTML = linkTerms(t.dataset.term ? termTip(t.dataset.term) : t.dataset.tip); nx._src = t;
        nx.hidden = false; place(nx, t.getBoundingClientRect(), true);
      }, nx.hidden ? 120 : 260);
      return;
    }
    clearTimeout(intentT);
    const r = e.target.closest('[data-tipres],[data-tip]');
    if (!r) { if (!levels[0].hidden) { clearTimeout(hideT); hideT = setTimeout(() => hideFrom(0), 240); } return; }
    clearTimeout(hideT);
    if (r === anchor) return;
    hideFrom(0); anchor = r;
    levels[0].innerHTML = linkTerms(r.dataset.tipres ? resTip(r.dataset.tipres) : r.dataset.tip);
    levels[0].hidden = false; place(levels[0], r.getBoundingClientRect(), false);
  });
  document.addEventListener('mousedown', (e) => { if (!levels.some(el => el.contains(e.target))) hideFrom(0); }, true);
  document.addEventListener('scroll', (e) => { if (!levels.some(el => el.contains(e.target))) hideFrom(0); }, true);
}

// UX-02: every meaningful figure can be followed to its causes. A breakdown lists its terms; each
// term that has causes of its own carries them one level down (data-tip), and so on.
const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + (Math.abs(v) >= 10 ? Math.round(Math.abs(v)) : (Math.round(Math.abs(v) * 10) / 10));
function whyRows(rows, total = null, totalLabel = 'Total') {
  return rows.map(([label, v, deeper]) => `<div class="why-row"><span ${deeper ? `data-tip="${esc(deeper)}"` : ''}>${esc(label)}</span><span class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${typeof v === 'number' ? sgn(v) : esc(String(v))}</span></div>`).join('')
    + (total != null ? `<div class="why-row sum"><span>${esc(totalLabel)}</span><span>${typeof total === 'number' ? Math.round(total) : esc(String(total))}</span></div>` : '');
}
const tipBlock = (title, body, foot = '') => `<b>${esc(title)}</b>${body}${foot ? `<p class="small muted">${foot}</p>` : ''}`;
// the causes behind one term of a town's happiness
function moodCause(p, key, mood) {
  const m = me();
  if (key === 'food') {
    const sh = shortage(m, p.id);
    if (!sh) return tipBlock('Food', `<p class="small">Its granary covered what its ${fmt(p.pop.civilians)} people ate last month.</p>`, 'Fed towns are happier (+8).');
    return tipBlock('Hunger', `<p class="small">${Math.round((p.fed ?? 1) * 100)}% of its food need was met (${fmt(sh.got ?? 0)} of ${fmt(sh.need)}).</p>`
      + sh.causes.map(c => `<p class="small">• ${esc(c.text)}</p>`).join('') + (sh.actions.length ? `<p class="small"><b style="font-size:11px">What could help</b></p>` + sh.actions.map(a => `<p class="small">→ ${esc(a.text)}</p>`).join('') : ''));
  }
  if (key === 'water') {
    const wr = waterReport(state, m, p);
    return tipBlock('Water', `<p class="small">Households have ${Math.round((p.water?.fH ?? 1) * 100)}% of the water they need.</p>` + (wr ? wr.causes.map(c => `<p class="small">• ${esc(c)}</p>`).join('') + wr.actions.map(a => `<p class="small">→ ${esc(a)}</p>`).join('') : ''));
  }
  if (key === 'jobs') {
    const B = p.settlement.buildings.filter(b => BUILDINGS[b.type]?.jobs);
    return tipBlock('Unemployment', `<p class="small">${fmt(mood.workers)} people of working age, ${fmt(mood.jobs)} places of work in buildings: ${Math.round(mood.unemployment * 100)}% without such work. Above 25% it weighs on the town.</p>`
      + whyRows(B.slice(0, 8).map(b => [BUILDINGS[b.type].label, `${BUILDINGS[b.type].jobs} jobs`]))
      + `<p class="small">→ ${freeSlots(p) > 0 ? `A free building slot: a workshop, farm or mine would employ them.` : `No free slot: grow the town to the next tier for more room.`}</p>`);
  }
  if (key === 'goods') {
    const cg = m.lastMonth?.cgFulfil ?? 1;
    return tipBlock('Civilian goods', `<p class="small">The realm met ${Math.round(cg * 100)}% of its households' need for civilian goods (tools, cloth, pots) last month; ${fmt(m.stock.civgoods || 0)} in store.</p><p class="small">Above 70% met it pleases; below, it grates. Workshops make goods; merchants can buy them.</p>`);
  }
  if (key === 'crowd') return tipBlock('Overcrowding', `<p class="small">${fmt(p.pop.civilians)} people, housing for ${fmt(housingCap(p))}.</p><p class="small">→ Grow the town a tier, or let people move on (Population window, movement policy).</p>`);
  if (key === 'threat') return tipBlock('Threat nearby', `<p class="small">A lair or band in a neighbouring province: ${p.neighbors.filter(n => state.provinces[n].threat).map(n => esc(m.knowledge[n] ? state.provinces[n].name : 'unknown land')).join(', ')}.</p><p class="small">→ Clear it with an army, or build a watchtower (or a warding temple).</p>`);
  if (key === 'war') return tipBlock('War weariness', `<p class="small">Exhaustion ${Math.round(m.exhaustion || 0)}% (${exhaustionStage(m.exhaustion).name.toLowerCase()}): losses, occupied towns and long wars tire every town, up to −12.</p><p class="small">→ Peace lets it fall again.</p>`);
  if (key === 'poor') return tipBlock('Poor households', `<p class="small">They could not pay all their taxes last month (${fmt(p.hh?.paid ?? 0)} of ${fmt(p.hh?.due ?? 0)}).</p><p class="small">→ More work and better wages in the town; a lighter levy.</p>`);
  if (key === 'occupied') return tipBlock('Occupation', `<p class="small">Held by ${esc(state.civs[p.occupier]?.short || 'an enemy')}.</p>`);
  if (key === 'temple') return tipBlock('Temple', '<p class="small">A staffed temple gives the town its festivals and its comfort.</p>');
  return null;
}
// the causes behind one line of the treasury's month
function flowCause(res, key) {
  const m = me(), towns = settledProvinces(state, m);
  if (res !== 'gold') return null;
  if (key === 'taxes') return tipBlock('Taxes by town', whyRows(towns.map(p => [p.name + (p.hh?.poor ? ' (could not pay all)' : ''), p.hh ? `${fmt(p.hh.paid ?? 0)} of ${fmt(p.hh.due ?? 0)}` : '—', p.hh?.poor ? moodCause(p, 'poor', null) : null])), 'Households pay from their savings what their wages allow. Busier, better paid towns pay more.');
  if (key === 'military upkeep') {
    const rows = state.armies.filter(a => a.civ === m.id).map(a => [a.name, `${fmt(a.men)} men`]);
    if (m.troops > 0) rows.unshift([`Garrison of ${state.provinces[m.capital].name}`, `${fmt(m.troops)} men`]);
    return tipBlock('Military upkeep', whyRows(rows), `Every soldier is paid each month; barracks cut it by 5% each (up to three).${m.barracks ? ` You have ${m.barracks}.` : ''}`);
  }
  if (key === 'building upkeep') return tipBlock('Building upkeep by town', whyRows(towns.map(p => [p.name, `${p.settlement.buildings.filter(b => !b.private).reduce((a, b) => a + BUILDINGS[b.type].upkeep, 0)} gold · ${p.settlement.buildings.length} buildings`])), 'Buildings the townsfolk own they keep up themselves.');
  if (key === 'administration') return tipBlock('Administration', `<p class="small">A base cost, more for each settlement and each frontier province, and for each office beyond the first. ${towns.length} settlements, ${state.provinces.filter(p => p.owner === m.id && !p.settlement).length} frontier provinces.</p>`, 'A budget review trims it by 10%.');
  if (key === 'adventurers') return tipBlock('Adventurers', `<p class="small">Wages of your companies' members: ${state.companies.filter(c => c.civ === m.id).map(c => esc(c.name)).join(', ') || 'none'}.</p>`);
  return null;
}
function happinessTip(p) {
  const mood = moodParts(state, me(), p);
  const rows = mood.H.filter(([k, , v]) => k === 'base' || Math.abs(v) >= 0.05).map(([k, label, v]) => [label, v, moodCause(p, k, mood)]);
  return tipBlock(`Happiness of ${p.name}`, whyRows(rows, mood.happiness, 'Happiness'), 'From this month’s conditions. Hover a line for its causes.');
}
function stabilityTip(p) {
  const mood = moodParts(state, me(), p);
  const rows = [['Happiness (' + Math.round(mood.happiness) + ') × 0.4 around 50', 0.4 * (mood.happiness - 50), happinessTip(p)], ...mood.S.filter(([k, , v]) => k === 'legit' || v).map(([k, label, v]) => [label, v, k === 'legit' ? tipBlock('Legitimacy', `<p class="small">The crown's right to rule in the people's eyes: ${Math.round(me().legitimacy)} of 100. Each point above 50 steadies every town a little.</p><p class="small">It falls with unpaid bills, lost wars and broken promises, and rises with a recognised government and time.</p>`) : k === 'unpaid' ? tipBlock('Unpaid bills', `<p class="small">${fmt(me().arrears || 0)} gold of upkeep went unpaid last month.</p><p class="small">→ Cut upkeep, raise taxes, or borrow (Economy window).</p>`) : null])];
  return tipBlock(`Stability of ${p.name}`, whyRows([['Baseline', 50], ...rows], mood.target, 'Where it is heading') + `<div class="why-row"><span>Now</span><span>${Math.round(p.stability)}</span></div>`,
    `It moves a fifth of the way to where it is heading each month${mood.capped ? '; legitimacy, bills and the capital together count at most ±30' : ''}. Below 25 it may turn to revolt.`);
}

// The glossary: words that recur in tips, each explained one level down.
const GLOSSARY = {
  supply: ['Supply', 'Food and equipment an army draws from the land and roads it stands on. Out of supply, men fall sick and desert; better roads and nearby granaries carry more.'],
  stability: ['Stability', 'How settled a province is (0 to 100). Low stability slows growth and taxes; under 25, unrest can turn into revolt.'],
  unity: ['Unity', 'The realm\'s shared purpose, spent on traditions and great decisions. It grows with victories, festivals and a fed, settled people.'],
  authority: ['Authority', 'The crown\'s reach, spent on edicts, claims and changing laws. Kept up by officials and a stable court.'],
  upkeep: ['Upkeep', 'What buildings, armies and officials cost every month. Unpaid upkeep becomes arrears.'],
  arrears: ['Arrears', 'Upkeep you could not pay. While in arrears, stability falls and soldiers and officials grow restless.'],
  famine: ['Famine', 'A town whose granary is empty. People starve or leave until food comes in.'],
  granary: ['Granary', 'Each town\'s food store. Surpluses travel to neighbours along roads; the supply layer of the Networks map shows it.'],
  siege: ['Siege', 'An army encamped before walls. The defenders hold while their food lasts; an assault is faster but bloody.'],
  occupation: ['Occupation', 'Land held by an enemy army in war. It counts toward the war\'s outcome but is not theirs until peace.'],
  morale: ['Morale', 'Will to fight. It drops with losses, hunger and long marches, and breaks before men do.'],
  migration: ['Migration', 'People moving between towns and realms, drawn by food, work and safety, pushed by war and want.'],
  'standing order': ['Standing order', 'A task you give an army (defend, patrol, hunt...) that its commander carries out by himself every few days until it is done or you order otherwise.'],
};
const TERM_ALIAS = { granaries: 'granary', sieges: 'siege', famines: 'famine', upkeeps: 'upkeep', 'standing orders': 'standing order' };
const TERM_RE = new RegExp(`\\b(${[...Object.keys(GLOSSARY), ...Object.keys(TERM_ALIAS)].sort((a, b) => b.length - a.length).join('|')})\\b`, 'i');
// a card stat's tip: its own explanation, led by the glossary word (one level down) when there is one
function statTip(x) {
  const k = x.k.toLowerCase();
  return GLOSSARY[k] ? `<p class="small"><span class="term" data-term="${k}">${esc(x.k)}</span>${x.tip ? ': ' + esc(x.tip) : ''}</p>` : esc(x.tip);
}
function termTip(k) { const g = GLOSSARY[k]; return g ? `<b>${g[0]}</b><p class="small">${g[1]}</p>` : ''; }
function linkTerms(html) {
  if (!html) return html;
  const box = document.createElement('div'); box.innerHTML = html;
  const seen = new Set(), walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    if (n.parentElement.closest('[data-tip],[data-term],b')) continue;
    const m = TERM_RE.exec(n.nodeValue); if (!m) continue;
    const k = TERM_ALIAS[m[1].toLowerCase()] || m[1].toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    const after = n.splitText(m.index); after.nodeValue = after.nodeValue.slice(m[1].length);
    const u = document.createElement('span'); u.className = 'term'; u.dataset.term = k; u.textContent = m[1];
    n.parentNode.insertBefore(u, after);
  }
  return box.innerHTML;
}

const NET_LAYERS = {
  supply: ['Supply', 'Food carried between granaries last month (thicker: more), and your roads by level. Red rings: towns going short.'],
  migration: ['Migration', 'People on the road: blue settlers and migrants, red refugees. Each marker moves as they travel.'],
  water: ['Water', 'What each town gets of the water its households (and fields) need. Blue: enough; amber and red: short.'],
  military: ['Military', 'Roads by the supply they carry; your armies (blue) and enemies at war (red) with the provinces they can reach next.'],
  trade: ['Trade', 'Your trade contracts, capital to capital. Red: a war between the parties closes the route.'],
  wellbeing: ['Wellbeing', 'Your towns by happiness (ring) with stability, and where they are overcrowded.'],
};
function networkLegend() {
  const L = map.layer || 'supply';
  return `<span class="netl">${Object.entries(NET_LAYERS).map(([k, [lab]]) => `<button data-layer="${k}" class="${k === L ? 'on' : ''}">${lab}</button>`).join('')}</span><span class="muted">${esc(NET_LAYERS[L][1])}</span>`;
}
function ecoLegend() {
  const L = map.ecoLayer || 'population';
  const scale = L === 'population' || L === 'development' ? '<span class="eco-scale eco-scale--dense"></span><span class="muted">small → large</span>'
    : L === 'work' ? `<span><span class="swatch" style="background:rgb(${ramp(0.1).map(Math.round)})"></span>Idle hands</span><span><span class="swatch" style="background:rgb(${ramp(0.55).map(Math.round)})"></span>Balanced</span><span><span class="swatch" style="background:#5078aa"></span>Short of workers</span>`
    : L === 'resources' ? [['#9a5a46', 'Iron'], ['#c47846', 'Copper'], ['#aab4be', 'Tin'], ['#46464c', 'Coal'], ['#b0aa96', 'Stone'], ['#966ed2', 'Mana']].map(([c, l]) => `<span><span class="swatch" style="background:${c}"></span>${l}</span>`).join('')
    : `<span class="eco-scale"></span><span class="muted">${L === 'food' ? '60% → fed' : 'unrest → stable'}</span>`;
  return `<span class="netl">${Object.entries(ECO_LAYERS).map(([k, [lab]]) => `<button data-eco="${k}" class="${k === L ? 'on' : ''}">${lab}</button>`).join('')}</span>${scale}<span class="muted">${esc(ECO_LAYERS[L][1])}</span>`;
}
// ASP-8: the faiths (or cultures) of the known world, largest first
function faithLegend(mode) {
  const book = mode === 'faith' ? state.faiths : state.cultures, me_ = me(), n = {};
  for (const p of state.provinces) if ((me_.knowledge[p.id] || 0) >= 2 && p.pop && p[mode]) for (const [k, v] of Object.entries(p[mode])) n[k] = (n[k] || 0) + v * p.pop.civilians;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => `<span><span class="swatch" style="background:rgb(${(book?.[k]?.color || [128, 128, 128]).join(',')})"></span>${esc(book?.[k]?.name || k)}</span>`).join('') + '<span class="muted">· stripes: a second faith holds a quarter</span>';
}
function setMode(mode) {
  map.mode = mode; map.dirtyBase = true;
  const lg = $('#legend');
  lg.hidden = mode !== 'environment' && mode !== 'diplomacy' && mode !== 'expansion' && mode !== 'network' && mode !== 'economy' && mode !== 'faith' && mode !== 'culture';
  document.body.classList.toggle('has-legend', !lg.hidden);
  lg.innerHTML = mode === 'network' ? networkLegend() : mode === 'economy' ? ecoLegend() : mode === 'faith' || mode === 'culture' ? faithLegend(mode)
    : mode === 'diplomacy'
    ? [['#4f8a48', 'Allied'], ['#4f6f98', 'Non-aggression pact'], ['#b89a52', 'Trade partner'], ['#a83a2e', 'At war'], ['#77736b', 'Truce']].map(([c, l]) => `<span><span class="swatch" style="background:${c}"></span>${l}</span>`).join('') + '<span class="muted">· stripes: occupied</span>'
    : mode === 'expansion'
      ? [[me().color, 'Yours'], ['#78be6e', 'Can be claimed now'], ['#c8aa5a', 'Charter under way'], ['#3a3833', 'Held by others']].map(([c, l]) => `<span><span class="swatch" style="background:${c}"></span>${l}</span>`).join('')
      : INFLUENCE_ORDER.map(k => `<span><span class="swatch" style="background:${INFLUENCES[k].color}"></span>${INFLUENCES[k].label}</span>`).join('') + '<span class="muted">· surveyed land only</span>';
  document.querySelectorAll('.modes button').forEach(x => x.classList.toggle('on', x.dataset.mode === mode));
}

function handle(a, arg) {
  alertsDirty = true; // QA: whatever a button did, the outliner and situations show it at once, paused or not
  switch (a) {
    case 'clear': cmd({ type: 'clear', prov: arg.prov, troops: parseInt($('#clear-n')?.value, 10) || 0 }); break;
    case 'levy': cmd({ type: 'levy' }); break;
    case 'borrow': cmd({ type: 'borrow', amount: arg.amount }); break;
    case 'repay': cmd({ type: 'repay', id: arg.id, amount: arg.amount }); break;
    case 'borrowAbroad': cmd({ type: 'borrowAbroad', from: arg.from, amount: arg.amount }); break;
    case 'method': cmd({ type: 'setMethod', prov: arg.prov, id: arg.id, method: arg.method }); break;
    case 'save': setSpeed(0); openSlots('save'); break;
    case 'export': {
      const blob = new Blob([serialize(state)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `age-of-sovereigns-${state.seed}-year${Math.floor(state.day / 365) + 1}.json`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case 'import': importFile(); break;
    case 'newgame': autosave(); setSpeed(0); showHome(); break;
    case 'amb':
      if (cmd({ type: 'ambition', action: arg.action, prov: arg.prov, kind: arg.kind })) { hudDirty = panelDirty = inspDirty = alertsDirty = true; if (arg.action === 'proclaim') toast(`${KIND_LABEL[arg.kind || 'restoration']} is proclaimed.`); }
      break;
    case 'covenant': if (cmd({ type: 'covenant', join: arg.join })) { panelDirty = alertsDirty = true; toast(arg.join ? 'Your realm stands in the Covenant.' : 'Your realm has left the Covenant.'); } break;
    case 'reckon': {
      const troops = arg.action === 'rite' ? 0 : parseInt($('#reck-n')?.value, 10) || 0;
      if (cmd({ type: 'reckon', action: arg.action, prov: arg.prov, troops })) { hudDirty = panelDirty = inspDirty = alertsDirty = true; toast(arg.action === 'rite' ? 'They set out to perform the rite.' : 'Your soldiers set out.'); }
      break;
    }
    case 'cri': {
      const troops = parseInt($('#cri-n')?.value, 10) || 0;
      if (cmd({ type: 'crisis', action: arg.action, prov: arg.prov, troops })) { hudDirty = panelDirty = inspDirty = alertsDirty = true; toast(arg.action === 'prune' || arg.action === 'burn' ? 'Your soldiers set out.' : 'They set out for the forest.'); }
      break;
    }
    case 'declareStop':
      if (arg.prov != null && cmd({ type: 'declare', target: arg.target, objective: arg.prov })) { panelDirty = alertsDirty = true; toast('War is declared: the Engine must not run.'); }
      break;
    case 'screen': openScreen(arg.id, true); if (arg.focus) $(`#panel ${arg.focus}`)?.scrollIntoView({ block: 'start' }); break;
    case 'delegate': if (cmd({ type: 'delegateDomain', domain: arg.domain, on: arg.on })) { panelDirty = true; toast(`${DOMAINS[arg.domain].label}: ${arg.on ? 'the council takes charge' : 'back in your hands'}.`); } break;
    case 'mandate': if (cmd({ type: 'setMandate', ...arg })) panelDirty = true; break;
    case 'proposal': if (cmd({ type: 'answerProposal', id: arg.id, accept: arg.accept })) { panelDirty = true; toast(arg.accept ? 'Approved: the work begins.' : 'Refused: the council sets it aside.'); } break;
    case 'delegateAll': for (const d of Object.keys(DOMAINS)) cmd({ type: 'delegateDomain', domain: d, on: arg.on }); panelDirty = true; toast(arg.on ? 'The council runs every domain.' : 'Every domain is in your hands.'); break;
    case 'riskPref': { const order = ['cautious', 'balanced', 'bold']; setRiskPref(order[(order.indexOf(getRiskPref()) + 1) % 3]); for (const id of armySel()) { const a = state.armies.find(x => x.id === id); if (a?.stance) cmd({ type: 'stance', army: id, risk: getRiskPref() }); } pvKey = null; inspDirty = true; break; }
    case 'pin': if (sel) togglePin(sel); break;
    case 'alertsMore': alertsMore = !alertsMore; alertsDirty = true; break;
    case 'details': inspOpen = true; if (arg.tab) inspTab = arg.tab; $('#insp-body').scrollTop = 0; inspDirty = true; break;
    case 'deselect': closeTop(); break;
    case 'survey': orderOn({ kind: 'prov', id: arg.prov }); break;
    case 'inspectGarrison': select({ kind: 'garrison', id: me().id }); inspOpen = true; inspDirty = true; break;
    case 'armiesHome': { let n = 0; for (const id of arg.ids) { const a = state.armies.find(x => x.id === id); if (a && a.prov !== me().capital && cmd({ type: 'march', army: a.id, to: me().capital })) n++; } if (n) toast(`${n} ${n > 1 ? 'armies turn' : 'army turns'} for home.`); break; }
    case 'itab': inspTab = arg.tab; $('#insp-body').scrollTop = 0; inspDirty = true; break;
    case 'mapMode': setMode(arg.mode); toast('Green provinces can be claimed now. Click one to open a charter.'); break;
    case 'armyHome': { const a = state.armies.find(x => x.id === arg.army); if (a && cmd({ type: 'march', army: a.id, to: me().capital })) toast(`The ${a.name} turns for home.`); break; }
    case 'sellFind': cmd({ type: 'sellFind', id: arg.id }); break;
    case 'renameEntry': {
      const e = (me().annals || []).find(x => x.id === arg.id); if (!e) break;
      const name = window.prompt('A name for this entry in the national chronicle:', entryTitle(e));
      if (name != null && cmd({ type: 'renameEntry', id: arg.id, name })) panelDirty = true;
      break;
    }
    case 'evAck': eventAck(arg); break;
    case 'foundSchool': if (cmd({ type: 'foundSchool', school: arg.school })) { panelDirty = hudDirty = true; toast('The school is founded.'); } break; // MSC-01
    case 'swearPact': if (cmd({ type: 'pact', patron: arg.patron })) { panelDirty = hudDirty = true; toast('The pact is sworn.'); } break; // Demonology
    case 'feedPatron': if (cmd({ type: 'feedPatron', what: arg.what, amount: arg.amount })) { panelDirty = hudDirty = true; toast('The patron is fed.'); } break;
    case 'renouncePact': if (cmd({ type: 'renouncePact' })) { panelDirty = hudDirty = true; toast('The pact is renounced.', true); } break;
    case 'setTithe': if (cmd({ type: 'tithe', share: arg.share })) { toast(arg.share ? `The altars take ${Math.round(arg.share * 100)}% of every harvest.` : 'The altars take nothing.'); panelDirty = hudDirty = true; } break; // Haruspicy
    case 'castSpell': closeTop(); setTool({ kind: 'spell', spell: arg.spell, army: null }); break; // ASP-2
    case 'beginWork': if (cmd({ type: 'beginWork', work: arg.work, prov: arg.prov })) { toast(`${GREAT_WORKS[arg.work].label}: the first stones are laid.`); panelDirty = alertsDirty = true; } break; // ASP-3
    case 'abandonWork': if (cmd({ type: 'abandonWork' })) { panelDirty = alertsDirty = true; } break;
    case 'unleashWork': closeTop(); setTool({ kind: 'doom', work: arg.work }); break;
    case 'courtMinor': case 'minorQuest': case 'hireMinor': case 'integrateMinor': case 'subdueMinor': // ASP-4
      if (cmd({ type: a, minor: arg.minor })) { panelDirty = alertsDirty = hudDirty = true; map.dirtyBase = true; } break;
    case 'wish': if (cmd({ type: 'wish', tech: arg.tech })) { panelDirty = true; } break; // ASP-5
    case 'setPattern': if (cmd({ type: 'pattern', unit: arg.unit, armour: arg.armour, ench: arg.ench })) { toast('The armouries take up the new pattern.'); panelDirty = true; } break; // ASP-6
    case 'storyAside': if (cmd({ type: 'setAsideStory', on: arg.on })) { panelDirty = alertsDirty = true; } break;
    case 'chooseEvent':
      if (cmd({ type: 'chooseEvent', id: arg.id, option: arg.option })) { decisionOpen = null; hudDirty = panelDirty = inspDirty = alertsDirty = true; renderEvent(); }
      break;
    case 'openEvent': decisionOpen = arg.id; lookAway = null; break;
    case 'evLook': {
      // peek at the place: the pop-up steps aside until the alert is clicked again
      decisionOpen = null; $('#event').hidden = true; eventShown = null; eventResume = 0;
      lookAway = (me().pending || [])[0]?.id ?? null;
      select({ kind: 'prov', id: arg.prov }); map.centerOn(arg.prov); break;
    }
    case 'land': cmd({ type: 'land', ...arg }); inspDirty = true; break; // LGS-01
    case 'atlasSort': atlasSort(arg.sort); panelDirty = true; break;
    case 'goto': select({ kind: 'prov', id: arg.prov }, arg.tab || null); map.centerOn(arg.prov); break;
    case 'selExplorer': { const ex = state.explorers.find(x => x.id === arg.id); select({ kind: 'explorer', id: arg.id }); if (ex) map.centerOn(ex.prov); break; }
    case 'member': cui.member = cui.member === arg.id ? null : arg.id; panelDirty = inspDirty = true; break;
    case 'autoTrain': cmd({ type: 'autoTrain', on: arg.on }); break;
    case 'expPick': cui.exp.company = arg.company; cui.exp.open = !(cui.exp.open && cui.exp.company === arg.company); panelDirty = true; break;
    case 'expSet': Object.assign(cui.exp, arg); panelDirty = inspDirty = true; break;
    case 'expLaunch':
      if (cmd({ type: 'expedition', site: cui.exp.site, company: cui.exp.company, policy: cui.exp.policy })) { cui.exp.open = false; toast('The company sets out.'); }
      break;
    case 'voyPick': Object.assign(cui.voy, { company: arg.company, open: !(cui.voy.open && cui.voy.company === arg.company), roles: cui.voy.company === arg.company ? cui.voy.roles : {} }); cui.exp.open = false; panelDirty = true; break; // VOY-01
    case 'voySet': Object.assign(cui.voy, arg); panelDirty = true; break;
    case 'voyLaunch':
      { const k = state.companies.find(x => x.id === cui.voy.company); const roles = k ? resolveRoles(state, expeditionMembers(state, k), cui.voy.roles) : null;
        if (cmd({ type: 'voyage', kind: cui.voy.kind, target: cui.voy.target, company: cui.voy.company, policy: cui.voy.policy, roles })) { cui.voy.open = false; cui.voy.roles = {}; toast('The company takes ship.'); } }
      break;
    case 'voyChoose': cmd({ type: 'voyChoose', voy: arg.voy, option: arg.option }); decisionDirty = true; break;
    case 'openDecision': decisionHidden = false; decisionDirty = true; break;
    case 'hideDecision': decisionHidden = true; decisionDirty = true; break;
    case 'inspectFleet': select({ kind: 'fleet', id: arg.id }); break;
    case 'selFleet': {
      if (nui.selFleet === arg.id) { nui.selFleet = null; map.selFleet = null; }
      else { nui.selFleet = arg.id; map.selFleet = arg.id; ui.selArmy = null; map.selArmy = null; toast(`${RC} a sea on the map to sail there.`); }
      panelDirty = inspDirty = true; updateHint(); break;
    }
    case 'sailFleet': if (cmd({ type: 'sailFleet', fleet: arg.fleet, to: arg.to })) toast(`The fleet sets sail for ${state.seas[arg.to].name}.`); break;
    case 'refitFleet': if (cmd({ type: 'refitFleet', fleet: arg.fleet })) { panelDirty = hudDirty = true; toast('The fleet goes into the yards to be rebuilt in iron.'); } break; // IND-01
    case 'disbandFleet': if (cmd({ type: 'disbandFleet', fleet: arg.fleet })) { toast('The fleet is paid off; its crews return to the reserve.'); if (nui.selFleet === arg.fleet) { nui.selFleet = null; map.selFleet = null; } if (sel && sel.kind === 'fleet' && sel.id === arg.fleet) select(null); } break;
    case 'buildFleet': {
      const n = nui.ships[arg.key] ?? (arg.fleet != null ? 2 : 5);
      const r = applyCommand(state, { civ: state.playerCiv, type: 'buildFleet', port: arg.port, ships: n, fleet: arg.fleet });
      if (!r.ok) toast(r.reason, true);
      else toast(arg.fleet != null ? `${n} ships join the fleet.` : `The keels of ${n} ships are laid at ${state.provinces[arg.port].name}.`);
      panelDirty = hudDirty = inspDirty = true; break;
    }
    case 'vigil': if (cmd({ type: 'vigil', danger: arg.danger })) toast('The omens quieten for a while.'); break;
    case 'battleWithdraw': { let ok = 0; for (const id of arg.armies) if (cmd({ type: 'plan', army: id, plan: 'withdraw' })) ok++; if (ok) toast('A fighting withdrawal is ordered: it reaches the line after the command delay.'); panelDirty = true; renderScreen(); break; }
    case 'battleRetreat': {
      const res = applyCommand(state, { civ: state.playerCiv, type: 'retreatBattle', battle: arg.battle });
      if (!res.ok) { toast(res.reason, true); break; }
      sound('order'); const r = res.detail || {};
      { toast(r.ended ? `The trumpets sound the retreat. ${r.lost ? `The rear guard lost ${fmt(r.lost)}.` : 'No one gave chase.'}` : 'Your armies leave the field; your allies fight on.', !!r.lost); hudDirty = panelDirty = inspDirty = alertsDirty = true; renderScreen(); }
      break;
    }
    case 'battleTab': bui.tab = arg.tab; panelDirty = true; renderScreen(); break;
    case 'openBattle': openBattleFor(arg.prov); if (window.matchMedia('(max-width: 860px)').matches) select(null); openScreen('battle', true); break;
    case 'selArmy': {
      if (ui.selArmy === arg.id) { ui.selArmy = null; map.selArmy = null; }
      else { ui.selArmy = arg.id; map.selArmy = arg.id; toast(`${RC} a province on the map to march there.`); }
      panelDirty = inspDirty = true; updateHint();
      break;
    }
    case 'march': if (cmd({ type: 'march', army: arg.army, to: arg.to })) toast('The army marches.'); break;
    case 'muster': {
      const o = musterOrder(readMuster());
      if (o.over) { toast('The formations add up to more than the soldiers.', true); break; }
      const r = applyCommand(state, { civ: state.playerCiv, type: 'muster', men: o.men, dead: o.dead, guns: o.guns, units: o.units, army: arg.army });
      if (!r.ok) toast(r.reason, true);
      else { ui.selArmy = r.detail.army; map.selArmy = ui.selArmy; ui.muster = null; select({ kind: 'army', id: r.detail.army }); toast(`Mustered. ${RC} a province to march.`); }
      panelDirty = hudDirty = true;
      break;
    }
    case 'peaceMode': ui.peace.mode = arg.mode; ui.peace.cede = []; panelDirty = true; break;
    case 'peaceVassal': ui.peace.vassal = !ui.peace.vassal; panelDirty = true; break; // ASP-7
    case 'peaceToggle': { const c = ui.peace.cede; const i = c.indexOf(arg.prov); i >= 0 ? c.splice(i, 1) : c.push(arg.prov); panelDirty = true; break; }
    case 'peace': {
      const gold = arg.from == null ? 0 : Math.max(0, parseInt($('#peace-gold')?.value, 10) || 0);
      const r = applyCommand(state, { civ: state.playerCiv, type: 'peace', war: arg.war, from: arg.from, cede: arg.cede, gold });
      if (!r.ok) toast(r.reason, true); else toast(r.detail?.pending ? 'Your envoy carries the offer.' : 'Peace is signed.');
      panelDirty = hudDirty = inspDirty = alertsDirty = true; map.dirtyBase = true;
      break;
    }
    case 'unionWith': { const w = uui.with; const i = w.indexOf(arg.id); i >= 0 ? w.splice(i, 1) : w.push(arg.id); panelDirty = true; break; } // ASP-7
    case 'unionHead': uui.head = arg.id; panelDirty = true; break;
    case 'unionPropose': {
      const r = applyCommand(state, { civ: state.playerCiv, type: 'union', form: uui.form, with: [...uui.with], head: uui.head });
      if (!r.ok) toast(r.reason, true); else { toast(r.detail?.pending ? 'Proposal sent.' : 'The union is founded.'); uui.with = []; }
      panelDirty = hudDirty = inspDirty = alertsDirty = true; map.dirtyBase = true;
      break;
    }
    case 'accordWith': { const w = ui.accord.with; const i = w.indexOf(arg.id); i >= 0 ? w.splice(i, 1) : w.push(arg.id); panelDirty = true; break; }
    case 'accordAdd': { const c = draftClause(state, state.civs[state.playerCiv], ui.accord); if (c) ui.accord.clauses.push(c); panelDirty = true; break; }
    case 'accordDel': ui.accord.clauses.splice(arg.i, 1); panelDirty = true; break;
    case 'accordClear': ui.accord.clauses = []; panelDirty = true; break;
    case 'accordPropose': {
      const r = applyCommand(state, { civ: state.playerCiv, type: 'accord', with: [...ui.accord.with], clauses: ui.accord.clauses });
      if (!r.ok) toast(r.reason, true); else { toast(r.detail?.pending ? 'Proposal sent.' : 'The accord is signed.'); ui.accord.clauses = []; }
      panelDirty = hudDirty = inspDirty = alertsDirty = true; map.dirtyBase = true;
      break;
    }
    case 'treaty': {
      const r = applyCommand(state, { civ: state.playerCiv, ...arg, type: 'treaty' });
      if (!r.ok) toast(r.reason, true); else toast(r.detail?.pending ? 'Proposal sent.' : 'Agreement signed.');
      panelDirty = inspDirty = alertsDirty = true; map.dirtyBase = true;
      break;
    }
    case 'opsCmd': {
      const ok = cmd(arg);
      if (ok && arg.type === 'ransom') toast('The ransom is paid. They are on their way home.');
      if (ok && arg.type === 'guard') toast(arg.on ? 'The company is stationed at home.' : 'The company stands down.');
      break;
    }
    case 'opsPlan': opsDraft.company = arg.company; openScreen('ops', true); break;
    case 'opsSet': Object.assign(opsDraft, arg); panelDirty = true; break;
    case 'opsLaunch': {
      const { company, kind, target, tech, site, char, cover, method } = opsDraft;
      if (cmd({ type: 'operation', company, kind, target, tech, site, char, cover, method })) toast('The company begins its preparations.');
      break;
    }
    case 'opsAcquire': Object.assign(opsDraft, { kind: 'knowledge', target: arg.target, tech: arg.tech }); panelDirty = true; $('#panel').scrollTop = 0; break;
    case 'formToggle': { const f = cui.form; const i = f.indexOf(arg.id); i >= 0 ? f.splice(i, 1) : f.push(arg.id); panelDirty = true; break; }
    case 'formCompany': if (cmd({ type: 'formCompany', members: [...cui.form] })) { cui.form = []; toast('A new company is founded.'); } break;
    case 'warAim': ui.aim = { prov: arg.prov, kind: arg.kind }; panelDirty = true; break; // WAR-AIM
    case 'peaceAim': ui.peace.aim = !ui.peace.aim; panelDirty = true; break;
    case 'declare': if (cmd({ type: 'declare', target: arg.target, objective: arg.objective, ...(arg.aim ? { aim: arg.aim } : {}) })) { toast('War is declared.', true); openScreen('war', true); } break;
    case 'expChoose': cmd({ type: 'expChoose', exp: arg.exp, option: arg.option }); break;
    case 'govSet': Object.assign(govDraft, arg); panelDirty = true; break;
    case 'polForce': { const p = polDraft.pending; if (p && cmd({ ...p, force: true })) { polDraft.pending = null; toast('The measure is carried.'); } break; }
    case 'polDrop': polDraft.pending = null; panelDirty = true; break;
    case 'civic': if (cmd({ type: 'civic', civic: arg.civic, replace: arg.replace })) { govDraft.replace = null; hudDirty = panelDirty = true; toast('The new institution takes root.'); } break;
    case 'reform': if (cmd({ type: 'reform', to: arg.to })) { govDraft.reform = false; hudDirty = panelDirty = true; toast('The realm is remade.'); } break;
    default: cmd({ type: a, ...arg });
  }
}

// ------------------------------------------------------------------ UX-01: selection and contextual orders
// The selection manager: which of your armies are selected (several at once), and the other
// selectable things (a fleet, surveyors, a company) through the inspector's selection.
function armySel() {
  if (ui.selArmy == null) return [];
  const ids = (ui.group || []).includes(ui.selArmy) ? ui.group : [ui.selArmy];
  return ids.filter(id => state.armies.some(a => a.id === id && a.civ === me().id));
}
function setArmies(ids, inspect = true) {
  ids = [...new Set(ids)].filter(id => state.armies.some(a => a.id === id && a.civ === me().id));
  ui.group = ids; ui.selArmy = ids[0] ?? null; map.selArmy = ui.selArmy; map.selArmies = new Set(ids);
  if (ids.length) { nui.selFleet = null; map.selFleet = null; }
  if (inspect && ids.length) select({ kind: 'army', id: ids[0] });
  updateHint(); inspDirty = true; pvKey = null;
}
// a plain click on anything else lets go of the armies and fleet that were waiting for orders
function releaseUnits() {
  ui.selArmy = null; ui.group = []; map.selArmy = null; map.selArmies = null;
  nui.selFleet = null; map.selFleet = null; map.preview = null; pvKey = null;
}
function selection() {
  return { armies: armySel(), fleet: nui.selFleet ?? null, explorer: sel && sel.kind === 'explorer' ? sel.id : null, company: sel && sel.kind === 'company' ? sel.id : null };
}
const hasOrders = (s) => s.armies.length || s.fleet != null || s.explorer != null || s.company != null;
// what the cursor is on: a marker, else the province, else the sea
function targetAt(x, y) {
  const hit = map.hitAt(x, y);
  if (hit && hit.kind !== 'explorer' && hit.kind !== 'company') return hit;
  const pid = map.provinceAt(x, y);
  if (pid !== null) return { kind: 'prov', id: pid };
  const sid = map.seaAt(x, y);
  return sid !== null ? { kind: 'sea', id: sid } : null;
}
// The command preview under the cursor: computed once per target (and per day), drawn by the map.
let pvKey = null, pvAct = null;
function previewAt(x, y, queue) {
  const s = selection();
  if (!hasOrders(s)) { map.preview = null; pvKey = null; return null; }
  const t = targetAt(x, y);
  if (!t) { map.preview = null; pvKey = null; return null; }
  const key = `${t.kind}:${t.id}:${queue}:${state.day}:${s.armies.join(',')}:${s.fleet}:${s.explorer}:${s.company}`;
  if (key !== pvKey) {
    pvKey = key; pvAct = contextAction(state, me(), s, t, queue);
    const pv = pvAct && pvAct.preview;
    map.preview = pvAct ? { ok: pvAct.ok, path: pv && pv.path, seaPath: pv && pv.seaPath, at: targetProvince(state, t), danger: pv && pv.intercept ? pv.intercept.map(id => state.armies.find(a => a.id === id)?.prov) : [] } : null;
  }
  return pvAct;
}
function actTip(a) {
  const head = `<div class="ctx-h ${a.ok ? '' : 'bad'}">${a.ok ? (a.icon || '➜') : '✕'} ${esc(a.label)}</div>`;
  if (!a.ok) return head + `<div class="ctx-why">${esc(a.why || 'Not possible now')}</div>`;
  const pv = a.preview;
  const facts = pv ? [pv.days ? `<span><i>Travel</i> ${Math.max(1, Math.ceil(pv.days))} days</span>` : '', pv.supply != null ? `<span><i>Supply</i> ${pv.supply}%</span>` : '', pv.risk ? `<span class="risk-${pv.risk.toLowerCase()}"><i>Risk</i> ${pv.risk}</span>` : ''].join('') : '';
  const notes = pv && pv.notes ? pv.notes.slice(0, 3).map(n => `<div class="ctx-note">${esc(n)}</div>`).join('') : '';
  const more = (a.alts || []).length ? `<div class="ctx-more">${TOUCH ? 'Long-press' : 'Hold right-click'} for ${a.alts.length} more · Shift to queue</div>` : '';
  return head + (facts ? `<div class="ctx-facts">${facts}</div>` : '') + notes + (a.confirm ? '<div class="ctx-note">Asks for confirmation</div>' : '') + more;
}
// Carry out a resolved action: an order through the shared command path, a window, or a review.
function runAction(act) {
  if (!act) return false;
  if (!act.ok) { toast(act.why || 'That cannot be done now.', true); return false; }
  if (act.confirm) { confirmWar(act); return false; }
  if (act.open) {
    if (act.open.plan) Object.assign(cui.exp, { company: act.open.plan.company, site: act.open.plan.site, open: true });
    if (act.open.armies) { setArmies(act.open.armies); return true; }
    if (act.open.decision != null) { decisionOpen = act.open.decision; lookAway = null; renderEvent(); return true; } // UX-04
    if (act.open.spell) { setTool({ kind: 'spell', spell: act.open.spell.id, army: act.open.spell.army ?? null }); updateHint(); return true; } // ASP-2
    if (act.open.tool) { setTool({ kind: act.open.tool.kind }); tool.from = act.open.tool.from; pvKey = null; updateHint(); return true; }
    if (act.open.screen) { openScreen(act.open.screen, true); if (act.open.civ != null) focusCiv(act.open.civ); }
    if (act.open.inspect) select({ kind: act.open.inspect.kind, id: act.open.inspect.id }, act.open.inspect.tab || null);
    return true;
  }
  for (const c of act.cmds || []) {
    const cc = c.type === 'explore' && c.explorer == null ? { ...c, explorer: bestExplorer(c.target)?.ex.id } : c;
    if (!cmd(cc)) return false;
  }
  const t = act.preview && act.preview.path ? act.preview.path[act.preview.path.length - 1] : null;
  if (t != null) map.ping = { prov: t, at: performance.now() };
  toast(`${act.label}${act.preview && act.preview.days ? ` · ${Math.max(1, Math.ceil(act.preview.days))} days` : ''}.`);
  pvKey = null;
  return true;
}
// Declaring war is never a side effect of a click: it is reviewed and confirmed on its own.
function confirmWar(act) {
  const c = act.cmds && act.cmds[0];
  if (!c) return;
  const m = me(), them = state.civs[c.target];
  const allies = state.civs.filter(x => x.alive !== false && x.id !== them.id && x.id !== m.id && hasTreaty(state, 'alliance', x.id, them.id));
  const obj = c.objective != null ? state.provinces[c.objective] : null;
  const box = $('#confirm');
  box.innerHTML = `<div class="confirm__card" role="dialog" aria-modal="true"><h2>Declare war on ${esc(them.name)}?</h2>
    <p>${obj ? `Objective: <b>${esc(obj.name)}</b>. ` : ''}Your strength ${Math.round(realmPower(state, m))} against theirs ${Math.round(realmPower(state, them))}${allies.length ? `, and their allies ${allies.map(x => esc(x.short)).join(', ')} may join them` : ''}.</p>
    <p class="muted">War ends treaties with them, weighs on the opinion of other courts and cannot be taken back. Moving armies never declares war; only this does.</p>
    <div class="confirm__b"><button class="btn" data-cf="no">Cancel</button><button class="btn danger" data-cf="yes">Declare war</button></div></div>`;
  box.hidden = false;
  box.onclick = (e) => { const b = e.target.closest('[data-cf]'); if (!b && e.target !== box) return; box.hidden = true; if (b && b.dataset.cf === 'yes') handle('declare', { target: c.target, objective: c.objective, ...(c.aim ? { aim: c.aim } : {}) }); };
}
// The menu of alternatives: right-click and hold (or long-press)
function openCtxMenu(x, y) {
  const s = selection(), t = targetAt(x, y);
  if (!t) return;
  const acts = contextActions(state, me(), s, t);
  if (!acts.length) return;
  const menu = $('#ctxmenu');
  // UX-04: with an army or fleet selected the order comes first, as given; otherwise the shortlist
  const orders = hasOrders(s);
  const sl = orders ? { top: acts.slice(0, 5), more: acts.slice(5), inspect: null } : shortlist(state, me(), acts);
  menu._acts = [...sl.top, ...sl.more, ...(sl.inspect ? [sl.inspect] : [])];
  menu._x = x; menu._y = y;
  const btn = (a, i, num) => `<button data-ctx="${i}" class="${a.ok ? '' : 'off'}" ${a.ok ? (a.note ? `title="${esc(a.note)}"` : '') : `title="${esc(a.why || '')}"`}><span class="ic">${a.ok ? (a.icon || '•') : '✕'}</span><span class="ctxmenu__l">${esc(a.label)}${a.ok ? '' : `<small>${esc(a.why || '')}</small>`}</span>${num ? `<kbd>${num}</kbd>` : ''}</button>`;
  const title = orders ? '' : menuTitle(t), facts = orders ? [] : menuFacts(state, me(), t);
  const head = title ? `<div class="ctxmenu__h">${sl.inspect ? `<button class="ctxmenu__insp" data-ctx="${menu._acts.length - 1}" title="Open the full view (Enter)">⌕ ${esc(title)}</button>` : esc(title)}${facts.length ? `<div class="ctxmenu__f">${facts.map(esc).join(' · ')}</div>` : ''}</div>` : '';
  const more = sl.more.length ? `<button class="ctxmenu__more" data-more="1">More (${sl.more.length})…</button><div class="ctxmenu__rest" hidden>${sl.more.map((a, i) => btn(a, sl.top.length + i, 0)).join('')}</div>` : '';
  menu.innerHTML = head + sl.top.map((a, i) => btn(a, i, i + 1)).join('') + more;
  menu.hidden = false;
  placeCtxMenu();
}
function placeCtxMenu() {
  const menu = $('#ctxmenu'), r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(menu._x, window.innerWidth - r.width - 8)) + 'px'; menu.style.top = Math.max(8, Math.min(menu._y, window.innerHeight - r.height - 8)) + 'px';
}
function pickCtx(i) {
  const a = $('#ctxmenu')._acts[i]; if (!a) return false;
  closeCtxMenu(); runAction(a); return true;
}
function closeCtxMenu() { const m = $('#ctxmenu'); if (m && !m.hidden) { m.hidden = true; return true; } return false; }
// Right-click (or long-press on touch): the contextual order
function orderOn(t, queue = false) {
  if (!t) return;
  const s = selection();
  if (!hasOrders(s)) {
    // UX-02: with nothing commanding selected, a right-click opens the object's interaction menu;
    // without a point to open it at (a key, a list), it does the menu's first thing
    const act = contextAction(state, me(), s, t);
    if (act && act.key === 'survey') runAction(act); else select(t);
    return;
  }
  runAction(contextAction(state, me(), s, t, queue));
}
function orderTarget(x, y, queue = false) {
  const t = targetAt(x, y);
  if (t && !hasOrders(selection())) { openCtxMenu(x, y); return; }
  orderOn(t, queue);
}
function menuTitle(t) {
  const m = me();
  if (t.kind === 'army') { const a = state.armies.find(x => x.id === t.id); return a ? `${a.name} · ${state.civs[a.civ].short}` : ''; }
  if (t.kind === 'garrison') return `Garrison of ${state.provinces[m.capital].name}`;
  const pid = t.kind === 'sea' ? null : (t.kind === 'prov' || t.kind === 'settlement' || t.kind === 'site') ? t.id : null;
  if (pid == null) return '';
  const p = state.provinces[pid];
  if (!m.knowledge[pid]) return 'Unknown land';
  const o = p.owner != null ? state.civs[p.owner] : null;
  return o ? (o.capital === pid && o !== m ? `${p.name} · seat of ${o.name}` : `${p.name} · ${o.short}`) : `${p.name} · unclaimed`;
}
// open a window on one realm: scroll its card into view and mark it for a moment
function focusCiv(id) {
  const c = state.civs[id]; if (!c) return;
  requestAnimationFrame(() => {
    const cards = [...document.querySelectorAll('#panel .card')];
    const card = cards.find(x => x.textContent.includes(c.name)) || cards.find(x => x.textContent.includes(c.short));
    if (card) { card.scrollIntoView({ block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1600); }
  });
}
function orderAt(pid) { orderOn({ kind: 'prov', id: pid }); }
function orderSea(sid) { orderOn({ kind: 'sea', id: sid }); }

// ------------------------------------------------------------------ UX-02: the outliner
// The realm's assets in one list at the right, always at hand: what needs you (situations), what
// you pinned, settlements, armies, fleets, adventurers and works under way. Left-click selects,
// right-click looks at it; each category folds, and can be sorted by name or by size.
const OL_SORTS = ['', 'name', 'size'];
const RANK_N = { Urgent: 3, Important: 2, Recommended: 1, Optional: 0 };
function olRows(m) {
  const sec = [];
  const U = uiStore();
  const pins = U.pins.map(k => { const [kind, id] = k.split(':'); return { kind, id: +id, k }; }).filter(x => objName(x));
  if (pins.length) sec.push({ id: 'pinned', label: 'Pinned', rows: pins.map(x => ({ k: x.k, name: objName(x), d: x.kind === 'army' ? 'Army' : x.kind === 'prov' ? 'Province' : x.kind, size: 0, unpin: true })) });
  const towns = settledProvinces(state, m).map(p => {
    const short = shortage(m, p.id), idle = idleWorkers(p), crowd = p.pop.civilians > housingCap(p);
    const [d, tone] = short ? ['Hungry', 'bad'] : p.stability < 35 ? ['Unrest', 'bad'] : idle < 0 ? ['Labour shortage', 'warn'] : crowd ? ['Overcrowded', 'warn']
      : p.settlement.upgrade ? ['Growing to ' + TIERS[p.settlement.upgrade.toTier].name.toLowerCase(), 'good'] : p.id === m.capital ? ['Capital', ''] : [TIERS[p.settlement.tier].name, ''];
    return { k: 'prov:' + p.id, name: p.name, d: `${d}${p.id === m.capital && d !== 'Capital' ? ' · capital' : ''}`, v: fmt(p.pop.civilians), size: p.pop.civilians, tone };
  });
  const adv0 = adviceNow().slice(0, 4);
  if (adv0.length) sec.push({ id: 'council', label: 'Council advice', rows: adv0.map(x => ({ k: 'advice|' + x.id, name: x.title, d: x.tag, v: '', size: RANK_N[x.tag], tone: TAG_TONE[x.tag] || '' })) });
  sec.push({ id: 'settlements', label: 'Settlements', rows: towns });
  const armies = state.armies.filter(a => a.civ === m.id).map(a => {
    const dest = a.path.length ? state.provinces[a.path[a.path.length - 1]] : null;
    const d = inBattle(state, a) ? 'In battle' : dest ? `To ${dest.name}` : a.stance ? stanceLine(state, a) : a.task?.kind === 'clear' ? 'Attacking a lair' : `Idle at ${state.provinces[a.prov].name}`;
    return { k: 'army:' + a.id, name: a.name, d, v: fmt(a.men), size: a.men, tone: inBattle(state, a) ? 'bad' : dest || a.stance ? '' : 'idle', army: true };
  });
  if (m.troops > 0) armies.unshift({ k: 'garrison:' + m.id, name: `Garrison of ${state.provinces[m.capital].name}`, d: 'Recruits and reserves', v: fmt(m.troops), size: m.troops, tone: '' });
  sec.push({ id: 'armies', label: 'Armies', rows: armies });
  const fleets = (state.fleets || []).filter(f => f.civ === m.id).map(f => ({ k: 'fleet:' + f.id, name: f.name, d: f.path?.length ? 'At sea' : 'In port', v: `${f.ships} ships`, size: f.ships || 0, tone: '' }));
  if (fleets.length) sec.push({ id: 'fleets', label: 'Fleets', rows: fleets });
  const adv = [];
  for (const c of state.companies.filter(c => c.civ === m.id && c.alive !== false && !c.disbanded)) {
    const exp = (state.expeditions || []).find(e => e.company === c.id && e.phase !== 'done');
    const pct = exp && exp.travelDays ? ` · ${Math.round(100 * Math.max(0, 1 - exp.daysLeft / exp.travelDays))}%` : '';
    const d = exp ? (exp.phase === 'site' ? `Exploring ${state.provinces[exp.site].name}${exp.decision ? ' · awaiting orders' : ''}` : exp.phase === 'home' ? `Coming home${pct}` : `To ${state.provinces[exp.site].name}${pct}`) : c.assignment ? (c.assignment.kind === 'guard' ? 'Standing guard' : 'On an operation') : 'Available';
    adv.push({ k: 'company:' + c.id, name: c.name, d, v: '', size: (c.members || []).length, tone: d === 'Available' ? 'idle' : '' });
  }
  for (const ex of state.explorers.filter(e => e.civ === m.id)) adv.push({ k: 'explorer:' + ex.id, name: ex.name, d: ex.task ? explorerDoing(state, ex) : 'Awaiting orders', v: '', size: 0, tone: ex.task ? '' : 'idle' });
  sec.push({ id: 'adventurers', label: 'Adventurers & surveyors', rows: adv });
  const works = [];
  for (const p of settledProvinces(state, m)) {
    for (const c of p.settlement.construction) works.push({ k: 'prov:' + p.id, name: BUILDINGS[c.type].label, d: `${p.name} · ${Math.ceil(c.daysLeft / 30)} mo`, v: Math.round(100 - 100 * c.daysLeft / c.total) + '%', size: c.daysLeft, tone: '' });
    if (p.settlement.upgrade) works.push({ k: 'prov:' + p.id, name: `${p.name} becomes a ${TIERS[p.settlement.upgrade.toTier].name.toLowerCase()}`, d: `${Math.ceil(p.settlement.upgrade.daysLeft / 30)} mo`, v: Math.round(100 - 100 * p.settlement.upgrade.daysLeft / p.settlement.upgrade.total) + '%', size: p.settlement.upgrade.daysLeft, tone: 'good' });
  }
  for (const [key, l] of Object.entries(state.links || {})) if (l.build && l.build.civ === m.id) {
    const [a, b] = key.split(/[-|,:]/).map(Number);
    works.push({ k: 'prov:' + a, name: `Road to level ${l.build.level}`, d: `${state.provinces[a]?.name} – ${state.provinces[b]?.name}`, v: Math.round(100 - 100 * l.build.daysLeft / l.build.total) + '%', size: l.build.daysLeft, tone: '' });
  }
  for (const ch of m.charters || []) works.push({ k: 'prov:' + ch.prov, name: `Charter: ${state.provinces[ch.prov].name}`, d: 'Claiming the land', v: '', size: 0, tone: '' });
  sec.push({ id: 'works', label: 'Construction', rows: works });
  return sec;
}
function renderOutliner() {
  const el = $('#ol-list'); if (!el || !state) return;
  const U = uiStore(), fold = (U.olFold ||= { works: false }), sort = (U.olSort ||= {});
  document.querySelector('.ol-sec[data-sec="situations"]')?.classList.toggle('folded', !!fold.situations);
  const html = olRows(me()).map(sec => {
    let rows = sec.rows.slice();
    if (sort[sec.id] === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort[sec.id] === 'size') rows.sort((a, b) => b.size - a.size);
    const selK = sel ? `${sel.kind}:${sel.id}` : null, armK = new Set(armySel().map(id => 'army:' + id));
    return `<section class="ol-sec ${fold[sec.id] ? 'folded' : ''}" data-sec="${sec.id}"><button class="ol-sec__h" data-olfold="${sec.id}"><i>▾</i><span>${sec.label}</span><em>${sec.rows.length || ''}</em>${sec.id !== 'pinned' && sec.rows.length > 1 ? `<small class="ol-sort" data-olsort="${sec.id}" title="Sort: as listed, by name, by size">${sort[sec.id] === 'name' ? 'A–Z' : sort[sec.id] === 'size' ? '#↓' : '≡'}</small>` : ''}</button>
      <div class="ol-rows">${rows.map(r => `<div class="ol-row ${r.tone || ''} ${r.k === selK || armK.has(r.k) ? 'on' : ''}" data-olk="${r.k}" title="Click to select · right-click to look at it"><span class="ol-n">${esc(r.name)}</span><span class="ol-v">${esc(r.v || '')}</span><span class="ol-d">${esc(r.d || '')}</span>${r.unpin ? `<button class="ol-x" data-olunpin="${r.k}" aria-label="Unpin">×</button>` : ''}</div>`).join('') || `<p class="ol-empty">${sec.id === 'works' ? 'Nothing being built' : sec.id === 'adventurers' ? 'No companies yet' : 'None'}</p>`}</div></section>`;
  }).join('');
  if (html !== el._html) { el._html = html; el.innerHTML = html; } // unchanged: leave the DOM (and a click in progress) alone
}
const olObj = (k) => { const [kind, id] = k.split(':'); return { kind, id: +id }; };
function bindOutliner() {
  const ol = $('#outliner');
  ol.addEventListener('click', (e) => {
    const U = uiStore();
    const f = e.target.closest('[data-olsort]');
    if (f) { const k = f.dataset.olsort; U.olSort[k] = OL_SORTS[(OL_SORTS.indexOf(U.olSort[k] || '') + 1) % OL_SORTS.length]; renderOutliner(); e.stopPropagation(); return; }
    const x = e.target.closest('[data-olunpin]');
    if (x) { U.pins = U.pins.filter(k => k !== x.dataset.olunpin); renderPins(); renderOutliner(); return; }
    const h = e.target.closest('[data-olfold]');
    if (h) { U.olFold[h.dataset.olfold] = !U.olFold[h.dataset.olfold]; renderOutliner(); return; }
    const r = e.target.closest('[data-olk]');
    if (r && r.dataset.olk.startsWith('advice|')) { const x = adviceNow().find(a => 'advice|' + a.id === r.dataset.olk); if (x) { handle(x.act.a, x.act.arg); if (window.innerWidth <= 760) toggleOutliner(true); } return; }
    if (r) {
      const o = olObj(r.dataset.olk);
      if (o.kind === 'army' && state.armies.some(a => a.id === o.id && a.civ === me().id)) { if (e.shiftKey) { const ids = armySel(); setArmies(ids.includes(o.id) ? ids.filter(i => i !== o.id) : [...ids, o.id]); } else setArmies([o.id]); }
      else { releaseUnits(); select(o); }
      if (window.innerWidth <= 760) { toggleOutliner(true); const at = whereOf(o); if (at != null) map.centerOn(at); } // on a phone (no right-click) the sheet gives way to the card, and the map goes there
      renderOutliner();
    }
  });
  ol.addEventListener('contextmenu', (e) => {
    const r = e.target.closest('[data-olk]'); if (!r) return;
    e.preventDefault();
    if (r.dataset.olk.startsWith('advice|')) { openScreen('council', true); return; }
    const at = whereOf(olObj(r.dataset.olk)); if (at != null) { map.centerOn(at); map.ping = { prov: at, at: performance.now() }; }
  });
  ol.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-olk]'); if (!r || r.dataset.olk.startsWith('advice|')) return; const at = whereOf(olObj(r.dataset.olk)); if (at != null) map.centerOn(at); });
  $('#ol-fold').addEventListener('click', () => toggleOutliner());
}
// A phone and a desktop window keep their own fold: an outliner left open on a wide screen
// would otherwise cover the whole map on a narrow one (QA).
const olPhone = () => window.innerWidth <= 760;
const olKey = () => (olPhone() ? 'olHiddenPhone' : 'olHidden');
function toggleOutliner(force) {
  const U = uiStore(), k = olKey(); U[k] = force ?? !U[k];
  document.body.classList.toggle('ol-hidden', !!U[k]);
  $('#ol-fold').textContent = U[k] ? '◂' : '▸';
}
let olWasPhone = null;
window.addEventListener('resize', () => {
  if (olWasPhone === olPhone() || !document.getElementById('ol-fold')) return;
  olWasPhone = olPhone(); toggleOutliner(uiStore()[olKey()] ?? olWasPhone);
});

// ------------------------------------------------------------------ UX-01: navigation
// Back and forward through what you have selected (Backspace / Alt+arrows, or the arrows on the
// card), pinned places and armies at the top left, search (/), and saved views of the map.
const nav = { hist: [], i: -1 };
let navMoving = false;
const sound = (name) => cue(name, +settings.sound || 0);
function navPush(s) {
  const k = `${s.kind}:${s.id}`;
  if (nav.hist[nav.i] === k) return;
  nav.hist = nav.hist.slice(0, nav.i + 1); nav.hist.push(k);
  if (nav.hist.length > 60) nav.hist.shift();
  nav.i = nav.hist.length - 1;
}
function whereOf(s) {
  if (!s) return null;
  if (s.kind === 'prov' || s.kind === 'settlement' || s.kind === 'site') return s.id;
  if (s.kind === 'army') return state.armies.find(a => a.id === s.id)?.prov ?? null;
  if (s.kind === 'explorer') return state.explorers.find(e => e.id === s.id)?.prov ?? null;
  if (s.kind === 'garrison') return state.civs[s.id]?.capital ?? null;
  if (s.kind === 'fleet') return (state.fleets || []).find(f => f.id === s.id)?.home ?? null;
  if (s.kind === 'company') { const e = (state.expeditions || []).find(x => x.company === s.id && x.phase !== 'done'); return e ? e.site : state.civs[state.playerCiv].capital; }
  return null;
}
function goTo(s, push = true) {
  if (!s) return;
  navMoving = !push;
  const mine = s.kind === 'army' && state.armies.some(a => a.id === s.id && a.civ === me().id);
  if (mine) setArmies([s.id]); else { releaseUnits(); select(s); }
  navMoving = false;
  const at = whereOf(s); if (at != null) map.centerOn(at);
}
function navStep(d) {
  let j = nav.i + d;
  while (j >= 0 && j < nav.hist.length) {
    const [kind, id] = nav.hist[j].split(':'); const s = { kind, id: +id };
    if (objName(s)) { nav.i = j; goTo(s, false); return true; }
    nav.hist.splice(j, 1); if (d < 0) j--; // gone (an army disbanded): skip it
  }
  toast(d < 0 ? 'Nothing further back.' : 'Nothing further forward.'); return false;
}
function objName(s) {
  if (s.kind === 'prov') return me().knowledge[s.id] ? state.provinces[s.id]?.name : null;
  if (s.kind === 'army') return state.armies.find(a => a.id === s.id)?.name || null;
  if (s.kind === 'fleet') return (state.fleets || []).find(f => f.id === s.id)?.name || null;
  if (s.kind === 'explorer') return state.explorers.find(e => e.id === s.id)?.name || null;
  if (s.kind === 'company') return state.companies.find(k => k.id === s.id)?.name || null;
  if (s.kind === 'garrison') return 'Garrison';
  if (s.kind === 'sea') return state.seas[s.id]?.name || null;
  return null;
}
// pins and saved views belong to the campaign, so they are kept with it (state.ui: not simulation)
const uiStore = () => (state.ui ||= { pins: [], views: [] });
function togglePin(s) {
  const P = uiStore().pins, k = `${s.kind}:${s.id}`, i = P.indexOf(k);
  if (i >= 0) P.splice(i, 1); else { P.push(k); if (P.length > 10) P.shift(); }
  renderPins(); renderSelCard(); renderOutliner();
}
const isPinned = (s) => !!s && uiStore().pins.includes(`${s.kind}:${s.id}`);
function renderPins() {
  const el = $('#pins'); if (!el || !state) return;
  const U = uiStore();
  el.innerHTML = `<button class="pin pin--tool" data-nav="search" title="Search provinces, armies, realms, techniques and people (/)">⌕</button>`
    + `<button class="pin pin--tool" data-nav="back" title="Back (Backspace or Alt+←)" ${nav.i > 0 ? '' : 'disabled'}>‹</button><button class="pin pin--tool" data-nav="fwd" title="Forward (Alt+→)" ${nav.i < nav.hist.length - 1 ? '' : 'disabled'}>›</button>`
    + U.views.map((v, i) => `<span class="pin view"><button data-nav="view" data-i="${i}" title="Return to this view of the map">☆ ${esc(v.name)}</button><button class="x" data-nav="unview" data-i="${i}" aria-label="Forget">×</button></span>`).join('')
    + `<button class="pin pin--tool" data-nav="saveview" title="Remember this view of the map">☆+</button>`;
}
function bindNav() {
  $('#pins').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]'); if (!b || !state) return;
    const a = b.dataset.nav, U = uiStore();
    if (a === 'search') openSearch();
    else if (a === 'back') navStep(-1);
    else if (a === 'fwd') navStep(1);
    else if (a === 'pin') { const [kind, id] = b.dataset.k.split(':'); goTo({ kind, id: +id }); }
    else if (a === 'unpin') { U.pins = U.pins.filter(k => k !== b.dataset.k); }
    else if (a === 'saveview') {
      const r = map.canvas.getBoundingClientRect(), c = map.toMap(r.left + r.width / 2, r.top + r.height / 2);
      const pid = map.provinceAt(r.left + r.width / 2, r.top + r.height / 2);
      U.views.push({ name: pid != null && me().knowledge[pid] ? state.provinces[pid].name : `View ${U.views.length + 1}`, x: c.x, y: c.y, scale: map.view.scale });
      if (U.views.length > 6) U.views.shift();
      toast('View remembered.');
    } else if (a === 'view') {
      const v = U.views[+b.dataset.i]; if (!v) return;
      const r = map.canvas.getBoundingClientRect();
      map.view.scale = v.scale; map.view.ox = r.width / 2 - v.x * v.scale; map.view.oy = r.height / 2 - v.y * v.scale;
    } else if (a === 'unview') U.views.splice(+b.dataset.i, 1);
    renderPins();
  });
  $('#search').addEventListener('input', () => renderSearch());
  $('#search').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSearch(); e.stopPropagation(); }
    if (e.key === 'Enter') { const f = $('#search-r [data-sr]'); if (f) f.click(); }
  });
  $('#search-r').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sr]'); if (!b) return;
    const r = searchHits[+b.dataset.sr]; closeSearch(); if (r) r.go();
  });
}
let searchHits = [];
function openSearch() { const w = $('#searchbox'); w.hidden = false; const i = $('#search'); i.value = ''; renderSearch(); i.focus(); }
function closeSearch() { $('#searchbox').hidden = true; $('#search').blur(); }
function renderSearch() {
  const q = $('#search').value.trim().toLowerCase(), m = me(), out = [];
  if (q.length >= 1) {
    const hit = (t) => t && t.toLowerCase().includes(q);
    for (const p of state.provinces) if (m.knowledge[p.id] && hit(p.name)) out.push({ t: p.name, k: p.owner != null ? `Province · ${state.civs[p.owner].short}` : 'Province', go: () => goTo({ kind: 'prov', id: p.id }) });
    for (const a of state.armies) if ((a.civ === m.id || m.knowledge[a.prov]) && hit(a.name + ' ' + state.civs[a.civ].short)) out.push({ t: `${a.name}`, k: `Army · ${state.civs[a.civ].short}`, go: () => goTo({ kind: 'army', id: a.id }) });
    for (const c of state.civs) if (c.id !== m.id && c.alive !== false && state.provinces.some(p => p.owner === c.id && m.knowledge[p.id]) && hit(c.name + ' ' + c.short)) out.push({ t: c.name, k: 'Realm', go: () => { goTo({ kind: 'prov', id: c.capital }); openScreen('diplomacy', true); } });
    for (const [id, T] of Object.entries(TECHS)) if ((m.known[id] || FIELDS.some(f => m.research[f].offers.includes(id))) && hit(T.label)) out.push({ t: T.label, k: m.known[id] ? 'Technique · known' : 'Technique · on offer', go: () => openScreen('knowledge', true) });
    for (const c of state.characters) if (c.civ === m.id && c.health !== 'dead' && hit(c.name)) out.push({ t: c.name, k: 'Adventurer', go: () => openScreen('companies', true) });
    for (const [id, I] of Object.entries(INSTITUTIONS)) if (m.institutions?.[id] && hit(I.label)) out.push({ t: I.label, k: 'Institution', go: () => openScreen('realm', true) });
    for (const [id, S] of Object.entries(SCREENS)) if (hit(S.label)) out.push({ t: S.label, k: 'Window', go: () => openScreen(id, true) });
  }
  searchHits = out.slice(0, 12);
  $('#search-r').innerHTML = searchHits.map((r, i) => `<button data-sr="${i}"><b>${esc(r.t)}</b><small>${esc(r.k)}</small></button>`).join('') || (q ? '<p class="muted small">Nothing by that name.</p>' : '<p class="muted small">Type a province, army, realm, technique, adventurer, institution or window.</p>');
}

// ------------------------------------------------------------------ UX-01: building on the map
// The road tool (T, or the Roads button): click where the road starts, hover where it should go
// for the route, its cost, time and what it changes, click to review and build. Esc or a
// right-click puts the tool away. The plan is the simulation's (roadPlan); each segment is built
// with the ordinary buildLink command.
let tool = null;
function setTool(t) {
  tool = t; map.preview = null; pvKey = null;
  document.body.classList.toggle('tool-road', !!tool && tool.kind === 'road');
  const b = $('#tool-road'); if (b) b.classList.toggle('on', !!tool && tool.kind === 'road');
  if (tool && tool.kind === 'road') { releaseUnits(); toast('Roads: click the province where the road starts.'); }
  if (tool && tool.kind === 'doom') { releaseUnits(); toast(`${GREAT_WORKS[tool.work].label}: choose the target.`); }
  if (tool && tool.kind === 'spell') { releaseUnits(); toast(`${SPELLS[tool.spell].label}: click ${SPELL_TARGET[SPELLS[tool.spell].target]}.`); }
  updateHint();
}
function roadTip(plan) {
  if (plan.why && !plan.path) return `<div class="ctx-h bad">✕ Road</div><div class="ctx-why">${esc(plan.why)}</div>`;
  const n = plan.segs.filter(x => x.to && !x.why).length;
  const head = `<div class="ctx-h ${plan.why ? 'bad' : ''}">${plan.why ? '✕' : '⚒'} ${n ? `Raise ${n} link${n > 1 ? 's' : ''} to level ${plan.level}` : 'Road'} · ${plan.path.length - 1} step${plan.path.length > 2 ? 's' : ''}</div>`;
  return head + (plan.why ? `<div class="ctx-why">${esc(plan.why)}</div>` : '') + (n ? `<div class="ctx-facts"><span><i>Cost</i> ${esc(costLine(plan.cost))}</span><span><i>Works</i> ${plan.days} d</span><span><i>Travel</i> ${plan.before} → ${plan.after} d</span><span><i>Supply</i> ×${plan.supplyBefore} → ×${plan.supplyAfter}</span></div><div class="ctx-more">Click to review and build · Esc to put the tool away</div>` : '');
}
function roadReview(plan) {
  const m = me(), P = state.provinces;
  const rows = plan.segs.map(x => `<tr><td>${esc(P[x.a].name)} → ${esc(P[x.b].name)}</td><td>${x.to ? `${esc(INFRA.names[x.level])} → <b>${esc(INFRA.names[x.to])}</b>` : esc(INFRA.names[x.level])}</td><td class="muted">${x.why ? `<span class="down">${esc(x.why)}</span>` : x.skip ? esc(x.skip) : `${esc(costLine(x.cost))} · ${x.days} d`}</td></tr>`).join('');
  const box = $('#confirm');
  box.innerHTML = `<div class="confirm__card road" role="dialog" aria-modal="true"><h2>Road from ${esc(P[plan.path[0]].name)} to ${esc(P[plan.path.at(-1)].name)}</h2>
    <table class="road__t"><tr><th>Requirement</th><th>Estimate</th></tr>
      ${Object.entries(plan.cost).map(([k, v]) => `<tr><td>${esc(goodName(k))}</td><td class="${(m.stock[k] ?? 0) < v ? 'down' : ''}">${fmt(v)} <span class="muted">of ${fmt(Math.floor(m.stock[k] ?? 0))}</span></td></tr>`).join('')}
      <tr><td>Construction</td><td>${plan.days} days</td></tr><tr><td>Travel time</td><td>${plan.before} → ${plan.after} days</td></tr>
      <tr><td>Transport capacity</td><td>×${plan.supplyBefore} → ×${plan.supplyAfter}</td></tr><tr><td>Upkeep</td><td>+${plan.upkeep} gold a year</td></tr></table>
    <details><summary class="small">The ${plan.segs.length} links on the route</summary><table class="road__t small">${rows}</table></details>
    ${plan.why ? `<p class="why">${esc(plan.why)}</p>` : ''}
    <div class="confirm__b"><button class="btn" data-cf="no">Cancel</button><button class="btn solid" data-cf="yes" ${plan.why ? 'disabled' : ''}>Build</button></div></div>`;
  box.hidden = false;
  box.onclick = (e) => {
    const b = e.target.closest('[data-cf]'); if (!b && e.target !== box) return; if (b && b.disabled) return;
    box.hidden = true;
    if (b && b.dataset.cf === 'yes') {
      let n = 0; for (const c of plan.cmds) { if (!cmd(c)) break; n++; }
      if (n) { toast(`Road works begin on ${n} link${n > 1 ? 's' : ''}: ${plan.days} days.`); map.ping = { prov: plan.path.at(-1), at: performance.now() }; map.dirtyBase = true; }
      tool = { kind: 'road', from: null }; map.preview = null; updateHint();
    }
  };
}
function roadHover(x, y) {
  const pid = map.provinceAt(x, y);
  if (pid === null || !tool) { map.preview = null; return null; }
  if (tool.from == null) { map.preview = { ok: true, at: pid }; return null; }
  const key = `road:${tool.from}:${pid}:${state.day}`;
  if (key !== pvKey) {
    pvKey = key; pvAct = roadPlan(state, me(), tool.from, pid);
    map.preview = pvAct.path ? { ok: !pvAct.why, path: pvAct.path, at: pid } : { ok: false, at: pid };
  }
  return pvAct;
}
function roadClick(x, y) {
  const pid = map.provinceAt(x, y);
  if (pid === null) return;
  if (tool.from == null || pid === tool.from) {
    const p = state.provinces[pid];
    if (p.owner !== me().id) { toast(`${me().knowledge[pid] ? p.name : 'That land'}: start the road on your own land.`, true); return; }
    tool.from = pid; pvKey = null; updateHint(); return;
  }
  const plan = roadPlan(state, me(), tool.from, pid);
  if (!plan.path) { toast(plan.why, true); return; }
  roadReview(plan);
}

// ASP-2: the spell tool. Choose a spell in the spellbook (or from a right-click), then click its target
// on the map, as for an order. The Arcane Gateway takes two clicks: the army, then the town.
const SPELL_TARGET = { own_town: 'a town of yours', land: 'land your realm knows', any: 'any province', own_army: 'an army of yours', enemy_army: 'an enemy army at war with you', enemy_town: 'an enemy town at war with you' };
function spellTarget(x, y) {
  const S = SPELLS[tool.spell], hit = map.hitAt(x, y), pid = map.provinceAt(x, y);
  const armyT = S.target === 'own_army' || S.target === 'enemy_army';
  if (tool.army != null) return { army: tool.army, to: pid };
  if (armyT) return hit && hit.kind === 'army' ? { army: hit.id } : pid != null ? { army: (state.armies.find(a => a.prov === pid && (S.target === 'own_army' ? a.civ === me().id : a.civ !== me().id)) || {}).id } : {};
  const tp = hit && (hit.kind === 'settlement' || hit.kind === 'prov') ? hit.id : pid;
  return { prov: tp };
}
function spellHover(x, y) {
  const t = spellTarget(x, y), S = SPELLS[tool.spell];
  if (tool.army != null) {
    const why = t.to == null ? 'Choose a town of yours' : whyNotCast(state, me(), tool.spell, t);
    return { spell: true, ok: !why, why, label: `${S.label} to ${t.to != null ? state.provinces[t.to].name : '…'}` };
  }
  let why = whyNotCast(state, me(), tool.spell, t);
  if (S.second && !why) why = null;
  else if (S.second && why && why.startsWith('Choose another town')) why = null; // the army is fine: the gate's far end comes next
  return { spell: true, ok: !why, why, label: S.label };
}
function spellTip(v) {
  return `<div class="ctx-h ${v.ok ? '' : 'bad'}">${v.ok ? SPELLS[tool.spell].icon : '✕'} ${esc(v.label)} · ${esc(costText(tool.spell, state, me()))}</div>${v.why ? `<div class="ctx-why">${esc(v.why)}</div>` : '<div class="ctx-more">Click to cast · Esc to stop</div>'}`;
}
// ASP-3: the doom tool: a finished doom weapon is aimed like a spell, at a province of a realm at war with you
function doomHover(x, y) {
  const pid = map.provinceAt(x, y), D = GREAT_WORKS[tool.work];
  const why = pid == null ? 'Choose a province' : whyNotUnleash(state, me(), tool.work, pid);
  return { doom: true, ok: !why, why, label: `${D.label}${pid != null ? ' on ' + state.provinces[pid].name : ''}` };
}
function doomTip(v) {
  const D = GREAT_WORKS[tool.work];
  return `<div class="ctx-h bad">${v.ok ? D.icon : '✕'} ${esc(v.label)}</div>${v.why ? `<div class="ctx-why">${esc(v.why)}</div>` : `<div class="ctx-why">${esc(D.strike)}</div><div class="ctx-more">Click to unleash · Esc to stand down</div>`}`;
}
function doomClick(x, y) {
  const pid = map.provinceAt(x, y), D = GREAT_WORKS[tool.work];
  const why = pid == null ? 'Choose a province' : whyNotUnleash(state, me(), tool.work, pid);
  if (why) { toast(why, true); return; }
  if (cmd({ type: 'unleash', work: tool.work, prov: pid })) {
    toast(`${D.label} is unleashed on ${state.provinces[pid].name}.`);
    map.ping = { prov: pid, at: performance.now() };
    map.dirtyBase = true; hudDirty = panelDirty = inspDirty = true;
    setTool(null);
  }
}
function spellClick(x, y) {
  const S = SPELLS[tool.spell], t = spellTarget(x, y);
  if (S.second && tool.army == null) {
    const why = whyNotCast(state, me(), tool.spell, t);
    if (why && !why.startsWith('Choose another town')) { toast(why, true); return; }
    tool.army = t.army; updateHint(); return;
  }
  const why = whyNotCast(state, me(), tool.spell, t);
  if (why) { toast(why, true); return; }
  if (cmd({ type: 'cast', spell: tool.spell, ...t })) {
    toast(`${S.label} is cast.`);
    const at = t.to ?? t.prov ?? state.armies.find(a => a.id === t.army)?.prov;
    if (at != null) map.ping = { prov: at, at: performance.now() };
    map.dirtyBase = true; hudDirty = panelDirty = inspDirty = true;
    setTool(null);
  }
}

// Control groups: Shift+1–9 (or Ctrl+1–9 where the browser allows) stores the selected armies, the digit recalls them (twice: the camera follows)
const groups = {};
let lastGroupKey = { k: null, t: 0 };
function groupKey(n, store) {
  if (store) { const ids = armySel(); if (!ids.length) { toast('Select armies first, then Shift+' + n + ' (or Ctrl+' + n + ').', true); return true; } groups[n] = ids; toast(`Group ${n}: ${ids.length} ${ids.length > 1 ? 'armies' : 'army'}.`); return true; }
  const ids = (groups[n] || []).filter(id => state.armies.some(a => a.id === id && a.civ === me().id));
  if (!ids.length) return false;
  setArmies(ids);
  const now = performance.now();
  if (lastGroupKey.k === n && now - lastGroupKey.t < 450) { const a = state.armies.find(x => x.id === ids[0]); map.centerOn(a.prov); }
  lastGroupKey = { k: n, t: now };
  return true;
}

function bindMap() {
  const c = map.canvas;
  let down = null, moved = false, longT = null, holdT = null, lastClick = { t: 0, id: null };
  const pointers = new Map();
  c.addEventListener('contextmenu', (e) => { e.preventDefault(); });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctxmenu')) closeCtxMenu(); }, true);
  $('#ctxmenu').addEventListener('click', (e) => {
    if (e.target.closest('[data-more]')) { const m = $('#ctxmenu'); m.querySelector('.ctxmenu__rest').hidden = false; e.target.closest('[data-more]').remove(); placeCtxMenu(); return; }
    const b = e.target.closest('[data-ctx]'); if (!b) return;
    pickCtx(+b.dataset.ctx);
  });
  c.addEventListener('pointerdown', (e) => {
    c.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    down = { x: e.clientX, y: e.clientY, button: e.button, type: e.pointerType, shift: e.shiftKey }; moved = false;
    clearTimeout(longT); clearTimeout(holdT);
    if (e.pointerType === 'touch' && pointers.size === 1) {
      // long-press: the contextual order; hold on longer for the alternatives
      longT = setTimeout(() => { if (down && !moved) { down.longed = true; holdT = setTimeout(() => { if (down && !moved) { openCtxMenu(down.x, down.y); down.menu = true; } }, 450); } }, 450);
    }
    if (e.pointerType === 'mouse' && e.button === 2 && !tool) holdT = setTimeout(() => { if (down && !moved) { openCtxMenu(down.x, down.y); down.menu = true; } }, 450);
  });
  c.addEventListener('pointermove', (e) => {
    const tipEl = $('#maptip');
    if (pointers.has(e.pointerId)) {
      const prev = pointers.get(e.pointerId);
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { moved = true; clearTimeout(longT); clearTimeout(holdT); }
      if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (d0 > 0) map.zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, d1 / d0);
      } else if (down && down.type === 'mouse' && down.button === 0 && !settings.dragPan && !tool) {
        // left-drag on the map: a selection box for your armies
        if (moved) map.box = { x0: down.x, y0: down.y, x1: e.clientX, y1: e.clientY };
      } else map.pan(e.clientX - prev.x, e.clientY - prev.y);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tipEl.hidden = true;
      return;
    }
    const hit = map.hitAt(e.clientX, e.clientY);
    const pid = map.provinceAt(e.clientX, e.clientY);
    const sea = hit || pid !== null ? null : map.seaAt(e.clientX, e.clientY);
    map.hover = hit ? null : pid;
    map.hoverObj = hit;
    map.hoverSea = sea;
    const road = tool ? (tool.kind === 'doom' ? doomHover(e.clientX, e.clientY) : tool.kind === 'spell' ? spellHover(e.clientX, e.clientY) : roadHover(e.clientX, e.clientY)) : null;
    const act = tool ? null : previewAt(e.clientX, e.clientY, e.shiftKey);
    c.style.cursor = act ? (act.ok ? 'pointer' : 'not-allowed') : hit || sea !== null ? 'pointer' : 'crosshair';
    if (pid === null && !hit && sea === null) { tipEl.hidden = true; return; }
    const r = map.canvas.getBoundingClientRect();
    const plain = hit ? map.objTooltip(hit) : sea !== null ? map.seaTooltip(sea) : map.tooltip(pid);
    tipEl.innerHTML = road ? `${road.doom ? doomTip(road) : road.spell ? spellTip(road) : roadTip(road)}<div class="ctx-what">${esc(plain)}</div>` : act ? `${actTip(act)}<div class="ctx-what">${esc(plain)}</div>` : esc(plain);
    tipEl.classList.toggle('ctx', !!(act || road));
    if (tool) c.style.cursor = 'cell';
    tipEl.hidden = false;
    // beside the cursor, flipping above or to the left when it would run under the bars at the edges
    let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
    if (y + tipEl.offsetHeight > r.height - 56) y = e.clientY - r.top - tipEl.offsetHeight - 12;
    if (x + tipEl.offsetWidth > r.width - 8) x = e.clientX - r.left - tipEl.offsetWidth - 12;
    tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    clearTimeout(longT); clearTimeout(holdT);
    if (down && map.box && pointers.size === 0) {
      const b = map.box; map.box = null;
      const ids = map.hitsIn('army', b.x0, b.y0, b.x1, b.y1).filter(id => state.armies.some(a => a.id === id && a.civ === me().id));
      if (ids.length) setArmies(down.shift ? [...armySel(), ...ids] : ids);
      else if (!down.shift) toast('No armies of yours in that box. Drag with the middle or right button to move the map.', true);
    } else if (down && !moved && !down.menu && pointers.size === 0) {
      if (tool) { if (down.button === 2 || (down.type === 'touch' && down.longed)) setTool(null); else if (tool.kind === 'doom') doomClick(e.clientX, e.clientY); else if (tool.kind === 'spell') spellClick(e.clientX, e.clientY); else roadClick(e.clientX, e.clientY); }
      else if (down.type === 'touch' && down.longed) orderTarget(down.x, down.y);
      else if (down.button === 2) orderTarget(e.clientX, e.clientY, e.shiftKey);
      else if (down.button === 0) {
        const hit = map.hitAt(e.clientX, e.clientY);
        const mine = hit && hit.kind === 'army' && state.armies.some(a => a.id === hit.id && a.civ === me().id);
        const now = performance.now();
        if (mine && e.shiftKey) {
          // Shift+click adds an army to the selection, or takes it out
          const cur = armySel();
          setArmies(cur.includes(hit.id) ? cur.filter(x => x !== hit.id) : [...cur, hit.id], false);
          if (!armySel().length) select(null);
        } else if (mine && lastClick.id === hit.id && now - lastClick.t < 380) {
          // double-click: every army of yours in view
          const r = c.getBoundingClientRect();
          setArmies([hit.id, ...map.hitsIn('army', r.left, r.top, r.right, r.bottom).filter(id => state.armies.some(a => a.id === id && a.civ === me().id))]);
          toast(`${armySel().length} armies selected.`);
        } else if (hit) { if (mine) setArmies([hit.id]); else { releaseUnits(); select(hit); } }
        else {
          releaseUnits();
          const pid = map.provinceAt(e.clientX, e.clientY);
          const sea = pid === null ? map.seaAt(e.clientX, e.clientY) : null;
          if (pid !== null) select({ kind: 'prov', id: pid });
          else if (sea !== null) select({ kind: 'sea', id: sea });
          else select(null);
        }
        lastClick = { t: now, id: mine ? hit.id : null };
      }
    }
    if (pointers.size === 0) down = null;
  };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); down = null; map.box = null; clearTimeout(longT); clearTimeout(holdT); });
  c.addEventListener('pointerleave', () => { map.hover = null; map.hoverObj = null; map.hoverSea = null; map.preview = null; pvKey = null; $('#maptip').hidden = true; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); map.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  c.addEventListener('auxclick', (e) => e.preventDefault());
}

// Read-only handle for automated playtests and the browser console.
window.__aos = {
  get state() { return state; }, get map() { return map; },
  select(pid) { select({ kind: 'prov', id: pid }); map.centerOn(pid); },
  inspect(kind, id) { select({ kind, id }); },
  get sel() { return sel; },
  order(pid) { orderAt(pid); },
  cmd(c) { return cmd(c); },
  screen(id) { openScreen(id); },
  load(text) { return loadText(text); },
};

boot();
