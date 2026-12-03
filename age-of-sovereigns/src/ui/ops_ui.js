// Operations tab (OPS-01): adventuring companies, intelligence, knowledge acquisition and
// counterespionage. Pure rendering: reads state, returns HTML whose data-act buttons main.js
// routes to validated commands. Odds shown are the exact d20 odds the simulation uses;
// suspicion is shown only as the estimate your realm actually has.

import { OPS, TECHS, LABEL } from '../sim/data.js';
import { formatDate } from '../sim/sim.js';
import { PROFESSIONS } from '../sim/sites.js';
import { realmPower, atWar } from '../sim/war.js';
import {
  companiesOf, activeMembers, readyMembers, companyRatings, RATINGS, whyNotOp, previewOp, opCost, refusals,
  legalEntry, techsOnReport, suspicionEstimate, suspicionLabel, knownAgents, guardsOf, prisonersOf, heldBy,
  ransomCost, whyNotRansom, whyNotForm, companyOf, suspicion, willingMembers,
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
export const opsDraft = { company: null, kind: 'intel', target: null, tech: null, cover: 'legal', method: 'informants', form: [] };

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
  h += companiesBlock(state, m);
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
    const what = op.kind === 'knowledge' ? `${OPS.kinds.knowledge.label}: ${TECHS[op.tech].label}` : OPS.kinds.intel.label;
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
    <div class="row"><label class="small muted" for="ops-company">Company</label><select id="ops-company" data-act="opsDraft" data-field="company">${idle.map(k => `<option value="${k.id}" ${k.id === D.company ? 'selected' : ''}>${esc(k.name)} (${readyMembers(state, k).length} ready)</option>`).join('')}</select></div>
    <div class="row"><label class="small muted" for="ops-target">Realm</label><select id="ops-target" data-act="opsDraft" data-field="target">${targets.map(c => `<option value="${c.id}" ${c.id === D.target ? 'selected' : ''}>${esc(c.name)}${atWar(state, m.id, c.id) ? ' (at war)' : ''}</option>`).join('')}</select></div>`;
  if (D.kind === 'knowledge') {
    const techs = techsOnReport(state, m, D.target);
    h += techs.length
      ? `<div class="row"><label class="small muted" for="ops-tech">Knowledge</label><select id="ops-tech" data-act="opsDraft" data-field="tech">${techs.map(id => `<option value="${id}" ${id === D.tech ? 'selected' : ''}>${esc(TECHS[id].label)} (${LABEL[TECHS[id].field] || TECHS[id].field})</option>`).join('')}</select></div>`
      : `<p class="small muted">${m.intel[D.target] ? 'Your latest report shows nothing they know that you lack.' : 'You do not know what this realm knows. Run an intelligence operation there first.'}</p>`;
  }
  const legal = legalEntry(state, m, D.target);
  h += `<div class="seg">${Object.entries(OPS.covers).map(([k, v]) => `<button class="${D.cover === k ? 'on' : ''}" ${act('opsSet', { cover: k, coverPicked: true })} ${k === 'legal' && !legal.ok ? 'disabled' : ''}>${v.label}<small>${k === 'legal' ? esc(legal.why) : `+${OPS.covers.covert.suspicion} suspicion per stage`}</small></button>`).join('')}</div>`;
  const K = OPS.kinds[D.kind];
  h += `<div class="seg">${Object.entries(K.methods).map(([k, v]) => `<button class="${D.method === k ? 'on' : ''}" ${act('opsSet', { method: k })} ${v.legalOnly && D.cover !== 'legal' ? 'disabled' : ''}>${v.label}<small>${esc(v.note)}</small></button>`).join('')}</div>`;
  const plan = { company: D.company, kind: D.kind, target: D.target, tech: D.tech, cover: D.cover, method: D.method };
  const k = state.companies.find(x => x.id === D.company);
  const ready = willingMembers(state, m, plan, k);
  const pv = previewOp(state, m, plan);
  if (pv.length) {
    h += `<table class="odds-table small"><thead><tr><th>Stage</th><th>Best member</th><th>Check</th><th>Odds</th></tr></thead><tbody>${pv.map(s => `<tr><td>${esc(STAGES.find(([x]) => x === s.stage)[1])}<br><span class="muted">${esc(s.label)}</span></td><td>${esc(s.actor.name.split(' ')[0])}</td><td>${ATTR[s.attr]} + ${PROFESSIONS[s.prof].label}${s.alt ? '/' + PROFESSIONS[s.alt].label : ''} vs DC ${s.dc}${s.sit.length ? `<br><span class="muted">${s.sit.map(([l, v]) => `${esc(l)} ${v > 0 ? '+' : ''}${v}`).join(', ')}</span>` : ''}</td><td class="odds ${oddsClass(s.chance)}">${pct(s.chance)}</td></tr>`).join('')}</tbody></table>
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

function companiesBlock(state, m) {
  let h = '<h3>Companies</h3>';
  const comps = companiesOf(state, m.id).filter(k => activeMembers(state, k).length || k.assignment);
  for (const k of comps) {
    const members = activeMembers(state, k);
    const r = companyRatings(state, k);
    const assign = k.assignment ? (k.assignment.kind === 'guard' ? 'Stationed at home against foreign agents' : 'On an operation') : 'Available';
    const susp = Object.keys(state.suspicion).map(key => key.split(':').map(Number)).filter(([, c]) => c === k.id).map(([host]) => {
      const e = suspicionEstimate(state, m, host, k.id);
      return `${esc(state.civs[host].short)} ${e.lo}–${e.hi}`;
    });
    h += `<div class="card"><div class="row"><b>${esc(k.name)}</b><span class="chip ${k.assignment ? 'warn' : ''}">${esc(assign)}</span></div>
      <div class="ratings">${Object.keys(RATINGS).map(a => `<div title="${esc(RATINGS[a].full || RATINGS[a].label)}: derived from current members"><small>${RATINGS[a].label}</small><b class="band-${r[a].toLowerCase()}">${r[a]}</b></div>`).join('')}</div>
      <div class="party">${members.map(c => `<span class="pm ${c.health}">${esc(c.name)} · L${c.level} ${PROFESSIONS[c.profession].label}${c.status === 'home' || c.status === 'guard' ? '' : ` · ${c.status === 'away' ? 'abroad' : c.status === 'prisoner' ? 'imprisoned' : c.status}`}${!k.assignment && c.status === 'home' ? ` <button class="x" ${act('opsCmd', { type: 'leaveCompany', char: c.id })} aria-label="Remove ${esc(c.name)} from the company">×</button>` : ''}</span>`).join('')}</div>
      ${susp.length ? `<p class="small muted">Estimated suspicion abroad: ${susp.join(' · ')}</p>` : ''}`;
    const row = [];
    if (!k.assignment) {
      row.push(`<button class="btn" ${act('opsCmd', { type: 'guard', company: k.id, on: true })} ${members.some(c => c.status === 'home') ? '' : 'disabled'}>Station at home</button>`);
      const joinable = state.characters.filter(c => c.civ === m.id && c.health !== 'dead' && c.status === 'home' && c.company !== k.id && !companyOf(state, c)?.assignment);
      if (joinable.length && members.length < OPS.maxMembers) row.push(`<select data-act="joinCompany" data-arg='${esc(JSON.stringify({ company: k.id }))}' aria-label="Add a member to ${esc(k.name)}"><option value="">Add a member…</option>${joinable.map(c => `<option value="${c.id}">${esc(c.name)} (${PROFESSIONS[c.profession].label}${companyOf(state, c) ? ', from ' + esc(companyOf(state, c).name) : ''})</option>`).join('')}</select>`);
    } else if (k.assignment.kind === 'guard') row.push(`<button class="btn" ${act('opsCmd', { type: 'guard', company: k.id, on: false })}>Stand down</button><span class="small muted">${OPS.guardUpkeep} gold a month per member</span>`);
    if (row.length) h += `<div class="row">${row.join('')}</div>`;
    if (k.history.length) h += `<details class="small"><summary>Record</summary><div class="elog">${k.history.slice(-8).map(e => `<div>${formatDate(e.day)}: ${esc(e.text)}</div>`).join('')}</div></details>`;
    h += '</div>';
  }
  // form a new company
  const free = state.characters.filter(c => c.civ === m.id && c.health !== 'dead' && c.status === 'home' && !companyOf(state, c)?.assignment);
  opsDraft.form = opsDraft.form.filter(id => free.some(c => c.id === id));
  if (free.length) {
    const why = whyNotForm(state, m, null, opsDraft.form);
    h += `<details class="small" ${opsDraft.form.length ? 'open' : ''}><summary>Form a new company</summary>
      ${free.map(c => `<div class="pick ${opsDraft.form.includes(c.id) ? 'on' : ''}" ${act('formToggle', { id: c.id })}><input type="checkbox" ${opsDraft.form.includes(c.id) ? 'checked' : ''} tabindex="-1" aria-hidden="true"><span><b>${esc(c.name)}</b> <span class="muted small">L${c.level} ${PROFESSIONS[c.profession].label}${companyOf(state, c) ? ' · now in ' + esc(companyOf(state, c).name) : ''}</span></span></div>`).join('')}
      <div class="row"><button class="btn solid" ${act('formCompany')} ${why ? 'disabled' : ''}>Form company</button></div>${why && opsDraft.form.length ? `<div class="why">${esc(why)}</div>` : ''}</details>`;
  }
  return h;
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
