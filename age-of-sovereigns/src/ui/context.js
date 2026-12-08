// UX-01: the context resolver. Given what the player has selected and what the cursor points at,
// it answers: what would a right-click do, what else could be done, what it would mean (route,
// days, supply, risk), and, if nothing can be done, why. It invents no rules: every answer comes
// from the simulation's own validators and measures, and every action is an ordinary command
// (or a window to open). Pure functions of the state, so they are tested like the simulation.
//
// selection: { armies: [id], fleet: id|null, explorer: id|null, company: id|null }
// target:    { kind: 'prov'|'sea'|'army'|'fleet'|'site'|'settlement'|'garrison'|'company'|'explorer', id }
// result:    { key, label, icon, ok, why, cmds: [command], open: {screen|inspect}, confirm, preview, alts: [result] }

import {
  whyNotMove, armyPath, pathDays, atWar, armiesIn, armyPower, controller, canEnter, whyNotDeclare, warObjectives,
  realmPower, hasTreaty, inBattle,
} from '../sim/war.js';
import { whyNotAssault, whyNotQueue, orderEnd, threatOdds, threatStrength, whyNotExplore, whyNotSettle } from '../sim/sim.js';
import { supplyOf } from '../sim/attrition.js';
import { whyNotSail, fleetPath, fleetPathDays } from '../sim/navy.js';
import { THREATS, TERRAIN, WAR } from '../sim/data.js';
import { STANCES, whyNotStance, borderAt } from '../sim/stances.js';

const n0 = (x) => Math.round(x).toLocaleString('en');
const name = (state, civ, pid) => civ.knowledge[pid] ? state.provinces[pid].name : 'the unknown land';
const armyOf = (state, id) => state.armies.find(a => a.id === id);
const fleetOf = (state, id) => (state.fleets || []).find(f => f.id === id);

// what the target means on the land: the province it stands in (or null for the sea)
export function targetProvince(state, t) {
  if (!t) return null;
  if (t.kind === 'prov' || t.kind === 'site' || t.kind === 'settlement') return t.id;
  if (t.kind === 'army') return armyOf(state, t.id)?.prov ?? null;
  if (t.kind === 'garrison') return state.civs[t.id]?.capital ?? null;
  return null;
}

// ------------------------------------------------------------------ armies
// a preview of marching the selected armies to `pid`: route, days, supply there, risk, warnings
export function marchPreview(state, civ, armies, pid, from = null) {
  const out = { path: null, days: 0, supply: null, risk: null, notes: [], intercept: [] };
  let slowest = -1, path = null;
  for (const a of armies) {
    const start = from ?? a.prov;
    const p = armyPath(state, civ, start, pid);
    if (!p) continue;
    const d = pathDays(state, a, p.slice(1));
    if (d > slowest) { slowest = d; path = p; }
  }
  if (!path) return out;
  out.path = path; out.days = slowest;
  // supply on arrival (the largest army's need against what the land and lines give)
  const big = armies.slice().sort((x, y) => y.men - x.men)[0];
  const s = supplyOf(state, { ...big, mix: { ...(big.mix || {}) }, prov: pid });
  out.supply = Math.round(100 * (1 - s.share));
  if (s.share > 0) out.notes.push(`Supply there covers ${out.supply}% of the army's need; stores then run down`);
  // risk: known hostile strength where it ends, against ours
  const p = state.provinces[pid];
  const know = civ.knowledge[pid] || 0;
  const foes = armiesIn(state, pid).filter(x => atWar(state, x.civ, civ.id));
  const ours = armies.reduce((t, a) => t + armyPower(state, a), 0);
  let theirs = foes.reduce((t, x) => t + armyPower(state, x), 0);
  const hold = p.settlement && controller(p) !== null && atWar(state, controller(p), civ.id);
  if (theirs > 0) {
    const def = WAR.defTerrain[p.terrain] || 1;
    theirs *= def;
    const r = ours / Math.max(1, theirs);
    out.risk = r >= 2 ? 'Low' : r >= 1.2 ? 'Moderate' : r >= 0.8 ? 'High' : 'Severe';
    out.notes.push(`${know >= 2 ? '' : 'About '}${n0(foes.reduce((t, x) => t + x.men + x.dead, 0))} enemy soldiers there; ${r >= 1 ? 'your army is the stronger' : 'your army is the weaker'}${def > 1 ? `, and ${TERRAIN[p.terrain].label.toLowerCase()} favours them (+${Math.round((def - 1) * 100)}%)` : ''}`);
  } else if (hold) { out.risk = 'Moderate'; out.notes.push(`${p.name} must be besieged: the march stops there until it falls`); }
  else out.risk = know ? 'Low' : 'Unknown';
  if (!know) out.notes.push('Nothing is known of this land');
  // interception: hostile armies on or beside the route
  const route = new Set(path.slice(1, -1));
  for (const x of state.armies) {
    if (!atWar(state, x.civ, civ.id) || !civ.knowledge[x.prov]) continue;
    if (route.has(x.prov) || path.slice(1, -1).some(q => state.provinces[q].neighbors.includes(x.prov))) out.intercept.push(x.id);
  }
  if (out.intercept.length) out.notes.push(`${out.intercept.length} hostile ${out.intercept.length > 1 ? 'armies lie' : 'army lies'} on or beside the route and may intercept`);
  return out;
}

