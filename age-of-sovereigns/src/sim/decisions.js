// Decision events: things happening in a realm's society, and the anomalies its surveyors find.
// Each event offers choices with effects. Rival realms choose at once by weight; the player's
// realm keeps the event pending (civ.pending) until it is answered with the `chooseEvent`
// command, or it resolves itself after a while with the quietest option.
//
// Determinism: events roll on their own stream ('decisions'); anomalies are placed per province
// from 'anomalies:'+seed, so the land the world generator makes is unchanged.

import { loreFromKnown } from './schools.js'; // MSC-01
import { rand, makeLocalRng, hashString } from './rng.js';
import { post, settledProvinces, log } from './sim.js';
import { FIELDS, CAPS, TECHS, ORIGIN_LEGACIES, THREATS, sickShare } from './data.js';
import { KEEPERS_OF_THE_DEAD, isAny } from './professions.js';
import { atHome } from './training.js';
import { EPOCH } from './ages.js';
import { endStory } from './origins.js';
import { answerDemand, projectOf } from './legend.js';
import { bonus } from './bonus.js';
import { gambleOdds } from './fortune.js';

export const DECIDE = {
  monthlyChance: 0.12,  // a realm meets a society event about once or twice a year
  cooldown: 360 * 3,    // the same event does not come back for three years
  waitDays: 60,         // an unanswered event resolves itself after two months
  maxPending: 6,
  anomalyMax: 3,
};

// Effect keys: gold, food (months of the realm's food need), timber, stone, iron, civgoods, equipment,
// unity, authority, legitimacy, research {field: points}, mod {key, amt, months, realm?},
// pop (share of the province's people, + or −), troops (+ joins from the people / − lost),
// deposit ('iron' | 'stone'), reveal (neighbouring land becomes known), threat (a camp appears nearby),
// risk {p, good, bad}: one of two outcomes, tech (a technique learned outright), classOpen (a calling
// opens to the hall), next {ev, days}: the story goes on (a chain step is raised after that many days),
// blight (years: the place turns Deathly, whoever holds it later; DRD-01). threat takes any THREATS kind.
const M = (key, amt, months, realm = false) => ({ key, amt, months, realm });

