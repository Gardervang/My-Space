// Diplomacy and trade (Prototype D; GDD ch. 13). Attitudes are kept as separate
// observer-specific axes — opinion, trust, fear — each with visible reasons. Every
// proposal is first validated (eligibility, capacity, conflicting obligations), then
// scored as a visible-factor utility; it is accepted at 0 or more. Trade contracts move
// real goods for real gold each month and are cut by war or a blocked route.

import { faithOpinion } from './faith.js';
import { bonus } from './bonus.js';
import { marriageOpinion } from './politics.js';
import { unionForbidsTreaty } from './unions.js';
import { ambitionOpinion } from './ambition.js';
import { DIPLO, MARKET, WAR, GOODS, OPS, DORMANT_GOODS, GIFT } from './data.js';
import { log, post, settledProvinces, netFlow, formatDate } from './sim.js';
import {
  atWar, warsOf, hasTreaty, truceUntil, bordering, realmPower, controller, sideOf, warBetween,
} from './war.js';
import { permits, pathProfile } from './paths.js';
import { ascensionClash } from './ascension.js';
import { refugeeOpinion } from './migration.js';
import { creditOpinion } from './credit.js';
import { believes, beliefOf, confidenceText, ORDER, sharedConcern, truth } from './order.js';
import { situationOpinion } from './situations.js';
import { influenceOpinion, dependence } from './influence.js';
import { accordBetween, accordName, accordsOf } from './accords.js';
import { worksOpinion, sanctionedBy } from './legend.js'; // ASP-3
import { minorOpinion } from './minors.js'; // ASP-4
import { horrorOf } from './magic.js'; // Haruspicy
import { demonOpinion } from './infernal.js'; // Demonology
import { mindOpinion } from './mind.js'; // LIS-01

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const r2 = (x) => Math.round(x * 100) / 100;

export const treatiesOf = (state, civId) => state.treaties.filter(t => t.a === civId || t.b === civId);
export const partner = (t, civId) => (t.a === civId ? t.b : t.a);

// ------------------------------------------------------------------ attitudes
export function trustOf(civ, otherId) { return Math.round((civ.trust && civ.trust[otherId]) || 0); }

// Fear: how strong the other realm's forces are next to one's own (0–100).
export function fearOf(state, civ, other) {
  const mine = Math.max(1, realmPower(state, civ));
  return Math.round(clamp(50 * realmPower(state, other) / mine, 0, 100));
}

// Path compatibility: what the observer can see of how the other realm lives.
function compatibility(state, civ, other) {
  const out = [];
  // ORD-01: what the observer believes, not what is true
  const dead = beliefOf(civ, other.id, 'dead');
  if (dead && dead.c >= ORDER.suspect && !permits(civ) && (civ.path || 'conventional') !== 'deathly')
    out.push([dead.c >= ORDER.believe ? 'They raise the dead' : 'Rumoured to raise the dead', dead.c >= ORDER.believe ? -25 : -10]);
  const me = pathProfile(state, civ).identity, them = pathProfile(state, other).identity;
  if (me === 'Verdant realm' && them === 'Industrial realm') out.push(['Their smoke chokes the groves', -10]);
  if (me === 'Industrial realm' && them === 'Verdant realm') out.push(['Their groves smother good land', -10]);
  if (me === them && me !== 'Conventional realm') out.push([`Fellow ${me.toLowerCase()}`, 10]);
  return out;
}

