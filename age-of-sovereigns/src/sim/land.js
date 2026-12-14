// LGS-01 Living geography: what the land itself is, at three scales.
//
//   environmental family  -> the climate a province shares with its neighbours (12 families)
//   environmental region  -> a named, contiguous stretch of one family ("The Southern Sand Sea")
//   local biome           -> what this province is within its family (dunes, salt flats, ash slopes...)
//   characteristics       -> natural features, development blockers and traces of the old world
//
// The order follows the brief: continuous data first (elevation, warmth, rain, water), then the
// family and biome are read from it, so a biome describes the land rather than inventing it.
// Supernatural conditions (Verdant/Deathly influence, anomalies, ruins) stay a separate layer (env.js).
//
// No modifier stacking. Each phenomenon touches one lever:
//   capacity    -> how many districts of a kind the province holds (farm/forest/quarry/mine/stud slots)
//   habitation  -> how many people the land houses, per people (dwarves like caverns, elves old woods)
//   access      -> what can be built at all (sterile ground, a ward over the hills, a sleeping giant)
//   mood        -> how the townsfolk feel about the place (springs, haunted ground)
// Soil sets the farm capacity once (rich +1, fair 0, thin -1, sterile none); a river already adds
// its own +2 in slotCap and the biome never adds it again.
//
// Everything is generated from the seed and the province data alone, so older saves gain the same
// land when they are loaded.

import { ANCESTRIES, CAPS, TECHS, seaFolk } from './data.js';
import { post, log, has, missingText, settledProvinces } from './sim.js';

// ------------------------------------------------------------------ catalogue
export const FAMILIES = {
  temperate:  { label: 'Temperate heartlands', text: 'Mild, well-watered country: the easiest land to farm and to live in.' },
  boreal:     { label: 'Boreal wilderness',    text: 'Cold conifer forest and thin soil; timber and furs more than grain.' },
  polar:      { label: 'Polar and subpolar',   text: 'Frozen ground and short summers. People survive here more than they prosper.' },
  dry:        { label: 'Dry temperate',        text: 'Scrub and chalk under a dry sky: good stone, grudging fields.' },
  steppe:     { label: 'Great steppes',        text: 'Open grass to the horizon: horses and herds, wind and raiders.' },
  desert:     { label: 'Arid deserts',         text: 'Sand, stone and salt. Water decides everything.' },
  tropical:   { label: 'Tropical seasonal',    text: 'Hot land of wet and dry seasons: savanna and monsoon forest.' },
  rainforest: { label: 'Tropical rainforest',  text: 'Endless green, rich in life and hard to clear.' },
  wetland:    { label: 'Wetland complexes',    text: 'Fen, bog and flooded meadow: fertile once tamed, feverish until then.' },
  mountain:   { label: 'Mountain systems',     text: 'High ground: stone, ore and passes; little room for fields.' },
  volcanic:   { label: 'Volcanic land',        text: 'Fire-born ground: dangerous slopes and the richest ash soil anywhere.' },
  dead:       { label: 'Ecological dead zone', text: 'Land something killed. Nothing grows; people only endure it.' },
};

// soil sets farm capacity once (the only farm lever besides features and blockers)
export const SOILS = {
  rich:    { label: 'Rich',    farm: 1 },
  fair:    { label: 'Fair',    farm: 0 },
  thin:    { label: 'Thin',    farm: -1 },
  sterile: { label: 'Sterile', farm: null, text: 'Nothing will grow in it, now or later.' },
};

