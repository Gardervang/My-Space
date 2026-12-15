// LIS-01 · The living intelligence of the other courts. A court is not a calculator that plays
// against you: it plays its own campaign. Four layers decide what it does:
//
//    I   Identity      what the people are: ten values (0-100) from its path, form of rule and
//                      ancestry, a little of its own, and what history has taught it (drift)
//    II  The ruler     two or three traits drawn at each succession; they bend the values while the
//                      ruler lives (a Paranoid ruler of a trading people still trades, but fears more)
//    III The agenda    a long-term plan with objectives, progress, the obstacle in its way and the
//                      planned response; reviewed each year, revised when the plan stops making sense
//    IV  The moment    what it sees now: power as its spies and envoys report it (not as it is),
//                      what it remembers of each court, and how its council is divided
//
// None of this cheats. A court reads what a court could know; difficulty changes how well it plans
// (how often it reviews, how clearly it reads others), never what it is given.
//
// The hooks the other planners read: warLean (how eager for war, and against whom), diploLean
// (alliances, pacts, trade), expeditionReserve (gold kept back before sending a company out),
// arcanaWeight (how a court answers the paths of magic), perceivedRatio (power as believed) and
// mindOpinion (what is remembered). A court with no mind (an old save before its first month) reads
// every hook as neutral.

import { hashString, makeLocalRng } from './rng.js';
import { log, settledProvinces } from './sim.js';
import { realmPower, bordering, warsOf, atWar, hasTreaty } from './war.js';

const YEAR = 365;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;

export const MIND = {
  halfLife: 40,       // years for a memory to fade by half
  vengeHalfLife: 70,  // ...for a vengeful ruler, who does not forget
  memMin: 1,          // a memory below this weight is forgotten
  episodeYears: 5,    // ...and the same thing again within this many years is the same episode
  imprintAt: 3,       // the same lesson three times becomes the people's character
  undeadImprintAt: 2, // a defeat by the dead is learned faster
  driftMax: 15,       // history moves a value at most this far from what the people were (bounded adaptation)
  opinionCap: 40,     // memories of one court weigh at most this much in opinion
  famineMonths: 3,    // months of hunger before the people remember a famine
  famineFulfil: 0.85,
  stick: 15,          // a standing plan's advantage over a new one (a court does not change course lightly)
  review: { easy: 24, normal: 12, hard: 6 }, // months between reviews of the plan, by the courts' skill
  noise: { easy: 1.5, normal: 1, hard: 0.6 }, // how far a court misreads others, by skill
  // how much of others' power a court can see: by what it knows of them
  sight: { confirmed: 0.05, estimated: 0.2, rumoured: 0.4, unknown: 0.6 },
};

// ------------------------------------------------------------------ I. identity
export const VALUES = {
  aggression:  { label: 'Aggression', lo: 'peaceable', hi: 'warlike' },
  commerce:    { label: 'Commerce', lo: 'self-sufficient', hi: 'mercantile' },
  curiosity:   { label: 'Curiosity', lo: 'incurious', hi: 'inquisitive' },
  spirituality:{ label: 'Spirituality', lo: 'worldly', hi: 'devout' },
  environment: { label: 'Care for the land', lo: 'exploiting', hi: 'protective of the land' },
  ambition:    { label: 'Ambition', lo: 'content', hi: 'ambitious' },
  honour:      { label: 'Honour', lo: 'faithless', hi: 'honourable' },
  risk:        { label: 'Risk tolerance', lo: 'careful', hi: 'daring' },
  cooperation: { label: 'Cooperation', lo: 'aloof', hi: 'cooperative' },
  control:     { label: 'Desire for control', lo: 'easy-going', hi: 'controlling' },
};
export const VALUE_KEYS = Object.keys(VALUES);

const PATH_DELTA = {
  conventional: { commerce: 5, cooperation: 5 },
  industrial: { commerce: 10, environment: -20, ambition: 5, control: 5, curiosity: 5 },
  verdant: { environment: 30, spirituality: 10, aggression: -5 },
  deathly: { control: 15, honour: -10, environment: -10, risk: 10, spirituality: -5 },
  martial: { aggression: 25, honour: 10, ambition: 10, cooperation: -10 },
};
const AUTH_DELTA = {
  hereditary_monarchy: { honour: 5, control: 5 },
  elective_monarchy: { cooperation: 5, honour: 5 },
  tribal_confederation: { aggression: 5, cooperation: 5, control: -10 },
  merchant_republic: { commerce: 25, aggression: -10, cooperation: 10 },
  civic_republic: { cooperation: 10, curiosity: 5, control: -5 },
  theocracy: { spirituality: 25, control: 10 },
  military_autocracy: { aggression: 15, control: 15 },
  warchief: { aggression: 20, risk: 10, honour: 5 },
  cartel: { commerce: 15, honour: -15, control: 10 },
  hivemind: { control: 25, cooperation: -10, curiosity: 5 },
};
const ANC_DELTA = {
  dwarf: { commerce: 5, honour: 10, risk: -5 }, elf: { environment: 15, curiosity: 5, cooperation: -5 },
  orc: { aggression: 10, honour: 5 }, halfling: { cooperation: 10, aggression: -10, risk: -5 },
  gnome: { curiosity: 15 }, goblin: { risk: 10, honour: -5, commerce: 5 }, lizardfolk: { environment: 10, cooperation: -5 },
  centaur: { aggression: 5, environment: 5 }, minotaur: { aggression: 10, control: 5 },
  drakari: { ambition: 10, control: 5 }, lynari: { curiosity: 5, risk: 5 }, murrik: { risk: 10, commerce: 5, honour: -5 },
  naga: { spirituality: 5, control: 5 }, vashkar: { control: 5, aggression: 5 }, corvani: { curiosity: 10, commerce: 5 },
  thurgar: { honour: 10, aggression: 5 }, skethari: { aggression: 5, cooperation: -5 },
};