export function opinionFactors(state, civ, other) {
  const f = [];
  const a = civ.id, b = other.id;
  if (atWar(state, a, b)) f.push(['At war', -50]);
  else if (truceUntil(state, a, b)) f.push(['Recent war', -20]);
  if (hasTreaty(state, 'alliance', a, b)) f.push(['Allies', 25]);
  if (hasTreaty(state, 'nap', a, b)) f.push(['Non-aggression pact', 10]);
  if (hasTreaty(state, 'access', a, b)) f.push(['Military access', 5]);
  const trade = state.treaties.filter(t => t.kind === 'trade' && ((t.a === a && t.b === b) || (t.a === b && t.b === a))).length;
  if (trade) f.push(['Trade partners', Math.min(20, 10 * trade)]);
  if (bordering(state, a, b) && !hasTreaty(state, 'alliance', a, b)) f.push(['Shared border', -10]);
  // grievances that grow out of the other systems: their frontier pressing on our towns, our land in their hands
  if (bordering(state, a, b)) {
    const press = state.provinces.filter(p => p.owner === b && !p.settlement && p.neighbors.some(n => state.provinces[n].owner === a && state.provinces[n].settlement)).length;
    if (press) f.push(['Their frontier presses on our towns', -Math.min(20, 5 * press)]);
  }
  // LATE-01: in the later ages two neighbouring realms of a size are rivals for mastery of the world
  if ((state.age || 1) >= 3 && bordering(state, a, b) && !hasTreaty(state, 'alliance', a, b)) {
    let na = 0, nb = 0; for (const p of state.provinces) { if (p.owner === a) na++; else if (p.owner === b) nb++; }
    if (na >= 8 && nb >= 8 && Math.min(na, nb) / Math.max(na, nb) >= 0.6) f.push(['Rival for mastery of the world', (state.age || 1) >= 4 ? -30 : -15]);
  }
  const held = (civ.lost || []).filter(id => state.provinces[id]?.owner === b).length;
  if (held) f.push(['Holds land taken from us', -Math.min(30, 15 * held)]);
  const shared = warsOf(state, a).some(w => { const s = sideOf(w, a); const enemy = s === 'att' ? w.def : w.att; return enemy.some(e => atWar(state, b, e)); });
  if (shared) f.push(['Common enemy', 20]);
  const wed = marriageOpinion(state, civ, other); if (wed) f.push(['Royal marriage', wed]); // GOV-01
  const gv = giftOpinion(state, civ, other); if (gv) f.push(['Gifts', gv]); // UX-03
  f.push(...compatibility(state, civ, other));
  f.push(...faithOpinion(state, civ, other)); // ASP-8: shared faith, heresy, holy sites
  const hor = horrorOf(state, civ, other); if (hor) f.push(['Gave its people to the knife', -hor]); // Haruspicy: the Great Sacrifice
  const dem = demonOpinion(state, civ, other); if (dem) f.push(['Consorts with demons', -dem]); // Demonology
  const t = trustOf(civ, b);
  if (t) f.push(['Trust', Math.round(t / 2)]);
  if (other.breaches) f.push(['Broke its word', -10 * Math.min(3, other.breaches)]);
  const spied = civ.spied && civ.spied[b];
  if (spied) f.push([spied.count > 1 ? `Caught spying (${spied.count}×)` : 'Caught spying', Math.max(-60, OPS.exposure.opinion * Math.min(2, spied.count))]);
  if (other.borders && OPS.borders[other.borders].opinion) f.push([OPS.borders[other.borders].label, OPS.borders[other.borders].opinion]);
  const ref = refugeeOpinion(state, civ, other); if (ref) f.push(ref);
  f.push(...creditOpinion(state, civ, other)); // NOD-01: debts between courts // NOD-01: what became of our refugees
  f.push(...situationOpinion(state, civ, other)); // ORD-01: who stood where in the world's disputes
  f.push(...influenceOpinion(state, civ, other)); // ORD-01: we think well of those we depend on
  const acc = accordBetween(state, civ.id, other.id).length;
  if (acc) f.push(['Bound by accord', Math.min(15, 8 * acc)]);
  f.push(...worksOpinion(state, civ, other)); // ASP-3: wonders, doom weapons and sanctions
  f.push(...minorOpinion(state, civ, other)); // ASP-4: friends among the free peoples, subdued
  const amb = ambitionOpinion(state, civ, other);
  if (amb) f.push(amb);
  if ((other.feats || []).includes('forest_slayer') && civ.path === 'verdant') f.push(['Killed the thinking forest', -20]);
  const clash = ascensionClash(civ, other);
  if (clash) f.push([`Their ${clash[1]} offends our ${clash[0]}`, -20]);
  if ((civ.pacts || {})[b] > state.day) f.push(['Secret understanding', 15]);
  f.push(...mindOpinion(state, civ, other)); // LIS-01: what this court remembers, and its ruler's nature
  const envoys = bonus(other, 'opinion');
  if (envoys) f.push([envoys > 0 ? 'Envoys and good name' : 'Distrusted institutions', envoys]);
  if ((civ.authorityType || 'hereditary_monarchy') === (other.authorityType || 'hereditary_monarchy')) f.push(['Kindred rule', 8]);
  return f;
}
// what the accord designer needs to weigh clauses as a court would
// UX-03: a gift between courts. The goodwill it buys fades over two years; gifts add up to a ceiling.
export function giftOpinion(state, civ, other) {
  const g = civ.gifts?.[other.id]; if (!g) return 0;
  return Math.round(g.v * Math.max(0, 1 - (state.day - g.day) / GIFT.fade));
}
export function whyNotGift(state, civ, to, amount) {
  const other = state.civs[to];
  if (!other || other === civ || other.fallen) return 'No such realm';
  if (!GIFT.amounts.includes(amount)) return 'Choose a gift';
  if (atWar(state, civ.id, other.id)) return 'You are at war with them';
  if (civ.stock.gold < amount) return `Needs ${amount} gold`;
  const g = other.gifts?.[civ.id];
  if (g && state.day - g.day < GIFT.every) return `A gift was sent ${state.day - g.day} days ago; another so soon would look like tribute`;
  return null;
}
export function sendGift(state, civ, other, amount) {
  const now = giftOpinion(state, other, civ);
  (other.gifts ||= {})[civ.id] = { v: Math.min(GIFT.max, now + Math.round(amount / GIFT.per)), day: state.day };
  post(civ, 'gold', -amount, 'gifts'); post(other, 'gold', amount, 'gifts');
  log(state, civ.id, `A gift of ${amount} gold goes to the court of ${other.short}.`);
  log(state, other.id, `${civ.short} sends a gift of ${amount} gold.`);
}
export const accordHooks = {
  opinion: (state, a, b) => opinionOf(state, a, b),
  fear: (state, a, b) => fearOf(state, a, b),
  board: (state, c) => marketBoard(state, c),
  treaty: (state, a, b, o) => treatyUtility(state, a, b, o),
  dependence: (state, a, b) => dependence(state, a, b),
  hiding: (state, c) => truth(state, c, 'dead') || truth(state, c, 'veil') || truth(state, c, 'necromancy'),
};
export function opinionOf(state, civ, other) {
  return clamp(opinionFactors(state, civ, other).reduce((s, [, v]) => s + v, 0), -100, 100);
}

