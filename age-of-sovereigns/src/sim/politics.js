// GOV-01 · Asymmetric governance. One political engine (blocs with influence, loyalty, a purse and
// holdings; a vote on consequential measures; an override with its own price; crises raised by real
// actors) and three forms of rule built on it, each with its own loop, actions and weak points:
//
//  Royal Court (hereditary monarchy). Three great houses. The crown's legitimacy is its own vote, so
//    a respected crown rules with little trouble; when the houses outweigh it, a royal decree costs
//    Authority and angers them. Estates granted to a house buy its loyalty but send a share of their
//    taxes to the house's purse. The heir is educated (the class they will rule as) and married, into
//    a house (its loyalty, and a claim to the throne) or abroad (a royal marriage between courts). At
//    a death a disloyal, powerful house with a claim raises a war of succession.
//  Senate (civic republic). A hundred seats shared by five parties in proportion to what the realm
//    is: its army, its markets, its people, its temples and its schools. Measures need a majority;
//    votes can be bought with gold. Every four years an election re-deals the seats and the largest
//    party gives the consul. In war the Senate can grant emergency powers; a large, disaffected
//    military party plots, and a finished plot is a coup.
//  Great Moot (tribal confederation). Clans own the land: every new settlement goes to a clan, and a
//    clan keeps a share of its land's taxes. War and mobilisation are put to the Moot; the chief may
//    demand, at a price in Unity. Clans feud, are given rights, share the spoils of war and raise the
//    war host. A clan that loses faith withdraws (keeps all its taxes); a strong withdrawn clan
//    challenges for the chief's seat.
//
// Other forms of rule keep the older, simpler government (no blocs, no votes) for now.
// Everything here is derived from deterministic streams and lives in `civ.pol` (plain JSON).
import { AUTHORITIES, CIVICS, ANCESTRIES, RULER_CLASS } from './data.js';
import { succeed, imposeAuthority as impose } from './government.js';
import { warsOf } from './war.js';
import { chronicle } from './legacy.js';
import { makeLocalRng, hashString } from './rng.js';
import { post, log, settledProvinces } from './sim.js';
import { openClasses } from './sites.js';

const YEAR = 365, MONTH = 30;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = (x) => Math.round(x * 100) / 100;

export const POL = {
  kinds: { hereditary_monarchy: 'court', civic_republic: 'senate', tribal_confederation: 'moot' },
  body: { court: 'the great houses', senate: 'the Senate', moot: 'the Great Moot' },
  window: { court: 'Royal Court', senate: 'Senate', moot: 'Great Moot' },
  drift: 2,                 // loyalty moves this far towards its target each month
  share: { court: 0.25, moot: 0.2, rights: 0.1 }, // of a holding's taxes kept by its bloc
  crownWeight: 0.6,         // the crown's legitimacy as its own vote at court
  decree: { base: 20, perDeficit: 0.5, anger: 8 },
  persuade: { base: 40, perSeat: 10, anger: 5 },
  demand: { base: 30, perPct: 2, anger: 10 },
  grant: { loyalty: 20, authority: 15 }, revoke: { loyalty: -30, authority: 30 },
  contribution: { min: 60, take: 0.8, loyalty: -10, every: YEAR },
  winOver: { base: 100, perSeat: 3, loyalty: 20, every: YEAR },
  emergency: { days: YEAR, legit: -5 },
  rights: { unity: 80, loyalty: 20, max: 3 },
  spoils: { perClan: 60, loyalty: 10, within: 2 * YEAR, every: YEAR },
  bloodPrice: 150, side: { win: 15, lose: -20 },
  host: { share: 0.04, cap: 400, every: 2 * YEAR },
  marry: { loyalty: 25, opinion: 15 },
  strife: { months: 24, crush: { authority: 60, push: -30 }, negotiate: { gold: 200, legit: -10 } },
  plot: { seats: 30, loyalty: 30, rate: 8, coolRate: 10 },
  withdraw: { below: 20, back: 40, challenge: 30, months: 12 },
  feudChance: 1 / 72,
  purseSpend: 0.03,        // a bloc spends this share of its purse each month (retainers, feasts, building)
  overmighty: 30,          // a house or clan above this influence grows ambitious
  refusedWar: 2 * YEAR,    // the army remembers a war the Senate refused this long
};
export const EDUCATION = {
  war: { label: 'War', cls: ['warrior', 'paladin', 'ranger'], desc: 'Arms and command: the heir will rule as a fighter.' },
  statecraft: { label: 'Statecraft', cls: ['bard', 'rogue'], desc: 'Court and counsel: the heir will rule as a diplomat.' },
  learning: { label: 'Learning', cls: ['mage', 'artificer', 'engineer', 'alchemist'], desc: 'Books and workshops: the heir will rule as a scholar.' },
  faith: { label: 'Faith', cls: ['priest', 'monk', 'druid', 'shaman'], desc: 'Temple and rite: the heir will rule as a holy ruler.' },
};
const SENATE = {
  military: { name: 'Legion party', desc: 'Veterans and officers: strong for war, the army and emergency powers.' },
  merchant: { name: 'Merchant party', desc: 'Traders and bankers: want a full treasury and peace with trading partners.' },
  popular: { name: 'Popular party', desc: 'Townsfolk and freeholders: want content towns, fear war and strongmen.' },
  traditional: { name: 'Old families', desc: 'Temples and old blood: stand by legitimacy and old custom.' },
  scholars: { name: 'Lyceum', desc: 'Libraries and academies: want learning, distrust war.' },
};
const TRAITS = ['martial', 'pious', 'mercantile'];
const TRAIT_LABEL = { martial: 'martial', pious: 'pious', mercantile: 'mercantile' };

export const polKind = (civ) => POL.kinds[civ.authorityType || 'hereditary_monarchy'] || null;
export const blocOf = (civ, id) => civ.pol?.blocs.find(b => b.id === id) || null;
const atWar = (state, civ) => warsOf(state, civ.id).length > 0;
const rngFor = (state, civ, tag) => makeLocalRng(hashString(`pol:${state.seed}:${civ.id}:${tag}:${state.day}`));
const lastNames = (civ) => (ANCESTRIES[civ.ancestry] || ANCESTRIES.human).names.last;
const firstNames = (civ) => (ANCESTRIES[civ.ancestry] || ANCESTRIES.human).names.first;
const famName = (s) => s.replace(/^of (the )?/, '');
const bcount = (state, civ, types) => settledProvinces(state, civ).reduce((n, p) => n + p.settlement.buildings.filter(b => types.includes(b.type)).length, 0);

