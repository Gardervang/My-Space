// Data definitions for Prototype A. All numbers are provisional tuning fixtures
// taken from the GDD (ch. 0, 7, 9, 10, 11, 29) or derived from them where the
// document leaves a value open. Every civilization reads the same definitions.

export const DATA_VERSION = 'A.1';

export const GOODS = ['food', 'timber', 'stone', 'iron', 'equipment', 'civgoods'];
export const ALL_STOCKS = ['gold', ...GOODS];
export const POOLS = ['unity', 'authority'];
export const FIELDS = ['society', 'engineering', 'mysticism'];

export const LABEL = {
  gold: 'Gold', food: 'Food', timber: 'Timber', stone: 'Stone', iron: 'Iron',
  equipment: 'Equipment', civgoods: 'Civilian goods', unity: 'Unity', authority: 'Authority',
  society: 'Society', engineering: 'Engineering', mysticism: 'Mysticism',
};

export const CAPS = { unity: 1000, authority: 500 };

// ---- Calendar (ch. 2): 365-day year, 12 months of fixed length ----
export const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const SPEEDS = [1, 3, 8, 20]; // game days per real second
export const AGES = [
  { from: 0, name: 'I · Age of Mortals' },
  { from: 50, name: 'II · Age of Discovery' },
  { from: 120, name: 'III · Age of Wonders' },
  { from: 200, name: 'IV · Age of Ascendancy' },
  { from: 275, name: 'V · Age of Reckoning' },
];

// ---- Ancestries (ch. 4) — habitability derives from traits x terrain, never a flat race bonus ----
export const ANCESTRIES = {
  human: {
    label: 'Human', growth: 0.014, food: 1.0,
    note: 'Adaptable, relatively short-lived, quick to grow.',
    hab: { plains: 85, forest: 70, hills: 60, mountains: 40, marsh: 45 },
  },
  dwarf: {
    label: 'Dwarf', growth: 0.009, food: 1.0,
    note: 'Enduring and at home underground; slower to grow.',
    hab: { plains: 65, forest: 50, hills: 85, mountains: 90, marsh: 30 },
  },
};

// ---- Terrain (ch. 3, 7, 8). Caps are district limits per province ----
export const TERRAIN = {
  plains:    { label: 'Plains',    move: 8,  farm: 4, forest: 0, quarry: 0 },
  forest:    { label: 'Forest',    move: 13, farm: 1, forest: 3, quarry: 0 },
  hills:     { label: 'Hills',     move: 15, farm: 1, forest: 1, quarry: 2 },
  mountains: { label: 'Mountains', move: 24, farm: 0, forest: 1, quarry: 3 },
  marsh:     { label: 'Marsh',     move: 20, farm: 1, forest: 1, quarry: 0 },
};

// ---- Settlement tiers (ch. 7) ----
export const TIERS = [
  null,
  { name: 'Village',    slots: 3,  housing: 10000 },
  { name: 'Town',       slots: 6,  housing: 20000, needPop: 5000,  cost: { gold: 100, timber: 30, stone: 40 },  days: 365 },
  { name: 'City',       slots: 9,  housing: 36000, needPop: 14000, cost: { gold: 250, timber: 60, stone: 100 }, days: 730, needBuilding: 'temple' },
  { name: 'Metropolis', slots: 12, housing: 60000, needPop: 27000, cost: { gold: 500, timber: 120, stone: 200 }, days: 1095, needBuilding: 'library' },
  { name: 'Great City', slots: 16, housing: 90000, needPop: 46000, cost: { gold: 900, timber: 200, stone: 350 }, days: 1460 },
];