// ------------------------------------------------------------------ capacity
export function diploCapacity(state, civ) {
  const towns = settledProvinces(state, civ).filter(p => p.settlement.tier >= 2).length;
  return Math.min(DIPLO.capacityCap + bonus(civ, 'diploCap'), DIPLO.baseCapacity + towns + bonus(civ, 'diploCap'));
}
export const diploUsed = (state, civ) => treatiesOf(state, civ.id).length + accordsOf(state, civ.id).length; // ORD-01: each accord needs its envoys too

// ------------------------------------------------------------------ the market board
// Published wants and surpluses: what merchants of every court can see.
export function usesCoal(state, civ) {
  return state.armies.some(a => a.civ === civ.id && a.guns > 0) ||
    state.provinces.some(p => p.owner === civ.id && p.settlement?.buildings.some(b => b.type === 'factory' || (b.type === 'mine' && b.method === 'coke')));
}
export function marketBoard(state, civ) {
  const lm = civ.lastMonth || { foodNeed: 25000 };
  const wants = [], low = [], surplus = [];
  for (const g of GOODS) {
    if (g === 'coal' && !usesCoal(state, civ)) continue;
    if (g !== 'coal' && DORMANT_GOODS[g] && !civ.known[DORMANT_GOODS[g]] && !civ.stock[g]) continue; // no use for it yet
    const s = civ.stock[g], n = netFlow(civ, g);
    if (g === 'food') {
      const cover = s / Math.max(1, lm.foodNeed);
      if (cover < 3 && n <= 0) wants.push(g);
      else if (cover < 5) low.push(g);
      else if (cover > 8 && n >= 0) surplus.push(g);
    } else {
      if (s < 60 && n <= 0) wants.push(g);
      else if (s < 150) low.push(g);
      else if (s > 300 && n >= 0) surplus.push(g);
    }
  }
  return { wants, low, surplus };
}

