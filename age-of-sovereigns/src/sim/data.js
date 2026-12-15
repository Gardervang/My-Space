// Data definitions for Prototype A. All numbers are provisional tuning fixtures
// taken from the GDD (ch. 0, 7, 9, 10, 11, 29) or derived from them where the
// document leaves a value open. Every civilization reads the same definitions.

export const DATA_VERSION = 'D.2';

export const GOODS = ['food', 'timber', 'stone', 'iron', 'equipment', 'civgoods', 'coal', 'horses', 'mana', 'essence'];
// Specialized resources (vertical slice: four), one for each way of making war and wealth:
// coal (industrial), horses (conventional and martial), mana crystals (arcane), soul essence (deathly).
export const SPECIAL_GOODS = ['coal', 'horses', 'mana', 'essence'];
// Goods shown only once a realm has a use for them (progressive resource discovery, ch. 9).
export const DORMANT_GOODS = { coal: 'coal_prospecting', horses: 'horse_breeding', mana: 'crystal_lore', essence: 'death_lore' };
export const ALL_STOCKS = ['gold', ...GOODS];
export const POOLS = ['unity', 'authority'];
export const FIELDS = ['society', 'nature', 'engineering', 'supernatural'];
// Four ways of understanding the world (v1.8 research). Every technique has one primary field, but
// the strongest draw on knowledge from others (interdisciplinary prerequisites).
export const FIELD_INFO = {
  society: { short: 'S', motto: 'Understanding civilization', disciplines: ['Government', 'Administration', 'Economics', 'Military doctrine', 'Diplomacy', 'Education', 'Philosophy', 'Theology', 'Law and culture', 'Espionage'] },
  nature: { short: 'N', motto: 'Understanding the natural world', disciplines: ['Biology', 'Anatomy', 'Medicine', 'Agriculture', 'Botany', 'Zoology', 'Geology', 'Geography', 'Ecology', 'Astronomy and climate'] },
  engineering: { short: 'E', motto: 'Mastering the physical world', disciplines: ['Metallurgy', 'Craftsmanship', 'Architecture', 'Weaponry', 'Mechanics', 'Infrastructure', 'Shipbuilding', 'Industrialization', 'Automation', 'Aviation'] },
  supernatural: { short: 'Su', motto: 'Understanding what lies beyond', disciplines: ['Arcane studies', 'Elemental magic', 'Divine magic', 'Necromancy', 'Soul studies', 'Nature magic', 'Forbidden magic', 'Planar studies', 'Cosmic studies', 'Supernatural transformation'] },
};
// Scholars are one workforce shared among the fields: a fourth field does not add research, it
// divides it. The court names two focus fields: they take most of the scholars, the other two keep
// a small share. Reassigned scholars retrain: the split moves a few points a month.
export const SCHOLARS = { base: 24, archives: 6, retrain: 5, focus: 2, focusShare: 40, restShare: 10 };

export const LABEL = {
  gold: 'Gold', food: 'Food', timber: 'Timber', stone: 'Stone', iron: 'Metal',
  equipment: 'Equipment', civgoods: 'Civilian goods', coal: 'Coal', horses: 'Horses', mana: 'Mana crystals', essence: 'Soul essence', unity: 'Unity', authority: 'Authority',
  society: 'Society', nature: 'Natural Philosophy', engineering: 'Engineering', supernatural: 'Supernatural', scholars: 'Scholars',
};

export const CAPS = { unity: 1000, authority: 500 };
// The stock kept under the key 'iron' is Metal (GDD v1.6): usable bronze or iron, whichever made it.
export const goodName = (k) => (k === 'civgoods' ? 'civilian goods' : k === 'iron' ? 'metal' : k);
// Bronze needs tin: from a deposit the realm holds, a trade contract with a realm that holds one,
// or merchants, who sell it for gold with every batch.
export const METAL = { tinImportGold: 4 };

// ---- Calendar (ch. 2): 365-day year, 12 months of fixed length ----
export const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const SPEEDS = [1, 3, 8, 20]; // game days per real second

