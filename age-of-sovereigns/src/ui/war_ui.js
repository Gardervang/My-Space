import { rc, RC } from './input.js';
// Prototype D panels: armies, wars and peace, diplomacy and trade contracts.
// Pure rendering helpers: they read state and return HTML with data-act buttons that
// main.js routes to validated commands. All acceptance previews use the same utility
// functions the AI uses to decide, so what you see is why they answer as they do.

import { absorbable } from '../sim/diffusion.js';
import { INTERESTS, CAPS, ORDER, interestView, beliefsAboutView, believes, confidenceText } from '../sim/order.js';
import { SIT, STANCES, KINDS, openSituations, whyNotInitiative, balance } from '../sim/situations.js';
import { accordsOf, clauseText, accordName, CLAUSES, ACCORD, whyNotAccord, whyNotClause, accordUtility } from '../sim/accords.js';
import { WAR, DIPLO, GOODS, LABEL, TERRAIN, TIERS, MARKET, AUTHORITIES, CIVICS, TECHS, BRANCHES } from '../sim/data.js';
import { formatDate, settledProvinces } from '../sim/sim.js';
import { foreignRate, standingOf, CREDIT } from '../sim/credit.js';
import {
  armiesOf, armiesIn, armyPower, menQuality, gunsWork, canField, availableDead, gunCost, whyNotMuster, whyNotMove,
  whyNotDisband, whyNotPlan, armyPath, pathDays, warsOf, sideOf, other, warScore, scoreFor, cedable, demandCost,
  whyNotPeace, peaceUtility, opponentLeader, whyNotDeclare, warObjectives, atWar, hasTreaty, truceUntil,
  armySupply, sustainedHere, battleAt, controller, garrison, inBattle, baseExp, realmPower, stepDays,
  attritionHere, isSeaLeg, musterCost, armyCap, armyCapParts, exhaustionStage, exhaustionGain, demandAllowance, bestDemand,
  EXHAUSTION_STAGES, vassalCost,
} from '../sim/war.js';
import { lineText } from '../sim/battle.js';
import { AIMS, AIM, aimsFor, defaultAim, declareAuthority, aimText, warAim, aimCost, tributeOf } from '../sim/war_aims.js';
import { assessment } from './battle_ui.js';
import { supplyOf } from '../sim/attrition.js';
import { commanderOf, leadership, tactics, delayRounds, whyNotCommand, COMMAND } from '../sim/command.js';
import { UNITS, UNIT_ORDER, whyNotUnit, mixText, syncMix, mixUpkeep } from '../sim/units.js';
import { DISTINCTIONS, renownQ } from '../sim/renown.js';
import { ARMOUR, ENCHANT, patternOf, patternStats, whyNotPattern, isPlain } from '../sim/patterns.js';
import { hiddenTech } from '../sim/catalogue.js';
import { unionOffers, unionsBlock, unionDesigner, dynastyBlock, summitsBlock } from './unions_ui.js';
import { claimOn } from '../sim/dynasty.js';
import {
  opinionFactors, opinionOf, trustOf, fearOf, diploCapacity, diploUsed, treatiesOf, partner, marketBoard, accordHooks,
  whyNotTreaty, treatyUtility, tradeRoute,
} from '../sim/diplo.js';
import { pathProfile, permits } from '../sim/paths.js';
import { fleetsBlock, seaBattleLines } from './navy_ui.js';
import { doctrineOf, DOCTRINE, TARGETS, LESSONS, LESSON_YEARS, lessonTechs } from '../sim/doctrine.js';
import { magePool, scholarFactor } from '../sim/specialists.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');
const bar = (frac, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const factorsTip = (f) => esc(`<table>${f.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${v > 0 ? '+' : ''}${v}</td></tr>`).join('')}</table>`);
function verdict(ev, yes = 'They would accept', no = 'They would refuse') {
  const top = ev.factors.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(' · ');
  return `<p class="small ${ev.accept ? 'up' : 'down'}" data-tip="${factorsTip(ev.factors)}">${ev.accept ? yes : no} (${ev.u > 0 ? '+' : ''}${ev.u}): <span class="muted">${esc(top)}</span></p>`;
}

// UI drafts (not saved)
export const ui = { selArmy: null, peace: { war: null, cede: [], gold: 0, mode: 'demand' }, trade: { to: null, good: 'food', qty: 6000, sell: false }, muster: null,
  accord: { with: [], clauses: [], add: 'nap', p: { by: null, to: null, good: 'food', qty: 6000, price: 0, gold: 100, once: false, tech: null, what: 'dead', prov: null } } };

// ------------------------------------------------------------------ province panel pieces
export function provinceWarBlock(state, p) {
  const m = state.civs[state.playerCiv];
  let h = '';
  const here = armiesIn(state, p.id).filter(a => a.civ === m.id || m.knowledge[p.id] > 0);
  if (p.occupier != null) h += `<p class="note ${p.owner === m.id ? 'bad' : ''}">Occupied by ${esc(state.civs[p.occupier].short)}. ${p.owner === m.id ? 'It yields you no taxes or production until it is freed or a treaty gives it away.' : 'Occupation is not ownership: only a treaty transfers it.'}</p>`;
  if (p.siege) {
    const who = state.civs[p.siege.civ];
    h += `<p class="small">${p.occupier != null && p.siege.civ !== p.occupier ? 'Liberation' : 'Siege'} by <b>${esc(who.short)}</b>: ${Math.floor(p.siege.progress)} / ${p.siege.need}${p.settlement ? ` · garrison ${n0(garrison(state, p))}` : ''}</p>${bar(p.siege.progress / p.siege.need, 'warn')}`;
  }
  const b = battleAt(state, p.id);
  if (b) h += `<p><button class="btn" ${act('openBattle', { prov: p.id })}>Open the Battle Inspector</button></p>`;
  if (b) h += `<p class="note bad">Battle raging (day ${b.day + 1}). Morale: attackers ${Math.round(b.morale.att)}, defenders ${Math.round(b.morale.def)}.</p>${b.sec ? `<p class="small">Attackers: ${lineText(b, 'att')}<br>Defenders: ${lineText(b, 'def')}</p>` : ''}${b.det && b.day === 0 ? `<p class="small muted">Detection: the attackers see the enemy as ${b.det.att}, the defenders as ${b.det.def}.</p>` : ''}`;
  const selA = ui.selArmy != null ? state.armies.find(x => x.id === ui.selArmy && x.civ === m.id) : null;
  if (selA && selA.prov !== p.id) h += `<h3>Assessment for the ${esc(selA.name)}</h3><ul class="small assess">${assessment(state, selA, p.id).map(t => `<li>${t}</li>`).join('')}</ul>`;
  if (here.length) {
    h += '<h3>Armies here</h3>';
    for (const a of here) {
      const c = state.civs[a.civ];
      h += `<div class="row">${chip(c)}<span class="small">${esc(a.name)} · ${n0(a.men)} soldiers${a.dead ? ` · ${n0(a.dead)} raised dead` : ''}${a.guns ? ` · ${a.guns} batter${a.guns > 1 ? 'ies' : 'y'}` : ''}${a.civ === m.id ? '' : ` · strength ~${Math.round(armyPower(state, a) / 50) * 50}`}</span>
        ${a.civ === m.id ? `<button class="btn ${ui.selArmy === a.id ? 'solid' : ''}" ${act('selArmy', { id: a.id })}>${ui.selArmy === a.id ? 'Selected' : 'Select'}</button>` : ''}</div>`;
    }
  }
  const sel = state.armies.find(a => a.id === ui.selArmy && a.civ === m.id);
  if (sel && sel.prov !== p.id) {
    const why = whyNotMove(state, m, sel, p.id);
    const path = why ? null : armyPath(state, m, sel.prov, p.id);
    h += `<div class="row"><button class="btn solid" ${act('march', { army: sel.id, to: p.id })} ${why ? 'disabled' : ''}>March the ${esc(sel.name)} here</button>${path ? `<span class="small muted">${pathDays(state, sel, path)} days · ${path.length - 1} provinces</span>` : ''}</div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  }
  return h;
}

export function foreignBlock(state, p) {
  const m = state.civs[state.playerCiv], owner = state.civs[p.owner];
  let h = `<h3>Foreign realm</h3><p class="small">${esc(owner.name)} holds ${esc(p.name)}${p.settlement ? ` as a ${TIERS[p.settlement.tier].name.toLowerCase()}` : ' as frontier land'}. Land changes hands only by treaty: occupation in war is bargaining evidence, not ownership.</p>`;
  if (atWar(state, m.id, owner.id)) {
    const w = warsOf(state, m.id).find(x => x.att.includes(owner.id) || x.def.includes(owner.id));
    if (w && w.goal.prov === p.id) h += '<p class="small">This is the war objective.</p>';
    return h;
  }
  // WAR-AIM: name what the war is for; the aim shapes what the peace can ask
  const aims = aimsFor(state, m, owner.id, p.id);
  if (ui.aim?.prov !== p.id || aims.find(a => a.kind === ui.aim.kind)?.why) ui.aim = { prov: p.id, kind: defaultAim(state, m, owner.id, p.id) };
  const kind = ui.aim.kind;
  h += `<div class="chips" aria-label="War aim">${aims.map(a => `<button class="chip pick ${a.kind === kind ? 'on' : ''}" ${a.why ? 'disabled' : act('warAim', { prov: p.id, kind: a.kind })} data-tip="${esc(`<b>${AIMS[a.kind].label}</b><p class='small'>${AIMS[a.kind].desc}</p>${a.why ? `<p class='small muted'>${a.why}</p>` : ''}`)}">${esc(AIMS[a.kind].label)}</button>`).join('')}</div>`;
  const why = whyNotDeclare(state, m, owner.id, p.id, kind);
  const pact = hasTreaty(state, 'nap', m.id, owner.id);
  const fake = { def: [owner.id], goal: { prov: p.id }, aim: { kind } };
  h += `<div class="row"><button class="btn danger" ${act('declare', { target: owner.id, objective: p.id, aim: kind })} ${why ? 'disabled' : ''}>Declare war ${esc(aimText(state, fake))}</button><span class="small muted">${declareAuthority(WAR.declareAuthority, kind)} Authority</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  if (pact && !why) h += `<p class="note bad">You have a non-aggression pact with ${esc(owner.short)}. Declaring breaks it: every court's trust in you falls by ${-WAR.breachTrust} and legitimacy by ${-WAR.breachLegitimacy}.</p>`;
  return h;
}

