// Prototype B — named characters, expeditions and one authored ancient site (GDD ch. 12, 14).
//
// Characters (CHR-01): six base attributes on a 1–20 scale, professional proficiency 0–20,
// XP(L) = round(100 × (L − 1)^1.8), one talent point per level, one attribute point per
// even level. Talent trees arrive with Prototype C; points are banked until then.
//
// Encounters (EXP-01): d20 + clamp(⌊(attr − 10)/2⌋, −5, +5) + ⌊proficiency/2⌋ +
// clamp(situational, −6, +6) against DC 12 / 18 / 24 / 30 / 36. Margin ≥ +5 exceptional,
// 0…4 success, −1…−4 partial, −5…−9 major failure, ≤ −10 catastrophic.
// No rerolling to success: each actor may try each approach once per visit;
// partial progress persists on the site.

import { rand, makeLocalRng, hashString } from './rng.js';
import { BUILDINGS, TECHS, FIELDS, TREASURE, RARITY_ORDER, ANCESTRIES, techCost, WORK_FLOOR } from './data.js';
import { log, post, missingText, dateOf } from './sim.js';
import { hasTalent, partyHas } from './talents.js';
import { approachCap, hasCap, groupCaps, needText, CAPS } from './capabilities.js';
import { expeditionRoute } from './voyages.js';
import { initMortal, markItems, markAffinity, xpFactor, hireCostOf, recordDeath, payWages, keepHall, yearlyMortal, monthlyMortal, MARKS } from './mortal.js';

