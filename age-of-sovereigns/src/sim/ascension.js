// Ascension (EKP): what a realm ultimately becomes. Each ascension opens only to a realm that has
// walked its road: the branches it studied, the traditions it keeps, the deeds it has done. The
// rules are the same for every court; the AI ascends by them too. See ASCENSIONS in data.js.
import { ASCENSIONS, ASCEND, TECHS } from './data.js';
import { log, post, settledProvinces, has, netFlow } from './sim.js';
import { branchesStudied } from './knowledge.js';
import { permits } from './paths.js';

const depth = (c, b) => Object.keys(c.known).filter(id => TECHS[id]?.branch === b).length;
const keeps = (s, c, type) => settledProvinces(s, c).some(p => p.settlement.buildings.some(b => b.type === type));
const completedTraditions = (c) => Object.values(c.traditions || {}).filter(t => t.nodes.length === 3).length;
const supernatural = (c) => branchesStudied(c).length > 0 || Object.keys(c.known).some(id => TECHS[id]?.path === 'magical');

// The road to each ascension: [what is needed, test].
export const ROADS = {
  mortal: [
    ['No supernatural knowledge studied', (s, c) => !supernatural(c)],
    ['Three traditions completed', (s, c) => completedTraditions(c) >= 3],
    ['Thirty techniques known', (s, c) => Object.keys(c.known).length >= 30],
  ],
  arcane: [
    ['Elemental magic studied twice', (s, c) => depth(c, 'leyline') >= 2],
    ['Arcane theory and Warding circles', (s, c) => has(c, 'arcane_theory') && has(c, 'warding_circles')],
    ['An arcane academy', (s, c) => keeps(s, c, 'academy')],
  ],
  eternal: [
    ['Necromancy studied three times', (s, c) => depth(c, 'deathly') >= 3],
    ['Raising the dead permitted by law', (s, c) => permits(c)],
  ],
  mechanical: [
    ['Ancient machinery studied twice', (s, c) => depth(c, 'machine') >= 2],
    ['Blast furnaces or manufactories', (s, c) => has(c, 'blast_furnace') || has(c, 'manufactories')],
  ],
  divine: [
    ['Divine magic studied three times', (s, c) => depth(c, 'divine') >= 3],
    ['The Devotion tradition', (s, c) => !!c.traditions?.devotion],
  ],
  primal: [
    ['Druidism studied three times', (s, c) => depth(c, 'verdant') >= 3],
    ['The Harmony tradition', (s, c) => !!c.traditions?.harmony],
  ],
  veil: [
    ['Beyond the Veil studied twice', (s, c) => depth(c, 'planar') >= 2],
    ['Astronomy', (s, c) => has(c, 'astronomy')],
  ],
  draconic: [
    ['A wyrm driven from its roost, or Dragon Rider Orders', (s, c) => (c.feats || []).includes('wyrm_bane') || has(c, 'dragon_rider_orders')],
    ['Elemental binding, Draconic communion or Dragon husbandry', (s, c) => ['elemental_binding', 'draconic_communion', 'dragon_husbandry'].some(t => has(c, t))],
  ],
};

export const ascensionsOf = (civ) => civ.ascensions || [];
// what an ascension costs this realm each month: dragons reared in sanctuaries eat half as much
export function upkeepOf(civ, k) {
  const up = { ...(ASCENSIONS[k].upkeep || {}) };
  if (k === 'draconic' && has(civ, 'dragon_husbandry') && up.food) up.food = Math.round(up.food / 2);
  return up;
}
export function ascendCost(civ) {
  const k = ascensionsOf(civ).length ? ASCEND.secondMult : 1;
  return { unity: Math.round(ASCEND.unity * k), authority: Math.round(ASCEND.authority * k) };
}
export const roadOf = (state, civ, k) => ROADS[k].map(([text, fn]) => ({ text, ok: !!fn(state, civ) }));

