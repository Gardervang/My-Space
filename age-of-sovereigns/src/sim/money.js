// NOD-01, fourth slice: households and institutions hold money of their own. The treasury is
// not the wealth of the realm. Each town's households keep a purse: they earn wages from work
// (and a living from their own plots and crafts when idle), pay the town's taxes out of it,
// pay their dues to the realm's institutions, keep a reserve, and with what is left fund
// buildings their town needs, buying the materials from the realm's stores. What households
// build is theirs: they pay its upkeep. Every payment has its counter-entry: wages are the
// one recorded source of household money (the value of the month's work), construction and
// upkeep the recorded sinks; taxes, dues and purchases move money between holders.
import { ECON, BUILDINGS, MARKET, TIERS, INSTITUTIONS } from './data.js';
import { post, log, productivity, whyNotBuild, whyNotUpgrade, buildCost, workers, jobs, slotsUsed, staffing } from './sim.js';
import { buildDays } from './institutions.js';
import { shortage } from './supply.js';
import { priceOf } from './prices.js';



export const MONEY = {
  wageShare: 1.25,      // a worker's wage carries the tax due on a person, and a quarter more
  idleShare: 0.85,      // the idle live from their own plots and crafts: this share of a wage
  hungerCut: 0.5,       // a hungry town earns less: at no food, half its wages
  reserveMonths: 6,     // households keep this many months of taxes before they invest
  poorHappiness: 5,     // a town that cannot pay its taxes is poor (and unhappy)
  comfortMonths: 24,    // savings beyond this many months of taxes...
  comfortShare: 0.05,   // ...are spent on comfort, this share a month (a recorded sink)
  comfortHappiness: 2,  // and a comfortable town is a little happier
  comfortGoods: 0.6,    // this share of comfort spending buys goods from the realm's stores, at the local price
  privateSale: 0.5,     // the crown buys what townsfolk-owned buildings make at this share of the local price
  guildWage: { share: 0.1, premium: 0.25 }, // a guild pays its workers up to a quarter more, from up to a tenth of its treasury a month
};
const wageRate = (p, taxMult = 1) => ECON.taxPerCivilian / ECON.workerShare * MONEY.wageShare * productivity(p) * Math.max(1, taxMult);
// who employs a building's workers: an institution of its trade, the townsfolk who own it, or the crown
export function employerOf(civ, b) {
  if (b.private) return 'townsfolk';
  for (const id of Object.keys(INSTITUTIONS)) {
    const i = civ.institutions?.[id];
    if (i && !i.autonomy && INSTITUTIONS[id].buildings.includes(b.type)) return id;
  }
  return 'crown';
}
// the town's workers by employer, and the idle
export function employersOf(civ, p) {
  const out = { crown: 0, townsfolk: 0, idle: 0 };
  if (!p.settlement) return out;
  const st = staffing(p);
  let used = 0;
  for (const b of p.settlement.buildings) {
    const n = Math.round((st.get(b.id) ?? 0) * (BUILDINGS[b.type].jobs || 0));
    if (!n) continue;
    const e = employerOf(civ, b);
    out[e] = (out[e] || 0) + n; used += n;
  }
  out.idle = Math.max(0, workers(p) - used);
  return out;
}
export const PRIVATE = {
  allowed: { label: 'Townsfolk may build', desc: 'Households that have saved beyond their reserve fund buildings their town needs (farms, wells, workshops, temples), buying the materials from the realm at merchant reference prices. They own what they build and pay its upkeep.' },
  forbidden: { label: 'Building is the crown\'s alone', desc: 'Only the court builds. Households keep their savings.' },
};
const r2 = (x) => Math.round(x * 100) / 100;

// what a town's households earn this month (before taxes)
export function wagesOf(p, taxMult, food = 1) {
  const living = Math.floor(p.pop.civilians * ECON.workerShare);
  const employed = Math.max(0, Math.min(living, jobs(p) - (p.pop.undead || 0)));
  const idle = living - employed;
  const rate = wageRate(p, taxMult);
  return r2((employed + idle * MONEY.idleShare) * rate * (1 - MONEY.hungerCut * (1 - food)));
}

