// Fleets and war at sea (Prototype D addendum; GDD ch. 16, 19: fleet maintenance, blockade score).
//
// A fleet is built at a port (a settled coastal province you hold, not occupied) from gold, timber
// and iron, and crewed by soldiers from the reserve. It fits out for a month, then sails between
// sea zones. Fleets of realms at war that share a sea fight a battle in daily rounds; ships sink,
// crews die (the people ledger records them), the beaten fleet withdraws to a sea with one of its
// own ports or, with none, scatters. A sea where an enemy fleet stands and none of yours does is
// closed to your armies, intercepts armies crossing it, and blockades your ports on it: they lose
// trade and fishing, and the blockade counts in war score (±10).

import { WAR, seaFolk } from './data.js';
import { rand } from './rng.js';
import { log, post, missingText } from './sim.js';
import { atWar, warsOf, sideOf, other, killFrom } from './war.js';
import { battleWreck } from './voyages.js';
import { dreadQuality, dreadArmour } from './industry.js'; // IND-01

const F = () => WAR.fleet;
const r1 = (x) => Math.round(x * 10) / 10;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function fleetsOf(state, civId) { return (state.fleets || []).filter(f => f.civ === civId); }
export function fleetsIn(state, sid) { return (state.fleets || []).filter(f => f.sea === sid); }
export function fleetReady(state, f) { return state.day >= f.readyDay; }
export function seaBattleAt(state, sid) { return (state.seaBattles || []).find(b => b.sea === sid) || null; }
export function inSeaBattle(state, f) { return (state.seaBattles || []).some(b => b.sea === f.sea && b.fleets.includes(f.id)); }
export function shipCost(n) { const c = F().shipCost; return { gold: c.gold * n, timber: c.timber * n, iron: c.iron * n }; }
export function fleetQuality(state, f) {
  const civ = state.civs[f.civ];
  return (0.5 + 0.5 * civ.readiness) * (0.75 + 0.5 * f.exp / 100) * (0.6 + 0.4 * f.morale / 100) * (seaFolk(civ.ancestry)?.fleet || 1) * dreadQuality(f); // a sea people fights better afloat; an iron fleet far harder (IND-01)
}
export function fleetPower(state, f) { return Math.round(f.ships * fleetQuality(state, f) * 100); }

// Ports: settled coastal provinces a realm holds and no enemy fleet shuts.
export function portsOn(state, civ, sid) {
  return state.provinces.filter(p => p.owner === civ.id && p.settlement && p.occupier == null && (p.seas || []).includes(sid));
}
export function homeSeas(state, civ) {
  const out = new Set();
  for (const p of state.provinces) if (p.owner === civ.id && p.settlement && p.occupier == null) for (const s of p.seas || []) out.add(s);
  return [...out];
}

// Who commands a sea: the realms with a ready fleet there.
export function seaHolders(state, sid) {
  return [...new Set(fleetsIn(state, sid).filter(f => fleetReady(state, f) && f.ships > 0 && !f.retreating).map(f => f.civ))];
}
// A sea is closed to a realm when an enemy fleet holds it and none of the realm's own does.
export function seaClosed(state, civId, sid) {
  const h = seaHolders(state, sid);
  return h.some(c => atWar(state, c, civId)) && !h.includes(civId);
}
export function closedBy(state, civId, sid) { return seaHolders(state, sid).filter(c => atWar(state, c, civId)); }
// The sea an army crosses between two coasts (the first shared sea open to it, else the first shared).
export function legSea(state, civId, from, to) {
  const a = state.provinces[from].seas || [], b = state.provinces[to].seas || [];
  const shared = a.filter(s => b.includes(s));
  return shared.find(s => !seaClosed(state, civId, s)) ?? shared[0] ?? null;
}
export function legOpen(state, civId, from, to) {
  const s = legSea(state, civId, from, to);
  return s !== null && !seaClosed(state, civId, s);
}
// Ports of a realm shut by an enemy fleet.
export function blockaded(state, p) {
  if (p.owner === null || !p.settlement) return false;
  return (p.seas || []).some(s => seaClosed(state, p.owner, s));
}

