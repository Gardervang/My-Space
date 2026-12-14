// ASP-8: religion and cultural identity. Faiths and cultures are carried by people, not by
// realms: every town holds a mix of both (shares that sum to 1), and they spread through the same
// networks people do:
//   conversion    the realm's established faith gains on the others in its towns, faster with a
//                 temple, a holy order and a zealous policy (and not at all under a secular one)
//   neighbours    beliefs and customs cross borders and roads from the towns next door
//   migrants      travellers carry their town's faith and culture with them (migration.js)
//   assimilation  a town's culture drifts toward its realm's, faster with libraries and academies.
//                 Culture is not species: a human town in a dwarven realm becomes dwarvish in
//                 custom while its people stay human.
// Minorities of another faith are unsettled (less so under tolerance; much more under zeal);
// cultures the court has not accepted are unsettled too. Each faith has a founder court (its
// head), tenets that serve the realms that hold it, and a holy site: pilgrims bring gold to whoever
// holds it, and a holy city held by unbelievers is a grievance. A realm may break with a faith
// whose head it no longer trusts (a reformation: a new faith, born of the old), and in unsettled
// towns prophets arise and found new faiths. Cultures gain traits from the history of the realms
// that carry them: sea trade, wars, wonders, learning.
// Bonuses of the established faith's tenets and the culture's traits are kept on the civ (civ.rb).
import { TECHS } from './data.js';
import { log, dateOf, post } from './sim.js';
import { rand } from './rng.js';

