// ASP-2 · The strategic spellbook: magic as new verbs, not better numbers.
//
// A known technique opens a spell. A spell costs mana crystals (and some soul essence), is cast on
// a target on the map (a province, your army, an enemy army) and acts through the simulation's own
// machinery, so its consequences spread like any other change:
//   Verdant Renewal     farms of one town yield more for a year (a province modifier on production)
//   Summon Rain         a province's rain is doubled for half a year, and the basin's drought breaks:
//                       the extra water runs downstream to every town below (water.js)
//   Divine Restoration  a troubled town is calmed: stability, and happiness for half a year
//   Farsight            divination: a province and the land around it are surveyed from afar
//   Greater Ward        a town is warded for two years: hostile spells on it or on armies in it fail
//   Veil of Shadows     an army is hidden from other courts' scouts and maps for three months
//   Arcane Gateway      an army steps through a gate from one of your towns to another
//   Raise the Fallen    the dead of a recent battlefield rise to march with your army there
//   Firestorm           elemental fire on an enemy army at war, within reach of your land or armies
//   Blight              a curse on an enemy town at war: its farms wither for half a year
// Haruspicy (gut magic: the future read in the entrails of sacrificed beasts) pays in food, not crystals:
//   Read the Entrails   the land within two steps of a province is surveyed, and the armies there are
//                       laid bare (a Veil of Shadows over them is torn)
//   Omen of Battle      a sacrifice before the march: usually a good omen (morale, and for two months the
//                       army foresees its enemy, so its scouting in battle is far better), sometimes ill
//   The altar tithe     the realm gives a share of every harvest (5, 10 or 20%) to the altars, and the
//                       haruspices turn the slaughtered herds into mana crystals: gut magic fuels the
//                       whole spellbook from the fields, at the cost of the granaries
//   The Great Sacrifice the forbidden rite: people of one of your towns are given to the knife. Soul
//                       essence, mana and good omens for every army, paid for in stability, happiness
//                       and the horror of every other court for three years
// Each spell has a cooldown per realm. Counterplay: wards (Warding circles) turn hostile magic aside,
// and the hostile spells are acts of war, so they need a war. Rival courts cast too (aiMagic).
// State: civ.spellCd {spell: day}, p.ward / p.rain {until}, a.veil (day), civ.mods for yields.

import { fortune, FORTUNE } from './fortune.js'; // Fortune
import { post, log, settledProvinces } from './sim.js';
import { schoolBar, schoolCut, schoolKey } from './schools.js'; // MSC-01
import { atWar, inBattle, killFrom } from './war.js';
import { syncMix } from './units.js';
import { rand } from './rng.js';
import { basins } from './water.js';

import { manaFactor } from './unions.js';
import { addDebt, addTaint, taintOf, hasPact, aiInfernal } from './infernal.js';
import { PYRO, timberFactor, mayIgnite, setFire, douse, scry, scorched, firewalled, aiPyro } from './pyro.js'; // Pyromancy
import { opinionOf } from './diplo.js';
import { arcaneFactor, dispellable, dispel, insight, siphon, unweave, unwoven, aiArcane } from './arcane.js'; // Arcane
import { FROST, freeCold, isWinter, frozen, iceRoad, deepWinter, killingFrost, bringWinter, aiFrost } from './frost.js'; // Cryomancy // Demonology

