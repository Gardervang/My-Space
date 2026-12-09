// The Reckoning (the fifth age): the pressure behind the world's hidden dangers, the omens that
// foreshadow them from the first age on, and the world crisis that ends the age of ambition.
//
// Three dangers sleep in every world, each with its own pressure and its own causes. Pressure only
// grows from things that are truly connected to the danger:
//   The Deathless Age      the dead raised in the world, realms that permit it, the arts of death,
//                          a court that seeks to end mortality, a broken ward that let death loose.
//   The World Reclaimed    industrial taint across the land, the forests felled, a wild forest
//                          slain or burned; a forest heard and recognized calms it.
//   The Second Sundering   sanctums of the old world taken, relics hoarded, leyline crystal mined,
//                          a court that would restart the old world's engine; sealed sanctums calm it.
// One of the three is also the world's *external* danger: it draws nearer on its own, whatever the
// realms do, so that the Reckoning comes even to a world that avoided every dangerous path.
//
// Each danger has an omen site placed when the world is made: a barrow of black stone, a heart-tree,
// a buried obelisk. A realm that surveys it sees the first omen; as the world's ages turn, the
// omens it has seen deepen (four in all), until in the Age of Ascendancy their meaning is clear. A
// realm that knows an omen can keep watch over it (a vigil, a tending, a warding), easing the
// pressure. In the Age of Wonders sister sites wake across the world: where the crisis will rise.
//
// Pressure runs to 100. A danger breaks through only in the Age of Ascendancy or later, and not
// before the Reckoning's earliest year; until then its seals strain at 99. A breach begins the Age
// of Reckoning; so does a Grand Ambition set in motion, and the deadline. Which danger rises then:
// the one that broke through; else the one an ambition fed (the End of Mortality wakes the
// Deathless, the Restoration the Second Sundering); else the one under the most pressure.
// The crises themselves follow below. A sandbox world (rules.sandbox) has omens but no crisis.
import { makeLocalRng, hashString } from './rng.js';
import { post, log, settledProvinces, has, findPath, routeDays } from './sim.js';
import { makePeace } from './war.js';
import { rand } from './rng.js';
import { chronicle, chronicleAll } from './legacy.js';
import { notify } from './events.js';
import { totalUndead, permits } from './paths.js';
import { ageWindow, campaignYears } from './ages.js';
import { activeAmbitions } from './ambition.js';

export const RECK = {
  kinds: ['deathless', 'reclaimed', 'sundering'],
  breachAge: 4, max: 100, strain: 99,
  externalShare: 0.9,      // the external danger reaches 100 by 90% of the way to the Reckoning's deadline
  vigil: { relief: 10, cooldownDays: 2 * 365, cost: { gold: 80, unity: 60 } },
  sisters: { vertical: 3, standard: 2, small: 1 },
  words: [[25, 'quiet'], [50, 'stirring'], [75, 'restless'], [99, 'straining'], [Infinity, 'broken']],
};

export const DANGERS = {
  deathless: {
    label: 'The Deathless Age', site: 'barrow of black stone', foe: 'the Deathless',
    vigil: { label: 'Keep a vigil', verb: 'keep a vigil at', needs: (civ, state) => settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'temple')) ? null : 'Needs a temple in the realm' },
    omens: [
      'A barrow of black stone, older than the Sundering. Nothing grows on it, and the shepherds will not graze their flocks nearby.',
      'The barrow is cold in high summer. Grave-goods taken from it are found back inside, turned to face the door.',
      'Other barrows like it are found across the world, and they answer one another. Necromancers say they hear a voice in them.',
      'The barrows are not tombs. They are barracks: a host of the dead lies waiting there for a command it was given before the Sundering.',
    ],
    feeds: 'the dead raised in the world, realms that permit it, the arts of death, the End of Mortality, a broken ward',
  },
  reclaimed: {
    label: 'The World Reclaimed', site: 'heart-tree', foe: 'the Reclaiming',
    vigil: { label: 'Tend the heart-tree', verb: 'tend', needs: (civ) => has(civ, 'grove_rites') || has(civ, 'heartwood_pact') || civ.path === 'verdant' ? null : 'Needs Grove rites, the Heartwood pact or a verdant realm' },
    omens: [
      'A tree as wide as a hall stands alone in the wild. Its roots run under the hills for miles, and its bark is warm to the touch.',
      'Where the land is scarred, the heart-tree\'s roots push towards the scar. Felled forests grow back in a season around it.',
      'Seedlings of the heart-tree spring up far apart across the world, always where the land was hurt worst. The druids are afraid.',
      'The heart-tree is the old world\'s gardener. It is waking to take back what was taken, and it does not know the difference between a mine and a city.',
    ],
    feeds: 'industrial taint, the forests felled, a wild forest slain or burned (a forest recognized calms it)',
  },
  sundering: {
    label: 'The Second Sundering', site: 'buried obelisk', foe: 'the Unmaking',
    vigil: { label: 'Ward the obelisk', verb: 'ward', needs: (civ) => has(civ, 'warding_circles') || has(civ, 'ward_lore') ? null : 'Needs Warding circles or Ward lore' },
    omens: [
      'Explorers have found an obelisk half-buried in the earth, covered in symbols nobody can read.',
      'Scholars find that the obelisk reacts to anything supernatural near it: it hums, and the symbols shift.',
      'Other obelisks have been found across the world, an ancient network. Some courts have learned to draw power from them.',
      'The obelisks did not make power. They held something in. Every sanctum opened and every crystal mined weakens the seals that ended the old world.',
    ],
    feeds: 'sanctums of the old world taken, relics hoarded, leyline crystal mined, the Great Restoration (sealed sanctums calm it)',
  },
};

