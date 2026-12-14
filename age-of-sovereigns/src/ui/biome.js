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
  // LOR-01: the land's own biome where it has a look of its own
  rainwood:   { label: 'Temperate rainforest', terrain: 'forest', tone: [30, 62, 40] },
  jungle:     { label: 'Jungle',          terrain: 'forest',    tone: [36, 80, 34] },
  mangrove:   { label: 'Mangrove coast',  terrain: 'marsh',     tone: [50, 76, 58] },
  bamboo:     { label: 'Bamboo highlands', terrain: 'forest',   tone: [96, 118, 50] },
  savanna:    { label: 'Savanna',         terrain: 'plains',    tone: [168, 142, 72] },
  fjord:      { label: 'Fjord coast',     terrain: 'hills',     tone: [92, 102, 96] },
  muskeg:     { label: 'Muskeg',          terrain: 'marsh',     tone: [76, 80, 56] },
  glacier:    { label: 'Glacier',         terrain: 'mountains', tone: [196, 208, 216] },
  badlands:   { label: 'Badlands',        terrain: 'hills',     tone: [154, 104, 76] },
  karst:      { label: 'Karst hills',     terrain: 'hills',     tone: [142, 140, 120] },
  mesa:       { label: 'Mesa country',    terrain: 'desert',    tone: [180, 116, 76] },
  saltflat:   { label: 'Salt flats',      terrain: 'desert',    tone: [214, 208, 188] },
  saltmarsh:  { label: 'Salt marsh',      terrain: 'marsh',     tone: [102, 112, 90] },
  volcanic:   { label: 'Volcanic land',   terrain: 'mountains', tone: [70, 60, 54] },
  deadland:   { label: 'Dead land',       terrain: 'plains',    tone: [96, 92, 84] },
};
// the land's biome (land.js) -> how it looks; the rest keep the climate's look below
const LAND_LOOK = {
  old_growth: 'rainwood', lowland_jungle: 'jungle', cloud_forest: 'jungle', monsoon_forest: 'jungle',
  mangrove_coast: 'mangrove', bamboo_highlands: 'bamboo', savanna: 'savanna', fjord_coast: 'fjord', muskeg: 'muskeg',
  glacier: 'glacier', badlands: 'badlands', karst_hills: 'karst', mesa_country: 'mesa', salt_flats: 'saltflat',
  salt_marsh: 'saltmarsh', heath_moor: 'heath', ash_slopes: 'volcanic', lava_fields: 'volcanic', geyser_basin: 'volcanic',
  ash_waste: 'deadland', glass_scar: 'deadland',
};

function hash(a, b) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// t: 0 in the far north, 1 in the far south
export function biomeOf(p, mapH, seed) {
  const own = p.land && LAND_LOOK[p.land.biome];
  if (own) return own;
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
