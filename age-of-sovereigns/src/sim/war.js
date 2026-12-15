// Conventional war (Prototype D; GDD ch. 16, 19, WAR-01).
//
// Armies are drawn from real soldiers (and, for deathly realms, raised dead and for
// industrial realms artillery). They march along province adjacency, fight automatic
// battles in daily cycles (deployment → ranged → melee → recovery → resolution), lay
// siege to settlements and occupy them. Occupation is separate from ownership: land
// changes hands only through a validated peace treaty.
//
// War score is a bounded signed ledger (objective ±40, occupation ±30, battles ±20,
// blockade ±10) and is bargaining evidence, never transfer permission. Exhaustion is
// separate and affects willingness to negotiate and happiness, never score.

import { fireBars } from './pyro.js'; // Pyromancy
import { luckyRoll, woundShare } from './fortune.js'; // Fortune
import { frozen, iceRoad, FROST } from './frost.js'; // Cryomancy
import { claimOn, personalUnion } from './dynasty.js';
import { unionForbidsWar, vassalCallers, noteUnionWar, overlordUnion, makeUnion, UNION } from './unions.js';
import { accordHas, accordDefenders } from './accords.js';
import { situationJoiners } from './situations.js';
import { transferGranary } from './supply.js';
import { anchorAt } from './ambition.js';
import { covenantForbids } from './reckoning.js';
import { WAR, TERRAIN, TIERS, DIPLO, INFRA } from './data.js';
import { linkLevel, bestLink } from './links.js';
import { captureArchives } from './diffusion.js';
import { rand } from './rng.js';
import { notify } from './events.js'; // LATE-02: the fall of a realm is told to the player
import { bonus, pct } from './bonus.js';
import { log, post, has, settledProvinces, moveDays, missingText, formatDate } from './sim.js';
import { envOf, stageOf } from './env.js';
import { permits } from './paths.js';
import { legOpen, blockadeShare } from './navy.js';
import { fightRounds, lineText } from './battle.js';
import { connected, attritionView, supplyOf, monthlyAttrition, stepStrain, killKind, sendKindHome } from './attrition.js';
import { commandEffects, commanderOf, syncCommanders, COMMAND } from './command.js';
import { grantXp } from './sites.js';
import { patternCost, patternUpkeep } from './patterns.js';
import { noteBattle, noteSiege, noteWarEnd, renownQ, renownSiege, retire, found } from './renown.js';
import { UNITS, unitCost, whyNotUnit, defaultUnit, syncMix, addToMix, mixProfile, speedFactor, powerFactor, mixUpkeep, marksCut, MARKS } from './units.js';
import { breakShift, doctrineOrders, battleLessons } from './doctrine.js';
import { magePool } from './specialists.js';
import { doomSiteKnown } from './legend.js'; // ASP-3
import { aimWhy, defaultAim, declareAuthority, provinceFactor, aimCost, vassalFactor, whyNotAimTerm, settleAim, aimText, AIMS, warAim } from './war_aims.js';

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ------------------------------------------------------------------ relations
export function activeWars(state) { return state.wars.filter(w => !w.ended); }
export function warBetween(state, a, b) {
  return state.wars.find(w => !w.ended && ((w.att.includes(a) && w.def.includes(b)) || (w.def.includes(a) && w.att.includes(b)))) || null;
}
export const atWar = (state, a, b) => a !== b && a !== null && b !== null && !!warBetween(state, a, b);
export function warsOf(state, civId) { return state.wars.filter(w => !w.ended && (w.att.includes(civId) || w.def.includes(civId))); }
export function sideOf(war, civId) { return war.att.includes(civId) ? 'att' : war.def.includes(civId) ? 'def' : null; }
export const other = (side) => (side === 'att' ? 'def' : 'att');
export function hasTreaty(state, kind, a, b) {
  return state.treaties.some(t => t.kind === kind && ((t.a === a && t.b === b) || (t.a === b && t.b === a)))
    || (ACCORD_KIND[kind] ? accordHas(state, ACCORD_KIND[kind], a, b) : false); // ORD-01: the same commitments inside an accord
}
const ACCORD_KIND = { nap: 'nap', alliance: 'protect', access: 'access' };
export function truceUntil(state, a, b) {
  const t = state.truces.find(t => ((t.a === a && t.b === b) || (t.a === b && t.b === a)) && t.until > state.day);
  return t ? t.until : null;
}
export const controller = (p) => (p.occupier ?? p.owner);
export function bordering(state, a, b) {
  return state.provinces.some(p => p.owner === a && p.neighbors.some(n => state.provinces[n].owner === b));
}

// ------------------------------------------------------------------ strength
export function baseExp(civ) {
  const barracks = civ.barracks || 0; // counted monthly with the ledger
  return Math.min(100, (has(civ, 'drill_regulations') ? WAR.drilledExp : WAR.recruitExp) + bonus(civ, 'recruitExp') + (barracks ? 10 : 0));
}
export function menQuality(civ, exp) { return (0.4 + 0.6 * civ.readiness) * (0.8 + 0.4 * exp / 100) * pct(civ, 'combat'); }
const walled = (p) => !!p.settlement && p.settlement.buildings.some(b => b.type === 'walls');
export const armiesOf = (state, civId) => state.armies.filter(a => a.civ === civId);
export const armiesIn = (state, pid) => state.armies.filter(a => a.prov === pid);
export function gunsWork(a) { return a.guns > 0 && !a.silent; }
export function armyPower(state, a) {
  const civ = state.civs[a.civ];
  return Math.round(a.men * menQuality(civ, a.exp) * renownQ(a) * (a.men ? powerFactor(state, a) : 1) + a.dead * WAR.deadRate / WAR.rate + (gunsWork(a) ? a.guns * WAR.gunWeight : 0));
}
// What a realm can field: its armies plus the reserve at home.
export function realmPower(state, civ) {
  return armiesOf(state, civ.id).reduce((s, a) => s + armyPower(state, a), 0) + Math.round(civ.troops * menQuality(civ, baseExp(civ)));
}
export function sidePower(state, war, side) { return war[side].reduce((s, id) => s + realmPower(state, state.civs[id]), 0); }
function soldiersOf(state, civ) { return civ.troops + civ.troopsAway + armiesOf(state, civ.id).reduce((s, a) => s + a.dead * 0.5, 0); }

// ------------------------------------------------------------------ movement
// Armies may enter their own and unclaimed land, enemy land, and land of realms that
// grant access (alliance or access treaty). Unknown land cannot be planned through.
export function canEnter(state, civ, p) {
  if (civ.knowledge[p.id] < 1) return false;
  if (fireBars(state, civ, p)) return false; // Pyromancy: a Wall of Fire
  if (p.owner === null || p.owner === civ.id) return true;
  if (atWar(state, civ.id, p.owner)) return true;
  return hasTreaty(state, 'access', civ.id, p.owner) || hasTreaty(state, 'alliance', civ.id, p.owner);
}
export function armyPath(state, civ, from, to, homeward = false) {
  if (from === to) return [from];
  const ok = (p) => homeward ? civ.knowledge[p.id] >= 1 : canEnter(state, civ, p);
  if (!ok(state.provinces[to])) return null;
  // Dijkstra on marching days (few provinces; a simple scan is enough).
  const n = state.provinces.length;
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const v of state.provinces[u].neighbors) {
      if (done[v] || !ok(state.provinces[v])) continue;
      const d = best + moveDays(state, v, u);
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
    // sea lanes from a port you hold
    if (isPort(state, civ, state.provinces[u])) for (const v of seaLinks(state, u)) {
      if (done[v] || !ok(state.provinces[v]) || !legOpen(state, civ.id, u, v)) continue;
      const d = best + sailDays(state, u, v);
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
  }
  if (dist[to] === Infinity) return null;
  const path = [to];
  for (let c = prev[to]; c !== -1; c = prev[c]) path.unshift(c);
  return path;
}
// Review: every province an army can reach and its marching days, in one pass (the map shows it
// when the army is selected). Same rules as armyPath; days as pathDays counts them.
export function armyReach(state, civ, a) {
  const n = state.provinces.length, P = state.provinces;
  const dist = new Array(n).fill(Infinity), done = new Array(n).fill(false);
  dist[a.prov] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0) break;
    done[u] = true;
    for (const v of P[u].neighbors) {
      if (done[v] || !canEnter(state, civ, P[v])) continue;
      const d = best + stepDays(state, a, v, u);
      if (d < dist[v]) dist[v] = d;
    }
    if (isPort(state, civ, P[u])) for (const v of seaLinks(state, u)) {
      if (done[v] || !canEnter(state, civ, P[v]) || !legOpen(state, civ.id, u, v)) continue;
      const d = best + sailDays(state, u, v);
      if (d < dist[v]) dist[v] = d;
    }
  }
  return dist;
}
// A sea leg is any step between provinces that do not share a land border.
export function isSeaLeg(state, from, to) { return from !== to && !state.provinces[from].neighbors.includes(to); }
export function stepDays(state, a, pid, from = a.prov) {
  if (isSeaLeg(state, from, pid)) return sailDays(state, from, pid);
  return Math.round(moveDays(state, pid, from) * (a.guns ? 1.2 : 1) * pct(state.civs[a.civ], 'march') / speedFactor(state, a) * (iceRoad(state, a) ? FROST.iceRoad : 1)); // Cryomancy: the ice road
}
export function pathDays(state, a, path) { return path.slice(1).reduce((s, pid, i) => s + stepDays(state, a, pid, path[i]), 0); }

// ------------------------------------------------------------------ seas
export function seaLinks(state, pid) {
  const out = new Set();
  for (const sid of state.provinces[pid].seas || []) for (const q of state.seas[sid].coasts) if (q !== pid) out.add(q);
  return [...out].filter(q => !state.provinces[pid].neighbors.includes(q));
}
export function isPort(state, civ, p) { return !!(p.seas && p.seas.length && p.settlement && p.owner === civ.id && p.occupier == null); }
export function sailDays(state, from, to) {
  const a = state.provinces[from], b = state.provinces[to];
  return WAR.sail.embark + Math.round(Math.hypot(a.lx - b.lx, a.ly - b.ly) / WAR.sail.cellsPerDay);
}

// ------------------------------------------------------------------ attrition
// Monthly losses an army suffers where it stands, with the reasons (shown to the player).
// ATR-01: the four causes of attrition and the supply model live in attrition.js
export function attritionHere(state, a) { return attritionView(state, a); }

export function battleAt(state, pid) { return state.battles.find(b => b.prov === pid) || null; }
export function inBattle(state, a) { return state.battles.some(b => b.prov === a.prov && (b.armies || []).includes(a.id)); }