// ------------------------------------------------------------------ professions
export const ATTRS = ['str', 'dex', 'sta', 'int', 'wis', 'cha'];
export const ATTR_LABEL = { str: 'STR', dex: 'DEX', sta: 'STA', int: 'INT', wis: 'WIS', cha: 'CHA' };
export const ATTR_NAME = { str: 'Strength', dex: 'Dexterity', sta: 'Stamina', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const PROFESSIONS = {
  warrior:     { label: 'Warrior',     attrs: ['str', 'sta'], desc: 'Arms and armour: personal defence, forcing obstacles, fighting guardians.' },
  ranger:      { label: 'Ranger',      attrs: ['wis', 'dex'], desc: 'Survival, routes, tracking and reading the land.' },
  rogue:       { label: 'Rogue',       attrs: ['dex', 'int'], desc: 'Locks, traps, mechanisms, stealth and concealed passages.' },
  mage:        { label: 'Mage',        attrs: ['int', 'wis'], desc: 'Arcane study: inscriptions, records, wards and ancient machinery.' },
  priest:      { label: 'Priest',      attrs: ['wis', 'cha'], desc: 'Faith and healing: rites, blessings, and wounds treated in the field.' },
  paladin:     { label: 'Paladin',     attrs: ['str', 'cha'], desc: 'Holy warrior: leads from the front, shields the party, will not touch necromancy.' },
  druid:       { label: 'Druid',       attrs: ['wis', 'sta'], desc: 'Keeper of the wild: the land\'s paths, its herbs and its old groves.' },
  bard:        { label: 'Bard',        attrs: ['cha', 'dex'], desc: 'Songs, stories and silver tongues: envoys, informants and old lore.' },
  warlock:     { label: 'Warlock',     attrs: ['cha', 'int'], desc: 'Power by pact: speaks with the old powers and bends what guards the ruins.' },
  necromancer: { label: 'Necromancer', attrs: ['int', 'sta'], desc: 'Death-lore: commands the dead, reads the tombs, unwelcome in polite courts.' },
  monk:        { label: 'Monk',        attrs: ['dex', 'wis'], desc: 'Discipline of body and mind: unarmed, swift and silent, calm under any strain.' },
  death_knight:{ label: 'Death Knight', attrs: ['str', 'int'], desc: 'A warrior bound to death: rune-blade and dark will, feared on any field.' },
  shaman:      { label: 'Shaman',      attrs: ['wis', 'cha'], desc: 'Speaker for the spirits and the elements: guidance, healing and storm.' },
  artificer:   { label: 'Artificer',   attrs: ['int', 'dex'], desc: 'Maker of devices and infusions: any mechanism, trap, lock, hoist or bridge is their trade.' },
  engineer:    { label: 'Engineer',    attrs: ['int', 'str'], desc: 'Builder and sapper: roads, mines, water works and siege engines. At court, a Master of works.' },
  alchemist:   { label: 'Alchemist',   attrs: ['int', 'wis'], desc: 'Medicines, preserves, dyes and fire: reads strange materials. At court, a physician and refiner.' },
};
// Saves from before the fantasy classes: the old callings map onto the new ones. (Saves from
// before v1.6 vocations only: since then Engineer is a class of its own; see save.js.)
export const OLD_CLASS = { scholar: 'mage', engineer: 'rogue', physician: 'priest' };
export const VOCATIONS_VERSION = 2;
// Classes: every people begins with two of the three basic callings (warrior, ranger, rogue). The
// third and the learned classes open with the knowledge that trains them (or the realm's origin);
// foreign peoples come to the hall from realms you hold a treaty with.
export const BASIC_CLASSES = ['warrior', 'ranger', 'rogue'];
export const startClasses = (anc) => (ANCESTRIES[anc] || ANCESTRIES.human).classes || ['warrior', 'ranger'];
export const CLASS_NEEDS = {
  warrior: 'refined_metallurgy', ranger: 'surveying_tools', rogue: 'frontier_law', // the basic callings a people lacks
  mage: 'systematic_inquiry', priest: 'folk_remedies', bard: 'public_archives', paladin: 'star_calendars',
  druid: 'grove_rites', warlock: 'ruin_lore', necromancer: 'death_lore',
  monk: 'poor_relief', shaman: 'astronomy', death_knight: 'reanimation', artificer: 'mechanical_principles',
  engineer: 'ironworking', alchemist: 'alchemy',
};
export function whyNotClass(civ, id) {
  if (!PROFESSIONS[id]) return 'Unknown class';
  const t = CLASS_NEEDS[id];
  if (!t || civ.known[t] || (civ.classesOpen || []).includes(id) || startClasses(civ.ancestry).includes(id)) return null;
  return `Needs ${TECHS[t].label}`;
}
export const openClasses = (civ) => Object.keys(PROFESSIONS).filter(id => !whyNotClass(civ, id));
export function openPeoples(state, civ) {
  const out = [civ.ancestry];
  for (const t of state.treaties || []) {
    const o = t.a === civ.id ? t.b : t.b === civ.id ? t.a : null;
    if (o === null || o === undefined) continue;
    const anc = state.civs[o]?.ancestry;
    if (anc && !out.includes(anc)) out.push(anc);
  }
  return out;
}
const TRAITS = ['brave', 'cautious', 'curious', 'stubborn', 'loyal', 'proud', 'cheerful', 'grim'];
const TRAIT_CLASH = { brave: 'cautious', cautious: 'brave', proud: 'stubborn', stubborn: 'proud', cheerful: 'grim', grim: 'cheerful' };


export function xpForLevel(L) { return L <= 1 ? 0 : Math.round(100 * Math.pow(L - 1, 1.8)); }

export function makeCharacter(state, civId, ancestry, profession, stream, level = 1) {
  const r = () => rand(state, stream);
  const pickR = (a) => a[Math.floor(r() * a.length)];
  const attrs = {};
  for (const a of ATTRS) attrs[a] = 9 + Math.floor(r() * 4); // 9–12
  const [p1, p2] = PROFESSIONS[profession].attrs;
  attrs[p1] = Math.min(18, attrs[p1] + 4 + Math.floor(r() * 3)); // 13–18
  attrs[p2] = Math.min(18, attrs[p2] + 1 + Math.floor(r() * 3));
  for (const [k, v] of Object.entries((ANCESTRIES[ancestry] || ANCESTRIES.human).attrs)) attrs[k] = Math.max(1, Math.min(20, attrs[k] + v));
  const prof = { [profession]: 6 + Math.floor(r() * 4) };
  const second = pickR(Object.keys(PROFESSIONS).filter(p => p !== profession));
  prof[second] = 1 + Math.floor(r() * 3);
  const n = (ANCESTRIES[ancestry] || ANCESTRIES.human).names;
  const c = {
    id: null, civ: civId, name: `${pickR(n.first)} ${pickR(n.last)}`, ancestry, profession, attrs, prof,
    trait: pickR(TRAITS), level: 1, xp: 0, attrPoints: 0, talentPoints: 1, attrSpent: 0,
    health: 'healthy', healDays: 0, status: 'home', accomplishments: {}, deeds: [], kills: 0, talents: [],
  };
  if (level > 1) grantXp(c, xpForLevel(level), null);
  initMortal(state, c, stream); // GEN-01: an age and a background trait
  return c;
}

export function hireCost(c) { return hireCostOf(c); }

// ------------------------------------------------------------------ progression
export function grantXp(c, amount, accomplishmentId) {
  if (c.health === 'dead') return 0;
  if (accomplishmentId) {
    if (c.accomplishments[accomplishmentId]) return 0; // idempotent: each event grants once
    amount = Math.round(amount * xpFactor(c)); // GEN-01: the ambitious learn faster
    c.accomplishments[accomplishmentId] = amount;
  }
  c.xp += amount;
  let ups = 0;
  while (c.level < 15 && c.xp >= xpForLevel(c.level + 1)) {
    c.level++; c.talentPoints++; ups++;
    if (c.level % 2 === 0) c.attrPoints++;
  }
  return ups;
}

export function effectiveAttr(c, a) { return c.attrs[a]; }
export function attrMod(v) { return Math.max(-5, Math.min(5, Math.floor((v - 10) / 2))); }

// ------------------------------------------------------------------ the ancient site
// Hidden truth: what the precursors who built this place were. Drawn once at world
// generation, stored on the province, never regenerated.
export const VARIANTS = {
  engineers: {
    people: 'precursor engineers',
    hint: 'Bronze fittings and corroded gears jut from the stonework.',
    guardian: 'a bronze sentinel, still turning on its axle',
    relic: 'Gear-Heart of the Old Works',
    relicDesc: 'A fist-sized bronze mechanism that still turns when warmed. Its gearing is finer than anything your smiths can make.',
    tech: 'precursor_mechanics',
    recoverWarning: 'Removing a working mechanism from a sealed vault may disturb whatever it regulates.',
  },
  wardens: {
    people: 'ward-keepers of the Sundering',
    hint: 'Some of the standing stones hum faintly at dusk, and birds will not land on them.',
    guardian: 'a bound spirit in a circle of humming stones',
    relic: 'Ward-Stone of the Sundering',
    relicDesc: 'A palm-sized stone that is always cold. Spirits keep their distance from it.',
    tech: 'ward_lore',
    recoverWarning: 'The stone may be holding something in place.',
  },
  archivists: {
    people: 'archivists of the fallen world',
    hint: 'Every surface is carved with dense script in an unknown hand.',
    guardian: 'a silent figure of carved stone that watches the reading room',
    relic: 'The Sundered Codex',
    relicDesc: 'A book of metal leaves. Its diagrams of fields and seasons are startlingly practical; its commentary on the gods is not.',
    tech: 'precursor_agronomy',
    recoverWarning: 'Some of its text contradicts what your priests teach.',
  },
  // LOR-01: six more peoples of the old world, each with its own relic and lesson
  starwatchers: {
    people: 'star-watchers who charted the old sky',
    hint: 'Bronze rings and sighting-holes are set into the roof. On clear nights starlight falls on marked stones in the floor.',
    guardian: 'a great armillary of bronze rings that sweeps the hall with blades of light',
    relic: 'Orrery of the First Sky',
    relicDesc: 'Nested rings of bronze and crystal that turn on their own, keeping the sky as it stood before the Sundering. Its tables give the seasons to the day.',
    tech: 'precursor_astronomy',
    recoverWarning: 'The rings of the hall turn only while the orrery sits at their centre. Nobody knows what they are counting down to.',
  },
  healers: {
    people: 'healers of the sleeping wards',
    hint: 'Rows of stone beds line the entrance, and the air smells of herbs that grow nowhere near.',
    guardian: 'a tall figure of white porcelain with too many careful hands',
    relic: 'Vessel of Quiet Blood',
    relicDesc: 'A flask of white glass that never runs dry of a clear, bitter draught. A drop closes a wound; a cup is said to break a fever.',
    tech: 'precursor_medicine',
    recoverWarning: 'The wards were sealed for a reason. Whatever the healers could not cure may still sleep in them.',
  },
  forgewrights: {
    people: 'forge-wrights who worked the mountain\'s fire',
    hint: 'The stones are warm to the touch, and old slag spills from the vents like black glass.',
    guardian: 'a hulk of riveted iron plates with a furnace for a heart',
    relic: 'The Ember Anvil',
    relicDesc: 'A small anvil of dark metal that glows when struck and never cools. Blades made on it keep their edge for years.',
    tech: 'precursor_metallurgy',
    recoverWarning: 'The anvil draws the deep fire upward. Take it, and the fire may go elsewhere.',
  },
  beastcallers: {
    people: 'beast-callers who tamed the wild herds',
    hint: 'Carved herds of horned beasts run along every wall, and animal tracks lead in but never out.',
    guardian: 'a horned beast of stone and moss that still breathes',
    relic: 'Horn of the Herds',
    relicDesc: 'A spiral horn banded in old silver. Every beast that hears it lifts its head and waits.',
    tech: 'beast_lore',
    recoverWarning: 'The horn has kept the beasts of these hills quiet for a thousand years.',
  },
  tidewrights: {
    people: 'tide-wrights who ruled the waters',
    hint: 'Water runs uphill in narrow stone channels and vanishes into the walls.',
    guardian: 'a coiled serpent of green bronze in a basin that never drains',
    relic: 'The Tide Compass',
    relicDesc: 'A bowl of green bronze with a floating needle that points not north but to the nearest water, above ground or below.',
    tech: 'precursor_hydraulics',
    recoverWarning: 'Every channel in the ruin runs toward the compass. Without it, the water will find its own way.',
  },
  dreamers: {
    people: 'dreamers who walked between worlds in their sleep',
    hint: 'Everyone who sleeps near the entrance dreams of the same door.',
    guardian: 'a shape that is only there when nobody looks at it',
    relic: 'Mirror of Far Sleep',
    relicDesc: 'A disc of black glass. Those who sleep beside it dream of distant places, and wake knowing true things about them.',
    tech: 'dream_lore',
    recoverWarning: 'The dreams of this place are held in the mirror. Carried home, they will be dreamed by others.',
  },
};
export { RUIN_PEOPLES } from './geo/population.js';

// Discovered knowledge (RES-01 "discovered" route): only offered with evidence.
export const DISCOVERED_TECHS = {
  precursor_mechanics: { field: 'engineering', cost: 300, label: 'Precursor gearing', effect: 'Artisan workshops may use Precursor gearing: 70 civilian goods from 10 timber and 8 iron.', discovered: true },
  ward_lore: { field: 'supernatural', cost: 300, label: 'Ward lore', effect: 'Temples may perform Warding rites: 7 Unity from 4 goods, and wards calm nearby threats.', discovered: true },
  precursor_agronomy: { field: 'nature', cost: 300, label: 'Precursor agronomy', effect: 'Farms may use Precursor rotation: 8,400 food with no tools.', discovered: true },
  precursor_astronomy: { field: 'society', cost: 300, label: 'Star tables', effect: 'Libraries may keep Star tables: 18 scholars from 6 goods, with no mana.', discovered: true },
  precursor_medicine: { field: 'nature', cost: 300, label: 'Quiet-blood physic', effect: 'Infirmaries may brew Quiet blood: 3 goods make 2 Unity as the sick recover.', discovered: true },
  precursor_metallurgy: { field: 'engineering', cost: 300, label: 'Ember forging', effect: 'Smithies may use Ember forging: 24 equipment from 12 iron and 2 timber.', discovered: true },
  beast_lore: { field: 'nature', cost: 300, label: 'Beast-calling', effect: 'Studs may call the wild herds: 24 horses from 1,500 food.', discovered: true },
  precursor_hydraulics: { field: 'engineering', cost: 300, label: 'Tide-wright pumps', effect: 'Mines may use Tide-wright pumps: 62 iron from 12 timber, the deep water drained.', discovered: true },
  dream_lore: { field: 'supernatural', cost: 300, label: 'Dream lore', effect: 'Academies may keep a Dreaming hall: 9 supernatural research from 6 goods.', discovered: true },
};
Object.assign(TECHS, DISCOVERED_TECHS);
BUILDINGS.workshop.methods.precursor = { label: 'Precursor gearing', in: { timber: 10, iron: 8 }, out: { civgoods: 70 }, needs: 'precursor_mechanics' };
BUILDINGS.temple.methods.warding = { label: 'Warding rites', in: { civgoods: 4 }, out: { unity: 7 }, needs: 'ward_lore' };
BUILDINGS.farm.methods.precursor = { label: 'Precursor rotation', in: {}, out: { food: 8400 }, needs: 'precursor_agronomy' };
BUILDINGS.library.methods.stars = { label: 'Star tables', in: { civgoods: 6 }, out: { scholars: 18 }, needs: 'precursor_astronomy' };
BUILDINGS.infirmary.methods.quiet = { label: 'Quiet blood', in: { civgoods: 3 }, out: { unity: 2 }, needs: 'precursor_medicine' };
BUILDINGS.smithy.methods.ember = { label: 'Ember forging', in: { iron: 12, timber: 2 }, out: { equipment: 24 }, needs: 'precursor_metallurgy' };
BUILDINGS.stud.methods.calling = { label: 'Beast-calling', in: { food: 1500 }, out: { horses: 24 }, needs: 'beast_lore' };
BUILDINGS.mine.methods.pumped = { label: 'Tide-wright pumps', in: { timber: 12 }, out: { iron: 62 }, needs: 'precursor_hydraulics' };
BUILDINGS.academy.methods.dreaming = { label: 'Dreaming hall', in: { civgoods: 6 }, out: { supernatural: 9 }, needs: 'dream_lore' };

// Authored node graph. `requires` = hard prerequisite; `lethal` marks known deadly risk.
export const NODES = {
  causeway: {
    title: 'The broken causeway',
    text: () => 'The old road to the ruin has collapsed into a ravine choked with rubble and thorn. There is no way in until a path is made.',
    approaches: [
      { id: 'clear', label: 'Clear the rubble', tag: 'Physical', attr: 'str', prof: 'warrior', altProf: 'paladin', dc: 12, days: 8, coop: true, fail: 'injury', next: 'door', ok: 'The rubble is cleared and the causeway is passable again.' },
      { id: 'path', label: 'Find the old path', tag: 'Survival', attr: 'wis', prof: 'ranger', altProf: 'druid', dc: 12, days: 5, fail: 'setback', next: 'door', ok: 'A goat track along the cliff leads round the collapse.' },
      { id: 'span', label: 'Span the ravine', tag: 'Mechanical', attr: 'int', prof: 'rogue', altProf: 'mage', dc: 12, days: 9, fail: 'setback', next: 'door', ok: 'Beams and ropes carry a walkway across the ravine.' },
    ],
  },
  door: {
    title: 'The sealed door',
    text: (v) => `A great door of bronze and stone closes the hillside. ${VARIANTS[v].hint}`,
    approaches: [
      { id: 'translate', label: 'Translate the inscriptions', tag: 'Intellectual', attr: 'int', prof: 'mage', altProf: 'bard', dc: 18, days: 10, fail: 'setback', next: 'hall', ok: 'The inscriptions name the door\'s opening phrase. It swings open without force.', evidence: 'script' },
      { id: 'mechanism', label: 'Study the mechanism', tag: 'Mechanical', attr: 'int', prof: 'rogue', altProf: 'mage', dc: 18, days: 8, fail: 'injury', next: 'hall', ok: 'Counterweights are found and freed; the door grinds open.' },
      { id: 'pick', label: 'Pick the inner lock', tag: 'Stealth', attr: 'dex', prof: 'rogue', dc: 18, days: 6, fail: 'injury', next: 'hall', ok: 'A service hatch beside the door gives way to careful hands.' },
      { id: 'force', label: 'Force the door', tag: 'Physical', attr: 'str', prof: 'warrior', altProf: 'paladin', dc: 24, days: 6, coop: true, fail: 'injury', next: 'hall', alerts: true, ok: 'The door gives with a crash that echoes through the halls below. Something stirs.' },
    ],
  },
  hall: {
    title: 'The inner hall',
    text: (v, ev) => `Beyond the door lies a long hall of ${VARIANTS[v].people}. ${ev.guardian_seen ? `Ahead waits ${VARIANTS[v].guardian}.` : 'Something moves in the dark at its far end.'}`,
    approaches: [
      { id: 'records', label: 'Read the wall records', tag: 'Intellectual', attr: 'int', prof: 'mage', altProf: 'necromancer', dc: 18, days: 12, fail: 'setback', next: 'hall', evidence: 'password', ok: 'The records describe the guardian, and the words that once commanded it.', once: 'password' },
      { id: 'passage', label: 'Find a service passage', tag: 'Mechanical', attr: 'int', prof: 'rogue', altProf: 'mage', dc: 18, days: 8, fail: 'setback', next: 'sanctum', ok: 'A maintenance crawlway runs behind the walls, straight to the sanctum.' },
      { id: 'drafts', label: 'Follow the air currents', tag: 'Survival', attr: 'wis', prof: 'ranger', altProf: 'druid', dc: 18, days: 8, fail: 'setback', next: 'sanctum', ok: 'A draught leads through a collapsed side chamber and round the guardian.' },
      { id: 'advance', label: 'Advance on the guardian', tag: 'Move', days: 1, next: 'guardian', ok: 'The party advances down the hall.' },
    ],
  },
  guardian: {
    title: 'The guardian',
    text: (v, ev, site) => `Before the sanctum stands ${VARIANTS[v].guardian}.${site.guardian === 'alerted' ? ' It is fully roused by the forced door.' : ''}`,
    approaches: [
      { id: 'password', label: 'Speak the old command', tag: 'Social', attr: 'cha', prof: 'warlock', altProf: 'bard', dc: 12, days: 2, requires: 'password', cap: null, fail: 'injury', next: 'sanctum', ok: 'The guardian hears the old words and goes still.', guardian: 'dormant' },
      { id: 'sneak', label: 'Slip past it', tag: 'Stealth', attr: 'dex', prof: 'rogue', altProf: 'monk', dc: 18, alertedDc: 24, days: 3, fail: 'injury', next: 'sanctum', ok: 'One by one, the party slips past while it watches the hall.' },
      { id: 'fight', label: 'Destroy the guardian', tag: 'Physical', attr: 'str', prof: 'warrior', altProf: 'paladin', dc: 18, alertedDc: 24, days: 4, coop: true, fail: 'injury', lethal: true, next: 'sanctum', ok: 'After a desperate fight, the guardian falls.', guardian: 'destroyed' },
    ],
  },
  sanctum: {
    title: 'The sanctum',
    text: (v) => `At the heart of the ruin rests the ${VARIANTS[v].relic}. ${VARIANTS[v].relicDesc}`,
    choices: [
      { id: 'recover', label: 'Recover it and bring it home', desc: 'Your scholars can study the real thing. Full discovery, and the relic enters your treasury.' },
      { id: 'document', label: 'Document it and leave it in place', desc: 'Careful drawings and notes. The knowledge can be developed, but it will take half again as long.' },
      { id: 'seal', label: 'Seal the ruin', desc: 'Close the sanctum to everyone, for good. No discovery; your people honour the restraint (+40 Unity, +5 legitimacy).' },
    ],
  },
};

// Encounter archetypes (vertical slice: 20). Each ruin draws its own obstacle at every stage of the
// way in: six on the approach, three at the entrance, four in the inner halls; the guardian is the
// precursors' own (three kinds); and four kinds of lair hold the open land (threats.js). A site's
// route is fixed when the world is made (`site.route`); older sites without one keep the classic way.
const A = (id, label, tag, attr, prof, altProf, dc, days, fail, next, ok, more = {}) => ({ id, label, tag, attr, prof, altProf, dc, days, fail, next, ok, ...more });
const ADVANCE = { id: 'advance', label: 'Advance on the guardian', tag: 'Move', days: 1, next: 'guardian', ok: 'The party advances.' };
Object.assign(NODES, {
  // ---- the approach (stage: causeway) ----
  flooded_stair: {
    stage: 'causeway', title: 'The drowned stair',
    text: () => 'The only way down to the ruin is a great stair, drowned in black water a spear\'s length deep.',
    approaches: [
      A('dive', 'Dive and swim the stair', 'Physical', 'sta', 'warrior', 'monk', 12, 4, 'injury', 'door', 'Lungs burning, the party surfaces in a dry gallery beyond the water.'),
      A('drain', 'Open the old sluices', 'Mechanical', 'int', 'rogue', 'mage', 12, 10, 'setback', 'door', 'A rusted sluice gives way; the water drains off into the dark.', { coop: true }),
      A('dryway', 'Find a dry way round', 'Survival', 'wis', 'ranger', 'druid', 18, 6, 'setback', 'door', 'A fox run along the cliff leads in above the water line.'),
    ],
  },
  thorn_maze: {
    stage: 'causeway', title: 'The thorn maze',
    text: () => 'Iron-hard thorn has grown over the approach in a maze taller than a rider. The old road is lost in it.',
    approaches: [
      A('hack', 'Hack a way through', 'Physical', 'str', 'warrior', 'paladin', 12, 8, 'injury', 'door', 'Bloodied but through: a lane is cut to the ruin.', { coop: true }),
      A('wood', 'Ask the wood to part', 'Supernatural', 'wis', 'druid', 'shaman', 12, 5, 'setback', 'door', 'The thorn draws back with a long creak, as if it had been waiting to be asked.', { cap: 'natural' }),
      A('gap', 'Find the deer paths', 'Survival', 'dex', 'ranger', 'rogue', 12, 6, 'setback', 'door', 'Low deer paths wind through the maze to the ruin\'s outer wall.'),
    ],
  },
  squatters: {
    stage: 'causeway', title: 'Squatters in the ruin',
    text: () => 'Outlaws have made a camp in the outer ruin. Their leader demands a toll from anyone who would go further.',
    approaches: [
      A('parley', 'Talk your way past', 'Social', 'cha', 'bard', 'rogue', 12, 3, 'setback', 'door', 'A good story and a better promise: the outlaws wave the party through.'),
      A('drive', 'Drive them out', 'Physical', 'str', 'warrior', 'paladin', 18, 4, 'injury', 'door', 'After a short, ugly fight the outlaws scatter into the hills.', { coop: true }),
      A('night', 'Slip past at night', 'Stealth', 'dex', 'rogue', 'monk', 12, 3, 'injury', 'door', 'The party passes the sleeping camp without a sound.'),
    ],
  },
  sinkhole: {
    stage: 'causeway', title: 'The sinking ground',
    text: () => 'The ground before the ruin is honeycombed with sinkholes. A pack mule has already vanished into one.',
    approaches: [
      A('probe', 'Probe a safe path', 'Survival', 'wis', 'ranger', 'monk', 12, 6, 'injury', 'door', 'Pole by pole, a safe path is marked across the ground.'),
      A('plank', 'Lay planks and props', 'Physical', 'str', 'warrior', 'rogue', 12, 10, 'setback', 'door', 'A walkway of planks and props bridges the worst of it.', { coop: true }),
      A('map', 'Map the hollows below', 'Intellectual', 'int', 'mage', 'rogue', 12, 8, 'setback', 'door', 'The hollows follow old drains; the solid ground lies between them.'),
    ],
  },
  rope_bridge: {
    stage: 'causeway', title: 'The rotten bridge',
    text: () => 'The ruin stands across a gorge. The only crossing is a rope bridge, grey with age.',
    approaches: [
      A('cross', 'Cross with care', 'Physical', 'dex', 'ranger', 'monk', 12, 2, 'injury', 'door', 'One at a time, light-footed, the party crosses.'),
      A('rebuild', 'Rebuild the bridge', 'Mechanical', 'int', 'rogue', 'warrior', 12, 10, 'setback', 'door', 'New ropes and planks: the bridge will carry the party, and those who come after.', { coop: true }),
      A('climb', 'Climb down and up the gorge', 'Physical', 'sta', 'warrior', 'ranger', 18, 6, 'injury', 'door', 'A day down, a day up: the party reaches the far side.'),
    ],
  },
  // ---- the entrance (stage: door) ----
  riddle_gate: {
    stage: 'door', title: 'The gate of faces',
    text: (v) => `A gate of carved faces closes the way. When anyone draws near, a mouth of stone asks a question in an old tongue. ${VARIANTS[v].hint}`,
    approaches: [
      A('answer', 'Answer the question', 'Intellectual', 'int', 'mage', 'bard', 18, 10, 'setback', 'hall', 'The answer is spoken; the faces close their eyes and the gate swings open.', { evidence: 'script' }),
      A('hymn', 'Sing the old hymn of the place', 'Social', 'cha', 'bard', 'priest', 18, 6, 'setback', 'hall', 'The faces listen, and the gate opens to the song.'),
      A('force', 'Break the gate', 'Physical', 'str', 'warrior', 'paladin', 24, 6, 'injury', 'hall', 'Stone faces shatter; the noise rolls through the halls below. Something stirs.', { coop: true, alerts: true }),
    ],
  },
  collapsed_shaft: {
    stage: 'door', title: 'The fallen entrance',
    text: (v) => `The entrance has fallen in. Only a narrow shaft leads down into the dark. ${VARIANTS[v].hint}`,
    approaches: [
      A('descend', 'Climb down the shaft', 'Stealth', 'dex', 'rogue', 'monk', 18, 4, 'injury', 'hall', 'Hand over hand, the party reaches the floor of the hall.'),
      A('dig', 'Dig the entrance out', 'Physical', 'str', 'warrior', 'paladin', 18, 12, 'setback', 'hall', 'The rubble is cleared; the old entrance stands open again.', { coop: true, alerts: true }),
      A('hoist', 'Rig ropes and pulleys', 'Mechanical', 'int', 'rogue', 'mage', 18, 6, 'injury', 'hall', 'A hoist lowers the party and its packs in safety.'),
    ],
  },
  // ---- the inner halls (stage: hall) ----
  trap_corridor: {
    stage: 'hall', title: 'The corridor of plates',
    text: (v, ev) => `A long corridor of ${VARIANTS[v].people}, its floor set with pressure plates and its walls with dart slots. ${ev.guardian_seen ? `Beyond waits ${VARIANTS[v].guardian}.` : 'Something waits at its end.'}`,
    approaches: [
      A('disarm', 'Disarm the traps', 'Stealth', 'dex', 'rogue', 'monk', 18, 8, 'injury', 'sanctum', 'Plate by plate the traps are jammed, and a side door to the sanctum is found.'),
      A('pattern', 'Study the pattern of the plates', 'Intellectual', 'int', 'mage', 'rogue', 18, 10, 'setback', 'hall', 'The plates spell out the words that once let the keepers pass, and command their guardian.', { evidence: 'password', once: 'password' }),
      ADVANCE,
    ],
  },
  spider_nest: {
    stage: 'hall', title: 'The spider galleries',
    text: (v, ev) => `Giant spiders nest in the galleries of ${VARIANTS[v].people}. Older explorers hang in their webs. ${ev.guardian_seen ? `Beyond waits ${VARIANTS[v].guardian}.` : ''}`,
    approaches: [
      A('notes', 'Cut down the dead and read their notes', 'Intellectual', 'int', 'mage', 'bard', 18, 8, 'injury', 'hall', 'A dead explorer\'s journal holds the old command for the guardian.', { evidence: 'password', once: 'password' }),
      A('ceiling', 'Creep along the beams', 'Stealth', 'dex', 'rogue', 'ranger', 18, 6, 'injury', 'sanctum', 'Above the webs, the party reaches the sanctum unseen.'),
      A('burn', 'Burn the nests', 'Physical', 'str', 'warrior', 'paladin', 18, 4, 'injury', 'guardian', 'The galleries burn clean. The way to the guardian is open.', { coop: true }),
      ADVANCE,
    ],
  },
  flooded_vault: {
    stage: 'hall', title: 'The flooded vaults',
    text: (v, ev) => `The lower vaults of ${VARIANTS[v].people} are flooded to the chest. ${ev.guardian_seen ? `Above the water stands ${VARIANTS[v].guardian}.` : 'Something moves above the water line.'}`,
    approaches: [
      A('swim', 'Swim the sunken passage', 'Physical', 'sta', 'warrior', 'monk', 18, 5, 'injury', 'sanctum', 'Through a sunken door, the party comes up inside the sanctum.'),
      A('marks', 'Read the water-marks on the walls', 'Supernatural', 'wis', 'priest', 'druid', 18, 10, 'setback', 'hall', 'Prayers cut at the water line name the guardian, and the words that bind it.', { cap: 'spiritual', evidence: 'password', once: 'password' }),
      ADVANCE,
    ],
  },
});
for (const id of ['causeway', 'door', 'hall', 'guardian']) NODES[id].stage = id;
export const ROUTE_POOL = {
  causeway: ['causeway', 'flooded_stair', 'thorn_maze', 'squatters', 'sinkhole', 'rope_bridge'],
  door: ['door', 'riddle_gate', 'collapsed_shaft'],
  hall: ['hall', 'trap_corridor', 'spider_nest', 'flooded_vault'],
};
// the encounter archetypes: site obstacles, the three guardians and the four lairs of the open land
export const ENCOUNTERS = [...Object.values(ROUTE_POOL).flat(), ...Object.keys(VARIANTS).map(v => `guardian:${v}`), 'lair:bandits', 'lair:wolves', 'lair:brigands', 'lair:haunting'];
// A ruin's way in, drawn from its own stream (the world generator's draws are unchanged).
export function pickRoute(seed, pid) {
  const rng = makeLocalRng(hashString('route:' + seed + ':' + pid));
  const out = {};
  for (const [stage, pool] of Object.entries(ROUTE_POOL)) out[stage] = pool[Math.floor(rng() * pool.length)];
  return out;
}
// The node an expedition faces at a stage of this site.
export function siteNode(site, stage) { return NODES[(site && site.route && site.route[stage]) || stage]; }
export function expNode(state, exp) { return siteNode(state.provinces[exp.site].site, exp.node); }

// ------------------------------------------------------------------ party mechanics
export function pairKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
export function affinity(state, a, b) {
  const k = pairKey(a.id, b.id);
  if (state.pairs[k] === undefined) {
    let v = Math.round(rand(state, 'pairs') * 16) - 4; // −4 … +12
    if (TRAIT_CLASH[a.trait] === b.trait) v -= 12;
    if (a.trait === b.trait) v += 5;
    if (a.ancestry !== b.ancestry) v -= 2;
    v += markAffinity(a) + markAffinity(b);
    state.pairs[k] = Math.max(-30, Math.min(30, v));
  }
  return state.pairs[k];
}
export function cohesion(state, members, shared = 0) {
  if (members.length < 2) return null;
  let sum = 0, n = 0;
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) { sum += affinity(state, members[i], members[j]); n++; }
  const legend = partyHas(members, 'command_f') ? 10 : 0;
  return Math.max(0, Math.min(100, Math.round(60 + sum / n + Math.max(-10, Math.min(10, shared)) + legend)));
}
export function cohesionMod(c) {
  if (c === null) return 0;
  if (c >= 90) return 2; if (c >= 75) return 1; if (c >= 50) return 0; if (c >= 30) return -1; return -2;
}

