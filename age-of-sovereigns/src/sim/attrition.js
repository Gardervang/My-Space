// ATR-01 · Supply and the four causes of attrition (GDD v1.7 ch. 19).
//
// No army loses soldiers merely for entering a kind of land. Attrition has four separate causes,
// each with a real source, and prepared, adapted, well-supplied armies suffer far less than
// oversized, unprepared ones on the same route:
//
// Logistical: an army needs supply for the soldiers who eat (riders and their horses count half
//   again; the bound dead eat nothing, and hunger takes only the living).
//   Supply capacity is what the land yields where it stands (local supply by terrain, less in
//   winter), plus, where the army is connected to its own or allied land, the realm's sustainment
//   carried by the INF-01 links (better roads carry more), plus a friendly settlement's stores.
//   Shortage share = 1 − capacity ÷ need. The army first lives off its own stores (a month at
//   most, refilled when well supplied); once they are gone, each day 0.2% × shortage share of its
//   soldiers become unavailable: four in ten die, the rest are sent home sick or wounded.
// Environmental: winter cold on high or wet ground, fever in the marshes, tainted air on
//   industrial land, and the raids of a lair. A ranger commander halves it; the dead do not feel it.
// Movement: hard ground on the march (mountains, marshes, forest, hills), counted at each step;
//   established roads (level 2+) remove it, engineers and a ranger commander halve it.
// Equipment: batteries break down on campaign beyond the realm's supply lines.
import { INFRA } from './data.js';
import { bestLink, linkLevel } from './links.js';
import { envOf, stageOf } from './env.js';
import { dateOf, log } from './sim.js';
import { syncMix, UNITS } from './units.js';
import { killFrom, hasTreaty } from './war.js';
import { commanderOf } from './command.js';

export const ATR = {
  localSupply: { plains: 1, hills: 0.75, forest: 0.8, marsh: 0.45, mountains: 0.5, desert: 0.35, tundra: 0.45 },
  forage: 2500,        // soldiers the land itself can feed at 100% local supply
  sustain: 3000,       // the realm's own sustainment where the army is connected (× link throughput)
  perTier: 1500,       // stores of a friendly settlement, per tier
  winterForage: 0.6,
  horse: 0.5,          // a rider's horse eats half a soldier's ration again
  stores: 30, refill: 15,
  daily: 0.002, deathShare: 0.4,
  env: { cold: 0.004, fever: 0.005, taint: 0.004, raids: 0.01 },
  move: { mountains: 0.004, marsh: 0.003, forest: 0.001, hills: 0.001, plains: 0, desert: 0.004, tundra: 0.003 },
  gunBreak: 0.02,
};

const isWinter = (state) => { const m = dateOf(state.day).month; return m === 11 || m <= 1; };
const friendly = (state, civ, q) => (q.owner === civ.id && q.occupier == null) || q.occupier === civ.id ||
  (q.owner !== null && q.owner !== civ.id && q.occupier == null && hasTreaty(state, 'alliance', q.owner, civ.id));
// Connected to the realm's supply: in friendly land, beside it, or two steps along established links.
export function connected(state, a) {
  const p = state.provinces[a.prov];
  const civ = state.civs[a.civ];
  const own = (q) => friendly(state, civ, q);
  if (own(p)) return true;
  if (p.neighbors.some(n => own(state.provinces[n]))) return true;
  return p.neighbors.some(n => linkLevel(state, p.id, n) >= 2 &&
    state.provinces[n].neighbors.some(m => linkLevel(state, n, m) >= 2 && own(state.provinces[m])));
}