export const FAITH = {
  convert: 0.006,        // share of a town's other faiths that turn to the established faith a month
  temple: 2,             // ×, where a temple stands
  holyOrder: 1.5,        // ×, with an organised holy order
  neighbour: 0.002,      // pressure from each faith in the towns next door (× its share there)
  assimilate: 0.004,     // share of a town's other cultures that take on the realm's a month
  learned: 1.5,          // ×, with a library or academy
  kin: 1.5,              // ×, where the town's people are of the realm's own people
  pilgrims: 6,           // gold a month to the holder of a holy site, per 100,000 of its followers
  holyGrievance: -20,    // opinion of a court that holds our holy site, while not of our faith
  sameFaith: 10, otherFaith: { tolerant: 0, established: -3, zealous: -12, secular: 0 },
  adopt: { authority: 100, legit: 10, share: 0.4 },
  accept: { authority: 50, slots: 2 },
  reform: { authority: 80, years: 30, share: 0.5, opinion: -10 },
  prophet: { chance: 0.04, happiness: 45, share: 0.3 },  // a year, in a realm whose towns are unhappy
  traitEvery: 20,        // years between a culture's new traits
};
export const POLICIES = {
  secular:     { label: 'Secular', conv: 0, minority: 0, majority: 0, bonus: { research: 0.5, legit: -5 }, desc: 'The court favours no faith: none is pressed on the towns, and minorities are at ease. Scholars study the divine as they study anything else (+0.5 research), but the priests withhold their blessing (−5 legitimacy).' },
  tolerant:    { label: 'Tolerant', conv: 0.5, minority: -3, majority: 0, bonus: {}, desc: 'The established faith is the court\'s own, but others worship freely: slow conversion, little friction.' },
  established: { label: 'Established church', conv: 1, minority: -6, majority: 1, bonus: { legit: 3 }, desc: 'One church, endowed and preached in every town: steady conversion; minorities grumble.' },
  zealous:     { label: 'Zealous', conv: 2.2, minority: -14, majority: 3, bonus: { legit: 5, unity: 0.5 }, desc: 'The faith is pressed on every town: fast conversion and fervent believers, but minorities seethe.' },
};
export const FAITH_KINDS = {
  pantheon:  { label: 'Pantheon', name: (pl) => `The Pantheon of ${pl}`, tenets: ['charity', 'pilgrimage'] },
  ancestors: { label: 'Ancestor cult', name: (pl) => `The Ancestors of ${pl}`, tenets: ['ancestors', 'craft'] },
  grove:     { label: 'Grove faith', name: (pl) => `The Old Grove of ${pl}`, tenets: ['stewardship', 'pilgrimage'] },
  war_gods:  { label: 'War gods', name: (pl) => `The Blood Gods of ${pl}`, tenets: ['martial', 'ancestors'] },
  deep:      { label: 'Deep mother', name: (pl) => `The Deep Mother of ${pl}`, tenets: ['stewardship', 'mysteries'] },
  sky:       { label: 'Sky father', name: (pl) => `The Sky Father of ${pl}`, tenets: ['scripture', 'charity'] },
  death:     { label: 'Death cult', name: (pl) => `The Pale Choir of ${pl}`, tenets: ['mysteries', 'martial'] },
  revealed:  { label: 'Revealed faith', name: (pl) => `The Revelation of ${pl}`, tenets: ['scripture', 'charity'] },
  reformed:  { label: 'Reformed church', name: (pl, parent) => `The Reformed ${parent.replace(/^The /, '')}`, tenets: [] },
};
export const TENETS = {
  charity:     { label: 'Charity', bonus: { happiness: 2 }, text: 'Alms and hospitals: +2 happiness.' },
  pilgrimage:  { label: 'Pilgrimage', bonus: { tax: 2 }, text: 'Pilgrims on the roads: +2% taxes, and holy sites draw more of them.' },
  ancestors:   { label: 'Veneration of ancestors', bonus: { legit: 5 }, text: 'The dead kings watch: +5 legitimacy.' },
  craft:       { label: 'Sacred craft', bonus: { b_smithy: 10, b_workshop: 10 }, text: 'Work as worship: smithies and workshops +10%.' },
  stewardship: { label: 'Stewardship', bonus: { growth: 2 }, text: 'The land is holy: +2% growth.' },
  martial:     { label: 'Holy war', bonus: { combat: 4 }, text: 'The gods love the brave: +4% combat.' },
  mysteries:   { label: 'Mysteries', bonus: { unity: 0.5 }, text: 'Secret rites bind the faithful: +0.5 Unity a month.' },
  scripture:   { label: 'Scripture', bonus: { research: 0.5 }, text: 'A written canon and its scholars: +0.5 research.' },
  asceticism:  { label: 'Asceticism', bonus: { upkeep: -5 }, text: 'Little asked, much endured: military upkeep −5%.' },
  commerce:    { label: 'Blessed commerce', bonus: { tax: 3 }, text: 'Honest trade is a virtue: +3% taxes.' },
};
export const TRAITS = {
  seafaring:  { label: 'Seafaring', bonus: { portGold: 1 }, text: 'A people of harbours: each port +1 gold.', when: (state, civ) => state.provinces.filter(p => p.owner === civ.id && p.settlement && (p.seas || []).length).length >= 2 },
  martial:    { label: 'Martial', bonus: { combat: 3 }, text: 'Songs of old wars: +3% combat.', when: (state, civ) => state.wars.filter(w => w.ended != null && w.loser != null && w.loser !== civ.id && (w.att.includes(civ.id) || w.def.includes(civ.id))).length >= 2 },
  monumental: { label: 'Monumental', bonus: { b_temple: 10 }, text: 'Builders of great things: temples +10%.', when: (state, civ) => (civ.works || []).length >= 1 || state.provinces.filter(p => p.owner === civ.id && p.settlement?.buildings.some(b => b.type === 'temple')).length >= 3 },
  learned:    { label: 'Learned', bonus: { research: 0.5 }, text: 'Books in every house: +0.5 research.', when: (state, civ) => state.provinces.filter(p => p.owner === civ.id && p.settlement?.buildings.some(b => b.type === 'library' || b.type === 'academy')).length >= 2 },
  mercantile: { label: 'Mercantile', bonus: { tax: 3 }, text: 'Born to bargain: +3% taxes.', when: (state, civ) => state.treaties.filter(t => t.kind === 'trade' && (t.a === civ.id || t.b === civ.id)).length >= 2 },
  pastoral:   { label: 'Pastoral', bonus: { growth: 2 }, text: 'Field and flock: +2% growth.', when: (state, civ) => state.provinces.filter(p => p.owner === civ.id && p.settlement?.buildings.some(b => b.type === 'farm')).length >= 3 },
  pious:      { label: 'Pious', bonus: { legit: 4 }, text: 'Faith in daily life: +4 legitimacy.', when: (state, civ) => ['established', 'zealous'].includes(civ.faithPolicy) },
  arcane:     { label: 'Arcane', bonus: { unity: 0.5 }, text: 'Magic is part of the common life: +0.5 Unity.', when: (state, civ) => Object.keys(civ.known).some(t => TECHS[t]?.branch === 'arcane') },
};
const KIND_BY_ANCESTRY = { human: 'pantheon', dwarf: 'ancestors', elf: 'grove', orc: 'war_gods', halfling: 'pantheon', lizardfolk: 'deep', gnome: 'ancestors', goblin: 'deep', centaur: 'sky', minotaur: 'war_gods', drakari: 'ancestors', lynari: 'sky', murrik: 'deep', naga: 'deep', vashkar: 'war_gods', corvani: 'sky', thurgar: 'war_gods', skethari: 'deep' };
const PALETTE = [[196, 164, 92], [118, 156, 196], [170, 104, 150], [104, 160, 118], [200, 120, 84], [140, 130, 196], [190, 190, 120], [96, 170, 170], [210, 150, 170], [150, 110, 80], [120, 120, 120], [180, 80, 80]];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const r4 = (x) => Math.round(x * 10000) / 10000;
const placeOf = (state, civ) => state.provinces[civ.capital]?.name || civ.short;
export const faithOf = (state, id) => state.faiths?.[id] || null;
export const cultureOf = (state, id) => state.cultures?.[id] || null;
const settledOf = (state, civ) => state.provinces.filter(p => p.owner === civ.id && p.settlement && p.pop);
const hasBuilding = (p, ...ts) => p.settlement?.buildings.some(b => ts.includes(b.type));

