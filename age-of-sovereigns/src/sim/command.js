// CMB-01 · Commanders, battlefield formations and the command delay (GDD v1.7 ch. 16).
//
// Commanders use the ordinary character sheet; there is no separate list of commander stats.
// Leadership comes from CHA and WIS, strategy (the best of the martial callings: warrior, paladin,
// ranger, death knight) and the Command talents. Tactics, the reading of the field, comes from
// INT, WIS and strategy. Leadership lifts every section's cohesion and softens the shock of a
// broken section; tactics sharpens the blows and shortens the command delay.
//
// The Command talents act in battle: Rally (a broken section shocks the army less), Formation
// Orders (changing formation costs no cohesion), Tactical Assessment (the commander reads the
// enemy's composition when choosing formations), Coordinated Assault (+5% damage), Grand Strategy
// (fatigue costs half), Legendary Command (+10 cohesion).
//
// Formations are chosen by the commander for each section at dawn, from what the section's
// soldiers are trained and equipped for; with Tactical Assessment or tactics 6+ the commander also
// answers what the enemy fields. An army with no commander still forms up, by drill alone.
// A section that changes formation loses 5 cohesion.
//
// The command delay: a new battle plan ordered while the battle rages takes effect after a delay,
// one day at reference, shortened by tactics (to a quarter day at best). Pausing does not shorten
// it; there is no per-regiment control.
import { skill } from './professions.js';
import { hasTalent } from './talents.js';
import { has } from './sim.js';
import { log } from './sim.js';

export const COMMAND = {
  martial: ['warrior', 'paladin', 'ranger', 'death_knight'],
  delayRounds: 4, minDelay: 1, delayPerTactic: 0.035,
  leadCoh: 0.5, leadShock: 0.25, tacticDamage: 0.01, readAt: 6,
  roleChange: 5, battleXp: { win: 60, other: 30 }, woundRisk: 0.08,
};

export const FORMATIONS = {
  line:        { label: 'Line', desc: 'The ordinary battle line: no strength, no weakness.' },
  shield_wall: { label: 'Shield wall', desc: 'Frontal missile protection (+25% shield); weak against flanking and area fire.', shield: 0.25, flankTaken: 1.3, areaTaken: 1.15 },
  pike:        { label: 'Pike formation', desc: 'Braced against charges and large attackers (brace ×1.5); vulnerable flanks.', brace: 1.5, flankTaken: 1.3, out: 0.95 },
  loose:       { label: 'Loose formation', desc: 'Less exposed to area fire (×0.6); weaker against a concentrated assault.', areaTaken: 0.6, meleeTaken: 1.15, cohLoss: 1.1 },
  wedge:       { label: 'Wedge', desc: 'Breakthrough and charge: +10% damage, its blows wear down enemy cohesion faster; easily disrupted.', out: 1.1, shatter: 1.2, taken: 1.1 },
  square:      { label: 'Defensive square', desc: 'Protection from every side: no flank bonus against it, charges blunted; little reach.', flankTaken: 1 / 1.3, chargeTaken: 0.5, out: 0.85 },
  skirmish:    { label: 'Skirmish formation', desc: 'Harassment: +10% evasion; poor in sustained melee.', evasion: 0.1, meleeOut: 0.8 },
  dispersed:   { label: 'Dispersed casters', desc: 'Support line spread out: less exposed to area fire (×0.6).', areaTaken: 0.6 },
};

for (const [k, v] of Object.entries(FORMATIONS)) v.key = k;
const char = (state, id) => (id == null ? null : state.characters.find(c => c.id === id) || null);
export const commanderOf = (state, a) => { const c = char(state, a.commander); return c && c.health !== 'dead' && c.civ === a.civ ? c : null; };
export const strategy = (c) => Math.max(0, ...COMMAND.martial.map(k => skill(c, k)));
const commandTalents = (c) => (c.talents || []).filter(t => t.startsWith('command_')).length;
// leadership and tactics, 0–20
export function leadership(c) {
  if (!c) return 0;
  const v = (c.attrs.cha + c.attrs.wis - 20) / 2 + strategy(c) * 0.6 + 1.5 * commandTalents(c);
  return Math.max(0, Math.min(20, Math.round(v * 10) / 10));
}
export function tactics(c) {
  if (!c) return 0;
  const v = (c.attrs.int + c.attrs.wis - 20) / 2 + strategy(c) * 0.6 + (hasTalent(c, 'command_c') ? 2 : 0);
  return Math.max(0, Math.min(20, Math.round(v * 10) / 10));
}
export const delayRounds = (c) => Math.max(COMMAND.minDelay, Math.round(COMMAND.delayRounds * (1 - COMMAND.delayPerTactic * tactics(c))));