export function chars(state, ids) { return ids.map(id => state.characters.find(c => c.id === id)); }

// Situational modifiers, itemised so the UI can explain them.
export function situational(state, exp, actor, ap) {
  const items = [];
  if (actor.health === 'injured') items.push(['Injured', -2]);
  const prog = (exp ? state.provinces[exp.site].site.progress?.[`${exp.civ}:${exp.node}`] : 0) || 0;
  if (prog) items.push(['Earlier partial progress', Math.min(4, prog)]);
  const party = exp ? chars(state, exp.members).filter(c => c && c.health !== 'dead' && c.health !== 'grave') : [actor];
  if (ap.coop && exp) {
    const cm = cohesionMod(cohesion(state, party, exp.shared || 0));
    if (cm) items.push([`Party cohesion`, cm]);
    const helpers = party.filter(c => c !== actor && c.health === 'healthy').length;
    if (helpers) items.push([`${helpers} helping`, Math.min(partyHas(party, 'command_b') ? 3 : 2, helpers)]);
    if (partyHas(party, 'command_a')) items.push(['Rally', 1]);
    if (partyHas(party, 'command_d')) items.push(['Coordinated assault', 1]);
  }
  // talents (ch. 12): each applies once, to the context it names
  const tag = ap.tag;
  if ((tag === 'Survival' || tag === 'Physical') && party.some(c => c !== actor && hasTalent(c, 'command_c'))) items.push(['Tactical assessment', 1]);
  if (tag === 'Physical') {
    const n = (hasTalent(actor, 'offence_a') ? 1 : 0) + (hasTalent(actor, 'offence_d') ? 1 : 0);
    if (n) items.push(['Weapon training', n]);
  }
  if ((ap.id === 'force' || ap.id === 'fight') && hasTalent(actor, 'offence_b')) items.push(['Powerful strike', 1]);
  if (ap.id === 'fight' && hasTalent(actor, 'offence_c')) items.push(['Armour penetration', 2]);
  if (exp && exp.node === 'guardian') {
    if (partyHas(party, 'protection_b')) items.push(['Resistance practice', 1]);
    if ((ap.id === 'sneak' || ap.id === 'password') && state.provinces[exp.site].site.variant === 'wardens' && partyHas(party, 'protection_c')) items.push(['Counterspell', 2]);
  }
  if (ap.attr === 'sta' && hasTalent(actor, 'defence_a')) items.push(['Shield training', 2]);
  if (ap.attr === 'dex' && hasTalent(actor, 'precision_a')) items.push(['Quick reflexes', 1]);
  if (tag === 'Stealth' && hasTalent(actor, 'precision_b')) items.push(['Marksmanship', 1]);
  if (tag === 'Intellectual' && exp && hasTalent(actor, 'utility_b')) items.push(['Efficient casting', 1]);
  for (const it of markItems(actor, { attr: ap.attr, tag, guardian: exp?.node === 'guardian' })) items.push(it); // GEN-01
  if (exp && exp.policy === 'cautious') items.push(['Careful preparation', 1]);
  if (exp && exp.fatigue) {
    const f = partyHas(party, 'command_e') ? Math.floor(exp.fatigue / 2) : exp.fatigue;
    if (f) items.push(['Fatigue', -f]);
  }
  const total = Math.max(-6, Math.min(6, items.reduce((s, [, v]) => s + v, 0)));
  return { items, total };
}

