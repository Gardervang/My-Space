// NOD-01 · Living Node Architecture, first slice: food is held and delivered regionally.
//
// Ownership is not delivery. A realm's food is not one national heap: it lies in the granaries
// of its provinces (civ.granary, { [province id]: quantity }), and civ.stock.food is only their
// sum. Each month, after the harvest:
//
//   1. farms fill the granary of their own province (production is located: sim.js);
//   2. surplus is carried over the movement network to where it is needed, in three rounds:
//      this month's eating, then a reserve of a few months in every town, then food a granary
//      cannot hold moved to granaries that can;
//   3. each town eats from its own granary; a town that cannot be supplied goes hungry alone.
//
// Carriage is limited and can be cut. A connection carries so much a month, set by its road
// (INF-01 link level) and its crossing (a pass or a strait carries less than open country, a sea
// lane needs open water). Food moves only through the realm's own provinces and those of allies,
// never through land an enemy occupies, besieges or stands on; a blockaded coast loses its sea
// lanes; a threat on the road slows carts and takes a share. Distance costs a little food on the
// way (recorded as carriage losses). Nothing is created or lost without a cause in the ledger:
// moving food between granaries changes no total, and a blocked road leaves the stock where it is.
//
// The month's account is kept in civ.foodNet: every town's need, harvest, deliveries and store,
// and for every town going short, why (besieged, cut off, a road that carries too little, the
// realm itself short) and what could be done about it.

import { INFRA, BUILDINGS } from './data.js';
import { post, hasNode, log, whyNotBuild, workers, jobs } from './sim.js';
import { hasTreaty, atWar } from './war.js';
import { linkLevel } from './links.js';
import { blockaded } from './navy.js';

const r2 = (x) => Math.round(x * 100) / 100;

export const SUPPLY = {
  base: 8000,            // food a wilderness connection carries in a month
  kind: { land: 1, river: 0.75, pass: 0.4, strait: 0.5, sea: 0.6 },   // by crossing (ford, pass, ferry, sea lane)
  cost: { land: 1, river: 1.2, pass: 2, strait: 1.6, sea: 2.5 },      // effort of carriage, before roads
  lossPerCost: 0.01,     // share of a load lost on the way, per unit of effort
  maxCost: 12,           // farther than this, carts do not go in a month
  threatCap: 0.5,        // a threat on the way halves what gets through...
  threatCost: 1.5,       // ...and makes the way longer
  reserveMonths: 3,      // every town is kept stocked for this long when there is food to spare
  shortWarn: 2,          // months of food left before a town is reported short
};

// ------------------------------------------------------------------ the granaries
export const granaryTotal = (civ) => Object.values(civ.granary || {}).reduce((s, v) => s + v, 0);

// Food that moved in or out of the ledger outside the monthly reckoning (a trade, a decision, a
// test that set the stock) is placed or taken here: gains at the capital, losses from the capital
// first. Stores in land the realm no longer holds are carried home. Idempotent.
export function syncGranary(state, civ) {
  const g = (civ.granary ||= {});
  for (const k of Object.keys(g)) {
    const p = state.provinces[k];
    if (+k !== civ.capital && (!p || p.owner !== civ.id)) { g[civ.capital] = r2((g[civ.capital] || 0) + g[k]); delete g[k]; }
  }
  const diff = r2(civ.stock.food - granaryTotal(civ));
  if (diff > 0) g[civ.capital] = r2((g[civ.capital] || 0) + diff);
  else if (diff < 0) takeFood(g, -diff, civ.capital);
  // rounding: the books and the granaries agree to the hundredth
  const rest = r2(civ.stock.food - granaryTotal(civ));
  if (rest) g[civ.capital] = r2(Math.max(0, (g[civ.capital] || 0) + rest));
}