// The battle effects of the commander of a side (the commander of its largest army).
export function commandEffects(state, armies) {
  const big = [...armies].sort((x, y) => (y.men + y.dead) - (x.men + x.dead))[0];
  const c = big ? commanderOf(state, big) : null;
  const L = leadership(c), T = tactics(c);
  return {
    c, name: c ? c.name : null, lead: L, tac: T,
    coh: COMMAND.leadCoh * L + (hasTalent(c, 'command_f') ? 10 : 0),
    shock: Math.max(0, 1 - COMMAND.leadShock * L / 10) * (hasTalent(c, 'command_a') ? 0.75 : 1),
    dmg: 1 + COMMAND.tacticDamage * T + (hasTalent(c, 'command_d') ? 0.05 : 0),
    fatigue: hasTalent(c, 'command_e') ? 0.5 : 1,
    reads: !!c && (T >= COMMAND.readAt || hasTalent(c, 'command_c')),
    freeChange: hasTalent(c, 'command_b'),
  };
}

// ------------------------------------------------------------------ appointment
export function whyNotCommand(state, civ, a, charId) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  if (charId == null) return a.commander == null ? 'No commander to relieve' : null;
  const c = state.characters.find(x => x.id === charId && x.civ === civ.id);
  if (!c || c.health === 'dead') return 'No such character';
  if (a.commander === charId) return 'Already in command';
  if (c.status !== 'home') return `${c.name} is away`;
  if (Object.values(civ.posts || {}).includes(charId)) return `${c.name} holds a court office`;
  if (c.health !== 'healthy') return `${c.name} is not fit to command`;
  return null;
}
export function setCommander(state, civ, a, charId) {
  const old = char(state, a.commander);
  if (old && old.status === 'command') old.status = 'home';
  a.commander = charId ?? null;
  const c = char(state, charId);
  if (c) { c.status = 'command'; log(state, civ.id, `${c.name} takes command of the ${a.name}.`); }
  return c;
}
// Commanders whose army is gone go home.
export function syncCommanders(state) {
  const held = new Set(state.armies.map(a => a.commander).filter(x => x != null));
  for (const c of state.characters) if (c.status === 'command' && !held.has(c.id)) c.status = 'home';
  for (const a of state.armies) if (a.commander != null && !commanderOf(state, a)) a.commander = null;
}
// AI realms (and nobody else) fill empty commands with their best available leader.
export function aiCommanders(state, civ) {
  const free = state.characters.filter(c => c.civ === civ.id && !whyNotCommand(state, civ, { civ: civ.id, commander: null }, c.id) && COMMAND.martial.some(k => skill(c, k) > 0));
  free.sort((x, y) => leadership(y) + tactics(y) - leadership(x) - tactics(x) || x.id - y.id);
  for (const a of state.armies.filter(x => x.civ === civ.id && x.commander == null).sort((x, y) => y.men - x.men)) {
    const c = free.shift();
    if (!c) break;
    setCommander(state, civ, a, c.id);
  }
}

// ------------------------------------------------------------------ plan orders under fire
export function orderPlan(state, a, plan, battle) {
  if (!battle) { a.plan = plan; a.planOrder = null; return { now: true }; }
  if (a.plan === plan) { a.planOrder = null; return { now: true }; }
  const due = (battle.round || 0) + delayRounds(commanderOf(state, a));
  a.planOrder = { plan, due };
  return { now: false, due };
}

// ------------------------------------------------------------------ formations
// Each section's formation, chosen at dawn from its soldiers' training (and, if the commander reads
// the field, from the enemy). `g` is the section's [{f, n}]; `foe` a summary of the enemy side.
export function chooseFormation(civ, g, foe, plan, reads, support = false) {
  const n = g.reduce((s, x) => s + x.n, 0);
  if (!n) return 'line';
  const share = (fn) => g.reduce((s, x) => s + (fn(x.f) ? x.n : 0), 0) / n;
  if (support) return share(f => f.k === 'battle_mages') >= 0.2 && reads && foe.area > 0.05 ? 'dispersed' : 'line';
  const mounted = share(f => f.P.mounted), braced = share(f => (f.P.brace || 0) >= 0.8), shields = share(f => (f.P.shield || 0) >= 0.4);
  const heavy = share(f => (f.P.armour || 0) >= 0.4), light = share(f => (f.P.evasion || 0) >= 0.08 || !!f.P.ranged), mindless = share(f => f.P.mindless);
  if (mindless >= 0.5) return 'line'; // the dead keep no drill
  if (reads) {
    if (foe.area >= 0.12) return 'loose';
    if (foe.mounted >= 0.15) { if (braced >= 0.4) return 'pike'; if (has(civ, 'drill_regulations')) return 'square'; }
    if (foe.ranged >= 0.25 && shields >= 0.4) return 'shield_wall';
  }
  if (mounted >= 0.5 && plan !== 'withdraw') return 'wedge';
  if (braced >= 0.5) return 'pike';
  if (heavy >= 0.5 && plan === 'assault') return 'wedge';
  if (shields >= 0.5) return 'shield_wall';
  if (light >= 0.6) return 'skirmish';
  return 'line';
}