// ------------------------------------------------------------------ founding
function newFaith(state, kind, founder, holy, parent = null, extra = {}) {
  state.faiths ||= {}; state.nextFaith = (state.nextFaith || 0) + 1;
  const id = `f${state.nextFaith}`;
  const K = FAITH_KINDS[kind];
  const pl = state.provinces[holy]?.name || founder?.short || 'the World';
  const tenets = extra.tenets || [...K.tenets];
  state.faiths[id] = { id, kind, name: K.name(pl, parent ? state.faiths[parent].name : ''), founder: founder ? founder.id : null, founded: state.day, holy, parent, tenets, color: PALETTE[(state.nextFaith - 1) % PALETTE.length], ...extra };
  return id;
}
function newCulture(state, civ, ancestry) {
  state.cultures ||= {}; state.nextCulture = (state.nextCulture || 0) + 1;
  const id = `c${state.nextCulture}`;
  const base = civ.short.replace(/\s+/g, ' ');
  state.cultures[id] = { id, name: `${base}${/[aeiou]$/i.test(base) ? 'n' : /n$/i.test(base) ? 'ish' : 'ian'}`, ancestry, founder: civ.id, founded: state.day, traits: [], color: PALETTE[(state.nextCulture + 5) % PALETTE.length], lastTrait: state.day };
  return id;
}
// every realm founds its own faith and culture; settled towns hold them whole
export function ensureFaith(state) {
  for (const civ of state.civs) {
    if (!civ.faith || !state.faiths?.[civ.faith]) civ.faith = newFaith(state, civ.path === 'deathly' ? 'death' : KIND_BY_ANCESTRY[civ.ancestry] || 'pantheon', civ, civ.capital);
    if (!civ.culture || !state.cultures?.[civ.culture]) civ.culture = newCulture(state, civ, civ.ancestry);
    civ.faithPolicy ||= 'established';
    civ.accepted ||= [];
  }
  for (const p of state.provinces) {
    if (!p.pop || !p.settlement || p.owner == null) continue;
    const civ = state.civs[p.owner];
    if (!p.faith) p.faith = { [civ.faith]: 1 };
    if (!p.culture) p.culture = { [civ.culture]: 1 };
  }
}

