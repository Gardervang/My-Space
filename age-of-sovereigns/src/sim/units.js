// Unit archetypes (GDD ch. 16–17, vertical slice: 15–20). An army keeps one count of living
// soldiers (`men`, the number every ledger and casualty rule uses) and a composition `mix`
// {archetype: soldiers} that always sums to it. Archetypes change how the army fights, marches,
// besieges and pursues, and what it costs. Batteries (guns) and the raised dead remain their own
// formations and count as two further archetypes.
//
// Per archetype: m melee, r ranged (strongest in the opening volleys), s shock (the charge, first
// day only), al anti-large (bonus per share of enemy horse), d protection (divides damage taken),
// pen armour penetration (strips enemy protection), siege, speed, mounted, cost/upkeep per 100.
// Specialized resources: horse needs horses, battle mages mana crystals, the bound dead soul essence.
import { TECHS } from './data.js';
import { has, settledProvinces } from './sim.js';
import { magePool } from './specialists.js';
import { permits } from './paths.js';

import { profileFor, patternSpeed } from './patterns.js';
export const UNITS = {
  spearmen:     { label: 'Spearmen', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 100, acc: 0.65, pen: 0.1, ch: { piercing: 0.8, blunt: 0.2 } }, brace: 0.3, armour: 0.2, shield: 0.25, evasion: 0.05, m: 1, d: 1, al: 0.3, desc: 'The line of every army: spear and shield, some use against horse.' },
  shield_guards:{ label: 'Shield guards', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 85, acc: 0.6, pen: 0.1, ch: { piercing: 0.6, blunt: 0.4 } }, armour: 0.35, shield: 0.55, evasion: 0.02, m: 0.85, d: 1.35, needs: 'masonry', cost: { equipment: 8 }, desc: 'A wall of heavy shields: they hit softly and are very hard to hurt.' },
  men_at_arms:  { label: 'Men-at-arms', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 120, acc: 0.65, pen: 0.2, ch: { slashing: 0.6, blunt: 0.2, piercing: 0.2 } }, armour: 0.42, shield: 0.2, evasion: 0.03, m: 1.2, d: 1.15, needs: 'refined_metallurgy', cost: { equipment: 10 }, desc: 'Armoured professionals with sword, axe and mail.' },
  pikemen:      { label: 'Pikemen', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 90, acc: 0.6, pen: 0.2, ch: { piercing: 1 } }, brace: 1.2, armour: 0.25, evasion: 0.02, m: 0.9, d: 1.1, al: 1.2, needs: 'drill_regulations', cost: { equipment: 5 }, desc: 'Drilled squares of long pikes: cavalry that charges them dies.' },
  halberdiers:  { label: 'Halberdiers', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 125, acc: 0.65, pen: 0.35, ch: { slashing: 0.5, piercing: 0.4, blunt: 0.1 } }, brace: 0.8, armour: 0.3, evasion: 0.03, m: 1.25, d: 1.1, al: 0.8, needs: 'steel_making', cost: { equipment: 12 }, desc: 'Steel-headed polearms: they cut, hook and stop horses.' },
  swordsmen:    { label: 'Sword regiments', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 140, acc: 0.7, pen: 0.25, ch: { slashing: 0.8, piercing: 0.2 } }, armour: 0.42, shield: 0.25, evasion: 0.05, m: 1.4, d: 1.2, needs: 'professional_regiments', cost: { gold: 10, equipment: 15 }, upkeep: { gold: 1 }, desc: 'Professional elite in standing pay: the best foot soldiers money buys.' },
  slingers:     { label: 'Slingers', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 60, acc: 0.5, pen: 0, del: 'projectile', ch: { blunt: 1 } }, melee: { B: 50, acc: 0.55, ch: { blunt: 1 } }, armour: 0.05, evasion: 0.1, m: 0.5, r: 0.6, d: 0.85, desc: 'Herders with slings: cheap opening stones, weak at close quarters.' },
  archers:      { label: 'Archers', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 100, acc: 0.55, pen: 0.1, del: 'projectile', ch: { piercing: 1 } }, melee: { B: 60, acc: 0.55, ch: { slashing: 0.5, piercing: 0.5 } }, armour: 0.1, evasion: 0.08, m: 0.6, r: 1, d: 0.85, cost: { equipment: 3 }, desc: 'Hunting bows in volleys: they thin the enemy before the lines meet.' },
  longbowmen:   { label: 'Longbowmen', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 150, acc: 0.6, pen: 0.3, del: 'projectile', ch: { piercing: 1 } }, melee: { B: 70, acc: 0.55, ch: { slashing: 0.5, piercing: 0.5 } }, armour: 0.1, evasion: 0.08, m: 0.7, r: 1.5, d: 0.85, needs: 'longbows', cost: { gold: 5, equipment: 4 }, desc: 'Years of practice behind every arrow: devastating volleys.' },
  crossbowmen:  { label: 'Crossbowmen', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 120, acc: 0.6, pen: 0.65, del: 'projectile', ch: { piercing: 1 } }, melee: { B: 60, acc: 0.55, ch: { slashing: 0.5, piercing: 0.5 } }, armour: 0.2, evasion: 0.05, m: 0.6, r: 1.2, pen: 0.5, d: 0.9, needs: 'mechanical_principles', cost: { equipment: 8 }, desc: 'Bolts that punch through armour: they strip the enemy\'s protection.' },
  musketeers:   { label: 'Musketeers', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 165, acc: 0.55, pen: 0.8, del: 'ballistic', ch: { piercing: 0.8, fire: 0.2 } }, melee: { B: 70, acc: 0.55, ch: { piercing: 0.6, blunt: 0.4 } }, armour: 0.15, evasion: 0.04, m: 0.7, r: 1.6, pen: 0.7, d: 0.9, needs: 'manufactories', alt: 'gunpowder', cost: { gold: 5, equipment: 20 }, upkeep: { equipment: 0.5 }, desc: 'Firearms from the manufactories: heavy volleys through any armour, at a cost in shot.' },
  light_horse:  { label: 'Light horse', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 230, acc: 0.65, pen: 0.1, ch: { slashing: 0.6, piercing: 0.4 } }, charge: 0.6, armour: 0.15, evasion: 0.15, m: 0.9, s: 0.6, d: 0.95, mounted: true, pursuit: 2, speed: 1.3, needs: 'horse_breeding', cost: { gold: 10, horses: 20 }, upkeep: { gold: 1 }, desc: 'Scouts and raiders: fast, deadly in pursuit, poor against a steady line.' },
  lancers:      { label: 'Lancers', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 260, acc: 0.65, pen: 0.2, ch: { piercing: 0.8, blunt: 0.2 } }, charge: 1.2, brace: 0.2, armour: 0.3, evasion: 0.08, m: 1, s: 1.2, al: 0.2, d: 1, mounted: true, pursuit: 2, speed: 1.2, needs: 'drill_regulations', horse: true, cost: { gold: 15, equipment: 10, horses: 25 }, upkeep: { gold: 1.5 }, desc: 'Drilled horse with lances: a charge that breaks lines on open ground.' },
  knights:      { label: 'Knights', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 340, acc: 0.7, pen: 0.3, ch: { piercing: 0.5, slashing: 0.3, blunt: 0.2 } }, charge: 1.8, armour: 0.55, shield: 0.2, evasion: 0.04, m: 1.4, s: 1.8, d: 1.4, mounted: true, pursuit: 2, speed: 1.1, needs: 'plate_armour', horse: true, cost: { gold: 40, equipment: 30, horses: 30 }, upkeep: { gold: 3 }, desc: 'Plate-armoured riders on great horses: the most terrible charge there is, and the most costly.' },
  engineers:    { label: 'Engineers', family: 'Siege', size: 'standard', role: 'front', melee: { B: 70, acc: 0.55, ch: { blunt: 0.6, slashing: 0.4 } }, armour: 0.15, evasion: 0.03, m: 0.7, d: 0.9, siege: 3, needs: 'mechanical_principles', cost: { gold: 10, equipment: 5 }, desc: 'Sappers and miners: walls come down three times as fast where they dig.' },
  siege_engines:{ label: 'Siege engines', family: 'Siege', size: 'standard', role: 'support', ranged: { B: 75, acc: 0.4, pen: 0.5, del: 'ballistic', area: true, ch: { blunt: 0.8, piercing: 0.2 } }, melee: { B: 30, acc: 0.5, ch: { blunt: 1 } }, armour: 0.1, evasion: 0, m: 0.3, r: 0.3, d: 0.8, siege: 6, speed: 0.75, needs: 'siege_engineering', cost: { gold: 20, equipment: 10, timber: 20 }, upkeep: { gold: 1 }, desc: 'Trebuchets, rams and towers with their crews: they break cities and slow the march.' },
  battle_mages: { label: 'Battle mages', family: 'Arcane', size: 'standard', role: 'support', ranged: { B: 140, acc: 0.7, pen: 0, del: 'explosive', area: true, ch: { arcane: 0.6, fire: 0.3, force: 0.1 } }, melee: { B: 60, acc: 0.55, ch: { force: 1 } }, barrier: 3, armour: 0.05, evasion: 0.05, m: 0.6, r: 1.4, pen: 0.6, d: 0.9, needs: 'crystal_lore', cost: { gold: 10, mana: 12 }, upkeep: { mana: 1 }, desc: 'Scholars with crystal foci: fire and force in the opening volleys, through any armour. Each 100 cost 12 mana crystals.' },
  bound_dead:   { label: 'Bound dead', family: 'Undead', size: 'standard', role: 'front', melee: { B: 130, acc: 0.6, pen: 0.15, ch: { slashing: 0.5, blunt: 0.5 } }, armour: 0.4, evasion: 0, mindless: true, res: { piercing: 0.7, slashing: 0.9, radiant: 2.5, necrotic: 0, poison: 0, disease: 0, psychic: 0 }, m: 1.3, d: 1.4, needs: 'reanimation', law: 'reanimation', cost: { essence: 15 }, upkeep: { essence: 0.5 }, eats: false, desc: 'Armoured dead bound with soul essence: they hit hard and do not feel wounds. Each 100 cost 15 soul essence.' },
  dragon_riders:{ label: 'Dragon riders', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 420, acc: 0.7, pen: 0.4, reach: ['ground', 'air'], ch: { slashing: 0.4, piercing: 0.3, fire: 0.3 } }, charge: 1.5, armour: 0.45, evasion: 0.1, m: 1.8, s: 1.6, d: 1.6, mounted: true, pursuit: 3, speed: 1.6, needs: 'dragon_rider_orders', cost: { gold: 80, equipment: 20 }, upkeep: { gold: 5 }, desc: 'Riders on dragons reared, bonded or bound: claws and fire on the wings of the battle, and the only soldiers who can meet a wyrm in the air.' },
};
// ---- ASP-6: military identity. Each archetype has a purpose, not only more strength: guards that
// do not break, horse archers that skirmish, rifles that out-range, constructs that feel no fear,
// spirits that ignore arrows, priests that ward the line, beasts and living trees that break walls.
Object.assign(UNITS, {
  // Conventional
  royal_guards: { label: 'Royal guards', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 150, acc: 0.72, pen: 0.3, ch: { slashing: 0.6, piercing: 0.4 } }, armour: 0.5, shield: 0.35, evasion: 0.04, m: 1.5, d: 1.45, needs: 'imperial_administration', cost: { gold: 20, equipment: 20 }, upkeep: { gold: 2 }, desc: 'The crown\'s own picked veterans in the finest harness: the last to break.' },
  horse_archers: { label: 'Horse archers', family: 'Cavalry', size: 'large', role: 'front', wings: true, ranged: { B: 110, acc: 0.5, pen: 0.1, del: 'projectile', ch: { piercing: 1 } }, melee: { B: 120, acc: 0.6, pen: 0.1, ch: { slashing: 0.6, piercing: 0.4 } }, armour: 0.1, evasion: 0.18, m: 0.7, r: 1.1, s: 0.3, d: 0.9, mounted: true, pursuit: 2, speed: 1.35, needs: 'longbows', horse: true, cost: { gold: 12, horses: 20 }, upkeep: { gold: 1 }, desc: 'Riders who shoot from the saddle: they bleed a slow enemy and are gone before it closes.' },
  // Industrial
  grenadiers: { label: 'Grenadiers', family: 'Infantry', size: 'standard', role: 'front', ranged: { B: 90, acc: 0.5, pen: 0.3, del: 'explosive', area: true, ch: { fire: 0.5, blunt: 0.5 } }, melee: { B: 130, acc: 0.65, pen: 0.2, ch: { piercing: 0.5, blunt: 0.5 } }, armour: 0.25, evasion: 0.03, m: 1.2, r: 0.8, d: 1.1, needs: 'gunpowder', cost: { gold: 8, equipment: 18 }, upkeep: { equipment: 0.4 }, desc: 'Big men with powder bombs: they blast a hole in a dense line before they storm it.' },
  riflemen: { label: 'Riflemen', family: 'Ranged', size: 'standard', role: 'support', ranged: { B: 200, acc: 0.62, pen: 0.85, del: 'ballistic', ch: { piercing: 0.85, fire: 0.15 } }, melee: { B: 70, acc: 0.55, ch: { piercing: 0.6, blunt: 0.4 } }, armour: 0.12, evasion: 0.06, m: 0.7, r: 1.9, pen: 0.8, d: 0.95, needs: 'steam_power', cost: { gold: 6, equipment: 24 }, upkeep: { equipment: 0.6 }, desc: 'Rifled barrels from the steam works: aimed fire at ranges no bow can answer.' },
  steam_armour: { label: 'Steam armour', family: 'Construct', size: 'large', role: 'front', melee: { B: 320, acc: 0.6, pen: 0.5, ch: { blunt: 0.8, fire: 0.2 } }, armour: 0.7, evasion: 0, res: { fire: 0.7, poison: 0, disease: 0, psychic: 0.5 }, m: 2, s: 1, d: 2, speed: 0.8, siege: 2, needs: 'steam_power', cost: { gold: 40, equipment: 30, coal: 20 }, upkeep: { coal: 1 }, eats: false, desc: 'Boilered iron suits worked by a crew inside: slow, nearly unkillable, and they batter walls.' },
  clockwork_constructs: { label: 'Clockwork constructs', family: 'Construct', size: 'standard', role: 'front', melee: { B: 140, acc: 0.6, pen: 0.2, ch: { blunt: 0.6, slashing: 0.4 } }, armour: 0.55, evasion: 0, mindless: true, res: { poison: 0, disease: 0, psychic: 0, necrotic: 0 }, m: 1.3, d: 1.5, needs: 'automata', cost: { gold: 10, equipment: 25 }, upkeep: { gold: 0.5 }, eats: false, desc: 'Wound brass soldiers: they need no bread and feel no fear, but they never learn.' },
  airships: { label: 'Aerial warships', family: 'Air', size: 'large', role: 'support', ranged: { B: 260, acc: 0.5, pen: 0.5, del: 'explosive', area: true, reach: ['ground', 'air'], ch: { fire: 0.5, blunt: 0.5 } }, melee: { B: 40, acc: 0.5, ch: { blunt: 1 } }, armour: 0.2, evasion: 0.1, m: 0.4, r: 2.2, d: 1.1, speed: 1.2, needs: 'war_airships', cost: { gold: 60, equipment: 30, timber: 40, coal: 20 }, upkeep: { gold: 3, coal: 1 }, eats: false, desc: 'Gasbags and gondolas: bombs from above on any formation, and guns that can meet a wyrm in the air.' },
  steam_tanks: { label: 'Steam tanks', family: 'Construct', size: 'large', role: 'front', ranged: { B: 180, acc: 0.55, pen: 0.9, del: 'ballistic', ch: { fire: 0.4, blunt: 0.6 } }, melee: { B: 380, acc: 0.6, pen: 0.6, ch: { blunt: 1 } }, armour: 0.85, evasion: 0, res: { fire: 0.6, piercing: 0.3, slashing: 0.2, poison: 0, disease: 0, psychic: 0.5 }, m: 2.6, r: 1.2, s: 1.4, d: 2.6, speed: 0.75, siege: 4, needs: 'steam_tanks', cost: { gold: 70, equipment: 40, coal: 30 }, upkeep: { gold: 2, coal: 2 }, eats: false, desc: 'The Crawling Fortress rebuilt: iron hulls on chains with a gun in the bow. They break lines and gates alike, and little short of a dragon stops them.' }, // IND-01
  // GUN-01: the manufactories' guns, for an industrial realm only
  shotgunners: { label: 'Shotgunners', family: 'Infantry', size: 'standard', role: 'front', path: 'industrial', ranged: { B: 170, acc: 0.75, pen: 0.35, del: 'ballistic', area: true, ch: { piercing: 0.8, blunt: 0.2 } }, melee: { B: 150, acc: 0.7, pen: 0.4, ch: { piercing: 0.6, blunt: 0.4 } }, brace: 0.9, armour: 0.2, evasion: 0.04, m: 1.45, r: 0.7, al: 0.7, d: 1.0, siege: 1.5, needs: 'scatterguns', cost: { gold: 6, equipment: 20 }, upkeep: { equipment: 0.5 }, desc: 'Short barrels and a fistful of shot: useless at a distance, murderous at arm\'s length. A charge into them dies in the smoke, and they clear a breach or a street like nothing else.' },
  sharpshooters: { label: 'Sharpshooters', family: 'Ranged', size: 'standard', role: 'support', path: 'industrial', ranged: { B: 260, acc: 0.85, pen: 0.95, del: 'ballistic', ch: { piercing: 1 } }, melee: { B: 50, acc: 0.5, ch: { piercing: 0.6, blunt: 0.4 } }, armour: 0.08, evasion: 0.14, m: 0.5, r: 2.4, pen: 0.9, d: 0.9, needs: 'marksman_rifles', cost: { gold: 12, equipment: 26 }, upkeep: { gold: 0.5, equipment: 0.5 }, desc: 'Long rifles with glass sights, fired from cover: one shot, one officer. An army facing them loses its commanders\' grip, and its commander may not leave the field.' },
  // Deathbound (by law)
  wraiths: { label: 'Wraiths', family: 'Undead', size: 'standard', role: 'front', melee: { B: 110, acc: 0.7, pen: 0.9, ch: { necrotic: 0.7, psychic: 0.3 } }, armour: 0, evasion: 0.3, mindless: true, res: { piercing: 0.3, slashing: 0.3, blunt: 0.3, radiant: 3, necrotic: 0, poison: 0, disease: 0, psychic: 0 }, m: 1.1, d: 1.3, needs: 'soul_binding', law: 'reanimation', cost: { essence: 20 }, upkeep: { essence: 0.8 }, eats: false, desc: 'Bound souls without bodies: arrows and blades pass through them, but holy light unmakes them.' },
  death_knights: { label: 'Death knights', family: 'Undead', size: 'large', role: 'front', wings: true, melee: { B: 330, acc: 0.7, pen: 0.35, ch: { slashing: 0.5, necrotic: 0.3, piercing: 0.2 } }, charge: 1.4, armour: 0.55, evasion: 0.03, res: { radiant: 2, necrotic: 0, poison: 0, disease: 0, psychic: 0 }, m: 1.5, s: 1.6, d: 1.5, mounted: true, pursuit: 2, speed: 1.1, needs: 'soul_binding', law: 'reanimation', cost: { essence: 30, equipment: 20 }, upkeep: { essence: 1.5 }, eats: false, desc: 'Dead champions on dead horses who remember every lesson of war: a charge that does not tire.' },
  bone_colossus: { label: 'Bone colossi', family: 'Undead', size: 'large', role: 'front', melee: { B: 450, acc: 0.55, pen: 0.4, ch: { blunt: 1 } }, armour: 0.4, evasion: 0, mindless: true, res: { piercing: 0.3, radiant: 2, necrotic: 0, poison: 0, disease: 0, psychic: 0 }, m: 2.2, s: 1.2, d: 2.2, speed: 0.7, siege: 2, needs: 'mastery_of_mortality', law: 'reanimation', cost: { essence: 60 }, upkeep: { essence: 2 }, eats: false, desc: 'Ossuaries made to walk: towers of fused bone that crush lines and gates alike.' },
  // Verdant
  druids: { label: 'Druids', family: 'Verdant', size: 'standard', role: 'support', ranged: { B: 120, acc: 0.7, pen: 0.4, del: 'explosive', area: true, ch: { poison: 0.4, blunt: 0.3, force: 0.3 } }, melee: { B: 55, acc: 0.55, ch: { blunt: 1 } }, barrier: 1, armour: 0.05, evasion: 0.06, m: 0.6, r: 1.3, d: 0.9, needs: 'herbalism', cost: { gold: 10, timber: 10 }, upkeep: { gold: 0.5 }, desc: 'Keepers of the groves: thorn and spore on the enemy, and the green shelters their own.' },
  beast_riders: { label: 'Beast riders', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 280, acc: 0.65, pen: 0.25, ch: { slashing: 0.6, piercing: 0.4 } }, charge: 1.3, armour: 0.25, evasion: 0.1, m: 1.2, s: 1.3, d: 1.1, mounted: true, pursuit: 2, speed: 1.3, needs: 'biomancy', cost: { gold: 20 }, upkeep: { gold: 2 }, desc: 'Great elk, boars and wolves bred by the biomancers: no horses needed, and no ground too rough.' },
  giant_beetles: { label: 'Giant beetles', family: 'Verdant', size: 'standard', role: 'front', melee: { B: 150, acc: 0.6, pen: 0.5, ch: { piercing: 0.6, poison: 0.4 } }, armour: 0.5, evasion: 0.05, mindless: true, res: { poison: 0, psychic: 0 }, m: 1.3, d: 1.3, speed: 1.15, needs: 'heartwood_pact', cost: { gold: 8 }, desc: 'Chitin the size of shields and mandibles that crack mail: a swarm that neither flinches nor tires of the march.' },
  treants: { label: 'Treants', family: 'Verdant', size: 'large', role: 'front', melee: { B: 380, acc: 0.6, pen: 0.3, ch: { blunt: 1 } }, armour: 0.45, evasion: 0, res: { fire: 2, piercing: 0.4, slashing: 0.8, poison: 0, disease: 0, psychic: 0.5 }, m: 1.8, s: 1, d: 2, speed: 0.7, siege: 2, needs: 'living_timber', cost: { gold: 10, timber: 40 }, upkeep: { gold: 1 }, eats: false, desc: 'The old trees walk: roots that pry stone apart and bark that turns arrows. Fire is their dread.' },
  // Arcane
  spellblades: { label: 'Spellblades', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 160, acc: 0.72, pen: 0.5, ch: { slashing: 0.5, arcane: 0.5 } }, barrier: 1, armour: 0.3, evasion: 0.06, m: 1.5, d: 1.2, needs: 'magical_metallurgy', cost: { gold: 15, mana: 8 }, upkeep: { mana: 0.5 }, desc: 'Swordsmen with crystal-quenched blades and a ward on the wrist: they cut through armour and spells.' },
  elementals: { label: 'Elementals', family: 'Arcane', size: 'large', role: 'front', melee: { B: 300, acc: 0.6, pen: 0.6, ch: { fire: 0.5, force: 0.3, blunt: 0.2 } }, armour: 0.3, evasion: 0.05, mindless: true, res: { fire: 0, poison: 0, disease: 0, psychic: 0, piercing: 0.5 }, m: 1.6, s: 1, d: 1.6, needs: 'elemental_binding', cost: { mana: 25 }, upkeep: { mana: 1.5 }, eats: false, desc: 'Fire and storm bound into a shape: they know no fear and burn whatever they touch.' },
  // Divine
  possessed: { label: 'Possessed', family: 'Infernal', size: 'standard', role: 'front', melee: { B: 210, acc: 0.7, pen: 0.4, ch: { fire: 0.5, slashing: 0.5 } }, armour: 0.2, evasion: 0.08, res: { fire: 0, psychic: 0.4, radiant: 2.5 }, m: 1.45, d: 1.3, needs: 'rift_lore', cost: { gold: 6, essence: 4 }, upkeep: { gold: 1 }, desc: 'Soldiers who let a demon in: brimfire in every blow and no fear at all, but holy light burns them, and each one deepens the realm\'s debt to its patron.' },
  templars: { label: 'Templars', family: 'Infantry', size: 'standard', role: 'front', melee: { B: 145, acc: 0.7, pen: 0.3, ch: { slashing: 0.5, blunt: 0.2, radiant: 0.3 } }, armour: 0.48, shield: 0.3, evasion: 0.03, res: { necrotic: 0.6, psychic: 0.5 }, m: 1.4, d: 1.35, needs: 'sacred_orders', cost: { gold: 12, equipment: 15 }, upkeep: { gold: 1 }, desc: 'Sworn knights of the faith on foot: holy steel against the dead, and hearts the dark cannot cow.' },
  paladins: { label: 'Paladins', family: 'Cavalry', size: 'large', role: 'front', wings: true, melee: { B: 330, acc: 0.7, pen: 0.3, ch: { piercing: 0.4, slashing: 0.3, radiant: 0.3 } }, charge: 1.6, armour: 0.55, evasion: 0.04, res: { necrotic: 0.5, psychic: 0.5 }, m: 1.4, s: 1.7, d: 1.45, mounted: true, pursuit: 2, speed: 1.1, needs: 'consecration', horse: true, cost: { gold: 40, equipment: 25, horses: 30 }, upkeep: { gold: 3 }, desc: 'Consecrated riders: a knightly charge that burns the undead it rides down.' },
  war_priests: { label: 'War priests', family: 'Divine', size: 'standard', role: 'support', ranged: { B: 110, acc: 0.75, pen: 0.6, del: 'explosive', area: true, ch: { radiant: 1 } }, melee: { B: 70, acc: 0.6, ch: { blunt: 1 } }, barrier: 2, armour: 0.15, evasion: 0.04, m: 0.6, r: 1.2, d: 1, needs: 'liturgy', cost: { gold: 10, civgoods: 5 }, upkeep: { gold: 0.5 }, desc: 'Answered prayer on the field: wards over the line, and holy fire on the enemy.' },
});
export const UNIT_ORDER = Object.keys(UNITS);
// v1.8 physical properties. Charges, bracing and reach are resolved from these, not from bonuses
// against named classes: mass (a man on foot is 1; size sets the default), speed of a charge
// (`run`, 0–1 before terrain), reach (1 a sword, 2 a spear, 3 a pike). `brace` is how well the formation
// sets itself against an impact; `charge` marks troops trained to charge.
export const PHYSICAL = {
  spearmen: { reach: 2 }, pikemen: { reach: 3 }, halberdiers: { reach: 2 }, shield_guards: { mass: 1.15 },
  men_at_arms: { mass: 1.2 }, swordsmen: { mass: 1.1 }, engineers: { mass: 0.9 },
  light_horse: { mass: 2.4, run: 1 }, lancers: { mass: 3, run: 0.9, reach: 2 }, knights: { mass: 3.6, run: 0.8, reach: 1.5 },
  bound_dead: { mass: 1.15, run: 0.25 }, dragon_riders: { mass: 8, run: 1, reach: 2 },
  royal_guards: { mass: 1.2 }, horse_archers: { mass: 2.4, run: 1 }, grenadiers: { mass: 1.1 }, steam_armour: { mass: 6, run: 0.3 }, steam_tanks: { mass: 9, run: 0.2 }, shotgunners: { mass: 1.1 }, sharpshooters: { mass: 0.9, run: 0.8 },
  clockwork_constructs: { mass: 1.4, run: 0.3 }, wraiths: { mass: 0.6, run: 0.6 }, death_knights: { mass: 3.6, run: 0.8, reach: 1.5 },
  bone_colossus: { mass: 10, run: 0.3 }, giant_beetles: { mass: 1.3, run: 0.6 }, beast_riders: { mass: 4, run: 0.9 }, treants: { mass: 8, run: 0.3, reach: 2 },
  spellblades: { mass: 1.05 }, elementals: { mass: 6, run: 0.5 }, templars: { mass: 1.15 }, paladins: { mass: 3.6, run: 0.8, reach: 1.5 },
};
for (const [k, v] of Object.entries(PHYSICAL)) Object.assign(UNITS[k], v);
for (const k of ['light_horse', 'lancers', 'knights', 'dragon_riders', 'death_knights', 'beast_riders', 'paladins', 'bone_colossus', 'treants', 'steam_armour']) UNITS[k].melee.pattern = 'cleave'; // horse and rider strike more than one
// DMG-01 profiles. Each archetype carries a size class (frontage and integrity per individual),
// a battlefield role (front line or protected support line; horse keeps to the wings), attack
// profiles (base damage B per attack, accuracy, armour penetration, delivery and the share of each
// damage channel) and its defence layers: armour (physical only, cut by penetration), shield
// (frontal projectiles), evasion (lowers hit chance) and channel resistances (multipliers).
// `brace` is anti-large reach and bracing: braced attacks meet a charge, and every attack on a
// large target gains it. `charge` is the shock of a mounted charge on open ground.
// The raised dead and the batteries are formations of their own:
export const RAISED = { label: 'Raised dead', size: 'standard', run: 0.25, role: 'front', melee: { B: 75, acc: 0.5, pen: 0, ch: { blunt: 0.6, slashing: 0.4 } }, armour: 0.1, evasion: 0, mindless: true, res: { piercing: 0.5, radiant: 2.5, necrotic: 0, poison: 0, disease: 0, psychic: 0 } };
export const BATTERY = { label: 'Batteries', size: 'large', role: 'support', ranged: { B: 1300, acc: 0.6, pen: 0.5, del: 'ballistic', area: true, ch: { blunt: 0.5, piercing: 0.35, fire: 0.15 } } };
export const profileOf = (k) => (k === 'dead' ? RAISED : k === 'guns' ? BATTERY : UNITS[k]);
// cavalry in close country
export const CAV_TERRAIN = { plains: 1, hills: 0.85, forest: 0.6, marsh: 0.5, mountains: 0.5, desert: 0.9, tundra: 0.85 };

