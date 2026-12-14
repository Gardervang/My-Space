// CLS-01 · Class evolution: professions grow with the civilisation that trains them.
//
// Four tiers. I Foundational callings are what any people can raise from its own folk (a people
// starts with two of warrior, scout and thief, plus the storyteller; the rest open with early
// knowledge). II Advanced, III Master and IV Exceptional professions are never handed out:
//   1. the civilisation must know them (research or discovery: `needs`, any one of the listed);
//   2. the person must qualify (level, attributes, and rank in the profession they come from);
//   3. there must be somewhere to learn: a building of the right kind in the realm, or a living
//      teacher of that profession at home (a retired mentor counts), and gold and months.
// Researching a profession opens it; it never transforms anyone. Until a realm can train its own,
// trained professionals arrive only from realms it holds a treaty with (knowledge diffusion).
//
// The trees branch: several professions lead to some (Paladin from Warrior or Monk) and nobody
// has to advance at all. Level (experience) and rank (skill in one profession, 0–20) are
// separate: advancing keeps level, experience, talents, history and the old ranks; the new
// profession starts at rank 3 and grows with each level gained in it. A profession's ranks count
// for every check of its line (a Scout's rank counts where a Ranger's is asked), so an old Scholar
// can out-read a young Mage; what an advanced profession adds is capabilities, not better numbers.

import { TECHS, BUILDINGS } from './data.js';

// training: months, gold, and where it can happen (building types; a teacher of the profession at home also serves)
const T2 = (at, months = 12, gold = 120) => ({ months, gold, at });
const T3 = (at, months = 18, gold = 300) => ({ months, gold, at });
const T4 = (at, months = 24, gold = 500) => ({ months, gold, at });