const r2 = (x) => Math.round(x * 100) / 100;
export const pressureWord = (v) => RECK.words.find(([t]) => v < t)[1];

// ------------------------------------------------------------------ setup
export function placeReckoning(state) {
  if (state.reckoning) return;
  const r = makeLocalRng(hashString('reckoning:' + state.seed));
  const caps = new Set(state.civs.flatMap(c => [c.capital, ...state.provinces[c.capital].neighbors]));
  const used = new Set(state.crisis ? [state.crisis.src] : []);
  const pick = (ok) => {
    const pool = state.provinces.filter(p => !used.has(p.id) && !caps.has(p.id) && p.owner === null && !p.settlement && ok(p));
    const all = pool.length ? pool : state.provinces.filter(p => !used.has(p.id) && !caps.has(p.id) && p.owner === null && !p.settlement);
    const p = all[Math.floor(r() * all.length)];
    if (p) used.add(p.id);
    return p ? p.id : null;
  };
  const sites = {
    deathless: [pick(p => p.terrain === 'hills' || p.terrain === 'marsh')],
    reclaimed: [pick(p => p.terrain === 'forest')],
    sundering: [pick(p => p.terrain === 'plains' || p.terrain === 'hills' || !!p.ruin)],
  };
  for (const [k, ids] of Object.entries(sites)) for (const id of ids) if (id != null) state.provinces[id].omen = k;
  state.reckoning = {
    pressure: { deathless: 0, reclaimed: 0, sundering: 0 },
    external: RECK.kinds[Math.floor(r() * RECK.kinds.length)],
    sites, seen: { taken: 0, sealed: 0, forest: null, ward: false }, breach: null, crisis: null, history: [], vigils: {},
  };
}

// Sister sites wake in the Age of Wonders: where the crisis will rise.
function wakeSisters(state) {
  const R = state.reckoning;
  const n = RECK.sisters[state.mapSize === 'vertical' ? 'vertical' : state.mapSize === 'small' ? 'small' : 'standard'];
  const r = makeLocalRng(hashString('reckoning:sisters:' + state.seed));
  const caps = new Set(state.civs.flatMap(c => [c.capital, ...state.provinces[c.capital].neighbors]));
  for (const k of RECK.kinds) {
    for (let i = 0; i < n; i++) {
      const pool = state.provinces.filter(p => !p.omen && !p.settlement && !caps.has(p.id) && (state.crisis?.src !== p.id));
      if (!pool.length) break;
      const p = pool[Math.floor(r() * pool.length)];
      p.omen = k; R.sites[k].push(p.id);
    }
  }
}

// ------------------------------------------------------------------ pressure
// What feeds each danger this month (points of pressure), and why.
export function pressureSources(state) {
  const out = { deathless: [], reclaimed: [], sundering: [] };
  const civs = state.civs.filter(c => !c.fallen);
  const amb = activeAmbitions(state);
  // the Deathless
  const undead = civs.reduce((s, c) => s + totalUndead(state, c), 0);
  if (undead) out.deathless.push(['the raised dead', undead / 60000]);
  const permit = civs.filter(c => permits(c)).length;
  if (permit) out.deathless.push(['realms that permit raising the dead', 0.05 * permit]);
  const deathArts = civs.reduce((s, c) => s + ['death_lore', 'reanimation', 'soul_binding'].filter(t => c.known[t]).length, 0);
  if (deathArts) out.deathless.push(['the arts of death', 0.01 * deathArts]);
  for (const a of amb) if (a.kind === 'mortality') out.deathless.push(['the End of Mortality', a.stage === 'anchors' ? 1.5 : 3]);
  // the Reclaiming
  const settled = state.provinces.filter(p => p.settlement);
  const taint = settled.length ? settled.reduce((s, p) => s + ((p.env || {}).industrial || 0), 0) / settled.length : 0;
  if (taint > 0.5) out.reclaimed.push(['industrial taint', taint / 120]);
  const felling = settled.reduce((s, p) => s + p.settlement.buildings.filter(b => b.type === 'forest').length, 0);
  if (felling) out.reclaimed.push(['the forests felled', felling / 500]);
  if (state.crisis && state.crisis.stage === 'spreading') out.reclaimed.push(['the Weeping Forest', 0.1]);
  // the Unmaking
  const finds = (state.finds || []).length;
  if (finds) out.sundering.push(['relics hoarded', finds / 160]);
  const crystal = settled.reduce((s, p) => s + p.settlement.buildings.filter(b => b.type === 'crystal').length, 0);
  if (crystal) out.sundering.push(['leyline crystal mined', crystal / 100]);
  for (const a of amb) if ((a.kind || 'restoration') === 'restoration') out.sundering.push(['the Great Restoration', a.stage === 'anchors' ? 1 : 3]);
  // causes count in proportion to the campaign: a long campaign's pressure gathers over its longer span
  const k = 100 / campaignYears(state);
  for (const list of Object.values(out)) for (const x of list) x[1] *= k;
  // the external danger draws nearer on its own
  const R = state.reckoning;
  if (R) {
    const months = Math.max(12, ageWindow(state, 5).deadline * 12 * RECK.externalShare);
    out[R.external].push(['something beyond the world', RECK.max / months]);
  }
  return out;
}

