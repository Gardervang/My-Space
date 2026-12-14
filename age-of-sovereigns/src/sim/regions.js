// ASP-12 · Regional governors and autonomy. A realm that grows past a handful of provinces is ruled
// from far away: land more than REGION.reach steps (through the realm's own provinces) from the seat
// that rules it holds less firmly and its towns grumble. A realm of REGION.minProvs provinces may
// raise regional capitals (districts): a town at least REGION.seatDist steps from the capital and from
// every other seat, which then rules the provinces nearer to it than to any other seat.
//
// Each district may have a governor, appointed from three candidates: ability (1–5) strengthens
// control and taxes in the district; ambition (1–5) makes the governor's power grow and loyalty thin.
// The crown sets the district's autonomy: direct rule, chartered (less tax, firmer hold, content
// towns) or self-rule (more of each, and the governor's power grows faster).
// A district has an interest from what it is (a border march wants protection, a port wants peace,
// a land of another faith wants tolerance, farmland wants a light hand) and is content or not.
// Contentment feeds the governor's loyalty. A governor with 60+ power and loyalty under 35 is
// overmighty: the governor withholds half the district's taxes, and when the ruler dies may claim the
// throne (taking it if that power exceeds the realm's legitimacy). Under 15 loyalty comes open
// defiance: the district pays nothing and slips. The crown may concede (self-rule, a gift), or bring
// an army to the seat large enough to make an arrest; left alone for REGION.riseDays the seat breaks
// away as a free city, which the realm may later win back by favour or by force.
// State: civ.districts [{ id, seat, founded, autonomy, gov, cands, content, rising, honoured }]
// gov { name, ability, ambition, loyalty, power, since, overmighty }.
import { MINOR_KINDS, ANCESTRIES, AUTHORITIES } from './data.js';
import { post, log } from './sim.js';
import { chronicle } from './legacy.js';
import { rand } from './rng.js';
import { majority } from './faith.js';

export const REGION = {
  minProvs: 8, perDistrict: 6, seatDist: 3, reach: 2,
  remoteControl: 8, remoteControlMax: 32, remoteMood: 2, remoteMoodMax: 6,
  found: { gold: 150, authority: 40 }, appoint: { gold: 40, authority: 10 },
  dismiss: { authority: 10 }, honour: { gold: 50, loyalty: 15, every: 360 },
  revoke: { loyalty: 20, authority: 25 },
  overmighty: { power: 60, loyalty: 35, recover: 45, withhold: 50 },
  rising: { loyalty: 15, control: 25, mood: 5, menPerPower: 30 },
  riseDays: 3 * 360,
  ability: { control: 3, tax: 3, mid: 2.5 }, salary: { base: 2, perAbility: 1 }, // a governor's pay, per month
};
export const AUTONOMY = [
  { label: 'Direct rule', tax: 0, control: 0, mood: 0, power: 0, content: 0 },
  { label: 'Chartered', tax: -15, control: 10, mood: 2, power: 15, content: 12 },
  { label: 'Self-rule', tax: -35, control: 20, mood: 4, power: 30, content: 24 },
];
export const INTERESTS = {
  border: { label: 'a border march', want: 'protection: an army of the crown within it, or five years without war' },
  port: { label: 'a port', want: 'peace, so its ships may sail' },
  faith: { label: 'a land of another faith', want: 'tolerance: the realm\'s faith policy tolerant or secular' },
  land: { label: 'farmland', want: 'a light hand: chartered or self-rule, or towns content (55+)' },
};

export const districtsOf = (civ) => (civ.districts ||= []);
export const districtById = (civ, id) => districtsOf(civ).find(d => d.id === id) || null;

