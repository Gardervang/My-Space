// Sovereign AI for war, peace and diplomacy (Prototype D; ch. 28). Like the economic
// planner it proposes typed commands, checks them with the player's validators and
// executes through applyCommand. It reads only what a court could observe: armies in
// known land, published market wants, treaties, war score and exhaustion.

import { aiAim, AIMS } from './war_aims.js';
import { knownAmbitions, anchorsNeeded } from './ambition.js';
import { threatOf } from './victories.js';
import { WAR, DIPLO, MARKET } from './data.js';
import { applyCommand, settledProvinces, has } from './sim.js';
import { rand } from './rng.js';
import { aiComposition, aiAffordable } from './units.js';
import {
  warsOf, atWar, sideOf, other, bordering, hasTreaty, truceUntil, armiesOf, armyPower, realmPower, inBattle,
  canField, availableDead, gunCost, warObjectives, whyNotDeclare, scoreFor, cedable, demandCost, opponentLeader,
  armyPath, controller, peaceUtility, pathDays, whyNotPeace, warBetween, demandAllowance, annexable,
} from './war.js';
import { fleetsOf, fleetPower, fleetReady, inSeaBattle, homeSeas, portsOn, fleetPath, fleetsIn, blockaded, shipCost, whyNotBuildFleet } from './navy.js';
import { warLean, perceived, diploLean } from './mind.js'; // LIS-01
import { whyNotRefit, refitCost } from './industry.js'; // IND-01
import { opinionOf, fearOf, marketBoard, tradeRoute, treatiesOf, diploCapacity, diploUsed, treatyUtility } from './diplo.js';

function act(state, civ, cmd, reason) {
  const r = applyCommand(state, { civ: civ.id, ...cmd });
  if (r.ok) {
    civ.aiLog.push({ day: state.day, text: reason });
    if (civ.aiLog.length > 30) civ.aiLog.shift();
  }
  return r;
}

const allies = (state, civ) => state.treaties.filter(t => t.kind === 'alliance' && (t.a === civ.id || t.b === civ.id)).map(t => (t.a === civ.id ? t.b : t.a));
function coalitionPower(state, civ) {
  return realmPower(state, civ) + allies(state, civ).reduce((s, id) => s + realmPower(state, state.civs[id]) * 0.8, 0);
}
function hasTemple(state, civ) { return settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'temple')); }

// ------------------------------------------------------------------ armies
function keepArmy(state, civ) {
  const wars = warsOf(state, civ.id);
  const rivals = state.civs.some(o => o !== civ && bordering(state, civ.id, o.id));
  if (!rivals && !wars.length) return;
  const f = canField(state, civ);
  // the raised work in peacetime and are levied only for war
  const dead = f.dead && wars.length ? Math.floor(availableDead(state, civ) * 0.5) : 0;
  const main = armiesOf(state, civ.id)[0];
  // after a war the raised go back to work
  if (main && !wars.length && main.dead > 0 && main.prov === civ.capital && !inBattle(state, main)) {
    act(state, civ, { type: 'disbandArmy', army: main.id }, `Stand down the ${main.name}: the raised return to their work.`);
    return;
  }
  const haveGuns = main ? main.guns : 0;
  let guns = 0;
  if (f.guns && civ.stock.coal >= 40 && haveGuns < 3) {
    const c = gunCost(1);
    guns = Math.max(0, Math.min(3 - haveGuns, Math.floor((civ.stock.equipment - 80) / c.equipment), Math.floor(civ.stock.iron / c.iron)));
  }
  // in peace, soldiers are kept at home to clear a camp or pack raiding our towns
  const menace = wars.length ? 0 : state.provinces.filter(p => p.threat && p.threat.kind !== 'haunting' && civ.knowledge[p.id] >= 2 &&
    [p.id, ...p.neighbors].some(id => state.provinces[id].owner === civ.id && state.provinces[id].settlement)).reduce((m, p) => Math.max(m, p.threat.strength), 0);
  const hungry = civ.bound?.fate === 'pawn' && (civ.bound.hunger || 0) >= 40; // MPA-01: a hungry art wants an army to feed it
  const keep = wars.length ? 150 : hungry ? 100 : Math.max(250, menace ? Math.round(menace * 2.8) + 150 : 0);
  if (main && menace && civ.troops < keep && main.prov === civ.capital && !inBattle(state, main) && !main.dead) {
    act(state, civ, { type: 'disbandArmy', army: main.id }, `Stand down the ${main.name}: the soldiers are needed against the raiders at home.`);
    return;
  }
  const broke = !wars.length && !hungry && (civ.arrears || 0) > 0; // in peace, an unpaid army is not made larger (unless the art demands war)
  const men = broke ? 0 : Math.max(0, civ.troops - keep);
  const units = men > 0 ? aiAffordable(civ, aiComposition(state, civ, men, wars.length > 0), guns ? gunCost(guns) : {}) : undefined;
  if (!main) {
    if (men + dead >= (hungry ? 150 : 300)) act(state, civ, { type: 'muster', men, dead, guns, units }, `Muster a field army: ${men} soldiers${dead ? `, ${dead} raised dead` : ''}${guns ? `, ${guns} batteries` : ''}.`);
    return;
  }
  if (main.prov === civ.capital && !inBattle(state, main) && (men >= 200 || dead >= 200 || guns > 0))
    act(state, civ, { type: 'muster', army: main.id, men, dead, guns, units }, `Strengthen the ${main.name}.`);
}

