import { rc, RC } from './input.js';
// Prototype D panels: armies, wars and peace, diplomacy and trade contracts.
// Pure rendering helpers: they read state and return HTML with data-act buttons that
// main.js routes to validated commands. All acceptance previews use the same utility
// functions the AI uses to decide, so what you see is why they answer as they do.

import { WAR, DIPLO, GOODS, LABEL, TERRAIN, TIERS, MARKET, AUTHORITIES, CIVICS, TECHS } from '../sim/data.js';
import { formatDate, settledProvinces } from '../sim/sim.js';
import { foreignRate, standingOf, CREDIT } from '../sim/credit.js';
import {
  armiesOf, armiesIn, armyPower, menQuality, gunsWork, canField, availableDead, gunCost, whyNotMuster, whyNotMove,
  whyNotDisband, whyNotPlan, armyPath, pathDays, warsOf, sideOf, other, warScore, scoreFor, cedable, demandCost,
  whyNotPeace, peaceUtility, opponentLeader, whyNotDeclare, warObjectives, atWar, hasTreaty, truceUntil,
  armySupply, sustainedHere, battleAt, controller, garrison, inBattle, baseExp, realmPower, stepDays,
  attritionHere, isSeaLeg, musterCost,
} from '../sim/war.js';
import { lineText } from '../sim/battle.js';
import { assessment } from './battle_ui.js';
import { supplyOf } from '../sim/attrition.js';
import { commanderOf, leadership, tactics, delayRounds, whyNotCommand, COMMAND } from '../sim/command.js';
import { UNITS, UNIT_ORDER, whyNotUnit, mixText, syncMix, mixUpkeep } from '../sim/units.js';
import {
  opinionFactors, opinionOf, trustOf, fearOf, diploCapacity, diploUsed, treatiesOf, partner, marketBoard,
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
export const ui = { selArmy: null, peace: { war: null, cede: [], gold: 0, mode: 'demand' }, trade: { to: null, good: 'food', qty: 6000, sell: false }, muster: null };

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
  const why = whyNotDeclare(state, m, owner.id, p.id);
  const pact = hasTreaty(state, 'nap', m.id, owner.id);
  h += `<div class="row"><button class="btn danger" ${act('declare', { target: owner.id, objective: p.id })} ${why ? 'disabled' : ''}>Declare war, claiming ${esc(p.name)}</button><span class="small muted">${WAR.declareAuthority} Authority</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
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
  return `${g.short} gives ${parts.join(', ')}`;
}

export function armyCard(state, m, a) {
  let h = '';
  const p = state.provinces[a.prov];
  const dest = a.path.length ? state.provinces[a.path[a.path.length - 1]] : null;
  const sup = armySupply(state, a);
  const fighting = inBattle(state, a);
  const why = whyNotDisband(state, m, a);
  h += `<div class="card ${ui.selArmy === a.id ? 'sel' : ''}"><div class="row"><b>${esc(a.name)}</b><span class="small muted">at <a href="#" ${act('goto', { prov: a.prov })}>${esc(p.name)}</a>${dest ? ` → ${esc(dest.name)} (${a.daysLeft + pathDays(state, a, a.path)} days)` : ''}</span></div>
    <dl class="kv"><dt>Soldiers</dt><dd>${n0(a.men)}${a.target > a.men ? ` <span class="muted">/ ${n0(a.target)}</span>` : ''}</dd>
    ${a.men ? `<dt>Formations</dt><dd class="small">${esc(mixText(syncMix(state, a)))}${(() => { const u = Object.entries(mixUpkeep(a.mix)).map(([k, v]) => `${Math.round(v * 10) / 10} ${k}`); return u.length ? ` <span class="muted">· pay ${esc(u.join(', '))} a month</span>` : ''; })()}</dd>` : ''}
    ${a.dead ? `<dt>Raised dead</dt><dd>${n0(a.dead)} ${sustainedHere(state, a) ? '<span class="muted">sustained here</span>' : '<span class="down">crumbling (5%/month away from deathly land or an ossuary)</span>'}</dd>` : ''}
    ${a.guns ? `<dt>Batteries</dt><dd>${a.guns} ${gunsWork(a) ? '' : '<span class="down">silent: no coal</span>'}</dd>` : ''}
    <dt>Strength</dt><dd>${n0(armyPower(state, a))}</dd>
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

function armiesBlock(state, m) {
  let h = '<h3>Armies</h3>';
  const mine = armiesOf(state, m.id);
  if (!mine.length) h += '<p class="small muted">No army in the field. Muster soldiers from the reserve at your capital.</p>';
  for (const a of mine) h += armyCard(state, m, a);
  return h + musterBlock(state, m);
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
  const shut = UNIT_ORDER.filter(k => whyNotUnit(state, m, k));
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

function warCard(state, m, w) {
  const side = sideOf(w, m.id);
  const sign = side === 'att' ? 1 : -1;
  const s = warScore(state, w);
  const opp = state.civs[opponentLeader(w, m.id)];
  const obj = state.provinces[w.goal.prov];
  let h = `<div class="card"><div class="row"><b>${w.att.map(id => esc(state.civs[id].short)).join(', ')}</b> <span class="muted">against</span> <b>${w.def.map(id => esc(state.civs[id].short)).join(', ')}</b></div>
    <p class="small muted">Since ${formatDate(w.start)} · objective <a href="#" ${act('goto', { prov: obj.id })}>${esc(obj.name)}</a> (${w.att.includes(controller(obj)) ? 'held by the attackers' : 'held by the defenders'}) · you are ${side === 'att' ? 'attacking' : 'defending'}</p>
    <dl class="kv">${scoreRow('<b>War score</b>', sign * s.total, 100)}
    ${scoreRow('Objective held over time', sign * s.objective, WAR.score.objective)}
    ${scoreRow('Other occupied land', sign * s.occupation, WAR.score.occupation)}
    ${scoreRow('Battles (relative losses)', sign * s.battles, WAR.score.battles)}
    ${scoreRow('Blockade (enemy ports your ships shut)', sign * s.blockade, WAR.score.blockade)}
    <dt>Losses</dt><dd>yours ${n0(w.losses[side])} · theirs ${n0(w.losses[other(side)])}</dd>
    <dt>War exhaustion</dt><dd>yours ${Math.round(m.exhaustion || 0)} · ${esc(opp.short)} ${Math.round(opp.exhaustion || 0)} <span class="muted">(separate from score: it costs happiness and makes peace attractive)</span></dd>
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
  const P = ui.peace;
  if (P.war !== w.id) { P.war = w.id; P.cede = []; P.gold = 0; P.mode = 'demand'; }
  const giver = P.mode === 'demand' ? opp : m;
  const pool = P.mode === 'demand' ? cedable(state, w, opp.id) : settledProvinces(state, m).concat(state.provinces.filter(p => p.owner === m.id && !p.settlement)).filter(p => p.id !== m.capital);
  P.cede = P.cede.filter(id => pool.some(p => p.id === id));
  const terms = { from: giver.id, cede: P.cede, gold: P.gold | 0 };
  const allowance = Math.max(0, scoreFor(state, w, m.id));
  let h = `<h4>Negotiate</h4><div class="row"><button class="btn ${P.mode === 'demand' ? 'solid' : ''}" ${act('peaceMode', { mode: 'demand' })}>Demand</button><button class="btn ${P.mode === 'offer' ? 'solid' : ''}" ${act('peaceMode', { mode: 'offer' })}>Offer concessions</button></div>`;
  if (P.mode === 'demand') h += `<p class="small muted">Your war score allows demands worth ${allowance}. You may demand land your side holds (or the objective once the score covers it). Province ${WAR.cost.frontier}–${WAR.cost.base + WAR.cost.perTier * 3}, ${WAR.cost.goldPer} gold = 1.</p>`;
  else h += '<p class="small muted">Give up land or gold to end a war you cannot win. Your capital cannot be ceded.</p>';
  h += `<div class="chips">${pool.length ? pool.map(p => `<button class="chip pick ${P.cede.includes(p.id) ? 'on' : ''}" ${act('peaceToggle', { prov: p.id })}>${esc(p.name)} · ${demandCost(state, { cede: [p.id] })}</button>`).join('') : '<span class="small muted">No province can be named yet.</span>'}</div>
    <div class="row"><label class="small">Gold <input id="peace-gold" type="number" min="0" step="50" value="${P.gold | 0}" data-draft="peace"></label><span class="small muted">cost of terms ${demandCost(state, terms)}</span></div>`;
  const hasTerms = P.cede.length || P.gold > 0;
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
  h += `<h3>Your board</h3>${boardLine(marketBoard(state, m))}`;
  for (const c of state.civs) {
    if (c === m) continue;
    const met = state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0);
    if (!met) { h += `<div class="card"><div class="row">${chip(c)}<span class="small muted">Not yet met</span></div></div>`; continue; }
    const of = opinionFactors(state, m, c);
    const op = opinionOf(state, m, c);
    const theirOp = opinionOf(state, c, m);
    const truce = truceUntil(state, m.id, c.id);
    h += `<div class="card"><div class="row">${chip(c)}<span class="small">${esc(c.name)} · ${esc(pathProfile(state, c).identity)}${permits(c) ? ' · raises the dead' : ''}</span>
      ${atWar(state, m.id, c.id) ? '<span class="chip warn">At war</span>' : truce ? `<span class="chip">Truce to ${formatDate(truce)}</span>` : ''}</div>
      <dl class="kv"><dt>Form of rule</dt><dd data-tip="${esc(AUTHORITIES[c.authorityType]?.desc || '')}">${esc(AUTHORITIES[c.authorityType]?.label || 'Hereditary monarchy')}${(c.civics || []).length ? ` · ${c.civics.map(x => esc(CIVICS[x]?.label || x)).join(', ')}` : ''}</dd>
      <dt>Your opinion of them</dt><dd data-tip="${factorsTip(of)}">${op > 0 ? '+' : ''}${op}</dd>
      <dt>Their opinion of you</dt><dd data-tip="${factorsTip(opinionFactors(state, c, m))}">${theirOp > 0 ? '+' : ''}${theirOp}</dd>
      <dt>Their trust in you</dt><dd>${trustOf(c, m.id)}</dd>
      <dt>Their fear of you · yours of them</dt><dd>${fearOf(state, c, m)} · ${fearOf(state, m, c)}</dd></dl>
      ${boardLine(marketBoard(state, c))}`;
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
  h += tradeBuilder(state, m);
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