// ---------------------------------------------------------------- the layout of a realm
// steps from each owned province to the nearest seat, through the realm's own provinces
const cache = new WeakMap();
export function layout(state, civ) {
  const ds = districtsOf(civ);
  const sig = `${state.day}|${ds.map(d => d.seat).join(',')}|${civ.capital}`;
  const hit = cache.get(civ);
  if (hit && hit.sig === sig) return hit.L;
  const of = new Map(), q = [];
  const seats = [{ d: 0, seat: civ.capital }, ...ds.map(d => ({ d: d.id, seat: d.seat }))];
  for (const s of seats) {
    const p = state.provinces[s.seat];
    if (!p || p.owner !== civ.id || of.has(s.seat)) continue;
    of.set(s.seat, { d: s.d, hops: 0 }); q.push(s.seat);
  }
  for (let i = 0; i < q.length; i++) {
    const cur = of.get(q[i]);
    for (const n of state.provinces[q[i]].neighbors) {
      if (of.has(n) || state.provinces[n].owner !== civ.id) continue;
      of.set(n, { d: cur.d, hops: cur.hops + 1 }); q.push(n);
    }
  }
  const L = { of, provs: state.provinces.filter(p => p.owner === civ.id).length };
  cache.set(civ, { sig, L });
  return L;
}
// unreached (an exclave) counts as far away
const where = (state, civ, pid) => layout(state, civ).of.get(pid) || { d: 0, hops: REGION.reach + 4 };
export const districtOf = (state, civ, pid) => { const w = where(state, civ, pid); return w.d ? districtById(civ, w.d) : null; };
export const provincesOf = (state, civ, d) => state.provinces.filter(p => p.owner === civ.id && where(state, civ, p.id).d === d.id);
export const remoteness = (state, civ, pid) => Math.max(0, where(state, civ, pid).hops - REGION.reach);
export const maxDistricts = (state, civ) => (layout(state, civ).provs >= REGION.minProvs ? Math.floor(layout(state, civ).provs / REGION.perDistrict) : 0);

// ---------------------------------------------------------------- effects on provinces
export function regionControl(state, civ, p) {
  let v = -Math.min(REGION.remoteControlMax, remoteness(state, civ, p.id) * REGION.remoteControl);
  const d = districtOf(state, civ, p.id);
  if (d) {
    v += AUTONOMY[d.autonomy].control;
    if (d.gov && !d.rising) v += Math.round((d.gov.ability - REGION.ability.mid) * REGION.ability.control);
    if (d.rising) v -= REGION.rising.control;
  }
  return v;
}
export function regionMood(state, civ, p) {
  let v = -Math.min(REGION.remoteMoodMax, remoteness(state, civ, p.id) * REGION.remoteMood);
  const d = districtOf(state, civ, p.id);
  if (d) { v += AUTONOMY[d.autonomy].mood; if (d.rising) v -= REGION.rising.mood; }
  return v;
}
// percent added to the tax of a province (negative: kept in the district)
export function regionTax(state, civ, pid) {
  const d = districtOf(state, civ, pid);
  if (!d) return 0;
  if (d.rising) return -100;
  let v = AUTONOMY[d.autonomy].tax;
  if (d.gov) v += Math.round((d.gov.ability - REGION.ability.mid) * REGION.ability.tax) - (d.gov.overmighty ? REGION.overmighty.withhold : 0);
  return Math.max(-100, v);
}