function visibleEnemyArmies(state, civ) {
  return state.armies.filter(a => atWar(state, a.civ, civ.id) && civ.knowledge[a.prov] >= 1 && !(a.veil > state.day)); // ASP-2: veiled armies are not seen
}

function orderArmies(state, civ) {
  const wars = warsOf(state, civ.id);
  for (const a of armiesOf(state, civ.id)) {
    if (inBattle(state, a) || a.rest > 0 || a.homeward) continue;
    const go = (to, why) => {
      const dest = a.path.length ? a.path[a.path.length - 1] : a.prov;
      if (dest === to) return;
      act(state, civ, { type: 'march', army: a.id, to }, why);
    };
    const plan = (p, why) => { if (a.plan !== p) act(state, civ, { type: 'plan', army: a.id, plan: p }, why); };
    if (!wars.length) {
      plan('hold', 'Peace: hold and defend.');
      if (a.prov !== civ.capital) go(civ.capital, `The ${a.name} returns to the capital.`);
      continue;
    }
    const mine = armyPower(state, a);
    const enemies = visibleEnemyArmies(state, civ);
    // counter-capabilities against what the enemy actually fields
    const undeadHost = enemies.some(e => e.dead > (e.men + e.dead) * 0.3);
    // 1. defend the realm against invaders we can beat
    const invaders = enemies.filter(e => { const p = state.provinces[e.prov]; return p.owner === civ.id || allies(state, civ).includes(p.owner); })
      .map(e => ({ e, path: armyPath(state, civ, a.prov, e.prov) })).filter(x => x.path)
      .sort((x, y) => x.path.length - y.path.length || x.e.id - y.e.id);
    const strongest = enemies.reduce((m, e) => Math.max(m, armyPower(state, e)), 0);
    if (invaders.length) {
      const t = invaders[0];
      const theirs = armiesOf(state, t.e.civ).filter(e => e.prov === t.e.prov).reduce((s, e) => s + armyPower(state, e), 0);
      // defending our own ground (terrain, walls) we accept worse odds
      if (mine >= theirs * 0.6) {
        plan(undeadHost && hasTemple(state, civ) ? 'consecrate' : 'hold', undeadHost ? 'Consecrate: the enemy raises its fallen.' : 'Hold the ground.');
        go(t.e.prov, `Intercept ${state.civs[t.e.civ].short}'s army at ${state.provinces[t.e.prov].name}.`);
        continue;
      }
      // too strong to meet in the field: defend the capital's walls
      plan('hold', 'Outmatched: hold the capital.');
      if (a.prov !== civ.capital) go(civ.capital, `Fall back on the capital: the enemy army is stronger (${theirs} vs ${mine}).`);
      continue;
    }
    // 2. free occupied land
    const lost = settledProvinces(state, civ).filter(p => p.occupier != null && armyPath(state, civ, a.prov, p.id))
      .sort((x, y) => x.id - y.id);
    if (lost.length && mine >= strongest * 0.7) { plan('hold', 'Hold.'); go(lost[0].id, `Liberate ${lost[0].name}.`); continue; }
    if (mine < strongest * 0.6) { plan('hold', 'Outmatched: hold the capital.'); if (a.prov !== civ.capital) go(civ.capital, 'Fall back on the capital.'); continue; }
    // 3. offensive: the objective first, then the nearest enemy settlement we do not hold
    const war = wars[0];
    const side = sideOf(war, civ.id);
    const obj = state.provinces[war.goal.prov];
    let target = null;
    if (side === 'att' && !war.att.includes(controller(obj)) && armyPath(state, civ, a.prov, obj.id)) target = obj;
    if (!target) {
      const foes = war[other(side)];
      const cands = state.provinces.filter(p => p.settlement && foes.includes(p.owner) && !(p.occupier != null && war[side].includes(p.occupier)))
        .map(p => ({ p, path: armyPath(state, civ, a.prov, p.id) })).filter(x => x.path)
        .map(x => ({ ...x, d: pathDays(state, a, x.path) + (x.p.id === state.civs[x.p.owner].capital ? 20 : 0) }))
        .sort((x, y) => x.d - y.d || x.p.id - y.p.id);
      if (cands.length && cands[0].d < 120) target = cands[0].p;
    }
    if (!target) { plan('hold', 'Hold.'); if (a.prov !== civ.capital) go(civ.capital, 'No reachable objective: return home.'); continue; }
    const p = state.provinces[a.prov];
    if (a.prov === target.id && p.siege && p.siege.civ === civ.id) {
      const garrisonGuess = WAR.garrisonPerTier * (p.settlement ? p.settlement.tier : 1);
      plan(mine > garrisonGuess * 2.5 && a.men > 800 ? 'assault' : 'hold', 'Press the siege.');
    } else plan(undeadHost && hasTemple(state, civ) ? 'consecrate' : 'hold', 'March.');
    go(target.id, `March on ${target.name}.`);
  }
}