// ------------------------------------------------------------------ mustering
export function availableDead(state, civ) {
  return settledProvinces(state, civ).filter(p => p.occupier == null).reduce((s, p) => s + (p.pop.undead || 0), 0);
}
export function canField(state, civ) {
  return {
    dead: has(civ, 'reanimation') && permits(civ),
    guns: has(civ, 'manufactories') && settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'factory')),
  };
}
export function gunCost(n) { return { equipment: WAR.gunCost.equipment * n, iron: WAR.gunCost.iron * n }; }

// How many field armies a realm can command at once: three for any realm, one more for every four
// settlements beyond the first four (a larger realm has more officers and depots), one for a
// standing barracks and one for the Martial tradition; never more than WAR.armyCapMax.
export function armyCapParts(state, civ) {
  const towns = settledProvinces(state, civ).length;
  const parts = [['Every realm', WAR.maxArmies]];
  const more = Math.floor(Math.max(0, towns - 4) / 4);
  if (more) parts.push([`${towns} settlements`, more]);
  if ((civ.barracks || 0) > 0) parts.push(['A standing barracks', 1]);
  if (civ.traditions?.martial?.adopted) parts.push(['The Martial tradition', 1]);
  return parts;
}
export function armyCap(state, civ) {
  return Math.min(WAR.armyCapMax, armyCapParts(state, civ).reduce((s, [, n]) => s + n, 0));
}

export function whyNotMuster(state, civ, o) {
  const men = o.men | 0, dead = o.dead | 0, guns = o.guns | 0;
  if (men < 0 || dead < 0 || guns < 0) return 'Invalid numbers';
  const cap = state.provinces[civ.capital];
  if (cap.occupier != null) return 'Your capital is occupied';
  const army = o.army != null ? state.armies.find(a => a.id === o.army && a.civ === civ.id) : null;
  if (o.army != null) {
    if (!army) return 'No such army';
    if (army.prov !== civ.capital) return 'The army must be at the capital to take on more';
    if (inBattle(state, army)) return 'Engaged in battle';
  } else {
    const capN = armyCap(state, civ);
    if (armiesOf(state, civ.id).length >= capN) return `At most ${capN} armies (more settlements, a barracks or the Martial tradition raise it)`;
    if (men + dead < WAR.minArmy) return `An army needs at least ${WAR.minArmy} soldiers`;
  }
  if (men + dead + guns === 0) return 'Nothing to muster';
  if (men > civ.troops) return `Only ${civ.troops.toLocaleString('en')} soldiers at home`;
  const f = canField(state, civ);
  if (dead > 0 && !f.dead) return 'Raising the dead for war needs Reanimation and a law that permits it';
  if (dead > availableDead(state, civ)) return `Only ${availableDead(state, civ).toLocaleString('en')} reanimated labourers to call up`;
  if (guns > 0 && !f.guns) return 'Artillery needs Manufactories and a working Manufactory';
  const units = musterUnits(state, civ, o);
  if (units === null) return 'The formations must add up to the soldiers mustered';
  for (const [k, n] of Object.entries(units)) { if (n < 0 || n !== Math.floor(n)) return 'Invalid numbers'; const why = n > 0 && whyNotUnit(state, civ, k); if (why) return `${UNITS[k]?.label || k}: ${why}`; }
  if ((units.battle_mages || 0) > magePool(state, civ).free) return `Only ${magePool(state, civ).free.toLocaleString('en')} trained mages can be spared (academy and libraries)`;
  const cost = musterCost(state, civ, o);
  if (Object.keys(cost).length) return missingText(civ, cost);
  return null;
}

// The formations of a muster: given per archetype, or all as the best line infantry.
export function musterUnits(state, civ, o) {
  const men = o.men | 0;
  if (!o.units || !Object.keys(o.units).length) return men > 0 ? { [defaultUnit(state, civ)]: men } : {};
  const u = {};
  for (const [k, n] of Object.entries(o.units)) if (n) u[k] = Number(n);
  return Object.values(u).reduce((s, n) => s + n, 0) === men ? u : null;
}
export function musterCost(state, civ, o) {
  const out = { ...unitCost(musterUnits(state, civ, o) || {}) };
  for (const [k, v] of Object.entries(patternCost(civ, musterUnits(state, civ, o) || {}))) out[k] = (out[k] || 0) + v; // ASP-6: regimental patterns
  for (const [k, v] of Object.entries(o.guns ? gunCost(o.guns | 0) : {})) out[k] = (out[k] || 0) + v;
  return out;
}
const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
export function muster(state, civ, o) {
  const men = o.men | 0, guns = o.guns | 0;
  let dead = o.dead | 0;
  let army = o.army != null ? state.armies.find(a => a.id === o.army) : null;
  if (!army) {
    civ.armyCount = (civ.armyCount || 0) + 1;
    army = {
      id: state.nextId++, civ: civ.id, name: `${ORD[(civ.armyCount - 1) % ORD.length]} Army`,
      prov: civ.capital, path: [], daysLeft: 0, men: 0, dead: 0, guns: 0, morale: 100, exp: baseExp(civ),
      plan: 'hold', target: 0, rest: 0, arrived: state.day, silent: false, mfrac: 0, dfrac: 0, founded: state.day,
    };
    state.armies.push(army);
  }
  // Weighted experience replacement (ch. 19): retained × previous + new × baseline.
  if (men > 0) army.exp = r1(clamp((army.men * army.exp + men * baseExp(civ)) / (army.men + men), 0, 100));
  addToMix(state, army, musterUnits(state, civ, o) || {});
  for (const [k, v] of Object.entries(unitCost(musterUnits(state, civ, o) || {}))) post(civ, k, -v, 'arms');
  for (const [k, v] of Object.entries(patternCost(civ, musterUnits(state, civ, o) || {}))) post(civ, k, -v, 'arms'); // ASP-6
  army.men += men; army.target += men;
  civ.troops -= men; civ.troopsAway += men;
  // The raised are called up from their workplaces, largest hosts first.
  const hosts = settledProvinces(state, civ).filter(p => p.occupier == null && p.pop.undead > 0).sort((a, b) => b.pop.undead - a.pop.undead || a.id - b.id);
  for (const p of hosts) {
    if (dead <= 0) break;
    const n = Math.min(dead, p.pop.undead);
    p.pop.undead -= n; army.dead += n; dead -= n;
  }
  if (guns > 0) { for (const [k, v] of Object.entries(gunCost(guns))) post(civ, k, -v, 'artillery'); army.guns += guns; }
  return army;
}

export function whyNotMove(state, civ, a, to) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  if (inBattle(state, a)) return 'Engaged in battle';
  if (a.rest > 0) return `Regrouping after a retreat (${a.rest} days)`;
  if (a.prov === to) return 'Already there';
  const p = state.provinces[to];
  if (!p) return 'Unknown province';
  if (civ.knowledge[to] < 1) return 'Unknown land';
  if (!canEnter(state, civ, p)) return `${state.civs[p.owner].short} grants you no access`;
  if (!armyPath(state, civ, a.prov, to)) return 'No route your army may take';
  return null;
}
export function moveArmy(state, a, to) {
  const civ = state.civs[a.civ];
  const path = armyPath(state, civ, a.prov, to);
  a.path = path.slice(1);
  a.daysLeft = stepDays(state, a, a.path[0]);
}

// UX-03: an army divides where it stands: each kind of soldier, the dead and the guns are shared out,
// experience and morale go with both halves; the commander stays with the first.
export function whyNotSplit(state, civ, a) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  if (inBattle(state, a)) return 'Engaged in battle';
  if (a.path.length) return 'Halt the army first';
  if (a.rest > 0) return `Regrouping after a retreat (${a.rest} days)`;
  if (a.men < 200) return 'Too few soldiers to divide (200 at least)';
  const capN = armyCap(state, civ);
  if (armiesOf(state, civ.id).length >= capN) return `At most ${capN} armies`;
  return null;
}
export function splitArmy(state, civ, a) {
  syncMix(state, a);
  const half = {};
  for (const k of Object.keys(a.mix).sort()) { const n = Math.floor(a.mix[k] / 2); if (n > 0) { half[k] = n; a.mix[k] -= n; } }
  const men = Object.values(half).reduce((s, n) => s + n, 0), dead = Math.floor((a.dead || 0) / 2), guns = Math.floor((a.guns || 0) / 2);
  civ.armyCount = (civ.armyCount || 0) + 1;
  const b = { id: state.nextId++, civ: civ.id, name: `${ORD[(civ.armyCount - 1) % ORD.length]} Army`, prov: a.prov, path: [], daysLeft: 0, men, dead, guns, morale: a.morale, exp: a.exp,
    plan: a.plan, target: Math.round((a.target || 0) * men / a.men), rest: 0, arrived: state.day, silent: false, mfrac: 0, dfrac: 0, mix: half };
  a.men -= men; a.dead -= dead; a.guns -= guns; a.target = Math.max(0, (a.target || 0) - b.target);
  found(state, b);
  state.armies.push(b);
  return b;
}
export function whyNotDisband(state, civ, a) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  if (inBattle(state, a)) return 'Engaged in battle';
  const p = state.provinces[a.prov];
  if (p.owner !== civ.id || p.occupier != null) return 'Armies disband only in your own unoccupied land';
  return null;
}
export function disband(state, a) {
  const civ = state.civs[a.civ];
  civ.troops += a.men; civ.troopsAway -= a.men;
  if (a.dead) {
    const p = state.provinces[a.prov];
    const host = p.pop && p.owner === civ.id ? p : state.provinces[civ.capital];
    host.pop.undead = (host.pop.undead || 0) + a.dead;
  }
  if (a.guns) for (const [k, v] of Object.entries(gunCost(a.guns))) post(civ, k, Math.floor(v / 2), 'artillery');
  retire(state, a, 'disbanded'); // ASP-6: the hall of renown
  state.armies.splice(state.armies.indexOf(a), 1);
  syncCommanders(state);
}

export function whyNotPlan(state, civ, a, plan) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  const P = WAR.plans[plan];
  if (!P) return 'Unknown plan';
  if (P.needs === 'temple' && !settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'temple')))
    return 'Consecration needs priests: build a temple';
  return null;
}