// ---------------------------------------------------------------- founding a regional capital
export function whyNotFound(state, civ, pid) {
  const p = state.provinces[pid];
  if (!p || p.owner !== civ.id) return 'Not your province';
  if (!p.settlement) return 'A regional capital must be a town';
  if (pid === civ.capital) return 'The capital already rules its own lands';
  if (districtsOf(civ).some(d => d.seat === pid)) return 'Already a regional capital';
  const L = layout(state, civ);
  if (L.provs < REGION.minProvs) return `The realm needs ${REGION.minProvs} provinces before it is ruled by regions (has ${L.provs})`;
  if (districtsOf(civ).length >= maxDistricts(state, civ)) return `A realm of ${L.provs} provinces may have ${maxDistricts(state, civ)} regional capital${maxDistricts(state, civ) === 1 ? '' : 's'} (one per ${REGION.perDistrict})`;
  const h = where(state, civ, pid).hops;
  if (h < REGION.seatDist) return `Too near its seat (${h} steps; needs ${REGION.seatDist})`;
  if (civ.stock.gold < REGION.found.gold) return `Needs ${REGION.found.gold} gold`;
  if (civ.authority < REGION.found.authority) return `Needs ${REGION.found.authority} Authority`;
  return null;
}
export function foundDistrict(state, civ, pid) {
  const why = whyNotFound(state, civ, pid); if (why) return why;
  post(civ, 'gold', -REGION.found.gold, 'regions');
  post(civ, 'authority', -REGION.found.authority, 'regions');
  civ.districtSeq = (civ.districtSeq || 0) + 1;
  const d = { id: civ.districtSeq, seat: pid, founded: state.day, autonomy: 0, gov: null, cands: null, content: 50, rising: null, honoured: -9999 };
  districtsOf(civ).push(d);
  d.interest = interestOf(state, civ, d);
  log(state, civ.id, `${state.provinces[pid].name} is made a regional capital: ${provincesOf(state, civ, d).length} provinces are ruled from it.`, true);
  chronicle(state, civ, 'region', `The Province of ${state.provinces[pid].name}`, `${civ.short} raises ${state.provinces[pid].name} to a regional capital.`, { prov: pid });
  return null;
}
export const districtName = (state, d) => state.provinces[d.seat]?.name || 'a lost seat';
export function abolish(state, civ, d, why = null) {
  civ.districts = districtsOf(civ).filter(x => x !== d);
  if (why) log(state, civ.id, why, true);
}

// ---------------------------------------------------------------- governors
function candidate(state, civ, d, k) {
  const r = (s) => rand(state, `gov:${civ.id}:${d.id}:${state.day}:${k}:${s}`);
  const N = (ANCESTRIES[civ.ancestry] || ANCESTRIES.human).names;
  const first = N.first[Math.floor(r('f') * N.first.length)], last = N.last[Math.floor(r('l') * N.last.length)];
  return { name: `${first} ${last}`, ability: 1 + Math.floor(r('a') * 5), ambition: 1 + Math.floor(r('m') * 5) };
}
export function candidates(state, civ, d) {
  if (!d.cands) d.cands = [0, 1, 2].map(k => candidate(state, civ, d, k));
  return d.cands;
}
export function whyNotAppoint(state, civ, d, i) {
  if (!d) return 'No such region';
  if (d.gov) return 'The region already has a governor';
  if (d.rising) return 'The region is in revolt';
  if (!candidates(state, civ, d)[i]) return 'No such candidate';
  if (civ.stock.gold < REGION.appoint.gold) return `Needs ${REGION.appoint.gold} gold`;
  if (civ.authority < REGION.appoint.authority) return `Needs ${REGION.appoint.authority} Authority`;
  return null;
}
export function appoint(state, civ, d, i) {
  const why = whyNotAppoint(state, civ, d, i); if (why) return why;
  post(civ, 'gold', -REGION.appoint.gold, 'regions');
  post(civ, 'authority', -REGION.appoint.authority, 'regions');
  const c = candidates(state, civ, d)[i];
  d.gov = { ...c, loyalty: 65, power: 10 + c.ambition * 2, since: state.day, overmighty: false };
  d.cands = null;
  log(state, civ.id, `${c.name} is appointed governor of ${districtName(state, d)} (ability ${c.ability}, ambition ${c.ambition}).`);
  return null;
}
export function whyNotDismiss(state, civ, d) {
  if (!d?.gov) return 'No governor to dismiss';
  if (d.rising) return 'The governor has risen against the crown: concede, or make an arrest';
  const cost = dismissCost(d);
  if (civ.authority < cost) return `Needs ${cost} Authority`;
  return null;
}
export const salaryOf = (g) => (g ? REGION.salary.base + g.ability * REGION.salary.perAbility : 0);
export const dismissCost = (d) => REGION.dismiss.authority + Math.round((d.gov?.power || 0) / 2);
// a dismissal of an overmighty governor is refused: a rising follows instead
export function dismiss(state, civ, d) {
  const why = whyNotDismiss(state, civ, d); if (why) return why;
  post(civ, 'authority', -dismissCost(d), 'regions');
  if (d.gov.overmighty) { rise(state, civ, d, 'refuses to be dismissed'); return null; }
  log(state, civ.id, `${d.gov.name} is dismissed as governor of ${districtName(state, d)}.`);
  d.gov = null; d.cands = null;
  return null;
}
export function whyNotHonour(state, civ, d) {
  if (!d?.gov) return 'No governor';
  if (d.rising) return 'The governor has risen against the crown';
  if (state.day - (d.honoured ?? -9999) < REGION.honour.every) return 'Honoured within the year';
  const g = honourCost(d);
  if (civ.stock.gold < g) return `Needs ${g} gold`;
  return null;
}
export const honourCost = (d) => REGION.honour.gold + Math.round(d.gov?.power || 0);
export function honour(state, civ, d) {
  const why = whyNotHonour(state, civ, d); if (why) return why;
  post(civ, 'gold', -honourCost(d), 'regions');
  d.gov.loyalty = Math.min(100, d.gov.loyalty + REGION.honour.loyalty);
  d.honoured = state.day;
  log(state, civ.id, `${d.gov.name} of ${districtName(state, d)} is honoured at court (+${REGION.honour.loyalty} loyalty).`);
  return null;
}
export function whyNotAutonomy(state, civ, d, level) {
  if (!d) return 'No such region';
  if (!AUTONOMY[level]) return 'No such level';
  if (level === d.autonomy) return 'Already so';
  if (d.rising) return 'The region is in revolt: concede to grant self-rule';
  if (level < d.autonomy && civ.authority < REGION.revoke.authority) return `Taking back rights needs ${REGION.revoke.authority} Authority`;
  return null;
}
export function setAutonomy(state, civ, d, level) {
  const why = whyNotAutonomy(state, civ, d, level); if (why) return why;
  if (level < d.autonomy) {
    post(civ, 'authority', -REGION.revoke.authority, 'regions');
    if (d.gov) d.gov.loyalty = Math.max(0, d.gov.loyalty - REGION.revoke.loyalty);
    d.content = Math.max(0, d.content - REGION.revoke.loyalty);
  }
  d.autonomy = level;
  log(state, civ.id, `${districtName(state, d)} is now under ${AUTONOMY[level].label.toLowerCase()}.`);
  return null;
}