export const DECISIONS = {
  // ---- society ----
  harvest_festival: {
    title: 'The harvest is in', glyph: '🌾', scope: 'settled',
    text: 'The barns of {prov} are full and the people want to celebrate. The reeves ask whether the crown will pay for a festival.',
    weight: (s, c, p, mon) => (mon >= 7 && mon <= 9 && (c.lastMonth?.foodFulfil ?? 1) >= 0.99) ? 3 : 0,
    options: [
      { label: 'Hold a great festival', eff: { gold: -40, unity: 12, mod: M('happiness', 8, 6, true) }, ai: 2 },
      { label: 'Store the surplus', eff: { food: 0.25 }, ai: 2 },
      { label: 'Let the villages celebrate as they will', eff: { mod: M('happiness', 3, 3) }, ai: 1 },
    ],
  },
  guild_dispute: {
    title: 'A guild dispute', glyph: '⚒', scope: 'settled',
    text: 'The masters and journeymen of {prov} are at each other\'s throats over wages. Work has slowed. Both sides petition the crown.',
    weight: (s, c, p) => p.settlement.buildings.some(b => b.type === 'smithy' || b.type === 'workshop') ? 2 : 0,
    options: [
      { label: 'Side with the masters', eff: { gold: 35, mod: M('happiness', -6, 6) }, ai: 2 },
      { label: 'Side with the journeymen', eff: { mod: M('happiness', 6, 6), mod2: M('tax', -10, 6) }, ai: 1 },
      { label: 'Send an arbiter', eff: { authority: -15 }, ai: 1 },
    ],
  },
  plague: {
    title: 'Sickness in the streets', glyph: '☠', scope: 'settled', danger: true,
    text: 'A fever spreads through {prov}. The physicians are afraid; the wealthy are leaving.',
    weight: (s, c, p) => p.pop.civilians > 3000 ? 1 : 0,
    options: [
      { label: 'Close the gates: quarantine', eff: { pop: -0.01, sick: true, mod: M('tax', -25, 6) }, ai: 3 },
      { label: 'Pray in the temples', eff: { unity: -8, pop: -0.03, sick: true }, ai: 1 },
      { label: 'Carry on as usual', eff: { pop: -0.05, sick: true, mod: M('happiness', -10, 6) }, ai: 1, auto: true },
    ],
  },
  bandits: {
    title: 'Robbers on the roads', glyph: '🗡', scope: 'settled',
    text: 'Merchants coming to {prov} are being robbed. Trade suffers and the guilds demand protection.',
    weight: () => 2,
    options: [
      { label: 'Buy off the robber chiefs', eff: { gold: -60 }, ai: 1 },
      { label: 'Send soldiers to hunt them', eff: { troops: -40, legitimacy: 3 }, need: (s, c) => c.troops >= 300 ? null : 'Needs 300 troops at home', ai: 3 },
      { label: 'Let the merchants fend for themselves', eff: { mod: M('tax', -15, 6, true) }, ai: 1, auto: true },
    ],
  },
  intrigue: {
    title: 'Whispers at court', glyph: '👁', scope: 'capital',
    text: 'Your agents report that several nobles meet in secret. Some say they plot against {ruler}.',
    weight: (s, c) => c.legitimacy < 60 ? 3 : 1,
    options: [
      { label: 'Arrest the plotters', eff: { legitimacy: -5, authority: 30 }, ai: 2 },
      { label: 'Buy their loyalty with titles and gold', eff: { gold: -80, legitimacy: 5 }, ai: 2 },
      { label: 'Ignore the rumours', eff: { legitimacy: -8 }, ai: 1, auto: true },
    ],
  },
  comet: {
    title: 'A comet in the sky', glyph: '☄', scope: 'capital',
    text: 'A great comet burns over {realm} night after night. The people ask what it means.',
    weight: () => 1,
    options: [
      { label: 'Proclaim it an omen of glory', eff: { authority: -10, unity: 15, mod: M('happiness', 5, 4, true) }, ai: 2 },
      { label: 'Let the astronomers study it', eff: { research: { nature: 30 } }, ai: 2 },
      { label: 'It is only a star', eff: {}, ai: 1, auto: true },
    ],
  },
  migrants: {
    title: 'Strangers at the gates', glyph: '🚶', scope: 'settled',
    text: 'Families fleeing hard times elsewhere have come to {prov}, asking for land and shelter.',
    weight: (s, c, p) => (c.lastMonth?.foodFulfil ?? 1) >= 0.99 ? 2 : 0,
    options: [
      { label: 'Welcome them', eff: { popAdd: 500, mod: M('happiness', -4, 6) }, ai: 3 },
      { label: 'Give them land and tools', eff: { gold: -40, timber: -20, popAdd: 500 }, ai: 1 },
      { label: 'Turn them away', eff: {}, ai: 1, auto: true },
    ],
  },
  heresy: {
    title: 'A new preacher', glyph: '🕯', scope: 'settled',
    text: 'A wandering preacher draws crowds in {prov}, teaching that the old rites are empty. The priests demand action.',
    weight: () => 1,
    options: [
      { label: 'Silence the preacher', eff: { authority: -20, mod: M('happiness', -5, 6) }, ai: 2 },
      { label: 'Tolerate the new teaching', eff: { unity: -15 }, ai: 1, auto: true },
      { label: 'Hold a public disputation', eff: { legitimacy: -3, research: { society: 25 } }, ai: 1 },
    ],
  },
  inventor: {
    title: 'An ingenious tinkerer', glyph: '⚙', scope: 'settled',
    text: 'A craftsman in {prov} has built a machine nobody understands, and asks the crown for a patron.',
    weight: () => 1,
    options: [
      { label: 'Fund the work', eff: { gold: -50, research: { engineering: 40 } }, ai: 2 },
      { label: 'Grant a patent and a workshop', eff: { gold: -20, mod: M('research', 2, 12, true) }, ai: 1 },
      { label: 'Send the tinkerer away', eff: {}, ai: 1, auto: true },
    ],
  },
  great_fire: {
    title: 'Fire!', glyph: '🔥', scope: 'settled', danger: true,
    text: 'A fire has torn through the wooden quarters of {prov}. Hundreds are homeless.',
    weight: (s, c, p) => p.settlement.tier >= 2 ? 2 : 1,
    options: [
      { label: 'Rebuild at the crown\'s expense', eff: { gold: -40, timber: -60, legitimacy: 2 }, ai: 2 },
      { label: 'Let the townsfolk rebuild', eff: { pop: -0.005, mod: M('happiness', -10, 6) }, ai: 1, auto: true },
    ],
  },
  drought: {
    title: 'Drought', glyph: '☀', scope: 'realm', danger: true,
    text: 'No rain has fallen for weeks. The wells of {realm} run low and the fields wither.',
    weight: (s, c, p, mon) => mon >= 5 && mon <= 8 ? 2 : 0,
    options: [
      { label: 'Open the granaries', eff: { food: -0.3, mod: M('happiness', 4, 4, true) }, ai: 2 },
      { label: 'Ration the water', eff: { mod: M('happiness', -6, 4, true), mod2: M('growth', -50, 4, true) }, ai: 1, auto: true },
    ],
  },
  scholar: {
    title: 'A scholar seeks a chair', glyph: '📜', scope: 'capital',
    text: 'A learned exile from a fallen city has come to {prov} and offers to teach, for a salary.',
    weight: () => 1,
    options: [
      { label: 'Give the scholar a chair at court', eff: { gold: -30, mod: M('research', 3, 12, true) }, ai: 2 },
      { label: 'Buy her books', eff: { gold: -15, research: { society: 20 } }, ai: 1 },
      { label: 'Decline', eff: {}, ai: 1, auto: true },
    ],
  },
  veterans: {
    title: 'The veterans want their due', glyph: '🛡', scope: 'capital',
    text: 'Soldiers home from the wars crowd the squares of {prov}, asking for the pensions they were promised.',
    weight: (s, c) => (c.exhaustion || 0) > 30 ? 3 : 0,
    options: [
      { label: 'Pay the pensions', eff: { gold: -70, legitimacy: 4 }, ai: 2 },
      { label: 'Give them land on the frontier', eff: { authority: -15, mod: M('happiness', 3, 6, true) }, ai: 1 },
      { label: 'Disperse them', eff: { mod: M('happiness', -5, 6, true), legitimacy: -3 }, ai: 1, auto: true },
    ],
  },
  wedding: {
    title: 'A royal wedding', glyph: '💍', scope: 'capital',
    text: 'A match has been arranged at the court of {realm}. How grand should the celebration be?',
    weight: () => 1,
    options: [
      { label: 'A feast for the whole realm', eff: { gold: -60, legitimacy: 6, mod: M('happiness', 4, 3, true) }, ai: 2 },
      { label: 'A modest ceremony', eff: { legitimacy: 2 }, ai: 2, auto: true },
    ],
  },
  mine_collapse: {
    title: 'A mine collapses', glyph: '⛏', scope: 'settled', danger: true,
    text: 'A gallery has fallen in at a mine in {prov}. Miners are trapped below.',
    weight: (s, c, p) => p.settlement.buildings.some(b => b.type === 'mine' || b.type === 'colliery') ? 2 : 0,
    options: [
      { label: 'Dig them out, whatever it costs', eff: { gold: -30, timber: -30, mod: M('happiness', 4, 6) }, ai: 2 },
      { label: 'Seal the gallery', eff: { pop: -0.003, iron: 10, mod: M('happiness', -8, 6) }, ai: 1, auto: true },
    ],
  },
  good_year: {
    title: 'A fat year', glyph: '🪙', scope: 'realm',
    text: 'Trade is brisk and the markets of {realm} are crowded. The treasurer suggests the crown take its share.',
    weight: (s, c) => (c.lastMonth?.cgFulfil ?? 0) > 0.9 ? 2 : 0,
    options: [
      { label: 'Raise a special levy', eff: { gold: 80, mod: M('happiness', -4, 4, true) }, ai: 2 },
      { label: 'Let the merchants prosper', eff: { mod: M('tax', 10, 6, true) }, ai: 2, auto: true },
    ],
  },

  // ---- story chains: a start event in the common pool; its steps (chain: true) come only through `next` ----
  // 1. The lost expedition
  lost_expedition: {
    title: 'A survey party is missing', glyph: '🧭', scope: 'capital', chainId: 'lost',
    text: 'A party of surveyors sent beyond the edge of the maps has not come back to {prov}. Their families gather at the palace gate.',
    weight: (s, c) => s.day > 360 ? 1 : 0,
    options: [
      { label: 'Send a rescue party', eff: { gold: -30, troops: -20, next: { ev: 'le_trail', days: 60 } }, ai: 2 },
      { label: 'Mourn them', eff: { unity: -5 }, ai: 1, auto: true },
    ],
  },
  le_trail: {
    title: 'The rescuers find a trail', glyph: '🧭', scope: 'capital', chain: true, chainId: 'lost',
    text: 'The rescuers found the lost party\'s marks cut into trees, leading down into a ruin no map shows.',
    options: [
      { label: 'Follow them into the ruin', eff: { risk: { p: 0.65, good: { next: { ev: 'le_journals', days: 45 } }, bad: { troops: -30, unity: -5 } } }, ai: 2 },
      { label: 'Map the ruin from outside and come home', eff: { reveal: true, research: { engineering: 15 } }, ai: 1, auto: true },
    ],
  },
  le_journals: {
    title: 'The survivors come home', glyph: '📓', scope: 'capital', chain: true, chainId: 'lost',
    text: 'Thin and sunburnt, the lost surveyors walk into {prov} with the rescuers. Their journals are full of measurements and drawings.',
    options: [
      { label: 'Copy the journals for the archives', eff: { research: { engineering: 40, society: 20 }, unity: 8 }, ai: 2, auto: true },
      { label: 'Learn their instruments', eff: { tech: 'surveying_tools', unity: 4 }, ai: 2 },
    ],
  },
  // 2. The prophet of the ash
  pr_preacher: {
    title: 'A preacher in the ashes', glyph: '🔥', scope: 'settled', chainId: 'prophet',
    text: 'A barefoot preacher has come to {prov}, smeared with ash, saying the gods will speak again to those who listen. Crowds follow.',
    weight: (s, c) => c.unity < 300 ? 1 : 0,
    options: [
      { label: 'Let the preacher speak', eff: { unity: 5, next: { ev: 'pr_pilgrims', days: 120 } }, ai: 2 },
      { label: 'Send the preacher away', eff: { authority: -10 }, ai: 1, auto: true },
    ],
  },
  pr_pilgrims: {
    title: 'Pilgrims on the road', glyph: '🕯', scope: 'settled', chain: true, chainId: 'prophet',
    text: 'Word of the preacher has spread. Pilgrims crowd the roads to {prov}, sleeping in the fields.',
    options: [
      { label: 'Welcome the pilgrims', eff: { popAdd: 300, food: -0.1, next: { ev: 'pr_prophecy', days: 150 } }, ai: 2 },
      { label: 'Turn them back at the border', eff: { authority: -10, unity: -5 }, ai: 1, auto: true },
    ],
  },
  pr_prophecy: {
    title: 'The prophecy', glyph: '🔥', scope: 'capital', chain: true, chainId: 'prophet',
    text: 'Before a great crowd the preacher names {ruler} as the one the gods have chosen, and asks for a temple to be raised.',
    options: [
      { label: 'Raise the temple: priests may join the hall', eff: { gold: -60, legitimacy: 8, unity: 20, classOpen: 'priest' }, ai: 2 },
      { label: 'Thank the prophet, promise nothing', eff: { legitimacy: 3 }, ai: 1, auto: true },
      { label: 'Declare it heresy', eff: { authority: 20, unity: -20, mod: M('happiness', -6, 6, true) }, ai: 1 },
    ],
  },
  // 3. The merchant prince
  mp_offer: {
    title: 'A merchant\'s venture', glyph: '🐪', scope: 'capital', chainId: 'merchant',
    text: 'A bold merchant of {prov} asks the crown to fund a caravan to the far markets, and promises the crown a double share.',
    weight: (s, c) => c.stock.gold > 300 ? 1 : 0,
    options: [
      { label: 'Fund the caravan (150 gold)', eff: { gold: -150, next: { ev: 'mp_return', days: 180 } }, ai: 1 },
      { label: 'Decline', eff: {}, ai: 2, auto: true },
    ],
  },
  mp_return: {
    title: 'The caravan returns', glyph: '🐪', scope: 'capital', chain: true, chainId: 'merchant',
    text: 'Dust on the road: the caravan the crown paid for is coming back to {prov}.',
    options: [
      { label: 'Count the takings', eff: { risk: { p: 0.7, good: { gold: 320, civgoods: 40, next: { ev: 'mp_charter', days: 60 } }, bad: { gold: 40 } } }, ai: 1, auto: true },
    ],
  },
  mp_charter: {
    title: 'A merchant prince', glyph: '📜', scope: 'capital', chain: true, chainId: 'merchant',
    text: 'Rich from the venture, the merchant asks for a royal charter: a trading company under the crown\'s seal.',
    options: [
      { label: 'Grant the charter', eff: { authority: -15, mod: M('tax', 10, 24, true) }, ai: 2 },
      { label: 'Tax the fortune instead', eff: { gold: 120, mod: M('happiness', -3, 6) }, ai: 1, auto: true },
    ],
  },
  // 4. The singing stones (from the standing-stones anomaly)
  ss_song: {
    title: 'The stones sing', glyph: '🗿', chain: true, chainId: 'stones',
    text: 'The watchers at the stones of {prov} swear that on still nights the stones hum, and the hum has words in it.',
    options: [
      { label: 'Let scholars write down the song', eff: { research: { supernatural: 40 }, next: { ev: 'ss_voice', days: 90 } }, ai: 2, auto: true },
      { label: 'Bury the stones', eff: { unity: 6 }, ai: 1 },
    ],
  },
  ss_voice: {
    title: 'A voice in the stones', glyph: '👁', chain: true, chainId: 'stones',
    text: 'The song has become a voice. It offers knowledge of old powers to whoever will bind themselves to it.',
    options: [
      { label: 'Accept the pact: warlocks may join the hall', eff: { classOpen: 'warlock', authority: 20, unity: -10 }, ai: 1 },
      { label: 'Refuse, and seal the ring', eff: { unity: 10, legitimacy: 3 }, ai: 2, auto: true },
    ],
  },
  // 5. The blood feud
  bf_killing: {
    title: 'A killing at a wedding', glyph: '🗡', scope: 'settled', chainId: 'feud',
    text: 'At a wedding in {prov} the heir of one great family was killed by an heir of another. Both houses arm their men.',
    weight: (s, c, p) => p.pop.civilians > 1500 ? 1 : 0,
    options: [
      { label: 'Judge the killer by the crown\'s law', eff: { authority: -15, legitimacy: 2 }, ai: 2 },
      { label: 'Let the families settle it', eff: { next: { ev: 'bf_spread', days: 90 } }, ai: 1, auto: true },
    ],
  },
  bf_spread: {
    title: 'The feud spreads', glyph: '🗡', scope: 'settled', chain: true, chainId: 'feud',
    text: 'The feud in {prov} has drawn in cousins and tenants. Barns burn at night.',
    options: [
      { label: 'Send soldiers to keep the peace', eff: { troops: -30, next: { ev: 'bf_end', days: 60 } }, ai: 2 },
      { label: 'Arrange a marriage between the houses', eff: { gold: -60, next: { ev: 'bf_end', days: 60 } }, ai: 1 },
      { label: 'Look away', eff: { pop: -0.01, mod: M('happiness', -8, 12) }, ai: 1, auto: true },
    ],
  },
  bf_end: {
    title: 'The end of the feud', glyph: '🕊', scope: 'settled', chain: true, chainId: 'feud',
    text: 'The two houses of {prov} stand before the crown\'s judge. One last decision will end it.',
    options: [
      { label: 'A feast of reconciliation', eff: { gold: -30, unity: 12, mod: M('happiness', 5, 6) }, ai: 2, auto: true },
      { label: 'Exile the elder house', eff: { pop: -0.02, authority: 15, unity: -5 }, ai: 1 },
    ],
  },

  // ---- anomalies (fired by surveys) ----
  a_stones: { age: 4,
    title: 'Standing stones', glyph: '🗿', anomaly: true, terrain: ['plains', 'hills', 'marsh'],
    text: 'Your surveyors in {prov} found a ring of tall stones, carved with signs no one can read.',
    options: [
      { label: 'Study the carvings', eff: { research: { supernatural: 25 } }, ai: 2, auto: true },
      { label: 'Post watchers by the stones', eff: { gold: -15, next: { ev: 'ss_song', days: 60 } }, ai: 1 },
      { label: 'Break them for building stone', eff: { stone: 40, unity: -5 }, ai: 1 },
      { label: 'Leave them in peace', eff: { unity: 6 }, ai: 1 },
    ],
  },
  a_springs: {
    title: 'Hot springs', glyph: '♨', anomaly: true, terrain: ['hills', 'mountains', 'forest'],
    text: 'Steaming pools bubble up among the rocks of {prov}. The locals swear they heal the sick.',
    options: [
      { label: 'Build a bathhouse', eff: { gold: -40, stone: -20, mod: M('happiness', 6, 24) }, need: owned, ai: 2 },
      { label: 'Bottle the water and sell it', eff: { gold: 25 }, ai: 1, auto: true },
    ],
  },
  a_bones: { age: 2,
    title: 'Giant bones', glyph: '🦴', anomaly: true,
    text: 'In a washed-out bank in {prov} lie bones of a creature larger than any living beast.',
    options: [
      { label: 'Send them to the scholars', eff: { research: { society: 15, supernatural: 15 } }, ai: 2, auto: true },
      { label: 'Grind them for apothecaries', eff: { gold: 35 }, ai: 1 },
      { label: 'Bury them again', eff: { unity: 6 }, ai: 1 },
    ],
  },
  // ---- LOR-01: what only one kind of land hides (placed after the land is known; see placeLandAnomalies) ----
  a_glacier: {
    title: 'Something in the ice', glyph: '❄', anomaly: true, biomes: ['glacier'],
    text: 'Deep in the glacier above {prov}, your surveyors saw a shape frozen in the blue: a beast, a building, or a giant of the old world.',
    options: [
      { label: 'Cut it out of the ice', eff: { gold: -30, research: { supernatural: 30, nature: 10 } }, ai: 2, auto: true },
      { label: 'Quarry the clean stone the ice has cut', eff: { stone: 40 }, ai: 1 },
      { label: 'Leave it frozen', eff: { unity: 5 }, ai: 1 },
    ],
  },
  a_geysers: {
    title: 'The singing vents', glyph: '♨', anomaly: true, biomes: ['geyser_basin'],
    text: 'The geysers of {prov} rise in turn, like a slow song, and the pools around them shine blue, gold and red.',
    options: [
      { label: 'Build steam-baths', eff: { gold: -40, stone: -20, mod: M('happiness', 6, 24) }, ai: 2 },
      { label: 'Study the coloured pools', eff: { research: { nature: 25 } }, ai: 2, auto: true },
      { label: 'Dig the sulphur for sale', eff: { gold: 30 }, ai: 1 },
    ],
  },
  a_mangrove: {
    title: 'A village in the roots', glyph: '🌿', anomaly: true, biomes: ['mangrove_coast', 'salt_marsh'],
    text: 'Among the roots and channels of {prov} stands a village on stilts, empty, its boats still tied up and its fires long cold.',
    options: [
      { label: 'Search the houses', eff: { gold: 25, civgoods: 10 }, ai: 2, auto: true },
      { label: 'Chart the channels', eff: { research: { society: 20 }, reveal: true }, ai: 1 },
      { label: 'Leave the place to its dead', eff: { unity: 5 }, ai: 1 },
    ],
  },
  a_strata: {
    title: 'Bones in the cliff', glyph: '🦴', anomaly: true, biomes: ['mesa_country', 'badlands', 'canyon_lands'],
    text: 'Rain has cut the banded rock of {prov} back to show a skeleton as long as a ship, set into the cliff like a carving.',
    options: [
      { label: 'Dig it out for the scholars', eff: { gold: -15, research: { nature: 30 } }, ai: 2, auto: true },
      { label: 'Sell the bones to collectors', eff: { gold: 35 }, ai: 1 },
      { label: 'Let the herders keep their shrine', eff: { unity: 6 }, ai: 1 },
    ],
  },
  a_mirage: {
    title: 'The city on the salt', glyph: '☀', anomaly: true, biomes: ['salt_flats', 'dune_sea'],
    text: 'At noon a city of white towers stands on the flats of {prov}. By evening it is gone. The guides say it has always been there.',
    options: [
      { label: 'Ride for it at noon', eff: { research: { supernatural: 20, society: 5 } }, ai: 2, auto: true },
      { label: 'Cut salt, not dreams', eff: { gold: 30 }, ai: 1 },
    ],
  },
  a_migration: {
    title: 'The great migration', glyph: '🐃', anomaly: true, biomes: ['savanna', 'grass_steppe'],
    text: 'Herds without number cross {prov}, a river of horn and dust that takes three days to pass.',
    options: [
      { label: 'Hunt the herds', eff: { food: 0.15 }, ai: 2, auto: true },
      { label: 'Catch and break the strongest', eff: { horses: 20 }, ai: 1 },
      { label: 'Follow them and learn their road', eff: { research: { nature: 20 }, reveal: true }, ai: 1 },
    ],
  },
  a_eldest: {
    title: 'The eldest tree', glyph: '🌳', anomaly: true, biomes: ['old_growth', 'lowland_jungle', 'cloud_forest', 'bamboo_highlands'],
    text: 'In {prov} stands a tree so broad that a village could live in its roots. The forest around it is silent.',
    options: [
      { label: 'Make it a shrine', eff: { unity: 10 }, ai: 2, auto: true },
      { label: 'Gather its seeds', eff: { research: { nature: 25 } }, ai: 1 },
      { label: 'Fell it for timber', eff: { timber: 80, unity: -8 }, ai: 1 },
    ],
  },
  a_seahall: {
    title: 'The sea-cave hall', glyph: '⚓', anomaly: true, biomes: ['fjord_coast'],
    text: 'At low tide a cave in the fjord of {prov} opens on a long hall, its pillars carved with ships and its benches set for a feast.',
    options: [
      { label: 'Salvage what the sea left', eff: { iron: 20, gold: 15 }, ai: 2, auto: true },
      { label: 'Copy the ship-carvings', eff: { research: { engineering: 15, society: 10 } }, ai: 1 },
    ],
  },
  a_valley: {
    title: 'A hidden valley', glyph: '⛰', anomaly: true, terrain: ['hills', 'mountains'],
    text: 'Beyond a narrow pass in {prov} your surveyors found a sheltered valley, with veins of ore showing in the cliffs.',
    options: [
      { label: 'Map the veins', eff: { deposit: 'iron' }, ai: 2, auto: true },
      { label: 'Follow the pass onward', eff: { reveal: true }, ai: 1 },
    ],
  },
  a_battlefield: {
    title: 'An old battlefield', glyph: '⚔', anomaly: true,
    text: 'Rusted blades and broken shields lie thick in the grass of {prov}, where some forgotten war was fought.',
    options: [
      { label: 'Scavenge the iron', eff: { iron: 20, equipment: 10 }, ai: 2, auto: true },
      { label: 'Honour the fallen', eff: { unity: 8, legitimacy: 2 }, ai: 1 },
    ],
  },
  a_lights: { age: 3,
    title: 'Strange lights', glyph: '✨', anomaly: true, terrain: ['marsh', 'forest'],
    text: 'At night, pale lights drift over {prov}. The guides refuse to go further.',
    options: [
      { label: 'Follow the lights', eff: { risk: { p: 0.5, good: { research: { supernatural: 40 } }, bad: { troops: -15, unity: -5 } } }, ai: 1 },
      { label: 'Mark the place and move on', eff: {}, ai: 2, auto: true },
    ],
  },
  a_hermit: {
    title: 'A hermit', glyph: '🧙', anomaly: true,
    text: 'An old hermit lives alone in {prov}. He speaks of the world before the Sundering as if he saw it.',
    options: [
      { label: 'Invite him to court', eff: { research: { society: 15, supernatural: 15 } }, ai: 2, auto: true },
      { label: 'Ask for his blessing', eff: { mod: M('happiness', 3, 6, true) }, ai: 1 },
      { label: 'Leave him be', eff: { unity: 4 }, ai: 1 },
    ],
  },
  a_shrine: { age: 4,
    title: 'A sunken shrine', glyph: '⛩', anomaly: true, terrain: ['marsh'],
    text: 'Half drowned in the reeds of {prov} stands a shrine of an older faith, offerings still on its altar.',
    options: [
      { label: 'Take the offerings', eff: { gold: 60, unity: -6 }, ai: 1 },
      { label: 'Consecrate it anew', eff: { unity: 12 }, ai: 2, auto: true },
    ],
  },
  a_crater: { age: 4,
    title: 'A fallen star', glyph: '☄', anomaly: true, terrain: ['plains', 'hills', 'forest'],
    text: 'A deep crater scars {prov}. At its heart lies black metal that rings like a bell.',
    options: [
      { label: 'Mine the sky-iron', eff: { iron: 45 }, ai: 2, auto: true },
      { label: 'Let the engineers study it', eff: { research: { engineering: 30 } }, ai: 1 },
    ],
  },
  a_cave: {
    title: 'A smugglers\' cave', glyph: '🕳', anomaly: true,
    text: 'A cave in {prov} is stacked with crates and casks. Someone has been hiding goods here.',
    options: [
      { label: 'Seize the cache', eff: { gold: 45, civgoods: 15 }, ai: 2, auto: true },
      { label: 'Recruit the smugglers', eff: { troops: 40 }, ai: 1 },
      { label: 'Hand them to the law', eff: { legitimacy: 3 }, ai: 1 },
    ],
  },
  a_grove: {
    title: 'A whispering grove', glyph: '🌳', anomaly: true, terrain: ['forest'],
    text: 'In {prov} stands a grove of ancient trees. The wind in their leaves sounds almost like voices.',
    options: [
      { label: 'Fell the great trees', eff: { timber: 90, unity: -8 }, ai: 1 },
      { label: 'Declare it sacred', eff: { unity: 10 }, ai: 2, auto: true },
    ],
  },
  a_camp: {
    title: 'An abandoned camp', glyph: '⛺', anomaly: true,
    text: 'Your surveyors found a camp in {prov}, left in haste. Tools, supplies and a journal remain.',
    options: [
      { label: 'Salvage the supplies', eff: { timber: 25, equipment: 8 }, ai: 2, auto: true },
      { label: 'Read the journal', eff: { reveal: true }, ai: 1 },
    ],
  },
  a_herd: {
    title: 'A wild herd', glyph: '🐎', anomaly: true, terrain: ['plains'],
    text: 'Great herds of wild horses graze the open land of {prov}.',
    options: [
      { label: 'Hunt them for meat', eff: { food: 0.08 }, ai: 1, auto: true },
      { label: 'Catch and break them', eff: { gold: -20, horses: 40 }, ai: 2 },
    ],
  },
  a_crystal_cave: { age: 3,
    title: 'A singing cave', glyph: '💎', anomaly: true, terrain: ['mountains', 'hills'],
    text: 'Deep in a cave of {prov} the walls are crusted with crystals that hum when touched.',
    options: [
      { label: 'Chip out the crystals', eff: { mana: 25 }, ai: 1, auto: true },
      { label: 'Let scholars study them in place', eff: { research: { supernatural: 30 } }, ai: 2 },
      { label: 'Wall the cave up', eff: { unity: 5 }, ai: 1 },
    ],
  },
  a_barrow: { age: 2,
    title: 'A barrow mound', glyph: '⚱', anomaly: true, terrain: ['plains', 'hills', 'marsh'],
    text: 'A great grassy mound rises over {prov}. Its stone door has never been opened.',
    options: [
      { label: 'Open the barrow', eff: { risk: { p: 0.6, good: { gold: 60, essence: 10 }, bad: { unity: -10, mod: M('happiness', -5, 6) } } }, ai: 2 },
      { label: 'Consecrate it', eff: { gold: -20, legitimacy: 3 }, ai: 1 },
      { label: 'Leave the dead in peace', eff: { unity: 4 }, ai: 1, auto: true },
    ],
  },
  a_ore_vein: {
    title: 'Ore at the surface', glyph: '⛏', anomaly: true, terrain: ['mountains', 'hills'],
    text: 'A landslip in {prov} has laid bare a vein of rust-red ore.',
    options: [
      { label: 'Dig it properly', eff: { gold: -30, deposit: 'iron' }, ai: 2 },
      { label: 'Gather what lies loose', eff: { iron: 30 }, ai: 1, auto: true },
    ],
  },
  a_salt_pans: {
    title: 'Salt pans', glyph: '🧂', anomaly: true, terrain: ['plains', 'marsh'],
    text: 'White crusts of salt shine on the flats of {prov}.',
    options: [
      { label: 'Trade the salt', eff: { gold: 35 }, ai: 2, auto: true },
      { label: 'Salt meat for the winter stores', eff: { food: 0.06 }, ai: 1 },
    ],
  },
  a_wreck: {
    title: 'A sunken barge', glyph: '🛶', anomaly: true, terrain: ['marsh', 'plains'],
    text: 'The hull of an old barge lies in the reeds of {prov}, its cargo still sealed.',
    options: [
      { label: 'Salvage the cargo', eff: { gold: 40, timber: 20 }, ai: 2, auto: true },
      { label: 'Search for its home port', eff: { reveal: true }, ai: 1 },
    ],
  },
  a_old_road: {
    title: 'A buried road', glyph: '🛤', anomaly: true,
    text: 'Under the turf of {prov} lies a paved road, straight as an arrow, older than any kingdom.',
    options: [
      { label: 'Follow it', eff: { reveal: true, research: { society: 10 } }, ai: 2, auto: true },
      { label: 'Lift the paving stones', eff: { stone: 35 }, ai: 1 },
    ],
  },
  a_bee_trees: {
    title: 'The bee trees', glyph: '🍯', anomaly: true, terrain: ['forest'],
    text: 'Hollow oaks in {prov} hum with wild bees. The honey runs down the bark.',
    options: [
      { label: 'Gather honey and wax', eff: { civgoods: 20 }, ai: 2, auto: true },
      { label: 'Hold a honey feast', eff: { mod: M('happiness', 5, 6, true) }, ai: 1 },
    ],
  },
  a_cave_library: { age: 3,
    title: 'A cave of books', glyph: '📜', anomaly: true, terrain: ['mountains', 'hills'],
    text: 'Hermits in a cave above {prov} have kept a library for longer than they can remember.',
    options: [
      { label: 'Copy their books', eff: { gold: -20, research: { society: 30, supernatural: 10 } }, ai: 2, auto: true },
      { label: 'Invite the hermits to your towns', eff: { popAdd: 40, research: { society: 15 } }, ai: 1 },
      { label: 'Take the books', eff: { research: { society: 40 }, unity: -6 }, ai: 1 },
    ],
  },
  a_mirror_lake: { age: 3,
    title: 'The mirror lake', glyph: '🪞', anomaly: true, terrain: ['mountains', 'forest', 'hills'],
    text: 'On still nights the lake of {prov} shows stars that are not in the sky.',
    options: [
      { label: 'Study the reflected sky', eff: { research: { supernatural: 35 } }, ai: 2, auto: true },
      { label: 'Make it a place of pilgrimage', eff: { unity: 8, legitimacy: 2 }, ai: 1 },
    ],
  },
  a_tar_pit: {
    title: 'A tar pit', glyph: '⚫', anomaly: true, terrain: ['marsh', 'plains'],
    text: 'Black tar wells up in a pool in {prov}. Bones of strange beasts float in it.',
    options: [
      { label: 'Tar for ropes and hulls', eff: { equipment: 10, civgoods: 10 }, ai: 2, auto: true },
      { label: 'Raise the bones for scholars', eff: { research: { nature: 20, supernatural: 5 } }, ai: 1 },
    ],
  },
  a_wild_grain: {
    title: 'Wild grain', glyph: '🌾', anomaly: true, terrain: ['plains', 'hills'],
    text: 'A tall wild grain no farmer knows grows in the fields of {prov}.',
    options: [
      { label: 'Sow it across the realm', eff: { mod: M('growth', 5, 24, true) }, ai: 2, auto: true },
      { label: 'Harvest it now', eff: { food: 0.05 }, ai: 1 },
    ],
  },
  a_dragon_skull: { age: 2,
    title: 'A dragon\'s skull', glyph: '🐉', anomaly: true, terrain: ['mountains', 'hills'],
    text: 'In a high valley of {prov} lies a skull as large as a house, with teeth like spears.',
    options: [
      { label: 'Raise it in the capital', eff: { unity: 10, legitimacy: 2 }, ai: 2, auto: true },
      { label: 'Grind the bone for remedies', eff: { gold: 50 }, ai: 1 },
      { label: 'Measure and study it', eff: { research: { supernatural: 20, engineering: 10 } }, ai: 1 },
    ],
  },
  a_lost_village: { age: 2,
    title: 'A forgotten village', glyph: '🏚', anomaly: true, terrain: ['forest', 'hills', 'marsh'],
    text: 'Deep in {prov} the surveyors find a village no map shows. Its people have never heard of {realm}.',
    options: [
      { label: 'Invite them into the realm', eff: { popAdd: 120 }, ai: 2, auto: true },
      { label: 'Trade with them and leave them be', eff: { gold: 15, civgoods: 10 }, ai: 1 },
    ],
  },
  a_haunted_mill: { age: 2,
    title: 'The turning mill', glyph: '⚙', anomaly: true, terrain: ['plains', 'forest'],
    text: 'An abandoned mill in {prov} grinds on by itself, though its stream ran dry a century ago.',
    options: [
      { label: 'Take the mill apart and study it', eff: { research: { engineering: 30 } }, ai: 2, auto: true },
      { label: 'Exorcise it', eff: { gold: -15, unity: 6 }, ai: 1 },
      { label: 'Catch what turns it', eff: { essence: 15, unity: -5 }, ai: 1 },
    ],
  },
  a_echo_canyon: { age: 3,
    title: 'The echo canyon', glyph: '🔊', anomaly: true, terrain: ['mountains', 'hills'],
    text: 'In a canyon of {prov} a shout carries for miles and comes back changed.',
    options: [
      { label: 'Use it to send signals', eff: { reveal: true }, ai: 2, auto: true },
      { label: 'Let the bards learn its songs', eff: { mod: M('happiness', 3, 12, true) }, ai: 1 },
    ],
  },
  a_amber: { age: 2,
    title: 'Amber beds', glyph: '🟠', anomaly: true, terrain: ['forest', 'marsh'],
    text: 'Lumps of amber wash out of the banks of {prov}, some with tiny creatures caught inside.',
    options: [
      { label: 'Sell the amber', eff: { gold: 45 }, ai: 2, auto: true },
      { label: 'Study what is caught inside', eff: { research: { nature: 20, supernatural: 5 } }, ai: 1 },
    ],
  },
  a_lair: {
    title: 'Tracks of a beast pack', glyph: '🐺', anomaly: true, danger: true, terrain: ['forest', 'hills', 'mountains'],
    text: 'Huge tracks and gnawed bones in {prov}: a pack of dire wolves hunts here.',
    options: [
      { label: 'Hunt the pack down', eff: { risk: { p: 0.6, good: { legitimacy: 3, gold: 15 }, bad: { troops: -30 } } }, need: (s, c) => c.troops >= 200 ? null : 'Needs 200 troops at home', ai: 1 },
      { label: 'Warn the settlers and stay away', eff: { threat: 'wolves' }, ai: 1, auto: true },
    ],
  },

  // ---- DRD-01: dread. Found only once the world has begun to age (ages.js stirDread); each one
  // costs something real, lingers or comes back if mishandled, and a keeper of the dead or an
  // inquisitor at home opens a safer way. The later the age, the worse what is found. ----
  a_answering_well: { age: 2, dread: true,
    title: 'The well that answers', glyph: '🕳', anomaly: true, danger: true, terrain: ['plains', 'hills', 'forest'],
    text: 'A dry well stands alone in {prov}. When the surveyors called down it, it called back each of their names, and then one more name that none of them had spoken.',
    options: [
      { label: 'A keeper of the dead speaks to it', eff: { research: { supernatural: 25 }, legitimacy: 2 }, need: keeper, ai: 4 },
      { label: 'Fill it with stone', eff: { stone: -25, unity: 3 }, ai: 2 },
      { label: 'Lower someone on a rope', eff: { risk: { p: 0.4, good: { research: { supernatural: 40 }, essence: 10 }, bad: { troops: -15, next: { ev: 'dr_well', days: 120 } } } }, ai: 1 },
      { label: 'Leave it be', eff: { next: { ev: 'dr_well', days: 180 } }, ai: 1, auto: true },
    ],
  },
  dr_well: {
    title: 'The voice in the ground', glyph: '🕳', chain: true, chainId: 'dread_well', danger: true,
    text: 'Word comes from {prov}: children answer a voice that calls from under the fields. Three have walked out at night and not come back.',
    options: [
      { label: 'A keeper of the dead sings it silent', eff: { unity: 8, legitimacy: 2 }, need: keeper, ai: 4 },
      { label: 'Fill the well and burn the paths to it', eff: { gold: -40, pop: -0.005, unity: -4 }, ai: 2 },
      { label: 'Bar the doors at night and hope', eff: { pop: -0.015, blight: 20, mod: M('happiness', -6, 24, true) }, ai: 1, auto: true },
    ],
  },
  a_lake_footprints: { age: 2, dread: true,
    title: 'Footprints into the lake', glyph: '👣', anomaly: true, danger: true, terrain: ['marsh', 'forest', 'plains'],
    text: 'In the mud of {prov} the surveyors found bare footprints, dozens of them, walking out of the trees and straight into a black lake. None come out.',
    options: [
      { label: 'An inquisitor keeps watch on the shore', eff: { research: { supernatural: 20 }, next: { ev: 'dr_lake_warned', days: 360 } }, need: inquisitor, ai: 4 },
      { label: 'Drag the lake', eff: { risk: { p: 0.5, good: { gold: 40, research: { nature: 15 } }, bad: { troops: -20 } } }, ai: 2 },
      { label: 'Mark the shore and move on', eff: { next: { ev: 'dr_lake', days: 360 } }, ai: 1, auto: true },
    ],
  },
  dr_lake: {
    title: 'Out of the lake', glyph: '👣', chain: true, chainId: 'dread_lake', danger: true,
    text: 'A year to the day, wet footprints come up out of the lake of {prov} and walk to the nearest town. Someone is knocking at the gates, and they know the names of the people inside.',
    options: [
      { label: 'A keeper of the dead goes out to meet them', eff: { research: { supernatural: 30 }, unity: 5 }, need: keeper, ai: 4 },
      { label: 'Open the gates', eff: { risk: { p: 0.4, good: { popAdd: 60, research: { supernatural: 20 } }, bad: { pop: -0.02, blight: 15 } } }, ai: 1 },
      { label: 'Keep the gates shut until dawn', eff: { unity: -4, threat: 'haunting' }, ai: 2, auto: true },
    ],
  },
  dr_lake_warned: {
    title: 'Out of the lake', glyph: '👣', chain: true, chainId: 'dread_lake',
    text: 'A year to the day, the watchers on the shore of {prov} saw footprints come up out of the water. The inquisitor was waiting, and wrote down every word the walkers said.',
    options: [
      { label: 'Keep the record sealed', eff: { research: { supernatural: 35 }, legitimacy: 2 }, ai: 2, auto: true },
      { label: 'Read it aloud to the court', eff: { research: { supernatural: 50 }, mod: M('happiness', -3, 12, true) }, ai: 1 },
    ],
  },
  a_hungry_field: { age: 2, dread: true,
    title: 'The hungry field', glyph: '🌾', anomaly: true, danger: true, terrain: ['plains', 'hills'],
    text: 'A field in {prov} grows tall overnight, heavy with grain, around a ring of bare earth where the surveyors\' dog lay down and did not get up.',
    options: [
      { label: 'A keeper of the dead blesses the harvest', eff: { food: 0.08, unity: 3 }, need: keeper, ai: 4 },
      { label: 'Harvest it', eff: { food: 0.15, next: { ev: 'dr_field', days: 180 } }, ai: 2 },
      { label: 'Salt the earth', eff: { gold: -15, unity: 2 }, ai: 1, auto: true },
    ],
  },
  dr_field: {
    title: 'The field wants paying', glyph: '🌾', chain: true, chainId: 'dread_field', danger: true,
    text: 'The grain from {prov} was eaten across the realm. Now those who ate it dream of the field, and in the dream it asks for something back.',
    options: [
      { label: 'A keeper of the dead binds it', eff: { unity: 6 }, need: keeper, ai: 4 },
      { label: 'Give it what it asks', eff: { pop: -0.01, food: 0.1 }, ai: 1 },
      { label: 'Refuse it', eff: { blight: 25, mod: M('growth', -8, 24, true) }, ai: 2, auto: true },
    ],
  },
  a_grave_rows: { age: 2, dread: true,
    title: 'The rows of the dead', glyph: '💀', anomaly: true, danger: true,
    text: 'Under a field in {prov} the surveyors\' spades struck bones: hundreds, laid in neat rows, every skull turned the same way. Toward your capital.',
    options: [
      { label: 'A keeper of the dead lays them to rest', eff: { legitimacy: 3, unity: 6 }, need: keeper, ai: 4 },
      { label: 'Rebury them with rites', eff: { gold: -30, unity: 3 }, ai: 2, auto: true },
      { label: 'Take the bones for the ossuaries', eff: { essence: 25, unity: -8, blight: 15 }, ai: 1 },
      { label: 'Cover them over and say nothing', eff: { next: { ev: 'dr_rows', days: 300 } }, ai: 1 },
    ],
  },
  dr_rows: {
    title: 'The rows are empty', glyph: '💀', chain: true, chainId: 'dread_rows', danger: true,
    text: 'Shepherds in {prov} say the grave field has been opened from below. The rows are empty, and the tracks lead toward your towns.',
    options: [
      { label: 'A keeper of the dead follows the tracks', eff: { unity: 6, legitimacy: 2 }, need: keeper, ai: 4 },
      { label: 'Send soldiers after them', eff: { risk: { p: 0.5, good: { legitimacy: 3 }, bad: { troops: -60 } } }, need: (s, c) => c.troops >= 200 ? null : 'Needs 200 troops at home', ai: 2 },
      { label: 'Warn the villages', eff: { threat: 'haunting', mod: M('happiness', -4, 12, true) }, ai: 1, auto: true },
    ],
  },
  a_sleeping_town: { age: 3, dread: true,
    title: 'The sleeping town', glyph: '💤', anomaly: true, danger: true, terrain: ['plains', 'hills', 'forest', 'marsh'],
    text: 'In {prov} lies a village where everyone is asleep. They breathe. They do not wake. The two surveyors who stayed the night are sleeping now too.',
    options: [
      { label: 'A keeper of the dead wakes them', eff: { popAdd: 120, legitimacy: 2 }, need: keeper, ai: 4 },
      { label: 'Carry the sleepers out', eff: { risk: { p: 0.5, good: { popAdd: 80, unity: 4 }, bad: { next: { ev: 'dr_sleep', days: 90 } } } }, ai: 2 },
      { label: 'Burn the village with the sleepers in it', eff: { unity: -12, legitimacy: -3 }, ai: 1 },
      { label: 'Close the roads and leave them', eff: { troops: -10, next: { ev: 'dr_sleep', days: 240 } }, ai: 1, auto: true },
    ],
  },
  dr_sleep: {
    title: 'The sleep spreads', glyph: '💤', chain: true, chainId: 'dread_sleep', danger: true,
    text: 'The sleep from {prov} has reached your towns. A weaver dozed at the loom and did not wake; then the weaver\'s street; then the next.',
    options: [
      { label: 'A keeper of the dead keeps vigil', eff: { unity: 6 }, need: keeper, ai: 4 },
      { label: 'Close the roads and markets', eff: { gold: -40, mod: M('tax', -15, 12, true) }, ai: 2 },
      { label: 'Let it run its course', eff: { pop: -0.03, mod: M('growth', -10, 24, true) }, ai: 1, auto: true },
    ],
  },
  a_ageing_portrait: { age: 3, dread: true,
    title: 'The ageing portrait', glyph: '🖼', anomaly: true, danger: true,
    text: 'In a ruined hall in {prov} hangs a portrait of {ruler}, painted long before {ruler} was born. As the surveyors watched, its face grew older.',
    options: [
      { label: 'A keeper of the dead unbinds it', eff: { legitimacy: 3 }, need: keeper, ai: 4 },
      { label: 'Burn it where it hangs', eff: { risk: { p: 0.6, good: { unity: 5 }, bad: { legitimacy: -5, authority: -20 } } }, ai: 2 },
      { label: 'Bring it to court to be studied', eff: { research: { supernatural: 30 }, next: { ev: 'dr_portrait', days: 360 } }, ai: 1 },
      { label: 'Leave it hanging', eff: { legitimacy: -2, next: { ev: 'dr_portrait', days: 720 } }, ai: 1, auto: true },
    ],
  },
  dr_portrait: {
    title: 'The portrait is finished', glyph: '🖼', chain: true, chainId: 'dread_portrait', danger: true,
    text: 'The portrait from {prov} now shows {ruler} dead, and the court has seen it. Servants whisper that the day is near.',
    options: [
      { label: 'A keeper of the dead takes it away', eff: { legitimacy: 4 }, need: keeper, ai: 4 },
      { label: 'Destroy it at any price', eff: { gold: -80, unity: -5 }, ai: 2 },
      { label: 'Let the court talk', eff: { legitimacy: -5, authority: -30, mod: M('happiness', -5, 12, true) }, ai: 1, auto: true },
    ],
  },
  a_bell_below: { age: 3, dread: true,
    title: 'The bell below', glyph: '🔔', anomaly: true, danger: true, terrain: ['hills', 'mountains', 'marsh'],
    text: 'Under the ground of {prov} a bell tolls. The surveyors counted the strokes for a month: one for every death in {realm}, rung before the news arrived.',
    options: [
      { label: 'A keeper of the dead silences it', eff: { unity: 6 }, need: keeper, ai: 4 },
      { label: 'Dig for the bell', eff: { risk: { p: 0.4, good: { iron: 40, essence: 20 }, bad: { troops: -40, threat: 'haunting' } } }, ai: 1 },
      { label: 'Count the deaths it rings', eff: { research: { society: 15 }, mod: M('happiness', -3, 18, true) }, ai: 2, auto: true },
    ],
  },
  a_hollow_return: { age: 4, dread: true,
    title: 'The surveyors come home', glyph: '🚶', anomaly: true, danger: true, terrain: ['forest', 'marsh', 'mountains'],
    text: 'The surveyors who mapped {prov} came home a season late. They answer to their names and remember their children. Their dogs will not go near them.',
    options: [
      { label: 'An inquisitor questions them', eff: { research: { supernatural: 40 }, legitimacy: 2 }, need: inquisitor, ai: 4 },
      { label: 'Lock them away', eff: { unity: -5, authority: -10 }, ai: 2 },
      { label: 'Drive them back into the wild', eff: { unity: -3, threat: 'haunting' }, ai: 1 },
      { label: 'Welcome them home', eff: { risk: { p: 0.4, good: { research: { supernatural: 25 } }, bad: { pop: -0.005, next: { ev: 'dr_hollow', days: 120 } } } }, ai: 1, auto: true },
    ],
  },
  dr_hollow: {
    title: 'The quiet spreads', glyph: '🚶', chain: true, chainId: 'dread_hollow', danger: true,
    text: 'Others now share the quiet of the surveyors from {prov}. Families in your towns say a parent, a sibling, a child came back from the fields not quite the same.',
    options: [
      { label: 'A keeper of the dead tells the true from the false', eff: { unity: 6 }, need: keeper, ai: 4 },
      { label: 'Purge the changed', eff: { pop: -0.02, authority: 20, unity: -10 }, ai: 1 },
      { label: 'Pretend nothing is wrong', eff: { pop: -0.03, blight: 25, mod: M('happiness', -8, 24, true) }, ai: 1, auto: true },
    ],
  },
  a_counting_dark: { age: 4, dread: true,
    title: 'The counting dark', glyph: '🕯', anomaly: true, danger: true, terrain: ['mountains', 'hills'],
    text: 'In a cave of {prov} torches gutter out, and something in the dark counts the surveyors aloud as they pass. Always one fewer than went in.',
    options: [
      { label: 'An inquisitor walks in with a lamp', eff: { research: { supernatural: 35 }, iron: 20 }, need: inquisitor, ai: 4 },
      { label: 'Map it anyway', eff: { risk: { p: 0.5, good: { iron: 40, research: { engineering: 20 }, reveal: true }, bad: { troops: -40 } } }, ai: 2 },
      { label: 'Wall it up', eff: { stone: -30, unity: 2 }, ai: 2, auto: true },
      { label: 'Leave it open', eff: { next: { ev: 'dr_dark', days: 360 } }, ai: 1 },
    ],
  },
  dr_dark: {
    title: 'Out of the dark', glyph: '🕯', chain: true, chainId: 'dread_dark', danger: true,
    text: 'Something came up out of the counting cave of {prov} on a moonless night. The herds nearby are gone, and it is still counting.',
    options: [
      { label: 'Hunt it in its den', eff: { risk: { p: 0.5, good: { legitimacy: 4, essence: 15 }, bad: { troops: -80 } } }, need: (s, c) => c.troops >= 300 ? null : 'Needs 300 troops at home', ai: 2 },
      { label: 'Warn the settlers and stay away', eff: { threat: 'beasts', mod: M('happiness', -4, 12, true) }, ai: 1, auto: true },
    ],
  },
  a_book_of_names: { age: 4, dread: true,
    title: 'A book of names', glyph: '📕', anomaly: true, danger: true, terrain: ['forest', 'marsh', 'hills'],
    text: 'At a cold altar in {prov} the surveyors found a book bound in hide. It holds names: the names of {realm}\'s people, page after page, and some are crossed out.',
    options: [
      { label: 'An inquisitor hunts the coven down', eff: { authority: 20, legitimacy: 3 }, need: inquisitor, ai: 4 },
      { label: 'Read the book', eff: { research: { supernatural: 50 }, essence: 15, legitimacy: -3, mod: M('happiness', -6, 12, true) }, ai: 1 },
      { label: 'Burn it', eff: { unity: 4, next: { ev: 'dr_names', days: 240 } }, ai: 2, auto: true },
    ],
  },
  dr_names: {
    title: 'The names are dying', glyph: '📕', chain: true, chainId: 'dread_names', danger: true,
    text: 'The book burned, but the coven of {prov} kept a copy. The people whose names were crossed out have begun to die in their sleep.',
    options: [
      { label: 'An inquisitor hunts the coven down', eff: { authority: 15, legitimacy: 2 }, need: inquisitor, ai: 4 },
      { label: 'Pay hedge-witches to ward every door', eff: { gold: -70 }, ai: 2 },
      { label: 'Bury the dead and wait', eff: { pop: -0.01, authority: -20, threat: 'coven' }, ai: 1, auto: true },
    ],
  },
  a_silent_watch: { age: 5, dread: true,
    title: 'The silent watch', glyph: '🛡', anomaly: true, danger: true,
    text: 'On a hill in {prov} stand ranks of soldiers in armour of no realm. They have stood there since before the first map was drawn. Today, as the surveyors passed, they turned their heads.',
    options: [
      { label: 'A keeper of the dead tells them their war is over', eff: { unity: 8, legitimacy: 3, equipment: 30 }, need: keeper, ai: 4 },
      { label: 'Challenge them', eff: { risk: { p: 0.5, good: { equipment: 60, legitimacy: 4 }, bad: { troops: -150, threat: 'deathless' } } }, need: (s, c) => c.troops >= 400 ? null : 'Needs 400 troops at home', ai: 1 },
      { label: 'Wall the hill and post a guard', eff: { gold: -40, stone: -30, next: { ev: 'dr_watch', days: 720 } }, ai: 2 },
      { label: 'Walk away quietly', eff: { next: { ev: 'dr_watch', days: 360 } }, ai: 1, auto: true },
    ],
  },
  dr_watch: {
    title: 'The watch marches', glyph: '🛡', chain: true, chainId: 'dread_watch', danger: true,
    text: 'The silent soldiers of {prov} have come down from their hill. They march in step, without a sound, and the land they cross goes grey.',
    options: [
      { label: 'A keeper of the dead stands in their road', eff: { unity: 8, legitimacy: 2 }, need: keeper, ai: 4 },
      { label: 'Muster the realm against them', eff: { troops: -100, equipment: -20, legitimacy: 3 }, ai: 2 },
      { label: 'Let them pass and pray', eff: { threat: 'deathless', blight: 30, mod: M('happiness', -6, 24, true) }, ai: 1, auto: true },
    ],
  },
  a_door_in_hill: { age: 5, dread: true,
    title: 'A door in the hill', glyph: '🚪', anomaly: true, danger: true, terrain: ['hills', 'mountains', 'forest'],
    text: 'In {prov} there is a door in the hillside that was not there yesterday. Through the keyhole the surveyors saw the streets of your own capital, empty, under a black sky.',
    options: [
      { label: 'An inquisitor bricks it up with the proper words', eff: { legitimacy: 3, research: { supernatural: 20 } }, need: inquisitor, ai: 4 },
      { label: 'Go through', eff: { risk: { p: 0.3, good: { research: { supernatural: 80 }, mana: 20 }, bad: { troops: -60, pop: -0.02, blight: 30 } } }, ai: 1 },
      { label: 'Bury the hill', eff: { gold: -30, stone: -40, unity: 3 }, ai: 2, auto: true },
      { label: 'Mark it and keep away', eff: { mod: M('happiness', -4, 12, true) }, ai: 1 },
    ],
  },

  // ---- ASP-1: the concluding decisions of the story origins (raised by origins.js, never at random) ----
  // ---- ORG-02: the endings of the new origins ----
  story_shattered_crown: {
    title: 'One crown or many', glyph: '♛', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'Your banners fly over the old crown lands, and the other successors have sent envoys to {prov}. Each asks the same question of {ruler}: what does {realm} mean to do with the broken crown?',
    options: [
      { label: 'Claim the whole of the old kingdom', eff: { authority: 80, troops: 300, legacy: 'reunifier' }, ai: 1, auto: true },
      { label: 'Make peace among the successors', eff: { legitimacy: 5, gold: 60, legacy: 'successors' }, ai: 1 },
      { label: 'Let the old kingdom go', eff: { unity: 150, legacy: 'new_crown' }, ai: 1 },
    ],
  },
  story_swords: {
    title: 'Captains or councillors', glyph: '⚔', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The old captains gather in {prov}. The realm feeds itself and pays its way; the question is whether it is still an army. {ruler} must answer.',
    options: [
      { label: 'An army with a country', eff: { troops: 400, equipment: 40, legacy: 'legion' }, ai: 1, auto: true },
      { label: 'Hang up the swords', eff: { food: 0.5, unity: 80, legacy: 'yeomen' }, ai: 1 },
      { label: 'Hire out the free companies', eff: { gold: 150, legacy: 'free_companies' }, ai: 1 },
    ],
  },
  story_nameless: {
    title: 'What we are called', glyph: '✦', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'In the square of {prov}, people of many lands argue over a single word: the name of their people. {ruler} must decide what that name will mean.',
    options: [
      { label: 'A people of many voices', eff: { unity: 60, legacy: 'many_voices' }, ai: 1, auto: true },
      { label: 'One name, one people', eff: { legitimacy: 8, unity: 100, legacy: 'one_name' }, ai: 1 },
      { label: 'A nation of the road', eff: { gold: 80, legacy: 'wanderers' }, ai: 1 },
    ],
  },
  story_tyrant: {
    title: 'A new order', glyph: '⚖', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The realm has lived years without the tyrant. In {prov} the movements of the square and the court of {ruler} must agree on what replaces the old order.',
    options: [
      { label: 'An assembly of the people', eff: { unity: 120, legacy: 'republic_square' }, ai: 1, auto: true },
      { label: 'A just crown on the old throne', eff: { legitimacy: 10, authority: 80, legacy: 'restored_crown' }, ai: 1 },
      { label: 'Order above all', eff: { troops: 300, authority: 60, legacy: 'iron_peace' }, ai: 1 },
    ],
  },
  story_gate_prison: {
    title: 'The prisoner behind the gate', glyph: '⛓', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The keepers now know what they keep: something vast, asleep in chains that are wearing thin. The elders of {prov} look to {ruler}.',
    options: [
      { label: 'Renew the chains', eff: { gold: -60, legitimacy: 8, legacy: 'gate_wardens' }, ai: 2, auto: true },
      { label: 'Bargain with the prisoner', eff: { risk: { p: 0.6, good: { research: { supernatural: 120 }, mana: 30, legacy: 'gate_bargain' }, bad: { pop: -0.04, research: { supernatural: 60 }, legacy: 'gate_bargain' } } }, ai: 1 },
      { label: 'Bring the gate down on it', eff: { stone: 150, unity: 60, legacy: 'gate_broken' }, ai: 1 },
    ],
  },
  story_gate_road: {
    title: 'The road beyond the gate', glyph: '🚪', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'Beyond the gate lies another land under another sky. Traders in {prov} already talk of what might come through. {ruler} must decide.',
    options: [
      { label: 'Open the gate', eff: { research: { society: 60, nature: 60 }, legacy: 'gate_opened' }, ai: 1, auto: true },
      { label: 'Guard the road and tax it', eff: { gold: 120, legacy: 'gate_toll' }, ai: 1 },
      { label: 'Keep the door shut', eff: { unity: 100, legacy: 'gate_closed' }, ai: 1 },
    ],
  },
  story_gate_lie: {
    title: 'The gate that guards nothing', glyph: '🗝', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'Behind the door is bare rock. The oath that made your people one was built on a story. Only the court of {prov} knows. What will {ruler} do with that?',
    options: [
      { label: 'Keep the secret', eff: { unity: 120, legacy: 'gate_kept' }, ai: 2, auto: true },
      { label: 'Tell the people the truth', eff: { risk: { p: 0.7, good: { research: { society: 80 }, legacy: 'gate_told' }, bad: { unity: -80, legitimacy: -5, legacy: 'gate_told' } } }, ai: 1 },
      { label: 'Cut the gate up for stone', eff: { stone: 300, legacy: 'gate_quarried' }, ai: 1 },
    ],
  },
  story_empty_plague: {
    title: 'The sickness below', glyph: '☠', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The builders of {prov} died of a sickness they sealed below them. It sleeps in the dust of the undercity still. {ruler} must decide what to do with the deep.',
    options: [
      { label: 'Wall it up for ever', eff: { stone: -60, unity: 60, legacy: 'empty_sealed' }, ai: 2, auto: true },
      { label: 'Let the physicians study it', eff: { risk: { p: 0.7, good: { research: { nature: 100 }, legacy: 'empty_physicians' }, bad: { pop: -0.03, research: { nature: 60 }, legacy: 'empty_physicians' } } }, ai: 1 },
      { label: 'Burn the deep clean', eff: { timber: -80, unity: 100, legacy: 'empty_burned' }, ai: 1 },
    ],
  },
  story_empty_exodus: {
    title: 'The builders\' road', glyph: '🌠', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The builders of {prov} left together, following a sign in the sky. Their road runs beyond your maps. {ruler} must decide whether to follow, keep, or study.',
    options: [
      { label: 'Follow their road', eff: { gold: 60, legacy: 'empty_follow' }, ai: 1, auto: true },
      { label: 'The city is ours now', eff: { legitimacy: 8, legacy: 'empty_heirs' }, ai: 1 },
      { label: 'Study the sign they followed', eff: { research: { supernatural: 80 }, legacy: 'empty_signs' }, ai: 1 },
    ],
  },
  story_empty_sleepers: {
    title: 'The sleepers below', glyph: '💤', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The builders never left {prov}. They sleep below, and one day they will wake in a city full of strangers. {ruler} must decide whether that day comes now.',
    options: [
      { label: 'Wake them and share the city', eff: { risk: { p: 0.65, good: { research: { engineering: 100, society: 60 }, legacy: 'empty_wake' }, bad: { unity: -60, troops: -200, legacy: 'empty_wake' } } }, ai: 1 },
      { label: 'Guard their sleep', eff: { troops: 200, legacy: 'empty_guard' }, ai: 2, auto: true },
      { label: 'Seal them in for ever', eff: { unity: 100, legacy: 'empty_seal' }, ai: 1 },
    ],
  },
  story_giants_beast: {
    title: 'The giant\'s kin', glyph: '🦴', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The giant was a beast, and it was not the last of its kind. Its kin walk the far hills of {realm}. {ruler} must decide what to make of them.',
    options: [
      { label: 'Hunt them', eff: { troops: 200, equipment: 30, legacy: 'giant_hunters' }, ai: 1, auto: true },
      { label: 'Make peace with them', eff: { unity: 80, legacy: 'giant_tamers' }, ai: 1 },
      { label: 'Work the bones', eff: { stone: 150, iron: 40, legacy: 'giant_bonecraft' }, ai: 1 },
    ],
  },
  story_giants_god: {
    title: 'The dead god', glyph: '☀', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The giant over the roofs of {prov} was a god, slain before your people came. It is dead, but not entirely gone. {ruler} must decide how to live with it.',
    options: [
      { label: 'Worship the fallen god', eff: { legitimacy: 8, unity: 60, legacy: 'giant_faith' }, ai: 2, auto: true },
      { label: 'Claim its power', eff: { risk: { p: 0.6, good: { research: { supernatural: 120 }, mana: 40, legacy: 'giant_heirs' }, bad: { pop: -0.03, legitimacy: -5, legacy: 'giant_heirs' } } }, ai: 1 },
      { label: 'Lay it to rest', eff: { gold: -60, unity: 120, legacy: 'giant_rest' }, ai: 1 },
    ],
  },
  story_giants_engine: {
    title: 'The made giant', glyph: '⚙', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The giant was built as a weapon, and it fell over what is now {prov}. Its metal still runs through the bones. {ruler} must decide what to make of it.',
    options: [
      { label: 'Learn how it was made', eff: { research: { engineering: 100 }, legacy: 'giant_engineers' }, ai: 2, auto: true },
      { label: 'Strip it for metal', eff: { iron: 120, equipment: 40, legacy: 'giant_salvage' }, ai: 1 },
      { label: 'Keep it as a warning', eff: { legitimacy: 5, unity: 60, legacy: 'giant_warning' }, ai: 1 },
    ],
  },
  story_machine_weapon: {
    title: 'The machine is a weapon', glyph: '💥', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The machine in the hall of {prov} turns, and it is a weapon built to end a war. Envoys already ask {ruler} what it is for.',
    options: [
      { label: 'Keep it ready', eff: { troops: 200, equipment: 40, legacy: 'machine_wielded' }, ai: 1, auto: true },
      { label: 'Take it apart for its lessons', eff: { research: { engineering: 120 }, legacy: 'machine_studied' }, ai: 1 },
      { label: 'Destroy it before the world', eff: { legitimacy: 8, legacy: 'machine_broken' }, ai: 1 },
    ],
  },
  story_machine_plenty: {
    title: 'The engine of plenty', glyph: '🌾', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The machine in the hall of {prov} hums and fills the granaries: it is an engine of plenty. {ruler} must decide who it feeds.',
    options: [
      { label: 'Let it feed the capital', eff: { food: 1, legacy: 'machine_harvest' }, ai: 2, auto: true },
      { label: 'Copy it for every town', eff: { research: { engineering: 80 }, legacy: 'machine_copied' }, ai: 1 },
      { label: 'Share its secret with the world', eff: { unity: 60, legacy: 'machine_shared' }, ai: 1 },
    ],
  },
  story_machine_beacon: {
    title: 'The beacon', glyph: '📡', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The machine in the hall of {prov} is a beacon: lit, it will call whoever built it. {ruler} must decide whether to call, listen, or stay silent.',
    options: [
      { label: 'Light the beacon', eff: { risk: { p: 0.6, good: { research: { supernatural: 100, engineering: 60 }, legacy: 'machine_called' }, bad: { pop: -0.03, research: { supernatural: 60 }, legacy: 'machine_called' } } }, ai: 1 },
      { label: 'Turn it to listen', eff: { research: { society: 60 }, legacy: 'machine_listening' }, ai: 2, auto: true },
      { label: 'Never light it', eff: { unity: 100, legacy: 'machine_silent' }, ai: 1 },
    ],
  },
  story_first_kingdom: {
    title: 'What the kingdom stands for', glyph: '👑', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The kingdom has grown from one town into a realm that others know. At the great hall in {prov}, {ruler} must say what {realm} will be remembered for.',
    options: [
      { label: 'A kingdom of law', eff: { legitimacy: 5, authority: 60, legacy: 'law' }, ai: 1, auto: true },
      { label: 'A kingdom of arms', eff: { troops: 300, equipment: 30, legacy: 'arms' }, ai: 1 },
      { label: 'A kingdom of learning', eff: { research: { society: 40, nature: 40 }, legacy: 'learning' }, ai: 1 },
    ],
  },
  story_ancients: {
    title: 'The inheritance', glyph: '⚙', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'Below the ancient works, your company found the heart of the machine: a vault of metal and light, still waiting. The scholars of {prov} beg {ruler} to choose before rumour does it for them.',
    options: [
      { label: 'Reclaim their knowledge', eff: { tech: 'mechanical_principles', research: { engineering: 60 }, legacy: 'reclaimed' }, ai: 2, auto: true },
      { label: 'Seal away their secrets', eff: { legitimacy: 8, unity: 80, legacy: 'sealed' }, ai: 1 },
      { label: 'Awaken what lies beneath', eff: { risk: { p: 0.6, good: { research: { supernatural: 120, engineering: 60 }, mana: 30, legacy: 'awakened' }, bad: { pop: -0.04, research: { supernatural: 80 }, legacy: 'awakened' } } }, ai: 1 },
    ],
  },
  story_exiled: {
    title: 'The truth of the fall', glyph: '🕯', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'From the ruins of the homeland your company brought back the truth: the old kingdom fell to its own pride and to the greed of its neighbours. In {prov} the exiles gather to hear what {ruler} will make of it.',
    options: [
      { label: 'Restore what was lost', eff: { legitimacy: 8, authority: 80, legacy: 'restoration' }, ai: 1, auto: true },
      { label: 'Swear vengeance', eff: { troops: 400, equipment: 40, legacy: 'vengeance' }, ai: 1 },
      { label: 'Become a new people', eff: { unity: 150, legacy: 'new_identity' }, ai: 1 },
    ],
  },
  story_one_banner: {
    title: 'Crown or council', glyph: '⚑', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The clans have held together through the hard first years. Their chiefs meet in {prov} to settle, once and for all, how {realm} will be ruled.',
    options: [
      { label: 'One crown over all', eff: { legitimacy: 10, authority: 100, legacy: 'crown' }, ai: 1, auto: true },
      { label: 'A confederation of clans', eff: { unity: 150, legacy: 'confederation' }, ai: 1 },
      { label: 'A warband under one banner', eff: { troops: 400, equipment: 40, legacy: 'warband' }, ai: 1 },
    ],
  },
  story_cursed_line: {
    title: 'Curse or gift', glyph: '🩸', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The barrows hold the answer: long ago, your ancestors made a bargain with the dead, and the bargain is in their blood. The priests of {prov} say it can be broken. Others say it can be used.',
    options: [
      { label: 'Purify the bloodline', eff: { gold: -60, unity: 60, legacy: 'purified' }, ai: 2, auto: true },
      { label: 'Adapt and live with it', eff: { research: { nature: 60 }, legacy: 'adapted' }, ai: 1 },
      { label: 'Embrace the forbidden power', eff: { tech: 'death_lore', essence: 30, legacy: 'forbidden' }, ai: 1 },
    ],
  },
  story_sacred_grove: {
    title: 'Root and axe', glyph: '🌳', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The grove has spoken through its priests: it will share its land, or it will defend it. The woodcutters of {prov} wait with their axes for the crown\'s word.',
    options: [
      { label: 'Live in communion with the grove', eff: { tech: 'grove_rites', legacy: 'communion' }, ai: 2, auto: true },
      { label: 'Harvest its land', eff: { timber: 300, legacy: 'harvest' }, ai: 1 },
      { label: 'Become its wardens', eff: { troops: 200, unity: 60, legacy: 'wardens' }, ai: 1 },
    ],
  },
  story_great_voyage: {
    title: 'Who else survived', glyph: '⚓', scope: 'capital', chain: true, story: true, wait: 180,
    text: 'The tracks from the far shore led to the graves of the sister ship\'s crew, and to a chart that shows the way home across the ocean. In {prov}, the captains await {ruler}\'s course.',
    options: [
      { label: 'Rule the seas', eff: { timber: 200, gold: 80, legacy: 'thalassocracy' }, ai: 1, auto: true },
      { label: 'Seek the homeland', eff: { research: { nature: 60, society: 60 }, legacy: 'homeward' }, ai: 1 },
      { label: 'Become one people here', eff: { unity: 150, legacy: 'one_people' }, ai: 1 },
    ],
  },
  // ASP-3: the world learns of a doom weapon
  doom_demand: {
    title: 'The courts demand an answer', glyph: '⚠', scope: 'settled', chain: true, raised: true, wait: 90, // raised by legend.js, not by a choice
    text: 'Envoys from every court have come to {ruler}. They know what is being built in {prov}, and they demand that it stop. They will not ask twice.',
    options: [
      { label: 'Stand down: dismantle the works', eff: { doom: 'halt' }, ai: 1 },
      { label: 'Admit their inspectors for a year', eff: { doom: 'inspect' }, ai: 1, need: (s, c) => projectOf(s, c.id)?.inspected ? 'The inspectors have already come once' : null },
      { label: 'Refuse: the work goes on', eff: { doom: 'refuse' }, ai: 1, auto: true },
    ],
  },
};