// take qty from the granaries: from `first` first, then from the others in proportion (sorted ids)
export function takeFood(g, qty, first) {
  let left = r2(qty);
  const take = (k, q) => { q = r2(Math.min(q, g[k] || 0, left)); if (q <= 0) return; g[k] = r2(g[k] - q); left = r2(left - q); if (g[k] <= 0) delete g[k]; };
  if (first != null && g[first] > 0) take(first, left);
  if (left > 0) {
    const keys = Object.keys(g).map(Number).filter(k => g[k] > 0).sort((a, b) => a - b);
    const tot = keys.reduce((s, k) => s + g[k], 0);
    if (tot > 0) { const want = Math.min(left, tot); for (const k of keys) take(k, Math.floor(want * g[k] / tot * 100) / 100); }
    for (const k of keys) { if (left <= 0) break; take(k, left); }
  }
  return r2(qty - left);
}

// the ledger hook (sim.js post): food posted with a place goes there; without one, to or from the capital
export function granaryPost(civ, amt, at) {
  const g = (civ.granary ||= {});
  if (amt > 0) { const k = at ?? civ.capital; g[k] = r2((g[k] || 0) + amt); }
  else if (amt < 0) takeFood(g, -amt, at ?? civ.capital);
}

// a province changing hands takes its granary with it: lost to one realm, captured by the other
export function transferGranary(state, p, from, to) {
  const q = r2((from.granary || {})[p.id] || 0);
  if (q <= 0) return;
  post(from, 'food', -Math.min(q, from.stock.food), 'stores lost with land', p.id);
  post(to, 'food', q, 'stores captured', p.id);
}

// ------------------------------------------------------------------ the network
// can this realm's carts pass through province p?
// (unclaimed wilderness is open to carts; another realm's land only by alliance or access treaty)
export const hostileArmies = (state, civ) => new Set(state.armies.filter(a => a.men > 0 && a.civ !== civ.id && atWar(state, a.civ, civ.id)).map(a => a.prov));
export function passState(state, civ, p, hostile) {
  if (p.occupier != null && p.occupier !== civ.id) return 'occupied';
  if (p.owner != null && p.owner !== civ.id && !hasTreaty(state, 'alliance', civ.id, p.owner) && !hasTreaty(state, 'access', civ.id, p.owner)) return 'foreign';
  if (p.siege && p.siege.civ !== civ.id && atWar(state, p.siege.civ, civ.id)) return 'besieged';
  if (hostile.has(p.id)) return 'enemy';
  return p.owner == null ? 'wild' : 'open';
}
function edgeKind(state, p, n) {
  const c = p.cross && p.cross[n];
  return c && SUPPLY.kind[c] ? c : 'land';
}
export function connection(state, civ, a, b) {
  const p = state.provinces[a], q = state.provinces[b];
  const kind = edgeKind(state, p, b), lvl = linkLevel(state, a, b);
  if (kind === 'sea' && (blockaded(state, p) || blockaded(state, q))) return { kind, level: lvl, cap: 0, cost: Infinity, why: 'blockade' };
  const unsafe = !!(p.threat || q.threat);
  return {
    kind, level: lvl, unsafe,
    cap: Math.round(SUPPLY.base * INFRA.supply[lvl] * SUPPLY.kind[kind] * (unsafe ? SUPPLY.threatCap : 1)),
    cost: SUPPLY.cost[kind] * INFRA.travel[lvl] * (unsafe ? SUPPLY.threatCost : 1),
  };
}

