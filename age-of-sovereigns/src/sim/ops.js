// Prototype D — adventuring companies and special operations (GDD ch. 14, OPS-01).
//
// There is no separate espionage engine. Operations reuse the character sheet (CHR-01),
// the d20 check of EXP-01 (attribute modifier + ⌊proficiency/2⌋ + situational capped at ±6),
// persistent named companies and the intelligence rules of chapter 13.
//
// Milestone D categories only: intelligence, knowledge acquisition, counterespionage.
// Every stage is persistent state; partial progress persists; no rerolling to success;
// success and survival are separate. Company ratings are derived on demand, never stored.
// Suspicion is held per host realm and company; the operator only ever sees an estimate.

import { skill, isAny } from './professions.js';
import { setSnapshot } from './accords.js';
import { bonus } from './bonus.js';
import { OPS, TECHS, FIELDS, COMPANY } from './data.js';
import { notify } from './events.js';
import { rand } from './rng.js';
import { log, post, findPath, routeDays, missingText, settledProvinces } from './sim.js';
import { attrMod, chars, cohesion, cohesionMod, grantXp, passChance, PROFESSIONS } from './sites.js';
import { atWar, hasTreaty, armiesOf, realmPower } from './war.js';
import { anchorAt, anchorMonthsOf, labelOf } from './ambition.js';
import { BUILDINGS } from './data.js';
import { markItems } from './mortal.js';
import { opCaps, groupCaps, needText } from './capabilities.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const d20 = (state, stream) => 1 + Math.floor(rand(state, stream) * 20);

// ------------------------------------------------------------------ companies
export function companiesOf(state, civId) { return state.companies.filter(k => k.civ === civId); }
export function companyOf(state, c) { return c.company != null ? state.companies.find(k => k.id === c.company) || null : null; }
export function membersOf(state, k) { return chars(state, k.members).filter(Boolean); }
export function activeMembers(state, k) { return membersOf(state, k).filter(c => c.health !== 'dead'); }
export function readyMembers(state, k) { return activeMembers(state, k).filter(c => c.status === 'home' && c.health === 'healthy'); }

const COMPANY_NAMES = ['Company', 'Fellowship', 'Lantern Company', 'Grey Company', 'Wayfarers', 'Silent Company', 'Pathfinders', 'Order of the Key'];
export function defaultCompanyName(state, civ) {
  const n = companiesOf(state, civ.id).length;
  const cap = state.provinces[civ.capital].name;
  return n === 0 ? `The ${cap} Company` : `The ${COMPANY_NAMES[n % COMPANY_NAMES.length]} of ${cap}${n >= COMPANY_NAMES.length ? ' ' + (n + 1) : ''}`;
}

export function formCompany(state, civ, name, memberIds) {
  const k = { id: state.nextId++, civ: civ.id, name: (name || defaultCompanyName(state, civ)).slice(0, 40), members: [], founded: state.day, history: [], assignment: null, funds: 0, mentors: [] };
  state.companies.push(k);
  for (const id of memberIds) joinCompany(state, k, state.characters.find(c => c.id === id));
  k.history.push({ day: state.day, text: `Founded with ${k.members.length} member${k.members.length === 1 ? '' : 's'}.` });
  return k;
}
export function whyNotForm(state, civ, name, memberIds) {
  if (companiesOf(state, civ.id).filter(k => activeMembers(state, k).length).length >= 4) return 'At most four companies';
  if (!memberIds || !memberIds.length) return 'Choose at least one adventurer';
  if (memberIds.length > OPS.maxMembers) return `At most ${OPS.maxMembers} members`;
  for (const id of memberIds) {
    const c = state.characters.find(x => x.id === id);
    const why = whyNotJoin(state, civ, c, null);
    if (why) return why;
  }
  return null;
}
// Why a company cannot take a new task: away on one, or resting after the last.
export function busyWhy(state, k) {
  const a = k.assignment;
  if (!a) return null;
  if (a.kind === 'rest') return `${k.name} is resting after their last task (${Math.max(1, a.until - state.day)} more days)`;
  return `${k.name} is already on assignment`;
}
// After any task the company goes home to rest, then is ready again.
export function sendHomeToRest(state, k, text) {
  k.assignment = { kind: 'rest', until: state.day + COMPANY.restDays };
  notify(state, k.civ, { kind: 'home', company: k.id, text });
}
export function whyNotJoin(state, civ, c, k) {
  if (!c || c.civ !== civ.id || c.health === 'dead') return 'Not in your service';
  if (c.status === 'retired') return `${c.name} has retired`;
  if (c.status !== 'home') return `${c.name} is away`;
  const cur = companyOf(state, c);
  if (cur && cur.assignment) return `${cur.name} is on assignment`;
  if (k) {
    if (k.civ !== civ.id) return 'Not your company';
    if (k.assignment) return `${k.name} is on assignment`;
    if (k.members.includes(c.id)) return 'Already a member';
    if (activeMembers(state, k).length >= OPS.maxMembers) return `At most ${OPS.maxMembers} members`;
  }
  return null;
}
export function joinCompany(state, k, c) {
  const cur = companyOf(state, c);
  if (cur) leaveCompany(state, cur, c);
  k.members.push(c.id); c.company = k.id;
  k.history.push({ day: state.day, text: `${c.name} joined.` });
}
export function leaveCompany(state, k, c, why = 'left') {
  k.members = k.members.filter(id => id !== c.id);
  if (c.company === k.id) c.company = null;
  k.history.push({ day: state.day, text: `${c.name} ${why}.` });
  if (k.history.length > 30) k.history.splice(0, k.history.length - 30);
}

// Derived capability display (never stored): best member modifier per axis, plus cohesion.
export const RATINGS = {
  combat: { label: 'Combat', parts: [['str', 'warrior'], ['str', 'paladin'], ['str', 'death_knight'], ['dex', 'monk']] },
  infiltration: { label: 'Infiltration', parts: [['dex', 'rogue'], ['dex', 'ranger'], ['dex', 'monk'], ['dex', 'artificer']] },
  intelligence: { label: 'Intelligence', parts: [['int', 'mage'], ['wis', 'ranger'], ['cha', 'bard']] },
  diplomacy: { label: 'Diplomacy', parts: [['cha', 'bard'], ['cha', 'priest'], ['cha', 'paladin']] },
  special: { label: 'Special ops', full: 'Special operations', parts: [['int', 'artificer'], ['int', 'engineer'], ['int', 'alchemist'], ['int', 'mage'], ['cha', 'warlock'], ['int', 'necromancer'], ['wis', 'druid'], ['wis', 'shaman']] },
};
export function ratingValue(state, members, axis) {
  const fit = members.filter(c => c.health === 'healthy' || c.health === 'injured');
  if (!fit.length) return -99;
  const best = Math.max(...fit.map(c => Math.max(...RATINGS[axis].parts.map(([a, p]) => attrMod(c.attrs[a]) + Math.floor(skill(c, p) / 2) - (c.health === 'injured' ? 2 : 0)))));
  return best + cohesionMod(cohesion(state, fit));
}
export function band(v) {
  if (v <= -99) return 'None';
  return v <= 2 ? 'Poor' : v <= 4 ? 'Fair' : v <= 6 ? 'Good' : v <= 8 ? 'Strong' : 'Exceptional';
}
export function companyRatings(state, k) {
  const ms = activeMembers(state, k).filter(c => c.status !== 'prisoner');
  return Object.fromEntries(Object.keys(RATINGS).map(a => [a, band(ratingValue(state, ms, a))]));
}

