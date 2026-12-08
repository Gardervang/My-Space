// UX-01 · Strategic orders: an army given a standing order is handled by its commander.
//
// Direct control is the ordinary march; a standing order (army.stance) delegates: defend a region,
// patrol a frontier, guard a route, secure an objective, relieve a siege, hunt a creature, make a
// fighting withdrawal, or support another army. Every few days the commander looks at what it
// knows and acts through the same moves the player has (moveArmy after whyNotMove, the lair task
// of armyOrders). The player sets how much risk it may take: a cautious commander engages only a
// clearly weaker enemy, a bold one meets an enemy up to somewhat stronger than itself. A direct
// order takes the army back (the march command clears the stance).

import { whyNotMove, armyPath, atWar, armyPower, inBattle, moveArmy, armiesIn, pathDays } from './war.js';
import { log, whyNotAssault } from './sim.js';
import { WAR, THREATS } from './data.js';

export const STANCES = {
  defend: { label: 'Defend region', icon: '⛨', target: 'prov', desc: 'Protects the land within two marches and meets enemies who enter it; falls back on the chief town against a stronger foe' },
  patrol: { label: 'Patrol frontier', icon: '⟲', target: 'prov', desc: 'Walks the border provinces within two marches and answers incursions' },
  guard: { label: 'Guard route', icon: '⇆', target: 'prov', desc: 'Holds the road from where it stands to the chosen province and intercepts enemies on or beside it' },
  secure: { label: 'Secure objective', icon: '⚑', target: 'prov', desc: 'Advances on the objective, besieges it if an enemy holds it, and holds it' },
  relieve: { label: 'Relieve siege', icon: '♜', target: 'prov', desc: 'Marches to the town and drives off its besiegers, then defends it' },
  hunt: { label: 'Hunt creature', icon: '⚔', target: 'prov', desc: 'Seeks out the creature or lair and attacks it until it is gone' },
  withdraw: { label: 'Fighting withdrawal', icon: '↶', target: null, desc: 'Falls back on the nearest safe town of yours, away from stronger enemies, then defends it' },
  support: { label: 'Support army', icon: '⇢', target: 'army', desc: 'Follows another of your armies and joins its battles' },
};
export const STANCE_ORDER = ['defend', 'patrol', 'guard', 'secure', 'relieve', 'hunt', 'withdraw', 'support'];
// how much stronger than the enemy the army must be to engage it, by the risk the player allows
export const RISK = { cautious: 1.5, balanced: 1.0, bold: 0.7 };
export const RISK_LABEL = { cautious: 'Cautious', balanced: 'Balanced', bold: 'Bold' };
const EVERY = 3; // days between a commander's looks at the situation

export function region(state, civ, pid, steps = 2) {
  const out = new Set([pid]); let front = [pid];
  for (let i = 0; i < steps; i++) front = front.flatMap(x => state.provinces[x].neighbors).filter(x => !out.has(x) && civ.knowledge[x] > 0 && (out.add(x), true));
  return [...out];
}
const destOf = (a) => a.path.length ? a.path[a.path.length - 1] : a.prov;
const hostileIn = (state, civ, pid) => armiesIn(state, pid).filter(x => x.men + (x.dead || 0) > 0 && atWar(state, x.civ, civ.id));
const theirPower = (state, foes, pid) => foes.reduce((t, x) => t + armyPower(state, x), 0) * (WAR.defTerrain[state.provinces[pid].terrain] || 1);