// ------------------------------------------------------------------ fleets
// Build a fleet when an enemy (or an armed rival) shares our waters; send it where it wins:
// against weaker enemy fleets first, then to blockade enemy ports, home when outmatched or at peace.
function navy(state, civ) {
  const seas = homeSeas(state, civ);
  if (!seas.length) return;
  const wars = warsOf(state, civ.id);
  const foes = new Set(wars.flatMap(w => w[other(sideOf(w, civ.id))]));
  const foeSeas = new Set(state.provinces.filter(p => foes.has(p.owner) && p.settlement).flatMap(p => p.seas || []));
  // our waters, and the seas next to them, where the enemy has ports or ships
  const near = (s) => [s, ...state.seas[s].neighbors];
  const contested = seas.filter(s => near(s).some(z => foeSeas.has(z) || fleetsIn(state, z).some(f => foes.has(f.civ))));
  const mine = fleetsOf(state, civ.id);
  if (contested.length && mine.length < 2) {
    const port = portsOn(state, civ, contested[0]).filter(p => !blockaded(state, p)).sort((a, b) => b.settlement.tier - a.settlement.tier || a.id - b.id)[0];
    const c = shipCost(1);
    const afford = Math.min(12, Math.floor((civ.stock.gold - 120) / c.gold), Math.floor((civ.stock.timber - 40) / c.timber), Math.floor(civ.stock.iron / c.iron), Math.floor((civ.troops - 60) / WAR.fleet.crew));
    if (port && afford >= WAR.fleet.minShips && !whyNotBuildFleet(state, civ, port.id, afford))
      act(state, civ, { type: 'buildFleet', port: port.id, ships: afford }, `Build ${afford} ships at ${port.name}: the enemy shares our waters.`);
  }
  // IND-01: an iron fleet, once the Leviathan is understood and the treasury can bear it (keeping a reserve)
  if (civ.known.dreadnoughts) for (const f of mine) {
    if (f.dread || whyNotRefit(state, civ, f)) continue;
    const c = refitCost(f);
    if (civ.stock.gold - c.gold >= 200 && civ.stock.iron - c.iron >= 40) act(state, civ, { type: 'refitFleet', fleet: f.id }, `Rebuild the ${f.name} as dreadnoughts.`);
  }
  fleetOrders(state, civ);
}
// Weekly as well as monthly: ships move fast enough that a month is too long between orders.
export function fleetOrders(state, civ) {
  const seas = homeSeas(state, civ);
  if (!seas.length) return;
  const wars = warsOf(state, civ.id);
  const foes = new Set(wars.flatMap(w => w[other(sideOf(w, civ.id))]));
  const foeSeas = new Set(state.provinces.filter(p => foes.has(p.owner) && p.settlement).flatMap(p => p.seas || []));
  const mine = fleetsOf(state, civ.id);
  const sail = (f, to, why) => {
    const dest = f.path.length ? f.path[f.path.length - 1] : f.sea;
    if (dest !== to) act(state, civ, { type: 'sailFleet', fleet: f.id, to }, why);
  };
  for (const f of mine) {
    if (!fleetReady(state, f) || inSeaBattle(state, f) || f.rest > 0) continue;
    const home = seas.includes(f.sea) ? f.sea : seas.map(s => ({ s, p: fleetPath(state, civ, f.sea, s) })).filter(x => x.p).sort((a, b) => a.p.length - b.p.length || a.s - b.s)[0]?.s;
    if (!wars.length) { if (home != null && f.sea !== home) sail(f, home, `Peace: the ${f.name} returns to home waters.`); continue; }
    const power = fleetPower(state, f);
    const enemyAt = (s) => fleetsIn(state, s).filter(x => foes.has(x.civ)).reduce((m, x) => m + fleetPower(state, x), 0);
    const reach = state.seas.map(z => ({ z: z.id, p: fleetPath(state, civ, f.sea, z.id) })).filter(x => x.p);
    // defend our own waters at near-even odds; elsewhere seek battle only when clearly stronger
    const hunt = reach.filter(x => { const e = enemyAt(x.z); return e > 0 && power >= e * (seas.includes(x.z) ? 0.85 : 1.1); }).sort((a, b) => a.p.length - b.p.length || a.z - b.z)[0];
    if (hunt) { sail(f, hunt.z, `Seek out the enemy fleet in ${state.seas[hunt.z].name}.`); continue; }
    if (enemyAt(f.sea) > power * 1.4 && home != null && home !== f.sea) { sail(f, home, `Outmatched at sea: the ${f.name} falls back.`); continue; }
    const block = reach.filter(x => foeSeas.has(x.z) && enemyAt(x.z) <= power).sort((a, b) => a.p.length - b.p.length || a.z - b.z)[0];
    if (block) sail(f, block.z, `Blockade the enemy's ports in ${state.seas[block.z].name}.`);
  }
}