// One overall assessment of a company (OPS-01 §14.2 presentation): what kind of group it is,
// what it excels at and where it is weak. Derived from the same ratings the checks use.
const BAND_SCORE = { None: 0, Poor: 1, Fair: 2, Good: 3, Strong: 4, Exceptional: 5 };
const SOLO = { combat: 'Sellswords', infiltration: 'Shadows', intelligence: 'Seekers', diplomacy: 'Envoys', special: 'Arcanists' };
const PAIR = {
  'combat+intelligence': 'Ruin-delvers', 'combat+infiltration': 'Raiders', 'combat+diplomacy': 'Knights errant', 'combat+special': 'Templars',
  'infiltration+intelligence': 'Spies', 'diplomacy+infiltration': 'Silver tongues', 'infiltration+special': 'Night-walkers',
  'diplomacy+intelligence': 'Emissaries', 'intelligence+special': 'Loremasters', 'diplomacy+special': 'Pilgrims',
};
const STRENGTH_TEXT = {
  combat: 'fighting their way through', infiltration: 'going unseen', intelligence: 'finding things out',
  diplomacy: 'talking their way in', special: 'rites, machines and medicine',
};
export function companyProfile(state, k) {
  const ms = activeMembers(state, k).filter(c => c.status !== 'prisoner');
  const ratings = companyRatings(state, k);
  const axes = Object.keys(RATINGS);
  if (!ms.length) return { title: 'Disbanded', archetype: 'Disbanded', grade: '', excels: [], weak: [], ratings, line: 'No members left.', level: 0, size: 0 };
  const vals = Object.fromEntries(axes.map(a => [a, ratingValue(state, ms, a)]));
  const order = axes.slice().sort((a, b) => vals[b] - vals[a] || axes.indexOf(a) - axes.indexOf(b));
  const [a1, a2] = order;
  const archetype = vals[a1] - vals[a2] <= 1 ? PAIR[[a1, a2].sort().join('+')] : SOLO[a1];
  const level = ms.reduce((s, c) => s + c.level, 0) / ms.length;
  const grade = level >= 7 ? 'Legendary' : level >= 5 ? 'Veteran' : level >= 3 ? 'Seasoned' : 'Green';
  const top = BAND_SCORE[ratings[a1]];
  const excels = order.filter(a => BAND_SCORE[ratings[a]] >= Math.max(3, top)).map(a => RATINGS[a].full || RATINGS[a].label);
  const weak = order.filter(a => BAND_SCORE[ratings[a]] <= 1).map(a => RATINGS[a].full || RATINGS[a].label);
  const coh = cohesion(state, ms);
  const bond = coh === null ? 'a lone hand' : coh >= 75 ? `a close-knit band of ${ms.length}` : coh >= 50 ? `a working band of ${ms.length}` : `a quarrelsome band of ${ms.length}`;
  const line = `${grade} ${archetype.toLowerCase()}: ${bond}, best at ${STRENGTH_TEXT[a1]}${a2 && archetype === PAIR[[a1, a2].sort().join('+')] ? ` and ${STRENGTH_TEXT[a2]}` : ''}.`;
  return { title: `${grade} ${archetype}`, archetype, grade, excels: excels.length ? excels : [RATINGS[a1].full || RATINGS[a1].label], weak, ratings, line, level: Math.round(level * 10) / 10, size: ms.length, cohesion: coh };
}

// ------------------------------------------------------------------ suspicion
const skey = (host, company) => `${host}:${company}`;
export function suspicion(state, host, company) { return state.suspicion[skey(host, company)] || 0; }
function addSuspicion(state, host, k, amt, why, op) {
  const key = skey(host, k.id);
  const before = state.suspicion[key] || 0;
  const next = clamp(before + amt, 0, 100);
  state.suspicion[key] = next;
  if (op && amt > 0 && why) oplog(state, op, `${why}: suspicion rises.`);
  return next;
}
// What the operating realm believes: a range around a noisy estimate (refreshed monthly).
export function suspicionEstimate(state, civ, host, companyId) {
  const key = skey(host, companyId);
  const fresh = civ.intel[host] && state.day - civ.intel[host].day <= OPS.reportFresh;
  const w = fresh ? OPS.estimateWidth.fresh : OPS.estimateWidth.stale;
  const est = state.suspEst[key] ?? (state.suspicion[key] || 0);
  return { lo: clamp(Math.round(est - w), 0, 100), hi: clamp(Math.round(est + w), 0, 100), w };
}
export function suspicionLabel(v) {
  const T = OPS.thresholds;
  return v >= T.exposed ? 'exposed' : v >= T.hunted ? 'actively hunted' : v >= T.investigated ? 'under investigation' : v >= T.observed ? 'under observation' : 'unnoticed';
}

// ------------------------------------------------------------------ legal status
export function legalEntry(state, civ, hostId) {
  const host = state.civs[hostId];
  if (atWar(state, civ.id, hostId)) return { ok: false, why: 'Wartime restrictions: no legal entry for an enemy' };
  const policy = host.borders || 'restricted';
  if (policy === 'open') return { ok: true, why: 'Open borders' };
  const anyTreaty = state.treaties.some(t => (t.a === civ.id && t.b === hostId) || (t.a === hostId && t.b === civ.id));
  if (policy === 'restricted') return anyTreaty ? { ok: true, why: 'Authorised by treaty' } : { ok: false, why: 'Restricted borders: needs a treaty with them' };
  return hasTreaty(state, 'access', civ.id, hostId) ? { ok: true, why: 'Military access grants entry' } : { ok: false, why: 'Closed borders: needs military access' };
}

// ------------------------------------------------------------------ checks
function profOf(c, spec) { return Math.max(skill(c, spec.prof), spec.alt ? skill(c, spec.alt) : 0); }
function baseMod(c, spec) { return attrMod(c.attrs[spec.attr]) + Math.floor(profOf(c, spec) / 2); }