// What an army needs, and what reaches it here.
export function supplyOf(state, a) {
  const p = state.provinces[a.prov];
  const civ = state.civs[a.civ];
  syncMix(state, a);
  const riders = Object.entries(a.mix || {}).reduce((s, [k, n]) => s + (UNITS[k]?.mounted ? n : 0), 0);
  // v1.8: only those who eat need food (the bound dead do not)
  const need = eatersOf(a) + ATR.horse * riders;
  const local = ATR.localSupply[p.terrain] ?? 1;
  const parts = [];
  let cap = ATR.forage * local * (isWinter(state) ? ATR.winterForage : 1);
  parts.push(`the land ${Math.round(cap)}`);
  const link = connected(state, a);
  if (link) {
    const s = ATR.sustain * INFRA.supply[bestLink(state, p.id)];
    cap += s; parts.push(`supply lines ${Math.round(s)}`);
  }
  if (p.settlement && friendly(state, civ, p)) { const s = ATR.perTier * (p.settlement.tier + 1); cap += s; parts.push(`${p.name}'s stores ${s}`); }
  const share = need > 0 ? Math.max(0, 1 - cap / need) : 0;
  // what the army consumes besides food, and is short of (v1.8 sustainment)
  const short = Object.entries(a.short || {}).filter(([k, v]) => v && ((k === 'mana' && a.mix?.battle_mages) || (k === 'essence' && a.mix?.bound_dead))).map(([k]) => k);
  return { need: Math.round(need), cap: Math.round(cap), share: Math.round(share * 1000) / 1000, local, connected: link, parts, stores: a.stores ?? ATR.stores, short };
}

const ranger = (state, a) => (commanderOf(state, a)?.prof?.ranger || 0) >= 6;
const engineers = (a) => (a.mix?.engineers || 0) >= 0.05 * Math.max(1, a.men);

// Environmental causes here, as monthly shares, with their reasons.
export function environmentOf(state, a) {
  const p = state.provinces[a.prov];
  const out = [];
  if (isWinter(state) && (p.terrain === 'mountains' || p.terrain === 'hills' || p.terrain === 'marsh')) out.push(['winter cold', ATR.env.cold]);
  if (p.terrain === 'marsh' && !isWinter(state)) out.push(['marsh fever', ATR.env.fever]);
  if (stageOf(p, 'industrial') >= 2 || envOf(p, 'industrial') >= 40) out.push(['tainted air', ATR.env.taint]);
  if (p.threat && (p.owner === null || p.owner !== a.civ)) out.push([`raids from the ${p.threat.kind}`, ATR.env.raids]);
  const f = ranger(state, a) ? 0.5 : 1;
  return out.map(([why, r]) => [why, r * f]);
}

// Movement strain of one step on the march (recorded on arrival, borne at the month's end).
export function stepStrain(state, a, from, to) {
  const p = state.provinces[to];
  if (from != null && linkLevel(state, from, to) >= 2) return 0;
  let r = ATR.move[p.terrain] || 0;
  if (r && (engineers(a) || ranger(state, a))) r *= 0.5;
  return r;
}

// The expected monthly attrition and its causes, for the army card and the map.
export function attritionView(state, a) {
  const sup = supplyOf(state, a);
  const reasons = [];
  let rate = 0;
  if (sup.share > 0) {
    const bare = Math.max(0, 30 - sup.stores);
    const r = ATR.daily * sup.share * bare;
    rate += r;
    reasons.push(`short of supply ${Math.round(sup.share * 100)}% (${sup.cap.toLocaleString('en')} for ${sup.need.toLocaleString('en')})${sup.stores > 0 ? `, stores for ${Math.round(sup.stores)} days` : ''}`);
  }
  for (const [why, r] of environmentOf(state, a)) { rate += r; reasons.push(`${why} ${(r * 100).toFixed(1)}%`); }
  if (a.strain > 0) { rate += a.strain; reasons.push(`hard marching ${(a.strain * 100).toFixed(1)}%`); }
  const SHORT = { mana: 'battle mages without mana crystals: a tenth go home each month', essence: 'bound dead without soul essence: a tenth crumble each month' };
  for (const k of sup.short) reasons.push(SHORT[k]);
  return { rate: Math.round(rate * 10000) / 10000, reasons, supply: sup };
}