export const SPELLS = {
  verdant_renewal: { label: 'Verdant Renewal', school: 'Druidism', icon: '❦', tech: 'grove_rites', mana: 60, cd: 60, target: 'own_town',
    text: 'Restore fertility and quicken the fields of one of your towns: its farms yield 30% more for a year.' },
  summon_rain: { label: 'Summon Rain', school: 'Evocation', icon: '☂', tech: 'stormcalling', mana: 90, cd: 120, target: 'land',
    text: 'Call rain over a province for half a year: twice the rain, and any drought in its river basin breaks. The water runs on downstream.' },
  divine_restoration: { label: 'Divine Restoration', school: 'Divine', icon: '✚', tech: 'liturgy', mana: 50, cd: 90, target: 'own_town',
    text: 'Bless a troubled town: +15 stability now and +6 happiness for half a year.' },
  farsight: { label: 'Farsight', school: 'Divination', icon: '◉', tech: 'crystal_lore', mana: 40, cd: 30, target: 'any',
    text: 'Look from afar: the province is surveyed at once, and the land around it comes into view.' },
  greater_ward: { label: 'Greater Ward', school: 'Abjuration', icon: '⛨', tech: 'warding_circles', mana: 120, cd: 180, target: 'own_town',
    text: 'Ward a town for two years: hostile spells cast on it, or on armies standing in it, are turned aside.' },
  veil_of_shadows: { label: 'Veil of Shadows', school: 'Illusion', icon: '☾', tech: 'veil_studies', mana: 80, cd: 90, target: 'own_army',
    text: 'Hide an army from ordinary enemy intelligence for three months: other courts do not see it on their maps.' },
  arcane_gateway: { label: 'Arcane Gateway', school: 'Conjuration', icon: '⌬', tech: 'arcane_theory', mana: 150, cd: 120, target: 'own_army', second: 'own_town',
    text: 'Open a gate: an army standing in one of your towns steps through to another of your towns at once.' },
  raise_fallen: { label: 'Raise the Fallen', school: 'Necromancy', icon: '☠', tech: 'reanimation', mana: 30, essence: 20, cd: 60, target: 'own_army',
    text: 'The dead of a battle fought here in the last four months rise and join this army: a quarter of those who fell.' },
  firestorm: { label: 'Firestorm', school: 'Evocation', icon: '♨', tech: 'elemental_binding', mana: 140, cd: 90, target: 'enemy_army',
    text: 'Fire from the sky on an enemy army at war, on or next to your land or an army of yours: an eighth of its soldiers fall and its morale breaks.' },
  blight: { label: 'Blight', school: 'Necromancy', icon: '⚘', tech: 'death_lore', mana: 100, essence: 10, cd: 120, target: 'enemy_town',
    text: 'Curse an enemy town at war: its farms yield 40% less for half a year.' },
  // ASP-5: the late arts
  summon_host: { label: 'Summon the Host', school: 'Conjuration', icon: '⚝', tech: 'planar_summoning', mana: 160, cd: 180, target: 'own_army',
    text: 'Spirits called from beyond the Veil ride with an army: its morale is restored in full and it gains 25 experience.' },
  // Haruspicy: gut magic, paid in beasts (food) rather than crystals
  read_entrails: { label: 'Read the Entrails', school: 'Haruspicy', icon: '☍', tech: 'haruspicy', mana: 0, food: 4000, cd: 45, target: 'land',
    text: 'A beast is opened and its liver read: the province and every land within two steps of it are surveyed, and the armies there are seen, veiled or not.' },
  battle_omen: { label: 'Omen of Battle', school: 'Haruspicy', icon: '☋', tech: 'haruspicy', mana: 0, food: 3000, cd: 60, target: 'own_army',
    text: 'Sacrifice before the march. Two times in three the omen is good: +15 morale, and for two months the army foresees its enemy (far better scouting in battle). Otherwise it is ill: −10 morale.' },
  great_sacrifice: { label: 'The Great Sacrifice', school: 'Haruspicy', icon: '🜏', tech: 'blood_augury', mana: 0, cd: 360, target: 'own_town',
    text: 'The forbidden rite: one in fifty of a town\'s people are given to the knife. Soul essence and mana from their deaths, and a good omen for every army you have. The town loses 25 stability and is miserable for a year; every other court is horrified for three years.' },
  // Pyromancy: fire fed with timber (pyro.js keeps the fire itself)
  read_flames: { label: 'Read the Flames', school: 'Pyromancy', icon: '☲', tech: 'pyromancy', mana: 0, timber: 30, cd: 60, target: 'land',
    text: 'Stare into the fire and see another realm (choose any province it holds): its armies and their strength, how many stand at your border, what its scholars study, its wars, and what it thinks of you.' },
  scorched_earth: { label: 'Scorched Earth', school: 'Pyromancy', icon: '⛬', tech: 'pyromancy', mana: 0, timber: 50, cd: 90, target: 'land',
    text: 'Burn your own fields ahead of the invader (a province of yours): for a year every army at war with you there starves (4% of its soldiers and 8 morale a month), and your farms there yield 60% less. The fire may run wild.' },
  wall_of_fire: { label: 'Wall of Fire', school: 'Pyromancy', icon: '♜', tech: 'inferno_lore', mana: 0, timber: 80, cd: 120, target: 'land',
    text: 'Raise a wall of flame over a province on or beside your land or an army of yours: for two months no army at war with you can enter it, and any already there loses a twentieth of its soldiers. The fire may run wild.' },
  conflagration: { label: 'Conflagration', school: 'Pyromancy', icon: '♨', tech: 'inferno_lore', mana: 0, timber: 100, cd: 120, target: 'enemy_town',
    text: 'Set an enemy town at war ablaze: 3% of its people die, it loses 15 stability, its farms yield 40% less for half a year, and a wildfire starts in the land around it.' },
  // Cryomancy: frost, free in winter and on cold land (frost.js keeps the cold itself)
  frostbite: { label: 'Frostbite', school: 'Cryomancy', icon: '❄', tech: 'cryomancy', mana: 60, cd: 60, target: 'enemy_army',
    text: 'Ice takes an enemy army at war, within reach: a tenth of it freezes, its morale falls by 10, and it cannot march for a month. Puts out any fire there. A killing frost may fall on the fields around.' },
  ice_road: { label: 'Ice Road', school: 'Cryomancy', icon: '⛸', tech: 'cryomancy', mana: 40, cd: 90, target: 'own_army',
    text: 'Rivers and marshes freeze hard under an army of yours: for two months it marches twice as fast.' },
  winter_stores: { label: 'Winter Stores', school: 'Cryomancy', icon: '❅', tech: 'cryomancy', mana: 50, cd: 360, target: 'own_town',
    text: 'Frost laid on the granaries of the realm: for a year food spoils at a quarter of the rate.' },
  deep_winter: { label: 'Deep Winter', school: 'Cryomancy', icon: '☃', tech: 'deep_winter', mana: 160, cd: 180, target: 'enemy_town',
    text: 'An unnatural winter on an enemy town at war and its land around for four months: farms yield half, the people are miserable, and armies there (not yours) lose 3% of their soldiers and 5 morale a month. A killing frost may spread beyond it.' },
  // Demonology: brimfire costs no crystals, only debt to the demon lord who lends it (infernal.js)
  brimfire: { label: 'Brimfire', school: 'Demonology', icon: '🜍', tech: 'rift_lore', mana: 0, debt: 10, cd: 60, target: 'enemy_army',
    text: 'Green-black fire from beyond the Veil on an enemy army at war, within reach: a sixth of it burns and its morale breaks. The land where it falls turns ashen. Costs no crystals: 10 debt to your patron.' },
  open_vessels: { label: 'Open the Vessels', school: 'Demonology', icon: '♆', tech: 'rift_lore', mana: 0, debt: 15, cd: 90, target: 'own_army',
    text: 'A fifth of an army\'s soldiers let a demon in and become Possessed: fearless and burning, but holy light hurts them, and the patron counts each one. 15 debt, and more every month they serve.' },
  whispers: { label: 'Whispers in the Dark', school: 'Demonology', icon: '☊', tech: 'rift_lore', mana: 0, debt: 8, cd: 90, target: 'enemy_town',
    text: 'Your patron whispers to the people of an enemy town at war: −30 stability, and for half a year they are wretched (−6 happiness). 8 debt.' },
  // Exorcism: the answer
  cleanse_taint: { label: 'Cleanse the Taint', school: 'Exorcism', icon: '✧', tech: 'exorcism', mana: 60, cd: 60, target: 'land',
    text: 'Exorcists walk the ashen land: the taint of the province and the land around it falls by 40, and a demon rift there is driven back to half its strength.' },
  banish: { label: 'Banish', school: 'Exorcism', icon: '✠', tech: 'exorcism', mana: 80, cd: 90, target: 'enemy_army',
    text: 'Drive the demons out of an enemy army at war, within reach: every Possessed soldier in it falls, and its morale breaks (−15).' },
  weave_land: { label: 'Weave the Land', school: 'Transmutation', icon: '✺', tech: 'reality_weaving', mana: 250, cd: 720, target: 'own_town',
    text: 'Reweave a town\'s land at its roots: its farms yield 25% more for good, and curses laid on its fields are undone.' },
  // Arcane: the scholar's magic, cheaper with every mage your libraries and academies train
  dispel: { label: 'Dispel', school: 'Arcane', icon: '⊘', tech: 'arcane_theory', mana: 70, cd: 60, target: 'land',
    text: 'Unmake hostile magic in a province you know: another realm\'s ward, deep winter or wall of fire ends, enemy armies there lose their veil of shadows, and your own armies there are freed from the ice.' },
  arcane_insight: { label: 'Arcane Insight', school: 'Arcane', icon: '◈', tech: 'arcane_theory', mana: 100, cd: 180, target: 'own_town',
    text: 'Your mages pour mana into study in a town with a library or academy: research work in every field, 25 and one more for every 10 trained mages beyond the first hundred (at most 120).' },
  siphon: { label: 'Siphon', school: 'Arcane', icon: '❂', tech: 'spellweaving', mana: 60, cd: 120, target: 'enemy_town',
    text: 'Draw the mana out of an enemy realm at war through one of its towns: two fifths of its crystals (at most 400) pass into your stores. A ward turns it aside.' },
  unweave: { label: 'Unweave', school: 'Arcane', icon: '※', tech: 'spellweaving', mana: 150, cd: 360, target: 'enemy_town',
    text: 'Tear at the spellcraft of an enemy court at war: for four months none of its spells can be cast, and its veiled armies are seen. A ward turns it aside.' },
};
export const SPELL_ORDER = Object.keys(SPELLS);
export const MAGIC = { wardDays: 720, rainDays: 180, rainMult: 2, veilDays: 90, raiseShare: 0.25, raiseDays: 120, fireShare: 0.125, fireMorale: 20,
  // Haruspicy
  entrailReach: 2, omenDays: 60, omenGood: 2 / 3, omenGoodBlood: 0.85, omenMorale: 15, omenIll: 10, omenScout: 40,
  sacrificeShare: 0.02, sacrificeMin: 300, sacrificeMax: 2000, sacrificeEssence: 0.15, sacrificeMana: 0.2, sacrificeStab: 25, sacrificeHappy: 8, sacrificeDays: 365, horrorDays: 1095, horror: 20, horrorPious: 35,
  // Demonology
  brimShare: 1 / 6, brimMorale: 25, brimTaint: 15, vesselShare: 0.2 };