export function profFor(actor, ap) {
  const a = actor.prof[ap.prof] || 0;
  const b = ap.altProf ? actor.prof[ap.altProf] || 0 : 0;
  const c = ap.tag === 'Mechanical' ? Math.max(actor.prof.artificer || 0, actor.prof.engineer || 0) : 0; // artificers and engineers know every mechanism
  return Math.max(a, b, c);
}

export function checkModifier(state, exp, actor, ap) {
  return attrMod(effectiveAttr(actor, ap.attr)) + Math.floor(profFor(actor, ap) / 2) + situational(state, exp, actor, ap).total;
}

export function approachDc(site, ap) { return site.guardian === 'alerted' && ap.alertedDc ? ap.alertedDc : ap.dc; }

// Exact chance that d20 + mod ≥ dc.
export function passChance(mod, dc) {
  let n = 0;
  for (let r = 1; r <= 20; r++) if (r + mod >= dc) n++;
  return n / 20;
}

export function whyNotApproach(state, exp, actor, ap) {
  const ev = state.civs[exp.civ].evidence[exp.site] || {};
  if (!actor || actor.health === 'dead' || actor.health === 'grave') return 'Cannot act';
  if (ap.requires && !ev[ap.requires]) return 'You do not know the words';
  const cap = approachCap(ap); // CAP-01: the act itself needs a capability
  if (cap && !hasCap(actor, cap)) return `${actor.name.split(' ')[0]} lacks ${CAPS[cap].label}`;
  if (ap.once && ev[ap.once]) return 'Already done';
  if (ap.attr && exp.attempted[`${exp.node}:${ap.id}:${actor.id}`]) return `${actor.name.split(' ')[0]} failed badly at this; someone else must try`;
  return null;
}

