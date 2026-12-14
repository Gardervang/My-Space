// GEN-01 · Mortal adventurers and generational companies (Design Development V3, part III).
//
// Characters age. Every people has its own lifespan: an elf may serve through generations of
// human companions. Past the threshold of old age the body declines (Strength, Dexterity and
// Stamina), while Intelligence, Wisdom and Charisma, and every point of skill, stay. Each January
// the old may die in their beds: an ordinary event of a long campaign, never an expedition failure.
//
// A veteran can retire into a mentoring role. A mentor no longer fills an active place in the
// company (at most two per company), but each month teaches its younger members, who gain
// experience until they are within a level of their teacher.
//
// Every adventurer has a personality (the older `trait`, which shapes friendships) and one
// background trait with a plain effect on checks. A grave wound may leave a lasting mark.
//
// Companies keep their own purse. Treasure found in the ruins belongs to the company that found
// it: when it is sold the crown takes a third as its due and the company keeps the rest. A relic
// also belongs to the company; the crown may buy it at its price (gold moves from the treasury to
// the company's purse, never created or lost), and until then studies it only under licence, at a
// quarter more. A company pays its own members' monthly wages and may hire from its purse.
// A company whose last member dies is not deleted: it stays in the record as fallen.
//
// Candidates in the adventurers' hall persist while they wait (two years), rather than being
// redrawn each December.

import { ANCESTRIES } from './data.js';
import { rand, hashString } from './rng.js';
import { log, post, dateOf } from './sim.js';
import { notify } from './events.js';
import { companyOf, leaveCompany, activeMembers } from './ops.js';
import { grantXp } from './sites.js';

// ------------------------------------------------------------------ lifespans (years)
// adult: age of a fresh recruit; old: decline and mortality begin; max: no one lives beyond.
export const LIFESPAN = {
  human:      { adult: 18, old: 55, max: 90 },
  dwarf:      { adult: 35, old: 170, max: 260 },
  elf:        { adult: 90, old: 450, max: 700 },
  orc:        { adult: 15, old: 45, max: 75 },
  halfling:   { adult: 22, old: 75, max: 120 },
  lizardfolk: { adult: 14, old: 50, max: 85 },
  gnome:      { adult: 30, old: 200, max: 330 },
  goblin:     { adult: 12, old: 38, max: 65 },
  centaur:    { adult: 20, old: 60, max: 100 },
  minotaur:   { adult: 20, old: 65, max: 110 },
  drakari:    { adult: 25, old: 110, max: 180 },
  lynari:     { adult: 16, old: 55, max: 90 },
  murrik:     { adult: 10, old: 32, max: 55 },
  naga:       { adult: 22, old: 95, max: 160 },
  vashkar:    { adult: 16, old: 60, max: 100 },
  corvani:    { adult: 18, old: 70, max: 110 },
  thurgar:    { adult: 18, old: 60, max: 100 },
  skethari:   { adult: 15, old: 80, max: 130 },
};
export const lifespan = (anc) => LIFESPAN[anc] || LIFESPAN.human;

export const MORTAL = {
  hallStay: 730,          // days a candidate waits in the hall
  hallSize: 3,            // candidates on offer after each December
  maxMentors: 2,          // per company
  mentorXp: 3,            // monthly XP per mentor level, to each younger member
  retireLevel: 4,         // a veteran (or anyone past old age) may retire
  crownShare: 1 / 3,      // of a company's treasure sale
  relicPrice: 400,        // gold, to buy a relic from the company that found it
  licence: 0.25,          // extra study cost of a relic the crown does not own
  autoSell: 365,          // a company sells an unsold find after a year
  declineChance: 0.5,     // yearly, per physical attribute, past old age
  attrFloor: 5,
};