// ------------------------------------------------------------------ II. the ruler
// Each trait bends the values; some also bend how the ruler reads the world (seeing: + overestimates others' power).
export const TRAITS = {
  ambitious:    { label: 'Ambitious', mods: { ambition: 20, risk: 5 }, fit: (v) => v.ambition, desc: 'Wants more than the realm has: plans further, accepts more risk.' },
  paranoid:     { label: 'Paranoid', mods: { cooperation: -15, control: 10 }, seeing: 0.25, fit: (v) => v.control * 0.6 + (100 - v.cooperation) * 0.4, desc: 'Believes others stronger and more hostile than they are.' },
  compassionate:{ label: 'Compassionate', mods: { aggression: -15, cooperation: 10, honour: 5 }, fit: (v) => v.cooperation * 0.5 + (100 - v.aggression) * 0.5, desc: 'Spares the people war and hunger where it can.' },
  greedy:       { label: 'Greedy', mods: { commerce: 15, honour: -5 }, fit: (v) => v.commerce, desc: 'Measures every choice in gold.' },
  curious:      { label: 'Curious', mods: { curiosity: 20 }, fit: (v) => v.curiosity, desc: 'Sends companies to every ruin and pays for every scholar.' },
  honourable:   { label: 'Honourable', mods: { honour: 25 }, not: 'deceitful', fit: (v) => v.honour, desc: 'Keeps its word, and remembers who did not.' },
  deceitful:    { label: 'Deceitful', mods: { honour: -25 }, not: 'honourable', fit: (v) => 100 - v.honour, desc: 'A treaty is a tool, broken when it no longer serves.' },
  zealous:      { label: 'Zealous', mods: { spirituality: 25, cooperation: -5 }, fit: (v) => v.spirituality, desc: 'Sees the world as the faithful and the rest.' },
  vengeful:     { label: 'Vengeful', mods: { aggression: 5 }, fit: (v) => v.aggression * 0.6 + v.honour * 0.4, desc: 'Every wrong is remembered twice as hard and fades slowly.' },
  cautious:     { label: 'Cautious', mods: { risk: -20 }, not: 'reckless', seeing: 0.1, fit: (v) => 100 - v.risk, desc: 'Wants a wide margin before acting.' },
  reckless:     { label: 'Reckless', mods: { risk: 25, aggression: 5 }, not: 'cautious', seeing: -0.2, fit: (v) => v.risk, desc: 'Underestimates enemies and acts on half a plan.' },
  pragmatic:    { label: 'Pragmatic', mods: { cooperation: 5 }, fit: (v) => 100 - Math.abs(v.spirituality - 50) * 2, desc: 'Ideology matters less than interest; changes plans readily.' },
};
export const TRAIT_KEYS = Object.keys(TRAITS);
// what a ruler's calling makes likelier
const CLASS_TRAITS = {
  warrior: ['ambitious', 'reckless', 'vengeful'], ranger: ['cautious', 'curious'], rogue: ['deceitful', 'pragmatic', 'greedy'],
  mage: ['curious', 'ambitious'], priest: ['zealous', 'compassionate'], paladin: ['honourable', 'zealous'],
  druid: ['compassionate', 'cautious'], bard: ['pragmatic', 'greedy'], warlock: ['ambitious', 'deceitful'],
  monk: ['cautious', 'compassionate'], death_knight: ['vengeful', 'paranoid'], shaman: ['zealous', 'curious'],
  artificer: ['curious', 'pragmatic'], engineer: ['pragmatic', 'cautious'], alchemist: ['curious', 'greedy'],
  necromancer: ['paranoid', 'ambitious'],
};

// ------------------------------------------------------------------ archetypes (not exclusive)
export const ARCHETYPES = {
  conqueror:   { label: 'Conquerors', score: (v) => v.aggression * 0.6 + v.ambition * 0.4 },
  mercantile:  { label: 'Mercantilists', score: (v) => v.commerce * 0.7 + v.cooperation * 0.3 },
  seeker:      { label: 'Seekers of Knowledge', score: (v) => v.curiosity * 0.8 + v.cooperation * 0.2 },
  devout:      { label: 'The Devout', score: (v) => v.spirituality * 0.8 + v.control * 0.2 },
  guardian:    { label: 'Guardians', score: (v) => v.honour * 0.5 + v.cooperation * 0.3 + (100 - v.risk) * 0.2 },
  industrial:  { label: 'Industrialists', score: (v) => v.commerce * 0.3 + v.control * 0.3 + (100 - v.environment) * 0.4 },
  isolationist:{ label: 'Isolationists', score: (v) => (100 - v.cooperation) * 0.6 + v.control * 0.2 + (100 - v.commerce) * 0.2 },
  unifier:     { label: 'Unifiers', score: (v) => v.cooperation * 0.5 + v.ambition * 0.5 },
  ascendant:   { label: 'Ascendants', score: (v) => v.curiosity * 0.4 + v.ambition * 0.3 + v.risk * 0.3 },
  opportunist: { label: 'Opportunists', score: (v) => v.risk * 0.4 + v.ambition * 0.3 + (100 - v.honour) * 0.3 },
};

// ------------------------------------------------------------------ memories
// w: opinion weight toward `who` (negative is a grievance); drift: what the lesson does to the people's values
export const MEMORY = {
  betrayed:  { label: 'betrayed us', w: -35, drift: { cooperation: -2, honour: 1 }, imprint: { cooperation: -8 }, culture: 'A people that has been betrayed: slow to trust a treaty' },
  invaded:   { label: 'attacked us', w: -15, drift: { control: 1 }, imprint: { control: 5, aggression: 3 }, culture: 'A people that has been invaded: keeps its army close' },
  defeated:  { label: 'defeated us', w: -25, drift: { aggression: 1, risk: -1 }, imprint: { risk: -5, control: 5 }, culture: 'A people humbled in war: wary of another' },
  victory:   { label: 'was beaten by us', w: 0, drift: { ambition: 1, risk: 1 }, imprint: { ambition: 6, aggression: 4 }, culture: 'A people that wins its wars: expects to win the next' },
  saved:     { label: 'stood with us in war', w: 25, drift: { cooperation: 2 }, imprint: { cooperation: 8, honour: 3 }, culture: 'A people that was saved by friends: values its alliances' },
  lostLand:  { label: 'holds our land', w: -10, drift: { ambition: 1 }, imprint: { ambition: 5, aggression: 3 }, culture: 'A people that lost land: will not forget the old borders' },
  famine:    { label: 'a famine', w: 0, drift: { commerce: 1, risk: -1 }, imprint: { commerce: 5, risk: -5, control: 3 }, culture: 'A people that has starved: keeps full granaries' },
  undead:    { label: 'defeated us with the dead', w: -20, drift: { spirituality: 2 }, imprint: { spirituality: 8 }, culture: 'A people defeated by the dead: their priests hunt necromancy' },
  magic:     { label: 'a magical disaster', w: 0, drift: { curiosity: -2, spirituality: 1 }, imprint: { curiosity: -6, spirituality: 5 }, culture: 'A people scarred by magic: distrusts the arts' },
  taught:    { label: 'shared its learning', w: 8, drift: { curiosity: 1, cooperation: 1 }, imprint: { curiosity: 5, cooperation: 4 }, culture: 'A people taught by others: open to scholars' },
  rescued:   { label: 'adventurers came to our aid', w: 0, drift: { curiosity: 1 }, imprint: { curiosity: 5, risk: 3 }, culture: 'A people saved by adventurers: honours the companies' },
};

// ------------------------------------------------------------------ III. agendas
const owned = (state, civ) => state.provinces.filter(p => p.owner === civ.id).length;
const towns = (state, civ) => settledProvinces(state, civ);
const count = (state, civ, ...types) => towns(state, civ).reduce((s, p) => s + p.settlement.buildings.filter(b => types.includes(b.type)).length, 0);
const tradeCount = (state, civ) => state.treaties.filter(t => t.kind === 'trade' && (t.a === civ.id || t.b === civ.id)).length;
const allyCount = (state, civ) => state.treaties.filter(t => t.kind === 'alliance' && (t.a === civ.id || t.b === civ.id)).length;
const techs = (civ) => Object.keys(civ.known || {}).length;
const neighbours = (state, civ) => state.civs.filter(o => o !== civ && !o.fallen && bordering(state, civ.id, o.id));
function strongestNeighbour(state, civ) {
  return neighbours(state, civ).sort((a, b) => realmPower(state, b) - realmPower(state, a) || a.id - b.id)[0] || null;
}
const isDark = (c) => c?.bound?.fate === 'pawn' || (c?.path === 'deathly');

