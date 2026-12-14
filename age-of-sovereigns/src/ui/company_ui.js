// Companies screen (OPS-01 companies, ch. 13 expeditions): each adventuring company is shown
// as one group with one overall assessment — what kind of company it is, what it excels at
// and where it is weak. Individual character sheets are one click away, never in the way.
// Pure rendering: reads state, returns HTML whose data-act buttons main.js routes to commands.

import { ANCESTRIES, OPS, TECHS, goodName } from '../sim/data.js';
const TECHS_LABEL = (t) => TECHS[t]?.label || t;
import { formatDate, whyNotCompanyExpedition, expeditionMembers } from '../sim/sim.js';
import {
  ATTRS, ATTR_LABEL, ATTR_NAME, PROFESSIONS, CLASS_NEEDS, whyNotClass, openPeoples, POLICIES, NODES, expNode, xpForLevel, hireCost, knownSites, siteSummary,
  expeditionCost, chars,
} from '../sim/sites.js';
import { BRANCHES, TALENTS, whyNotTalent, branchAccess } from '../sim/talents.js';
import { TIERS, TIER_ROMAN, FOUNDATIONAL, PROF_RULES, placeLabel } from '../sim/professions.js';
import { advanceOptions, advanceChecks, whyNotAdvance, nativeTrained } from '../sim/training.js';
import { portrait } from './portrait.js';
import { CAPS, CAP_ORDER, groupCaps, capSource, whoCan, capsOf, missingCaps, hasCap } from '../sim/capabilities.js';
import { voyagePlan, voyageCost, whyNotVoyage, chartTargets, wreckTargets, isleById, ISLES, VOY, voyView, voyNode, expeditionRoute, voyageCharted, voyageThreats, threatCover, ROLES, ROLE_IDS, resolveRoles, whyNotRoles, roleHolder, voyCursed, seaGrudge } from '../sim/voyages.js';
import { ageOf, ageLabel, lifespan, lifeFrac, MARKS, marksOf, mentorsOf, whyNotRetire, MORTAL, rosterOf } from '../sim/mortal.js';
import {
  companiesOf, activeMembers, readyMembers, companyProfile, RATINGS, whyNotForm, companyOf, suspicionEstimate,
} from '../sim/ops.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const bar = (frac) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const costLine = (cost) => Object.entries(cost).map(([k, v]) => `${v} ${k === 'civgoods' ? 'goods' : goodName(k)}`).join(', ');
const BAND = { None: 0, Poor: 1, Fair: 2, Good: 3, Strong: 4, Exceptional: 5 };

// UI drafts (not saved)
export const cui = { member: null, exp: { company: null, policy: 'balanced', site: null }, voy: { company: null, kind: 'wreck', target: null, policy: 'balanced', open: false, roles: {} }, form: [], formOpen: false };

export function healthLabel(c) {
  return { healthy: 'healthy', injured: `injured (${c.healDays} days)`, grave: `gravely injured (${c.healDays} days)`, dead: 'dead' }[c.health];
}

function assignmentText(state, k) {
  const a = k.assignment;
  if (!a) return activeMembers(state, k).some(c => c.status === 'home' && c.health === 'healthy') ? 'Ready' : 'Recovering';
  if (a.kind === 'guard') return 'Home duty';
  if (a.kind === 'rest') return `Resting · ${Math.max(1, a.until - state.day)} days`;
  if (a.kind === 'expedition') {
    const e = state.expeditions.find(x => x.id === a.exp);
    return e ? (e.phase === 'site' ? `In the ruin at ${state.provinces[e.site].name}` : e.phase === 'out' ? `Bound for ${state.provinces[e.site].name}` : 'Returning home') : 'On an expedition';
  }
  if (a.kind === 'voyage') {
    const v = (state.voyages || []).find(x => x.id === a.voy);
    return v ? (v.phase === 'sea' ? `At sea: ${v.title}` : v.phase === 'out' ? `Sailing: ${v.title}` : 'Sailing home') : 'At sea';
  }
  const op = state.ops.find(o => o.id === a.op);
  return op ? `Abroad in ${state.civs[op.target].short}` : 'On an operation';
}