// id: label, tier, attrs (the two that matter, the first most), from, needs (techs: any one; with needsAll,
// the default for the exceptional, every one),
// lvl, req (attribute minimums), rank (minimum rank in the profession advanced from), train,
// caps (capabilities it grants), gifts (what it can do, in words), desc, icon, keeper (lays the dead to rest)
const DEF = {
  // ---------------------------------------------------------------- I · Foundational
  warrior:     { label: 'Warrior', tier: 1, attrs: ['str', 'sta'], needs: ['refined_metallurgy'], caps: ['combat', 'endurance'], icon: '⚔', gifts: ['Fights guardians and outlaws', 'Forces doors and obstacles'], desc: 'Arms and armour: personal defence, forcing obstacles, fighting guardians.' },
  scout:       { label: 'Scout', tier: 1, attrs: ['wis', 'dex'], needs: ['surveying_tools'], caps: ['survival', 'perception'], icon: '🧭', gifts: ['Finds paths and reads weather', 'Notices traps and watchers'], desc: 'Eyes of the people: paths, weather, tracks and the first warning of danger.' },
  thief:       { label: 'Thief', tier: 1, attrs: ['dex', 'int'], needs: ['frontier_law'], caps: ['infiltration', 'perception'], icon: '🗝', gifts: ['Opens locks, moves unseen', 'Notices what is hidden'], desc: 'Quick hands and quiet feet: locks, pockets, rooftops and the back door.' },
  scholar:     { label: 'Scholar', tier: 1, attrs: ['int', 'wis'], needs: ['public_archives'], caps: ['investigation'], icon: '📜', gifts: ['Reads inscriptions and records', 'Keeps and copies the realm\'s learning'], desc: 'Reader of what others wrote: records, inscriptions and the questions nobody else asks. Many stay scholars all their lives.' },
  monk:        { label: 'Monk', tier: 1, attrs: ['dex', 'wis'], needs: ['poor_relief'], caps: ['combat', 'endurance', 'spiritual', 'infiltration', 'perception'], icon: '☯', gifts: ['Unarmed discipline', 'Calm under any strain', 'Simple rites'], desc: 'Discipline of body and mind: unarmed, swift and silent, calm under any strain.' },
  herbalist:   { label: 'Herbalist', tier: 1, attrs: ['wis', 'sta'], needs: ['folk_remedies'], caps: ['medicine', 'survival'], icon: '🌿', gifts: ['Treats wounds in the field', 'Knows what grows and what it does'], desc: 'Roots, leaves and old wives\' wisdom: poultices, fevers and the plants of the wild.' },
  craftsman:   { label: 'Craftsman', tier: 1, attrs: ['int', 'str'], needs: ['masonry'], caps: ['engineering'], icon: '🔨', gifts: ['Mends, builds and takes apart', 'Understands hoists, locks and sluices'], desc: 'Hands that build: timber, stone and metal, and the sense of how a thing is put together.' },
  storyteller: { label: 'Storyteller', tier: 1, attrs: ['cha', 'wis'], needs: [], caps: ['diplomacy'], icon: '🗣', gifts: ['Talks a way past', 'Remembers the old tales'], desc: 'Keeper of the people\'s memory: tales, genealogies, songs, and a ready tongue with strangers.' },

  // ---------------------------------------------------------------- II · Advanced
  knight:      { label: 'Knight', tier: 2, attrs: ['str', 'cha'], from: ['warrior'], needs: ['drill_regulations'], req: { str: 14, cha: 11 }, train: T2(['barracks', 'stud']), caps: ['combat', 'endurance', 'diplomacy'], icon: '🛡', gifts: ['Mounted charge', 'Leads soldiers by example', 'Courtly bearing'], desc: 'A sworn warrior of horse and oath: leads from the saddle and speaks for the crown.' },
  berserker:   { label: 'Berserker', tier: 2, attrs: ['str', 'sta'], from: ['warrior'], needs: ['grove_rites', 'elemental_binding'], req: { str: 15, sta: 13 }, train: T2(['barracks', 'grove']), caps: ['combat', 'endurance'], icon: '🪓', gifts: ['Battle-fury that shrugs off wounds', 'Breaks a line alone'], desc: 'The old wild rites turned to war: a fury that does not feel its wounds until the fight is done.' },
  paladin:     { label: 'Paladin', tier: 2, attrs: ['str', 'cha'], from: ['warrior', 'monk'], needs: ['sacred_orders', 'consecration'], req: { str: 13, cha: 13, wis: 11 }, train: T2(['temple', 'barracks'], 15, 160), keeper: true, caps: ['combat', 'endurance', 'spiritual', 'diplomacy'], icon: '✠', gifts: ['Holy warrior: leads from the front', 'Shields the party', 'Will not touch necromancy'], desc: 'Holy warrior: leads from the front, shields the party, will not touch necromancy.' },
  ranger:      { label: 'Ranger', tier: 2, attrs: ['wis', 'dex'], from: ['scout'], needs: ['cartography'], req: { wis: 13, dex: 12 }, train: T2(['watchtower']), caps: ['natural', 'infiltration', 'survival', 'perception', 'seafaring'], icon: '🏹', gifts: ['Tracks anything', 'Moves unseen in the wild', 'Pilots by the stars'], desc: 'Survival, routes, tracking and reading the land.' },
  beastmaster: { label: 'Beastmaster', tier: 2, attrs: ['wis', 'cha'], from: ['scout', 'herbalist'], needs: ['selective_breeding', 'beast_lore'], req: { wis: 14, cha: 11 }, train: T2(['stud', 'grove']), caps: ['natural', 'survival', 'combat'], icon: '🐺', gifts: ['Calms and commands beasts', 'Fights beside an animal companion'], desc: 'Friend of hound, hawk and horse: beasts heed them, and fight beside them.' },
  pathfinder:  { label: 'Pathfinder', tier: 2, attrs: ['dex', 'sta'], from: ['scout'], needs: ['road_building'], req: { dex: 13, sta: 12 }, train: T2(['watchtower']), caps: ['survival', 'perception', 'endurance', 'seafaring'], icon: '🥾', gifts: ['Finds a way where none is marked', 'Leads columns through any country'], desc: 'The one who goes first: finds fords, passes and safe camps for those who follow.' },
  rogue:       { label: 'Rogue', tier: 2, attrs: ['dex', 'int'], from: ['thief'], needs: ['guild_charters', 'clockwork'], req: { dex: 13, int: 12 }, train: T2(['market', 'workshop']), caps: ['investigation', 'engineering', 'infiltration', 'perception', 'seafaring'], icon: '🗡', gifts: ['Disarms traps and mechanisms', 'Finds concealed passages'], desc: 'Locks, traps, mechanisms, stealth and concealed passages.' },
  spy:         { label: 'Spy', tier: 2, attrs: ['cha', 'dex'], from: ['thief', 'storyteller'], needs: ['diplomatic_corps'], req: { cha: 13, dex: 12 }, train: T2(['courthouse', 'market']), caps: ['infiltration', 'diplomacy', 'investigation'], icon: '👁', gifts: ['False papers and false faces', 'Learns what courts keep secret'], desc: 'Ears in foreign halls: false names, careful questions and letters that never arrive.' },
  assassin:    { label: 'Assassin', tier: 2, attrs: ['dex', 'str'], from: ['thief'], needs: ['alchemy'], req: { dex: 15, str: 11 }, train: T2(['market', 'infirmary']), caps: ['infiltration', 'combat', 'perception'], icon: '☠', gifts: ['Poisons and silent killing', 'Strikes before the guard turns'], desc: 'A quiet death for hire: poisons, patience and a single blow.' },
  mage:        { label: 'Mage', tier: 2, attrs: ['int', 'wis'], from: ['scholar'], needs: ['arcane_theory'], req: { int: 15, wis: 12 }, train: T2(['academy', 'library']), caps: ['investigation', 'arcane', 'engineering'], icon: '✦', gifts: ['Detects magic', 'Identifies artefacts', 'Minor wards'], desc: 'Arcane study: inscriptions, records, wards and ancient machinery.' },
  loremaster:  { label: 'Loremaster', tier: 2, attrs: ['int', 'cha'], from: ['scholar', 'storyteller'], needs: ['ruin_lore'], req: { int: 14, wis: 12 }, train: T2(['library', 'academy']), caps: ['investigation', 'perception', 'diplomacy'], icon: '📚', gifts: ['Reads dead languages', 'Knows what the ruins were'], desc: 'The memory of the realm made a discipline: dead tongues, old maps and the meaning of ruins.' },
  artificer:   { label: 'Artificer', tier: 2, attrs: ['int', 'dex'], from: ['scholar', 'craftsman'], needs: ['automata', 'mechanical_principles'], req: { int: 14, dex: 12 }, train: T2(['workshop', 'academy'], 15, 160), caps: ['investigation', 'arcane', 'engineering'], icon: '⚙', gifts: ['Any mechanism, trap or lock', 'Infused devices'], desc: 'Maker of devices and infusions: any mechanism, trap, lock, hoist or bridge is their trade.' },
  priest:      { label: 'Priest', tier: 2, attrs: ['wis', 'cha'], from: ['monk', 'storyteller'], needs: ['liturgy', 'star_calendars'], req: { wis: 14, cha: 12 }, train: T2(['temple']), keeper: true, caps: ['investigation', 'spiritual', 'diplomacy', 'medicine'], icon: '☀', gifts: ['Rites and blessings', 'Heals in the field', 'Lays the dead to rest'], desc: 'Faith and healing: rites, blessings, and wounds treated in the field.' },
  cleric:      { label: 'Cleric', tier: 2, attrs: ['wis', 'sta'], from: ['monk', 'herbalist'], needs: ['field_surgery', 'grave_wardens'], req: { wis: 13, sta: 12 }, train: T2(['temple', 'infirmary']), keeper: true, caps: ['spiritual', 'medicine', 'endurance'], icon: '✚', gifts: ['Battlefield healing', 'Wards against the restless dead'], desc: 'Healer under arms: binds wounds where the fighting is and keeps the dead in their graves.' },
  inquisitor:  { label: 'Inquisitor', tier: 2, attrs: ['wis', 'int'], from: ['monk', 'thief'], needs: ['warding_circles'], req: { wis: 14, int: 13 }, train: T2(['temple', 'courthouse'], 15, 160), keeper: true, caps: ['spiritual', 'investigation', 'perception', 'arcane'], icon: '⚖', gifts: ['Uncovers forbidden practice', 'Breaks and binds wards'], desc: 'Hunter of forbidden arts: finds the hidden coven and knows how a ward is broken.' },
  druid:       { label: 'Druid', tier: 2, attrs: ['wis', 'sta'], from: ['herbalist'], needs: ['grove_rites'], req: { wis: 14, sta: 11 }, train: T2(['grove']), caps: ['endurance', 'natural', 'survival', 'medicine'], icon: '🍃', gifts: ['Speaks for the old groves', 'Living magic of the wild'], desc: 'Keeper of the wild: the land\'s paths, its herbs and its old groves.' },
  alchemist:   { label: 'Alchemist', tier: 2, attrs: ['int', 'wis'], from: ['herbalist', 'scholar'], needs: ['alchemy'], req: { int: 13, wis: 12 }, train: T2(['infirmary', 'workshop', 'library']), caps: ['investigation', 'engineering', 'medicine'], icon: '⚗', gifts: ['Medicines, preserves and fire', 'Reads strange materials'], desc: 'Medicines, preserves, dyes and fire: reads strange materials. At court, a physician and refiner.' },
  shaman:      { label: 'Shaman', tier: 2, attrs: ['wis', 'cha'], from: ['herbalist', 'storyteller'], needs: ['elemental_binding', 'astronomy'], req: { wis: 14, cha: 12 }, train: T2(['grove', 'temple']), caps: ['spiritual', 'natural', 'survival', 'medicine', 'seafaring'], icon: '🌀', gifts: ['Speaks with spirits', 'Reads storm and current'], desc: 'Speaker for the spirits and the elements: guidance, healing and storm.' },
  engineer:    { label: 'Engineer', tier: 2, attrs: ['int', 'str'], from: ['craftsman'], needs: ['mechanical_principles', 'ironworking'], req: { int: 13, str: 11 }, train: T2(['workshop', 'smithy']), caps: ['investigation', 'engineering'], icon: '🏗', gifts: ['Roads, mines and water works', 'Siege engines'], desc: 'Builder and sapper: roads, mines, water works and siege engines. At court, a Master of works.' },
  mechanist:   { label: 'Mechanist', tier: 2, attrs: ['dex', 'int'], from: ['craftsman'], needs: ['clockwork'], req: { dex: 13, int: 13 }, train: T2(['workshop']), caps: ['engineering', 'investigation', 'infiltration'], icon: '⏱', gifts: ['Clockwork and fine gearing', 'Opens what was built to stay shut'], desc: 'Fine work in brass: clocks, springs, automata and the locks other craftsmen cannot open.' },
  bard:        { label: 'Bard', tier: 2, attrs: ['cha', 'dex'], from: ['storyteller'], needs: ['public_archives'], req: { cha: 14, dex: 11 }, train: T2(['market', 'library']), caps: ['investigation', 'infiltration', 'diplomacy'], icon: '🎻', gifts: ['Songs that move halls', 'Hears every rumour'], desc: 'Songs, stories and silver tongues: envoys, informants and old lore.' },
  envoy:       { label: 'Envoy', tier: 2, attrs: ['cha', 'int'], from: ['storyteller'], needs: ['diplomatic_corps'], req: { cha: 14, int: 12 }, train: T2(['courthouse']), caps: ['diplomacy', 'investigation'], icon: '✉', gifts: ['Carries the crown\'s word abroad', 'Reads a foreign court'], desc: 'The crown\'s voice abroad: letters of credence, gifts, and a careful memory for slights.' },
  diplomat:    { label: 'Diplomat', tier: 2, attrs: ['cha', 'wis'], from: ['storyteller', 'scholar'], needs: ['civil_service'], req: { cha: 15, wis: 12 }, train: T2(['courthouse', 'library']), caps: ['diplomacy', 'investigation', 'perception'], icon: '🤝', gifts: ['Drafts treaties both sides can keep', 'Notices the lie in a promise'], desc: 'The patient art of agreement: drafts, concessions and the clause nobody noticed.' },

  // ---------------------------------------------------------------- III · Master
  champion:    { label: 'Champion', tier: 3, attrs: ['str', 'cha'], from: ['knight', 'berserker', 'paladin'], needs: ['professional_regiments'], req: { str: 16, cha: 12 }, train: T3(['barracks']), caps: ['combat', 'endurance', 'diplomacy'], icon: '🏆', gifts: ['Single combat for the realm', 'Armies rally to them'], desc: 'The realm\'s chosen blade: fights the duels that decide wars, and soldiers follow.' },
  blademaster: { label: 'Blademaster', tier: 3, attrs: ['dex', 'str'], from: ['knight', 'berserker', 'warrior'], needs: ['steel_making'], req: { dex: 15, str: 14 }, train: T3(['barracks', 'smithy']), caps: ['combat', 'perception', 'endurance'], icon: '🗡', gifts: ['Perfect swordcraft', 'Reads a fighter\'s next move'], desc: 'The sword as a discipline: no wasted motion, no opening left unseen.' },
  warden:      { label: 'Warden', tier: 3, attrs: ['wis', 'sta'], from: ['ranger', 'pathfinder'], needs: ['advanced_ecology'], req: { wis: 16, sta: 13 }, train: T3(['watchtower', 'grove']), caps: ['natural', 'survival', 'perception', 'endurance', 'seafaring'], icon: '🌲', gifts: ['Keeps a whole frontier', 'Nothing crosses unseen'], desc: 'Keeper of the marches: a frontier\'s every path, ford and danger is theirs to hold.' },
  master_hunter: { label: 'Master Hunter', tier: 3, attrs: ['dex', 'wis'], from: ['ranger', 'beastmaster'], needs: ['dragon_husbandry', 'comparative_anatomy'], req: { dex: 16, wis: 13 }, train: T3(['stud', 'watchtower']), caps: ['natural', 'survival', 'perception', 'combat'], icon: '🎯', gifts: ['Hunts monsters and great beasts', 'Knows every creature\'s weakness'], desc: 'Hunter of what hunts people: wyrms, wolves the size of horses, and things without names.' },
  shadowmaster: { label: 'Shadowmaster', tier: 3, attrs: ['dex', 'int'], from: ['rogue', 'assassin'], needs: ['planar_paths', 'veil_studies'], req: { dex: 16, int: 14 }, train: T3(['market']), caps: ['infiltration', 'perception', 'engineering', 'investigation'], icon: '🌑', gifts: ['Walks where no one can', 'No lock or ward holds them'], desc: 'Master of the unseen: there is no door, ward or guard they cannot pass.' },
  spymaster:   { label: 'Spymaster', tier: 3, attrs: ['int', 'cha'], from: ['spy'], needs: ['imperial_administration', 'intelligence_web'], req: { int: 15, cha: 14 }, train: T3(['courthouse']), caps: ['infiltration', 'diplomacy', 'investigation', 'perception'], icon: '🕸', gifts: ['Runs networks of agents', 'Knows what every court plans'], desc: 'The web\'s centre: a hundred informants and the patience to wait for what they say.' },
  archmage:    { label: 'Archmage', tier: 3, attrs: ['int', 'wis'], from: ['mage'], needs: ['arcane_communication', 'ritual_architecture'], req: { int: 17, wis: 14 }, train: T3(['academy']), keeper: true, caps: ['investigation', 'arcane', 'engineering', 'spiritual'], icon: '🔮', gifts: ['Great wards and bindings', 'Masters any enchantment'], desc: 'The summit of the arcane schools: binds, wards and unmakes what lesser mages only describe.' },
  grand_sage:  { label: 'Grand Sage', tier: 3, attrs: ['int', 'wis'], from: ['loremaster', 'mage', 'scholar'], needs: ['printing_press', 'public_education'], req: { int: 16, wis: 15 }, train: T3(['library', 'academy']), caps: ['investigation', 'perception', 'diplomacy', 'arcane'], icon: '🦉', gifts: ['Knows what is known', 'Founds schools'], desc: 'Learning itself: the sage whose questions set a generation of scholars to work.' },
  high_priest: { label: 'High Priest', tier: 3, attrs: ['wis', 'cha'], from: ['priest', 'cleric'], needs: ['consecration'], req: { wis: 16, cha: 14 }, train: T3(['temple']), caps: ['spiritual', 'medicine', 'diplomacy', 'investigation'], icon: '🕯', gifts: ['Great rites', 'Heals what others cannot'], desc: 'The voice of the faith: great rites, great healing, and the ear of the people.' },
  hierophant:  { label: 'Hierophant', tier: 3, attrs: ['wis', 'int'], from: ['priest', 'inquisitor'], needs: ['celestial_rites', 'ritual_architecture'], req: { wis: 16, int: 14 }, train: T3(['temple', 'academy']), caps: ['spiritual', 'arcane', 'investigation'], icon: '🔯', gifts: ['Reveals the sacred mysteries', 'Commands the bindings of the dead'], desc: 'Revealer of mysteries: where faith and the arcane are one discipline.' },
  archdruid:   { label: 'Archdruid', tier: 3, attrs: ['wis', 'sta'], from: ['druid'], needs: ['heartwood_pact', 'living_timber'], req: { wis: 17, sta: 13 }, train: T3(['grove']), caps: ['natural', 'survival', 'medicine', 'endurance', 'spiritual'], icon: '🌳', gifts: ['The forest answers', 'Heals land as well as people'], desc: 'The grove\'s eldest voice: forests, rivers and weather answer when they speak.' },
  spirit_walker: { label: 'Spirit Walker', tier: 3, attrs: ['wis', 'cha'], from: ['shaman', 'druid'], needs: ['veil_studies', 'stormcalling'], req: { wis: 16, cha: 14 }, train: T3(['grove', 'temple']), caps: ['spiritual', 'natural', 'arcane', 'seafaring'], icon: '👻', gifts: ['Walks beyond the veil', 'Bargains with the spirits'], desc: 'Walks where the dead and the spirits go, and comes back with their answers.' },
  grand_engineer: { label: 'Grand Engineer', tier: 3, attrs: ['int', 'str'], from: ['engineer', 'mechanist'], needs: ['hydraulic_engineering', 'siege_engineering'], req: { int: 16, str: 12 }, train: T3(['workshop']), caps: ['engineering', 'investigation', 'endurance'], icon: '🏛', gifts: ['Great works and fortresses', 'Engines that take cities'], desc: 'Builder of the impossible: aqueducts, fortresses, and the engines that bring them down.' },
  master_artificer: { label: 'Master Artificer', tier: 3, attrs: ['int', 'dex'], from: ['artificer', 'mechanist'], needs: ['enchanted_machinery'], req: { int: 16, dex: 14 }, train: T3(['workshop', 'academy']), caps: ['engineering', 'arcane', 'investigation'], icon: '🔧', gifts: ['Enchanted machines', 'Repairs precursor work'], desc: 'Maker of wonders: devices that think, bridges that unfold, lamps that never fail.' },
  master_bard: { label: 'Master Bard', tier: 3, attrs: ['cha', 'dex'], from: ['bard'], needs: ['public_education', 'printing_press'], req: { cha: 17, dex: 12 }, train: T3(['library', 'market']), caps: ['diplomacy', 'infiltration', 'investigation'], icon: '🎼', gifts: ['Songs remembered for centuries', 'A kingdom\'s mood in one evening'], desc: 'Whose songs outlive kings: the realm\'s story is the one they choose to tell.' },
  grand_envoy: { label: 'Grand Envoy', tier: 3, attrs: ['cha', 'int'], from: ['envoy', 'diplomat'], needs: ['international_law', 'imperial_administration'], req: { cha: 17, int: 13 }, train: T3(['courthouse']), caps: ['diplomacy', 'investigation', 'perception'], icon: '🕊', gifts: ['Ends wars at a table', 'Trusted by both sides'], desc: 'Peace-maker of nations: trusted in every court, and remembered in treaties for a century.' },

  // ---------------------------------------------------------------- IV · Exceptional (tied to discoveries; not every realm meets them)
  warlock:     { label: 'Warlock', tier: 4, attrs: ['cha', 'int'], from: ['scholar', 'storyteller'], needs: ['ruin_lore'], lvl: 5, req: { cha: 14, int: 13 }, train: T4(['crystal', 'academy'], 12, 200), caps: ['arcane', 'diplomacy'], icon: '🜏', gifts: ['Speaks with the old powers', 'Bends what guards the ruins'], desc: 'Power by pact: speaks with the old powers and bends what guards the ruins.' },
  necromancer: { label: 'Necromancer', tier: 4, attrs: ['int', 'sta'], from: ['scholar', 'mage', 'priest'], needs: ['death_lore'], lvl: 6, req: { int: 15, sta: 12 }, train: T4(['ossuary'], 12, 240), caps: ['investigation', 'arcane'], icon: '💀', gifts: ['Commands the dead', 'Reads the tombs'], desc: 'Death-lore: commands the dead, reads the tombs, unwelcome in polite courts.' },
  death_knight:{ label: 'Death Knight', tier: 4, attrs: ['str', 'int'], from: ['warrior', 'knight'], needs: ['reanimation'], lvl: 7, req: { str: 15, int: 12 }, train: T4(['ossuary']), caps: ['combat', 'arcane', 'endurance'], icon: '⚰', gifts: ['Rune-blade and dark will', 'Feared on any field'], desc: 'A warrior bound to death: rune-blade and dark will, feared on any field.' },
  lich:        { label: 'Lich', tier: 4, attrs: ['int', 'wis'], from: ['necromancer'], needs: ['mastery_of_mortality'], lvl: 12, rank: 8, req: { int: 18, wis: 14 }, train: T4(['ossuary'], 36, 1200), caps: ['arcane', 'investigation', 'spiritual'], icon: '☽', gifts: ['Has put death aside', 'Knows what only the dead know'], desc: 'One who has set death aside: ancient, patient, and never again quite one of the living.' },
  dragon_knight: { label: 'Dragon Knight', tier: 4, attrs: ['str', 'cha'], from: ['knight', 'champion', 'beastmaster'], needs: ['dragon_rider_orders', 'draconic_binding'], lvl: 10, req: { str: 16, cha: 14 }, train: T4(['stud', 'barracks'], 24, 800), caps: ['combat', 'natural', 'endurance', 'diplomacy'], icon: '🐉', gifts: ['Rides a bonded dragon', 'Fire from the sky'], desc: 'Rider of a bonded wyrm: one of the few the dragons will carry.' },
  spellblade:  { label: 'Spellblade', tier: 4, attrs: ['int', 'str'], from: ['knight', 'blademaster', 'mage', 'warrior'], needs: ['magical_metallurgy'], lvl: 8, line: { warrior: 5, scholar: 5 }, req: { int: 14, str: 14 }, train: T4(['academy', 'smithy']), caps: ['combat', 'arcane', 'endurance'], icon: '⚡', gifts: ['Spells woven into swordplay', 'Cuts wards like cloth'], desc: 'Steel and spell as one art: they fight with both hands, one of them arcane.' },
  chronomancer: { label: 'Chronomancer', tier: 4, attrs: ['int', 'wis'], from: ['archmage', 'mage', 'grand_sage'], needs: ['precursor_astronomy', 'reality_weaving'], lvl: 10, req: { int: 17, wis: 15 }, train: T4(['academy', 'library']), caps: ['arcane', 'investigation', 'perception'], icon: '⏳', gifts: ['Reads what was and will be', 'Slows a moment'], desc: 'Student of the star-tables\' last secret: time read, and sometimes bent.' },
  planeswalker: { label: 'Planeswalker', tier: 4, attrs: ['int', 'cha'], from: ['archmage', 'warlock', 'mage'], needs: ['planar_summoning', 'dream_lore'], lvl: 10, req: { int: 16, cha: 14 }, train: T4(['academy', 'crystal']), caps: ['arcane', 'survival', 'diplomacy'], icon: '🌌', gifts: ['Walks between worlds', 'Opens and closes ways'], desc: 'One who has walked other worlds: opens the ways between, and knows how to shut them.' },
  soulbinder:  { label: 'Soulbinder', tier: 4, attrs: ['wis', 'int'], from: ['shaman', 'necromancer', 'spirit_walker', 'priest'], needs: ['soul_binding'], lvl: 9, req: { wis: 16, int: 13 }, train: T4(['temple', 'ossuary']), keeper: true, caps: ['spiritual', 'arcane', 'medicine'], icon: '🔗', gifts: ['Binds and frees souls', 'Lays any haunting'], desc: 'The binder of souls: what is bound can be freed, and what haunts can be laid.' },
  geomancer:   { label: 'Geomancer', tier: 4, attrs: ['wis', 'int'], from: ['druid', 'engineer', 'craftsman'], needs: ['precursor_metallurgy', 'geology'], lvl: 8, req: { wis: 15, int: 14 }, train: T4(['grove', 'crystal', 'workshop']), caps: ['natural', 'engineering', 'arcane', 'survival'], icon: '⛰', gifts: ['Reads and shapes stone', 'Finds what lies beneath'], desc: 'The earth\'s confidant: veins, faults and the old fire under the hills answer them.' },
  runemaster:  { label: 'Runemaster', tier: 4, attrs: ['int', 'str'], from: ['loremaster', 'engineer', 'craftsman', 'scholar'], needs: ['ward_lore', 'precursor_mechanics'], lvl: 8, req: { int: 15, str: 12 }, train: T4(['smithy', 'library']), caps: ['arcane', 'engineering', 'investigation'], icon: 'ᚱ', gifts: ['Carves runes of power', 'Reads precursor marks'], desc: 'Carver of the old marks: the runes the precursors cut, and the power still in them.' },
  technomancer: { label: 'Technomancer', tier: 4, attrs: ['int', 'dex'], from: ['artificer', 'master_artificer', 'mechanist'], needs: ['precursor_mechanics', 'enchanted_machinery'], lvl: 10, req: { int: 17, dex: 14 }, train: T4(['workshop', 'academy'], 24, 700), caps: ['engineering', 'arcane', 'investigation'], icon: '🤖', gifts: ['Machines that work by magic', 'Wakes precursor engines'], desc: 'Where the gear and the spell meet: wakes the precursors\' engines and builds new ones.' },
  voidwalker:  { label: 'Voidwalker', tier: 4, attrs: ['wis', 'dex'], from: ['warlock', 'shadowmaster', 'planeswalker'], needs: ['waygates', 'spatial_manipulation'], lvl: 11, req: { wis: 16, dex: 15 }, train: T4(['crystal'], 30, 900), caps: ['arcane', 'infiltration', 'perception'], icon: '🕳', gifts: ['Steps through the void', 'Seals breaches'], desc: 'Has looked into the space between worlds and come back: steps through it, and can close it.' },
};