// ------------------------------------------------------------------ War tab
export function warPanel(state) {
  const m = state.civs[state.playerCiv];
  let h = '<h2>War</h2>';
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'peace')) {
    const w = state.wars.find(x => x.id === o.war);
    const ev = peaceUtility(state, w, o.from, m.id, o.terms);
    h += `<div class="card offer"><b>${esc(state.civs[o.from].short)} offers peace</b><p class="small">${esc(termsLine(state, o.terms))} · answer by ${formatDate(o.expires)}</p>
      ${verdict(ev, 'Your council would accept', 'Your council would refuse')}
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Accept</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Decline</button></div></div>`;
  }
  h += armiesBlock(state, m);
  h += doctrineBlock(state, m);
  h += designerBlock(state, m); // ASP-6
  h += fleetsBlock(state, m);
  const wars = warsOf(state, m.id);
  h += `<h3>Wars</h3>`;
  if (!wars.length) h += `<p class="small muted">At peace. To start a war, click a foreign province that borders your land and declare war from its Military tab, or from Diplomacy.</p>`;
  for (const w of wars) h += warCard(state, m, w);
  const past = state.wars.filter(w => w.ended && (w.att.includes(m.id) || w.def.includes(m.id))).slice(-4).reverse();
  if (past.length) h += `<h3>Past wars</h3>${past.map(w => `<p class="small"><b>${w.att.map(id => esc(state.civs[id].short)).join(', ')}</b> against <b>${w.def.map(id => esc(state.civs[id].short)).join(', ')}</b>, ${formatDate(w.start)} – ${formatDate(w.ended)}: ${esc(w.result)}.</p>`).join('')}`;
  const others = state.wars.filter(w => !w.ended && !w.att.includes(m.id) && !w.def.includes(m.id));
  if (others.length) h += `<h3>Wars between others</h3>${others.map(w => `<p class="small">${w.att.map(id => esc(state.civs[id].short)).join(', ')} against ${w.def.map(id => esc(state.civs[id].short)).join(', ')} since ${formatDate(w.start)} (claiming ${esc(state.provinces[w.goal.prov].name)}).</p>`).join('')}`;
  h += plansHelp();
  return h;
}

export function termsLine(state, t) {
  if (t.from == null) return 'White peace: no terms, occupations released';
  const g = state.civs[t.from];
  const parts = (t.cede || []).map(pid => state.provinces[pid].name);
  if (t.gold) parts.push(`${t.gold} gold`);
  if (t.vassal) parts.push('fealty');
  if (t.annex) return `${g.short} is annexed: the realm falls, and every town goes to its conqueror`; // LATE-01
  if (t.aim) return `${g.short} ${parts.length ? `gives ${parts.join(', ')} and ` : ''}accepts the war's aim`; // WAR-AIM
  return `${g.short} gives ${parts.join(', ')}`;
}

export function armyCard(state, m, a) {
  let h = '';
  const p = state.provinces[a.prov];
  const dest = a.path.length ? state.provinces[a.path[a.path.length - 1]] : null;
  const sup = armySupply(state, a);
  const fighting = inBattle(state, a);
  const why = whyNotDisband(state, m, a);
  h += `<div class="card ${ui.selArmy === a.id ? 'sel' : ''}"><div class="row"><b>${a.title ? `${esc(a.title)} <span class="small muted">· ${esc(a.name)}</span>` : esc(a.name)}</b><span class="small muted">at <a href="#" ${act('goto', { prov: a.prov })}>${esc(p.name)}</a>${dest ? ` → ${esc(dest.name)} (${a.daysLeft + pathDays(state, a, a.path)} days)` : ''}</span></div>
    <dl class="kv"><dt>Soldiers</dt><dd>${n0(a.men)}${a.target > a.men ? ` <span class="muted">/ ${n0(a.target)}</span>` : ''}</dd>
    ${a.men ? `<dt>Formations</dt><dd class="small">${esc(mixText(syncMix(state, a)))}${(() => { const u = Object.entries(mixUpkeep(a.mix)).map(([k, v]) => `${Math.round(v * 10) / 10} ${k}`); return u.length ? ` <span class="muted">· pay ${esc(u.join(', '))} a month</span>` : ''; })()}</dd>` : ''}
    ${a.dead ? `<dt>Raised dead</dt><dd>${n0(a.dead)} ${sustainedHere(state, a) ? '<span class="muted">sustained here</span>' : '<span class="down">crumbling (5%/month away from deathly land or an ossuary)</span>'}</dd>` : ''}
    ${a.guns ? `<dt>Batteries</dt><dd>${a.guns} ${gunsWork(a) ? '' : '<span class="down">silent: no coal</span>'}</dd>` : ''}
    <dt>Strength</dt><dd>${n0(armyPower(state, a))}</dd>
    ${renownRows(a)}
    <dt>Morale</dt><dd>${Math.round(a.morale)}</dd><dt>Experience</dt><dd>${Math.round(a.exp)} <span class="muted">· quality ×${menQuality(m, a.exp).toFixed(2)}</span></dd>
    ${(() => { const su = supplyOf(state, a); return `<dt>Supply</dt><dd>${su.share > 0 ? `<span class="down">${n0(su.cap)} for ${n0(su.need)}</span>` : `${n0(su.cap)} for ${n0(su.need)}`} <span class="muted">· ${esc(su.parts.join(' + '))}${su.connected ? '' : ' · cut off from the supply lines'} · stores ${Math.round(su.stores)} days</span></dd>`; })()}
    ${(() => { const at = attritionHere(state, a); return `<dt>Attrition</dt><dd>${at.rate > 0 ? `<span class="down">−${(at.rate * 100).toFixed(1)}% a month</span> <span class="muted">· ${esc(at.reasons.join(', '))}</span>` : at.reasons.length ? `<span class="muted">none yet · ${esc(at.reasons.join(', '))}</span>` : '<span class="muted">None here</span>'}</dd>`; })()}</dl>
    ${a.path.length && isSeaLeg(state, a.prov, a.path[0]) ? `<p class="small">⛵ At sea, bound for ${esc(state.provinces[a.path[0]].name)}: ${a.daysLeft} days to landfall.</p>` : ''}
    ${a.rest ? `<p class="small down">Regrouping after a retreat: ${a.rest} days.</p>` : ''}${fighting ? '<p class="small down">Engaged in battle.</p>' : ''}
    <div class="row"><label class="small">Plan <select data-act="armyPlan" data-arg='${esc(JSON.stringify({ army: a.id }))}'>${Object.entries(WAR.plans).map(([k, P]) => `<option value="${k}" ${a.plan === k ? 'selected' : ''} ${whyNotPlan(state, m, a, k) ? 'disabled' : ''}>${P.label}</option>`).join('')}</select></label>
    <button class="btn ${ui.selArmy === a.id ? 'solid' : ''}" ${act('selArmy', { id: a.id })}>${ui.selArmy === a.id ? `Selected: ${rc} a province` : 'Select to march'}</button>
    <button class="btn" ${act('disbandArmy', { army: a.id })} ${why ? 'disabled' : ''} title="${esc(why || 'Soldiers return to the reserve, the raised to their work, half the gun metal is recovered')}">Disband</button></div>
    ${a.planOrder ? `<p class="small down">Ordered: ${esc(WAR.plans[a.planOrder.plan].label)}. It reaches the line after the command delay (round ${a.planOrder.due}).</p>` : ''}
    ${commanderRow(state, m, a)}
    <p class="small muted">${esc(WAR.plans[a.plan].desc)}</p></div>`;
  return h;
}

