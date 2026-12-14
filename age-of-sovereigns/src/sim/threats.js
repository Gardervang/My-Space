// Local threats left alone do not stay small. Bandits recruit, wolf packs breed; every month an
// uncleared camp or pack grows, raids the settlements around it, and when it is strong enough a
// band splits off into the next empty land. A bandit camp that grows large becomes a brigand
// stronghold. Restless spirits belong to their ruin and do not grow. Own random stream: 'threats'.

import { rand } from './rng.js';
import { post, log } from './sim.js';
import { THREATS } from './data.js';
import { EPOCH } from './ages.js';

export const GROWTH = {
  bandits:  { grow: 0.009, cap: 650, raidAt: 350, spreadAt: 550, becomes: 'brigands' },
  brigands: { grow: 0.004, cap: 800, raidAt: 350, spreadAt: 750 },
  wolves:   { grow: 0.007, cap: 550, raidAt: 300, spreadAt: 500, eats: true },
  // the later ages (ages.js): monsters breed and eat, covens and wyrms take gold
  beasts:   { grow: 0.008, cap: 700, raidAt: 350, spreadAt: 650, eats: true },
  coven:    { grow: 0.005, cap: 750, raidAt: 400, spreadAt: 700 },
  wyrm:     { grow: 0.003, cap: 1100, raidAt: 500, spreadAt: Infinity },
  deathless: { grow: 0.012, cap: 1500, raidAt: 250, spreadAt: 600 },
  demons:   { grow: 0.015, cap: 1600, raidAt: 250, spreadAt: 650 }, // a torn Veil (infernal.js)
  raidChance: 1 / 5000,     // per point of strength each month: 800 strong ≈ 16%
  walls: 0.5,               // towns and larger are raided half as often
  spreadChance: 0.025,       // a month, once strong enough
  hateMonths: 3, hate: -6,  // a raided province is unhappy for a while
};

export function growthOf(p) { return p.threat ? GROWTH[p.threat.kind] || null : null; }

// A rough monthly forecast for the interface.
export function threatForecast(p) {
  const g = growthOf(p);
  if (!g) return null;
  const s = p.threat.strength;
  return { grow: s >= g.cap ? 0 : Math.round(Math.min(g.cap - s, Math.max(3, s * g.grow))), raids: s >= g.raidAt, chance: Math.min(0.3, s * GROWTH.raidChance), spreads: s >= g.spreadAt, cap: g.cap };
}

export function monthlyThreats(state) {
  if (state.rules && state.rules.noEvents) return; // calibration fixtures: a quiet world
  const R = () => rand(state, 'threats');
  // stable order: a camp spawned this month starts growing next month
  for (const p of state.provinces.filter(q => q.threat)) {
    const g = growthOf(p); if (!g) continue;
    const t = p.threat, label = THREATS[t.kind].label.toLowerCase();
    // 1. growth
    // lairs grow stronger as the world ages
    const cap = Math.round(g.cap * (EPOCH.threatCap[state.age || 1] || 1));
    if (t.strength < cap) t.strength = Math.min(cap, Math.round(t.strength + Math.max(3, t.strength * g.grow)));
    if (g.becomes && t.strength >= cap) {
      t.kind = g.becomes; t.strength = Math.round(t.strength * 0.9);
      if (p.owner !== null || p.neighbors.some(n => state.provinces[n].owner !== null)) log(state, null, `The bandits of ${p.name} have grown into a brigand stronghold.`, true);
      continue;
    }
    // 2. raids on the settlements around (or the one it sits in)
    if (t.strength >= g.raidAt) {
      const targets = [p.id, ...p.neighbors].map(id => state.provinces[id]).filter(q => q.settlement && q.owner !== null && q.pop);
      if (targets.length && R() < Math.min(0.3, t.strength * GROWTH.raidChance)) {
        const q = targets[Math.floor(R() * targets.length)];
        if (!(q.settlement.tier >= 2 && R() < GROWTH.walls)) raid(state, p, q, label);
      }
    }
    // 3. a band splits off into empty land next door
    if (t.strength >= g.spreadAt && R() < GROWTH.spreadChance) {
      // only into wild, unclaimed land with no other camp or pack beside it
      const free = p.neighbors.map(id => state.provinces[id]).filter(q => !q.threat && !q.settlement && !q.ruin && q.owner === null && q.minor == null &&
        !q.neighbors.some(n => n !== p.id && state.provinces[n].threat));
      if (free.length) {
        const q = free[Math.floor(R() * free.length)];
        const kind = t.kind === 'brigands' ? 'bandits' : t.kind;
        const word = { wolves: 'Wolves', beasts: 'Monsters', coven: 'Sorcerers', deathless: 'The Deathless', demons: 'Demons' }[t.kind] || 'Outlaws';
        const s = Math.round(t.strength / 3);
        q.threat = { kind, strength: s };
        t.strength -= s;
        const owner = q.owner;
        log(state, owner, `${word} from ${p.name} have spread into ${q.name}.`, owner === null);
      }
    }
  }
}

function raid(state, from, q, label) {
  const civ = state.civs[q.owner], t = from.threat, wolves = !!GROWTH[t.kind]?.eats;
  const notes = [];
  if (wolves) {
    const food = Math.min(civ.stock.food, Math.round(t.strength * 5));
    if (food > 0) { post(civ, 'food', -food, 'raids', q.id); notes.push(`${food.toLocaleString('en')} food`); }
  } else {
    const gold = Math.min(civ.stock.gold, Math.round(t.strength * 0.03));
    if (gold > 0) { post(civ, 'gold', -gold, 'raids'); notes.push(`${gold} gold`); }
    const goods = Math.min(civ.stock.civgoods, Math.round(t.strength * 0.02));
    if (goods > 0) { post(civ, 'civgoods', -goods, 'raids'); notes.push(`${goods} goods`); }
  }
  const dead = Math.min(q.pop.civilians, Math.round(t.strength / (wolves ? 90 : 60))); // most flee; a few are killed
  if (dead > 0) { q.pop.civilians -= dead; civ.stats.deaths += dead; notes.push(`${dead} people killed`); }
  (civ.mods ||= []).push({ key: 'happiness', amt: GROWTH.hate, until: state.day + GROWTH.hateMonths * 30, prov: q.id, src: 'Raided' });
  civ.lastRaid = { day: state.day, prov: q.id, from: from.id };
  log(state, civ.id, `${{ wolves: 'Wolves', beasts: 'Monsters', coven: 'Sorcerers', wyrm: 'The wyrm', deathless: 'The Deathless', demons: 'Demons' }[t.kind] || 'Raiders'} from the ${label} in ${from.name} struck ${q.name}${notes.length ? ': ' + notes.join(', ') : ''}. Clear them before they grow stronger.`);
}