export function whyNotStance(state, civ, a, cmd) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  const S = STANCES[cmd.kind];
  if (!S) return 'No such order';
  if (cmd.risk && !RISK[cmd.risk]) return 'No such risk';
  const p = cmd.prov != null ? state.provinces[cmd.prov] : null;
  if (S.target === 'prov' && (!p || !civ.knowledge[p.id])) return 'Choose a province you know';
  switch (cmd.kind) {
    case 'defend': case 'patrol':
      if (!region(state, civ, p.id).some(x => state.provinces[x].owner === civ.id)) return 'None of your land lies within two marches of there';
      if (cmd.kind === 'patrol' && !borderOf(state, civ, p.id).length) return 'No frontier of yours lies within two marches of there';
      return a.prov === p.id || region(state, civ, p.id).includes(a.prov) ? null : whyNotMove(state, civ, a, p.id);
    case 'guard': return p.id === a.prov ? 'Choose the other end of the route' : armyPath(state, civ, a.prov, p.id) ? null : 'No route there';
    case 'secure': return a.prov === p.id ? null : whyNotMove(state, civ, a, p.id);
    case 'relieve': return p.owner !== civ.id || !p.settlement ? 'Choose a town of yours' : a.prov === p.id ? null : whyNotMove(state, civ, a, p.id);
    case 'hunt': return whyNotAssault(state, civ, a, p.id);
    case 'withdraw': return safeHaven(state, civ, a) == null ? 'No town of yours to fall back on' : null;
    case 'support': {
      const t = state.armies.find(x => x.id === cmd.target);
      return !t || t.civ !== civ.id ? 'Choose another army of yours' : t.id === a.id ? 'An army cannot support itself' : null;
    }
  }
  return null;
}
export function setStance(state, civ, a, cmd) {
  const risk = cmd.risk || a.stance?.risk || 'balanced';
  a.queue = []; a.task = null;
  a.stance = { kind: cmd.kind, prov: cmd.prov ?? null, target: cmd.target ?? null, risk, since: state.day, i: 0 };
  if (cmd.kind === 'guard') a.stance.route = armyPath(state, civ, a.prov, cmd.prov);
  if (cmd.kind === 'withdraw') a.stance.prov = safeHaven(state, civ, a);
  log(state, civ.id, `The ${a.name} is ordered to ${STANCES[cmd.kind].label.toLowerCase()}${a.stance.prov != null ? ` (${state.provinces[a.stance.prov].name})` : cmd.target != null ? ` (the ${state.armies.find(x => x.id === cmd.target)?.name})` : ''}, ${RISK_LABEL[risk].toLowerCase()}ly.`);
  think(state, civ, a);
}
export function stanceLine(state, a) {
  const s = a.stance; if (!s) return null;
  const at = s.prov != null ? ` · ${state.provinces[s.prov].name}` : s.target != null ? ` · the ${state.armies.find(x => x.id === s.target)?.name || 'army'}` : '';
  return `${STANCES[s.kind].label}${at} · ${RISK_LABEL[s.risk].toLowerCase()}`;
}

export const borderAt = (state, civ, pid) => borderOf(state, civ, pid);
function borderOf(state, civ, pid) {
  return region(state, civ, pid).filter(x => { const p = state.provinces[x]; return p.owner === civ.id && p.neighbors.some(n => state.provinces[n].owner !== civ.id); });
}
// the nearest town of yours with no enemy in it or beside it stronger than the army
function safeHaven(state, civ, a) {
  const mine = armyPower(state, a);
  let best = null, bd = Infinity;
  for (const p of state.provinces) {
    if (p.owner !== civ.id || !p.settlement || p.occupier != null) continue;
    const danger = [p.id, ...p.neighbors].reduce((t, x) => t + theirPower(state, hostileIn(state, civ, x), x), 0);
    if (danger > mine) continue;
    if (p.id === a.prov) return p.id;
    const path = armyPath(state, civ, a.prov, p.id); if (!path) continue;
    const d = pathDays(state, a, path.slice(1));
    if (d < bd) { bd = d; best = p.id; }
  }
  return best;
}
function go(state, civ, a, to) {
  if (to == null || destOf(a) === to) return false;
  if (a.prov === to) { a.path = []; return true; }
  if (whyNotMove(state, civ, a, to)) return false;
  moveArmy(state, a, to);
  return true;
}
// the enemy army in the given provinces it should meet: the nearest it may take on at its risk
function target(state, civ, a, provs) {
  const mine = armyPower(state, a) * (a.men >= 100 ? 1 : 0);
  let best = null, bd = Infinity;
  for (const pid of provs) {
    const foes = hostileIn(state, civ, pid);
    if (!foes.length) continue;
    const ok = mine >= theirPower(state, foes, pid) * RISK[a.stance.risk];
    const path = pid === a.prov ? [a.prov] : armyPath(state, civ, a.prov, pid);
    if (!path) continue;
    const d = path.length;
    if (d < bd) { bd = d; best = { pid, ok, foes }; }
  }
  return best;
}
const chiefTown = (state, civ, provs) => provs.map(x => state.provinces[x]).filter(p => p.owner === civ.id && p.settlement).sort((x, y) => y.settlement.tier - x.settlement.tier || y.pop.civilians - x.pop.civilians)[0]?.id ?? null;