// v1.8: doctrine decides how commanders act; lessons of war and the trained mages behind the line.
// ASP-6: the regiment designer. One archetype, a pattern of armour and what is worked into the steel.
function designerBlock(state, m) {
  const avail = UNIT_ORDER.filter(k => !whyNotUnit(state, m, k));
  if (!avail.length) return '';
  const d = ui.design && avail.includes(ui.design.k) ? ui.design : { k: avail.includes('spearmen') ? 'spearmen' : avail[0], ...patternOf(m, avail[0]) };
  if (!ui.design || ui.design.k !== d.k) Object.assign(d, patternOf(m, d.k));
  ui.design = d;
  const pat = { armour: d.armour, ench: d.ench }, st = patternStats(m, d.k, pat), cur = patternOf(m, d.k), why = whyNotPattern(m, d.k, pat);
  const same = cur.armour === pat.armour && cur.ench === pat.ench;
  const meter = (lab, v) => `<div class="dmeter"><span>${lab}</span><b>${v}/100</b>${bar(v / 100)}</div>`;
  const sel = (f, opts, val) => `<select data-act="designDraft" data-field="${f}">${opts.map(([v, t, dis]) => `<option value="${v}" ${v === val ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(t)}</option>`).join('')}</select>`;
  let h = `<h3>Regiment designer</h3><div class="card designer"><p class="small muted">Set a pattern for each formation you field: the weight of its armour and what is worked into its steel. Every regiment of that formation is raised and fought in the realm's pattern.</p>
    <div class="row"><label class="small">Formation ${sel('k', avail.map(k => [k, UNITS[k].label]), d.k)}</label>
    <label class="small">Armour ${sel('armour', Object.entries(ARMOUR).map(([k, A]) => [k, A.label, UNITS[d.k].eats === false && k !== 'standard']), d.armour)}</label>
    <label class="small">Enchantment ${sel('ench', Object.entries(ENCHANT).map(([k, E]) => [k, E.label + (E.needs && !m.known[E.needs] ? ` (needs ${TECHS[E.needs].label})` : ''), !!(E.needs && !m.known[E.needs])]), d.ench)}</label></div>
    <p class="small"><b>${esc(ARMOUR[d.armour].label === 'Standard' && d.ench === 'none' ? UNITS[d.k].label : `${d.ench !== 'none' ? ENCHANT[d.ench].label + ' ' : ''}${d.armour !== 'standard' ? ARMOUR[d.armour].label.toLowerCase() + ' ' : ''}${UNITS[d.k].label.toLowerCase()}`)}</b> <span class="muted">· ${esc(UNITS[d.k].desc)}</span></p>
    <div class="dmeters">${meter('Offence', st.offence)}${meter('Protection', st.protection)}${meter('Mobility', st.mobility)}</div>
    <p class="small">Raise: ${esc(costText(st.cost) || 'nothing but the soldiers')} per 100 · Keep: ${esc(costText(st.upkeep) || 'no standing pay')} per 100 a month</p>
    <p class="small muted">${esc(ARMOUR[d.armour].text)} ${esc(ENCHANT[d.ench].text)}</p>
    <div class="row"><button class="btn solid" ${act('setPattern', { unit: d.k, armour: d.armour, ench: d.ench })} ${why || same ? 'disabled' : ''}>${same ? 'This is the pattern' : 'Adopt this pattern'}</button>${why ? `<span class="small down">${esc(why)}</span>` : ''}</div>`;
  const pats = Object.entries(m.patterns || {}).filter(([k, p]) => UNITS[k] && !isPlain({ armour: 'standard', ench: 'none', ...p }));
  if (pats.length) h += `<p class="small">Patterns in use: ${pats.map(([k, p]) => `${esc(UNITS[k].label)} (${[p.armour !== 'standard' ? ARMOUR[p.armour].label.toLowerCase() : '', p.ench !== 'none' ? ENCHANT[p.ench].label.toLowerCase() : ''].filter(Boolean).join(', ')})`).join(' · ')}</p>`;
  return h + '</div>';
}

function doctrineBlock(state, m) {
  const d = doctrineOf(m), max = DOCTRINE.reserveMax(m);
  const sel = (f, opts, lab, dis = () => false) => `<label class="small">${lab} <select data-act="doctrine" data-field="${f}">${opts.map(([v, t]) => `<option value="${v}" ${String(d[f]) === String(v) ? 'selected' : ''} ${dis(v) ? 'disabled' : ''}>${t}</option>`).join('')}</select></label>`;
  let h = `<h3>Doctrine</h3><div class="card"><p class="small muted">Not bonuses: doctrine decides how your commanders act once battle is joined, within their command delay.</p>
    <div class="row">${sel('aggression', [[15, 'Cautious (15)'], [30, 'Careful (30)'], [45, 'Balanced (45)'], [60, 'Bold (60)'], [75, 'Aggressive (75)'], [90, 'Reckless (90)']], 'Aggression')}
    ${sel('reserve', [0, 10, 20, 30, 40, 50].map(v => [v, `${v}%`]), 'Reserve', v => v > max)}</div>
    <div class="row">${sel('retreat', [10, 15, 20, 25, 35, 45, 60].map(v => [v, `morale ${v}`]), 'Give up the field at')}
    ${sel('target', Object.entries(TARGETS).map(([k, T]) => [k, T.label]), 'Breakthrough', v => !!TARGETS[v].needs && !m.known[TARGETS[v].needs])}</div>
    <p class="small">${d.aggression >= DOCTRINE.assaultAt ? 'Commanders order the assault when the enemy line breaks.' : d.aggression <= DOCTRINE.withdrawAt ? 'Commanders order a fighting withdrawal before a losing army breaks.' : 'Commanders hold to the plan you give them.'}
    ${max ? ` A reserve of up to ${max}% fights less at first but rotates fresh troops in and closes gaps.` : ' Holding a reserve needs Drill regulations.'} ${esc(TARGETS[d.target]?.desc || '')}</p>`;
  const L = lessonTechs(state, m), les = Object.entries(m.lessons || {}).filter(([, l]) => state.day - l.day <= LESSON_YEARS * 365);
  if (les.length) h += `<p class="small"><b>Lessons of war:</b> ${les.map(([k, l]) => `${esc(LESSONS[k].label)} (${formatDate(l.day)}${l.times > 1 ? `, ×${l.times}` : ''})`).join('; ')}.${L.length ? ` Your officers urge: ${L.map(t => esc(TECHS[t].label)).join(', ')}; these come to your research offers first.` : ''}</p>`;
  const mp = magePool(state, m);
  if (m.known.crystal_lore || mp.field) h += `<p class="small"><b>Trained mages:</b> ${mp.base} (${mp.field} in the field, ${mp.lost} lost and not yet replaced, ${mp.free} free). Academy and library work at ${Math.round(scholarFactor(state, m) * 100)}%.</p>`;
  return h + '</div>';
}

// ASP-6: a regiment's history: its record, battle honours and distinctions
const yearOf = (day) => Math.floor(day / 365) + 1;
function renownRows(a) {
  const r = a.rec;
  if (!r) return a.founded != null ? `<dt>Record</dt><dd class="small muted">Founded in Year ${yearOf(a.founded)} · no battles yet</dd>` : '';
  let h = `<dt>Record</dt><dd class="small">Founded in Year ${yearOf(r.founded)} · ${r.battles} battle${r.battles === 1 ? '' : 's'}, ${r.wins} victor${r.wins === 1 ? 'y' : 'ies'}${r.defeats ? `, ${r.defeats} defeat${r.defeats === 1 ? '' : 's'}` : ''}${r.sieges ? ` · ${r.sieges} town${r.sieges === 1 ? '' : 's'} stormed` : ''}</dd>`;
  if (r.honours.length) h += `<dt>Honours</dt><dd class="small honours">${r.honours.map(x => `<span class="honour">${esc(x)}</span>`).join(' ')}</dd>`;
  if (r.traits.length) h += `<dt>Distinctions</dt><dd class="small">${r.traits.map(k => `<span class="chip" title="${esc(DISTINCTIONS[k].text)}">${esc(DISTINCTIONS[k].label)}</span>`).join(' ')}${renownQ(a) > 1 ? ` <span class="muted">· quality ×${renownQ(a).toFixed(2)}</span>` : ''}</dd>`;
  return h;
}
function hallBlock(m) {
  const hall = (m.renowned || []).slice().reverse();
  if (!hall.length) return '';
  return `<h3>Hall of renown</h3><p class="small muted">Named regiments that have stood down or fallen.</p><ul class="chron">${hall.map(x => `<li><b>${esc(x.title)}</b> <span class="small muted">(${esc(x.name)}) · Year ${yearOf(x.founded)}–${yearOf(x.until)} · ${x.how === 'destroyed' ? 'destroyed' : 'stood down'}</span><br><span class="small">${x.battles} battles, ${x.wins} victories${(x.honours || []).length ? ` · ${esc(x.honours.join(' · '))}` : ''}${(x.traits || []).length ? ` · ${esc(x.traits.map(k => DISTINCTIONS[k]?.label || k).join(', '))}` : ''}</span></li>`).join('')}</ul>`;
}

function armiesBlock(state, m) {
  const mine = armiesOf(state, m.id);
  const capP = armyCapParts(state, m), capN = armyCap(state, m);
  let h = `<h3>Armies <span class="small muted">${mine.length} of ${capN}</span></h3>`;
  h += `<p class="small muted">Field armies allowed: ${capP.map(([t, n]) => `${esc(t)} ${n > 0 && t !== capP[0][0] ? '+' : ''}${n}`).join(' · ')}${capN === WAR.armyCapMax ? ' (the most any realm can command)' : ''}.${capN < WAR.armyCapMax ? ' More settlements, a barracks or the Martial tradition raise it.' : ''}</p>`;
  if (!mine.length) h += '<p class="small muted">No army in the field. Muster soldiers from the reserve at your capital.</p>';
  for (const a of mine) h += armyCard(state, m, a);
  return h + musterBlock(state, m) + hallBlock(m);
}