// Each agenda: fit (utility from the values and the moment), objectives (what it means to succeed, measured
// live against the start), obstacle and response (what stands in the way and what the court will do), and
// steer (how it bends the other planners: war < 1 is eager, > 1 reluctant; chance multiplies the war roll).
export const AGENDAS = {
  conquest: {
    label: 'Expansion by the sword', arch: 'conqueror',
    fit: (v, s) => v.aggression * 0.6 + v.ambition * 0.4 + (s.weakNeighbour ? 10 : 0) - (s.exhausted ? 30 : 0),
    start: (state, civ) => ({ land: owned(state, civ) }),
    goals: (state, civ, g) => [{ text: `Rule ${g.land + 3} provinces`, have: owned(state, civ), need: g.land + 3 }],
    obstacle: (state, civ) => { const n = strongestNeighbour(state, civ); return n ? `${n.short}'s armies on the border` : 'no border to push'; },
    response: 'Build the army, then strike the weakest neighbour while it is busy elsewhere',
    steer: { war: 0.8, chance: 1.6, reserve: 40 },
  },
  trade: {
    label: 'Wealth through trade', arch: 'mercantile',
    fit: (v) => v.commerce * 0.7 + v.cooperation * 0.3,
    start: (state, civ) => ({ gold: Math.round(civ.stock.gold), trade: tradeCount(state, civ) }),
    goals: (state, civ, g) => [{ text: 'Hold three trade contracts', have: tradeCount(state, civ), need: Math.max(3, g.trade + 1) },
      { text: `Fill the treasury to ${g.gold + 600} gold`, have: Math.round(civ.stock.gold), need: g.gold + 600 }],
    obstacle: (state, civ) => (warsOf(state, civ.id).length ? 'war closes the roads' : 'too few partners with goods to sell'),
    response: 'Seek contracts with every court that has a surplus; keep the peace that keeps the roads open',
    steer: { war: 1.25, chance: 0.6, trade: 1, reserve: 40 },
  },
  knowledge: {
    label: 'The pursuit of knowledge', arch: 'seeker',
    fit: (v) => v.curiosity * 0.8 + v.cooperation * 0.2,
    start: (state, civ) => ({ techs: techs(civ), libs: count(state, civ, 'library', 'academy') }),
    goals: (state, civ, g) => [{ text: `Know ${g.techs + 6} things`, have: techs(civ), need: g.techs + 6 },
      { text: 'Raise a library or an academy', have: count(state, civ, 'library', 'academy'), need: g.libs + 1 }],
    obstacle: () => 'the ruins hold what the scholars cannot work out alone',
    response: 'Send companies to every ruin within reach; trade learning with friendly courts',
    steer: { war: 1.15, chance: 0.8, expedition: -50 },
  },
  faith: {
    label: 'A realm of the faithful', arch: 'devout',
    fit: (v) => v.spirituality * 0.8 + v.control * 0.2,
    start: (state, civ) => ({ temples: count(state, civ, 'temple', 'shrine') }),
    goals: (state, civ, g) => [{ text: `Raise temples (${g.temples + 2})`, have: count(state, civ, 'temple', 'shrine'), need: g.temples + 2 }],
    obstacle: (state, civ) => { const d = state.civs.find(o => o !== civ && !o.fallen && isDark(o) && bordering(state, civ.id, o.id)); return d ? `the profane at ${d.short}` : 'unbelief at home'; },
    response: 'Build temples; oppose the realms that traffic with the dead or the bound arts',
    steer: { war: 1.05, chance: 1, darkWar: 0.75 },
  },
  guardian: {
    label: 'Keeper of the balance', arch: 'guardian',
    fit: (v, s) => v.honour * 0.5 + v.cooperation * 0.3 + (100 - v.risk) * 0.2 + (s.darkNear ? 15 : 0),
    start: (state, civ) => ({ allies: allyCount(state, civ) }),
    goals: (state, civ, g) => [{ text: 'Stand in an alliance', have: allyCount(state, civ), need: Math.max(1, g.allies) }],
    obstacle: (state, civ) => { const d = state.civs.find(o => o !== civ && !o.fallen && isDark(o)); return d ? `${d.short}, which no one checks` : 'courts that will not join'; },
    response: 'Ally against whoever grows too strong or too dark; defend the weak',
    steer: { war: 1.15, chance: 0.8, darkWar: 0.7, ally: 1 },
  },
  industry: {
    label: 'Mills and forges', arch: 'industrial',
    fit: (v, s) => v.commerce * 0.3 + v.control * 0.3 + (100 - v.environment) * 0.4 + (s.path === 'industrial' ? 15 : 0),
    start: (state, civ) => ({ shops: count(state, civ, 'workshop', 'smithy', 'mine') }),
    goals: (state, civ, g) => [{ text: `Workshops, smithies and mines (${g.shops + 3})`, have: count(state, civ, 'workshop', 'smithy', 'mine'), need: g.shops + 3 }],
    obstacle: () => 'not enough iron and coal in reach',
    response: 'Take or trade for the deposits; build',
    steer: { war: 1, chance: 1, reserve: 20 },
  },
  fortress: {
    label: 'A closed and safe realm', arch: 'isolationist',
    fit: (v, s) => (100 - v.cooperation) * 0.6 + v.control * 0.2 + (100 - v.commerce) * 0.2 + (s.threatened ? 10 : 0),
    start: (state) => ({ since: state.day }),
    goals: (state, civ, g) => [{ text: 'Ten years without a war', have: warsOf(state, civ.id).length ? 0 : Math.floor((state.day - Math.max(g.since, civ.lastWar ?? 0)) / YEAR), need: 10 }],
    obstacle: (state, civ) => { const n = strongestNeighbour(state, civ); return n ? `${n.short} at the gates` : 'the world comes knocking'; },
    response: 'Keep the army at home, trust no one, sign only what protects the border',
    steer: { war: 1.4, chance: 0.5, ally: -1 },
  },
  union: {
    label: 'Many courts under one banner', arch: 'unifier',
    fit: (v) => v.cooperation * 0.5 + v.ambition * 0.5,
    start: (state, civ) => ({ allies: allyCount(state, civ) }),
    goals: (state, civ, g) => [{ text: 'Bind another court in alliance or union', have: allyCount(state, civ) + (state.unions || []).filter(u => u.parties?.includes(civ.id)).length, need: g.allies + 1 }],
    obstacle: () => 'courts that would rather stand alone',
    response: 'Court friends with gifts and common enemies; fold the weak into a union',
    steer: { war: 1.1, chance: 0.8, ally: 1 },
  },
  ascension: {
    label: 'Mastery of the arts', arch: 'ascendant',
    fit: (v, s) => v.curiosity * 0.4 + v.ambition * 0.3 + v.risk * 0.3 + (s.arcane ? 15 : -20) - (s.scarred ? 20 : 0),
    start: (state, civ) => ({ depth: civ.devotion?.depth || 0, schools: Object.keys(civ.schools || {}).length }),
    goals: (state, civ, g) => [{ text: 'Deepen the realm\'s art', have: civ.devotion?.depth || 0, need: Math.min(3, g.depth + 1) },
      { text: 'Found a school of magic', have: Object.keys(civ.schools || {}).length, need: Math.max(1, g.schools) }],
    obstacle: () => 'the art is slow to give itself, and the last step may bind the realm',
    response: 'Embrace the art; send companies after its lost knowledge',
    steer: { war: 1, chance: 1, embrace: 2, expedition: -30 },
  },
  opportunist: {
    label: 'Profit from others\' troubles', arch: 'opportunist',
    fit: (v, s) => v.risk * 0.4 + v.ambition * 0.3 + (100 - v.honour) * 0.3 + (s.troubledNeighbour ? 15 : 0),
    start: (state, civ) => ({ land: owned(state, civ) }),
    goals: (state, civ, g) => [{ text: 'Take land from a court in trouble', have: owned(state, civ) - g.land, need: 1 }],
    obstacle: () => 'no neighbour is weak enough yet',
    response: 'Wait; strike the neighbour that is at war, starving or in revolt',
    steer: { war: 1, chance: 1, troubleWar: 0.65 },
  },
  // situational plans: a court in trouble sets its identity aside for a while
  recovery: {
    label: 'Recovery', situational: true,
    fit: (v, s) => (s.famine || 0) * 300 + (s.exhausted ? 60 : 0) + (s.broke ? 30 : 0), // a deep famine outweighs any plan
    start: () => ({}),
    goals: (state, civ) => [{ text: 'Feed the people and pay the soldiers', have: (civ.lastMonth?.foodFulfil ?? 1) >= 0.95 && !(civ.arrears > 0) ? 1 : 0, need: 1 }],
    obstacle: (state, civ) => (civ.lastMonth?.foodFulfil ?? 1) < 0.95 ? 'empty granaries' : 'empty coffers',
    response: 'No new wars; buy food; let the land heal',
    steer: { war: 1.6, chance: 0.3 },
  },
  defence: {
    label: 'Survival', situational: true,
    fit: (v, s) => (s.defending ? 110 : 0) + (s.threatened ? 25 : 0),
    start: () => ({}),
    goals: (state, civ) => [{ text: 'End the war that threatens the realm', have: warsOf(state, civ.id).some(w => w.def.includes(civ.id)) ? 0 : 1, need: 1 }],
    obstacle: (state, civ) => { const w = warsOf(state, civ.id).find(x => x.def.includes(civ.id)); return w ? `${state.civs[w.att[0]].short}'s invasion` : 'a stronger neighbour'; },
    response: 'Seek allies; hold the capital; take any fair peace',
    steer: { war: 1.3, chance: 0.5, ally: 1 },
  },
};