// The group, at a glance: archetype, one line, strengths and weaknesses, five pips per axis.
export function profileCard(state, k, opts = {}) {
  const P = companyProfile(state, k);
  const order = Object.keys(RATINGS).sort((a, b) => BAND[P.ratings[b]] - BAND[P.ratings[a]]);
  const top = BAND[P.ratings[order[0]]];
  const members = activeMembers(state, k);
  let h = `<div class="profile ${opts.sel ? 'sel' : ''}"><div class="profile__h"><div><b>${esc(k.name)}</b><span class="profile__arch">${esc(P.title)}</span></div><span class="chip ${k.assignment ? 'warn' : ''}">${esc(assignmentText(state, k))}</span></div>
    <p class="profile__line">${esc(P.line)}</p>
    <div class="traits">${P.excels.map(x => `<span class="plus">Excels: ${esc(x)}</span>`).join('')}${P.weak.map(x => `<span class="minus">Weak: ${esc(x)}</span>`).join('')}</div>
    <div class="meter">${order.map(a => `<span title="${esc(RATINGS[a].full || RATINGS[a].label)}">${esc(RATINGS[a].full || RATINGS[a].label)}</span><div class="pips ${BAND[P.ratings[a]] === top && top >= 3 ? 'top' : ''}" title="${P.ratings[a]}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= BAND[P.ratings[a]] ? 'on' : ''}"></i>`).join('')}</div>`).join('')}</div>`;
  if (opts.members !== false) {
    h += `<div class="members" aria-label="Members">${members.map(c => `<button class="${c.health} ${cui.member === c.id ? 'on' : ''}" ${act('member', { id: c.id })} title="Open ${esc(c.name)}'s sheet">${esc(c.name.split(' ')[0])} · L${c.level} ${esc(PROFESSIONS[c.profession].label)}${c.ancestry !== state.civs[c.civ]?.ancestry ? ` (${esc(ANCESTRIES[c.ancestry].label)})` : ''}${c.talentPoints || c.attrPoints ? ' <span class="pts">●</span>' : ''}${c.status === 'prisoner' ? ' · held' : c.status === 'stranded' ? ' · far away' : ''}</button>`).join('')}</div>`;
    const sheet = members.find(c => c.id === cui.member);
    if (sheet) h += heroCard(state, sheet, { train: true, extra: memberActions(state, k, sheet) });
  }
  // CAP-01: what the company can do at all, and who provides it
  const G = groupCaps(members.filter(c => c.status !== 'prisoner'));
  h += `<div class="caps" aria-label="Capabilities">${CAP_ORDER.map(id => `<span class="cap ${G[id].length ? 'on' : ''}" data-tip="${esc(`<b>${CAPS[id].label}</b><p class='small'>${CAPS[id].desc}</p><p class='small'>${G[id].length ? G[id].map(c => `${c.name} (${capSource(c, id)})`).join(', ') : `No one: ${whoCan(id)} would bring it. Without it, some ways are closed and some dangers unseen.`}</p>`)}">${esc(CAPS[id].label)}</span>`).join('')}</div>`;
  const mentors = mentorsOf(state, k);
  h += `<p class="small"><span class="muted">Purse</span> <b>${Math.floor(k.funds || 0)} gold</b> · ${members.length}/${OPS.maxMembers} members${members.length < OPS.maxMembers ? ' · <span class="muted">a place is open: hire below</span>' : ''}${mentors.length ? ` · <span class="muted">Mentors</span> ${mentors.map(m => `${esc(m.name)} (L${m.level}, ${ageOf(state, m)})`).join(', ')}` : ''}</p>`;
  if (opts.actions) h += opts.actions;
  return h + '</div>';
}

function memberActions(state, k, c) {
  if (k.assignment || c.status !== 'home') return '';
  const civ = state.civs[c.civ], rw = whyNotRetire(state, civ, c);
  return `<div class="row"><button class="btn" ${act('opsCmd', { type: 'leaveCompany', char: c.id })}>Leave the company</button><button class="btn" ${act('dismiss', { char: c.id })}>Dismiss from service</button>`
    + `<button class="btn" ${rw ? 'disabled' : act('opsCmd', { type: 'retire', char: c.id })} title="${esc(rw || 'Leaves the road and teaches the younger members of the company')}">Retire to teach</button></div>${rw && c.level >= MORTAL.retireLevel ? `<div class="why">${esc(rw)}</div>` : ''}`;
}

// GEN-01: age against the people's lifespan, and the traits with what they do
function lifeLine(state, c) {
  const a = ageOf(state, c);
  if (a == null) return '';
  const L = lifespan(c.ancestry), f = lifeFrac(state, c);
  return `<div class="small life" title="${esc(`${ANCESTRIES[c.ancestry].plural} grow old at about ${L.old} and rarely pass ${L.max}`)}"><span class="muted">Age</span> ${esc(ageLabel(state, c))}${c.died ? ` · died of ${esc(c.died.cause)}` : ''} <span class="lifebar"><i style="width:${(f * 100).toFixed(0)}%"></i></span></div>`;
}
export function traitChips(c) {
  return `<span class="chip" title="Personality: shapes who they get on with">${esc(c.trait)}</span>` + marksOf(c).map(id => `<span class="chip ${MARKS[id].wound ? 'warn' : ''}" title="${esc(MARKS[id].desc)}">${esc(MARKS[id].label)}</span>`).join(' ');
}

export function talentBlock(state, c) {
  const learned = new Set(c.talents || []);
  let h = `<details class="talents"${c.talentPoints ? ' open' : ''}><summary>Talents · ${learned.size} learned${c.talentPoints ? ` · <b>${c.talentPoints} to spend</b>` : ''}</summary>`;
  for (const [bid, b] of Object.entries(BRANCHES)) {
    const accs = branchAccess(state, c, bid);
    const nodes = TALENTS.filter(t => t.branch === bid);
    if (accs && b.magic && !nodes.some(t => learned.has(t.id))) { h += `<div class="tb off"><span class="tb__n">${b.tree} · ${b.label}</span><span class="small muted">${esc(accs)}</span></div>`; continue; }
    h += `<div class="tb${accs ? ' off' : ''}"${accs ? ` title="${esc(accs)}"` : ''}><span class="tb__n">${b.tree} · ${b.label}</span><span class="nodes">${nodes.map(t => {
      const own = learned.has(t.id); const why = own ? null : whyNotTalent(state, c, t.id);
      return `<button class="node ${own ? 'on' : why ? '' : 'can'}" ${own || why ? 'aria-disabled="true"' : act('talent', { char: c.id, node: t.id })} data-tip="${esc(`<b>${t.letter} · ${t.label}</b><p class='small'>${t.effect}</p>${!own && why ? `<p class='small muted'>${why}</p>` : ''}`)}">${t.letter}</button>`;
    }).join('')}</span></div>`;
  }
  return h + '</details>';
}

export function heroCard(state, c, opts = {}) {
  const next = xpForLevel(c.level + 1), prev = xpForLevel(c.level);
  const Pc = PROFESSIONS[c.profession];
  const profs = Object.entries(c.prof).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${PROFESSIONS[k].label} ${v}`).join(' · ');
  const status = { away: state.ops.some(o => o.stage !== 'done' && o.members.includes(c.id)) ? 'on an operation' : 'on expedition', guard: 'on home duty', prisoner: 'imprisoned abroad', stranded: 'left on a far shore', training: 'in training' }[c.status] || c.status;
  const career = (c.career || []).map(x => PROFESSIONS[x.from]?.label).concat(c.career?.length ? [Pc.label] : []);
  return `<div class="hero tier${Pc.tier}"><div class="hero__h">${portrait(c)}<div class="hero__id"><b>${esc(c.name)}</b><span class="small muted">L${c.level} ${ANCESTRIES[c.ancestry].label} ${Pc.label.toLowerCase()} · rank ${c.prof[c.profession] || 0}</span>
    <span class="tierbadge t${Pc.tier}" title="${esc(TIERS[Pc.tier])} profession">${TIER_ROMAN[Pc.tier]} · ${esc(TIERS[Pc.tier])}</span>${c.trainedIn ? ` <span class="small muted">trained in ${esc(c.trainedIn)}</span>` : ''}</div></div>
    ${c.civ !== null ? bar((c.xp - prev) / Math.max(1, next - prev)) : ''}
    <div class="attrs">${ATTRS.map(a => `<div class="attr" title="${ATTR_NAME[a]}"><small>${ATTR_LABEL[a]}</small>${c.attrs[a]}${opts.train && c.attrPoints > 0 && c.attrs[a] < 20 ? `<button ${act('train', { char: c.id, attr: a })} aria-label="Train ${ATTR_NAME[a]}">+</button>` : ''}</div>`).join('')}</div>
    <div class="small"><span class="chip" data-tip="${esc(`<b>${Pc.label}</b><p class='small'>${Pc.desc}</p><p class='small'>${Pc.gifts.join(' · ')}</p>`)}">${esc(Pc.label)}</span> <span class="muted" title="Rank in each profession practised (0–20); a rank counts for every check of its line">Ranks:</span> ${esc(profs)}</div>
    ${career.length ? `<div class="small career"><span class="muted">Path:</span> ${career.map(esc).join(' → ')}</div>` : ''}
    ${lifeLine(state, c)}
    <div class="small"><span class="muted">Can:</span> ${capsOf(c).map(id => `<span class="cap on" title="${esc(`${CAPS[id].desc} (${capSource(c, id)})`)}">${esc(CAPS[id].label)}</span>`).join(' ') || '<span class="muted">nothing beyond nerve and muscle</span>'}</div>
    <div class="small">${traitChips(c)} <span class="muted">${marksOf(c).map(id => esc(MARKS[id].desc)).join(' ')}</span></div>
    <div class="small muted">${c.civ !== null ? `${status} · ${healthLabel(c)} · ${c.xp} XP` : `level ${c.level}`}${c.attrPoints ? ` · <b style="color:var(--brass-hi)">${c.attrPoints} attribute point${c.attrPoints > 1 ? 's' : ''}</b>` : ''}</div>
    ${c.deeds.length ? `<div class="small" style="margin-top:4px">${c.deeds.map(d => '★ ' + esc(d)).join('<br>')}</div>` : ''}
    ${opts.train && c.civ !== null ? advanceBlock(state, c) : ''}
    ${opts.train ? talentBlock(state, c) : ''}
    ${opts.extra || ''}</div>`;
}