// Itemised situational modifiers for an operation check (EXP-01 cap ±6).
export function opSituational(state, op, actor, stage, partyIn = null) {
  const items = [];
  const civ = state.civs[op.civ], host = state.civs[op.target];
  const k = state.companies.find(x => x.id === op.company);
  if (actor.health === 'injured') items.push(['Injured', -2]);
  const party = partyIn || chars(state, op.members).filter(c => c && (c.health === 'healthy' || c.health === 'injured') && c.status === 'away');
  const cm = cohesionMod(cohesion(state, party));
  if (cm) items.push(['Company cohesion', cm]);
  if (stage === 'operate' && op.evidence) items.push(['Evidence gathered', op.evidence]);
  if (stage === 'operate' && op.kind === 'knowledge') {
    const prior = civ.opProgress[`${op.target}:${op.tech}`] || 0;
    if (prior) items.push(['Earlier partial copies', prior]);
  }
  const rep = civ.intel[op.target];
  if (rep && state.day - rep.day <= OPS.reportFresh && stage !== 'entry') items.push(['Fresh intelligence', 1]);
  const sec = Math.floor((host.security || {})[civ.id] || 0);
  if (sec) items.push(['Their security knows your methods', -sec]);
  const s = k ? suspicion(state, op.target, k.id) : 0;
  if (s >= OPS.thresholds.hunted) items.push(['Actively hunted', -4]);
  else if (s >= OPS.thresholds.investigated) items.push(['Under investigation', -2]);
  if (atWar(state, op.civ, op.target)) items.push(['Wartime scrutiny', -2]);
  for (const it of markItems(actor, { attr: stageSpec(op, stage)?.attr, stage })) items.push(it); // GEN-01: background traits
  const total = clamp(items.reduce((t, [, v]) => t + v, 0), -6, 6);
  return { items, total };
}
export function stageSpec(op, stage) {
  const K = OPS.kinds[op.kind];
  if (stage === 'entry') return { ...OPS.covers[op.cover], label: OPS.covers[op.cover].label };
  if (stage === 'investigate') return K.methods[op.method];
  if (stage === 'operate') return { ...K.operate, prof: op.kind === 'knowledge' ? fieldProf(op.tech) : K.operate.prof };
  return { ...OPS.extract, label: 'Get out' };
}
function fieldProf(tech) {
  const f = TECHS[tech]?.field;
  return f === 'engineering' ? 'rogue' : f === 'supernatural' ? 'mage' : f === 'nature' ? 'ranger' : 'bard';
}
export function stageDc(state, op, stage) {
  // the realm's institutions (Court intrigue, Adventurer culture) make its agents' work easier
  return Math.max(5, baseStageDc(state, op, stage) + bonus(state.civs[op.civ], 'opsDc'));
}
function baseStageDc(state, op, stage) {
  const K = OPS.kinds[op.kind];
  if (stage === 'entry') {
    const host = state.civs[op.target];
    return op.cover === 'covert' && host.borders === 'closed' ? OPS.covers.covert.closedDc : OPS.covers[op.cover].dc;
  }
  if (stage === 'investigate') return K.methods[op.method].dc;
  if (stage === 'operate') return op.kind === 'knowledge' && TECHS[op.tech].cost > 300 ? K.deepDc : K.dc;
  return OPS.extract.dc;
}
export function bestFor(state, op, stage, pool) {
  const spec = stageSpec(op, stage);
  const fit = pool.filter(c => c.health === 'healthy' || c.health === 'injured');
  if (!fit.length) return null;
  return fit.map(c => ({ c, mod: baseMod(c, spec) + opSituational(state, op, c, stage).total }))
    .sort((a, b) => b.mod - a.mod || a.c.id - b.c.id)[0];
}
function roll(state, op, stage) {
  const pool = chars(state, op.members).filter(c => c && c.status === 'away');
  const best = bestFor(state, op, stage, pool);
  if (!best) return null;
  const dc = stageDc(state, op, stage);
  const r = d20(state, `ops:${op.id}`);
  const margin = r + best.mod - dc;
  return { actor: best.c, mod: best.mod, dc, r, margin, text: `(d20 ${r} ${best.mod >= 0 ? '+' : '−'} ${Math.abs(best.mod)} vs DC ${dc})` };
}
const bandOf = (m) => m >= 5 ? 'exceptional' : m >= 0 ? 'success' : m >= -4 ? 'partial' : m >= -9 ? 'major' : 'disaster';

// Preview the odds of each stage for a planned operation (exact d20 odds, as for expeditions).
export function previewOp(state, civ, plan) {
  const k = state.companies.find(x => x.id === plan.company);
  if (!k) return [];
  const pool = willingMembers(state, civ, plan, k);
  const op = { ...plan, id: -1, civ: civ.id, members: pool.map(c => c.id), evidence: 0 };
  const out = [];
  for (const stage of ['entry', 'investigate', 'operate']) {
    if (stage === 'investigate' && !OPS.kinds[op.kind].methods[op.method]) continue;
    if (stage === 'operate' && op.kind === 'knowledge' && !op.tech) continue;
    const spec = stageSpec(op, stage);
    const sitFor = (c) => opSituational(state, op, c, stage, pool);
    const best = pool.map(c => ({ c, mod: baseMod(c, spec) + sitFor(c).total })).sort((a, b) => b.mod - a.mod || a.c.id - b.c.id)[0];
    if (!best) continue;
    const dc = stageDc(state, op, stage);
    out.push({ stage, label: spec.label, attr: spec.attr, prof: spec.prof, alt: spec.alt, dc, actor: best.c, mod: best.mod, chance: passChance(best.mod, dc), sit: sitFor(best.c).items });
  }
  return out;
}