export function ageOf(state, c) { return c.died ? c.died.age : c.born == null ? null : Math.floor((state.day - c.born) / 365); }
// 0 … 1 through the span from adulthood to the greatest age
export function lifeFrac(state, c) {
  const L = lifespan(c.ancestry), a = ageOf(state, c);
  return a == null ? 0 : Math.max(0, Math.min(1, (a - L.adult) / (L.max - L.adult)));
}
export function stageOf(state, c) {
  const L = lifespan(c.ancestry), a = ageOf(state, c);
  if (a == null) return '';
  if (a >= L.old + (L.max - L.old) * 0.5) return 'venerable';
  if (a >= L.old) return 'old';
  if (a >= L.adult + (L.old - L.adult) * 0.6) return 'seasoned';
  return 'young';
}
export function ageLabel(state, c) {
  const a = ageOf(state, c);
  return a == null ? '' : `${a} (${stageOf(state, c)})`;
}

// ------------------------------------------------------------------ background traits
// Each applies to the context it names; `ctx` = { attr, tag, guardian }.
export const MARKS = {
  observant:   { label: 'Observant', desc: '+1 to Wisdom checks.', mod: (x) => (x.attr === 'wis' ? 1 : 0) },
  patient:     { label: 'Patient', desc: '+1 to Intelligence checks.', mod: (x) => (x.attr === 'int' ? 1 : 0) },
  inventive:   { label: 'Inventive', desc: '+1 to checks on mechanisms.', mod: (x) => (x.tag === 'Mechanical' ? 1 : 0) },
  hardy:       { label: 'Hardy', desc: '+1 to Stamina checks; the body declines half as fast in old age.', mod: (x) => (x.attr === 'sta' ? 1 : 0) },
  nimble:      { label: 'Nimble', desc: '+1 to Dexterity checks.', mod: (x) => (x.attr === 'dex' ? 1 : 0) },
  silver_tongue: { label: 'Silver-tongued', desc: '+1 to Charisma checks.', mod: (x) => (x.attr === 'cha' ? 1 : 0) },
  deceitful:   { label: 'Deceitful', desc: '+1 to stealth and infiltration; others trust them less (affinity −4).', mod: (x) => (x.tag === 'Stealth' || x.stage === 'entry' ? 1 : 0), affinity: -4 },
  ambitious:   { label: 'Ambitious', desc: 'Learns a fifth faster; asks a fifth more to be hired.', xp: 1.2, price: 1.2 },
  arcane_sensitive: { label: 'Arcane-sensitive', desc: '+2 to every check before an ancient guardian.', mod: (x) => (x.guardian ? 2 : 0) },
  wayfarer:    { label: 'Wayfarer', desc: '+1 to survival and travel checks.', mod: (x) => (x.tag === 'Survival' || x.tag === 'Move' ? 1 : 0) },
  // marks left by grave wounds: context penalties only, never blanket ones
  scarred:     { label: 'Scarred', desc: 'A hard face: +1 when forcing a way or fighting.', mod: (x) => (x.tag === 'Physical' ? 1 : 0), wound: true },
  one_eyed:    { label: 'One-eyed', desc: '−1 to Dexterity checks.', mod: (x) => (x.attr === 'dex' ? -1 : 0), wound: true },
  // marks the sea leaves (VOY-02): never drawn at birth
  siren_touched: { label: 'Siren-touched', desc: 'Heard the singing rocks: +1 to Intelligence checks, −1 to Wisdom checks.', mod: (x) => (x.attr === 'int' ? 1 : x.attr === 'wis' ? -1 : 0), gift: true },
  lame:        { label: 'Lame', desc: '−1 to Stamina checks, and to travel and survival.', mod: (x) => (x.attr === 'sta' || x.tag === 'Move' || x.tag === 'Survival' ? -1 : 0), wound: true },
};
const BIRTH_MARKS = Object.keys(MARKS).filter(k => !MARKS[k].wound && !MARKS[k].gift);