const per100 = (o, n) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.ceil(v * n / 100)]).filter(([, v]) => v > 0));
export function unitCost(units) {
  const out = {};
  for (const [id, n] of Object.entries(units || {})) for (const [k, v] of Object.entries(per100(UNITS[id]?.cost, n))) out[k] = (out[k] || 0) + v;
  return out;
}
export function mixUpkeep(mix) {
  const out = {};
  for (const [id, n] of Object.entries(mix || {})) for (const [k, v] of Object.entries(UNITS[id]?.upkeep || {})) out[k] = (out[k] || 0) + Math.round(v * n / 100 * 100) / 100;
  return out;
}
export function whyNotUnit(state, civ, id) {
  const U = UNITS[id];
  if (!U) return 'Unknown formation';
  if (U.needs && !has(civ, U.needs) && !(U.alt && has(civ, U.alt))) return `Needs ${TECHS[U.needs].label}${U.alt ? ` or ${TECHS[U.alt].label}` : ''}`;
  if (U.horse && !has(civ, 'horse_breeding')) return `Needs ${TECHS.horse_breeding.label}`;
  if (U.path && civ.path !== U.path) return `Only a realm on the ${U.path} path fields them`; // GUN-01
  if (U.law === 'reanimation' && !permits(civ)) return 'Raising the dead for war needs a law that permits it';
  return null;
}
export const unitsAvailable = (state, civ) => UNIT_ORDER.filter(id => !whyNotUnit(state, civ, id));
// the formation reinforcements and unspecified musters join as: spearmen, who cost nothing extra
export function defaultUnit() { return 'spearmen'; }