// Raise an army from the reserve at the capital, or reinforce one standing there.
// The muster draft names the special formations; the rest of the soldiers are spearmen.
export function musterOrder(d) {
  const extra = Object.fromEntries(Object.entries(d.extra || {}).filter(([k, n]) => n > 0 && k !== 'spearmen' && UNITS[k]));
  const rest = (d.men | 0) - Object.values(extra).reduce((s, n) => s + n, 0);
  return { men: d.men | 0, dead: d.dead | 0, guns: d.guns | 0, units: rest > 0 ? { ...extra, spearmen: rest } : extra, over: rest < 0 };
}
const costText = (c) => Object.entries(c).map(([k, v]) => `${n0(v)} ${k}`).join(', ');
export function musterBlock(state, m) {
  let h = '';
  const mine = armiesOf(state, m.id);
  const f = canField(state, m);
  const d = ui.muster || { men: Math.max(0, m.troops - 200), dead: 0, guns: 0 };
  const atCap = mine.find(a => a.prov === m.capital && !inBattle(state, a));
  const o = musterOrder(d);
  const whyNew = o.over ? 'The formations add up to more than the soldiers' : whyNotMuster(state, m, o);
  const whyAdd = !atCap ? 'No army at the capital' : o.over ? whyNew : whyNotMuster(state, m, { ...o, army: atCap.id });
  const cost = musterCost(state, m, o);
  const open = UNIT_ORDER.filter(k => k !== 'spearmen' && !whyNotUnit(state, m, k));
  const shut = UNIT_ORDER.filter(k => whyNotUnit(state, m, k) && !(UNITS[k].needs && hiddenTech(m, UNITS[k].needs))); // ASP-6: hidden branches stay hidden
  const fam = (k) => UNITS[k].family;
  const unitRow = (k) => { const U = UNITS[k]; const c = costText(Object.fromEntries(Object.entries(U.cost || {}))); const up = costText(U.upkeep || {});
    return `<label class="small unitrow" title="${esc(U.desc)}"><span><b>${esc(U.label)}</b> <span class="muted">${esc(fam(k))}${c ? ` · ${esc(c)} per 100` : ''}${up ? ` · pay ${esc(up)} per 100 a month` : ''}</span></span><input id="mus-u-${k}" type="number" min="0" step="50" value="${(d.extra || {})[k] || 0}" data-draft="muster"></label>`; };
  h += `<div class="card"><b>Muster at ${esc(state.provinces[m.capital].name)}</b>
    <p class="small muted">${n0(m.troops)} soldiers in the reserve${f.dead ? ` · ${n0(availableDead(state, m))} raised labourers` : ''}. New soldiers join with ${baseExp(m)} experience.</p>
    <div class="row"><label class="small">Soldiers <input id="mus-men" type="number" min="0" step="50" value="${d.men}" data-draft="muster"></label>
    ${f.dead ? `<label class="small">Raised dead <input id="mus-dead" type="number" min="0" step="50" value="${d.dead}" data-draft="muster"></label>` : ''}
    ${f.guns ? `<label class="small">Batteries <input id="mus-guns" type="number" min="0" step="1" value="${d.guns}" data-draft="muster"></label>` : ''}</div>
    <details ${d.extra ? 'open' : ''}><summary class="small">Formations: ${o.units && Object.keys(o.units).length ? esc(mixText(o.units)) : 'all spearmen'}</summary>
      <p class="small muted">Soldiers not given another formation serve as spearmen. Archers and shot open the battle with volleys; horse charges on the first day and rides down the beaten, but not in forest, marsh or mountains, and pikes stop it; armour divides the damage taken, and crossbows and muskets pierce it; engineers and siege engines bring walls down faster (engines slow the march).</p>
      ${open.map(unitRow).join('')}
      ${shut.length ? `<p class="small muted">Not yet: ${shut.map(k => `${esc(UNITS[k].label)} (${esc(whyNotUnit(state, m, k).replace(/^Needs /, ''))})`).join(' · ')}</p>` : ''}
    </details>
    ${Object.keys(cost).length ? `<p class="small">Cost: ${esc(costText(cost))}</p>` : ''}
    ${f.guns ? `<p class="small muted">Each battery: ${gunCost(1).equipment} equipment and ${gunCost(1).iron} iron, then ${WAR.gunUpkeep.coal} coal and ${WAR.gunUpkeep.equipment} equipment a month, or it falls silent.</p>` : ''}
    <div class="row"><button class="btn solid" ${act('muster', {})} ${whyNew ? 'disabled' : ''}>Raise a new army</button>${atCap ? `<button class="btn" ${act('muster', { army: atCap.id })} ${whyAdd ? 'disabled' : ''}>Add to the ${esc(atCap.name)}</button>` : ''}</div>
    ${whyNew && (!atCap || whyAdd) ? `<div class="why">${esc(whyNew)}</div>` : ''}</div>`;
  return h;
}

function scoreRow(label, v, cap, note = '') {
  const frac = (v + cap) / (2 * cap);
  return `<dt>${label}</dt><dd><span class="${v > 0 ? 'up' : v < 0 ? 'down' : 'muted'}">${v > 0 ? '+' : ''}${v}</span> <span class="muted">/ ±${cap}${note}</span>${bar(frac, 'score')}</dd>`;
}

// EU4-like overview: the war score as a tug of war, both leaders' exhaustion on one scale.
export function scoreVerdict(v) {
  return v >= 60 ? 'Crushing victory in reach' : v >= 25 ? 'Winning' : v >= 8 ? 'Ahead' : v > -8 ? 'Even' : v > -25 ? 'Behind' : v > -60 ? 'Losing' : 'Crushing defeat';
}
function scoreMeter(v) {
  const left = v < 0 ? 50 + v / 2 : 50, width = Math.abs(v) / 2;
  return `<div class="tug" data-tip="War score from your side, −100 to +100: the objective held over time, other occupied land, battles and blockade. It decides what you may demand."><div class="tug__lab"><span>They are winning</span><b class="${v > 0 ? 'up' : v < 0 ? 'down' : 'muted'}">War score ${v > 0 ? '+' : ''}${v} · ${scoreVerdict(v)}</b><span>You are winning</span></div>
    <div class="tug__bar"><i class="${v >= 0 ? 'up' : 'down'}" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></i><s></s></div></div>`;
}
function exhMeter(state, civ, label, atWarNow) {
  const x = civ.exhaustion || 0, st = exhaustionStage(x), g = exhaustionGain(state, civ);
  const tip = `${EXHAUSTION_STAGES.map(t => `${t.at}+ ${t.name}: ${t.text}`).join(' ')} At war it rises ${WAR.exhaustion.base} a month, more with the dead and occupied towns; at peace it falls ${-WAR.exhaustion.peace} a month.`;
  return `<div class="exh exh--${st.key}" data-tip="${esc(tip)}"><div class="exh__top"><span>${label}</span><b>${st.name}</b><span class="exh__v">${Math.round(x)}%</span></div>
    <div class="exh__bar"><i style="width:${Math.min(100, x).toFixed(1)}%"></i>${[20, 40, 60, 80].map(t => `<s style="left:${t}%"></s>`).join('')}</div>
    <div class="small muted">${esc(st.text)}${atWarNow ? ` Rising +${g.total}/month (war ${g.base}${g.losses ? `, the dead ${g.losses}` : ''}${g.towns ? `, occupied towns ${g.towns}` : ''}).` : ''}</div></div>`;
}

function warCard(state, m, w) {
  const side = sideOf(w, m.id);
  const sign = side === 'att' ? 1 : -1;
  const s = warScore(state, w);
  const opp = state.civs[opponentLeader(w, m.id)];
  const obj = state.provinces[w.goal.prov];
  let h = `<div class="card" data-war="${w.id}"><div class="row"><b>${w.att.map(id => esc(state.civs[id].short)).join(', ')}</b> <span class="muted">against</span> <b>${w.def.map(id => esc(state.civs[id].short)).join(', ')}</b></div>
    ${w.aim ? `<p class="small"><span class="muted">War aim:</span> <b>${esc(AIMS[warAim(w)].label)}</b> — ${esc(state.civs[w.att[0]].short)} fights ${esc(aimText(state, w))}.</p>` : ''}
    <p class="small muted">Since ${formatDate(w.start)} · objective <a href="#" ${act('goto', { prov: obj.id })}>${esc(obj.name)}</a> (${w.att.includes(controller(obj)) ? 'held by the attackers' : 'held by the defenders'}) · you are ${side === 'att' ? 'attacking' : 'defending'}</p>
    ${scoreMeter(sign * s.total)}
    <div class="exh2">${exhMeter(state, m, 'Your exhaustion', true)}${exhMeter(state, opp, `${esc(opp.short)}'s exhaustion`, true)}</div>
    <dl class="kv">${scoreRow('Objective held over time', sign * s.objective, WAR.score.objective)}
    ${scoreRow('Other occupied land', sign * s.occupation, WAR.score.occupation)}
    ${scoreRow('Battles (relative losses)', sign * s.battles, WAR.score.battles)}
    ${scoreRow('Blockade (enemy ports your ships shut)', sign * s.blockade, WAR.score.blockade)}
    <dt>Losses</dt><dd>yours ${n0(w.losses[side])} · theirs ${n0(w.losses[other(side)])}</dd>
    ${(w.seaBattles || []).length ? `<dt>At sea</dt><dd>${seaBattleLines(state, w)}</dd>` : ''}
    <dt>Field strength</dt><dd>your side ${n0(w[side].reduce((t, id) => t + realmPower(state, state.civs[id]), 0))} · theirs ~${Math.round(w[other(side)].reduce((t, id) => t + realmPower(state, state.civs[id]), 0) / 100) * 100}</dd></dl>`;
  if (w.att[0] === m.id || w.def[0] === m.id) h += peaceBuilder(state, m, w, opp);
  else h += '<p class="small muted">Your ally leads this war; they will negotiate the peace.</p>';
  const recent = w.battles.slice(-4).reverse();
  if (recent.length) {
    h += '<h4>Battles</h4>';
    for (const b of recent) {
      const mySide = side;
      const won = b.winner === mySide, lostB = b.winner && b.winner !== mySide;
      h += `<details class="battle"><summary><span class="${won ? 'up' : lostB ? 'down' : 'muted'}">${won ? 'Victory' : lostB ? 'Defeat' : 'Indecisive'}</span> at ${esc(state.provinces[b.prov].name)} · ${formatDate(b.day)} · ${b.days} days</summary>
        <p class="small">${esc(b.why)}. Your losses ${n0(b.lost[mySide].men + b.lost[mySide].dead)} of ${n0(b.start[mySide].men + b.start[mySide].dead)}; theirs ${n0(b.lost[other(mySide)].men + b.lost[other(mySide)].dead)} of ${n0(b.start[other(mySide)].men + b.start[other(mySide)].dead)}.${b.raised[mySide] ? ` You raised ${b.raised[mySide]} of the fallen.` : ''}${b.raised[other(mySide)] ? ` They raised ${b.raised[other(mySide)]} of the fallen.` : ''}</p>
        ${b.notes.length ? `<ul class="small notes">${b.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</details>`;
    }
  }
  return h + '</div>';
}

