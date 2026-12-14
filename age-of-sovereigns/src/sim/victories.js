// Vertical slice victory paths (GDD ch. 25, VIC-01): the Eternal Empire and the End of Mortality,
// beside the Great Restoration (ambition.js). All three are Grand Ambitions in state.ambitions with a
// `kind`; one per realm at a time. Each has an eligibility predicate, visible preparation, a
// contestable final stage and a completion predicate held for a number of months. Interruption
// resets the hold.
//
// Eternal Empire: at proclamation the inhabited provinces of the world are frozen as the baseline;
// provinces settled later join it and are never removed. The empire must hold at least 70% of the
// baseline provinces and 60% of the world's people through stable recognized authority (own land,
// not occupied, stability 35+) for 24 months. Rebellion (low stability) and liberation break it.
//
// End of Mortality: a deathless realm with Soul binding raises Black Sanctums in towns with an
// ossuary (the same anchor rules as the Restoration), then performs the Long Night: a world ritual
// whose reach grows month by month from the sanctums, binding the living as deathless. VIC-01: at
// the start of the rite the living are tagged as the baseline B (births carry no tag, deaths remove
// tagged people but never shrink B). Completion: bound baseline persons ≥ 70% of B AND bound share
// of all current people ≥ 70%, held 12 months after the 24-month rite. Wards resist the rite and lay
// bound souls to rest; taking a sanctum silences it.

import { post, log, settledProvinces, has } from './sim.js';
import { permits } from './paths.js';
import { stageOf } from './env.js';
import { KEEPERS_OF_THE_DEAD, isAny } from './professions.js';

export const EMPIRE = {
  label: 'The Eternal Empire',
  needsTech: 'imperial_administration',
  proclaim: { authority: 200, unity: 200 },
  minShare: 0.3,             // of today's inhabited provinces, to make the claim at all
  provShare: 0.7, popShare: 0.6, stability: 35,
  holdMonths: 24,
  upkeep: { gold: 10 },      // governors and garrisons while the hold counts
  opinion: { claim: -10, hold: -30 },
};

export const MORTALITY = {
  label: 'The End of Mortality',
  needsTech: 'soul_binding',
  proclaim: { authority: 200, unity: 250 },
  sanctums: { standard: 3, small: 2 },
  anchorMonths: 12, anchorStart: { stone: 60, gold: 80 }, anchorCost: { gold: 4, food: 2000 },
  ritualMonths: 24, ritualCost: { gold: 8 },
  reach0: 2, reachEvery: 3,  // reach in provinces from a sanctum: 2, growing by one every 3 months
  convert: 0.05,             // share of the living bound each month inside the reach
  ownFactor: 1.5,            // the initiator's own people go willingly
  wardFactor: 0.2,           // warded people resist
  restRate: 0.06,            // wards lay this share of bound souls to rest each month
  threshold: 0.7, holdMonths: 12,
  spendMonths: 48,           // months of binding after which a Long Night that has not ended mortality spends itself
  spentCooldownYears: 30,    // a realm whose Long Night spent itself cannot proclaim another for this long
  pressure: 3,               // Deathly pressure inside the reach
  opinion: { works: -20, rite: -40 },
};

export const KIND_LABEL = { restoration: 'The Great Restoration', empire: EMPIRE.label, mortality: MORTALITY.label };
export const MORTALITY_STAGES = { anchors: 'Raising the Black Sanctums', heart: 'The Long Night', running: 'Binding the world', done: 'Mortality ended', abandoned: 'Abandoned' };
export const EMPIRE_STAGES = { claim: 'Claiming the world', running: 'Holding the empire', done: 'Eternal', abandoned: 'Abandoned' };

const sizeKey = (state) => state.mapSize === 'small' ? 'small' : 'standard';
export const sanctumsNeeded = (state) => MORTALITY.sanctums[sizeKey(state)];