// ---- The eight basic buildings (ch. 9 reference recipes, scaled so one building
// is a district of several 100-worker batches). in/out are per month at full staffing.
export const BUILDINGS = {
  farm: {
    label: 'Farm', icon: '🌾', jobs: 1200, upkeep: 1, days: 180,
    cost: { gold: 40, timber: 20 },
    methods: {
      traditional: { label: 'Traditional', in: {}, out: { food: 7200 } },
      improved: { label: 'Improved (rotation)', in: { equipment: 3 }, out: { food: 9000 }, needs: 'crop_rotation' },
    },
    desc: 'Fields and pasture. 1,200 farmers feed about 7,200 people a month.',
  },
  forest: {
    label: 'Forest camp', icon: '🪓', jobs: 500, upkeep: 1, days: 120,
    cost: { gold: 25 },
    methods: { traditional: { label: 'Logging', in: {}, out: { timber: 50 } } },
    desc: 'Woodcutters and charcoal burners. Needs forest capacity.',
  },
  quarry: {
    label: 'Quarry', icon: '🪨', jobs: 500, upkeep: 1, days: 180,
    cost: { gold: 30, timber: 10 },
    methods: { traditional: { label: 'Quarrying', in: {}, out: { stone: 30 } } },
    desc: 'Cut stone for walls, roads and settlements. Needs hills, mountains or a known stone deposit.',
  },
  mine: {
    label: 'Mine & smelter', icon: '⛏', jobs: 500, upkeep: 2, days: 240,
    cost: { gold: 50, timber: 20, stone: 10 },
    methods: { traditional: { label: 'Bloomery', in: { timber: 20 }, out: { iron: 40 } } },
    desc: 'Digs and smelts iron, burning timber as fuel. Needs a surveyed iron deposit.',
  },
  smithy: {
    label: 'Smithy', icon: '⚒', jobs: 300, upkeep: 2, days: 180, max: 2,
    cost: { gold: 50, stone: 10, iron: 10 },
    methods: {
      traditional: { label: 'Forging', in: { iron: 15, timber: 6 }, out: { equipment: 12 } },
      refined: { label: 'Refined forging', in: { iron: 15, timber: 6 }, out: { equipment: 16 }, needs: 'refined_metallurgy' },
    },
    desc: 'Turns iron and timber into tools and arms.',
  },
  workshop: {
    label: 'Artisan workshop', icon: '🧵', jobs: 500, upkeep: 2, days: 180, max: 2,
    cost: { gold: 40, timber: 15, stone: 10 },
    methods: { traditional: { label: 'Crafts', in: { timber: 10, iron: 5 }, out: { civgoods: 45 } } },
    desc: 'Cloth, pots, furniture and tools for households and institutions.',
  },
  temple: {
    label: 'Temple', icon: '⛪', jobs: 200, upkeep: 3, days: 300, max: 1,
    cost: { gold: 60, stone: 30 },
    methods: { traditional: { label: 'Worship', in: { civgoods: 4 }, out: { unity: 4 } } },
    amenity: 8,
    desc: 'Staffed civic and religious life. Produces Unity and local contentment.',
  },
  library: {
    label: 'Library', icon: '📜', jobs: 200, upkeep: 4, days: 360, max: 1,
    cost: { gold: 80, stone: 20, timber: 10 },
    methods: { traditional: { label: 'Scholarship', in: { civgoods: 6 }, out: { society: 4, engineering: 4, mysticism: 4 } } },
    desc: 'Scholars and copyists. Adds research work to all three fields.',
  },
};
export const BUILDING_ORDER = ['farm', 'forest', 'quarry', 'mine', 'smithy', 'workshop', 'temple', 'library'];

// ---- Economy fixtures (ch. 9, 29) ----
export const ECON = {
  workerShare: 0.4,            // eligible workers per civilian
  taxPerCivilian: 0.0042,      // ≈ +100 gold / month for 24,000 civilians
  civgoodsPerPerson: 0.0012,   // household living standard
  equipmentPer100Troops: 1,
  troopUpkeep: 0.03,           // gold per soldier per month (1,000 troops → 30)
  adminBase: 15, adminPerSettled: 2, adminPerFrontier: 1,
  officeExtraSlotUpkeep: 2,
  spoilage: 0.006,             // monthly food spoilage share of stock
  starvation: 0.03,            // monthly deaths per unit of unmet food fraction
  baseResearch: 8,             // per field from the capital's ordinary institutions
  baseUnity: 2,
  legitimacyBase: 70,
};

// External merchants (a stand-in for the ch. 13 market until Prototype D adds trade).
export const MARKET = {
  ref: { food: 0.004, timber: 1.0, stone: 1.2, iron: 2.0, equipment: 5.0, civgoods: 2.5 },
  buyMult: 1.5, sellMult: 0.6,
  monthlyLimit: { food: 20000, timber: 80, stone: 80, iron: 60, equipment: 40, civgoods: 60 },
};

// ---- Frontier (ch. 7 fixtures) ----
export const FRONTIER = {
  charterAuthority: 20, charterDays: 365, initialControl: 40, maxControlStep: 5,
  connectedControl: 61, officeLoadCap: 4,
  settleCost: { gold: 60, timber: 30, stone: 20, civgoods: 15 },
  settlers: 1000, settleDays: 180, settleMinSource: 3000,
};

export const EXPLORE = { surveyDays: 45 };