// Called from the treasury step for each town the realm holds: households earn, then pay
// what they owe. Returns the tax actually paid.
export function householdsPayTax(civ, p, due, taxMult, food) {
  const earned = wagesOf(p, taxMult, food);
  p.purse = r2((p.purse || 0) + earned);
  const paid = r2(Math.min(due, p.purse));
  p.purse = r2(p.purse - paid);
  // savings far beyond any need go on comfort: better food, clothes, feasts
  const spare = p.purse - MONEY.comfortMonths * due;
  const comfort = spare > 1 ? r2(spare * MONEY.comfortShare) : 0;
  p.purse = r2(p.purse - comfort);
  // part of it buys goods from the realm's stores, at the realm's price
  let goods = 0;
  if (comfort > 0 && p.occupier == null) {
    const pr = priceOf(civ, 'civgoods');
    const q = Math.floor(Math.min(comfort * MONEY.comfortGoods / pr, (civ.stock.civgoods || 0) * 0.05) * 100) / 100;
    if (q > 0) { post(civ, 'civgoods', -q, 'sold to townsfolk'); goods = r2(q * pr); post(civ, 'gold', goods, 'sales to townsfolk'); }
  }
  const sale = civ.money.sales?.[p.id] || 0;
  p.hh = { earned, due: r2(due), paid, poor: paid < due - 0.01, upkeep: 0, dues: 0, comfort, goods, sale, guild: 0 };
  const M = civ.money;
  M.earned += earned; M.taxDue += due; M.taxPaid += paid; M.comfort = r2((M.comfort || 0) + comfort); M.goods = r2((M.goods || 0) + goods); if (p.hh.poor) M.poor.push(p.id);
  return paid;
}

// Households of the realm's free towns pay a sum together (dues): each in proportion to its purse.
export function householdsPay(state, civ, amt) {
  const towns = state.provinces.filter(p => p.owner === civ.id && p.settlement && p.occupier == null && (p.purse || 0) > 0).sort((a, b) => a.id - b.id);
  const total = towns.reduce((s, p) => s + p.purse, 0);
  if (total <= 0 || amt <= 0) return 0;
  const want = Math.min(amt, total);
  let paid = 0;
  for (const p of towns) {
    const k = Math.min(p.purse, Math.floor(want * p.purse / total * 100) / 100);
    p.purse = r2(p.purse - k); paid = r2(paid + k);
    if (p.hh) p.hh.dues = r2((p.hh.dues || 0) + k);
  }
  if (civ.money) civ.money.dues = r2((civ.money.dues || 0) + paid);
  return paid;
}

export function startMoneyMonth(state, civ) {
  civ.money = { day: state.day, earned: 0, taxDue: 0, taxPaid: 0, dues: 0, upkeep: 0, upkeepState: 0, invested: 0, sold: 0, built: [], poor: [], made: {}, sales: {}, bought: 0, owed: 0, guild: {} };
}
// what a townsfolk-owned building made this month (recorded during production)
export function privateMade(civ, p, k, q) {
  if (!MARKET.ref[k] || q <= 0) return;
  const m = (civ.money.made[p.id] ||= {});
  m[k] = (m[k] || 0) + q;
}
// The crown buys it, at half the local price: gold from the treasury into the owners' purse.
// What it cannot pay, it owes no more: the owners are left short (and remember it).
export function buyFromTownsfolk(state, civ) {
  const M = civ.money;
  for (const pid of Object.keys(M.made).map(Number).sort((a, b) => a - b)) {
    let v = 0;
    for (const k in M.made[pid]) v += M.made[pid][k] * priceOf(civ, k) * MONEY.privateSale;
    v = r2(v);
    const pay = r2(Math.min(v, Math.max(0, civ.stock.gold)));
    if (pay > 0) post(civ, 'gold', -pay, 'bought from townsfolk');
    const p = state.provinces[pid]; p.purse = r2((p.purse || 0) + pay);
    M.sales[pid] = pay; M.bought = r2(M.bought + pay); M.owed = r2(M.owed + v - pay);
  }
}
// Guilds and orders pay those who work in their trades a premium from their treasury.
export function guildWages(state, civ, id, i) {
  const types = INSTITUTIONS[id].buildings;
  const towns = state.provinces.filter(p => p.owner === civ.id && p.settlement && p.occupier == null).sort((a, b) => a.id - b.id);
  const per = [];
  let total = 0;
  for (const p of towns) {
    const st = staffing(p);
    const n = p.settlement.buildings.filter(b => types.includes(b.type) && !b.private).reduce((s, b) => s + (st.get(b.id) ?? 0) * (BUILDINGS[b.type].jobs || 0), 0);
    if (n > 0) { const w = n * wageRate(p) * MONEY.guildWage.premium; per.push([p, w]); total += w; }
  }
  const budget = Math.min(total, i.treasury * MONEY.guildWage.share);
  if (budget < 0.01) return 0;
  let paid = 0;
  for (const [p, w] of per) {
    const k = Math.floor(budget * w / total * 100) / 100;
    p.purse = r2((p.purse || 0) + k); paid = r2(paid + k);
    if (p.hh) p.hh.guild = r2((p.hh.guild || 0) + k);
  }
  i.treasury = r2(i.treasury - paid);
  if (civ.money) civ.money.guild[id] = paid;
  return paid;
}