export function bestActor(state, exp, ap) {
  const pool = chars(state, exp.members).filter(c => !whyNotApproach(state, exp, c, ap));
  if (!pool.length) return null;
  return pool.sort((a, b) => checkModifier(state, exp, b, ap) - checkModifier(state, exp, a, ap) || a.id - b.id)[0];
}

// What the party can see about the current node.
export function nodeView(state, exp) {
  const p = state.provinces[exp.site];
  const node = siteNode(p.site, exp.node);
  const ev = state.civs[exp.civ].evidence[exp.site] || {};
  const view = { title: node.title, text: node.text(p.site.variant, ev, p.site), options: [] };
  if (node.choices) {
    view.choices = node.choices;
    view.warning = VARIANTS[p.site.variant].recoverWarning;
    return view;
  }
  for (const ap of node.approaches) {
    if (ap.once && ev[ap.once]) continue;
    const actor = ap.attr ? bestActor(state, exp, ap) : null;
    const dc = approachDc(p.site, ap);
    let why = null;
    if (ap.requires && !ev[ap.requires]) why = 'Requires knowledge you do not have';
    else if (ap.attr && !actor) {
      const cap = approachCap(ap), party = chars(state, exp.members).filter(c => c && c.health !== 'dead' && c.health !== 'grave');
      why = cap && !party.some(c => hasCap(c, cap)) ? needText(cap) : 'No one able to try this';
    }
    const mod = actor ? checkModifier(state, exp, actor, ap) : 0;
    if (!why && ap.attr && passChance(mod, dc) === 0) why = 'No chance of success for anyone here';
    view.options.push({
      ap, dc, actor, why, mod,
      chance: ap.attr ? (actor ? passChance(mod, dc) : 0) : 1,
      cap: approachCap(ap),
      // CAP-01: only a party that can sense it is warned that this will rouse the guardian
      warn: ap.alerts && (() => { const g = groupCaps(chars(state, exp.members)); return g.arcane.length || g.perception.length ? `${(g.arcane[0] || g.perception[0]).name.split(' ')[0]} warns that this will rouse the guardian` : null; })(),
      risk: !ap.attr ? 'None' : ap.lethal ? 'Injury; a disastrous failure can kill' : ap.fail === 'injury' ? 'Injury on a bad failure' : 'Lost time on failure',
    });
  }
  return view;
}

// ------------------------------------------------------------------ expedition lifecycle
export const POLICIES = {
  cautious: { label: 'Cautious', supplies: 90, gold: 20, note: '+1 to every check' },
  balanced: { label: 'Balanced', supplies: 60, gold: 15 },
  bold: { label: 'Bold', supplies: 40, gold: 10 },
};
export function expeditionCost(n, policy) {
  const p = POLICIES[policy] || POLICIES.balanced;
  return { gold: p.gold * n, food: 60 * n, equipment: 2 * n };
}

export function knownSites(state, civ) {
  return state.provinces.filter(p => p.site && civ.knowledge[p.id] === 2);
}

export function whyNotExpedition(state, civ, siteId, memberIds, policy) {
  const p = state.provinces[siteId];
  if (!p || !p.site) return 'No ancient site there';
  if (civ.knowledge[siteId] < 2) return 'Survey the province first';
  if (p.site.sanctum === 'sealed') return 'The ruin has been sealed';
  if (p.site.flooded) return 'The vault has flooded and cannot be entered';
  if (p.site.sanctum !== 'intact' && (civ.evidence[siteId] || {}).documented) return 'Nothing left here for you to learn';
  if (!memberIds || !memberIds.length) return 'Choose at least one adventurer';
  if (memberIds.length > 6) return 'At most six adventurers';
  if (new Set(memberIds).size !== memberIds.length) return 'Duplicate member';
  for (const id of memberIds) {
    const c = state.characters.find(x => x.id === id);
    if (!c || c.civ !== civ.id) return 'Not in your service';
    if (c.status !== 'home') return `${c.name} is away`;
    if (c.health !== 'healthy') return `${c.name} is recovering from injury`;
  }
  if (state.expeditions.some(e => e.civ === civ.id && e.site === siteId && e.phase !== 'done')) return 'An expedition is already bound there';
  if (!expeditionRoute(state, civ, siteId)) return `No road leads to ${p.name}: it lies over the water, and none of your ports has a charted way to its shore`; // VOY-01
  return missingText(civ, expeditionCost(memberIds.length, policy));
}