// ------------------------------------------------------------------ declaring war
export function warObjectives(state, civ, target) {
  return state.provinces.filter(p => p.owner === target && p.neighbors.some(n => state.provinces[n].owner === civ.id) && civ.knowledge[p.id] >= 1);
}
export function whyNotDeclare(state, civ, targetId, objective, aim = null) {
  const t = state.civs[targetId];
  if (!t || t === civ) return 'No such realm';
  if (atWar(state, civ.id, targetId)) return 'Already at war';
  const tr = truceUntil(state, civ.id, targetId);
  if (tr) return `Truce until ${formatDate(tr)}`;
  if (hasTreaty(state, 'alliance', civ.id, targetId)) return 'You are allies: end the alliance first';
  if (covenantForbids(state, civ.id, targetId)) return 'You stand together in the Covenant: the end of the world comes first';
  const uw = unionForbidsWar(state, civ.id, targetId); if (uw) return uw; // ASP-7
  const p = state.provinces[objective];
  if (!p || p.owner !== targetId) return 'The objective must be their province';
  const kind = aim || defaultAim(state, civ, targetId, objective); // WAR-AIM: what the war is for
  const aw = aimWhy(state, civ, targetId, objective, kind); if (aw) return aw;
  const need = declareAuthority(WAR.declareAuthority, kind);
  if (civ.authority < need) return `Needs ${need} Authority`;
  // a known Restoration anchor may be struck wherever it stands
  const anc = anchorAt(state, p.id);
  const stop = (anc && anc.amb.civ === targetId && anc.amb.known.includes(civ.id)) || doomSiteKnown(state, civ, targetId, p.id); // ASP-3: and a known doom weapon
  if (!stop && !p.neighbors.some(n => state.provinces[n].owner === civ.id)) return 'The objective must border your land';
  return null;
}
// LIS-01: a betrayal is kept for the wronged courts' memory (read by mind.js each month)
export function noteBetrayal(state, by, victims, what) {
  (state.betrayals ||= []).push({ n: (state.betrayalSeq = (state.betrayalSeq || 0) + 1), by, to: [...victims], day: state.day, what });
  if (state.betrayals.length > 60) state.betrayals.shift();
}
// Breaking a pact is observable by every court (reputation, ch. 13).
function breach(state, civ, what, victims = []) {
  noteBetrayal(state, civ.id, victims, what); // LIS-01: the wronged remember
  for (const o of state.civs) if (o !== civ) { o.trust ||= {}; o.trust[civ.id] = clamp((o.trust[civ.id] || 0) + WAR.breachTrust, -100, 100); }
  civ.legitimacy = Math.max(0, civ.legitimacy + WAR.breachLegitimacy);
  civ.breaches = (civ.breaches || 0) + 1;
  log(state, civ.id, `${civ.short} broke ${what}. Every court takes note (trust ${WAR.breachTrust}, legitimacy ${WAR.breachLegitimacy}).`, true);
}
export function declareWar(state, civ, targetId, objective, aim = null) {
  const target = state.civs[targetId];
  const kind = aim || defaultAim(state, civ, targetId, objective);
  post(civ, 'authority', -declareAuthority(WAR.declareAuthority, kind), 'war');
  if (hasTreaty(state, 'nap', civ.id, targetId)) breach(state, civ, `its non-aggression pact with ${target.short}`, [targetId]);
  const war = {
    id: state.nextId++, att: [civ.id], def: [targetId], goal: { prov: objective }, start: state.day,
    objDays: 0, losses: { att: 0, def: 0 }, base: 0, battles: [], ended: null, result: null, aim: { kind },
  };
  // Defensive allies are bound to answer; one allied to both sides stays out.
  for (const t of state.treaties.filter(t => t.kind === 'alliance' && (t.a === targetId || t.b === targetId))) {
    const ally = t.a === targetId ? t.b : t.a;
    if (ally === civ.id || war.def.includes(ally)) continue;
    if (hasTreaty(state, 'alliance', ally, civ.id)) { log(state, ally, `${state.civs[ally].short} is allied to both sides and stays out of the war.`, true); continue; }
    war.def.push(ally);
    log(state, ally, `${state.civs[ally].short} honours its alliance and joins ${target.short} against ${civ.short}.`, true);
  }
  // ORD-01: guarantors and protectors by accord, and coalitions and guarantors of international situations
  const sj = situationJoiners(state, civ.id, targetId);
  for (const id of [...accordDefenders(state, targetId, civ.id), ...sj.def]) {
    if (id === civ.id || war.def.includes(id) || war.att.includes(id) || state.civs[id].fallen) continue;
    if (hasTreaty(state, 'alliance', id, civ.id)) continue;
    war.def.push(id);
    log(state, id, `${state.civs[id].short} keeps its word and joins ${target.short} against ${civ.short}.`, true);
  }
  // ASP-7: vassals march in their overlord's war
  for (const id of vassalCallers(state, civ.id)) {
    if (war.def.includes(id) || war.att.includes(id) || state.civs[id].fallen) continue;
    war.att.push(id);
    log(state, id, `${state.civs[id].short} answers its overlord's call and marches against ${target.short}.`, true);
  }
  for (const id of sj.att) {
    if (war.def.includes(id) || war.att.includes(id) || state.civs[id].fallen || hasTreaty(state, 'alliance', id, targetId) || truceUntil(state, id, targetId)) continue;
    war.att.push(id);
    log(state, id, `${state.civs[id].short} marches with its coalition against ${target.short}.`, true);
  }
  // War ends every agreement between the sides (trade is embargoed).
  state.treaties = state.treaties.filter(t => !((war.att.includes(t.a) && war.def.includes(t.b)) || (war.att.includes(t.b) && war.def.includes(t.a))));
  state.accords = (state.accords || []).filter(x => !(x.parties.some(p => war.att.includes(p)) && x.parties.some(p => war.def.includes(p))));
  const sideSoldiers = (side) => war[side].reduce((s, id) => s + soldiersOf(state, state.civs[id]), 0);
  war.base = Math.max(500, Math.round(0.5 * Math.min(sideSoldiers('att'), sideSoldiers('def'))));
  // WGN-01: in a world of regions a war takes the name of the land it is fought over
  const R = state.regions && state.regions[state.provinces[objective].region];
  if (R) {
    const n = state.wars.filter(w => w.region === R.id).length;
    war.region = R.id;
    war.name = `The ${['', 'Second ', 'Third ', 'Fourth ', 'Fifth '][n] ?? `${n + 1}th `}War of ${R.name.replace(/^The /, 'the ')}`;
  }
  state.wars.push(war);
  noteUnionWar(state, war); // ASP-7: a head that defends its subordinates, or drags them into its wars
  log(state, civ.id, `${civ.short} declares war on ${target.short} ${aimText(state, war)}${kind === 'claim' || kind === 'reclaim' ? '' : `, marching on ${state.provinces[objective].name}`}${war.name ? `: ${war.name} begins` : ''}.`, true);
  return war;
}

// ------------------------------------------------------------------ daily
export function tickArmies(state) {
  for (const a of state.armies) {
    if (a.rest > 0) a.rest--;
    if (!a.path.length || inBattle(state, a)) continue;
    if (frozen(state, a)) continue; // Cryomancy: locked in ice
    if (--a.daysLeft > 0) continue;
    arrive(state, a, a.path.shift());
  }
  // battles: continue running ones, start new ones where enemies meet
  for (const b of [...state.battles]) fightDay(state, b);
  const seen = new Set();
  for (const a of state.armies) {
    if (seen.has(a.prov) || battleAt(state, a.prov)) continue;
    seen.add(a.prov);
    const here = armiesIn(state, a.prov);
    let pair = null;
    for (const x of here) for (const y of here) if (!pair && atWar(state, x.civ, y.civ)) pair = [x, y];
    if (pair) startBattle(state, a.prov, pair);
  }
  sieges(state);
}

function arrive(state, a, pid) {
  const civ = state.civs[a.civ];
  a.strain = (a.strain || 0) + stepStrain(state, a, a.prov, pid); // hard ground on the march
  a.prov = pid; a.arrived = state.day;
  civ.knowledge[pid] = Math.max(civ.knowledge[pid], 1);
  for (const n of state.provinces[pid].neighbors) civ.knowledge[n] = Math.max(civ.knowledge[n], 1);
  const p = state.provinces[pid];
  const hostileArmy = armiesIn(state, pid).some(x => atWar(state, x.civ, a.civ));
  // Zone of control: a hostile settlement stops the march until it is taken.
  const hostileHold = p.settlement && controller(p) !== null && atWar(state, controller(p), a.civ);
  if (hostileArmy || hostileHold) a.path = [];
  if (a.path.length) {
    if (!canEnter(state, civ, state.provinces[a.path[0]]) && !a.homeward) a.path = [];
    else a.daysLeft = stepDays(state, a, a.path[0]);
  } else a.homeward = false;
}

// ------------------------------------------------------------------ battles
function sideArmies(state, b, side) {
  const war = state.wars.find(w => w.id === b.war);
  return armiesIn(state, b.prov).filter(a => war[side].includes(a.civ));
}
function sideStats(state, armies) {
  const s = { men: 0, dead: 0, guns: 0, gunsSilent: 0, q: 0, plan: 'hold', civs: [] };
  let big = null;
  for (const a of armies) {
    const civ = state.civs[a.civ];
    s.men += a.men; s.dead += a.dead;
    if (gunsWork(a)) s.guns += a.guns; else s.gunsSilent += a.guns;
    s.q += a.men * menQuality(civ, a.exp) * renownQ(a); // ASP-6: distinctions of renowned regiments
    if (!s.civs.includes(a.civ)) s.civs.push(a.civ);
    if (!big || a.men + a.dead > big.men + big.dead) big = a;
  }
  s.q = s.men ? s.q / s.men : 0;
  if (big) s.plan = big.plan;
  return s;
}

function startBattle(state, pid, [x, y]) {
  const war = warBetween(state, x.civ, y.civ);
  const mover = x.arrived >= y.arrived ? sideOf(war, x.civ) : sideOf(war, y.civ);
  const b = {
    id: state.nextId++, prov: pid, war: war.id, mover, day: 0, idle: 0, armies: [],
    start: {}, lost: { att: { men: 0, dead: 0 }, def: { men: 0, dead: 0 } }, raised: { att: 0, def: 0 },
    morale: {}, frac: { att: { men: 0, dead: 0 }, def: { men: 0, dead: 0 }, raise: { att: 0, def: 0 } }, notes: [],
  };
  for (const side of ['att', 'def']) {
    const arm = sideArmies(state, b, side);
    const s = sideStats(state, arm);
    b.start[side] = { men: s.men, dead: s.dead, guns: s.guns + s.gunsSilent, civs: s.civs };
    b.morale[side] = s.men ? r1(arm.reduce((t, a) => t + a.morale * a.men, 0) / s.men) : 100;
    for (const a of arm) { a.path = []; b.armies.push(a.id); }
  }
  state.battles.push(b);
  const p = state.provinces[pid];
  for (const id of [...war.att, ...war.def]) log(state, id, `Battle at ${p.name}: ${b.start.att.civs.map(c => state.civs[c].short).join(', ')} against ${b.start.def.civs.map(c => state.civs[c].short).join(', ')}.`);
}

const note = (b, t) => { if (!b.notes.includes(t)) { b.notes.push(t); (b.log ||= []).push({ r: b.round || 0, t }); if (b.log.length > 60) b.log.shift(); } };