// ------------------------------------------------------------------ set-up
// Builds (or rebuilds after a reform) the blocs of a realm's form of rule.
export function ensurePolitics(state, civ) {
  const kind = polKind(civ);
  if (!kind) { if (civ.pol) delete civ.pol; return null; }
  if (civ.pol && civ.pol.kind === kind) return civ.pol;
  const r = rngFor(state, civ, kind);
  const names = [...lastNames(civ)];
  const pick = () => names.splice(Math.floor(r() * names.length), 1)[0] || `the ${['North', 'South', 'River', 'Hill'][Math.floor(r() * 4)]}`;
  const pol = { kind, since: state.day, blocs: [], votes: [], fails: 0 };
  const capital = civ.capital;
  const others = settledProvinces(state, civ).map(p => p.id).filter(id => id !== capital);
  if (kind === 'court') {
    const traits = [...TRAITS].sort(() => r() - 0.5);
    for (let i = 0; i < 3; i++) {
      pol.blocs.push({ id: `h${i}`, name: `House ${famName(pick())}`, trait: traits[i], loyalty: 55 + Math.floor(r() * 15), influence: 25, purse: 50, held: [], claim: i === 2 ? 1 : 0, last: {} });
    }
    others.forEach((pid, i) => pol.blocs[i % 3].held.push(pid)); // the old estates
    pol.heir = newHeir(state, civ, r);
  } else if (kind === 'senate') {
    for (const id of Object.keys(SENATE)) pol.blocs.push({ id, name: SENATE[id].name, loyalty: 55, influence: 0, seats: 0, purse: 0, held: [], last: {} });
    seatSenate(state, civ, pol);
    pol.consul = [...pol.blocs].sort((a, b) => b.seats - a.seats)[0].id;
  } else {
    const n = 4;
    for (let i = 0; i < n; i++) pol.blocs.push({ id: `c${i}`, name: `Clan ${famName(pick())}`, loyalty: 55 + Math.floor(r() * 15), influence: 0, purse: 30, held: [], rights: 0, withdrawn: false, out: 0, last: {} });
    pol.chief = 'c0';
    if (capital != null) pol.blocs[0].held.push(capital);
    others.forEach((pid, i) => pol.blocs[(i + 1) % n].held.push(pid));
    clanStrength(state, civ, pol);
  }
  civ.pol = pol;
  return pol;
}
function newHeir(state, civ, r = rngFor(state, civ, 'heir')) {
  const f = firstNames(civ);
  return { name: f[Math.floor(r() * f.length)], born: state.day - Math.floor(r() * 12) * YEAR, edu: null, match: null };
}
export const heirAge = (state, civ) => civ.pol?.heir ? Math.floor((state.day - civ.pol.heir.born) / YEAR) : null;

// ------------------------------------------------------------------ strength of the blocs
function seatSenate(state, civ, pol = civ.pol) {
  const provs = settledProvinces(state, civ);
  const people = provs.reduce((s, p) => s + p.pop.civilians, 0);
  const happy = provs.length ? provs.reduce((s, p) => s + (p.happiness ?? 50), 0) / provs.length : 50;
  const raw = {
    military: 10 + Math.min(30, (civ.troops + (civ.troopsAway || 0)) / 80) + (atWar(state, civ) ? 8 : 0),
    merchant: 8 + 4 * bcount(state, civ, ['market', 'harbor', 'bank']) + Math.min(15, civ.stock.gold / 300),
    popular: 10 + Math.min(25, people / 300) + Math.max(0, (happy - 50) / 4),
    traditional: 8 + 4 * bcount(state, civ, ['temple', 'shrine']) + Math.max(0, (civ.legitimacy - 40) / 4),
    scholars: 5 + Math.min(20, 4 * bcount(state, civ, ['library', 'academy'])),
  };
  const tot = Object.values(raw).reduce((s, x) => s + x, 0);
  const exact = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v / tot) * 100]));
  const seats = Object.fromEntries(Object.entries(exact).map(([k, v]) => [k, Math.floor(v)]));
  let left = 100 - Object.values(seats).reduce((s, x) => s + x, 0);
  for (const k of Object.keys(exact).sort((a, b) => (exact[b] % 1) - (exact[a] % 1) || (a < b ? -1 : 1))) { if (left-- <= 0) break; seats[k]++; }
  for (const b of pol.blocs) { b.seats = seats[b.id] || 0; b.influence = b.seats; }
}
function clanStrength(state, civ, pol = civ.pol) {
  const w = pol.blocs.map(b => 25 + b.held.reduce((s, pid) => s + (state.provinces[pid]?.pop?.civilians || 0), 0) / 200); // warriors and herds, then land
  const tot = w.reduce((s, x) => s + x, 0) || 1;
  pol.blocs.forEach((b, i) => { b.influence = Math.round((w[i] / tot) * 100); });
}