// local biomes: forest/quarry capacity, grazing, habitability (all peoples, and per people)
export const BIOMES = {
  // temperate
  meadowland:      { family: 'temperate', label: 'Meadowland',          soil: 'rich', text: 'Deep loam and gentle grass.' },
  river_vale:      { family: 'temperate', label: 'River vale',          soil: 'rich', hab: 5, text: 'A broad valley the river has fed for ages.' },
  broadleaf:       { family: 'temperate', label: 'Broadleaf woodland',  soil: 'fair', habBy: { elf: 10 } },
  downs:           { family: 'temperate', label: 'Rolling downs',       soil: 'fair', graze: true, habBy: { halfling: 10 } },
  // boreal
  taiga:           { family: 'boreal', label: 'Pine taiga',             soil: 'thin', forest: 1, hab: -5 },
  birch_barrens:   { family: 'boreal', label: 'Birch barrens',          soil: 'thin', hab: -5 },
  // polar
  tundra_steppe:   { family: 'polar', label: 'Tundra steppe',           soil: 'thin', graze: true, hab: -5 },
  ice_waste:       { family: 'polar', label: 'Ice waste',               soil: 'sterile', hab: -15, text: 'Ice that never melts.' },
  // dry temperate
  scrubland:       { family: 'dry', label: 'Scrubland',                 soil: 'thin' },
  chalk_downs:     { family: 'dry', label: 'Chalk downs',               soil: 'fair', quarry: 1, graze: true },
  // steppe
  grass_steppe:    { family: 'steppe', label: 'Grass steppe',           soil: 'fair', graze: true, habBy: { centaur: 15, orc: 5, lynari: 10 } },
  salt_steppe:     { family: 'steppe', label: 'Salt steppe',            soil: 'thin', graze: true },
  // desert
  dune_sea:        { family: 'desert', label: 'Dune sea',               soil: 'thin', hab: -10, habBy: { lizardfolk: 15 } },
  stony_desert:    { family: 'desert', label: 'Stony desert',           soil: 'thin', quarry: 1, habBy: { lizardfolk: 10, drakari: 10 } },
  salt_flats:      { family: 'desert', label: 'Salt flats',             soil: 'sterile', quarry: 1, hab: -10, text: 'White crust to the horizon.' },
  oasis_basin:     { family: 'desert', label: 'Oasis basin',            soil: 'fair', hab: 10, text: 'Palms around a spring in the waste.' },
  // tropical seasonal
  savanna:         { family: 'tropical', label: 'Savanna',              soil: 'fair', graze: true, habBy: { centaur: 10, minotaur: 10, lynari: 15 } },
  monsoon_forest:  { family: 'tropical', label: 'Monsoon forest',       soil: 'rich', habBy: { lizardfolk: 10 } },
  // rainforest
  lowland_jungle:  { family: 'rainforest', label: 'Lowland rainforest', soil: 'fair', forest: 1, hab: -5, habBy: { lizardfolk: 15, elf: 5, vashkar: 20 } },
  cloud_forest:    { family: 'rainforest', label: 'Cloud forest',       soil: 'thin', habBy: { elf: 10, vashkar: 10, corvani: 10 } },
  // wetland
  reed_fen:        { family: 'wetland', label: 'Reed fen',              soil: 'fair', habBy: { lizardfolk: 15, goblin: 5, murrik: 10 } },
  peat_bog:        { family: 'wetland', label: 'Peat bog',              soil: 'thin', hab: -5, habBy: { goblin: 5, murrik: 10 } },
  flood_meadow:    { family: 'wetland', label: 'Flood meadow',          soil: 'rich', habBy: { lizardfolk: 10 } },
  // mountain
  alpine_peaks:    { family: 'mountain', label: 'Alpine peaks',         soil: 'thin', quarry: 1, hab: -5, habBy: { dwarf: 5, gnome: 5, corvani: 15 } },
  high_pasture:    { family: 'mountain', label: 'High pasture',         soil: 'thin', graze: true, habBy: { dwarf: 5, minotaur: 10, thurgar: 10 } },
  canyon_lands:    { family: 'mountain', label: 'Canyon lands',         soil: 'thin', quarry: 1 },
  // volcanic
  ash_slopes:      { family: 'volcanic', label: 'Ash slopes',           soil: 'rich', hab: -5, habBy: { drakari: 20 }, text: 'Old ash, the richest soil there is, under a mountain that still smokes.' },
  lava_fields:     { family: 'volcanic', label: 'Lava fields',          soil: 'sterile', quarry: 1, hab: -10, habBy: { drakari: 15 } },
  // dead zones
  ash_waste:       { family: 'dead', label: 'Ash waste',                soil: 'sterile', hab: -15, text: 'Grey dust where the old world burned.' },
  glass_scar:      { family: 'dead', label: 'Glassed scar',             soil: 'sterile', hab: -20, text: 'Ground melted to glass by something no one remembers.' },
  // LOR-01: more lands within the same seven terrains
  heath_moor:      { family: 'temperate', label: 'Heather moorland',    soil: 'thin', graze: true, text: 'Wet upland of heather and bog-cotton under a low sky.' },
  old_growth:      { family: 'temperate', label: 'Temperate rainforest', soil: 'fair', forest: 1, habBy: { elf: 15 }, text: 'Moss-hung giants in endless rain: the greatest trees in the world.' },
  fjord_coast:     { family: 'boreal', label: 'Fjord coast',            soil: 'thin', quarry: 1, habBy: { dwarf: 5 }, text: 'Deep sea-lochs between sheer walls of rock.' },
  muskeg:          { family: 'boreal', label: 'Muskeg',                 soil: 'thin', hab: -5, habBy: { goblin: 5 }, text: 'Sodden moss over frozen ground, black spruce leaning every way.' },
  glacier:         { family: 'mountain', label: 'Glacier',              soil: 'sterile', quarry: 1, hab: -10, text: 'A river of ice grinding down from the peaks, leaving cut stone behind it.' },
  badlands:        { family: 'dry', label: 'Badlands',                  soil: 'thin', quarry: 1, hab: -5, text: 'Gullied clay ridges, red and grey, where rain falls seldom and hard.' },
  karst_hills:     { family: 'dry', label: 'Karst hills',               soil: 'thin', quarry: 1, habBy: { gnome: 10, goblin: 5, murrik: 15, skethari: 10 }, text: 'Limestone riddled with sinkholes, caves and vanishing streams.' },
  mesa_country:    { family: 'desert', label: 'Mesa country',           soil: 'thin', quarry: 1, hab: -5, habBy: { minotaur: 10, drakari: 10 }, text: 'Flat-topped buttes of banded rock above dry washes.' },
  mangrove_coast:  { family: 'tropical', label: 'Mangrove coast',       soil: 'fair', forest: 1, hab: -5, habBy: { lizardfolk: 15, naga: 10 }, text: 'Trees standing in salt water; fish and crabs among the roots.' },
  bamboo_highlands:{ family: 'tropical', label: 'Bamboo highlands',     soil: 'fair', forest: 1, habBy: { halfling: 5 }, text: 'Misty slopes of bamboo that grows a hand\'s breadth a day.' },
  salt_marsh:      { family: 'wetland', label: 'Salt marsh',            soil: 'fair', graze: true, habBy: { naga: 10 }, text: 'Tidal grass where the sea comes in twice a day. Sheep thrive on it.' },
  geyser_basin:    { family: 'volcanic', label: 'Geyser basin',         soil: 'thin', hab: 5, habBy: { gnome: 10, drakari: 10 }, text: 'Boiling springs and steaming vents in coloured rock. Warm all winter.' },
};

// Natural features: opportunities, not percentages. Each opens or widens one lever.
// tier: 1 distinctive, 2 rare, 3 exceptional
export const FEATURES = {
  alluvium:       { label: 'Fertile alluvium',  tier: 1, farm: 1, text: 'Silt from the river\'s floods: one more field.' },
  black_earth:    { label: 'Black earth',       tier: 1, soil: 'rich', text: 'Deep dark soil: the land counts as rich.' },
  grazing:        { label: 'Grazing grounds',   tier: 1, stud: 1, graze: true, text: 'Open grass for herds: one more stud, even off the plains.' },
  game_herds:     { label: 'Game herds',        tier: 1, farm: 1, text: 'Deer, elk or antelope: hunters feed a town like one more field.' },
  fishing:        { label: 'Fishing grounds',   tier: 1, farm: 1, text: 'Rich waters off the shore: one more field\'s worth of food.' },
  clay_beds:      { label: 'Clay beds',         tier: 1, quarry: 1, text: 'Brick clay: one more quarry.' },
  marble:         { label: 'Marble',            tier: 1, quarry: 1, text: 'Fine stone: one more quarry.' },
  healing_herbs:  { label: 'Healing herbs',     tier: 1, mood: 2, text: 'Herb-women and their remedies: townsfolk +2.' },
  ancient_wood:   { label: 'Ancient woodland',  tier: 2, forest: 1, habBy: { elf: 10 }, text: 'Old trees of great size: one more forest district; elves love it.' },
  salt_pans:      { label: 'Salt pans',         tier: 2, quarry: 1, income: { gold: 2, needs: 'quarry' }, text: 'Salt for the markets: one more quarry, and 2 gold a month once one works.' },
  aquifer:        { label: 'Deep aquifer',      tier: 2, aqueduct: true, hab: 5, text: 'Water under the dry ground: an aqueduct may draw on it; +5 habitation.' },
  geothermal:     { label: 'Hot springs',       tier: 2, hab: 10, mood: 1, text: 'Warm water from below: +10 habitation, townsfolk +1.' },
  caverns:        { label: 'Great caverns',     tier: 2, hab: 5, habBy: { dwarf: 15, gnome: 10, goblin: 10, murrik: 15, skethari: 20 }, text: 'Dry caves to live in: +5 habitation, more for the deep peoples.' },
  precious_metal: { label: 'Gold-bearing gravels', tier: 2, income: { gold: 3, needs: 'mine' }, text: 'Gold in the stream beds: 3 gold a month once a mine works here.' },
  sacred_spring:  { label: 'Sacred spring',     tier: 3, mood: 4, text: 'A spring the old peoples held holy: townsfolk +4.' },
  // LOR-01
  wild_horses:    { label: 'Wild horses',       tier: 1, stud: 1, habBy: { centaur: 10 }, text: 'Free herds to catch and break: one more stud.' },
  orchards:       { label: 'Wild orchards',     tier: 1, farm: 1, text: 'Old fruit trees gone wild: one more field\'s worth of food.' },
  bird_cliffs:    { label: 'Bird cliffs',       tier: 1, farm: 1, text: 'Seabirds by the hundred thousand: eggs and fowl, one more field\'s worth.' },
  wildflowers:    { label: 'Wildflower meadows', tier: 1, mood: 1, habBy: { halfling: 5 }, text: 'Bees and blossom from spring to autumn: townsfolk +1.' },
  deep_lake:      { label: 'Deep lake',         tier: 2, farm: 1, hab: 5, text: 'A cold, deep lake: fish for one more field, and water for all (+5 habitation).' },
  waterfall:      { label: 'Great falls',       tier: 2, mood: 2, hab: 5, text: 'A river leaping from the heights: mill-races and wonder, +5 habitation, townsfolk +2.' },
  obsidian:       { label: 'Obsidian flows',    tier: 2, quarry: 1, income: { gold: 1, needs: 'quarry' }, text: 'Black volcanic glass for blades and mirrors: one more quarry, 1 gold a month once one works.' },
  pearl_beds:     { label: 'Pearl and amber shore', tier: 2, habBy: { naga: 10 }, income: { gold: 2, needs: 'market' }, text: 'Pearls in the warm shallows, amber on the cold strand: 2 gold a month once a market trades them.' },
};