// The altar tithe: the share of each month's harvest given to the altars, and what it yields
export const TITHES = [0, 0.05, 0.1, 0.2];
export const TITHE = { foodPerMana: 300, blood: 1.25, ill: 0.5 };
export function setTithe(state, civ, share) {
  if (!civ.known.haruspicy) return 'Your realm does not know Haruspicy';
  if (!TITHES.includes(share)) return 'No such tithe';
  civ.tithe = share;
  log(state, civ.id, share ? `The altars are given ${Math.round(share * 100)}% of every harvest.` : 'The altars no longer take a share of the harvest.');
  return null;
}
// the mana the altars yield from so much food (Blood augury reads more from each beast)
export const titheMana = (civ, food) => (food / TITHE.foodPerMana) * (civ.known?.blood_augury ? TITHE.blood : 1);
export function altarTithe(state, civ, harvest) {
  const share = civ.known?.haruspicy ? civ.tithe || 0 : 0;
  if (!share) { civ.titheLast = null; return; }
  const grown = Object.values(harvest).reduce((t, v) => t + v, 0);
  const food = Math.floor(Math.min(civ.stock.food, grown * share));
  if (food <= 0) { civ.titheLast = null; return; }
  const mana = Math.round(titheMana(civ, food) * 100) / 100;
  post(civ, 'food', -food, 'altars');
  post(civ, 'mana', mana, 'altars');
  civ.titheLast = { food, mana };
}

// Haruspicy: an army with a good omen foresees its enemy (battle.js adds to its scouting)
export const goodOmen = (state, a) => !!(a && a.omen && a.omen.good && a.omen.until > state.day);
// the horror other courts feel at a realm that has given its people to the knife (diplo.js)
export function horrorOf(state, viewer, doer) {
  if (doer.sacrificed == null || state.day - doer.sacrificed > MAGIC.horrorDays || viewer.id === doer.id) return 0;
  return viewer.known?.liturgy || viewer.known?.consecration ? MAGIC.horrorPious : MAGIC.horror;
}
// the provinces within n steps of a province
function within(state, pid, n) {
  const seen = new Set([pid]); let edge = [pid];
  for (let i = 0; i < n; i++) { const next = []; for (const q of edge) for (const r of state.provinces[q].neighbors) if (!seen.has(r)) { seen.add(r); next.push(r); } edge = next; }
  return [...seen];
}
const victimsAt = (p) => Math.min(MAGIC.sacrificeMax, Math.max(MAGIC.sacrificeMin, Math.round((p.pop?.civilians || 0) * MAGIC.sacrificeShare)));

const armyOf = (state, id) => state.armies.find(a => a.id === id);
export const warded = (state, pid) => { const p = state.provinces[pid]; return !!(p && p.ward && p.ward.until > state.day); };
export const veiled = (state, a) => !!(a && a.veil && a.veil > state.day);
export const rainBoost = (state, p) => (p.rain2 && p.rain2.until > state.day ? MAGIC.rainMult : 1);
export const spellsKnown = (civ) => SPELL_ORDER.filter(k => civ.known[SPELLS[k].tech]);

