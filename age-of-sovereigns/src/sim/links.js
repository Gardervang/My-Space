// INF-01 · Infrastructure and transport networks (GDD v1.6 ch. 7).
//
// Infrastructure belongs to connections, not to provinces. Every land adjacency between two
// provinces has a level 0–5, kept sparsely in state.links under the key "a-b" (a < b); a missing
// entry is level 0, the trails and natural crossings of the wilderness. In the Bronze Age start
// capitals have level-1 links to their neighbouring provinces.
//
// A link shortens marching and travel (100% down to 30% of the terrain's days), carries supply
// (×1 to ×6), lifts the control of the frontier it serves and gates the promotion of settlements.
// Each level is a construction project of Gold, timber, stone and iron; a link across a border
// needs both owners or a treaty between them. Links cost upkeep every month; those above level 1
// that go unpaid for ten years lose a level. In war an army standing at one end can damage a link
// of its enemy; repair is building the level again. Level 5 needs the capability of a path:
// railways (Manufactories), leyroads (Arcane theory) or living roads (Heartwood pact).

import { INFRA, TECHS, TIERS } from './data.js';
import { post, log, has, missingText, moveDays } from './sim.js';
import { hasTreaty, atWar } from './war.js';
import { buildDays } from './institutions.js';

export const linkKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const linkOf = (state, a, b) => (state.links || {})[linkKey(a, b)] || null;
export const linkLevel = (state, a, b) => { const l = linkOf(state, a, b); return l ? l.level : 0; };
export const linkEnds = (key) => key.split('-').map(Number);

// the best link into a province, and how many of its links reach a level
export function bestLink(state, pid) {
  return Math.max(0, ...state.provinces[pid].neighbors.map(n => linkLevel(state, pid, n)));
}
export function linksAtLeast(state, pid, level) {
  return state.provinces[pid].neighbors.filter(n => linkLevel(state, pid, n) >= level).length;
}

// edge features: a river crossing (ford, then bridge) or a mountain pass (pass road)
export function edgeFeature(state, a, b) {
  const p = state.provinces[a], q = state.provinces[b];
  if (p.cross) return p.cross[b] || null; // WGN-01: crossings read from the land itself
  if (p.terrain === 'mountains' || q.terrain === 'mountains') return 'pass';
  if (p.river && q.river) return 'river';
  return null;
}
export function featureLabel(f, level) {
  if (f === 'river') return level >= 2 ? 'stone bridge' : level === 1 ? 'wooden bridge' : 'ford';
  if (f === 'pass') return level >= 1 ? 'pass road' : 'mountain pass';
  if (f === 'strait') return level >= 3 ? 'harbour ferries' : level >= 1 ? 'ferry' : 'strait';
  if (f === 'sea') return level >= 1 ? 'packet route' : 'sea lane';
  return '';
}
export function specializedName(civ) {
  const s = INFRA.specialized.find(x => has(civ, x.tech));
  return s ? s.name : null;
}
export function linkName(state, a, b, level = linkLevel(state, a, b)) {
  const l = linkOf(state, a, b);
  if (level === 5 && l && l.kind) return l.kind;
  return INFRA.names[level];
}

// travel and supply multipliers for one step
export const travelFactor = (state, a, b) => INFRA.travel[linkLevel(state, a, b)];
export const supplyFactor = (state, a, b) => INFRA.supply[linkLevel(state, a, b)];

export function linkCost(state, a, b, level) {
  const base = INFRA.cost[level];
  if (!base) return null;
  const f = edgeFeature(state, a, b), m = f ? INFRA.feature[f] : 1;
  const out = {};
  for (const k in base) out[k] = Math.ceil(base[k] * m);
  return out;
}
export const linkDays = (state, a, b, level) => Math.round(INFRA.days[level] * (edgeFeature(state, a, b) === 'pass' ? 1.25 : 1));

// who may build: both ends yours, or the other end held by a realm you have a treaty with
function mayBuild(state, civ, a, b) {
  const p = state.provinces[a], q = state.provinces[b];
  if (p.owner !== civ.id && q.owner !== civ.id) return 'Neither end is yours';
  const other = p.owner === civ.id ? q : p;
  if (other.owner === null) return `${other.name} is not held by anyone: claim it first`;
  if (other.owner !== civ.id && !['nap', 'alliance', 'access', 'trade'].some(k => hasTreaty(state, k, civ.id, other.owner)))
    return `A link into ${state.civs[other.owner].short} needs a treaty with them`;
  if (p.occupier != null || q.occupier != null) return 'An end of the link is occupied';
  return null;
}