// ------------------------------------------------------------------ reading a mind
export const mindOf = (civ) => civ?.mind || null;
export function skillOf(state) { return MIND.review[state.rules?.aiSkill] ? state.rules.aiSkill : 'normal'; }

// The values as they stand: the people's base, what history taught them, and the ruler's traits.
export function values(civ) {
  const m = civ?.mind; const out = {};
  for (const k of VALUE_KEYS) out[k] = 50;
  if (!m) return out;
  for (const k of VALUE_KEYS) {
    let v = (m.base[k] ?? 50) + (m.drift[k] || 0);
    for (const t of m.traits) v += TRAITS[t]?.mods[k] || 0;
    out[k] = Math.round(clamp(v, 0, 100));
  }
  return out;
}
export const hasTrait = (civ, t) => !!civ?.mind?.traits.includes(t);
export function archetypesOf(civ, n = 2) {
  const v = values(civ);
  return Object.entries(ARCHETYPES).map(([k, a]) => ({ k, label: a.label, s: Math.round(a.score(v)) })).sort((a, b) => b.s - a.s || (a.k < b.k ? -1 : 1)).slice(0, n);
}
export function cultureOf(civ) {
  const m = civ?.mind; if (!m) return [];
  return Object.entries(m.imprint || {}).filter(([k, n]) => n >= (k === 'undead' ? MIND.undeadImprintAt : MIND.imprintAt)).map(([k]) => ({ k, text: MEMORY[k].culture }));
}

// ------------------------------------------------------------------ building a mind
function identityBase(state, civ) {
  const r = makeLocalRng(hashString(`mind:${state.seed}:${civ.id}`));
  const base = {};
  for (const k of VALUE_KEYS) base[k] = 50 + Math.round((r() - 0.5) * 20);
  for (const d of [PATH_DELTA[civ.path || 'conventional'], AUTH_DELTA[civ.authorityType || 'hereditary_monarchy'], ANC_DELTA[civ.ancestry]])
    for (const [k, v] of Object.entries(d || {})) base[k] += v;
  for (const k of VALUE_KEYS) base[k] = clamp(base[k], 5, 95);
  return base;
}
export function ensureMind(state, civ) {
  if (civ.mind) return civ.mind;
  civ.mind = { base: identityBase(state, civ), drift: {}, traits: [], reign: null, rulers: [], mem: [], imprint: {}, agenda: null,
    seen: { wars: {}, betray: state.betrayalSeq || 0, lost: (civ.lost || []).length, famine: 0, taught: { ...(civ.taughtBy || {}) }, rescued: civ.stats?.rescued || 0, bound: civ.bound?.fate || null },
    stances: {}, log: [], util: [], last: {} };
  for (const w of state.wars) if (w.ended != null) civ.mind.seen.wars[w.id] = 1; // the past before the mind is not re-lived
  drawTraits(state, civ);
  return civ.mind;
}
// 2 or 3 traits, drawn at each succession, likelier where the values and the ruler's calling point
export function drawTraits(state, civ) {
  const m = civ.mind;
  const n = civ.reign?.n || 0;
  const r = makeLocalRng(hashString(`traits:${state.seed}:${civ.id}:${n}:${civ.ruler || ''}`));
  const v = values({ mind: { ...m, traits: [] } });
  const fav = CLASS_TRAITS[civ.rulerClass] || [];
  const want = 2 + (r() < 0.4 ? 1 : 0);
  const pool = TRAIT_KEYS.map(k => ({ k, w: Math.max(5, TRAITS[k].fit(v)) * (fav.includes(k) ? 2 : 1) }));
  const got = [];
  while (got.length < want) {
    const open = pool.filter(p => !got.includes(p.k) && !got.some(g => TRAITS[g].not === p.k || TRAITS[p.k].not === g));
    if (!open.length) break;
    let x = r() * open.reduce((s, p) => s + p.w, 0);
    const pick = open.find(p => (x -= p.w) < 0) || open[open.length - 1];
    got.push(pick.k);
  }
  const old = m.traits;
  m.traits = got; m.reign = n;
  m.rulers.push({ name: civ.ruler || 'The ruler', traits: got, since: state.day });
  if (m.rulers.length > 8) m.rulers.shift();
  if (old.length) note(state, civ, `A new ruler, ${got.map(t => TRAITS[t].label.toLowerCase()).join(', ')}: the court's plans will be weighed afresh.`);
  if (m.agenda) m.agenda.review = state.day; // a new ruler reviews the plan at once
}