// Development blockers: each has a different answer, and clearing is not always right.
// remedy: the work that removes it (cost, days, what it takes with it). No remedy: permanent.
export const BLOCKERS = {
  dense_thicket:   { label: 'Dense thicket',      tier: 1, farm: -2, text: 'Undergrowth too thick to plough: two fewer fields.',
    remedy: { label: 'Clear the thicket', cost: { gold: 60 }, days: 120, loses: ['ancient_wood', 'healing_herbs'], verdant: -15,
      text: 'Fields replace the wood. The old trees and the herbs under them are lost, and the green land recoils.' } },
  wild_beasts:     { label: 'Dangerous wildlife', tier: 1, hab: -10, mood: -2, text: 'Great beasts take herders and children: -10 habitation, townsfolk -2.',
    remedy: { label: 'Hunt them out', cost: { gold: 40 }, troops: 100, days: 60, loses: ['game_herds'], text: 'The beasts are gone, and the game with them.' } },
  shifting_dunes:  { label: 'Shifting dunes',     tier: 1, farm: -1, quarry: -1, text: 'Sand buries fields and pits: one fewer field and quarry.',
    remedy: { label: 'Bind the dunes', cost: { gold: 80, timber: 40 }, days: 360, text: 'Grass and fences hold the sand at last.' } },
  flood_prone:     { label: 'Flood-prone',        tier: 1, farm: -1, hab: -5, text: 'The river takes the low fields every few years: one fewer field, -5 habitation.',
    remedy: { label: 'Raise levees', cost: { gold: 70, stone: 40 }, days: 180, loses: ['alluvium'], text: 'The levees hold, and the floods no longer bring their silt.' } },
  permafrost:      { label: 'Permafrost',         tier: 1, farm: -1, quarry: -1, text: 'Frozen ground a spade\'s depth down: one fewer field and quarry. It cannot be cleared, only lived with (hot springs ease it).' },
  fever_marsh:     { label: 'Fever marsh',        tier: 1, hab: -15, text: 'Bad air and fevers: -15 habitation.',
    remedy: { label: 'Drain the marsh', cost: { gold: 90, timber: 30 }, days: 240, loses: ['healing_herbs'], soil: 'rich', text: 'Drained fen makes rich fields; the marsh herbs are gone.' } },
  sterile_bedrock: { label: 'Sterile bedrock',    tier: 1, sterile: true, text: 'Bare rock under a skin of dust. Permanent: nothing will ever grow here.' },
  haunted_ground:  { label: 'Haunted ground',     tier: 2, mood: -3, text: 'The dead do not rest here: townsfolk -3.',
    remedy: { label: 'Consecrate the ground', cost: { gold: 40, unity: 30 }, days: 60, text: 'Rites are said; the nights are quiet again.' } },
  ancient_ward:    { label: 'Ancient ward',       tier: 3, noDig: true, text: 'A binding laid by the old world forbids digging: no quarry or mine.',
    remedy: { label: 'Unbind the ward', cost: { gold: 60, unity: 40 }, needs: 'systematic_inquiry', days: 120, text: 'The ward is unpicked, sign by sign. What it kept in is gone, or patient.' } },
  sleeping_giant:  { label: 'Sleeping giant',     tier: 3, noDig: true, mood: -1, text: 'Something vast sleeps under the hill: no one digs here. Townsfolk -1.',
    remedy: { label: 'Wake it and drive it off', cost: { gold: 30 }, troops: 500, losses: 150, days: 30, text: 'The giant woke, fought and went into the north. Soldiers died to free the hill.' } },
};

// Traces of the old world, generated as one simplified pre-history per seed.
export const HISTORY = {
  metropolis:   { label: 'Ancient metropolis',      tier: 3, hab: 10, quarry: 1, reward: { stone: 60, unity: 20 }, text: 'Foundations of a great city: +10 habitation, one more quarry of dressed stone.' },
  old_road:     { label: 'Old imperial road',       tier: 1, income: { gold: 1 }, text: 'Paved road of the old empire: tolls and trade, 1 gold a month to a town here.' },
  old_terraces: { label: 'Imperial terraces',       tier: 1, farm: 1, text: 'Terraced fields of the old empire: one more field.' },
  cataclysm:    { label: 'Scar of the cataclysm',   tier: 3, hab: -10, text: 'Where the old empire ended. Soil sterile forever; the dead zone around it will not heal.' },
  battlefield:  { label: 'Forgotten battlefield',   tier: 2, mood: -1, reward: { iron: 30 }, text: 'Bones and rusted arms in the plough-soil: townsfolk -1; the first survey salvages 30 metal.' },
  colossus:     { label: 'Bones of the colossus',   tier: 2, quarry: 1, mood: 1, reward: { unity: 40 }, text: 'Ribs of something enormous: one more quarry of bone, pilgrims (+1).' },
  crossing:     { label: 'Sacred crossing',         tier: 2, mood: 3, reward: { unity: 25 }, text: 'A ford where the old peoples swore their oaths: townsfolk +3.' },
};