// ------------------------------------------------------------------ Eternal Empire
export function inhabited(state) { return state.provinces.filter(p => p.settlement && p.pop && p.pop.civilians > 0); }
const heldBy = (state, civ, p) => p.owner === civ.id && p.occupier == null && (!p.settlement || p.stability >= EMPIRE.stability);

export function empireMeasure(state, civ, baseline) {
  const ids = baseline || inhabited(state).map(p => p.id);
  const held = ids.filter(id => heldBy(state, civ, state.provinces[id]));
  const world = inhabited(state).reduce((s, p) => s + p.pop.civilians, 0) || 1;
  const pop = held.reduce((s, id) => s + (state.provinces[id].pop?.civilians || 0), 0);
  return { prov: held.length / Math.max(1, ids.length), pop: pop / world, held: held.length, of: ids.length };
}

export function whyNotEmpire(state, civ) {
  if (!has(civ, EMPIRE.needsTech)) return 'Needs Imperial administration';
  const m = empireMeasure(state, civ);
  if (m.prov < EMPIRE.minShare) return `Rule at least ${Math.round(EMPIRE.minShare * 100)}% of the inhabited provinces first (you rule ${Math.round(m.prov * 100)}%)`;
  if (civ.authority < EMPIRE.proclaim.authority) return `Needs ${EMPIRE.proclaim.authority} Authority`;
  if (civ.unity < EMPIRE.proclaim.unity) return `Needs ${EMPIRE.proclaim.unity} Unity`;
  return null;
}
export function proclaimEmpire(state, civ) {
  post(civ, 'authority', -EMPIRE.proclaim.authority, 'ambition');
  post(civ, 'unity', -EMPIRE.proclaim.unity, 'ambition');
  const a = { id: state.nextId++, civ: civ.id, kind: 'empire', stage: 'claim', since: state.day, anchors: [], heart: 0, hold: 0,
    baseline: inhabited(state).map(p => p.id), paused: null, known: state.civs.map(c => c.id), stalled: null,
    history: [{ day: state.day, text: 'Proclaimed' }] };
  state.ambitions.push(a);
  log(state, civ.id, `${civ.short} proclaims ${EMPIRE.label}: one crown over the known world. Every court hears it.`, true);
  return a;
}
function stepEmpire(state, a) {
  const civ = state.civs[a.civ];
  // newly settled land joins the baseline; nothing ever leaves it
  const base = new Set(a.baseline);
  for (const p of inhabited(state)) if (!base.has(p.id)) a.baseline.push(p.id);
  const m = empireMeasure(state, civ, a.baseline);
  a.measure = { prov: Math.round(m.prov * 1000) / 10, pop: Math.round(m.pop * 1000) / 10, held: m.held, of: m.of };
  const ok = m.prov >= EMPIRE.provShare && m.pop >= EMPIRE.popShare;
  if (!ok) {
    if (a.stage === 'running') {
      a.history.push({ day: state.day, text: 'The hold was broken' });
      log(state, civ.id, `${civ.short}'s grip slips: the empire no longer holds enough of the world. The count starts again.`, true);
    }
    a.stage = 'claim'; a.hold = 0; a.paused = null;
    return false;
  }
  if (a.stage !== 'running') {
    a.stage = 'running'; a.hold = 0;
    a.history.push({ day: state.day, text: 'The world is held' });
    log(state, civ.id, `${civ.short} now rules most of the world. If it holds for ${EMPIRE.holdMonths} months, the empire is eternal.`, true);
  }
  const short = Object.entries(EMPIRE.upkeep).find(([k, v]) => (civ.stock[k] ?? 0) < v);
  if (short) { a.paused = `Short of ${short[0]} for governors and garrisons`; return false; }
  for (const [k, v] of Object.entries(EMPIRE.upkeep)) post(civ, k, -v, 'ambition');
  a.paused = null;
  return ++a.hold >= EMPIRE.holdMonths;
}

