// ASP-4 · Minor peoples: free cities, mountain holds, druid circles, nomad hordes, wizards' towers,
// pirate havens and mercenary companies (data.js MINOR_KINDS). They are not realms: each lives in a
// province nobody owns, which no court may claim while they live there.
//
// Courts compete for their favour. Influence (0–100 per court) is won by envoys and gifts (court),
// by meeting their requests (a quest: goods they ask for, first come first served), and slowly by
// living beside them; it fades a little every month. The court with 50+ that leads the next by 10 is
// their patron: it has their bonus and the goods they send each month, and a mercenary company's
// patron (or any friend with 30+) may hire trained soldiers from it once a year.
// A patron with 80 influence whose land borders them may integrate them: their province and people
// join the realm as a settlement. Or a court may subdue them by force: an army beside or among them
// that outnumbers their fighters takes the province at a cost in lives, and every court that was
// their friend remembers it. Raiders (nomads, pirates) strike the towns of courts they do not favour.
// State: state.minors [{ id, kind, name, prov, pop, guard, inf {civ: n}, patron, quest, nextQuest }],
// p.minor (id), civ.subdued [{ day, name, friends: [civ ids] }], civ.hired { [minorId]: day }.

import { MINOR_KINDS, MINOR } from './data.js';
import { post, log } from './sim.js';
import { killFrom } from './war.js';
import { rand, makeLocalRng, hashString } from './rng.js';

export const minorsOf = (state) => (state.minors ||= []);
export const minorAt = (state, pid) => { const p = state.provinces[pid]; return p && p.minor != null ? minorsOf(state).find(m => m.id === p.minor) || null : null; };
export const minorById = (state, id) => minorsOf(state).find(m => m.id === id) || null;
export const knowsMinor = (civ, m) => (civ.knowledge[m.prov] || 0) >= 1;
export const infOf = (m, civId) => Math.round(m.inf[civId] || 0);
const K = (m) => MINOR_KINDS[m.kind];

// ------------------------------------------------------------------ placement (new game)
function rings(state, from, max) {
  const d = new Map([[from, 0]]), q = [from];
  for (let i = 0; i < q.length; i++) for (const n of state.provinces[q[i]].neighbors) {
    if (d.has(n) || d.get(q[i]) >= max) continue;
    d.set(n, d.get(q[i]) + 1); q.push(n);
  }
  return d;
}
export function placeMinors(state) {
  if (state.minors) return;
  state.minors = [];
  const r = makeLocalRng(hashString('minors:' + state.seed));
  const near = new Set();
  for (const c of state.civs) for (const [id, dd] of rings(state, c.capital, MINOR.minFromCapital - 1)) if (dd < MINOR.minFromCapital) near.add(id);
  const free = (p) => p.owner === null && !p.settlement && !p.ruin && !p.threat && !p.envActor && p.minor == null && !near.has(p.id) &&
    !(state.crisis && state.crisis.src === p.id) && !p.neighbors.some(n => state.provinces[n].minor != null);
  const want = Math.min(Math.round(state.civs.length * MINOR.perCiv) + MINOR.extra, Math.round(state.provinces.length / MINOR.perProvinces));
  const kinds = Object.keys(MINOR_KINDS);
  const k0 = Math.floor(r() * kinds.length);
  for (let i = 0; i < want * 3 && state.minors.length < want; i++) {
    const kind = kinds[(k0 + i) % kinds.length], D = MINOR_KINDS[kind];
    const pool = state.provinces.filter(p => free(p) && (!D.terrain || D.terrain.includes(p.terrain)) && (!D.coastal || (p.seas && p.seas.length)));
    if (!pool.length) continue;
    const p = pool[Math.floor(r() * pool.length)];
    const pop = Math.round(D.pop[0] + r() * (D.pop[1] - D.pop[0]));
    const m = { id: state.nextId++, kind, name: D.name(p.name), prov: p.id, pop, guard: D.guard, inf: {}, patron: null, quest: null, nextQuest: Math.round(180 + r() * 360) };
    p.minor = m.id;
    state.minors.push(m);
  }
}