// Settlement designation: steers what the council and the AI build here; it changes no output.
export const DESIGNATIONS = {
  agrarian: { label: 'Breadbasket', builds: ['farm'] },
  pastoral: { label: 'Herding land', builds: ['stud', 'farm'] },
  timber:   { label: 'Timber land',  builds: ['forest', 'workshop'] },
  mining:   { label: 'Mining district', builds: ['mine', 'quarry', 'colliery', 'crystal', 'smithy'] },
  craft:    { label: 'Craft town',   builds: ['workshop', 'smithy', 'market', 'factory'] },
  sacred:   { label: 'Holy place',   builds: ['temple', 'library', 'academy', 'infirmary'] },
  fortress: { label: 'Bulwark',      builds: ['walls', 'barracks', 'watchtower'] },
};

export const RARITY = ['Ordinary', 'Distinctive', 'Rare', 'Exceptional'];
export const RARITY_SHARE = [0.55, 0.30, 0.12, 0.03];

// ------------------------------------------------------------------ deterministic noise
function hash(seed, a, b = 0) {
  let h = Math.imul((seed | 0) ^ 0x2545f491, 0x9e3779b1) ^ Math.imul((a | 0) + 0x632be5ab, 0x85ebca6b) ^ Math.imul((b | 0) + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 13), 0x165667b1);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const T = { fam: 1, biome: 2, tier: 3, pick: 4, block: 5, name: 6, hist: 7, extra: 8 };

// ------------------------------------------------------------------ continuous data
// Geographic worlds carry elevation, warmth and rain (0-100). Classic worlds are read from the terrain
// and the latitude (the north is cold, the south dry), with a little per-province noise.
const ELEV = { plains: 20, forest: 30, hills: 52, mountains: 85, marsh: 8, desert: 30, tundra: 25 };
const RAIN = { plains: 50, forest: 66, hills: 46, mountains: 52, marsh: 82, desert: 10, tundra: 30 };
// Geographic worlds keep rain and elevation on their own scales (a desert world's plains are mostly dry),
// so both are read as the province's rank among the world's land: 0 the driest or lowest, 100 the wettest or highest.
function ranks(P, key) {
  const vals = P.map(p => p[key]).sort((a, b) => a - b), n = vals.length;
  const at = (v) => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (vals[mid] < v) lo = mid + 1; else hi = mid; } let up = lo; while (up < n && vals[up] === v) up++; return (lo + up - 1) / 2; };
  return (v) => (n > 1 ? Math.round(at(v) / (n - 1) * 100) : 50);
}
export function climateOf(state, p, rk = null) {
  if (p.elev != null && p.temp != null && p.rain != null) return rk ? { elev: rk.elev(p.elev), temp: p.temp, rain: rk.rain(p.rain) } : { elev: p.elev, temp: p.temp, rain: p.rain };
  const ys = state.provinces.map(q => q.cy);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const lat = hi > lo ? (p.cy - lo) / (hi - lo) : 0.5;
  const n = (k) => (hash(state.seed, p.id, 40 + k) - 0.5) * 16;
  const elev = ELEV[p.terrain] ?? 30;
  const temp = Math.max(0, Math.min(100, 24 + lat * 60 - elev * 0.2 + (p.terrain === 'tundra' ? -25 : 0) + (p.terrain === 'desert' ? 12 : 0) + n(1)));
  const rain = Math.max(0, Math.min(100, (RAIN[p.terrain] ?? 45) - lat * 10 + (p.river ? 8 : 0) + n(2)));
  return { elev: Math.round(elev + n(3) / 2), temp: Math.round(temp), rain: Math.round(rain) };
}

function familyOf(p, c) {
  const t = p.terrain;
  if (t === 'mountains') return 'mountain';
  if (t === 'marsh') return 'wetland';
  if (t === 'desert') return 'desert';
  if (t === 'tundra') return 'polar';
  if (t === 'forest') {
    if (c.temp < 30) return 'boreal';
    if (c.temp > 70) return c.rain > 55 ? 'rainforest' : 'tropical';
    return 'temperate';
  }
  // plains and hills
  if (c.temp < 22) return 'polar';
  if (c.temp < 32) return 'boreal';
  if (c.temp > 70) return c.rain > 45 ? 'tropical' : 'steppe';
  if (c.rain < 30) return t === 'plains' ? 'steppe' : 'dry';
  if (c.rain < 40) return 'dry';
  return 'temperate';
}

function biomeOf(state, p, fam, c) {
  const r = hash(state.seed, p.id, T.biome);
  const t = p.terrain;
  switch (fam) {
    case 'temperate':
      if (t === 'forest') return c.rain > 86 && r < 0.5 ? 'old_growth' : 'broadleaf';
      if (p.river && (r < 0.6 || p.feature === 'floodplain' || p.feature === 'valley')) return 'river_vale';
      if (t === 'hills' && c.temp < 45 && c.rain > 55 && r < 0.6) return 'heath_moor';
      return t === 'hills' ? 'downs' : 'meadowland';
    case 'boreal':
      if (p.coastal && t === 'hills' && r < 0.7) return 'fjord_coast';
      if (t !== 'forest' && c.rain > 60 && r < 0.6) return 'muskeg';
      return t === 'forest' ? 'taiga' : 'birch_barrens';
    case 'polar': return c.temp < 10 && !p.river && r < 0.6 ? 'ice_waste' : 'tundra_steppe';
    case 'dry':
      if (t === 'hills') return c.rain < 22 && r < 0.6 ? 'badlands' : r < 0.35 ? 'karst_hills' : 'chalk_downs';
      return r < 0.3 ? 'chalk_downs' : r < 0.4 ? 'karst_hills' : 'scrubland';
    case 'steppe': return c.rain < 22 && r < 0.6 ? 'salt_steppe' : 'grass_steppe';
    case 'desert':
      if (p.river || p.feature === 'oasis') return 'oasis_basin';
      if (c.elev > 60 && r < 0.6) return 'mesa_country';
      return r < 0.45 ? 'dune_sea' : r < 0.85 ? 'stony_desert' : 'salt_flats';
    case 'tropical':
      if (p.coastal && c.rain > 50 && r < 0.45) return 'mangrove_coast';
      if (c.elev > 50 && r < 0.6 && (t === 'forest' || t === 'hills')) return 'bamboo_highlands';
      return t === 'forest' ? 'monsoon_forest' : 'savanna';
    case 'rainforest': return c.elev > 45 ? 'cloud_forest' : 'lowland_jungle';
    case 'wetland':
      if (p.coastal && !p.river && r < 0.6) return c.temp > 68 ? 'mangrove_coast' : 'salt_marsh';
      return p.river ? 'flood_meadow' : c.temp < 35 ? 'peat_bog' : 'reed_fen';
    case 'mountain':
      if (c.temp < 12 && c.elev > 70 && r < 0.7) return 'glacier';
      return c.rain < 30 ? 'canyon_lands' : c.elev > 88 || c.temp < 22 || r < 0.4 ? 'alpine_peaks' : 'high_pasture';
    case 'volcanic': return r < 0.5 ? 'ash_slopes' : r < 0.78 ? 'lava_fields' : 'geyser_basin';
    case 'dead': return r < 0.5 ? 'ash_waste' : 'glass_scar';
    default: return 'meadowland';
  }
}

