// Cryomancy: frost magic. The cold answers freely in winter (December to February) and on cold land
// (tundra and mountains): there its spells cost no crystals at all. Elsewhere they cost mana.
// Its spells live in magic.js; this module keeps the cold itself:
//   frozen        Frostbite locks an enemy army in ice: it cannot march for a month (war.js tickArmies)
//   ice road      an army marches twice as fast for two months (war.js stepDays)
//   winter stores a realm's granaries keep: food spoils at a quarter of the rate for a year (sim.js)
//   deep winter   an unnatural winter on enemy land for four months: farms fail, armies there freeze
//                 and lose men, the people are miserable
//   killing frost the price: frost spells cast on the land may bring a killing frost to the fields
//                 around, whoever owns them (your own included): farms yield a quarter less for three
//                 months. Frost puts out wildfires (pyro.js).
// State: a.frozen (day), a.iceRoad (day), civ.winterStores (day), p.deepWinter {until, by},
// killing frost as province modifiers.

import { log, dateOf } from './sim.js';
import { atWar, killFrom } from './war.js';
import { rand } from './rng.js';
import { douse } from './pyro.js';
import { shelter } from './fortune.js';

export const FROST = {
  cold: ['tundra', 'mountains'],
  frozenDays: 30, iceRoadDays: 60, iceRoad: 0.5, storesDays: 365, storesSpoil: 0.25,
  biteShare: 0.1, biteMorale: 10,
  winterDays: 120, winterFarm: -50, winterHappy: -3, winterLoss: 0.03, winterMorale: 5,
  killChance: 0.35, killFarm: -25, killDays: 90,
};

const R = (state) => rand(state, 'frost');
export const isWinter = (state) => { const m = dateOf(state.day).month; return m === 11 || m <= 1; };
export const coldLand = (p) => !!p && FROST.cold.includes(p.terrain);
// the cold answers freely in winter and on cold land
export const freeCold = (state, p) => isWinter(state) || coldLand(p);
export const frozen = (state, a) => !!(a && a.frozen && a.frozen > state.day);
export const iceRoad = (state, a) => !!(a && a.iceRoad && a.iceRoad > state.day);
export const deepWinter = (state, p) => !!(p && p.deepWinter && p.deepWinter.until > state.day);
export const storesKeep = (state, civ) => (civ.winterStores && civ.winterStores > state.day ? FROST.storesSpoil : 1);

// the price of frost: the fields around may freeze, whoever owns them
export function killingFrost(state, pid) {
  const hit = [];
  for (const q of state.provinces[pid].neighbors) {
    const p = state.provinces[q];
    if (p.owner == null || R(state) >= FROST.killChance * shelter(state.civs[p.owner])) continue;
    const owner = state.civs[p.owner];
    (owner.mods ||= []).push({ key: 'b_farm', amt: FROST.killFarm, until: state.day + FROST.killDays, prov: p.id, src: 'Killing frost' });
    log(state, owner.id, `A killing frost lies on the fields of ${p.name}.`);
    hit.push(p.id);
  }
  return hit;
}

export function bringWinter(state, civ, p) {
  const foe = p.owner;
  const area = [p.id, ...p.neighbors.filter(n => state.provinces[n].owner === foe)];
  for (const q of area) { state.provinces[q].deepWinter = { until: state.day + FROST.winterDays, by: civ.id }; douse(state, q); }
  return area;
}

export function monthlyFrost(state) {
  for (const p of state.provinces) {
    if (!deepWinter(state, p)) continue;
    for (const a of state.armies) {
      if (a.prov !== p.id || a.men <= 0 || a.civ === p.deepWinter.by) continue;
      killFrom(state, a, 'men', Math.min(a.men, Math.max(1, Math.floor(a.men * FROST.winterLoss))));
      a.morale = Math.max(0, (a.morale ?? 100) - FROST.winterMorale);
    }
  }
  for (const civ of state.civs) {
    if (civ.mods) civ.mods = civ.mods.filter(m => m.src !== 'Deep winter');
    for (const p of state.provinces) {
      if (p.owner !== civ.id || !deepWinter(state, p)) continue;
      (civ.mods ||= []).push({ key: 'b_farm', amt: FROST.winterFarm, until: state.day + 40, prov: p.id, src: 'Deep winter' });
      civ.mods.push({ key: 'happiness', amt: FROST.winterHappy, until: state.day + 40, prov: p.id, src: 'Deep winter' });
    }
  }
}

// rival courts freeze invaders in their tracks and bring winter on enemy towns
export function aiFrost(state, civ, castSpell) {
  if (!civ.ai || !civ.known.cryomancy || R(state) > 0.4) return;
  for (const a of state.armies) {
    const p = state.provinces[a.prov];
    if (a.men >= 1000 && atWar(state, civ.id, a.civ) && (p.owner === civ.id || p.neighbors.some(n => state.provinces[n].owner === civ.id)) && !frozen(state, a)) {
      if (!castSpell(state, civ, 'frostbite', { army: a.id })) return;
    }
  }
  if (civ.known.deep_winter) {
    const t = state.provinces.find(p => p.settlement && p.owner != null && atWar(state, civ.id, p.owner) && !deepWinter(state, p) && p.neighbors.some(n => state.provinces[n].owner === civ.id));
    if (t && !castSpell(state, civ, 'deep_winter', { prov: t.id })) return;
  }
  if (civ.stock.food > 120000 && !(civ.winterStores > state.day)) {
    const town = state.provinces[civ.capital];
    if (town && town.owner === civ.id) castSpell(state, civ, 'winter_stores', { prov: town.id });
  }
}