// ---- Ancestries (ch. 4) — habitability derives from traits x terrain, never a flat race bonus ----
export const ANCESTRIES = {
  // home: the start geography (capital, the good land next door, the hard land beyond)
  // attrs: inherited tendencies of named characters; rulers, forms and places name realms and their courts
  human: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Human', plural: 'Humans', growth: 0.014, food: 1.0,
    note: 'Adaptable, relatively short-lived, quick to grow.',
    hab: { plains: 85, forest: 70, hills: 60, mountains: 40, marsh: 45, desert: 35, tundra: 30 },
    home: { cap: 'plains', a: 'forest', b: 'hills' }, attrs: {},
    rulers: ['Queen Aldis', 'King Haldor', 'Queen Merewen', 'Lord Protector Osric', 'Queen Ysolde', 'King Bertram', 'Lady Regent Elswyth', 'King Cedric'],
    forms: ['Kingdom of', 'Principality of', 'March of', 'Free Realm of'],
    places: ['Aranmoor', 'Velmere', 'Thornwick', 'Caer Dunn', 'Highmere', 'Ashford', 'Brightwater', 'Emberfell'],
    names: { first: ['Aldric', 'Maren', 'Tobin', 'Elsbeth', 'Corwin', 'Ysolde', 'Hale', 'Brienne', 'Osric', 'Wenna', 'Garrick', 'Linnet', 'Rowan', 'Edda', 'Piers', 'Sabeth', 'Ansel', 'Iselde'], last: ['of Fenmoor', 'Ashdown', 'Greywater', 'Holloway', 'Marsh', 'Thorne', 'Vale', 'Wickham', 'Coldbrook', 'Harrow'] },
  },
  dwarf: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Dwarf', plural: 'Dwarves', growth: 0.009, food: 1.0,
    note: 'Enduring and at home underground; slower to grow.',
    hab: { plains: 65, forest: 50, hills: 85, mountains: 90, marsh: 30, desert: 30, tundra: 45 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true, capStone: true }, attrs: { sta: 1, dex: -1 },
    rulers: ['High Thane Brokk', 'Thane Hilda Ironvein', 'Lord of Halls Durin', 'Thane Magna Stonehand', 'High Thane Orri', 'Thane Sigrun Deepdelve', 'Forge-Lord Thrain', 'Thane Ylva Coalbeard'],
    forms: ['Holds of', 'Thanedom of', 'Deepholds of', 'Compact of'],
    places: ['Kel Varra', 'Stonegarde', 'Gildholm', 'Hollowdeep', 'Khazad Rum', 'Brannhall', 'Irondelve', 'Grimmark'],
    names: { first: ['Durin', 'Brokka', 'Thrain', 'Hilde', 'Gimra', 'Balor', 'Dagny', 'Orrin', 'Skeld', 'Vigdis', 'Korrin', 'Helga', 'Brann', 'Sigrun', 'Torvald', 'Ingrid'], last: ['Stonehand', 'Ironfoot', 'Deepdelver', 'Coppervein', 'Anvilborn', 'Greybeard', 'Emberforge', 'Flintson'] },
  },
  elf: {
    classes: ['scout', 'thief'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Elf', plural: 'Elves', growth: 0.007, food: 0.9,
    note: 'Long-lived and keen-sensed, at home in old woods; few children, so every life counts.',
    hab: { plains: 70, forest: 90, hills: 60, mountains: 40, marsh: 50, desert: 20, tundra: 30 },
    home: { cap: 'forest', a: 'plains', b: 'forest', aRiver: true }, attrs: { dex: 1, wis: 1, sta: -1 },
    rulers: ['Queen Ithrielle', 'Lord Caelwyn', 'Lady Sereth of the Boughs', 'High Warden Aerion', 'Queen Nimloth', 'Lord Thalanor', 'Lady Ellisande', 'Prince Faelar'],
    forms: ['Sylvan Court of', 'Woodland Realm of', 'Glades of', 'Elder Court of'],
    places: ['Lothien', 'Aelwood', 'Silverbough', 'Caras Mir', 'Thelandor', 'Ithilmere', 'Faewyn', 'Elderglade'],
    names: { first: ['Aerith', 'Caelan', 'Elowen', 'Faelar', 'Ilyra', 'Lethril', 'Mirethel', 'Naeris', 'Saelith', 'Thalion', 'Vaelis', 'Yllar', 'Sirion', 'Aranel'], last: ['Moonwhisper', 'of the Silverbough', 'Leafsong', 'Dawnstrider', 'Starbreeze', 'Willowmere', 'Nightbloom', 'Brightwood'] },
  },
  orc: {
    classes: ['warrior', 'thief'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Orc', plural: 'Orcs', growth: 0.016, food: 1.2,
    note: 'Strong and resilient, quick to grow; hungry, with a greater need for food.',
    hab: { plains: 75, forest: 65, hills: 85, mountains: 60, marsh: 55, desert: 50, tundra: 45 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true }, attrs: { str: 1, sta: 1, cha: -1 },
    rulers: ['Warchief Grukka', 'Chieftain Morra Bonebreaker', 'High Chief Ulgar', 'Warmother Shagra', 'Chief Dorgash', 'Khan Vrakka', 'Chieftain Brugga', 'Warchief Thokk'],
    forms: ['Clans of', 'Horde of', 'Warbands of', 'Blood Pact of'],
    places: ['Gorrak', 'Durbash', 'Ugmarr', 'Krag Tul', 'Ashgor', 'Morgrim', 'Rakkath', 'Zhul'],
    names: { first: ['Grukk', 'Morra', 'Ulgar', 'Shagra', 'Dorgash', 'Vrakka', 'Brugga', 'Thokk', 'Ruzga', 'Krell', 'Yagga', 'Murz', 'Ogrim', 'Hagra'], last: ['Bonebreaker', 'Ironjaw', 'Skullsplitter', 'Redtusk', 'Ashhide', 'Stonefist', 'Blackmaw', 'Wolfrider'] },
  },
  halfling: {
    classes: ['thief', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Halfling', plural: 'Halflings', growth: 0.017, food: 0.8,
    note: 'Small and nimble, at home in green hills and fields; eat little and grow fast.',
    hab: { plains: 90, forest: 70, hills: 85, mountains: 30, marsh: 45, desert: 30, tundra: 25 },
    home: { cap: 'plains', a: 'hills', b: 'plains' }, attrs: { dex: 1, cha: 1, str: -1 },
    rulers: ['Mayor Bramble Goodbarrow', 'Thain Rosie Underhill', 'Elder Tobold Greenhand', 'Mayor Lily Puddifoot', 'Thain Fosco Brandybank', 'Elder Mirabel Tunnelly', 'Mayor Pip Hayward', 'Thain Daisy Bolger'],
    forms: ['Shire of', 'Free Hamlets of', 'Burrows of', 'Downs of'],
    places: ['Greenhollow', 'Buckleby', 'Tookbridge', 'Applemead', 'Bywell', 'Hobbleford', 'Thistledown', 'Clovermere'],
    names: { first: ['Bramble', 'Rosie', 'Tobold', 'Lily', 'Fosco', 'Mirabel', 'Pip', 'Daisy', 'Milo', 'Poppy', 'Odo', 'Tansy', 'Wilcome', 'Marigold'], last: ['Goodbarrow', 'Underhill', 'Greenhand', 'Puddifoot', 'Brandybank', 'Tunnelly', 'Hayward', 'Thornburrow'] },
  },
  lizardfolk: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Lizardfolk', plural: 'Lizardfolk', growth: 0.012, food: 0.9,
    note: 'Cold-blooded and patient, at home in fens and warm marshes; hardy, keen-nosed hunters.',
    hab: { plains: 60, forest: 70, hills: 45, mountains: 25, marsh: 90, desert: 55, tundra: 10 },
    home: { cap: 'marsh', a: 'forest', b: 'plains', aRiver: true }, attrs: { sta: 1, wis: 1, cha: -1 },
    rulers: ['Elder Ssyrith', 'Matriarch Kesh-Ka', 'Sun-Speaker Thoss', 'Elder Ixali', 'Clutch-Mother Zhessa', 'First Hunter Rakash', 'Elder Ossik', 'Sun-Speaker Ylith'],
    forms: ['Fen-Clutches of', 'Mire Kingdom of', 'Sunscale Tribes of', 'Reed Courts of'],
    places: ['Ssalith', 'Xoth Mire', 'Keshwater', 'Ixtla', 'Zhar Fen', 'Ossmarsh', 'Tlaxis', 'Sethra'],
    names: { first: ['Ssyrith', 'Kesh', 'Thoss', 'Ixali', 'Zhessa', 'Rakash', 'Ossik', 'Ylith', 'Sseth', 'Tzal', 'Hassa', 'Xilo', 'Ressk', 'Vashti'], last: ['of the Reeds', 'Sunscale', 'Deepwater', 'Mudclaw', 'Greentooth', 'Stillwater', 'Longtail', 'Fenborn'] },
  },
  gnome: {
    classes: ['thief', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Gnome', plural: 'Gnomes', growth: 0.011, food: 0.8,
    note: 'Small, clever and long-lived tinkerers of wooded hills; eat little, ask much of their tools.',
    hab: { plains: 70, forest: 80, hills: 85, mountains: 60, marsh: 35, desert: 35, tundra: 30 },
    home: { cap: 'hills', a: 'forest', b: 'mountains', aRiver: true, capStone: true }, attrs: { int: 1, dex: 1, str: -1 },
    rulers: ['Grand Tinker Fizzwick', 'Lady Brenna Cogsworth', 'Provost Nim Wobbletop', 'Archivist Pell Gearhart', 'Grand Tinker Tilly Sprocket', 'Provost Dabbin Quillfeather', 'Lady Orla Brasswhistle', 'Master Fennick Turnkey'],
    forms: ['Burrow-Guilds of', 'Clockwork Commonwealth of', 'Warrens of', 'Tinkerholds of'],
    places: ['Cogsbottom', 'Whistlecombe', 'Gearhollow', 'Brassdingle', 'Tumblewick', 'Copperknoll', 'Sprocketby', 'Glimmerdell'],
    names: { first: ['Fizzwick', 'Brenna', 'Nim', 'Pell', 'Tilly', 'Dabbin', 'Orla', 'Fennick', 'Wizzle', 'Bimble', 'Sanna', 'Tobbin', 'Quilla', 'Merrit'], last: ['Cogsworth', 'Wobbletop', 'Gearhart', 'Sprocket', 'Quillfeather', 'Brasswhistle', 'Turnkey', 'Fuddlewick', 'Tinkerton', 'Copperpot'] },
  },
  goblin: {
    classes: ['thief', 'warrior'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Goblin', plural: 'Goblins', growth: 0.020, food: 0.9,
    note: 'Quick, sly and many: they breed fast in damp woods and fens and live short, busy lives.',
    hab: { plains: 60, forest: 80, hills: 75, mountains: 50, marsh: 80, desert: 40, tundra: 30 },
    home: { cap: 'forest', a: 'marsh', b: 'hills', aRiver: true }, attrs: { dex: 1, cha: -1, str: -1, int: 1 },
    rulers: ['Boss Snaggit', 'Big Mother Grisla', 'King Nubbin the Clever', 'Boss Rikka Ratfang', 'Chief Skulk', 'Queen Wartha', 'Boss Zibbit', 'Big Mother Nagga'],
    forms: ['Warrens of', 'Rabble of', 'Gang-Holds of', 'Sneakwood of'],
    places: ['Snagwood', 'Grubmire', 'Rattlehole', 'Mudnook', 'Skulkfen', 'Ditchmoot', 'Nettlegrot', 'Grimble'],
    names: { first: ['Snaggit', 'Grisla', 'Nubbin', 'Rikka', 'Skulk', 'Wartha', 'Zibbit', 'Nagga', 'Pokk', 'Grib', 'Skiv', 'Muzzle', 'Tikka', 'Ruttle'], last: ['Ratfang', 'Quickfingers', 'Mudfoot', 'Sharpear', 'Nettletooth', 'Gutterborn', 'Ditchrunner', 'Bentnose', 'Sneakwell', 'Greenteeth'] },
  },
  centaur: {
    classes: ['scout', 'warrior'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Centaur', plural: 'Centaurs', growth: 0.010, food: 1.3,
    note: 'Swift and proud riders of the open steppe; hungry, few, and ill at ease in close country.',
    hab: { plains: 95, forest: 60, hills: 70, mountains: 20, marsh: 30, desert: 55, tundra: 35 },
    home: { cap: 'plains', a: 'plains', b: 'hills', aRiver: true }, attrs: { sta: 1, wis: 1, dex: -1 },
    rulers: ['Herd-Lord Kaelos', 'Matriarch Ilyana Swiftmane', 'Stargazer Orrin', 'Herd-Lord Varrak', 'Matriarch Selene Windrunner', 'Stargazer Thessaly', 'Herd-Lord Doran Ironhoof', 'Matriarch Aeris'],
    forms: ['Herds of', 'Steppe-Moot of', 'Open Range of', 'Starlit Herds of'],
    places: ['Windmere', 'Galloway', 'Hoofstead', 'Thessaly Downs', 'Longgrass', 'Starfield', 'Ridgeback', 'Sunmeadow'],
    names: { first: ['Kaelos', 'Ilyana', 'Orrin', 'Varrak', 'Selene', 'Thessa', 'Doran', 'Aeris', 'Kirra', 'Laros', 'Mira', 'Taveth', 'Ysra', 'Corran'], last: ['Swiftmane', 'Windrunner', 'Ironhoof', 'Stargazer', 'Longstride', 'of the Tall Grass', 'Thunderhoof', 'Greymane', 'Farseer', 'Brightflank'] },
  },
  minotaur: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Minotaur', plural: 'Minotaurs', growth: 0.010, food: 1.2,
    note: 'Massive horned folk of the high crags and labyrinth-halls; very strong, slow to multiply.',
    hab: { plains: 60, forest: 50, hills: 85, mountains: 80, marsh: 30, desert: 60, tundra: 35 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true, capStone: true }, attrs: { str: 2, int: -1, dex: -1, sta: 1 },
    rulers: ['Horn-King Asterion', 'Labyrinth-Queen Pasha', 'Horn-King Bovran', 'High Horn Mekra', 'Horn-Queen Tauressa', 'Labyrinth-King Krothos', 'High Horn Dagra', 'Horn-King Orvus'],
    forms: ['Labyrinth-Realm of', 'Horn-Kingdom of', 'Crag Halls of', 'Herd-Thrones of'],
    places: ['Kraggoth', 'Hornhold', 'Taurmont', 'Maze of Ossa', 'Bullcrag', 'Ironhorn', 'Gorgath', 'Stonestamp'],
    names: { first: ['Asterion', 'Pasha', 'Bovran', 'Mekra', 'Tauressa', 'Krothos', 'Dagra', 'Orvus', 'Brak', 'Hulda', 'Torrak', 'Mavra', 'Gronn', 'Syla'], last: ['Ironhorn', 'Stonehoof', 'Mazeborn', 'Cragbreaker', 'Redhorn', 'Bullheart', 'Wallsplitter', 'of the Labyrinth', 'Broadback', 'Deeplow'] },
  },
  drakari: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Drakari', plural: 'Drakari', growth: 0.009, food: 1.1,
    note: 'Scaled, dragon-blooded folk of hot crags and dry uplands; proud, long-memoried, slow to multiply.',
    hab: { plains: 60, forest: 45, hills: 85, mountains: 80, marsh: 30, desert: 75, tundra: 20 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true, capStone: true }, attrs: { str: 1, cha: 1, dex: -1 },
    rulers: ['Flame-Warden Vorasca', 'Scale-Lord Tharyx', 'Ember-Queen Ysvera', 'High Wyrmkin Korradan', 'Flame-Warden Ashira', 'Scale-Lord Draveth', 'Ember-King Molgrax', 'High Wyrmkin Seraxa'],
    forms: ['Ember Clans of', 'Wyrm-Throne of', 'Scaled Dominion of', 'Ash Covenant of'],
    places: ['Vyrmhold', 'Cindercrest', 'Ashkaran', 'Scorchspire', 'Drak Tolun', 'Emberreach', 'Kharvyx', 'Sulphurmoor'],
    names: { first: ['Vorasca', 'Tharyx', 'Ysvera', 'Korradan', 'Ashira', 'Draveth', 'Molgrax', 'Seraxa', 'Rhazun', 'Kethra', 'Vyrek', 'Sylvax', 'Torrax', 'Imvara'], last: ['Emberscale', 'of the Ash Clan', 'Cinderborn', 'Flamecrest', 'Stoneheart', 'Ironscale', 'Smokewing', 'Brightfang'] },
  },
  lynari: {
    classes: ['scout', 'thief'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Lynari', plural: 'Lynari', growth: 0.015, food: 0.9,
    note: 'Lithe cat-folk of warm grasslands and forest edges; night-sighted hunters and wandering caravan traders.',
    hab: { plains: 85, forest: 80, hills: 65, mountains: 35, marsh: 45, desert: 70, tundra: 25 },
    home: { cap: 'plains', a: 'forest', b: 'plains', aRiver: true }, attrs: { dex: 1, cha: 1, sta: -1 },
    rulers: ['Pride-Mother Saharri', 'Caravan-Lord Rhezzan', 'Moon-Speaker Ilsha', 'Pride-Lord Tavrak', 'Caravan-Mistress Nayeli', 'Moon-Speaker Ozzaro', 'Pride-Mother Kesrin', 'Caravan-Lord Jarrow'],
    forms: ['Prides of', 'Caravan League of', 'Sunlit Prides of', 'Moonpath Compact of'],
    places: ['Sarrakhi', 'Tallgrass Run', 'Nhaveli', 'Duskmeadow', 'Rhaz Oasis', 'Amberveld', 'Purrhollow', 'Ketharra'],
    names: { first: ['Saharri', 'Rhezzan', 'Ilsha', 'Tavrak', 'Nayeli', 'Ozzaro', 'Kesrin', 'Jarrow', 'Mirri', 'Thessik', 'Zaya', 'Purrin', 'Lethra', 'Ashar'], last: ['Swiftpaw', 'of the Long Road', 'Duskwhisker', 'Sunmane', 'Silentstep', 'Amberclaw', 'Moonbright', 'Tallgrass'] },
  },
  murrik: {
    classes: ['thief', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Murrik', plural: 'Murrik', growth: 0.022, food: 0.75,
    note: 'Quick, whiskered rat-folk of fens, caves and old ruins; warren-dwellers who multiply fast, eat little and shrug off sickness, but live short lives.',
    hab: { plains: 65, forest: 65, hills: 75, mountains: 50, marsh: 85, desert: 35, tundra: 25 },
    home: { cap: 'marsh', a: 'hills', b: 'forest', aRiver: true }, attrs: { dex: 1, int: 1, sta: 1, str: -1, cha: -1 },
    rulers: ['Warren-Mother Squeela', 'Tunnel-Lord Nibbick', 'Elder Whisker Gnawra', 'Burrow-Speaker Rizzet', 'Warren-Father Pashk', 'Tunnel-Mistress Tikka', 'Elder Whisker Morrow', 'Burrow-Speaker Vessa'],
    forms: ['Warrens of', 'Burrow Council of', 'Deep Tunnels of', 'Hundred Warrens of'],
    places: ['Gnawhollow', 'Reedburrow', 'Tikkaren', 'Mossden', 'Scurrow', 'Nibbet Fen', 'Stonewarren', 'Underbrook'],
    names: { first: ['Squeela', 'Nibbick', 'Gnawra', 'Rizzet', 'Pashk', 'Tikka', 'Morrow', 'Vessa', 'Skib', 'Tamsin', 'Quill', 'Ressa', 'Pip', 'Hollin'], last: ['Longtail', 'of the Deep Warren', 'Quickwhisker', 'Greycoat', 'Burrowborn', 'Brightnose', 'Reedrunner', 'Tunnelwise'] },
  },
  naga: {
    classes: ['scout', 'warrior'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Naga', plural: 'Naga', growth: 0.011, food: 1.0,
    note: 'Serpent-bodied folk of warm coasts, reefs and sunken shores; graceful swimmers and seafarers, ill at ease far from the water.',
    hab: { plains: 55, forest: 55, hills: 50, mountains: 30, marsh: 85, desert: 25, tundra: 30 },
    home: { cap: 'marsh', a: 'plains', b: 'hills', aRiver: true, coast: true }, attrs: { dex: 1, wis: 1, str: -1 },
    rulers: ['Tide-Queen Ysmira', 'Coral-King Kalesh', 'Deep Oracle Nerith', 'Pearl-Lord Ophren', 'Tide-King Vhalen', 'Coral-Queen Thalassa', 'Deep Oracle Ishvar', 'Pearl-Lady Saliss'],
    forms: ['Tide Courts of', 'Coral Throne of', 'Pearl Dominion of', 'Sunken Courts of'],
    places: ['Coralreach', 'Ssalvanna', 'Tidehollow', 'Pearlmere', 'Nagashar', 'Brinespire', 'Kelpwater', 'Ysharra'],
    names: { first: ['Ssera', 'Vashti', 'Nerith', 'Kalesh', 'Ysmira', 'Thalassa', 'Ophren', 'Saliss', 'Merrow', 'Ishvar', 'Corra', 'Nessith', 'Vhalen', 'Ashai'], last: ['Tidecoil', 'of the Deep Court', 'Pearlscale', 'Saltfang', 'Coralborn', 'Wavecrest', 'Brinecoil', 'Longcoil'] },
  },
  vashkar: {
    classes: ['warrior', 'thief'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Vashkar', plural: 'Vashkar', growth: 0.013, food: 1.1, bonus: { combat: 5 },
    note: 'Tall, tusked, long-limbed folk of jungles and island forests whose wounds close overnight; their heroes heal twice as fast, their soldiers fight a little harder (+5% combat).',
    hab: { plains: 55, forest: 85, hills: 70, mountains: 45, marsh: 70, desert: 40, tundra: 25 },
    home: { cap: 'forest', a: 'marsh', b: 'hills', aRiver: true }, attrs: { str: 1, sta: 1, int: -1 },
    rulers: ['War-Speaker Zul\'jara', 'Bone-Chief Rakkan', 'Spirit-Mother Hesh', 'War-Speaker Vok\'tal', 'Bone-Chief Ishmara', 'Spirit-Father Ozzun', 'High Tusk Jinna', 'High Tusk Morrok'],
    forms: ['Jungle Thrones of', 'Tusk Clans of', 'Spirit Holds of', 'Green Dominion of'],
    places: ['Zan\'koro', 'Vashtal', 'Greenmaw', 'Kel\'jun', 'Rakkahar', 'Mossfang Isle', 'Tazuga', 'Junoth'],
    names: { first: ['Jara', 'Rakkan', 'Hesh', 'Voktal', 'Ishmara', 'Ozzun', 'Jinna', 'Morrok', 'Zekka', 'Tavi', 'Kozo', 'Rhuna', 'Vaji', 'Ulla'], last: ['Longtusk', 'of the Green Throne', 'Quickmend', 'Bonecharm', 'Highleap', 'Mossfang', 'Spiritcaller', 'Redtusk'] },
  },
  corvani: {
    classes: ['scout', 'thief'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Corvani', plural: 'Corvani', growth: 0.012, food: 0.85, bonus: { survey: -25, research: 1 },
    note: 'Crow-headed, feather-cloaked scholars of the high peaks who watch the land from above; surveys take a quarter less time and they gain +1 research in every field.',
    hab: { plains: 50, forest: 60, hills: 80, mountains: 85, marsh: 30, desert: 45, tundra: 35 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true, capStone: true }, attrs: { int: 1, wis: 1, str: -1 },
    rulers: ['Sun-Seer Kaw\'rith', 'Talon-Sage Ravessa', 'High Plume Ezhar', 'Sun-Seer Ithrae', 'Talon-Sage Corvid', 'High Plume Sorraka', 'Sky-Reader Iskar', 'Sky-Reader Mirrow'],
    forms: ['Spire Conclave of', 'Sunward Eyrie of', 'Feathered Council of', 'High Roosts of'],
    places: ['Skyreach', 'Kaw\'thar', 'Featherspire', 'Ravenmoor', 'Sunroost', 'Ezharan', 'Talonhold', 'Cloudcrest'],
    names: { first: ['Kawrith', 'Ravessa', 'Ezhar', 'Ithrae', 'Corvid', 'Sorraka', 'Iskar', 'Mirrow', 'Khee', 'Arrak', 'Sirri', 'Tavor', 'Quorra', 'Neshk'], last: ['Blackplume', 'of the High Spire', 'Sunwatcher', 'Keeneye', 'Stormwing', 'Inkfeather', 'Cloudborn', 'Farsight'] },
  },
  thurgar: {
    classes: ['warrior', 'scout'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Thurgar', plural: 'Thurgar', growth: 0.009, food: 1.6, bonus: { combat: 15, upkeep: 15 },
    note: 'Hulking, thick-hided giants of the uplands with bottomless appetites; their soldiers hit far harder (+15% combat) but cost more to keep (+15% army upkeep).',
    hab: { plains: 65, forest: 55, hills: 80, mountains: 70, marsh: 45, desert: 45, tundra: 50 },
    home: { cap: 'hills', a: 'plains', b: 'mountains', aRiver: true, capStone: true }, attrs: { str: 2, sta: 1, int: -1, cha: -1 },
    rulers: ['Great Belly Gorm', 'Gut-Queen Hraga', 'Boulder-King Ulfar', 'Great Belly Murga', 'Gut-King Draal', 'Boulder-Queen Skarra', 'Feast-Lord Bruk', 'Feast-Mother Olga'],
    forms: ['Great Feast of', 'Boulder Kingdom of', 'Gut-Holds of', 'Mountain Maw of'],
    places: ['Gormhold', 'Bellyrock', 'Grundmaw', 'Hraga\'s Table', 'Thudhollow', 'Ulfarstone', 'Meatmarket', 'Skarrapeak'],
    names: { first: ['Gorm', 'Hraga', 'Ulfar', 'Murga', 'Draal', 'Skarra', 'Bruk', 'Olga', 'Thud', 'Grenna', 'Hob', 'Marg', 'Krull', 'Besha'], last: ['Ironbelly', 'of the Great Feast', 'Boulderfist', 'Gutsplitter', 'Thickhide', 'Bonechewer', 'Stonejaw', 'Heavyhand'] },
  },
  skethari: {
    classes: ['thief', 'warrior'], // the two callings its first adventurers follow (the first founds the realm)
    label: 'Skethari', plural: 'Skethari', growth: 0.014, food: 0.9, bonus: { defence: 20, b_workshop: 15 },
    note: 'Many-legged spider-folk of deep caverns who weave silk and web their tunnels; garrisons hold far better (+20% defence) and workshops weaving silk yield +15%.',
    hab: { plains: 45, forest: 65, hills: 80, mountains: 75, marsh: 55, desert: 40, tundra: 30 },
    home: { cap: 'hills', a: 'forest', b: 'mountains', aRiver: true, capStone: true }, attrs: { dex: 1, int: 1, cha: -1 },
    rulers: ['Brood-Queen Ysskara', 'Web-Lord Teth\'rak', 'Silk-Mother Ankessa', 'Brood-King Vhizzar', 'Web-Lady Sythra', 'Silk-Father Krekkan', 'Deep Weaver Ith', 'Deep Weaver Nasskar'],
    forms: ['Silken Court of', 'Deep Brood of', 'Web-Kingdom of', 'Weaving Halls of'],
    places: ['Ysskarath', 'Silkdeep', 'Tethrakon', 'Webhollow', 'Ankess Vault', 'Gloomweave', 'Vhizzara', 'Threadmere'],
    names: { first: ['Ysskara', 'Tethrak', 'Ankessa', 'Vhizzar', 'Sythra', 'Krekkan', 'Ith', 'Nasskar', 'Zith', 'Akka', 'Sesserine', 'Krith', 'Avessa', 'Thrisk'], last: ['Silkweaver', 'of the Deep Brood', 'Eightfold', 'Webwarden', 'Gloomspinner', 'Threadfang', 'Darkcoil', 'Venomkin'] },
  },
};
export const ANCESTRY_ORDER = Object.keys(ANCESTRIES);
// Peoples whose wounds close fast: their heroes heal this many times as quickly.
export const REGEN = { vashkar: 2 };
// Peoples of the sea: more at home on any coast, their fleets fight better, and one of them aboard
// a voyage helps the ship through the sea's dangers.
export const SEA_FOLK = { naga: { coastHab: 15, fleet: 1.15, voyage: 1 } };
export const seaFolk = (ancestry) => SEA_FOLK[ancestry] || null;
// Peoples hardy against sickness: the share of the plague's dead they suffer (the Murrik shrug off half).
export const SICK_HARDY = { murrik: 0.5 };
export const sickShare = (civ) => SICK_HARDY[civ?.ancestry] ?? 1;

// ---- Terrain (ch. 3, 7, 8). Caps are district limits per province ----
export const TERRAIN = {
  plains:    { label: 'Plains',    move: 8,  farm: 4, forest: 1, quarry: 0 },
  forest:    { label: 'Forest',    move: 13, farm: 1, forest: 3, quarry: 0 },
  hills:     { label: 'Hills',     move: 15, farm: 1, forest: 1, quarry: 2 },
  mountains: { label: 'Mountains', move: 24, farm: 0, forest: 1, quarry: 3 },
  marsh:     { label: 'Marsh',     move: 20, farm: 1, forest: 1, quarry: 0 },
  // WGN-01: dry and frozen land of geography-first worlds (an oasis is a desert on a river)
  desert:    { label: 'Desert',    move: 16, farm: 0, forest: 0, quarry: 1 },
  tundra:    { label: 'Tundra',    move: 14, farm: 1, forest: 0, quarry: 0 },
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

// ---- INF-01: infrastructure belongs to the links between provinces, not to provinces (ch. 7).
// Every land adjacency has a level 0–5. Travel is a multiplier on the terrain's marching days,
// supply the throughput of the link, upkeep reference Gold per year. Links above level 1 that go
// unpaid for ten years lose a level. Level 5 needs the capability of a path.
export const INFRA = {
  names: ['Wilderness', 'Basic', 'Established', 'Developed', 'Advanced', 'Specialized'],
  forms: ['trails and natural crossings', 'dirt roads and wooden bridges', 'maintained roads and stone bridges',
    'paved roads, waystations and drainage', 'highways, canals and logistics depots', 'railways, leyroads or living roads'],
  travel: [1, 0.85, 0.7, 0.55, 0.4, 0.3],
  supply: [1, 1.5, 2, 3, 4, 6],
  upkeep: [0, 1, 2, 3, 4, 6],
  control: [0, 2, 4, 6, 8, 10],         // frontier control a link brings to the land it serves
  decayYears: 10,
  tech: [null, null, 'masonry', 'road_building', 'logistics', null],
  cost: [null, { gold: 20, timber: 20 }, { gold: 40, timber: 30, stone: 30 }, { gold: 80, timber: 30, stone: 60 },
    { gold: 150, timber: 40, stone: 100, iron: 20 }, { gold: 300, stone: 120, iron: 60 }],
  days: [0, 60, 120, 180, 270, 365],
  feature: { river: 1.25, pass: 1.5, strait: 1.5, sea: 2 },  // bridges, pass roads, ferries and packet routes cost more
  // settlement promotion (ch. 7 thresholds): the town's best links, by the tier it would become
  promotion: [null, null, { level: 1, count: 1 }, { level: 2, count: 1 }, { level: 3, count: 2 }, { level: 4, count: 2 }],
  specialized: [{ tech: 'manufactories', name: 'railway' }, { tech: 'arcane_theory', name: 'leyroad' }, { tech: 'heartwood_pact', name: 'living road' }],
};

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
    methods: {
      traditional: { label: 'Bronze smelting', in: { timber: 20 }, out: { iron: 40 }, ore: 'copper', tin: true },
      iron: { label: 'Iron smelting', in: { timber: 20 }, out: { iron: 50 }, ore: 'iron', needs: 'ironworking' },
    },
    desc: 'Digs ore and smelts metal, burning timber as fuel. Bronze needs a copper seam and tin (held, traded or bought); iron needs an iron seam and Ironworking.',
  },
  smithy: {
    label: 'Smithy', icon: '⚒', jobs: 300, upkeep: 2, days: 180, max: 2,
    cost: { gold: 50, stone: 10, iron: 10 },
    methods: {
      traditional: { label: 'Forging', in: { iron: 15, timber: 6 }, out: { equipment: 12 } },
      refined: { label: 'Refined forging', in: { iron: 15, timber: 6 }, out: { equipment: 16 }, needs: 'refined_metallurgy' },
    },
    desc: 'Turns metal and timber into tools and arms.',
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
    methods: { traditional: { label: 'Scholarship', in: { civgoods: 6 }, out: { scholars: 12 } } },
    desc: 'Scholars and copyists: 12 more scholars, shared among the four fields as the court directs.',
  },
};
// ---- Prototype C: industrial and magical institutions. `env` is annual influence
// pressure while staffed (ENV-01: ordinary staffed institution 1–2). ----
Object.assign(BUILDINGS, {
  colliery: {
    label: 'Colliery', icon: '⛏', jobs: 500, upkeep: 2, days: 240, needs: 'coal_prospecting', path: 'industrial',
    cost: { gold: 50, timber: 25, stone: 10 },
    methods: { traditional: { label: 'Pit mining', in: { timber: 5 }, out: { coal: 50 } } },
    env: { industrial: 1 },
    desc: 'Digs coal from a known seam. Spoil heaps and smoke: +1 Industrial a year.',
  },
  factory: {
    label: 'Manufactory', icon: '🏭', jobs: 600, upkeep: 4, days: 360, max: 1, needs: 'manufactories', needTier: 2, path: 'industrial',
    cost: { gold: 150, stone: 60, iron: 40, timber: 30 },
    methods: {
      traditional: { label: 'Goods line', in: { coal: 20, iron: 10, timber: 10 }, out: { civgoods: 140 } },
      arms: { label: 'Arms line', in: { coal: 15, iron: 25 }, out: { equipment: 40 } },
    },
    env: { industrial: 2 },
    desc: 'Coal-fired machinery: far more output per worker, and heavy pollution (+2 Industrial a year).',
  },
  grove: {
    label: 'Druidic grove', icon: '🌳', jobs: 200, upkeep: 2, days: 240, max: 1, needs: 'grove_rites', path: 'magical',
    cost: { gold: 60, civgoods: 20 },
    methods: { traditional: { label: 'Tending', in: { civgoods: 2 }, out: { nature: 1, supernatural: 2 } } },
    env: { verdant: 2 }, unityCost: 30,
    desc: 'A circle that nurtures the land (+2 Verdant a year). Verdant land feeds well but resists axe and plough, and spreads.',
  },
  ossuary: {
    label: 'Ossuary', icon: '⚱', jobs: 200, upkeep: 3, days: 300, max: 1, needs: 'death_lore', path: 'magical',
    cost: { gold: 80, stone: 30 },
    methods: { traditional: { label: 'Rites of the dead', in: { civgoods: 3 }, out: { supernatural: 3 } } },
    env: { deathly: 2 }, unityCost: 30,
    desc: 'A house of bones and soul-lore (+2 Deathly a year). Under a reanimation law it raises labourers from the remains of the dead.',
  },
  stud: {
    label: 'Horse runs', icon: '🐎', jobs: 100, upkeep: 1, days: 150, max: 2, needs: 'horse_breeding', special: true,
    cost: { gold: 40, timber: 20 },
    methods: { traditional: { label: 'Breeding', in: { food: 2500 }, out: { horses: 15 } } },
    desc: 'Paddocks and stud books on open grass (plains or hills): 15 horses a month for the cavalry.',
  },
  crystal: {
    label: 'Crystal delving', icon: '💎', jobs: 150, upkeep: 2, days: 200, needs: 'crystal_lore', special: true,
    cost: { gold: 60, stone: 20 },
    methods: { traditional: { label: 'Delving', in: { equipment: 1 }, out: { mana: 12 } } },
    desc: 'Cuts leyline crystals from a known vein: 12 mana a month for battle mages and crystal lenses.',
  },
});
BUILDINGS.ossuary.methods.harvest = { label: 'Soul harvest', in: { civgoods: 3 }, out: { supernatural: 1, essence: 10 }, needs: 'death_lore', env: { deathly: 3 } };
BUILDINGS.library.methods.lenses = { label: 'Crystal lenses', in: { civgoods: 6, mana: 4 }, out: { scholars: 21 }, needs: 'crystal_lore' };
// ---- Vertical slice institutions (20 building types in all) ----
Object.assign(BUILDINGS, {
  market: {
    label: 'Market hall', icon: '⚖', jobs: 300, upkeep: 1, days: 240, max: 1, needs: 'guild_charters', needTier: 2,
    cost: { gold: 60, stone: 15, timber: 15 },
    methods: { traditional: { label: 'Trading', in: { civgoods: 6 }, out: { gold: 14 } } },
    desc: 'Merchants, weights and tolls: turns civilian goods into gold.',
  },
  granary: {
    label: 'Granary', icon: '🏚', jobs: 100, upkeep: 1, days: 150, max: 1,
    cost: { gold: 40, stone: 20, timber: 20 },
    methods: { traditional: { label: 'Storage', in: {}, out: {} } },
    store: 1,
    desc: 'Dry stores: the realm may keep one more month of food before it rots, and spoilage falls.',
  },
  well: {
    label: 'Well', icon: '🪣', jobs: 50, upkeep: 1, days: 60, max: 2, free: true,
    cost: { gold: 20, stone: 10 },
    methods: { traditional: { label: 'Wells and cisterns', in: {}, out: {} } },
    desc: 'Deep wells and cisterns: +3,000 water a month for the town, whatever the river does (two at most; works, not districts: no building slot).',
  },
  aqueduct: {
    label: 'Aqueduct', icon: '🌉', jobs: 100, upkeep: 2, days: 300, max: 1, needs: 'masonry', free: true,
    cost: { gold: 80, stone: 80 },
    methods: { traditional: { label: 'Channel and arches', in: {}, out: {} } },
    desc: 'Brings water from the strongest neighbouring river: up to 8,000 a month, never more than 30% of its flow (what it takes, the river below lacks). Takes no building slot.',
  },
  walls: {
    label: 'Walls', icon: '🧱', jobs: 100, upkeep: 2, days: 360, max: 1, needs: 'fortification',
    cost: { gold: 60, stone: 80 },
    methods: { traditional: { label: 'Manned walls', in: {}, out: {} } },
    desc: 'Curtain walls and towers: the garrison counts half again, and sieges take longer.',
  },
  barracks: {
    label: 'Barracks', icon: '🛡', jobs: 200, upkeep: 2, days: 240, max: 1, needs: 'drill_regulations',
    cost: { gold: 60, stone: 20, timber: 20 },
    methods: { traditional: { label: 'Drill yard', in: { equipment: 1 }, out: {} } },
    desc: 'A drill yard and armoury: recruits join with 10 more experience (once per realm), military upkeep −5% each (up to three).',
  },
  courthouse: {
    label: 'Courthouse', icon: '🏛', jobs: 200, upkeep: 3, days: 300, max: 1, needs: 'civil_service',
    cost: { gold: 70, stone: 30 },
    methods: { traditional: { label: 'Assizes', in: { civgoods: 3 }, out: { authority: 1 } } },
    amenity: 3,
    desc: 'Royal justice: +1 Authority a month and a little local contentment.',
  },
  academy: {
    label: 'Arcane academy', icon: '✶', jobs: 250, upkeep: 4, days: 360, max: 1, needs: 'arcane_theory', needTier: 2,
    cost: { gold: 90, stone: 25, civgoods: 20 },
    methods: { traditional: { label: 'Ward study', in: { civgoods: 6 }, out: { supernatural: 6 } } },
    desc: 'Students of wards and sigils. Adds Supernatural research without feeding any environmental influence.',
  },
  infirmary: {
    label: 'Infirmary', icon: '✚', jobs: 150, upkeep: 2, days: 200, max: 1, needs: 'folk_remedies',
    cost: { gold: 50, stone: 10, timber: 10 },
    methods: { traditional: { label: 'Healing', in: { civgoods: 3 }, out: {} } },
    amenity: 4, growth: 10,
    desc: 'Healers and herb gardens: +10% growth and a little contentment in this province.',
  },
  watchtower: {
    label: 'Watchtower', icon: '🗼', jobs: 50, upkeep: 1, days: 120, max: 1,
    cost: { gold: 25, stone: 20, timber: 10 },
    methods: { traditional: { label: 'Watch', in: {}, out: {} } },
    desc: 'Beacons and sentries: nearby threats no longer frighten this province, and foreign agents here are noticed sooner.',
  },
});
BUILDINGS.workshop.methods.milled = { label: 'Milled crafts', in: { timber: 10, iron: 5 }, out: { civgoods: 55 }, needs: 'water_mills' };
BUILDINGS.smithy.methods.steel = { label: 'Steel forging', in: { iron: 18, timber: 8 }, out: { equipment: 22 }, needs: 'steel_making' };
BUILDINGS.mine.methods.coke = { label: 'Coke smelting', in: { coal: 15 }, out: { iron: 65 }, ore: 'iron', needs: 'blast_furnace', env: { industrial: 1 } };
BUILDINGS.farm.methods.arcane = { label: 'Arcane cultivation', in: { civgoods: 1 }, out: { food: 11000 }, needs: 'grove_rites', envNeeds: { verdant: 20 } };
BUILDINGS.forest.methods.living = { label: 'Living timber', in: {}, out: { timber: 80 }, needs: 'grove_rites', envNeeds: { verdant: 40 } };
export const BUILDING_ORDER = ['farm', 'forest', 'quarry', 'mine', 'smithy', 'workshop', 'temple', 'library', 'market', 'granary', 'well', 'aqueduct', 'courthouse', 'infirmary', 'watchtower', 'barracks', 'walls', 'academy', 'colliery', 'factory', 'grove', 'ossuary', 'stud', 'crystal'];

// ---- Economy fixtures (ch. 9, 29) ----
export const ECON = {
  workerShare: 0.4,            // eligible workers per civilian
  migrateShare: 0.1,           // share of a settlement's idle workers that move to unfilled jobs each month
  taxPerCivilian: 0.0042,      // ≈ +100 gold / month for 24,000 civilians
  civgoodsPerPerson: 0.0012,   // household living standard
  equipmentPer100Troops: 1,
  troopUpkeep: 0.03,           // gold per soldier per month (1,000 troops → 30)
  adminBase: 15, adminPerSettled: 2, adminPerFrontier: 1,
  officeExtraSlotUpkeep: 2,
  spoilage: 0.006,             // monthly food spoilage share of stock
  starvation: 0.03,            // monthly deaths per unit of unmet food fraction
  baseResearch: 6,             // per field from the capital's ordinary institutions (24 scholars shared by four fields)
  baseUnity: 2,
  legitimacyBase: 70,
};

// External merchants (a stand-in for the ch. 13 market until Prototype D adds trade).
export const MARKET = {
  ref: { food: 0.004, timber: 1.0, stone: 1.2, iron: 2.0, equipment: 5.0, civgoods: 2.5, coal: 1.4, horses: 4.0, mana: 6.0, essence: 6.0 },
  buyMult: 1.5, sellMult: 0.6,
  monthlyLimit: { food: 20000, timber: 80, stone: 80, iron: 60, equipment: 40, civgoods: 60, coal: 60, horses: 30, mana: 20, essence: 20 },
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
  crop_rotation:       { field: 'nature', cost: 120, label: 'Crop rotation', effect: 'Farms may switch to the Improved method: 9,000 food for 3 equipment a month.' },
  public_archives:     { field: 'society', cost: 120, label: 'Public archives', effect: 'Libraries keep records: each staffed library keeps 6 more scholars.' },
  road_building:       { field: 'society', cost: 300, label: 'Road building', req: ['public_archives'], effect: 'Frontier provinces next to connected land aim for 80 control instead of 70.' },
  irrigation:          { field: 'nature', cost: 300, label: 'Irrigation management', req: ['crop_rotation'], effect: '+1 farm district in river provinces.' },
  frontier_law:        { field: 'society', cost: 300, label: 'Frontier law', req: ['public_archives'], effect: 'Charter offices hold 2 more load before overextension.' },
  drill_regulations:   { field: 'society', cost: 300, label: 'Drill regulations', req: ['public_archives'], effect: 'Written drill: recruits join regiments with 45 experience instead of 25.' },
  // Engineering
  ironworking:         { field: 'engineering', cost: 300, label: 'Ironworking', effect: 'Mines may smelt iron seams: 50 metal from 20 timber, and no tin needed.' },
  refined_metallurgy:  { field: 'engineering', cost: 300, label: 'Refined metallurgy', effect: 'Smithies may use Refined forging: 16 equipment from the same inputs.' },
  surveying_tools:     { field: 'engineering', cost: 120, label: 'Surveying instruments', effect: 'Surveys take 25 days instead of 45.' },
  masonry:             { field: 'engineering', cost: 120, label: 'Masonry', effect: '+1 quarry district in hills and mountains.' },
  deep_excavation:     { field: 'nature', cost: 300, label: 'Deep excavation', req: ['surveying_tools'], effect: 'Re-surveying hills and mountains can find deep iron seams.' },
  mechanical_principles: { field: 'engineering', cost: 300, label: 'Mechanical principles', req: ['masonry'], effect: 'Gears, cranks and pumps: the foundation of the industrial path.' },
  // Industrial path (Prototype C)
  coal_prospecting:    { field: 'engineering', cost: 300, label: 'Coal prospecting', req: ['mechanical_principles'], path: 'industrial', effect: 'Coal seams in surveyed land are recognised; collieries can be dug (50 coal a month).' },
  blast_furnace:       { field: 'engineering', cost: 720, label: 'Blast furnaces', req: ['coal_prospecting', 'ironworking'], path: 'industrial', effect: 'Mines on iron seams may use Coke smelting: 65 metal from 15 coal, no timber. Adds Industrial pressure.' },
  manufactories:       { field: 'engineering', cost: 720, label: 'Manufactories', req: ['blast_furnace'], path: 'industrial', effect: 'Towns may build a Manufactory: 140 civilian goods (or 40 equipment) a month from coal and iron, with 600 workers.' },
  // Mysticism — Age I: no reliable magic, only folklore and inquiry
  horse_breeding:      { field: 'nature', cost: 120, label: 'Horse breeding', effect: 'Stud books: towns on plains and hills may keep Horse runs (15 horses a month). Cavalry needs horses: 20–30 for every 100 riders.' },
  crystal_lore:        { field: 'supernatural', cost: 300, label: 'Crystal lore', req: ['systematic_inquiry'], effect: 'Leyline crystals in surveyed land are recognised: Crystal delvings (12 mana a month), Battle mages, and Crystal lenses for libraries.' },
  systematic_inquiry:  { field: 'supernatural', cost: 120, label: 'Systematic inquiry', effect: 'Surveys document anomalies instead of dismissing them as old stones.' },
  folk_remedies:       { field: 'nature', cost: 120, label: 'Folk remedies', effect: 'Famine deaths are halved while herbalists are funded.' },
  star_calendars:      { field: 'nature', cost: 300, label: 'Star calendars', effect: 'Harvest timing halves food spoilage.' },
  ruin_lore:           { field: 'supernatural', cost: 300, label: 'Ruin lore', req: ['systematic_inquiry'], effect: 'Old sites are catalogued: surveyors recognise what kind of ruin they have found.' },
  // Magical path (Prototype C): dormant until the realm finds actual evidence (ch. 12).
  grove_rites:         { field: 'supernatural', cost: 300, label: 'Grove rites', evidence: 'verdant', path: 'magical', bonus: { luck: 5 }, effect: 'Nature communion: +5 Fortune. Build a Druidic grove. Farms on Verdant land (20+) may use Arcane cultivation: 11,000 food.' },
  death_lore:          { field: 'supernatural', cost: 300, label: 'Death lore', evidence: 'deathly', path: 'magical', effect: 'Necromancy: build an Ossuary, a house of bones and soul-lore.' },
  reanimation:         { field: 'supernatural', cost: 720, label: 'Reanimation', req: ['death_lore'], path: 'magical', effect: 'The dead can be raised as labourers, if the realm permits it by law. They need no food and never tire.' },
};

// ---- Vertical slice techniques (GDD ch. 29: 40–60 technologies). `bonus` entries are standing
// effects read through bonus.js; buildings and methods name their technique in `needs`.
Object.assign(TECHS, {
  // Society: administration, law and diplomacy
  civil_service:       { field: 'society', cost: 300, label: 'Civil service', req: ['public_archives'], bonus: { authority: 0.5 }, effect: 'Salaried clerks and seals: +0.5 Authority a month. Courthouses can be built.' },
  census_rolls:        { field: 'society', cost: 300, label: 'Census rolls', req: ['public_archives'], bonus: { tax: 6 }, effect: 'Every household counted: +6% taxes.' },
  guild_charters:      { field: 'society', cost: 300, label: 'Guild charters', req: ['crop_rotation'], effect: 'Chartered guilds: towns may build a Market hall that turns civilian goods into gold.' },
  diplomatic_corps:    { field: 'society', cost: 300, label: 'Diplomatic corps', req: ['public_archives'], bonus: { opinion: 5, diploCap: 1 }, effect: 'Resident envoys: other courts think better of you (+5), one more treaty, and companies may open secret talks.' },
  poor_relief:         { field: 'society', cost: 300, label: 'Poor relief', req: ['census_rolls'], bonus: { happiness: 3 }, effect: 'Parish relief for the destitute: +3 happiness everywhere.' },
  imperial_administration: { field: 'society', cost: 720, label: 'Imperial administration', req: ['civil_service', 'road_building'], bonus: { control: 10, authority: 0.5 }, effect: 'Governors and circuits: frontier land aims for 10 more control, +0.5 Authority a month. A realm may proclaim the Eternal Empire.' },
  logistics:           { field: 'society', cost: 300, label: 'Military logistics', req: ['road_building'], bonus: { march: -15 }, effect: 'Depots and wagon trains: armies march 15% faster.' },
  professional_regiments: { field: 'society', cost: 720, label: 'Professional regiments', req: ['drill_regulations'], bonus: { upkeep: -20, recruitExp: 10 }, effect: 'Long-service soldiers: military upkeep −20%, recruits join with 10 more experience.' },
  // Engineering: craft, fortification and Martial Mastery
  water_mills:         { field: 'engineering', cost: 120, label: 'Water mills', effect: 'Workshops may use Milled crafts: 55 civilian goods from the same inputs.' },
  fortification:       { field: 'engineering', cost: 300, label: 'Fortification', req: ['masonry'], effect: 'Stone curtain walls: settlements may build Walls (garrison ×1.5, sieges take longer).' },
  cartography:         { field: 'nature', cost: 300, label: 'Cartography', req: ['surveying_tools'], bonus: { survey: -20 }, effect: 'Measured maps: surveys take 20% less time.' },
  steel_making:        { field: 'engineering', cost: 720, label: 'Steel making', req: ['refined_metallurgy', 'ironworking'], bonus: { combat: 5 }, effect: 'Crucible steel: smithies may use Steel forging (22 equipment), and blades hold their edge (+5% combat).' },
  plate_armour:        { field: 'engineering', cost: 720, label: 'Plate armour', req: ['steel_making'], bonus: { combat: 12 }, effect: 'Full harness for the line: +12% combat strength.' },
  siege_engineering:   { field: 'engineering', cost: 720, label: 'Siege engineering', req: ['fortification', 'mechanical_principles'], bonus: { siege: 30 }, effect: 'Trebuchets and saps: sieges progress 30% faster.' },
  longbows:            { field: 'engineering', cost: 300, label: 'Longbows', req: ['drill_regulations'], bonus: { defence: 10 }, effect: 'Yew bows and trained archers: garrisons hold 10% stronger.' },
  // Mysticism: arcane wards, necromancy and nature communion
  astronomy:           { field: 'nature', cost: 300, label: 'Astronomy', req: ['star_calendars'], bonus: { research: 1.5 }, effect: 'Observatories and tables: +1.5 research work in every field.' },
  arcane_theory:       { field: 'supernatural', cost: 300, label: 'Arcane theory', req: ['ruin_lore'], effect: 'The grammar of wards: towns may found an Arcane academy, and your mages can cast Dispel and Arcane Insight.' },
  warding_circles:     { field: 'supernatural', cost: 720, label: 'Warding circles', req: ['arcane_theory'], effect: 'Circles of protection: the Weeping Forest can be warded, and your living people resist the rites of the Long Night.' },
  soul_binding:        { field: 'supernatural', cost: 720, label: 'Soul binding', req: ['reanimation'], path: 'magical', effect: 'Bound souls do not fade: ossuaries raise twice as many. A deathless realm may begin the End of Mortality.' },
  alchemy:             { field: 'nature', cost: 300, label: 'Alchemy', req: ['folk_remedies', 'public_archives'], effect: 'Writing turned on strange materials: medicines, preserves, dyes and refining. Alchemists may join your hall and serve at court.' },
  heartwood_pact:      { field: 'supernatural', cost: 720, label: 'Heartwood pact', req: ['grove_rites'], path: 'magical', bonus: { growth: 8, luck: 5 }, effect: 'A compact with the old woods: +8% population growth and +5 Fortune.' },
});

// ---- Hidden branches of knowledge (EKP). Each branch stays out of sight until the realm finds it
// (evidence: a barrow field, a grove, a priesthood, a precursor mechanism, a ward-stone, leyline
// crystal). Finding a branch opens its first technique; deeper ones need their own prerequisites.
// Studying a branch never commits the realm to it: necromancy can be learned only to fight the dead.
export const BRANCHES = {
  deathly: { label: 'Necromancy', hint: 'Old tales say the dead do not lie quiet in some barrows.', how: 'a barrow field or land touched by death' },
  verdant: { label: 'Druidism', hint: 'Foresters speak of groves where the trees seem to listen.', how: 'an ancient grove or verdant land' },
  divine: { label: 'Divine magic', hint: 'Your priests pray; whether anything answers is not yet known.', how: 'two temples and a priest or paladin in your hall, or Ward lore' },
  machine: { label: 'Ancient machinery', hint: 'Smiths whisper of gears in the ruins finer than any they can make.', how: 'precursor gearing found in a ruin' },
  leyline: { label: 'Elemental magic', hint: 'Some stones are warm in winter, and lightning strikes the same hills.', how: 'leyline crystal recognised in your land' },
  planar: { label: 'Beyond the Veil', hint: 'Certain standing stones hum at dusk, as if something pressed against them.', how: 'Ward lore or a ward-stone of the Sundering' },
  draconic: { label: 'Draconic studies', hint: 'Shepherds in the high country tell of scorched pastures and a shadow over the valley.', how: 'fighting a wyrm: the soldiers bring back scales, membrane and the measure of its breath' },
};
Object.assign(TECHS, {
  // ordinary study the activities of a realm draw toward
  navigation:        { field: 'nature', cost: 300, label: 'Navigation', req: ['cartography'], bonus: { portGold: 2, march: -5 }, effect: 'Pilots, charts and lodestones: +2 gold a month from each port, armies march 5% faster.' },
  field_surgery:     { field: 'nature', cost: 300, label: 'Field surgery', req: ['folk_remedies', 'drill_regulations'], bonus: { combat: 4 }, effect: 'Barber-surgeons with the regiments: the wounded return to the line, +4% combat strength.' },
  // Necromancy: understood, the dead can also be laid to rest
  grave_wardens:     { field: 'supernatural', cost: 300, label: 'Grave wardens', req: ['death_lore'], branch: 'deathly', bonus: { defence: 8 }, effect: 'Necromancy learned to unbind the dead: wardens can consecrate a barrow of the Long Night without a temple, and garrisons hold 8% stronger.' },
  // Druidism: the living land, toward living cities
  herbalism:         { field: 'nature', cost: 300, label: 'Druidic herbalism', req: ['grove_rites'], branch: 'verdant', path: 'magical', bonus: { growth: 3, happiness: 2 }, effect: 'Druids teach the herb-lore of the groves: +3% population growth and +2 happiness.' },
  living_timber:     { field: 'nature', cost: 720, label: 'Living timber', req: ['heartwood_pact'], branch: 'verdant', path: 'magical', bonus: { b_forest: 40, buildUpkeep: -10, luck: 3 }, effect: '+3 Fortune. Halls grown rather than built: forest camps yield 40% more and buildings cost 10% less upkeep. The beginning of living cities.' },
  // Divine magic: liturgy, sacred orders and consecrated ground
  // Demonology: pacts with the demon lords beyond the Veil, and the exorcists who answer them
  rift_lore:         { field: 'supernatural', cost: 720, label: 'Rift lore', req: ['veil_studies'], branch: 'planar', path: 'magical', effect: 'Something answers from beyond the Veil. A pact with a demon lord: Brimfire, Open the Vessels, Whispers in the Dark, and the Possessed.' },
  exorcism:          { field: 'supernatural', cost: 720, label: 'Exorcism', req: ['liturgy', 'warding_circles'], branch: 'divine', path: 'magical', bonus: { defence: 3, luck: 2 }, effect: '+2 Fortune. The rites that drive demons out: cast Cleanse the Taint and Banish. Ashen land heals faster in your realm.' },
  // Cryomancy: frost, which answers freely in winter and on cold land
  cryomancy:         { field: 'supernatural', cost: 300, label: 'Cryomancy', req: ['systematic_inquiry'], path: 'magical', effect: 'Frost magic, free in winter and on cold land: Frostbite, Ice Road and Winter Stores.' },
  deep_winter:       { field: 'supernatural', cost: 720, label: 'Deep winter', req: ['cryomancy', 'stormcalling'], branch: 'leyline', path: 'magical', effect: 'Winter out of season: cast Deep Winter on an enemy town and the land around it.' },
  // Pyromancy: fire fed with timber, and the future read in the flames
  spellweaving:      { field: 'supernatural', cost: 720, label: 'Spellweaving', req: ['arcane_theory', 'crystal_lore'], path: 'magical', effect: 'Magic turned on magic: cast Siphon (drain an enemy\'s mana) and Unweave (silence an enemy court\'s spells).' },
  pyromancy:         { field: 'supernatural', cost: 300, label: 'Pyromancy', req: ['systematic_inquiry'], path: 'magical', effect: 'Fire magic fed with timber, not crystals: Read the Flames and Scorched Earth. A Drakari court needs a quarter less wood.' },
  inferno_lore:      { field: 'supernatural', cost: 720, label: 'Inferno lore', req: ['pyromancy', 'elemental_binding'], branch: 'leyline', path: 'magical', effect: 'Great fires: Wall of Fire and Conflagration.' },
  // Haruspicy: gut magic, the future read in the entrails of the sacrifice
  haruspicy:         { field: 'supernatural', cost: 300, label: 'Haruspicy', req: ['systematic_inquiry', 'horse_breeding'], path: 'magical', effect: 'The haruspices read the future in the livers of sacrificed beasts: cast Read the Entrails and Omen of Battle (paid in food, not crystals).' },
  blood_augury:      { field: 'supernatural', cost: 720, label: 'Blood augury', req: ['haruspicy', 'death_lore'], branch: 'deathly', path: 'magical', effect: 'The forbidden rite: cast The Great Sacrifice. Omens of Battle come out good more often (85%).' },
  liturgy:           { field: 'supernatural', cost: 300, label: 'Liturgy of the answered prayer', evidence: 'divine', branch: 'divine', path: 'magical', bonus: { unity: 1, legit: 5, luck: 5 }, effect: 'Prayer that is answered: +1 Unity a month, +5 legitimacy and +5 Fortune.' },
  sacred_orders:     { field: 'society', cost: 720, label: 'Sacred orders', req: ['liturgy', 'drill_regulations'], branch: 'divine', path: 'magical', bonus: { combat: 6, recruitExp: 10, luck: 3 }, effect: '+3 Fortune. Knightly orders sworn to the faith: +6% combat strength, recruits join with 10 more experience.' },
  consecration:      { field: 'supernatural', cost: 720, label: 'Consecration', req: ['liturgy'], branch: 'divine', path: 'magical', bonus: { b_temple: 40, happiness: 2, luck: 5 }, effect: '+5 Fortune. Ground made holy: temples give 40% more, +2 happiness.' },
  // Ancient machinery: from precursor gearing to automata
  clockwork:         { field: 'engineering', cost: 300, label: 'Clockwork', evidence: 'machine', branch: 'machine', path: 'industrial', bonus: { b_workshop: 20 }, effect: 'The precursors\' gearing understood and copied: workshops yield 20% more.' },
  automata:          { field: 'engineering', cost: 720, label: 'Automata', req: ['clockwork', 'mechanical_principles'], branch: 'machine', path: 'industrial', bonus: { b_mine: 25, b_smithy: 15 }, effect: 'Bronze automata work the deep seams and the bellows: mines yield 25% more, smithies 15%.' },
  // Elemental magic: the leylines bound
  elemental_binding: { field: 'supernatural', cost: 300, label: 'Elemental binding', evidence: 'leyline', branch: 'leyline', path: 'magical', bonus: { b_crystal: 30 }, effect: 'The forces in leyline crystal bound to a purpose: crystal delvings yield 30% more.' },
  stormcalling:      { field: 'supernatural', cost: 720, label: 'Stormcalling', req: ['elemental_binding', 'arcane_theory'], branch: 'leyline', path: 'magical', bonus: { siege: 20, combat: 3 }, effect: 'Lightning called down on walls and lines: sieges 20% faster, +3% combat strength.' },
  // Beyond the Veil: planar knowledge
  veil_studies:      { field: 'supernatural', cost: 720, label: 'Veil studies', evidence: 'planar', branch: 'planar', path: 'magical', bonus: { research: 2 }, effect: 'What presses against the ward-stones, measured: +2 research work in every field.' },
  planar_paths:      { field: 'engineering', cost: 720, label: 'Planar paths', req: ['veil_studies', 'astronomy'], branch: 'planar', path: 'magical', bonus: { march: -15, survey: -20 }, effect: 'Short ways between places that should be far apart: armies march 15% faster and surveys take 20% less time.' },
  // ---- interdisciplinary study (v1.8): one primary field, knowledge drawn from others ----
  public_health:     { field: 'society', cost: 720, label: 'Public health', req: ['poor_relief', 'folk_remedies'], bonus: { growth: 4, happiness: 1 }, effect: 'Society and Natural Philosophy: parish physicians, clean wells and quarantine: +4% population growth, +1 happiness.' },
  selective_breeding:{ field: 'nature', cost: 300, label: 'Selective breeding', req: ['horse_breeding', 'crop_rotation'], bonus: { b_stud: 30, b_farm: 5 }, effect: 'Stud books and seed stock kept by lineage: horse runs breed 30% more, farms yield 5% more.' },
  comparative_anatomy:{ field: 'nature', cost: 300, label: 'Comparative anatomy', req: ['field_surgery'], effect: 'Surgeons dissect what the soldiers kill: troops sent against beasts and monsters know where they bleed and lose a third fewer.' },
  mechanized_agriculture: { field: 'engineering', cost: 720, label: 'Mechanized agriculture', req: ['water_mills', 'irrigation'], bonus: { b_farm: 12 }, effect: 'Engineering and Natural Philosophy: seed drills, mill-driven threshing and sluices: farms yield 12% more.' },
  enchanted_machinery: { field: 'engineering', cost: 720, label: 'Enchanted machinery', req: ['automata', 'crystal_lore'], branch: 'machine', bonus: { b_workshop: 15, b_crystal: 15, b_factory: 10 }, effect: 'Engineering and the Supernatural: crystal-driven gearing, the beginning of magitech: workshops +15%, crystal delvings +15%, manufactories +10%.' },
  biomancy:          { field: 'nature', cost: 720, label: 'Biomancy', req: ['field_surgery', 'heartwood_pact'], branch: 'verdant', bonus: { growth: 4, combat: 2 }, effect: 'Natural Philosophy and the Supernatural: flesh coaxed to mend as the groves do: +4% population growth, +2% combat strength.' },
  // ---- the dragon line: one capability, three routes with different consequences ----
  draconic_anatomy:  { field: 'nature', cost: 300, label: 'Draconic anatomy', evidence: 'draconic', branch: 'draconic', effect: 'What the soldiers brought back, studied: missile troops fighting a wyrm aim for the wing membranes and tear its flight down far sooner.' },
  dragon_husbandry:  { field: 'nature', cost: 720, label: 'Dragon husbandry', req: ['draconic_anatomy', 'selective_breeding'], branch: 'draconic', effect: 'Nesting sanctuaries: wyrmlings reared from eggs, fed and bred. Draconic Ascension costs half its food.' },
  flight_harness:    { field: 'engineering', cost: 720, label: 'Flight harness', req: ['draconic_anatomy', 'steel_making'], branch: 'draconic', bonus: { survey: -25 }, effect: 'Saddles, girths and steel-shod harness for flight: scouts survey from the air, 25% faster.' },
  draconic_communion:{ field: 'supernatural', cost: 720, label: 'Draconic communion', req: ['draconic_anatomy', 'grove_rites'], branch: 'draconic', bonus: { unity: 1 }, effect: 'A bond of minds offered and accepted: dragons that choose their riders. +1 Unity a month.' },
  draconic_binding:  { field: 'supernatural', cost: 720, label: 'Draconic binding', req: ['draconic_anatomy'], reqAny: [['soul_binding'], ['elemental_binding']], branch: 'draconic', bonus: { opinion: -10, authority: 0.5 }, effect: 'Dragons held by sigil and chain: obedient and resentful. Other courts are appalled (opinion −10); +0.5 Authority a month.' },
  dragon_rider_orders: { field: 'society', cost: 720, label: 'Dragon Rider Orders', req: ['drill_regulations'], reqAny: [['flight_harness', 'dragon_husbandry'], ['draconic_communion'], ['draconic_binding']], branch: 'draconic', effect: 'Rider training and an aerial doctrine: armies may field Dragon riders, who can strike a wyrm in the air. Reached by husbandry and harness, by communion, or by binding.' },
});
// ---- ASP-5: the expanded catalogue. Later study, and milestones (`milestone: true`): techniques that
// change how the realm is played, not only how much it yields. Each milestone's capability is
// wired where it acts (diffusion, credit, reigns, great works, spells, maps); see catalogue.js.
Object.assign(TECHS, {
  // Society
  written_law:       { field: 'society', cost: 120, label: 'Written law', bonus: { legit: 5, control: 5 }, effect: 'Formal legal codes cut in stone: +5 legitimacy, frontier land aims for 5 more control.' },
  printing_press:    { field: 'society', cost: 720, label: 'Printing press', req: ['public_archives', 'water_mills'], milestone: true, bonus: { research: 1.5 }, effect: 'Movable type: +1.5 research work in every field, and knowledge crosses borders a quarter faster to you and a quarter faster from you.' },
  central_banking:   { field: 'society', cost: 720, label: 'Central banking', req: ['guild_charters', 'census_rolls'], milestone: true, bonus: { tax: 4 }, effect: 'A bank of the realm: +4% taxes, loans cost 0.2% a month less, and the realm may owe half again as much.' },
  chartered_companies: { field: 'society', cost: 720, label: 'Chartered companies', req: ['guild_charters', 'navigation'], bonus: { portGold: 3, tax: 3, b_market: 15 }, effect: 'Merchant companies with royal charters: +3 gold from each port, +3% taxes, market halls yield 15% more.' },
  public_education:  { field: 'society', cost: 720, label: 'Public education', req: ['printing_press', 'poor_relief'], bonus: { research: 2, recruitExp: 5, b_library: 20 }, effect: 'Parish schools in every town: +2 research work in every field, libraries yield 20% more, recruits join with 5 more experience.' },
  international_law: { field: 'society', cost: 1200, label: 'International law', req: ['diplomatic_corps', 'printing_press'], milestone: true, bonus: { diploCap: 2, opinion: 5 }, effect: 'Treaties written as law between nations: two more treaties, other courts think better of you (+5), and sanctions against you are lifted a third sooner.' },
  constitutional_government: { field: 'society', cost: 1200, label: 'Constitutional government', req: ['imperial_administration', 'printing_press'], milestone: true, bonus: { legit: 10, happiness: 3, tax: 4 }, effect: 'Power written down and divided: +10 legitimacy, +3 happiness, +4% taxes, and the realm never falls into a succession crisis from a weak claim.' },
  // Natural Philosophy
  epidemiology:      { field: 'nature', cost: 720, label: 'Epidemiology', req: ['public_health'], milestone: true, bonus: { growth: 3 }, effect: 'Disease traced and contained: +3% population growth, and plague (a Plague Spire\'s breath among it) kills half as many of your people.' },
  geology:           { field: 'nature', cost: 300, label: 'Geology', req: ['deep_excavation'], bonus: { b_mine: 15, b_quarry: 15 }, effect: 'Strata read like pages: mines and quarries yield 15% more.' },
  advanced_ecology:  { field: 'nature', cost: 720, label: 'Advanced ecology', req: ['selective_breeding', 'star_calendars'], bonus: { b_farm: 8, b_forest: 15, happiness: 1 }, effect: 'Land kept in balance: farms yield 8% more, forest camps 15%, +1 happiness.' },
  // Engineering
  hydraulic_engineering: { field: 'engineering', cost: 720, label: 'Hydraulic engineering', req: ['irrigation', 'masonry'], bonus: { b_farm: 8, growth: 2 }, effect: 'Dams, sluices and cisterns: farms yield 8% more, +2% population growth.' },
  advanced_shipbuilding: { field: 'engineering', cost: 720, label: 'Advanced shipbuilding', req: ['navigation', 'refined_metallurgy'], bonus: { portGold: 3, march: -5 }, effect: 'Carvel hulls and stern rudders: +3 gold from each port, armies march 5% faster.' },
  gunpowder:         { field: 'engineering', cost: 1200, label: 'Gunpowder', req: ['steel_making', 'alchemy'], milestone: true, bonus: { siege: 40, combat: 6, defence: 10 }, effect: 'The alchemists\' black powder: cannon breach walls (sieges 40% faster), +6% combat, garrisons hold 10% stronger, and Musketeers can be raised without manufactories.' },
  scatterguns:       { field: 'engineering', cost: 840, label: 'Scatterguns', req: ['manufactories'], path: 'industrial', effect: 'Short barrels bored by the manufactories, loaded with a handful of shot: an industrial realm can raise Shotgunners, the terror of a breach, a street or a charge.' },
  marksman_rifles:   { field: 'engineering', cost: 1320, label: 'Marksman rifles', req: ['steam_power'], path: 'industrial', effect: 'Machine-cut rifling and ground-glass sights: an industrial realm can raise Sharpshooters, who shoot the enemy\'s officers before the lines meet.' },
  steam_power:       { field: 'engineering', cost: 1200, label: 'Steam power', req: ['manufactories'], path: 'industrial', milestone: true, bonus: { b_factory: 30, b_mine: 15, b_colliery: 20 }, effect: 'Engines that never tire: manufactories yield 30% more, mines 15%, collieries 20%. The age of machines begins.' },
  rail_transport:    { field: 'engineering', cost: 1440, label: 'Rail transport', req: ['steam_power', 'road_building'], path: 'industrial', milestone: true, bonus: { march: -25, control: 10 }, effect: 'Iron roads: armies march 25% faster and frontier land aims for 10 more control. Mobilisation is counted in days.' },
  aeronautics:       { field: 'engineering', cost: 1440, label: 'Aeronautics', req: ['astronomy'], reqAny: [['steam_power'], ['enchanted_machinery'], ['flight_harness']], milestone: true, bonus: { survey: -40, march: -10 }, effect: 'Airships: surveys take 40% less time, armies march 10% faster, and each season the airships chart a stretch of the unknown world beyond your maps.' },
  // The Supernatural
  leyline_theory:    { field: 'supernatural', cost: 300, label: 'Leyline theory', req: ['crystal_lore'], bonus: { b_crystal: 20, research: 0.5 }, effect: 'The lines between the crystals mapped: crystal delvings yield 20% more, +0.5 research work in every field.' },
  arcane_communication: { field: 'supernatural', cost: 720, label: 'Arcane communication', req: ['leyline_theory', 'civil_service'], bonus: { authority: 0.5, control: 10, diploCap: 1 }, effect: 'Speaking-stones in every hall: +0.5 Authority a month, frontier land aims for 10 more control, one more treaty.' },
  ritual_architecture: { field: 'supernatural', cost: 720, label: 'Ritual architecture', req: ['leyline_theory', 'masonry'], milestone: true, bonus: { b_academy: 15, b_temple: 15 }, effect: 'Buildings laid on the leylines: academies and temples yield 15% more, and great works rise a third faster.' },
  magical_metallurgy: { field: 'supernatural', cost: 720, label: 'Magical metallurgy', req: ['crystal_lore', 'steel_making'], bonus: { combat: 8, b_smithy: 10 }, effect: 'Crystal quenched into steel: enchanted blades and mail, +8% combat strength, smithies yield 10% more.' },
  spatial_manipulation: { field: 'supernatural', cost: 1200, label: 'Spatial manipulation', req: ['arcane_theory'], reqAny: [['planar_paths'], ['leyline_theory']], path: 'magical', milestone: true, bonus: { march: -20 }, effect: 'Space folded at will: armies march 20% faster, and an Arcane Gateway recharges in half the time.' },
  planar_summoning:  { field: 'supernatural', cost: 1200, label: 'Planar summoning', req: ['veil_studies'], branch: 'planar', path: 'magical', milestone: true, effect: 'Entities called from beyond the Veil: the spell Summon the Host binds a host of spirits to one of your armies.' },
  mastery_of_mortality: { field: 'supernatural', cost: 1200, label: 'Mastery of mortality', reqAny: [['soul_binding'], ['biomancy'], ['consecration']], path: 'magical', milestone: true, bonus: { growth: 2, legit: 5 }, effect: 'Life prolonged by art: rulers live a third longer, +2% population growth, +5 legitimacy.' },
  reality_weaving:   { field: 'supernatural', cost: 1440, label: 'Reality weaving', req: ['spatial_manipulation', 'elemental_binding'], path: 'magical', milestone: true, effect: 'The world\'s weave unpicked and rewoven: the spell Weave the Land makes a town\'s fields richer for good and undoes curses laid on it.' },
});
// ASP-11: hybrid techniques, where two fields meet. None is offered in the ordinary way: a realm that
// knows both parents sees the connection (hybrids.js) and may study it as a discovery. They reward
// unusual realms: the forge-lord who also binds the elements, the druid-king who rotates crops.
Object.assign(TECHS, {
  living_fields:      { field: 'nature', cost: 240, label: 'Living fields', hybrid: ['crop_rotation', 'grove_rites'], discovered: true, bonus: { b_farm: 15, growth: 2 }, effect: 'Agriculture meets druidism: fields that tend themselves. Farms +15%, growth +2%.' },
  miraculous_healing: { field: 'nature', cost: 480, label: 'Miraculous healing', hybrid: ['field_surgery', 'liturgy'], discovered: true, bonus: { happiness: 2, growth: 3, recruitExp: 5 }, effect: 'Medicine meets divine magic: surgeons who pray, and are answered. +2 happiness, +3% growth, recruits +5 experience (the wounded return).' },
  intelligence_web:   { field: 'society', cost: 480, label: 'The seeing web', hybrid: ['civil_service', 'crystal_lore'], discovered: true, bonus: { opsDc: -1, survey: -20 }, effect: 'Government meets divination: clerks who read crystals. Your operations are easier (−1 DC) and surveys take 20% less time.' },
  homunculi:          { field: 'nature', cost: 900, label: 'Homunculi', hybrid: ['comparative_anatomy', 'magical_metallurgy'], discovered: true, bonus: { b_workshop: 15, research: 0.5 }, effect: 'Biology meets transmutation: small made servants. Workshops +15%, +0.5 research.' },
  celestial_rites:    { field: 'supernatural', cost: 480, label: 'Celestial rites', hybrid: ['astronomy', 'leyline_theory'], discovered: true, bonus: { unity: 1, research: 0.5 }, effect: 'Astronomy meets the leylines: rites timed to the stars. +1 Unity a month, +0.5 research.' },
  antimagic_plate:    { field: 'engineering', cost: 1000, label: 'Antimagic plate', hybrid: ['plate_armour', 'warding_circles'], discovered: true, bonus: { combat: 4, defence: 10 }, effect: 'Metallurgy meets abjuration: armour warded against spells. +4% combat, garrisons +10%.' },
  bone_engines:       { field: 'engineering', cost: 700, label: 'Bone engines', hybrid: ['clockwork', 'reanimation'], discovered: true, bonus: { upkeep: -8, b_mine: 15 }, effect: 'Clockwork meets necromancy: machines with dead hands. Military upkeep −8%, mines +15%.' },
  soul_furnaces:      { field: 'engineering', cost: 1400, label: 'Soul furnaces', hybrid: ['manufactories', 'soul_binding'], discovered: true, bonus: { b_factory: 30, b_workshop: 10, happiness: -1 }, effect: 'Engineering meets necromancy: furnaces fed with bound souls. Factories +30%, workshops +10%; the people shudder (−1 happiness).' },
  enchanted_hulls:    { field: 'engineering', cost: 1000, label: 'Enchanted warships', hybrid: ['advanced_shipbuilding', 'stormcalling'], discovered: true, bonus: { portGold: 2, combat: 2 }, effect: 'Naval engineering meets elemental magic: ships with a wind of their own. Each port +2 gold, +2% combat.' },
  dragon_forges:      { field: 'engineering', cost: 1000, label: 'Dragon forges', hybrid: ['blast_furnace', 'dragon_husbandry'], discovered: true, bonus: { b_smithy: 30 }, effect: 'Metallurgy meets dragon-lore: forges lit by dragonfire. Smithies +30%.' },
  arcane_artillery:   { field: 'engineering', cost: 1500, label: 'Arcane artillery', hybrid: ['gunpowder', 'elemental_binding'], discovered: true, bonus: { siege: 25, combat: 3 }, effect: 'Engineering meets evocation: guns that fire bound lightning. Sieges +25%, +3% combat.' },
  waygates:           { field: 'engineering', cost: 1500, label: 'Waygates', hybrid: ['mechanical_principles', 'spatial_manipulation'], discovered: true, bonus: { march: -15 }, effect: 'Engineering meets conjuration: gates built to stand. Armies march 15% faster.' },
});
// the existing magical lines belong to their branches
for (const id of ['death_lore', 'reanimation', 'soul_binding']) TECHS[id].branch = 'deathly';
for (const id of ['grove_rites', 'heartwood_pact']) TECHS[id].branch = 'verdant';

// ---- Ascensions (EKP): what a realm ultimately becomes. Not chosen at the start: each opens
// only to a realm that has walked its road (branches studied, traditions kept, deeds done), and
// costs Unity and Authority to proclaim. A realm may hold two, so identities combine: an undead
// industrial empire, holy knightly orders. Mortal Sovereignty stands alone: the realm that
// rejected the supernatural. Each costs upkeep every month; unpaid, its gifts fall silent.
// Opposed ascensions turn their realms against each other.
export const ASCENSIONS = {
  mortal: { label: 'Mortal Sovereignty', desc: 'Institutions, craft and arms perfected without magic.', bonus: { combat: 8, tax: 8, research: 2, legit: 10 }, upkeep: { gold: 6 }, exclusive: true },
  arcane: { label: 'Arcane Ascendancy', desc: 'A realm built on the mastery of magical knowledge.', bonus: { research: 3, b_academy: 30, b_crystal: 20 }, upkeep: { mana: 3 }, opposes: [] },
  eternal: { label: 'Eternal Dominion', desc: 'Mastery over mortality: the dead serve, and death is no end.', bonus: { upkeep: -15, buildUpkeep: -15, defence: 10 }, upkeep: { essence: 2 }, opposes: ['divine', 'primal'] },
  mechanical: { label: 'The Mechanical Age', desc: 'Industry, automation and the first artificial life.', bonus: { b_factory: 30, b_mine: 15, b_smithy: 15 }, upkeep: { coal: 3 }, opposes: ['primal'] },
  divine: { label: 'Divine Apotheosis', desc: 'Celestial favour made into institutions and sworn orders.', bonus: { legit: 10, combat: 6, happiness: 3, unity: 1 }, upkeep: { civgoods: 4 }, opposes: ['eternal'] },
  primal: { label: 'Primal Communion', desc: 'The realm and its living land grown into one.', bonus: { growth: 8, b_farm: 15, b_forest: 25, happiness: 2 }, upkeep: { gold: 3 }, opposes: ['mechanical', 'eternal'] },
  veil: { label: 'Beyond the Veil', desc: 'Mastery of other planes and of the ways between places.', bonus: { research: 3, march: -15, survey: -20 }, upkeep: { mana: 4 }, opposes: [] },
  draconic: { label: 'Draconic Ascension', desc: 'A pact with the great wyrms, or something of them in the blood.', bonus: { combat: 10, defence: 10, opinion: -10 }, upkeep: { food: 2000 }, opposes: [] },
};
export const ASCEND = { unity: 400, authority: 100, max: 2, secondMult: 1.5 };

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
// the vertical slice's six core families (ch. 11): Discovery, Expansion, Prosperity, Martial, Diplomacy, Harmony
Object.assign(TRADITIONS, {
  discovery: {
    label: 'Discovery',
    adopt: { label: 'Royal Society', effect: 'Surveys take 15% less time.', bonus: { survey: -15 } },
    nodes: [
      { id: 'antiquarians', label: 'Antiquarians', effect: '+1 research work in every field.', bonus: { research: 1 } },
      { id: 'map_rooms', label: 'Map Rooms', effect: 'Armies march 10% faster on surveyed roads.', bonus: { march: -10 } },
      { id: 'natural_philosophy', label: 'Natural Philosophy', effect: '+2 research work in every field.', bonus: { research: 2 } },
    ],
  },
  martial: {
    label: 'Martial',
    adopt: { label: 'Standing Army', effect: 'Military upkeep −15%.', bonus: { upkeep: -15 } },
    nodes: [
      { id: 'veteran_cadres', label: 'Veteran Cadres', effect: 'Recruits join with 10 more experience.', bonus: { recruitExp: 10 } },
      { id: 'iron_discipline', label: 'Iron Discipline', effect: '+8% combat strength.', bonus: { combat: 8 } },
      { id: 'war_colleges', label: 'War Colleges', effect: 'Garrisons +10%, sieges +15%.', bonus: { defence: 10, siege: 15 } },
    ],
  },
  diplomacy: {
    label: 'Diplomacy',
    adopt: { label: 'Embassies', effect: 'Other courts think better of you (+5).', bonus: { opinion: 5 } },
    nodes: [
      { id: 'envoys', label: 'Standing Envoys', effect: 'One more treaty.', bonus: { diploCap: 1 } },
      { id: 'sworn_treaties', label: 'Sworn Treaties', effect: '+0.3 Authority a month.', bonus: { authority: 0.3 } },
      { id: 'great_councils', label: 'Great Councils', effect: '+5 opinion and one more treaty.', bonus: { opinion: 5, diploCap: 1 } },
    ],
  },
  harmony: {
    label: 'Harmony',
    adopt: { label: 'Common Hearth', effect: '+3 happiness everywhere.', bonus: { happiness: 3 } },
    nodes: [
      { id: 'shared_rites', label: 'Shared Rites', effect: '+1 Unity a month.', bonus: { unity: 1 } },
      { id: 'open_doors', label: 'Open Doors', effect: '+5% population growth.', bonus: { growth: 5 } },
      { id: 'peace_of_the_land', label: 'Peace of the Land', effect: '+3 happiness and +4% taxes.', bonus: { happiness: 3, tax: 4 } },
    ],
  },
  // EKP: three traditions of how a realm keeps knowledge, faith and invention
  scholarship: {
    label: 'Scholarship',
    adopt: { label: 'Collegium', effect: '+1 research work in every field.', bonus: { research: 1 } },
    nodes: [
      { id: 'preserved_texts', label: 'Preserved Texts', effect: 'Libraries yield 25% more.', bonus: { b_library: 25 } },
      { id: 'open_inquiry', label: 'Open Inquiry', effect: 'Two research offers in every field instead of one.' },
      { id: 'great_library', label: 'The Great Library', effect: '+2 research work in every field.', bonus: { research: 2 } },
    ],
  },
  devotion: {
    label: 'Devotion',
    adopt: { label: 'Organized Faith', effect: 'Temples yield 20% more, +5 legitimacy.', bonus: { b_temple: 20, legit: 5 } },
    nodes: [
      { id: 'holy_orders', label: 'Holy Orders', effect: '+4% combat strength, recruits join with 5 more experience.', bonus: { combat: 4, recruitExp: 5 } },
      { id: 'pilgrimages', label: 'Pilgrimages', effect: '+2 happiness and +1 Unity a month.', bonus: { happiness: 2, unity: 1 } },
      { id: 'sanctified_rule', label: 'Sanctified Rule', effect: '+5 legitimacy and +0.3 Authority a month.', bonus: { legit: 5, authority: 0.3 } },
    ],
  },
  ingenuity: {
    label: 'Ingenuity',
    adopt: { label: "Engineers' Guild", effect: 'Workshops yield 10% more.', bonus: { b_workshop: 10 } },
    nodes: [
      { id: 'patent_rolls', label: 'Patent Rolls', effect: 'Directed research costs ×1.25 instead of ×1.5.' },
      { id: 'standard_measures', label: 'Standard Measures', effect: 'Buildings cost 10% less upkeep.', bonus: { buildUpkeep: -10 } },
      { id: 'invention', label: 'Invention', effect: 'Smithies yield 15% more and mines 10% more.', bonus: { b_smithy: 15, b_mine: 10 } },
    ],
  },
});
export const TRADITION_COSTS = { adopt: 50, nodes: [50, 75, 100] };

// ---- Local threats (ch. 7: independent actors obstruct claims) ----
// Demonology: the demon lords who answer a realm that knows Rift lore. Each grants a gift for as long
// as the pact holds; every use of their brimfire deepens the debt they will collect (infernal.js).
export const PATRONS = {
  vorzhul: { label: 'Vorzhul, the Cinder King', icon: '🜂', bonus: { combat: 10 }, gift: '+10% combat strength', text: 'A lord of burning hosts, who loves a battlefield more than any throne.' },
  ysmera:  { label: 'Ysmera of the Thousand Whispers', icon: '☽', bonus: { tax: 12, opsDc: 2 }, gift: '+12% taxes, and your agents\' work goes easier', text: 'She knows what every court fears, and sells it for a little of your soul.' },
  gharoth: { label: 'Gharoth, the Hungering Deep', icon: '◎', bonus: { growth: -4 }, essence: 15, gift: '15 soul essence every month (and 4% slower growth)', text: 'It drinks from the realm\'s dead and pays in what it does not finish.' },
};
export const PATRON_ORDER = Object.keys(PATRONS);

export const THREATS = {
  bandits: { label: 'Bandit camp' },
  wolves: { label: 'Dire wolf packs' },
  brigands: { label: 'Brigand stronghold' },
  haunting: { label: 'Restless spirits' },
  // woken by the later ages of the world (ages.js)
  beasts: { label: 'Monster lair' },
  coven: { label: 'Rogue coven' },
  wyrm: { label: "Wyrm's roost" },
  // the Deathless Age (reckoning.js)
  deathless: { label: 'Host of the Deathless' },
  // Demonology (infernal.js): a broken pact tears the Veil
  demons: { label: 'Demon rift' },
};

// ---- Environmental influence (ENV-01). Rates are the GDD's provisional fixtures. ----
export const INFLUENCES = {
  verdant:    { label: 'Verdant',    color: '#4f9a3c', decay: 3, spreads: true,
    desc: 'Living, growing land. Rich harvests for those who work with it; costly to clear and build on.' },
  deathly:    { label: 'Deathly',    color: '#7a6690', decay: 2, spreads: 'sourced',
    desc: 'Land steeped in death. The dead can be sustained here; the living sicken, sorrow and bear fewer children.' },
  industrial: { label: 'Industrial', color: '#9a6a3e', decay: 6, spreads: false,
    desc: 'Smoke, spoil and soot. Heavy industry runs here; living people breathe the cost.' },
};
export const INFLUENCE_ORDER = ['verdant', 'deathly', 'industrial'];
export const OPPOSED = { verdant: 'industrial', industrial: 'verdant' };
export const STAGES = [
  { min: 0,  name: 'Trace' },
  { min: 20, name: 'Touched' },
  { min: 40, name: 'Transformed' },
  { min: 60, name: 'Dominant' },
  { min: 80, name: 'Saturated' },
];
export const HYBRIDS = {
  'deathly+verdant': 'Deathbloom forest',
  'industrial+verdant': 'Grown works',
  'deathly+industrial': 'Soul-fired wasteland',
};
// Natural sources placed by world generation (local actors, ch. 14).
export const ENV_ACTORS = {
  grove:  { label: 'Ancient grove',  kind: 'verdant', pressure: 3, evidence: 'verdant',
    text: 'an ancient grove where the trees seem to listen' },
  barrow: { label: 'Barrow field',   kind: 'deathly', pressure: 2, evidence: 'deathly',
    text: 'a barrow field where the dead do not lie quiet' },
};
export const ENV = {
  clampUp: 4, clampDown: -6, spillRate: 0.02, spillCap: 2, hysteresis: 5,
  farmResistance: 1, restorePressure: 3, restoreCost: { gold: 6, civgoods: 1 },
};
// Reanimation law and the Reanimated transformation state (BIO-01).
export const REANIMATION = {
  permitAuthority: 60, permitLegitimacy: -8, repealAuthority: 30,
  remainsRate: 0.0015,   // share of the living whose remains become available each month
  raiseShare: 1, ossuaryCap: 80, raiseCost: { gold: 1 }, perRaised: 10,
  crumbleUnsustained: 0.05, crumbleSustained: 0.005,
  happinessAll: -4, happinessHost: -8, hostShare: 0.1,
};

// ---- Conventional war (Prototype D; ch. 16, 19, WAR-01). Calibration values, not balance. ----
export const WAR = {
  maxArmies: 3, armyCapMax: 8, minArmy: 100,
  // Frontage: how many can fight at once (terrain constrains deployment).
  frontage: { plains: 3000, hills: 2200, forest: 1800, marsh: 1600, mountains: 1200, desert: 2800, tundra: 2600 },
  // Defender's ground (prepared positions on difficult terrain).
  defTerrain: { plains: 1, hills: 1.15, forest: 1.1, marsh: 1.1, mountains: 1.3, desert: 1, tundra: 1 },
  settlementDefence: 1.15,
  rate: 0.03,          // casualties inflicted per engaged soldier per day, before modifiers
  deadRate: 0.022,     // reanimated soldiers: clumsy but tireless
  gunDamage: 25,       // per working battery per day
  gunTerrain: { plains: 1, hills: 0.8, forest: 0.5, marsh: 0.6, mountains: 0.5, desert: 1, tundra: 0.9 },
  variation: 0.1, maxDays: 20, idleDaysToStalemate: 2,
  moraleLoss: 3, moraleFatigue: 1, outmatched: 4, pursuit: 0.05,
  // an ordered retreat: the enemy rides after the rear guard at this share of a rout's pursuit (a quarter
  // of that if the army was already in a fighting withdrawal); the soldiers lose heart
  retreatOrder: { pursuit: 0.6, inWithdrawal: 0.25, morale: 10 },
  reanimateShare: 0.12,  // share of the day's fallen a deathly host raises, unless denied
  plans: {
    hold:       { label: 'Hold and defend', att: 0.9, held: 1.15, breakAt: 25, siege: 1,
                  desc: 'Defensive posture: +15% where you hold the ground, −10% when attacking. Breaks at morale 25.' },
    assault:    { label: 'Aggressive assault', att: 1.2, taken: 1.1, breakAt: 15, siege: 1.6, siegeLoss: 0.004,
                  desc: '+20% damage, +10% damage taken, fights on to morale 15. Storms sieges 60% faster at a daily cost in men; silences enemy guns faster.' },
    withdraw:   { label: 'Fighting withdrawal', att: 0.5, breakAt: 70, siege: 0, noPursuit: true,
                  desc: 'Avoids decisive battle: half damage, disengages at morale 70 without pursuit. Does not besiege.' },
    consecrate: { label: 'Consecrate the fallen', att: 1, vsDead: 1.5, vsMen: 0.8, deny: true, breakAt: 25, siege: 1, needs: 'temple',
                  desc: 'Priests burn the dead and seek the binders: enemies cannot raise the fallen; +50% against the reanimated, −20% against the living. Needs a temple.' },
  },
  siegeDays: [0, 30, 75, 150], garrisonPerTier: 300, gunSiege: 0.15, frontierDays: 5, liberateDays: 10,
  // Attrition in hostile places (monthly share of soldiers), scaled by terrain and winter.
  hostileAttrition: 0.015, threatAttrition: 0.01, winterAttrition: 1.5,
  terrainAttrition: { plains: 1, forest: 1.3, hills: 1.3, mountains: 2, marsh: 1.8, desert: 1.8, tundra: 1.6 },
  // Sea lanes: armies embark at a settled coastal province they hold and land on the same sea.
  sail: { embark: 6, cellsPerDay: 9 },
  // Fleets: built at a port, crewed from the reserve; they hold seas, fight, intercept and blockade.
  fleet: {
    maxFleets: 3, minShips: 3, maxShips: 30, crew: 25, newExp: 25, fitDays: 30, restDays: 20,
    shipCost: { gold: 20, timber: 30, iron: 4 }, upkeep: { gold: 0.8, timber: 0.5 },
    hopBase: 2, cellsPerDay: 26, oceanFactor: 1.5,
    rate: 0.09, moraleDay: 3, breakAt: 30, maxDays: 8, crewLoss: 0.6,
    intercept: 0.3, blockadeGold: 4,
  },
  supplyAttrition: 0.02, verdantAttrition: 0.03, verdantDefence: 1.25, verdantLand: 40,
  gunCost: { equipment: 30, iron: 20 }, gunUpkeep: { coal: 3, equipment: 1 }, unsustained: 0.1, gunWeight: 100,
  recruitExp: 25, drilledExp: 45, reinforceShare: 0.15,
  declareAuthority: 40, truceDays: 1825, breachTrust: -40, breachLegitimacy: -10,
  score: { objective: 40, occupation: 30, battles: 20, blockade: 10 },
  // War exhaustion 0–100 (EU4-like): a month at war, the dead per thousand people, towns under occupation.
  // A tired enemy concedes more: past `tiredFrom` it adds to what may be demanded, past `borderAt` it can be
  // made to cede unoccupied border land (at `unheld` × the price).
  exhaustion: { base: 1.5, perLoss: 0.8, lossCap: 20, perTown: 3, capital: 6, peace: -3, tiredFrom: 40, borderAt: 60, unheld: 1.5 },
  cost: { frontier: 5, perTier: 3, base: 8, goldPer: 50, goldCap: 20 },
};

// ---- Diplomacy and trade (ch. 13). Acceptance threshold 0; factors normalised to ±20. ----
export const DIPLO = {
  baseCapacity: 2, capacityCap: 6,
  treaties: {
    nap:      { label: 'Non-aggression pact', years: 10, obligation: 3,
                desc: 'Neither realm may declare war on the other. Breaking it is a breach seen by every court.' },
    alliance: { label: 'Defensive alliance', years: 10, obligation: 8,
                desc: 'If either realm is attacked, the other joins the war. Refusing is impossible; it is a binding call.' },
    access:   { label: 'Military access', years: 5, obligation: 5,
                desc: 'Armies of both realms may march through each other\'s land.' },
    trade:    { label: 'Trade contract', years: 0, obligation: 2,
                desc: 'A monthly delivery of one good at the reference price, paid on delivery. Cut by war or a blocked route.' },
  },
  tradeMonths: 24, tradeMaxQty: { food: 20000, timber: 60, stone: 60, iron: 60, equipment: 40, civgoods: 60, coal: 60, horses: 30, mana: 20, essence: 20 },
  missedToLapse: 3, defaultTrust: -10,
};

// Special operations (ch. 14, OPS-01). Prototype D stages: intelligence, knowledge
// acquisition and counterespionage. All rates and thresholds are provisional tuning.
export const OPS = {
  maxMembers: 6,
  costFloorMonths: 6,          // a major operation costs at least six months of company upkeep
  guardUpkeep: 3,              // gold per stationed member per month
  kinds: {
    intel: {
      label: 'Intelligence', short: 'Intelligence',
      desc: 'Investigate a realm: its soldiers, treasury, research and the knowledge it holds. Produces a dated report.',
      prepDays: 20, investigateDays: 30, operateDays: 20, gold: 30, equipment: 2, dc: 18, xp: 200, suspicion: 6,
      operate: { label: 'Compile the report', attr: 'int', prof: 'mage', alt: 'rogue' },
      methods: {
        informants: { label: 'Cultivate informants', attr: 'cha', prof: 'bard', alt: 'priest', dc: 12, days: 15, suspicion: 3, note: 'Slower and quieter' },
        watch: { label: 'Watch and count', attr: 'wis', prof: 'ranger', alt: 'rogue', dc: 12, days: 0, suspicion: 8, note: 'Faster, more conspicuous' },
      },
    },
    knowledge: {
      label: 'Knowledge acquisition', short: 'Knowledge',
      desc: 'Obtain research documents for a technique another realm has mastered. It becomes a research opportunity, never a building, resource or access.',
      prepDays: 30, investigateDays: 40, operateDays: 30, gold: 50, equipment: 3, dc: 18, deepDc: 24, xp: 300, suspicion: 10,
      operate: { label: 'Copy the work', attr: 'int', prof: 'mage', alt: 'rogue' },
      methods: {
        scholars: { label: 'Pose as visiting scholars', attr: 'int', prof: 'mage', alt: 'bard', dc: 12, days: 10, suspicion: 4, legalOnly: true, note: 'Needs legal cover' },
        archives: { label: 'Break into the archives', attr: 'dex', prof: 'rogue', alt: 'ranger', dc: 18, days: 0, suspicion: 14, note: 'Faster, risky' },
      },
    },
    // vertical slice categories (OPS-01, milestone F)
    sabotage: {
      label: 'Sabotage', short: 'Sabotage',
      desc: 'Wreck works in a chosen province: an anchor, sanctum or other great work is set back; otherwise its most valuable workshop is put out of action. This is how a ritual or an engine is disrupted without an army.',
      prepDays: 25, investigateDays: 30, operateDays: 15, gold: 60, equipment: 4, dc: 18, xp: 300, suspicion: 14,
      operate: { label: 'Strike the works', attr: 'dex', prof: 'rogue', alt: 'warlock' },
      methods: {
        labourers: { label: 'Hire on as labourers', attr: 'cha', prof: 'rogue', alt: 'bard', dc: 12, days: 15, suspicion: 5, note: 'Slower, better placed' },
        night: { label: 'Strike by night', attr: 'dex', prof: 'rogue', alt: 'ranger', dc: 15, days: 0, suspicion: 10, note: 'Faster, risky' },
      },
    },
    rescue: {
      label: 'Rescue', short: 'Rescue',
      desc: 'Free one of your imprisoned adventurers from a foreign gaol. They come home with the company.',
      prepDays: 15, investigateDays: 25, operateDays: 10, gold: 40, equipment: 2, dc: 16, xp: 250, suspicion: 12,
      operate: { label: 'Break them out', attr: 'dex', prof: 'rogue', alt: 'ranger' },
      methods: {
        bribe: { label: 'Bribe the gaolers', attr: 'cha', prof: 'bard', alt: 'rogue', dc: 12, days: 10, suspicion: 4, note: 'Quieter' },
        watch: { label: 'Watch the gaol', attr: 'wis', prof: 'ranger', alt: 'rogue', dc: 12, days: 0, suspicion: 8, note: 'Faster' },
      },
    },
    parley: {
      label: 'Unofficial diplomacy', short: 'Secret talks',
      desc: 'Deniable contact with another court: a secret understanding that warms relations and keeps both realms from attacking each other while it holds. Works even in war, and leaves no treaty on the record.',
      prepDays: 15, investigateDays: 20, operateDays: 20, gold: 50, equipment: 0, dc: 15, xp: 250, suspicion: 4, needs: 'diplomatic_corps',
      operate: { label: 'Secret talks', attr: 'cha', prof: 'bard', alt: 'priest' },
      methods: {
        envoys: { label: 'Quiet envoys', attr: 'cha', prof: 'bard', alt: 'paladin', dc: 12, days: 15, suspicion: 2, note: 'Patient' },
        favours: { label: 'Gifts and favours', attr: 'wis', prof: 'rogue', alt: 'bard', dc: 12, days: 5, suspicion: 5, note: 'Faster, more noticed' },
      },
    },
  },
  covers: {
    legal: { label: 'Legal visitors', attr: 'cha', prof: 'bard', alt: 'priest', dc: 12, suspicion: 0 },
    covert: { label: 'Covert entry', attr: 'dex', prof: 'rogue', alt: 'ranger', dc: 12, closedDc: 18, suspicion: 6 },
  },
  extract: { attr: 'dex', prof: 'rogue', alt: 'ranger', dc: 12 },
  borders: {
    open: { label: 'Open borders', desc: 'Foreign companies travel legally as visitors. Other courts think better of you (+5 opinion).', opinion: 5 },
    restricted: { label: 'Restricted borders', desc: 'Entry needs authorisation: a treaty with you. Unauthorised presence raises suspicion.', opinion: 0 },
    closed: { label: 'Closed borders', desc: 'Only realms with military access may enter legally. Covert entry is harder. Other courts resent it (−5 opinion).', opinion: -5 },
  },
  thresholds: { observed: 25, investigated: 50, hunted: 75, exposed: 100 },
  decay: 5,                    // monthly, while a company is absent from a realm
  failSuspicion: { partial: 3, major: 10, disaster: 20 },
  sweepSuspicion: 15,
  wartime: 5,                  // extra suspicion per stage in a realm at war with you
  exposure: { opinion: -30, trust: -15, months: 60, security: 1 },
  securityMax: 3, securityDecay: 1 / 24,
  ransomPerLevel: 60, releaseMonths: 36,
  reportFresh: 365,
  estimateWidth: { fresh: 5, stale: 15 },
  sabotage: { setback: { exceptional: 12, success: 6, partial: 2 }, down: { exceptional: 360, success: 180, partial: 60 } },
  pactYears: 5, pactOpinion: { exceptional: 25, success: 15, partial: 5 },
};

// ---- Faction creation (player-made realm) ----
// Origins are small, concrete starting differences; none is a hidden bonus.
export const ORIGINS = {
  // ASP-1 story origins: an opening questline, a map situation and a legacy chosen at its end (origins.js)
  first_kingdom: { story: true, label: 'The First Kingdom', desc: 'A conventional start: your people have built their first lasting town and have no predetermined destiny. An opening story of three chapters ends with the kingdom choosing what it stands for: law, arms or learning.' },
  ancients: { story: true, label: 'Heirs of the Ancients', desc: 'Your town stands beside the ruined works of an advanced civilisation. Investigate its machinery across three chapters, then reclaim its knowledge, seal it away, or awaken what lies beneath.' },
  exiled: { story: true, label: 'The Exiled', desc: 'Your people fled a fallen kingdom: fewer people at the start, and the ruins of the old homeland far away. Build a new hearth, return to the ruins and learn what destroyed your ancestors. Legacy: restoration, vengeance or a new identity.' },
  one_banner: { story: true, label: 'Under One Banner', desc: 'Several clans have just united under one ruler: you start with a second, restless clan village but lower legitimacy. Hold them together, then decide between a centralised crown, a confederation of clans or a warband.' },
  cursed_line: { story: true, label: 'The Cursed Bloodline', desc: 'An affliction haunts your people (−5% growth, −1 happiness until it is resolved), and a barrow field lies nearby. Find its origin and choose: purification, adaptation or forbidden power.', untilLegacy: { growth: -5, happiness: -1 } },
  sacred_grove: { story: true, label: 'Children of the Sacred Grove', desc: 'Your people live beside an ancient living grove. Learn what it wants, then choose communion with it, harvest of its land, or to become its wardens.' },
  great_voyage: { story: true, label: 'The Great Voyage', desc: 'Your people crossed an unknown ocean (+200 timber); a sister ship was seen burning on a far shore. Rebuild the fleet, find the shore and choose: rule the seas, seek the homeland across the water, or become one people here.' },
  // ORG-02: origins of politics, war and identity, and mysteries whose truth differs from world to world
  shattered_crown: { story: true, label: 'The Shattered Crown', desc: 'One of several heirs of a kingdom that broke apart: +100 Authority but −5 legitimacy, and the old crown seat lies empty nearby. Claim it, and decide whether to reunite the successors, live beside them or become something new.' },
  swords_ploughshares: { story: true, label: 'Swords into Ploughshares', desc: 'A mercenary army settled down: +800 trained soldiers and +60 equipment, but a thin treasury (−150 gold) and little Unity. Turn a camp into a country, then decide whether it stays an army.' },
  nameless_people: { story: true, label: 'A People Without a Name', desc: 'Refugees and outcasts of many peoples: three other peoples come to your hall from the start, but the realm has little Unity. Shape a shared identity, then choose what your people will be called.' },
  after_tyrant: { story: true, label: 'After the Tyrant', desc: 'The tyrant has just been overthrown: −15 legitimacy, +120 Unity. Restore order, choose among the movements in the square, and found a new order.' },
  keepers_gate: { story: true, mystery: true, label: 'Keepers of the Gate', desc: 'Your ancestors swore to guard a sealed gate beside the homeland (+5 legitimacy). What it guards is different in every world: discover it, then choose what the keepers will do.' },
  empty_kingdom: { story: true, mystery: true, label: 'The Empty Kingdom', desc: 'Your people settled an abandoned city: the capital starts with a library and a temple, and a sealed undercity lies next door. What became of the builders differs in every world.' },
  shadow_giants: { story: true, mystery: true, label: 'In the Shadow of Giants', desc: 'Your town is built among the bones of something colossal (+120 stone). Its skull lies in the hills. Beast, god or made thing: the answer differs in every world.' },
  last_machine: { story: true, mystery: true, label: 'The Last Machine', desc: 'Your ancestors preserved a machine from the old world. Craftsmen may join your hall from the start (+30 engineering research). Restore it and learn its purpose, which differs in every world.' },
  granaries: { label: 'Keepers of the Granaries', desc: 'Your people saved the seed-stores through the dark years. +60,000 food at the start.', stock: { food: 60000 } },
  charter: { label: 'Merchant Charter', desc: 'A guild of traders founded the realm. +200 gold at the start.', stock: { gold: 200 } },
  delvers: { label: 'Ruin-Delvers', desc: 'Your founders lived among the old ruins. You start knowing Systematic inquiry, with a fourth adventurer, and mages may join your hall from the start.', tech: 'systematic_inquiry', adventurer: 'mage' },
  wardens: { label: 'Marcher Wardens', desc: 'A watchful frontier people. +500 trained soldiers and +40 equipment at the start.', troops: 500, stock: { equipment: 40 } },
  new_kingdom: { label: 'A New Crown', desc: 'The realm was proclaimed by acclaim, not by conquest. +15 legitimacy and +100 Authority at the start.', legit: 15, authority: 100 },
  forge_masters: { label: 'Forge-Masters', desc: 'Your founders were smiths. You start knowing Refined metallurgy (warriors may train from it) with +60 metal and +40 equipment.', tech: 'refined_metallurgy', stock: { iron: 60, equipment: 40 } },
  great_river: { label: 'Children of the River', desc: 'The realm grew on a floodplain. You start knowing Crop rotation, with +30,000 food.', tech: 'crop_rotation', stock: { food: 30000 } },
  last_library: { label: 'The Last Library', desc: 'Your founders saved the books of a fallen city. You start knowing Public archives, with +40 research in each field, and bards may join your hall from the start.', tech: 'public_archives', bank: 40, classOpen: 'bard' },
  mountain_holds: { label: 'Mountain Holds', desc: 'Your people cut their homes from rock. You start knowing Masonry, with +120 stone and +40 metal.', tech: 'masonry', stock: { stone: 120, iron: 40 } },
  crashed_ship: { label: 'The Fallen Star', desc: 'Your founders came down from the sky in a ship that broke on landing. You start knowing Mechanical principles with +60 research banked in each field and +80 metal; artificers may join your hall from the start. Research +1 for good, but other realms find you strange (opinion −5).', tech: 'mechanical_principles', bank: 60, stock: { iron: 80 }, adventurer: 'artificer', bonus: { research: 1, opinion: -5 } },
  underdark: { label: 'Underdark Dwellers', desc: 'Your people came up from the caves beneath the world. +120 stone and +60 metal; mines and quarries yield 20% more, towns defend 10% better, and rogues may join your hall from the start. The sun is harsh: −1 happiness.', stock: { stone: 120, iron: 60 }, adventurer: 'rogue', bonus: { b_mine: 20, b_quarry: 20, defence: 10, happiness: -1 } },
  mutants: { label: 'The Changed', desc: 'A blight in the old world reshaped your ancestors. They breed fast and fight hard (+8% growth, +3% combat, +100 Unity), but other realms fear them (opinion −8) and the changes ache (−1 happiness).', unity: 100, bonus: { growth: 8, combat: 3, opinion: -8, happiness: -1 } },
  exiles: { label: 'The Exiles', desc: 'A challenging start: cast out of an old kingdom, your founders came with little. A fifth fewer people in the capital, but +120 gold, +100 Unity and the sympathy of other courts (opinion +5).', popMult: 0.8, stock: { gold: 120 }, unity: 100, bonus: { opinion: 5 }, hard: true },
  bloodlust: { label: 'Cursed with Bloodlust', desc: 'A challenging start: an old curse makes your people thirst for battle. +10% combat and recruits start seasoned (+10), but other realms fear you (opinion −10), and in peace the curse gnaws at the realm: −1 Unity a month, +1 while at war.', bonus: { combat: 10, recruitExp: 10, opinion: -10 }, bloodlust: true, hard: true },
  long_winter: { label: 'The Long Winter', desc: 'A challenging start: long winters and short summers. Farms yield 15% less, but +30,000 food in store, +100 Unity and towns hardened to hardship (+5% defence).', stock: { food: 30000 }, unity: 100, bonus: { b_farm: -15, defence: 5 } },
  divided_people: { label: 'The Divided People', desc: 'A challenging start: two peoples share one realm and distrust each other. −1 happiness and −1 Unity a month, but two traditions of craft: +10% workshop and farm output.', bonus: { happiness: -1, unity: -1, b_workshop: 10, b_farm: 10 } },
  crownless: { label: 'The Crownless Kingdom', desc: 'Your people have never accepted a permanent ruler. −15 legitimacy target, but +2 Unity a month and +1 happiness.', bonus: { legit: -15, unity: 2, happiness: 1 } },
  eternal_vigil: { label: 'The Eternal Vigil', desc: 'Your ancestors swore a great enemy would return, and the realm still keeps watch. +10% defence, recruits start seasoned (+5) and +300 soldiers, but the vigil is costly: −5% taxes.', troops: 300, bonus: { defence: 10, recruitExp: 5, tax: -5 } },
  forbidden_art: { label: 'The Forbidden Art', desc: 'Your ancestors practised a magic later generations outlawed. You start knowing Arcane theory with +30 research banked in each field, but other courts distrust you (−4 opinion).', tech: 'arcane_theory', bank: 30, bonus: { opinion: -4 } },
  great_famine: { label: 'Survivors of the Hunger', desc: 'A challenging start: the realm was born from a famine. Half the usual food, but the shared hardship binds the people: +150 Unity.', foodMult: 0.5, unity: 150, hard: true },
};
// ASP-1: the lasting legacy a story origin's concluding decision leaves (a standing bonus)
export const ORIGIN_LEGACIES = {
  restoration: { story: 'exiled', label: 'Restoration', desc: 'The exiles reclaim their heritage: +10 legitimacy target, +5 frontier control.', bonus: { legit: 10, control: 5 } },
  vengeance: { story: 'exiled', label: 'Vengeance', desc: 'The realm remembers who wronged it: +6% combat, recruits start seasoned (+5).', bonus: { combat: 6, recruitExp: 5 } },
  new_identity: { story: 'exiled', label: 'A New Identity', desc: 'The past is let go: +6% growth, +1 happiness.', bonus: { growth: 6, happiness: 1 } },
  reclaimed: { story: 'ancients', label: 'Inheritors of the Machine', desc: 'The ancients\' engineering lives again: +1 research a month, workshops +15%.', bonus: { research: 1, b_workshop: 15 } },
  sealed: { story: 'ancients', label: 'Keepers of the Seal', desc: 'The realm guards the world against dangerous knowledge: +8 legitimacy target, +10% defence, other courts trust you (+5 opinion).', bonus: { legit: 8, defence: 10, opinion: 5 } },
  awakened: { story: 'ancients', label: 'What Lies Beneath', desc: 'Something old is awake and listens to the crown: +2 research a month, but other courts are uneasy (−4 opinion).', bonus: { research: 2, opinion: -4 } },
  crown: { story: 'one_banner', label: 'The High Crown', desc: 'The clans bow to one throne: +2 Authority a month, +10 legitimacy target.', bonus: { authority: 2, legit: 10 } },
  confederation: { story: 'one_banner', label: 'Confederation of Clans', desc: 'The clans rule together: +2 Unity a month, +1 happiness.', bonus: { unity: 2, happiness: 1 } },
  warband: { story: 'one_banner', label: 'The Great Warband', desc: 'The clans are united by the spear: +5% combat, recruits 10% cheaper.', bonus: { combat: 5, recruitCost: -10 } },
  purified: { story: 'cursed_line', label: 'The Blood Made Clean', desc: 'The curse is lifted: +3% growth, +1 happiness.', bonus: { growth: 3, happiness: 1 } },
  adapted: { story: 'cursed_line', label: 'Bearers of the Mark', desc: 'The people live with their gift: +10% defence, +2% growth.', bonus: { defence: 10, growth: 2 } },
  forbidden: { story: 'cursed_line', label: 'Blood of the Barrows', desc: 'The curse is embraced as power: +8% combat, but other courts fear you (−6 opinion).', bonus: { combat: 8, opinion: -6 } },
  communion: { story: 'sacred_grove', label: 'Communion with the Grove', desc: 'Realm and grove live as one: +2 happiness, farms +10%.', bonus: { happiness: 2, b_farm: 10 } },
  harvest: { story: 'sacred_grove', label: 'The Great Clearing', desc: 'The grove\'s land feeds the realm: forests yield 30% more, but its friends abroad frown (−3 opinion).', bonus: { b_forest: 30, opinion: -3 } },
  wardens: { story: 'sacred_grove', label: 'Wardens of the Grove', desc: 'The realm guards the living land: +12% defence, +1 Unity a month.', bonus: { defence: 12, unity: 1 } },
  thalassocracy: { story: 'great_voyage', label: 'Masters of the Sea', desc: 'The realm lives by its ships: +3 gold a month per port, marches 10% faster.', bonus: { portGold: 3, march: -10 } },
  homeward: { story: 'great_voyage', label: 'Seekers of the Homeland', desc: 'The realm looks across the water for where it came from: +1 research a month, surveys 15% faster.', bonus: { research: 1, survey: -15 } },
  one_people: { story: 'great_voyage', label: 'One People Here', desc: 'The voyagers put down roots: +5% growth, +1 happiness.', bonus: { growth: 5, happiness: 1 } },
  law: { story: 'first_kingdom', label: 'Kingdom of Law', desc: '+10 legitimacy target, +5% taxes.', bonus: { legit: 10, tax: 5 } },
  arms: { story: 'first_kingdom', label: 'Kingdom of Arms', desc: '+5% combat, recruits start seasoned (+5).', bonus: { combat: 5, recruitExp: 5 } },
  learning: { story: 'first_kingdom', label: 'Kingdom of Learning', desc: '+1 research a month, +1 happiness.', bonus: { research: 1, happiness: 1 } },
  // ORG-02
  reunifier: { story: 'shattered_crown', label: 'Heir of the Whole Crown', desc: 'The realm claims the whole of the old kingdom: +10% siege progress, +10 frontier control, +5 legitimacy target.', bonus: { siege: 10, control: 10, legit: 5 } },
  successors: { story: 'shattered_crown', label: 'Concord of Successors', desc: 'The heirs live side by side in peace: +6 opinion abroad, +1 diplomatic capacity.', bonus: { opinion: 6, diploCap: 1 } },
  new_crown: { story: 'shattered_crown', label: 'A Crown of Our Own', desc: 'The old kingdom is let go: +2 Unity a month, +3% growth.', bonus: { unity: 2, growth: 3 } },
  legion: { story: 'swords_ploughshares', label: 'The Legion State', desc: 'The realm stays an army with a country: +6% combat, recruits start seasoned (+10).', bonus: { combat: 6, recruitExp: 10 } },
  yeomen: { story: 'swords_ploughshares', label: 'Veterans at the Plough', desc: 'The soldiers became farmers: +4% growth, +5% taxes.', bonus: { growth: 4, tax: 5 } },
  free_companies: { story: 'swords_ploughshares', label: 'The Free Companies', desc: 'The realm hires out its swords: +3 gold a month per port, army upkeep −10%.', bonus: { portGold: 3, upkeep: -10 } },
  many_voices: { story: 'nameless_people', label: 'A People of Many Voices', desc: 'The realm stays many peoples: +6 opinion abroad, +5% growth.', bonus: { opinion: 6, growth: 5 } },
  one_name: { story: 'nameless_people', label: 'One Name, One People', desc: 'The realm becomes one people: +2 Unity a month, +8 legitimacy target.', bonus: { unity: 2, legit: 8 } },
  wanderers: { story: 'nameless_people', label: 'The Wandering Nation', desc: 'The realm keeps the road in its heart: surveys 20% faster, +1 happiness.', bonus: { survey: -20, happiness: 1 } },
  republic_square: { story: 'after_tyrant', label: 'The Republic of the Square', desc: 'Power belongs to the assembly: +2 happiness, +1 Unity a month.', bonus: { happiness: 2, unity: 1 } },
  restored_crown: { story: 'after_tyrant', label: 'The Restored Crown', desc: 'A just ruler on the old throne: +10 legitimacy target, +1 Authority a month.', bonus: { legit: 10, authority: 1 } },
  iron_peace: { story: 'after_tyrant', label: 'The Iron Peace', desc: 'Order above all: +10% defence, −10% recruit cost, −1 happiness.', bonus: { defence: 10, recruitCost: -10, happiness: -1 } },
  // the Sealed Gate
  gate_wardens: { story: 'keepers_gate', truth: 'prison', label: 'Wardens of the Prison', desc: 'The keepers renew the chains: +12% defence, +8 legitimacy target.', bonus: { defence: 12, legit: 8 } },
  gate_bargain: { story: 'keepers_gate', truth: 'prison', label: 'The Prisoner\'s Bargain', desc: 'The court bargains with what is chained: +2 research a month, but other courts fear you (−6 opinion).', bonus: { research: 2, opinion: -6 } },
  gate_broken: { story: 'keepers_gate', truth: 'prison', label: 'The Breaking of the Gate', desc: 'The gate is brought down with its prisoner inside: +3 Unity a month.', bonus: { unity: 3 } },
  gate_opened: { story: 'keepers_gate', truth: 'road', label: 'The Open Road', desc: 'The gate is opened: +1 research a month, +4 opinion abroad, surveys 15% faster.', bonus: { research: 1, opinion: 4, survey: -15 } },
  gate_toll: { story: 'keepers_gate', truth: 'road', label: 'Keepers of the Toll', desc: 'The road is guarded and taxed: +8% taxes, +5% defence.', bonus: { tax: 8, defence: 5 } },
  gate_closed: { story: 'keepers_gate', truth: 'road', label: 'The Door Kept Shut', desc: 'What lies beyond stays beyond: +2 Unity a month, +5 legitimacy target.', bonus: { unity: 2, legit: 5 } },
  gate_kept: { story: 'keepers_gate', truth: 'lie', label: 'The Noble Lie', desc: 'The secret is kept: +3 Unity a month, +5 legitimacy target.', bonus: { unity: 3, legit: 5 } },
  gate_told: { story: 'keepers_gate', truth: 'lie', label: 'The Truth Told', desc: 'The people are told the truth: +2 happiness, +1 research a month.', bonus: { happiness: 2, research: 1 } },
  gate_quarried: { story: 'keepers_gate', truth: 'lie', label: 'Stone for the Living', desc: 'The gate is cut up for building stone: quarries +20%, +3% growth.', bonus: { b_quarry: 20, growth: 3 } },
  // the Empty Kingdom
  empty_sealed: { story: 'empty_kingdom', truth: 'plague', label: 'The Sealed Deep', desc: 'The undercity is walled up for ever: +3% growth, +1 happiness.', bonus: { growth: 3, happiness: 1 } },
  empty_physicians: { story: 'empty_kingdom', truth: 'plague', label: 'Students of the Sickness', desc: 'Physicians study what killed the builders: +5% growth, +1 research a month.', bonus: { growth: 5, research: 1 } },
  empty_burned: { story: 'empty_kingdom', truth: 'plague', label: 'Cleansed by Fire', desc: 'The deep is burned clean: +2 Unity a month.', bonus: { unity: 2 } },
  empty_follow: { story: 'empty_kingdom', truth: 'exodus', label: 'On the Builders\' Road', desc: 'The realm follows the builders\' road: surveys 25% faster, +4% growth.', bonus: { survey: -25, growth: 4 } },
  empty_heirs: { story: 'empty_kingdom', truth: 'exodus', label: 'Heirs of the City', desc: 'The city is yours by right of keeping: +8 legitimacy target, libraries and temples +15%.', bonus: { legit: 8, b_library: 15, b_temple: 15 } },
  empty_signs: { story: 'empty_kingdom', truth: 'exodus', label: 'Readers of the Sign', desc: 'The sign in the sky is studied: +2 research a month.', bonus: { research: 2 } },
  empty_wake: { story: 'empty_kingdom', truth: 'sleepers', label: 'Wakers of the Builders', desc: 'The sleepers are woken and share their city: +2 research a month, workshops +15%.', bonus: { research: 2, b_workshop: 15 } },
  empty_guard: { story: 'empty_kingdom', truth: 'sleepers', label: 'Guardians of the Sleep', desc: 'The sleepers are guarded and left in peace: +12% defence, +1 Unity a month.', bonus: { defence: 12, unity: 1 } },
  empty_seal: { story: 'empty_kingdom', truth: 'sleepers', label: 'The Long Night', desc: 'The sleepers are sealed in for ever: +3 Unity a month, −2 opinion abroad.', bonus: { unity: 3, opinion: -2 } },
  // the Giant
  giant_hunters: { story: 'shadow_giants', truth: 'beast', label: 'Giant-Hunters', desc: 'The realm hunts the giant\'s kin: +8% combat, recruits start seasoned (+5).', bonus: { combat: 8, recruitExp: 5 } },
  giant_tamers: { story: 'shadow_giants', truth: 'beast', label: 'Kin of the Giants', desc: 'The realm makes peace with the giant\'s kin: +10% defence, +1 happiness.', bonus: { defence: 10, happiness: 1 } },
  giant_bonecraft: { story: 'shadow_giants', truth: 'beast', label: 'Bonecrafters', desc: 'The bones are worked like stone: quarries and workshops +15%.', bonus: { b_quarry: 15, b_workshop: 15 } },
  giant_faith: { story: 'shadow_giants', truth: 'god', label: 'Children of the Dead God', desc: 'The realm worships the fallen god: temples +25%, +8 legitimacy target.', bonus: { b_temple: 25, legit: 8 } },
  giant_heirs: { story: 'shadow_giants', truth: 'god', label: 'Heirs of Divinity', desc: 'The realm claims the god\'s power for itself: +2 research a month, −4 opinion abroad.', bonus: { research: 2, opinion: -4 } },
  giant_rest: { story: 'shadow_giants', truth: 'god', label: 'The God Laid to Rest', desc: 'The god is buried with every rite: +2 Unity a month, +1 happiness.', bonus: { unity: 2, happiness: 1 } },
  giant_engineers: { story: 'shadow_giants', truth: 'engine', label: 'Wrights of the Colossus', desc: 'The realm studies how the giant was made: +1 research a month, workshops +20%.', bonus: { research: 1, b_workshop: 20 } },
  giant_salvage: { story: 'shadow_giants', truth: 'engine', label: 'Salvagers of the Fallen', desc: 'The giant\'s metal is stripped for arms: +5% combat, mines +20%.', bonus: { combat: 5, b_mine: 20 } },
  giant_warning: { story: 'shadow_giants', truth: 'engine', label: 'The Warning in Bone', desc: 'The realm keeps the giant as a warning against such weapons: +5 opinion abroad, +5 legitimacy target.', bonus: { opinion: 5, legit: 5 } },
  // the Machine
  machine_wielded: { story: 'last_machine', truth: 'weapon', label: 'Wielders of the Machine', desc: 'The weapon is kept ready: +10% combat, +10% siege progress, −4 opinion abroad.', bonus: { combat: 10, siege: 10, opinion: -4 } },
  machine_studied: { story: 'last_machine', truth: 'weapon', label: 'Students of the Weapon', desc: 'The weapon is taken apart for its lessons: +2 research a month.', bonus: { research: 2 } },
  machine_broken: { story: 'last_machine', truth: 'weapon', label: 'The Machine Unmade', desc: 'The weapon is destroyed in public: +6 opinion abroad, +1 Unity a month.', bonus: { opinion: 6, unity: 1 } },
  machine_harvest: { story: 'last_machine', truth: 'plenty', label: 'The Engine of Plenty', desc: 'The machine feeds the capital: farms +20%, +3% growth.', bonus: { b_farm: 20, growth: 3 } },
  machine_copied: { story: 'last_machine', truth: 'plenty', label: 'A Machine in Every Town', desc: 'The machine is copied: workshops +20%, +1 research a month.', bonus: { b_workshop: 20, research: 1 } },
  machine_shared: { story: 'last_machine', truth: 'plenty', label: 'Plenty Shared', desc: 'Its secret is given freely to the world: +8 opinion abroad, +1 happiness.', bonus: { opinion: 8, happiness: 1 } },
  machine_called: { story: 'last_machine', truth: 'beacon', label: 'The Call Answered', desc: 'The beacon is lit, and something has heard: +2 research a month, +5% growth, −3 opinion abroad.', bonus: { research: 2, growth: 5, opinion: -3 } },
  machine_listening: { story: 'last_machine', truth: 'beacon', label: 'The Listening Hall', desc: 'The beacon is turned to listen rather than call: +1 research a month, surveys 15% faster.', bonus: { research: 1, survey: -15 } },
  machine_silent: { story: 'last_machine', truth: 'beacon', label: 'The Silent Heart', desc: 'The beacon is never lit: +2 Unity a month, +5 legitimacy target.', bonus: { unity: 2, legit: 5 } },
};
// Arms: a charge (the symbol), a field division, a second tincture, a charge colour and a shield shape.
// ︎ asks for the plain text form of symbols some systems would draw as emoji.
export const HERALDRY = {
  tower: '♜', crown: '♛', star: '✦', hammer: '⚒︎', tree: '♣', mountain: '▲', moon: '☾', cross: '✠', lion: '♌', wolf: '◆',
  fleur: '⚜︎', horse: '♞', swords: '⚔︎', sun: '☀︎', rose: '❀', anchor: '⚓︎', trident: '♆', skull: '☠︎',
  key: '⚷', eye: '◉', flame: '♨︎', bell: '♫', shell: '❦', bolt: 'ϟ',
};
export const DIVISIONS = {
  plain: 'Plain', perPale: 'Per pale', perFess: 'Per fess', perBend: 'Per bend', quarterly: 'Quarterly', chevron: 'Chevron',
  saltire: 'Saltire', cross: 'Cross', pale: 'Pale', fess: 'Fess', chief: 'Chief', bordure: 'Bordure', paly: 'Paly', chequy: 'Chequy',
};
export const SHIELDS = { heater: 'Heater', round: 'Round', kite: 'Kite', banner: 'Banner', swallow: 'Swallowtail' };
export const TINCTURES = { or: '#d9b44a', argent: '#e7e2d4', sable: '#1d1b19', gules: '#9e2b25', azure: '#2f5a9a', vert: '#3f7a3a', purpure: '#6c3f8f' };
export function defaultArms(heraldry = 'tower') { return { charge: heraldry, division: 'plain', tincture: 'or', chargeColor: 'or', shape: 'heater', motto: '' }; }
export function sanitizeArms(a, heraldry) {
  const d = defaultArms(HERALDRY[heraldry] ? heraldry : 'tower');
  if (!a || typeof a !== 'object') return d;
  return {
    charge: HERALDRY[a.charge] ? a.charge : d.charge,
    division: DIVISIONS[a.division] ? a.division : 'plain',
    tincture: TINCTURES[a.tincture] ? a.tincture : 'or',
    chargeColor: TINCTURES[a.chargeColor] ? a.chargeColor : 'or',
    shape: SHIELDS[a.shape] ? a.shape : 'heater',
    motto: String(a.motto || '').slice(0, 48),
  };
}

// ---- Rarity: research and finds are graded white → green → blue → purple → orange.
export const RARITY = {
  common: { label: 'Common', color: '#d8d3c6', tier: 0 },
  uncommon: { label: 'Uncommon', color: '#5cc25a', tier: 1 },
  rare: { label: 'Rare', color: '#4f93e8', tier: 2 },
  epic: { label: 'Epic', color: '#b070ea', tier: 3 },
  legendary: { label: 'Legendary', color: '#f0902c', tier: 4 },
};
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
// Research bands (PRG-01): a technique costs its listed band (120 / 300 / 720 work). Discounts from
// rediscovery, foreign acquisition and insight never take a project below 40% of its band.
export const WORK_FLOOR = 0.4;
export const techCost = (id) => TECHS[id].cost;
// A technology's rarity follows its depth: cost, a development path, or knowledge recovered from the precursors.
export function techRarity(id) {
  const t = TECHS[id];
  if (!t) return 'common';
  if (t.rarity) return t.rarity;
  let tier = t.cost >= 720 ? 2 : t.cost >= 300 ? 1 : 0;
  if (t.path || t.evidence) tier += 1;
  if (t.discovered) tier = 3;
  return RARITY_ORDER[Math.min(4, tier)];
}
// Treasure found in ruins: rolled on its own stream, sold to merchants for gold or kept.
export const TREASURE = {
  chance: 0.4,
  weights: { common: 50, uncommon: 28, rare: 14, epic: 6, legendary: 2 },
  value: { common: 15, uncommon: 35, rare: 80, epic: 170, legendary: 380 },
  names: {
    common: ['Tarnished bronze ring', 'Bundle of old coins', 'Cracked ceramic lamp', 'Carved bone token', 'Corroded belt buckle', 'Glass bead necklace', 'Bronze arrowheads', 'Stone spindle whorl', 'Painted potsherds', 'Copper hand mirror', 'Bone flute', 'Iron key of no lock', 'Clay seal impressions', 'Amber pendant', 'Pewter cup'],
    uncommon: ['Silver-chased drinking horn', 'Precursor measuring rod', 'Jade seal of an unknown house', 'Bronze astrolabe fragment', 'Enamelled brooch', 'Ivory comb', 'Garnet-set dagger', 'Silver torc', 'Scribe\'s writing case', 'Lapis scarab', 'Gilded harness plates', 'Merchant\'s balance'],
    rare: ['Moonsilver circlet', 'Map tablet of the old coast', 'Ever-warm brazier', 'Sapphire-eyed idol', 'Crystal speaking-horn', 'Bronze hound of the hearth', 'Feathered cloak of a sky-priest', 'Gold death mask', 'Chain of hours', 'Tablet of true weights', 'Starmetal sword hilt', 'Coral-wrought diadem'],
    epic: ['Crown of a drowned king', 'Singing glass lens', 'Orrery of nine moons', 'Armour of the last legion', 'Throne-stone of the hill kings', 'Atlas of brass leaves', 'Chalice of the long feast', 'Banner of the unbroken host', 'Lyre of the river-queen'],
    legendary: ['Heartstone of the First City', 'Blade that remembers its maker', 'Sceptre of the dawn court', 'Mantle of the star-weaver', 'Book of the first names', 'Seed of the world-tree'],
  },
  // LOR-01: each piece has its own story; `desc` below is the fallback for older finds
  lore: {
    'Tarnished bronze ring': 'A plain band, green with age, worn thin on one side by a long-dead finger.',
    'Bundle of old coins': 'A rotted purse of square coins stamped with a face nobody can name.',
    'Cracked ceramic lamp': 'A clay oil lamp painted with running deer. Soot still blackens its spout.',
    'Carved bone token': 'A gaming piece shaped like a sleeping hound. Someone lost a game for want of it.',
    'Corroded belt buckle': 'Bronze worked into two knotted serpents. The leather is long gone.',
    'Glass bead necklace': 'Blue and yellow beads on a new string. The old one rotted where it lay.',
    'Bronze arrowheads': 'A handful of leaf-shaped heads, still sharp enough to cut a thumb.',
    'Stone spindle whorl': 'A disc of polished stone, worn smooth by a lifetime of spinning.',
    'Painted potsherds': 'Pieces of a great jar. Put together, they show a feast under a tree.',
    'Copper hand mirror': 'Too green to show a face now, but its handle is a graceful dancing figure.',
    'Bone flute': 'A flute cut from a bird\'s wing bone. It still plays three thin notes.',
    'Iron key of no lock': 'A heavy key with an ornate bow. Whatever it opened is gone.',
    'Clay seal impressions': 'A box of clay tags pressed with seals: the records of a forgotten storehouse.',
    'Amber pendant': 'A drop of amber with a tiny winged insect caught inside it.',
    'Pewter cup': 'A squat cup with a dented rim and a maker\'s mark of a fish.',
    'Silver-chased drinking horn': 'An aurochs horn rimmed in silver worked with hunting scenes.',
    'Precursor measuring rod': 'A rod of pale metal marked in units no living merchant uses. It does not bend.',
    'Jade seal of an unknown house': 'A green seal carved with a crane and a name in a lost script.',
    'Bronze astrolabe fragment': 'Half of a star-reckoning disc. The surviving half is engraved with uncanny care.',
    'Enamelled brooch': 'A cloak pin of gold wire filled with red and white enamel, bright as the day it was made.',
    'Ivory comb': 'A comb carved with a scene of lovers parting at a river crossing.',
    'Garnet-set dagger': 'A short blade with a hilt of garnets. The steel is better than the jewels.',
    'Silver torc': 'A heavy neck-ring of twisted silver, ending in two snarling boars\' heads.',
    'Scribe\'s writing case': 'A wooden case of reed pens and dried ink cakes, with a note left unfinished.',
    'Lapis scarab': 'A beetle of deep blue stone, its underside cut with a prayer for safe journeys.',
    'Gilded harness plates': 'Bronze discs from a chariot harness, washed in gold and worked with suns.',
    'Merchant\'s balance': 'A folding scale in a fitted box, with a full set of nested weights.',
    'Moonsilver circlet': 'A thin crown of a metal that shines faintly in the dark, like moonlight on water.',
    'Map tablet of the old coast': 'A clay map of a coastline that no longer matches the sea.',
    'Ever-warm brazier': 'A small bronze brazier that gives off a gentle heat with no fuel in it.',
    'Sapphire-eyed idol': 'A squat figure of black stone. Its sapphire eyes seem to follow whoever holds it.',
    'Crystal speaking-horn': 'A horn of clear crystal. A whisper into it carries across a valley.',
    'Bronze hound of the hearth': 'A life-sized bronze dog that growls, softly, when strangers come near.',
    'Feathered cloak of a sky-priest': 'A cloak of a thousand bright feathers that the moths have never touched.',
    'Gold death mask': 'A calm, beautiful face in hammered gold. Nobody knows whose it was.',
    'Chain of hours': 'Twelve linked medallions that warm and cool in turn as the day passes.',
    'Tablet of true weights': 'A stone slab with a hollow for each standard weight of a vanished kingdom.',
    'Starmetal sword hilt': 'A hilt of iron from a fallen star. The blade broke; the hilt did not.',
    'Coral-wrought diadem': 'A crown of red coral and pearls, too fine to have been made by any hand you know.',
    'Crown of a drowned king': 'A crown of greened gold, still crusted with the salt of the sea that took its kingdom.',
    'Singing glass lens': 'A lens that hums when held up to the sun. Through it, faded writing becomes clear.',
    'Orrery of nine moons': 'A brass model of a sky with nine moons. The world had nine once, the old songs say.',
    'Armour of the last legion': 'A full harness of scaled bronze that weighs half what it should.',
    'Throne-stone of the hill kings': 'A carved stone seat. Whoever sits on it speaks, for a moment, with a king\'s voice.',
    'Atlas of brass leaves': 'A book of hinged brass pages mapping lands beyond any known sea.',
    'Chalice of the long feast': 'A golden cup that keeps wine cool and sweet for days.',
    'Banner of the unbroken host': 'A war banner that has not faded in a thousand years. Soldiers who see it stand firmer.',
    'Lyre of the river-queen': 'A lyre strung with silver. Its music makes rivers seem to run slower.',
    'Heartstone of the First City': 'A ruby the size of a fist, warm as a living thing. A city was built around it once.',
    'Blade that remembers its maker': 'A sword that sings its smith\'s name when it is drawn. The name is in no record.',
    'Sceptre of the dawn court': 'A rod of white gold topped with a sun that glows at first light every morning.',
    'Mantle of the star-weaver': 'A cloak that holds the night sky, its stars slowly turning as it moves.',
    'Book of the first names': 'A slim book that names every beast and river in a tongue older than the gods.',
    'Seed of the world-tree': 'A single golden seed in a crystal case. It is said a forest waits inside it.',
  },
  desc: {
    common: 'Worth a little to a collector.', uncommon: 'Fine work, and old. Merchants will pay well.',
    rare: 'Few such pieces survived the Sundering.', epic: 'A treasure that princes would bargain for.',
    legendary: 'There is nothing like it anywhere in the known world.',
  },
};
// Companies rest at home after each task before they can be sent again.
export const COMPANY = { restDays: 30 };
export const PLAYER_COLORS = ['#3f6fa8', '#c08a2e', '#2f8080', '#b0546f', '#6d7a2f', '#4b4f9a', '#9a6a3a', '#7a8a95'];
// Starting capital: one Town of about 12,000 people (one-province start).
export const START = {
  capitalPop: 14000, troops: 500,
  // A young realm's stores: enough for a first work or two and a village, not a building spree.
  // Wealth after that is earned: taxes from a growing town, villages founded, materials worked and sold.
  stock: { gold: 350, food: 150000, timber: 150, stone: 120, iron: 60, equipment: 60, civgoods: 50, coal: 0, horses: 0, mana: 0, essence: 0 },
  buildings: {
    human: ['farm', 'farm', 'farm', 'forest', 'workshop'], // one free slot: the first choice is the player's
    dwarf: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    elf: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    orc: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    halfling: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    lizardfolk: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    gnome: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    goblin: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    centaur: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    minotaur: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    drakari: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    lynari: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    murrik: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    naga: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    vashkar: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    corvani: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    thurgar: ['farm', 'farm', 'farm', 'forest', 'workshop'],
    skethari: ['farm', 'farm', 'farm', 'forest', 'workshop'],
  },
};

// ------------------------------------------------------------------ government (GDD ch. 5, vertical slice)
// Authority: how the realm is ruled. It decides succession, legitimacy, internal power and some
// diplomacy. `bonus` uses the standing-bonus keys (bonus.js); `succession` is read by government.js.
//   legit: legitimacy target (points)   b_<building>: that building's output (percent)
//   recruitCost, recruitDays, charter, buildUpkeep (percent)   portGold (gold a month per port)
//   opsDc (DC of your own operations' checks)
export const AUTHORITIES = {
  hereditary_monarchy: {
    label: 'Hereditary monarchy', title: 'Monarch', heir: [18, 40],
    desc: 'A dynasty rules. Successions are orderly while the crown is respected; a weak crown passing to an heir invites a crisis.',
    bonus: { legit: 5 }, succession: 'heir',
  },
  elective_monarchy: {
    label: 'Elective monarchy', title: 'Elect', heir: [40, 60], needs: 'civil_service',
    desc: 'The great houses elect the sovereign. Each election costs Authority in favours, but the elected begin with a fresh mandate.',
    bonus: { authority: 0.5 }, succession: 'election',
  },
  tribal_confederation: {
    label: 'Tribal confederation', title: 'High Chief', heir: [25, 45],
    desc: 'The clans follow a chief they choose among themselves. Close to their warriors and to each other, but a death sets the clans against one another.',
    bonus: { unity: 1, march: 10, recruitExp: 5, legit: -5 }, succession: 'clans',
  },
  merchant_republic: {
    label: 'Merchant republic', title: 'Doge', heir: [45, 65], needs: 'guild_charters',
    desc: 'The guilds elect a doge for a term. Trade and envoys come easily; every election costs gold, and an elected doge never dies in office without a vote to follow.',
    bonus: { tax: 10, diploCap: 1, b_market: 25 }, succession: 'term', term: 6,
  },
  civic_republic: {
    label: 'Civic republic', title: 'Consul', heir: [35, 60], needs: 'civil_service',
    desc: 'A Senate of five parties rules, its seats dealt by what the realm is: army, markets, people, temples, schools. Measures need a majority; every four years an election names the consul. In war the Senate may grant emergency powers, and a disaffected army may take them for good.',
    bonus: { happiness: 2, research: 1, authority: -0.5 }, succession: 'senate', term: 4,
  },
  theocracy: {
    label: 'Theocracy', title: 'Hierarch', heir: [40, 60],
    desc: 'The clergy rule in the name of the faith. The people are devout and united; the councils choose a successor without strife.',
    bonus: { unity: 2, happiness: 2, research: -1 }, succession: 'council', needsBuilding: 'temple',
  },
  military_autocracy: {
    label: 'Military autocracy', title: 'Marshal', heir: [35, 55], needs: 'drill_regulations',
    desc: 'The army rules. Soldiers are cheap to keep and fight hard, but a marshal\'s death is settled by the strongest general, and a weak army means a coup.',
    bonus: { authority: 1, combat: 5, upkeep: -10, happiness: -2 }, succession: 'generals',
  },
  warchief: {
    label: 'Warchief', title: 'Warchief', heir: [20, 40],
    desc: 'The strongest warrior leads the horde. War makes a warchief: at war the throne is secure, after five years of peace the warriors grow restless, and every death is settled by challenge.',
    bonus: { combat: 8, recruitExp: 5, tax: -10 }, succession: 'challenge', legitWar: 15, legitPeace: -10,
  },
  cartel: {
    label: 'Cartel', title: 'Kingpin', heir: [35, 55],
    desc: 'The families run the realm as a business. Coin and agents come easily and a full treasury buys loyalty, an empty one loses it; the seat passes to whoever can pay for it.',
    bonus: { tax: 15, opsDc: -2, b_market: 15, happiness: -2, opinion: -5 }, succession: 'buyout', legitRich: 10, legitPoor: -15,
  },
  hivemind: {
    label: 'Hivemind', title: 'Overmind', heir: [20, 30],
    desc: 'One mind in many bodies. The realm never quarrels and a new mind wakes without a pause, but other realms find it alien and treaties come hard.',
    bonus: { unity: 2, happiness: 3, legit: 15, research: 1, opinion: -10, diploCap: -1 }, succession: 'hive',
  },
};
// The ruler's class (the same classes as the realm's adventurers): every realm is founded by a
// fighter; an heir may be of any class the realm has opened. Each lends the realm a small bonus.
export const RULER_CLASS = {
  warrior:     { label: 'Warrior', desc: 'A fighting ruler: the soldiers fight harder for one of their own.', bonus: { combat: 5 } },
  ranger:      { label: 'Ranger', desc: 'A ruler who knows the wild: surveyors and armies move faster.', bonus: { survey: -15, march: -5 } },
  rogue:       { label: 'Rogue', desc: 'A ruler at home in the shadows: your agents\' work is easier.', bonus: { opsDc: -1 } },
  mage:        { label: 'Mage', desc: 'A learned ruler: research quickens in every field.', bonus: { research: 1 } },
  priest:      { label: 'Priest', desc: 'A holy ruler: the realm stands together, and the gods smile on it.', bonus: { unity: 1, legit: 5, luck: 3 } },
  paladin:     { label: 'Paladin', desc: 'A crusading ruler: the realm\'s towns are held with zeal and the crown is trusted.', bonus: { defence: 15, legit: 3 } },
  druid:       { label: 'Druid', desc: 'A ruler of the old ways: the land is kind, the people grow, and the green world smiles on them.', bonus: { growth: 5, happiness: 1, luck: 3 } },
  bard:        { label: 'Bard', desc: 'A beloved ruler: courts abroad think well of you and the people are content.', bonus: { opinion: 5, happiness: 2 } },
  warlock:     { label: 'Warlock', desc: 'A ruler bound by pact: power comes easily, but the people mutter.', bonus: { authority: 1, happiness: -1 } },
  monk:        { label: 'Monk', desc: 'A disciplined ruler: recruits are trained hard and the people are at peace.', bonus: { recruitExp: 10, happiness: 1 } },
  death_knight:{ label: 'Death Knight', desc: 'A dread ruler: the armies fight like the damned, and the realm is afraid.', bonus: { combat: 8, happiness: -2, opinion: -3 } },
  shaman:      { label: 'Shaman', desc: 'A ruler who walks with the spirits: the people hold together and the roads are kind.', bonus: { unity: 1, march: -5 } },
  artificer:   { label: 'Artificer', desc: 'A tinkering ruler: workshops are better run, and the engineers bring walls down faster.', bonus: { b_workshop: 15, siege: 10 } },
  engineer:    { label: 'Engineer', desc: 'A builder-ruler: roads and walls rise quickly, and the realm\'s mines are well run.', bonus: { b_mine: 10, b_quarry: 10, siege: 5 } },
  alchemist:   { label: 'Alchemist', desc: 'A ruler of the alembic: physic for the people, and workshops that know their dyes and salts.', bonus: { b_workshop: 10, happiness: 1 } },
  necromancer: { label: 'Necromancer', desc: 'A ruler served by the dead: the realm costs less to keep, and few love it.', bonus: { buildUpkeep: -15, upkeep: -10, opinion: -5 } },
};
export const AUTHORITY_ORDER = Object.keys(AUTHORITIES);
// GOV-01: the doctrine a theocracy's Holy Synod proclaims in council; each is one order's wish.
export const DOCTRINES = {
  orthodoxy: { label: 'Orthodoxy', order: 'orthodox', desc: 'rite and law above all: the Hierarch is trusted.', bonus: { legit: 10 } },
  charity: { label: 'Charity', order: 'charitable', desc: 'alms and hospitals in every town: the people are content.', bonus: { happiness: 3 } },
  crusade: { label: 'Crusade', order: 'zealous', desc: 'the faith goes to war: soldiers fight harder and recruits come hardened.', bonus: { combat: 5, recruitExp: 5 } },
  contemplation: { label: 'Contemplation', order: 'mystic', desc: 'the cloisters study the heavens: learning and Unity grow.', bonus: { research: 1, unity: 1 } },
};

// Civics: how its institutions work. Two slots, a third with Civil service. `excl`: cannot stand
// together; `auth`: allowed only under these authorities.
export const CIVICS = {
  // military
  warrior_culture:   { family: 'Military', label: 'Warrior culture', desc: 'Every grown child learns arms: recruits start seasoned and fight harder.', bonus: { recruitExp: 10, combat: 4 } },
  standing_army:     { family: 'Military', label: 'Standing army', desc: 'Regiments in permanent pay: recruits are raised in less than half the time, and kept for less.', bonus: { recruitDays: -50, upkeep: -10, tax: -5 }, excl: ['citizen_militia'] },
  citizen_militia:   { family: 'Military', label: 'Citizen militia', desc: 'Townsfolk drill on feast days: towns defend themselves and recruits cost little, though they are green.', bonus: { defence: 30, recruitCost: -40, recruitExp: -10 }, excl: ['standing_army'] },
  fortress_society:  { family: 'Military', label: 'Fortress society', desc: 'Every town a stronghold: walls go up for half the cost and garrisons hold harder.', bonus: { defence: 15 }, wallsCost: 0.5 },
  frontier_rangers:  { family: 'Military', label: 'Frontier rangers', desc: 'Scouts know every path: armies march faster and surveyors find their way.', bonus: { march: 15, survey: -20 } },
  // economic
  merchant_guilds:   { family: 'Economic', label: 'Merchant guilds', desc: 'Chartered guilds run the markets and send factors abroad: markets earn more and one more envoy is free for trade.', bonus: { b_market: 30, diploCap: 1 } },
  agrarian_commonwealth: { family: 'Economic', label: 'Agrarian commonwealth', desc: 'Freeholders own their fields: farms yield more and families grow.', bonus: { b_farm: 10, growth: 5 } },
  master_craftsmen:  { family: 'Economic', label: 'Master craftsmen', desc: 'Guild masters train apprentices for years: workshops and smithies produce more.', bonus: { b_workshop: 15, b_smithy: 15 } },
  mining_consortium: { family: 'Economic', label: 'Mining consortium', desc: 'Investors pool their gold in deep works: mines and quarries produce more.', bonus: { b_mine: 15, b_quarry: 15 } },
  maritime_traders:  { family: 'Economic', label: 'Maritime traders', desc: 'Ships carry the realm\'s wares: every port you hold earns gold each month.', bonus: { portGold: 4 } },
  // political
  noble_houses:      { family: 'Political', label: 'Noble houses', desc: 'Great families hold land of the crown: Authority flows and new land is chartered cheaply.', bonus: { authority: 1, charter: -20 }, auth: ['hereditary_monarchy', 'elective_monarchy', 'military_autocracy'] },
  efficient_bureaucracy: { family: 'Political', label: 'Efficient bureaucracy', desc: 'Clerks, ledgers and audits: buildings cost less to keep.', bonus: { buildUpkeep: -20 } },
  rule_of_law:       { family: 'Political', label: 'Rule of law', desc: 'Courts above the ruler: the people are content and other courts trust your word.', bonus: { happiness: 3, opinion: 5, legit: 5 }, excl: ['court_intrigue'] },
  regional_autonomy: { family: 'Political', label: 'Regional autonomy', desc: 'Towns govern themselves: the frontier holds and towns are content, but the centre commands less.', bonus: { control: 10, happiness: 3, authority: -0.5 } },
  court_intrigue:    { family: 'Political', label: 'Court intrigue', desc: 'Whisperers in every hall: your operations abroad succeed more often.', bonus: { opsDc: -2, opinion: -3 }, excl: ['rule_of_law'] },
  // religious
  monastic_society:  { family: 'Religious', label: 'Monastic society', desc: 'Monasteries copy texts and tend the sick: Unity grows and the realm studies a little more.', bonus: { unity: 1, research: 1 } },
  divine_right:      { family: 'Religious', label: 'Divine right', desc: 'The ruler is chosen by the gods: legitimacy stands high.', bonus: { legit: 10, authority: 0.5 }, auth: ['hereditary_monarchy', 'elective_monarchy', 'theocracy'] },
  ancestral_traditions: { family: 'Religious', label: 'Ancestral traditions', desc: 'The dead are honoured at every hearth: Unity grows and successions are calm.', bonus: { unity: 1 }, calmSuccession: true },
  // knowledge
  scholarly_society: { family: 'Knowledge', label: 'Scholarly society', desc: 'Learning is prized: libraries and academies produce more.', bonus: { b_library: 25, b_academy: 25, research: 1 } },
  adventurer_culture:{ family: 'Knowledge', label: 'Adventurer culture', desc: 'Young people seek fortune abroad: companies move unseen and surveyors range far.', bonus: { opsDc: -1, survey: -15 } },
};
export const CIVIC_ORDER = Object.keys(CIVICS);
export const GOV = {
  slots: 2, extraSlotTech: 'civil_service',
  civicCost: { unity: 100 }, swapCost: { unity: 100, authority: 50 }, swapLegit: 5, civicCooldownDays: 730,
  reformCost: { authority: 200, unity: 200 }, reformLegit: 20, reformCooldownDays: 3650,
  crisisLegit: 40, // below this a hereditary succession turns to crisis
};

// ---- INS-01 · Institutions as political powers (ch. 12). The guilds, orders, academies and leagues
// that carry a vocation path grow into powers of their own: influence (0–100) follows what the realm
// invests in their path (staffed sites, members, knowledge, privileges); loyalty (0–100) follows how
// the crown treats them. `buildings` are their sites, `members` the classes that belong to them,
// `techs` the knowledge of their path. `guards` names the laws and civics they defend at 60 influence.
export const INSTITUTIONS = {
  smiths_guild:    { label: "Smiths' and engineers' guild", short: "Smiths' guild", buildings: ['smithy', 'mine', 'workshop', 'factory', 'colliery'], members: ['engineer', 'artificer'],
    techs: ['ironworking', 'refined_metallurgy', 'steel_making', 'plate_armour', 'mechanical_principles', 'siege_engineering', 'water_mills'], guards: { civics: ['master_craftsmen', 'mining_consortium'] },
    desc: 'Masters of forge, mine and mechanism. They guard their crafts and their charters.' },
  holy_order:      { label: 'Holy order', short: 'Holy order', buildings: ['temple', 'infirmary'], members: ['priest', 'paladin', 'monk'],
    techs: ['folk_remedies', 'poor_relief', 'star_calendars'], guards: { law: 'forbidden', civics: ['divine_right', 'monastic_society'] },
    desc: 'Priests, healers and knights of the faith. They will not suffer the dead to be raised.' },
  mage_academy:    { label: 'Mage academy', short: 'Academy', buildings: ['academy', 'library', 'crystal'], members: ['mage', 'warlock', 'alchemist'],
    techs: ['systematic_inquiry', 'astronomy', 'arcane_theory', 'warding_circles', 'crystal_lore', 'alchemy'], guards: { civics: ['scholarly_society'] },
    desc: 'Scholars of the arcane and the alembic, jealous of their libraries.' },
  merchant_league: { label: 'Merchant league', short: 'League', buildings: ['market', 'granary'], members: ['bard', 'rogue'],
    techs: ['guild_charters', 'census_rolls', 'diplomatic_corps'], guards: { civics: ['merchant_guilds', 'maritime_traders'] },
    desc: 'Factors, bankers and shipowners. Gold is their voice.' },
  necro_society:   { label: 'Necromantic society', short: 'Society', buildings: ['ossuary'], members: ['necromancer', 'death_knight'],
    techs: ['death_lore', 'reanimation', 'soul_binding'], guards: { law: 'permitted' },
    desc: 'The keepers of death-lore. Once the dead walk by law, they mean to keep it so.' },
};
export const INST = {
  found: 20,               // an institution forms when its weight in the realm reaches this
  step: 2,                 // influence moves at most this far a month
  perSite: 3, perMember: 6, perTech: 3, perPrivilege: 10,
  block: 60, autonomy: 80, autonomyLoyalty: 40, returnLoyalty: 55,
  dues: 0.04,              // gold a month per point of influence, into its treasury
  output: 0.1,             // its sites produce +influence/10 % while it is loyal (40+), −10% when autonomous
  demandEvery: [36, 84], demandMonths: 12, firstDemand: 30,
  restrictMonths: 120, restrictBy: 25,
  cost: { restrict: { authority: 25 }, reform: { gold: 150, authority: 15 }, confront: { authority: 40 } },
};

// ---- MAT-01 · Conventional mastery (ch. 19): pillars built from existing vocations, traditions
// and institutions. No new currency, no resistance to magic. Each pillar stands while its
// conditions hold; four make a realm of conventional identity a Martial Mastery or a Classical
// Civilization (a title: an eligibility tag, not a further reward).
export const PILLARS = {
  academy:  { label: 'Royal military academy', need: 'Drill regulations, a staffed barracks and a warrior or ranger at home', bonus: { recruitExp: 5, recruitDays: -15 }, martial: true },
  smiths:   { label: "Master smiths' guild", need: "Refined metallurgy and a smiths' guild of 40+ influence", bonus: { b_smithy: 15 } },
  standing: { label: 'Professional standing army', need: 'Professional regiments or the Standing army civic, and 1,500 soldiers', bonus: { combat: 3, upkeep: 10 }, martial: true },
  siege:    { label: 'Siege engineering school', need: 'Siege engineering and an engineer or artificer in your hall', bonus: { siege: 15, defence: 5 }, martial: true },
  knights:  { label: 'Knightly orders', need: 'Horse breeding, a staffed stud, and a holy order or a warrior or paladin of level 5+', bonus: { combat: 4 }, martial: true },
  banks:    { label: 'Banking houses', need: 'Guild charters and a merchant league of 40+ influence', bonus: { tax: 5, b_market: 10 } },
  civil:    { label: 'Civil service', need: 'Civil service and a staffed courthouse', bonus: { control: 5, legit: 3 } },
};
export const MASTERY = { title: 4 };

// ---- PRG-01 · Civilian roles of vocations: court offices held by a character at home.
// Power is the holder's proficiency in their class (0–20).
export const POSTS = {
  works:  { label: 'Master of works', classes: ['engineer', 'artificer'], desc: 'Construction, roads and mines: buildings, town promotions and links finish 1.5% sooner per point of proficiency (at most 25%); mines and quarries yield +1% per point.' },
  physic: { label: 'Court alchemist', classes: ['alchemist'], desc: 'Medicine, preservation and dyes: food spoils 2% less per point of proficiency and famine kills 2% fewer (at most 40%); workshops yield +1% per point.' },
};

// UX-02: what a player may delegate to the administration (see planCiv in ai.js)
// UX-03: a gift between courts: gold for goodwill that fades over two years
export const GIFT = { amounts: [50, 150, 400], every: 180, fade: 730, per: 8, max: 30 };
export const DOMAINS = {
  research: { label: 'Research', desc: 'Choose what the scholars study when a field falls idle, and where they focus.' },
  construction: { label: 'Public construction', desc: 'Build where there are idle hands and a need, raise towns a tier, roads, production methods.' },
  trade: { label: 'Trade and distribution', desc: 'Import materials the realm cannot make; sell surplus when the treasury runs low.' },
  finance: { label: 'Credit and levies', desc: 'Borrow when the treasury is empty, repay dear loans, levy savings in wartime.' },
  settlement: { label: 'Population and settlement', desc: 'Charter land, found villages, set the movement and admission policies.' },
  investment: { label: 'Private investment', desc: 'Let townsfolk build with their savings while timber and stone are plentiful; keep the materials for the crown when they run short.' },
  relief: { label: 'Regional relief', desc: 'Buy food when the granaries run low; turn workshops into farms when famine looms.' },
  exploration: { label: 'Surveyors', desc: 'Send idle surveyors to the nearest land not yet surveyed.' },
  threats: { label: 'Local threats', desc: 'Send troops against lairs and bands when the odds are good.' },
  recruitment: { label: 'Military recruitment', desc: 'Keep the standing army at what the treasury can pay; send soldiers home in arrears.' },
};
// Review: the council's mandate. Delegation carries intentions, not only Auto or Manual: what public
// works should favour, how much of the month's income the council may spend, the gold it must
// never touch, and whether great works wait for the ruler's seal.
export const MANDATE = {
  focus: {
    balanced: { label: 'Balanced development', desc: 'Build what each town needs most.', weight: {} },
    economy: { label: 'Economic expansion', desc: 'Favour farms, camps, quarries, mines, workshops and markets.', weight: { farm: 1.5, forest: 1.5, quarry: 1.5, mine: 1.6, smithy: 1.4, workshop: 1.5, market: 1.6, colliery: 1.4, factory: 1.4 } },
    welfare: { label: 'Population and welfare', desc: 'Favour temples, infirmaries, granaries, wells, aqueducts and courthouses.', weight: { temple: 1.6, infirmary: 1.8, granary: 1.6, well: 1.5, aqueduct: 1.6, courthouse: 1.5, library: 1.2 } },
    military: { label: 'Military preparedness', desc: 'Favour barracks, walls, watchtowers, smithies and horse runs.', weight: { barracks: 2, walls: 1.8, watchtower: 1.8, smithy: 1.5, stud: 1.4 } },
    infrastructure: { label: 'Regional infrastructure', desc: 'Favour roads, granaries and markets that bind the towns together.', weight: { granary: 1.5, market: 1.5 }, roads: true },
  },
  focusOrder: ['balanced', 'economy', 'welfare', 'military', 'infrastructure'],
  budgets: [null, 1, 0.5, 0.25, 0.1],     // share of the month's income the council may spend (null: no limit)
  reserves: [0, 150, 300, 600, 1200],     // gold the council never spends below
  major: 100,                             // a work of this much gold or more is great: it may wait for the ruler
  proposals: 4, expires: 90,              // proposals kept at once, and days a proposal stands
  defaults: { focus: 'balanced', budget: null, reserve: 150, approve: false },
};

// ASP-3 · Legendary projects. Wonders of the world (one of each in the world: the first realm to
// finish it holds it) and doom weapons (built in the open, feared by every court, used in war).
// A work is raised in three stages in one of your towns; each stage has a cost to begin and a cost
// each month. `bonus` is what holding a finished wonder gives the realm (bonus.js keys).
const stg = (labels, months, start, monthly) => labels.map((label, i) => ({ label, months: months[i], start: start[i], monthly: monthly[i] }));
export const GREAT_WORKS = {
  great_library: { kind: 'wonder', label: 'The Great Library', icon: '📚', tech: 'public_archives', building: 'library',
    text: 'Every book in the known world, copied and kept. Scholars come from every court.',
    bonus: { research: 3, opinion: 3 },
    stages: stg(['Foundations', 'The reading halls', 'The collection'], [12, 18, 12],
      [{ gold: 150, stone: 80 }, { gold: 120, timber: 60 }, { gold: 200, civgoods: 40 }], [{ gold: 5, stone: 3 }, { gold: 7, timber: 2 }, { gold: 9, civgoods: 2 }]) },
  beacon: { kind: 'wonder', label: 'The Beacon of the Straits', icon: '🗼', tech: 'navigation', coastal: true,
    text: 'A tower of fire over the sea lanes: ships steer by it, and pay to anchor beneath it.',
    bonus: { portGold: 4, survey: -20 },
    stages: stg(['The mole', 'The tower', 'The fire'], [12, 18, 12],
      [{ gold: 120, stone: 100 }, { gold: 120, stone: 80 }, { gold: 150, timber: 80 }], [{ gold: 5, stone: 4 }, { gold: 6, stone: 4 }, { gold: 7, timber: 3 }]) },
  terraces: { kind: 'wonder', label: 'The Garden Terraces', icon: '🌿', tech: 'irrigation',
    text: 'Stepped gardens watered by wheels and channels: a marvel, and a granary.',
    bonus: { growth: 8, happiness: 2 },
    stages: stg(['Channels and wheels', 'The terraces', 'The planting'], [12, 18, 12],
      [{ gold: 120, stone: 60 }, { gold: 140, stone: 80 }, { gold: 160, timber: 40 }], [{ gold: 5, stone: 3 }, { gold: 6, stone: 3 }, { gold: 8 }]) },
  long_wall: { kind: 'wonder', label: 'The Long Wall', icon: '🧱', tech: 'fortification', building: 'walls',
    text: 'A wall of towers along the marches, garrisoned and supplied: every fort in the realm holds longer.',
    bonus: { defence: 20, upkeep: -5 },
    stages: stg(['The line', 'The towers', 'The garrisons'], [12, 24, 12],
      [{ gold: 150, stone: 150 }, { gold: 150, stone: 150 }, { gold: 150, equipment: 40 }], [{ gold: 5, stone: 6 }, { gold: 6, stone: 6 }, { gold: 8, equipment: 2 }]) },
  dawn_sanctum: { kind: 'wonder', label: 'The Sanctum of the Dawn', icon: '☀', tech: 'consecration', building: 'temple',
    text: 'The greatest temple of the age: pilgrims, processions, and a crown blessed in its light.',
    bonus: { legit: 10, unity: 1, happiness: 2 },
    stages: stg(['The sacred ground', 'The great dome', 'The consecration'], [12, 18, 12],
      [{ gold: 150, stone: 100 }, { gold: 180, stone: 80 }, { gold: 200, mana: 60 }], [{ gold: 6, stone: 3 }, { gold: 8, stone: 3 }, { gold: 9 }]) },
  world_tree: { kind: 'wonder', label: 'The World Tree', icon: '🌳', tech: 'heartwood_pact',
    text: 'A seed of the first forest, sung into growth: its roots run under the whole realm.',
    bonus: { growth: 4, b_farm: 15, b_grove: 30 },
    stages: stg(['The seed', 'The sapling', 'The crown'], [12, 18, 12],
      [{ gold: 100, mana: 60 }, { gold: 120, mana: 80 }, { gold: 150, mana: 100 }], [{ gold: 4, mana: 3 }, { gold: 5, mana: 3 }, { gold: 6, mana: 4 }]) },
  grand_exchange: { kind: 'wonder', label: 'The Grand Exchange', icon: '⚖', tech: 'guild_charters', building: 'market',
    text: 'A hall where the world\'s merchants meet: prices are set here, and fortunes made.',
    bonus: { tax: 10, b_market: 20 },
    stages: stg(['The charter', 'The hall', 'The first fair'], [12, 18, 12],
      [{ gold: 200, stone: 60 }, { gold: 200, timber: 60 }, { gold: 250, civgoods: 60 }], [{ gold: 6, stone: 2 }, { gold: 8, timber: 2 }, { gold: 10, civgoods: 2 }]) },

  storm_engine: { kind: 'doom', label: 'The Storm Engine', icon: '⛈', tech: 'stormcalling', tech2: 'enchanted_machinery',
    text: 'Gears and lightning-rods the size of towers, that pull storms out of the sky and set them down where they are aimed.',
    strike: 'A great storm on a province at war with you: a fifth of the soldiers there fall, and the town loses a twentieth of its people and one building.',
    use: { mana: 250, cd: 1080 },
    stages: stg(['The great frame', 'The engines', 'The first storm'], [12, 24, 12],
      [{ gold: 250, iron: 80, stone: 100 }, { gold: 250, equipment: 80 }, { gold: 300, mana: 200 }], [{ gold: 8, iron: 3 }, { gold: 10, equipment: 3, mana: 4 }, { gold: 12, mana: 8 }]) },
  sun_lance: { kind: 'doom', label: 'The Sun Lance', icon: '☄', tech: 'elemental_binding', tech2: 'arcane_theory',
    text: 'A spire of crystal that gathers the sun for a year and lets it go in a single stroke.',
    strike: 'A beam on an enemy town at war with you: its walls and two buildings are destroyed, a twelfth of its people die, and a third of the soldiers there burn.',
    use: { mana: 300, cd: 1080 },
    stages: stg(['The spire', 'The lenses', 'The first light'], [12, 24, 12],
      [{ gold: 250, stone: 150 }, { gold: 250, mana: 150 }, { gold: 300, mana: 250 }], [{ gold: 8, stone: 4 }, { gold: 10, mana: 6 }, { gold: 12, mana: 8 }]) },
  plague_spire: { kind: 'doom', label: 'The Plague Spire', icon: '☣', tech: 'death_lore', tech2: 'soul_binding',
    text: 'A tower of bone that breathes a sickness on the wind. The sickness does not ask whose land it crosses.',
    strike: 'A plague on a province at war with you and on every province around it, whoever holds them: an eighth of the people of the target die and a sixteenth around it, and its fields fail for a year. The dead feed the spire: soul essence.',
    use: { mana: 200, essence: 40, cd: 1080 },
    stages: stg(['The bone foundations', 'The spire', 'The breathing'], [12, 24, 12],
      [{ gold: 200, stone: 100, essence: 40 }, { gold: 200, essence: 60 }, { gold: 250, essence: 80 }], [{ gold: 7, essence: 2 }, { gold: 9, essence: 3 }, { gold: 11, essence: 4 }]) },
};

// ASP-4 · Minor peoples: independent free cities, holds, circles, hordes and companies that are not
// realms. Each lives in one province nobody owns. Courts compete for their favour (influence 0–100);
// the court they favour most (50+, and 10 ahead of the next) is their patron and has `bonus` and
// `gives` (goods each month). `asks` are the goods they may ask for. Raiders (`raids`) strike the
// towns of courts that have not won them over. `pop` is how many live there; `guard` their fighters.
export const MINOR_KINDS = {
  free_city: { label: 'Free city', icon: '⚖', name: (n) => `Free City of ${n}`, pop: [5000, 9000], guard: 900,
    desc: 'Merchants and guilds who answer to no crown. Their patron\'s coffers fill from their fairs.',
    bonus: { tax: 5 }, gives: { gold: 8 }, asks: ['gold', 'timber', 'stone'] },
  mercenaries: { label: 'Mercenary company', icon: '⚔', name: (n) => `The ${n} Company`, pop: [1800, 2600], guard: 1600,
    desc: 'Soldiers for hire who keep their own fort. Their friends may hire whole companies of trained men.',
    bonus: { recruitExp: 5 }, gives: {}, asks: ['gold', 'equipment', 'food'], hire: { men: 600, gold: 180, every: 360, min: 30 } },
  druid_circle: { label: 'Druid circle', icon: '❦', name: (n) => `Circle of ${n}`, pop: [1200, 2400], guard: 500, terrain: ['forest', 'marsh'],
    desc: 'Keepers of an old wood. They teach their friends the ways of field and grove.',
    bonus: { growth: 3, b_farm: 5 }, gives: { mana: 2 }, asks: ['food', 'mana'] },
  dwarf_hold: { label: 'Mountain hold', icon: '⛏', name: (n) => `${n} Hold`, pop: [3000, 6000], guard: 1200, terrain: ['mountains', 'hills'],
    desc: 'A clan hold cut deep into the rock. Its patron is paid in ore and cut stone.',
    bonus: { b_mine: 10 }, gives: { iron: 6, stone: 4 }, asks: ['food', 'timber'] },
  nomads: { label: 'Nomad horde', icon: '♞', name: (n) => `The ${n} Horde`, pop: [2500, 4500], guard: 1400, terrain: ['plains', 'desert', 'tundra'], raids: true,
    desc: 'Riders of the open land. They raid those who have not won them over, and lend horses and speed to those who have.',
    bonus: { march: -8 }, gives: { horses: 4 }, asks: ['gold', 'food', 'civgoods'] },
  wizard_tower: { label: 'Wizards\' tower', icon: '✶', name: (n) => `Tower of ${n}`, pop: [600, 1200], guard: 600,
    desc: 'A tower of scholars of the arts, jealous of their learning, generous to their friends.',
    bonus: { research: 1 }, gives: { mana: 4 }, asks: ['gold', 'civgoods', 'mana'] },
  pirates: { label: 'Pirate haven', icon: '⚓', name: (n) => `${n} Haven`, pop: [1500, 3000], guard: 1000, coastal: true, raids: true,
    desc: 'A cove of free captains. They prey on the ports of those who have not won them over, and share the takings with their friends.',
    bonus: { portGold: 2 }, gives: { gold: 4 }, asks: ['gold', 'timber', 'food'] },
};
export const MINOR = {
  perCiv: 1.5, extra: 1, perProvinces: 20, minFromCapital: 3,  // about one per 20 provinces, at most 1.5 a realm
  court: { gold: 60, influence: 10, every: 90 },          // envoys and gifts
  quest: { influence: 25, every: [360, 720], lasts: 360, amounts: { gold: 120, timber: 120, stone: 100, food: 3, equipment: 60, mana: 80, civgoods: 60 } },
  decay: 1, neighbour: 0.5, patron: 50, lead: 10,
  integrate: { influence: 80, authority: 100 },
  subdue: { ratio: 1.2, loss: 0.3, popLoss: 0.2, opinion: -15, years: 10 },
  raid: { chance: 0.06, safe: 20, gold: 25, food: 0.25 },
};