// Keeps the composition equal to the army's soldiers: losses come off every formation in
// proportion; soldiers added outside a muster (reinforcement) join as line infantry.
export function syncMix(state, a) {
  if (!a.mix) a.mix = {};
  let total = 0;
  for (const k in a.mix) { if (!(a.mix[k] > 0) || !UNITS[k]) delete a.mix[k]; else total += a.mix[k]; }
  if (total === a.men) return a.mix;
  if (a.men > total) { const d = defaultUnit(state, state.civs[a.civ]); a.mix[d] = (a.mix[d] || 0) + a.men - total; return a.mix; }
  if (a.men <= 0) { a.mix = {}; return a.mix; }
  const keys = Object.keys(a.mix).sort();
  const exact = keys.map(k => a.mix[k] * a.men / total);
  const fl = exact.map(Math.floor);
  let left = a.men - fl.reduce((s, x) => s + x, 0);
  const order = keys.map((k, i) => i).sort((i, j) => (exact[j] - fl[j]) - (exact[i] - fl[i]) || i - j);
  for (const i of order) { if (left <= 0) break; fl[i]++; left--; }
  a.mix = {};
  keys.forEach((k, i) => { if (fl[i] > 0) a.mix[k] = fl[i]; });
  return a.mix;
}
export function addToMix(state, a, units) {
  syncMix(state, a);
  for (const [k, n] of Object.entries(units)) if (n > 0) a.mix[k] = (a.mix[k] || 0) + n;
}