function owned(s, c, p) { return p && p.owner === c.id && p.settlement ? null : 'Only in a settled province of yours'; }
// DRD-01: the safer ways through dread need the right person at home (masters of their lines count).
const hasAtHome = (s, c, ks) => s.characters.some(x => x.civ === c.id && atHome(x) && isAny(x, ks));
function keeper(s, c) { return hasAtHome(s, c, KEEPERS_OF_THE_DEAD) ? null : 'Needs a keeper of the dead at home: a priest, cleric, paladin, inquisitor, archmage or soulbinder'; }
function inquisitor(s, c) { return hasAtHome(s, c, ['inquisitor']) ? null : 'Needs an inquisitor at home'; }

export const ANOMALY_KINDS = Object.keys(DECISIONS).filter(k => DECISIONS[k].anomaly && !DECISIONS[k].biomes && !DECISIONS[k].dread);
export const DREAD_ANOMALIES = Object.keys(DECISIONS).filter(k => DECISIONS[k].dread); // DRD-01: stirred by the ages
export const LAND_ANOMALIES = Object.keys(DECISIONS).filter(k => DECISIONS[k].biomes); // LOR-01
export const CHAINS = [...new Set(Object.values(DECISIONS).map(d => d.chainId).filter(Boolean))];

// ---- placement: per province, from its own stream ----
export function placeAnomalies(state) {
  const rng = makeLocalRng(hashString('anomalies:' + state.seed));
  for (const p of state.provinces) {
    const roll = rng();
    const n = roll < 0.3 ? 0 : roll < 0.7 ? 1 : roll < 0.92 ? 2 : 3;
    const pool = ANOMALY_KINDS.filter(k => !DECISIONS[k].terrain || DECISIONS[k].terrain.includes(p.terrain));
    const list = [];
    for (let i = 0; i < n && pool.length; i++) list.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    p.anomalies = list;
  }
}