function note(state, civ, text) {
  const m = civ.mind; m.log.push({ day: state.day, text });
  if (m.log.length > 40) m.log.shift();
}

// ------------------------------------------------------------------ memory
export function remember(state, civ, kind, who = null, text = null, scale = 1) {
  const m = ensureMind(state, civ); const M = MEMORY[kind];
  const w = M.w * scale * (M.w < 0 && hasTrait(civ, 'vengeful') ? 2 : 1);
  // the same lesson from the same court within a few years deepens one memory rather than adding another
  const again = m.mem.find(x => x.kind === kind && x.who === who && state.day - x.day < MIND.episodeYears * YEAR);
  if (again) { again.w0 = r1(Math.max(-Math.abs(M.w) * 2, Math.min(Math.abs(M.w) * 2, again.w0 + w * 0.5))); again.w = again.w0; again.day = state.day; return; }
  m.mem.push({ kind, who, day: state.day, w: r1(w), w0: r1(w), text: text || M.label });
  if (m.mem.length > 60) m.mem.splice(m.mem.findIndex(x => Math.abs(x.w) < 5) >= 0 ? m.mem.findIndex(x => Math.abs(x.w) < 5) : 0, 1);
  m.imprint[kind] = (m.imprint[kind] || 0) + 1;
  for (const [k, d] of Object.entries(M.drift)) m.drift[k] = clamp((m.drift[k] || 0) + d, -MIND.driftMax, MIND.driftMax);
  const at = kind === 'undead' ? MIND.undeadImprintAt : MIND.imprintAt;
  if (m.imprint[kind] === at) {
    for (const [k, d] of Object.entries(M.imprint)) m.drift[k] = clamp((m.drift[k] || 0) + d, -MIND.driftMax, MIND.driftMax);
    note(state, civ, `It has become part of who they are: ${M.culture.toLowerCase()}.`);
    if (civ.ai) log(state, civ.id, `${civ.short} will remember: ${M.culture.toLowerCase()}.`, true);
  }
}
export function decayMemories(state, civ) {
  const m = civ.mind;
  const hl = (hasTrait(civ, 'vengeful') ? MIND.vengeHalfLife : MIND.halfLife) * YEAR;
  for (const x of m.mem) x.w = r1(x.w0 * Math.pow(0.5, (state.day - x.day) / hl));
  m.mem = m.mem.filter(x => x.w0 === 0 ? state.day - x.day < 60 * YEAR : Math.abs(x.w) >= MIND.memMin);
}
// What one court remembers of another, as opinion lines (strongest first, capped as a whole).
export function mindOpinion(state, civ, other) {
  const m = civ.mind; if (!m) return [];
  const by = {};
  for (const x of m.mem) if (x.who === other.id && x.w) by[x.kind] = (by[x.kind] || 0) + x.w;
  const out = Object.entries(by).map(([k, w]) => [`Remembers: ${MEMORY[k].label}`, Math.round(w)]).filter(x => x[1]);
  let tot = out.reduce((s, x) => s + x[1], 0);
  if (Math.abs(tot) > MIND.opinionCap) { const f = MIND.opinionCap / Math.abs(tot); for (const x of out) x[1] = Math.round(x[1] * f); tot = MIND.opinionCap; }
  // a people defeated by the dead hates necromancers; a scarred people distrusts the bound
  if ((m.imprint.undead || 0) >= MIND.undeadImprintAt && other.path === 'deathly') out.push(['Their dead once broke us', -15]);
  if ((m.imprint.magic || 0) >= 1 && other.bound?.fate === 'pawn') out.push(['Bound to an art, as we once suffered', -10]);
  const st = m.stances[other.id];
  if (st && STANCES[st.kind]?.opinion) out.push([STANCES[st.kind].label, STANCES[st.kind].opinion]);
  // the ruler's nature colours every court
  if (hasTrait(civ, 'paranoid')) out.push(['A paranoid ruler', -5]);
  if (hasTrait(civ, 'zealous') && other.faith != null && civ.faith != null && other.faith !== civ.faith) out.push(['A zealous ruler: another faith', -10]);
  if (hasTrait(civ, 'honourable') && (other.breaches || 0) > 0) out.push(['An honourable ruler: they broke their word', -5 * Math.min(3, other.breaches)]);
  return out;
}

// the monthly scan of what happened to the realm
function observe(state, civ) {
  const m = civ.mind;
  // wars that ended
  for (const w of state.wars) {
    if (w.ended == null || m.seen.wars[w.id]) continue;
    const side = w.att.includes(civ.id) ? 'att' : w.def.includes(civ.id) ? 'def' : null;
    m.seen.wars[w.id] = 1;
    if (!side) continue;
    const foes = side === 'att' ? w.def : w.att;
    const lost = w.loser != null && w[side].includes(w.loser), won = w.loser != null && !lost;
    const lead = state.civs[foes[0]];
    if (side === 'def') remember(state, civ, 'invaded', lead.id, null, 1);
    if (lost) remember(state, civ, lead.path === 'deathly' ? 'undead' : 'defeated', lead.id);
    if (won) remember(state, civ, 'victory', lead.id);
    // the courts that stood with us when we were attacked
    if (side === 'def' && !lost) for (const id of w.def) if (id !== civ.id) remember(state, civ, 'saved', id);
  }
  if (Object.keys(m.seen.wars).length > 400) m.seen.wars = Object.fromEntries(Object.keys(m.seen.wars).slice(-200).map(k => [k, 1]));
  // promises broken to us
  for (const b of state.betrayals || []) if (b.n > m.seen.betray && b.to.includes(civ.id)) remember(state, civ, 'betrayed', b.by, `broke ${b.what}`);
  m.seen.betray = state.betrayalSeq || 0;
  // land taken from us
  const lostNow = (civ.lost || []).length;
  if (lostNow > m.seen.lost) {
    for (const pid of (civ.lost || []).slice(m.seen.lost)) { const o = state.provinces[pid]?.owner; if (o != null && o !== civ.id) remember(state, civ, 'lostLand', o, `took ${state.provinces[pid].name}`); }
  }
  m.seen.lost = lostNow;
  // hunger
  if ((civ.lastMonth?.foodFulfil ?? 1) < MIND.famineFulfil) { if (++m.seen.famine === MIND.famineMonths) remember(state, civ, 'famine'); }
  else m.seen.famine = 0;
  // learning from abroad
  for (const [id, n] of Object.entries(civ.taughtBy || {})) {
    if (n > (m.seen.taught[id] || 0)) remember(state, civ, 'taught', Number(id), null, 1);
    m.seen.taught[id] = n;
  }
  const res = civ.stats?.rescued || 0;
  if (res > m.seen.rescued) remember(state, civ, 'rescued');
  m.seen.rescued = res;
  // a binding that went wrong is a disaster the people remember
  const fate = civ.bound?.fate || null;
  if (fate === 'pawn' && m.seen.bound !== 'pawn') remember(state, civ, 'magic', null, 'the Binding failed: the art rules us');
  m.seen.bound = fate;
}