export const MILITARY = {
  recruitBatch: 250, recruitCost: { gold: 20, equipment: 25 }, recruitDays: 60,
};

// ---- Research (ch. 11, RES-01). Costs in work; baseline 120 / 300 / 720. ----
// Each unlock is a concrete capability, not a blanket percentage bonus.
export const TECHS = {
  // Society
  crop_rotation:       { field: 'society', cost: 120, label: 'Crop rotation', effect: 'Farms may switch to the Improved method: 9,000 food for 3 equipment a month.' },
  public_archives:     { field: 'society', cost: 120, label: 'Public archives', effect: 'Libraries keep records: +2 work per field from each staffed library.' },
  road_building:       { field: 'society', cost: 300, label: 'Road building', req: ['public_archives'], effect: 'Frontier provinces next to connected land aim for 80 control instead of 70.' },
  irrigation:          { field: 'society', cost: 300, label: 'Irrigation management', req: ['crop_rotation'], effect: '+1 farm district in river provinces.' },
  frontier_law:        { field: 'society', cost: 300, label: 'Frontier law', req: ['public_archives'], effect: 'Charter offices hold 2 more load before overextension.' },
  // Engineering
  refined_metallurgy:  { field: 'engineering', cost: 300, label: 'Refined metallurgy', effect: 'Smithies may use Refined forging: 16 equipment from the same inputs.' },
  surveying_tools:     { field: 'engineering', cost: 120, label: 'Surveying instruments', effect: 'Surveys take 25 days instead of 45.' },
  masonry:             { field: 'engineering', cost: 120, label: 'Masonry', effect: '+1 quarry district in hills and mountains.' },
  deep_excavation:     { field: 'engineering', cost: 300, label: 'Deep excavation', req: ['surveying_tools'], effect: 'Re-surveying hills and mountains can find deep iron seams.' },
  mechanical_principles: { field: 'engineering', cost: 300, label: 'Mechanical principles', req: ['masonry'], effect: 'Machinery investigations become possible (used from Prototype C).' },
  // Mysticism — Age I: no reliable magic, only folklore and inquiry
  systematic_inquiry:  { field: 'mysticism', cost: 120, label: 'Systematic inquiry', effect: 'Surveys document anomalies instead of dismissing them as old stones.' },
  folk_remedies:       { field: 'mysticism', cost: 120, label: 'Folk remedies', effect: 'Famine deaths are halved while herbalists are funded.' },
  star_calendars:      { field: 'mysticism', cost: 300, label: 'Star calendars', req: ['systematic_inquiry'], effect: 'Harvest timing halves food spoilage.' },
  ruin_lore:           { field: 'mysticism', cost: 300, label: 'Ruin lore', req: ['systematic_inquiry'], effect: 'Documented ruins can be catalogued; investigation arrives in Prototype B.' },
};

// ---- Traditions (ch. 11, TRD-01 fixtures: adoption 50, nodes 50/75/100) ----
export const TRADITIONS = {
  expansion: {
    label: 'Expansion',
    adopt: { label: 'Charter Office', effect: 'A second charter desk at no gold upkeep.' },
    nodes: [
      { id: 'pathfinders', label: 'Pathfinders', effect: 'A second explorer joins your service.' },
      { id: 'wardens', label: 'Frontier Wardens', effect: 'New charters start at 50 control instead of 40.' },
      { id: 'settler_societies', label: 'Settler Societies', effect: 'Founding a village costs no civilian goods and 30 less gold.' },
    ],
  },
  prosperity: {
    label: 'Prosperity',
    adopt: { label: 'Market Charters', effect: 'Merchants buy at 1.25× and sell at 0.75× reference price.' },
    nodes: [
      { id: 'granaries', label: 'Public Granaries', effect: 'Food spoilage is halved (stacks with Star calendars).' },
      { id: 'guild_halls', label: 'Guild Halls', effect: 'Up to 3 smithies and 3 workshops per settlement.' },
      { id: 'festivals', label: 'Harvest Festivals', effect: '+6 happiness in provinces with a staffed temple.' },
    ],
  },
};
export const TRADITION_COSTS = { adopt: 50, nodes: [50, 75, 100] };

// ---- Local threats (ch. 7: independent actors obstruct claims) ----
export const THREATS = {
  bandits: { label: 'Bandit camp' },
  wolves: { label: 'Dire wolf packs' },
  brigands: { label: 'Brigand stronghold' },
  haunting: { label: 'Restless spirits' },
};