function peaceBuilder(state, m, w, opp) {
  const P = ui.peace, side = sideOf(w, m.id);
  if (P.war !== w.id) { P.war = w.id; P.cede = []; P.gold = 0; P.mode = 'demand'; P.vassal = false; P.aim = false; }
  const aimable = P.mode === 'demand' && w.att[0] === m.id && opp.id === w.def[0] && aimCost(w) > 0; // WAR-AIM: impose the aim's accord
  const giver = P.mode === 'demand' ? opp : m;
  const pool = P.mode === 'demand' ? cedable(state, w, opp.id) : settledProvinces(state, m).concat(state.provinces.filter(p => p.owner === m.id && !p.settlement)).filter(p => p.id !== m.capital);
  P.cede = P.cede.filter(id => pool.some(p => p.id === id));
  const terms = { from: giver.id, cede: P.cede, gold: P.gold | 0, ...(P.vassal && P.mode === 'demand' ? { vassal: true } : {}), ...(P.aim && aimable ? { aim: true } : {}) };
  const al = demandAllowance(state, w, m.id);
  let h = `<h4>Negotiate</h4>`;
  h += `<div class="allow"><div><span class="muted">You may demand</span> <b>${al.total}</b> <span class="muted">= war score ${Math.max(0, al.score)}${al.tired ? ` + ${al.tired} for ${esc(opp.short)}'s exhaustion` : ''}${al.score < 0 && al.tired ? ` − ${-al.score} behind` : ''}</span></div>`
    + `<div class="small muted">${al.border ? `${esc(opp.short)} is ${al.stage.name.toLowerCase()}: you may also claim unoccupied land on your border, at ×${WAR.exhaustion.unheld} the price.` : al.exhaustion >= WAR.exhaustion.tiredFrom ? `${esc(opp.short)} is tired of war: each point of exhaustion above ${WAR.exhaustion.tiredFrom} adds ½ to your demands. At ${WAR.exhaustion.borderAt} you may claim border land they still hold.` : `Wear ${esc(opp.short)} down: from ${WAR.exhaustion.tiredFrom} exhaustion they concede more than the score, from ${WAR.exhaustion.borderAt} border land they still hold.`}</div>`;
  const best = bestDemand(state, w, m.id);
  h += best ? `<div class="row"><span class="small"><b class="up">They would accept now:</b> ${[...best.terms.cede.map(id => esc(state.provinces[id].name)), ...(best.terms.vassal ? ['fealty: a vassal kingdom'] : []), ...(best.terms.aim ? [`your war aim (${esc(AIMS[warAim(w)].label.toLowerCase())})`] : []), ...(best.terms.annex ? [`<b>annexation</b>: ${esc(opp.short)} holds no town of its own, and falls`] : [])].join(', ')} <span class="muted">(${best.cost} of ${al.total})</span></span><button class="btn solid" ${act('peace', { war: w.id, ...best.terms })}>Demand this</button></div></div>`
    : `<div class="small muted">No land they would yield yet: hold the objective, occupy their towns, or wear them down.</div></div>`;
  h += `<div class="row"><button class="btn ${P.mode === 'demand' ? 'solid' : ''}" ${act('peaceMode', { mode: 'demand' })}>Demand</button><button class="btn ${P.mode === 'offer' ? 'solid' : ''}" ${act('peaceMode', { mode: 'offer' })}>Offer concessions</button></div>`;
  if (P.mode === 'demand') h += `<p class="small muted">You may demand land your side holds (or the objective once the allowance covers it)${al.border ? ', and their border land' : ''}. Province ${WAR.cost.frontier}–${WAR.cost.base + WAR.cost.perTier * 3}, ${WAR.cost.goldPer} gold = 1.</p>`;
  else h += '<p class="small muted">Give up land or gold to end a war you cannot win. Your capital cannot be ceded.</p>';
  h += `<div class="chips">${pool.length ? pool.map(p => `<button class="chip pick ${P.cede.includes(p.id) ? 'on' : ''}" ${act('peaceToggle', { prov: p.id })}>${esc(p.name)}${P.mode === 'demand' && p.id !== w.goal.prov && !(p.occupier != null && w[side].includes(p.occupier)) ? ' (border)' : ''} · ${demandCost(state, { cede: [p.id] }, w)}</button>`).join('') : '<span class="small muted">No province can be named yet.</span>'}</div>
    ${P.mode === 'demand' ? `<div class="row"><button class="chip pick ${P.vassal ? 'on' : ''}" ${act('peaceVassal')} data-tip="${esc(`<b>Fealty</b><p class='small'>${esc(opp.short)} becomes your vassal kingdom: a levy on its taxes, its armies in your wars, no foreign policy of its own${claimOn(state, m, opp.id) ? '. You hold a claim on its throne: it enters a personal union under your crown instead' : ''}.</p>`)}">Fealty${claimOn(state, m, opp.id) ? ' (personal union: your claim)' : ''} · ${vassalCost(state, opp)}</button></div>` : ''}
    ${aimable ? `<div class="row"><button class="chip pick ${P.aim ? 'on' : ''}" ${act('peaceAim')} data-tip="${esc(`<b>${AIMS[warAim(w)].label}</b><p class='small'>${AIMS[warAim(w)].desc} ${warAim(w) === 'tribute' ? `${tributeOf(state, opp)} gold a year for ${AIM.tributeYears} years.` : `For ${AIM.tributeYears} years.`} Leaving an imposed accord early is a breach every court sees.</p>`)}">Your war aim: ${esc(AIMS[warAim(w)].label.toLowerCase())} · ${aimCost(w)}</button></div>` : ''}
    <div class="row"><label class="small">Gold <input id="peace-gold" type="number" min="0" step="50" value="${P.gold | 0}" data-draft="peace"></label><span class="small muted">cost of terms ${demandCost(state, terms, w)}${P.mode === 'demand' ? ` of ${al.total}` : ''}</span></div>`;
  const hasTerms = P.cede.length || P.gold > 0 || terms.vassal || terms.aim;
  const why = hasTerms ? whyNotPeace(state, m, w, terms) : null;
  const pending = state.offers.some(o => o.kind === 'peace' && o.war === w.id && o.from === m.id);
  if (hasTerms) {
    h += why ? `<div class="why">${esc(why)}</div>` : verdict(peaceUtility(state, w, m.id, opp.id, terms), `${opp.short} would accept`, `${opp.short} would refuse`);
    h += `<div class="row"><button class="btn solid" ${act('peace', { war: w.id, ...terms })} ${why ? 'disabled' : ''}>${P.mode === 'demand' ? 'Present demands' : 'Offer these terms'}</button></div>`;
  }
  const white = { from: null, cede: [], gold: 0 };
  h += verdict(peaceUtility(state, w, m.id, opp.id, white), `White peace: ${opp.short} would accept`, `White peace: ${opp.short} would refuse`);
  h += `<div class="row"><button class="btn" ${act('peace', { war: w.id, ...white })} ${pending ? 'disabled' : ''}>Propose white peace</button></div>`;
  return h;
}

function plansHelp() {
  return `<details><summary class="small">Battle plans and counters</summary>${Object.values(WAR.plans).map(P => `<p class="small"><b>${P.label}.</b> ${esc(P.desc)}</p>`).join('')}
    <p class="small"><b>Paths at war.</b> Raised dead feel no fear and a deathly host raises a share of the fallen, but they crumble away from deathly land or an ossuary, and Consecration denies them. Artillery dominates open ground and sieges, but needs coal every month and is hampered in forest, marsh and mountains. Grove realms' living woods fight for them (+25%) and wear invaders down, unless cannon fire burns them. Conventional armies are cheap to keep and gain experience; drill makes recruits better.</p>
    <p class="small"><b>Battles</b> run in daily cycles (frontage by terrain, ranged, melee, recovery, morale), at most ${WAR.maxDays} days, and end when a side breaks, is destroyed, or neither can win. A beaten army retreats and regroups; a trapped one surrenders.</p></details>`;
}