function elog(state, exp, text) {
  exp.log.push({ day: state.day, text });
  if (exp.log.length > 40) exp.log.shift();
}

// enter a node, skipping obstacles already resolved in the persistent site state
export function enterNode(state, exp, nodeId) {
  const site = state.provinces[exp.site].site;
  const ev = (state.civs[exp.civ].evidence[exp.site] ||= {});
  if (nodeId === 'causeway' && site.causeway) nodeId = 'door';
  if (nodeId === 'door' && site.door) { elog(state, exp, 'The great door already stands open.'); nodeId = 'hall'; }
  if (nodeId === 'guardian' && (site.guardian === 'destroyed' || site.guardian === 'dormant')) { elog(state, exp, 'The guardian no longer bars the way.'); nodeId = 'sanctum'; }
  if (nodeId === 'hall') ev.door_seen = true;
  if (nodeId === 'guardian') ev.guardian_seen = true;
  if (nodeId === 'sanctum' && site.sanctum !== 'intact') {
    exp.node = 'sanctum';
    const takenBy = site.takenBy !== undefined ? state.civs[site.takenBy].short : null;
    elog(state, exp, takenBy ? `The plinth is empty. ${takenBy} took what lay here; marks of its removal remain.` : 'The sanctum is empty.');
    // traces can still be documented if this realm has not already done so
    exp.decision = ev.documented ? null : 'sanctum';
    if (!exp.decision) startReturn(state, exp, 'Nothing more to learn. The party turns for home.');
    return;
  }
  exp.node = nodeId;
  exp.decision = nodeId;
}

export function startReturn(state, exp, why) {
  if (why) elog(state, exp, why);
  exp.decision = null;
  exp.phase = 'home';
  exp.daysLeft = exp.travelDays;
}

export function launch(state, civ, siteId, memberIds, policy) {
  const cost = expeditionCost(memberIds.length, policy);
  for (const k in cost) post(civ, k, -cost[k], 'expeditions');
  const route = expeditionRoute(state, civ, siteId) || { days: 10, bySea: false }; // VOY-01: by road, or by ship where no road goes
  const travel = route.days;
  const exp = {
    id: state.nextId++, civ: civ.id, members: [...memberIds], site: siteId, policy,
    phase: 'out', daysLeft: Math.max(3, travel), travelDays: Math.max(3, travel),
    node: null, decision: null, acting: null, attempted: {}, supplies: (POLICIES[policy] || POLICIES.balanced).supplies + (partyHas(chars(state, memberIds), 'logistics_a') ? 15 : 0),
    fatigue: 0, shared: 0, log: [], outcome: null, started: state.day,
  };
  for (const c of chars(state, memberIds)) c.status = 'away';
  if (route.bySea) exp.bySea = route.port;
  elog(state, exp, route.bySea ? `The party takes ship at ${state.provinces[route.port].name} for ${state.provinces[siteId].name}: about ${exp.travelDays} days by road and sea.` : `The party sets out for ${state.provinces[siteId].name}: about ${exp.travelDays} days on the road.`);
  state.expeditions.push(exp);
  return exp;
}

// Player or AI picks an approach (or a sanctum choice, or withdrawal).
export function choose(state, exp, optionId, actorId) {
  if (exp.phase !== 'site' || !exp.decision) return 'The party is not waiting for orders';
  if (optionId === 'withdraw') { startReturn(state, exp, 'The party withdraws from the ruin.'); exp.outcome = exp.outcome || 'withdrew'; return null; }
  const node = expNode(state, exp);
  if (node.choices) return sanctumChoice(state, exp, optionId);
  const ap = node.approaches.find(a => a.id === optionId);
  if (!ap) return 'Unknown approach';
  let actor = null;
  if (ap.attr) {
    actor = actorId ? state.characters.find(c => c.id === actorId && exp.members.includes(c.id)) : bestActor(state, exp, ap);
    const why = whyNotApproach(state, exp, actor, ap);
    if (why) return why;
  } else if (ap.requires && !(state.civs[exp.civ].evidence[exp.site] || {})[ap.requires]) return 'Requires knowledge you do not have';
  exp.acting = { ap: ap.id, actor: actor ? actor.id : null };
  exp.decision = null;
  exp.daysLeft = ap.days;
  elog(state, exp, ap.attr ? `${actor.name} attempts: ${ap.label.toLowerCase()}.` : ap.ok);
  return null;
}

export function injure(state, exp, c, severity) {
  const where = exp.where || `in the ruins of ${state.provinces[exp.site].name}`; // VOY-01: voyages die at sea
  const party = chars(state, exp.members).filter(m => m.health !== 'dead');
  if (!exp.warded && partyHas(party.filter(m => m.health === 'healthy' || m.health === 'injured'), 'protection_a')) {
    exp.warded = true;
    elog(state, exp, `A ward flares: the harm meant for ${c.name} is turned aside.`);
    return;
  }
  if (severity === 'death' && (hasTalent(c, 'offence_f') || partyHas(party, 'protection_f'))) { severity = 'grave'; elog(state, exp, `${c.name} survives what should have been a killing blow.`); }
  if (severity === 'grave' && partyHas(party, 'protection_d')) { severity = 'injured'; elog(state, exp, 'A barrier takes the worst of it.'); }
  const before = c.health;
  if (severity === 'death') {
    c.health = 'dead'; c.status = 'dead';
    state.civs[c.civ].stats.deaths += 1;
    elog(state, exp, `${c.name} is killed.`);
    log(state, c.civ, `${c.name} died ${where}.`, true);
    recordDeath(state, c, `wounds taken ${where}`);
    return;
  }
  c.health = (before === 'injured' && !partyHas(party, 'protection_d')) || severity === 'grave' ? 'grave' : 'injured';
  c.healDays = c.health === 'grave' ? 240 : 90;
  elog(state, exp, `${c.name} is ${c.health === 'grave' ? 'gravely injured' : 'injured'}.`);
  // GEN-01: a grave wound may leave a lasting mark
  if (c.health === 'grave' && rand(state, `scar:${c.id}`) < 0.35) {
    const left = ['scarred', 'one_eyed', 'lame'].filter(x => !(c.marks || []).includes(x));
    if (left.length) { const m = left[Math.floor(rand(state, `scar:${c.id}`) * left.length)]; (c.marks ||= []).push(m); elog(state, exp, `The wound will leave ${c.name} ${MARKS[m].label.toLowerCase()}.`); }
  }
  // field treatment: a healthy priest or druid may reduce severity one step (recovery from a nonfatal failure)
  const healer = (m) => Math.max(m.prof.priest || 0, m.prof.druid || 0, m.prof.shaman || 0, hasTalent(m, 'restoration_b') ? Math.max(m.prof.paladin || 0, m.prof.bard || 0) : 0);
  const doc = chars(state, exp.members).filter(m => m !== c && m.health === 'healthy' && healer(m) > 0)
    .sort((a, b) => healer(b) - healer(a))[0];
  if (doc) {
    const mod = attrMod(doc.attrs.wis) + Math.floor(healer(doc) / 2);
    const roll = 1 + Math.floor(rand(state, `exp:${exp.id}`) * 20);
    if (roll + mod >= 12) {
      c.health = c.health === 'grave' ? 'injured' : 'healthy';
      c.healDays = c.health === 'injured' ? 90 : 0;
      elog(state, exp, `${doc.name} treats the wound (${roll}+${mod} vs 12): ${c.name} is now ${c.health === 'healthy' ? 'fit to go on' : 'only lightly hurt'}.`);
      grantXp(doc, 60, `${exp.id}:treat:${c.id}:${state.day}`);
      bumpAffinity(state, doc, c, 4, `${exp.id}:rescue:${doc.id}:${c.id}`);
    } else elog(state, exp, `${doc.name} cannot do more (${roll}+${mod} vs 12).`);
  }
}

function bumpAffinity(state, a, b, delta, eventId) {
  state.affinityEvents ||= {};
  if (state.affinityEvents[eventId]) return;
  state.affinityEvents[eventId] = true;
  const k = pairKey(a.id, b.id);
  affinity(state, a, b);
  state.pairs[k] = Math.max(-30, Math.min(30, state.pairs[k] + delta));
}