export function fightDay(state, b) {
  const war = state.wars.find(w => w.id === b.war);
  const p = state.provinces[b.prov];
  const arm = { att: sideArmies(state, b, 'att'), def: sideArmies(state, b, 'def') };
  if (war.ended || !arm.att.length || !arm.def.length) return endBattle(state, b, war, arm.att.length ? 'def' : arm.def.length ? 'att' : null, 'the enemy left the field');
  for (const s of ['att', 'def']) for (const a of arm[s]) if (!b.armies.includes(a.id)) { b.armies.push(a.id); a.path = []; note(b, `${a.name} of ${state.civs[a.civ].short} joined the battle.`); }
  const S = { att: sideStats(state, arm.att), def: sideStats(state, arm.def) };
  const M = { att: mixProfile(state, arm.att), def: mixProfile(state, arm.def) };
  const power = (s) => s.men * s.q + s.dead * WAR.deadRate / WAR.rate + s.guns * WAR.gunWeight;
  const holder = other(b.mover);
  // the day's standing modifiers: plan, ground, walls, living woods, guns, chance
  const ctx = { p, arm, S, stats: (a) => sideStats(state, a), mod: {}, rnd: {}, taken: {}, gunMul: {}, consecrate: {},
    cmd: { att: marked(commandEffects(state, arm.att), marksCut(arm.def)), def: marked(commandEffects(state, arm.def), marksCut(arm.att)) } };
  for (const X of ['att', 'def']) {
    formationNotes(state, b, X, M[X], M[Y_(X)], p);
    ctx.rnd[X] = 1 + (luckyRoll(state.civs[arm[X][0].civ], rand(state, 'battle:' + b.id)) * 2 - 1) * WAR.variation; // Fortune leans the roll
  }
  // a plan taken up after the command delay changes the standing modifiers mid-day
  ctx.refresh = () => { for (const X of ['att', 'def']) S[X] = sideStats(state, arm[X]); setMods(); };
  const setMods = () => { for (const X of ['att', 'def']) {
    const Y = other(X), sx = S[X], sy = S[Y];
    const P = WAR.plans[sx.plan];
    let mod = X === holder && sx.plan === 'hold' ? P.held : P.att;
    if (X === holder) {
      mod *= WAR.defTerrain[p.terrain];
      if (WAR.defTerrain[p.terrain] > 1) note(b, `The defenders held the ${TERRAIN[p.terrain].label.toLowerCase()} (+${Math.round((WAR.defTerrain[p.terrain] - 1) * 100)}%).`);
      const ctl = controller(p);
      if (p.settlement && ctl !== null && war[X].includes(ctl)) mod *= WAR.settlementDefence;
      // The land fights for a grove realm: Verdant 40+ land, its own, with Grove rites.
      if (envOf(p, 'verdant') >= WAR.verdantLand && war[X].includes(p.owner) && has(state.civs[p.owner], 'grove_rites')) {
        if (sy.guns > 0) note(b, `${state.civs[p.owner].short}'s living woods would have fought too, but cannon fire set them burning.`);
        else { mod *= WAR.verdantDefence; note(b, `The living woods fought for ${state.civs[p.owner].short} (+25%).`); }
      }
    }
    ctx.mod[X] = mod;
    ctx.taken[Y] = WAR.plans[sy.plan].taken || 1;
    ctx.gunMul[X] = WAR.gunTerrain[p.terrain] * (sy.plan === 'assault' && b.day > 0 ? 0.7 : 1);
    if (sx.guns > 0) {
      if (WAR.gunTerrain[p.terrain] < 1) note(b, `${TERRAIN[p.terrain].label} hampered the batteries (×${WAR.gunTerrain[p.terrain]}).`);
      if (sy.plan === 'assault' && b.day > 0) note(b, 'The assault closed on the guns, spoiling their fire.');
    }
    if (sx.gunsSilent > 0) note(b, `${sx.gunsSilent} batter${sx.gunsSilent > 1 ? 'ies' : 'y'} stood silent: no coal for the guns.`);
    ctx.consecrate[X] = false;
    if (P.vsDead) { ctx.consecrate[X] = true; if (sy.dead > 0) note(b, `Consecration: priests burned the fallen and hunted the binders (radiant fire against the raised).`); }
  } };
  setMods();
  // four rounds of deployment, volleys, charge, melee and cohesion (CMB-01, DMG-01)
  const lost = fightRounds(state, b, ctx);
  // recovery: a deathly host raises a share of the day's fallen, unless denied
  for (const X of ['att', 'def']) {
    const Y = other(X);
    const binders = arm[X].filter(a => a.dead > 0 && permits(state.civs[a.civ]) && has(state.civs[a.civ], 'reanimation'));
    if (!binders.length) continue;
    const fallen = lost.att.men + lost.def.men;
    if (!fallen) continue;
    if (WAR.plans[S[Y].plan].deny) { note(b, 'Consecration denied the raising of the fallen.'); continue; }
    const exact = fallen * WAR.reanimateShare + b.frac.raise[X];
    const n = Math.floor(exact);
    b.frac.raise[X] = r2(exact - n);
    if (n > 0) {
      const host = binders.sort((p, q) => q.dead - p.dead)[0];
      host.dead += n; b.raised[X] += n;
      const hc = state.civs[host.civ]; hc.stats.raised = (hc.stats.raised || 0) + n;
      note(b, `${hc.short} raised the fallen to fight again.`);
    }
  }
  // morale
  for (const X of ['att', 'def']) {
    const sx = S[X];
    if (!sx.men) continue;
    let d = WAR.moraleLoss * 100 * lost[X].men / Math.max(1, b.start[X].men) + WAR.moraleFatigue;
    if (power(sx) < 0.5 * power(S[other(X)])) { d += WAR.outmatched; note(b, `${X === 'att' ? 'The attackers' : 'The defenders'} were badly outmatched.`); }
    b.morale[X] = r1(Math.max(0, b.morale[X] - d));
  }
  const any = lost.att.men + lost.att.dead + lost.def.men + lost.def.dead;
  b.idle = any ? 0 : b.idle + 1;
  b.day++;
  // resolution
  const after = { att: sideStats(state, arm.att), def: sideStats(state, arm.def) };
  const broken = (X) => {
    const s = after[X];
    if (s.men + s.dead <= 0) return true;
    return s.men > 0 && b.morale[X] <= breakAt(X);
  };
  // doctrine moves the point at which a commander gives up the field (a withdrawal keeps its own)
  function breakAt(X) {
    const plan = after[X].plan, base = WAR.plans[plan].breakAt;
    if (plan === 'withdraw') return base;
    return clamp(base + breakShift(state.civs[arm[X][0]?.civ]), 5, 60);
  }
  const ba = broken('att'), bd = broken('def');
  if (ba && bd) return endBattle(state, b, war, null, 'both sides broke');
  if (ba) return endBattle(state, b, war, 'def', after.att.men + after.att.dead ? 'the attackers\' morale broke' : 'the attackers were destroyed');
  if (bd) return endBattle(state, b, war, 'att', after.def.men + after.def.dead ? 'the defenders\' morale broke' : 'the defenders were destroyed');
  if (b.idle >= WAR.idleDaysToStalemate) return endBattle(state, b, war, null, 'neither side could harm the other', true);
  if (b.day >= WAR.maxDays) return endBattle(state, b, war, null, `no decision after ${WAR.maxDays} days`, true);
  // overnight, commanders act on doctrine: press into a broken line, or save the army
  doctrineOrders(state, b, arm, b.morale, breakAt, (t) => note(b, t));
}

const Y_ = (X) => (X === 'att' ? 'def' : 'att');
const sideName = (X) => (X === 'att' ? 'the attackers' : 'the defenders');
const cap = (t) => t[0].toUpperCase() + t.slice(1);
function formationNotes(state, b, X, mx, my, p) {
  if (!mx.men) return;
  if (b.day === 0 && mx.r >= 0.15) note(b, `${cap(sideName(X))}' opening volleys thinned the enemy before the lines met.`);
  // the charge itself is resolved and described section by section in battle.js
  if (b.day === 0 && mx.s >= 0.1 && (p.terrain === 'forest' || p.terrain === 'marsh' || p.terrain === 'mountains')) note(b, `${cap(sideName(X))}' horse could not gather speed for a charge in the ${TERRAIN[p.terrain].label.toLowerCase()}.`);
  if (mx.pen >= 0.1 && my.d > 1.05) note(b, `Crossbow bolts and shot pierced the armour of ${sideName(X === 'att' ? 'def' : 'att')}.`);
}

function applyLosses(state, armies, kind, n) {
  const total = armies.reduce((s, a) => s + a[kind], 0);
  if (!total) return;
  let left = n;
  const shares = armies.map(a => { const x = Math.floor(n * a[kind] / total); return x; });
  left -= shares.reduce((s, x) => s + x, 0);
  for (let i = 0; left > 0 && i < armies.length * 2; i++) { const j = i % armies.length; if (armies[j][kind] - shares[j] > 0) { shares[j]++; left--; } }
  armies.forEach((a, i) => killFrom(state, a, kind, shares[i]));
}
// Casualties leave the books exactly once: the living die, the raised are destroyed.
export function killFrom(state, a, kind, n) {
  n = Math.min(n, a[kind]);
  if (n <= 0) return 0;
  const civ = state.civs[a.civ];
  a[kind] -= n;
  if (kind === 'men') { syncMix(state, a); civ.troopsAway -= n; civ.stats.deaths += n; civ.monthLosses = (civ.monthLosses || 0) + n; civ.stats.fallen = (civ.stats.fallen || 0) + n; } // MPA-01: the war dead, all told
  else civ.stats.slain = (civ.stats.slain || 0) + n;
  return n;
}