function shift(state, kind, amt, why) {
  const R = state.reckoning;
  R.pressure[kind] = r2(Math.max(0, Math.min(RECK.max, R.pressure[kind] + amt)));
  if (why && Math.abs(amt) >= 5) R.history.push({ day: state.day, kind, amt: r2(amt), why });
}

export function monthlyReckoning(state) {
  const R = state.reckoning;
  if (!R || (state.rules && state.rules.noEvents)) return;
  // one-time shifts from what happened in the world
  const sites = state.provinces.filter(p => p.site);
  const taken = sites.filter(p => p.site.sanctum === 'taken').length, sealed = sites.filter(p => p.site.sanctum === 'sealed').length;
  if (taken > R.seen.taken) shift(state, 'sundering', 2 * (taken - R.seen.taken), 'a sanctum of the old world was taken');
  if (sealed > R.seen.sealed) shift(state, 'sundering', -2 * (sealed - R.seen.sealed), 'a sanctum was sealed');
  R.seen.taken = taken; R.seen.sealed = sealed;
  const fo = state.crisis && state.crisis.outcome;
  if (fo && R.seen.forest !== fo) {
    R.seen.forest = fo;
    const d = { slain: 20, burned: 8, recognized: -15, broken: 0 }[fo] || 0;
    if (d) shift(state, 'reclaimed', d, `the Weeping Forest was ${fo}`);
    if (fo === 'broken') shift(state, 'deathless', 15, 'a ward of the old world broke');
  }
  // monthly growth from every cause; before the Ascendancy (and the Reckoning's earliest year) the seals hold
  const src = pressureSources(state);
  const canBreak = (state.age || 1) >= RECK.breachAge && state.day / 365 >= ageWindow(state, 5).floor;
  for (const k of RECK.kinds) {
    const add = src[k].reduce((s, [, v]) => s + v, 0);
    R.pressure[k] = r2(Math.min(canBreak && !R.breach && !R.crisis ? RECK.max : RECK.strain, R.pressure[k] + add));
  }
  if (canBreak && !R.breach && !R.crisis) {
    const k = RECK.kinds.find(x => R.pressure[x] >= RECK.max);
    if (k) {
      R.breach = k;
      R.history.push({ day: state.day, kind: k, why: 'broke through' });
      log(state, null, `${DANGERS[k].label.replace(/^The /, 'The ')}: the seals have broken. ${DANGERS[k].foe[0].toUpperCase() + DANGERS[k].foe.slice(1)} ${k === 'reclaimed' ? 'is' : 'are'} loose in the world.`, true);
    }
  }
  omens(state);
}

// ------------------------------------------------------------------ omens
// Each realm's omens deepen: the first when it surveys a site, the rest as the world's ages turn.
function omens(state) {
  const R = state.reckoning;
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    civ.omens ||= {};
    for (const k of RECK.kinds) {
      const seenSite = R.sites[k].find(id => civ.knowledge[id] === 2);
      let st = civ.omens[k] || 0;
      if (!st && seenSite == null) continue;
      const want = Math.min(4, Math.max(1, state.age || 1));
      if (st >= want) continue;
      st = st ? st + 1 : 1;
      civ.omens[k] = st;
      const at = state.provinces[seenSite ?? R.sites[k][0]];
      if (civ.id === state.playerCiv) notify(state, civ.id, { kind: 'omen', danger: k, stage: st, prov: at.id });
      if (st === 1) chronicle(state, civ, 'omen', `The ${DANGERS[k].site[0].toUpperCase() + DANGERS[k].site.slice(1)} of ${at.name}`, DANGERS[k].omens[0], { danger: k });
      if (st === 4) chronicle(state, civ, 'omen', `The Forgotten Warning`, DANGERS[k].omens[3], { danger: k });
      log(state, civ.id, `Omen (${at.name}): ${DANGERS[k].omens[st - 1]}`);
    }
  }
}
export const omenStage = (civ, k) => (civ.omens || {})[k] || 0;
// what a realm may know of a danger: its site always, its pressure from the second omen, its causes and
// name from the fourth
export function dangerView(state, civ, k) {
  const R = state.reckoning, st = omenStage(civ, k);
  if (!R || !st) return null;
  return {
    kind: k, stage: st, site: R.sites[k].filter(id => civ.knowledge[id] >= 1), text: DANGERS[k].omens[st - 1],
    name: st >= 4 ? DANGERS[k].label : `The ${DANGERS[k].site}`,
    word: st >= 2 ? pressureWord(R.pressure[k]) : null, feeds: st >= 3 ? DANGERS[k].feeds : null,
    external: st >= 4 && R.external === k,
  };
}

// ------------------------------------------------------------------ the vigil
export function whyNotVigil(state, civ, k) {
  const R = state.reckoning;
  if (!R || !DANGERS[k]) return 'Unknown danger';
  if (R.crisis) return 'It is too late for vigils';
  if (omenStage(civ, k) < 2) return 'Your scholars do not yet understand the omen';
  const last = ((R.vigils[civ.id] || {})[k]);
  if (last != null && state.day - last < RECK.vigil.cooldownDays) return `Kept until ${Math.floor((last + RECK.vigil.cooldownDays) / 365) + 1}`;
  const why = DANGERS[k].vigil.needs(civ, state);
  if (why) return why;
  for (const [res, v] of Object.entries(RECK.vigil.cost)) if ((res === 'unity' ? civ.unity : civ.stock[res]) < v) return `Needs ${v} ${res}`;
  return null;
}
export function keepVigil(state, civ, k) {
  for (const [res, v] of Object.entries(RECK.vigil.cost)) post(civ, res, -v, 'reckoning');
  (state.reckoning.vigils[civ.id] ||= {})[k] = state.day;
  shift(state, k, -RECK.vigil.relief, `${civ.short} kept watch`);
  log(state, civ.id, `${civ.short}: ${DANGERS[k].vigil.label.toLowerCase()} (${DANGERS[k].site}). The omens quieten for a while.`);
}
export function aiVigil(state, civ, act) {
  const R = state.reckoning;
  if (!R || R.crisis) return;
  for (const k of RECK.kinds) {
    if (R.pressure[k] < 50 || whyNotVigil(state, civ, k)) continue;
    if (civ.stock.gold < 300 || civ.unity < 200) return;
    act(state, civ, { type: 'vigil', danger: k }, `${DANGERS[k].vigil.label}: the omens are ${pressureWord(R.pressure[k])}.`);
    return;
  }
}

