// Save/load (ch. 28): all persistent state, including hidden truths and RNG streams.
// The raster map is regenerated from the seed and checked against the saved province count.

import { hashString } from './rng.js';
import { attachGeo, migrate } from './sim.js';

export function serialize(state) {
  return JSON.stringify(state, (k, v) => (k.startsWith('_') ? undefined : v));
}

export function stateHash(state) {
  return hashString(serialize(state)).toString(16).padStart(8, '0');
}

export function deserialize(json) {
  const state = JSON.parse(json);
  if (!state || ![1, 2, 3, 4, 5].includes(state.version) || !Array.isArray(state.provinces)) throw new Error('Not an Age of Sovereigns save');
  migrate(state);
  const geo = attachGeo(state);
  return { state, geo };
}