function endBattle(state, b, war, winner, why, stalemate = false) {
  state.battles.splice(state.battles.indexOf(b), 1);
  const p = state.provinces[b.prov];
  const arm = { att: sideArmies(state, b, 'att'), def: sideArmies(state, b, 'def') };
  // pursuit of a broken side that did not choose to withdraw
  if (winner && !war.ended) {
    const L = other(winner);
    const s = sideStats(state, arm[L]);
    if (b.retreated === L) { /* an ordered retreat: the rear guard already paid */ } else if (!WAR.plans[s.plan].noPursuit) {
      const chase = mixProfile(state, arm[winner]).pursuit;
      const n = Math.min(s.men, Math.floor(s.men * WAR.pursuit * chase));
      if (chase > 1.15) note(b, 'The victors\' horse rode down the fleeing.');
      if (n > 0) { applyLosses(state, arm[L], 'men', n); b.lost[L].men += n; note(b, `Pursuit cost the beaten side ${n.toLocaleString('en')} more.`); }
    } else note(b, 'A planned withdrawal: no pursuit.');
  }
  for (const s of ['att', 'def']) {
    war.losses[s] += b.lost[s].men + Math.round(b.lost[s].dead * 0.5);
    for (const a of arm[s]) {
      a.morale = b.morale[s];
      a.exp = r1(clamp(a.exp + (winner === s ? 8 : 4), 0, 100));
    }
  }
  // ASP-6: every army on the field adds the battle to its record
  for (const s of ['att', 'def']) noteBattle(state, arm[s], s, stalemate || !winner ? null : winner === s, p, war, arm[other(s)]);
  const result = stalemate ? 'stalemate' : winner ? `${winner === 'att' ? war.att : war.def}` : 'mutual';
  const rec = {
    day: state.day, prov: b.prov, days: b.day, mover: b.mover, winner, stalemate, why,
    start: b.start, lost: b.lost, raised: b.raised,
    notes: b.notes.length <= 16 ? b.notes.slice() : [...b.notes.slice(0, 10), ...b.notes.slice(-6)],
    cmd: {}, line: b.sec ? { att: lineText(b, 'att'), def: lineText(b, 'def') } : null,
  };
  // commanders learn from the field
  for (const s of ['att', 'def']) for (const a of arm[s]) {
    const c = commanderOf(state, a);
    if (!c) continue;
    rec.cmd[s] ||= c.name;
    grantXp(c, winner === s ? COMMAND.battleXp.win : COMMAND.battleXp.other, `battle:${b.id}:${c.id}`);
    // a beaten commander may fall wounded in the rout and leave the command
    const shot = marksCut(arm[other(s)]) * MARKS.wound; // GUN-01: the enemy's marksmen hunt officers, win or lose
    if (((winner && winner !== s) || shot > 0) && rand(state, 'battle:' + b.id) < ((winner && winner !== s ? COMMAND.woundRisk : 0) + shot) * woundShare(state.civs[a.civ])) {
      c.health = 'injured'; c.healDays = 90;
      a.commander = null; c.status = 'home';
      log(state, c.civ, shot > 0 && !(winner && winner !== s) ? `${c.name} was shot by a marksman at ${p.name} and carried from the field.` : `${c.name} was wounded in the rout at ${p.name} and carried from the field.`, true);
    }
  }
  war.battles.push(rec);
  if (war.battles.length > 40) war.battles.shift();
  // a battle fought is practice of arms (EKP: the Martial tradition needs it)
  for (const id of new Set([...arm.att, ...arm.def].map(a => a.civ))) { const c = state.civs[id]; if (c) { c.stats ||= {}; c.stats.battles = (c.stats.battles || 0) + 1; } }
  // the survivors carry home what the battle taught (v1.8 adaptation)
  battleLessons(state, b, arm);
  // retreats
  const losers = stalemate ? [b.mover] : winner ? [other(winner)] : ['att', 'def'];
  for (const L of losers) for (const a of arm[L]) if (state.armies.includes(a)) retreat(state, a);
  dropEmpty(state);
  const name = (side) => b.start[side].civs.map(c => state.civs[c].short).join(', ');
  const text = winner
    ? `Battle of ${p.name}: ${name(winner)} won after ${b.day} day${b.day === 1 ? '' : 's'} (${why}). Losses ${b.lost.att.men + b.lost.att.dead} attackers, ${b.lost.def.men + b.lost.def.dead} defenders.`
    : `Battle of ${p.name} ended without a victor: ${why}. Losses ${b.lost.att.men + b.lost.att.dead} and ${b.lost.def.men + b.lost.def.dead}.`;
  for (const id of [...war.att, ...war.def]) log(state, id, text, id === war.att[0]);
  void result;
}

export function dropEmpty(state) {
  for (let i = state.armies.length - 1; i >= 0; i--) {
    const a = state.armies[i];
    if (a.men + a.dead > 0) continue;
    if (a.guns) log(state, a.civ, `The guns of the ${a.name} were lost with it.`);
    retire(state, a, 'destroyed');
    state.armies.splice(i, 1);
  }
  syncCommanders(state);
}

// ---- an ordered retreat: the player (or a court) pulls its armies off the field at once.
export function whyNotRetreat(state, civ, b) {
  if (!b || !state.battles.includes(b)) return 'There is no battle there';
  const war = state.wars.find(w => w.id === b.war);
  if (!war || ![...war.att, ...war.def].includes(civ.id)) return 'Your realm is not in this battle';
  if (!state.armies.some(a => a.civ === civ.id && a.prov === b.prov && b.armies.includes(a.id))) return 'None of your armies is on this field';
  return null;
}
export function soundRetreat(state, civ, b) {
  const war = state.wars.find(w => w.id === b.war);
  const X = war.att.includes(civ.id) ? 'att' : 'def', Y = other(X);
  const p = state.provinces[b.prov];
  const mine = sideArmies(state, b, X).filter(a => a.civ === civ.id && b.armies.includes(a.id));
  const foe = sideArmies(state, b, Y);
  const R = WAR.retreatOrder;
  const men = mine.reduce((t, a) => t + a.men, 0);
  const calm = mine.every(a => a.plan === 'withdraw');
  const chase = foe.length ? mixProfile(state, foe).pursuit : 0;
  const n = Math.min(men, Math.floor(men * WAR.pursuit * chase * (calm ? R.inWithdrawal : R.pursuit)));
  if (n > 0) { applyLosses(state, mine, 'men', n); b.lost[X].men += n; }
  const who = civ.short;
  note(b, `${who} sounded the retreat${calm ? ' from a fighting withdrawal' : ''}: ${n > 0 ? `the rear guard lost ${n.toLocaleString('en')} covering it` : 'the army slipped away unpursued'}.`);
  b.morale[X] = Math.max(0, b.morale[X] - R.morale);
  for (const a of mine) a.morale = Math.max(0, Math.min(a.morale ?? b.morale[X], b.morale[X]));
  const stay = sideArmies(state, b, X).filter(a => a.civ !== civ.id);
  if (!stay.length) {
    b.retreated = X;
    endBattle(state, b, war, Y, `${who} sounded the retreat`);
    return { ended: true, lost: n };
  }
  // allies fight on: only this realm's armies leave the field
  for (const a of mine) {
    b.armies = b.armies.filter(id => id !== a.id);
    if (state.armies.includes(a)) retreat(state, a);
  }
  dropEmpty(state);
  log(state, civ.id, `Your armies left the field at ${p.name}; your allies fight on.`, true);
  return { ended: false, lost: n };
}

function hostileHere(state, civId, pid) { return armiesIn(state, pid).some(x => atWar(state, x.civ, civId)); }
// where a beaten or retreating army can go (best first); empty means it is trapped and would surrender
export function escapeRoutes(state, a) {
  const civ = state.civs[a.civ];
  const home = state.provinces[civ.capital];
  return state.provinces[a.prov].neighbors.map(n => state.provinces[n])
    .filter(q => canEnter(state, civ, q) && !hostileHere(state, a.civ, q.id))
    .map(q => {
      const ctl = controller(q);
      const friendly = ctl === civ.id || (ctl !== null && !atWar(state, ctl, civ.id) && (hasTreaty(state, 'alliance', ctl, civ.id) || hasTreaty(state, 'access', ctl, civ.id)));
      const d = armyPath(state, civ, q.id, home.id, true);
      return { q, friendly, d: d ? d.length : 99 };
    })
    .sort((x, y) => (y.friendly - x.friendly) || (x.d - y.d) || (x.q.id - y.q.id));
}
export function retreat(state, a) {
  const civ = state.civs[a.civ];
  const opts = escapeRoutes(state, a);
  if (opts.length) {
    a.prov = opts[0].q.id; a.path = []; a.rest = 10; a.arrived = state.day;
    return true;
  }
  // Trapped: the living surrender (half are lost, half find their way home); the raised are destroyed.
  const lostMen = Math.ceil(a.men / 2);
  killFrom(state, a, 'men', lostMen);
  civ.troops += a.men; civ.troopsAway -= a.men; a.men = 0;
  killFrom(state, a, 'dead', a.dead);
  log(state, civ.id, `The ${a.name} was trapped at ${state.provinces[a.prov].name} and surrendered.`, true);
  state.armies.splice(state.armies.indexOf(a), 1);
  return false;
}

// ------------------------------------------------------------------ sieges and occupation
export function garrison(state, p) {
  const owner = state.civs[p.owner];
  let g = WAR.garrisonPerTier * p.settlement.tier;
  if (p.id === owner.capital && p.occupier == null) g += owner.troops * menQuality(owner, baseExp(owner));
  return Math.round(g * pct(owner, 'defence') * (walled(p) && p.occupier == null ? 1.5 : 1));
}

function sieges(state) {
  const byProv = new Map();
  for (const a of state.armies) {
    if (a.rest > 0 || a.path.length || inBattle(state, a)) continue;
    if (!byProv.has(a.prov)) byProv.set(a.prov, []);
    byProv.get(a.prov).push(a);
  }
  for (const p of state.provinces) {
    const here = byProv.get(p.id);
    if (!here) { if (p.siege) p.siege = null; continue; }
    if (battleAt(state, p.id) || p.owner === null) { p.siege = null; continue; }
    const ctl = controller(p);
    // Liberation: the owner's side returns to land an enemy occupies.
    if (p.occupier != null) {
      const w = warBetween(state, p.owner, p.occupier);
      const libs = w ? here.filter(a => sideOf(w, a.civ) === sideOf(w, p.owner)) : here.filter(a => a.civ === p.owner);
      const enemies = w ? here.some(a => sideOf(w, a.civ) === sideOf(w, p.occupier)) : false;
      if (libs.length && !enemies) {
        p.siege = p.siege && p.siege.civ === libs[0].civ ? p.siege : { civ: libs[0].civ, progress: 0, need: p.settlement ? WAR.liberateDays : WAR.frontierDays };
        if (++p.siege.progress >= p.siege.need) {
          const occ = state.civs[p.occupier];
          p.occupier = null; p.siege = null;
          log(state, p.owner, `${p.name} is free of ${occ.short}'s occupation.`, true);
          if (libs[0].civ !== p.owner) log(state, libs[0].civ, `${state.civs[libs[0].civ].short} freed ${p.name} for ${state.civs[p.owner].short}.`);
        }
        continue;
      }
    }
    const att = here.filter(a => atWar(state, a.civ, ctl) && a.plan !== 'withdraw');
    const wc = att.length ? warBetween(state, att[0].civ, ctl) : null;
    if (!att.length || here.some(a => a.civ === ctl || (wc && sideOf(wc, a.civ) === sideOf(wc, ctl)))) { p.siege = null; continue; }
    const lead = att.slice().sort((x, y) => (y.men + y.dead) - (x.men + x.dead) || x.id - y.id)[0];
    if (!p.siege || p.siege.civ !== lead.civ) p.siege = { civ: lead.civ, progress: 0, need: p.settlement ? Math.round(WAR.siegeDays[p.settlement.tier] * (walled(p) && p.occupier == null ? 1.3 : 1)) : WAR.frontierDays };
    if (!p.settlement) p.siege.progress += 1;
    else {
      const pw = att.reduce((s, a) => s + armyPower(state, a), 0);
      const ratio = pw / Math.max(1, garrison(state, p));
      const guns = att.reduce((s, a) => s + (gunsWork(a) ? a.guns : 0), 0);
      const plan = WAR.plans[lead.plan];
      const craft = Math.min(3, mixProfile(state, att).siege) * renownSiege(att); // engineers and engines, and siege veterans
      p.siege.progress = r2(p.siege.progress + Math.min(3, ratio) * (1 + Math.min(1, WAR.gunSiege * guns)) * craft * plan.siege * pct(state.civs[lead.civ], 'siege'));
      if (plan.siegeLoss) for (const a of att) {
        a.sfrac = (a.sfrac || 0) + a.men * plan.siegeLoss;
        const n = Math.floor(a.sfrac); a.sfrac = r2(a.sfrac - n);
        if (n) { killFrom(state, a, 'men', n); const w = warBetween(state, a.civ, ctl); if (w) w.losses[sideOf(w, a.civ)] += n; }
      }
    }
    if (p.siege.progress >= p.siege.need) {
      const by = state.civs[lead.civ];
      const w = warBetween(state, lead.civ, ctl);
      // Taking back your own (or an ally's) land frees it; otherwise it is occupied.
      // Land taken from a third realm's occupation, from an owner you are not at war with, is freed.
      const sameSide = w && sideOf(w, lead.civ) === sideOf(w, p.owner);
      p.occupier = lead.civ === p.owner || sameSide || !atWar(state, lead.civ, p.owner) ? null : lead.civ;
      p.siege = null;
      noteSiege(state, att.filter(a => a.civ === lead.civ), p); // ASP-6
      log(state, p.owner, p.occupier == null ? `${by.short} retook ${p.name}.` : `${p.name} fell to ${by.short} and is occupied.`, true);
      if (p.owner !== by.id) log(state, by.id, `${p.name} is ours to hold — occupied, not owned, until a treaty says otherwise.`);
    }
  }
  dropEmpty(state);
}