// ------------------------------------------------------------------ the turning of an age
export function reckoningOnAge(state, n) {
  const R = state.reckoning;
  if (!R) return;
  if (n === 3) wakeSisters(state);
  if (n === 5) beginReckoning(state);
}

// Which danger rises when the Reckoning begins.
export function risingDanger(state) {
  const R = state.reckoning;
  if (R.breach) return { kind: R.breach, how: 'breach' };
  const amb = activeAmbitions(state).find(a => a.stage === 'heart' || a.stage === 'running');
  if (amb && (amb.kind || 'restoration') !== 'empire') return { kind: amb.kind === 'mortality' ? 'deathless' : 'sundering', how: 'ambition', civ: amb.civ };
  const k = [...RECK.kinds].sort((a, b) => R.pressure[b] - R.pressure[a] || (a === R.external ? -1 : b === R.external ? 1 : 0))[0];
  return { kind: k, how: R.pressure[k] >= 50 && k !== R.external ? 'accident' : 'external' };
}

export function beginReckoning(state) {
  const R = state.reckoning;
  if (R.crisis) return;
  const rise = risingDanger(state);
  R.rising = rise;
  if (state.rules && state.rules.sandbox) {
    log(state, null, 'The Age of Reckoning begins, but in this world the seals hold: no crisis rises (sandbox).', true);
    return;
  }
  startWorldCrisis(state, rise);
}

// ------------------------------------------------------------------ the world crises
// The danger rises from its omen sites (the sources). Each crisis tests something different:
//   The Deathless Age      the barrows open and the dead march: hosts of the Deathless spread into
//                          the land around and raid like any foe (armies clear them). Armies can
//                          storm a barrow; a consecration (a temple in the realm) breaks it best.
//   The World Reclaimed    the heart-trees' roots take the land: overgrowth spreads from them, the
//                          towns it covers lose their trade and growth and at last their buildings.
//                          Soldiers can cut it back from a province, and storm a heart-tree at half
//                          the effect; the rites of the grove (grove rites, the heartwood pact,
//                          ward lore, or a verdant realm) end it.
//   The Second Sundering   rifts open at the obelisks and the world comes apart around them: people
//                          vanish, stability fails. Swords cannot cut a tear in the world: only
//                          the seal (warding circles or ward lore, with leyline crystal) closes it.
// Each source has power (100). Power grows back slowly while the source stands; storming it with an
// army or performing its rite wears it down; at nothing the source is broken. When every source is
// broken the crisis wanes: the land recovers over a year and the world has survived. A realm that
// has read the fourth omen performs the rite half again as well. Every contribution is recorded.
export const WORLD_CRISIS = {
  power: 100, regrow: 2, warnMonths: 6, waneMonths: 12,
  exhaust: { years: 15, rate: 4 },                     // after this long the crisis begins to spend itself
  rite: { days: 180, cost: { gold: 50, unity: 250 }, mana: 15, crystal: 1.5, power: 40, understood: 1.5 },
  assault: { min: 500, per: 25, loss: [0.06, 0.14] },  // power broken per 25 soldiers; casualties
  prune: { min: 300, days: 120, loss: [0.03, 0.08] },
  spread: { reclaimed: 0.3, sundering: 0.2, max: 6 },  // a month per source; provinces per source at most
  host: { chance: 0.35, strength: 300, max: 1500 },    // the Deathless raise a host beside a barrow
  taint: { reclaimed: { tax: -30, growth: -50, happiness: -8 }, sundering: { happiness: -10, growth: -60 }, unmake: 0.004, rootMonths: 24 },
  effect: { deathless: 1, reclaimed: 0.5, sundering: 0 }, // what an army's assault achieves
};
const C_LABEL = { assault: 'Storm it', rite: { deathless: 'Consecrate the barrow', reclaimed: 'Perform the grove rite', sundering: 'Seal the rift' }, prune: 'Cut back the overgrowth' };
export const riteLabel = (kind) => C_LABEL.rite[kind];
const riteNeeds = {
  deathless: (state, civ) => has(civ, 'grave_wardens') || settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'temple')) ? null : 'Needs a temple in the realm, or Grave wardens',
  reclaimed: (state, civ) => has(civ, 'grove_rites') || has(civ, 'heartwood_pact') || has(civ, 'ward_lore') || civ.path === 'verdant' ? null : 'Needs Grove rites, the Heartwood pact, Ward lore or a verdant realm',
  sundering: (state, civ) => has(civ, 'warding_circles') || has(civ, 'ward_lore') ? null : 'Needs Warding circles or Ward lore',
};