function armyActions(state, civ, armies, t) {
  const pid = targetProvince(state, t);
  if (pid == null) return [{ key: 'none', label: 'Armies march on land', ok: false, why: 'Armies march on land: choose a province, or embark from a port' }];
  const p = state.provinces[pid];
  const lead = armies[0];
  const acts = [];
  const cmds = (extra = {}) => armies.map(a => ({ type: 'march', army: a.id, to: pid, ...extra }));
  const firstWhy = (fn) => { for (const a of armies) { const w = fn(a); if (w) return w; } return null; };
  const owner = p.owner != null ? state.civs[p.owner] : null;
  const tArmy = t.kind === 'army' ? armyOf(state, t.id) : null;
  // 1. an army under the cursor
  if (tArmy && tArmy.civ !== civ.id) {
    const them = state.civs[tArmy.civ];
    if (atWar(state, civ.id, tArmy.civ)) {
      const why = firstWhy(a => a.prov === pid ? null : whyNotMove(state, civ, a, pid));
      acts.push({ key: 'engage', label: `Engage the ${tArmy.name}`, icon: '⚔', ok: !why, why, cmds: cmds(), preview: marchPreview(state, civ, armies, pid) });
    } else {
      acts.push({ key: 'engage', label: `Engage the ${tArmy.name}`, icon: '⚔', ok: false, why: `You are not at war with ${them.short}: a hostile act needs a declaration of war first`, preview: null });
    }
  } else if (tArmy && tArmy.civ === civ.id && !armies.some(a => a.id === tArmy.id)) {
    const why = firstWhy(a => a.prov === pid ? null : whyNotMove(state, civ, a, pid));
    acts.push({ key: 'join', label: `Join the ${tArmy.name}`, icon: '⇢', ok: !why, why, cmds: cmds(), preview: marchPreview(state, civ, armies, pid) });
  }
  // 2. a lair or a creature
  if (p.threat && civ.knowledge[pid] >= 2) {
    const T = THREATS[p.threat.kind];
    const why = firstWhy(a => whyNotAssault(state, civ, a, pid));
    const men = armies.reduce((s, a) => s + a.men, 0);
    const odds = Math.round(100 * threatOdds(civ, men, threatStrength(state, civ, p)));
    const pv = marchPreview(state, civ, armies, pid);
    if (!why) { pv.notes.unshift(`Odds of clearing it about ${odds}% (${n0(men)} against a ${T.label.toLowerCase()} of about ${n0(p.threat.strength)})`); pv.risk = odds >= 75 ? 'Low' : odds >= 50 ? 'Moderate' : odds >= 30 ? 'High' : 'Severe'; }
    acts.push({ key: 'assault', label: `Attack the ${T.label.toLowerCase()}`, icon: '⚔', ok: !why, why, cmds: cmds({ task: 'clear' }), preview: pv });
  } else if (p.threat) acts.push({ key: 'assault', label: 'Attack the threat', icon: '⚔', ok: false, why: 'Survey the province to locate it first' });
  // 3. the land itself
  if (owner && owner.id !== civ.id && !atWar(state, civ.id, owner.id) && !canEnter(state, civ, p)) {
    acts.push({ key: 'move', label: `March into ${p.name}`, icon: '➜', ok: false, why: `${owner.short}'s land: you need passage (an access treaty or alliance), or war` });
    // the objective: this province if it can be one, else the first of their provinces that can
    const cands = [pid, ...warObjectives(state, civ, owner.id).map(q => q.id ?? q.prov ?? q)];
    const obj = cands.find(x => x != null && !whyNotDeclare(state, civ, owner.id, x)) ?? pid;
    const dw = whyNotDeclare(state, civ, owner.id, obj);
    acts.push({ key: 'declare', label: `Declare war on ${owner.short}…`, icon: '⚑', ok: !dw, why: dw, confirm: true, cmds: dw ? [] : [{ type: 'declare', target: owner.id, objective: obj }], alt: true });
  } else {
    const hostile = p.settlement && controller(p) !== null && atWar(state, controller(p), civ.id);
    const fort = p.owner === civ.id && p.settlement && (p.settlement.buildings || []).some(b => ['walls', 'fort', 'fortress', 'castle'].includes(b.type));
    const label = hostile ? `Besiege ${p.name}` : fort ? `Move to ${p.name} and defend it` : p.owner === civ.id || p.owner == null ? `Move to ${name(state, civ, pid)}` : atWar(state, civ.id, p.owner) ? `Invade ${p.name}` : `March through ${p.name}`;
    const why = firstWhy(a => a.prov === pid ? 'Already there' : whyNotMove(state, civ, a, pid));
    acts.push({ key: hostile ? 'besiege' : 'move', label, icon: hostile ? '♜' : '➜', ok: !why, why, cmds: cmds(), preview: why ? null : marchPreview(state, civ, armies, pid) });
  }
  // the queued variant (Shift + right-click) of the main land action
  const main = acts.find(x => x.ok && x.cmds?.length && x.key !== 'declare');
  if (main) {
    const qWhy = firstWhy(a => (a.path.length || a.queue?.length) ? whyNotQueue(state, civ, a, pid) : (main.key === 'assault' ? whyNotAssault(state, civ, a, pid) : whyNotMove(state, civ, a, pid)));
    const from = armies.length === 1 ? orderEnd(lead) : null;
    main.queued = { ...main, key: main.key + ':queue', label: `Then: ${main.label[0].toLowerCase()}${main.label.slice(1)}`, ok: !qWhy, why: qWhy, cmds: main.cmds.map(c => ({ ...c, queue: true })), preview: qWhy ? null : marchPreview(state, civ, armies, pid, from) };
  }
  acts.push(...stanceActions(state, civ, armies, t, pid));
  acts.push({ key: 'inspect', label: `Inspect ${name(state, civ, pid)}`, icon: '⌕', ok: true, open: { inspect: { kind: 'prov', id: pid } }, alt: true });
  if (owner && owner.id !== civ.id) acts.push({ key: 'diplo', label: `Relations with ${owner.short}`, icon: '✉', ok: true, open: { screen: 'diplomacy' }, alt: true });
  return acts;
}