// Performs the d20 check for the approach in progress and applies the result.
function resolveCheck(state, exp) {
  const node = expNode(state, exp);
  const { ap: apId, actor: actorId } = exp.acting;
  const ap = node.approaches.find(a => a.id === apId);
  const site = state.provinces[exp.site].site;
  const civ = state.civs[exp.civ];
  const ev = (civ.evidence[exp.site] ||= {});
  exp.acting = null;
  if (!ap.attr) { finishSuccess(state, exp, ap, null, 0); return; }
  const actor = state.characters.find(c => c.id === actorId);
  if (!actor || actor.health === 'dead' || actor.health === 'grave') { exp.decision = exp.node; elog(state, exp, 'The attempt never happens.'); return; }
  const dc = approachDc(site, ap);
  const sit = situational(state, exp, actor, ap);
  const mod = attrMod(effectiveAttr(actor, ap.attr)) + Math.floor(profFor(actor, ap) / 2) + sit.total;
  const roll = 1 + Math.floor(rand(state, `exp:${exp.id}`) * 20);
  let margin = roll + mod - dc;
  if (margin <= -10 && ap.id === 'fight' && hasTalent(actor, 'offence_e')) margin = -9;
  const detail = `(d20 ${roll} ${mod >= 0 ? '+' : '−'} ${Math.abs(mod)} vs DC ${dc})`;
  if (margin >= 0) {
    elog(state, exp, `${margin >= 5 ? 'Exceptional success' : 'Success'} ${detail}. ${ap.ok}`);
    if (margin >= 5) { exp.fatigue = 0; exp.supplies += 5; }
    const xp = dc >= 24 ? 300 : dc >= 18 ? 200 : 100;
    const ups = grantXp(actor, xp + (margin >= 5 ? 50 : 0), `${state.provinces[exp.site].id}:${exp.civ}:${exp.node}:${ap.id}`);
    if (ups) elog(state, exp, `${actor.name} reaches level ${actor.level}.`);
    if (dc >= 18 && !actor.accomplishments[`prof:${exp.node}:${ap.id}`]) {
      actor.accomplishments[`prof:${exp.node}:${ap.id}`] = 1;
      actor.prof[ap.prof] = Math.min(20, (actor.prof[ap.prof] || 0) + 1);
    }
    for (const m of chars(state, exp.members)) if (m !== actor) grantXp(m, Math.round(xp / 4), `${exp.id}:${exp.node}:${ap.id}:share`);
    exp.shared = Math.min(10, (exp.shared || 0) + 1);
    findTreasure(state, exp, actor, margin);
    finishSuccess(state, exp, ap, actor, margin);
    return;
  }
  // failure bands
  const key = `${exp.civ}:${exp.node}`;
  site.progress ||= {};
  if (margin >= -4) {
    site.progress[key] = Math.min(4, (site.progress[key] || 0) + 2);
    grantXp(actor, 25, `${exp.id}:${exp.node}:${ap.id}:${actor.id}:partial`);
    elog(state, exp, `Partial progress ${detail}. Not through yet, but what was learned will help the next attempt (+2).`);
  } else if (margin >= -9) {
    exp.fatigue = Math.min(3, exp.fatigue + 1);
    exp.attempted[`${exp.node}:${ap.id}:${actor.id}`] = true;
    if (ap.fail === 'injury') { elog(state, exp, `Major failure ${detail}.`); injure(state, exp, actor, 'injured'); }
    else { const lost = partyHas(chars(state, exp.members), 'logistics_b') ? 5 : 10; exp.supplies = Math.max(0, exp.supplies - lost); elog(state, exp, `Major failure ${detail}. ${lost} days of supplies are lost to the effort.`); }
  } else {
    exp.attempted[`${exp.node}:${ap.id}:${actor.id}`] = true;
    if (ap.fail === 'injury') { elog(state, exp, `Disastrous failure ${detail}.`); injure(state, exp, actor, ap.lethal ? 'death' : 'grave'); }
    else { exp.supplies = Math.max(0, exp.supplies - (partyHas(chars(state, exp.members), 'logistics_b') ? 8 : 15)); exp.fatigue = 3; elog(state, exp, `Disastrous failure ${detail}. The party is exhausted and supplies are spoiled.`); }
  }
  if (ap.id === 'force' && margin < 0 && site.guardian === 'active') { site.guardian = 'alerted'; elog(state, exp, 'The noise has roused whatever guards this place.'); }
  // back to the same node for a new decision
  if (!chars(state, exp.members).some(c => c.health === 'healthy' || c.health === 'injured')) {
    startReturn(state, exp, 'No one is fit to continue. The support crew carries the party out.');
    exp.outcome = 'failed';
    return;
  }
  exp.decision = exp.node;
}

// Something of value turns up along the way (its own random stream: finds never change the odds of anything else).
// An exceptional success makes a find likelier and finer.
function findTreasure(state, exp, actor, margin) {
  if (rand(state, 'loot') >= TREASURE.chance + (margin >= 5 ? 0.15 : 0)) return;
  const W = TREASURE.weights, total = RARITY_ORDER.reduce((s, r) => s + W[r], 0);
  let x = rand(state, 'loot') * total, rarity = 'common';
  for (const r of RARITY_ORDER) { if (x < W[r]) { rarity = r; break; } x -= W[r]; }
  if (margin >= 5 && rarity !== 'legendary') rarity = RARITY_ORDER[RARITY_ORDER.indexOf(rarity) + 1];
  const names = TREASURE.names[rarity];
  const name = names[Math.floor(rand(state, 'loot') * names.length)];
  const p = state.provinces[exp.site];
  const f = { id: state.nextId++, kind: 'treasure', name, rarity, value: TREASURE.value[rarity], desc: TREASURE.lore[name] || TREASURE.desc[rarity], origin: p.id, holder: exp.civ, finder: actor.id, company: exp.company ?? null, owner: exp.company ?? null, day: state.day };
  (state.finds ||= []).push(f);
  elog(state, exp, `${actor.name} finds something: ${name}.`);
  actor.deeds.push(`Found the ${name} in ${p.name}`);
}

function finishSuccess(state, exp, ap, actor, margin) {
  const site = state.provinces[exp.site].site;
  const ev = (state.civs[exp.civ].evidence[exp.site] ||= {});
  if (exp.node === 'causeway') site.causeway = true;
  if (exp.node === 'door') { site.door = ap.id; if (ap.alerts && site.guardian === 'active') site.guardian = 'alerted'; }
  if (ap.evidence) ev[ap.evidence] = true;
  if (ap.guardian) {
    site.guardian = ap.guardian;
    log(state, exp.civ, `${state.civs[exp.civ].short}'s adventurers ${ap.guardian === 'destroyed' ? 'destroyed' : 'stilled'} the guardian of ${state.provinces[exp.site].name}.`, true);
  }
  void actor; void margin;
  enterNode(state, exp, ap.next);
}

function sanctumChoice(state, exp, choiceId) {
  const p = state.provinces[exp.site], site = p.site, civ = state.civs[exp.civ];
  const v = VARIANTS[site.variant];
  const ev = (civ.evidence[exp.site] ||= {});
  const members = chars(state, exp.members).filter(c => c.health !== 'dead');
  const discoveryId = `${p.id}:${civ.id}:discovery`;
  if (site.sanctum !== 'intact' && choiceId !== 'document') return 'Only traces remain to document';
  if (choiceId === 'recover') {
    site.sanctum = 'taken'; site.takenBy = civ.id;
    const item = { id: state.nextId++, kind: 'relic', rarity: 'legendary', name: v.relic, desc: v.relicDesc, origin: p.id, holder: civ.id, owner: exp.company ?? null, variant: site.variant, evidence: discoveryId }; // GEN-01: the finders own it
    state.items.push(item);
    ev.documented = true; ev.relic = item.id;
    addDiscovery(state, civ, v.tech, discoveryId, 0.5); // rediscovery: half the band (ANO-01)
    for (const m of members) grantXp(m, 500, discoveryId);
    for (const m of members) m.deeds.push(`Recovered the ${v.relic} from ${p.name}`);
    exp.outcome = 'recovered';
    log(state, civ.id, `${civ.short}'s adventurers recovered the ${v.relic} from ${p.name}.`, true);
    // consequences of removing it (authored per hidden truth)
    if (site.variant === 'wardens') {
      p.threat = { kind: 'haunting', strength: 450 };
      log(state, null, `Without its ward-stone, the ruin at ${p.name} is haunted by restless spirits.`, true);
      elog(state, exp, 'As the stone leaves its circle, the air turns cold. Something is loose in the ruin behind you.');
    } else if (site.variant === 'engineers') {
      elog(state, exp, 'The vault begins to flood as the mechanism stops. The party runs for the door.');
      for (const m of members) {
        const roll = 1 + Math.floor(rand(state, `exp:${exp.id}`) * 20);
        if (roll + attrMod(m.attrs.sta) < 12) { elog(state, exp, `${m.name} is caught by the water (${roll}${attrMod(m.attrs.sta) >= 0 ? '+' : ''}${attrMod(m.attrs.sta)} vs 12).`); injure(state, exp, m, 'injured'); }
      }
      site.flooded = true;
    } else if (site.variant === 'archivists') {
      civ.legitimacy = Math.max(0, civ.legitimacy - 10);
      log(state, civ.id, `The Codex's commentary on the gods causes uproar among the clergy. Legitimacy falls.`);
    } else if (site.variant === 'starwatchers') {
      elog(state, exp, 'One by one the great rings of the hall stop turning. The light-blades go dark.');
      civ.legitimacy = Math.max(0, civ.legitimacy - 5);
      log(state, civ.id, `Astrologers say the stilled rings of ${p.name} foretell ill. Legitimacy falls.`);
    } else if (site.variant === 'healers') {
      elog(state, exp, 'Behind the party, the sleeping wards breathe out. A grey fever rides home with them.');
      for (const m of members) {
        const roll = 1 + Math.floor(rand(state, `exp:${exp.id}`) * 20);
        if (roll + attrMod(m.attrs.sta) < 10) { elog(state, exp, `${m.name} falls to the fever (${roll}${attrMod(m.attrs.sta) >= 0 ? '+' : ''}${attrMod(m.attrs.sta)} vs 10).`); injure(state, exp, m, 'injured'); }
      }
    } else if (site.variant === 'forgewrights') {
      elog(state, exp, 'The deep fire rises as the anvil leaves. The lower halls fall in, and a seam of red ore glows in the broken rock.');
      site.collapsed = true;
      p.deposits.iron = Math.max(p.deposits.iron || 0, 2);
      log(state, null, `The fall of the old forges at ${p.name} has laid bare a rich iron seam.`, true);
    } else if (site.variant === 'beastcallers') {
      p.threat = { kind: 'beasts', strength: 500 };
      elog(state, exp, 'Out on the hills, a thousand heads lift at once. The herds are no longer waiting.');
      log(state, null, `Without the horn, the beasts around ${p.name} run wild.`, true);
    } else if (site.variant === 'tidewrights') {
      elog(state, exp, 'The channels spill over as the compass is lifted. The party wades out through rising water.');
      site.flooded = true;
    } else if (site.variant === 'dreamers') {
      post(civ, 'unity', -Math.min(30, civ.unity), 'shared dreams');
      log(state, civ.id, `For a season, the people of ${civ.short} dream of the same door. The priests cannot agree what it means. Unity falls.`);
    }
  } else if (choiceId === 'document') {
    if (ev.documented) return 'Already documented';
    ev.documented = true;
    addDiscovery(state, civ, v.tech, discoveryId, site.sanctum === 'intact' ? 0.75 : 1);
    for (const m of members) grantXp(m, site.sanctum === 'intact' ? 400 : 200, discoveryId);
    exp.outcome = 'documented';
    log(state, civ.id, `${civ.short}'s scholars documented the sanctum of ${p.name}.`, site.sanctum === 'intact');
  } else if (choiceId === 'seal') {
    site.sanctum = 'sealed'; site.sealedBy = civ.id;
    post(civ, 'unity', Math.min(40, 1000 - civ.unity), 'sealing the ruin');
    civ.legitimacy = Math.min(100, civ.legitimacy + 5);
    for (const m of members) grantXp(m, 300, discoveryId);
    exp.outcome = 'sealed';
    log(state, civ.id, `${civ.short} sealed the ruin at ${p.name}. Whatever lies within stays there.`, true);
  } else return 'Unknown choice';
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) bumpAffinity(state, members[i], members[j], 3, `${exp.id}:fellowship:${members[i].id}:${members[j].id}`);
  startReturn(state, exp, 'The party turns for home.');
  return null;
}