// ------------------------------------------------------------------ IV. the moment: reactions to the world
// How a court answers a neighbour that has bound itself to an art (or mastered one), by its archetype.
export const STANCES = {
  oppose:   { label: 'Opposes their bound art', opinion: -20, war: 0.8 },
  covet:    { label: 'Covets their mastery', opinion: 5, war: 1 },
  exploit:  { label: 'Sees a realm to exploit', opinion: -5, war: 0.75 },
  shun:     { label: 'Shuns them', opinion: -10, war: 1.2 },
  court:    { label: 'Courts their favour', opinion: 10, war: 1.2 },
  coalition:{ label: 'Gathers others against them', opinion: -15, war: 0.85 },
};
const REACT = {
  pawn: { guardian: 'coalition', devout: 'oppose', opportunist: 'exploit', conqueror: 'exploit', isolationist: 'shun', mercantile: 'shun', seeker: 'covet', ascendant: 'covet', unifier: 'coalition', industrial: 'shun' },
  control: { guardian: 'shun', devout: 'oppose', opportunist: 'court', conqueror: 'oppose', isolationist: 'shun', mercantile: 'court', seeker: 'covet', ascendant: 'covet', unifier: 'court', industrial: 'court' },
};
const REACT_TEXT = {
  oppose: (c, o, f) => `${c.short} denounces ${o.short}: a realm ${f === 'pawn' ? 'enslaved to' : 'swollen with'} its art is an offence.`,
  covet: (c, o) => `${c.short} studies ${o.short} with envy: it wants that mastery for itself.`,
  exploit: (c, o) => `${c.short} watches ${o.short}'s hunger: a realm that must feed its art will be weak somewhere.`,
  shun: (c, o) => `${c.short} closes its doors to ${o.short}.`,
  court: (c, o) => `${c.short} sends gifts and envoys to ${o.short}: better a friend of such power than its prey.`,
  coalition: (c, o) => `${c.short} calls on the other courts to stand together against ${o.short}.`,
};
export const knows = (state, civ, other) => (civ.knowledge?.[other.capital] || 0) > 0 || bordering(state, civ.id, other.id);
function react(state, civ) {
  const m = civ.mind;
  const arch = archetypesOf(civ, 1)[0].k;
  for (const o of state.civs) {
    if (o === civ || o.fallen) continue;
    const fate = o.bound?.fate;
    const cur = m.stances[o.id];
    if (!fate) { if (cur) delete m.stances[o.id]; continue; }
    if (cur?.fate === fate || !knows(state, civ, o)) continue;
    let kind = REACT[fate][arch] || 'shun';
    if (kind === 'covet' && (m.imprint.magic || 0) >= 1) kind = 'oppose'; // the scarred do not covet
    m.stances[o.id] = { kind, fate, day: state.day };
    const text = REACT_TEXT[kind](civ, o, fate);
    note(state, civ, text);
    log(state, civ.id, text, true);
  }
}

// ------------------------------------------------------------------ III. choosing and revising the plan
function situation(state, civ) {
  const ns = neighbours(state, civ);
  const mine = Math.max(1, realmPower(state, civ));
  return {
    path: civ.path || 'conventional',
    famine: Math.max(0, 0.95 - (civ.lastMonth?.foodFulfil ?? 1)), // how far short the granaries fall
    exhausted: (civ.exhaustion || 0) > 25,
    broke: (civ.arrears || 0) > 0 && civ.stock.gold < 50,
    defending: warsOf(state, civ.id).some(w => w.def.includes(civ.id)),
    threatened: ns.some(o => realmPower(state, o) > mine * 1.6),
    weakNeighbour: ns.some(o => realmPower(state, o) < mine * 0.6),
    troubledNeighbour: ns.some(o => warsOf(state, o.id).length || (o.lastMonth?.foodFulfil ?? 1) < 0.9 || o.bound?.hunger >= 80),
    darkNear: ns.some(isDark),
    arcane: Object.keys(civ.arcana || {}).length > 0 || Object.keys(civ.schools || {}).length > 0,
    scarred: (civ.mind?.imprint.magic || 0) > 0,
  };
}
export function utilities(state, civ) {
  const v = values(civ), s = situation(state, civ);
  const cur = civ.mind?.agenda?.kind;
  const stick = MIND.stick * (hasTrait(civ, 'pragmatic') ? 0.5 : 1);
  return Object.entries(AGENDAS).map(([k, A]) => ({ k, u: Math.round(A.fit(v, s) + (k === cur ? stick : 0)) }))
    .sort((a, b) => b.u - a.u || (a.k < b.k ? -1 : 1));
}
export function agendaView(state, civ) {
  const g = civ.mind?.agenda; if (!g || !AGENDAS[g.kind]) return null;
  const A = AGENDAS[g.kind];
  const goals = A.goals(state, civ, g.start).map(x => ({ ...x, share: x.need > 0 ? Math.min(1, Math.max(0, x.have) / x.need) : 1 }));
  return { kind: g.kind, label: A.label, since: g.since, goals, progress: goals.reduce((s, x) => s + x.share, 0) / Math.max(1, goals.length),
    obstacle: A.obstacle(state, civ), response: A.response, why: g.why, revised: g.revised || 0 };
}
function review(state, civ) {
  const m = civ.mind;
  const us = utilities(state, civ);
  m.util = us.slice(0, 5);
  const best = us[0];
  const cur = m.agenda;
  const done = cur && agendaView(state, civ)?.progress >= 1;
  if (cur && cur.kind === best.k && !done) { cur.review = state.day; return; }
  const v = values(civ);
  const top = Object.entries(v).sort((a, b) => Math.abs(b[1] - 50) - Math.abs(a[1] - 50))[0];
  const why = AGENDAS[best.k].situational ? 'circumstances force it' : `the court is ${VALUES[top[0]][top[1] >= 50 ? 'hi' : 'lo']}`;
  if (cur) note(state, civ, done && cur.kind === best.k ? `The plan "${AGENDAS[cur.kind].label}" is fulfilled; the court sets itself the next step.`
    : done ? `The plan "${AGENDAS[cur.kind].label}" is fulfilled; the court turns to "${AGENDAS[best.k].label}".`
    : `The plan "${AGENDAS[cur.kind].label}" no longer serves (${AGENDAS[cur.kind].obstacle(state, civ)}); the court turns to "${AGENDAS[best.k].label}".`);
  m.agenda = { kind: best.k, since: state.day, start: AGENDAS[best.k].start(state, civ), review: state.day, why, revised: (cur?.revised || 0) + (cur ? 1 : 0) };
}

