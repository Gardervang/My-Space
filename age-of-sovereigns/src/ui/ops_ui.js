// Operations tab (OPS-01): adventuring companies, intelligence, knowledge acquisition and
// counterespionage. Pure rendering: reads state, returns HTML whose data-act buttons main.js
// routes to validated commands. Odds shown are the exact d20 odds the simulation uses;
// suspicion is shown only as the estimate your realm actually has.

import { OPS, TECHS, LABEL, BUILDINGS } from '../sim/data.js';
import { formatDate } from '../sim/sim.js';
import { PROFESSIONS } from '../sim/sites.js';
import { realmPower, atWar } from '../sim/war.js';
import { profileCard } from './company_ui.js';
import { labelOf } from '../sim/ambition.js';
import {
  companiesOf, activeMembers, readyMembers, whyNotOp, previewOp, opCost, refusals,
  legalEntry, techsOnReport, suspicionEstimate, suspicionLabel, knownAgents, guardsOf, prisonersOf, heldBy,
  ransomCost, whyNotRansom, suspicion, willingMembers, companyProfile, sabotageTarget,
} from '../sim/ops.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const pct = (p) => `${Math.round(p * 100)}%`;
const oddsClass = (p) => p >= 0.65 ? 'hi' : p >= 0.4 ? 'mid' : 'lo';
const ATTR = { str: 'STR', dex: 'DEX', sta: 'STA', int: 'INT', wis: 'WIS', cha: 'CHA' };
const STAGES = [['prep', 'Preparation'], ['entry', 'Entry'], ['investigate', 'Investigation'], ['operate', 'Operation'], ['extract', 'Extraction']];

// UI draft (not saved)
export const opsDraft = { company: null, kind: 'intel', target: null, tech: null, site: null, char: null, cover: 'legal', method: 'informants' };

const targetLabel = (state, t) => t?.anchor ? (t.anchor.amb.kind === 'mortality' ? 'a Black Sanctum' : `an anchor of ${labelOf(t.anchor.amb)}`) : t?.building ? `the ${BUILDINGS[t.building.type].label.toLowerCase()}` : 'nothing worth wrecking';
const sites = (state, m, host) => state.provinces.filter(p => p.owner === host && p.settlement && m.knowledge[p.id] >= 1 && sabotageTarget(state, p)).sort((a, b) => (sabotageTarget(state, b).anchor ? 1 : 0) - (sabotageTarget(state, a).anchor ? 1 : 0) || a.name.localeCompare(b.name));
const captives = (state, m, host) => prisonersOf(state, m.id).filter(c => c.heldBy === host);

export function opsAlert(state) {
  const m = state.civs[state.playerCiv];
  return prisonersOf(state, m.id).length > 0 || knownAgents(state, m).some(a => a.value >= OPS.thresholds.investigated);
}

const met = (state, m, c) => state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0);

export function opsPanel(state) {
  const m = state.civs[state.playerCiv];
  let h = `<h2>Operations</h2><p class="small muted">Your adventuring companies are also the realm's agents abroad. An operation runs in stages over months: preparation, entry, investigation, the operation itself and getting home. Each stage is a d20 check by the best member for it. Suspicion builds in the realm you work in; you only ever see your estimate of it.</p>`;
  h += prisonersBlock(state, m);
  h += activeBlock(state, m);
  h += planBlock(state, m);
  h += companiesSummary(state, m);
  h += reportsBlock(state, m);
  h += securityBlock(state, m);
  const past = state.ops.filter(o => o.civ === m.id && o.stage === 'done').slice(-5).reverse();
  if (past.length) h += '<h3>Past operations</h3>' + past.map(o => `<details class="small"><summary>${esc(OPS.kinds[o.kind].label)} in ${esc(state.civs[o.target].short)}: ${esc(o.outcome)} (${formatDate(o.ended)})</summary><div class="elog">${o.log.map(l => `<div>${esc(l.text)}</div>`).join('')}</div></details>`).join('');
  return h;
}

