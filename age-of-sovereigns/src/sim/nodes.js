// Review: every town is a node in the realm's networks. Roads, rivers, passes and sea lanes tie the
// nodes together; food, people and armies move along them. This reads one town's place in that web
// from the records the simulation already keeps (the month's food carriage, the movement graph,
// the world's key crossings): what ties it to its neighbours, what it sends and receives, what
// passes through it, and which of the realm's towns would be cut off from the capital without it.
// So a small town on the only road between two regions shows as what it is: worth more than its size.
import { connection, passState, hostileArmies } from './supply.js';
import { settledProvinces } from './sim.js';

const KIND = { land: 'road', river: 'river crossing', pass: 'mountain pass', strait: 'strait', sea: 'sea lane' };
export const linkKindWord = (k) => KIND[k] || k;
const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// the provinces the realm's carts and couriers can reach from `from`, never entering `skip`
function reach(state, civ, from, skip, hostile) {
  const P = state.provinces, ok = (id) => { const s = passState(state, civ, P[id], hostile); return s === 'open' || s === 'wild'; };
  const seen = new Set([from]), open = [from];
  while (open.length) {
    const u = open.pop();
    for (const n of P[u].neighbors) {
      if (seen.has(n) || n === skip || !ok(n)) continue;
      if (connection(state, civ, u, n).cap <= 0) continue; // a blockaded sea lane carries nothing
      seen.add(n); open.push(n);
    }
  }
  return seen;
}

// the realm's towns that reach the capital now but would not without province `pid`
export function cutOffWithout(state, civ, pid) {
  const hostile = hostileArmies(state, civ);
  if (pid === civ.capital) return null; // every road begins at the capital
  const before = reach(state, civ, civ.capital, -1, hostile), after = reach(state, civ, civ.capital, pid, hostile);
  return settledProvinces(state, civ).filter(q => q.id !== pid && before.has(q.id) && !after.has(q.id)).map(q => q.id);
}

export function townNetwork(state, civ, p) {
  const P = state.provinces, hostile = hostileArmies(state, civ);
  const used = new Map(civ._foodEdges || []);
  const links = p.neighbors.map(n => {
    const q = P[n], c = connection(state, civ, p.id, n);
    return { to: n, name: q.name, kind: c.kind, level: c.level, cap: c.cap, carried: used.get(edgeKey(p.id, n)) || 0,
      pass: passState(state, civ, q, hostile), town: !!(q.settlement && q.owner === civ.id), unsafe: !!c.unsafe, why: c.why || null };
  }).sort((a, b) => b.carried - a.carried || b.cap - a.cap || a.to - b.to);
  const food = civ.foodNet?.prov?.[p.id] || null;
  const flows = civ._foodFlows || [];
  const feeds = flows.filter(f => f[0] === p.id && f[1] !== p.id).map(([, to, n]) => ({ to, food: n }));
  const fedBy = flows.filter(f => f[1] === p.id && f[0] !== p.id).map(([from, , n]) => ({ from, food: n }));
  const incident = links.reduce((s, l) => s + l.carried, 0);
  const transit = Math.max(0, Math.round((incident - (food?.in || 0) - (food?.out || 0)) / 2));
  const cut = cutOffWithout(state, civ, p.id);
  const keys = (state.strategy?.crossings || []).slice(0, 12).filter(k => k.a === p.id || k.b === p.id)
    .map(k => ({ other: k.a === p.id ? k.b : k.a, kind: k.kind }));
  const open = links.filter(l => l.pass === 'open' || l.pass === 'wild');
  const towns = links.filter(l => l.town).length;
  // its role, in one word: what the town is to the realm's networks
  const role = p.id === civ.capital ? 'Capital'
    : cut && cut.length ? 'Lifeline'
    : keys.length ? 'Gateway'
    : towns >= 3 || transit >= 2000 ? 'Hub'
    : open.length <= 1 ? 'Dead end' : 'Local town';
  return { links, food, feeds, fedBy, transit, cut, keys, role, towns };
}
export const ROLE_TEXT = {
  Capital: 'Every road of the realm begins here: food without a home granary is kept here, and armies muster here.',
  Lifeline: 'The only way from the capital to other towns of the realm runs through here: lose it and they are cut off.',
  Gateway: 'It holds one of the world\'s key crossings: much of the traffic between regions must pass this way.',
  Hub: 'Several of your towns meet here, or much of the realm\'s food passes through it.',
  'Dead end': 'One way in and out: easy to hold, easy to cut off.',
  'Local town': 'It serves itself and its neighbours; nothing else depends on it alone.',
};