// UX-01: the standing orders that fit the place (alternatives: hold right-click). The risk the
// commander may take is the player's current choice (sel.risk), shown on the army card.
let riskPref = 'balanced';
export const setRiskPref = (r) => { riskPref = r; };
export const getRiskPref = () => riskPref;
function stanceActions(state, civ, armies, t, pid) {
  const p = state.provinces[pid], out = [];
  const one = (kind, extra, label, quiet = false) => {
    const cmds = armies.map(a => ({ type: 'stance', army: a.id, kind, risk: riskPref, ...extra }));
    let why = null; for (const a of armies) { why = whyNotStance(state, civ, a, cmds.find(c => c.army === a.id)); if (why) break; }
    if (why && quiet) return; // the general orders are offered only where they can be given
    out.push({ key: 'stance:' + kind, label: `${label} (standing order)`, icon: STANCES[kind].icon, ok: !why, why, cmds, alt: true, note: STANCES[kind].desc });
  };
  const tArmy = t.kind === 'army' ? state.armies.find(x => x.id === t.id) : null;
  if (tArmy && tArmy.civ === civ.id && !armies.some(a => a.id === tArmy.id)) one('support', { target: tArmy.id }, `Support the ${tArmy.name}`);
  if (!civ.knowledge[pid]) return out;
  if (p.owner === civ.id && p.settlement && p.siege && atWar(state, p.siege.civ, civ.id)) one('relieve', { prov: pid }, `Relieve the siege of ${p.name}`);
  if (p.threat && civ.knowledge[pid] >= 2) one('hunt', { prov: pid }, `Hunt the ${THREATS[p.threat.kind].label.toLowerCase()}`);
  if (p.owner != null && p.owner !== civ.id && atWar(state, civ.id, p.owner)) one('secure', { prov: pid }, `Secure ${p.name}`);
  one('defend', { prov: pid }, `Defend the region of ${p.name}`, true);
  one('patrol', { prov: pid }, `Patrol the frontier around ${p.name}`, true);
  if (armies.length === 1 && armies[0].prov !== pid) one('guard', { prov: pid }, `Guard the route to ${p.name}`, true);
  return out;
}

