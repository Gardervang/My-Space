// One unit of world-building work, as a background worker does it (and as tests can call it
// directly): build one attempt of a world, say whether it can hold its realms, and hand back the
// result without the climate rasters the game never reads.

import { SIZES, geographicCandidate } from './worldgen.js';
import { buildGeography, TOPOLOGIES, WORLD_GEN } from './geography.js';
import { buildGeography as buildGeographyV1 } from './geography_v1.js';
import { geoKey, putBuilt, clearGeoCache } from './geocache.js';

export const slimGeo = (geo) => { const { rain, temp, ...rest } = geo; return rest; };

// job: { seed, size, topology, attempt, gen } → { key, result, valid } (gen 1: { key, geo })
export function runGeoJob(job) {
  const dims = SIZES[job.size] || SIZES.small, topo = TOPOLOGIES[job.topology] ? job.topology : 'continents';
  if (job.gen && job.gen < WORLD_GEN) { // an older world, rebuilt for its save: the map only
    const r = job.gen === 1 ? buildGeographyV1(job.seed, dims, topo, job.attempt) : buildGeography(job.seed, dims, topo, job.attempt, {}, job.gen);
    return { key: geoKey(job.seed, dims, topo, job.attempt, job.gen), geo: r.ok ? r.geo : null };
  }
  const key = geoKey(job.seed, dims, topo, job.attempt);
  const r = buildGeography(job.seed, dims, topo, job.attempt);
  if (!r.ok) return { key, result: r, valid: false };
  // the rest of a candidate (realms, deposits, validation) is quick: run it here on a copy to know
  // whether this attempt counts, so the main thread knows when it has enough
  putBuilt(key, r);
  const c = geographicCandidate(job.seed, null, job.size, topo, job.attempt);
  clearGeoCache();
  return { key, result: { ...r, geo: slimGeo(r.geo) }, valid: !!c.world, score: c.world ? c.world.quality.score : null };
}

// typed arrays inside a result, to move them to the main thread instead of copying
export function transferables(out) {
  const g = out.geo || out.result?.geo;
  if (!g) return [];
  return Object.values(g).filter(v => ArrayBuffer.isView(v)).map(v => v.buffer).filter((b, i, a) => a.indexOf(b) === i);
}