// LOR-01: once the land is known, some places hide what only their kind of land can (own stream,
// so every other mystery stays where it was; never more than the usual three in one province)
export function placeLandAnomalies(state) {
  const rng = makeLocalRng(hashString('land-anomalies:' + state.seed));
  for (const p of state.provinces) {
    const b = p.land?.biome, kinds = b ? LAND_ANOMALIES.filter(k => DECISIONS[k].biomes.includes(b)) : [];
    const roll = rng(), pick = rng();
    if (!kinds.length || roll >= 0.6 || (p.anomalies ||= []).length >= DECIDE.anomalyMax) continue;
    p.anomalies.push(kinds[Math.floor(pick * kinds.length)]);
  }
}

export function anomaliesLeft(civ, p) {
  return Math.max(0, (p.anomalies || []).length - ((civ.anomFound || {})[p.id] || 0));
}
export function fullyExplored(civ, p) {
  return civ.knowledge[p.id] === 2 && anomaliesLeft(civ, p) === 0;
}

// A survey reveals one anomaly of the province; returns the kind found, or null.
export function surveyAnomaly(state, civ, p) {
  if (state.rules && state.rules.noEvents) return null;
  const found = ((civ.anomFound ||= {})[p.id] || 0);
  const kind = (p.anomalies || [])[found];
  if (!kind) return null;
  civ.anomFound[p.id] = found + 1;
  raise(state, civ, kind, p.id);
  return kind;
}