// ------------------------------------------------------------------ proposals
export function tradeQty(good, qty) { return clamp(qty | 0, 1, DIPLO.tradeMaxQty[good]); }

export function whyNotTreaty(state, civ, o) {
  const other = state.civs[o.to];
  const T = DIPLO.treaties[o.kind];
  if (!other || other === civ) return 'No such realm';
  if (!T) return 'Unknown agreement';
  if (atWar(state, civ.id, other.id)) return 'You are at war';
  const vw = unionForbidsTreaty(state, civ.id, other.id) || unionForbidsTreaty(state, other.id, civ.id); if (vw) return vw; // ASP-7
  if (o.kind !== 'trade' && hasTreaty(state, o.kind, civ.id, other.id)) return `Already have a ${T.label.toLowerCase()}`;
  if (diploUsed(state, civ) >= diploCapacity(state, civ)) return `Diplomatic capacity full (${diploCapacity(state, civ)}: grow towns to add envoys)`;
  if (o.kind === 'alliance' && truceUntil(state, civ.id, other.id)) return 'Too soon after your war';
  if (o.kind === 'trade' && (sanctionedBy(state, civ, other.id) || sanctionedBy(state, other, civ.id))) return 'Sanctions: no trade between your courts while the doom weapon stands'; // ASP-3
  if (o.kind === 'trade') {
    if (!GOODS.includes(o.good)) return 'Choose a good';
    if (!o.qty || o.qty < 1) return 'Choose a monthly quantity';
    if (o.qty > DIPLO.tradeMaxQty[o.good]) return `Routes carry at most ${DIPLO.tradeMaxQty[o.good].toLocaleString('en')} ${o.good} a month`;
    const seller = o.sell ? civ : other, buyer = o.sell ? other : civ;
    if (!tradeRoute(state, seller.id, buyer.id)) return 'No open land route between your realms';
    if (o.sell && civ.stock[o.good] < o.qty) return `You hold only ${Math.floor(civ.stock[o.good])} ${o.good}`;
    if (state.treaties.some(t => t.kind === 'trade' && t.a === seller.id && t.b === buyer.id && t.good === o.good)) return 'A contract for this good already runs';
  }
  return null;
}