export const TIERS = { 1: 'Foundational', 2: 'Advanced', 3: 'Master', 4: 'Exceptional' };
export const TIER_ROMAN = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
const LVL = { 1: 1, 2: 5, 3: 9, 4: 8 };
const RANK = { 1: 0, 2: 4, 3: 6, 4: 5 };
export const PROF_RULES = { startRank: 3, mentorRank: 8 };

// The tier's palette for portraits and badges (visual progression).
export const TIER_LOOK = {
  1: { ring: '#8a7a5c', robe: '#7d6b4f', glow: null },
  2: { ring: '#4f7fae', robe: '#3e5f86', glow: 'rgba(110,170,230,0.35)' },
  3: { ring: '#c9a43a', robe: '#7a2f3b', glow: 'rgba(240,200,90,0.45)' },
  4: { ring: '#9b5bd6', robe: '#2d1f45', glow: 'rgba(180,120,255,0.55)' },
};

export const PROFESSIONS = {};
for (const [id, d] of Object.entries(DEF)) {
  PROFESSIONS[id] = {
    id, label: d.label, tier: d.tier, attrs: d.attrs, desc: d.desc, icon: d.icon, gifts: d.gifts || [],
    from: d.from || [], needs: d.needs || [], caps: d.caps || [],
    lvl: d.lvl ?? LVL[d.tier], rank: d.rank ?? RANK[d.tier], req: d.req || {}, line: d.line || null,
    needsAll: d.needsAll ?? d.tier === 4, train: d.train || null, keeper: !!d.keeper, options: [],
  };
}
for (const P of Object.values(PROFESSIONS)) for (const f of P.from) PROFESSIONS[f].options.push(P.id);
export const FOUNDATIONAL = Object.keys(PROFESSIONS).filter(k => PROFESSIONS[k].tier === 1);
// Keepers of the dead: callings that lay the dead to rest (with every profession trained from them).
// While one is at home in a realm that forbids raising the dead, its towns are warded against the
// Long Night (victories.js).
export const KEEPERS_OF_THE_DEAD = Object.keys(PROFESSIONS).filter(k => PROFESSIONS[k].keeper);

