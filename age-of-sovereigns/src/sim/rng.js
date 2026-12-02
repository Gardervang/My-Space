// Deterministic random streams (GDD invariant: "Determinism — separate seeded RNG
// streams per system and entity; the same seed and commands reproduce the same state").
// Every stream is a single uint32 stored in state.rng[name], so saves capture it exactly.

export function hashString(str) {
  // FNV-1a 32-bit
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function streamSeed(seed, name) {
  return hashString(`${seed}:${name}`) || 1;
}

// mulberry32 step on an explicit state value; returns [float, nextState]
function step(s) {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export function rand(state, stream) {
  let s = state.rng[stream];
  if (s === undefined) s = streamSeed(state.seed, stream);
  const [v, next] = step(s);
  state.rng[stream] = next;
  return v;
}

export function randInt(state, stream, lo, hi) {
  return lo + Math.floor(rand(state, stream) * (hi - lo + 1));
}

export function pick(state, stream, arr) {
  return arr[Math.floor(rand(state, stream) * arr.length)];
}

// Local generator for world generation (not stored; worldgen is a pure function of seed).
export function makeLocalRng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => {
    const [v, n] = step(s);
    s = n;
    return v;
  };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}