// where each feature and blocker can arise (the land has to support it)
const FEATURE_WHERE = {
  alluvium: (p, L) => p.river && BIOMES[L.biome].soil !== 'sterile',
  black_earth: (p, L) => (L.family === 'steppe' || L.family === 'temperate' || L.family === 'dry') && p.terrain === 'plains' && BIOMES[L.biome].soil !== 'rich',
  grazing: (p, L) => ['plains', 'hills', 'tundra', 'desert'].includes(p.terrain) && L.family !== 'dead' && L.biome !== 'ice_waste',
  game_herds: (p, L) => ['forest', 'plains', 'tundra'].includes(p.terrain) && L.family !== 'dead',
  fishing: (p) => p.coastal,
  clay_beds: (p) => p.river || p.terrain === 'marsh',
  marble: (p) => p.terrain === 'hills' || p.terrain === 'mountains',
  healing_herbs: (p, L) => ['forest', 'marsh'].includes(p.terrain) && L.family !== 'dead',
  ancient_wood: (p) => p.terrain === 'forest',
  salt_pans: (p, L) => L.family === 'desert' || L.family === 'steppe' || (p.coastal && L.family === 'dry'),
  aquifer: (p, L) => ['desert', 'steppe', 'dry'].includes(L.family) && !p.river,
  geothermal: (p, L) => ['mountain', 'volcanic', 'polar', 'boreal'].includes(L.family),
  caverns: (p) => p.terrain === 'hills' || p.terrain === 'mountains',
  precious_metal: (p) => p.river && (p.terrain === 'hills' || p.terrain === 'mountains'),
  sacred_spring: (p, L) => L.family !== 'dead',
  wild_horses: (p, L) => ['steppe', 'tropical', 'temperate', 'dry'].includes(L.family) && (p.terrain === 'plains' || p.terrain === 'hills'),
  orchards: (p, L) => ['temperate', 'tropical', 'dry'].includes(L.family) && p.terrain !== 'mountains' && BIOMES[L.biome].soil !== 'sterile',
  bird_cliffs: (p) => p.coastal && ['hills', 'mountains', 'tundra'].includes(p.terrain),
  wildflowers: (p, L) => ['temperate', 'steppe', 'mountain'].includes(L.family) && p.terrain !== 'forest',
  deep_lake: (p, L) => !p.coastal && !['desert', 'dead', 'steppe'].includes(L.family) && p.terrain !== 'desert',
  waterfall: (p) => p.river && (p.terrain === 'hills' || p.terrain === 'mountains'),
  obsidian: (p, L) => L.family === 'volcanic' || (p.terrain === 'mountains' && L.family === 'mountain' && L.c.temp > 40),
  pearl_beds: (p, L) => p.coastal && L.family !== 'dead' && L.family !== 'polar',
};
const BLOCKER_WHERE = {
  dense_thicket: (p, L) => p.terrain === 'forest' && ['rainforest', 'temperate', 'tropical', 'boreal'].includes(L.family),
  wild_beasts: (p, L) => ['forest', 'plains', 'hills', 'marsh'].includes(p.terrain) && L.family !== 'dead',
  shifting_dunes: (p, L) => L.biome === 'dune_sea',
  flood_prone: (p) => p.river && (p.terrain === 'plains' || p.terrain === 'marsh'),
  permafrost: (p, L) => L.family === 'polar' || (L.family === 'boreal' && L.c.temp < 26),
  fever_marsh: (p, L) => p.terrain === 'marsh' || L.family === 'rainforest',
  sterile_bedrock: (p, L) => (p.terrain === 'hills' || p.terrain === 'mountains' || L.family === 'desert') && BIOMES[L.biome].soil !== 'sterile',
  haunted_ground: () => true,
  ancient_ward: (p) => p.terrain === 'hills' || p.terrain === 'mountains',
  sleeping_giant: (p) => p.terrain === 'hills' || p.terrain === 'mountains',
};

// ------------------------------------------------------------------ generation
const NAMES = {
  temperate: ['Heartlands', 'Green Vales', 'Fair Country', 'Downlands'],
  boreal: ['Pinewild', 'Taiga', 'Northwoods', 'Grey Forest'],
  polar: ['Frostlands', 'White Waste', 'Rime Fields'],
  dry: ['Scrublands', 'Dry Country', 'Brown Hills'],
  steppe: ['Steppe', 'Grass Sea', 'Wind Plains'],
  desert: ['Desert', 'Sand Sea', 'Burning Waste'],
  tropical: ['Savanna', 'Monsoon Lands', 'Sun Plains'],
  rainforest: ['Jungle', 'Green Deep', 'Rain Wood'],
  wetland: ['Fens', 'Mire', 'Marshes', 'Sunken Lands'],
  mountain: ['Peaks', 'Spine', 'Highlands', 'Crags'],
  volcanic: ['Fire Mountains', 'Ash Peaks', 'Smoking Hills'],
  dead: ['Scar', 'Barrens', 'Grey Waste'],
};
const SYL_A = ['Ost', 'Var', 'Thal', 'Ker', 'Ylm', 'Aud', 'Mor', 'Sel', 'Ithr', 'Qar'];
const SYL_B = ['ath', 'oria', 'enmar', 'uun', 'esh', 'ador', 'iel', 'umbra'];

// the provinces a realm starts with, and its capital's neighbours, are spared blockers and scars
function sheltered(state) {
  const s = new Set();
  for (const p of state.provinces) if (p.owner != null) { s.add(p.id); }
  for (const civ of state.civs || []) { const c = state.provinces[civ.capital]; if (c) for (const n of c.neighbors) s.add(n); }
  return s;
}

function cluster(state, from, size, ok) {
  const out = [from], seen = new Set([from]);
  for (let i = 0; i < out.length && out.length < size; i++) {
    const nb = state.provinces[out[i]].neighbors.filter(n => !seen.has(n) && ok(state.provinces[n]))
      .sort((a, b) => hash(state.seed, a, T.hist + 10) - hash(state.seed, b, T.hist + 10));
    for (const n of nb) { if (out.length >= size) break; seen.add(n); out.push(n); }
  }
  return out;
}