// Shares and fighting factors of the living soldiers of a set of armies.
export function mixProfile(state, armies) {
  const n = {};
  let men = 0;
  const by = {}; // ASP-6: the realm whose pattern each formation follows (the largest contributor)
  for (const a of armies) { syncMix(state, a); for (const [k, v] of Object.entries(a.mix)) { n[k] = (n[k] || 0) + v; men += v; if (!by[k] || v > by[k].v) by[k] = { v, civ: a.civ }; } }
  const P = { men, share: {}, mm: 0, m: 0, r: 0, s: 0, al: 0, d: 0, pen: 0, siege: 0, mounted: 0, pursuit: 0 };
  if (!men) { Object.assign(P, { m: 1, d: 1, siege: 1, pursuit: 1 }); return P; }
  for (const [k, v] of Object.entries(n)) {
    const civ = state?.civs?.[by[k]?.civ];
    const U = civ ? profileFor(civ, k) : UNITS[k], f = v / men;
    P.share[k] = f;
    P.m += f * U.m; P.r += f * (U.r || 0); P.s += f * (U.s || 0); P.al += f * (U.al || 0);
    P.d += f * (U.d || 1); P.pen += f * (U.pen || 0); P.siege += f * (U.siege || 1);
    if (U.mounted) { P.mounted += f; P.mm += f * U.m; }
    P.pursuit += f * (U.pursuit || 1);
  }
  return P;
}
// Daily attack factor of side X against side Y (day 0 is the opening: volleys and the charge).
export function attackFactor(X, Y, day, terrain) {
  const cav = CAV_TERRAIN[terrain] ?? 1;
  const volley = X.r * (day < 2 ? 1 : 0.5);
  const charge = day === 0 ? X.s * cav * (1 - Math.min(0.8, Y.al)) : 0;
  const antiHorse = X.al * Y.mounted;
  const melee = X.m - X.mm * (1 - cav); // horse fights badly in close country
  return Math.max(0.2, melee + volley + charge + antiHorse);
}
// Damage taken by Y is divided by its protection, after X's penetration.
export function protection(Y, X) { return 1 + (Y.d - 1) * (1 - Math.min(1, X.pen)); }
// Army speed: siege engines slow it; an all-horse army rides fast.
export function speedFactor(state, a) {
  syncMix(state, a);
  const ids = Object.keys(a.mix);
  if (!ids.length) return 1;
  const civ = state?.civs?.[a.civ];
  const sp = (k) => (UNITS[k].speed || 1) * (civ ? patternSpeed(civ, k) : 1); // ASP-6: light or heavy patterns
  let slow = 1;
  for (const k of ids) if (sp(k) < slow) slow = sp(k);
  if (slow < 1) return slow;
  if (ids.every(k => UNITS[k].mounted)) return Math.min(...ids.map(sp));
  return Math.min(...ids.map(sp));
}
export function powerFactor(state, a) {
  const P = mixProfile(state, [a]);
  return (P.m + 0.6 * P.r + 0.3 * P.s) * P.d;
}
export function mixText(mix) {
  return UNIT_ORDER.filter(k => mix?.[k] > 0).map(k => `${mix[k].toLocaleString('en')} ${UNITS[k].label.toLowerCase()}`).join(', ');
}