// ------------------------------------------------------------------ the vote
// What a bloc thinks of a measure, apart from its loyalty.
function interest(state, civ, b, m) {
  const k = civ.pol.kind;
  switch (m.kind) {
    case 'war': {
      let v = k === 'court' ? { martial: 15, pious: -5, mercantile: -10 }[b.trait] || 0
        : k === 'senate' ? { military: 20, merchant: -15, popular: -10, traditional: 0, scholars: -10 }[b.id]
        : 10;
      const grudge = (civ.lost || []).some(id => state.provinces[id]?.owner === m.target);
      if (grudge) v += 20;
      if (k === 'moot' && civ.pol.feud && (civ.pol.feud.a === b.id || civ.pol.feud.b === b.id)) v -= 5;
      return v;
    }
    case 'civic': {
      const C = CIVICS[m.civic]; if (!C) return 0;
      const fam = C.family;
      if (m.civic === 'noble_houses') return k === 'court' ? 25 : k === 'senate' ? (b.id === 'popular' ? -20 : b.id === 'traditional' ? 10 : 0) : -10;
      if (m.civic === 'regional_autonomy') return k === 'moot' ? 25 : k === 'court' ? 10 : 0;
      if (m.civic === 'rule_of_law') return k === 'court' ? -10 : k === 'senate' ? (b.id === 'popular' ? 20 : 5) : -5;
      if (m.civic === 'court_intrigue') return k === 'senate' && b.id === 'popular' ? -15 : 0;
      const lean = fam === 'Military' ? { martial: 15, military: 15, popular: -5 }
        : fam === 'Economic' ? { mercantile: 15, merchant: 15 }
        : fam === 'Religious' ? { pious: 15, traditional: 15, scholars: -5 }
        : fam === 'Knowledge' ? { scholars: 20 }
        : fam === 'Political' ? { scholars: 5 } : {};
      return lean[b.trait] ?? lean[b.id] ?? 0;
    }
    case 'reform': {
      let v = -15;
      if (m.to === 'elective_monarchy' && k === 'court') v += 25;
      if (m.to === 'military_autocracy') v += (b.id === 'military' || b.trait === 'martial') ? 35 : -10;
      if (m.to === 'merchant_republic' && (b.id === 'merchant' || b.trait === 'mercantile')) v += 30;
      if (m.to === 'theocracy' && (b.id === 'traditional' || b.trait === 'pious')) v += 30;
      if (m.to === 'warchief' && k === 'moot') v += 10;
      if (m.to === 'civic_republic' && k === 'court') v -= 15;
      return v;
    }
    case 'law': {
      const s = m.value === 'permitted' ? 1 : -1;
      return s * (k === 'court' ? (b.trait === 'pious' ? -25 : -5) : k === 'senate' ? ({ traditional: -25, scholars: 10, popular: -10 }[b.id] || 0) : -15);
    }
    case 'emergency': return { military: 25, popular: -15, traditional: 5, merchant: -5, scholars: -10 }[b.id] ?? 0;
    case 'mobilise': return 10 - (civ.pol.feud && (civ.pol.feud.a === b.id || civ.pol.feud.b === b.id) ? 15 : 0);
  }
  return 0;
}
export function measureLabel(state, m) {
  switch (m.kind) {
    case 'war': return `War on ${state.civs[m.target]?.short || 'a rival'}`;
    case 'civic': return `Adopt ${CIVICS[m.civic]?.label || m.civic}`;
    case 'reform': return `Become a ${AUTHORITIES[m.to]?.label.toLowerCase() || m.to}`;
    case 'law': return m.value === 'permitted' ? 'Permit the raising of the dead' : 'Forbid the raising of the dead';
    case 'emergency': return 'Grant the consul emergency powers';
    case 'mobilise': return 'Raise the war host';
  }
  return m.kind;
}

// Tally a measure. Returns { pass, yes, no, need, votes: [{bloc, name, w, stance, yes}], crown, emergency }.
export function tally(state, civ, m) {
  const pol = ensurePolitics(state, civ);
  if (!pol) return { pass: true, yes: 0, no: 0, votes: [] };
  if (pol.kind === 'moot') clanStrength(state, civ);
  const votes = pol.blocs.map(b => {
    let stance = (b.loyalty - 50) / 2 + interest(state, civ, b, m);
    if (pol.kind === 'senate' && b.id === pol.consul) stance += 10;
    if (pol.kind === 'moot' && b.id === pol.chief) stance += 10;
    const w = pol.kind === 'senate' ? b.seats : b.influence;
    const away = pol.kind === 'moot' && b.withdrawn;
    return { bloc: b.id, name: b.name, w, stance: Math.round(stance), yes: !away && stance >= 0, away };
  });
  let yes = votes.filter(v => v.yes).reduce((s, v) => s + v.w, 0), no = votes.filter(v => !v.yes).reduce((s, v) => s + v.w, 0);
  const out = { votes, crown: 0, emergency: false };
  if (pol.kind === 'court') { out.crown = Math.round(civ.legitimacy * POL.crownWeight); yes += out.crown; }
  if (pol.kind === 'senate' && pol.emergency > state.day && m.kind !== 'emergency') out.emergency = true;
  out.yes = Math.round(yes); out.no = Math.round(no);
  out.pass = out.emergency || (pol.kind === 'senate' ? out.yes > 50 : out.yes >= out.no);
  return out;
}
// The price of carrying a measure the vote rejected: Authority by decree, gold for votes, Unity by the chief's demand.
export function overrideCost(state, civ, t) {
  const k = civ.pol?.kind;
  if (k === 'court') return { authority: Math.round(POL.decree.base + (t.no - t.yes) * POL.decree.perDeficit) };
  if (k === 'senate') return { gold: POL.persuade.base + POL.persuade.perSeat * Math.max(0, 51 - t.yes) };
  if (k === 'moot') { const tot = t.yes + t.no || 1; return { unity: Math.round(POL.demand.base + POL.demand.perPct * Math.max(0, 50 - (100 * t.yes) / tot)) }; }
  return {};
}
const OVERRIDE = { court: 'a royal decree', senate: 'bought votes', moot: "the chief's demand" };
export const overrideName = (civ) => OVERRIDE[civ.pol?.kind] || 'decree';
const costText = (c) => Object.entries(c).map(([k, v]) => `${v} ${k === 'unity' ? 'Unity' : k === 'authority' ? 'Authority' : k}`).join(', ');
const short = (civ, c) => Object.entries(c).some(([k, v]) => (k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k] ?? 0) < v);