// ---- modifiers ----
export function modSum(civ, key, pid = null) {
  let s = bonus(civ, key); // standing effects of techniques and traditions
  for (const m of civ.mods || []) if (m.key === key && (m.prov == null || m.prov === pid)) s += m.amt;
  return s;
}
export function expireMods(state, civ) {
  if (civ.mods) civ.mods = civ.mods.filter(m => m.until > state.day);
}

// ---- raising and answering ----
function raise(state, civ, ev, prov) {
  if (civ.ai || civ.id !== state.playerCiv) { resolve(state, civ, { ev, prov }, aiChoice(state, civ, ev, prov)); return; }
  civ.pending ||= [];
  civ.eventSeq = (civ.eventSeq || 0) + 1;
  civ.pending.push({ id: civ.eventSeq, ev, prov, day: state.day, due: state.day + (DECISIONS[ev].wait || DECIDE.waitDays) });
  while (civ.pending.length > DECIDE.maxPending) {
    const old = civ.pending[0];
    resolve(state, civ, old, autoChoice(state, civ, old));
  }
}

export function whyNotOption(state, civ, pe, idx) {
  const d = DECISIONS[pe.ev], o = d && d.options[idx];
  if (!o) return 'No such choice';
  const p = pe.prov != null ? state.provinces[pe.prov] : null;
  if (o.need) { const w = o.need(state, civ, p); if (w) return w; }
  const e = o.eff;
  for (const k of ['gold', 'timber', 'stone', 'iron', 'civgoods', 'equipment', 'horses', 'mana', 'essence']) if ((e[k] || 0) < 0 && civ.stock[k] < -e[k]) return `Needs ${-e[k]} ${k}`;
  if ((e.food || 0) < 0 && civ.stock.food < foodAmt(civ, -e.food)) return 'Not enough food in store';
  if ((e.unity || 0) < 0 && civ.unity < -e.unity) return `Needs ${-e.unity} unity`;
  if ((e.authority || 0) < 0 && civ.authority < -e.authority) return `Needs ${-e.authority} authority`;
  if ((e.troops || 0) < 0 && civ.troops < -e.troops) return `Needs ${-e.troops} troops at home`;
  return null;
}

