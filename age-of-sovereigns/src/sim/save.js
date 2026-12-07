// Save/load (ch. 28): all persistent state, including hidden truths and RNG streams.
// The raster map is regenerated from the seed and checked against the saved province count.

import { hashString } from './rng.js';
import { attachGeo, migrate } from './sim.js';
import { OLD_CLASS, VOCATIONS_VERSION } from './sites.js';
import { GOODS } from './data.js';
import { placeCrystals } from './worldgen.js';
import { syncGranary } from './supply.js';

export function serialize(state) {
  return JSON.stringify(state, (k, v) => (k.startsWith('_') ? undefined : v));
}

export function stateHash(state) {
  return hashString(serialize(state)).toString(16).padStart(8, '0');
}

// Saves from before the fantasy classes: scholars became mages, engineers rogues, physicians priests.
// Since v1.6 Engineer is a class of its own: saves that already know it are left alone.
function migrateClasses(state) {
  if ((state.vocations || 0) >= VOCATIONS_VERSION) return;
  state.vocations = VOCATIONS_VERSION;
  const fix = (id) => OLD_CLASS[id] || id;
  const fixC = (c) => {
    c.profession = fix(c.profession);
    const p = {}; for (const [k, v] of Object.entries(c.prof || {})) { const n = fix(k); p[n] = Math.max(p[n] || 0, v); } c.prof = p;
  };
  for (const c of state.characters || []) fixC(c);
  for (const civ of state.civs || []) {
    for (const c of civ.hall || []) fixC(c);
    if (civ.classesOpen) civ.classesOpen = civ.classesOpen.map(fix);
    if (civ.rulerClass) civ.rulerClass = fix(civ.rulerClass);
    for (const r of civ.rulers || []) if (r.cls) r.cls = fix(r.cls);
  }
}
// Saves from before the specialized resources: empty stocks and books for the new goods, crystal veins placed.
function migrateGoods(state) {
  for (const civ of state.civs || []) for (const g of GOODS) {
    if (civ.stock[g] == null) civ.stock[g] = 0;
    if (civ.ledger) { if (civ.ledger.opening[g] == null) civ.ledger.opening[g] = civ.stock[g]; civ.ledger.flows[g] ||= {}; }
  }
  if ((state.provinces || []).some(p => p.deposits && p.deposits.mana == null)) placeCrystals(state.seed, state.provinces);
  // saves from before bronze: an old iron seam counts as copper too, so existing mines keep working
  for (const p of state.provinces || []) if (p.deposits && p.deposits.copper == null) { p.deposits.copper = p.deposits.iron || 0; p.deposits.tin = false; }
  // saves from before NOD-01: the realm's food lies in the capital's granary until the first carriage
  for (const civ of state.civs || []) if (!civ.granary) syncGranary(state, civ);
}
export function deserialize(json) {
  const state = JSON.parse(json);
  if (!state || ![1, 2, 3, 4, 5].includes(state.version) || !Array.isArray(state.provinces)) throw new Error('Not an Age of Sovereigns save');
  migrate(state);
  migrateClasses(state);
  migrateGoods(state);
  const geo = attachGeo(state);
  return { state, geo };
}