// ---------------------------------------------------------------- risings
function rise(state, civ, d, how) {
  d.rising = { since: state.day };
  log(state, civ.id, `${d.gov.name}, governor of ${districtName(state, d)}, ${how} and raises a banner of revolt: the region pays nothing to the crown.`, true);
  chronicle(state, civ, 'region', `The Rising of ${d.gov.name}`, `${d.gov.name} of ${districtName(state, d)} defies ${civ.ruler || 'the crown'}.`, { prov: d.seat });
}
export function whyNotConcede(state, civ, d) {
  if (!d?.rising) return 'The region is not in revolt';
  const g = honourCost(d);
  if (civ.stock.gold < g) return `Needs ${g} gold`;
  return null;
}
export function concede(state, civ, d) {
  const why = whyNotConcede(state, civ, d); if (why) return why;
  post(civ, 'gold', -honourCost(d), 'regions');
  d.rising = null; d.autonomy = AUTONOMY.length - 1;
  d.gov.loyalty = REGION.overmighty.recover; d.gov.overmighty = false; d.gov.power = Math.max(0, d.gov.power - 10);
  civ.legitimacy = Math.max(0, civ.legitimacy - 5);
  log(state, civ.id, `The crown yields to ${d.gov.name}: ${districtName(state, d)} is granted self-rule (−5 legitimacy).`, true);
  return null;
}
export const arrestMen = (d) => Math.round((d.gov?.power || 0) * REGION.rising.menPerPower);
const menAtSeat = (state, civ, d) => state.armies.filter(a => a.civ === civ.id && a.prov === d.seat).reduce((s, a) => s + a.men, 0);
export function whyNotSuppress(state, civ, d) {
  if (!d?.rising) return 'The region is not in revolt';
  const men = menAtSeat(state, civ, d), need = arrestMen(d);
  if (men < need) return `Needs ${need.toLocaleString('en')} soldiers at ${districtName(state, d)} to arrest the governor (${men.toLocaleString('en')} there)`;
  return null;
}
export function suppress(state, civ, d) {
  const why = whyNotSuppress(state, civ, d); if (why) return why;
  const name = d.gov.name;
  d.rising = null; d.gov = null; d.cands = null; d.content = Math.max(0, d.content - 15);
  civ.legitimacy = Math.min(100, civ.legitimacy + 3);
  log(state, civ.id, `The crown's soldiers take ${name} at ${districtName(state, d)}: the rising is over.`, true);
  chronicle(state, civ, 'region', `The Fall of ${name}`, `${name}'s rising at ${districtName(state, d)} is ended by the sword.`, { prov: d.seat });
  return null;
}
// the seat breaks away as a free city
function secede(state, civ, d) {
  const p = state.provinces[d.seat], name = d.gov.name;
  const pop = Math.round(p.pop?.civilians || 0);
  abolish(state, civ, d);
  if (!(civ.lost ||= []).includes(p.id)) civ.lost.push(p.id);
  civ.stats.popOut = (civ.stats.popOut || 0) + pop;
  p.owner = null; p.control = 0; p.occupier = null; p.siege = null;
  p.settlement = null; delete p.hh;
  if (p.pop) {
    // the free city keeps none of the crown's reanimated: they leave the realm's books as ceded
    civ.stats.undeadOut = (civ.stats.undeadOut || 0) + (p.pop.undead || 0);
    p.pop.civilians = 0; p.pop.frac = 0; p.pop.undead = 0; p.pop.ufrac = 0; p.pop.bound = 0; p.pop.boundBase = 0;
  }
  const D = MINOR_KINDS.free_city;
  state.minors ||= [];
  const m = { id: state.nextId++, kind: 'free_city', name: D.name(p.name), prov: p.id, pop: Math.max(D.pop[0], pop), guard: D.guard, inf: { [civ.id]: 0 }, patron: null, quest: null, nextQuest: state.day + 360, from: civ.id };
  p.minor = m.id;
  state.minors.push(m);
  log(state, civ.id, `${p.name} breaks away under ${name}: it is now the ${m.name}.`, true);
  chronicle(state, civ, 'region', `The Loss of ${p.name}`, `${name}'s rising ends in secession: ${p.name} becomes the ${m.name}.`, { prov: p.id });
  for (const o of state.civs) if (o.id !== civ.id && !o.fallen) log(state, o.id, `${p.name} has broken away from ${civ.short} as the ${m.name}.`);
}