// ------------------------------------------------------------------ the month
// needs: { [pid]: food this town eats this month }. Returns { got: { [pid] }, fulfil } after
// carriage and eating; spoilage follows. civ.foodNet records the month.
export function feedRealm(state, civ, needs, harvest, realmNeed) {
  syncGranary(state, civ);
  const g = civ.granary;
  const P = state.provinces;
  // the nodes: the realm's land holding food or people; which of them carts can reach
  const nodes = new Set([...Object.keys(g).map(Number).filter(k => P[k] && P[k].owner === civ.id), ...Object.keys(needs).map(Number).filter(k => P[k])]);
  const hostile = new Set(state.armies.filter(a => a.men > 0 && a.civ !== civ.id && atWar(state, a.civ, civ.id)).map(a => a.prov));
  const passMemo = {};
  const pass = new Proxy(passMemo, { get: (o, k) => (k in o ? o[k] : (o[k] = passState(state, civ, P[k], hostile))) });
  const conn = new Map(); // "a-b" → connection with residual capacity
  const edge = (a, b) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    let c = conn.get(key);
    if (!c) { c = connection(state, civ, a, b); c.left = c.cap; c.used = 0; conn.set(key, c); }
    return c;
  };
  const usable = (id) => pass[id] === 'open' || pass[id] === 'wild';
  // storage: months of the town's own eating, a granary holds a month of the realm's
  const base = hasNode(civ, 'prosperity', 'granaries') ? 12 : 8;
  const granaryAt = [...nodes].filter(k => P[k].settlement && P[k].settlement.buildings.some(b => b.type === 'granary')).sort((a, b) => a - b).slice(0, 4);
  const cap = {};
  for (const k of nodes) cap[k] = Math.round((needs[k] || 0) * base + (granaryAt.includes(k) ? realmNeed : 0));
  const inflow = {}, outflow = {};
  const flows = [];
  let lost = 0;

  // nearest reachable granary able to give, from `to`, over connections with room
  const route = (to, give) => {
    if (!usable(to)) return null;
    const dist = new Map([[to, 0]]), prev = new Map(), done = new Set();
    const open = [to];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi]) || (dist.get(open[i]) === dist.get(open[bi]) && open[i] < open[bi])) bi = i;
      const u = open.splice(bi, 1)[0];
      if (done.has(u)) continue;
      done.add(u);
      if (u !== to && nodes.has(u) && give(u) >= 1) { // crumbs (under one) would round to nothing and stop the carts
        const path = [u];
        while (path[path.length - 1] !== to) path.push(prev.get(path[path.length - 1]));
        return { from: u, path, cost: dist.get(u) };
      }
      for (const n of P[u].neighbors) {
        if (done.has(n) || !usable(n)) continue;
        const c = edge(u, n);
        if (c.left <= 0) continue;
        const d = dist.get(u) + c.cost;
        if (d > SUPPLY.maxCost) continue;
        if (!dist.has(n) || d < dist.get(n)) { dist.set(n, d); prev.set(n, u); open.push(n); }
      }
    }
    return null;
  };
  const ship = (want, give) => {
    if (![...nodes].some(k => give(k) >= 1)) return; // nobody has any to give
    const order = [...nodes].filter(k => want(k) > 0).sort((a, b) => want(b) - want(a) || a - b);
    for (const to of order) {
      for (let guard = 0; guard < 12 && want(to) > 0.5; guard++) {
        const r = route(to, give);
        if (!r) break;
        let bottle = Infinity;
        for (let i = 0; i + 1 < r.path.length; i++) bottle = Math.min(bottle, edge(r.path[i], r.path[i + 1]).left);
        const loss = Math.min(0.5, r.cost * SUPPLY.lossPerCost);
        const q = Math.floor(Math.min(want(to) / (1 - loss), give(r.from), bottle));
        if (q < 1) break;
        for (let i = 0; i + 1 < r.path.length; i++) { const c = edge(r.path[i], r.path[i + 1]); c.left -= q; c.used += q; }
        const arrive = r2(q * (1 - loss));
        g[r.from] = r2(g[r.from] - q);
        if (g[r.from] <= 0) delete g[r.from];
        g[to] = r2((g[to] || 0) + q);
        const gone = r2(q - arrive);
        if (gone > 0) { post(civ, 'food', -gone, 'carriage losses', to); lost += gone; }
        inflow[to] = r2((inflow[to] || 0) + arrive);
        outflow[r.from] = r2((outflow[r.from] || 0) + q);
        flows.push([r.from, to, Math.round(arrive)]);
      }
    }
  };
  const have = (k) => (usable(k) ? g[k] || 0 : 0);
  const need = (k) => needs[k] || 0;
  // 1. this month's eating; a giver keeps its own month
  ship((k) => need(k) - (g[k] || 0), (k) => have(k) - need(k));
  // 2. a reserve in every town, from those with more than theirs
  const res = (k) => Math.min(cap[k], need(k) * SUPPLY.reserveMonths);
  ship((k) => res(k) - (g[k] || 0), (k) => have(k) - Math.max(need(k), res(k)));
  // 3. what a granary cannot hold, to granaries with room
  if ([...nodes].some(j => have(j) > cap[j])) ship((k) => cap[k] - (g[k] || 0), (k) => have(k) - cap[k]);

  // eating, town by town, from its own granary
  const got = {};
  let needT = 0, gotT = 0;
  for (const k of Object.keys(needs).map(Number).sort((a, b) => a - b)) {
    const q = r2(Math.min(needs[k], g[k] || 0));
    if (q > 0) post(civ, 'food', -q, 'consumption', k);
    got[k] = q; needT += needs[k]; gotT += q;
  }

  // the month's account, and the towns going short with their causes
  const prev = civ.foodNet || {};
  const prov = {};
  for (const k of [...nodes].sort((a, b) => a - b)) prov[k] = { need: Math.round(need(k)), got: Math.round(got[k] ?? 0), harvest: Math.round(harvest[k] || 0), in: Math.round(inflow[k] || 0), out: Math.round(outflow[k] || 0), store: Math.round(g[k] || 0), cap: cap[k] };
  const short = [];
  const realmLeft = granaryTotal(civ), realmMonths = realmLeft / Math.max(1, needT);
  for (const k of Object.keys(needs).map(Number).sort((a, b) => a - b)) {
    if (needs[k] < 1 || !prov[k]) continue;
    const a = prov[k], months = a.store / needs[k];
    const falling = a.harvest + a.in < needs[k] * 0.98;
    if (a.got >= needs[k] - 0.5 && !(months < SUPPLY.shortWarn && falling)) continue;
    short.push(explain(state, civ, P[k], a, months, needs[k], { pass, conn, edge, usable, nodes, g, realmMonths }));
  }
  const top = (civ._foodFlows = flows.filter(f => f[2] > 0));
  civ._foodEdges = [...conn.entries()].filter(([, c]) => c.used > 0).map(([k, c]) => [k, Math.round(c.used)]); // what each road carried (the town's connections view)
  civ.foodNet = { day: state.day, prov, short, lost: Math.round(lost), moved: Math.round(top.reduce((s, f) => s + f[2], 0)), months: r2(realmMonths) };
  // tell the court when a town begins to go hungry (once, not every month)
  const was = new Set((prev.short || []).map(s => s.prov));
  for (const s of short) if (!was.has(s.prov) && s.got < s.need) log(state, civ.id, `Food: ${P[s.prov].name} is going hungry (${Math.round(100 * s.got / s.need)}% of its needs met). ${s.causes[0]?.text || ''}`);
  return { got, fulfil: needT ? gotT / needT : 1 };
}