// ------------------------------------------------------------------ Diplomacy tab
export function treatyDesc(state, o) {
  const from = state.civs[o.from];
  return o.o.kind === 'trade' ? `${o.o.sell ? `${from.short} sells you` : `${from.short} buys from you`} ${n0(o.o.qty)} ${LABEL[o.o.good].toLowerCase()} a month at ${MARKET.ref[o.o.good]} gold each (${(o.o.qty * MARKET.ref[o.o.good]).toFixed(1)} gold), for ${DIPLO.tradeMonths} months` : DIPLO.treaties[o.o.kind].desc;
}

export function diploPanel(state) {
  const m = state.civs[state.playerCiv];
  let h = `<h2>Diplomacy</h2><p class="small muted">Envoys: ${diploUsed(state, m)} of ${diploCapacity(state, m)} agreements in use (each town or city adds an envoy). Each court weighs offers by visible interests; the numbers shown are the same ones they use.</p>`;
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'treaty')) {
    const from = state.civs[o.from];
    const T = DIPLO.treaties[o.o.kind];
    const desc = treatyDesc(state, o);
    h += `<div class="card offer"><b>${esc(from.short)} proposes a ${T.label.toLowerCase()}</b><p class="small">${esc(desc)} · answer by ${formatDate(o.expires)}</p>
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Accept</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Decline</button></div></div>`;
  }
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'loan')) {
    const from = state.civs[o.from];
    h += `<div class="card offer"><b>${esc(from.short)} asks you for a loan of ${n0(o.amount)} gold</b><p class="small">Lent from your treasury beyond its reserve, then your townsfolk's savings, at ${(foreignRate(from) * 100).toFixed(2)}% a month, paid back to them; due in ${CREDIT.term} months. Its standing with lenders: ${Math.round(standingOf(from))}${from.credit?.defaults ? `, ${from.credit.defaults} default${from.credit.defaults > 1 ? 's' : ''}` : ''}. War between you would freeze it. Answer by ${formatDate(o.expires)}.</p>
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Lend</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Decline</button></div></div>`;
  }
  h += situationOffers(state, m);
  h += unionOffers(state, m); // ASP-7
  h += summitsBlock(state, m);
  h += situationsBlock(state, m);
  h += unionsBlock(state, m) + dynastyBlock(state, m);
  h += accordsBlock(state, m);
  h += ourInterests(state, m);
  h += `<h3>Your board</h3>${boardLine(marketBoard(state, m))}`;
  for (const c of state.civs) {
    if (c === m) continue;
    const met = state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0);
    if (!met) { h += `<div class="card"><div class="row">${chip(c)}<span class="small muted">Not yet met</span></div></div>`; continue; }
    const of = opinionFactors(state, m, c);
    const op = opinionOf(state, m, c);
    const theirOp = opinionOf(state, c, m);
    const truce = truceUntil(state, m.id, c.id);
    h += `<div class="card"><div class="row">${chip(c)}<span class="small">${esc(c.name)} · ${esc(pathProfile(state, c).identity)}${believes(m, c.id, 'dead', ORDER.believe) ? ' · raises the dead' : ''}</span>
      ${atWar(state, m.id, c.id) ? '<span class="chip warn">At war</span>' : truce ? `<span class="chip">Truce to ${formatDate(truce)}</span>` : ''}</div>
      <dl class="kv"><dt>Form of rule</dt><dd data-tip="${esc(AUTHORITIES[c.authorityType]?.desc || '')}">${esc(AUTHORITIES[c.authorityType]?.label || 'Hereditary monarchy')}${(c.civics || []).length ? ` · ${c.civics.map(x => esc(CIVICS[x]?.label || x)).join(', ')}` : ''}</dd>
      <dt>Your opinion of them</dt><dd data-tip="${factorsTip(of)}">${op > 0 ? '+' : ''}${op}</dd>
      <dt>Their opinion of you</dt><dd data-tip="${factorsTip(opinionFactors(state, c, m))}">${theirOp > 0 ? '+' : ''}${theirOp}</dd>
      <dt>Their trust in you</dt><dd>${trustOf(c, m.id)}</dd>
      <dt>Their fear of you · yours of them</dt><dd>${fearOf(state, c, m)} · ${fearOf(state, m, c)}</dd></dl>
      ${boardLine(marketBoard(state, c))}${courtOrder(state, m, c)}`;
    const ts = treatiesOf(state, m.id).filter(t => partner(t, m.id) === c.id);
    for (const t of ts) {
      const T = DIPLO.treaties[t.kind];
      const line = t.kind === 'trade' ? `${t.a === m.id ? 'You sell' : 'You buy'} ${n0(t.qty)} ${LABEL[t.good].toLowerCase()} a month at ${t.price} gold${t.blocked ? ' · <span class="down">route cut</span>' : t.missed ? ` · <span class="down">${t.missed} short month${t.missed > 1 ? 's' : ''}</span>` : ''}` : T.label;
      h += `<div class="row"><span class="small">• ${line}${t.end ? ` <span class="muted">until ${formatDate(t.end)}</span>` : ''}</span><button class="btn" ${act('cancelTreaty', { id: t.id })}>End</button></div>`;
    }
    if (!atWar(state, m.id, c.id)) {
      h += '<div class="row">';
      for (const k of ['nap', 'alliance', 'access']) {
        const o = { to: c.id, kind: k };
        const why = whyNotTreaty(state, m, o);
        const ev = why ? null : treatyUtility(state, m, c, o);
        h += `<button class="btn" ${act('treaty', o)} ${why ? 'disabled' : ''} data-tip="${esc(`<b>${DIPLO.treaties[k].label}</b><p class="small">${esc(DIPLO.treaties[k].desc)}</p>`)}${ev ? factorsTip(ev.factors) : esc(`<p class='small'>${esc(why)}</p>`)}">${DIPLO.treaties[k].label} ${ev ? `<span class="${ev.accept ? 'up' : 'down'}">${ev.u > 0 ? '+' : ''}${ev.u}</span>` : ''}</button>`;
      }
      h += '</div>';
      const objs = warObjectives(state, m, c.id).filter(p => p.id !== c.capital);
      if (objs.length) {
        const why = whyNotDeclare(state, m, c.id, objs[0].id);
        h += `<div class="row"><span class="small muted">Claimable border land:</span>${objs.slice(0, 6).map(p => `<a href="#" class="small" ${act('goto', { prov: p.id })}>${esc(p.name)}</a>`).join(' · ')}</div>${why && !/objective/.test(why) ? `<p class="small muted">War: ${esc(why)}</p>` : ''}`;
      }
    }
    h += '</div>';
  }
  h += unionDesigner(state, m); // ASP-7
  h += accordDesigner(state, m);
  h += tradeBuilder(state, m);
  return h;
}