// ------------------------------------------------------------------ monthly
function supplied(state, a) { return connected(state, a); }
export function armySupply(state, a) { return supplied(state, a); }
export function sustainedHere(state, a) {
  const p = state.provinces[a.prov];
  return stageOf(p, 'deathly') >= 1 || (p.owner === a.civ && !!p.settlement?.buildings.some(b => b.type === 'ossuary'));
}

export function monthlyWar(state) {
  for (const a of [...state.armies]) {
    const civ = state.civs[a.civ];
    const p = state.provinces[a.prov];
    const fighting = inBattle(state, a);
    // artillery: coal and shot each month, or the guns fall silent
    if (a.guns) {
      const need = { coal: WAR.gunUpkeep.coal * a.guns, equipment: WAR.gunUpkeep.equipment * a.guns };
      if (civ.stock.coal >= need.coal && civ.stock.equipment >= need.equipment) {
        post(civ, 'coal', -need.coal, 'artillery'); post(civ, 'equipment', -need.equipment, 'artillery');
        if (a.silent) log(state, civ.id, `The guns of the ${a.name} have coal again.`);
        a.silent = false;
      } else {
        if (!a.silent) log(state, civ.id, `The guns of the ${a.name} fall silent: not enough coal and shot (${need.coal} coal, ${need.equipment} equipment a month).`);
        a.silent = true;
      }
    }
    // standing pay of costly formations (horse, professionals, engines, musket shot)
    if (a.men) {
      syncMix(state, a);
      const keep = mixUpkeep(a.mix);
      for (const [k, v] of Object.entries(patternUpkeep(civ, a.mix))) keep[k] = (keep[k] || 0) + v; // ASP-6: enchanted and warded arms
      for (const [k, v] of Object.entries(keep)) {
        a.ufrac = a.ufrac || {};
        const exact = v + (a.ufrac[k] || 0), n = Math.min(Math.floor(exact), Math.floor(civ.stock[k] || 0));
        a.ufrac[k] = r2(exact - Math.floor(exact));
        if (n > 0) post(civ, k, -n, 'arms');
        // v1.8 sustainment: what a formation consumes, it cannot fight without
        const want = Math.floor(exact);
        (a.short ||= {})[k] = want > n;
      }
      // every formation paid in mana or essence (ASP-6: spellblades, elementals, wraiths, death knights, colossi too)
      for (const [k, home, fade] of [['mana', 'went home: no mana crystals to fight with', 'faded: no mana crystals to bind them'], ['essence', 'went home: no soul essence', 'crumbled: no soul essence to bind them']]) {
        if (!a.short?.[k]) continue;
        for (const kind of Object.keys(a.mix || {})) {
          if (!(a.mix[kind] > 0) || !UNITS[kind]?.upkeep?.[k]) continue;
          const living = kind === 'battle_mages' || kind === 'spellblades';
          const n = Math.max(1, Math.floor(a.mix[kind] * WAR.unsustained));
          const done = living ? sendKindHome(state, a, kind, n) : killKind(state, a, kind, n);
          if (done && (!a.shortNoted?.[k + kind] || state.day - a.shortNoted[k + kind] > 180)) { (a.shortNoted ||= {})[k + kind] = state.day; log(state, civ.id, `${done} ${UNITS[kind].label.toLowerCase()} of the ${a.name} ${living ? home : fade}.`); }
        }
      }
    }
    const sup = supplied(state, a);
    // ATR-01: logistical, environmental, movement and equipment attrition, each from a real cause
    const short = supplyOf(state, a).share > 0 && (a.stores ?? 0) < 30;
    monthlyAttrition(state, a);
    if (!fighting && !short) a.morale = Math.min(100, a.morale + 15);
    // the land itself turns on invaders of a grove realm
    if (envOf(p, 'verdant') >= WAR.verdantLand && p.owner !== null && atWar(state, p.owner, a.civ) && has(state.civs[p.owner], 'grove_rites') && !has(civ, 'grove_rites')) {
      const f = WAR.verdantAttrition * (gunsWork(a) ? 0.5 : 1);
      killFrom(state, a, 'men', Math.floor(a.men * f));
      killFrom(state, a, 'dead', Math.floor(a.dead * f));
    }
    // the raised crumble away from death-lore and deathly land
    if (a.dead) {
      const rate = sustainedHere(state, a) ? 0.005 : 0.05;
      const exact = a.dead * rate + (a.dfrac || 0);
      const n = Math.min(a.dead, Math.floor(exact));
      a.dfrac = r2(exact - n);
      if (n) { a.dead -= n; civ.stats.crumbled = (civ.stats.crumbled || 0) + n; }
    }
    // reinforcement from the reserve, in own land and in supply
    if (sup && !fighting && p.owner === civ.id && p.occupier == null && a.men < a.target && civ.troops > 0) {
      const add = Math.min(civ.troops, Math.ceil(a.target * WAR.reinforceShare * INFRA.supply[bestLink(state, p.id)]), a.target - a.men); // roads bring replacements faster
      a.exp = r1(clamp((a.men * a.exp + add * baseExp(civ)) / (a.men + add), 0, 100));
      syncMix(state, a);
      a.men += add; civ.troops -= add; civ.troopsAway += add;
      syncMix(state, a); // replacements join as line infantry
    }
  }
  dropEmpty(state);
  // objectives over elapsed time; exhaustion
  for (const w of activeWars(state)) {
    const obj = state.provinces[w.goal.prov];
    const held = obj.owner !== null && w.att.includes(controller(obj));
    if (held) w.objDays = Math.min(365, w.objDays + 30);
    else if (w.objDays > 0) w.objDays = Math.max(0, w.objDays - 30);
    else if (state.day - w.start > 365) w.objDays = Math.max(-365, w.objDays - 15);
  }
  for (const civ of state.civs) {
    const wars = warsOf(state, civ.id);
    const pop = settledProvinces(state, civ).reduce((s, p) => s + p.pop.civilians, 0);
    if (wars.length) civ.exhaustion = r1(clamp((civ.exhaustion || 0) + exhaustionGain(state, civ, pop).total, 0, 100));
    else civ.exhaustion = r1(Math.max(0, (civ.exhaustion || 0) + WAR.exhaustion.peace));
    civ.monthLosses = 0;
  }
  state.truces = state.truces.filter(t => t.until > state.day);
  monthlyConquest(state); // LATE-01
}

// ------------------------------------------------------------------ LATE-01: a realm can fall
// A computer-run realm whose every town has been held by its enemies for some months is conquered:
// its land goes to those who hold it, and it is gone from the world. (The player's realm falls as a defeat instead, ambition.js.)
export const CONQUEST = { months: 4, player: 12 };
export function monthlyConquest(state) {
  for (const civ of state.civs) {
    if (civ.fallen || (!civ.ai && civ.id !== state.playerCiv)) { if (civ.overrun) civ.overrun = 0; continue; }
    const towns = settledProvinces(state, civ);
    const held = towns.length > 0 && towns.every(p => p.occupier != null && atWar(state, p.occupier, civ.id));
    civ.overrun = held ? (civ.overrun || 0) + 1 : 0;
    if (civ.overrun >= (civ.ai ? CONQUEST.months : CONQUEST.player)) conquer(state, civ); // LATE-02: a player's realm held for a year is conquered too
  }
}
export function conquer(state, civ) {
  const cap = state.provinces[civ.capital];
  const victor = cap.owner === civ.id && cap.occupier != null ? cap.occupier : (settledProvinces(state, civ).find(p => p.occupier != null)?.occupier ?? null);
  if (victor == null) return false;
  const w = activeWars(state).find(x => leaders(x).includes(civ.id) && [...x.att, ...x.def].includes(victor));
  if (w) { makePeace(state, w, { from: civ.id, cede: [], gold: 0, annex: true }, 'by conquest'); return true; }
  dissolve(state, civ, victor);
  return true;
}
// A fully occupied realm may be annexed outright (the conqueror's demand; it cannot refuse).
export function annexable(state, war, giverId) {
  const giver = state.civs[giverId];
  if (!giver || giver.fallen || !giver.ai) return false;
  const takers = war[other(sideOf(war, giverId))];
  const towns = settledProvinces(state, giver);
  return towns.length > 0 && towns.every(p => p.occupier != null && takers.includes(p.occupier));
}
// The land of a conquered realm goes to those who hold it; the realm is gone from the world.
export function dissolve(state, civ, victor, war = null, how = null) {
  const gains = {};
  for (const p of state.provinces.filter(q => q.owner === civ.id)) {
    const near = p.neighbors.map(n => state.provinces[n]).find(q => q.occupier != null && q.occupier !== civ.id && atWar(state, q.occupier, civ.id))?.occupier;
    const to = p.occupier != null && p.occupier !== civ.id ? p.occupier : (near ?? victor);
    transferProvince(state, p, to);
    gains[to] = (gains[to] || 0) + 1;
  }
  // the realm's soldiers, crews and settlers on the road die or scatter with it (booked as deaths)
  const ops = state.operations.filter(o => o.civ === civ.id);
  const onRoad = ops.filter(o => o.type === 'settle' || o.type === 'recruit').reduce((t, o) => t + (o.people || 0), 0);
  civ.stats.deaths += civ.troops + civ.troopsAway + onRoad;
  state.operations = state.operations.filter(o => o.civ !== civ.id);
  civ.fallen = state.day || 1; civ.overrun = 0; civ.troops = 0; civ.troopsAway = 0;
  for (const a of state.armies) if (a.civ === civ.id) { civ.stats.slain = (civ.stats.slain || 0) + a.dead; a.men = 0; a.dead = 0; a.guns = 0; }
  dropEmpty(state);
  state.fleets = (state.fleets || []).filter(f => f.civ !== civ.id);
  state.seaBattles = (state.seaBattles || []).filter(b => b.fleets.every(id => state.fleets.some(f => f.id === id)));
  state.expeditions = state.expeditions.filter(e => e.civ !== civ.id);
  state.voyages = (state.voyages || []).filter(v => v.civ !== civ.id);
  state.treaties = state.treaties.filter(t => t.a !== civ.id && t.b !== civ.id);
  const by = Object.keys(gains).map(Number).map(id => state.civs[id].short);
  for (const w of activeWars(state)) {
    if (w === war || (!w.att.includes(civ.id) && !w.def.includes(civ.id))) continue;
    const side = sideOf(w, civ.id);
    if (w[side][0] === civ.id) { makePeace(state, w, { from: null }, 'with the fall of ' + civ.short); w.loser = civ.id; }
    else w[side] = w[side].filter(id => id !== civ.id);
  }
  const text = how || `${civ.short} has fallen. Its last towns were held by its enemies; ${by.length > 1 ? `its land is divided between ${by.join(' and ')}` : `its land passes to ${by[0] || state.civs[victor].short}`}, and the realm is no more.`;
  for (const o of state.civs) if (!o.fallen || o === civ) log(state, o.id, text, o.id === victor);
  if (civ.id !== state.playerCiv) notify(state, state.playerCiv, { kind: 'fall', civ: civ.id, by: Object.keys(gains).map(Number), integrated: !!how, text }); // LATE-02
  return by;
}