// Sailing between neighbouring seas, by the distance between their middles. Seas that reach the
// edge of the map are joined by the open ocean beyond it, a longer way round.
export function seaHopDays(state, a, b) {
  const x = state.seas[a], y = state.seas[b];
  const d = Math.hypot(x.lx - y.lx, x.ly - y.ly) / F().cellsPerDay;
  const direct = x.neighbors.includes(b);
  return F().hopBase + Math.round(direct ? d : d * F().oceanFactor);
}
export function seaRoutes(state, a) {
  const s = state.seas[a];
  const out = new Set(s.neighbors);
  if (s.ocean) for (const z of state.seas) if (z.id !== a && z.ocean) out.add(z.id);
  return [...out];
}
export function fleetPath(state, civ, from, to) {
  if (from === to) return [from];
  const n = state.seas.length;
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  dist[from] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const v of seaRoutes(state, u)) {
      if (done[v] || !charted(state, civ, v)) continue;
      const d = best + seaHopDays(state, u, v);
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
  }
  if (dist[to] === Infinity) return null;
  const path = [to];
  for (let c = prev[to]; c !== -1; c = prev[c]) path.unshift(c);
  return path;
}
function charted(state, civ, sid) {
  return state.seas[sid].coasts.some(p => civ.knowledge[p] >= 2 || state.provinces[p].owner === civ.id) || (civ.charted && civ.charted[sid] != null); // VOY-01: or charted by a voyage
}
export function fleetPathDays(state, path) { return path.slice(1).reduce((s, z, i) => s + seaHopDays(state, path[i], z), 0); }

// ------------------------------------------------------------------ commands
export function whyNotBuildFleet(state, civ, port, ships, fleetId = null) {
  ships = ships | 0;
  const p = state.provinces[port];
  if (!p) return 'No such province';
  if (p.owner !== civ.id || !p.settlement || p.occupier != null || !(p.seas || []).length) return 'Ships are built only in a port: a settlement of yours on the sea, not occupied';
  if (blockaded(state, p)) return `${p.name} is blockaded`;
  if (ships < 1) return 'Build at least one ship';
  if (fleetId == null) {
    if (fleetsOf(state, civ.id).length >= F().maxFleets) return `At most ${F().maxFleets} fleets`;
    if (ships < F().minShips) return `A fleet needs at least ${F().minShips} ships`;
  } else {
    const f = state.fleets.find(x => x.id === fleetId && x.civ === civ.id);
    if (!f) return 'No such fleet';
    if (!(p.seas || []).includes(f.sea) || f.path.length) return 'The fleet must lie in the port\'s waters';
    if (inSeaBattle(state, f)) return 'The fleet is in battle';
    if (f.ships + ships > F().maxShips) return `At most ${F().maxShips} ships in a fleet`;
  }
  if (ships > F().maxShips) return `At most ${F().maxShips} ships in a fleet`;
  const crew = ships * F().crew;
  if (crew > civ.troops) return `Crews need ${crew.toLocaleString('en')} soldiers from the reserve (${civ.troops.toLocaleString('en')} at home)`;
  return missingText(civ, shipCost(ships));
}
export function buildFleet(state, civ, port, ships, fleetId = null) {
  ships = ships | 0;
  const p = state.provinces[port];
  for (const [k, v] of Object.entries(shipCost(ships))) post(civ, k, -v, 'shipbuilding');
  const crew = ships * F().crew;
  civ.troops -= crew; civ.troopsAway += crew;
  let f = fleetId != null ? state.fleets.find(x => x.id === fleetId) : null;
  if (f) {
    f.exp = r1((f.ships * f.exp + ships * F().newExp) / (f.ships + ships));
    f.ships += ships; f.crew += crew;
    f.readyDay = Math.max(f.readyDay, state.day + Math.ceil(F().fitDays / 2));
    return f;
  }
  civ.fleetCount = (civ.fleetCount || 0) + 1;
  const sea = (p.seas || [])[0];
  f = {
    id: state.nextId++, civ: civ.id, name: `${p.name} Squadron`, home: p.id, sea, path: [], daysLeft: 0,
    ships, crew, dmg: 0, morale: 100, exp: F().newExp, readyDay: state.day + F().fitDays, rest: 0,
  };
  state.fleets.push(f);
  log(state, civ.id, `The ${f.name} is laid down at ${p.name}: ${ships} ships, ready in ${F().fitDays} days.`);
  return f;
}
export function whyNotSail(state, civ, f, to) {
  if (!f || f.civ !== civ.id) return 'Not your fleet';
  if (!state.seas[to]) return 'No such sea';
  if (!fleetReady(state, f)) return `Fitting out until day ${f.readyDay - state.day} from now`;
  if (inSeaBattle(state, f)) return 'The fleet is in battle';
  if (f.retreating) return 'Running for home waters after a defeat';
  if (f.rest > 0) return `Refitting after a defeat (${f.rest} days)`;
  if (f.sea === to && !f.path.length) return 'Already there';
  if (!charted(state, civ, to)) return 'Those waters are not charted';
  if (!fleetPath(state, civ, f.sea, to)) return 'No charted route by sea';
  return null;
}
export function sailFleet(state, f, to) {
  const civ = state.civs[f.civ];
  const path = fleetPath(state, civ, f.sea, to);
  f.path = path.slice(1);
  f.daysLeft = f.path.length ? seaHopDays(state, f.sea, f.path[0]) : 0;
}
export function whyNotDisbandFleet(state, civ, f) {
  if (!f || f.civ !== civ.id) return 'Not your fleet';
  if (inSeaBattle(state, f)) return 'The fleet is in battle';
  if (f.path.length || !portsOn(state, civ, f.sea).length) return 'A fleet is paid off only in waters with a port of yours';
  return null;
}
export function disbandFleet(state, f) {
  const civ = state.civs[f.civ];
  civ.troops += f.crew; civ.troopsAway -= f.crew;
  post(civ, 'timber', Math.floor(f.ships * F().shipCost.timber * 0.3), 'shipbuilding');
  state.fleets.splice(state.fleets.indexOf(f), 1);
}