// The upkeep of what households own comes from their purse; what they cannot pay, the state does.
export function privateUpkeep(civ, provs, rate) {
  let state = 0;
  for (const p of provs) {
    const due = p.settlement.buildings.filter(b => b.private).reduce((s, b) => s + BUILDINGS[b.type].upkeep, 0) * rate;
    if (!due) continue;
    const paid = r2(Math.min(due, p.purse || 0));
    p.purse = r2((p.purse || 0) - paid);
    if (p.hh) p.hh.upkeep = paid;
    civ.money.upkeep = r2(civ.money.upkeep + paid);
    state += due - paid;
  }
  civ.money.upkeepState = r2(state);
  return r2(state);
}

// what a town's households would build: what they lack most
function wishes(state, civ, p) {
  const out = [];
  const w = p.water;
  if (w && w.fH != null && (w.fH < 0.999 || w.fI < 0.9)) out.push('well');
  if (shortage(civ, p.id)) out.push('farm');
  if ((civ.lastMonth?.cgFulfil ?? 1) < 0.95) out.push('workshop');
  if ((p.happiness ?? 50) < 55 && !p.settlement.buildings.some(b => b.type === 'temple')) out.push('temple');
  if (!out.includes('farm') && (civ.lastMonth?.foodFulfil ?? 1) < 1) out.push('farm');
  // and, with hands to spare, the trades a town lives by
  if (!p.settlement.buildings.some(b => b.type === 'workshop') && !out.includes('workshop')) out.push('workshop');
  if ((civ.stock.timber || 0) < 150) out.push('forest');
  if (!p.settlement.buildings.some(b => b.type === 'market')) out.push('market');
  return out;
}

