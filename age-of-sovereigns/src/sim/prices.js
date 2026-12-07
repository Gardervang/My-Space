// NOD-01, sixth slice: prices that move. Each realm has its own price for every good, around the
// merchants' reference price. It follows how long the realm's stores would last at last month's
// use: a good with half the usual cover costs more, a glut costs less, and a need the realm could
// not meet (hunger, missing goods) drives the price up. Prices move a step a month, within bounds.
// They are what merchants charge and pay, what townsfolk pay for materials and goods, and what the
// crown pays for the output of buildings the townsfolk own. Trade contracts keep the price they
// were signed at.
import { MARKET, GOODS } from './data.js';

export const PRICES = {
  norm: 6,          // months of use in store that make a normal price
  power: 0.5,       // how strongly cover moves the price (square root)
  min: 0.5, max: 2, // bounds, as a share of the reference price
  step: 0.15,       // the most a price moves in a month (share of the reference)
  skip: ['exports', 'spoilage', 'storage losses'], // outflows that are not use
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = (x) => Math.round(x * 100) / 100;
// unmet needs, from the month's settlement
const UNMET = { food: 'foodFulfil', civgoods: 'cgFulfil', equipment: 'eqFulfil' };

export const priceIdx = (civ, g) => civ.prices?.[g]?.idx ?? 1;
export const priceOf = (civ, g) => r2((MARKET.ref[g] || 1) * priceIdx(civ, g) * 1000) / 1000;

// what the price would settle at, and why
export function priceTarget(civ, g, flows) {
  let use = 0;
  for (const [cat, v] of Object.entries(flows || {})) if (v < 0 && !PRICES.skip.includes(cat)) use -= v;
  if (g === 'food') use = Math.max(use, civ.lastMonth?.foodNeed || 0);
  const stock = civ.stock[g] || 0;
  const cover = use > 0.5 ? stock / use : null;
  let target = cover == null ? 1 : clamp(Math.pow(PRICES.norm / Math.max(cover, 0.25), PRICES.power), PRICES.min, PRICES.max);
  const ful = UNMET[g] ? civ.lastMonth?.[UNMET[g]] : null;
  if (ful != null && ful < 1) target = clamp(Math.max(target, 1 / Math.max(ful, 0.5)), PRICES.min, PRICES.max);
  const why = ful != null && ful < 0.999 ? 'unmet' : cover == null ? 'unused' : cover < PRICES.norm * 0.8 ? 'scarce' : cover > PRICES.norm * 1.25 ? 'plentiful' : 'steady';
  return { target: r2(target), use: Math.round(use * 100) / 100, cover: cover == null ? null : Math.round(cover * 10) / 10, why };
}

// at the end of each month, from the month's ledger
export function monthlyPrices(state, civ) {
  const l = civ.ledger;
  if (!l) return;
  const P = (civ.prices ||= {});
  for (const g of GOODS) {
    if (!MARKET.ref[g]) continue;
    const t = priceTarget(civ, g, l.flows[g]);
    const cur = P[g]?.idx ?? 1;
    const idx = r2(clamp(cur + clamp(t.target - cur, -PRICES.step, PRICES.step), PRICES.min, PRICES.max));
    P[g] = { idx, was: cur, target: t.target, use: t.use, cover: t.cover, why: t.why };
  }
}