// ------------------------------------------------------------------ daily
export function tickFleets(state) {
  if (!state.fleets) return;
  for (const f of state.fleets) {
    if (f.rest > 0) f.rest--;
    if (state.day === f.readyDay) log(state, f.civ, `The ${f.name} has fitted out and is ready to sail.`);
    if (!f.path.length || inSeaBattle(state, f)) continue;
    if (--f.daysLeft > 0) continue;
    f.sea = f.path.shift();
    f.retreating = false;
    const civ = state.civs[f.civ];
    for (const p of state.seas[f.sea].coasts) civ.knowledge[p] = Math.max(civ.knowledge[p], 1);
    if (seaHolders(state, f.sea).some(c => atWar(state, c, f.civ))) f.path = [];
    if (f.path.length) f.daysLeft = seaHopDays(state, f.sea, f.path[0]);
  }
  for (const b of [...state.seaBattles]) seaFightDay(state, b);
  for (const s of state.seas) {
    if (seaBattleAt(state, s.id)) continue;
    // a fleet still in a sea when the enemy is there must fight, even if it was about to leave
    const here = fleetsIn(state, s.id).filter(f => fleetReady(state, f) && f.ships > 0 && !f.retreating);
    let pair = null;
    for (const x of here) for (const y of here) if (!pair && atWar(state, x.civ, y.civ)) pair = [x, y];
    if (pair) startSeaBattle(state, s.id, pair);
  }
  // armies crossing a sea that an enemy fleet now holds are caught at sea
  for (const a of state.armies) {
    if (!a.path.length) continue;
    const to = a.path[0];
    if (state.provinces[a.prov].neighbors.includes(to)) continue;
    if (legOpen(state, a.civ, a.prov, to)) continue;
    const sid = legSea(state, a.civ, a.prov, to);
    const n = Math.floor(a.men * F().intercept);
    killFrom(state, a, 'men', n);
    a.path = []; a.morale = Math.max(0, a.morale - 20);
    const by = closedBy(state, a.civ, sid).map(c => state.civs[c].short).join(', ');
    log(state, a.civ, `The ${a.name} was caught at sea in ${state.seas[sid].name} by ${by}'s ships and turned back to ${state.provinces[a.prov].name}, losing ${n} soldiers.`);
    for (const c of closedBy(state, a.civ, sid)) log(state, c, `Our ships caught ${state.civs[a.civ].short}'s ${a.name} crossing ${state.seas[sid].name}: ${n} drowned.`, true);
  }
}