// The political gate for a consequential measure: null when it may go ahead (paying for an override
// if `force` and the vote failed), else the reason. `dry` only checks.
export function politicalGate(state, civ, m, force = false, dry = false) {
  if (!polKind(civ)) return null;
  const pol = ensurePolitics(state, civ);
  const t = tally(state, civ, m);
  const body = POL.body[pol.kind];
  if (t.pass) { if (!dry) record(state, civ, m, t, t.emergency ? 'emergency' : 'vote'); return null; }
  const cost = overrideCost(state, civ, t);
  const tallyText = pol.kind === 'senate' ? `${t.yes} of 100 seats` : `${t.yes} for, ${t.no} against`;
  if (!force || short(civ, cost)) {
    if (!dry && force) {
      const label = measureLabel(state, m);
      if (!pol.votes.some(v => v.label === label && v.how === 'failed' && state.day - v.day < YEAR)) record(state, civ, m, t, 'failed');
      if (m.kind === 'war' && pol.kind === 'senate') pol.refusedWar = state.day;
    }
    return `${body[0].toUpperCase() + body.slice(1)} ${pol.kind === 'court' ? 'reject' : 'rejects'} it (${tallyText}); ${overrideName(civ)} needs ${costText(cost)}`;
  }
  if (dry) return null;
  for (const [k, v] of Object.entries(cost)) post(civ, k, -v, 'politics');
  const anger = pol.kind === 'court' ? POL.decree.anger : pol.kind === 'senate' ? POL.persuade.anger : POL.demand.anger;
  for (const v of t.votes) if (!v.yes) { const b = blocOf(civ, v.bloc); b.loyalty = clamp(b.loyalty - anger, 0, 100); }
  if (pol.kind === 'senate') { const p = blocOf(civ, 'popular'); if (p) p.loyalty = clamp(p.loyalty - POL.persuade.anger, 0, 100); }
  record(state, civ, m, t, 'override', cost);
  log(state, civ.id, `${measureLabel(state, m)}: ${body} said no (${tallyText}); carried by ${overrideName(civ)} (${costText(cost)}).`);
  return null;
}
function record(state, civ, m, t, how, cost = null) {
  const pol = civ.pol;
  pol.votes.unshift({ day: state.day, label: measureLabel(state, m), yes: t.yes, no: t.no, how, cost, against: t.votes.filter(v => !v.yes).map(v => v.name) });
  if (pol.votes.length > 8) pol.votes.length = 8;
  if (how === 'failed') {
    if (++pol.fails >= 3 && pol.kind === 'senate') { civ.legitimacy = Math.max(0, civ.legitimacy - 3); log(state, civ.id, `The Senate of ${civ.short} is deadlocked: measure after measure fails (legitimacy −3).`); pol.fails = 0; }
  } else pol.fails = 0;
}

// ------------------------------------------------------------------ holdings and the purse
// A province's tax kept by the bloc that holds it (the rest goes to the crown).
export function holdingShare(civ, pid) {
  const pol = civ.pol; if (!pol || pol.kind === 'senate') return [null, 0];
  for (const b of pol.blocs) if (b.held.includes(pid)) {
    if (pol.strife?.bloc === b.id || b.withdrawn) return [b, 1];
    return [b, pol.kind === 'court' ? POL.share.court : POL.share.moot + POL.share.rights * (b.rights || 0)];
  }
  return [null, 0];
}
// called from the treasury step with each province's tax; returns the part kept by blocs
export function blocTake(civ, pid, tax) {
  const [b, s] = holdingShare(civ, pid);
  if (!b || !s) return 0;
  const k = r2(tax * s);
  b.purse = r2(Math.min(2000, b.purse + k));
  return k;
}

// ------------------------------------------------------------------ actions
const lastDone = (b, k) => b.last?.[k] ?? -1e9;
export function whyNotPolitics(state, civ, cmd) {
  const pol = civ.pol && civ.pol.kind === polKind(civ) ? civ.pol : null;
  if (!pol) return 'This form of rule has no political window';
  const b = cmd.bloc != null ? blocOf(civ, cmd.bloc) : null;
  if (cmd.bloc != null && !b) return 'No such bloc';
  const p = cmd.province != null ? state.provinces[cmd.province] : null;
  const k = pol.kind;
  switch (cmd.action) {
    case 'grant': {
      if (k === 'senate') return 'The Senate holds no land';
      if (!b || !p) return 'Choose a holder and a province';
      if (p.owner !== civ.id || !p.settlement) return 'Not one of your towns';
      if (k === 'court' && p.id === civ.capital) return 'The capital stays with the crown';
      if (b.held.includes(p.id)) return 'They already hold it';
      if (pol.strife?.bloc === b.id) return 'Not to a bloc in arms against you';
      if (civ.authority < POL.grant.authority) return `Needs ${POL.grant.authority} Authority`;
      return null;
    }
    case 'revoke': {
      if (!b || !p || !b.held.includes(p.id)) return 'They do not hold it';
      if (civ.authority < POL.revoke.authority) return `Needs ${POL.revoke.authority} Authority`;
      return null;
    }
    case 'contribution': {
      if (!b || k === 'senate') return 'Choose a house or clan';
      if (b.purse < POL.contribution.min) return `Their purse is too thin (${Math.floor(b.purse)} gold)`;
      if (state.day - lastDone(b, 'contribution') < POL.contribution.every) return 'Asked too recently (once a year)';
      if (b.withdrawn || pol.strife?.bloc === b.id) return 'They will not pay';
      return null;
    }
    case 'educate': {
      if (k !== 'court' || !pol.heir) return 'There is no heir to educate';
      if (!EDUCATION[cmd.edu]) return 'Unknown education';
      if (pol.heir.edu === cmd.edu) return 'Already the heir\'s education';
      return null;
    }
    case 'marry': {
      if (k !== 'court' || !pol.heir) return 'There is no heir to marry';
      if (pol.heir.match != null) return 'The heir is already betrothed';
      if (b) return pol.strife?.bloc === b.id ? 'Not to a house in arms against you' : null;
      const o = state.civs[cmd.target];
      if (!o || o.id === civ.id || o.fallen) return 'Choose a house or a foreign court';
      if (warsOf(state, civ.id).some(w => w.att.includes(o.id) || w.def.includes(o.id))) return 'Not while at war with them';
      return null;
    }
    case 'winover': {
      if (k !== 'senate' || !b) return 'Choose a party';
      const cost = POL.winOver.base + POL.winOver.perSeat * b.seats;
      if (civ.stock.gold < cost) return `Needs ${cost} gold`;
      if (state.day - lastDone(b, 'winover') < POL.winOver.every) return 'Courted too recently (once a year)';
      return null;
    }
    case 'emergency': {
      if (k !== 'senate') return 'Only a Senate grants emergency powers';
      if (!atWar(state, civ)) return 'Only in war';
      if (pol.emergency > state.day) return 'Emergency powers already stand';
      return null;
    }
    case 'rights': {
      if (k !== 'moot' || !b) return 'Choose a clan';
      if ((b.rights || 0) >= POL.rights.max) return 'They hold every right the Moot can give';
      if (civ.unity < POL.rights.unity) return `Needs ${POL.rights.unity} Unity`;
      return null;
    }
    case 'spoils': {
      if (k !== 'moot') return 'Only the clans share spoils';
      if (state.day - (civ.lastWar ?? -1e9) > POL.spoils.within) return 'No war in the last two years to share the spoils of';
      if (state.day - (pol.spoils ?? -1e9) < POL.spoils.every) return 'Spoils were shared this year';
      const cost = POL.spoils.perClan * pol.blocs.length;
      if (civ.stock.gold < cost) return `Needs ${cost} gold`;
      return null;
    }
    case 'host': {
      if (k !== 'moot') return 'Only the clans raise a war host';
      if (state.day - (pol.host ?? -1e9) < POL.host.every) return 'The host was raised too recently';
      if (civ.capital == null) return 'No capital to muster at';
      return null;
    }
    case 'feud': {
      if (k !== 'moot' || !pol.feud) return 'There is no feud';
      if (cmd.side == null) return civ.stock.gold < POL.bloodPrice ? `The blood-price needs ${POL.bloodPrice} gold` : null;
      if (cmd.side !== pol.feud.a && cmd.side !== pol.feud.b) return 'Not one of the feuding clans';
      return null;
    }
    case 'crush': {
      if (!pol.strife) return 'There is no rising to crush';
      if (civ.authority < POL.strife.crush.authority) return `Needs ${POL.strife.crush.authority} Authority`;
      return null;
    }
    case 'negotiate': {
      if (!pol.strife) return 'There is no rising to end';
      if (civ.stock.gold < POL.strife.negotiate.gold) return `Needs ${POL.strife.negotiate.gold} gold`;
      return null;
    }
  }
  return 'Unknown political action';
}