// Utility for the recipient (−20…20 per factor), accepted at 0 or more.
export function treatyUtility(state, civ, other, o) {
  // civ proposes, other decides
  const f = [];
  const add = (label, v) => { v = Math.round(clamp(v, -20, 20)); if (v) f.push([label, v]); };
  const fearMe = fearOf(state, other, civ);
  const opin = opinionOf(state, other, civ) - Math.round(trustOf(other, civ.id) / 2);
  add('Trust', trustOf(other, civ.id) / 5);
  add('Opinion', opin / 5);
  if (o.kind !== 'trade' && diploUsed(state, other) >= diploCapacity(state, other)) add('No envoys to spare', -20);
  add('Their influence over us', dependence(state, civ, other) / 6); // ORD-01
  const T = DIPLO.treaties[o.kind];
  if (o.kind === 'nap') {
    add('Security from a feared neighbour', fearMe / 4);
    if (bordering(state, civ.id, other.id)) add('Shared border', 5);
    // a much stronger court will not tie its own hands
    const edge = realmPower(state, other) / Math.max(1, realmPower(state, civ));
    if (edge > 1.1) add('Would bind a stronger hand', -(edge - 1) * 40);
  } else if (o.kind === 'alliance') {
    // a common threat: a third realm both fear, or both fight
    let threat = 0;
    for (const x of state.civs) {
      if (x === civ || x === other || x.fallen) continue;
      if (hasTreaty(state, 'alliance', x.id, civ.id) || hasTreaty(state, 'alliance', x.id, other.id)) continue; // LATE-01: no alliance against one's own ally
      if (atWar(state, x.id, civ.id) && atWar(state, x.id, other.id)) threat = Math.max(threat, 20);
      threat = Math.max(threat, Math.min(fearOf(state, other, x), fearOf(state, civ, x)) / 4);
    }
    add('Common threat', threat);
    const allied = state.treaties.filter(t => t.kind === 'alliance' && (t.a === civ.id || t.b === civ.id)).length;
    if (allied >= 2) add('Already bound to two alliances', -15 * (allied - 1)); // LATE-01: no web of alliances binding the whole world
    const shared = sharedConcern(state, other, civ); // ORD-01: a rival both courts have reason to fear
    if (shared) add(`Shared concern: ${state.civs[shared.rival].short}`, shared.w / 5);
    add('Risk of their wars', -10 * warsOf(state, civ.id).length);
  } else if (o.kind === 'access') {
    if (hasTreaty(state, 'alliance', civ.id, other.id)) add('Allies', 10);
    add('Armies on our roads', -fearMe / 10);
  } else if (o.kind === 'trade') {
    const board = marketBoard(state, other);
    const theySell = !o.sell;
    if (theySell) {
      if (board.surplus.includes(o.good)) add('Sells a surplus', 10);
      else if (board.wants.includes(o.good)) add('Needs it themselves', -20);
      else {
        const months = o.good === 'food' ? other.stock.food / Math.max(1, o.qty) : other.stock[o.good] / Math.max(1, o.qty);
        add('Stock to spare', months > 6 ? 5 : -10);
      }
      add('Fair price (better than merchants)', 4);
    } else {
      if (board.wants.includes(o.good)) add('Needs the good', 12);
      else if (board.low.includes(o.good)) add('Stock is low', 6);
      else add('No need for it', -8);
      add('Cheaper than merchants', 5);
      const bill = o.qty * MARKET.ref[o.good];
      if (other.stock.gold < bill * 6) add('Cannot afford it for long', -20);
    }
  }
  if (T.obligation) add('Obligations', -T.obligation);
  const u = f.reduce((s, [, v]) => s + v, 0);
  return { u, accept: u >= 0, factors: f };
}

export function makeTreaty(state, civ, other, o) {
  const T = DIPLO.treaties[o.kind];
  const t = { id: state.nextId++, kind: o.kind, a: civ.id, b: other.id, start: state.day, end: T.years ? state.day + T.years * 365 : null };
  if (o.kind === 'trade') {
    const seller = o.sell ? civ : other, buyer = o.sell ? other : civ;
    Object.assign(t, { a: seller.id, b: buyer.id, good: o.good, qty: tradeQty(o.good, o.qty), price: MARKET.ref[o.good], missed: 0, end: state.day + DIPLO.tradeMonths * 30 });
    log(state, civ.id, `Trade contract: ${seller.short} sends ${t.qty.toLocaleString('en')} ${o.good} a month to ${buyer.short} for ${r2(t.qty * t.price)} gold, until ${formatDate(t.end)}.`, true);
    log(state, other.id, `Trade contract: ${seller.short} sends ${t.qty.toLocaleString('en')} ${o.good} a month to ${buyer.short} for ${r2(t.qty * t.price)} gold.`);
  } else {
    log(state, civ.id, `${civ.short} and ${other.short} sign a ${T.label.toLowerCase()}.`, true);
    log(state, other.id, `${civ.short} and ${other.short} sign a ${T.label.toLowerCase()}.`);
  }
  for (const c of [civ, other]) { c.stats ||= {}; c.stats.treaties = (c.stats.treaties || 0) + 1; }
  state.treaties.push(t);
  return t;
}

export function cancelTreaty(state, civ, t) {
  state.treaties.splice(state.treaties.indexOf(t), 1);
  const other = state.civs[partner(t, civ.id)];
  // Ending a pact early is a minor slight; ending a running contract is not a breach.
  if (t.kind !== 'trade') { other.trust ||= {}; other.trust[civ.id] = clamp((other.trust[civ.id] || 0) - 10, -100, 100); }
  log(state, civ.id, `${civ.short} ends its ${DIPLO.treaties[t.kind].label.toLowerCase()} with ${other.short}.`, true);
  log(state, other.id, `${civ.short} ended its ${DIPLO.treaties[t.kind].label.toLowerCase()} with us.`);
}