function prisonersBlock(state, m) {
  let h = '';
  const mine = prisonersOf(state, m.id);
  if (mine.length) {
    h += '<h3>Imprisoned abroad</h3>';
    for (const c of mine) {
      const why = whyNotRansom(state, m, c);
      const free = c.heldSince + OPS.releaseMonths * 30;
      h += `<div class="card offer"><div class="row">${chip(state.civs[c.heldBy])}<span class="small"><b>${esc(c.name)}</b>, L${c.level} ${PROFESSIONS[c.profession].label}, held since ${formatDate(c.heldSince)}. Expelled by ${formatDate(free)} at the latest.</span></div>
        <div class="row"><button class="btn solid" ${act('opsCmd', { type: 'ransom', char: c.id })} ${why ? 'disabled' : ''}>Pay ransom: ${ransomCost(c)} gold</button></div>${why ? `<div class="why">${esc(why)}</div>` : ''}</div>`;
    }
  }
  const held = heldBy(state, m.id);
  if (held.length) h += `<p class="small">You hold ${held.map(c => `<b>${esc(c.name)}</b> of ${esc(state.civs[c.civ].short)}`).join(', ')}. Their realm may ransom them.</p>`;
  return h;
}

function stepper(op) {
  const i = STAGES.findIndex(([k]) => k === op.stage);
  return `<div class="stages">${STAGES.map(([k, l], j) => `<span class="${j < i ? 'done' : j === i ? 'on' : ''}">${l}</span>`).join('')}</div>`;
}

function activeBlock(state, m) {
  const ops = state.ops.filter(o => o.civ === m.id && o.stage !== 'done');
  if (!ops.length) return '';
  let h = '<h3>Under way</h3>';
  for (const op of ops) {
    const k = state.companies.find(x => x.id === op.company);
    const host = state.civs[op.target];
    const est = suspicionEstimate(state, m, host.id, op.company);
    const what = op.kind === 'knowledge' ? `${OPS.kinds.knowledge.label}: ${TECHS[op.tech].label}`
      : op.kind === 'sabotage' ? `${OPS.kinds.sabotage.label}: ${state.provinces[op.site]?.name || ''}`
      : op.kind === 'rescue' ? `${OPS.kinds.rescue.label}: ${state.characters.find(x => x.id === op.char)?.name || ''}`
      : OPS.kinds[op.kind].label;
    h += `<div class="card"><div class="row">${chip(host)}<span class="small"><b>${esc(k ? k.name : 'Company')}</b> · ${esc(what)} · ${esc(OPS.covers[op.cover].label.toLowerCase())}</span></div>
      ${stepper(op)}
      <p class="small">${op.stage === 'prep' ? 'Preparing' : op.stage === 'entry' ? 'On the road' : op.stage === 'extract' ? 'Heading home' : 'At work'}: ${op.daysLeft} day${op.daysLeft === 1 ? '' : 's'} to the next step · suspicion in ${esc(host.short)}: about ${est.lo}–${est.hi} <span class="muted">(±${est.w})</span></p>
      <div class="elog">${op.log.slice(-4).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>
      ${op.stage !== 'extract' ? `<div class="row"><button class="btn" ${act('opsCmd', { type: 'recallOp', op: op.id })}>${op.stage === 'prep' ? 'Call off' : 'Recall'}</button></div>` : ''}</div>`;
  }
  return h;
}