function sendHome(state, a, n) {
  n = Math.min(n, a.men);
  if (n <= 0) return 0;
  const civ = state.civs[a.civ];
  a.men -= n; civ.troopsAway -= n; civ.troops += n;
  syncMix(state, a);
  return n;
}
export const eats = (k) => UNITS[k]?.eats !== false;
const living = (k) => !UNITS[k]?.mindless;
export const eatersOf = (a) => Object.entries(a.mix || {}).reduce((s, [k, n]) => s + (eats(k) ? n : 0), 0) || (a.mix && Object.keys(a.mix).length ? 0 : a.men);
// Take n soldiers out of the mix among the kinds `ok` admits, in proportion (largest remainder first).
function takeMix(a, n, ok) {
  const keys = Object.keys(a.mix || {}).filter(ok).sort();
  const total = keys.reduce((s, k) => s + a.mix[k], 0);
  n = Math.min(n, total);
  if (n <= 0) return 0;
  const exact = keys.map(k => a.mix[k] * n / total), fl = exact.map(Math.floor);
  let left = n - fl.reduce((s, x) => s + x, 0);
  const order = keys.map((_, i) => i).sort((i, j) => (exact[j] - fl[j]) - (exact[i] - fl[i]) || i - j);
  for (const i of order) { if (left <= 0) break; fl[i]++; left--; }
  keys.forEach((k, i) => { a.mix[k] -= fl[i]; });
  return n;
}
export function killKind(state, a, kind, n) { syncMix(state, a); return killFrom(state, a, 'men', takeMix(a, n, k => k === kind)); }
export function sendKindHome(state, a, kind, n) { syncMix(state, a); return sendHome(state, a, takeMix(a, n, k => k === kind)); }
function lose(state, a, n, why, ok = null) {
  n = Math.min(n, a.men);
  if (n <= 0) return 0;
  let dead = Math.round(n * ATR.deathShare);
  if (ok) {
    syncMix(state, a);
    dead = killFrom(state, a, 'men', takeMix(a, dead, ok));
    n = dead + sendHome(state, a, takeMix(a, n - dead, ok));
    if (n <= 0) return 0;
  } else {
    killFrom(state, a, 'men', dead);
    sendHome(state, a, n - dead);
  }
  a.lostTo ||= {};
  a.lostTo[why] = (a.lostTo[why] || 0) + n;
  return n;
}

// The month's attrition for one army; returns what it lost to each cause.
export function monthlyAttrition(state, a) {
  const civ = state.civs[a.civ];
  const p = state.provinces[a.prov];
  const out = { logistical: 0, environmental: 0, movement: 0, equipment: 0 };
  a.stores ??= ATR.stores;
  // logistical
  const sup = supplyOf(state, a);
  if (sup.share > 0 && a.men) {
    const covered = Math.min(a.stores, 30);
    a.stores = Math.max(0, a.stores - 30);
    const bare = 30 - covered;
    const exact = eatersOf(a) * ATR.daily * sup.share * bare + (a.lfrac || 0);
    const n = Math.floor(exact);
    a.lfrac = Math.round((exact - n) * 100) / 100;
    out.logistical = lose(state, a, n, 'logistical', eats); // hunger takes only those who eat
    if (bare > 0) a.morale = Math.max(0, a.morale - 5);
  } else a.stores = Math.min(ATR.stores, a.stores + ATR.refill);
  // environmental
  const env = environmentOf(state, a);
  const er = env.reduce((s, [, r]) => s + r, 0);
  if (er > 0 && a.men) out.environmental = lose(state, a, Math.max(1, Math.floor(a.men * er)), 'environmental', living); // heat, cold and sickness spare the dead
  // movement
  if (a.strain > 0 && a.men) out.movement = lose(state, a, Math.floor(a.men * a.strain), 'movement');
  a.strain = 0;
  // equipment: guns wear out beyond the supply lines
  if (a.guns && !sup.connected) {
    let broke = 0;
    for (let i = 0; i < a.guns; i++) if (((state.day * 31 + a.id * 7 + i * 13) % 1000) / 1000 < ATR.gunBreak) broke++;
    if (broke) { a.guns -= broke; out.equipment = broke; log(state, civ.id, `${broke} batter${broke > 1 ? 'ies' : 'y'} of the ${a.name} broke down beyond the supply lines.`); }
  }
  const total = out.logistical + out.environmental + out.movement;
  if (total > 0 && (!a.attritionNoted || state.day - a.attritionNoted > 180)) {
    a.attritionNoted = state.day;
    const parts = Object.entries(out).filter(([k, v]) => v > 0 && k !== 'equipment').map(([k, v]) => `${v.toLocaleString('en')} ${k}`);
    log(state, civ.id, `The ${a.name} is wearing down in ${p.name}: ${parts.join(', ')} this month (four in ten dead, the rest sent home sick or hurt).`);
  }
  return out;
}