// ------------------------------------------------------------------ shares
function shift(mix, to, amt) {
  // move `amt` of every other share toward `to`
  if (amt <= 0) return;
  let moved = 0;
  for (const k of Object.keys(mix)) if (k !== to) { const d = mix[k] * amt; mix[k] -= d; moved += d; }
  mix[to] = (mix[to] || 0) + moved;
}
function add(mix, k, amt) {
  if (amt <= 0) return;
  for (const x of Object.keys(mix)) mix[x] *= 1 - amt;
  mix[k] = (mix[k] || 0) + amt;
}
function tidy(mix) {
  let t = 0;
  for (const k of Object.keys(mix)) { if (mix[k] < 0.001) delete mix[k]; else t += mix[k]; }
  if (t <= 0) return;
  for (const k of Object.keys(mix)) mix[k] = r4(mix[k] / t);
}
export const majority = (mix) => (mix ? Object.entries(mix).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] : null);
// migration.js: what a traveller carries, and what it brings
export const carried = (p) => ({ faith: majority(p.faith), culture: majority(p.culture) });
export function arrive(q, j) {
  if (!q.pop || !q.pop.civilians) return;
  const w = clamp(j.people / Math.max(1, q.pop.civilians), 0, 0.5);
  if (j.faith && q.faith) { add(q.faith, j.faith, w); tidy(q.faith); }
  if (j.culture && q.culture) { add(q.culture, j.culture, w); tidy(q.culture); }
}

// ------------------------------------------------------------------ monthly
export function monthlyFaith(state) {
  ensureFaith(state);
  const P = state.provinces;
  // pressure from the neighbours, read before anything moves
  const press = new Map();
  for (const p of P) {
    if (!p.faith) continue;
    const f = {}, c = {};
    for (const n of p.neighbors) {
      const q = P[n];
      if (!q.faith) continue;
      const t = hasBuilding(q, 'temple') ? 1.5 : 1;
      for (const [k, v] of Object.entries(q.faith)) f[k] = (f[k] || 0) + v * FAITH.neighbour * t;
      for (const [k, v] of Object.entries(q.culture || {})) c[k] = (c[k] || 0) + v * FAITH.neighbour * 0.5;
    }
    press.set(p.id, { f, c });
  }
  for (const p of P) {
    if (!p.faith || p.owner == null) continue;
    const civ = state.civs[p.owner];
    const pol = POLICIES[civ.faithPolicy] || POLICIES.established;
    let conv = FAITH.convert * pol.conv * (hasBuilding(p, 'temple') ? FAITH.temple : 1) * (civ.institutions?.holy_order && !civ.institutions.holy_order.autonomy ? FAITH.holyOrder : 1);
    if (p.occupier != null) conv = 0;
    shift(p.faith, civ.faith, conv);
    const pr = press.get(p.id);
    for (const [k, v] of Object.entries(pr.f)) if ((p.faith[k] || 0) < 0.98) add(p.faith, k, v * (1 - (p.faith[k] || 0)));
    tidy(p.faith);
    const anc = p.pop.ancestry === state.cultures[civ.culture]?.ancestry;
    const as = FAITH.assimilate * (hasBuilding(p, 'library', 'academy') ? FAITH.learned : 1) * (anc ? FAITH.kin : 1) * (p.occupier != null ? 0 : 1);
    shift(p.culture, civ.culture, as);
    for (const [k, v] of Object.entries(pr.c)) if ((p.culture[k] || 0) < 0.98) add(p.culture, k, v * (1 - (p.culture[k] || 0)));
    tidy(p.culture);
  }
  // pilgrims bring gold to the holders of holy sites
  const followers = {};
  for (const p of P) if (p.faith && p.pop) for (const [k, v] of Object.entries(p.faith)) followers[k] = (followers[k] || 0) + v * p.pop.civilians;
  state.followers = followers;
  for (const F of Object.values(state.faiths || {})) {
    const h = P[F.holy];
    if (!h || h.owner == null || !followers[F.id]) continue;
    const g = Math.round(followers[F.id] / 100000 * FAITH.pilgrims * (F.tenets.includes('pilgrimage') ? 1.5 : 1) * 100) / 100;
    if (g > 0) { const holder = state.civs[h.owner]; post(holder, 'gold', g, 'pilgrims'); holder.pilgrimGold = g; }
  }
  refreshFaithBonuses(state);
  const m = dateOf(state.day).month;
  if (m === 7) for (const civ of state.civs) { if (!civ.fallen) { prophets(state, civ); cultureTraits(state, civ); } }
}
export function refreshFaithBonuses(state) {
  for (const civ of state.civs) {
    const b = {};
    const put = (o) => { for (const k in o || {}) b[k] = Math.round(((b[k] || 0) + o[k]) * 100) / 100; };
    const F = state.faiths?.[civ.faith];
    if (F && civ.faithPolicy !== 'secular') for (const t of F.tenets) put(TENETS[t]?.bonus);
    put(POLICIES[civ.faithPolicy]?.bonus);
    const C = state.cultures?.[civ.culture];
    for (const t of C?.traits || []) put(TRAITS[t]?.bonus);
    civ.rb = b;
  }
}