// ---------------------------------------------------------------- the throne
// called at a succession, after the heir is named: an overmighty governor may take the crown
export function claimThrone(state, civ) {
  const ds = districtsOf(civ).filter(d => d.gov?.overmighty && !d.rising).sort((a, b) => b.gov.power - a.gov.power);
  const d = ds[0];
  if (!d) return '';
  const g = d.gov;
  if (g.power > civ.legitimacy) {
    const A = AUTHORITIES[civ.authorityType || 'hereditary_monarchy'];
    civ.ruler = `${A?.title || 'King'} ${g.name.split(' ')[0]}`;
    civ.usurper = { name: g.name, from: districtName(state, d), day: state.day };
    civ.legitimacy = Math.max(0, Math.min(civ.legitimacy, 40) - 5);
    d.gov = null; d.cands = null;
    for (const o of districtsOf(civ)) if (o.gov) o.gov.loyalty = Math.max(0, o.gov.loyalty - 10);
    chronicle(state, civ, 'succession', `The Usurpation of ${g.name}`, `${g.name}, governor of ${districtName(state, d)}, seizes the throne (power ${Math.round(g.power)} against legitimacy ${Math.round(civ.legitimacy)}).`, { prov: d.seat });
    return ` ${g.name}, governor of ${districtName(state, d)}, seizes the throne and reigns as ${civ.ruler}.`;
  }
  g.loyalty = Math.max(0, g.loyalty - 10);
  civ.legitimacy = Math.max(0, civ.legitimacy - 5);
  return ` ${g.name} of ${districtName(state, d)} presses a claim, but the court holds (−5 legitimacy).`;
}