// GUN-01: marksmen in the enemy's line cut a commander's tactics and grip (cut 0..0.5)
export function marked(e, cut) {
  if (!(cut > 0)) return e;
  return { ...e, marked: cut, dmg: 1 + (e.dmg - 1) * (1 - cut), coh: e.coh * (1 - cut), reads: e.reads && cut < 0.3 };
}

// ------------------------------------------------------------------ war exhaustion (EU4-like, 0–100)
// What a month at war adds: the war itself, the dead per thousand people, towns under occupation.
export function exhaustionGain(state, civ, pop = null) {
  const E = WAR.exhaustion;
  pop ??= settledProvinces(state, civ).reduce((s, p) => s + p.pop.civilians, 0);
  const occ = settledProvinces(state, civ).filter(p => p.occupier != null);
  const losses = r1(Math.min(E.lossCap, (civ.monthLosses || 0) / Math.max(1, pop / 1000) * E.perLoss));
  const towns = occ.length * E.perTown + (occ.some(p => p.id === civ.capital) ? E.capital : 0);
  return { total: r1(E.base + losses + towns), base: E.base, losses, towns };
}
export const EXHAUSTION_STAGES = [
  { at: 0, key: 'eager', name: 'Eager', text: 'Ready to fight on.' },
  { at: 20, key: 'weary', name: 'Weary', text: 'Tired, but not yet ready to give much.' },
  { at: 40, key: 'tired', name: 'Tired of war', text: 'Wants peace: concedes more than the war score alone.' },
  { at: 60, key: 'exhausted', name: 'Exhausted', text: 'Can be made to cede unoccupied border land.' },
  { at: 80, key: 'broken', name: 'Broken', text: 'Will give almost anything for peace.' },
];
export function exhaustionStage(x) {
  let st = EXHAUSTION_STAGES[0];
  for (const s of EXHAUSTION_STAGES) if ((x || 0) >= s.at) st = s;
  return st;
}

// ------------------------------------------------------------------ war score
function weight(state, p) {
  if (!p.settlement) return 0.25;
  return p.settlement.tier + (state.civs[p.owner].capital === p.id ? 2 : 0);
}
function occShare(state, war, side) {
  const victims = war[other(side)];
  let tot = 0, occ = 0;
  for (const p of state.provinces) {
    if (!victims.includes(p.owner) || p.id === war.goal.prov) continue;
    const w = weight(state, p);
    tot += w;
    if (p.occupier != null && war[side].includes(p.occupier)) occ += w;
  }
  return tot ? occ / tot : 0;
}
// Signed, attacker's perspective, capped ±100.
export function warScore(state, war) {
  const C = WAR.score;
  const objective = Math.round(C.objective * clamp(war.objDays / 365, -1, 1));
  const occupation = Math.round(C.occupation * (occShare(state, war, 'att') - occShare(state, war, 'def')));
  const battles = Math.round(C.battles * clamp((war.losses.def - war.losses.att) / Math.max(1, war.base), -1, 1));
  const blockade = Math.round(C.blockade * (blockadeShare(state, war, 'att') - blockadeShare(state, war, 'def')));
  return { total: clamp(objective + occupation + battles + blockade, -100, 100), objective, occupation, battles, blockade };
}
export function scoreFor(state, war, civId) {
  const s = warScore(state, war).total;
  return sideOf(war, civId) === 'att' ? s : -s;
}

// ------------------------------------------------------------------ peace
export function provinceCost(state, p, war = null) {
  const c = !p.settlement ? WAR.cost.frontier : WAR.cost.base + WAR.cost.perTier * p.settlement.tier;
  const f = war ? provinceFactor(war, p, p.owner === war.def[0]) : 1; // WAR-AIM: the aim's land is cheaper, overreach dearer
  return Math.ceil(c * f * (war && unheld(war, p) ? WAR.exhaustion.unheld : 1));
}
// Land the taking side neither occupies nor fights for (asked of an exhausted realm) costs more.
function unheld(war, p) {
  const taker = war.att.includes(p.owner) ? war.def : war.att;
  return p.id !== war.goal.prov && !(p.occupier != null && taker.includes(p.occupier));
}
export function demandCost(state, terms, war = null) {
  let c = 0;
  for (const pid of terms.cede || []) c += provinceCost(state, state.provinces[pid], war);
  if (terms.gold) c += Math.min(WAR.cost.goldCap, Math.ceil(terms.gold / WAR.cost.goldPer));
  if (terms.vassal && terms.from != null) c += Math.round(vassalCost(state, state.civs[terms.from]) * (war && terms.from === war.def[0] ? vassalFactor(war) : 1)); // ASP-7
  if (terms.aim && war) c += aimCost(war); // WAR-AIM: the imposed accord
  return c;
}
// ASP-7: a beaten realm may be made a vassal kingdom: priced at the half of its settled land
export function vassalCost(state, civ) {
  return Math.max(20, Math.round(settledProvinces(state, civ).reduce((s, p) => s + provinceCost(state, p), 0) * 0.5));
}
export const leaders = (war) => [war.att[0], war.def[0]];
export function opponentLeader(war, civId) { return sideOf(war, civId) === 'att' ? war.def[0] : war.att[0]; }

// How much a side's leader may demand: its war score, plus the enemy's war exhaustion past "Tired of war".
// A broken enemy can be asked for a great deal even when the score is modest (EU4's war score + exhaustion).
export function demandAllowance(state, war, takerId) {
  const foe = state.civs[opponentLeader(war, takerId)];
  const score = Math.round(scoreFor(state, war, takerId));
  const exh = foe.exhaustion || 0;
  const tired = Math.round(clamp((exh - WAR.exhaustion.tiredFrom) / 2, 0, 30));
  return { total: Math.max(0, score + tired), score, tired, exhaustion: exh, stage: exhaustionStage(exh), border: exh >= WAR.exhaustion.borderAt };
}

// What the receiving side may legally take: land it holds, the objective when the allowance covers it,
// and, from an exhausted realm, unoccupied land on the border of the taker's side.
export function cedable(state, war, giver) {
  const taker = other(sideOf(war, giver));
  const givers = state.civs[giver];
  const al = demandAllowance(state, war, war[taker][0]);
  const ours = (q) => q.owner != null && (war[taker].includes(q.occupier ?? q.owner));
  return state.provinces.filter(p => p.owner === giver && p.id !== givers.capital &&
    ((p.occupier != null && war[taker].includes(p.occupier)) || (p.id === war.goal.prov && taker === 'att' && al.total >= provinceCost(state, p, war)) ||
     (al.border && p.occupier == null && p.neighbors.some(n => ours(state.provinces[n])))));
}

// The most land (best first) the giver would yield right now within the allowance, or null.
export function bestDemand(state, war, takerId) {
  const giver = opponentLeader(war, takerId);
  const al = demandAllowance(state, war, takerId);
  if (annexable(state, war, giver) && warAim(war) !== 'subjugate') { const t = { from: giver, cede: [], gold: 0, annex: true }; return { terms: t, cost: 0, allowance: al.total }; } // LATE-01: a realm with nothing left is conquered
  // WAR-AIM: an attacker whose aim is an accord, or fealty, asks for that first
  if (takerId === war.att[0] && giver === war.def[0] && (aimCost(war) || warAim(war) === 'subjugate')) {
    const t = warAim(war) === 'subjugate' ? { from: giver, cede: [], gold: 0, vassal: true } : { from: giver, cede: [], gold: 0, aim: true };
    if (demandCost(state, t, war) <= al.total && !whyNotPeace(state, state.civs[takerId], war, t) && peaceUtility(state, war, takerId, giver, t).accept) return { terms: t, cost: demandCost(state, t, war), allowance: al.total };
  }
  const pool = cedable(state, war, giver)
    .map(p => ({ p, v: (p.id === war.goal.prov ? 100 : 0) + (p.settlement ? 10 * p.settlement.tier : 1) + (unheld(war, p) ? 0 : 5) }))
    .sort((x, y) => y.v - x.v || x.p.id - y.p.id).map(x => x.p.id);
  const cede = [];
  for (const pid of pool) {
    const t = { from: giver, cede: [...cede, pid], gold: 0 };
    if (demandCost(state, t, war) <= al.total && !whyNotPeace(state, state.civs[takerId], war, t)) cede.push(pid);
  }
  // ASP-7: a small realm that would lose little land is asked for fealty instead
  if (cede.length <= 1 && settledProvinces(state, state.civs[giver]).length <= 3) {
    const t = { from: giver, cede: [], gold: 0, vassal: true };
    if (demandCost(state, t, war) <= al.total && !whyNotPeace(state, state.civs[takerId], war, t) && peaceUtility(state, war, takerId, giver, t).accept) return { terms: t, cost: demandCost(state, t, war), allowance: al.total };
  }
  for (let n = cede.length; n >= 1; n--) {
    const t = { from: giver, cede: cede.slice(0, n), gold: 0 };
    if (peaceUtility(state, war, takerId, giver, t).accept) return { terms: t, cost: demandCost(state, t, war), allowance: al.total };
  }
  return null;
}

