// VOY-01 · Voyages: companies at sea.
//
// A voyage is an expedition by ship. A company charters a ship at one of the realm's ports and
// sails a route of sea zones it knows. On the way it meets the sea (storms, calms, fog, fever,
// pirates and, far out, things in the deep); at the end it does what it came for. Each obstacle is
// an ordinary EXP-01 check (d20 + attribute + ½ proficiency + situational, capped ±6) with three or
// more ways through, gated by capabilities (CAP-01), and one way always open to anyone with nerve.
//
// Three kinds of voyage:
//   chart  — sail into a sea the realm has not charted. Its far coasts become known (so surveyors
//            and fleets can follow), its wrecks are found, and an ocean sea shows the far isles
//            that lie beyond it.
//   wreck  — dive a known wreck: an ancient one (treasure, sometimes a chart to a far isle) or the
//            hulls of a sea battle (salvage).
//   isle   — sail past the edge of the map to a far isle (needs Navigation). Make landfall, then
//            meet what the isle holds: a spice harbour, a drowned temple, castaways, or a beast.
//
// The isles and the ancient wrecks are placed from their own seed when the world is made (and for
// older saves), so nothing else about a world changes. Hulls sunk in sea battles become wrecks.
// Ruins that no road reaches are now reached by sea too (expeditionRoute).

import { drawArt, gainLore } from './schools.js'; // MSC-01
import { related } from './professions.js';
import { rand, makeLocalRng, hashString } from './rng.js';
import { TECHS, TREASURE, CAPS as POOL_CAPS, seaFolk } from './data.js';
import { log, post, findPath, routeDays, missingText, seaCharted } from './sim.js';
import { chars, grantXp, attrMod, effectiveAttr, profFor, situational, passChance, cohesion, cohesionMod, injure, addDiscovery, expeditionCost, POLICIES } from './sites.js';
import { hasCap, needText, CAPS } from './capabilities.js';
import { seaHopDays, seaRoutes, portsOn, homeSeas } from './navy.js';
import { partyHas } from './talents.js';
import { wreckEngine } from './industry.js'; // IND-01

export const VOY = {
  charter: 40,            // gold for the ship, on top of the party's provisions
  embark: 4,              // days to fit out and board
  arrive: 3,              // days on station at the goal
  isleDays: 18,           // the open ocean past the map's edge to a far isle
  seafaringSpeed: 0.85,   // a party that knows the sea sails faster
  hazards: { near: 1, far: 2 },
  firstChartUnity: 15,
  post: { gold: 6, years: 10 },   // a trading post on a spice isle: gold a month to the crown
  castaways: 240,         // people brought home from a castaway colony
  battleWreckMin: 2,      // ships lost in one sea battle that leave a wreck worth diving
  wreckGoldPerShip: 12,
};

// Discovered on a drowned temple's isle (only with evidence, like the ruins' knowledge).
TECHS.tide_lore = { field: 'nature', cost: 300, label: 'Tide lore', bonus: { portGold: 2, march: -5 }, discovered: true,
  effect: 'The islanders\' reckoning of tides and currents: +2 gold a month from each port, and voyages and marches by the coast go faster (−5% march time).' };

// ------------------------------------------------------------------ the sea's obstacles
const A = (id, label, tag, attr, prof, altProf, dc, days, fail, ok, more = {}) => ({ id, label, tag, attr, prof, altProf, dc, days, fail, ok, ...more });
const SEA = 'seafaring';
export const HAZARDS = {
  storm: {
    title: 'A storm out of the west', far: false,
    text: 'The sky goes the colour of slate and the swell lifts the ship like a toy. The crew look to you.',
    approaches: [
      A('ride', 'Reef the sails and ride it out', 'Physical', 'sta', 'warrior', 'monk', 12, 3, 'injury', 'Bruised and soaked, everyone is still aboard when the wind drops.', { coop: true, cap: null }),
      A('run', 'Read the sky and run before it', 'Seafaring', 'wis', 'ranger', 'shaman', 12, 2, 'setback', 'Running before the wind, the ship outpaces the worst of it.', { cap: SEA }),
      A('rig', 'Rig storm canvas and a sea-anchor', 'Mechanical', 'int', 'engineer', 'artificer', 12, 2, 'setback', 'The drogue holds her head to the sea; the storm blows itself out.', { cap: 'engineering' }),
    ],
  },
  calm: {
    title: 'Becalmed', far: false,
    text: 'The wind dies. Day after day the sails hang slack on a sea like glass, and the water casks run low.',
    approaches: [
      A('current', 'Find a current to carry the ship', 'Seafaring', 'wis', 'ranger', 'rogue', 12, 3, 'setback', 'A drift of weed shows the current; the ship slides along it to a wind.', { cap: SEA }),
      A('wind', 'Call up a wind', 'Supernatural', 'wis', 'druid', 'shaman', 18, 2, 'setback', 'A breeze rises from nowhere and fills the sails.', { cap: 'natural' }),
      { id: 'wait', label: 'Ration the water and wait', tag: 'Move', days: 8, supplies: 8, ok: 'After eight thirsty days the wind returns.' },
    ],
  },
  fog: {
    title: 'Fog over the shoals', far: false,
    text: 'A white fog closes in among rocks the charts only guess at. Somewhere ahead, breakers.',
    approaches: [
      A('sound', 'Sound the depths with lead and line', 'Perception', 'wis', 'ranger', 'rogue', 12, 3, 'setback', 'Fathom by fathom, the lead finds a channel through.', { cap: 'perception' }),
      A('pilot', 'Pilot by compass and dead reckoning', 'Seafaring', 'int', 'rogue', 'mage', 18, 2, 'setback', 'The reckoning holds; the ship clears the shoals as the fog lifts.', { cap: SEA }),
      A('feel', 'Feel a way through', 'Physical', 'dex', 'monk', 'ranger', 18, 2, 'injury', 'A scrape of rock along the keel, and then open water.', { cap: null }),
    ],
  },
  fever: {
    title: 'Fever aboard', far: false,
    text: 'Bad water. One sailor, then five, lie shaking in their hammocks, and the party is not spared.',
    approaches: [
      A('treat', 'Treat the sick', 'Medicine', 'wis', 'priest', 'druid', 12, 4, 'setback', 'Boiled water, willow bark and patience: the fever breaks.', { cap: 'medicine' }),
      A('shore', 'Put in for fresh water', 'Survival', 'wis', 'ranger', 'druid', 12, 4, 'setback', 'A stream on a nameless shore fills the casks with clean water.', { cap: 'survival' }),
      A('press', 'Press on and hope', 'Physical', 'sta', 'warrior', 'monk', 18, 3, 'injury', 'The fever runs its course. The strong come through it.', { cap: null }),
    ],
  },
  pirates: {
    title: 'Sails on the horizon', far: false,
    text: 'A long low ship with no flag is closing fast, oars out, and there are a great many men on her deck.',
    approaches: [
      A('outrun', 'Crowd on sail and outrun them', 'Seafaring', 'dex', 'rogue', 'ranger', 12, 1, 'injury', 'Every scrap of canvas set, the ship draws away as night falls.', { cap: SEA }),
      A('parley', 'Parley: pay a toll, or bluff', 'Social', 'cha', 'bard', 'warlock', 12, 1, 'injury', 'A purse, a story and a show of confidence: the raiders sheer off.', { cap: 'diplomacy' }),
      A('fight', 'Fight them off', 'Physical', 'str', 'warrior', 'paladin', 18, 2, 'injury', 'The boarders are thrown back into the sea; the raider limps away.', { coop: true, lethal: true, cap: null }),
    ],
  },
  beast: {
    title: 'Something vast beneath the hull', far: true,
    text: 'A shadow longer than the ship passes under the keel, turns, and comes back.',
    approaches: [
      A('slip', 'Slip away into the shallows', 'Seafaring', 'wis', 'ranger', 'shaman', 18, 2, 'injury', 'Where the water shoals, the shadow cannot follow.', { cap: SEA }),
      A('calm', 'Calm the creature', 'Supernatural', 'wis', 'druid', 'shaman', 18, 2, 'injury', 'A long chant over the water; the shadow sinks away into the deep.', { cap: 'natural' }),
      A('drive', 'Drive it off with spears and fire', 'Physical', 'str', 'warrior', 'paladin', 18, 2, 'injury', 'Burning pitch and harpoons: it bellows, and is gone.', { coop: true, lethal: true, cap: null }),
    ],
  },
  ice: {
    title: 'Ice in the water', far: true,
    text: 'Grey floes drift out of the north, and among them a mountain of ice that groans as it turns.',
    approaches: [
      A('lead', 'Find a lead through the floes', 'Seafaring', 'wis', 'ranger', 'rogue', 18, 3, 'setback', 'A dark lane of open water opens, and the ship threads it.', { cap: SEA }),
      A('watch', 'Post lookouts and go slow', 'Perception', 'wis', 'ranger', 'monk', 12, 5, 'setback', 'Called floe by floe from the masthead, the ship comes through.', { cap: 'perception' }),
      A('pole', 'Pole the floes apart', 'Physical', 'str', 'warrior', 'monk', 18, 4, 'injury', 'Back-breaking work with poles and boathooks, and then clear water.', { coop: true, cap: null }),
    ],
  },
};
const NEAR = ['storm', 'calm', 'fog', 'fever', 'pirates'];
const FAR = ['storm', 'fog', 'fever', 'beast', 'ice'];