// ORD-01: international situations and accords
function situationOffers(state, m) {
  let h = '';
  for (const o of state.offers.filter(x => x.to === m.id && (x.kind === 'situation' || x.kind === 'inspection'))) {
    const s = (state.situations || []).find(x => x.id === o.sit);
    if (!s) continue;
    const from = state.civs[o.from];
    const K = KINDS[s.kind];
    const b = balance(state, s);
    const weigh = `<p class="small muted">Weight against you ${Math.round(b.against)} · with you ${Math.round(b.subject)}. Tension ${Math.round(s.tension)} of ${SIT.warTension}: refusing raises it; at ${SIT.warTension} a coalition may march.</p>`;
    if (o.kind === 'situation') h += `<div class="card offer"><b>${esc(from.short)} demands that you ${esc(K.remedyText)}</b><p class="small">${esc(s.title)} · answer by ${formatDate(o.expires)}. Complying makes it an accord for 10 years and settles the situation; breaking the accord later costs trust with every party.</p>${weigh}
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Comply</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Refuse</button></div></div>`;
    else h += `<div class="card offer"><b>${esc(from.short)} asks you to admit inspectors</b><p class="small">${esc(s.title)} · answer by ${formatDate(o.expires)}. Inspectors see the truth for a year, so what other courts believe of you comes to match what you do. Refusing deepens their suspicion.</p>${weigh}
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Admit</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Refuse</button></div></div>`;
  }
  for (const o of state.offers.filter(x => x.to === m.id && x.kind === 'accord')) {
    const from = state.civs[o.from];
    const parties = [from.id, ...[].concat(o.o.with)];
    h += `<div class="card offer"><b>${esc(from.short)} proposes an accord</b><ul class="plain">${o.o.clauses.map(c => `<li class="small">• ${esc(clauseText(state, c, parties))}</li>`).join('')}</ul><p class="small muted">Answer by ${formatDate(o.expires)}.</p>
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Accept</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Decline</button></div></div>`;
  }
  return h;
}
const INIT = {
  demand: ['Demand the remedy', () => `${SIT.demand.authority} Authority. The subject has ${SIT.answerDays} days to comply or refuse; refusing raises tension.`],
  coalition: ['Join the coalition', () => `${SIT.coalition.authority} Authority. Coalition members count in full against the subject; a war on one brings in all, and at tension ${SIT.warTension} its leader may march.`],
  guarantee: ['Guarantee them', () => `${SIT.guarantee.authority} Authority. A war on the subject becomes a war with you; lowers tension.`],
  investigate: ['Propose inspection', () => `${SIT.investigate.gold} gold. If the subject admits inspectors, every party learns the truth.`],
  neutral: ['Declare neutrality', () => 'Stand aside: you count on neither side and join no war over it.'],
  comply: ['Comply of our own accord', () => 'Make the remedy an accord now and settle the situation.'],
};
function situationsBlock(state, m) {
  const list = openSituations(state).filter(s => s.parties[m.id] || state.provinces.some(p => p.owner === s.subject && m.knowledge[p.id] > 0));
  let h = `<details ${list.some(s => s.parties[m.id]) ? 'open' : ''}><summary><b>International situations</b> ${list.length ? `<span class="muted">(${list.length})</span>` : ''}</summary><p class="small muted">Disputes that draw in several courts: the raised dead, a river in drought, refugees, a Grand Ambition. Each court takes a stance from its own interests and beliefs; tension rises while demands go unmet and falls with guarantees and time. A situation ends when its cause passes, when no one presses it, by an accord, or in war.</p>`;
  if (!list.length) return h + '<p class="small muted">None that concern you.</p></details>';
  for (const s of list) {
    const b = balance(state, s);
    const me = s.parties[m.id];
    h += `<div class="card"><div class="row"><b>${esc(s.title)}</b><span class="chip ${s.tension >= 70 ? 'warn' : ''}">Tension ${Math.round(s.tension)}</span></div>
      <p class="small muted">Remedy sought: ${esc(state.civs[s.subject].short)} should ${esc(KINDS[s.kind].remedyText)}. Weight against ${Math.round(b.against)} · with ${Math.round(b.subject)}${(s.coalition || []).length ? ` · coalition: ${s.coalition.map(id => esc(state.civs[id].short)).join(', ')}` : ''}${s.demand ? ` · demand by ${esc(state.civs[s.demand.by].short)} awaits an answer until ${formatDate(s.demand.until)}` : ''}</p>
      <ul class="plain">${Object.entries(s.parties).map(([id, p]) => `<li class="small">${chip(state.civs[id])} <b>${esc(STANCES[p.stance]?.label || p.stance)}</b> <span class="muted">— ${esc(p.why)}</span></li>`).join('')}</ul>`;
    if (me) {
      const acts = m.id === s.subject ? ['comply'] : ['demand', 'coalition', 'guarantee', 'investigate', 'neutral'];
      h += '<div class="row">' + acts.map(a => { const why = whyNotInitiative(state, m, s, a); return `<button class="btn" ${act('situation', { id: s.id, act: a })} ${why ? 'disabled' : ''} data-tip="${esc(`<b>${INIT[a][0]}</b><p class='small'>${esc(INIT[a][1]())}</p>${why ? `<p class='small'>${esc(why)}</p>` : ''}`)}">${INIT[a][0]}</button>`; }).join('') + '</div>';
    }
    if (s.log.length) h += `<details><summary class="small">What has happened</summary><ul class="plain">${s.log.slice(-8).reverse().map(e => `<li class="small">${formatDate(e.day)}: ${esc(e.text)}</li>`).join('')}</ul></details>`;
    h += '</div>';
  }
  return h + '</details>';
}
function accordsBlock(state, m) {
  const list = accordsOf(state, m.id).filter(x => !x.form); // ASP-7: unions have their own block
  if (!list.length) return '';
  return `<h3>Accords</h3>${list.map(x => `<div class="card"><div class="row"><b>${esc(accordName(state, x))}</b><span class="small muted">${x.end ? `until ${formatDate(x.end)}` : ''}</span><button class="btn" ${act('endAccord', { id: x.id })} data-tip="${esc("<p class='small'>Withdrawing before its term costs trust with every other party (−10).</p>")}">End</button></div>
    <ul class="plain">${x.clauses.map(c => `<li class="small">• ${esc(clauseText(state, c, x.parties))}${CLAUSES[c.type]?.mutual ? ` <span class="muted">(${x.parties.map(id => esc(state.civs[id].short)).join(', ')})</span>` : ''}</li>`).join('')}</ul></div>`).join('')}`;
}

// ORD-01: interests and beliefs, as far as the realm can know them
const pct0 = (c) => `${confidenceText(c)}`;
function interestLine(i, state) {
  const I = INTERESTS[i.kind];
  return `<li class="small" data-tip="${esc(`<b>${I.label} interest</b> · weight ${i.w}<p class='small'>${esc(i.why)}.</p>`)}"><span class="muted">${I.icon} ${I.label}</span> ${esc(i.text)} <span class="muted">(${i.w})</span></li>`;
}
function ourInterests(state, m) {
  const list = interestView(state, m, m).list;
  return `<details open><summary><b>Our interests abroad</b></summary><p class="small muted">Read from the world each year: lost land, the passes on the border, what comes by contract, the seas our ports share, what we believe others are doing. Other courts have interests of their own; they act on them through the same treaties, research and agents you use.</p>${list.length ? `<ul class="plain">${list.map(i => interestLine(i, state)).join('')}</ul>` : '<p class="small muted">Nothing abroad weighs on the court yet.</p>'}</details>`;
}
function courtOrder(state, m, c) {
  let h = '';
  const ours = Object.entries(m.beliefs?.[c.id] || {}).filter(([, b]) => b.c >= ORDER.forget);
  if (ours.length) h += `<p class="small"><span class="muted">What we believe of them:</span> ${ours.map(([cap, b]) => `<span data-tip="${esc(`<p class='small'>${esc(b.why)} · ${pct0(b.c)} (${Math.round(b.c)})</p>`)}">${esc(CAPS[cap].label)} <span class="muted">(${pct0(b.c)})</span></span>`).join(' · ')}</p>`;
  const v = interestView(state, m, c);
  if (v.level === 'none') return h;
  h += `<p class="small"><span class="muted">Their interests${v.level === 'envoys' ? ' (what our envoys hear; a report or an alliance would tell more)' : ''}:</span></p>${v.list.length ? `<ul class="plain">${v.list.map(i => interestLine(i, state)).join('')}</ul>` : '<p class="small muted">None we can see.</p>'}`;
  const theirs = beliefsAboutView(state, m, c);
  if (theirs && theirs.length) h += `<p class="small"><span class="muted">What they believe of us:</span> ${theirs.map(b => `<span data-tip="${esc(`<p class='small'>${esc(b.why)}${b.true ? '' : ' — <b>mistaken</b>'}</p>`)}">${esc(CAPS[b.cap].label)} <span class="muted">(${pct0(b.c)}${b.true ? '' : ', mistaken'})</span></span>`).join(' · ')}</p>`;
  if (v.level === 'full' && (c.orderLog || []).length) h += `<details><summary class="small">How they have acted</summary><ul class="plain">${c.orderLog.slice(-6).reverse().map(e => `<li class="small">${formatDate(e.day)}: ${esc(e.text)} <span class="muted">(${esc(e.interest)})</span></li>`).join('')}</ul></details>`;
  return h;
}