export function doPolitics(state, civ, cmd) {
  const pol = civ.pol, b = cmd.bloc != null ? blocOf(civ, cmd.bloc) : null;
  const p = cmd.province != null ? state.provinces[cmd.province] : null;
  const bump = (x, d) => { x.loyalty = clamp(x.loyalty + d, 0, 100); };
  switch (cmd.action) {
    case 'grant': {
      post(civ, 'authority', -POL.grant.authority, 'politics');
      const from = pol.blocs.find(x => x.held.includes(p.id));
      if (from) { from.held = from.held.filter(id => id !== p.id); bump(from, POL.revoke.loyalty / 2); }
      b.held.push(p.id); bump(b, POL.grant.loyalty);
      log(state, civ.id, `${p.name} is granted to ${b.name}${from ? `, taken from ${from.name}` : ''}.`);
      break;
    }
    case 'revoke':
      post(civ, 'authority', -POL.revoke.authority, 'politics');
      b.held = b.held.filter(id => id !== p.id); bump(b, POL.revoke.loyalty);
      log(state, civ.id, `${civ.short} takes ${p.name} back from ${b.name}.`);
      break;
    case 'contribution': {
      const g = Math.floor(b.purse * POL.contribution.take);
      b.purse = r2(b.purse - g); post(civ, 'gold', g, 'contributions'); bump(b, POL.contribution.loyalty);
      b.last.contribution = state.day;
      log(state, civ.id, `${b.name} contributes ${g} gold to the realm.`);
      break;
    }
    case 'educate':
      pol.heir.edu = cmd.edu;
      log(state, civ.id, `The heir ${pol.heir.name} is schooled in ${EDUCATION[cmd.edu].label.toLowerCase()}.`);
      break;
    case 'marry':
      if (b) { pol.heir.match = { bloc: b.id }; bump(b, POL.marry.loyalty); b.claim = (b.claim || 0) + 1; log(state, civ.id, `The heir ${pol.heir.name} is betrothed into ${b.name}: the house is honoured, and its blood now runs near the throne.`, true); }
      else { pol.heir.match = { civ: cmd.target }; log(state, civ.id, `The heir ${pol.heir.name} is betrothed to the court of ${state.civs[cmd.target].short}.`, true); }
      break;
    case 'winover': {
      const cost = POL.winOver.base + POL.winOver.perSeat * b.seats;
      post(civ, 'gold', -cost, 'politics'); bump(b, POL.winOver.loyalty); b.last.winover = state.day;
      log(state, civ.id, `The consul courts the ${b.name} (${cost} gold).`);
      break;
    }
    case 'emergency':
      pol.emergency = state.day + POL.emergency.days; pol.emergencyN = (pol.emergencyN || 0) + 1;
      civ.legitimacy = Math.max(0, civ.legitimacy + POL.emergency.legit);
      log(state, civ.id, `The Senate of ${civ.short} grants the consul emergency powers for a year.`, true);
      break;
    case 'rights':
      post(civ, 'unity', -POL.rights.unity, 'politics');
      b.rights = (b.rights || 0) + 1; bump(b, POL.rights.loyalty);
      log(state, civ.id, `${b.name} is granted new rights at the Moot: it keeps more of its land's yield.`);
      break;
    case 'spoils':
      post(civ, 'gold', -POL.spoils.perClan * pol.blocs.length, 'politics');
      for (const x of pol.blocs) { bump(x, POL.spoils.loyalty); x.purse = r2(x.purse + POL.spoils.perClan); }
      pol.spoils = state.day;
      log(state, civ.id, `The spoils of war are shared among the clans of ${civ.short}.`);
      break;
    case 'host': {
      pol.host = state.day;
      let n = 0;
      for (const x of pol.blocs) {
        if (x.withdrawn || x.loyalty < 40) continue;
        for (const pid of x.held) {
          const q = state.provinces[pid];
          if (q.owner !== civ.id || q.occupier != null) continue;
          const k = Math.min(Math.floor(q.pop.civilians * POL.host.share), POL.host.cap - n);
          if (k > 0) { q.pop.civilians -= k; n += k; }
        }
      }
      if (n > 0) state.operations.push({ id: state.nextId++, civ: civ.id, type: 'recruit', people: n, daysLeft: 15, total: 15 });
      log(state, civ.id, `The clans answer the Moot: a war host of ${n} gathers.`, true);
      return { host: n };
    }
    case 'feud': {
      const a = blocOf(civ, pol.feud.a), c = blocOf(civ, pol.feud.b);
      if (cmd.side == null) { post(civ, 'gold', -POL.bloodPrice, 'politics'); bump(a, 5); bump(c, 5); log(state, civ.id, `The chief pays the blood-price: the feud between ${a.name} and ${c.name} is ended.`); }
      else { const win = cmd.side === a.id ? a : c, lose = win === a ? c : a; bump(win, POL.side.win); bump(lose, POL.side.lose); log(state, civ.id, `The chief sides with ${win.name} in its feud with ${lose.name}.`); }
      pol.feud = null;
      break;
    }
    case 'crush':
      post(civ, 'authority', -POL.strife.crush.authority, 'politics');
      pol.strife.progress += POL.strife.crush.push;
      log(state, civ.id, `Loyal troops march on the strongholds of ${blocOf(civ, pol.strife.bloc).name}.`);
      break;
    case 'negotiate': {
      const x = blocOf(civ, pol.strife.bloc);
      post(civ, 'gold', -POL.strife.negotiate.gold, 'politics');
      civ.legitimacy = Math.max(0, civ.legitimacy + POL.strife.negotiate.legit);
      x.loyalty = 50; x.claim = 0; x.withdrawn = false; x.out = 0;
      log(state, civ.id, `${civ.short} comes to terms with ${x.name}: the rising ends, at a price in gold and pride.`, true);
      pol.strife = null;
      break;
    }
  }
}