// ---------------------------------------------------------------- what a region wants
export function interestOf(state, civ, d) {
  const seat = state.provinces[d.seat];
  const foreign = (p) => p.neighbors.some(n => { const o = state.provinces[n].owner; return o != null && o !== civ.id; });
  if (seat.settlement && majority(seat.faith) && majority(seat.faith) !== civ.faith) return 'faith';
  if (foreign(seat) || seat.neighbors.some(n => state.provinces[n].owner === civ.id && foreign(state.provinces[n]))) return 'border';
  if (seat.coastal || seat.seas?.length) return 'port';
  return 'land';
}
const atWar = (state, civ) => state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id)));
const lastWar = (state, civ) => Math.max(-99999, ...state.wars.filter(w => w.att.includes(civ.id) || w.def.includes(civ.id)).map(w => w.ended ?? state.day));
export function interestMet(state, civ, d) {
  const ps = provincesOf(state, civ, d);
  switch (d.interest) {
    case 'border': return state.armies.some(a => a.civ === civ.id && ps.some(p => p.id === a.prov)) || state.day - lastWar(state, civ) > 5 * 360;
    case 'port': return !atWar(state, civ);
    case 'faith': return civ.faithPolicy === 'tolerant' || civ.faithPolicy === 'secular';
    default: {
      if (d.autonomy >= 1) return true;
      const towns = ps.filter(p => p.settlement);
      return towns.length > 0 && towns.reduce((s, p) => s + (p.happiness || 0), 0) / towns.length >= 55;
    }
  }
}

// ---------------------------------------------------------------- the month
const toward = (v, t, step) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step));
export function monthlyRegions(state) {
  for (const civ of state.civs) {
    if (civ.fallen || !civ.districts?.length) continue;
    const total = state.provinces.filter(p => p.owner === civ.id && p.settlement).reduce((s, p) => s + (p.pop?.civilians || 0), 0) || 1;
    for (const d of [...civ.districts]) {
      const seat = state.provinces[d.seat];
      if (!seat || seat.owner !== civ.id || !seat.settlement) { abolish(state, civ, d, `The regional capital at ${seat?.name || '?'} is lost; its lands return to the crown.`); continue; }
      d.interest = interestOf(state, civ, d);
      const met = interestMet(state, civ, d);
      const ps = provincesOf(state, civ, d);
      const share = ps.filter(p => p.settlement).reduce((s, p) => s + (p.pop?.civilians || 0), 0) / total;
      d.content = toward(d.content, Math.max(0, Math.min(100, 50 + AUTONOMY[d.autonomy].content + (met ? 15 : -15) + (d.gov ? (d.gov.ability - 3) * 4 : 0))), 2);
      const g = d.gov;
      if (!g) continue;
      if (!d.rising) { // the governor's pay; unpaid, loyalty slips
        const pay = salaryOf(g);
        if (civ.stock.gold >= pay) post(civ, 'gold', -pay, 'governors'); else g.loyalty = Math.max(0, g.loyalty - 2);
      }
      const pT = Math.min(100, 15 + g.ambition * 8 + AUTONOMY[d.autonomy].power + share * 40 + Math.min(15, (state.day - g.since) / 360));
      g.power = toward(g.power, pT, 1);
      const lT = Math.max(0, Math.min(100, 55 + (d.content - 50) / 2 - g.ambition * 6 + (civ.legitimacy - 50) / 4));
      g.loyalty = toward(g.loyalty, lT, 1);
      if (!g.overmighty && g.power >= REGION.overmighty.power && g.loyalty < REGION.overmighty.loyalty) {
        g.overmighty = true;
        log(state, civ.id, `${g.name}, governor of ${districtName(state, d)}, has grown overmighty: keeping half the region's taxes and looking to the throne.`, true);
        chronicle(state, civ, 'region', `The Overmighty ${g.name}`, `${g.name} of ${districtName(state, d)} grows too strong for the crown (power ${Math.round(g.power)}, loyalty ${Math.round(g.loyalty)}).`, { prov: d.seat });
      } else if (g.overmighty && !d.rising && g.loyalty >= REGION.overmighty.recover) {
        g.overmighty = false;
        log(state, civ.id, `${g.name} of ${districtName(state, d)} is reconciled to the crown.`);
      }
      if (g.overmighty && !d.rising && g.loyalty < REGION.rising.loyalty) rise(state, civ, d, 'breaks with the crown');
      if (d.rising && state.day - d.rising.since >= REGION.riseDays) secede(state, civ, d);
    }
  }
}