function sideFleets(state, b, side) {
  const war = state.wars.find(w => w.id === b.war);
  return fleetsIn(state, b.sea).filter(f => war && war[side].includes(f.civ) && fleetReady(state, f) && f.ships > 0 && !f.retreating);
}
function startSeaBattle(state, sid, [x, y]) {
  const war = state.wars.find(w => !w.ended && ((w.att.includes(x.civ) && w.def.includes(y.civ)) || (w.att.includes(y.civ) && w.def.includes(x.civ))));
  if (!war) return;
  const b = { id: state.nextId++, sea: sid, war: war.id, day: 0, fleets: [], morale: { att: 100, def: 100 }, lost: { att: 0, def: 0 }, crew: { att: 0, def: 0 }, start: {} };
  for (const s of ['att', 'def']) {
    const fl = sideFleets(state, b, s);
    b.fleets.push(...fl.map(f => f.id));
    b.morale[s] = Math.round(fl.reduce((m, f) => m + f.morale * f.ships, 0) / Math.max(1, fl.reduce((m, f) => m + f.ships, 0)));
    b.start[s] = { civs: [...new Set(fl.map(f => f.civ))], ships: fl.reduce((m, f) => m + f.ships, 0) };
  }
  state.seaBattles.push(b);
}
function sinkShips(state, fleets, n, b, side) {
  // spread damage over the side's fleets by size; whole ships sink, their crews with them
  const total = fleets.reduce((s, f) => s + f.ships, 0);
  if (!total) return;
  for (const f of fleets) {
    f.dmg += n * f.ships / total * dreadArmour(f); // IND-01: iron hulls shrug off half
    const sunk = Math.min(f.ships, Math.floor(f.dmg));
    if (!sunk) continue;
    f.dmg -= sunk;
    const perShip = f.crew / f.ships;
    const drowned = Math.min(f.crew, Math.round(perShip * sunk * F().crewLoss));
    const saved = Math.round(perShip * sunk) - drowned;
    f.ships -= sunk; f.crew -= drowned + saved;
    const civ = state.civs[f.civ];
    civ.troopsAway -= drowned + saved; civ.troops += saved;
    civ.stats.deaths += drowned; civ.monthLosses = (civ.monthLosses || 0) + drowned; civ.stats.fallen = (civ.stats.fallen || 0) + drowned;
    b.lost[side] += sunk; b.crew[side] += drowned;
  }
}
function seaFightDay(state, b) {
  const war = state.wars.find(w => w.id === b.war);
  const fl = { att: sideFleets(state, b, 'att'), def: sideFleets(state, b, 'def') };
  if (!war || war.ended || !fl.att.length || !fl.def.length) {
    const w = !fl.att.length ? 'def' : !fl.def.length ? 'att' : null;
    return endSeaBattle(state, b, war, w, war && war.ended ? 'peace was made' : 'one side left the field');
  }
  b.day++;
  const power = (s) => fl[s].reduce((m, f) => m + f.ships * fleetQuality(state, f), 0);
  const P = { att: power('att'), def: power('def') };
  for (const s of ['att', 'def']) {
    const o = other(s);
    const v = 1 + (rand(state, 'war') * 2 - 1) * WAR.variation;
    const hits = P[s] * F().rate * v;
    const before = fl[o].reduce((m, f) => m + f.ships, 0);
    sinkShips(state, fl[o], hits, b, o);
    const after = fl[o].reduce((m, f) => m + f.ships, 0);
    b.morale[o] = Math.max(0, b.morale[o] - F().moraleDay - (before ? (before - after) / before * 60 : 0) - (P[s] > P[o] * 1.5 ? 4 : 0));
  }
  const ships = (s) => fl[s].reduce((m, f) => m + f.ships, 0);
  const broke = (s) => b.morale[s] <= F().breakAt || ships(s) === 0;
  const ba = broke('att'), bd = broke('def');
  if (ba && bd) return endSeaBattle(state, b, war, b.morale.att >= b.morale.def ? 'att' : 'def', 'both lines broke');
  if (ba) return endSeaBattle(state, b, war, 'def', ships('att') ? 'the attackers broke' : 'the attackers were sunk');
  if (bd) return endSeaBattle(state, b, war, 'att', ships('def') ? 'the defenders broke' : 'the defenders were sunk');
  if (b.day >= F().maxDays) return endSeaBattle(state, b, war, b.morale.att >= b.morale.def ? 'att' : 'def', 'the weaker line drew off at nightfall');
}
function endSeaBattle(state, b, war, winner, why) {
  state.seaBattles.splice(state.seaBattles.indexOf(b), 1);
  const sea = state.seas[b.sea];
  for (const s of ['att', 'def']) {
    for (const f of state.fleets.filter(x => b.fleets.includes(x.id))) {
      if (!war || !war[s].includes(f.civ)) continue;
      f.morale = Math.max(5, Math.round(b.morale[s]));
      f.exp = r1(clamp(f.exp + (winner === s ? 8 : 4), 0, 100));
    }
    if (war) war.losses[s] += b.crew[s];
  }
  if (war) {
    (war.seaBattles ||= []).push({ day: state.day, sea: b.sea, days: b.day, winner, why, start: b.start, lost: b.lost, crew: b.crew });
    if (war.seaBattles.length > 30) war.seaBattles.shift();
  }
  battleWreck(state, b.sea, [...new Set([...b.start.att.civs, ...b.start.def.civs])], b.lost.att + b.lost.def); // VOY-01: the sunk hulls lie there to be dived
  const losers = winner ? [other(winner)] : [];
  for (const L of losers) for (const f of state.fleets.filter(x => b.fleets.includes(x.id) && war && war[L].includes(x.civ))) withdraw(state, f);
  dropEmptyFleets(state);
  const name = (s) => b.start[s].civs.map(c => state.civs[c].short).join(', ');
  const text = winner
    ? `Sea battle in ${sea.name}: ${name(winner)} won after ${b.day} day${b.day === 1 ? '' : 's'} (${why}). Ships lost: ${b.lost.att} attacking, ${b.lost.def} defending; ${b.crew.att + b.crew.def} sailors drowned.`
    : `Sea battle in ${sea.name} ended without a victor: ${why}. Ships lost ${b.lost.att} and ${b.lost.def}.`;
  if (war) for (const id of [...war.att, ...war.def]) log(state, id, text, id === war.att[0]);
}
// Ships gone: any crew left over swims home to the reserve.
export function dropEmptyFleets(state) {
  for (let i = state.fleets.length - 1; i >= 0; i--) {
    const f = state.fleets[i];
    if (f.ships > 0) continue;
    const civ = state.civs[f.civ];
    civ.troops += f.crew; civ.troopsAway -= f.crew;
    state.fleets.splice(i, 1);
  }
}
// A beaten fleet runs for the nearest sea with one of its own ports; without one it scatters.
function withdraw(state, f) {
  if (f.ships <= 0) return;
  const civ = state.civs[f.civ];
  const homes = homeSeas(state, civ).filter(s => s !== f.sea && !seaHolders(state, s).some(c => atWar(state, c, civ.id)))
    .map(s => ({ s, path: fleetPath(state, civ, f.sea, s) })).filter(x => x.path)
    .sort((a, b) => fleetPathDays(state, a.path) - fleetPathDays(state, b.path) || a.s - b.s);
  if (homes.length) {
    f.path = homes[0].path.slice(1); f.daysLeft = seaHopDays(state, f.sea, f.path[0]); f.rest = F().restDays; f.retreating = true;
    return;
  }
  // nowhere to run: the survivors make for any shore they can; the ships are lost, crews come home
  log(state, civ.id, `The ${f.name} had no safe harbour to run to and scattered: ${f.ships} ships lost, the crews make their way home.`);
  civ.troops += f.crew; civ.troopsAway -= f.crew;
  f.ships = 0; f.crew = 0;
}