// A discovered research opportunity, kept by evidence ID (RES-01: persists, never rerolled).
export function addDiscovery(state, civ, techId, evidenceId, costMult) {
  civ.discoveries ||= [];
  if (civ.known[techId]) return;
  const existing = civ.discoveries.find(d => d.tech === techId);
  if (existing) { existing.costMult = Math.min(existing.costMult, costMult); return; }
  civ.discoveries.push({ tech: techId, evidence: evidenceId, costMult, day: state.day });
  log(state, civ.id, `New research opportunity: ${TECHS[techId].label} (${TECHS[techId].field}).`);
}

// A discovered opportunity is available while its evidence is held.
export function discoveryAvailable(state, civ, d) {
  if (d.costMult > 1) return true; // documented: notes suffice
  const item = state.items.find(i => i.evidence === d.evidence);
  return !item || item.holder === civ.id;
}
export function discoveryCost(d) { return Math.round(techCost(d.tech) * Math.max(WORK_FLOOR, d.costMult)); }

// ------------------------------------------------------------------ daily / monthly
export function tickExpeditions(state) {
  for (const exp of state.expeditions) {
    if (exp.phase === 'done') continue;
    if (exp.phase === 'site') {
      exp.supplies -= 1;
      if (exp.supplies <= 0) { startReturn(state, exp, 'Supplies are exhausted. The party must turn back.'); exp.outcome = exp.outcome || 'withdrew'; continue; }
      if (exp.acting && --exp.daysLeft <= 0) resolveCheck(state, exp);
      continue;
    }
    if (--exp.daysLeft > 0) continue;
    if (exp.phase === 'out') {
      exp.phase = 'site';
      elog(state, exp, `The party reaches the ruin at ${state.provinces[exp.site].name}.`);
      const det = chars(state, exp.members).find(c => hasTalent(c, 'utility_a'));
      const ev = (state.civs[exp.civ].evidence[exp.site] ||= {});
      if (det && !ev.hint) { ev.hint = true; elog(state, exp, `${det.name} reads the place: ${VARIANTS[state.provinces[exp.site].site.variant].hint}`); }
      enterNode(state, exp, 'causeway');
    } else if (exp.phase === 'home') {
      exp.phase = 'done';
      exp.ended = state.day;
      for (const c of chars(state, exp.members)) if (c.health !== 'dead') c.status = 'home';
      elog(state, exp, 'The party is home.');
      log(state, exp.civ, `The expedition to ${state.provinces[exp.site].name} has returned${exp.outcome === 'recovered' ? ' with its prize' : ''}.`);
    }
  }
  // keep finished expeditions for the log, but bounded
  const done = state.expeditions.filter(e => e.phase === 'done');
  if (done.length > 12) state.expeditions = state.expeditions.filter(e => e.phase !== 'done' || done.indexOf(e) >= done.length - 12);
}

export function monthlyCharacters(state, civ) {
  const roster = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead');
  const wage = payWages(state, civ, roster); // GEN-01: companies pay their own from their purse
  if (wage) post(civ, 'gold', -Math.min(wage, civ.stock.gold), 'adventurers');
  const medic = roster.some(c => c.status === 'home' && c.health === 'healthy' && hasTalent(c, 'restoration_a'));
  for (const c of roster) {
    if (c.healDays > 0) {
      c.healDays = Math.max(0, c.healDays - 30 * (medic ? 2 : 1) * (hasTalent(c, 'defence_b') ? 2 : 1));
      if (c.healDays === 0 && c.health !== 'healthy') {
        if (c.health === 'grave') { c.health = 'injured'; c.healDays = 60; } else { c.health = 'healthy'; log(state, civ.id, `${c.name} has recovered.`); }
      }
    }
  }
  // the adventurers' hall: a few candidates each year
  const { month } = dateOf(state.day);
  if (month === 0) yearlyMortal(state, civ); // GEN-01: a year older
  monthlyMortal(state, civ);
  if (month === 11 || !civ.hall) refreshHall(state, civ);
}

// GEN-01: candidates wait in the hall for two years; each December new ones fill the empty places.
export function refreshHall(state, civ) {
  const profs = openClasses(civ), peoples = openPeoples(state, civ);
  keepHall(state, civ, () => {
    const prof = profs[Math.floor(rand(state, `hall:${civ.id}`) * profs.length)];
    const lvl = 1 + Math.floor(rand(state, `hall:${civ.id}`) * 3);
    // a third of the candidates are foreigners, when any foreign people may come
    const anc = peoples.length > 1 && rand(state, `hall:${civ.id}`) < 0.35 ? peoples[1 + Math.floor(rand(state, `hall:${civ.id}`) * (peoples.length - 1))] : civ.ancestry;
    return makeCharacter(state, null, anc, prof, `hall:${civ.id}`, lvl);
  });
}

export function startingParty(state, civ, list = null) {
  const out = [];
  if (!list) { const [a, b] = startClasses(civ.ancestry); list = [[a, 3], [b, 2], [a, 2]]; } // the people's two first callings
  for (const [prof, lvl] of list) {
    const c = makeCharacter(state, civ.id, civ.ancestry, prof, `party:${civ.id}`, lvl);
    c.id = state.nextId++;
    state.characters.push(c);
    out.push(c);
  }
  return out;
}

export function siteSummary(state, civ, p) {
  const s = p.site; const ev = civ.evidence[p.id] || {};
  const known = [];
  if (s.causeway) known.push('Causeway cleared');
  if (ev.door_seen || s.door) known.push(s.door ? `Door opened (${s.door === 'force' ? 'forced' : 'opened'})` : 'Sealed door');
  if (ev.guardian_seen) known.push(`Guardian: ${VARIANTS[s.variant].guardian}${s.guardian === 'destroyed' ? ' (destroyed)' : s.guardian === 'dormant' ? ' (dormant)' : s.guardian === 'alerted' ? ' (alerted)' : ''}`);
  if (ev.password) known.push('You know the words that command the guardian');
  if (s.sanctum === 'sealed') known.push(`Sealed by ${state.civs[s.sealedBy].short}`);
  if (s.sanctum === 'taken') known.push(`Sanctum emptied by ${state.civs[s.takenBy].short}`);
  if (ev.documented) known.push('Your scholars have documented it');
  return known;
}

export { FIELDS };