// A source holds against the whole world: the more realms there are to answer it, the stronger it is.
export const sourcePower = (state) => WORLD_CRISIS.power * Math.max(2, state.civs.filter(c => !c.fallen).length) / 2;
export const worldCrisis = (state) => state.reckoning?.crisis || null;
export const crisisLive = (state) => { const c = worldCrisis(state); return !!c && (c.stage === 'rising' || c.stage === 'raging'); };
const HOW = {
  breach: 'The seals broke under the pressure the realms had laid on them.',
  ambition: 'A Grand Ambition, set in motion, broke what held it.',
  accident: 'Nobody meant it. What the realms did for their own ends woke it.',
  external: 'Whatever the realms had done, it was always coming.',
};

export function startWorldCrisis(state, rise) {
  const R = state.reckoning, D = DANGERS[rise.kind];
  const full = sourcePower(state);
  const sources = [...new Set(R.sites[rise.kind])].map(id => ({ prov: id, power: full, full }));
  R.crisis = { kind: rise.kind, how: rise.how, by: rise.civ ?? null, since: state.day, stage: 'rising', until: state.day + WORLD_CRISIS.warnMonths * 30,
    sources, taint: [], contrib: {}, broken: [], outcome: null, ended: null, covenant: [], shunned: [] };
  for (const p of sources.map(x => state.provinces[x.prov])) for (const civ of state.civs) if (!civ.fallen && civ.knowledge[p.id] < 1) civ.knowledge[p.id] = 1;
  log(state, null, `${D.label} begins. ${HOW[rise.how]} ${D.foe[0].toUpperCase() + D.foe.slice(1)} rise${rise.kind === 'reclaimed' ? 's' : ''} at ${sources.map(x => state.provinces[x.prov].name).join(', ')}.`, true);
  chronicleAll(state, 'crisis', D.label, `${D.label} begins. ${HOW[rise.how]}`, { danger: rise.kind });
  if (state.civs[state.playerCiv]) notify(state, state.playerCiv, { kind: 'reckoning', danger: rise.kind, how: rise.how });
  formCovenant(state, R.crisis);
}

const near = (state, c, id) => c.sources.some(x => x.prov === id) || c.taint.includes(id);
function spreadTaint(state, c, R) {
  const W = WORLD_CRISIS;
  if (c.taint.length >= W.spread.max * c.sources.length) return;
  for (const src of c.sources) {
    if (R() >= W.spread[c.kind]) continue;
    const front = [src.prov, ...c.taint].filter(id => state.provinces[id].neighbors.some(n => !near(state, c, n)));
    if (!front.length) continue;
    const from = state.provinces[front[Math.floor(R() * front.length)]];
    const opts = from.neighbors.filter(n => !near(state, c, n) && state.provinces[n].terrain !== (c.kind === 'reclaimed' ? 'mountains' : '-'));
    if (!opts.length) continue;
    const q = state.provinces[opts[Math.floor(R() * opts.length)]];
    c.taint.push(q.id); (c.since_ ||= {})[q.id] = state.day;
    if (q.owner !== null) log(state, q.owner, c.kind === 'reclaimed' ? `The roots of the Reclaiming have taken ${q.name}.` : `The world is coming apart in ${q.name}: the Unmaking has reached it.`, true);
  }
}
function raiseHosts(state, c, R) {
  const W = WORLD_CRISIS.host;
  for (const src of c.sources) {
    if (R() >= W.chance) continue;
    const p = state.provinces[src.prov];
    const free = p.neighbors.map(n => state.provinces[n]).filter(q => !q.settlement && (!q.threat || q.threat.kind === 'deathless'));
    if (!free.length) continue;
    const q = free[Math.floor(R() * free.length)];
    if (q.threat) q.threat.strength = Math.min(W.max, q.threat.strength + W.strength / 2);
    else { q.threat = { kind: 'deathless', strength: W.strength }; if (q.owner !== null || q.neighbors.some(n => state.provinces[n].owner !== null)) log(state, null, `A host of the Deathless marches out of the barrow of ${p.name} into ${q.name}.`, true); }
  }
}
function taintEffects(state, c) {
  const T = WORLD_CRISIS.taint, label = DANGERS[c.kind].label;
  for (const id of c.taint) {
    const p = state.provinces[id];
    if (p.owner === null || !p.settlement) continue;
    const civ = state.civs[p.owner];
    civ.mods ||= [];
    civ.mods = civ.mods.filter(m => !(m.src === label && m.prov === id));
    const until = state.day + 31;
    for (const [key, amt] of Object.entries(T[c.kind])) civ.mods.push({ key, amt, until, prov: id, src: label });
    if (c.kind === 'sundering' && p.pop) {
      const n = Math.floor(p.pop.civilians * T.unmake);
      if (n > 0) { p.pop.civilians -= n; civ.stats.deaths += n; }
    }
    // roots crack the walls: a long-overgrown town loses a building
    if (c.kind === 'reclaimed' && state.day - (c.since_?.[id] ?? state.day) >= T.rootMonths * 30 && p.settlement.buildings.length) {
      const b = p.settlement.buildings.pop();
      c.since_[id] = state.day;
      log(state, civ.id, `Roots have broken the ${b.type} of ${p.name}.`, true);
    }
  }
}