// CLS-01: where this person's profession can lead, and what each step asks
export function advanceBlock(state, c) {
  const civ = state.civs[c.civ], Pc = PROFESSIONS[c.profession];
  if (c.status === 'training' && c.training) {
    const t = c.training, done = 1 - t.days / t.total;
    return `<div class="advance"><b>Training as ${esc(PROFESSIONS[t.to].label)}</b> <span class="small muted">${esc(t.place)} · ${Math.max(1, Math.ceil(t.days / 30))} months left</span>${bar(done)}</div>`;
  }
  const opts = advanceOptions(c);
  if (!opts.length) return `<p class="small muted advance">No profession leads on from ${esc(Pc.label.toLowerCase())}: the summit of this line. Level and rank still rise.</p>`;
  // what the realm does not know yet is one line; the rest, ready first, in full
  const unknown = opts.filter(id => !advanceChecks(state, civ, c, id)[0].ok);
  const known = opts.filter(id => !unknown.includes(id)).sort((x, y) => (whyNotAdvance(state, civ, c, x) ? 1 : 0) - (whyNotAdvance(state, civ, c, y) ? 1 : 0) || PROFESSIONS[x].tier - PROFESSIONS[y].tier);
  const rows = known.map(id => {
    const P = PROFESSIONS[id], checks = advanceChecks(state, civ, c, id), why = whyNotAdvance(state, civ, c, id);
    return `<div class="adv ${why ? '' : 'ready'}"><div class="row"><b>${esc(P.label)}</b><span class="tierbadge t${P.tier}">${TIER_ROMAN[P.tier]}</span><span class="small muted">${esc(P.gifts.join(' · '))}</span></div>
      <ul class="checks">${checks.map(x => `<li class="${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'} ${esc(x.text)}</li>`).join('')}</ul>
      <button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : act('advance', { char: c.id, to: id })} title="${esc(why || `Begin training: ${P.train.gold} gold, ${P.train.months} months away from the road`)}">Train as ${esc(P.label)}</button></div>`;
  });
  const ready = opts.filter(id => !whyNotAdvance(state, civ, c, id)).length;
  return `<details class="advance"${ready ? ' open' : ''}><summary>Advancement · ${opts.length} path${opts.length > 1 ? 's' : ''}${ready ? ` · <b>${ready} ready</b>` : ''}</summary>
    <p class="small muted">Training keeps level, experience, talents and history; the new profession starts at rank ${PROF_RULES.startRank}. Staying ${/^[aeiou]/i.test(Pc.label) ? 'an' : 'a'} ${esc(Pc.label.toLowerCase())} for life is an honourable choice: rank keeps rising with every level.</p>${rows.join('')}
    ${unknown.length ? `<p class="small muted">Not yet known to ${esc(civ.short)}: ${unknown.map(id => `<span data-tip="${esc(`<b>${PROFESSIONS[id].label}</b> · ${TIERS[PROFESSIONS[id].tier]}<p class='small'>${PROFESSIONS[id].desc}</p><p class='small muted'>${advanceChecks(state, civ, c, id)[0].text}</p>`)}">${esc(PROFESSIONS[id].label)}</span>`).join(', ')}.</p>` : ''}</details>`;
}

// CLS-01: the realm's professions as trees, from each foundational calling
export function professionTree(state, m) {
  const trained = new Set(nativeTrained(state, m));
  const have = new Set(state.characters.filter(c => c.civ === m.id && c.health !== 'dead').map(c => c.profession));
  const chip = (id) => {
    const P = PROFESSIONS[id], known = !whyNotClass(m, id);
    const st = P.tier === 1 ? (known ? 'open' : 'shut') : trained.has(id) ? 'open' : known ? 'known' : 'shut';
    const tip = `<b>${P.label}</b> · ${TIERS[P.tier]}<p class='small'>${P.desc}</p><p class='small'>${P.gifts.join(' · ')}</p><p class='small muted'>${st === 'open' ? (P.tier === 1 ? 'Open: your people follow this calling.' : 'Known, and your realm can teach it.') : st === 'known' ? `Known; nowhere to learn it yet: ${(P.train?.at || []).map(placeLabel).join(' or ')} or a teacher.` : whyNotClass(m, id) || ''}</p>${m.founders?.[id] ? `<p class='small'>Founded by ${m.founders[id].name}</p>` : ''}`;
    return `<span class="pchip ${st} t${P.tier}${have.has(id) ? ' have' : ''}" data-tip="${esc(tip)}">${esc(P.icon || '')} ${esc(P.label)}</span>`;
  };
  const rows = FOUNDATIONAL.map(r => {
    const adv = PROFESSIONS[r].options.filter(id => PROFESSIONS[id].tier === 2);
    const mas = [...new Set(adv.flatMap(id => PROFESSIONS[id].options).filter(id => PROFESSIONS[id].tier === 3))];
    return `<div class="ptree__row">${chip(r)}<span class="arrow">→</span><span>${adv.map(chip).join(' ')}</span><span class="arrow">${mas.length ? '→' : ''}</span><span>${mas.map(chip).join(' ')}</span></div>`;
  });
  const exc = Object.keys(PROFESSIONS).filter(id => PROFESSIONS[id].tier === 4);
  return `<details class="ptree small"><summary><b>Professions</b> · ${Object.keys(PROFESSIONS).filter(id => !whyNotClass(m, id)).length} known, ${trained.size} taught in ${esc(m.short)}</summary>
    <p class="muted">Foundational callings come from your own people. Research opens an advanced, master or exceptional profession; it must then be learned, at the right building or from a teacher, and nobody is changed by research alone. Until you can teach one, trained foreigners may come from realms you hold a treaty with.</p>
    ${rows.join('')}<div class="ptree__row exc"><span class="muted">Exceptional:</span> ${exc.map(chip).join(' ')}</div>
    <p class="muted ptree__row exc"><span class="pchip open">known and taught</span> <span class="pchip known">known, nowhere to learn</span> <span class="pchip shut">unknown</span></p></details>`;
}

// Send a company to a ruin: pick the company, the pace, go. Used by the Companies screen and
// by a ruin's inspector on the map.
export function expeditionForm(state, m, siteId, fixedCompany = null) {
  const D = cui.exp;
  const comps = companiesOf(state, m.id).filter(k => !k.assignment && readyMembers(state, k).length);
  if (fixedCompany != null) D.company = fixedCompany;
  if (!comps.some(k => k.id === D.company)) D.company = comps[0]?.id ?? null;
  if (siteId != null) D.site = siteId;
  const sites = knownSites(state, m);
  if (!sites.some(p => p.id === D.site)) D.site = sites[0]?.id ?? null;
  if (D.site == null) return '<p class="small muted">No ancient site is known yet. Ruins (◈) are found when your surveyors survey a province that holds one.</p>';
  if (!comps.length) return '<p class="small muted">No company is free with a fit member at home.</p>';
  const k = state.companies.find(x => x.id === D.company);
  const why = whyNotCompanyExpedition(state, m, D.site, D.company, D.policy);
  const n = expeditionMembers(state, k).length;
  const route = expeditionRoute(state, m, D.site); // VOY-01: by road, or by sea where no road goes
  const d = route ? route.days : 0;
  let h = '';
  if (siteId == null) h += `<div class="row"><label class="small muted" for="exp-site">Ruin</label><select id="exp-site" data-act="expDraft" data-field="site">${sites.map(p => `<option value="${p.id}" ${p.id === D.site ? 'selected' : ''}>${esc(p.name)}${p.site.sanctum === 'sealed' ? ' (sealed)' : p.site.flooded ? ' (flooded)' : p.site.sanctum === 'taken' ? ' (emptied)' : ''}</option>`).join('')}</select></div>`;
  if (fixedCompany == null) h += `<div class="row"><label class="small muted" for="exp-company">Company</label><select id="exp-company" data-act="expDraft" data-field="company">${comps.map(x => `<option value="${x.id}" ${x.id === D.company ? 'selected' : ''}>${esc(x.name)} · ${esc(companyProfile(state, x).title)}</option>`).join('')}</select></div>`;
  h += `<div class="seg">${Object.entries(POLICIES).map(([id, v]) => `<button class="${D.policy === id ? 'on' : ''}" ${act('expSet', { policy: id })}>${v.label}<small>${v.supplies} days${v.note ? ' · ' + v.note : ''}</small></button>`).join('')}</div>
    <div class="row"><button class="btn solid" ${act('expLaunch')} ${why ? 'disabled' : ''}>Send ${esc(k ? k.name : 'the company')}</button><span class="small muted">${n} going · about ${d} days away${route && route.bySea ? ` (by ship from ${esc(state.provinces[route.port].name)})` : ''} · ${costLine(expeditionCost(Math.max(1, n), D.policy))}</span></div>${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  return h;
}

export function expeditionCard(state, e) {
  const site = state.provinces[e.site];
  const k = e.company != null ? state.companies.find(x => x.id === e.company) : null;
  const members = chars(state, e.members);
  const hurt = members.filter(c => c.health !== 'healthy');
  const where = e.phase === 'out' ? `On the road: ${days(e.daysLeft)}` : e.phase === 'home' ? `Returning home: ${days(e.daysLeft)}` : e.acting ? `${expNode(state, e).title}: attempt under way (${days(e.daysLeft)})` : `${expNode(state, e).title}: awaiting orders`;
  return `<div class="card ${e.decision ? 'offer' : ''}"><div class="row"><b>${esc(k ? k.name : 'Expedition')}</b><span class="small muted">to ${esc(site.name)}</span></div>
    <p class="small"><b>${esc(where)}</b> · supplies ${e.supplies} days${hurt.length ? ` · <span class="down">${hurt.map(c => `${esc(c.name.split(' ')[0])} ${healthLabel(c)}`).join(', ')}</span>` : ''}</p>
    <div class="elog">${e.log.slice(-3).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>
    <div class="row">${e.decision ? `<button class="btn solid" ${act('openDecision')}>Give orders</button>` : ''}${e.phase !== 'home' ? `<button class="btn" ${act('expRecall', { exp: e.id })}>Recall</button>` : ''}<button class="btn" ${act('goto', { prov: e.site })}>Show on map</button></div></div>`;
}

// CAP-01: what a candidate would bring that each company lacks
function bringsLine(state, m, c) {
  const can = capsOf(c);
  const parts = companiesOf(state, m.id).filter(k => !k.fallen && activeMembers(state, k).length).map(k => {
    const gap = missingCaps(activeMembers(state, k)).filter(id => can.includes(id));
    return gap.length ? `${esc(k.name)}: ${gap.map(id => esc(CAPS[id].label)).join(', ')}` : null;
  }).filter(Boolean);
  return parts.length ? `<p class="small"><span class="muted">Would bring</span> ${parts.join(' · ')}</p>` : '';
}

export function companiesScreen(state) {
  const m = state.civs[state.playerCiv];
  let h = `<p class="small muted">Your adventurers work as companies. A company goes where it is sent as one group: into ruins, abroad on operations, or on home duty against foreign agents. Each adventurer is paid 1 gold a month, from their company's purse while it holds any. What a company finds in the ruins is its own: sold treasure goes two thirds to its purse and a third to the crown; a relic the crown may buy. Adventurers grow old: veterans may retire to teach, and the old die in their beds.</p>
    <label class="toggle"><input type="checkbox" ${m.autoTrain ? 'checked' : ''} ${act('autoTrain', { on: !m.autoTrain })}> Train adventurers automatically as they gain experience</label>`;
  const active = state.expeditions.filter(e => e.civ === m.id && e.phase !== 'done');
  if (active.length) h += '<h3>Expeditions under way</h3>' + active.map(e => expeditionCard(state, e)).join('');
  const sailing = (state.voyages || []).filter(v => v.civ === m.id && v.phase !== 'done');
  if (sailing.length) h += '<h3>Voyages under way</h3>' + sailing.map(v => voyageCard(state, v)).join('');
  h += seaBlock(state, m); // VOY-01

  h += '<h3>Your companies</h3>';
  const comps = companiesOf(state, m.id).filter(k => activeMembers(state, k).length || k.assignment);
  if (!comps.length) h += '<p class="small muted">No companies. Hire adventurers from the hall below and found one.</p>';
  for (const k of comps) {
    const rows = [];
    if (!k.assignment && readyMembers(state, k).length) {
      rows.push(`<button class="btn solid" ${act('expPick', { company: k.id })}>Send to a ruin</button>`);
      rows.push(`<button class="btn" ${act('voyPick', { company: k.id })}>Send to sea</button>`);
      rows.push(`<button class="btn" ${act('opsPlan', { company: k.id })}>Plan an operation</button>`);
      rows.push(`<button class="btn" ${act('opsCmd', { type: 'guard', company: k.id, on: true })}>Home duty</button>`);
    } else if (k.assignment && k.assignment.kind === 'guard') rows.push(`<button class="btn" ${act('opsCmd', { type: 'guard', company: k.id, on: false })}>Stand down</button><span class="small muted">${OPS.guardUpkeep} gold a month per member</span>`);
    let actions = rows.length ? `<div class="row">${rows.join('')}</div>` : '';
    if (cui.exp.company === k.id && cui.exp.open) actions += `<div class="card">${expeditionForm(state, m, null, k.id)}</div>`;
    if (cui.voy.company === k.id && cui.voy.open && !k.assignment) actions += `<div class="card">${voyageForm(state, m, k)}</div>`;
    if (!k.assignment) {
      const joinable = state.characters.filter(c => c.civ === m.id && c.health !== 'dead' && c.status === 'home' && c.company !== k.id && !companyOf(state, c)?.assignment);
      if (joinable.length && activeMembers(state, k).length < OPS.maxMembers) actions += `<div class="row"><select data-act="joinCompany" data-arg='${esc(JSON.stringify({ company: k.id }))}' aria-label="Add a member to ${esc(k.name)}"><option value="">Add a member…</option>${joinable.map(c => `<option value="${c.id}">${esc(c.name)} (${PROFESSIONS[c.profession].label}${companyOf(state, c) ? ', from ' + esc(companyOf(state, c).name) : ''})</option>`).join('')}</select></div>`;
    }
    const susp = Object.keys(state.suspicion).map(key => key.split(':').map(Number)).filter(([, c]) => c === k.id).map(([host]) => {
      const e = suspicionEstimate(state, m, host, k.id);
      return `${esc(state.civs[host].short)} ${e.lo}–${e.hi}`;
    });
    if (susp.length) actions += `<p class="small muted">Estimated suspicion abroad: ${susp.join(' · ')}</p>`;
    if (k.history.length) actions += `<details class="small"><summary>Record</summary><div class="elog">${k.history.slice(-8).map(e => `<div>${formatDate(e.day)}: ${esc(e.text)}</div>`).join('')}</div></details>`;
    h += profileCard(state, k, { actions });
  }

  // loose adventurers and new companies
  const free = state.characters.filter(c => c.civ === m.id && c.health !== 'dead' && c.status === 'home' && !companyOf(state, c)?.assignment);
  cui.form = cui.form.filter(id => free.some(c => c.id === id));
  const loose = free.filter(c => !companyOf(state, c));
  if (loose.length) h += `<p class="note">${loose.map(c => `<b>${esc(c.name)}</b>`).join(', ')} ${loose.length > 1 ? 'are' : 'is'} in your service but in no company.</p>`;
  if (free.length) {
    const why = whyNotForm(state, m, null, cui.form);
    h += `<details class="small" ${cui.form.length || cui.formOpen ? 'open' : ''}><summary>Found a new company</summary>
      ${free.map(c => `<div class="pick ${cui.form.includes(c.id) ? 'on' : ''}" ${act('formToggle', { id: c.id })}><input type="checkbox" ${cui.form.includes(c.id) ? 'checked' : ''} tabindex="-1" aria-hidden="true"><span><b>${esc(c.name)}</b> <span class="muted small">L${c.level} ${PROFESSIONS[c.profession].label}${companyOf(state, c) ? ' · now in ' + esc(companyOf(state, c).name) : ''}</span></span></div>`).join('')}
      <div class="row"><button class="btn solid" ${act('formCompany')} ${why ? 'disabled' : ''}>Found company</button></div>${why && cui.form.length ? `<div class="why">${esc(why)}</div>` : ''}</details>`;
  }

  h += `<h3>Adventurers' hall</h3><p class="small muted">Candidates wait up to two years; new ones arrive each December to fill empty places. Hiring takes one person from your capital into your service. ${rosterOf(state, m.id).length}/10 in active service.</p>`;
  {
    const peoples = openPeoples(state, m);
    h += professionTree(state, m) + `
      <p class="small"><b>Peoples:</b> ${peoples.map(a => esc(ANCESTRIES[a].plural)).join(', ')}${peoples.length < 2 ? ' <span class="muted">· Foreigners come once you hold a treaty with a realm of another people.</span>' : ''}</p>`;
  }
  const purses = companiesOf(state, m.id).filter(k => !k.fallen && activeMembers(state, k).length < OPS.maxMembers && (!k.assignment || k.assignment.kind === 'rest'));
  h += (m.hall || []).map((c, i) => heroCard(state, c, { extra: `<div class="row"><button class="btn" ${act('hire', { index: i })} ${m.stock.gold < hireCost(c) ? 'disabled' : ''}>Hire for ${hireCost(c)} gold</button>${purses.map(k => `<button class="btn" ${act('hire', { index: i, company: k.id })} ${(k.funds || 0) < hireCost(c) ? `disabled title="${esc(`${k.name}'s purse holds ${Math.floor(k.funds || 0)} gold`)}"` : ''}>Hire into ${esc(k.name)} from its purse</button>`).join('')}${c.until ? `<span class="small muted">waits until ${formatDate(c.until)}</span>` : ''}</div>${bringsLine(state, m, c)}` })).join('') || '<p class="small muted">No candidates this year.</p>';
  const retired = state.characters.filter(c => c.civ === m.id && c.status === 'retired' && c.health !== 'dead');
  if (retired.length) h += `<p class="small"><span class="muted">Retired:</span> ${retired.map(c => `${esc(c.name)} (${ageOf(state, c)}${c.mentorOf != null ? `, teaching in ${esc(state.companies.find(k => k.id === c.mentorOf)?.name || '')}` : ''})`).join(', ')}</p>`;
  const fallen = state.characters.filter(c => c.civ === m.id && c.health === 'dead');
  if (fallen.length) h += `<details class="small"><summary>Remembered (${fallen.length})</summary>${fallen.slice(-20).reverse().map(c => `<div>${esc(c.name)}, ${esc(ANCESTRIES[c.ancestry].label.toLowerCase())} ${esc(PROFESSIONS[c.profession].label.toLowerCase())}, L${c.level}${c.died ? `: died of ${esc(c.died.cause)}, aged ${c.died.age}, ${formatDate(c.died.day)}` : ''}${c.deeds.length ? ` · ★ ${esc(c.deeds[c.deeds.length - 1])}` : ''}</div>`).join('')}</details>`;
  const gone = companiesOf(state, m.id).filter(k => k.fallen);
  if (gone.length) h += `<p class="small muted">Companies passed into memory: ${gone.map(k => `${esc(k.name)} (${formatDate(k.founded)}–${formatDate(k.fallen)})`).join(', ')}</p>`;
  const done = state.expeditions.filter(e => e.civ === m.id && e.phase === 'done').slice(-4).reverse();
  if (done.length) h += '<h3>Past expeditions</h3>' + done.map(e => `<details class="small"><summary>${esc(state.provinces[e.site].name)} — ${esc(e.outcome || 'returned')} (${formatDate(e.ended)})</summary><div class="elog">${e.log.map(l => `<div>${esc(l.text)}</div>`).join('')}</div></details>`).join('');
  return h;
}

// A site's company summary for the ruin inspector.
export function siteKnowledge(state, m, p) {
  return siteSummary(state, m, p);
}

// ------------------------------------------------------------------ VOY-01: voyages
const VOY_KINDS = { wreck: 'Dive a wreck', isle: 'Sail for a far isle' }; // charting the seas is the surveyors' work
function voyTargets(state, m) {
  return {
    chart: chartTargets(state, m).map(z => ({ id: z.id, label: `${z.name}${z.ocean ? ' (the open ocean beyond)' : ''}${z.firstCharted == null ? ' · uncharted by anyone' : ''}` })),
    wreck: wreckTargets(state, m).map(w => ({ id: w.id, label: `${w.name} · ${state.seas[w.sea].name}${w.kind === 'battle' ? ` · ${w.ships} ships` : ''}` })),
    isle: (state.isles || []).filter(i => i.known[m.id] != null).map(i => ({ id: i.id, label: `${i.name} · ${ISLES[i.kind].label.toLowerCase()}` })),
  };
}
export function voyageForm(state, m, k) {
  const D = cui.voy;
  const T = voyTargets(state, m);
  if (!T[D.kind].some(t => t.id === D.target)) D.target = T[D.kind][0]?.id ?? null;
  const members = expeditionMembers(state, k);
  const sea = groupCaps(members.map(id => state.characters.find(c => c.id === id)))[ 'seafaring' ];
  let h = `<div class="seg">${Object.entries(VOY_KINDS).map(([id, label]) => `<button class="${D.kind === id ? 'on' : ''}" ${act('voySet', { kind: id, target: null })}>${label}<small>${T[id].length} known</small></button>`).join('')}</div>`;
  if (!T[D.kind].length) {
    h += `<p class="small muted">${D.kind === 'wreck' ? 'You know of no wreck to dive. Your surveyors find a sea\'s wrecks when they chart it (select a sea); sea battles leave new ones.' : 'You know of no far isle. Have your surveyors chart an open-ocean sea, or find a chart in an old wreck.'}</p>`;
    return h;
  }
  h += `<div class="row"><label class="small muted" for="voy-target">Bound for</label><select id="voy-target" data-act="voyDraft" data-field="target">${T[D.kind].map(t => `<option value="${t.id}" ${t.id === D.target ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></div>`;
  const plan = voyagePlan(state, m, D.kind, D.target);
  const why = whyNotVoyage(state, m, D.kind, D.target, members, D.policy) || whyNotRoles(state, members, resolveRoles(state, members, D.roles));
  if (D.kind === 'isle') { const i = isleById(state, D.target); if (i) h += `<p class="small"><span class="muted">${esc(ISLES[i.kind].label)}:</span> ${esc(ISLES[i.kind].sight)}</p>`; }
  h += `<p class="small">${sea.length ? `<span class="plus">Seafaring: ${esc(sea.map(c => c.name.split(' ')[0]).join(', '))}</span> · the sea's better ways are open` : '<span class="minus">No seafarer aboard</span> · only the hard ways through storm and fog are open, and no one can navigate'}</p>`;
  h += threatsHtml(state, m, D, members) + rolesHtml(state, members, D);
  h += `<div class="seg">${Object.entries(POLICIES).map(([id, v]) => `<button class="${D.policy === id ? 'on' : ''}" ${act('voySet', { policy: id })}>${v.label}<small>${v.supplies} days${v.note ? ' · ' + v.note : ''}</small></button>`).join('')}</div>
    <div class="row"><button class="btn solid" ${act('voyLaunch')} ${why ? 'disabled' : ''}>Set sail</button><span class="small muted">${members.length} aboard${plan && !plan.why ? ` · from ${esc(state.provinces[plan.port].name)} · about ${plan.days} days there and back${plan.far ? ' · the open ocean' : ''}` : ''} · ${costLine(voyageCost(Math.max(1, members.length), D.policy))} (the ship ${VOY.charter} gold)</span></div>
    ${why ? `<p class="small down">${esc(why)}</p>` : ''}`;
  return h;
}
// VOY-02: the threats on the route and what in the party answers them.
function threatsHtml(state, m, D, members) {
  const T = voyageThreats(state, m, D.kind, D.target);
  if (!T.length) return '';
  const rows = T.map(t => {
    if (!t.known) return { t, html: `<div class="small"><b>Unknown waters</b> <span class="muted">· no chart of yours shows what waits in ${esc(t.where)}</span></div>` };
    const c = threatCover(state, t, members);
    const grudge = t.where === 'the sea remembers a boast';
    const counters = c.caps.length ? c.caps.map(cp => `<span class="tag ${c.have.includes(cp) ? 'plus' : 'minus'}" title="${esc(CAPS[cp].desc)}">${esc(CAPS[cp].label)}</span>`).join('') : '<span class="muted">a choice, not a test</span>';
    return { t, c, html: `<div class="small"><b>${esc(c.title)}</b>${t.goal ? ' <span class="muted">· the goal</span>' : ` <span class="muted">· ${esc(t.where)}</span>`}${grudge ? ' <span class="down">(your boast)</span>' : ''} ${counters}</div>` };
  });
  const tests = rows.filter(r => !r.c || r.c.caps.length);
  const covered = tests.filter(r => r.c && r.c.covered).length;
  return `<div class="card voythreat"><div class="row"><b>Threats on the way</b><span class="small ${covered === tests.length ? 'plus' : 'muted'}">${covered} of ${tests.length} covered</span></div>${rows.map(r => r.html).join('')}
    <p class="small muted">Green: someone aboard opens the better way through. Red: only the hard way. The sea may also ask a hard choice of the party on the way.</p></div>`;
}
function rolesHtml(state, members, D) {
  const roles = resolveRoles(state, members, D.roles);
  const cs = members.map(id => state.characters.find(c => c.id === id)).filter(Boolean);
  return `<div class="card"><b>Posts aboard</b>${ROLE_IDS.map(r => {
    const R = ROLES[r];
    const ok = cs.filter(c => !R.cap || hasCap(c, R.cap));
    return `<div class="row"><label class="small" for="voy-role-${r}" title="${esc(R.desc)}">${esc(R.label)}${R.cap ? ` <span class="muted">(${esc(CAPS[R.cap].label)})</span>` : ''}</label><select id="voy-role-${r}" data-act="voyRole" data-field="${r}"><option value="-1" ${roles[r] == null ? 'selected' : ''}>none</option>${ok.map(c => `<option value="${c.id}" ${roles[r] === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><p class="small muted">${esc(R.desc)}</p>`;
  }).join('')}</div>`;
}
export function voyageCard(state, v) {
  const k = v.company != null ? state.companies.find(x => x.id === v.company) : null;
  const hurt = chars(state, v.members).filter(c => c.health !== 'healthy');
  const node = v.phase === 'sea' ? voyNode(v) : null;
  const where = v.phase === 'out' ? `Under sail: ${days(v.daysLeft)}` : v.phase === 'home' ? `Sailing home: ${days(v.daysLeft)}` : v.acting ? `${node.title}: under way (${days(v.daysLeft)})` : `${node.title}: awaiting orders`;
  return `<div class="card ${v.decision ? 'offer' : ''}"><div class="row"><b>${esc(k ? k.name : 'Voyage')}</b><span class="small muted">${esc(v.title)} · stage ${Math.min(v.stage + 1, v.stages.length)} of ${v.stages.length}</span></div>
    <p class="small"><b>${esc(where)}</b> · supplies ${v.supplies} days${ROLE_IDS.some(r => roleHolder(state, v, r)) ? ` · ${ROLE_IDS.filter(r => roleHolder(state, v, r)).map(r => `${esc(ROLES[r].label.toLowerCase())} ${esc(roleHolder(state, v, r).name.split(' ')[0])}`).join(', ')}` : ''}${voyCursed(state, v) ? ' · <span class="down">cursed at sea</span>' : ''}${hurt.length ? ` · <span class="down">${hurt.map(c => `${esc(c.name.split(' ')[0])} ${healthLabel(c)}`).join(', ')}</span>` : ''}</p>
    <div class="elog">${v.log.slice(-3).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>
    <div class="row">${v.decision ? `<button class="btn solid" ${act('openDecision')}>Give orders</button>` : ''}${v.phase !== 'home' ? `<button class="btn" ${act('voyRecall', { voy: v.id })}>Recall</button>` : ''}</div></div>`;
}
// What the realm knows of the sea: charts, wrecks, isles and trading posts.
export function seaBlock(state, m) {
  const charted = state.seas.filter(z => voyageCharted(m, z.id));
  const wrecks = (state.wrecks || []).filter(w => w.known[m.id] != null);
  const isles = (state.isles || []).filter(i => i.known[m.id] != null);
  if (!charted.length && !wrecks.length && !isles.length) return '<h3>The sea</h3><p class="small muted">Your surveyors chart the seas as they survey land: select a sea and send them. A chart shows its far coasts, its wrecks and, beyond the open ocean, the far isles. Then a company can go to sea from one of your harbour towns to dive the wrecks and make landfall on the isles.</p>';
  let h = `<h3>The sea</h3><p class="small muted">Surveyors chart the seas (select a sea and send them); companies dive the wrecks and sail for the far isles.</p>${seaGrudge(state, m) ? `<p class="small down">The deep remembers your boast: far voyages meet a beast, and it fights harder (${Math.ceil((m.seaGrudge - state.day) / 365)} more years).</p>` : ''}<p class="small">Charted: ${charted.length ? charted.map(z => esc(z.name) + (z.firstCharted === m.id ? ' ★' : '')).join(', ') : 'none yet'}</p>`;
  if (wrecks.length) h += `<p class="small"><span class="muted">Wrecks</span> ${wrecks.map(w => `${esc(w.name)} (${esc(state.seas[w.sea].name)}${w.salvaged != null ? `, picked clean${w.salvaged === m.id ? ' by you' : ''}` : ''})`).join(' · ')}</p>`;
  if (isles.length) h += `<p class="small"><span class="muted">Far isles</span> ${isles.map(i => `${esc(i.name)}, ${esc(ISLES[i.kind].label.toLowerCase())}${i.post && i.post.civ === m.id && i.post.until > state.day ? ` · your trading post (${VOY.post.gold} gold a month, ${Math.ceil((i.post.until - state.day) / 365)} years left)` : i.post && i.post.until > state.day ? ` · ${esc(state.civs[i.post.civ].short)}'s trading post` : ''}${i.done ? ' · done' : ''}`).join(' · ')}${m.known.navigation ? '' : ' <span class="down">(the open ocean needs Navigation)</span>'}</p>`;
  return h;
}
// The orders pop-up for a voyage awaiting a decision.
export function voyageDecisionHtml(state, v, oddsClass) {
  const view = voyView(state, v);
  const k = v.company != null ? state.companies.find(x => x.id === v.company) : null;
  let h = `<p class="eyebrow"><span>${esc(k ? k.name : 'Voyage')} · ${esc(v.title)} · ${view.stage + 1} of ${view.of}</span><span>${v.supplies} days of supplies</span></p><h2>${esc(view.title)}</h2>
    <p class="story">${esc(view.text)}</p><div class="elog">${v.log.slice(-3).map(l => `<div>${esc(l.text)}</div>`).join('')}</div>`;
  if (view.choices) for (const c of view.choices) h += `<div class="appr ${c.why ? 'off' : ''}"><div><b>${esc(c.label)}</b>${view.dilemma ? '<span class="tag">a hard choice</span>' : ''}</div><button class="btn solid" ${act('voyChoose', { voy: v.id, option: c.id })} ${c.why ? 'disabled' : ''}>Choose</button><div class="meta">${esc(c.desc)}${c.why ? ` · <span class="down">${esc(c.why)}</span>` : ''}</div></div>`;
  else for (const o of view.options) {
    h += `<div class="appr ${o.why ? 'off' : ''}"><div><b>${esc(o.ap.label)}</b>${o.cap && CAPS[o.cap].label === o.ap.tag ? '' : `<span class="tag">${esc(o.ap.tag)}</span>`}${o.cap ? `<span class="tag" title="${esc(CAPS[o.cap].desc)}">needs ${esc(CAPS[o.cap].label)}</span>` : ''}</div>
      <div class="odds ${o.ap.attr ? oddsClass(o.chance) : 'hi'}">${o.ap.attr ? Math.round(o.chance * 100) + '%' : '—'}</div>
      <div class="meta">${o.ap.attr ? `${ATTR_LABEL[o.ap.attr]} + ${PROFESSIONS[o.ap.prof].label}${o.ap.altProf ? '/' + PROFESSIONS[o.ap.altProf].label : ''} · DC ${o.dc}${o.actor ? ` · ${esc(o.actor.name)} (${o.mod >= 0 ? '+' : ''}${o.mod})` : ''} · ` : ''}${esc(o.ap.days)} days · ${esc(o.risk)}${o.why ? ` · <span class="down">${esc(o.why)}</span>` : ''}</div>
      <div class="meta"><button class="btn solid" ${act('voyChoose', { voy: v.id, option: o.ap.id })} ${o.why || (o.ap.attr && o.chance === 0) ? 'disabled' : ''}>Attempt</button></div></div>`;
  }
  h += `<div class="row"><button class="btn" ${act('voyChoose', { voy: v.id, option: 'withdraw' })}>Turn for home</button><button class="btn" ${act('hideDecision')}>Decide later</button></div>`;
  return h;
}