// ------------------------------------------------------------------ fleets
function fleetActions(state, civ, f, t) {
  let sea = t.kind === 'sea' ? t.id : null;
  const pid = targetProvince(state, t);
  let label = null, key = 'sail';
  const tFleet = t.kind === 'fleet' ? fleetOf(state, t.id) : null;
  if (tFleet) {
    sea = tFleet.sea;
    if (tFleet.civ === civ.id) label = `Join the ${tFleet.name}`;
    else if (atWar(state, civ.id, tFleet.civ)) { label = `Intercept the ${tFleet.name}`; key = 'intercept'; }
    else return [{ key: 'intercept', label: `Intercept the ${tFleet.name}`, icon: '⚓', ok: false, why: `You are not at war with ${state.civs[tFleet.civ].short}: a hostile act needs a declaration of war first` }];
  } else if (pid != null) {
    const p = state.provinces[pid];
    sea = (p.seas || [])[0] ?? null;
    if (sea == null) return [{ key: 'sail', label: 'Fleets sail on the sea', ok: false, why: 'An inland province: choose a sea, or a coast' }];
    if (p.settlement && p.owner != null && p.owner !== civ.id && atWar(state, civ.id, p.owner)) { label = `Blockade ${p.name}`; key = 'blockade'; }
  }
  if (sea == null) return [];
  label ||= `Sail to ${state.seas[sea].name}`;
  const why = whyNotSail(state, civ, f, sea);
  const path = why ? null : fleetPath(state, civ, f.sea, sea);
  return [{ key, label, icon: '⚓', ok: !why, why, cmds: [{ type: 'sailFleet', fleet: f.id, to: sea }], preview: path ? { seaPath: path, days: fleetPathDays(state, path), notes: key === 'blockade' ? ['A fleet on its sea closes the port: its trade and fishing stop'] : [] } : null }];
}