// What the voyage came for.
export const GOALS = {
  chart: {
    title: 'Uncharted water',
    text: (st, v) => `${st.seas[v.target].name}: no chart of yours shows these coasts.${st.seas[v.target].ocean ? ' Past them, the open ocean.' : ''}`,
    approaches: [
      A('bearings', 'Take bearings and soundings', 'Seafaring', 'int', 'ranger', 'mage', 12, 10, 'setback', 'Bearings, soundings and coastal views: the chart is drawn.', { cap: SEA, reward: 'chart', oceanDc: 18 }),
      A('birds', 'Follow the birds and the driftwood', 'Survival', 'wis', 'ranger', 'druid', 12, 12, 'setback', 'Where the birds go there is land; the coasts are found and set down.', { cap: 'survival', reward: 'chart', oceanDc: 18 }),
      { id: 'coast', label: 'Sail along every shore', tag: 'Move', days: 20, supplies: 15, reward: 'chart', ok: 'Shore by shore, slowly, the whole sea is sailed and set down.' },
    ],
  },
  wreck: {
    title: 'The wreck',
    text: (st, v) => { const w = wreckById(st, v.target); return `${w.name} lies in ${w.depth} fathoms of ${st.seas[w.sea].name}. ${w.kind === 'battle' ? 'The hulls are recent; the crabs have not yet had everything.' : 'Weed streams from her ribs; she has been there a long time.'}`; },
    approaches: [
      A('bell', 'Lower a diving bell', 'Mechanical', 'int', 'engineer', 'artificer', 12, 6, 'setback', 'Down goes the bell; up comes what the wreck held.', { cap: 'engineering', reward: 'salvage' }),
      A('air', 'Bind air to the divers', 'Supernatural', 'int', 'mage', 'warlock', 12, 4, 'injury', 'Breathing a bubble of bound air, the divers search her at leisure.', { cap: 'arcane', reward: 'salvage' }),
      A('dive', 'Dive the wreck', 'Physical', 'sta', 'warrior', 'monk', 18, 5, 'injury', 'Lungs bursting, the divers bring up what they can reach.', { cap: null, reward: 'salvage' }),
    ],
  },
  landfall: {
    title: 'Landfall',
    text: (st, v) => { const i = isleById(st, v.target); return `${i.name} rises out of the ocean: ${ISLES[i.kind].sight}`; },
    approaches: [
      A('parley', 'Go ashore openly and parley', 'Social', 'cha', 'bard', 'priest', 12, 2, 'injury', 'Gifts are exchanged on the beach; the party is welcome.', { cap: 'diplomacy', reward: 'ashore' }),
      A('scout', 'Scout the shore by night', 'Stealth', 'dex', 'rogue', 'ranger', 12, 3, 'injury', 'The party learns the island before the island learns of them.', { cap: 'infiltration', reward: 'ashore' }),
      A('force', 'Land in force', 'Physical', 'str', 'warrior', 'paladin', 18, 2, 'injury', 'The boats grind onto the sand and the party holds the beach.', { coop: true, cap: null, reward: 'ashore' }),
    ],
  },
};

// The far isles: four kinds, each with its own end.
export const ISLES = {
  spice: {
    label: 'Spice isle', sight: 'green hills, terraced, and a sweet smell carried far out to sea.',
    title: 'The spice harbour', text: 'Islanders grow pepper, clove and a red bark that sells for its weight in silver. They will trade.',
    choices: [
      { id: 'post', label: 'Found a trading post', desc: `A factor and a warehouse: ${VOY.post.gold} gold a month to the crown for ${VOY.post.years} years, while no other realm holds the post.` },
      { id: 'cargo', label: 'Fill the hold and sail home', desc: 'A cargo of spice, sold at home: an epic find for the company.' },
    ],
  },
  temple: {
    label: 'Drowned temple', sight: 'a ring of pillars standing in the shallows, half drowned at high tide.',
    title: 'The drowned temple', text: 'At low water the inner sanctum is dry for an hour. On its altar stands an idol of green bronze, and the walls are carved with tide-tables.',
    choices: [
      { id: 'recover', label: 'Take the idol home', desc: 'A relic for the treasury (owned by the company until the crown buys it), and Tide lore to research at half cost.' },
      { id: 'document', label: 'Copy the tide-tables, leave the idol', desc: 'Tide lore to research at three-quarters of the cost.' },
      { id: 'offer', label: 'Leave an offering and go', desc: 'Your people honour the restraint: +25 Unity, +3 legitimacy.' },
    ],
  },
  castaways: {
    label: 'Castaways', sight: 'smoke from a beach, and a flag of sailcloth on a pole.',
    title: 'The castaway colony', text: 'Survivors of a wreck long ago, and their children, live here. Some want to come home; some were born here and know no other.',
    choices: [
      { id: 'bring', label: 'Bring them home', desc: `${VOY.castaways} people settle in your capital.` },
      { id: 'leave', label: 'Leave them tools, seed and a chart home', desc: 'They will remember you: +5 legitimacy, and the isle is yours to visit again.' },
    ],
  },
  beast: {
    label: 'Beast isle', sight: 'black rock, bones on the shingle, and the shed scales of something enormous.',
    title: 'The beast\'s isle', text: 'Something sleeps in the sea-cave. Its sloughed scales, each the size of a shield, lie in drifts on the beach.',
    approaches: [
      A('scales', 'Gather the shed scales and go', 'Survival', 'wis', 'ranger', 'druid', 12, 4, 'setback', 'A boatload of scales, and no one woke it.', { cap: 'survival', reward: 'scales' }),
      A('hunt', 'Hunt the beast in its cave', 'Physical', 'str', 'warrior', 'paladin', 24, 5, 'injury', 'It dies in the cave mouth, and its hoard is yours.', { coop: true, lethal: true, cap: null, reward: 'hunt' }),
      A('bind', 'Bind it asleep and take the hoard', 'Supernatural', 'int', 'warlock', 'mage', 18, 4, 'injury', 'It sleeps on under the binding while the hoard is carried out.', { cap: 'arcane', reward: 'hunt' }),
    ],
  },
};

const ISLE_NAMES = ['Saltmoon', 'Gullrest', 'the Ember Atoll', 'Cinnabar Key', 'the Isle of Lanterns', 'Whalebone', 'Mistholm', 'the Drowned Crown', 'Kestrel Rock', 'Amberfall', 'the Seventh Reef', 'Hollowtide', 'Greenwater', 'the Copper Isles', 'Lastlight', 'Thornmere'];
const SHIP_NAMES = ['Grey Heron', 'Morning Star', 'Seven Sisters', 'Faithful', 'Silver Pike', 'Dawn Treader', 'Merchant Queen', 'Salt Wind', 'Iron Gull', 'Blessing', 'Long Serpent', 'Old Reliance'];

// ------------------------------------------------------------------ the world's isles and wrecks
const wreckSeq = (state) => (state.wreckSeq = (state.wreckSeq || 0) + 1); // wrecks keep their own numbers
export function wreckById(state, id) { return (state.wrecks || []).find(w => w.id === id) || null; }
export function isleById(state, id) { return (state.isles || []).find(i => i.id === id) || null; }

// Placed once, from their own stream: nothing else about the world changes.
export function placeSeaFinds(state) {
  if (state.isles && state.wrecks) return;
  const seas = state.seas || [];
  state.isles = []; state.wrecks = state.wrecks || [];
  if (!seas.length) return;
  const rng = makeLocalRng(hashString('voyages:' + state.seed));
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const ocean = seas.filter(s => s.ocean);
  const nIsles = ocean.length ? Math.max(2, Math.min(6, Math.round(ocean.length / 2))) : 0;
  const kinds = ['spice', 'temple', 'castaways', 'beast'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; } // every kind before any repeats
  const names = [...ISLE_NAMES];
  for (let i = 0; i < nIsles; i++) {
    const name = names.splice(Math.floor(rng() * names.length), 1)[0];
    state.isles.push({ id: i, name, sea: ocean[Math.floor(rng() * ocean.length)].id, kind: kinds[i % 4], known: {}, visits: {}, post: null, done: null });
  }
  const nWrecks = Math.max(2, Math.round(seas.length / 4));
  const used = new Set();
  for (let i = 0; i < nWrecks; i++) {
    let s = pick(seas);
    for (let t = 0; t < 6 && used.has(s.id); t++) s = pick(seas);
    used.add(s.id);
    const chart = state.isles.length && rng() < 0.5 ? pick(state.isles).id : null;
    state.wrecks.push({ id: wreckSeq(state), sea: s.id, kind: 'ancient', name: `The wreck of the ${pick(SHIP_NAMES)}`, depth: 4 + Math.floor(rng() * 12), rarity: rng() < 0.65 ? 'rare' : 'epic', chart, known: {}, salvaged: null });
  }
}