// ------------------------------------------------------------------ assignment
export function opCost(state, k, kind, n) {
  const K = OPS.kinds[kind];
  const upkeep = activeMembers(state, k).length; // members' wages, 1 gold a month each
  return { gold: Math.max(K.gold * n, OPS.costFloorMonths * upkeep), equipment: K.equipment * n };
}
// Members who would refuse this assignment, with their reasons (shown at assignment, never mid-operation).
export function refusals(state, civ, plan, members) {
  const out = [];
  for (const c of members) {
    if (plan.cover === 'covert' && c.trait === 'proud') out.push([c, 'too proud to sneak across a border like a thief']);
    else if (plan.kind === 'knowledge' && plan.tech && isAny(c, ['priest', 'paladin']) && TECHS[plan.tech]?.evidence === 'deathly') out.push([c, 'will not carry necromancy home']);
    else if (c.trait === 'cautious' && suspicionEstimate(state, civ, plan.target, plan.company).lo >= OPS.thresholds.hunted) out.push([c, 'says the company is hunted there and will not go']);
  }
  return out;
}
// Those who will go: ready members minus anyone who refuses (refusers stay home).
export function willingMembers(state, civ, plan, k) {
  const ready = readyMembers(state, k);
  const no = new Set(refusals(state, civ, plan, ready).map(([c]) => c.id));
  return ready.filter(c => !no.has(c.id));
}
export function techsOnReport(state, civ, hostId) {
  const rep = civ.intel[hostId];
  if (!rep) return [];
  return rep.techs.filter(id => TECHS[id] && !TECHS[id].discovered && !civ.known[id] && !(civ.discoveries || []).some(d => d.tech === id));
}
export function whyNotOp(state, civ, plan) {
  const k = state.companies.find(x => x.id === plan.company);
  if (!k || k.civ !== civ.id) return 'Choose one of your companies';
  if (k.assignment) return busyWhy(state, k);
  const K = OPS.kinds[plan.kind];
  if (!K) return 'Choose an operation';
  const host = state.civs[plan.target];
  if (!host || host.id === civ.id) return 'Choose a foreign realm';
  if (!state.provinces.some(p => p.owner === host.id && civ.knowledge[p.id] > 0)) return 'You have not met this realm';
  if (!settledProvinces(state, host).length) return 'That realm has no settlements';
  if (state.ops.some(o => o.civ === civ.id && o.target === host.id && o.stage !== 'done')) return 'You already have an operation in that realm';
  if (!OPS.covers[plan.cover]) return 'Choose how to enter';
  const M = K.methods[plan.method];
  if (!M) return 'Choose a method';
  const legal = legalEntry(state, civ, host.id);
  if (plan.cover === 'legal' && !legal.ok) return legal.why;
  if (M.legalOnly && plan.cover !== 'legal') return `${M.label} needs legal cover`;
  if (K.needs && !civ.known[K.needs]) return `Requires ${TECHS[K.needs].label}`;
  if (plan.kind === 'sabotage') {
    const p = state.provinces[plan.site];
    if (!p || p.owner !== host.id || !p.settlement) return 'Choose a settled province of that realm';
    if (civ.knowledge[p.id] < 1) return 'You do not know that province';
    if (!sabotageTarget(state, p)) return 'Nothing there worth wrecking';
  }
  if (plan.kind === 'rescue') {
    const c = state.characters.find(x => x.id === plan.char);
    if (!c || c.civ !== civ.id || c.status !== 'prisoner' || c.heldBy !== host.id) return 'Choose one of your adventurers held there';
  }
  if (plan.kind === 'parley' && (civ.pacts || {})[host.id] > state.day) return 'A secret understanding already holds';
  if (plan.kind === 'knowledge') {
    if (!civ.intel[host.id]) return 'Gather intelligence on this realm first: you do not know what it knows';
    if (!plan.tech) return 'Choose the knowledge to acquire';
    if (!techsOnReport(state, civ, host.id).includes(plan.tech)) return 'Your intelligence does not show them holding that';
  }
  const ready = readyMembers(state, k);
  if (!ready.length) return 'No member is home and fit';
  const willing = willingMembers(state, civ, plan, k);
  if (!willing.length) { const ref = refusals(state, civ, plan, ready); return `${ref[0][0].name} refuses: ${ref[0][1]}`; }
  // CAP-01: the operation needs capabilities among those who go
  const g = groupCaps(willing), miss = opCaps(plan, TECHS[plan.tech]?.field).find(id => !g[id].length);
  if (miss) return `${needText(miss)}: no one going has it`;
  return missingText(civ, opCost(state, k, plan.kind, willing.length));
}

function travelDays(state, civ, hostId) {
  const host = state.civs[hostId];
  const path = findPath(state, civ.capital, host.capital) || [civ.capital, host.capital];
  return Math.max(5, routeDays(state, path));
}

export function launchOp(state, civ, plan) {
  const k = state.companies.find(x => x.id === plan.company);
  const ready = willingMembers(state, civ, plan, k);
  const cost = opCost(state, k, plan.kind, ready.length);
  for (const r in cost) post(civ, r, -cost[r], "special operations");
  const K = OPS.kinds[plan.kind];
  const travel = travelDays(state, civ, plan.target);
  const op = {
    id: state.nextId++, civ: civ.id, company: k.id, kind: plan.kind, target: plan.target, tech: plan.kind === 'knowledge' ? plan.tech : null,
    site: plan.kind === 'sabotage' ? plan.site : null, char: plan.kind === 'rescue' ? plan.char : null,
    cover: plan.cover, method: plan.method, members: ready.map(c => c.id), stage: 'prep', daysLeft: K.prepDays, travel,
    evidence: 0, log: [], outcome: null, started: state.day, ended: null, seen: false,
  };
  for (const c of ready) c.status = 'away';
  k.assignment = { kind: 'op', op: op.id };
  state.ops.push(op);
  oplog(state, op, `${k.name} prepares: ${K.label.toLowerCase()} in ${state.civs[plan.target].name}.`);
  return op;
}

function oplog(state, op, text) {
  op.log.push({ day: state.day, text });
  if (op.log.length > 30) op.log.shift();
}

export function recallOp(state, op) {
  if (op.stage === 'prep') { finishOp(state, op, 'called off'); return; }
  if (op.stage === 'extract' || op.stage === 'done') return;
  oplog(state, op, 'Recalled. The company makes for home.');
  op.outcome = op.outcome || 'recalled';
  op.stage = 'extract'; op.daysLeft = op.travel;
}

// ------------------------------------------------------------------ daily progress
export function tickOps(state) {
  for (const op of state.ops) {
    if (op.stage === 'done') continue;
    if (--op.daysLeft > 0) continue;
    const K = OPS.kinds[op.kind];
    if (op.stage === 'prep') { op.stage = 'entry'; op.daysLeft = op.travel; oplog(state, op, `The company sets out: about ${op.travel} days to ${state.civs[op.target].name}.`); continue; }
    if (op.stage === 'entry') { resolveEntry(state, op); continue; }
    if (op.stage === 'investigate') { resolveInvestigation(state, op); continue; }
    if (op.stage === 'operate') { resolveOperation(state, op); continue; }
    if (op.stage === 'extract') { resolveExtraction(state, op); continue; }
    void K;
  }
  const done = state.ops.filter(o => o.stage === 'done');
  if (done.length > 24) state.ops = state.ops.filter(o => o.stage !== 'done' || done.indexOf(o) >= done.length - 24);
}

// suspicion common to every stage spent inside the host realm
function stageSuspicion(state, op, base, why) {
  const k = state.companies.find(x => x.id === op.company);
  let amt = base;
  if (op.cover === 'covert' || !legalEntry(state, state.civs[op.civ], op.target).ok) amt += OPS.covers.covert.suspicion;
  if (atWar(state, op.civ, op.target)) amt += OPS.wartime;
  const n = op.members.length;
  if (n > 3) amt += 3 * (n - 3); // support parties are conspicuous
  return addSuspicion(state, op.target, k, amt, why, op);
}