function autoChoice(state, civ, pe) {
  const opts = DECISIONS[pe.ev].options;
  const a = opts.findIndex((o, i) => o.auto && !whyNotOption(state, civ, pe, i));
  if (a >= 0) return a;
  for (let i = opts.length - 1; i >= 0; i--) if (!whyNotOption(state, civ, pe, i)) return i;
  return -1;
}
// MPA-01: effects other modules own, registered by them (arcana.js), so decisions need not import them
export const EFFECT_HOOKS = {};
function aiChoice(state, civ, ev, prov) {
  const pe = { ev, prov }, opts = DECISIONS[ev].options, stream = DECISIONS[ev].stream || 'decisions';
  const ok = opts.map((o, i) => whyNotOption(state, civ, pe, i) ? 0 : ((typeof o.ai === 'function' ? o.ai(state, civ) : o.ai) || 1)); // LIS-01: a weight may read the court's mind
  const tot = ok.reduce((a, b) => a + b, 0);
  if (!tot) return -1;
  let r = rand(state, stream) * tot;
  for (let i = 0; i < ok.length; i++) { r -= ok[i]; if (r < 0 && ok[i]) return i; }
  return ok.findIndex(x => x > 0);
}

export function chooseEvent(state, civ, id, idx) {
  const i = (civ.pending || []).findIndex(e => e.id === id);
  if (i < 0) return 'No such event';
  const why = whyNotOption(state, civ, civ.pending[i], idx);
  if (why) return why;
  const [pe] = civ.pending.splice(i, 1);
  resolve(state, civ, pe, idx);
  return null;
}