// ------------------------------------------------------------------ the patron
export function patronOf(state, m) {
  const ranked = Object.entries(m.inf).filter(([id]) => state.civs[id] && !state.civs[id].fallen).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < MINOR.patron) return null;
  if (ranked[1] && ranked[0][1] - ranked[1][1] < MINOR.lead) return null;
  return Number(ranked[0][0]);
}
function addInf(m, civId, v) { m.inf[civId] = Math.max(0, Math.min(100, (m.inf[civId] || 0) + v)); }
// civ.patronOf lists the kinds a realm is patron of: bonus.js reads it
function syncPatrons(state) {
  for (const c of state.civs) c.patronOf = [];
  for (const m of minorsOf(state)) if (m.patron != null) state.civs[m.patron].patronOf.push(m.kind);
}

// ------------------------------------------------------------------ envoys and gifts
export function whyNotCourt(state, civ, m) {
  if (!m) return 'No such people';
  if (!knowsMinor(civ, m)) return 'Your realm does not know them';
  if (infOf(m, civ.id) >= 100) return 'They could not think better of you';
  const last = (civ.courted || {})[m.id];
  if (last != null && state.day - last < MINOR.court.every) return `Your envoys were there ${state.day - last} days ago`;
  if (civ.stock.gold < MINOR.court.gold) return `Needs ${MINOR.court.gold} gold`;
  return null;
}
export function courtMinor(state, civ, m) {
  const why = whyNotCourt(state, civ, m); if (why) return why;
  post(civ, 'gold', -MINOR.court.gold, 'minor peoples');
  addInf(m, civ.id, MINOR.court.influence);
  (civ.courted ||= {})[m.id] = state.day;
  log(state, civ.id, `Envoys and gifts go to ${m.name}: their favour grows (${infOf(m, civ.id)}).`);
  return null;
}

// ------------------------------------------------------------------ their requests
function postQuest(state, m) {
  const asks = K(m).asks, R = rand(state, 'minors');
  const good = asks[Math.floor(R * asks.length)];
  m.quest = { good, amt: MINOR.quest.amounts[good], until: state.day + MINOR.quest.lasts };
  for (const c of state.civs) if (!c.fallen && knowsMinor(c, m)) log(state, c.id, `${m.name} asks for help: ${questText(m.quest)}. The first court to answer will be remembered.`);
}
export function questText(q) {
  if (!q) return '';
  return q.good === 'food' ? `food for ${q.amt} months of their people` : `${q.amt} ${q.good === 'civgoods' ? 'goods' : q.good === 'iron' ? 'metal' : q.good}`;
}
export const questCost = (m) => m.quest.good === 'food' ? Math.round(m.pop * m.quest.amt) : m.quest.amt; // a person eats about one food a month
export function whyNotQuest(state, civ, m) {
  if (!m) return 'No such people';
  if (!m.quest) return 'They ask for nothing now';
  if (!knowsMinor(civ, m)) return 'Your realm does not know them';
  const need = questCost(m);
  if ((civ.stock[m.quest.good] || 0) < need) return `Needs ${need.toLocaleString('en')} ${m.quest.good === 'civgoods' ? 'goods' : m.quest.good === 'iron' ? 'metal' : m.quest.good}`;
  return null;
}
export function answerQuest(state, civ, m) {
  const why = whyNotQuest(state, civ, m); if (why) return why;
  post(civ, m.quest.good, -questCost(m), 'minor peoples');
  addInf(m, civ.id, MINOR.quest.influence);
  log(state, civ.id, `${civ.short} answers the request of ${m.name}; they will remember it (${infOf(m, civ.id)}).`, true);
  m.quest = null;
  m.nextQuest = state.day + MINOR.quest.every[0] + Math.round(rand(state, 'minors') * (MINOR.quest.every[1] - MINOR.quest.every[0]));
  return null;
}

// ------------------------------------------------------------------ hiring a company
export function whyNotHire(state, civ, m) {
  if (!m || !K(m).hire) return 'They have no soldiers for hire';
  const H = K(m).hire;
  if (m.patron !== civ.id && infOf(m, civ.id) < H.min) return `They hire out only to friends (${H.min}+ favour)`;
  const last = (civ.hired || {})[m.id];
  if (last != null && state.day - last < H.every) return `They sent you a company ${state.day - last} days ago`;
  if (m.pop < H.men * 2) return 'They have too few soldiers left';
  if (civ.stock.gold < H.gold) return `Needs ${H.gold} gold`;
  return null;
}
export function hire(state, civ, m) {
  const why = whyNotHire(state, civ, m); if (why) return why;
  const H = K(m).hire;
  post(civ, 'gold', -H.gold, 'minor peoples');
  m.pop -= H.men;
  civ.troops += H.men;
  civ.stats.popIn = (civ.stats.popIn || 0) + H.men;
  civ.stats.hired = (civ.stats.hired || 0) + H.men;
  (civ.hired ||= {})[m.id] = state.day;
  log(state, civ.id, `${H.men} soldiers of ${m.name} take ${civ.short}'s pay and join its troops.`);
  return null;
}