// A sea battle that sank enough hulls leaves a wreck both sides know of.
export function battleWreck(state, sid, sides, lost) {
  if (lost < VOY.battleWreckMin) return;
  state.wrecks ||= [];
  const known = Object.fromEntries(sides.map(c => [c, state.day]));
  const here = state.wrecks.filter(w => w.kind === 'battle' && w.sea === sid && w.salvaged == null);
  if (here.length >= 3) state.wrecks.splice(state.wrecks.indexOf(here[0]), 1);
  state.wrecks = state.wrecks.filter(w => !(w.kind === 'battle' && w.salvaged != null && state.day - (w.salvagedDay || 0) > 365)); // picked-clean hulls fade from the record
  state.wrecks.push({ id: wreckSeq(state), sea: sid, kind: 'battle', name: `The hulls of the battle in ${state.seas[sid].name}`, depth: 3 + (lost % 7), ships: lost, gold: lost * VOY.wreckGoldPerShip, known, salvaged: null, day: state.day });
}

// ------------------------------------------------------------------ charts and routes
export const charted = (state, civ, sid) => seaCharted(state, civ, sid) || !!(civ.charted && civ.charted[sid] != null);
export const voyageCharted = (civ, sid) => !!(civ.charted && civ.charted[sid] != null);
const knowsNavigation = (civ) => !!civ.known.navigation;

// Shortest sea route from any of the realm's ports to `goal` (a sea id), through seas it has
// charted; `goal` itself may be uncharted (that is what charting voyages are for). The open
// ocean between the edge seas needs Navigation.
export function seaRoute(state, civ, goal, { goalUncharted = false } = {}) {
  const starts = homeSeas(state, civ).filter(s => portsOn(state, civ, s).length);
  if (!starts.length) return null;
  const n = state.seas.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  for (const s of starts) dist[s] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === goal) break;
    done[u] = true;
    if (!charted(state, civ, u)) continue; // an uncharted sea is an end, never a way through
    for (const v of seaRoutes(state, u)) {
      if (done[v]) continue;
      const ocean = !state.seas[u].neighbors.includes(v);
      if (ocean && !knowsNavigation(civ)) continue;
      if (!charted(state, civ, v) && !(goalUncharted && v === goal)) continue;
      const d = best + seaHopDays(state, u, v);
      if (d < dist[v]) { dist[v] = d; prev[v] = u; }
    }
  }
  if (dist[goal] === Infinity) return null;
  const path = [goal];
  for (let c = prev[goal]; c !== -1; c = prev[c]) path.unshift(c);
  const port = bestPort(state, civ, path[0]);
  return { path, days: dist[goal], port: port.p, landDays: port.d };
}
function bestPort(state, civ, sid) {
  let best = null;
  for (const p of portsOn(state, civ, sid)) {
    const path = findPath(state, civ.capital, p.id);
    const d = path ? routeDays(state, path) : 999;
    if (!best || d < best.d) best = { p: p.id, d };
  }
  return best;
}

// How a company reaches a ruin: by road, or, where no road goes, by ship from a port.
export function expeditionRoute(state, civ, siteId) {
  const path = findPath(state, civ.capital, siteId);
  if (path) return { days: routeDays(state, path), bySea: false };
  const seas = state.provinces[siteId].seas || [];
  let best = null;
  for (const s of seas) {
    if (!charted(state, civ, s)) continue;
    const r = seaRoute(state, civ, s);
    if (r && (!best || r.days + r.landDays < best.days)) best = { days: r.landDays + VOY.embark + r.days, bySea: true, port: r.port, sea: s };
  }
  return best;
}

// ------------------------------------------------------------------ targets
export function chartTargets(state, civ) {
  return state.seas.filter(s => !voyageCharted(civ, s.id) && seaRoute(state, civ, s.id, { goalUncharted: true }));
}
export function wreckTargets(state, civ) {
  return (state.wrecks || []).filter(w => w.known[civ.id] != null && w.salvaged == null && charted(state, civ, w.sea) && seaRoute(state, civ, w.sea));
}
export function isleTargets(state, civ) {
  return (state.isles || []).filter(i => i.known[civ.id] != null && !isleSpent(state, civ, i) && seaRoute(state, civ, i.sea));
}
function isleSpent(state, civ, i) {
  if (i.kind === 'castaways' || i.kind === 'temple') return !!i.done;
  if (i.kind === 'beast') return i.done === 'hunt';
  if (i.kind === 'spice') return !!(i.post && i.post.civ === civ.id && i.post.until > state.day);
  return false;
}

// What, where, how long, and whether it can go.
export function voyagePlan(state, civ, kind, target) {
  let sea = null, extra = 0, far = false, title = '';
  if (kind === 'chart') { sea = target; far = !!state.seas[target]?.ocean; title = `Chart ${state.seas[target]?.name}`; }
  else if (kind === 'wreck') { const w = wreckById(state, target); sea = w?.sea ?? null; title = w ? `Dive ${w.name.replace(/^The /, 'the ')}` : ''; }
  else if (kind === 'isle') { const i = isleById(state, target); sea = i?.sea ?? null; extra = VOY.isleDays; far = true; title = i ? `Sail for ${i.name}` : ''; }
  if (sea == null || !state.seas[sea]) return null;
  const r = seaRoute(state, civ, sea, { goalUncharted: kind === 'chart' });
  if (!r) return { title, sea, why: true };
  return { title, sea, far, path: r.path, port: r.port, days: r.landDays + VOY.embark + r.days + extra + VOY.arrive };
}

export function voyageCost(n, policy) {
  const c = expeditionCost(n, policy);
  return { ...c, gold: c.gold + VOY.charter };
}

export function whyNotVoyage(state, civ, kind, target, memberIds, policy = 'balanced') {
  if (kind === 'chart') return 'Surveyors chart the seas: send them from the sea\'s panel'; // in-flight charting voyages from older saves still finish
  if (!['wreck', 'isle'].includes(kind)) return 'No such voyage';
  if (!homeSeas(state, civ).some(s => portsOn(state, civ, s).length)) return 'You hold no port: a voyage sails from a harbour town of yours';
  if (kind === 'chart') {
    if (!state.seas[target]) return 'No such sea';
    if (voyageCharted(civ, target)) return 'Your charts already show these waters';
  } else if (kind === 'wreck') {
    const w = wreckById(state, target);
    if (!w || w.known[civ.id] == null) return 'You know of no such wreck';
    if (w.salvaged != null) return 'The wreck has been picked clean';
  } else {
    const i = isleById(state, target);
    if (!i || i.known[civ.id] == null) return 'You know of no such isle';
    if (!knowsNavigation(civ)) return 'The open ocean needs Navigation';
    if (isleSpent(state, civ, i)) return 'There is nothing more for you there';
  }
  const plan = voyagePlan(state, civ, kind, target);
  if (!plan || plan.why) return kind === 'chart' ? 'No charted way leads there from your ports' : 'Your charts show no way there from your ports';
  if (state.voyages?.some(v => v.civ === civ.id && v.kind === kind && v.target === target && v.phase !== 'done')) return 'A voyage is already bound there';
  if (!memberIds || !memberIds.length) return 'Choose at least one adventurer';
  if (memberIds.length > 6) return 'At most six adventurers';
  for (const id of memberIds) {
    const c = state.characters.find(x => x.id === id);
    if (!c || c.civ !== civ.id) return 'Not in your service';
    if (c.status !== 'home') return `${c.name} is away`;
    if (c.health !== 'healthy') return `${c.name} is recovering from injury`;
  }
  return missingText(civ, voyageCost(memberIds.length, policy));
}

// ------------------------------------------------------------------ VOY-02: voyages that ask something of you
// Every sea has a character, from its own seed: the danger a ship will meet there. Charted seas
// show it in the planner, so a captain can look at the threats on a route and pick a crew that
// answers them; uncharted water stays a question mark. Four roles aboard, and on the way the sea
// may ask a hard choice of the party (sirens, a strait, a lotus shore, the sun's cattle, a boast).
export const ROLES = {
  navigator: { label: 'Navigator', cap: SEA, desc: 'Sets the course: the ship sails 15% faster, +1 on every Seafaring check, and the narrows can be threaded.' },
  lookout: { label: 'Lookout', cap: 'perception', desc: 'Calls danger from the masthead: +1 against the sea\'s obstacles, +2 against fog, ice, raiders and beasts.' },
  quartermaster: { label: 'Quartermaster', cap: null, desc: 'Keeps the stores: 15 more days of supplies, and waiting or rowing costs half.' },
  surgeon: { label: 'Surgeon', cap: 'medicine', desc: '+2 against fever, and once a voyage turns a grave wound into a lighter one.' },
};
export const ROLE_IDS = Object.keys(ROLES);
const SHARP_EYES = ['fog', 'ice', 'pirates', 'beast'];
const ROLE_ATTR = { navigator: 'wis', lookout: 'wis', quartermaster: 'int', surgeon: 'wis' };