// ------------------------------------------------------------------ End of Mortality
// a Black Sanctum stands in a free town of the realm with an ossuary, or on land the Deathly influence has touched
export function sanctumSites(state, civ) {
  return settledProvinces(state, civ).filter(p => p.occupier == null && (p.settlement.buildings.some(b => b.type === 'ossuary') || stageOf(p, 'deathly') >= 1));
}
export function whyNotMortality(state, civ) {
  if (!has(civ, MORTALITY.needsTech)) return 'Needs Soul binding';
  if (!permits(civ)) return 'The realm\'s law must permit the raising of the dead';
  const n = sanctumsNeeded(state), s = sanctumSites(state, civ).length;
  if (s < n) return `Hold ${n} towns with an ossuary or Deathly land for the sanctums (you have ${s})`;
  if (civ.authority < MORTALITY.proclaim.authority) return `Needs ${MORTALITY.proclaim.authority} Authority`;
  if (civ.unity < MORTALITY.proclaim.unity) return `Needs ${MORTALITY.proclaim.unity} Unity`;
  return null;
}
export function proclaimMortality(state, civ) {
  post(civ, 'authority', -MORTALITY.proclaim.authority, 'ambition');
  post(civ, 'unity', -MORTALITY.proclaim.unity, 'ambition');
  const a = { id: state.nextId++, civ: civ.id, kind: 'mortality', stage: 'anchors', since: state.day, anchors: [], heart: 0, hold: 0,
    paused: null, known: [civ.id], stalled: null, history: [{ day: state.day, text: 'Proclaimed' }] };
  state.ambitions.push(a);
  log(state, civ.id, `${civ.short} resolves to end mortality itself. Raise ${sanctumsNeeded(state)} Black Sanctums, then begin the Long Night.`);
  return a;
}

// provinces inside the rite's reach (graph distance from any standing sanctum)
export function riteReach(state, a) {
  if (a.kind !== 'mortality' || (a.stage !== 'heart' && a.stage !== 'running')) return new Set();
  const r = MORTALITY.reach0 + Math.floor((a.riteMonths || 0) / MORTALITY.reachEvery);
  const dist = new Map();
  const q = [];
  for (const n of a.anchors) if (n.done) { dist.set(n.prov, 0); q.push(n.prov); }
  for (let i = 0; i < q.length; i++) {
    const d = dist.get(q[i]);
    if (d >= r) continue;
    for (const nb of state.provinces[q[i]].neighbors) if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
  }
  return new Set(dist.keys());
}
export function warded(state, p) {
  const owner = p.owner != null ? state.civs[p.owner] : null;
  if (owner && has(owner, 'warding_circles')) return true;
  if (owner && p.settlement && keptRealm(state, owner)) return true;
  return !!p.settlement?.buildings.some(b => b.type === 'temple' && b.method === 'warding');
}
// CLS-01: keepers of the dead (priests, clerics, paladins, inquisitors, archmages, soulbinders and
// the masters of their lines) at home ward every town of their realm, as Warding circles do
const KEEPER_HOME = new Set(['home', 'guard', 'retired', 'training']);
const keptCache = new WeakMap();
export function keepersOf(state, civ) {
  if (permits(civ)) return [];
  return state.characters.filter(c => c.civ === civ.id && c.health !== 'dead' && KEEPER_HOME.has(c.status) && isAny(c, KEEPERS_OF_THE_DEAD));
}
export function keptRealm(state, civ) {
  const e = keptCache.get(civ);
  if (e && e.day === state.day && e.n === state.characters.length) return e.kept;
  const kept = keepersOf(state, civ).length > 0;
  keptCache.set(civ, { day: state.day, n: state.characters.length, kept });
  return kept;
}