// ------------------------------------------------------------------ happiness of a town (sim.js moodParts)
export function faithMood(state, civ, p) {
  if (!p.faith) return 0;
  const pol = POLICIES[civ.faithPolicy] || POLICIES.established;
  const own = p.faith[civ.faith] || 0;
  return Math.round((pol.minority * (1 - own) + pol.majority * own) * 10) / 10;
}
export function cultureMood(state, civ, p) {
  if (!p.culture) return 0;
  let u = 0;
  for (const [k, v] of Object.entries(p.culture)) if (k !== civ.culture && !(civ.accepted || []).includes(k)) u += v;
  return Math.round(-8 * u * 10) / 10;
}

// ------------------------------------------------------------------ opinion between courts (diplo.js)
export function faithOpinion(state, civ, other) {
  const f = [];
  if (!civ.faith || !other.faith) return f;
  const F = state.faiths?.[civ.faith];
  if (civ.faith === other.faith && civ.faithPolicy !== 'secular') f.push([`Shares our faith (${F?.name || ''})`, FAITH.sameFaith]);
  else if (civ.faith !== other.faith) {
    const v = FAITH.otherFaith[civ.faithPolicy] ?? 0;
    const kin = F && state.faiths[other.faith] && (state.faiths[other.faith].parent === civ.faith || F.parent === other.faith);
    if (kin) f.push(['A heresy of our faith', Math.min(v, 0) - 6]);
    else if (v) f.push(['Unbelievers', v]);
  }
  if (F && state.provinces[F.holy]?.owner === other.id && other.faith !== civ.faith) f.push([`Holds our holy site, ${state.provinces[F.holy].name}`, FAITH.holyGrievance]);
  return f;
}