function resolveEntry(state, op) {
  const host = state.civs[op.target];
  if (op.cover === 'legal') {
    const legal = legalEntry(state, state.civs[op.civ], op.target);
    if (!legal.ok) { oplog(state, op, `At the border the company is turned away: ${legal.why.toLowerCase()}.`); op.outcome = 'turned back'; return toExtract(state, op, true); }
  }
  const c = roll(state, op, 'entry');
  if (!c) return abort(state, op);
  const b = bandOf(c.margin);
  if (b === 'disaster') {
    oplog(state, op, `Caught at the border ${c.text}.`);
    const s = stageSuspicion(state, op, OPS.failSuspicion.disaster, 'Seen crossing');
    if (s >= OPS.thresholds.exposed) return expose(state, op, 'at the border');
    op.outcome = 'turned back';
    return toExtract(state, op, true);
  }
  const extra = b === 'major' ? OPS.failSuspicion.major : b === 'partial' ? OPS.failSuspicion.partial : 0;
  oplog(state, op, `${b === 'exceptional' || b === 'success' ? 'Slips in unremarked' : 'Gets in, but not unnoticed'} ${c.text}. In ${host.name}.`);
  const s = stageSuspicion(state, op, extra, extra ? 'Noticed at the border' : null);
  if (s >= OPS.thresholds.exposed) return expose(state, op, 'on arrival');
  const M = OPS.kinds[op.kind].methods[op.method];
  op.stage = 'investigate';
  op.daysLeft = OPS.kinds[op.kind].investigateDays + M.days;
}

function resolveInvestigation(state, op) {
  const c = roll(state, op, 'investigate');
  if (!c) return abort(state, op);
  const b = bandOf(c.margin);
  const M = OPS.kinds[op.kind].methods[op.method];
  op.evidence = b === 'exceptional' ? 3 : b === 'success' ? 2 : b === 'partial' ? 1 : 0;
  oplog(state, op, `${M.label}: ${b === 'exceptional' ? 'excellent leads' : b === 'success' ? 'good leads' : b === 'partial' ? 'thin leads' : 'nothing useful'} ${c.text}.`);
  if (c.margin >= 0) grantXp(c.actor, 100, `ops:${op.id}:investigate`);
  const extra = M.suspicion + (b === 'major' ? OPS.failSuspicion.major : b === 'disaster' ? OPS.failSuspicion.disaster : b === 'partial' ? OPS.failSuspicion.partial : 0);
  const s = stageSuspicion(state, op, extra, b === 'major' || b === 'disaster' ? 'Questions were asked' : 'Inquiries made');
  if (s >= OPS.thresholds.exposed) return expose(state, op, 'while investigating');
  if (b === 'disaster' && s >= OPS.thresholds.hunted) return capture(state, op, c.actor, 'while investigating');
  op.stage = 'operate';
  op.daysLeft = OPS.kinds[op.kind].operateDays;
}

function resolveOperation(state, op) {
  const c = roll(state, op, 'operate');
  if (!c) return abort(state, op);
  const b = bandOf(c.margin);
  const K = OPS.kinds[op.kind];
  const civ = state.civs[op.civ];
  oplog(state, op, `${stageSpec(op, 'operate').label}: ${{ exceptional: 'exceptional success', success: 'success', partial: 'partial success', major: 'failure', disaster: 'disaster' }[b]} ${c.text}.`);
  op.result = b;
  if (op.kind === 'intel') intelOutcome(state, op, b);
  else if (op.kind === 'sabotage') sabotageOutcome(state, op, b);
  else if (op.kind === 'rescue') rescueOutcome(state, op, b);
  else if (op.kind === 'parley') parleyOutcome(state, op, b);
  else knowledgeOutcome(state, op, b);
  if (c.margin >= 0) {
    const ups = grantXp(c.actor, K.xp + (b === 'exceptional' ? 50 : 0), `ops:${op.civ}:${op.target}:${op.kind}:${op.tech || ''}:${civ.opCount?.[op.target] || 0}`);
    if (ups) oplog(state, op, `${c.actor.name} reaches level ${c.actor.level}.`);
    for (const m of chars(state, op.members)) if (m && m !== c.actor && m.status === 'away') grantXp(m, Math.round(K.xp / 4), `ops:${op.id}:share`);
  }
  const extra = K.suspicion + (b === 'major' ? OPS.failSuspicion.major : b === 'disaster' ? OPS.failSuspicion.disaster : b === 'partial' ? OPS.failSuspicion.partial : 0);
  const s = stageSuspicion(state, op, extra, 'The work is noticed');
  if (s >= OPS.thresholds.exposed) return expose(state, op, 'in the act');
  if ((b === 'major' || b === 'disaster') && s >= OPS.thresholds.hunted) return capture(state, op, c.actor, 'in the act');
  toExtract(state, op);
}

function resolveExtraction(state, op) {
  const k = state.companies.find(x => x.id === op.company);
  const s = k ? suspicion(state, op.target, k.id) : 0;
  if (op.inside && s >= OPS.thresholds.investigated) {
    const c = roll(state, op, 'extract');
    if (c) {
      const b = bandOf(c.margin);
      oplog(state, op, `Getting out under watch ${c.text}: ${c.margin >= 0 ? 'clean away' : 'trouble on the road'}.`);
      if (b === 'major') addSuspicion(state, op.target, k, OPS.failSuspicion.major, 'Seen leaving', op);
      if (b === 'disaster' || (c.margin < 0 && s >= OPS.thresholds.hunted)) {
        capture(state, op, c.actor, 'on the way out');
        if (op.stage === 'done') return;
      }
    }
  }
  finishOp(state, op, op.outcome || (op.result ? { exceptional: 'complete', success: 'complete', partial: 'partly done', major: 'failed', disaster: 'failed' }[op.result] : 'returned'));
}

function toExtract(state, op, short = false) {
  op.inside = !short || op.stage !== 'entry';
  op.stage = 'extract';
  op.daysLeft = op.travel;
}
function abort(state, op) {
  oplog(state, op, 'No one is fit to go on. The company turns for home.');
  op.outcome = 'abandoned';
  toExtract(state, op);
}