export function whyNotBuildLink(state, civ, a, b) {
  const p = state.provinces[a];
  if (!p || !state.provinces[b] || !p.neighbors.includes(b)) return 'No land border between them';
  const why = mayBuild(state, civ, a, b); if (why) return why;
  const l = linkOf(state, a, b);
  if (l && l.build) return 'Already being built';
  const level = (l ? l.level : 0) + 1;
  if (level > 5) return 'Already the highest level';
  const tech = INFRA.tech[level];
  if (tech && !has(civ, tech)) return `Level ${level} needs ${TECHS[tech].label}`;
  if (level === 5 && !specializedName(civ)) return 'Level 5 needs railways (Manufactories), leyroads (Arcane theory) or living roads (Heartwood pact)';
  return missingText(civ, linkCost(state, a, b, level));
}
export function buildLink(state, civ, a, b) {
  state.links ||= {};
  const key = linkKey(a, b);
  const l = state.links[key] ||= { level: 0, lapse: 0 };
  const level = l.level + 1, cost = linkCost(state, a, b, level), days = buildDays(state, civ, linkDays(state, a, b, level)); // a Master of works
  for (const k in cost) post(civ, k, -cost[k], 'infrastructure');
  l.build = { level, civ: civ.id, daysLeft: days, total: days, kind: level === 5 ? specializedName(civ) : null };
  return l;
}

// UX-01: a road planned on the map, from one province to another. The route follows land you
// may build on (yours, or a treaty partner's), preferring the quicker way; every link on it below
// the target level is raised to it (by default one level above the weakest link on the route).
// Nothing is decided here: each segment is an ordinary buildLink command, checked on its own.
export function roadPlan(state, civ, from, to, level = null) {
  const P = state.provinces;
  if (from === to) return { why: 'Choose a different province' };
  const ok = (pid) => { const p = P[pid]; return p && p.occupier == null && p.owner !== null && (p.owner === civ.id || ['nap', 'alliance', 'access', 'trade'].some(k => hasTreaty(state, k, civ.id, p.owner))); };
  if (!ok(from)) return { why: `${P[from].name} is not land you may build on` };
  if (!ok(to)) return { why: P[to].owner === null ? `${P[to].name} is not held by anyone: claim it first` : `${P[to].name} is not land you may build on (yours, or a treaty partner's)` };
  // Dijkstra over buildable land, by travel days
  const dist = new Map([[from, 0]]), prev = new Map(), open = [from], done = new Set();
  while (open.length) {
    open.sort((a, b) => dist.get(a) - dist.get(b));
    const u = open.shift(); if (done.has(u)) continue; done.add(u);
    if (u === to) break;
    for (const n of P[u].neighbors) {
      if (!ok(n) || done.has(n) || !civ.knowledge[n]) continue;
      const d = dist.get(u) + moveDays(state, n, u);
      if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); prev.set(n, u); open.push(n); }
    }
  }
  if (!dist.has(to)) return { why: 'No route over land you may build on' };
  const path = [to]; while (path[0] !== from) path.unshift(prev.get(path[0]));
  const cur = path.slice(1).map((b, i) => linkLevel(state, path[i], b));
  const L = Math.min(5, level ?? Math.min(...cur) + 1);
  const segs = [];
  let before = 0, after = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], lv = cur[i - 1], d = moveDays(state, b, a);
    before += d;
    const l = linkOf(state, a, b);
    const raise = lv < L && !(l && l.build);
    // each segment is raised one level at a time: only the next level is planned now
    const next = lv + 1;
    after += raise ? Math.max(2, Math.round(d * INFRA.travel[next] / INFRA.travel[lv])) : d;
    if (!raise) { segs.push({ a, b, level: lv, skip: l && l.build ? 'already being built' : 'already at this level' }); continue; }
    const tech = INFRA.tech[next];
    const why = tech && !has(civ, tech) ? `Level ${next} needs ${TECHS[tech].label}` : next === 5 && !specializedName(civ) ? 'Level 5 needs railways, leyroads or living roads' : null;
    segs.push({ a, b, level: lv, to: next, cost: linkCost(state, a, b, next), days: linkDays(state, a, b, next), why });
  }
  const build = segs.filter(x => x.to && !x.why);
  const cost = {};
  for (const x of build) for (const k in x.cost) cost[k] = (cost[k] || 0) + x.cost[k];
  const blocked = segs.find(x => x.why);
  const why = !build.length ? (blocked ? blocked.why : 'Every link on this route is already at that level or being built') : missingText(civ, cost);
  const supplyBefore = Math.min(...cur.map(l => INFRA.supply[l])), supplyAfter = Math.min(...segs.map(x => INFRA.supply[x.to && !x.why ? x.to : x.level]));
  return { path, segs, level: L, cost, days: Math.max(0, ...build.map(x => x.days)), before, after, supplyBefore, supplyAfter, upkeep: build.reduce((t, x) => t + INFRA.upkeep[x.to] - INFRA.upkeep[x.level], 0), why, cmds: build.map(x => ({ type: 'buildLink', from: x.a, to: x.b })) };
}