// ---------------------------------------------------------------- the AI
export function aiRegions(state, civ, act) {
  if ((Math.floor(state.day / 30) + civ.id) % 3) return; // a look at the regions each season
  const go = (cmd, why) => act(state, civ, { type: 'region', ...cmd }, why);
  const ds = districtsOf(civ);
  // found where the realm is most remote
  if (ds.length < maxDistricts(state, civ) && civ.stock.gold >= REGION.found.gold + 100 && civ.authority >= REGION.found.authority + 20) {
    const best = state.provinces.filter(p => p.owner === civ.id && p.settlement && !whyNotFound(state, civ, p.id))
      .map(p => ({ p, v: state.provinces.filter(q => q.owner === civ.id && remoteness(state, civ, q.id) > 0 && q.neighbors.concat(q.id).some(n => n === p.id || state.provinces[n].neighbors.includes(p.id))).length }))
      .sort((a, b) => b.v - a.v)[0];
    if (best && best.v > 0) go({ action: 'found', prov: best.p.id }, `Raise ${best.p.name} to a regional capital: ${best.v} provinces lie far from any seat.`);
  }
  for (const d of districtsOf(civ)) {
    if (d.rising) {
      if (!whyNotSuppress(state, civ, d)) go({ action: 'suppress', district: d.id }, `Arrest the rebel governor of ${districtName(state, d)}.`);
      else if (!whyNotConcede(state, civ, d)) go({ action: 'concede', district: d.id }, `Yield self-rule to ${districtName(state, d)} rather than lose it.`);
      continue;
    }
    if (!d.gov) {
      const cs = candidates(state, civ, d);
      const i = cs.map((c, k) => [c.ability * 2 - c.ambition, k]).sort((a, b) => b[0] - a[0])[0][1];
      if (!whyNotAppoint(state, civ, d, i)) go({ action: 'appoint', district: d.id, i }, `Appoint ${cs[i].name} governor of ${districtName(state, d)}.`);
      continue;
    }
    if (d.gov.loyalty < 45 && !whyNotHonour(state, civ, d) && civ.stock.gold > honourCost(d) + 80) go({ action: 'honour', district: d.id }, `Honour ${d.gov.name}, whose loyalty wavers.`);
    else if (d.content < 35 && d.autonomy < AUTONOMY.length - 1 && !d.gov.overmighty) go({ action: 'autonomy', district: d.id, level: d.autonomy + 1 }, `Grant ${districtName(state, d)} more of its own rule: it is discontent.`);
  }
}

// ---------------------------------------------------------------- the command
export function regionCommand(state, civ, cmd) {
  if (cmd.action === 'found') return foundDistrict(state, civ, cmd.prov);
  const d = districtById(civ, cmd.district);
  if (!d) return 'No such region';
  switch (cmd.action) {
    case 'appoint': return appoint(state, civ, d, cmd.i);
    case 'dismiss': return dismiss(state, civ, d);
    case 'honour': return honour(state, civ, d);
    case 'autonomy': return setAutonomy(state, civ, d, cmd.level);
    case 'concede': return concede(state, civ, d);
    case 'suppress': return suppress(state, civ, d);
    case 'abolish': {
      if (d.rising) return 'The region is in revolt';
      if (d.gov && civ.authority < dismissCost(d)) return `Needs ${dismissCost(d)} Authority to send the governor home`;
      if (d.gov) post(civ, 'authority', -dismissCost(d), 'regions');
      abolish(state, civ, d, `${districtName(state, d)} is no longer a regional capital.`);
      return null;
    }
    default: return 'Unknown action';
  }
}