function finishOp(state, op, outcome) {
  const k = state.companies.find(x => x.id === op.company);
  op.stage = 'done'; op.ended = state.day; op.outcome = outcome;
  for (const c of chars(state, op.members)) if (c && c.status === 'away') c.status = 'home';
  if (k) {
    const text = `${OPS.kinds[op.kind].label} in ${state.civs[op.target].short}: ${outcome}.`;
    sendHomeToRest(state, k, text);
    k.history.push({ day: state.day, text });
    if (k.history.length > 30) k.history.splice(0, k.history.length - 30);
  }
  const civ = state.civs[op.civ];
  (civ.opCount ||= {})[op.target] = (civ.opCount[op.target] || 0) + 1;
  civ.stats.ops = (civ.stats.ops || 0) + 1;
  if (op.kind === 'knowledge') civ.stats.knowledgeOps = (civ.stats.knowledgeOps || 0) + 1;
  oplog(state, op, 'The company is home.');
  log(state, op.civ, `${k ? k.name : 'A company'} returned from ${state.civs[op.target].short}: ${OPS.kinds[op.kind].label.toLowerCase()}, ${outcome}.`);
}

// ------------------------------------------------------------------ outcomes
export function realSnapshot(state, host) {
  const armies = armiesOf(state, host.id);
  return {
    soldiers: Math.round(host.troops + armies.reduce((s, a) => s + a.men, 0)),
    armies: armies.length,
    dead: Math.round(armies.reduce((s, a) => s + (a.dead || 0), 0)),
    power: Math.round(realmPower(state, host)),
    gold: Math.round(host.stock.gold),
    techs: Object.keys(host.known).filter(id => TECHS[id]),
    research: FIELDS.map(f => host.research[f].active).filter(Boolean),
  };
}
function intelOutcome(state, op, b) {
  const civ = state.civs[op.civ], host = state.civs[op.target];
  const prev = civ.intel[host.id];
  if (b === 'disaster') { oplog(state, op, 'No report can be made.'); return; }
  const snap = realSnapshot(state, host);
  const rnd = (x, to) => Math.round(x / to) * to;
  const rep = { day: state.day, quality: b === 'exceptional' ? 'exact' : b === 'partial' ? 'partial' : 'approximate', op: op.id, ...snap };
  if (b === 'success') { rep.soldiers = rnd(snap.soldiers, 500); rep.gold = rnd(snap.gold, 100); rep.power = rnd(snap.power, 500); rep.dead = rnd(snap.dead, 500); }
  if (b === 'partial') {
    rep.soldiers = rnd(snap.soldiers, 1000); rep.power = rnd(snap.power, 1000); rep.gold = null; rep.research = []; rep.dead = rnd(snap.dead, 1000);
    rep.techs = snap.techs.filter(() => rand(state, `ops:${op.id}`) < 0.5);
  }
  if (b === 'major') {
    // false intelligence: looks like an ordinary report; revealed only by a later investigation
    const skew = 0.55 + rand(state, `ops:${op.id}`) * 0.9;
    rep.quality = 'approximate'; rep.unreliable = true;
    rep.soldiers = rnd(snap.soldiers * skew, 500); rep.power = rnd(snap.power * skew, 500); rep.gold = rnd(snap.gold * (2 - skew), 100);
    rep.techs = snap.techs.filter(() => rand(state, `ops:${op.id}`) < 0.6);
    rep.research = [];
  }
  if (prev && prev.unreliable && !rep.unreliable) {
    log(state, civ.id, `The new report shows that your earlier intelligence on ${host.short} (${prev.day}) was unreliable.`);
    oplog(state, op, 'It also shows the earlier report on this realm was false.');
  }
  civ.intel[host.id] = rep;
  oplog(state, op, `Report: ${rep.quality} figures on ${host.short}.`);
}
function knowledgeOutcome(state, op, b) {
  const civ = state.civs[op.civ], host = state.civs[op.target];
  const t = TECHS[op.tech];
  const key = `${host.id}:${op.tech}`;
  const add = (costMult, falseLead) => {
    if (civ.known[op.tech] || (civ.discoveries || []).some(d => d.tech === op.tech)) return;
    civ.stats.acquired = (civ.stats.acquired || 0) + 1;
    civ.discoveries.push({ tech: op.tech, evidence: `ops:${op.id}`, costMult, day: state.day, foreign: host.id, ...(falseLead ? { falseLead: true } : {}) });
    log(state, civ.id, `New research opportunity from ${host.short}'s ${t.field}: ${t.label}.`);
  };
  if (b === 'exceptional') { add(0.6); delete civ.opProgress[key]; oplog(state, op, `Complete working notes on ${t.label}: research will go much faster.`); }
  else if (b === 'success') { add(1); delete civ.opProgress[key]; oplog(state, op, `Copies of ${t.label} secured: a new research opportunity.`); }
  else if (b === 'partial') { civ.opProgress[key] = Math.min(4, (civ.opProgress[key] || 0) + 2); oplog(state, op, 'Only fragments: another attempt would build on them (+2).'); }
  else if (b === 'major') { add(1, true); oplog(state, op, `Papers on ${t.label} are taken in haste.`); }
  else oplog(state, op, 'Nothing of value is taken.');
}