export function monthlyWorldCrisis(state) {
  const c = worldCrisis(state);
  if (!c || c.stage === 'ended' || (state.rules && state.rules.noEvents)) return;
  c.covenant ||= []; c.shunned ||= [];
  const R = () => rand(state, 'reckoning');
  if (c.stage === 'rising') {
    if (state.day < c.until) return;
    c.stage = 'raging';
    log(state, null, `${DANGERS[c.kind].label} is upon the world.`, true);
  }
  if (c.stage === 'raging') {
    // a crisis no-one breaks at last spends itself, slowly: the world outlasts it, at a price
    const spent = state.day - c.until >= WORLD_CRISIS.exhaust.years * 365;
    for (const src of c.sources) src.power = Math.min(src.full || WORLD_CRISIS.power, src.power + (spent ? -WORLD_CRISIS.exhaust.rate : WORLD_CRISIS.regrow));
    for (const src of c.sources.filter(x => x.power <= 0)) breakSource(state, c, src, null, 'spent');
    if (c.stage !== 'raging') return;
    if (c.kind === 'deathless') raiseHosts(state, c, R); else spreadTaint(state, c, R);
    taintEffects(state, c);
  } else if (c.stage === 'waning') {
    if (c.taint.length) c.taint.splice(Math.floor(R() * c.taint.length), 1);
    if (state.day >= c.until && !c.taint.length) endWorldCrisis(state);
  }
}

function breakSource(state, c, src, civ, how) {
  c.sources = c.sources.filter(x => x !== src);
  c.broken.push({ prov: src.prov, by: civ ? civ.id : null, how, day: state.day });
  const p = state.provinces[src.prov];
  p.omen = null;
  if (!civ) log(state, null, `The ${DANGERS[c.kind].site} at ${p.name} has spent itself and falls quiet. ${c.sources.length ? `${c.sources.length} remain.` : 'It was the last.'}`, true);
  else log(state, null, `${civ.short} ${how === 'rite' ? { deathless: 'consecrated the barrow', reclaimed: 'sang the heart-tree to sleep', sundering: 'sealed the rift' }[c.kind] : 'stormed and broke the ' + DANGERS[c.kind].site} at ${p.name}. ${c.sources.length ? `${c.sources.length} remain.` : 'It was the last.'}`, true);
  if (!c.sources.length) {
    c.stage = 'waning'; c.until = state.day + WORLD_CRISIS.waneMonths * 30;
    log(state, null, `${DANGERS[c.kind].label} is broken. The world begins to heal.`, true);
  }
}
function endWorldCrisis(state) {
  const c = worldCrisis(state), D = DANGERS[c.kind];
  c.stage = 'ended'; c.ended = state.day; c.outcome = c.broken.every(b => b.how === 'spent') ? 'outlasted' : 'survived';
  for (const p of state.provinces) if (p.threat?.kind === 'deathless') p.threat.kind = 'haunting';
  const credit = Object.entries(c.contrib).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
  const names = credit.map(([id]) => state.civs[id].short);
  log(state, null, `The world has survived ${D.label.replace(/^The /, 'the ')}.${names.length ? ` Those who stood against it: ${names.join(', ')}.` : ''}`, true);
  chronicleAll(state, 'crisis', `The End of ${D.label.replace(/^The /, 'the ')}`, `The world survived. ${names.length ? `Those who stood against it: ${names.join(', ')}.` : ''}`, { danger: c.kind });
  for (const [id, v] of credit) {
    const civ = state.civs[id];
    (civ.feats ||= []).includes('world_saviour') || civ.feats.push('world_saviour');
    civ.legitimacy = Math.min(100, civ.legitimacy + Math.min(15, 5 + v));
  }
  for (const id of c.covenant) { const civ = state.civs[id]; if (!civ.fallen) ((civ.feats ||= []).includes('covenant') || civ.feats.push('covenant')); }
  beginLegacy(state, c, credit);
}

// ------------------------------------------------------------------ the Age of Legacy (epilogue)
// When the crisis is over the world enters its epilogue: the Age of Legacy. Nothing more is tested;
// the chronicle weighs what each realm did across the ages and against the end of things, and the
// world goes on as long as the player likes.
function beginLegacy(state, c, credit) {
  const D = DANGERS[c.kind];
  state.legacy = {
    since: state.day, kind: c.kind, outcome: c.outcome, how: c.how, by: c.by,
    saviours: credit.map(([id, v]) => ({ civ: +id, share: v })), covenant: [...c.covenant],
    years: Math.round((c.ended - c.since) / 365), seenBy: [],
  };
  log(state, null, `The Age of Legacy begins. The world ${c.outcome === 'outlasted' ? 'outlasted' : 'survived'} ${D.label.replace(/^The /, 'the ')}; what remains is what the realms made of the ages.`, true);
  chronicleAll(state, 'age', 'The Age of Legacy', `After ${D.label.replace(/^The /, 'the ')} the world remembers.`, {});
}