// a recent battlefield where the dead have not yet been raised
export function battlefieldAt(state, pid) {
  for (const w of state.wars) for (const r of w.battles || []) {
    if (r.prov !== pid || state.day - r.day > MAGIC.raiseDays || r.raisedBy != null) continue;
    const fell = (r.lost?.att?.men || 0) + (r.lost?.def?.men || 0);
    if (fell > 0) return { rec: r, fell };
  }
  return null;
}
// an enemy army is within reach: on or next to your land, or next to one of your armies
function inReach(state, civ, pid) {
  const p = state.provinces[pid], near = [pid, ...p.neighbors];
  return near.some(q => state.provinces[q].owner === civ.id || state.armies.some(a => a.civ === civ.id && a.prov === q));
}

// Why a spell cannot be cast on this target now (null: it can). t = { prov, army, to }
export function whyNotCast(state, civ, id, t = {}) {
  const S = SPELLS[id];
  if (!S) return 'No such spell';
  if (!civ.known[S.tech]) return 'Your realm does not know the art';
  const bar = schoolBar(civ, S); if (bar) return bar; // MSC-01: only a founded school casts
  const cd = (civ.spellCd || {})[id];
  if (cd != null && cd > state.day) return `The casters are spent: again in ${cd - state.day} days`;
  if (unwoven(state, civ)) return `Your court's spellcraft is unwoven: again in ${civ.unwoven - state.day} days`;
  const mana = manaCost(state, civ, id, t);
  if (civ.stock.mana < mana) return `Needs ${mana} mana crystals`;
  if (S.essence && (civ.stock.essence || 0) < S.essence) return `Needs ${S.essence} soul essence`;
  if (S.debt && !hasPact(civ)) return 'Your realm has sworn no pact with a demon lord';
  if (S.timber && (civ.stock.timber || 0) < timberCost(civ, id)) return `Needs ${timberCost(civ, id)} timber for the fire`;
  if (S.food && (civ.stock.food || 0) < S.food) return `Needs ${S.food.toLocaleString('en')} food for the beasts of the sacrifice`;
  const p = t.prov != null ? state.provinces[t.prov] : null, a = t.army != null ? armyOf(state, t.army) : null;
  switch (S.target) {
    case 'own_town': if (!p || p.owner !== civ.id || !p.settlement) return 'Choose a town of yours'; break;
    case 'land': if (!p || (civ.knowledge[p.id] || 0) < 1) return 'Choose land your realm knows'; break;
    case 'any': if (!p) return 'Choose a province'; if ((civ.knowledge[p.id] || 0) >= 2 && p.neighbors.every(n => (civ.knowledge[n] || 0) >= 1)) return 'That land is already known'; break;
    case 'own_army': if (!a || a.civ !== civ.id) return 'Choose an army of yours'; break;
    case 'enemy_army': if (!a || !atWar(state, civ.id, a.civ)) return 'Choose an enemy army at war with you'; break;
    case 'enemy_town': if (!p || p.owner == null || !p.settlement || !atWar(state, civ.id, p.owner)) return 'Choose a town of a realm you are at war with'; break;
    default: break;
  }
  if (id === 'arcane_gateway') {
    const from = state.provinces[a.prov];
    if (from.owner !== civ.id || !from.settlement) return 'The army must stand in one of your towns';
    if (a.path && a.path.length) return 'The army is on the march';
    if (inBattle(state, a)) return 'The army is in battle';
    const to = t.to != null ? state.provinces[t.to] : null;
    if (!to || to.owner !== civ.id || !to.settlement || to.id === a.prov) return 'Choose another town of yours to open the gate to';
  }
  if (id === 'raise_fallen' && !battlefieldAt(state, a.prov)) return 'No battle was fought here in the last four months';
  if (id === 'frostbite') {
    if (!inReach(state, civ, a.prov)) return 'Too far: the army must be on or next to your land or one of your armies';
    if (warded(state, a.prov)) return `${state.provinces[a.prov].name} is warded: the frost is turned aside`;
    if (frozen(state, a)) return 'The army is already locked in ice';
  }
  if (id === 'ice_road' && iceRoad(state, a)) return 'The army already marches on ice';
  if (id === 'winter_stores' && civ.winterStores > state.day) return 'The granaries are already frosted';
  if (id === 'deep_winter' && warded(state, p.id)) return `${p.name} is warded: the winter is turned aside`;
  if (id === 'deep_winter' && deepWinter(state, p)) return `${p.name} already lies in deep winter`;
  if (id === 'read_flames' && (p.owner == null || p.owner === civ.id)) return 'Choose a province of another realm';
  if (id === 'scorched_earth' && p.owner !== civ.id) return 'Choose a province of your own';
  if (id === 'scorched_earth' && scorched(state, p)) return `${p.name} is already scorched`;
  if (id === 'wall_of_fire') {
    if (!inReach(state, civ, p.id)) return 'Too far: on or next to your land or one of your armies';
    if (firewalled(state, p)) return `${p.name} is already walled with fire`;
  }
  if (id === 'conflagration' && warded(state, p.id)) return `${p.name} is warded: the fire is turned aside`;
  if (id === 'brimfire' || id === 'banish') {
    if (!inReach(state, civ, a.prov)) return 'Too far: the army must be on or next to your land or one of your armies';
    if (warded(state, a.prov)) return `${state.provinces[a.prov].name} is warded: the spell is turned aside`;
  }
  if (id === 'banish' && !(a.mix?.possessed > 0)) return 'There are no demons in that army';
  if (id === 'whispers' && warded(state, p.id)) return `${p.name} is warded: the whispers are not heard`;
  if (id === 'open_vessels' && a.men < 100) return 'Too few soldiers to open';
  if (id === 'cleanse_taint' && !taintOf(p) && p.threat?.kind !== 'demons' && !p.neighbors.some(n => taintOf(state.provinces[n]))) return 'No taint lies on that land';
  if (id === 'firestorm') {
    if (!inReach(state, civ, a.prov)) return 'Too far: the army must be on or next to your land or one of your armies';
    if (warded(state, a.prov)) return `${state.provinces[a.prov].name} is warded: the fire is turned aside`;
  }
  if (id === 'blight' && warded(state, p.id)) return `${p.name} is warded: the curse is turned aside`;
  if (id === 'veil_of_shadows' && veiled(state, a)) return 'The army is already veiled';
  if (id === 'greater_ward' && warded(state, p.id)) return 'The town is already warded';
  if (id === 'dispel' && !dispellable(state, civ, p).length) return 'No hostile magic lies there to undo';
  if (id === 'arcane_insight' && !p.settlement.buildings.some(b => b.type === 'library' || b.type === 'academy')) return 'The town needs a library or an academy';
  if ((id === 'siphon' || id === 'unweave') && warded(state, p.id)) return `${p.name} is warded: the spell is turned aside`;
  if (id === 'siphon' && !(state.civs[p.owner].stock.mana >= 10)) return 'That realm has no mana to draw';
  if (id === 'unweave' && unwoven(state, state.civs[p.owner])) return 'That court is already unwoven';
  if (id === 'weave_land' && (civ.mods || []).some(m => m.prov === p.id && m.src === S.label)) return `${p.name} is already rewoven`;
  if (id === 'battle_omen' && a.omen && a.omen.until > state.day) return 'The army has already had its omen';
  if (id === 'great_sacrifice' && (p.pop?.civilians || 0) < MAGIC.sacrificeMin * 5) return `${p.name} is too small for the rite`;
  if (id === 'summon_host' && (a.morale ?? 100) >= 100 && (a.exp || 0) >= 100) return 'The army needs no spirits';
  return null;
}