// ------------------------------------------------------------------ integration and conquest
const borders = (state, civ, m) => state.provinces[m.prov].neighbors.some(n => state.provinces[n].owner === civ.id);
export function whyNotIntegrate(state, civ, m) {
  if (!m) return 'No such people';
  if (m.patron !== civ.id) return 'Only their patron may ask them to join the realm';
  if (infOf(m, civ.id) < MINOR.integrate.influence) return `Needs ${MINOR.integrate.influence} favour (now ${infOf(m, civ.id)})`;
  if (!borders(state, civ, m)) return 'Their land must border yours';
  if (civ.authority < MINOR.integrate.authority) return `Needs ${MINOR.integrate.authority} Authority`;
  return null;
}
function absorb(state, civ, m, pop) {
  const p = state.provinces[m.prov];
  p.owner = civ.id; p.control = 100; p.minor = null;
  if (!p.settlement) {
    p.settlement = { tier: pop >= 5000 ? 2 : 1, buildings: [], construction: [], upgrade: null };
    p.pop = { ancestry: state.provinces[civ.capital].pop.ancestry, civilians: 0, frac: 0, undead: 0, ufrac: 0 };
  }
  p.pop.civilians += pop;
  civ.stats.popIn = (civ.stats.popIn || 0) + pop;
  civ.knowledge[p.id] = 2;
  state.minors = minorsOf(state).filter(x => x !== m);
}
export function integrate(state, civ, m) {
  const why = whyNotIntegrate(state, civ, m); if (why) return why;
  post(civ, 'authority', -MINOR.integrate.authority, 'minor peoples');
  const name = m.name;
  absorb(state, civ, m, m.pop);
  log(state, civ.id, `${name} joins ${civ.short} of its own will: ${state.provinces[m.prov].name} is yours.`, true);
  return null;
}
const armiesBy = (state, civ, m) => state.armies.filter(a => a.civ === civ.id && (a.prov === m.prov || state.provinces[m.prov].neighbors.includes(a.prov)));
export function whyNotSubdue(state, civ, m) {
  if (!m) return 'No such people';
  if (!knowsMinor(civ, m)) return 'Your realm does not know them';
  const men = armiesBy(state, civ, m).reduce((s, a) => s + a.men, 0);
  if (!men) return 'Needs an army of yours beside them or among them';
  if (men < m.guard * MINOR.subdue.ratio) return `Their ${m.guard.toLocaleString('en')} fighters need ${Math.ceil(m.guard * MINOR.subdue.ratio).toLocaleString('en')} soldiers to overcome (you have ${men.toLocaleString('en')} beside them)`;
  return null;
}
export function subdue(state, civ, m) {
  const why = whyNotSubdue(state, civ, m); if (why) return why;
  let loss = Math.round(m.guard * MINOR.subdue.loss);
  for (const a of armiesBy(state, civ, m).sort((x, y) => y.men - x.men)) {
    const n = Math.min(a.men, loss); if (n) killFrom(state, a, 'men', n); loss -= n; if (loss <= 0) break;
  }
  const friends = Object.entries(m.inf).filter(([id, v]) => Number(id) !== civ.id && v >= 20).map(([id]) => Number(id));
  const name = m.name, pop = Math.round(m.pop * (1 - MINOR.subdue.popLoss));
  (civ.subdued ||= []).push({ day: state.day, name, friends });
  absorb(state, civ, m, pop);
  log(state, civ.id, `${civ.short} subdues ${name} by the sword and takes ${state.provinces[m.prov].name}.`, true);
  return null;
}
// how a court regards a realm that subdued its friends
export function minorOpinion(state, civ, other) {
  const S = MINOR.subdue;
  const v = (other.subdued || []).filter(x => x.friends.includes(civ.id)).reduce((s, x) => s + S.opinion * Math.max(0, 1 - (state.day - x.day) / (S.years * 360)), 0);
  return v ? [['Subdued our friends among the free peoples', Math.round(v)]] : [];
}