// ---- vertical slice operations ----
// What a sabotage in this province would strike: a Grand Ambition's anchor first, else the most valuable building.
const SABOTAGE_ORDER = ['factory', 'academy', 'ossuary', 'grove', 'smithy', 'colliery', 'market', 'library', 'courthouse', 'barracks', 'workshop', 'temple', 'mine'];
export function sabotageTarget(state, p) {
  const at = anchorAt(state, p.id);
  if (at && at.amb.civ === p.owner) return { anchor: at };
  const bs = p.settlement?.buildings || [];
  for (const t of SABOTAGE_ORDER) { const b = bs.find(x => x.type === t && !(x.down > state.day)); if (b) return { building: b }; }
  return null;
}
function sabotageOutcome(state, op, b) {
  const p = state.provinces[op.site], host = state.civs[op.target], civ = state.civs[op.civ];
  const t = p.owner === host.id ? sabotageTarget(state, p) : null;
  if (!t || b === 'major' || b === 'disaster') { oplog(state, op, 'The works are untouched.'); return; }
  civ.stats.sabotage = (civ.stats.sabotage || 0) + 1;
  if (t.anchor) {
    const { amb, anchor } = t.anchor;
    const set = OPS.sabotage.setback[b];
    const was = anchor.done;
    anchor.months = Math.max(0, (anchor.done ? anchorMonthsOf(amb) : anchor.months) - set);
    anchor.done = anchor.months >= anchorMonthsOf(amb);
    if (was && !anchor.done && amb.stage !== 'anchors' && amb.kind !== 'empire') {
      amb.stage = 'anchors'; amb.hold = 0;
      amb.history.push({ day: state.day, text: `Sabotage at ${p.name}` });
    }
    if (amb.stage === 'running') amb.hold = Math.max(0, amb.hold - set);
    amb.history.push({ day: state.day, text: `Works wrecked at ${p.name} by ${civ.short}'s saboteurs`, contest: 'sabotage' });
    oplog(state, op, `The works at ${p.name} are wrecked: ${labelOf(amb)} is set back ${set} months.`);
    log(state, host.id, `Saboteurs wrecked the works at ${p.name}. ${labelOf(amb)} is set back.`, true);
    return;
  }
  const bl = t.building;
  bl.down = state.day + OPS.sabotage.down[b];
  oplog(state, op, `The ${BUILDINGS[bl.type].label.toLowerCase()} at ${p.name} is put out of action for ${Math.round(OPS.sabotage.down[b] / 30)} months.`);
  log(state, host.id, `Saboteurs struck the ${BUILDINGS[bl.type].label.toLowerCase()} at ${p.name}.`);
}
function rescueOutcome(state, op, b) {
  const c = state.characters.find(x => x.id === op.char);
  if (!c || c.status !== 'prisoner' || c.heldBy !== op.target) { oplog(state, op, 'The prisoner is no longer there.'); return; }
  if (b === 'major' || b === 'disaster' || b === 'partial') { oplog(state, op, `${c.name} could not be reached.`); return; }
  c.status = 'away'; c.heldBy = null; c.heldSince = null;
  op.members.push(c.id);
  c.deeds.push(`Rescued from ${state.civs[op.target].short}`);
  state.civs[op.civ].stats.rescued = (state.civs[op.civ].stats.rescued || 0) + 1;
  oplog(state, op, `${c.name} is free and rides home with the company.`);
}
function parleyOutcome(state, op, b) {
  const civ = state.civs[op.civ], host = state.civs[op.target];
  if (b === 'major' || b === 'disaster') { oplog(state, op, `${host.short}'s court will not listen.`); return; }
  const amt = OPS.pactOpinion[b];
  host.trust[civ.id] = clamp((host.trust[civ.id] || 0) + amt, -100, 100);
  civ.trust[host.id] = clamp((civ.trust[host.id] || 0) + Math.round(amt / 2), -100, 100);
  if (b !== 'partial') {
    const until = state.day + OPS.pactYears * 365;
    (civ.pacts ||= {})[host.id] = until; (host.pacts ||= {})[civ.id] = until;
    oplog(state, op, `A secret understanding with ${host.short}: neither will attack the other for ${OPS.pactYears} years.`);
    log(state, host.id, `Envoys of ${civ.short} reached a quiet understanding with ${host.short}.`);
  } else oplog(state, op, `${host.short}'s court listens, but promises nothing.`);
}

// ------------------------------------------------------------------ exposure, capture, prisoners
function expose(state, op, where) {
  const civ = state.civs[op.civ], host = state.civs[op.target];
  const k = state.companies.find(x => x.id === op.company);
  oplog(state, op, `Exposed ${where}.`);
  host.spied[civ.id] = { until: state.day + OPS.exposure.months * 30, count: ((host.spied[civ.id] || {}).count || 0) + 1 };
  host.trust[civ.id] = clamp((host.trust[civ.id] || 0) + OPS.exposure.trust, -100, 100);
  host.security[civ.id] = Math.min(OPS.securityMax, (host.security[civ.id] || 0) + OPS.exposure.security);
  civ.stats.exposed = (civ.stats.exposed || 0) + 1;
  log(state, null, `${host.short} exposed agents of ${civ.short}: ${k ? k.name : 'a company'} was caught ${where}.`, true);
  const inHost = chars(state, op.members).filter(c => c && c.status === 'away');
  if (where === 'at the border' || where === 'on arrival' || op.cover === 'legal') {
    oplog(state, op, 'The company is expelled.');
    op.outcome = 'expelled';
    op.inside = false;
    op.stage = 'extract'; op.daysLeft = op.travel;
    return;
  }
  for (const c of inHost) imprison(state, c, host, op);
  op.outcome = 'captured';
  finishOp(state, op, 'captured');
}
function capture(state, op, actor, where) {
  const civ = state.civs[op.civ], host = state.civs[op.target];
  imprison(state, actor, host, op);
  oplog(state, op, `${actor.name} is seized ${where}.`);
  host.security[civ.id] = Math.min(OPS.securityMax, (host.security[civ.id] || 0) + OPS.exposure.security);
  log(state, null, `${host.short} arrested ${actor.name}, an agent of ${civ.short}.`, true);
  host.spied[civ.id] = { until: state.day + OPS.exposure.months * 30, count: ((host.spied[civ.id] || {}).count || 0) + 1 };
  host.trust[civ.id] = clamp((host.trust[civ.id] || 0) + OPS.exposure.trust, -100, 100);
  if (!chars(state, op.members).some(c => c && c.status === 'away')) { op.outcome = 'captured'; finishOp(state, op, 'captured'); return; }
  op.outcome = 'member captured';
  toExtract(state, op);
}
function imprison(state, c, host, op) {
  c.status = 'prisoner'; c.heldBy = host.id; c.heldSince = state.day;
  op.members = op.members.filter(id => id !== c.id); // no longer with the operation
  (op.lost ||= []).push(c.id);
  c.deeds.push(`Imprisoned by ${host.short}`);
  state.civs[op.civ].stats.captured = (state.civs[op.civ].stats.captured || 0) + 1;
  log(state, op.civ, `${c.name} is imprisoned in ${host.name}. Pay a ransom to free them, or wait.`, false);
}
export function prisonersOf(state, civId) { return state.characters.filter(c => c.civ === civId && c.status === 'prisoner'); }
export function heldBy(state, civId) { return state.characters.filter(c => c.status === 'prisoner' && c.heldBy === civId); }
export const ransomCost = (c) => OPS.ransomPerLevel * c.level;
export function whyNotRansom(state, civ, c) {
  if (!c || c.civ !== civ.id || c.status !== 'prisoner') return 'Not one of your imprisoned adventurers';
  if (atWar(state, civ.id, c.heldBy)) return 'No ransom while at war with their captors';
  return civ.stock.gold >= ransomCost(c) ? null : `Needs ${ransomCost(c)} gold`;
}
export function payRansom(state, civ, c) {
  const host = state.civs[c.heldBy];
  post(civ, 'gold', -ransomCost(c), 'ransom');
  post(host, 'gold', ransomCost(c), 'ransom');
  release(state, c, `ransomed from ${host.short}`);
}
function release(state, c, how) {
  c.status = 'home'; c.heldBy = null; c.heldSince = null;
  log(state, c.civ, `${c.name} is home again, ${how}.`);
  c.deeds.push(how[0].toUpperCase() + how.slice(1));
}