// ORD-01: the accord designer. Clauses are assembled freely; each other court weighs them by the
// same factors its AI uses (accordUtility), shown before anything is sent.
export function draftClause(state, m, A) {
  const P = A.p, parties = [m.id, ...A.with];
  const T = CLAUSES[A.add];
  if (!T) return null;
  if (T.mutual) return { type: A.add };
  const by = parties.includes(P.by) ? P.by : m.id;
  const to = parties.includes(P.to) && P.to !== by ? P.to : parties.find(id => id !== by);
  switch (A.add) {
    case 'guarantee': case 'water_share': return { type: A.add, by, to };
    case 'inspections': return { type: A.add, by, to: parties.filter(id => id !== by) };
    case 'goods': return { type: 'goods', by, to, good: P.good, qty: P.qty | 0, price: Math.max(0, +P.price || 0) };
    case 'payment': return { type: 'payment', by, to, gold: P.gold | 0, once: !!P.once };
    case 'teach': return { type: 'teach', by, to, tech: P.tech };
    case 'forbid': return { type: 'forbid', by, what: P.what };
    case 'cede': return { type: 'cede', by, to, prov: P.prov };
  }
  return null;
}
function accordDesigner(state, m) {
  const A = ui.accord;
  const met = state.civs.filter(c => c !== m && !c.fallen && !atWar(state, m.id, c.id) && state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0));
  A.with = A.with.filter(id => met.some(c => c.id === id));
  let h = `<h3>Design an accord</h3><p class="small muted">An accord binds two or more courts for ${ACCORD.years} years with up to ${ACCORD.maxClauses} clauses, each run every month on the ledgers, the rivers and the war rules. Each court weighs every clause by what it gives and gets and by its own interests; the numbers are the ones it uses. A breach costs ${-ACCORD.breachTrust} trust with every party; withdrawing early, 10.</p>`;
  if (!met.length) return h + '<p class="small muted">No court you have met is free to sign.</p>';
  h += `<div class="row"><span class="small muted">Parties: you and</span>${met.map(c => `<button class="btn ${A.with.includes(c.id) ? 'solid' : ''}" ${act('accordWith', { id: c.id })}>${esc(c.short)}</button>`).join('')}</div>`;
  if (!A.with.length) return h + '<p class="small muted">Choose one court or more.</p>';
  const parties = [m.id, ...A.with];
  const name = (id) => esc(state.civs[id].short);
  // the clauses so far
  if (A.clauses.length) h += `<ul class="plain">${A.clauses.map((c, i) => { const w = whyNotClause(state, parties, c); return `<li class="small">• ${esc(clauseText(state, c, parties))}${w ? ` <span class="down">(${esc(w)})</span>` : ''} <a href="#" ${act('accordDel', { i })}>remove</a></li>`; }).join('')}</ul>`;
  else h += '<p class="small muted">No clauses yet.</p>';
  // the clause to add
  const P = A.p, T = CLAUSES[A.add];
  const sel = (f, opts, cur) => `<select data-act="accordDraft" data-field="${f}">${opts.map(([v, t]) => `<option value="${esc(String(v))}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const draft = draftClause(state, m, A);
  let fields = '';
  if (!T.mutual) {
    fields += ` <label class="small">from ${sel('by', parties.map(id => [id, state.civs[id].short]), draft.by)}</label>`;
    if (!['forbid', 'inspections'].includes(A.add)) fields += ` <label class="small">to ${sel('to', parties.filter(id => id !== draft.by).map(id => [id, state.civs[id].short]), draft.to)}</label>`;
  }
  if (A.add === 'goods') fields += ` <label class="small">${sel('good', GOODS.map(g => [g, LABEL[g]]), P.good)}</label> <label class="small">a month <input type="number" min="1" value="${P.qty}" data-draft="accord-qty" style="width:6em"></label> <label class="small">at <input type="number" min="0" step="0.1" value="${P.price}" data-draft="accord-price" style="width:4em"> gold each (0: given)</label>`;
  if (A.add === 'payment') fields += ` <label class="small"><input type="number" min="1" value="${P.gold}" data-draft="accord-gold" style="width:5em"> gold</label> <label class="small">${sel('once', [[0, 'a year'], [1, 'once, at signing']], P.once ? 1 : 0)}</label>`;
  if (A.add === 'teach') {
    const by = state.civs[draft.by], to = state.civs[draft.to];
    const techs = Object.keys(by.known).filter(t => TECHS[t] && !to.known[t] && absorbable(to, t) && (by.id === m.id || (m.intel?.[by.id]?.techs || []).includes(t) || hasTreaty(state, 'alliance', m.id, by.id))).sort((a, b) => TECHS[a].label.localeCompare(TECHS[b].label));
    if (!techs.includes(P.tech)) { P.tech = techs[0] || null; draft.tech = P.tech; }
    fields += techs.length ? ` <label class="small">masters of ${sel('tech', techs.map(t => [t, TECHS[t].label]), P.tech)}</label>` : ' <span class="small muted">(no technique you know they lack' + (by.id !== m.id ? ', that you know of' : '') + ')</span>';
  }
  if (A.add === 'forbid') fields += ` <label class="small">${sel('what', [['dead', 'raising the dead'], ...Object.entries(BRANCHES).map(([k, b]) => [k, `study of ${b.label}`])], P.what)}</label>`;
  if (A.add === 'cede') {
    const provs = state.provinces.filter(p => p.owner === draft.by && p.id !== state.civs[draft.by].capital && (draft.by === m.id || m.knowledge[p.id] > 0)).sort((a, b) => a.name.localeCompare(b.name));
    if (!provs.some(p => p.id === P.prov)) { P.prov = provs[0]?.id ?? null; draft.prov = P.prov; }
    fields += provs.length ? ` <label class="small">${sel('prov', provs.map(p => [p.id, p.name]), P.prov)}</label>` : ' <span class="small muted">(no province to cede)</span>';
  }
  const dw = draft ? whyNotClause(state, parties, draft) : 'Choose a clause';
  const full = A.clauses.length >= ACCORD.maxClauses;
  h += `<div class="row"><label class="small">Add ${sel('add', Object.entries(CLAUSES).filter(([, c]) => !c.union).map(([k, c]) => [k, c.label]), A.add)}</label>${fields}
    <button class="btn" ${act('accordAdd')} ${dw || full ? 'disabled' : ''} data-tip="${esc(`<b>${esc(T.label)}</b><p class='small'>${esc(T.desc)}</p>${dw ? `<p class='small'>${esc(dw)}</p>` : ''}`)}">Add</button></div>`;
  if (!A.clauses.length) return h;
  // what each court would say
  const o = { with: A.with, clauses: A.clauses };
  const why = whyNotAccord(state, m, o);
  if (why) return h + `<div class="why">${esc(why)}</div>`;
  for (const id of A.with) {
    const c = state.civs[id];
    if (!c.ai) { h += `<p class="small muted">${name(id)} is ruled by a player: the proposal goes to them.</p>`; continue; }
    h += verdict(accordUtility(state, m, c, A.clauses, accordHooks), `${c.short} would sign`, `${c.short} would refuse`);
  }
  const room = diploUsed(state, m) < diploCapacity(state, m);
  h += `<div class="row"><button class="btn solid" ${act('accordPropose')} ${room ? '' : 'disabled'}>Propose the accord</button><button class="btn" ${act('accordClear')}>Clear</button>${room ? '' : '<span class="small down">No envoys to spare</span>'}</div>`;
  return h;
}

function boardLine(b) {
  const g = (xs) => xs.map(x => LABEL[x]).join(', ') || '—';
  return `<p class="small"><span class="muted">Wants</span> ${g(b.wants)} · <span class="muted">low</span> ${g(b.low)} · <span class="muted">surplus</span> ${g(b.surplus)}</p>`;
}

function tradeBuilder(state, m) {
  const T = ui.trade;
  const partners = state.civs.filter(c => c !== m && !atWar(state, m.id, c.id) && state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0));
  if (!partners.length) return '<h3>Trade contracts</h3><p class="small muted">No court you have met is open to trade.</p>';
  if (T.to == null || !partners.some(c => c.id === T.to)) T.to = partners[0].id;
  const o = { to: T.to, kind: 'trade', good: T.good, qty: T.qty | 0, sell: T.sell };
  const why = whyNotTreaty(state, m, o);
  const ev = why ? null : treatyUtility(state, m, state.civs[T.to], o);
  const bill = (o.qty * MARKET.ref[o.good]).toFixed(1);
  return `<h3>Trade contracts</h3><p class="small muted">A contract moves real goods every month at the reference price — better than merchants for both sides (they buy at ×${MARKET.buyMult} and sell at ×${MARKET.sellMult}). Goods travel overland; war or enemy land on the route cuts it, and three short months end it.</p>
    <div class="row"><label class="small">With <select data-act="tradeDraft" data-field="to">${partners.map(c => `<option value="${c.id}" ${c.id === T.to ? 'selected' : ''}>${esc(c.short)}${tradeRoute(state, m.id, c.id) ? '' : ' (no route)'}</option>`).join('')}</select></label>
      <label class="small">I <select data-act="tradeDraft" data-field="sell"><option value="0" ${!T.sell ? 'selected' : ''}>buy</option><option value="1" ${T.sell ? 'selected' : ''}>sell</option></select></label>
      <label class="small"><select data-act="tradeDraft" data-field="good">${GOODS.map(g => `<option value="${g}" ${g === T.good ? 'selected' : ''}>${LABEL[g]}</option>`).join('')}</select></label>
      <label class="small">a month <input id="trade-qty" type="number" min="1" step="${T.good === 'food' ? 1000 : 10}" value="${T.qty}" data-draft="trade"></label></div>
    <p class="small muted">${bill} gold a month · max ${n0(DIPLO.tradeMaxQty[T.good])}</p>
    ${why ? `<div class="why">${esc(why)}</div>` : verdict(ev, `${state.civs[T.to].short} would accept`, `${state.civs[T.to].short} would refuse`)}
    <div class="row"><button class="btn solid" ${act('treaty', o)} ${why ? 'disabled' : ''}>Propose contract</button></div>`;
}

// Command: the army's commander, from the realm's own characters (ch. 16: the ordinary character sheet).
function commanderRow(state, m, a) {
  const c = commanderOf(state, a);
  const cands = state.characters.filter(x => x.civ === m.id && x.health !== 'dead' && (x.id === a.commander || !whyNotCommand(state, m, a, x.id)))
    .sort((x, y) => leadership(y) + tactics(y) - leadership(x) - tactics(x));
  const opt = (x) => `<option value="${x.id}" ${c && c.id === x.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.profession)}, leadership ${leadership(x)}, tactics ${tactics(x)})</option>`;
  let h = `<div class="row"><label class="small">Commander <select data-act="armyCommander" data-arg='${esc(JSON.stringify({ army: a.id }))}'><option value="">— none: the drill alone —</option>${cands.map(opt).join('')}</select></label></div>`;
  h += c
    ? `<p class="small muted">${esc(c.name)}: leadership ${leadership(c)} (cohesion +${Math.round(leadership(c) * COMMAND.leadCoh)}), tactics ${tactics(c)} (damage +${Math.round(tactics(c) * COMMAND.tacticDamage * 100)}%, orders reach the line in ${delayRounds(c)} round${delayRounds(c) > 1 ? 's' : ''}).</p>`
    : `<p class="small muted">No commander: orders take a full day (${delayRounds(null)} rounds) and the sections form up by drill alone.</p>`;
  return h;
}