// ------------------------------------------------------------------ the month
function target(state, civ, b) {
  const pol = civ.pol;
  const lands = settledProvinces(state, civ).length > pol.blocs.length; // only a realm with land to give can slight the landless
  if (pol.kind === 'court') {
    const n = b.held.length;
    return 50 + (civ.legitimacy - 50) / 4 + 6 * Math.min(3, n) - (n === 0 && lands ? 8 : 0) - (b.claim ? 10 : 0)
      + (pol.heir?.match?.bloc === b.id ? 15 : pol.heir?.match?.bloc ? -5 : 0) + ((civ.civics || []).includes('noble_houses') ? 10 : 0)
      - Math.max(0, (b.influence - POL.overmighty) / 2); // an overmighty house wants more than the crown gives
  }
  if (pol.kind === 'senate') {
    const provs = settledProvinces(state, civ);
    const happy = provs.length ? provs.reduce((s, p) => s + (p.happiness ?? 50), 0) / provs.length : 50;
    const sat = b.id === 'military' ? (atWar(state, civ) ? 10 : civ.troops + (civ.troopsAway || 0) >= 1500 ? 5 : -5) - (state.day - (pol.refusedWar ?? -1e9) < POL.refusedWar ? 15 : 0)
      : b.id === 'merchant' ? (civ.arrears > 0 ? -15 : civ.stock.gold >= 1000 ? 10 : 0)
      : b.id === 'popular' ? (happy - 50) / 2 - (pol.emergency > state.day ? 10 : 0) - (atWar(state, civ) ? 5 : 0)
      : b.id === 'traditional' ? (civ.legitimacy - 50) / 3
      : bcount(state, civ, ['library', 'academy']) >= 2 ? 10 : 0;
    return 45 + (b.id === pol.consul ? 20 : 0) + sat;
  }
  const peace = state.day - (civ.lastWar ?? 0);
  return 50 + 8 * (b.rights || 0) + Math.min(10, 4 * b.held.length) - (b.held.length === 0 && lands ? 10 : 0)
    + (b.id === pol.chief ? 20 : 0) + (peace < 2 * YEAR ? 5 : peace > 6 * YEAR ? -10 : 0)
    + (pol.feud && (pol.feud.a === b.id || pol.feud.b === b.id) ? -10 : 0)
    - (b.id !== pol.chief ? Math.max(0, (b.influence - POL.overmighty + 5) / 2) : 0); // a strong clan wants the chief's seat
}

export function monthlyPolitics(state) {
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    const pol = ensurePolitics(state, civ);
    if (!pol) continue;
    // holdings follow the land: lost towns leave their holders
    for (const b of pol.blocs) b.held = b.held.filter(id => { const p = state.provinces[id]; return p && p.owner === civ.id && p.settlement; });
    if (pol.kind === 'moot') {
      // every new settlement goes to a clan: the one with least land
      const held = new Set(pol.blocs.flatMap(b => b.held));
      for (const p of settledProvinces(state, civ)) if (!held.has(p.id)) [...pol.blocs].sort((a, c) => a.held.length - c.held.length || (a.id < c.id ? -1 : 1))[0].held.push(p.id);
      clanStrength(state, civ);
    }
    if (pol.kind === 'court') {
      for (const b of pol.blocs) b.influence = Math.round(clamp(15 + 10 * b.held.length + b.purse / 50, 5, 60));
    }
    for (const b of pol.blocs) {
      if (b.purse > 50) b.purse = r2(b.purse - (b.purse - 50) * POL.purseSpend); // purses are spent, not hoarded
      const t = clamp(target(state, civ, b), 0, 100);
      b.loyalty = r2(b.loyalty + clamp(t - b.loyalty, -POL.drift, POL.drift));
    }
    if (pol.kind === 'senate') senateMonth(state, civ);
    if (pol.kind === 'moot') mootMonth(state, civ);
    if (pol.strife) strifeMonth(state, civ);
  }
}