// Cast a spell. Returns null or why not.
export function castSpell(state, civ, id, t = {}) {
  const why = whyNotCast(state, civ, id, t);
  if (why) return why;
  const S = SPELLS[id];
  post(civ, 'mana', -manaCost(state, civ, id, t), 'spells');
  if (S.essence) post(civ, 'essence', -S.essence, 'spells');
  if (S.food) post(civ, 'food', -S.food, 'spells');
  if (S.debt) addDebt(state, civ, S.debt);
  if (S.timber) post(civ, 'timber', -timberCost(civ, id), 'spells');
  state.fx = (state.fx || []).filter(f => state.day - f.day < 60); // ASP-9: the marks a spell leaves on the map
  state.fx.push({ spell: id, prov: t.prov ?? (t.army != null ? armyOf(state, t.army)?.prov : null), to: t.to ?? null, day: state.day });
  (civ.spellCd ||= {})[id] = state.day + Math.round(S.cd * (id === 'arcane_gateway' && civ.known.spatial_manipulation ? 0.5 : 1) * (1 - schoolCut(civ, S))); // MSC-01: masters rest less // ASP-5: space folded
  civ.stats ||= {}; civ.stats.spells = (civ.stats.spells || 0) + 1;
  { const sk = schoolKey(S.school); if (sk) (civ.casts ||= {})[sk] = (civ.casts[sk] || 0) + 1; } // MPA-01: practice on the art's path
  const p = t.prov != null ? state.provinces[t.prov] : null, a = t.army != null ? armyOf(state, t.army) : null;
  let what = '';
  switch (id) {
    case 'verdant_renewal':
      (civ.mods ||= []).push({ key: 'b_farm', amt: 30, until: state.day + 360, prov: p.id, src: S.label });
      if (p.env) p.env.verdant = Math.min(100, (p.env.verdant || 0) + 4);
      what = `the fields of ${p.name} quicken`; break;
    case 'summon_rain': {
      p.rain2 = { until: state.day + MAGIC.rainDays, by: civ.id };
      let broke = false;
      if (state.droughts) for (const [r, d] of Object.entries(state.droughts)) if (d && rootOf(state, p.id) === Number(r)) { delete state.droughts[r]; broke = true; }
      const doused = douse(state, p.id); // Pyromancy: rain puts out wildfires
      what = `rain falls over ${p.name}${broke ? ' and the drought breaks' : ''}${doused ? `, and ${doused} ${doused === 1 ? 'fire goes' : 'fires go'} out` : ''}`; break;
    }
    case 'divine_restoration':
      p.stability = Math.min(100, (p.stability ?? 50) + 15);
      (civ.mods ||= []).push({ key: 'happiness', amt: 6, until: state.day + 180, prov: p.id, src: S.label });
      what = `${p.name} is blessed`; break;
    case 'farsight': {
      civ.knowledge[p.id] = 2;
      for (const n of p.neighbors) civ.knowledge[n] = Math.max(civ.knowledge[n] || 0, 1);
      what = `the seers look upon ${p.name}`; break;
    }
    case 'dispel': { const d = dispel(state, civ, p); what = `${d.join(', ')} ${d.length === 1 ? 'is' : 'are'} undone over ${p.name}`; break; }
    case 'arcane_insight': { const n = insight(state, civ); what = `the mages of ${p.name} study by crystal-light: ${n} research work in every field`; break; }
    case 'siphon': { const foe = state.civs[p.owner]; const n = siphon(state, civ, foe); what = `${n} mana crystals are drawn out of ${foe.short || foe.name}`; break; }
    case 'unweave': { const foe = state.civs[p.owner]; unweave(state, civ, foe); what = `the spellcraft of ${foe.short || foe.name} is torn: its casters cannot work for four months`; break; }
    case 'greater_ward': p.ward = { until: state.day + MAGIC.wardDays, by: civ.id }; what = `${p.name} is warded`; break;
    case 'veil_of_shadows': a.veil = state.day + MAGIC.veilDays; what = `the ${a.name} vanishes from sight`; break;
    case 'arcane_gateway': {
      const from = state.provinces[a.prov].name;
      a.prov = t.to; a.path = []; a.daysLeft = 0;
      what = `the ${a.name} steps through a gate from ${from} to ${state.provinces[t.to].name}`; break;
    }
    case 'raise_fallen': {
      const bf = battlefieldAt(state, a.prov), n = Math.max(1, Math.round(bf.fell * MAGIC.raiseShare));
      bf.rec.raisedBy = civ.id;
      a.dead = (a.dead || 0) + n;
      civ.stats.raised = (civ.stats.raised || 0) + n;
      what = `${n.toLocaleString('en')} of the fallen at ${state.provinces[a.prov].name} rise to march with the ${a.name}`; break;
    }
    case 'firestorm': {
      const n = Math.max(1, Math.floor(a.men * MAGIC.fireShare));
      killFrom(state, a, 'men', Math.min(a.men, n));
      a.morale = Math.max(0, (a.morale ?? 100) - MAGIC.fireMorale);
      const foe = state.civs[a.civ];
      log(state, foe.id, `Fire fell from the sky on the ${a.name}: ${n.toLocaleString('en')} soldiers died, and ${civ.short}'s mages are blamed.`, true);
      what = `fire falls on ${foe.short}'s ${a.name}: ${n.toLocaleString('en')} fall`; break;
    }
    case 'blight': {
      const foe = state.civs[p.owner];
      (foe.mods ||= []).push({ key: 'b_farm', amt: -40, until: state.day + 180, prov: p.id, src: `${civ.short}'s blight` });
      log(state, foe.id, `A blight from ${civ.short} withers the fields of ${p.name}.`, true);
      what = `the fields of ${foe.short}'s ${p.name} wither`; break;
    }
    case 'summon_host':
      a.morale = 100; a.exp = Math.min(100, (a.exp || 0) + 25);
      what = `spirits from beyond the Veil ride with the ${a.name}`; break;
    case 'weave_land': {
      (civ.mods ||= []).push({ key: 'b_farm', amt: 25, until: state.day + 365 * 1000, prov: p.id, src: S.label });
      let undone = 0;
      for (const c of state.civs) if (c.mods) { const n = c.mods.length; c.mods = c.mods.filter(m => !(m.prov === p.id && m.key === 'b_farm' && m.amt < 0)); undone += n - c.mods.length; }
      what = `the land of ${p.name} is rewoven${undone ? ' and the curses on its fields come undone' : ''}`; break;
    }
    case 'frostbite': {
      const n = Math.max(1, Math.floor(a.men * FROST.biteShare));
      killFrom(state, a, 'men', Math.min(a.men, n));
      a.morale = Math.max(0, (a.morale ?? 100) - FROST.biteMorale);
      a.frozen = state.day + FROST.frozenDays;
      const doused = douse(state, a.prov), kill = killingFrost(state, a.prov);
      const foe = state.civs[a.civ];
      log(state, foe.id, `Ice took the ${a.name}: ${n.toLocaleString('en')} froze, and it cannot march for a month. ${civ.short}'s frost-mages are blamed.`, true);
      what = `ice takes ${foe.short}'s ${a.name}: ${n.toLocaleString('en')} freeze, and it is locked in place for a month${doused ? '; the fires there go out' : ''}${kill.length ? `; a killing frost falls on ${kill.length} ${kill.length === 1 ? 'province' : 'provinces'} around` : ''}`; break;
    }
    case 'ice_road': {
      a.iceRoad = state.day + FROST.iceRoadDays;
      if (a.path && a.path.length && a.daysLeft > 1) a.daysLeft = Math.max(1, Math.round(a.daysLeft * FROST.iceRoad));
      what = `the rivers freeze hard under the ${a.name}`; break;
    }
    case 'winter_stores':
      civ.winterStores = state.day + FROST.storesDays;
      what = 'frost is laid on the granaries: the food will keep'; break;
    case 'deep_winter': {
      const foe = state.civs[p.owner];
      const area = bringWinter(state, civ, p), kill = killingFrost(state, p.id);
      p.stability = Math.max(0, (p.stability ?? 50) - 10);
      log(state, foe.id, `An unnatural winter falls on ${p.name}${area.length > 1 ? ` and ${area.length - 1} provinces around it` : ''}, out of season. ${civ.short}'s frost-mages are blamed.`, true);
      what = `deep winter falls on ${foe.short}'s ${p.name}${area.length > 1 ? ` and the land around (${area.length} provinces)` : ''}${kill.length ? `; the frost runs on beyond it` : ''}`; break;
    }
    case 'read_flames': {
      const other = state.civs[p.owner];
      const lines = scry(state, civ, other, opinionOf);
      what = `the flames show ${other.short}: ${lines.join(' ')}`; break;
    }
    case 'scorched_earth': {
      p.scorched = { until: state.day + PYRO.scorchDays, by: civ.id };
      (civ.mods ||= []).push({ key: 'b_farm', amt: PYRO.scorchFarm, until: state.day + PYRO.scorchDays, prov: p.id, src: 'Scorched Earth' });
      const wild = mayIgnite(state, p.id, civ);
      what = `the fields of ${p.name} are burned ahead of the enemy${wild ? ', and the fire runs wild' : ''}`; break;
    }
    case 'wall_of_fire': {
      p.firewall = { until: state.day + PYRO.wallDays, by: civ.id };
      let hit = 0;
      for (const x of state.armies) if (x.prov === p.id && x.men > 0 && atWar(state, civ.id, x.civ)) { const n = Math.max(1, Math.floor(x.men * PYRO.wallLoss)); killFrom(state, x, 'men', Math.min(x.men, n)); hit += n; }
      const wild = mayIgnite(state, p.id, civ);
      what = `a wall of fire rises around ${p.name}${hit ? `: ${hit.toLocaleString('en')} enemy soldiers caught in it burn` : ''}${wild ? ', and the fire runs wild' : ''}`; break;
    }
    case 'conflagration': {
      const foe = state.civs[p.owner];
      const n = Math.min(p.pop.civilians - 1, Math.round(p.pop.civilians * 0.03));
      if (n > 0) { p.pop.civilians -= n; foe.stats.deaths = (foe.stats.deaths || 0) + n; }
      p.stability = Math.max(0, (p.stability ?? 50) - 15);
      (foe.mods ||= []).push({ key: 'b_farm', amt: -40, until: state.day + 180, prov: p.id, src: `${civ.short}'s conflagration` });
      const wild = setFire(state, p.id, civ.id);
      log(state, foe.id, `${civ.short}'s pyromancers set ${p.name} ablaze: ${n.toLocaleString('en')} died in the fire.`, true);
      what = `${foe.short}'s ${p.name} burns: ${n.toLocaleString('en')} die${wild ? ', and the fire spreads into the land' : ''}`; break;
    }
    case 'brimfire': {
      const n = Math.max(1, Math.floor(a.men * MAGIC.brimShare));
      killFrom(state, a, 'men', Math.min(a.men, n));
      a.morale = Math.max(0, (a.morale ?? 100) - MAGIC.brimMorale);
      addTaint(state, a.prov, MAGIC.brimTaint);
      const foe = state.civs[a.civ];
      log(state, foe.id, `Green-black fire fell on the ${a.name}: ${n.toLocaleString('en')} soldiers burned, and ${civ.short}'s demon-sworn court is blamed.`, true);
      what = `brimfire falls on ${foe.short}'s ${a.name}: ${n.toLocaleString('en')} burn, and the land at ${state.provinces[a.prov].name} turns to ash`; break;
    }
    case 'open_vessels': {
      syncMix(state, a);
      const n = Math.max(1, Math.floor(a.men * MAGIC.vesselShare));
      const others = Object.keys(a.mix).filter(k => k !== 'possessed').sort();
      const pool = others.reduce((t, k) => t + a.mix[k], 0);
      let left = n;
      others.forEach((k, i) => { const take = i === others.length - 1 ? Math.min(a.mix[k], left) : Math.min(a.mix[k], left, Math.floor(n * a.mix[k] / pool)); a.mix[k] -= take; left -= take; });
      a.mix.possessed = (a.mix.possessed || 0) + (n - left);
      syncMix(state, a);
      what = `${(n - left).toLocaleString('en')} soldiers of the ${a.name} open themselves, and something else looks out of their eyes`; break;
    }
    case 'whispers': {
      const foe = state.civs[p.owner];
      p.stability = Math.max(0, (p.stability ?? 50) - 30);
      (foe.mods ||= []).push({ key: 'happiness', amt: -6, until: state.day + 180, prov: p.id, src: `Whispers from ${civ.short}` });
      log(state, foe.id, `The people of ${p.name} hear voices in the dark. Stability falls by 30.`, true);
      what = `the people of ${foe.short}'s ${p.name} hear your patron in the dark`; break;
    }
    case 'cleanse_taint': {
      let n = 0;
      for (const q of [p.id, ...p.neighbors]) if (taintOf(state.provinces[q])) { addTaint(state, q, -(q === p.id ? 40 : 25)); n++; }
      const rift = p.threat?.kind === 'demons' ? p.threat : null;
      if (rift) rift.strength = Math.round(rift.strength / 2);
      what = `the exorcists walk the land around ${p.name}${n ? `: ${n} ${n === 1 ? 'province is' : 'provinces are'} cleansed` : ''}${rift ? ', and the rift there is driven back' : ''}`; break;
    }
    case 'banish': {
      const n = a.mix.possessed || 0;
      killFrom(state, a, 'men', Math.min(a.men, n));
      delete a.mix.possessed; syncMix(state, a);
      a.morale = Math.max(0, (a.morale ?? 100) - 15);
      log(state, a.civ, `${civ.short}'s exorcists drove the demons out of the ${a.name}: ${n.toLocaleString('en')} of the Possessed fell.`, true);
      what = `${n.toLocaleString('en')} of the Possessed in ${state.civs[a.civ].short}'s ${a.name} fall as the demons are driven out`; break;
    }
    case 'read_entrails': {
      const area = within(state, p.id, MAGIC.entrailReach);
      for (const q of area) civ.knowledge[q] = Math.max(civ.knowledge[q] || 0, q === p.id || state.provinces[p.id].neighbors.includes(q) ? 2 : 1);
      const seen = state.armies.filter(x => x.civ !== civ.id && area.includes(x.prov));
      let torn = 0;
      for (const x of seen) if (veiled(state, x)) { x.veil = state.day; torn++; }
      const men = seen.reduce((n, x) => n + (x.men || 0) + (x.dead || 0), 0);
      what = `the liver speaks of the land around ${p.name}: ${seen.length ? `${seen.length} foreign ${seen.length > 1 ? 'armies' : 'army'} (${men.toLocaleString('en')} strong)` : 'no foreign army'} within two days' march${torn ? `, ${torn} of them hidden by a veil that is now torn` : ''}`; break;
    }
    case 'battle_omen': {
      const good = rand(state, 'omen:' + civ.id) < Math.min(FORTUNE.omenMax, (civ.known.blood_augury ? MAGIC.omenGoodBlood : MAGIC.omenGood) + fortune(civ) * FORTUNE.omen);
      a.omen = { until: state.day + MAGIC.omenDays, good };
      a.morale = Math.max(0, Math.min(100, (a.morale ?? 100) + (good ? MAGIC.omenMorale : -MAGIC.omenIll)));
      what = good ? `the signs are good for the ${a.name}: the soldiers march with confidence, and its scouts will see the enemy coming` : `the omen is ill for the ${a.name}, and the soldiers mutter`; break;
    }
    case 'great_sacrifice': {
      const n = Math.min(victimsAt(p), p.pop.civilians - 1);
      p.pop.civilians -= n;
      civ.stats.deaths = (civ.stats.deaths || 0) + n; civ.stats.sacrificed = (civ.stats.sacrificed || 0) + n;
      post(civ, 'essence', Math.round(n * MAGIC.sacrificeEssence), 'spells');
      post(civ, 'mana', Math.round(n * MAGIC.sacrificeMana), 'spells');
      p.stability = Math.max(0, (p.stability ?? 50) - MAGIC.sacrificeStab);
      (civ.mods ||= []).push({ key: 'happiness', amt: -MAGIC.sacrificeHappy, until: state.day + MAGIC.sacrificeDays, prov: p.id, src: 'The Great Sacrifice' });
      const armies = state.armies.filter(x => x.civ === civ.id);
      for (const x of armies) { x.omen = { until: state.day + MAGIC.omenDays * 1.5, good: true }; x.morale = Math.min(100, (x.morale ?? 100) + MAGIC.omenMorale); }
      civ.sacrificed = state.day;
      for (const o of state.civs) if (o.id !== civ.id && !o.fallen && (o.knowledge?.[p.id] || 0) > 0) log(state, o.id, `Word comes from ${p.name}: ${civ.short} has given ${n.toLocaleString('en')} of its own people to the knife to read the future in them.`, true);
      what = `${n.toLocaleString('en')} of the people of ${p.name} are given to the knife; the entrails promise victory to ${armies.length} ${armies.length === 1 ? 'army' : 'armies'}, and every court that hears of it recoils`; break;
    }
    default: break;
  }
  log(state, civ.id, `${S.label}: ${what}.`);
  return null;
}