// ------------------------------------------------------------------ trade routes
// Goods travel overland through land not held by an enemy of either partner.
export function tradeRoute(state, a, b) {
  const ok = (p) => {
    const c = controller(p);
    return c === null || c === a || c === b || (!atWar(state, c, a) && !atWar(state, c, b));
  };
  const start = state.provinces[state.civs[a].capital], goal = state.civs[b].capital;
  if (!ok(start)) return false;
  const seen = new Set([start.id]); const q = [start.id];
  for (let i = 0; i < q.length; i++) {
    if (q[i] === goal) return true;
    for (const n of state.provinces[q[i]].neighbors) {
      if (seen.has(n) || !ok(state.provinces[n])) continue;
      seen.add(n); q.push(n);
    }
  }
  return false;
}

// ------------------------------------------------------------------ monthly
export function monthlyDiplomacy(state) {
  for (const t of [...state.treaties]) {
    if (t.end && t.end <= state.day) {
      state.treaties.splice(state.treaties.indexOf(t), 1);
      for (const id of [t.a, t.b]) log(state, id, `The ${DIPLO.treaties[t.kind].label.toLowerCase()} between ${state.civs[t.a].short} and ${state.civs[t.b].short} has run its term.`);
      continue;
    }
    if (t.kind !== 'trade') {
      // kept agreements build trust slowly
      for (const [x, y] of [[t.a, t.b], [t.b, t.a]]) { const c = state.civs[x]; c.trust ||= {}; c.trust[y] = clamp((c.trust[y] || 0) + 0.5, -100, 50); }
      continue;
    }
    const seller = state.civs[t.a], buyer = state.civs[t.b];
    if (!tradeRoute(state, t.a, t.b)) { t.blocked = true; t.missed++; }
    else {
      t.blocked = false;
      let n = Math.min(t.qty, Math.floor(seller.stock[t.good]));
      n = Math.min(n, Math.floor(buyer.stock.gold / t.price));
      if (n > 0) {
        const pay = r2(n * t.price);
        post(seller, t.good, -n, 'trade contracts'); post(buyer, t.good, n, 'trade contracts');
        post(buyer, 'gold', -pay, 'trade contracts'); post(seller, 'gold', pay, 'trade contracts');
        t.delivered = (t.delivered || 0) + n;
      }
      if (n < t.qty) {
        t.missed++;
        t.fault = seller.stock[t.good] < t.qty ? t.a : t.b;
      } else { t.missed = 0; t.fault = null; }
    }
    if (t.missed >= DIPLO.missedToLapse) {
      state.treaties.splice(state.treaties.indexOf(t), 1);
      const why = t.blocked ? 'the route is cut' : `${state.civs[t.fault].short} defaulted`;
      if (!t.blocked && t.fault != null) {
        const wronged = state.civs[t.fault === t.a ? t.b : t.a];
        wronged.trust ||= {}; wronged.trust[t.fault] = clamp((wronged.trust[t.fault] || 0) + DIPLO.defaultTrust, -100, 100);
      }
      for (const id of [t.a, t.b]) log(state, id, `The ${t.good} contract between ${seller.short} and ${buyer.short} lapsed: ${why}.`);
    } else {
      for (const [x, y] of [[t.a, t.b], [t.b, t.a]]) { const c = state.civs[x]; c.trust ||= {}; c.trust[y] = clamp((c.trust[y] || 0) + 0.25, -100, 50); }
    }
  }
  // trust drifts back toward zero when nothing is kept
  for (const c of state.civs) for (const k in c.trust || {}) {
    if (treatiesOf(state, c.id).some(t => partner(t, c.id) === +k)) continue;
    const v = c.trust[k];
    c.trust[k] = v > 0 ? Math.max(0, v - 0.5) : Math.min(0, v + 0.5);
  }
  // pending offers expire
  state.offers = state.offers.filter(o => o.expires > state.day && (o.kind !== 'peace' || !state.wars.find(w => w.id === o.war)?.ended));
  void WAR; void warBetween;
}