// ------------------------------------------------------------------ monthly
export function monthlyMinors(state) {
  for (const m of [...minorsOf(state)]) {
    const p = state.provinces[m.prov];
    if (p.owner != null) { state.minors = minorsOf(state).filter(x => x !== m); p.minor = null; continue; } // taken some other way
    for (const id of Object.keys(m.inf)) addInf(m, Number(id), -MINOR.decay);
    for (const c of state.civs) if (!c.fallen && borders(state, c, m)) addInf(m, c.id, MINOR.neighbour);
    for (const id of Object.keys(m.inf)) if (!m.inf[id]) delete m.inf[id];
    const was = m.patron;
    m.patron = patronOf(state, m);
    if (m.patron !== was) {
      if (m.patron != null) log(state, m.patron, `${m.name} now looks to ${state.civs[m.patron].short} as its patron.`, true);
      else if (was != null && state.civs[was]) log(state, was, `${m.name} no longer counts ${state.civs[was].short} its patron.`);
    }
    if (m.patron != null) for (const [k, v] of Object.entries(K(m).gives || {})) post(state.civs[m.patron], k, v, 'minor peoples');
    // requests
    if (m.quest && m.quest.until <= state.day) m.quest = null;
    if (!m.quest && state.day >= m.nextQuest) { postQuest(state, m); m.nextQuest = state.day + MINOR.quest.lasts + MINOR.quest.every[0]; }
    // the people grow back a little; their fighters with them
    m.pop = Math.round(m.pop * 1.002);
    // raiders strike the towns of courts that have not won them over
    if (K(m).raids && rand(state, 'minors:raid') < MINOR.raid.chance) raid(state, m);
  }
  syncPatrons(state);
}
function raid(state, m) {
  const D = K(m), p = state.provinces[m.prov];
  const reach = D.coastal ? 3 : 1;
  const ring = rings(state, p.id, reach);
  const towns = [...ring.keys()].map(id => state.provinces[id]).filter(q => q.settlement && q.owner != null && (!D.coastal || (q.seas && q.seas.length)) &&
    infOf(m, q.owner) < MINOR.raid.safe && m.patron !== q.owner);
  if (!towns.length) return;
  const q = towns[Math.floor(rand(state, 'minors:raid') * towns.length)], civ = state.civs[q.owner];
  if (q.settlement.tier >= 2 && q.settlement.buildings.some(b => b.type === 'walls')) return;
  const gold = Math.min(MINOR.raid.gold, Math.floor(civ.stock.gold));
  const food = Math.min(Math.floor(civ.stock.food), Math.round(q.pop.civilians * MINOR.raid.food));
  if (gold) post(civ, 'gold', -gold, 'raids');
  if (food) post(civ, 'food', -food, 'raids');
  q.stability = Math.max(0, (q.stability ?? 50) - 3);
  log(state, civ.id, `${m.name} raids ${q.name}: ${gold} gold and ${food.toLocaleString('en')} food carried off. Win their favour and they will raid elsewhere.`);
}

// ------------------------------------------------------------------ rival courts
// A court courts the free peoples near its land, answers their requests when it has goods to spare,
// takes them in when it can, and hires soldiers when it is at war.
export function aiMinors(state, atWarFn) {
  for (const civ of state.civs) {
    if (!civ.ai || civ.fallen) continue;
    const mine = minorsOf(state).filter(m => knowsMinor(civ, m)).filter(m => {
      const d = rings(state, m.prov, 3);
      return state.provinces.some(p => p.owner === civ.id && d.has(p.id));
    });
    for (const m of mine) {
      if (!whyNotIntegrate(state, civ, m)) { integrate(state, civ, m); continue; }
      if (m.quest && !whyNotQuest(state, civ, m) && civ.stock[m.quest.good] > questCost(m) * 3) { answerQuest(state, civ, m); continue; }
      if (civ.stock.gold > 300 && infOf(m, civ.id) < 90 && rand(state, 'minors:ai:' + civ.id) < 0.5 && !whyNotCourt(state, civ, m)) courtMinor(state, civ, m);
      if (K(m).hire && atWarFn(civ) && civ.stock.gold > 400 && !whyNotHire(state, civ, m)) hire(state, civ, m);
    }
  }
}

// a realm's view of the free peoples: those it knows
export function minorsKnown(state, civ) { return minorsOf(state).filter(m => knowsMinor(civ, m)); }