// Ancestors: every profession on any path below this one (Paladin: warrior, monk).
const ANC = {};
const ancestors = (id) => {
  if (ANC[id]) return ANC[id];
  const out = new Set();
  for (const f of PROFESSIONS[id]?.from || []) { out.add(f); for (const a of ancestors(f)) out.add(a); }
  return (ANC[id] = [...out]);
};
for (const id of Object.keys(PROFESSIONS)) ancestors(id);
export const ancestorsOf = (id) => ANC[id] || [];
export const rootsOf = (id) => (PROFESSIONS[id]?.tier === 1 ? [id] : ancestorsOf(id).filter(k => PROFESSIONS[k].tier === 1));
// Is this person's profession `k`, or one trained from it (a Knight is a warrior; a Monk is not a priest)?
export const descendsFrom = (id, k) => id === k || ancestorsOf(id).includes(k);
export const isA = (c, k) => !!c && descendsFrom(c.profession, k);
export const isAny = (c, ks) => ks.some(k => isA(c, k));
// Each profession's line: itself, those it is trained from and those trained from it.
const LINE = {};
for (const id of Object.keys(PROFESSIONS)) LINE[id] = new Set([id, ...ANC[id]]);
for (const id of Object.keys(PROFESSIONS)) for (const a of ANC[id]) LINE[a].add(id);
// Two professions of one line: either leads to the other.
export const related = (a, b) => a === b || !!LINE[a]?.has(b);
// A person's skill in a profession's line: the best rank among that line (the checks of the old
// classes read this).
export function skill(c, id) {
  if (!c || !c.prof) return 0;
  let best = c.prof[id] || 0;
  for (const k of LINE[id] || []) if ((c.prof[k] || 0) > best) best = c.prof[k];
  return best;
}
// "a" or "an" before a word
export const art = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