// ------------------------------------------------------------------ surveyors, companies, nothing
function explorerActions(state, civ, ex, t) {
  const pid = targetProvince(state, t);
  if (pid == null) return [{ key: 'survey', label: 'Survey', ok: false, why: 'Surveyors work on land' }];
  const p = state.provinces[pid];
  const resurvey = civ.knowledge[pid] === 2 && civ.known?.deep_excavation && !civ.deepSurveyed?.[pid] && (p.terrain === 'hills' || p.terrain === 'mountains');
  if (civ.knowledge[pid] === 2 && !resurvey) return [{ key: 'survey', label: `Survey ${p.name}`, ok: false, why: 'Already surveyed' }, { key: 'inspect', label: `Inspect ${p.name}`, ok: true, open: { inspect: { kind: 'prov', id: pid } } }];
  const why = whyNotExplore(state, civ, pid);
  return [{ key: 'survey', label: `${resurvey ? 'Survey the deep seams of' : 'Survey'} ${name(state, civ, pid)}`, icon: '⌖', ok: !why, why, cmds: [{ type: 'explore', explorer: ex.id, target: pid }] }];
}
function companyActions(state, civ, k, t) {
  const pid = targetProvince(state, t);
  if (pid == null) return [];
  const p = state.provinces[pid];
  const busy = k.assignment ? 'This company is already on an assignment' : null;
  if (p.ruin && civ.knowledge[pid] >= 1) return [{ key: 'expedition', label: `Plan an expedition to ${p.name}`, icon: '✦', ok: !busy, why: busy, open: { screen: 'companies', plan: { company: k.id, site: pid } } }];
  if (p.threat && civ.knowledge[pid] >= 1) return [{ key: 'investigate', label: `Investigate the ${THREATS[p.threat.kind].label.toLowerCase()}`, icon: '⌕', ok: !busy, why: busy, open: { screen: 'companies', plan: { company: k.id, site: pid } } }];
  return [{ key: 'expedition', label: 'Plan an expedition', ok: false, why: 'Companies go to ruins and creatures: choose a site' }];
}
function idleActions(state, civ, t) {
  const pid = targetProvince(state, t);
  if (pid == null) return [];
  const p = state.provinces[pid];
  const acts = [];
  const resurvey = civ.knowledge[pid] === 2 && civ.known?.deep_excavation && !civ.deepSurveyed?.[pid] && (p.terrain === 'hills' || p.terrain === 'mountains');
  if (civ.knowledge[pid] < 2 || resurvey) {
    const why = !state.explorers.some(e => e.civ === civ.id) ? 'You have no surveyors' : whyNotExplore(state, civ, pid);
    acts.push({ key: 'survey', label: `Send surveyors to ${name(state, civ, pid)}`, icon: '⌖', ok: !why, why, cmds: why ? [] : [{ type: 'explore', explorer: null, target: pid }] });
  }
  if (p.owner === civ.id && !p.settlement) {
    const why = whyNotSettle(state, civ, p);
    acts.push({ key: 'settle', label: `Found a settlement in ${p.name}…`, icon: '⌂', ok: !why, why, open: { inspect: { kind: 'prov', id: pid, tab: 'land' } }, alt: !!why });
  }
  if (p.owner != null && p.owner !== civ.id && state.civs[p.owner].capital === pid) acts.push({ key: 'diplo', label: `Relations with ${state.civs[p.owner].short}`, icon: '✉', ok: true, open: { screen: 'diplomacy' }, alt: true });
  acts.push({ key: 'inspect', label: `Inspect ${name(state, civ, pid)}`, icon: '⌕', ok: true, open: { inspect: { kind: 'prov', id: pid } }, alt: !!acts.length });
  return acts;
}

// ------------------------------------------------------------------ the resolver
export function contextActions(state, civ, sel, t) {
  if (!t) return [];
  const armies = (sel.armies || []).map(id => armyOf(state, id)).filter(a => a && a.civ === civ.id);
  if (armies.length) return armyActions(state, civ, armies, t);
  const f = sel.fleet != null ? fleetOf(state, sel.fleet) : null;
  if (f && f.civ === civ.id) return fleetActions(state, civ, f, t);
  const ex = sel.explorer != null ? state.explorers.find(e => e.id === sel.explorer && e.civ === civ.id) : null;
  if (ex) return explorerActions(state, civ, ex, t);
  const k = sel.company != null ? state.companies.find(c => c.id === sel.company && c.civ === civ.id) : null;
  if (k) return companyActions(state, civ, k, t);
  return idleActions(state, civ, t);
}
// the right-click: the first action that is not merely an alternative (or the first refusal, to explain)
export function contextAction(state, civ, sel, t, queue = false) {
  const acts = contextActions(state, civ, sel, t);
  const main = acts.find(a => !a.alt && a.ok) || acts.find(a => !a.alt) || acts[0] || null;
  if (!main) return null;
  const out = queue && main.queued ? main.queued : main;
  return { ...out, alts: acts.filter(a => a !== main) };
}
void realmPower; void hasTreaty; void inBattle;