// the river basin a province drains into (water.js keeps the map)
function rootOf(state, pid) { const b = basins(state); return b ? b.root[pid] : null; }

// Rival courts cast too: a realm with mana to spare blesses its own towns, wards the threatened
// ones and turns fire on enemy armies near its land. One spell a month at most.
export function aiMagic(state) {
  for (const civ of state.civs) {
    aiArcane(state, civ, castSpell); // Arcane: dispel, siphon, unweave, study
    aiFrost(state, civ, castSpell); // Cryomancy: freeze invaders, winter on enemy towns, frost the granaries
    aiPyro(state, civ, castSpell); // Pyromancy: scorched earth under an invader, fire on enemy towns
    aiInfernal(state, civ, castSpell); // Demonology: pacts, paying the debt, cleansing ashen land
    if (civ.ai && civ.known.haruspicy) civ.tithe = civ.stock.food > 150000 ? 0.1 : civ.stock.food > 60000 ? 0.05 : 0; // feed the altars from a full granary only
    if (!civ.ai || civ.stock.mana < (civ.known.haruspicy || civ.pact ? 0 : 60)) continue;
    const known = spellsKnown(civ);
    if (!known.length) continue;
    if (rand(state, 'magic:' + civ.id) > 0.35) continue;
    const towns = settledProvinces(state, civ);
    const tries = [];
    if (known.includes('firestorm')) for (const a of state.armies) if (atWar(state, civ.id, a.civ) && a.men >= 1000) tries.push(['firestorm', { army: a.id }]);
    if (known.includes('greater_ward')) for (const p of towns) if (state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id))) && p.settlement.tier >= 2) tries.push(['greater_ward', { prov: p.id }]);
    if (known.includes('divine_restoration')) for (const p of towns) if ((p.stability ?? 50) < 40) tries.push(['divine_restoration', { prov: p.id }]);
    if (known.includes('verdant_renewal')) { const p = [...towns].sort((x, y) => y.pop.civilians - x.pop.civilians)[0]; if (p) tries.push(['verdant_renewal', { prov: p.id }]); }
    if (known.includes('brimfire') && civ.pact && civ.pact.debt < 70) for (const a of state.armies) if (atWar(state, civ.id, a.civ) && a.men >= 1500) tries.push(['brimfire', { army: a.id }]);
    if (known.includes('banish')) for (const a of state.armies) if (atWar(state, civ.id, a.civ) && (a.mix?.possessed || 0) >= 200) tries.push(['banish', { army: a.id }]);
    if (known.includes('battle_omen') && civ.stock.food > 40000) for (const a of state.armies) if (a.civ === civ.id && a.men >= 1000 && state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id))) && !(a.omen && a.omen.until > state.day)) tries.push(['battle_omen', { army: a.id }]);
    for (const [id, t] of tries) if (!castSpell(state, civ, id, t)) break;
  }
}