export function marksOf(c) { return c.marks || []; }
export function hasMark(c, id) { return marksOf(c).includes(id); }
// Itemised modifiers for a check, for the situational lists (expeditions and operations).
export function markItems(c, ctx) {
  const out = [];
  for (const id of marksOf(c)) {
    const v = MARKS[id]?.mod ? MARKS[id].mod(ctx) : 0;
    if (v) out.push([MARKS[id].label, v]);
  }
  return out;
}
export function xpFactor(c) { return marksOf(c).reduce((f, id) => f * (MARKS[id]?.xp || 1), 1); }
export function priceFactor(c) { return marksOf(c).reduce((f, id) => f * (MARKS[id]?.price || 1), 1); }
export function markAffinity(c) { return marksOf(c).reduce((s, id) => s + (MARKS[id]?.affinity || 0), 0); }

// A new character: an age and a background trait, from their own stream (the older streams that
// draw attributes are untouched, so worlds stay as they were).
export function initMortal(state, c, stream) {
  const r = () => rand(state, `mortal:${stream}`);
  const L = lifespan(c.ancestry);
  const years = L.adult + Math.floor(r() * (L.old - L.adult) * 0.3) + Math.round((c.level - 1) * (L.old - L.adult) / 25);
  c.born = state.day - years * 365 - Math.floor(r() * 365);
  c.marks = [BIRTH_MARKS[Math.floor(r() * BIRTH_MARKS.length)]];
}

// Saves from before GEN-01: every character and candidate gets an age and a trait, deterministically.
export function migrateMortal(state) {
  const fix = (c) => {
    if (c.born != null && c.marks) return;
    const h = hashString(`${state.seed}:${c.name}:${c.id}`);
    const L = lifespan(c.ancestry);
    const years = L.adult + (h % Math.max(1, Math.floor((L.old - L.adult) * 0.4))) + (c.level - 1);
    if (c.born == null) c.born = state.day - years * 365 - (h % 365);
    if (!c.marks) c.marks = [BIRTH_MARKS[(h >>> 8) % BIRTH_MARKS.length]];
  };
  for (const c of state.characters || []) fix(c);
  for (const civ of state.civs) for (const c of civ.hall || []) fix(c);
  for (const k of state.companies || []) { if (k.funds == null) k.funds = 0; k.mentors ||= []; }
  for (const f of state.finds || []) if (f.owner === undefined) f.owner = f.company ?? null;
  for (const i of state.items || []) if (i.owner === undefined) i.owner = null; // relics found before GEN-01 stay the crown's
}

// ------------------------------------------------------------------ the roster
export const isActive = (c) => c.health !== 'dead' && c.status !== 'retired';
export function rosterOf(state, civId) { return state.characters.filter(c => c.civ === civId && isActive(c)); }
export function mentorsOf(state, k) { return (k.mentors || []).map(id => state.characters.find(c => c.id === id)).filter(c => c && c.health !== 'dead'); }

export function whyNotRetire(state, civ, c) {
  if (!c || c.civ !== civ.id || c.health === 'dead') return 'Not in your service';
  if (c.status === 'retired') return 'Already retired';
  if (c.status !== 'home') return `${c.name} is away`;
  const k = companyOf(state, c);
  if (k?.assignment && k.assignment.kind !== 'rest') return `${k.name} is on assignment`;
  const L = lifespan(c.ancestry);
  if (c.level < MORTAL.retireLevel && ageOf(state, c) < L.old) return `Only a veteran (level ${MORTAL.retireLevel}) or the old may retire`;
  if (k && mentorsOf(state, k).length >= MORTAL.maxMentors) return `${k.name} already has ${MORTAL.maxMentors} mentors`;
  return null;
}
export function retire(state, civ, c) {
  const k = companyOf(state, c);
  if (k) {
    leaveCompany(state, k, c, `retired to teach, aged ${ageOf(state, c)}`);
    (k.mentors ||= []).push(c.id);
    c.mentorOf = k.id;
  }
  c.status = 'retired';
  log(state, civ.id, `${c.name} retires from the road${k ? ` and teaches the younger members of ${k.name}` : ''}.`);
}