// ------------------------------------------------------------------ the realms' answers
const reachable = (state, civ, id) => (civ.knowledge[id] || 0) >= 1;
export function whyNotReckon(state, civ, action, pid, troops = 0) {
  const c = worldCrisis(state);
  if (!crisisLive(state)) return 'There is no crisis to answer';
  const src = c.sources.find(x => x.prov === pid);
  if (action === 'rite') {
    if (!src) return 'Choose a source of the crisis';
    if (!reachable(state, civ, pid)) return 'You do not know where it is';
    const why = riteNeeds[c.kind](state, civ); if (why) return why;
    if (state.operations.some(o => o.civ === civ.id && o.type === 'reck' && o.action === 'rite')) return 'A rite is already under way';
    for (const [k, v] of Object.entries(WORLD_CRISIS.rite.cost)) if ((k === 'unity' ? civ.unity : civ.stock[k]) < v) return `Needs ${v} ${k}`;
    return null;
  }
  if (action === 'assault') {
    if (!src) return 'Choose a source of the crisis';
    if (!WORLD_CRISIS.effect[c.kind]) return 'Swords cannot cut a tear in the world';
    if (!reachable(state, civ, pid)) return 'You do not know where it is';
    if (troops < WORLD_CRISIS.assault.min) return `Send at least ${WORLD_CRISIS.assault.min} soldiers`;
    if (troops > civ.troops) return `Only ${civ.troops} soldiers at home`;
    return null;
  }
  if (action === 'prune') {
    if (c.kind !== 'reclaimed') return 'Only the overgrowth can be cut back';
    if (!c.taint.includes(pid)) return 'Choose an overgrown province';
    const p = state.provinces[pid];
    if (p.owner !== civ.id && !p.neighbors.some(n => state.provinces[n].owner === civ.id)) return 'It must be yours or border your land';
    if (state.operations.some(o => o.civ === civ.id && o.type === 'reck' && o.prov === pid)) return 'Your soldiers are already there';
    if (troops < WORLD_CRISIS.prune.min) return `Send at least ${WORLD_CRISIS.prune.min} soldiers`;
    if (troops > civ.troops) return `Only ${civ.troops} soldiers at home`;
    return null;
  }
  return 'Unknown action';
}
export function startReckon(state, civ, action, pid, troops = 0) {
  const c = worldCrisis(state), p = state.provinces[pid];
  if (action === 'rite') {
    for (const [k, v] of Object.entries(WORLD_CRISIS.rite.cost)) post(civ, k, -v, 'reckoning');
    // leyline crystal strengthens a seal on the world
    const crystal = c.kind === 'sundering' && civ.stock.mana >= WORLD_CRISIS.rite.mana;
    if (crystal) post(civ, 'mana', -WORLD_CRISIS.rite.mana, 'reckoning');
    state.operations.push({ id: state.nextId++, civ: civ.id, type: 'reck', action, prov: pid, crystal, daysLeft: WORLD_CRISIS.rite.days, total: WORLD_CRISIS.rite.days });
    log(state, civ.id, `${civ.short} sends priests, druids and wardens to ${riteLabel(c.kind).toLowerCase()} at ${p.name}.`);
    return;
  }
  const path = findPath(state, civ.capital, pid) || [civ.capital, pid];
  const days = Math.max(1, routeDays(state, path));
  civ.troops -= troops; civ.troopsAway += troops;
  state.operations.push({ id: state.nextId++, civ: civ.id, type: 'reck', action, prov: pid, people: troops, daysLeft: days, total: days, back: days, phase: 'travel' });
  log(state, civ.id, `${troops} soldiers march to ${action === 'prune' ? 'cut back the overgrowth in' : 'storm the ' + DANGERS[c.kind].site + ' at'} ${p.name}.`);
}
const credit = (c, civ, v) => { c.contrib[civ.id] = r2((c.contrib[civ.id] || 0) + v); };
// Called by the operations loop when an operation's days run out. Returns true when finished.
export function stepReckonOp(state, op) {
  const c = worldCrisis(state), civ = state.civs[op.civ];
  const R = () => rand(state, 'reckoning');
  const live = crisisLive(state);
  if (op.action === 'rite') {
    const src = live && c.sources.find(x => x.prov === op.prov);
    if (src) {
      const k = ((civ.omens || {})[c.kind] >= 4 ? WORLD_CRISIS.rite.understood : 1) * (op.crystal ? WORLD_CRISIS.rite.crystal : 1);
      src.power -= WORLD_CRISIS.rite.power * k * coalitionBonus(state, civ);
      credit(c, civ, 3);
      log(state, civ.id, `The rite at ${state.provinces[op.prov].name} is done${src.power > 0 ? `: what rises there is weaker (${Math.round(src.power)})` : ''}.`);
      if (src.power <= 0) breakSource(state, c, src, civ, 'rite');
    }
    return true;
  }
  if (op.phase === 'travel') { op.phase = 'work'; op.daysLeft = op.action === 'prune' ? WORLD_CRISIS.prune.days : 30; op.total = op.daysLeft; return false; }
  if (op.phase === 'work') {
    const spec = op.action === 'prune' ? WORLD_CRISIS.prune : WORLD_CRISIS.assault;
    const rate = spec.loss[0] + (spec.loss[1] - spec.loss[0]) * R();
    const losses = Math.min(op.people, Math.round(op.people * rate));
    op.people -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses;
    const p = state.provinces[op.prov];
    if (live && op.action === 'assault') {
      const src = c.sources.find(x => x.prov === op.prov);
      if (src) {
        src.power -= op.people / WORLD_CRISIS.assault.per * WORLD_CRISIS.effect[c.kind] * coalitionBonus(state, civ);
        credit(c, civ, op.people / 1000);
        log(state, civ.id, `Your soldiers stormed the ${DANGERS[c.kind].site} at ${p.name}, losing ${losses}${src.power > 0 ? `; it still stands (${Math.round(src.power)})` : ''}.`, true);
        if (src.power <= 0) breakSource(state, c, src, civ, 'assault');
      }
    } else if (live && op.action === 'prune' && c.taint.includes(p.id)) {
      const odds = Math.min(0.9, op.people / (400 + 40 * c.taint.length));
      if (R() < odds) { c.taint = c.taint.filter(id => id !== p.id); credit(c, civ, 0.5); log(state, civ.id, `Your soldiers cut the Reclaiming back out of ${p.name}, losing ${losses}.`, true); }
      else log(state, civ.id, `The roots in ${p.name} grew back faster than your soldiers could cut them; ${losses} died.`);
    }
    op.phase = 'return'; op.daysLeft = op.back; return false;
  }
  civ.troops += op.people; civ.troopsAway -= op.people;
  return true;
}
// ------------------------------------------------------------------ the Covenant (survival coalition)
// When the crisis rises the realms are called to a Covenant against it. Members fight it together:
// each member's rites and assaults count for more the more realms stand in it (+10% for each other
// member, at most +50%); members make a white peace with each other when they join and cannot go to
// war with one another while the crisis lives. A realm whose Grand Ambition broke the seals is shunned:
// the others will not have it until it has answered the crisis itself. The AI joins; the player chooses.
export const COVENANT = { per: 0.1, max: 0.5, leave: 10, saviour: 5 };
export const inCovenant = (state, id) => { const c = worldCrisis(state); return !!c && c.stage !== 'ended' && (c.covenant || []).includes(id); };
export function coalitionBonus(state, civ) {
  const c = worldCrisis(state);
  if (!c || !inCovenant(state, civ.id)) return 1;
  return 1 + Math.min(COVENANT.max, COVENANT.per * (c.covenant.length - 1));
}
export function whyNotCovenant(state, civ, join = true) {
  const c = worldCrisis(state);
  if (!crisisLive(state)) return 'There is no crisis to stand against';
  if (!join) return c.covenant.includes(civ.id) ? null : 'You are not in the Covenant';
  if (c.covenant.includes(civ.id)) return 'You already stand in the Covenant';
  if (c.shunned.includes(civ.id) && !(c.contrib[civ.id] > 0)) return 'Your ambition broke the seals: answer the crisis yourself before the others will have you';
  return null;
}
export function joinCovenant(state, civ) {
  const c = worldCrisis(state);
  c.covenant.push(civ.id);
  // members make peace with one another
  for (const w of state.wars.filter(w => !w.ended)) {
    const mine = w.att.includes(civ.id) ? w.def : w.def.includes(civ.id) ? w.att : null;
    if (mine && mine.some(id => c.covenant.includes(id) && id !== civ.id)) makePeace(state, w, {}, `for the Covenant against ${DANGERS[c.kind].label.replace(/^The /, 'the ')}`);
  }
  log(state, null, `${civ.short} stands in the Covenant against ${DANGERS[c.kind].label.replace(/^The /, 'the ')} (${c.covenant.length} realms).`, true);
}
export function leaveCovenant(state, civ) {
  const c = worldCrisis(state);
  c.covenant = c.covenant.filter(id => id !== civ.id);
  civ.legitimacy = Math.max(0, civ.legitimacy - COVENANT.leave);
  log(state, null, `${civ.short} has left the Covenant.`, true);
}
function formCovenant(state, c) {
  if (c.by != null && c.how === 'ambition') c.shunned.push(c.by);
  for (const civ of state.civs) if (!civ.fallen && civ.ai && !whyNotCovenant(state, civ)) joinCovenant(state, civ);
}
// Members may not make war on each other while the crisis lives.
export function covenantForbids(state, a, b) { return inCovenant(state, a) && inCovenant(state, b) && crisisLive(state); }