// The spell's line in the interface: label, cost and what it does.
// ASP-7: an arcane concord shares the burden of the rites
export const manaCost = (state, civ, id, t = null) => (SPELLS[id].school === 'Cryomancy' && coldFree(state, t) ? 0 : Math.round(SPELLS[id].mana * (civ ? manaFactor(state, civ) * (SPELLS[id].school === 'Arcane' ? arcaneFactor(civ) : 1) * (1 - schoolCut(civ, SPELLS[id])) : 1)));
// Cryomancy: the cold answers freely in winter, and on cold land (the target's province)
function coldFree(state, t) {
  if (isWinter(state)) return true;
  if (!t) return false;
  const pid = t.prov ?? (t.army != null ? state.armies.find(a => a.id === t.army)?.prov : null);
  return pid != null && freeCold(state, state.provinces[pid]);
}
export function costText(id, state = null, civ = null) { const S = SPELLS[id]; const off = civ && S.school === 'Arcane' ? Math.round((1 - arcaneFactor(civ)) * 100) : 0; return [S.mana ? `${civ ? manaCost(state, civ, id) : S.mana} mana${S.school === 'Cryomancy' ? ' (free in winter or on cold land)' : S.school === 'Arcane' ? (civ ? (off ? ` (−${off}% for your trained mages)` : ' (less as you train mages)') : ' (less with every mage you train)') : ''}` : '', S.essence ? `${S.essence} essence` : '', S.food ? `${S.food.toLocaleString('en')} food` : '', S.debt ? `${S.debt} debt` : '', S.timber ? `${S.timber} timber` : '', id === 'great_sacrifice' ? 'lives (1 in 50)' : ''].filter(Boolean).join(' + '); }
// can the realm pay for this spell (crystals, essence and beasts)?
export const canAfford = (state, civ, id) => { const S = SPELLS[id]; return (!S.debt || hasPact(civ)) && civ.stock.mana >= manaCost(state, civ, id, null) && (civ.stock.essence || 0) >= (S.essence || 0) && (civ.stock.food || 0) >= (S.food || 0) && (civ.stock.timber || 0) >= (S.timber ? timberCost(civ, id) : 0); };
// Pyromancy: wood for the fire (a Drakari court needs a quarter less)
export const timberCost = (civ, id) => Math.round((SPELLS[id].timber || 0) * timberFactor(civ) * (1 - schoolCut(civ, SPELLS[id])));