// ------------------------------------------------------------------ the court's choices
export function realmFaiths(state, civ) {
  const t = {}, c = {};
  let pop = 0;
  for (const p of settledOf(state, civ)) {
    pop += p.pop.civilians;
    for (const [k, v] of Object.entries(p.faith || {})) t[k] = (t[k] || 0) + v * p.pop.civilians;
    for (const [k, v] of Object.entries(p.culture || {})) c[k] = (c[k] || 0) + v * p.pop.civilians;
  }
  const norm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pop ? v / pop : 0]).sort((a, b) => b[1] - a[1]));
  return { faith: norm(t), culture: norm(c), pop };
}
export function whyNotAdopt(state, civ, id) {
  if (!state.faiths?.[id]) return 'No such faith';
  if (civ.faith === id) return 'It is already the established faith';
  const share = realmFaiths(state, civ).faith[id] || 0;
  if (share < FAITH.adopt.share) return `Only ${Math.round(share * 100)}% of your people hold it (needs ${FAITH.adopt.share * 100}%)`;
  if (civ.authority < FAITH.adopt.authority) return `Needs ${FAITH.adopt.authority} Authority`;
  return null;
}
export function adoptFaith(state, civ, id) {
  post(civ, 'authority', -FAITH.adopt.authority, 'faith');
  civ.legitimacy = Math.max(0, civ.legitimacy - FAITH.adopt.legit);
  const was = state.faiths[civ.faith]?.name;
  civ.faith = id;
  log(state, civ.id, `${civ.short} establishes ${state.faiths[id].name} in place of ${was}.`, true);
  refreshFaithBonuses(state);
}
export function whyNotPolicy(state, civ, k) {
  if (!POLICIES[k]) return 'No such policy';
  if (civ.faithPolicy === k) return 'Already the policy';
  if (civ.faithChanged != null && state.day - civ.faithChanged < 365 * 5) return 'Religious policy changes at most once in five years';
  return null;
}
export function setPolicy(state, civ, k) {
  civ.faithPolicy = k; civ.faithChanged = state.day;
  log(state, civ.id, `${civ.short} adopts a ${POLICIES[k].label.toLowerCase()} policy in matters of faith.`);
  refreshFaithBonuses(state);
}
export function whyNotAccept(state, civ, id) {
  if (!state.cultures?.[id]) return 'No such culture';
  if (id === civ.culture || (civ.accepted || []).includes(id)) return 'Already accepted';
  if ((civ.accepted || []).length >= FAITH.accept.slots) return `At most ${FAITH.accept.slots} accepted cultures`;
  if ((realmFaiths(state, civ).culture[id] || 0) < 0.05) return 'Too few of them live in your realm';
  if (civ.authority < FAITH.accept.authority) return `Needs ${FAITH.accept.authority} Authority`;
  return null;
}
export function acceptCulture(state, civ, id) {
  post(civ, 'authority', -FAITH.accept.authority, 'faith');
  (civ.accepted ||= []).push(id);
  log(state, civ.id, `${civ.short} accepts the ${state.cultures[id].name} as its own people: their towns are at ease.`, true);
}
export function releaseCulture(state, civ, id) { civ.accepted = (civ.accepted || []).filter(x => x !== id); }