// Once a month, after the realm has settled: savings beyond the reserve become buildings.
export function monthlyInvestment(state, civ, provs) {
  if ((civ.privateBuilding || 'allowed') !== 'allowed') return;
  const M = civ.money;
  for (const p of provs.slice().sort((a, b) => a.id - b.id)) {
    if (p.occupier != null || !p.hh || p.settlement.construction.some(c => c.private) || p.settlement.upgrade?.private) continue;
    const reserve = MONEY.reserveMonths * p.hh.due;
    if ((p.purse || 0) <= reserve) continue;
    // a town out of room grows: the townsfolk pay for the next tier when it is ready for one
    if (slotsUsed(p) >= TIERS[p.settlement.tier].slots && !whyNotUpgrade(state, civ, p, { private: true })) {
      const next = TIERS[p.settlement.tier + 1], cost = next.cost || {};
      let goodsGold = 0, ok = true;
      for (const k in cost) if (k !== 'gold') { if ((civ.stock[k] || 0) < cost[k]) ok = false; goodsGold += cost[k] * priceOf(civ, k); }
      const total = r2((cost.gold || 0) + goodsGold);
      if (ok && p.purse - reserve >= total) {
        p.purse = r2(p.purse - total);
        for (const k in cost) if (k !== 'gold') post(civ, k, -cost[k], 'sold to townsfolk');
        if (goodsGold > 0) post(civ, 'gold', r2(goodsGold), 'sales to townsfolk');
        const days = buildDays(state, civ, next.days);
        p.settlement.upgrade = { toTier: p.settlement.tier + 1, daysLeft: days, total: days, private: true };
        M.invested = r2(M.invested + total); M.sold = r2(M.sold + goodsGold); M.built.push([p.id, 'tier']);
        log(state, civ.id, `The townsfolk of ${p.name} pay ${Math.round(total)} gold from their savings to raise it to a ${next.name.toLowerCase()}.`);
        continue;
      }
    }
    const idle = workers(p) - jobs(p) - p.settlement.construction.reduce((s, c) => s + BUILDINGS[c.type].jobs, 0);
    for (const t of wishes(state, civ, p)) {
      const def = BUILDINGS[t];
      if (idle < def.jobs * 0.9 && !def.free) continue; // they will not build what nobody would work
      if (whyNotBuild(state, civ, p, t, { private: true })) continue;
      const cost = buildCost(p, t, civ);
      let goodsGold = 0, ok = true;
      for (const k in cost) if (k !== 'gold') { if ((civ.stock[k] || 0) < cost[k]) ok = false; goodsGold += cost[k] * priceOf(civ, k); }
      const total = r2((cost.gold || 0) + goodsGold);
      if (!ok || p.purse - reserve < total) continue;
      // buy the materials from the realm's stores, pay the builders
      p.purse = r2(p.purse - total);
      const goods = {};
      for (const k in cost) if (k !== 'gold') { post(civ, k, -cost[k], 'sold to townsfolk'); goods[k] = cost[k]; }
      if (goodsGold > 0) post(civ, 'gold', r2(goodsGold), 'sales to townsfolk');
      const days = buildDays(state, civ, def.days);
      p.settlement.construction.push({ id: state.nextId++, type: t, daysLeft: days, total: days, paid: {}, private: { gold: cost.gold || 0, goods, goodsGold: r2(goodsGold) } });
      M.invested = r2(M.invested + total); M.sold = r2(M.sold + goodsGold); M.built.push([p.id, t]);
      log(state, civ.id, `The townsfolk of ${p.name} pay ${Math.round(total)} gold from their savings for a ${def.label.toLowerCase()} (${Math.round(goodsGold)} of it to the treasury for materials).`);
      break;
    }
  }
}

// The crown may levy the households' savings: a quarter of every purse in the realm's free towns,
// once a year at most, at the price of a year's resentment and some of its standing.
export const LEVY = { share: 0.25, min: 100, happiness: -8, months: 12, legitimacy: 3, every: 360 };
export const savingsOf = (state, civ) => state.provinces.filter(p => p.owner === civ.id && p.settlement && p.occupier == null).reduce((s, p) => s + (p.purse || 0), 0);
export function whyNotLevy(state, civ) {
  if (civ.lastLevy != null && state.day - civ.lastLevy < LEVY.every) return `Levied ${Math.round((state.day - civ.lastLevy) / 30)} months ago: once a year at most`;
  if (savingsOf(state, civ) * LEVY.share < LEVY.min) return `The townsfolk have too little saved (a levy would raise under ${LEVY.min} gold)`;
  return null;
}
export function levy(state, civ) {
  let got = 0;
  for (const p of state.provinces.filter(q => q.owner === civ.id && q.settlement && q.occupier == null).sort((a, b) => a.id - b.id)) {
    const k = Math.floor((p.purse || 0) * LEVY.share * 100) / 100;
    p.purse = r2((p.purse || 0) - k); got = r2(got + k);
  }
  post(civ, 'gold', got, 'levy on savings');
  (civ.mods ||= []).push({ key: 'happiness', amt: LEVY.happiness, until: state.day + LEVY.months * 30, src: 'Levy on savings' });
  civ.legitimacy = Math.max(0, civ.legitimacy - LEVY.legitimacy);
  civ.lastLevy = state.day;
  log(state, civ.id, `${civ.short} levies a quarter of its townsfolk's savings: ${Math.round(got)} gold. They will not soon forget it.`);
  return got;
}