// ------------------------------------------------------------------ the month
export function monthlyMind(state) {
  const month = Math.floor(state.day / 30);
  const every = MIND.review[skillOf(state)];
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    const m = ensureMind(state, civ);
    if ((civ.reign?.n || 0) !== m.reign) drawTraits(state, civ);
    observe(state, civ);
    if (month % 12 === civ.id % 12) decayMemories(state, civ);
    react(state, civ);
    // the plan is reviewed on its cadence, and at once when a crisis makes it obsolete
    const sit = m.agenda && !AGENDAS[m.agenda.kind].situational ? situation(state, civ) : null;
    const crisis = sit && (sit.defending || sit.famine > 0.05);
    if (!m.agenda || crisis || state.day - m.agenda.review >= every * 30) review(state, civ);
  }
}

// ------------------------------------------------------------------ hooks for the other planners
// How much of another court a court can see: confirmed (a fresh report or an alliance), estimated
// (envoys: its capital known, a shared border or a treaty), rumoured (some of its land known), unknown.
export function intelLevel(state, viewer, sub) {
  if (viewer === sub) return 'confirmed';
  const rep = viewer.intel?.[sub.id];
  if ((rep && state.day - rep.day <= 365) || hasTreaty(state, 'alliance', viewer.id, sub.id)) return 'confirmed';
  if ((viewer.knowledge?.[sub.capital] || 0) > 0 || bordering(state, viewer.id, sub.id) || state.treaties.some(t => (t.a === viewer.id && t.b === sub.id) || (t.b === viewer.id && t.a === sub.id))) return 'estimated';
  if (state.provinces.some(p => p.owner === sub.id && (viewer.knowledge?.[p.id] || 0) > 0)) return 'rumoured';
  return 'unknown';
}
// a ruler's bias in reading others' strength (+ overestimates)
export function seeingBias(civ) {
  return (civ?.mind?.traits || []).reduce((s, t) => s + (TRAITS[t]?.seeing || 0), 0);
}
// Power as the viewer believes it: the truth, misread by what it can see (steady for a year) and by its ruler.
export function perceived(state, viewer, sub, truth) {
  if (!viewer.mind) return truth;
  const lv = intelLevel(state, viewer, sub);
  const year = Math.floor(state.day / YEAR);
  const r = makeLocalRng(hashString(`seen:${state.seed}:${viewer.id}:${sub.id}:${year}`))();
  const err = (r * 2 - 1) * MIND.sight[lv] * MIND.noise[skillOf(state)];
  return Math.max(0, truth * (1 + err + seeingBias(viewer)));
}

// War: a multiplier on the edge needed (< 1 eager), a multiplier on the chance to act, and how bad
// relations must be. Neutral (1, 1, 0) for a court of middling values with no plan.
export function warLean(state, civ, target) {
  const m = civ.mind;
  if (!m) return { mult: 1, chance: 1, opinion: 0, why: [] };
  const v = values(civ), why = [];
  let mult = 1 - (v.aggression - 50) / 250 - (v.risk - 50) / 400;
  let chance = 1 + (v.aggression - 50) / 100 + (v.ambition - 50) / 200;
  let opinion = 0;
  const A = m.agenda && AGENDAS[m.agenda.kind];
  if (A) {
    mult *= A.steer.war ?? 1; chance *= A.steer.chance ?? 1;
    if (target && A.steer.darkWar && isDark(target)) { mult *= A.steer.darkWar; why.push(`${A.label}: ${target.short} walks a dark road`); opinion += 25; }
    if (target && A.steer.troubleWar && (warsOf(state, target.id).length || (target.lastMonth?.foodFulfil ?? 1) < 0.9 || target.bound?.hunger >= 80)) { mult *= A.steer.troubleWar; why.push(`${target.short} is in trouble`); opinion += 20; }
  }
  if (target) {
    const st = m.stances[target.id];
    if (st) { mult *= STANCES[st.kind].war; if (STANCES[st.kind].war < 1) { opinion += 15; why.push(STANCES[st.kind].label); } }
    const grudge = m.mem.filter(x => x.who === target.id && x.w < 0).reduce((s, x) => s + x.w, 0);
    if (grudge <= -20) { mult *= 0.9; opinion += Math.min(20, Math.round(-grudge / 3)); why.push('an old grievance'); }
    // an honourable court does not fall on a court it trusts
    if (v.honour >= 70 && (civ.trust?.[target.id] || 0) > 10) { mult *= 1.2; why.push('honour forbids it'); }
  }
  // a divided council slows the hawks or the doves
  const d = debate(state, civ);
  mult *= 1 + d.lean / 400;
  return { mult: clamp(mult, 0.5, 2), chance: clamp(chance, 0.2, 3), opinion, why };
}
// Diplomacy: how readily alliances and pacts are sought, how much trade matters.
export function diploLean(civ) {
  if (!civ?.mind) return { ally: 0, nap: 0, trade: 1 };
  const v = values(civ); const A = civ.mind.agenda && AGENDAS[civ.mind.agenda.kind];
  return {
    ally: Math.round((v.cooperation - 50) / 3 + (A?.steer.ally || 0) * 10),            // opinion needed for an alliance is lowered by this
    nap: Math.round((50 - v.risk) / 5 + (hasTrait(civ, 'paranoid') ? 5 : 0)),           // fear needed for a pact is lowered by this
    trade: clamp(1 + (v.commerce - 50) / 100 + (A?.steer.trade || 0) * 0.3, 0.5, 2),   // gold kept per contract is divided by this
  };
}
// gold a court keeps before it sends a company to a ruin
export function expeditionReserve(civ, base = 200) {
  if (!civ?.mind) return base;
  const v = values(civ); const A = civ.mind.agenda && AGENDAS[civ.mind.agenda.kind];
  return Math.round(clamp(base - (v.curiosity - 50) * 2 + (A?.steer.expedition || 0) + (A?.steer.reserve || 0), 120, 300));
}
// the paths of magic: how strongly a court leans to embrace (vs safeguards, vs breadth)
export function arcanaWeight(civ, pick) {
  if (!civ?.mind) return null;
  const v = values(civ); const A = civ.mind.agenda && AGENDAS[civ.mind.agenda.kind];
  const scarred = (civ.mind.imprint.magic || 0) > 0;
  if (pick === 'embrace') return Math.max(0.2, (v.ambition + v.risk) / 100 * (A?.steer.embrace || 1) * (scarred ? 0.3 : 1));
  if (pick === 'temper') return Math.max(0.2, (v.ambition + (100 - v.risk)) / 100);
  if (pick === 'broad') return Math.max(0.2, (100 - v.ambition + v.cooperation) / 100 * (scarred ? 2 : 1));
  if (pick === 'wards') return Math.max(0.5, (100 - v.risk) / 20); // LATE-01: a court that can afford wards nearly always uses them
  if (pick === 'sacrifice') return Math.max(0.1, (100 - v.honour + v.control) / 100 - (hasTrait(civ, 'compassionate') ? 0.6 : 0));
  if (pick === 'will') return Math.max(0.2, v.risk / 50 + (hasTrait(civ, 'reckless') ? 1 : 0));
  return null;
}

