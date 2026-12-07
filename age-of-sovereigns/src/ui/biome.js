// Climate sub-biomes: purely how the land looks. Each terrain varies with latitude (the north is
// cold, the south dry) and a little per-province chance, so the map reads as one continent with
// a climate rather than five flat colours. The simulation never sees these.

export const BIOMES = {
  tundra:     { label: 'Tundra meadow',   terrain: 'plains',    tone: [122, 122, 104] },
  grassland:  { label: 'Grassland',       terrain: 'plains',    tone: [98, 104, 62] },
  steppe:     { label: 'Dry steppe',      terrain: 'plains',    tone: [140, 122, 76] },
  taiga:      { label: 'Pine taiga',      terrain: 'forest',    tone: [38, 60, 50] },
  broadleaf:  { label: 'Broadleaf woods', terrain: 'forest',    tone: [58, 80, 42] },
  heath:      { label: 'Heath',           terrain: 'hills',     tone: [106, 86, 86] },
  greenhills: { label: 'Green hills',     terrain: 'hills',     tone: [98, 100, 62] },
  dryhills:   { label: 'Dry hills',       terrain: 'hills',     tone: [132, 106, 70] },
  snowpeaks:  { label: 'Snowy peaks',     terrain: 'mountains', tone: [128, 128, 128] },
  crags:      { label: 'Grey crags',      terrain: 'mountains', tone: [116, 110, 100] },
  redrock:    { label: 'Red rock',        terrain: 'mountains', tone: [142, 98, 72] },
  bog:        { label: 'Peat bog',        terrain: 'marsh',     tone: [72, 72, 56] },
  fen:        { label: 'Reed fen',        terrain: 'marsh',     tone: [64, 86, 64] },
  // WGN-01: dry and frozen land
  dunes:      { label: 'Sand sea',        terrain: 'desert',    tone: [184, 156, 102] },
  stony:      { label: 'Stony desert',    terrain: 'desert',    tone: [158, 132, 96] },
  oasis:      { label: 'Oasis',           terrain: 'desert',    tone: [150, 150, 92] },
  frost:      { label: 'Frozen tundra',   terrain: 'tundra',    tone: [150, 152, 146] },
  lichen:     { label: 'Lichen barrens',  terrain: 'tundra',    tone: [128, 130, 112] },
};

function hash(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// t: 0 in the far north, 1 in the far south
export function biomeOf(p, mapH, seed) {
  // a geography-first world knows its own climate (temp 0 cold … 100 hot)
  const t = p.temp != null ? p.temp / 100 + (hash(seed, p.id) - 0.5) * 0.1 : p.ly / mapH + (hash(seed, p.id) - 0.5) * 0.24;
  switch (p.terrain) {
    case 'desert': return p.oasis ? 'oasis' : (p.rain ?? 20) < 12 || hash(seed + 1, p.id) < 0.4 ? 'dunes' : 'stony';
    case 'tundra': return t < 0.08 ? 'frost' : 'lichen';
    case 'plains': return t < 0.2 ? 'tundra' : t > 0.72 ? 'steppe' : 'grassland';
    case 'forest': return t < 0.4 ? 'taiga' : 'broadleaf';
    case 'hills': return t < 0.3 ? 'heath' : t > 0.7 ? 'dryhills' : 'greenhills';
    case 'mountains': return t < 0.45 ? 'snowpeaks' : t > 0.72 ? 'redrock' : 'crags';
    case 'marsh': return t < 0.42 ? 'bog' : 'fen';
    default: return 'grassland';
  }
}

export function biomeLabel(state, p, geo) {
  return BIOMES[biomeOf(p, geo ? geo.h : 400, state.seed)].label;
}
