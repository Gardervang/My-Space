// World building off the main thread. A new world's candidate attempts are built in background
// workers, two at a time in parallel, and handed to the game through geocache.js; the game's own
// (synchronous) newGame then finds them ready and makes exactly the world it would have made alone.
// Loading a save reads its map from the browser's map store, or rebuilds it in a worker.
// Everything here is an optimisation: if workers or storage are unavailable, the game builds the
// world itself as before.

import { SIZES, GEO_CANDIDATES, GEO_ATTEMPTS } from '../sim/worldgen.js';
import { TOPOLOGIES, WORLD_GEN } from '../sim/geography.js';
import { geoKey, putBuilt, putGeo } from '../sim/geocache.js';
import { slimGeo } from '../sim/geojob.js';

const TIMEOUT = 90000;

function makeWorkers(n) {
  if (typeof Worker === 'undefined') return null;
  try {
    const ws = [];
    for (let i = 0; i < n; i++) ws.push(new Worker(new URL('../sim/geoworker.js', import.meta.url), { type: 'module' }));
    return ws;
  } catch (e) { return null; }
}
let nextId = 1;
function run(w, job) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    const done = (fn, v) => { clearTimeout(t); w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); fn(v); };
    const onMsg = (e) => { if (e.data.id !== id) return; e.data.error ? done(reject, new Error(e.data.error)) : done(resolve, e.data.out); };
    const onErr = (e) => { e.preventDefault?.(); done(reject, new Error(e.message || 'worker failed')); };
    const t = setTimeout(() => done(reject, new Error('worker timed out')), TIMEOUT);
    w.addEventListener('message', onMsg); w.addEventListener('error', onErr);
    w.postMessage({ id, job });
  });
}

// Build the attempts a new world will need, in parallel. Resolves true when they are ready, false
// when the game should build the world itself. onProgress(attemptsDone, validFound).
export async function prebuildWorld(seed, size, topology, onProgress) {
  if (!TOPOLOGIES[topology]) return false;
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
  const ws = makeWorkers(Math.max(1, Math.min(GEO_CANDIDATES, cores)));
  if (!ws) return false;
  let attempt = 0, valid = 0;
  try {
    while (valid < GEO_CANDIDATES && attempt < GEO_ATTEMPTS) {
      const batch = [];
      for (const w of ws) if (attempt < GEO_ATTEMPTS) batch.push(run(w, { seed, size, topology, attempt: attempt++, gen: WORLD_GEN }));
      for (const out of await Promise.all(batch)) { putBuilt(out.key, out.result); if (out.valid) valid++; }
      onProgress?.(attempt, valid);
    }
    return true;
  } catch (e) {
    console.warn('World building in the background failed; building here instead.', e);
    return false;
  } finally { ws.forEach(w => w.terminate()); }
}

// ------------------------------------------------------------------ the map store (IndexedDB)
// The rasters of the last few worlds played, so loading a save does not rebuild its map.
const DB = 'aos-maps', STORE = 'geo', KEEP = 3;
function openDb() {
  return new Promise((resolve) => {
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(null);
      rq.onblocked = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}
async function idbGet(key) {
  const db = await openDb(); if (!db) return null;
  return new Promise((resolve) => {
    try {
      const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      rq.onsuccess = () => { resolve(rq.result ? rq.result.geo : null); db.close(); };
      rq.onerror = () => { resolve(null); db.close(); };
    } catch (e) { resolve(null); }
  });
}
async function idbPut(key, geo) {
  const db = await openDb(); if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
    st.put({ geo, t: Date.now() }, key);
    // keep only the most recent few
    const all = [];
    st.openCursor().onsuccess = (e) => {
      const cur = e.target.result;
      if (cur) { all.push([cur.key, cur.value.t]); cur.continue(); return; }
      all.sort((a, b) => b[1] - a[1]).slice(KEEP).forEach(([k]) => st.delete(k));
    };
    tx.oncomplete = tx.onerror = () => db.close();
  } catch (e) { db.close(); }
}

const genOf = (m) => (m.worldGen >= 2 ? Math.min(m.worldGen, WORLD_GEN) : 1); // the generator that made the world
const metaKey = (m) => {
  const topo = TOPOLOGIES[m.topology] ? m.topology : 'continents';
  return geoKey(m.seed, SIZES[m.mapSize || 'standard'] || SIZES.small, topo, m.worldAttempt || 0, genOf(m));
};
const isGeographic = (m) => m && m.topology && m.topology !== 'classic';

// remember the map of a world just made or loaded
export function storeGeo(state, geo) {
  if (!isGeographic(state) || !geo) return;
  idbPut(metaKey(state), slimGeo(geo)).catch(() => {});
}

// before loading a save: find its map in the store, or build it in a worker
export async function prepareGeo(meta) {
  if (!isGeographic(meta)) return;
  const key = metaKey(meta);
  const stored = await idbGet(key).catch(() => null);
  if (stored) { putGeo(key, stored); return; }
  const ws = makeWorkers(1);
  if (!ws) return;
  try {
    const out = await run(ws[0], { seed: meta.seed, size: meta.mapSize || 'standard', topology: meta.topology, attempt: meta.worldAttempt || 0, gen: genOf(meta) });
    const geo = out.geo || (out.result && out.result.ok ? out.result.geo : null);
    if (geo) { putGeo(key, geo); idbPut(key, geo).catch(() => {}); }
  } catch (e) { console.warn('Map rebuild in the background failed; rebuilding here instead.', e); }
  finally { ws[0].terminate(); }
}