// A reformation: a realm breaks with a faith whose head is another court
export function whyNotReform(state, civ) {
  const F = state.faiths?.[civ.faith];
  if (!F) return 'No faith to reform';
  if (F.founder === civ.id) return 'You are the head of your faith already';
  if ((state.day - F.founded) / 365 < FAITH.reform.years) return `The faith is young (${Math.floor((state.day - F.founded) / 365)} of ${FAITH.reform.years} years)`;
  if (civ.authority < FAITH.reform.authority) return `Needs ${FAITH.reform.authority} Authority`;
  return null;
}
export function reform(state, civ) {
  const F = state.faiths[civ.faith];
  post(civ, 'authority', -FAITH.reform.authority, 'faith');
  const keep = F.tenets[0], pick = Object.keys(TENETS).filter(t => !F.tenets.includes(t));
  const extra = pick[Math.floor(rand(state, `reform:${civ.id}`) * pick.length)];
  const id = newFaith(state, 'reformed', civ, civ.capital, F.id, { tenets: [keep, extra] });
  for (const p of settledOf(state, civ)) { const v = (p.faith[F.id] || 0) * FAITH.reform.share; p.faith[F.id] -= v; p.faith[id] = (p.faith[id] || 0) + v; tidy(p.faith); }
  civ.faith = id;
  for (const o of state.civs) if (o.faith === F.id) log(state, o.id, `${civ.short} breaks with ${F.name}: ${state.faiths[id].name} is founded, with ${TENETS[keep].label.toLowerCase()} and ${TENETS[extra].label.toLowerCase()}.`, true);
  log(state, civ.id, `The Reformation: ${state.faiths[id].name} is founded in ${civ.short}, and half its faithful follow.`, true);
  refreshFaithBonuses(state);
  return id;
}
// prophets: in a realm whose towns are unhappy, a voice is raised and a new faith is born
function prophets(state, civ) {
  const towns = settledOf(state, civ);
  if (!towns.length) return;
  const sad = towns.filter(p => (p.happiness ?? 50) < FAITH.prophet.happiness).sort((a, b) => (a.happiness ?? 50) - (b.happiness ?? 50) || a.id - b.id);
  if (!sad.length || rand(state, `prophet:${civ.id}`) >= FAITH.prophet.chance) return;
  const p = sad[0];
  const id = newFaith(state, 'revealed', null, p.id, null, { prophet: true, tenets: [['charity', 'scripture', 'asceticism', 'commerce'][Math.floor(rand(state, `prophet:${civ.id}`) * 4)], 'charity'].filter((x, i, a) => a.indexOf(x) === i) });
  add(p.faith, id, FAITH.prophet.share); tidy(p.faith);
  log(state, civ.id, `A prophet preaches in ${p.name}: ${state.faiths[id].name} is born among the unhappy, and ${Math.round(FAITH.prophet.share * 100)}% of the town follows.`, true);
}
// cultures gain a trait from the history of the realm that carries them
function cultureTraits(state, civ) {
  const C = state.cultures?.[civ.culture];
  if (!C || C.founder !== civ.id || (C.traits || []).length >= 4) return;
  if ((state.day - (C.lastTrait ?? C.founded)) / 365 < FAITH.traitEvery) return;
  const ok = Object.keys(TRAITS).filter(t => !C.traits.includes(t) && TRAITS[t].when(state, civ));
  if (!ok.length) return;
  const k = ok[Math.floor(rand(state, `trait:${civ.id}`) * ok.length)];
  C.traits.push(k); C.lastTrait = state.day;
  log(state, civ.id, `The ${C.name} way of life takes on a new mark: ${TRAITS[k].label.toLowerCase()} (${TRAITS[k].text})`, true);
  refreshFaithBonuses(state);
}

// ------------------------------------------------------------------ AI
export function aiFaith(state, civ, act, hooks) {
  if (!civ.ai || (dateOf(state.day).month + civ.id) % 12 !== 4) return;
  const R = realmFaiths(state, civ);
  // establish the faith most of the realm holds, if it is not the court's
  const top = Object.keys(R.faith)[0];
  if (top && top !== civ.faith && R.faith[top] >= 0.55 && !whyNotAdopt(state, civ, top)) { act(state, civ, { type: 'faith', action: 'adopt', faith: top }, `Establish ${state.faiths[top].name}: most of the realm holds it.`); return; }
  // accept a large culture that is not ours
  for (const [k, v] of Object.entries(R.culture)) if (k !== civ.culture && v >= 0.2 && !whyNotAccept(state, civ, k)) { act(state, civ, { type: 'faith', action: 'accept', culture: k }, `Accept the ${state.cultures[k].name}: a fifth of the realm.`); return; }
  // break with the faith of a hostile head
  const F = state.faiths[civ.faith];
  if (F && F.founder != null && F.founder !== civ.id && !whyNotReform(state, civ)) {
    const head = state.civs[F.founder];
    if (head && (hooks?.opinion ? hooks.opinion(state, civ, head) : 0) < -20 && act(state, civ, { type: 'faith', action: 'reform' }, `Break with ${F.name}, whose head ${head.short} is our enemy.`)) return;
  }
  // policy: zealous paths press their faith; merchants and scholars tolerate; minorities temper zeal
  const own = R.faith[civ.faith] || 0;
  const want = civ.path === 'industrial' && own < 0.9 ? 'tolerant' : own < 0.7 ? 'tolerant' : ['martial', 'deathly'].includes(civ.path) || civ.authorityType === 'theocracy' ? 'zealous' : 'established';
  if (want !== civ.faithPolicy && !whyNotPolicy(state, civ, want)) act(state, civ, { type: 'faith', action: 'policy', policy: want }, `A ${POLICIES[want].label.toLowerCase()} policy in matters of faith.`);
}