export function initLand(state) {
  const P = state.provinces, seed = state.seed | 0;
  const safe = sheltered(state);
  // 1. continuous data, then families
  const geoData = P.every(p => p.rain != null && p.elev != null && p.temp != null);
  const rk = geoData ? { rain: ranks(P, 'rain'), elev: ranks(P, 'elev') } : null;
  for (const p of P) {
    const c = climateOf(state, p, rk);
    p.land = { c, family: familyOf(p, c), biome: null, soil: null, envRegion: null, tier: 0, features: [], blockers: [], history: [], designation: null, work: null };
  }
  // 2. the pre-history: one volcanic range, one fallen empire, its cataclysm, old battles
  const pickFrom = (list, k) => list.length ? list[Math.floor(hash(seed, k, T.hist) * list.length)] : null;
  const volc = pickFrom(P.filter(p => p.terrain === 'mountains' && !safe.has(p.id)), 1);
  if (volc) for (const id of cluster(state, volc.id, 2, q => (q.terrain === 'mountains' || q.terrain === 'hills') && !safe.has(q.id))) P[id].land.family = 'volcanic';
  const empire = SYL_A[Math.floor(hash(seed, 2, T.name) * SYL_A.length)] + SYL_B[Math.floor(hash(seed, 3, T.name) * SYL_B.length)];
  const hist = { empire, metropolis: null, cataclysm: null, lore: [] };
  const open = P.filter(p => !safe.has(p.id) && p.terrain !== 'mountains' && p.terrain !== 'marsh');
  // an empire's capital stood on good land by water
  const good = (p) => ['temperate', 'tropical', 'steppe', 'dry'].includes(p.land.family);
  const metro = pickFrom(open.filter(p => good(p) && (p.river || p.coastal)), 4) || pickFrom(open.filter(good), 4) || pickFrom(open, 4);
  const addH = (p, h) => { if (p && !p.land.history.includes(h)) p.land.history.push(h); };
  if (metro) {
    hist.metropolis = metro.id; addH(metro, 'metropolis');
    // the empire's heartland: terraces on the hills, a road out to the frontier
    const heart = cluster(state, metro.id, 4, q => q.terrain !== 'mountains' && q.terrain !== 'marsh');
    for (const id of heart.slice(1)) addH(P[id], P[id].terrain === 'hills' ? 'old_terraces' : 'old_road');
    // the cataclysm struck the empire's edge: a scar two steps out
    const ring = [...new Set(heart.flatMap(id => P[id].neighbors))].filter(id => !heart.includes(id) && !safe.has(id) && P[id].terrain !== 'marsh');
    const scar = pickFrom(ring.map(id => P[id]), 5);
    if (scar) {
      hist.cataclysm = scar.id; addH(scar, 'cataclysm');
      scar.land.family = 'dead';
      for (const n of scar.neighbors) if (!safe.has(n) && hash(seed, n, T.hist + 2) < 0.5 && P[n].terrain !== 'mountains') P[n].land.family = 'dead';
    }
    hist.lore.push(`Long before the Sundering, the empire of ${empire} ruled from ${metro.name}. Its roads and terraces still mark the land around.`);
    if (scar) hist.lore.push(`${empire} ended in fire at ${scar.name}. The ground there is sterile still, and will stay so.`);
  }
  // battlefields, a colossus, a sacred crossing
  const free = (p) => !safe.has(p.id) && !p.land.history.length;
  const bfs = P.filter(p => free(p) && (p.terrain === 'plains' || p.terrain === 'hills'));
  for (let k = 0; k < 2; k++) { const b = pickFrom(bfs.filter(free), 10 + k); if (b) { addH(b, 'battlefield'); hist.lore.push(`The armies of ${empire} fought their last war at ${b.name}.`); } }
  const col = pickFrom(P.filter(p => free(p) && p.terrain !== 'marsh'), 20);
  if (col) { addH(col, 'colossus'); hist.lore.push(`At ${col.name} lie the bones of a colossus older than ${empire}.`); }
  const ford = pickFrom(P.filter(p => free(p) && p.river), 21);
  if (ford) { addH(ford, 'crossing'); hist.lore.push(`The ford at ${ford.name} was holy to the peoples before ${empire}.`); }
  // 3. biomes and soil (the cataclysm leaves sterile ground)
  for (const p of P) {
    const L = p.land;
    L.biome = biomeOf(state, p, L.family, L.c);
    L.soil = BIOMES[L.biome].soil;
    if (L.history.includes('cataclysm')) { L.biome = 'glass_scar'; L.soil = 'sterile'; }
    if (safe.has(p.id) && (L.soil === 'sterile' || L.soil === 'thin')) L.soil = 'fair'; // a realm's heartland was settled because it could be farmed
  }
  // 4. rarity tiers: exact quotas (55/30/12/3) over the world, the old world's places counted first;
  // then features and blockers to match each province's tier
  const histTier = (p) => Math.max(0, ...p.land.history.map(h => HISTORY[h].tier));
  const quota = RARITY_SHARE.map(x => Math.round(x * P.length));
  for (const p of P) if (p.land.history.length) quota[histTier(p)]--;
  const rest = P.filter(p => !p.land.history.length).sort((a, b) => hash(seed, a.id, T.tier) - hash(seed, b.id, T.tier));
  const rolled = {};
  for (const p of rest) {
    let t = 3; while (t > 0 && quota[t] <= 0) t--;
    rolled[p.id] = t; quota[t]--;
  }
  for (const p of P) {
    const L = p.land;
    if (L.history.length) { L.tier = histTier(p); continue; } // the old world already made this place
    const tier = rolled[p.id];
    const pick = (tbl, where, maxTier, salt, exclude = []) => {
      const opts = Object.keys(tbl).filter(k => tbl[k].tier <= maxTier && where[k](p, L) && !exclude.includes(k));
      if (!opts.length) return null;
      // the rarest kind allowed is preferred, so the tier means something
      const top = Math.max(...opts.map(k => tbl[k].tier));
      const best = opts.filter(k => tbl[k].tier === top);
      return best[Math.floor(hash(seed, p.id, salt) * best.length)];
    };
    const blockerOk = !safe.has(p.id);
    const wantBlock = blockerOk && hash(seed, p.id, T.block) < (tier === 1 ? 0.4 : 0.3);
    if (tier >= 1) {
      if (wantBlock) { const b = pick(BLOCKERS, BLOCKER_WHERE, tier, T.pick + 1); if (b) L.blockers.push(b); }
      const f = pick(FEATURES, FEATURE_WHERE, wantBlock ? Math.max(1, tier - 1) : tier, T.pick);
      if (f && (!wantBlock || tier >= 2)) L.features.push(f);
      if (tier >= 2) { const f2 = pick(FEATURES, FEATURE_WHERE, 1, T.extra, L.features); if (f2 && hash(seed, p.id, T.extra + 1) < 0.6) L.features.push(f2); }
    }
    if (L.blockers.includes('sterile_bedrock')) L.soil = 'sterile';
    if (L.features.includes('black_earth') && L.soil !== 'sterile') L.soil = 'rich';
    const got = Math.max(0, ...L.features.map(k => FEATURES[k].tier), ...L.blockers.map(k => BLOCKERS[k].tier));
    L.tier = got; // the tier is what the place holds, not what was rolled
  }
  // 5. environmental regions: contiguous stretches of one family, named by where they lie
  const regions = [];
  const cxs = P.map(p => p.cx), cys = P.map(p => p.cy);
  const mx = (Math.min(...cxs) + Math.max(...cxs)) / 2, my = (Math.min(...cys) + Math.max(...cys)) / 2;
  const w = Math.max(1, Math.max(...cxs) - Math.min(...cxs)), h = Math.max(1, Math.max(...cys) - Math.min(...cys));
  const used = new Set();
  for (const p of P) {
    if (p.land.envRegion != null) continue;
    const fam = p.land.family, ids = [p.id];
    p.land.envRegion = regions.length;
    for (let i = 0; i < ids.length; i++) for (const n of P[ids[i]].neighbors) {
      if (P[n].land.envRegion == null && P[n].land.family === fam) { P[n].land.envRegion = regions.length; ids.push(n); }
    }
    const ax = ids.reduce((s, id) => s + P[id].cx, 0) / ids.length, ay = ids.reduce((s, id) => s + P[id].cy, 0) / ids.length;
    const dx = (ax - mx) / w, dy = (ay - my) / h;
    const dir = Math.abs(dx) < 0.12 && Math.abs(dy) < 0.12 ? 'Central' : Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'Northern' : 'Southern') : (dx < 0 ? 'Western' : 'Eastern');
    const pool = NAMES[fam];
    let name = null;
    for (let k = 0; k < pool.length * 2 && !name; k++) {
      const noun = pool[(Math.floor(hash(seed, ids[0], T.name + 3) * pool.length) + k) % pool.length];
      const cand = k < pool.length ? `The ${dir} ${noun}` : `The ${noun} of ${P[ids[0]].name}`;
      if (!used.has(cand)) name = cand;
    }
    name ||= `The ${pool[0]} of ${P[ids[0]].name}`;
    used.add(name);
    regions.push({ id: regions.length, name, family: fam, provs: ids });
  }
  state.envRegions = regions;
  state.prehistory = hist;
}