// war: an army standing at one end damages a link of its enemy (repair is building it again)
export function whyNotDamageLink(state, civ, a, b) {
  const p = state.provinces[a], q = state.provinces[b];
  if (!p || !q || !p.neighbors.includes(b)) return 'No land border between them';
  const l = linkOf(state, a, b);
  if (!l || (l.level === 0 && !l.build)) return 'There is nothing to damage';
  if (!state.armies.some(x => x.civ === civ.id && (x.prov === a || x.prov === b) && x.men + (x.dead || 0) > 0)) return 'Needs one of your armies at an end of the link';
  if (![p.owner, q.owner].some(o => o !== null && atWar(state, civ.id, o))) return 'Only the links of an enemy at war with you';
  return null;
}
export function damageLink(state, civ, a, b) {
  const l = linkOf(state, a, b);
  const p = state.provinces[a], q = state.provinces[b];
  if (l.build) l.build = null;
  else l.level = Math.max(0, l.level - 1);
  if (l.level < 5) l.kind = null;
  const owners = new Set([p.owner, q.owner].filter(o => o !== null && o !== civ.id));
  for (const o of owners) log(state, o, `${civ.short} wrecked the road between ${p.name} and ${q.name}: it is now ${INFRA.names[l.level].toLowerCase()}.`);
  log(state, civ.id, `Your soldiers wrecked the road between ${p.name} and ${q.name}.`);
}

// daily: construction
export function dailyLinks(state) {
  if (!state.links) return;
  for (const key in state.links) {
    const l = state.links[key];
    if (!l.build || --l.build.daysLeft > 0) continue;
    l.level = l.build.level; l.kind = l.build.kind || null; l.lapse = 0;
    const [a, b] = linkEnds(key);
    log(state, l.build.civ, `The link between ${state.provinces[a].name} and ${state.provinces[b].name} is now level ${l.level} (${INFRA.forms[l.level]}).`);
    l.build = null;
  }
}

// monthly: upkeep, shared by the owners of its ends; unpaid links above level 1 decay
export function monthlyLinks(state) {
  if (!state.links) return;
  for (const key in state.links) {
    const l = state.links[key];
    if (l.level === 0) continue;
    const [a, b] = linkEnds(key);
    const owners = [...new Set([state.provinces[a].owner, state.provinces[b].owner].filter(o => o !== null))];
    let paid = owners.length > 0;
    const share = INFRA.upkeep[l.level] / 12 / Math.max(1, owners.length);
    for (const o of owners) {
      const civ = state.civs[o];
      if (civ.stock.gold >= share) post(civ, 'gold', -share, 'infrastructure');
      else paid = false;
    }
    if (paid) { l.lapse = 0; continue; }
    l.lapse = (l.lapse || 0) + 1;
    if (l.level > 1 && l.lapse >= INFRA.decayYears * 12) {
      l.level--; l.lapse = 0; if (l.level < 5) l.kind = null;
      for (const o of owners) log(state, o, `Unmaintained for ten years, the road between ${state.provinces[a].name} and ${state.provinces[b].name} fell to level ${l.level}.`);
    }
  }
}
export function linkUpkeep(state, civ) {
  let sum = 0;
  for (const key in state.links || {}) {
    const l = state.links[key]; if (!l.level) continue;
    const owners = [...new Set(linkEnds(key).map(id => state.provinces[id].owner).filter(o => o !== null))];
    if (owners.includes(civ.id)) sum += INFRA.upkeep[l.level] / owners.length;
  }
  return sum;
}

// settlement promotion: the links a town needs for the tier it would become
export function whyNotLinks(state, p, tier) {
  const need = INFRA.promotion[tier];
  if (!need || linksAtLeast(state, p.id, need.level) >= need.count) return null;
  return need.count === 1 ? `Needs a level-${need.level} link to a neighbour` : `Needs level-${need.level} links to ${need.count} neighbours`;
}

// the start: capitals have level-1 links to their neighbouring provinces
export function initLinks(state) {
  state.links ||= {};
  for (const civ of state.civs) for (const n of state.provinces[civ.capital].neighbors)
    state.links[linkKey(civ.capital, n)] ||= { level: 1, lapse: 0 };
}
// old saves: the capitals' links, and every settlement keeps the links its present tier needs
export function migrateLinks(state) {
  if (state.links) return;
  initLinks(state);
  for (const p of state.provinces) {
    if (!p.settlement || p.settlement.tier < 2) continue;
    const need = INFRA.promotion[p.settlement.tier];
    const nbs = [...p.neighbors].sort((x, y) => (state.provinces[y].owner === p.owner) - (state.provinces[x].owner === p.owner) || linkLevel(state, p.id, y) - linkLevel(state, p.id, x));
    for (const n of nbs.slice(0, need.count)) {
      const l = state.links[linkKey(p.id, n)] ||= { level: 0, lapse: 0 };
      l.level = Math.max(l.level, need.level);
    }
  }
}

// where to build next for a town that wants promotion: its own neighbours, nearest the level
export function promotionLink(state, civ, p) {
  const s = p.settlement; if (!s || !TIERS[s.tier + 1]) return null;
  const need = INFRA.promotion[s.tier + 1]; if (!need) return null;
  if (linksAtLeast(state, p.id, need.level) >= need.count) return null;
  const opts = p.neighbors.filter(n => linkLevel(state, p.id, n) < need.level && !(linkOf(state, p.id, n) || {}).build && !whyNotBuildLink(state, civ, p.id, n))
    .sort((x, y) => linkLevel(state, p.id, y) - linkLevel(state, p.id, x) || !!state.provinces[y].settlement - !!state.provinces[x].settlement);
  return opts.length ? opts[0] : null;
}