const roleOk = (c, role) => !!c && (!ROLES[role].cap || hasCap(c, ROLES[role].cap));
// One role each; the most valuable roles are filled first, by the best-suited member.
export function defaultRoles(state, memberIds) {
  const members = chars(state, memberIds).filter(Boolean);
  const out = {}, used = new Set();
  for (const role of ['navigator', 'surgeon', 'lookout', 'quartermaster']) {
    const c = members.filter(m => !used.has(m.id) && roleOk(m, role)).sort((a, b) => effectiveAttr(b, ROLE_ATTR[role]) - effectiveAttr(a, ROLE_ATTR[role]) || a.id - b.id)[0];
    if (c) { out[role] = c.id; used.add(c.id); }
  }
  return out;
}
// The player's picks over the defaults: a member picked for one role leaves any other.
export function resolveRoles(state, memberIds, picks = {}) {
  const out = defaultRoles(state, memberIds);
  for (const role of ROLE_IDS) {
    if (!(role in picks)) continue;
    const id = picks[role];
    if (id == null || id < 0) { delete out[role]; continue; }
    for (const r of ROLE_IDS) if (out[r] === id) delete out[r];
    out[role] = id;
  }
  return out;
}
export function whyNotRoles(state, memberIds, roles) {
  if (!roles) return null;
  const seen = new Set();
  for (const [role, id] of Object.entries(roles)) {
    if (!ROLES[role]) return 'No such role aboard';
    if (id == null) continue;
    if (!memberIds.includes(id)) return `The ${ROLES[role].label.toLowerCase()} must sail with the party`;
    const c = state.characters.find(x => x.id === id);
    if (!roleOk(c, role)) return `${c.name} lacks ${CAPS[ROLES[role].cap].label} to serve as ${ROLES[role].label.toLowerCase()}`;
    if (seen.has(id)) return `${c.name} cannot hold two posts aboard`;
    seen.add(id);
  }
  return null;
}
// Who holds a role now: lost if they are gravely hurt, dead or left behind.
export function roleHolder(state, v, role) {
  const id = v.roles && v.roles[role];
  if (id == null || !v.members.includes(id)) return null;
  const c = state.characters.find(x => x.id === id);
  return c && (c.health === 'healthy' || c.health === 'injured') ? c : null;
}
const supplyCost = (state, v, ap) => (ap.supplies ? (roleHolder(state, v, 'quartermaster') ? Math.ceil(ap.supplies / 2) : ap.supplies) : 0);

// The sea's character and the threats on a route.
export function seaTrait(state, sid) {
  const pool = state.seas[sid].ocean ? FAR : NEAR;
  return pool[hashString(`seatrait:${state.seed}:${sid}`) % pool.length];
}
export const isleTrait = (state, i) => ['beast', 'ice'][hashString(`isletrait:${state.seed}:${i.id}`) % 2];
export const seaGrudge = (state, civ) => !!(civ.seaGrudge && civ.seaGrudge > state.day);

// The obstacles a voyage will meet, in order: the sea's (known where charted) and then the goal.
export function voyageThreats(state, civ, kind, target, plan = voyagePlan(state, civ, kind, target)) {
  if (!plan || plan.why) return [];
  const want = plan.far ? VOY.hazards.far : VOY.hazards.near;
  const out = [];
  const add = (id, known, where) => { if (out.length < want && !out.some(t => t.id === id)) out.push({ id, known, where }); };
  if (plan.far && seaGrudge(state, civ)) add('beast', true, 'the sea remembers a boast');
  add(seaTrait(state, plan.sea), charted(state, civ, plan.sea), state.seas[plan.sea].name);
  if (kind === 'isle') { const i = isleById(state, target); if (i) add(isleTrait(state, i), true, `the ocean before ${i.name}`); }
  for (const sid of [...plan.path].reverse().slice(1)) add(seaTrait(state, sid), true, state.seas[sid].name);
  const pool = plan.far ? FAR : NEAR;
  for (let k = hashString(`threatfill:${state.seed}:${kind}:${target}`); out.length < want; k++) add(pool[k % pool.length], false, 'open water');
  const goals = kind === 'chart' ? ['chart'] : kind === 'wreck' ? ['wreck'] : ['landfall'];
  if (kind === 'isle') { const i = isleById(state, target); if (i) goals.push(`isle:${i.kind}`); }
  return [...out, ...goals.map(id => ({ id, known: true, goal: true }))];
}
// Which capabilities open the better ways through a threat, and whether the party has one.
export function threatCover(state, threat, memberIds) {
  const node = HAZARDS[threat.id] || GOALS[threat.id] || ISLES[threat.id.replace(/^isle:/, '')];
  const caps = [...new Set((node.approaches || []).map(a => a.cap).filter(Boolean))];
  const members = chars(state, memberIds).filter(Boolean);
  const have = caps.filter(cp => members.some(c => hasCap(c, cp)));
  return { title: node.title, caps, have, covered: threat.known && have.length > 0 };
}

export const DILEMMAS = {
  sirens: {
    title: 'The singing rocks',
    text: 'Low rocks, white with old bones, and from them a song in a voice that knows each sailor\'s name. Those who hear it out, they say, learn where the drowned things lie.',
    choices: [
      { id: 'listen', label: 'Bind one to the mast and listen', desc: 'Most often the listener remembers the song: a far isle or an old wreck you never knew, and sometimes a mind changed for good (Siren-touched: +1 Intelligence, −1 Wisdom checks). Or they tear at the ropes until they bleed (injured).' },
      { id: 'seal', label: 'Stop every ear with wax and row on', desc: 'Safe: three days of stores for the hard rowing (two with a quartermaster).' },
    ],
  },
  strait: {
    title: 'Between the cliff and the whirlpool',
    text: 'The only channel runs between a cliff where something hungry nests and a whirlpool that swallows the sea three times a day.',
    choices: [
      { id: 'cliff', label: 'Hug the cliff and pay its price', desc: 'Certain loss: one of the party is taken hurt from the deck (injured), and six days of stores go with them.' },
      { id: 'whirl', label: 'Risk the whirlpool', desc: 'Even odds: through untouched, or half-wrecked: two injured, fifteen days of stores lost, and the ship must turn for home.' },
      { id: 'thread', label: 'Thread the narrows', need: 'navigator', desc: 'With a navigator at the helm: seven in ten the ship slips through untouched; otherwise the cliff takes its price.' },
    ],
  },
  lotus: {
    title: 'The lotus shore',
    text: 'A gentle island where the people eat a sweet fruit and forget their homes. They offer it freely, and a bed in the shade.',
    choices: [
      { id: 'rest', label: 'Rest ashore a while', desc: 'Fatigue gone and ten days of fruit. But a cheerful or curious soul may not come back aboard: they stay, and come home years later, if at all.' },
      { id: 'sail', label: 'Keep everyone aboard and sail on', desc: 'Nothing gained, nothing lost.' },
    ],
  },
  herd: {
    title: 'The sun\'s cattle',
    text: 'Stores are low when the ship finds an island of fat red cattle, grazing unguarded. The crew whisper that these belong to the sun.',
    choices: [
      { id: 'eat', label: 'Slaughter and salt the herd', desc: 'Thirty days of meat. But the sea does not forget: this company is cursed at sea for three years (−1 on every voyage check).' },
      { id: 'spare', label: 'Leave them and go hungry', desc: 'The party keeps faith (a little experience each) but grows weary (fatigue +2).' },
    ],
  },
  boast: {
    title: 'A name across the water',
    text: (st, v) => `${v.boastOf === 'beast' ? 'The beast is dead' : `No one had charted ${st.seas[v.target].name} before`}, and the crew want the world to know whose company did it. The sea is listening.`,
    choices: [
      { id: 'boast', label: 'Shout the realm\'s name across the water', desc: '+20 Unity and +2 legitimacy. But for ten years your far voyages meet a beast, and it fights harder (−2).' },
      { id: 'quiet', label: 'Sail quietly away', desc: 'Humility: experience for the whole party.' },
    ],
  },
};
const DILEMMA_ODDS = { near: 0.35, far: 0.6 };

function partyFit(state, v) { return chars(state, v.members).filter(c => c && (c.health === 'healthy' || c.health === 'injured')); }
const companyOf = (state, v) => (v.company != null ? state.companies.find(x => x.id === v.company) : null);
export const voyCursed = (state, v) => !!(v.cursed || ((companyOf(state, v)?.seaCurse || 0) > state.day));

// Injury at sea, softened once a voyage by a surgeon.
function hurt(state, v, c, severity) {
  injure(state, v, c, severity);
  const doc = roleHolder(state, v, 'surgeon');
  if (c.health === 'grave' && doc && doc !== c && !v.surgeonUsed) {
    v.surgeonUsed = true;
    c.health = 'injured'; c.healDays = 90;
    vlog(state, v, `${doc.name}, the ship's surgeon, saves ${c.name} from the worst of it.`);
  }
}

// The songs of the drowned: an isle or an old wreck the realm did not know.
function siren(state, v) {
  const civ = state.civs[v.civ];
  const isle = (state.isles || []).find(i => i.known[civ.id] == null);
  if (isle) { isle.known[civ.id] = state.day; return isle.name; }
  const w = (state.wrecks || []).find(x => x.kind === 'ancient' && x.known[civ.id] == null && x.salvaged == null);
  if (w) { w.known[civ.id] = state.day; return w.name.replace(/^The /, 'the '); }
  return null;
}