function normalise(state, m) {
  const D = opsDraft;
  const idle = companiesOf(state, m.id).filter(k => !k.assignment && readyMembers(state, k).length);
  if (!idle.some(k => k.id === D.company)) D.company = idle[0]?.id ?? null;
  const targets = state.civs.filter(c => c !== m && met(state, m, c));
  if (!targets.some(c => c.id === D.target)) D.target = targets[0]?.id ?? null;
  const K = OPS.kinds[D.kind];
  if (!K.methods[D.method]) D.method = Object.keys(K.methods)[0];
  if (D.target != null) {
    const legalOk = legalEntry(state, m, D.target).ok;
    if (D.cover === 'legal' && !legalOk) D.cover = 'covert';
    else if (!D.coverPicked && legalOk) D.cover = 'legal';
    if (K.methods[D.method].legalOnly && D.cover !== 'legal') D.method = Object.keys(K.methods).find(x => !K.methods[x].legalOnly);
    const techs = techsOnReport(state, m, D.target);
    if (D.kind === 'knowledge' && !techs.includes(D.tech)) D.tech = techs[0] ?? null;
    if (D.kind === 'sabotage') { const ss = sites(state, m, D.target); if (!ss.some(p => p.id === D.site)) D.site = ss[0]?.id ?? null; }
    if (D.kind === 'rescue') { const cs = captives(state, m, D.target); if (!cs.some(c => c.id === D.char)) D.char = cs[0]?.id ?? null; }
  }
  return { idle, targets };
}