// AI composition: line infantry with a share of shot, horse and (for sieges) engineers.
export function aiComposition(state, civ, men, wantSiege = false) {
  if (men <= 0) return {};
  const av = new Set(unitsAvailable(state, civ));
  const pick = (ids) => ids.find(id => av.has(id));
  const martial = civ.path === 'martial';
  const line = pick(martial ? ['royal_guards', 'swordsmen', 'templars', 'halberdiers', 'men_at_arms', 'pikemen', 'spearmen'] : ['templars', 'halberdiers', 'men_at_arms', 'pikemen', 'spearmen']);
  const shot = pick(['riflemen', 'musketeers', 'longbowmen', 'crossbowmen', 'archers']);
  // GUN-01: an industrial realm stiffens its line with scatterguns and posts marksmen behind it
  const guns = civ.path === 'industrial' ? [['shotgunners', wantSiege ? 0.2 : 0.12], ['sharpshooters', 0.06]].filter(([id]) => av.has(id)) : [];
  const horse = pick([
    'dragon_riders',
    ...(civ.path === 'deathly' ? ['death_knights'] : civ.path === 'verdant' ? ['beast_riders'] : ['paladins']),
    ...(martial ? ['knights', 'lancers', 'horse_archers', 'light_horse'] : ['lancers', 'horse_archers', 'light_horse'])]);
  const siege = wantSiege ? pick(['siege_engines', 'engineers']) : null;
  // the special formation follows the realm's path (ASP-6): the dead for a deathly realm, the living
  // woods for a verdant one, engines for an industrial one, mages and priests for the rest
  const SPECIAL = {
    deathly: ['bone_colossus', 'wraiths', 'bound_dead', 'battle_mages'],
    verdant: ['treants', 'druids', 'battle_mages', 'bound_dead'],
    industrial: ['steam_tanks', 'airships', 'steam_armour', 'clockwork_constructs', 'battle_mages', 'bound_dead'],
  };
  const special = pick(SPECIAL[civ.path] || ['elementals', 'war_priests', 'battle_mages', 'bound_dead']);
  const own = SPECIAL[civ.path] && SPECIAL[civ.path].indexOf(special) < 2;
  const sf = special === 'battle_mages' && civ.path === 'magical' ? 0.15 : special === 'bound_dead' && civ.path === 'deathly' ? 0.2 : own ? 0.15 : 0.08;
  const plan = [[shot, martial ? 0.2 : 0.25], [horse, martial ? 0.2 : 0.1], [siege, 0.1], [special, sf], ...guns];
  const out = {};
  let left = men;
  for (const [id, f] of plan) if (id) { const n = Math.floor(men * f / 50) * 50; if (n > 0 && n < left) { out[id] = (out[id] || 0) + n; left -= n; } }
  // battle mages come from the realm's trained mages (v1.8 specialists)
  if (out.battle_mages) { const free = Math.floor(magePool(state, civ).free / 50) * 50; if (out.battle_mages > free) { left += out.battle_mages - free; if (free > 0) out.battle_mages = free; else delete out.battle_mages; } }
  out[line] = (out[line] || 0) + left;
  return out;
}
// What the AI can pay for: the costliest formations are dropped first, keeping a reserve of stock.
export function aiAffordable(civ, units, extra = {}, reserve = { gold: 50, equipment: 40 }) {
  const u = { ...units };
  const fits = () => { const c = unitCost(u); return Object.entries(c).every(([k, v]) => (civ.stock[k] || 0) - (reserve[k] || 0) - (extra[k] || 0) >= v); };
  while (!fits()) {
    const costly = Object.keys(u).filter(k => UNITS[k].cost).sort((x, y) => Object.values(UNITS[y].cost).reduce((s, v) => s + v, 0) - Object.values(UNITS[x].cost).reduce((s, v) => s + v, 0))[0];
    if (!costly) break;
    u.spearmen = (u.spearmen || 0) + u[costly]; delete u[costly];
  }
  return u;
}

// GUN-01: marksmen pick off officers. The share of sharpshooters in an army list, and what it costs the
// other side's command: its commander's tactics and grip on the line are cut (at most by half), and
// that commander may be shot down whatever the outcome.
export const MARKS = { per: 6, max: 0.5, wound: 0.3 };
export function marksCut(armies) {
  let n = 0, men = 0;
  for (const a of armies) { men += a.men; n += a.mix?.sharpshooters || 0; }
  return men > 0 ? Math.min(MARKS.max, MARKS.per * n / men) : 0;
}