function dilemmaChoice(state, v, d, id) {
  const node = DILEMMAS[d], c = node.choices.find(x => x.id === id);
  if (!c) return 'Unknown choice';
  if (c.need && !roleHolder(state, v, c.need)) return `Needs a ${ROLES[c.need].label.toLowerCase()}`;
  const civ = state.civs[v.civ];
  const r = () => rand(state, `voyage:${v.id}`);
  const party = partyFit(state, v);
  const pickOne = (pool) => pool[Math.floor(r() * pool.length)];
  v.decision = null;
  (v.dilemmas ||= []).push(`${d}:${id}`);
  if (d === 'sirens') {
    if (id === 'listen') {
      const ear = [...party].sort((a, b) => (b.trait === 'curious') - (a.trait === 'curious') || effectiveAttr(b, 'wis') - effectiveAttr(a, 'wis') || a.id - b.id)[0];
      grantXp(ear, 150, `sirens:${v.id}`);
      if (r() < 0.3) { vlog(state, v, `${ear.name} strains at the ropes until they cut to the bone.`); hurt(state, v, ear, 'injured'); }
      else {
        const found = siren(state, v);
        vlog(state, v, found ? `${ear.name} remembers the song: it tells of ${found}.` : `${ear.name} remembers the song, though it names nothing new.`);
        if (found) { log(state, civ.id, `${ear.name} heard the singing rocks and came away knowing of ${found}.`); ear.deeds.push('Heard the sirens and lived'); }
        if (r() < 0.5 && !(ear.marks || []).includes('siren_touched')) { (ear.marks ||= []).push('siren_touched'); vlog(state, v, `${ear.name} is never quite the same: siren-touched.`); }
      }
    } else { v.supplies -= roleHolder(state, v, 'quartermaster') ? 2 : 3; vlog(state, v, 'Wax in every ear, the crew row past the singing rocks.'); }
  } else if (d === 'strait') {
    const cliff = () => { const x = pickOne(party); vlog(state, v, `Something reaches down from the cliff: ${x.name} is dragged half off the deck.`); hurt(state, v, x, 'injured'); v.supplies = Math.max(0, v.supplies - 6); };
    if (id === 'cliff') cliff();
    else if (id === 'thread') {
      const nav = roleHolder(state, v, 'navigator');
      if (r() < 0.7) { vlog(state, v, `${nav.name} threads the narrows: the ship slips through untouched.`); grantXp(nav, 150, `strait:${v.id}`); }
      else cliff();
    } else if (r() < 0.5) vlog(state, v, 'The whirlpool sleeps as the ship races over it.');
    else {
      vlog(state, v, 'The whirlpool wakes: the ship spins, the mast cracks, and the sea pours in.');
      for (const x of [...party].sort(() => r() - 0.5).slice(0, 2)) hurt(state, v, x, 'injured');
      v.supplies = Math.max(0, v.supplies - 15);
      turnHome(state, v, 'Half-wrecked, the ship limps for home.');
      v.outcome ||= 'crippled in the strait';
    }
  } else if (d === 'lotus') {
    if (id === 'rest') {
      v.fatigue = 0; v.supplies += 10;
      vlog(state, v, 'The party rests on the lotus shore.');
      const dreamers = party.filter(x => x.health === 'healthy' && (x.trait === 'cheerful' || x.trait === 'curious'));
      if (party.length > 1 && dreamers.length && r() < 0.4) strand(state, v, pickOne(dreamers), 1 + Math.floor(r() * 3));
    } else vlog(state, v, 'No one goes ashore. The ship sails on.');
  } else if (d === 'herd') {
    if (id === 'eat') {
      v.supplies += 30; v.cursed = true;
      const k = companyOf(state, v);
      if (k) k.seaCurse = state.day + 3 * 365;
      vlog(state, v, 'The herd is slaughtered and salted. That night the sea is very quiet.');
      log(state, civ.id, `${civ.short}'s ${companyName(state, v)} ate the sun's cattle; sailors say the company is cursed at sea.`);
    } else {
      v.fatigue = Math.min(3, v.fatigue + 2);
      for (const x of party) grantXp(x, 50, `herd:${v.id}`);
      vlog(state, v, 'The cattle are left in peace. Belts are tightened.');
    }
  } else if (d === 'boast') {
    if (id === 'boast') {
      post(civ, 'unity', Math.max(0, Math.min(20, POOL_CAPS.unity - civ.unity)), 'voyages');
      civ.legitimacy = Math.min(100, civ.legitimacy + 2);
      civ.seaGrudge = state.day + 10 * 365;
      vlog(state, v, `The realm's name rings across the water. Far out, something hears it.`);
      log(state, civ.id, `${civ.short}'s ${companyName(state, v)} shouted the realm's name over the sea; sailors say the deep remembers such boasts.`);
    } else for (const x of party) grantXp(x, 100, `quiet:${v.id}`);
  }
  if (v.phase === 'sea') {
    if (!partyFit(state, v).length) { turnHome(state, v, 'No one is fit to go on. The crew sails the party home.'); v.outcome = 'failed'; return null; }
    v.stage++;
    enterStage(state, v);
  }
  return null;
}

// Left on a far shore: the party sails on without them; they come home years later.
function strand(state, v, c, years) {
  v.members = v.members.filter(id => id !== c.id);
  for (const r of ROLE_IDS) if (v.roles && v.roles[r] === c.id) delete v.roles[r];
  (v.stranded ||= []).push(c.id);
  c.status = 'stranded'; c.strandedDay = state.day; c.returnDay = state.day + years * 365; c.strandedWhere = v.where;
  vlog(state, v, `${c.name} does not come back aboard. The ship cannot wait.`);
  log(state, v.civ, `${c.name} of ${companyName(state, v)} stayed behind on the lotus shore ${v.where}.`, true);
}
function homecoming(state, civ, c) {
  const years = Math.max(1, Math.round((state.day - c.strandedDay) / 365));
  const k = c.company != null ? state.companies.find(x => x.id === c.company) : null;
  const since = k ? k.history.filter(h => h.day >= c.strandedDay).length : 0;
  c.status = 'home';
  c.deeds.push(`Came home after ${years} year${years > 1 ? 's' : ''} on the lotus shore`);
  log(state, civ.id, `${c.name} came home after ${years} year${years > 1 ? 's' : ''} on the lotus shore${k ? `. ${k.name} has ${since ? `done ${since} thing${since > 1 ? 's' : ''} worth telling` : 'barely changed'} since` : ''}.`, true);
  delete c.strandedDay; delete c.returnDay; delete c.strandedWhere;
}

// ------------------------------------------------------------------ the voyage
function vlog(state, v, text) { v.log.push({ day: state.day, text }); if (v.log.length > 40) v.log.shift(); }

export function launchVoyage(state, civ, kind, target, memberIds, policy = 'balanced', roles = null) {
  const cost = voyageCost(memberIds.length, policy);
  for (const k in cost) post(civ, k, -cost[k], 'voyages');
  const plan = voyagePlan(state, civ, kind, target);
  const members = chars(state, memberIds);
  roles = roles ? { ...roles } : defaultRoles(state, memberIds);
  const fast = roles.navigator != null; // VOY-02: a navigator sets the course
  const days = Math.max(4, Math.round(plan.days * (fast ? VOY.seafaringSpeed : 1)));
  const id = state.nextId++;
  // the obstacles on the way are the seas' own (VOY-02), fixed for the voyage; the sea may also
  // ask a hard choice of the party somewhere before the goal
  const threats = voyageThreats(state, civ, kind, target, plan);
  const stages = threats.map(t => t.id);
  const nHaz = threats.filter(t => !t.goal).length;
  if (rand(state, `voyage:${id}`) < (plan.far ? DILEMMA_ODDS.far : DILEMMA_ODDS.near)) {
    const pool = plan.far ? ['sirens', 'strait', 'lotus'] : ['sirens', 'strait'];
    const d = pool[Math.floor(rand(state, `voyage:${id}`) * pool.length)];
    stages.splice(Math.floor(rand(state, `voyage:${id}`) * (nHaz + 1)), 0, `dilemma:${d}`);
  }
  const v = {
    id, civ: civ.id, kind, target, members: [...memberIds], roles, policy, port: plan.port, path: plan.path, far: plan.far,
    phase: 'out', daysLeft: Math.ceil(days / 2), travelDays: Math.ceil(days / 2), stages, stage: 0, node: null, decision: null, acting: null,
    attempted: {}, progress: {}, supplies: (POLICIES[policy] || POLICIES.balanced).supplies + (partyHas(members, 'logistics_a') ? 15 : 0) + (roles.quartermaster != null ? 15 : 0),
    fatigue: 0, shared: 0, log: [], outcome: null, started: state.day, title: plan.title,
    where: `at sea in ${state.seas[plan.sea].name}`,
  };
  for (const c of members) c.status = 'away';
  vlog(state, v, `${plan.title}: the party takes ship at ${state.provinces[plan.port].name}, about ${days} days of sailing.`);
  (state.voyages ||= []).push(v);
  return v;
}

export function voyNode(v) {
  const id = v.stages[v.stage];
  if (!id) return null;
  if (HAZARDS[id]) return HAZARDS[id];
  if (GOALS[id]) return GOALS[id];
  if (id.startsWith('dilemma:')) return DILEMMAS[id.slice(8)];
  return ISLES[id.slice(5)];
}