// ------------------------------------------------------------------ effects
const items = (L) => [...L.features.map(k => FEATURES[k]), ...L.blockers.map(k => BLOCKERS[k]), ...L.history.map(k => HISTORY[k])];
export const landOf = (p) => p.land || null;
export function isSterile(p) { const L = p.land; return !!L && (L.soil === 'sterile' || L.blockers.includes('sterile_bedrock')); }

// capacity change for a district type (slotCap adds this to the terrain's own room)
export function landCap(p, type) {
  const L = p.land; if (!L) return 0;
  let d = 0;
  if (type === 'farm') {
    if (isSterile(p)) return -99;
    d += SOILS[L.soil].farm || 0;
  }
  if (type === 'forest') d += BIOMES[L.biome].forest || 0;
  if (type === 'quarry') d += BIOMES[L.biome].quarry || 0;
  for (const x of items(L)) d += x[type] || 0;
  if ((type === 'quarry' || type === 'mine') && L.blockers.some(b => BLOCKERS[b].noDig)) return -99;
  // hot springs thaw the permafrost enough for the fields
  if (L.blockers.includes('permafrost') && L.features.includes('geothermal') && (type === 'farm' || type === 'quarry')) d += 1;
  return d;
}
export function landGraze(p) {
  const L = p.land; if (!L) return false;
  return !!BIOMES[L.biome].graze || L.features.some(k => FEATURES[k].graze);
}
export function landAqueduct(p) { const L = p.land; return !!L && L.features.some(k => FEATURES[k].aqueduct); }
export function landHab(p, ancestry) {
  const L = p.land; if (!L) return 0;
  const B = BIOMES[L.biome];
  let h = (B.hab || 0) + ((B.habBy || {})[ancestry] || 0) + (p.coastal ? seaFolk(ancestry)?.coastHab || 0 : 0); // a sea people on any coast
  for (const x of items(L)) h += (x.hab || 0) + ((x.habBy || {})[ancestry] || 0);
  return h;
}
export function landMood(p) {
  const L = p.land; if (!L) return 0;
  return items(L).reduce((s, x) => s + (x.mood || 0), 0);
}
// why a district cannot go here, when the land is the reason
export function landWhy(p, type) {
  const L = p.land; if (!L) return null;
  if (type === 'farm' && isSterile(p)) return L.blockers.includes('sterile_bedrock') ? 'Sterile bedrock: nothing will ever grow here' : `${BIOMES[L.biome].label}: the soil is sterile`;
  if ((type === 'quarry' || type === 'mine') && L.blockers.some(b => BLOCKERS[b].noDig)) return `${BLOCKERS[L.blockers.find(b => BLOCKERS[b].noDig)].label}: no one may dig here`;
  return null;
}

// ------------------------------------------------------------------ knowledge and survey
// explored land shows its family, region and biome; a survey reads the rest
export function landSeen(civ, p) { return (civ.knowledge[p.id] || 0) >= 1; }
export function landRead(civ, p) { return (civ.knowledge[p.id] || 0) >= 2; }

export function surveyLand(state, civ, p, found) {
  const L = p.land; if (!L) return;
  const names = [...L.features.map(k => FEATURES[k].label.toLowerCase()), ...L.blockers.map(k => BLOCKERS[k].label.toLowerCase())];
  if (names.length) found.push(`${BIOMES[L.biome].label.toLowerCase()} with ${names.join(', ')}`);
  for (const k of L.history) {
    const H = HISTORY[k];
    found.push(H.label.toLowerCase());
    const st = state.prehistory;
    if (k === 'metropolis' && st) log(state, civ.id, `Under ${p.name} lie the streets of ${st.empire}, the empire before the Sundering. ${st.lore.slice(1).join(' ')}`);
    if (H.reward) for (const [res, amt] of Object.entries(H.reward)) post(civ, res, CAPS[res] != null ? Math.max(0, Math.min(amt, CAPS[res] - civ[res])) : amt, 'land'); // pools stop at their cap
  }
}

// ------------------------------------------------------------------ suggested specialisation
export function suggestDesignation(state, civ, p, cap) {
  const L = p.land; if (!L) return null;
  const s = {
    agrarian: cap('farm') * 1.0 + (L.soil === 'rich' ? 1 : 0),
    pastoral: landGraze(p) ? 1.5 + (L.features.includes('grazing') ? 2 : 0) : 0,
    timber: cap('forest') * 0.9,
    mining: cap('mine') * 1.2 + cap('quarry') * 0.4 + (p.deposits?.coal ? 1 : 0),
    sacred: L.features.includes('sacred_spring') || L.history.some(h => h === 'crossing' || h === 'colossus') ? 4 : 0,
    fortress: p.feature === 'pass' || p.strategic ? 3 : 0,
    craft: p.id === civ?.capital ? 2.5 : 0,
  };
  return Object.entries(s).sort((a, b) => b[1] - a[1])[0][0];
}
export function designationWeight(p, type) {
  const d = p.land?.designation;
  return d && DESIGNATIONS[d].builds.includes(type) ? 1 : 0;
}