function planBlock(state, m) {
  const D = opsDraft;
  const { idle, targets } = normalise(state, m);
  let h = '<h3>Plan an operation</h3>';
  if (!targets.length) return h + '<p class="small muted">You have not met another realm yet.</p>';
  if (!idle.length) return h + '<p class="small muted">No company is free with a member at home and fit. Form a company below, or wait for one to return.</p>';
  h += `<div class="seg">${Object.entries(OPS.kinds).map(([k, v]) => `<button class="${D.kind === k ? 'on' : ''}" ${act('opsSet', { kind: k })}>${v.label}</button>`).join('')}</div>
    <p class="small muted">${esc(OPS.kinds[D.kind].desc)}</p>
    <div class="row"><label class="small muted" for="ops-company">Company</label><select id="ops-company" data-act="opsDraft" data-field="company">${idle.map(k => `<option value="${k.id}" ${k.id === D.company ? 'selected' : ''}>${esc(k.name)} · ${esc(companyProfile(state, k).title)} (${readyMembers(state, k).length} ready)</option>`).join('')}</select></div>
    <div class="row"><label class="small muted" for="ops-target">Realm</label><select id="ops-target" data-act="opsDraft" data-field="target">${targets.map(c => `<option value="${c.id}" ${c.id === D.target ? 'selected' : ''}>${esc(c.name)}${atWar(state, m.id, c.id) ? ' (at war)' : ''}</option>`).join('')}</select></div>`;
  if (D.kind === 'knowledge') {
    const techs = techsOnReport(state, m, D.target);
    h += techs.length
      ? `<div class="row"><label class="small muted" for="ops-tech">Knowledge</label><select id="ops-tech" data-act="opsDraft" data-field="tech">${techs.map(id => `<option value="${id}" ${id === D.tech ? 'selected' : ''}>${esc(TECHS[id].label)} (${LABEL[TECHS[id].field] || TECHS[id].field})</option>`).join('')}</select></div>`
      : `<p class="small muted">${m.intel[D.target] ? 'Your latest report shows nothing they know that you lack.' : 'You do not know what this realm knows. Run an intelligence operation there first.'}</p>`;
  }
  if (D.kind === 'sabotage') {
    const ss = sites(state, m, D.target);
    h += ss.length
      ? `<div class="row"><label class="small muted" for="ops-site">Target</label><select id="ops-site" data-act="opsDraft" data-field="site">${ss.map(p => `<option value="${p.id}" ${p.id === D.site ? 'selected' : ''}>${esc(p.name)}: ${esc(targetLabel(state, sabotageTarget(state, p)))}</option>`).join('')}</select></div>
        <p class="small muted">Success puts a building out of action for ${Math.round(OPS.sabotage.down.success / 30)} months, or sets a Grand Ambition's anchor or sanctum back ${OPS.sabotage.setback.success} months and silences it.</p>`
      : '<p class="small muted">You know of nothing in that realm worth wrecking. Explore or spy on its towns first.</p>';
  }
  if (D.kind === 'rescue') {
    const cs = captives(state, m, D.target);
    h += cs.length
      ? `<div class="row"><label class="small muted" for="ops-char">Prisoner</label><select id="ops-char" data-act="opsDraft" data-field="char">${cs.map(c => `<option value="${c.id}" ${c.id === D.char ? 'selected' : ''}>${esc(c.name)}, L${c.level} ${PROFESSIONS[c.profession].label}</option>`).join('')}</select></div>`
      : '<p class="small muted">None of your people is held in that realm.</p>';
  }
  if (D.kind === 'parley') h += `<p class="small muted">${(m.pacts || {})[D.target] > state.day ? `A secret understanding holds until ${formatDate(m.pacts[D.target])}.` : `Success leaves a deniable understanding for ${OPS.pactYears} years: they think better of you and will not plan war on you. Nothing appears among the public treaties.`}</p>`;
  const legal = legalEntry(state, m, D.target);
  h += `<div class="seg">${Object.entries(OPS.covers).map(([k, v]) => `<button class="${D.cover === k ? 'on' : ''}" ${act('opsSet', { cover: k, coverPicked: true })} ${k === 'legal' && !legal.ok ? 'disabled' : ''}>${v.label}<small>${k === 'legal' ? esc(legal.why) : `+${OPS.covers.covert.suspicion} suspicion per stage`}</small></button>`).join('')}</div>`;
  const K = OPS.kinds[D.kind];
  h += `<div class="seg">${Object.entries(K.methods).map(([k, v]) => `<button class="${D.method === k ? 'on' : ''}" ${act('opsSet', { method: k })} ${v.legalOnly && D.cover !== 'legal' ? 'disabled' : ''}>${v.label}<small>${esc(v.note)}</small></button>`).join('')}</div>`;
  const plan = { company: D.company, kind: D.kind, target: D.target, tech: D.tech, site: D.site, char: D.char, cover: D.cover, method: D.method };
  const k = state.companies.find(x => x.id === D.company);
  const ready = willingMembers(state, m, plan, k);
  const pv = previewOp(state, m, plan);
  if (pv.length) {
    h += `<table class="odds-table small"><thead><tr><th>Stage</th><th>Led by</th><th>Check</th><th>Odds</th></tr></thead><tbody>${pv.map(s => `<tr><td>${esc(STAGES.find(([x]) => x === s.stage)[1])}<br><span class="muted">${esc(s.label)}</span></td><td>${esc(s.actor.name.split(' ')[0])}</td><td>${ATTR[s.attr]} + ${PROFESSIONS[s.prof].label}${s.alt ? '/' + PROFESSIONS[s.alt].label : ''} vs DC ${s.dc}${s.sit.length ? `<br><span class="muted">${s.sit.map(([l, v]) => `${esc(l)} ${v > 0 ? '+' : ''}${v}`).join(', ')}</span>` : ''}</td><td class="odds ${oddsClass(s.chance)}">${pct(s.chance)}</td></tr>`).join('')}</tbody></table>
      <p class="small muted">A check that fails by 1–4 still makes partial progress. Larger failures raise suspicion; once a company is hunted, a bad failure means arrest. Getting home is checked only if suspicion is high by then.</p>`;
  }
  const ref = refusals(state, m, plan, readyMembers(state, k));
  if (ref.length) h += ref.map(([c, why]) => `<p class="note bad small">${esc(c.name)} refuses: ${esc(why)}. ${ready.length ? 'They stay home; the others go.' : ''}</p>`).join('');
  const why = whyNotOp(state, m, plan);
  const cost = k ? opCost(state, k, D.kind, ready.length) : null;
  const est = D.target != null && k ? suspicionEstimate(state, m, D.target, k.id) : null;
  h += `<div class="row"><button class="btn solid" ${act('opsLaunch')} ${why ? 'disabled' : ''}>Begin the operation</button>${cost ? `<span class="small muted">${n0(cost.gold)} gold, ${cost.equipment} equipment · ${ready.length} member${ready.length === 1 ? '' : 's'}${est && est.hi > 0 ? ` · this company's suspicion there: about ${est.lo}–${est.hi}` : ''}</span>` : ''}</div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  return h;
}

function companiesSummary(state, m) {
  const comps = companiesOf(state, m.id).filter(k => activeMembers(state, k).length || k.assignment);
  if (!comps.length) return '';
  return '<h3>Companies</h3>' + comps.map(k => profileCard(state, k, { members: false })).join('') + `<p class="small"><button class="linkbtn" ${act('screen', { id: 'companies' })}>Manage companies and members →</button></p>`;
}

function reportsBlock(state, m) {
  let h = '<h3>Intelligence reports</h3>';
  const rows = [];
  for (const c of state.civs) {
    if (c === m || !met(state, m, c)) continue;
    const rep = m.intel[c.id];
    if (!rep) { rows.push(`<div class="card"><div class="row">${chip(c)}<span class="small muted">No report. What they know, hold and field is unknown.</span></div></div>`); continue; }
    const age = state.day - rep.day;
    const stale = age > OPS.reportFresh;
    const lack = techsOnReport(state, m, c.id);
    const yours = Math.round(realmPower(state, m));
    rows.push(`<div class="card"><div class="row">${chip(c)}<span class="small">Report of ${formatDate(rep.day)} · <b>${esc(rep.quality)}</b>${stale ? ' · <span class="down">over a year old</span>' : ''}</span></div>
      <dl class="kv"><dt>Soldiers</dt><dd>${rep.quality === 'exact' ? '' : '~'}${n0(rep.soldiers)}${rep.armies ? ` (${rep.armies} field ${rep.armies === 1 ? 'army' : 'armies'})` : ''}${rep.dead ? ` · ${rep.quality === 'exact' ? '' : '~'}${n0(rep.dead)} raised dead` : ''}</dd>
      <dt>Strength · yours now</dt><dd>${rep.quality === 'exact' ? '' : '~'}${n0(rep.power)} · ${n0(yours)}</dd>
      <dt>Treasury</dt><dd>${rep.gold == null ? 'unknown' : `${rep.quality === 'exact' ? '' : '~'}${n0(rep.gold)} gold`}</dd>
      <dt>Researching</dt><dd>${rep.research.length ? rep.research.map(id => esc(TECHS[id].label)).join(', ') : 'unknown'}</dd>
      <dt>Knows, you lack</dt><dd>${lack.length ? lack.map(id => `<a href="#" ${act('opsAcquire', { target: c.id, tech: id })}>${esc(TECHS[id].label)}</a>`).join(', ') : 'nothing you know of'}</dd></dl>
      ${rep.quality === 'partial' ? '<p class="small muted">A partial report: some of what they know may be missing.</p>' : ''}</div>`);
  }
  return h + (rows.join('') || '<p class="small muted">You have not met another realm yet.</p>');
}

function securityBlock(state, m) {
  let h = `<h3>Your borders and security</h3><div class="seg">${Object.entries(OPS.borders).map(([k, v]) => `<button class="${(m.borders || 'restricted') === k ? 'on' : ''}" ${act('opsCmd', { type: 'borders', value: k })}>${v.label}</button>`).join('')}</div>
    <p class="small muted">${esc(OPS.borders[m.borders || 'restricted'].desc)} Border policy never grants military access.</p>`;
  const g = guardsOf(state, m.id);
  h += g.length ? `<p class="small">Counterespionage: ${g.map(k => `<b>${esc(k.name)}</b>`).join(', ')} watching for foreign agents each month.</p>` : '<p class="small muted">No company is stationed at home. Your towns notice only the clumsiest foreign agents; a stationed company finds and hunts them.</p>';
  const agents = knownAgents(state, m);
  if (agents.length) h += '<p class="small">Foreign agents your people know of:</p>' + agents.map(a => `<div class="row">${chip(a.civ)}<span class="small">${esc(a.company.name)}: suspicion ${a.value}, ${esc(suspicionLabel(a.value))}</span></div>`).join('');
  void suspicion;
  return h;
}