// The record of someone who died, in their company's history, and the inbox.
export function recordDeath(state, c, cause) {
  c.died = { day: state.day, cause, age: ageOf(state, c) };
  const k = companyOf(state, c) || (c.mentorOf != null ? state.companies.find(x => x.id === c.mentorOf) : null);
  if (k) {
    if (k.members.includes(c.id)) leaveCompany(state, k, c, `died of ${cause}, aged ${c.died.age}`);
    else k.history.push({ day: state.day, text: `${c.name}, once of the company, died of ${cause}, aged ${c.died.age}.` });
    k.mentors = (k.mentors || []).filter(id => id !== c.id);
    (k.roll ||= []).push({ id: c.id, name: c.name, day: state.day, cause });
    checkFallen(state, k);
  }
}
// A company with no one left becomes a record, never an unexplained deletion.
export function checkFallen(state, k) {
  if (k.fallen || activeMembers(state, k).length || mentorsOf(state, k).length) return;
  k.fallen = state.day;
  k.history.push({ day: state.day, text: 'No one is left. The company passes into memory.' });
  log(state, k.civ, `${k.name} is no more: its last member is gone.`, true);
}

// ------------------------------------------------------------------ yearly: age, decline, death
export function yearlyMortal(state, civ) {
  for (const c of state.characters.filter(x => x.civ === civ.id && x.health !== 'dead')) {
    const L = lifespan(c.ancestry), a = ageOf(state, c);
    if (a == null || a < L.old) continue;
    // the body declines; judgement and skill remain
    const chance = MORTAL.declineChance * (hasMark(c, 'hardy') ? 0.5 : 1);
    for (const at of ['str', 'dex', 'sta']) if (c.attrs[at] > MORTAL.attrFloor && rand(state, `age:${civ.id}`) < chance) c.attrs[at] -= 1;
    // the old die in their beds (or their tents): never in a ruin or a foreign cell
    if (!['home', 'retired', 'guard', 'command', 'training'].includes(c.status)) continue;
    const x = (a - L.old) / (L.max - L.old);
    const p = a >= L.max ? 1 : 0.02 + 0.45 * x * x;
    if (rand(state, `age:${civ.id}`) >= p) continue;
    c.health = 'dead'; c.status = 'dead';
    civ.stats.oldAge = (civ.stats.oldAge || 0) + 1; civ.stats.deaths += 1; // a person of the realm: the population books count them
    recordDeath(state, c, 'old age');
    const k = state.companies.find(x2 => x2.id === (c.company ?? c.mentorOf));
    log(state, civ.id, `${c.name} died of old age, at ${a}.${c.deeds.length ? ` They are remembered: ${c.deeds[c.deeds.length - 1].toLowerCase()}.` : ''}`, c.level >= 8);
    notify(state, civ.id, { kind: 'passing', char: c.id, company: k?.id ?? null });
  }
}

// ------------------------------------------------------------------ monthly: mentors, purses, sales
export function monthlyMortal(state, civ) {
  for (const k of state.companies.filter(x => x.civ === civ.id && !x.fallen)) {
    // mentors teach those at home
    for (const m of mentorsOf(state, k)) {
      for (const c of activeMembers(state, k)) {
        if (c.status !== 'home' || c.level >= m.level - 1) continue;
        grantXp(c, Math.round(MORTAL.mentorXp * m.level * xpFactor(c)));
      }
    }
    checkFallen(state, k);
  }
  // a company sells what the crown has not taken within the year
  for (const f of (state.finds || []).filter(x => x.holder === civ.id && x.owner != null && state.day - x.day >= MORTAL.autoSell)) sellFind(state, civ, f);
}

// Wages: a company pays its own members from its purse first; the crown pays the rest.
export function payWages(state, civ, roster) {
  let crown = 0;
  for (const c of roster) {
    const k = c.company != null ? state.companies.find(x => x.id === c.company) : c.mentorOf != null ? state.companies.find(x => x.id === c.mentorOf) : null;
    if (k && k.funds >= 1) k.funds -= 1; else crown += 1;
  }
  return crown;
}