// ------------------------------------------------------------------ counterespionage
export function whyNotGuard(state, civ, k, on) {
  if (!k || k.civ !== civ.id) return 'Not your company';
  if (on) {
    if (k.assignment) return busyWhy(state, k);
    if (!activeMembers(state, k).some(c => c.status === 'home')) return 'No member is at home';
    return null;
  }
  return k.assignment && k.assignment.kind === 'guard' ? null : 'Not stationed';
}
export function setGuard(state, civ, k, on) {
  if (on) {
    k.assignment = { kind: 'guard', since: state.day };
    for (const c of activeMembers(state, k)) if (c.status === 'home') c.status = 'guard';
    k.history.push({ day: state.day, text: 'Stationed at home against foreign agents.' });
  } else {
    k.assignment = null;
    for (const c of activeMembers(state, k)) if (c.status === 'guard') c.status = 'home';
    k.history.push({ day: state.day, text: 'Stood down from counterespionage.' });
  }
}
export function guardsOf(state, civId) {
  return state.companies.filter(k => k.civ === civId && k.assignment && k.assignment.kind === 'guard');
}
// The host's counterintelligence modifier: stationed companies (best perception/intrigue),
// institutions (towns), and what its security has learned about this operator.
export function counterMod(state, host, operatorId) {
  const g = guardsOf(state, host.id).flatMap(k => activeMembers(state, k).filter(c => c.status === 'guard' && c.health !== 'grave'));
  const guard = g.length ? Math.max(...g.map(c => Math.max(attrMod(c.attrs.wis) + Math.floor(Math.max(skill(c, 'ranger'), skill(c, 'priest')) / 2), attrMod(c.attrs.int) + Math.floor(skill(c, 'scholar') / 2), attrMod(c.attrs.dex) + Math.floor((c.prof.rogue || 0) / 2)))) : null;
  const towns = settledProvinces(state, host).filter(p => p.settlement.tier >= 2).length;
  return { guard, base: Math.min(3, towns) + Math.floor((host.security[operatorId] || 0)) };
}
function stealthOf(state, op) {
  const pool = chars(state, op.members).filter(c => c && c.status === 'away' && c.health !== 'dead');
  if (!pool.length) return 0;
  return Math.max(...pool.map(c => attrMod(c.attrs.dex) + Math.floor(Math.max(skill(c, 'rogue'), skill(c, 'ranger')) / 2)));
}

// ------------------------------------------------------------------ monthly
export function monthlyOps(state) {
  for (const civ of state.civs) {
    // counterespionage upkeep and sweeps
    for (const k of guardsOf(state, civ.id)) {
      const n = activeMembers(state, k).filter(c => c.status === 'guard').length;
      const due = OPS.guardUpkeep * n;
      if (civ.stock.gold >= due) post(civ, 'gold', -due, 'counterespionage');
      else { setGuard(state, civ, k, false); log(state, civ.id, `${k.name} stands down: no gold to keep it stationed.`); }
    }
    for (const op of state.ops) {
      if (op.stage === 'done' || op.target !== civ.id || !['investigate', 'operate'].includes(op.stage)) continue;
      const cm = counterMod(state, civ, op.civ);
      const k = state.companies.find(x => x.id === op.company);
      const opCiv = state.civs[op.civ];
      const dc = 10 + stealthOf(state, op);
      if (cm.guard != null) {
        const r = d20(state, `sweep:${civ.id}`);
        const margin = r + cm.guard + cm.base - dc;
        if (margin >= 0) {
          const s = addSuspicion(state, civ.id, k, OPS.sweepSuspicion + (margin >= 5 ? 10 : 0), 'Counterespionage picked up the trail', op);
          op.seen = true;
          if (civ.id === state.playerCiv || !civ.ai) log(state, civ.id, `Your counterespionage is watching agents of ${opCiv.short}${s >= OPS.thresholds.hunted ? ' and closing in' : ''}.`);
          for (const g of guardsOf(state, civ.id)) for (const c of activeMembers(state, g).filter(c => c.status === 'guard')) grantXp(c, 100, `sweep:${op.id}:${c.id}`);
          if (s >= OPS.thresholds.exposed) { expose(state, op, 'by counterespionage'); continue; }
          if (s >= OPS.thresholds.hunted && op.cover === 'covert') {
            const pool = chars(state, op.members).filter(c => c && c.status === 'away');
            if (pool.length) capture(state, op, pool[0], 'by counterespionage');
          }
        }
      } else {
        const r = d20(state, `sweep:${civ.id}`);
        if (r + cm.base - dc >= 5) addSuspicion(state, civ.id, k, 5, 'Watchmen noticed strangers', op);
      }
    }
    // security memory fades
    for (const id in civ.security) civ.security[id] = Math.max(0, Math.round((civ.security[id] - OPS.securityDecay) * 1000) / 1000);
    for (const id in civ.spied) if (civ.spied[id].until <= state.day) delete civ.spied[id];
  }
  // suspicion decays while a company is absent from a realm; operators' estimates are refreshed
  for (const key of Object.keys(state.suspicion)) {
    const [host, company] = key.split(':').map(Number);
    const busy = state.ops.some(o => o.stage !== 'done' && o.company === company && o.target === host);
    if (!busy) state.suspicion[key] = Math.max(0, state.suspicion[key] - OPS.decay);
    const k = state.companies.find(x => x.id === company);
    if (!k) { delete state.suspicion[key]; delete state.suspEst[key]; continue; }
    const civ = state.civs[k.civ];
    const fresh = civ.intel[host] && state.day - civ.intel[host].day <= OPS.reportFresh;
    const w = fresh ? OPS.estimateWidth.fresh : OPS.estimateWidth.stale;
    state.suspEst[key] = clamp(Math.round(state.suspicion[key] + (rand(state, `suspest:${k.civ}`) * 2 - 1) * w), 0, 100);
    if (state.suspicion[key] === 0) { delete state.suspicion[key]; delete state.suspEst[key]; }
  }
  // prisoners are expelled after a while
  for (const c of state.characters) {
    if (c.status === 'prisoner' && state.day - c.heldSince >= OPS.releaseMonths * 30) release(state, c, `expelled by ${state.civs[c.heldBy].short} after long imprisonment`);
  }
}

// Agents a host realm knows about in its own lands (for its own view).
export function knownAgents(state, host) {
  const out = [];
  for (const key of Object.keys(state.suspicion)) {
    const [h, company] = key.split(':').map(Number);
    if (h !== host.id || state.suspicion[key] < OPS.thresholds.observed) continue;
    const k = state.companies.find(x => x.id === company);
    if (k) out.push({ company: k, civ: state.civs[k.civ], value: state.suspicion[key] });
  }
  return out.sort((a, b) => b.value - a.value);
}

export { PROFESSIONS };

// Test fixtures: apply an operation's outcome band directly (the same code a resolved roll runs).
export function applyOpOutcome(state, op, band) {
  ({ intel: intelOutcome, knowledge: knowledgeOutcome, sabotage: sabotageOutcome, rescue: rescueOutcome, parley: parleyOutcome })[op.kind](state, op, band);
}

setSnapshot(realSnapshot); // ORD-01: inspectors write the same exact report a spy would