// ------------------------------------------------------------------ internal disagreement
// The blocs of the realm's politics (houses, parties, orders, clans, companies) as hawks and doves.
const HAWK = ['martial', 'military', 'zealous'], DOVE = ['mercantile', 'merchant', 'charitable', 'popular', 'scholars', 'mystic'];
export function debate(state, civ) {
  const blocs = civ.pol?.blocs || [];
  let hawk = 0, dove = 0; const voices = [];
  for (const b of blocs) {
    const t = b.trait || b.id;
    const inf = (b.influence || 0) * ((b.loyalty ?? 50) < 40 ? 1.3 : 1); // a disloyal bloc is louder
    if (HAWK.includes(t)) { hawk += inf; voices.push({ name: b.name, side: 'war', inf: Math.round(b.influence || 0) }); }
    else if (DOVE.includes(t)) { dove += inf; voices.push({ name: b.name, side: 'peace', inf: Math.round(b.influence || 0) }); }
  }
  const lean = clamp(dove - hawk, -50, 50); // > 0: the doves hold the council
  return { lean, voices, text: !voices.length ? null : lean > 10 ? 'The council leans to peace' : lean < -10 ? 'The council leans to war' : 'The council is divided' };
}

// ------------------------------------------------------------------ relationships (not exclusive)
export const RELATIONS = {
  ally:        'Historical ally',
  partner:     'Strategic partner',
  commerce:    'Commercial partner',
  rival:       'Ideological rival',
  enemy:       'Historical enemy',
  feared:      'Feared power',
  counter:     'Useful counterweight',
  dependent:   'Dependent state',
  respected:   'Respected competitor',
};
export function relationsOf(state, civ, other, opinion = 0) {
  const out = [];
  const m = civ.mind; const mem = (m?.mem || []).filter(x => x.who === other.id);
  const fear = (o) => Math.round(Math.min(100, 50 * realmPower(state, o) / Math.max(1, realmPower(state, civ))));
  if (mem.some(x => x.kind === 'saved')) out.push('ally');
  if (hasTreaty(state, 'alliance', civ.id, other.id) || hasTreaty(state, 'nap', civ.id, other.id)) out.push('partner');
  if (state.treaties.some(t => t.kind === 'trade' && ((t.a === civ.id && t.b === other.id) || (t.b === civ.id && t.a === other.id)))) out.push('commerce');
  const v = values(civ);
  const ideo = (civ.path || 'conventional') !== (other.path || 'conventional') && (other.path === 'deathly' || civ.path === 'deathly' || (civ.path === 'verdant' && other.path === 'industrial') || (civ.path === 'industrial' && other.path === 'verdant'))
    || (v.spirituality >= 65 && other.faith != null && civ.faith != null && other.faith !== civ.faith) || ['oppose', 'coalition'].includes(m?.stances[other.id]?.kind);
  if (ideo) out.push('rival');
  if (mem.reduce((s, x) => s + Math.min(0, x.w), 0) <= -20) out.push('enemy');
  const f = fear(other);
  if (f >= 65) out.push('feared');
  const dread = state.civs.find(x => x !== civ && x !== other && !x.fallen && fear(x) >= 65);
  if (dread && (atWar(state, other.id, dread.id) || (other.mind && (other.mind.mem.some(y => y.who === dread.id && y.w <= -15))))) out.push('counter');
  if ((state.unions || []).some(u => u.head === civ.id && u.parties?.includes(other.id))) out.push('dependent');
  if (f >= 40 && f < 65 && opinion >= 0 && !out.includes('enemy') && !out.includes('rival')) out.push('respected');
  return out;
}

// ------------------------------------------------------------------ what the player may see
// The foreign court: identity and ruler are public; interests and plans need intelligence.
export function courtView(state, viewer, sub, opinion = 0) {
  const m = sub.mind; if (!m) return null;
  const lv = intelLevel(state, viewer, sub);
  const v = values(sub);
  const seen = lv === 'confirmed' || lv === 'estimated';
  const ag = lv === 'confirmed' ? agendaView(state, sub) : null;
  return {
    level: lv,
    archetypes: seen ? archetypesOf(sub, 2) : [],
    traits: lv === 'unknown' ? [] : m.traits.map(t => ({ k: t, label: TRAITS[t].label, desc: TRAITS[t].desc })),
    values: lv === 'confirmed' ? v : seen ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.round(x / 20) * 20])) : null,
    agenda: ag,
    agendaHint: !ag && seen && m.agenda ? AGENDAS[m.agenda.kind].label : null,
    culture: seen ? cultureOf(sub) : [],
    memories: lv === 'confirmed' ? m.mem.filter(x => x.who === viewer.id).map(x => ({ text: x.text, w: Math.round(x.w), day: x.day })) : [],
    trust: Math.round(sub.trust?.[viewer.id] || 0),
    threat: lv === 'unknown' ? null : Math.round(perceived(state, viewer, sub, realmPower(state, sub)) / Math.max(1, realmPower(state, viewer)) * 100) / 100,
    relations: lv === 'unknown' ? [] : relationsOf(state, sub, viewer, opinion).map(k => RELATIONS[k]),
    debate: seen ? debate(state, sub).text : null,
    assessment: assess(state, viewer, sub, v, lv, opinion),
  };
}
function assess(state, viewer, sub, v, lv, opinion) {
  if (lv === 'unknown') return 'We know too little of this court to judge it.';
  const parts = [];
  const lean = warLean(state, sub, viewer);
  if (atWar(state, viewer.id, sub.id)) parts.push('At war with us.');
  else if (lean.mult < 0.85 && opinion < 0) parts.push('Likely to attack us if it sees weakness.');
  else if (lean.mult > 1.2) parts.push('Unlikely to start a war.');
  if (v.honour >= 65) parts.push('Keeps its word.'); else if (v.honour <= 35) parts.push('Treaties with it are worth little.');
  if (v.commerce >= 65) parts.push('Wants trade.');
  if (v.cooperation >= 65) parts.push('Open to alliance.'); else if (v.cooperation <= 35) parts.push('Keeps to itself.');
  if (!parts.length) parts.push('Nothing out of the ordinary: a court like most.');
  if (lv === 'rumoured') parts.push('(Rumours only: send envoys or spies to know more.)');
  return parts.join(' ');
}

// For the debug panel: everything, for every court.
export function debugView(state) {
  return state.civs.filter(c => !c.fallen && c.mind).map(c => ({
    id: c.id, short: c.short, ai: !!c.ai, values: values(c), base: c.mind.base, drift: c.mind.drift, traits: c.mind.traits,
    archetypes: archetypesOf(c, 3), agenda: agendaView(state, c), util: c.mind.util, mem: c.mind.mem.slice(-8),
    culture: cultureOf(c), stances: Object.entries(c.mind.stances).map(([id, s]) => ({ who: state.civs[id]?.short, ...s })),
    lean: warLean(state, c, null), diplo: diploLean(c), reserve: expeditionReserve(c), debate: debate(state, c),
    log: c.mind.log.slice(-6), aiLog: (c.aiLog || []).slice(-6),
  }));
}
export { owned as ownedCount };
