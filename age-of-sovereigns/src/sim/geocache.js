// A hand-over point for worlds built elsewhere (in background workers, or read back from the
// browser's map store). The generator is a pure function of (seed, size, shape, attempt), so a
// result built in a worker is exactly the one the main thread would have built: buildGeography and
// geographicGeo look here first and only compute what is missing. Nothing here is ever required.

const built = new Map(), geos = new Map();

// gen: the world generator that made the world (geography.js WORLD_GEN)
export const geoKey = (seed, dims, topology, attempt, gen = 3) => `${gen}|${seed}|${dims.w}x${dims.h}x${dims.provinces}|${topology}|${attempt}`;

// a whole buildGeography result (success or failure) for one attempt
export function putBuilt(key, result) { built.set(key, result); }
export function takeBuilt(key) {
  const r = built.get(key);
  if (!r) return null;
  // later steps (realms, deposits) write into the provinces: every reader gets its own copy
  return r.ok ? { ...r, provinces: structuredClone(r.provinces) } : r;
}
export const hasBuilt = (key) => built.has(key);

// just the raster of a world, for loading a save
export function putGeo(key, geo) { geos.set(key, geo); }
export function getGeo(key) { return geos.get(key) || (built.get(key)?.ok ? built.get(key).geo : null); }

export function clearGeoCache() { built.clear(); geos.clear(); }