function senateMonth(state, civ) {
  const pol = civ.pol, mil = blocOf(civ, 'military');
  if (pol.emergency && pol.emergency <= state.day && pol.emergency > state.day - MONTH) log(state, civ.id, `The consul's emergency powers lapse.`);
  // a coup needs a large military party that has lost faith in the republic
  const plotting = mil.seats >= POL.plot.seats && mil.loyalty < POL.plot.loyalty;
  const p0 = pol.plot || 0;
  pol.plot = clamp(p0 + (plotting ? POL.plot.rate + ((pol.emergencyN || 0) >= 2 ? 4 : 0) : -POL.plot.coolRate), 0, 100);
  if (pol.plot > 0 && p0 === 0) log(state, civ.id, `Officers of the ${mil.name} meet at night: a plot against the republic is forming.`, true);
  if (pol.plot >= 100) {
    pol.plot = 0;
    chronicle(state, civ, 'coup', `The Coup of the ${mil.name}`, `The legions of ${civ.short} seize the Senate house: the republic falls to a military autocracy.`, {});
    log(state, civ.id, `Coup in ${civ.short}! The ${mil.name} seizes power: the republic is now a military autocracy.`, true);
    imposeAuthority(state, civ, 'military_autocracy');
  }
}
function mootMonth(state, civ) {
  const pol = civ.pol;
  for (const b of pol.blocs) {
    if (!b.withdrawn && b.loyalty < POL.withdraw.below) { b.withdrawn = true; b.out = 0; log(state, civ.id, `${b.name} walks out of the Great Moot: it keeps its land's yield and its warriors to itself.`, true); }
    else if (b.withdrawn && b.loyalty >= POL.withdraw.back) { b.withdrawn = false; log(state, civ.id, `${b.name} returns to the Great Moot.`); }
    if (b.withdrawn) {
      b.out++;
      post(civ, 'unity', -Math.min(civ.unity, 1), 'politics');
      if (!pol.strife && b.out >= POL.withdraw.months && b.influence >= POL.withdraw.challenge && b.id !== pol.chief) startStrife(state, civ, b, 'challenge');
    }
  }
  if (!pol.feud) {
    const r = rngFor(state, civ, 'feud');
    const restive = pol.blocs.filter(b => !b.withdrawn && b.loyalty < 70);
    if (restive.length >= 2 && r() < POL.feudChance) {
      const a = restive[Math.floor(r() * restive.length)], others = restive.filter(x => x !== a), c = others[Math.floor(r() * others.length)];
      pol.feud = { a: a.id, b: c.id, since: state.day };
      log(state, civ.id, `Blood is spilt between ${a.name} and ${c.name}: a feud divides the clans.`, true);
    }
  } else post(civ, 'unity', -Math.min(civ.unity, 1), 'politics');
}

// ------------------------------------------------------------------ strife: a bloc in arms
function startStrife(state, civ, b, why) {
  const pol = civ.pol;
  pol.strife = { bloc: b.id, why, start: state.day, progress: 0 };
  const what = why === 'claim' ? `${b.name} presses its claim to the throne: a war of succession` : `${b.name} challenges for the chief's seat: a war of the clans`;
  log(state, civ.id, `${what} begins in ${civ.short}.`, true);
  chronicle(state, civ, 'strife', why === 'claim' ? `The War of the ${b.name.replace(/^House /, '')} Succession` : `The Rising of ${b.name}`, `${what} begins.`, {});
}
function strifeMonth(state, civ) {
  const pol = civ.pol, s = pol.strife, b = blocOf(civ, s.bloc);
  if (!b) { pol.strife = null; return; }
  const loyal = pol.blocs.filter(x => x !== b && x.loyalty >= 40).reduce((t, x) => t + x.influence, 0);
  const rebel = b.influence / 10 + b.purse / 200 + (b.claim || 0);
  const crown = loyal / 20 + (civ.troops || 0) / 400 + civ.legitimacy / 25;
  s.progress = r2(s.progress + clamp(4 * (rebel - crown), -10, 10));
  post(civ, 'unity', -Math.min(civ.unity, 2), 'politics');
  const months = (state.day - s.start) / MONTH;
  if (s.progress <= -100 || (months >= POL.strife.months && s.progress <= 0)) {
    pol.strife = null;
    const g = Math.floor(b.purse); b.purse = 0; if (g) post(civ, 'gold', g, 'confiscations');
    b.held = []; b.claim = 0; b.loyalty = 45; b.withdrawn = false; b.out = 0;
    civ.legitimacy = Math.min(100, civ.legitimacy + 5);
    log(state, civ.id, `${b.name} is broken: its lands and purse (${g} gold) go to the crown.`, true);
  } else if (s.progress >= 100 || months >= POL.strife.months) {
    pol.strife = null;
    b.claim = 0; b.loyalty = 80; b.withdrawn = false; b.out = 0;
    usurp(state, civ, b);
  }
}
function usurp(state, civ, b) {
  const old = civ.ruler;
  if (civ.pol.kind === 'moot') civ.pol.chief = b.id;
  succeed(state, civ, 'usurped');
  civ.legitimacy = Math.min(civ.legitimacy, 35);
  log(state, civ.id, `${b.name} wins: ${old} is cast down and ${civ.ruler} takes the seat.`, true);
}
function imposeAuthority(state, civ, to) { impose(state, civ, to); }

// ------------------------------------------------------------------ succession hooks
// Called by government.succeed after the new ruler is named: the politics of a succession.
export function onSuccession(state, civ, why) {
  const pol = ensurePolitics(state, civ);
  if (!pol) return '';
  if (pol.kind === 'court') {
    const heir = pol.heir; let note = '';
    if (heir && why !== 'usurped') {
      civ.ruler = regnal(civ, `${AUTHORITIES.hereditary_monarchy.title} ${heir.name}`);
      const open = openClasses(civ).filter(k => RULER_CLASS[k]);
      const pick = heir.edu && EDUCATION[heir.edu].cls.find(k => open.includes(k));
      if (pick) { civ.rulerClass = pick; note = ` Schooled in ${EDUCATION[heir.edu].label.toLowerCase()}, the new monarch rules as ${/^[aeiou]/i.test(RULER_CLASS[pick].label) ? 'an' : 'a'} ${RULER_CLASS[pick].label.toLowerCase()}.`; }
      const age = Math.floor((state.day - heir.born) / YEAR);
      if (age < 16) { civ.legitimacy = Math.max(0, civ.legitimacy - 8); for (const b of pol.blocs) b.influence = Math.min(60, b.influence + 10); note += ` The heir is only ${age}: a regency council of the great houses rules.`; }
    }
    pol.heir = newHeir(state, civ);
    if (why !== 'usurped' && !pol.strife) {
      const claimant = pol.blocs.filter(b => b.claim > 0 && b.loyalty < 35 && b.influence >= 25).sort((a, b) => b.influence - a.influence)[0];
      if (claimant) startStrife(state, civ, claimant, 'claim');
    }
    return note;
  }
  if (pol.kind === 'moot' && why !== 'usurped') {
    clanStrength(state, civ);
    const ranked = [...pol.blocs].sort((a, b) => b.influence - a.influence || (a.id < b.id ? -1 : 1));
    const strongest = ranked[0];
    if (!pol.strife && strongest.id !== pol.chief && (strongest.withdrawn || strongest.loyalty < 30) && strongest.influence >= POL.withdraw.challenge) { startStrife(state, civ, strongest, 'challenge'); return ''; }
    const chief = ranked.find(b => !b.withdrawn) || strongest;
    const changed = chief.id !== pol.chief; pol.chief = chief.id;
    return changed ? ` The Moot raises a chief of ${chief.name}.` : ` ${chief.name} keeps the chief's seat.`;
  }
  return '';
}
const NUM = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
function regnal(civ, base) {
  const used = (civ.rulers || []).filter(r => r.name === base || r.name.startsWith(base + ' ')).length;
  return used ? `${base} ${NUM[Math.min(7, used)] || used + 1}` : base;
}
// The Senate elects a consul: seats re-dealt to what the realm is now, the largest party leads.
export function holdElection(state, civ) {
  const pol = ensurePolitics(state, civ);
  seatSenate(state, civ);
  const top = [...pol.blocs].sort((a, b) => b.seats - a.seats || (a.id < b.id ? -1 : 1))[0];
  const was = pol.consul; pol.consul = top.id;
  top.loyalty = clamp(top.loyalty + 10, 0, 100);
  civ.legitimacy = clamp(Math.max(civ.legitimacy, 40 + top.seats / 2), 0, 100);
  pol.emergency = 0;
  return `The Senate is elected (${pol.blocs.map(b => `${b.name} ${b.seats}`).join(', ')}); the ${top.name} ${was === top.id ? 'keeps' : 'takes'} the consulship.`;
}