function apDc(state, v, ap) { return v.far && ap.oceanDc ? ap.oceanDc : ap.dc; }
function voySituational(state, v, actor, ap) {
  const base = situational(state, null, actor, ap); // talents and traits
  const items = [...base.items];
  const party = chars(state, v.members).filter(c => c && c.health !== 'dead' && c.health !== 'grave');
  const prog = v.progress[v.stage] || 0;
  if (prog) items.push(['Earlier partial progress', Math.min(4, prog)]);
  if (ap.coop) {
    const cm = cohesionMod(cohesion(state, party, v.shared || 0));
    if (cm) items.push(['Party cohesion', cm]);
    const helpers = party.filter(c => c !== actor && c.health === 'healthy').length;
    if (helpers) items.push([`${helpers} helping`, Math.min(2, helpers)]);
  }
  if (ap.cap !== SEA && party.some(c => c !== actor && hasCap(c, SEA))) items.push(['A seafarer aboard', 1]);
  // VOY-02: the posts aboard, a curse, a grudge
  if (ap.cap === SEA && roleHolder(state, v, 'navigator')) items.push(['The navigator\'s reckoning', 1]);
  if (HAZARDS[v.node] && roleHolder(state, v, 'lookout')) items.push(['Warning from the masthead', SHARP_EYES.includes(v.node) ? 2 : 1]);
  const swimmer = HAZARDS[v.node] && party.find(c => c.health === 'healthy' && seaFolk(c.ancestry));
  if (swimmer) items.push([`${swimmer.name.split(' ')[0]} swims ahead`, seaFolk(swimmer.ancestry).voyage]);
  if (v.node === 'fever' && roleHolder(state, v, 'surgeon')) items.push(['The surgeon\'s care', 2]);
  if (voyCursed(state, v)) items.push(['Cursed at sea', -1]);
  if ((v.node === 'beast' || v.node === 'isle:beast') && seaGrudge(state, state.civs[v.civ])) items.push(['The sea remembers the boast', -2]);
  if (v.policy === 'cautious') items.push(['Careful preparation', 1]);
  if (v.fatigue) items.push(['Fatigue', -v.fatigue]);
  return { items, total: Math.max(-6, Math.min(6, items.reduce((s, [, x]) => s + x, 0))) };
}
export function voyModifier(state, v, actor, ap) {
  return attrMod(effectiveAttr(actor, ap.attr)) + Math.floor(profFor(actor, ap) / 2) + voySituational(state, v, actor, ap).total;
}
export function whyNotVoyApproach(state, v, actor, ap) {
  if (!actor || actor.health === 'dead' || actor.health === 'grave') return 'Cannot act';
  if (ap.cap && !hasCap(actor, ap.cap)) return `${actor.name.split(' ')[0]} lacks ${CAPS[ap.cap].label}`;
  if (ap.attr && v.attempted[`${v.stage}:${ap.id}:${actor.id}`]) return `${actor.name.split(' ')[0]} failed badly at this; someone else must try`;
  return null;
}
function bestVoyActor(state, v, ap) {
  const pool = chars(state, v.members).filter(c => !whyNotVoyApproach(state, v, c, ap));
  return pool.sort((a, b) => voyModifier(state, v, b, ap) - voyModifier(state, v, a, ap) || a.id - b.id)[0] || null;
}

// What the party sees at the current obstacle.
export function voyView(state, v) {
  const node = voyNode(v);
  const text = typeof node.text === 'function' ? node.text(state, v) : node.text;
  const view = { title: node.title, text, options: [], stage: v.stage, of: v.stages.length };
  if (node.choices) {
    view.choices = node.choices.map(c => ({ ...c, why: c.need && !roleHolder(state, v, c.need) ? `Needs a ${ROLES[c.need].label.toLowerCase()}` : null }));
    view.dilemma = v.node.startsWith('dilemma:');
    return view;
  }
  const party = chars(state, v.members).filter(c => c && c.health !== 'dead' && c.health !== 'grave');
  for (const ap of node.approaches) {
    const actor = ap.attr ? bestVoyActor(state, v, ap) : null;
    const dc = apDc(state, v, ap);
    let why = null;
    if (ap.attr && !actor) why = ap.cap && !party.some(c => hasCap(c, ap.cap)) ? needText(ap.cap) : 'No one able to try this';
    if (!ap.attr && ap.supplies && v.supplies <= supplyCost(state, v, ap)) why = `Needs ${supplyCost(state, v, ap)} days of supplies`;
    const mod = actor ? voyModifier(state, v, actor, ap) : 0;
    if (!why && ap.attr && passChance(mod, dc) === 0) why = 'No chance of success for anyone here';
    view.options.push({ ap, dc, actor, why, mod, cap: ap.cap || null, chance: ap.attr ? (actor ? passChance(mod, dc) : 0) : 1,
      risk: !ap.attr ? `Costs ${supplyCost(state, v, ap)} days of supplies` : ap.lethal ? 'Injury; a disastrous failure can kill' : ap.fail === 'injury' ? 'Injury on a bad failure' : 'Lost time on failure' });
  }
  return view;
}

function enterStage(state, v) {
  if (!v.herd && v.supplies < 20 && v.stages[v.stage] && !v.stages[v.stage].startsWith('dilemma:')) { v.herd = true; v.stages.splice(v.stage, 0, 'dilemma:herd'); } // VOY-02: hunger tempts
  const node = voyNode(v);
  if (!node) { finish(state, v); return; }
  v.node = v.stages[v.stage];
  v.decision = v.node;
  vlog(state, v, `${node.title}.`);
}

export function voyChoose(state, v, optionId, actorId) {
  if (v.phase !== 'sea' || !v.decision) return 'The party is not waiting for orders';
  if (optionId === 'withdraw') { turnHome(state, v, 'The ship turns for home.'); v.outcome ||= 'withdrew'; return null; }
  const node = voyNode(v);
  if (node.choices) return v.node.startsWith('dilemma:') ? dilemmaChoice(state, v, v.node.slice(8), optionId) : isleChoice(state, v, optionId);
  const ap = node.approaches.find(a => a.id === optionId);
  if (!ap) return 'Unknown approach';
  let actor = null;
  if (ap.attr) {
    actor = actorId ? state.characters.find(c => c.id === actorId && v.members.includes(c.id)) : bestVoyActor(state, v, ap);
    const why = whyNotVoyApproach(state, v, actor, ap);
    if (why) return why;
  } else if (ap.supplies && v.supplies <= supplyCost(state, v, ap)) return `Needs ${supplyCost(state, v, ap)} days of supplies`;
  if (ap.supplies) v.supplies -= supplyCost(state, v, ap);
  v.acting = { ap: ap.id, actor: actor ? actor.id : null };
  v.decision = null;
  v.daysLeft = ap.days;
  vlog(state, v, ap.attr ? `${actor.name} attempts: ${ap.label.toLowerCase()}.` : `${ap.label}.`);
  return null;
}

function resolve(state, v) {
  const node = voyNode(v);
  const ap = node.approaches.find(a => a.id === v.acting.ap);
  const actor = v.acting.actor != null ? state.characters.find(c => c.id === v.acting.actor) : null;
  v.acting = null;
  if (!ap.attr) { vlog(state, v, ap.ok); succeed(state, v, ap, null, 0); return; }
  if (!actor || actor.health === 'dead' || actor.health === 'grave') { v.decision = v.node; vlog(state, v, 'The attempt never happens.'); return; }
  const dc = apDc(state, v, ap);
  const mod = voyModifier(state, v, actor, ap);
  const roll = 1 + Math.floor(rand(state, `voyage:${v.id}`) * 20);
  const margin = roll + mod - dc;
  const detail = `(d20 ${roll} ${mod >= 0 ? '+' : '−'} ${Math.abs(mod)} vs DC ${dc})`;
  if (margin >= 0) {
    vlog(state, v, `${margin >= 5 ? 'Exceptional success' : 'Success'} ${detail}. ${ap.ok}`);
    if (margin >= 5) { v.fatigue = 0; v.supplies += 5; }
    const xp = dc >= 24 ? 300 : dc >= 18 ? 200 : 100;
    if (grantXp(actor, xp + (margin >= 5 ? 50 : 0), `voyage:${v.id}:${v.stage}:${ap.id}`)) vlog(state, v, `${actor.name} reaches level ${actor.level}.`);
    if (dc >= 18 && !actor.accomplishments[`prof:sea:${v.node}:${ap.id}`]) { actor.accomplishments[`prof:sea:${v.node}:${ap.id}`] = 1; const pk = related(actor.profession, ap.prof) ? actor.profession : ap.prof; actor.prof[pk] = Math.min(20, (actor.prof[pk] || 0) + 1); }
    for (const m of chars(state, v.members)) if (m !== actor) grantXp(m, Math.round(xp / 4), `voyage:${v.id}:${v.stage}:${ap.id}:share`);
    v.shared = Math.min(10, v.shared + 1);
    succeed(state, v, ap, actor, margin);
    return;
  }
  if (margin >= -4) {
    v.progress[v.stage] = Math.min(4, (v.progress[v.stage] || 0) + 2);
    grantXp(actor, 25, `voyage:${v.id}:${v.stage}:${ap.id}:${actor.id}:partial`);
    vlog(state, v, `Partial progress ${detail}. Not through yet, but closer (+2 to the next attempt).`);
  } else if (margin >= -9) {
    v.fatigue = Math.min(3, v.fatigue + 1);
    v.attempted[`${v.stage}:${ap.id}:${actor.id}`] = true;
    if (ap.fail === 'injury') { vlog(state, v, `Major failure ${detail}.`); hurt(state, v, actor, 'injured'); }
    else { v.supplies = Math.max(0, v.supplies - 10); vlog(state, v, `Major failure ${detail}. Ten days of supplies are lost.`); }
  } else {
    v.attempted[`${v.stage}:${ap.id}:${actor.id}`] = true;
    if (ap.fail === 'injury') { vlog(state, v, `Disastrous failure ${detail}.`); hurt(state, v, actor, ap.lethal ? 'death' : 'grave'); }
    else { v.supplies = Math.max(0, v.supplies - 15); v.fatigue = 3; vlog(state, v, `Disastrous failure ${detail}. The party is spent and stores are spoiled.`); }
  }
  if (!chars(state, v.members).some(c => c.health === 'healthy' || c.health === 'injured')) { turnHome(state, v, 'No one is fit to go on. The crew sails the party home.'); v.outcome = 'failed'; return; }
  v.decision = v.node;
}