// ------------------------------------------------------------------ commands
export function whyNotRemedy(state, civ, p, blocker) {
  if (!p || !p.land) return 'No such province';
  if (p.owner !== civ.id) return 'Not your province';
  if (!landRead(civ, p)) return 'Survey the province first';
  const B = BLOCKERS[blocker];
  if (!B || !p.land.blockers.includes(blocker)) return 'Nothing like that here';
  if (!B.remedy) return `${B.label} is permanent: it can be lived with, not removed`;
  if (p.land.work) return 'Work is already under way here';
  const R = B.remedy;
  if (R.needs && !has(civ, R.needs)) return `Requires ${TECHS[R.needs]?.label || R.needs}`;
  if (R.troops && civ.troops < R.troops) return `Needs ${R.troops} soldiers at home`;
  const unity = R.cost.unity || 0;
  if (unity && civ.unity < unity) return `Needs ${unity} Unity`;
  const goods = Object.fromEntries(Object.entries(R.cost).filter(([k]) => k !== 'unity'));
  return missingText(civ, goods);
}
export function startRemedy(state, civ, p, blocker) {
  const R = BLOCKERS[blocker].remedy;
  for (const [k, v] of Object.entries(R.cost)) post(civ, k, -v, 'land');
  if (R.losses) civ.troops = Math.max(0, civ.troops - R.losses);
  p.land.work = { blocker, civ: civ.id, days: R.days };
  log(state, civ.id, `${R.label} at ${p.name} begins (${R.days} days).`);
}
function finishRemedy(state, p) {
  const L = p.land, w = L.work, R = BLOCKERS[w.blocker].remedy;
  L.work = null;
  if (p.owner !== w.civ) return; // the land changed hands: the work is abandoned
  L.blockers = L.blockers.filter(b => b !== w.blocker);
  const lost = (R.loses || []).filter(f => L.features.includes(f));
  L.features = L.features.filter(f => !lost.includes(f));
  if (R.soil && L.soil !== 'sterile') L.soil = R.soil;
  if (R.verdant && p.env?.verdant) { // the green land recoils; spent influence leaves the map (env.js keeps only live intensities)
    const v = Math.round((p.env.verdant + R.verdant) * 100) / 100;
    if (v > 0) p.env.verdant = v; else { delete p.env.verdant; if (p.envStage) delete p.envStage.verdant; }
  }
  L.cleared = [...(L.cleared || []), w.blocker];
  log(state, w.civ, `${R.label} at ${p.name} is done. ${R.text}${lost.length ? ` Lost: ${lost.map(f => FEATURES[f].label.toLowerCase()).join(', ')}.` : ''}`);
}
export function whyNotDesignate(state, civ, p, value) {
  if (!p || p.owner !== civ.id) return 'Not your province';
  if (value != null && !DESIGNATIONS[value]) return 'Unknown designation';
  if ((p.land?.designation || null) === (value || null)) return 'Already so';
  return null;
}
export function landCommand(state, civ, cmd) {
  const p = state.provinces[cmd.prov];
  if (cmd.op === 'remedy') {
    const why = whyNotRemedy(state, civ, p, cmd.blocker); if (why) return { ok: false, reason: why };
    startRemedy(state, civ, p, cmd.blocker); return { ok: true };
  }
  if (cmd.op === 'designate') {
    const v = cmd.value || null;
    const why = whyNotDesignate(state, civ, p, v); if (why) return { ok: false, reason: why };
    p.land.designation = v; return { ok: true };
  }
  return { ok: false, reason: 'Unknown land order' };
}

// ------------------------------------------------------------------ monthly
export function monthlyLand(state) {
  if (!state.envRegions) return;
  for (const p of state.provinces) {
    const L = p.land; if (!L) continue;
    if (L.work && (L.work.days -= 30) <= 0) finishRemedy(state, p);
    if (p.owner == null || !p.settlement || p.occupier != null) continue;
    const civ = state.civs[p.owner];
    for (const x of items(L)) {
      if (!x.income) continue;
      if (x.income.needs && !p.settlement.buildings.some(b => b.type === x.income.needs)) continue;
      post(civ, 'gold', x.income.gold, 'land');
    }
  }
}

// ------------------------------------------------------------------ AI
// once a year: name each town's calling from its land, and clear a blocker when it pays
const REMEDY_WORTH = { dense_thicket: 2, wild_beasts: 1.5, shifting_dunes: 1, flood_prone: 1, fever_marsh: 2, haunted_ground: 1.2, ancient_ward: 0.8, sleeping_giant: 0.6 };
export function aiLand(state, civ, act, cap) {
  if (!state.envRegions) return;
  // a new or newly taken town is named its calling at once
  for (const p of settledProvinces(state, civ)) {
    if (!p.land || p.land.designation) continue;
    const d = suggestDesignation(state, civ, p, (t) => cap(p, t));
    if (d) act(state, civ, { type: 'land', op: 'designate', prov: p.id, value: d }, `Name ${p.name} a ${DESIGNATIONS[d].label.toLowerCase()}: its land suits it.`);
  }
  if (((state.day / 30) | 0) % 12 !== civ.id % 12) return; // the land is weighed for clearing once a year
  let best = null;
  for (const p of settledProvinces(state, civ)) {
    for (const b of p.land?.blockers || []) {
      const R = BLOCKERS[b].remedy; if (!R) continue;
      if (b === 'dense_thicket' && civ.path === 'verdant') continue; // a green court keeps its woods
      if ((R.cost.gold || 0) > civ.stock.gold - 120) continue;
      if (whyNotRemedy(state, civ, p, b)) continue;
      const v = (REMEDY_WORTH[b] || 1) * (1 + p.pop.civilians / 8000);
      if (!best || v > best.v) best = { p, b, v };
    }
  }
  if (best) act(state, civ, { type: 'land', op: 'remedy', prov: best.p.id, blocker: best.b }, `${BLOCKERS[best.b].remedy.label} at ${best.p.name}: ${BLOCKERS[best.b].label.toLowerCase()} holds the town back.`);
}

// for the atlas and the inspector
export function landSummary(state, civ, p) {
  const L = p.land; if (!L) return null;
  return {
    region: state.envRegions?.[L.envRegion]?.name, family: FAMILIES[L.family].label, biome: BIOMES[L.biome].label,
    soil: SOILS[L.soil].label, tier: L.tier, rarity: RARITY[L.tier],
  };
}
export function habitabilityFor(p, ancestry) {
  const A = ANCESTRIES[ancestry];
  return Math.max(10, (A?.hab?.[p.terrain] ?? 50) + landHab(p, ancestry));
}