export function whyNotPeace(state, civ, war, terms) {
  if (!war || war.ended) return 'No such war';
  if (!leaders(war).includes(civ.id)) return 'Only the leaders of each side negotiate';
  const rec = opponentLeader(war, civ.id);
  const from = terms.from ?? null;
  const cede = terms.cede || [], gold = terms.gold | 0;
  if (from === null) { if (cede.length || gold) return 'White peace has no terms'; return null; }
  if (from !== civ.id && from !== rec) return 'Terms must come from one of the two leaders';
  if (terms.annex) { // LATE-01
    if (from !== rec) return 'Only the conqueror can demand annexation';
    if (!annexable(state, war, from)) return `${state.civs[from].short} still holds a town of its own${state.civs[from].ai ? '' : ' (and a player\'s realm is never annexed)'}`;
    return null;
  }
  if (!cede.length && !gold && !terms.vassal && !terms.aim) return 'Name a province or reparations, or propose white peace';
  if (terms.aim) { const w = whyNotAimTerm(war, terms); if (w) return w; }
  if (terms.vassal) {
    const taker = state.civs[from === civ.id ? rec : civ.id];
    if (overlordUnion(state, from)) return `${state.civs[from].short} already answers to another court`;
    if (overlordUnion(state, taker.id)) return `${taker.short} answers to another court and cannot take vassals`;
  }
  const giver = state.civs[from];
  if (gold < 0 || gold > giver.stock.gold) return `${giver.short} cannot pay ${gold} gold`;
  const ok = cedable(state, war, from).map(p => p.id);
  for (const pid of cede) {
    const p = state.provinces[pid];
    if (!p || p.owner !== from) return 'Only the giver\'s own provinces can be ceded';
    if (p.id === giver.capital) return 'A capital cannot be ceded';
    if (!ok.includes(pid) && from !== civ.id) return `${p.name} is not held by your side`;
  }
  if (new Set(cede).size !== cede.length) return 'A province is listed twice';
  if (settledProvinces(state, giver).filter(p => !cede.includes(p.id)).length < 1) return `${giver.short} must keep a settlement`;
  if (from === rec) {
    const al = demandAllowance(state, war, civ.id);
    const cost = demandCost(state, terms, war);
    if (cost > al.total) return `You may demand ${al.total} (war score ${Math.max(0, al.score)}${al.tired ? ` + ${al.tired} for their exhaustion` : ''}); these cost ${cost}`;
  }
  return null;
}

// Acceptance utility for the recipient (ch. 19 prototype formula). Factors are shown.
export function peaceUtility(state, war, proposer, recipient, terms) {
  const R = state.civs[recipient];
  const factors = [];
  let u = 0;
  const add = (label, v) => { v = Math.round(v); if (v) { factors.push([label, v]); u += v; } };
  if (terms.annex && terms.from === recipient) { add('Nothing left to defend: every town is held', 100); return { u, accept: true, factors }; } // LATE-01
  const sR = scoreFor(state, war, recipient);
  add('War score (from their side, reversed)', -sR);
  add(`War exhaustion (${exhaustionStage(R.exhaustion).name.toLowerCase()})`, clamp((R.exhaustion || 0) / 2, 0, 40));
  const mySide = sideOf(war, recipient), theirSide = other(mySide);
  const pR = sidePower(state, war, mySide), pP = sidePower(state, war, theirSide);
  if (pR < pP) add('Weaker in the field', 20 * (1 - pR / Math.max(1, pP)));
  const obj = state.provinces[war.goal.prov];
  if (mySide === 'def' && obj.occupier != null && war.att.includes(obj.occupier)) add('The objective is lost', 10);
  if (mySide === 'att' && state.day - war.start > 365 && !war.att.includes(controller(obj))) add('The objective is out of reach', 5);
  const cost = demandCost(state, terms, war);
  if (terms.from === recipient) add('Cost of the demands', -cost);
  else if (terms.from === proposer && cost) add('Concessions offered', cost);
  else if (terms.from == null) add('Cost of continuing the war', Math.min(15, (state.day - war.start) / 60));
  let relief = 0;
  if (state.provinces.some(p => p.siege && war[mySide].includes(p.siege.civ) && war[theirSide].includes(p.owner))) relief += 10;
  if (pR > pP) relief += 10 * Math.min(1, pR / Math.max(1, pP) - 1);
  if (relief) add('Expects better (own sieges, stronger armies)', -Math.min(20, relief));
  if (terms.from === recipient) {
    let loss = 0;
    for (const pid of terms.cede || []) {
      const p = state.provinces[pid];
      if (p.envActor || p.deposits.coal || p.settlement?.buildings.some(b => b.type === 'ossuary' || b.type === 'grove' || b.type === 'factory')) loss += 10;
    }
    if (settledProvinces(state, R).length - (terms.cede || []).filter(pid => state.provinces[pid].settlement).length < 3) loss += 20;
    if (loss) add('Strategic loss (survival interest)', -Math.min(20, loss));
  }
  return { u, accept: u >= 0, factors };
}

export function transferProvince(state, p, toId) {
  const from = state.civs[p.owner], to = state.civs[toId];
  if (p.pop) {
    from.stats.popOut = (from.stats.popOut || 0) + p.pop.civilians;
    to.stats.popIn = (to.stats.popIn || 0) + p.pop.civilians;
    from.stats.undeadOut = (from.stats.undeadOut || 0) + (p.pop.undead || 0);
    to.stats.undeadIn = (to.stats.undeadIn || 0) + (p.pop.undead || 0);
  }
  transferGranary(state, p, from, to); // NOD-01: the town's stores go with it
  if (!(from.lost ||= []).includes(p.id)) from.lost.push(p.id);
  if (to.lost) to.lost = to.lost.filter(x => x !== p.id);
  p.owner = toId; p.occupier = null; p.siege = null;
  if (to.bound?.fate === 'pawn') to.bound.feast = (to.bound.feast || 0) + (p.settlement ? 2 : 1); // MPA-01: a conquest feeds the art that rules the conqueror
  delete p.restore;
  to.knowledge[p.id] = 2;
  for (const n of p.neighbors) to.knowledge[n] = Math.max(to.knowledge[n], 1);
  captureArchives(state, to, from, p); // DIF-01: a town's archives
}

export function makePeace(state, war, terms, how) {
  const giver = terms.from != null ? state.civs[terms.from] : null;
  const taker = giver ? state.civs[opponentLeader(war, giver.id)] : null;
  const names = [];
  if (terms.annex) { // LATE-01: the realm is conquered
    war.ended = state.day; war.loser = giver.id; noteWarEnd(state, war);
    const by = dissolve(state, giver, taker.id, war);
    war.result = `${giver.short} was conquered by ${by.join(' and ')}`; war.conquest = true; war.final = warScore(state, war);
    for (const p of state.provinces) if (p.occupier != null && ((war.att.includes(p.occupier) && war.def.includes(p.owner)) || (war.def.includes(p.occupier) && war.att.includes(p.owner)))) p.occupier = null;
    for (const a of war.att) for (const d of war.def) if (a !== giver.id && d !== giver.id) state.truces.push({ a, b: d, until: state.day + WAR.truceDays });
    state.battles = state.battles.filter(b => b.war !== war.id);
    for (const id of [...war.att, ...war.def]) if (id !== giver.id) log(state, id, `Peace by conquest: ${war.result}.`, id === war.att[0]);
    return;
  }
  for (const pid of terms.cede || []) { transferProvince(state, state.provinces[pid], taker.id); names.push(state.provinces[pid].name); }
  if (giver && terms.gold) { post(giver, 'gold', -terms.gold, 'reparations'); post(taker, 'gold', terms.gold, 'reparations'); }
  if (giver && terms.vassal) names.push('fealty'); // ASP-7
  war.ended = state.day;
  noteWarEnd(state, war); // ASP-6: veterans of the war
  war.loser = giver ? giver.id : null; // LEG-01: each side's chronicle reads victory or defeat
  const land = names.filter(x => x !== 'fealty');
  war.result = giver ? `${giver.short} ${land.length ? `ceded ${land.join(', ')}` : ''}${land.length && terms.gold ? ' and ' : ''}${terms.gold ? `paid ${terms.gold} gold` : ''}${terms.vassal ? `${land.length || terms.gold ? ' and ' : ''}swore fealty` : ''}${terms.aim ? `${land.length || terms.gold || terms.vassal ? ' and ' : ''}accepted ${AIMS[warAim(war)].label.toLowerCase()}` : ''} to ${taker.short}` : 'White peace';
  war.final = warScore(state, war);
  for (const a of war.att) for (const d of war.def) state.truces.push({ a, b: d, until: state.day + WAR.truceDays });
  // occupation is released; sieges and battles between the sides end
  for (const p of state.provinces) {
    if (p.occupier != null && ((war.att.includes(p.occupier) && war.def.includes(p.owner)) || (war.def.includes(p.occupier) && war.att.includes(p.owner)))) p.occupier = null;
    if (p.siege && !atWar(state, p.siege.civ, controller(p) ?? -1)) p.siege = null;
  }
  state.battles = state.battles.filter(b => b.war !== war.id);
  // armies standing where they may no longer be march home
  for (const a of state.armies) {
    const civ = state.civs[a.civ];
    if (canEnter(state, civ, state.provinces[a.prov]) && state.provinces[a.prov].owner !== null && !atWar(state, a.civ, state.provinces[a.prov].owner)) {
      if (state.provinces[a.prov].owner === a.civ || hasTreaty(state, 'access', a.civ, state.provinces[a.prov].owner) || hasTreaty(state, 'alliance', a.civ, state.provinces[a.prov].owner)) continue;
    } else if (state.provinces[a.prov].owner === null) continue;
    const path = armyPath(state, civ, a.prov, civ.capital, true);
    if (path && path.length > 1) { a.path = path.slice(1); a.daysLeft = stepDays(state, a, a.path[0]); a.homeward = true; }
  }
  if (giver && terms.vassal) { // ASP-7: after the truces, so the union stands; a claimant takes the crown itself
    if (claimOn(state, taker, giver.id)) personalUnion(state, taker, giver, UNION.loyaltyWar + 10);
    else makeUnion(state, 'vassal', [taker.id, giver.id], taker.id, UNION.loyaltyWar);
  }
  if (terms.from !== undefined) settleAim(state, war, terms); // WAR-AIM: the imposed accord, and the verdict on the war (not for a peace forced by the end of the world)
  const text = `Peace ${how}: ${war.result}. A truce holds for ${Math.round(WAR.truceDays / 365)} years.`;
  for (const id of [...war.att, ...war.def]) log(state, id, text, id === war.att[0]);
  void DIPLO; void TIERS;
}