function succeed(state, v, ap, actor, margin) {
  if (ap.reward === 'chart') chartSea(state, v);
  else if (ap.reward === 'salvage') salvage(state, v, actor, margin);
  else if (ap.reward === 'scales' || ap.reward === 'hunt') beastReward(state, v, actor, ap.reward);
  if (v.phase !== 'sea') return;
  if (v.boastOf && !v.stages.includes('dilemma:boast')) v.stages.splice(v.stage + 1, 0, 'dilemma:boast'); // VOY-02
  v.stage++;
  enterStage(state, v);
}

function finish(state, v) { turnHome(state, v, 'The ship turns for home.'); }
function turnHome(state, v, why) {
  if (why) vlog(state, v, why);
  v.decision = null; v.acting = null;
  v.phase = 'home';
  v.daysLeft = v.travelDays;
}

// ------------------------------------------------------------------ what a voyage brings home
function chartSea(state, v) {
  const civ = state.civs[v.civ], s = state.seas[v.target];
  const { parts, first } = chartSeaFor(state, civ, s.id);
  vlog(state, v, `${s.name} is charted: ${parts.join('; ')}.`);
  log(state, civ.id, `${civ.short}'s ${companyName(state, v)} charted ${s.name}${first ? ', the first to do so' : ''}: ${parts.join('; ')}.`, first);
  for (const m of chars(state, v.members)) { grantXp(m, 150, `chart:${civ.id}:${s.id}`); if (m.health !== 'dead') m.deeds.push(`Charted ${s.name}`); }
  v.outcome = 'charted';
  if (first) v.boastOf = 'chart';
}
// What charting a sea gives the realm, whoever charts it: its far coasts, its wrecks, and beyond
// the open ocean its far isles.
export function chartSeaFor(state, civ, sid) {
  const s = state.seas[sid];
  civ.charted ||= {};
  civ.charted[s.id] = state.day;
  let coasts = 0;
  for (const q of s.coasts) if (civ.knowledge[q] === 0) { civ.knowledge[q] = 1; coasts++; }
  const wrecks = (state.wrecks || []).filter(w => w.sea === s.id && w.known[civ.id] == null);
  for (const w of wrecks) w.known[civ.id] = state.day;
  const isles = s.ocean ? (state.isles || []).filter(i => i.sea === s.id && i.known[civ.id] == null) : [];
  for (const i of isles) i.known[civ.id] = state.day;
  const first = s.firstCharted == null;
  if (first) { s.firstCharted = civ.id; post(civ, 'unity', Math.max(0, Math.min(VOY.firstChartUnity, POOL_CAPS.unity - civ.unity)), 'voyages'); }
  const parts = [coasts ? `${coasts} new coast${coasts === 1 ? '' : 's'} set down` : 'its shores sounded and set down'];
  if (wrecks.length) parts.push(`${wrecks.length} wreck${wrecks.length > 1 ? 's' : ''} sighted`);
  if (isles.length) parts.push(`beyond it, ${isles.map(i => i.name).join(' and ')}`);
  return { parts, first };
}

// ------------------------------------------------------------------ surveyors chart the seas
// Charting water works like surveying land: send the surveyors, and some weeks later the chart
// is drawn. They walk to the realm's best port, sail the charted route out, sound and set down the
// sea's coasts, and sail back. No checks and no choices: the sea's adventures are for companies.
export const CHART = { oceanFactor: 1.5 };
export function whyNotChartSea(state, civ, sid) {
  const s = state.seas && state.seas[sid];
  if (!s) return 'No such sea';
  if (voyageCharted(civ, sid)) return 'Your charts already show these waters';
  if (!homeSeas(state, civ).some(z => portsOn(state, civ, z).length)) return 'You hold no port: surveyors take ship at a harbour town of yours';
  if (!seaRoute(state, civ, sid, { goalUncharted: true })) return s.ocean && !knowsNavigation(civ) ? 'The open ocean needs Navigation' : 'No charted way leads there from your ports: chart the seas between first';
  if (state.explorers.some(e => e.civ === civ.id && e.task && e.task.type === 'chart' && e.task.sea === sid)) return 'Surveyors are already charting it';
  return null;
}
// days on the water: out, charting, and back to port
export function chartSeaDays(state, civ, sid, base) {
  const r = seaRoute(state, civ, sid, { goalUncharted: true });
  if (!r) return null;
  return { port: r.port, sea: Math.round(2 * r.days + base * (state.seas[sid].ocean ? CHART.oceanFactor : 1)) };
}
export function surveyorsChart(state, civ, sid, who) {
  const { parts, first } = chartSeaFor(state, civ, sid);
  const s = state.seas[sid];
  log(state, civ.id, `${who} charted ${s.name}${first ? ', the first to do so' : ''}: ${parts.join('; ')}.`, first);
}
// what a group of surveyors is doing, in words
export function explorerDoing(state, ex) {
  if (!ex.task) return `Waiting in ${state.provinces[ex.prov].name}`;
  if (ex.task.type === 'chart') return ex.task.surveying ? `Charting ${state.seas[ex.task.sea].name}` : `Bound for ${state.provinces[ex.task.target].name} to take ship for ${state.seas[ex.task.sea].name}`;
  return ex.task.surveying ? `Surveying ${state.provinces[ex.prov].name}` : `Travelling to ${state.provinces[ex.task.target].name}`;
}

function companyName(state, v) {
  const k = v.company != null ? state.companies.find(x => x.id === v.company) : null;
  return k ? k.name : 'adventurers';
}

// A find for the company's purse (GEN-01: the finders own it; a third to the crown when sold).
function find(state, v, actor, name, rarity, value, desc) {
  const f = { id: state.nextId++, kind: 'treasure', name, rarity, value, desc, origin: v.port, holder: v.civ, finder: actor ? actor.id : null, company: v.company ?? null, owner: v.company ?? null, day: state.day, where: v.where };
  (state.finds ||= []).push(f);
  vlog(state, v, `${actor ? actor.name + ' brings up' : 'The party carries home'}: ${name} (${value} gold).`);
  if (actor) actor.deeds.push(`Found the ${name} ${v.where}`);
  return f;
}

function salvage(state, v, actor, margin) {
  const w = wreckById(state, v.target), civ = state.civs[v.civ];
  w.salvaged = civ.id; w.salvagedDay = state.day;
  v.outcome = 'salvaged';
  if (w.kind === 'battle') {
    find(state, v, actor, `Salvage from ${w.ships} sunken ships`, w.ships >= 6 ? 'rare' : 'uncommon', w.gold, 'Fittings, arms and the paymaster\'s chest.');
  } else {
    const rarity = margin >= 5 && w.rarity === 'rare' ? 'epic' : w.rarity;
    const names = TREASURE.names[rarity];
    const tname = names[Math.floor(rand(state, 'loot') * names.length)];
    find(state, v, actor, tname, rarity, TREASURE.value[rarity], TREASURE.lore[tname] || TREASURE.desc[rarity]);
    if (wreckEngine(state, civ, w.name.replace(/^The wreck of the /, ''))) vlog(state, v, 'In her engine room, iron the old world forged: the divers bring up its plates and drawings.'); // IND-01
    if (w.chart != null) {
      const i = isleById(state, w.chart);
      if (i && i.known[civ.id] == null) { i.known[civ.id] = state.day; vlog(state, v, `In the captain's cabin, a sealed chart: the way to ${i.name}, past the edge of the known sea.`); log(state, civ.id, `A chart from ${w.name.replace(/^The /, 'the ')} shows the way to ${i.name}.`); }
    }
  }
  log(state, civ.id, `${civ.short}'s ${companyName(state, v)} salvaged ${w.name.replace(/^The /, 'the ')}.`);
  for (const m of chars(state, v.members)) grantXp(m, 150, `wreck:${w.id}`);
}

function beastReward(state, v, actor, how) {
  const i = isleById(state, v.target);
  if (how === 'hunt') {
    i.done = 'hunt';
    find(state, v, actor, `The hoard of the beast of ${i.name}`, 'epic', TREASURE.value.epic + 60, 'Coins of a dozen lost kingdoms, ships\' bells and a jewelled anchor.');
    log(state, v.civ, `${state.civs[v.civ].short}'s ${companyName(state, v)} slew the beast of ${i.name}.`, true);
    for (const m of chars(state, v.members)) if (m.health !== 'dead') m.deeds.push(`Slew the beast of ${i.name}`);
    v.outcome = 'slew the beast'; v.boastOf = 'beast';
  } else {
    i.visits[v.civ] = state.day;
    find(state, v, actor, 'A boatload of sea-beast scales', 'rare', TREASURE.value.rare, 'Each the size of a shield, harder than bronze: armourers will pay well.');
    v.outcome = 'gathered scales';
  }
  for (const m of chars(state, v.members)) grantXp(m, 300, `isle:${i.id}:${how}`);
}