// one look at the situation by the commander
function think(state, civ, a) {
  const s = a.stance, P = state.provinces;
  const say = (text) => { if (s.said !== text) { s.said = text; log(state, civ.id, text); } };
  switch (s.kind) {
    case 'defend': case 'patrol': {
      const reg = region(state, civ, s.prov);
      const t = target(state, civ, a, reg);
      if (t && t.ok) { if (go(state, civ, a, t.pid)) say(`The ${a.name} moves to meet the ${t.foes[0].name} in ${P[t.pid].name}.`); return; }
      if (t && !t.ok) { const town = chiefTown(state, civ, reg) ?? s.prov; if (go(state, civ, a, town)) say(`The ${a.name} falls back on ${P[town].name}: the ${t.foes[0].name} is too strong to meet in the field.`); return; }
      if (a.path.length) return;
      if (s.kind === 'defend') { if (!reg.includes(a.prov) || a.prov !== s.prov) go(state, civ, a, s.prov); return; }
      const ring = borderOf(state, civ, s.prov);
      if (!ring.length) return;
      s.i = (s.i + 1) % ring.length;
      go(state, civ, a, ring[s.i]);
      return;
    }
    case 'guard': {
      const route = (s.route || []).filter(x => P[x]);
      const near = [...new Set(route.flatMap(x => [x, ...P[x].neighbors]))];
      const t = target(state, civ, a, near);
      if (t && t.ok) { if (go(state, civ, a, t.pid)) say(`The ${a.name} intercepts the ${t.foes[0].name} near the road at ${P[t.pid].name}.`); return; }
      if (!a.path.length && route.length && !route.includes(a.prov)) go(state, civ, a, route[Math.floor(route.length / 2)]);
      else if (!a.path.length && route.length && a.prov !== route[Math.floor(route.length / 2)]) go(state, civ, a, route[Math.floor(route.length / 2)]);
      return;
    }
    case 'secure': {
      const p = P[s.prov];
      if (a.prov === p.id) { if (!s.held && (p.owner === civ.id || p.occupier === civ.id)) { s.held = true; say(`The ${a.name} holds ${p.name}.`); } return; }
      go(state, civ, a, p.id);
      return;
    }
    case 'relieve': {
      const p = P[s.prov];
      const besieged = (p.siege && atWar(state, p.siege.civ, civ.id)) || hostileIn(state, civ, p.id).length;
      if (!besieged && a.prov === p.id) { say(`${p.name} is relieved; the ${a.name} stays to defend it.`); a.stance = { kind: 'defend', prov: p.id, target: null, risk: s.risk, since: state.day, i: 0 }; return; }
      go(state, civ, a, p.id);
      return;
    }
    case 'hunt': {
      const p = P[s.prov];
      if (!p.threat) { log(state, civ.id, `The hunt is over: the ${a.name} finds nothing left in ${p.name}.`); a.stance = null; return; }
      if (a.men < 100) { log(state, civ.id, `The ${a.name} is too weak to go on hunting in ${p.name}.`); a.stance = null; return; }
      if (a.task?.kind === 'clear') return;
      if (whyNotAssault(state, civ, a, p.id)) return;
      a.task = { kind: 'clear', prov: p.id };
      if (a.prov !== p.id) moveArmy(state, a, p.id);
      return;
    }
    case 'withdraw': {
      if (s.prov == null || hostileIn(state, civ, s.prov).length) s.prov = safeHaven(state, civ, a);
      if (s.prov == null) return;
      if (a.prov === s.prov && !a.path.length) { say(`The ${a.name} has fallen back on ${P[s.prov].name} and stands to defend it.`); a.stance = { kind: 'defend', prov: s.prov, target: null, risk: 'cautious', since: state.day, i: 0 }; return; }
      go(state, civ, a, s.prov);
      return;
    }
    case 'support': {
      const t = state.armies.find(x => x.id === s.target);
      if (!t) { log(state, civ.id, `The ${a.name} has no army left to support; it awaits orders.`); a.stance = null; return; }
      const where = inBattle(state, t) ? t.prov : destOf(t);
      go(state, civ, a, where);
      return;
    }
  }
}

// every few days, each army with a standing order is thought for (after the day's marches)
export function stanceOrders(state) {
  if (state.day % EVERY) return;
  for (const a of state.armies) {
    if (!a.stance || inBattle(state, a) || a.rest > 0) continue;
    think(state, state.civs[a.civ], a);
  }
}
void THREATS;