// VIC-01 accounting
function tagBaseline(state, a) {
  let B = 0;
  for (const p of inhabited(state)) { p.pop.base = p.pop.civilians; p.pop.bound ||= 0; p.pop.boundBase ||= 0; B += p.pop.civilians; }
  a.B = B;
}
export function mortalityMeasure(state, a) {
  let boundBase = 0, bound = 0, living = 0;
  for (const p of state.provinces) {
    if (!p.pop) continue;
    boundBase += p.pop.boundBase || 0; bound += p.pop.bound || 0; living += p.pop.civilians;
  }
  return { base: a.B ? boundBase / a.B : 0, share: bound + living ? bound / (bound + living) : 0, bound, boundBase, living };
}
// tagged living never exceed the living (deaths remove tagged people proportionally)
function settleTags(p) {
  if (p.pop.base != null && p.pop.base > p.pop.civilians) p.pop.base = p.pop.civilians;
  if ((p.pop.bound || 0) > (p.pop.undead || 0)) {
    const f = (p.pop.undead || 0) / p.pop.bound;
    p.pop.boundBase = Math.floor((p.pop.boundBase || 0) * f); p.pop.bound = p.pop.undead || 0;
  }
}

// one month of the Long Night (while the rite or the binding runs, undisturbed)
function bindWorld(state, a) {
  const civ = state.civs[a.civ];
  const reach = riteReach(state, a);
  a.reach = [...reach].sort((x, y) => x - y); // read by the environment (Deathly pressure)
  let n = 0;
  for (const id of reach) {
    const p = state.provinces[id];
    if (!p.pop || !p.settlement || p.pop.civilians <= 0) continue;
    settleTags(p);
    const rate = MORTALITY.convert * (p.owner === civ.id ? MORTALITY.ownFactor : 1) * (warded(state, p) ? MORTALITY.wardFactor : 1);
    const k = Math.floor(p.pop.civilians * rate);
    if (k <= 0) continue;
    const kb = p.pop.base ? Math.round(k * Math.min(1, p.pop.base / p.pop.civilians)) : 0;
    p.pop.civilians -= k; p.pop.base = Math.max(0, (p.pop.base || 0) - kb);
    p.pop.undead = (p.pop.undead || 0) + k; p.pop.bound = (p.pop.bound || 0) + k; p.pop.boundBase = (p.pop.boundBase || 0) + kb;
    n += k;
    // ledger: the bound leave the living and join the deathless of the province's owner
    const o = state.civs[p.owner].stats;
    o.deaths += k; o.raised = (o.raised || 0) + k; o.bound = (o.bound || 0) + k;
  }
  a.boundTotal = (a.boundTotal || 0) + n;
}
// Wards lay bound souls to rest wherever they stand (counterplay, every month, rite or not).
export function monthlyRest(state) {
  for (const p of state.provinces) {
    if (!p.pop || !p.pop.bound) continue;
    settleTags(p);
    if (!warded(state, p)) continue;
    const k = Math.ceil(p.pop.bound * MORTALITY.restRate);
    const kb = Math.min(p.pop.boundBase || 0, Math.round(k * (p.pop.boundBase || 0) / p.pop.bound));
    p.pop.bound -= k; p.pop.boundBase = (p.pop.boundBase || 0) - kb; p.pop.undead -= k;
    if (p.owner != null) { const o = state.civs[p.owner].stats; o.laid = (o.laid || 0) + k; }
  }
}

function canPay(civ, cost) { return Object.entries(cost).find(([k, v]) => (k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k] ?? 0) < v)?.[0] || null; }
function pay(civ, cost) { for (const [k, v] of Object.entries(cost)) post(civ, k, -v, 'ambition'); }