// ------------------------------------------------------------------ treasure and relics
export function findOwner(state, f) { return f.owner != null ? state.companies.find(k => k.id === f.owner) || null : null; }
export function sellFind(state, civ, f) {
  const k = findOwner(state, f);
  const i = state.finds.indexOf(f);
  if (i >= 0) state.finds.splice(i, 1);
  if (!k || k.fallen) { post(civ, 'gold', f.value, 'treasure sold'); log(state, civ.id, `Merchants paid ${f.value} gold for the ${f.name}.`); return; }
  const crown = Math.round(f.value * MORTAL.crownShare), purse = f.value - crown;
  post(civ, 'gold', crown, 'treasure sold');
  k.funds = (k.funds || 0) + purse; // the merchants' coin, split between crown and company
  k.history.push({ day: state.day, text: `Sold the ${f.name}: ${purse} gold to the purse, ${crown} to the crown.` });
  log(state, civ.id, `${k.name} sold the ${f.name} for ${f.value} gold; the crown's due is ${crown}.`);
}

export const relicOwner = (state, item) => (item?.owner != null ? state.companies.find(k => k.id === item.owner) || null : null);
export function relicPrice(item) { return item?.price || MORTAL.relicPrice; }
export function whyNotBuyRelic(state, civ, item) {
  if (!item || item.holder !== civ.id) return 'Not in your realm';
  const k = relicOwner(state, item);
  if (!k) return 'Already the crown\'s';
  if (civ.stock.gold < relicPrice(item)) return `Costs ${relicPrice(item)} gold; the treasury holds ${Math.floor(civ.stock.gold)}`;
  return null;
}
export function buyRelic(state, civ, item) {
  const k = relicOwner(state, item), price = relicPrice(item);
  post(civ, 'gold', -price, 'relic bought');
  k.funds = (k.funds || 0) + price;
  item.owner = null;
  k.history.push({ day: state.day, text: `Sold the ${item.name} to the crown for ${price} gold.` });
  log(state, civ.id, `The crown buys the ${item.name} from ${k.name} for ${price} gold.`);
}
// Study of a relic still in a company's hands goes on under licence, at a quarter more.
export function licenceFactor(state, civ, d) {
  const item = state.items.find(i => i.evidence === d.evidence);
  return item && item.holder === civ.id && relicOwner(state, item) ? 1 + MORTAL.licence : 1;
}

// ------------------------------------------------------------------ the hall
export function hireCostOf(c) { return Math.round((30 + 15 * (c.level - 1)) * priceFactor(c)); }
// Candidates wait two years; each December new ones arrive to fill the hall.
export function keepHall(state, civ, make) {
  civ.hall = (civ.hall || []).filter(c => c.until == null || c.until > state.day);
  for (const c of civ.hall) if (c.until == null) c.until = state.day + MORTAL.hallStay;
  while (civ.hall.length < MORTAL.hallSize) {
    const c = make();
    c.until = state.day + MORTAL.hallStay;
    civ.hall.push(c);
  }
}

export function aiMortal(state, civ, act) {
  // the old retire to teach while there is room; the rest serve on
  for (const c of state.characters.filter(x => x.civ === civ.id && x.status === 'home' && x.health !== 'dead')) {
    const L = lifespan(c.ancestry);
    if (ageOf(state, c) >= L.old && !whyNotRetire(state, civ, c)) act(state, civ, { type: 'retire', char: c.id }, `${c.name} retires to teach.`);
  }
  // relics are bought when the treasury can bear it
  for (const it of state.items.filter(i => i.holder === civ.id && relicOwner(state, i))) {
    if (civ.stock.gold - relicPrice(it) > 250) act(state, civ, { type: 'buyRelic', item: it.id }, `Buy the ${it.name}.`);
  }
}

export { dateOf };