// ------------------------------------------------------------------ declaring
// How much stronger a court wants to be before it starts a war (personality changes
// weights, never eligibility).
const AGGRESSION = { conventional: 1.25, industrial: 1.2, verdant: 1.35, deathly: 1.2, martial: 1.1 };
// What a court can put behind a war: gold in hand and half a year of its steady surplus. AI
// courts spend down to a small reserve, so gold in hand alone (200) almost never sufficed.
const WAR_CHEST = 200;
function warChest(civ) {
  const f = civ.lastLedger?.flows.gold || {};
  const net = ['taxes', 'exports', 'sea trade', 'administration', 'military upkeep', 'building upkeep', 'adventurers'].reduce((s, k) => s + (f[k] || 0), 0) - (civ.arrears || 0);
  return civ.stock.gold + 6 * Math.max(0, net);
}
function considerWar(state, civ) {
  if (state.rules?.noWar) return;
  if (stopTheEngine(state, civ)) return;
  // MPA-01: a realm whose mastered art hungers must feed it with war: sooner, with less of an edge, at any opinion
  const hungry = civ.bound?.fate === 'pawn' && (civ.bound.hunger || 0) >= 40;
  if (warsOf(state, civ.id).length || (state.day < 8 * 365 && !hungry)) return;
  if (civ.authority < WAR.declareAuthority + (hungry ? 0 : 10) || (civ.exhaustion || 0) > (hungry ? 40 : 10) || (!hungry && warChest(civ) < WAR_CHEST)) return;
  if (!armiesOf(state, civ.id).length) return;
  const myPower = realmPower(state, civ);
  const cands = [];
  for (const o of state.civs) {
    if (o === civ || !bordering(state, civ.id, o.id)) continue;
    if (truceUntil(state, civ.id, o.id) || hasTreaty(state, 'alliance', civ.id, o.id) || hasTreaty(state, 'nap', civ.id, o.id)) continue;
    if ((civ.pacts || {})[o.id] > state.day) continue; // a secret understanding holds
    // a court already at war elsewhere has its forces committed
    // LIS-01: the enemy's strength as our spies and envoys report it, read through the ruler's nature
    const ratio = myPower / Math.max(1, perceived(state, civ, o, coalitionPower(state, o)) * (warsOf(state, o.id).length ? 0.6 : 1));
    const op = opinionOf(state, civ, o);
    const lean = warLean(state, civ, o); // LIS-01: values, plan, memories, stances and the council
    // land lost in an earlier war is a standing grievance: reconquest needs less of an edge
    const lostHere = warObjectives(state, civ, o.id).some(p => (civ.lost || []).includes(p.id));
    // a warchief's warriors grow restless in a long peace: the horde wants a war
    const restless = civ.authorityType === 'warchief' && state.day - (civ.lastWar ?? 0) > 4 * 365 ? 0.85 : 1;
    // a deep grievance (frontier pressure, land held) makes a limited border war worth less of an edge
    const dispute = op <= -20 ? 0.8 : 1;
    // LATE-01: old enemies fight again, and the late ages are ages of empires
    const rival = rivalry(state, civ.id, o.id), late = (state.age || 1) >= 4 ? 0.9 : 1;
    const riv = rival >= 2 ? 0.85 : 1, rivOp = (rival >= 2 ? 10 : 0) + (late < 1 && ratio >= 3 ? 25 : 0); // and a court three times its neighbour's strength sees a province not yet taken
    if (ratio < AGGRESSION[civ.path || 'conventional'] * (lostHere ? 0.8 : 1) * restless * dispute * riv * late * (hungry ? 0.7 : 1) * lean.mult || (!hungry && op > (restless < 1 ? 20 : 10) + lean.opinion + rivOp)) continue;
    const border = warObjectives(state, civ, o.id), rest = border.filter(p => p.id !== o.capital);
    const objs = (rest.length ? rest : border) // LATE-01: a realm reduced to its capital can be fought for it, and conquered
      .map(p => ({ p, v: (p.settlement ? 10 * p.settlement.tier + p.pop.civilians / 1000 : 2) + (p.deposits.coal || 0) * (civ.path === 'industrial' ? 4 : 0) + (p.envActor ? 3 : 0) + ((civ.lost || []).includes(p.id) ? 30 : 0) }))
      .sort((x, y) => y.v - x.v || x.p.id - y.p.id);
    if (!objs.length) continue;
    cands.push({ o, obj: objs[0].p, score: ratio / lean.mult - op / 50 + rival * 0.1, lean, rival });
  }
  if (!cands.length) return;
  cands.sort((x, y) => y.score - x.score || x.o.id - y.o.id);
  const c = cands[0];
  if (rand(state, 'ai:war:' + civ.id) > (hungry ? 0.35 : Math.min(0.3, 0.08 * c.lean.chance))) return;
  const aim = aiAim(state, civ, c.o.id, c.obj.id); // WAR-AIM: what the dispute is about
  if (!whyNotDeclare(state, civ, c.o.id, c.obj.id, aim))
    act(state, civ, { type: 'declare', target: c.o.id, objective: c.obj.id, aim }, `Declare war on ${c.o.short} (${AIMS[aim].label.toLowerCase()}) for ${c.obj.name}: we believe our forces ${(myPower / Math.max(1, perceived(state, civ, c.o, coalitionPower(state, c.o)))).toFixed(1)}× theirs${c.lean.why.length ? `; ${c.lean.why.join(', ')}` : ' and relations are poor'}${c.rival >= 2 ? `; an old rivalry (${c.rival} wars between us)` : ''}.`);
}
// LATE-01: how many wars two courts have fought against each other
export function rivalry(state, a, b) {
  let n = 0;
  for (const w of state.wars) if ((w.att.includes(a) && w.def.includes(b)) || (w.att.includes(b) && w.def.includes(a))) n++;
  return n;
}