// ------------------------------------------------------------------ monthly
export function monthlyFleets(state) {
  if (!state.fleets) return;
  for (const f of state.fleets) {
    const civ = state.civs[f.civ];
    const up = F().upkeep;
    const gold = Math.min(civ.stock.gold, Math.round(f.ships * up.gold * 100) / 100), timber = Math.min(civ.stock.timber, f.ships * up.timber);
    post(civ, 'gold', -gold, 'fleet upkeep'); post(civ, 'timber', -timber, 'fleet upkeep');
    const paid = gold >= f.ships * up.gold - 0.01 && timber >= f.ships * up.timber;
    if (!paid) f.morale = Math.max(5, f.morale - 10);
    else if (!inSeaBattle(state, f)) {
      // in home waters a fleet refits faster
      const home = portsOn(state, civ, f.sea).length > 0 && !f.path.length;
      f.morale = Math.min(100, f.morale + (home ? 25 : 8));
      if (home) f.dmg = 0;
    }
  }
  // blockaded ports lose their sea trade and fishing
  for (const p of state.provinces) {
    if (!blockaded(state, p)) continue;
    const civ = state.civs[p.owner];
    const loss = Math.min(civ.stock.gold, F().blockadeGold * p.settlement.tier);
    post(civ, 'gold', -loss, 'blockade');
    p.blockadeDays = (p.blockadeDays || 0) + 30;
    if (p.blockadeDays === 30) log(state, p.owner, `${p.name} is blockaded: enemy ships hold ${(p.seas || []).filter(s => seaClosed(state, p.owner, s)).map(s => state.seas[s].name).join(' and ')}.`, true);
  }
  for (const p of state.provinces) if (p.blockadeDays && !blockaded(state, p)) p.blockadeDays = 0;
}

// Blockade score for a war: weighted share of the other side's ports your fleets shut, net.
export function blockadeShare(state, war, side) {
  const victims = war[other(side)];
  let tot = 0, shut = 0;
  for (const p of state.provinces) {
    if (!victims.includes(p.owner) || !p.settlement || !(p.seas || []).length) continue;
    const w = p.settlement.tier;
    tot += w;
    if ((p.seas || []).some(s => seaHolders(state, s).some(c => war[side].includes(c)) && !seaHolders(state, s).includes(p.owner))) shut += w;
  }
  return tot ? shut / tot : 0;
}
void warsOf; void sideOf;