// why a town is short, and what could be done (conditional, not promises)
// the realm's largest store and the cheapest way from it to `to`, ignoring what roads have left
function farthestStore(state, ctx, to) {
  const P = state.provinces;
  let src = null;
  for (const k of ctx.nodes) if (k !== to && (ctx.g[k] || 0) > 0 && (src == null || ctx.g[k] > ctx.g[src] || (ctx.g[k] === ctx.g[src] && k < src))) src = k;
  if (src == null) return null;
  const dist = new Map([[to, 0]]), prev = new Map(), done = new Set(), open = [to];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi]) || (dist.get(open[i]) === dist.get(open[bi]) && open[i] < open[bi])) bi = i;
    const u = open.splice(bi, 1)[0];
    if (done.has(u)) continue;
    done.add(u);
    if (u === src) break;
    for (const n of P[u].neighbors) {
      if (done.has(n) || !ctx.usable(n)) continue;
      const c = ctx.edge(u, n);
      if (c.cost === Infinity) continue;
      const d = dist.get(u) + c.cost;
      if (!dist.has(n) || d < dist.get(n)) { dist.set(n, d); prev.set(n, u); open.push(n); }
    }
  }
  if (!dist.has(src) || !done.has(src)) return null;
  let slow = null;
  for (let v = src; v !== to; v = prev.get(v)) { const u = prev.get(v), c = ctx.edge(u, v); if (!slow || c.cost > slow.c.cost) slow = { a: u, b: v, c }; }
  return { from: src, cost: dist.get(src), slow };
}
function explain(state, civ, p, a, months, needK, ctx) {
  const P = state.provinces, causes = [], actions = [];
  const name = (id) => P[id].name, civName = (id) => state.civs[id]?.short || 'the enemy';
  const own = ctx.pass[p.id];
  if (own === 'besieged') { causes.push({ kind: 'siege', text: `Besieged by ${civName(p.siege.civ)}: nothing can be brought in.` }); actions.push({ kind: 'relieve', prov: p.id, text: `Relieve the siege of ${p.name}.` }); }
  else if (own === 'occupied') { causes.push({ kind: 'occupied', text: `Occupied by ${civName(p.occupier)}: its people live on what is left in their stores.` }); actions.push({ kind: 'retake', prov: p.id, text: `Retake ${p.name}, or make peace.` }); }
  else if (own === 'enemy') { causes.push({ kind: 'enemy', text: 'An enemy army stands in the province: carts cannot reach it.' }); actions.push({ kind: 'drive', prov: p.id, text: `Drive the enemy out of ${p.name}.` }); }
  else {
    // reachable at all, ignoring how much the roads carry?
    const seen = new Set([p.id]), q = [p.id], blockers = new Map(), dist = new Map([[p.id, 0]]);
    let reach = false;
    while (q.length) {
      const u = q.shift();
      if (u !== p.id && ctx.nodes.has(u) && (ctx.g[u] || 0) > 0) reach = true;
      for (const n of P[u].neighbors) {
        if (seen.has(n)) continue;
        const c = ctx.edge(u, n);
        if (!ctx.usable(n) || c.cost === Infinity) {
          if (['occupied', 'enemy', 'besieged'].includes(ctx.pass[n]) || c.why) blockers.set(n, c.why === 'blockade' ? 'blockade' : ctx.pass[n]);
          continue;
        }
        seen.add(n); q.push(n); dist.set(n, dist.get(u) + 1);
      }
    }
    if (!reach && ctx.nodes.size > 1) {
      const list = [...blockers].slice(0, 3);
      causes.push({ kind: 'cut', text: list.length ? `Cut off from the realm's granaries: ${list.map(([n, w]) => `${name(n)} (${w === 'blockade' ? 'blockaded' : w})`).join(', ')}.` : 'Cut off from the realm\'s granaries.' });
      for (const [n, w] of list) actions.push({ kind: w === 'blockade' ? 'blockade' : 'retake', prov: n, text: w === 'blockade' ? `Break the blockade off ${name(n)}.` : `Clear the way through ${name(n)}.` });
    } else if (a.got < needK - 0.5 || a.in < needK - a.harvest) {
      // reachable: the road that carried the most and is full is the bottleneck
      let worst = null;
      for (const n of P[p.id].neighbors) {
        const c = ctx.conn.get(p.id < n ? `${p.id}-${n}` : `${n}-${p.id}`);
        if (c && c.cap > 0 && c.left <= 0.5 && (!worst || c.cap < worst.c.cap)) worst = { n, c, a: p.id };
      }
      // none of its own roads is full: the nearest full one on the way in (the narrowest of those)
      if (!worst) {
        let bd = Infinity;
        for (const [key, c] of ctx.conn) {
          if (!(c.cap > 0 && c.left <= 0.5 && c.used > 0)) continue;
          const [x, y] = key.split('-').map(Number);
          if (!dist.has(x) || !dist.has(y)) continue;
          const d = Math.max(dist.get(x), dist.get(y));
          if (d < bd || (d === bd && c.cap < worst.c.cap)) { bd = d; const near = dist.get(x) <= dist.get(y) ? x : y; worst = { n: near === x ? y : x, c, a: near }; }
        }
      }
      if (worst && ctx.realmMonths >= 1) {
        const c = worst.c, kind = c.kind === 'land' ? 'road' : c.kind === 'river' ? 'river crossing' : c.kind === 'pass' ? 'pass' : c.kind === 'strait' ? 'strait' : 'sea lane';
        causes.push({ kind: 'capacity', text: `The ${kind} from ${name(worst.n)}${worst.a !== p.id ? ` to ${name(worst.a)}` : ''} carries only ${c.cap.toLocaleString('en')} food a month${c.unsafe ? ', halved by a threat on the way' : ''}.` });
        if (c.level < 5) actions.push({ kind: 'road', a: worst.a, b: worst.n, text: `Raise the link ${name(worst.a)}–${name(worst.n)} to level ${c.level + 1} (carries ${Math.round(SUPPLY.base * INFRA.supply[c.level + 1] * SUPPLY.kind[c.kind] * (c.unsafe ? SUPPLY.threatCap : 1)).toLocaleString('en')}).` });
        if (c.unsafe) { const t = [p.id, worst.n].find(id => P[id].threat); if (t != null) actions.push({ kind: 'clear', prov: t, text: `Clear the threat in ${name(t)}.` }); }
      }
      if (!worst && ctx.realmMonths >= 1) {
        // no road is full: the food lies farther than carts go in a month (slow passes, straits, sea)
        const far = farthestStore(state, ctx, p.id);
        if (far && far.cost > SUPPLY.maxCost) {
          causes.push({ kind: 'distance', text: `The realm's food lies too far away: ${name(far.from)} is ${far.cost.toFixed(1)} days' carting by the best way, and carts go no farther than ${SUPPLY.maxCost} in a month.` });
          const slow = far.slow;
          if (slow && slow.c.level < 5) actions.push({ kind: 'road', a: slow.a, b: slow.b, text: `Raise the link ${name(slow.a)}–${name(slow.b)} to level ${slow.c.level + 1}: it is the slowest stretch of the way (${slow.c.cost.toFixed(1)} → ${(SUPPLY.cost[slow.c.kind] * INFRA.travel[slow.c.level + 1] * (slow.c.unsafe ? SUPPLY.threatCost : 1)).toFixed(1)}).` });
        }
      }
      if (ctx.realmMonths < 1) causes.push({ kind: 'realm', text: 'The realm itself has too little food: its granaries hold less than a month.' });
    }
  }
  if (!causes.length) causes.push({ kind: 'local', text: `Its own harvest (${a.harvest.toLocaleString('en')}) and deliveries (${a.in.toLocaleString('en')}) fall short of its ${Math.round(needK).toLocaleString('en')} a month.` });
  // only what the town could do: a farm it may build and could staff at least a third of
  if (p.settlement && p.occupier == null && !whyNotBuild(state, civ, p, 'farm') && workers(p) - jobs(p) >= BUILDINGS.farm.jobs / 3) actions.push({ kind: 'farm', prov: p.id, text: `Build a farm in ${p.name} (feeds about ${BUILDINGS.farm.methods.traditional.out.food.toLocaleString('en')} a month).` });
  if (['siege', 'cut', 'occupied'].includes(causes[0].kind) && p.settlement && !p.settlement.buildings.some(b => b.type === 'granary')) actions.push({ kind: 'granary', prov: p.id, text: `A granary in ${p.name} would let it hold more against the next siege.` });
  if (ctx.realmMonths < 2) actions.push({ kind: 'import', text: 'Buy food at market or by treaty.' });
  return { prov: p.id, need: Math.round(needK), got: a.got, store: a.store, in: a.in, harvest: a.harvest, months: r2(months), causes, actions: actions.slice(0, 4) };
}

// what the AI and the interface read: is this town short, and why
export const shortage = (civ, pid) => (civ.foodNet?.short || []).find(s => s.prov === pid) || null;