export function whyNotAscend(state, civ, k) {
  const A = ASCENSIONS[k];
  if (!A) return 'No such ascension';
  const have = ascensionsOf(civ);
  if (have.includes(k)) return 'Already ascended';
  if (have.length >= ASCEND.max) return `A realm can hold at most ${ASCEND.max} ascensions`;
  if (have.some(x => ASCENSIONS[x].exclusive)) return `${ASCENSIONS[have.find(x => ASCENSIONS[x].exclusive)].label} stands alone`;
  if (A.exclusive && have.length) return `${A.label} stands alone: it cannot join another ascension`;
  const clash = have.find(x => (A.opposes || []).includes(x) || (ASCENSIONS[x].opposes || []).includes(k));
  if (clash) return `${A.label} cannot be joined to ${ASCENSIONS[clash].label}`;
  const miss = roadOf(state, civ, k).find(r => !r.ok);
  if (miss) return `Not yet: ${miss.text}`;
  const c = ascendCost(civ);
  if (civ.unity < c.unity) return `Needs ${c.unity} Unity`;
  if (civ.authority < c.authority) return `Needs ${c.authority} Authority`;
  return null;
}
export function ascend(state, civ, k) {
  const c = ascendCost(civ);
  post(civ, 'unity', -c.unity, 'ascension'); post(civ, 'authority', -c.authority, 'ascension');
  (civ.ascensions ||= []).push(k);
  (civ.ascHistory ||= []).push({ k, day: state.day });
  log(state, civ.id, `${civ.short} proclaims its ascension: ${ASCENSIONS[k].label}. ${ASCENSIONS[k].desc}`, true);
}

// Every month each ascension's upkeep is paid; if it cannot be, its gifts fall silent until it is.
export function monthlyAscension(state) {
  for (const civ of state.civs) {
    if (civ.fallen || !ascensionsOf(civ).length) continue;
    civ.ascStrained ||= {};
    for (const k of civ.ascensions) {
      const up = upkeepOf(civ, k);
      const can = Object.entries(up).every(([g, n]) => (civ.stock[g] || 0) >= n);
      if (can) {
        for (const [g, n] of Object.entries(up)) post(civ, g, -n, 'ascension');
        if (civ.ascStrained[k]) { civ.ascStrained[k] = false; log(state, civ.id, `${ASCENSIONS[k].label} is sustained again.`); }
      } else if (!civ.ascStrained[k]) {
        civ.ascStrained[k] = true;
        log(state, civ.id, `${ASCENSIONS[k].label} cannot be sustained: ${Object.entries(up).map(([g, n]) => `${n} ${g}`).join(', ')} a month is needed. Its gifts fall silent.`);
      }
    }
  }
}

// Opposed ascensions: what each realm has become offends the other.
export function ascensionClash(a, b) {
  for (const x of ascensionsOf(a)) for (const y of ascensionsOf(b)) {
    if ((ASCENSIONS[x].opposes || []).includes(y) || (ASCENSIONS[y].opposes || []).includes(x)) return [ASCENSIONS[x].label, ASCENSIONS[y].label];
  }
  return null;
}

// The AI ascends when its road is walked and Unity is to spare, favouring what fits its path.
const PREFER = {
  conventional: ['mortal', 'divine', 'mechanical', 'arcane', 'veil', 'draconic'], martial: ['mortal', 'divine', 'draconic', 'mechanical'],
  industrial: ['mechanical', 'arcane', 'veil', 'mortal'], verdant: ['primal', 'divine', 'arcane', 'veil'],
  deathly: ['eternal', 'mechanical', 'arcane', 'veil', 'draconic'],
};
export function aiAscension(state, civ, act) {
  const c = ascendCost(civ);
  if (civ.unity < c.unity + 100) return;
  // only what the economy can feed: the upkeep must come from the month's surplus, with a year in store
  // (or a reserve that would pay it for five years while production comes and goes)
  const sustainable = (k) => Object.entries(upkeepOf(civ, k)).every(([g, n]) => (civ.stock[g] || 0) >= 12 * n && (netFlow(civ, g) >= n || (civ.stock[g] || 0) >= 60 * n));
  for (const k of PREFER[civ.path || 'conventional'] || PREFER.conventional) {
    if (!whyNotAscend(state, civ, k) && sustainable(k)) { act(state, civ, { type: 'ascend', ascension: k }, `Proclaim ${ASCENSIONS[k].label}: the realm has walked its road.`); return; }
  }
}