// The older vocations stand for whole lines in the systems that predate CLS-01 (rulers' classes,
// talent builds): the nearest of those a profession descends from.
const LEGACY_IDS = ['warrior', 'ranger', 'rogue', 'mage', 'priest', 'paladin', 'druid', 'bard', 'warlock', 'necromancer', 'monk', 'death_knight', 'shaman', 'artificer', 'engineer', 'alchemist'];
const ROOT_LEGACY = { scout: 'ranger', thief: 'rogue', scholar: 'mage', herbalist: 'druid', craftsman: 'engineer', storyteller: 'bard' };
export function legacyOf(id) {
  if (LEGACY_IDS.includes(id)) return id;
  if (ROOT_LEGACY[id]) return ROOT_LEGACY[id];
  for (const f of PROFESSIONS[id]?.from || []) { const l = legacyOf(f); if (l) return l; }
  return 'warrior';
}

export const needsOf = (id) => PROFESSIONS[id]?.needs || [];
// Known when the realm has any one of the listed techniques; an exceptional profession needs all
// of them (its discoveries), so few realms ever meet every one.
export const knowsProfession = (civ, id) => {
  const n = needsOf(id);
  return !n.length || (PROFESSIONS[id].needsAll ? n.every(t => civ.known?.[t]) : n.some(t => civ.known?.[t]));
};
export const needsText = (id) => {
  const n = needsOf(id).filter(t => TECHS[t]);
  return n.length ? `Needs ${n.map(t => TECHS[t].label).join(PROFESSIONS[id].needsAll ? ' and ' : ' or ')}` : null;
};
export const trainPlaces = (id) => (PROFESSIONS[id]?.train?.at || []).filter(b => BUILDINGS[b]);
export const placeLabel = (b) => BUILDINGS[b]?.label || b;