// ------------------------------------------------------------------ AI
export function aiWorldCrisis(state, civ) {
  const c = worldCrisis(state);
  if (!crisisLive(state) || (state.rules && state.rules.noEvents)) return;
  if (!c.covenant.includes(civ.id) && !whyNotCovenant(state, civ)) joinCovenant(state, civ);
  if (c.stage !== 'raging') return;
  const go = (action, pid, troops) => {
    if (whyNotReckon(state, civ, action, pid, troops)) return false;
    startReckon(state, civ, action, pid, troops);
    civ.aiLog.push({ day: state.day, text: `${action === 'rite' ? riteLabel(c.kind) : action === 'prune' ? C_LABEL.prune : C_LABEL.assault}: ${DANGERS[c.kind].label} threatens the world.` });
    return true;
  };
  // the nearest source first
  const dist = (id) => Math.min(...settledProvinces(state, civ).map(p => Math.hypot(p.cx - state.provinces[id].cx, p.cy - state.provinces[id].cy)));
  const srcs = [...c.sources].sort((a, b) => dist(a.prov) - dist(b.prov) || a.prov - b.prov);
  if (srcs.length && civ.stock.gold >= WORLD_CRISIS.rite.cost.gold + 10 && civ.unity >= WORLD_CRISIS.rite.cost.unity + 50 && go('rite', srcs[0].prov)) return; // the rite's own price, and a little over
  const spare = civ.troops - 200;
  if (c.kind === 'reclaimed') { const mine = c.taint.find(id => state.provinces[id].owner === civ.id && state.provinces[id].settlement); if (mine != null && spare >= WORLD_CRISIS.prune.min && go('prune', mine, Math.min(spare, 1200))) return; }
  if (srcs.length && spare >= WORLD_CRISIS.assault.min && !state.operations.some(o => o.civ === civ.id && o.type === 'reck' && o.action === 'assault')) go('assault', srcs[0].prov, Math.min(spare, 3000));
}

// What a realm must learn to answer the crisis with a rite (the AI studies these first).
export function crisisTechs(state) {
  const c = worldCrisis(state);
  if (!c || c.stage === 'ended') return [];
  return { deathless: [], reclaimed: ['grove_rites'], sundering: ['arcane_theory', 'warding_circles'] }[c.kind];
}

