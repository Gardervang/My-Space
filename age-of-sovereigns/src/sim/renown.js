// ASP-6: regiments of renown. An army keeps its own history: the day it was founded, its battles,
// victories and defeats, the towns it stormed, the wars it saw through. Battle honours are earned
// on the field ("Defenders of Greyford", "Veterans of the War of the Northern Expanse") and
// distinctions come with experience of a kind (Disciplined, Siege veterans, Resistant to
// supernatural fear), each with a small, specific effect. After enough of it an army earns a name
// of its own: "The Iron Lions". When a renowned regiment is disbanded or destroyed, the realm
// remembers it in its hall of renown.
import { UNITS } from './units.js';
import { log } from './sim.js';
import { hashString } from './rng.js';

export const RENOWN = { nameWins: 3, nameBattles: 6, honours: 6, hall: 12, warBattles: 2 };

// distinctions: `q` raises the soldiers' quality in battle, `siege` speeds the sieges they lead
export const DISTINCTIONS = {
  disciplined: { label: 'Disciplined', when: (r) => r.battles >= 5, q: 0.04, text: 'Five battles fought: they keep formation under pressure (+4% quality).' },
  elite: { label: 'Elite veterans', when: (r) => r.wins >= 8, q: 0.06, text: 'Eight victories: the best soldiers of the realm (+6% quality).' },
  siege_veterans: { label: 'Siege veterans', when: (r) => r.sieges >= 2, siege: 0.2, text: 'Two towns stormed: they know saps, ladders and breaches (sieges 20% faster).' },
  fearless: { label: 'Resistant to supernatural fear', when: (r) => r.dark >= 2, q: 0.03, text: 'They have stood against the dead and the arcane twice and held (+3% quality).' },
  unbroken: { label: 'Unbroken', when: (r) => r.defeats >= 3, q: 0.02, text: 'Beaten three times and still under arms (+2% quality).' },
};

const ADJ = ['Iron', 'Grey', 'Red', 'Black', 'Golden', 'Silver', 'Stone', 'Ash', 'Storm', 'Thorn', 'White', 'Crimson', 'Bronze', 'Winter'];
const NOUN = ['Lions', 'Wolves', 'Ravens', 'Bears', 'Hammers', 'Shields', 'Stags', 'Hawks', 'Serpents', 'Oaks', 'Spears', 'Wardens', 'Hounds', 'Boars'];
const DARK_ADJ = ['Bone', 'Grave', 'Pale', 'Hollow'], GREEN_ADJ = ['Thorn', 'Moss', 'Oak', 'Briar'], IRON_ADJ = ['Iron', 'Brass', 'Steam', 'Cinder'];

const recOf = (state, a) => (a.rec ||= { founded: a.founded ?? state.day, battles: 0, wins: 0, defeats: 0, sieges: 0, dark: 0, wars: {}, honours: [], traits: [] });
export const recordOf = (a) => a.rec || null;

function honour(a, text) {
  const r = a.rec;
  if (r.honours.includes(text)) return;
  r.honours.push(text);
  if (r.honours.length > RENOWN.honours) r.honours.shift();
}
function regimentName(state, civ, a) {
  const h = hashString(`renown:${civ.id}:${a.id}`);
  const adj = civ.path === 'deathly' ? DARK_ADJ : civ.path === 'verdant' ? GREEN_ADJ : civ.path === 'industrial' ? IRON_ADJ : ADJ;
  const taken = new Set(state.armies.filter(x => x.civ === civ.id && x.title).map(x => x.title).concat((civ.renowned || []).map(x => x.title)));
  for (let i = 0; i < 40; i++) {
    const t = `The ${adj[(h + i) % adj.length]} ${NOUN[(Math.floor(h / 7) + i * 3) % NOUN.length]}`;
    if (!taken.has(t)) return t;
  }
  return `The ${adj[h % adj.length]} ${NOUN[h % NOUN.length]} of ${civ.short}`;
}
// distinctions earned and a name, after anything that adds to the record
function review(state, a) {
  const r = a.rec, civ = state.civs[a.civ];
  for (const [k, D] of Object.entries(DISTINCTIONS)) if (!r.traits.includes(k) && D.when(r)) {
    r.traits.push(k);
    log(state, a.civ, `The ${a.title || a.name} earns a distinction: ${D.label}.`);
  }
  if (!a.title && (r.wins >= RENOWN.nameWins || r.battles >= RENOWN.nameBattles)) {
    a.title = regimentName(state, civ, a);
    log(state, a.civ, `After ${r.battles} battle${r.battles > 1 ? 's' : ''} the ${a.name} is known across the realm as ${a.title}.`, true);
  }
}

// after a battle: each army on the field adds it to its record
export function noteBattle(state, armies, side, won, p, war, foes) {
  const dark = foes.some(f => (f.dead || 0) > 0 || Object.keys(f.mix || {}).some(k => f.mix[k] > 0 && ['Undead', 'Arcane'].includes(UNITS[k]?.family)));
  for (const a of armies) {
    if (!state.armies.includes(a) && !(a.men + (a.dead || 0) > 0)) continue;
    const r = recOf(state, a);
    r.battles++;
    if (won === true) r.wins++; else if (won === false) r.defeats++;
    if (dark) r.dark++;
    if (war) r.wars[war.id] = (r.wars[war.id] || 0) + 1;
    if (won === true) honour(a, p.owner === a.civ ? `Defenders of ${p.name}` : `Victors of ${p.name}`);
    review(state, a);
  }
}
// a town stormed
export function noteSiege(state, armies, p) {
  for (const a of armies) {
    const r = recOf(state, a);
    r.sieges++;
    if (p.settlement) honour(a, `Stormers of ${p.name}`);
    review(state, a);
  }
}
// a war ends: the armies that fought it through carry its name
export function noteWarEnd(state, war) {
  if (!war.name) return;
  for (const a of state.armies) {
    if ((a.rec?.wars?.[war.id] || 0) < RENOWN.warBattles) continue;
    honour(a, `Veterans of ${war.name.replace(/^The /, 'the ')}`);
    delete a.rec.wars[war.id];
  }
}
// soldiers' quality and siege craft from distinctions
export function renownQ(a) {
  let q = 1;
  for (const k of a?.rec?.traits || []) q += DISTINCTIONS[k]?.q || 0;
  return q;
}
export function renownSiege(armies) {
  let s = 0;
  for (const a of armies) for (const k of a.rec?.traits || []) s = Math.max(s, DISTINCTIONS[k]?.siege || 0);
  return 1 + s;
}
// a renowned regiment leaves the field for good: the realm's hall of renown remembers it
export function retire(state, a, how) {
  if (!a.title || !a.rec) return;
  const civ = state.civs[a.civ];
  (civ.renowned ||= []).push({ title: a.title, name: a.name, founded: a.rec.founded, until: state.day, battles: a.rec.battles, wins: a.rec.wins, honours: a.rec.honours.slice(), traits: a.rec.traits.slice(), how });
  if (civ.renowned.length > RENOWN.hall) civ.renowned.shift();
  log(state, a.civ, `${a.title} ${how === 'destroyed' ? 'is destroyed to the last soldier' : 'stands down'}: ${a.rec.battles} battles, ${a.rec.wins} victories. The realm remembers.`, how === 'destroyed');
}
// a newly raised regiment keeps its founding day
export function found(state, a) { a.founded ??= state.day; }