function isleChoice(state, v, id) {
  const i = isleById(state, v.target), civ = state.civs[v.civ];
  const members = chars(state, v.members).filter(c => c.health !== 'dead');
  const k = ISLES[i.kind];
  if (!k.choices.some(c => c.id === id)) return 'Unknown choice';
  if (i.kind === 'spice' && id === 'post' && i.post && i.post.civ !== civ.id && i.post.until > state.day) return `${state.civs[i.post.civ].short} already holds the post`;
  i.visits[civ.id] = state.day;
  // two ships can sail for the same isle; whoever lands second finds it already emptied
  if ((i.kind === 'temple' || i.kind === 'castaways') && i.done) {
    v.outcome = i.kind === 'temple' ? 'found the temple already stripped' : 'found the castaways already gone';
    log(state, civ.id, `${civ.short}'s ${companyName(state, v)} reached ${i.name} too late: ${i.kind === 'temple' ? 'the altar is bare' : 'the camp is empty'}.`);
    for (const m of members) grantXp(m, 120, `isle:${i.id}:${civ.id}`);
    turnHome(state, v, 'The ship turns for home.');
    return null;
  }
  if (i.kind === 'spice') {
    if (id === 'post') {
      i.post = { civ: civ.id, until: state.day + VOY.post.years * 365, since: state.day };
      log(state, civ.id, `${civ.short} founded a trading post on ${i.name}.`, true);
      v.outcome = 'founded a trading post';
    } else {
      find(state, v, members[0], `A hold full of spice from ${i.name}`, 'epic', TREASURE.value.epic, 'Pepper, clove and red bark: the merchants are already bidding.');
      v.outcome = 'brought home spice';
    }
  } else if (i.kind === 'temple') {
    const evidence = `isle:${i.id}:${civ.id}:tide`;
    if (id === 'recover') {
      i.done = 'recover';
      const item = { id: state.nextId++, kind: 'relic', rarity: 'legendary', name: `The Tide-Idol of ${i.name}`, desc: 'Green bronze, cold to the touch, and always faintly damp. Its base is a dial of the tides.', origin: v.port, holder: civ.id, owner: v.company ?? null, evidence, where: `from the drowned temple on ${i.name}` };
      state.items.push(item);
      addDiscovery(state, civ, 'tide_lore', evidence, 0.5);
      islandArt(state, civ, i);
      log(state, civ.id, `${civ.short}'s ${companyName(state, v)} brought the Tide-Idol home from ${i.name}.`, true);
      v.outcome = 'took the idol';
    } else if (id === 'document') {
      i.done = 'document';
      addDiscovery(state, civ, 'tide_lore', evidence, 0.75);
      islandArt(state, civ, i);
      v.outcome = 'copied the tide-tables';
    } else {
      i.done = 'offer';
      post(civ, 'unity', Math.max(0, Math.min(25, POOL_CAPS.unity - civ.unity)), 'voyages');
      civ.legitimacy = Math.min(100, civ.legitimacy + 3);
      v.outcome = 'left an offering';
    }
  } else if (i.kind === 'castaways') {
    i.done = id;
    if (id === 'bring') {
      const cap = state.provinces[civ.capital];
      cap.pop.civilians += VOY.castaways;
      civ.stats.popIn = (civ.stats.popIn || 0) + VOY.castaways;
      log(state, civ.id, `${VOY.castaways} castaways from ${i.name} came home with ${civ.short}'s ${companyName(state, v)} and settled in ${cap.name}.`, true);
      v.outcome = 'brought the castaways home';
    } else {
      civ.legitimacy = Math.min(100, civ.legitimacy + 5);
      v.outcome = 'left the castaways well found';
    }
  }
  for (const m of members) { grantXp(m, 350, `isle:${i.id}:${civ.id}`); m.deeds.push(`Made landfall on ${i.name}`); }
  turnHome(state, v, 'The ship turns for home.');
  return null;
}

// ------------------------------------------------------------------ daily and monthly
export function tickVoyages(state) {
  for (const v of state.voyages || []) {
    if (v.phase === 'done') continue;
    if (v.phase === 'sea') {
      v.supplies -= 1;
      if (v.supplies <= 0) { turnHome(state, v, 'The stores are gone. The ship must turn back.'); v.outcome ||= 'turned back'; continue; }
      if (v.acting && --v.daysLeft <= 0) resolve(state, v);
      continue;
    }
    if (--v.daysLeft > 0) continue;
    if (v.phase === 'out') { v.phase = 'sea'; enterStage(state, v); }
    else if (v.phase === 'home') {
      v.phase = 'done'; v.ended = state.day;
      for (const c of chars(state, v.members)) if (c.health !== 'dead') c.status = 'home';
      vlog(state, v, 'The ship is home.');
      log(state, v.civ, `${v.title}: the voyage is home${v.outcome ? ` (${v.outcome})` : ''}.`);
    }
  }
  const done = (state.voyages || []).filter(v => v.phase === 'done');
  if (done.length > 12) state.voyages = state.voyages.filter(v => v.phase !== 'done' || done.indexOf(v) >= done.length - 12);
}

// Trading posts pay the crown each month while they stand.
export function monthlyVoyages(state, civ) {
  for (const c of state.characters) if (c.civ === civ.id && c.status === 'stranded' && c.returnDay <= state.day) homecoming(state, civ, c); // VOY-02
  for (const i of state.isles || []) {
    if (!i.post || i.post.civ !== civ.id) continue;
    if (i.post.until <= state.day) { log(state, civ.id, `The trading post on ${i.name} has run its course; a new voyage may renew it.`); i.post = null; continue; }
    post(civ, 'gold', VOY.post.gold, 'trading posts');
  }
}

export function voyageRecall(state, v) {
  if (v.phase === 'done' || v.phase === 'home') return 'Nothing to recall';
  if (v.phase === 'out') { v.phase = 'home'; v.daysLeft = v.travelDays - v.daysLeft; v.decision = null; }
  else turnHome(state, v, 'Recalled: the ship turns for home.');
  v.outcome ||= 'recalled';
  return null;
}

// ------------------------------------------------------------------ AI
// The captain's judgement for AI realms: best odds, avoid deadly options unless clearly better.
export function autoVoyage(state, v) {
  const view = voyView(state, v);
  if (view.dilemma) {
    const d = v.node.slice(8), r = rand(state, 'ai:dilemma:' + v.civ);
    const pick = d === 'sirens' ? (r < 0.4 ? 'listen' : 'seal')
      : d === 'strait' ? (roleHolder(state, v, 'navigator') ? 'thread' : r < 0.7 ? 'cliff' : 'whirl')
        : d === 'lotus' ? (v.fatigue >= 1 || v.supplies < 25 || r < 0.35 ? 'rest' : 'sail')
          : d === 'herd' ? (v.supplies < 12 || r < 0.3 ? 'eat' : 'spare')
            : r < 0.25 ? 'boast' : 'quiet';
    voyChoose(state, v, pick);
    return;
  }
  if (view.choices) {
    const i = isleById(state, v.target), r = rand(state, 'ai:isle:' + v.civ);
    const pick = i.kind === 'spice' ? (i.post && i.post.civ !== v.civ && i.post.until > state.day ? 'cargo' : 'post')
      : i.kind === 'temple' ? (r < 0.6 ? 'recover' : r < 0.9 ? 'document' : 'offer')
        : r < 0.7 ? 'bring' : 'leave';
    voyChoose(state, v, pick);
    return;
  }
  const scored = view.options.filter(o => !o.why).map(o => ({ o, s: o.chance - (o.ap.lethal ? 0.25 : 0) - (o.ap.fail === 'injury' ? 0.05 : 0) - (o.ap.supplies ? 0.3 : 0) })).sort((a, b) => b.s - a.s);
  if (!scored.length || scored[0].s < 0.2) { voyChoose(state, v, 'withdraw'); return; }
  voyChoose(state, v, scored[0].o.ap.id, scored[0].o.actor ? scored[0].o.actor.id : null);
}

// Which voyage an idle AI company would take, if any: a known wreck, a far isle, or new water.
export function aiVoyageChoice(state, civ) {
  const w = wreckTargets(state, civ)[0];
  const i = knowsNavigation(civ) ? isleTargets(state, civ).find(x => !(x.visits[civ.id] && state.day - x.visits[civ.id] < 365 * 3)) : null;
  const last = (state.voyages || []).filter(v => v.civ === civ.id).at(-1);
  if (i && (!w || (last && last.kind === 'wreck'))) return { kind: 'isle', target: i.id }; // turn and turn about
  if (w) return { kind: 'wreck', target: w.id };
  return null;
}

// MSC-01: the temple of a far isle keeps the writings of an art (the tide-wrights' arts likeliest)
function islandArt(state, civ, i) {
  const k = drawArt(state, civ, 'tidewrights');
  if (k) gainLore(state, civ, k, `On ${i.name}, ${civ.short}'s company copied the temple's inscriptions`);
}