function foodAmt(civ, months) { return Math.round((civ.lastMonth?.foodNeed || 20000) * months); }

function resolve(state, civ, pe, idx) {
  const i = civ.pending ? civ.pending.findIndex(e => e === pe) : -1;
  if (i >= 0) civ.pending.splice(i, 1);
  (civ.evDone ||= {})[pe.ev] = state.day;
  if (idx < 0) return;
  const d = DECISIONS[pe.ev], o = d.options[idx];
  const p = pe.prov != null ? state.provinces[pe.prov] : null;
  let eff = o.eff;
  if (eff.risk) eff = rand(state, 'decisions') < gambleOdds(civ, eff.risk.p) ? eff.risk.good : eff.risk.bad;
  const note = apply(state, civ, eff, p, d);
  civ.decided = (civ.decided || 0) + 1;
  log(state, civ.id, `${d.title}${p ? ` (${p.name})` : ''}: ${o.label.toLowerCase()}${note ? '. ' + note : ''}.`);
}

const THREAT_STRENGTH = { wolves: 250, haunting: 300, beasts: 300, coven: 350, deathless: 450 };
function apply(state, civ, e, p, d) {
  const notes = [];
  for (const k of ['gold', 'timber', 'stone', 'iron', 'civgoods', 'equipment', 'horses', 'mana', 'essence']) {
    if (!e[k]) continue;
    post(civ, k, e[k] < 0 ? -Math.min(-e[k], civ.stock[k]) : e[k], 'events');
  }
  if (e.food) post(civ, 'food', e.food < 0 ? -Math.min(foodAmt(civ, -e.food), civ.stock.food) : foodAmt(civ, e.food), 'events');
  for (const k of ['unity', 'authority']) if (e[k]) post(civ, k, e[k] < 0 ? -Math.min(-e[k], civ[k]) : Math.max(0, Math.min(e[k], CAPS[k] - civ[k])), 'events');
  if (e.legitimacy) civ.legitimacy = Math.max(0, Math.min(100, civ.legitimacy + e.legitimacy));
  if (e.research) for (const [f, v] of Object.entries(e.research)) {
    if (!FIELDS.includes(f)) continue;
    const r = civ.research[f];
    if (r.active) r.progress = Math.round((r.progress + v) * 100) / 100; else r.bank = (r.bank || 0) + v;
  }
  for (const m of [e.mod, e.mod2]) if (m) {
    const target = m.realm || !p || p.owner !== civ.id || !p.settlement ? null : p.id;
    if (!m.realm && target == null) continue; // a local effect on land that is not yours
    (civ.mods ||= []).push({ key: m.key, amt: m.amt, until: state.day + m.months * 30, prov: m.realm ? null : target, src: d.title });
  }
  const home = p && p.owner === civ.id && p.settlement ? p : state.provinces[civ.capital];
  if (e.pop && home && home.pop) {
    const n = Math.round(home.pop.civilians * Math.abs(e.pop) * (e.sick && e.pop < 0 ? sickShare(civ) : 1)); // a hardy people loses fewer to sickness
    if (e.pop < 0) { home.pop.civilians -= n; civ.stats.deaths += n; notes.push(`${n.toLocaleString('en')} died`); }
    else { home.pop.civilians += n; civ.stats.popIn = (civ.stats.popIn || 0) + n; }
  }
  if (e.popAdd && home && home.pop) {
    home.pop.civilians += e.popAdd; civ.stats.popIn = (civ.stats.popIn || 0) + e.popAdd;
    notes.push(`${e.popAdd} new people settle in ${home.name}`);
  }
  if (e.troops) {
    if (e.troops < 0) { const n = Math.min(civ.troops, -e.troops); civ.troops -= n; civ.stats.deaths += n; notes.push(`${n} soldiers lost`); }
    else { civ.troops += e.troops; civ.stats.popIn = (civ.stats.popIn || 0) + e.troops; }
  }
  if (e.deposit && p) {
    if (e.deposit === 'iron') p.deposits.iron = Math.min(4, (p.deposits.iron || 0) + 1);
    else p.deposits.stone = true;
    notes.push(`${e.deposit} found in ${p.name}`);
  }
  if (e.reveal && p) {
    let n = 0;
    for (const q of p.neighbors) for (const r of [q, ...state.provinces[q].neighbors]) if (civ.knowledge[r] === 0) { civ.knowledge[r] = 1; n++; }
    notes.push(n ? `${n} unknown lands come into view` : 'nothing new beyond');
  }
  if (e.threat && p) {
    // the place itself if it is open wild land, else the nearest open land beside it
    const q = [p, ...p.neighbors.map(n => state.provinces[n])].find(x => !x.threat && !x.settlement);
    if (q) {
      const base = THREAT_STRENGTH[e.threat] || 250;
      q.threat = { kind: e.threat, strength: d.dread || d.chainId?.startsWith('dread') ? Math.round(base * (EPOCH.threatCap[state.age || 1] || 1)) : base };
      notes.push(e.threat === 'wolves' ? `the pack keeps ${q.name}` : `${THREATS[e.threat].label.toLowerCase()} now haunt ${q.name}`);
    }
  }
  if (e.blight && p && (p.owner == null || p.owner === civ.id)) {
    const until = state.day + e.blight * 365;
    p.blight = { until: Math.max(until, p.blight?.until || 0), label: d.title };
    notes.push(`${p.name} turns deathly for ${e.blight} years`);
  }
  if (e.tech && TECHS[e.tech] && !civ.known[e.tech]) {
    civ.known[e.tech] = state.day || 1; loreFromKnown(civ, e.tech, d.title); // MSC-01
    for (const f of FIELDS) { const r = civ.research[f]; r.offers = r.offers.filter(x => x !== e.tech); if (r.active === e.tech) { r.bank = (r.bank || 0) + r.progress; r.active = null; r.progress = 0; r.cost = null; } }
    civ.discoveries = (civ.discoveries || []).filter(x => x.tech !== e.tech);
    notes.push(`${civ.short} learns ${TECHS[e.tech].label}`);
  }
  if (e.classOpen && !(civ.classesOpen ||= []).includes(e.classOpen)) {
    civ.classesOpen.push(e.classOpen);
    notes.push(`${e.classOpen.replace(/_/g, ' ')}s may now join the hall`);
  }
  if (e.doom) { const w = answerDemand(state, civ, e.doom); if (!w) notes.push({ halt: 'the works are taken down', inspect: 'the inspectors arrive', refuse: 'the courts answer with sanctions' }[e.doom]); } // ASP-3
  if (e.legacy && ORIGIN_LEGACIES[e.legacy]) { endStory(civ, e.legacy); notes.push(`the realm's legacy: ${ORIGIN_LEGACIES[e.legacy].label}`); }
  for (const [k, h] of Object.entries(EFFECT_HOOKS)) if (e[k] != null) { const n = h.apply(state, civ, e[k], p, d); if (n) notes.push(n); } // MPA-01
  if (e.next && DECISIONS[e.next.ev]) {
    (civ.chainQ ||= []).push({ ev: e.next.ev, prov: p ? p.id : null, due: state.day + e.next.days });
  }
  return notes.join('; ');
}