// a royal marriage between two courts: other courts' view of us (diplo.js)
export function marriageOpinion(state, civ, other) {
  const m1 = civ.pol?.heir?.match?.civ, m2 = other.pol?.heir?.match?.civ;
  return m1 === other.id || m2 === civ.id ? POL.marry.opinion : 0;
}

// ------------------------------------------------------------------ AI
// AI courts manage their blocs: estates to restless houses, the heir schooled for the realm's path,
// parties courted, feuds settled, rights to wavering clans, the host raised for war, risings met.
const EDU_FOR = { martial: 'war', industrial: 'learning', verdant: 'faith', deathly: 'learning', conventional: 'statecraft' };
export function aiPolitics(state, civ, act) {
  const pol = civ.pol;
  if (!pol || pol.kind !== polKind(civ)) return;
  const try1 = (cmd, why) => !whyNotPolitics(state, civ, cmd) && act(state, civ, { type: 'politics', ...cmd }, why);
  if (pol.strife) {
    if (try1({ action: 'crush' }, 'Crush the rising: Authority enough to break it.')) return;
    if (pol.strife.progress > 40 && try1({ action: 'negotiate' }, 'Come to terms before the rising wins.')) return;
  }
  if (pol.kind === 'court') {
    if (pol.heir && !pol.heir.edu && try1({ action: 'educate', edu: EDU_FOR[civ.path] || 'statecraft' }, 'School the heir for the realm\'s path.')) return;
    const restless = [...pol.blocs].filter(b => b.influence < POL.overmighty).sort((a, b) => a.loyalty - b.loyalty)[0]
      || [...pol.blocs].sort((a, b) => a.loyalty - b.loyalty)[0];
    if (restless.loyalty < 40 && restless.influence < POL.overmighty && civ.authority >= POL.grant.authority + 60) {
      const held = new Set(pol.blocs.flatMap(b => b.held));
      const free = settledProvinces(state, civ).find(p => p.id !== civ.capital && !held.has(p.id));
      if (free && try1({ action: 'grant', bloc: restless.id, province: free.id }, `Grant ${free.name} to ${restless.name}: the house is restless.`)) return;
    }
    if (pol.heir && pol.heir.match == null && heirAge(state, civ) >= 16) {
      if (try1({ action: 'marry', bloc: restless.id }, `Marry the heir into ${restless.name}.`)) return;
    }
    if ((civ.stock.gold < 100 || pol.blocs.some(b => b.purse >= 500)) && state.day - (pol.asked ?? -1e9) >= YEAR) {
      const rich = pol.blocs.filter(b => b.loyalty >= 50 && b.purse >= 150).sort((a, b) => b.purse - a.purse)[0];
      if (rich && try1({ action: 'contribution', bloc: rich.id }, `Ask ${rich.name} for a contribution: the treasury is low.`)) { pol.asked = state.day; return; }
    }
  } else if (pol.kind === 'senate') {
    if (atWar(state, civ) && !(pol.emergency > state.day) && !politicalGate(state, civ, { kind: 'emergency' }, false, true)) {
      if (try1({ action: 'emergency' }, 'Ask the Senate for emergency powers in war.')) return;
    }
    const sour = pol.blocs.filter(b => b.loyalty < 35 && b.seats >= 15).sort((a, b) => b.seats - a.seats)[0];
    if (sour && civ.stock.gold >= POL.winOver.base + POL.winOver.perSeat * sour.seats + 200 && try1({ action: 'winover', bloc: sour.id }, `Court the ${sour.name}: ${sour.seats} seats grow sour.`)) return;
  } else {
    if (pol.feud) { if (try1({ action: 'feud' }, 'Pay the blood-price to end the feud.')) return; }
    const sour = pol.blocs.filter(b => b.loyalty < 35).sort((a, b) => a.loyalty - b.loyalty)[0];
    if (sour && civ.unity >= POL.rights.unity + 100 && try1({ action: 'rights', bloc: sour.id }, `Grant rights to ${sour.name}: the clan wavers.`)) return;
    if (atWar(state, civ) && !politicalGate(state, civ, { kind: 'mobilise' }, false, true) && try1({ action: 'host' }, 'Raise the war host.')) return;
    if (civ.stock.gold >= 600 && try1({ action: 'spoils' }, 'Share the spoils of war.')) return;
    if ((civ.stock.gold < 100 || pol.blocs.some(b => b.purse >= 500)) && state.day - (pol.asked ?? -1e9) >= YEAR) {
      const rich = pol.blocs.filter(b => b.loyalty >= 50 && b.purse >= 150).sort((a, b) => b.purse - a.purse)[0];
      if (rich && try1({ action: 'contribution', bloc: rich.id }, `Ask ${rich.name} for a contribution.`)) { pol.asked = state.day; return; }
    }
  }
}
export { TRAIT_LABEL, SENATE };