// "Not Today": a known rival close to restarting the World Engine is a reason for war on its own.
// A coalition war against a rival's ambition is worth joining only where it can be fought: the
// field army can march on the objective within two seasons, or the objective lies near our land.
const REACH_DAYS = 240;
function canReach(state, civ, pid) {
  const a = armiesOf(state, civ.id)[0];
  const near = [pid, ...state.provinces[pid].neighbors].some(q => state.provinces[q].owner === civ.id || state.provinces[q].neighbors.some(n => state.provinces[n].owner === civ.id));
  if (!a) return near;
  const path = armyPath(state, civ, a.prov, pid);
  return !!path && pathDays(state, a, path) <= REACH_DAYS;
}
function stopTheEngine(state, civ) {
  if (warsOf(state, civ.id).length || civ.authority < WAR.declareAuthority || civ.troops + civ.troopsAway < 400) return false;
  for (const a of knownAmbitions(state, civ)) {
    const done = a.anchors.filter(x => x.done);
    const threat = threatOf(a);
    if (a.kind === 'empire' ? threat < 0.25 : (a.stage === 'anchors' && done.length < anchorsNeeded(state, a) - 1)) continue;
    const o = state.civs[a.civ];
    if (truceUntil(state, civ.id, o.id) || hasTreaty(state, 'alliance', civ.id, o.id)) continue;
    const ratio = realmPower(state, civ) / Math.max(1, coalitionPower(state, o) * (warsOf(state, o.id).length ? 0.6 : 1));
    if (ratio < (threat >= 0.5 ? 0.35 : 0.6)) continue;
    // an empire is broken by taking any of its land; the others by striking their anchors
    const cands = a.kind === 'empire' ? warObjectives(state, civ, o.id).filter(p => p.id !== o.capital)
      : [...done, ...a.anchors.filter(x => !x.done)].map(n => state.provinces[n.prov]);
    const obj = cands.find(p => !whyNotDeclare(state, civ, o.id, p.id) && canReach(state, civ, p.id));
    if (!obj) continue;
    if (rand(state, 'ai:war:' + civ.id) > threat) return true;
    const why = { empire: `break ${o.short}'s grip on the world: take ${obj.name}`, mortality: `end the Long Night: break the sanctum at ${obj.name}` }[a.kind] || `stop the World Engine: strike the anchor at ${obj.name}`;
    if (act(state, civ, { type: 'declare', target: o.id, objective: obj.id }, `Declare war on ${o.short} to ${why}.`).ok) a.history.push({ day: state.day, text: `${civ.short} declares war to stop it`, contest: 'war' });
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ peace
function tryPeace(state, civ, war, terms, why) {
  if (whyNotPeace(state, civ, war, terms)) return false;
  const rec = state.civs[opponentLeader(war, civ.id)];
  if (!rec.ai) {
    war.lastOffer ||= {};
    if (state.day - (war.lastOffer[civ.id] ?? -999) < 120) return false;
    const r = act(state, civ, { type: 'peace', war: war.id, ...terms }, why);
    if (r.ok) war.lastOffer[civ.id] = state.day;
    return false;
  }
  const ev = peaceUtility(state, war, civ.id, rec.id, terms);
  if (!ev.accept) return false;
  return act(state, civ, { type: 'peace', war: war.id, ...terms }, why).ok;
}

function considerPeace(state, civ) {
  for (const war of warsOf(state, civ.id)) {
    if (war.att[0] !== civ.id && war.def[0] !== civ.id) continue;
    const months = (state.day - war.start) / 30;
    if (months < 3) continue;
    const s = scoreFor(state, war, civ.id);
    const opp = opponentLeader(war, civ.id);
    const al = demandAllowance(state, war, civ.id).total; // war score, plus the enemy's exhaustion
    if (annexable(state, war, opp) && !(war.att[0] === civ.id && war.aim?.kind === 'subjugate') && tryPeace(state, civ, war, { from: opp, cede: [], gold: 0, annex: true }, `Annex ${state.civs[opp].short}: every one of its towns is ours.`)) return; // LATE-01
    // WAR-AIM: the attacker asks first for what it went to war for
    if (war.att[0] === civ.id && war.aim && !AIMS[war.aim.kind].land) {
      const t = war.aim.kind === 'subjugate' ? { from: opp, cede: [], gold: 0, vassal: true } : { from: opp, cede: [], gold: 0, aim: true };
      if (demandCost(state, t, war) <= al && tryPeace(state, civ, war, t, `Demand the war's aim: ${AIMS[war.aim.kind].label.toLowerCase()} (war score ${s}).`)) return;
    }
    if (al >= 15) {
      const pool = cedable(state, war, opp)
        .map(p => ({ p, v: (p.id === war.goal.prov ? 100 : 0) + (p.settlement ? 10 * p.settlement.tier : 1) }))
        .sort((x, y) => y.v - x.v || x.p.id - y.p.id).map(x => x.p.id);
      const cede = [];
      for (const pid of pool) { if (demandCost(state, { cede: [...cede, pid] }, war) <= al) cede.push(pid); }
      for (let n = cede.length; n >= 1; n--) {
        if (tryPeace(state, civ, war, { from: opp, cede: cede.slice(0, n), gold: 0 }, `Demand ${cede.slice(0, n).map(id => state.provinces[id].name).join(', ')} (war score ${s}).`)) return;
      }
      const gold = Math.min(state.civs[opp].stock.gold | 0, al * WAR.cost.goldPer / 2 | 0);
      if (gold >= 50 && tryPeace(state, civ, war, { from: opp, cede: [], gold }, `Demand ${gold} gold in reparations (war score ${s}).`)) return;
    }
    const theirs = demandAllowance(state, war, opp).total;
    if (theirs >= 25 && (civ.exhaustion || 0) > WAR.exhaustion.tiredFrom) {
      const pool = cedable(state, war, civ.id).sort((x, y) => (y.id === war.goal.prov) - (x.id === war.goal.prov) || x.id - y.id).map(p => p.id);
      const cede = [];
      for (const pid of pool) { if (demandCost(state, { cede: [...cede, pid] }, war) <= theirs) cede.push(pid); }
      if (cede.length && tryPeace(state, civ, war, { from: civ.id, cede, gold: 0 }, `Sue for peace, ceding ${cede.map(id => state.provinces[id].name).join(', ')}: the war is lost.`)) return;
    }
    if (months >= 12 || (civ.exhaustion || 0) > 50) tryPeace(state, civ, war, { from: null, cede: [], gold: 0 }, `Propose white peace after ${Math.round(months)} months (score ${s}).`);
  }
}

// ------------------------------------------------------------------ diplomacy
function considerDiplomacy(state, civ) {
  const month = Math.floor(state.day / 30);
  if (month % 6 !== civ.id % 6) return;
  const room = () => diploUsed(state, civ) < diploCapacity(state, civ);
  // contracts that now hurt us end
  const board = marketBoard(state, civ);
  for (const t of treatiesOf(state, civ.id)) {
    if (t.kind === 'trade' && t.a === civ.id && board.wants.includes(t.good)) act(state, civ, { type: 'cancelTreaty', id: t.id }, `End the ${t.good} contract: we need it ourselves.`);
  }
  const others = state.civs.filter(o => o !== civ && !atWar(state, civ.id, o.id));
  const dl = diploLean(civ); // LIS-01: how readily this court trades, signs pacts and allies
  // trade: buy what we lack from those with a surplus; sell our surplus to those who want it
  for (const g of board.wants) {
    if (!room()) break;
    for (const o of others) {
      if (!marketBoard(state, o).surplus.includes(g) || !tradeRoute(state, o.id, civ.id) || (o.trust?.[civ.id] || 0) < -5) continue;
      const qty = g === 'food' ? 6000 : 30;
      if (civ.stock.gold < qty * MARKET.ref[g] * 6 / dl.trade) continue;
      if (act(state, civ, { type: 'treaty', to: o.id, kind: 'trade', good: g, qty, sell: false }, `Contract to buy ${qty} ${g} a month from ${o.short}.`).ok) break;
    }
  }
  for (const g of board.surplus) {
    if (!room()) break;
    for (const o of others) {
      const ob = marketBoard(state, o);
      if (!(ob.wants.includes(g) || ob.low.includes(g)) || !tradeRoute(state, civ.id, o.id) || (civ.trust?.[o.id] || 0) < -5) continue;
      const qty = g === 'food' ? 6000 : 30;
      if (act(state, civ, { type: 'treaty', to: o.id, kind: 'trade', good: g, qty, sell: true }, `Contract to sell ${qty} ${g} a month to ${o.short}.`).ok) break;
    }
  }
  // pacts with feared neighbours; alliances against common threats
  for (const o of others) {
    if (!room()) break;
    if (bordering(state, civ.id, o.id) && !hasTreaty(state, 'nap', civ.id, o.id) && fearOf(state, civ, o) >= 55 - dl.nap && opinionOf(state, civ, o) >= -15)
      act(state, civ, { type: 'treaty', to: o.id, kind: 'nap' }, `Seek a non-aggression pact with ${o.short}: they are strong.`);
  }
  // one alliance at a time, and only against a threat both courts genuinely fear
  for (const o of others) {
    if (!room() || allies(state, civ).length >= 1 || opinionOf(state, civ, o) < 20 - dl.ally) continue;
    const threat = state.civs.find(x => x !== civ && x !== o && !x.fallen && !hasTreaty(state, 'alliance', x.id, civ.id) && !hasTreaty(state, 'alliance', x.id, o.id) && fearOf(state, civ, x) >= 70 && fearOf(state, o, x) >= 60); // LATE-01: never against one's own ally
    if (threat) act(state, civ, { type: 'treaty', to: o.id, kind: 'alliance' }, `Ally with ${o.short} against ${threat.short}.`);
  }
}

// ------------------------------------------------------------------ answers to offers
function answerOffers(state, civ) {
  for (const o of state.offers.filter(x => x.to === civ.id)) {
    // a delegated player realm answers like any AI would
    let accept = false;
    if (o.kind === 'peace') {
      const war = state.wars.find(w => w.id === o.war);
      accept = !!war && !war.ended && peaceUtility(state, war, o.from, civ.id, o.terms).accept;
    } else accept = treatyUtility(state, state.civs[o.from], civ, o.o).accept;
    applyCommand(state, { civ: civ.id, type: 'answer', id: o.id, accept });
  }
}

export function planWar(state, civ) {
  answerOffers(state, civ);
  keepArmy(state, civ);
  navy(state, civ);
  considerPeace(state, civ);
  considerWar(state, civ);
  orderArmies(state, civ);
  considerDiplomacy(state, civ);
  void DIPLO; void has; void warBetween; void other;
}