// A chain is running while one of its steps waits in the queue or among the pending events.
export function chainActive(civ, id) {
  return (civ.chainQ || []).some(q => DECISIONS[q.ev].chainId === id) || (civ.pending || []).some(e => DECISIONS[e.ev].chainId === id && DECISIONS[e.ev].chain);
}

// ---- monthly: society events, and pending events that have waited too long ----
export function monthlyDecisions(state, month) {
  const quiet = state.rules && state.rules.noEvents; // no random events; stories already begun go on
  for (const civ of state.civs) {
    for (const pe of [...(civ.pending || [])]) if (pe.due <= state.day) resolve(state, civ, pe, autoChoice(state, civ, pe));
    if (civ.chainQ && civ.chainQ.length) {
      const due = civ.chainQ.filter(q => q.due <= state.day);
      civ.chainQ = civ.chainQ.filter(q => q.due > state.day);
      for (const q of due) {
        const d = DECISIONS[q.ev], pq = q.prov != null ? state.provinces[q.prov] : null;
        const prov = d.scope === 'capital' ? civ.capital : pq && pq.owner === civ.id && (pq.settlement || d.scope !== 'settled') ? q.prov : (d.scope ? civ.capital : q.prov);
        raise(state, civ, q.ev, prov);
      }
    }
    if (quiet) continue;
    const provs = settledProvinces(state, civ);
    if (!provs.length) continue;
    if (rand(state, 'decisions') >= DECIDE.monthlyChance) continue;
    const cands = [];
    for (const [id, d] of Object.entries(DECISIONS)) {
      if (d.anomaly || d.chain) continue;
      if (d.chainId && chainActive(civ, d.chainId)) continue;
      if ((civ.evDone || {})[id] != null && state.day - civ.evDone[id] < DECIDE.cooldown) continue;
      if ((civ.pending || []).some(e => e.ev === id)) continue;
      const p = d.scope === 'capital' ? state.provinces[civ.capital] : d.scope === 'settled' ? provs[Math.floor(rand(state, 'decisions') * provs.length)] : null;
      if (d.scope === 'capital' && !(p && p.owner === civ.id && p.settlement)) continue;
      const w = d.weight(state, civ, p || provs[0], month);
      if (w > 0) cands.push([id, p, w]);
    }
    const tot = cands.reduce((a, c) => a + c[2], 0);
    if (!tot) continue;
    let r = rand(state, 'decisions') * tot;
    const [id, p] = cands.find(c => (r -= c[2]) < 0) || cands[cands.length - 1];
    raise(state, civ, id, p ? p.id : null);
  }
}

// For the interface: the text with names filled in.
export function eventText(state, civ, pe) {
  const d = DECISIONS[pe.ev], p = pe.prov != null ? state.provinces[pe.prov] : null;
  return d.text.replace(/\{prov\}/g, p ? p.name : civ.short).replace(/\{realm\}/g, civ.short).replace(/\{ruler\}/g, civ.ruler || 'the crown');
}
export function effectText(eff, civ) {
  if (eff.risk) return `${Math.round(eff.risk.p * 100)}%: ${effectText(eff.risk.good, civ)} · otherwise: ${effectText(eff.risk.bad, civ)}`;
  const t = [], sg = (v) => (v > 0 ? '+' : '') + v;
  for (const k of ['gold', 'timber', 'stone', 'iron', 'civgoods', 'equipment', 'horses', 'mana', 'essence']) if (eff[k]) t.push(`${sg(eff[k])} ${{ civgoods: 'goods', mana: 'mana crystals', essence: 'soul essence' }[k] || k}`);
  if (eff.food) t.push(`${sg(Math.round((civ.lastMonth?.foodNeed || 20000) * eff.food))} food`);
  for (const k of ['unity', 'authority', 'legitimacy']) if (eff[k]) t.push(`${sg(eff[k])} ${k}`);
  if (eff.research) for (const [f, v] of Object.entries(eff.research)) t.push(`+${v} ${f} research`);
  for (const m of [eff.mod, eff.mod2]) if (m) {
    const what = { happiness: 'happiness', tax: '% taxes', research: 'research a month', growth: '% growth' }[m.key];
    t.push(`${sg(m.amt)}${m.key === 'tax' || m.key === 'growth' ? '' : ' '}${what} ${m.realm ? 'across the realm' : 'here'} for ${m.months} months`);
  }
  if (eff.pop) t.push(eff.pop < 0 ? `${Math.round(-eff.pop * (eff.sick ? sickShare(civ) : 1) * 1000) / 10}% of the people die` : `+${eff.pop * 100}% people`);
  if (eff.popAdd) t.push(`+${eff.popAdd} people`);
  if (eff.troops) t.push(`${sg(eff.troops)} troops`);
  if (eff.deposit) t.push(`a new ${eff.deposit} deposit`);
  if (eff.reveal) t.push('reveals the land beyond');
  if (eff.threat) t.push(eff.threat === 'wolves' ? 'a beast pack makes its lair here' : `${(THREATS[eff.threat]?.label || eff.threat).toLowerCase()} take hold nearby`);
  if (eff.blight) t.push(`the land here turns deathly for ${eff.blight} years`);
  if (eff.tech) t.push(`learn ${TECHS[eff.tech] ? TECHS[eff.tech].label : eff.tech}`);
  if (eff.classOpen) t.push(`${eff.classOpen.replace(/_/g, ' ')}s may join the hall`);
  if (eff.doom) t.push({ halt: 'the doom weapon is given up (half its stone and timber back); the courts think better of you for years', inspect: 'a year without progress; the courts\' anger halves meanwhile', refuse: 'the work goes on; the angry courts cut their trade and may make war on the site' }[eff.doom]);
  if (eff.legacy && ORIGIN_LEGACIES[eff.legacy]) t.push(`legacy: ${ORIGIN_LEGACIES[eff.legacy].label} (${ORIGIN_LEGACIES[eff.legacy].desc})`);
  for (const [k, h] of Object.entries(EFFECT_HOOKS)) if (eff[k] != null) t.push(h.text(eff[k], civ)); // MPA-01
  if (eff.next) t.push('the story goes on');
  return t.length ? t.join(', ') : 'no effect';
}