// the rite stage ('heart') and the binding stage ('running'); returns true on completion
function stepMortality(state, a, disrupted) {
  const civ = state.civs[a.civ];
  if (a.stage === 'heart') {
    if (disrupted) { a.stalled = disrupted; return false; }
    const s = canPay(civ, MORTALITY.ritualCost);
    if (s) { a.stalled = `Short of ${s}`; return false; }
    pay(civ, MORTALITY.ritualCost);
    a.riteMonths = (a.riteMonths || 0) + 1;
    a.heart = a.riteMonths;
    bindWorld(state, a);
    if (a.riteMonths >= MORTALITY.ritualMonths) {
      a.stage = 'running'; a.hold = 0;
      a.history.push({ day: state.day, text: 'The rite is complete' });
      log(state, civ.id, `The Long Night is complete. If ${civ.short} keeps the bound for ${MORTALITY.holdMonths} months, mortality is ended.`, true);
    }
    return false;
  }
  if (a.stage === 'running') {
    a.paused = disrupted || null;
    if (disrupted) { a.hold = 0; return false; }
    const s = canPay(civ, MORTALITY.ritualCost);
    if (s) { a.paused = `Short of ${s} to sustain the rite`; a.hold = 0; return false; }
    pay(civ, MORTALITY.ritualCost);
    a.riteMonths = (a.riteMonths || 0) + 1;
    bindWorld(state, a);
    const m = mortalityMeasure(state, a);
    a.measure = { base: Math.round(m.base * 1000) / 10, share: Math.round(m.share * 1000) / 10 };
    if (m.base >= MORTALITY.threshold && m.share >= MORTALITY.threshold) return ++a.hold >= MORTALITY.holdMonths; // a hold under way runs to its end
    a.hold = 0; a.paused = `Bound ${a.measure.base}% of the tagged living and ${a.measure.share}% of all people; both must reach ${MORTALITY.threshold * 100}%`;
    if (a.riteMonths >= MORTALITY.spendMonths) spendLongNight(state, a);
    return false;
  }
  return false;
}

// A Long Night is not endless: after MORTALITY.spendMonths of binding without ending mortality the dark
// spends itself. The ambition fails; the bound, no longer held by any rite, fade like other raised dead.
function spendLongNight(state, a) {
  const civ = state.civs[a.civ];
  a.stage = 'abandoned'; a.ended = state.day; a.spent = true; a.hold = 0;
  a.history.push({ day: state.day, text: 'The Long Night spent itself' });
  if (!(state.ambitions || []).some(x => x !== a && x.kind === 'mortality' && (x.stage === 'heart' || x.stage === 'running')))
    for (const p of state.provinces) if (p.pop && p.pop.bound) { p.pop.bound = 0; p.pop.boundBase = 0; }
  log(state, null, `${civ.short}'s Long Night spends itself after ${a.riteMonths} months: mortality endures. The bound are held no longer and begin to fade.`, true);
}

// called from monthlyAmbitions for non-restoration kinds after the shared anchor work
export function stepVictory(state, a, disrupted) {
  if (a.kind === 'empire') return stepEmpire(state, a);
  if (a.kind === 'mortality') return stepMortality(state, a, disrupted);
  return false;
}
export function startRite(state, civ, a) {
  if (!a.B) tagBaseline(state, a);
  a.stage = 'heart'; a.heart ||= 0;
  a.history.push({ day: state.day, text: 'The Long Night begins' });
  for (const c of state.civs) if (!a.known.includes(c.id)) a.known.push(c.id);
  log(state, civ.id, `${civ.short} begins the Long Night. From its Black Sanctums the dark spreads outward, binding the living as deathless.`, true);
}
export function threatOf(a) {
  if (a.kind === 'empire') return a.stage === 'running' ? 0.5 : (a.measure?.prov || 0) > 55 ? 0.25 : 0.05;
  if (a.kind === 'mortality') return a.stage === 'running' ? 0.6 : a.stage === 'heart' ? 0.45 : 0.1;
  return a.stage === 'running' ? 0.5 : a.stage === 'heart' ? 0.25 : 0.1;
}

// Deathly pressure of the Long Night (env.js sources)
const reachSets = new WeakMap();
export function longNightAt(state, pid) {
  for (const a of state.ambitions || []) {
    if (a.kind !== 'mortality' || !a.reach || (a.stage !== 'heart' && a.stage !== 'running')) continue;
    let set = reachSets.get(a.reach);
    if (!set) { set = new Set(a.reach); reachSets.set(a.reach, set); }
    if (set.has(pid)) return true;
  }
  return false;
}
