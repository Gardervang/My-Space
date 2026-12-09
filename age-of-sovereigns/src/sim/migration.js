// NOD-01, third slice: migration and displacement. People move between the towns of a realm
// as real journeys: they leave their town once, travel over the same roads, passes and sea lanes
// as the food carts (for days, fed from the capital), and arrive once. Nobody is created or
// lost on the way: a town's people plus everyone on the road always add up.
//
// Voluntary migration compares each town with the others the realm knows: work, housing room,
// food, water, safety and contentment, less the journey. Only a bounded share moves in a month,
// and a town receives no more than its room and work can take. Forced displacement is flight:
// from a siege, an occupation, an enemy host, thirst or hunger, to the nearest safe town.
// Refugees remain people: they arrive, crowd their hosts and are counted like anyone else.
import { ECON } from './data.js';
import { log, housingCap, workers, jobs, post } from './sim.js';
import { connection, passState, hostileArmies } from './supply.js';
import { atWar } from './war.js';
import { immigrantKnowledge } from './diffusion.js';
import { carried, arrive } from './faith.js';

export const MIGRATION = {
  idleShare: 0.1,       // share of a town's idle workers (with their families) that go looking for work each month
  pushShare: 0.01,      // and per point of hardship, this share of the town wants to leave
  maxShare: 0.05,       // voluntary: never more than this share of a town in a month
  intake: 0.05,         // a town takes in no more than its job vacancies, or this share of itself, in a month
  gainMin: 0.15,        // a destination must be this much better than home, after the journey
  costWeight: 0.02,     // per unit of carting effort, the journey counts against moving
  maxCost: 18,          // farther than this, people do not set out
  daysPerCost: 6, minDays: 5,
  flee: { besieged: 0.04, occupied: 0.03, enemy: 0.04, thirst: 0.04, hunger: 0.04 }, // share fleeing per month
  directedGold: 1,      // gold per 100 movers when the court directs settlement
};
export const MOBILITY = {
  free: { label: 'Free movement', desc: 'People move where life is better: work, room, food, water and safety.' },
  directed: { label: 'Directed settlement', desc: 'The court pays carts and land grants (1 gold per 100 movers): twice as many idle hands go where work waits (up to 10% of a town in a month instead of 5%), and smaller gains are worth the journey.' },
  bound: { label: 'Bound to the land', desc: 'Nobody may leave their town but refugees. Towns that people would leave grow resentful (−3 happiness).' },
};

// Between realms: people may leave for a foreign town they know of, if its realm lets them in.
export const ADMISSION = {
  capacity: { label: 'Admit within capacity', desc: 'Newcomers and refugees are let in as far as towns have room and work for them; the rest seek other safe places.' },
  open: { label: 'Welcome newcomers', desc: 'Newcomers are welcome: towns take in twice as many in a month, and refugees are sheltered even where it is crowded.' },
  closed: { label: 'Admit no one', desc: 'Nobody is let in to settle. Refugees turned away remain displaced, and their realm remembers it.' },
};
export const FOREIGN = {
  gainMin: 0.35,        // a foreign town must be this much better than home, after the journey
  otherPeople: 0.15,    // and better still to settle among another people
  maxShare: 0.02,       // no more than this share of a town emigrates in a month
  integrate: 0.05,      // newcomers of another people become the town's own at this share a month
  friction: 0.1,        // while newcomers are more than this share of a town, it is unsettled
  frictionHappiness: 2,
  memoryDays: 1080,     // sheltering or turning away refugees is remembered for three years
  opinion: { sheltered: 10, refused: -15 },
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// What people in the realm know of a town (their own realm: all of it).
export function conditions(state, civ, p, hostile) {
  const w = workers(p), j = jobs(p), n = p.pop.civilians;
  const idle = w ? Math.max(0, w - j) / w : 0;
  const vac = Math.max(0, j - w) / Math.max(1, w);
  const K = housingCap(p);
  const room = K ? (K - n) / K : -1;
  const a = civ.foodNet?.prov?.[p.id];
  const food = a && a.need ? Math.min(1, a.got / a.need) : 1;
  const water = p.water && p.water.fH != null ? p.water.fH : 1;
  const ps = passState(state, civ, p, hostile);
  const threat = !!(p.threat || p.neighbors.some(x => state.provinces[x].threat));
  const danger = ps === 'besieged' || ps === 'occupied' || ps === 'enemy' ? 1 : threat ? 0.3 : 0;
  const happy = ((p.happiness ?? 50) - 50) / 50;
  const score = Math.min(0.6, vac) - idle + 0.4 * clamp(room, -0.5, 0.5) - 1.5 * (1 - food) - 1.5 * (1 - water) - danger + 0.3 * happy;
  const why = [];
  if (idle > 0.1) why.push('no work');
  if (room < 0) why.push('overcrowded');
  if (food < 0.999) why.push('hunger');
  if (water < 0.999) why.push('thirst');
  if (danger >= 1) why.push(ps === 'besieged' ? 'siege' : ps === 'occupied' ? 'occupation' : 'enemy army');
  else if (threat) why.push('a threat nearby');
  if (happy < -0.3) why.push('discontent');
  const draw = [];
  if (vac > 0.05) draw.push('work');
  if (room > 0.15) draw.push('room');
  if (happy > 0.2) draw.push('content');
  return { score: Math.round(score * 1000) / 1000, idle, vac, room, food, water, danger, pass: ps, why, draw };
}

// cheapest ways from a town over land the realm's people may cross
function routes(state, civ, from, hostile, memo, abroad = null) {
  const P = state.provinces;
  const ok = (id) => { const s = memo[id] ?? (memo[id] = passState(state, civ, P[id], hostile)); return s === 'open' || s === 'wild'; };
  const dist = new Map([[from, 0]]), done = new Set(), open = [from];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi]) || (dist.get(open[i]) === dist.get(open[bi]) && open[i] < open[bi])) bi = i;
    const u = open.splice(bi, 1)[0];
    if (done.has(u)) continue;
    done.add(u);
    for (const n of P[u].neighbors) {
      if (done.has(n)) continue;
      if (!ok(n)) {
        // a foreign town over the border: people may cross into it, though not through it
        if (abroad && P[n].settlement && P[n].owner != null && P[n].owner !== civ.id) {
          const c = connection(state, civ, u, n);
          const d = dist.get(u) + c.cost;
          if (c.cost !== Infinity && d <= MIGRATION.maxCost && (!abroad.has(n) || d < abroad.get(n))) abroad.set(n, d);
        }
        continue;
      }
      const c = connection(state, civ, u, n);
      if (c.cost === Infinity) continue;
      const d = dist.get(u) + c.cost;
      if (d > MIGRATION.maxCost) continue;
      if (!dist.has(n) || d < dist.get(n)) { dist.set(n, d); open.push(n); }
    }
  }
  return dist;
}
// foreign towns within a journey of a town (id -> cost), for the panel and the tests
export function foreignReach(state, civ, from) {
  const ab = new Map(), d = routes(state, civ, from, hostileArmies(state, civ), {}, ab);
  for (const [id, c] of d) { const q = state.provinces[id]; if (q.owner != null && q.owner !== civ.id && q.settlement) ab.set(id, Math.min(ab.get(id) ?? Infinity, c)); }
  return ab;
}
// can people of `civ` settle in the foreign town q (known, at peace, admitted, safe there)?
function foreignOk(state, civ, q, kind) {
  const d = state.civs[q.owner];
  if (!d || d.fallen || !q.settlement || !q.pop || q.occupier != null) return false;
  if ((civ.knowledge?.[q.id] || 0) < 1 || atWar(state, civ.id, d.id)) return false;
  const adm = d.admission || 'capacity';
  if (adm === 'closed') return false;
  return passState(state, d, q, hostileArmies(state, d)) === 'open' || (kind === 'refugee' && adm === 'open' && !q.siege);
}
const safeTown = (state, civ, q, hostile, memo) => q.owner === civ.id && q.settlement && q.pop &&
  (memo[q.id] ?? (memo[q.id] = passState(state, civ, q, hostile))) === 'open';

export const onTheRoad = (state, civId) => (state.journeys || []).reduce((s, j) => s + (j.civ === civId ? j.people : 0), 0);

function depart(state, civ, p, to, people, cost, kind, M, dest = null) {
  // identity travels with them: the share of the leavers counted in the Long Night's baseline
  const base = p.pop.base ? Math.min(p.pop.base, Math.round(people * Math.min(1, p.pop.base / Math.max(1, p.pop.civilians)))) : 0;
  if (base) p.pop.base -= base;
  p.pop.civilians -= people;
  const days = Math.max(MIGRATION.minDays, Math.round(cost * MIGRATION.daysPerCost));
  state.journeys.push({ id: state.nextId++, civ: civ.id, from: p.id, to, people, kind, ancestry: p.pop.ancestry, ...carried(p), ...(base ? { base } : {}), ...(dest != null ? { dest } : {}), depart: state.day, arrive: state.day + days });
  if (dest != null) { if (kind === 'refugee') M.fledAbroad = (M.fledAbroad || 0) + people; else M.emigrated = (M.emigrated || 0) + people; }
  const a = (M.byProv[p.id] ||= { out: 0, in: 0, fled: 0, sheltered: 0 });
  if (kind === 'refugee') { a.fled += people; M.fled += people; } else { a.out += people; M.moved += people; }
  if (dest != null) { a.abroad = (a.abroad || 0) + people; return; }
  const b = (M.byProv[to] ||= { out: 0, in: 0, fled: 0, sheltered: 0 });
  b.coming = (b.coming || 0) + people;
}

// A journey into another realm: let in on arrival (people change realm), or turned back home.
function arriveAbroad(state, civ, j, q, M, hostile, memo) {
  const d = state.civs[j.dest];
  if (!(q.owner === j.dest && foreignOk(state, civ, q, j.kind))) {
    // the way is shut: back to the nearest safe town of their own
    const dist = routes(state, civ, j.from, hostile, memo);
    let best = null;
    for (const [id, c] of dist) if (safeTown(state, civ, state.provinces[id], hostile, memo) && (!best || c < best[1] || (c === best[1] && id < best[0]))) best = [id, c];
    if (best) {
      delete j.dest; j.to = best[0]; j.arrive = state.day + Math.max(MIGRATION.minDays, Math.round(best[1] * MIGRATION.daysPerCost)); j.turnedBack = true;
      if (j.kind === 'refugee' && d) remember(state, civ, d, 'refused', j.people);
      return true;
    }
    // nowhere at all: they stay where they stand (the town they set out for), whoever holds it
    if (q.settlement && q.pop) { settleAbroad(state, civ, state.civs[q.owner] || d, j, q, M); return false; }
    return true;
  }
  if (j.arrive > state.day) return true;
  settleAbroad(state, civ, d, j, q, M);
  return false;
}
function settleAbroad(state, from, to, j, q, M) {
  arrive(q, j);
  q.pop.civilians += j.people;
  if (j.base) q.pop.base = (q.pop.base || 0) + j.base;
  from.stats.popOut = (from.stats.popOut || 0) + j.people;
  if (to) {
    to.stats.popIn = (to.stats.popIn || 0) + j.people;
    const im = (to.immigration && to.immigration.day === state.day) ? to.immigration : (to.immigration = { day: state.day, n: 0, refugees: 0, from: {} });
    if (j.kind === 'refugee') im.refugees += j.people; else im.n += j.people;
    im.from[from.id] = (im.from[from.id] || 0) + j.people;
    if (j.kind === 'refugee') remember(state, from, to, 'sheltered', j.people);
    immigrantKnowledge(state, to, from, j.people); // they bring what they know (DIF-01: still to be studied)
  }
  if (j.ancestry && j.ancestry !== q.pop.ancestry) (q.pop.newcomers ||= {})[j.ancestry] = (q.pop.newcomers[j.ancestry] || 0) + j.people;
  M.left = (M.left || 0) + j.people;
}
// a realm remembers who sheltered its refugees, and who turned them away
function remember(state, from, to, kind, n) {
  if (!to || to.id === from.id) return;
  const m = (from.refugeeMemory ||= {});
  const was = m[to.id];
  m[to.id] = { kind, until: state.day + FOREIGN.memoryDays, n: (was && was.kind === kind ? was.n : 0) + n };
  if (!was || was.kind !== kind) log(state, from.id, kind === 'sheltered' ? `${to.short} shelters ${n.toLocaleString('en')} of our refugees.` : `${to.short} turns our refugees away at the border.`);
}
export function refugeeOpinion(state, civ, other) {
  const m = civ.refugeeMemory?.[other.id];
  if (!m || m.until <= state.day) return null;
  return m.kind === 'sheltered' ? ['Sheltered our refugees', FOREIGN.opinion.sheltered] : ['Turned our refugees away', FOREIGN.opinion.refused];
}

// Arrivals, and journeys whose destination is no longer safe turn to the nearest town that is.
function arrivals(state, civ, M, hostile, memo) {
  const P = state.provinces, keep = [];
  for (const j of state.journeys) {
    if (j.civ !== civ.id) { keep.push(j); continue; }
    const q = P[j.to];
    if (j.dest != null) { if (arriveAbroad(state, civ, j, q, M, hostile, memo)) keep.push(j); continue; }
    if (!safeTown(state, civ, q, hostile, memo)) {
      // reroute from where they were headed: the nearest safe town of their realm
      const d = routes(state, civ, j.to, hostile, memo);
      let best = null;
      for (const [id, c] of d) if (id !== j.to && safeTown(state, civ, P[id], hostile, memo) && (!best || c < best[1] || (c === best[1] && id < best[0]))) best = [id, c];
      if (best) { j.to = best[0]; j.arrive = Math.max(j.arrive, state.day + Math.max(MIGRATION.minDays, Math.round(best[1] * MIGRATION.daysPerCost))); j.rerouted = true; keep.push(j); continue; }
      // nowhere safe of their own: they stay with the town they reached, whoever holds it now
      const home = q.settlement && q.pop ? q : P.find(x => x.settlement && x.pop && x.owner != null);
      if (home) { arrive(home, j); home.pop.civilians += j.people; if (j.base) home.pop.base = (home.pop.base || 0) + j.base; (M.byProv[home.id] ||= { out: 0, in: 0, fled: 0, sheltered: 0 }).sheltered += j.people; continue; }
      keep.push(j); continue;
    }
    if (j.arrive > state.day) { keep.push(j); continue; }
    arrive(q, j); // ASP-8: they bring their faith and customs
    q.pop.civilians += j.people;
    if (j.base) q.pop.base = (q.pop.base || 0) + j.base;
    const b = (M.byProv[q.id] ||= { out: 0, in: 0, fled: 0, sheltered: 0 });
    if (j.kind === 'refugee') b.sheltered += j.people; else b.in += j.people;
    M.arrived += j.people;
  }
  state.journeys = keep;
}

// Once a month for each realm, after births and deaths and before happiness.
export function monthlyMigration(state, civ, provs) {
  state.journeys ||= [];
  const prev = civ.migration || { byProv: {} };
  const M = { day: state.day, moved: 0, fled: 0, arrived: 0, byProv: {}, paid: 0 };
  const hostile = hostileArmies(state, civ), memo = {};
  arrivals(state, civ, M, hostile, memo);
  const towns = provs.filter(p => p.pop && p.settlement).sort((a, b) => a.id - b.id);
  if (!towns.length) { civ.migration = M; return M; }
  // newcomers of another people settle in, a share a month; while many, the town is unsettled
  for (const p of towns) {
    const nc = p.pop.newcomers;
    if (!nc) continue;
    let left = 0;
    for (const a of Object.keys(nc).sort()) {
      nc[a] = Math.min(nc[a], p.pop.civilians) - Math.ceil(Math.min(nc[a], p.pop.civilians) * FOREIGN.integrate);
      if (nc[a] <= 0) delete nc[a]; else left += nc[a];
    }
    if (!left) delete p.pop.newcomers;
    else if (left > p.pop.civilians * FOREIGN.friction) (M.byProv[p.id] ||= { out: 0, in: 0, fled: 0, sheltered: 0 }).friction = Math.round(100 * left / p.pop.civilians);
  }
  const Cf = new Map(); // what people here know of foreign towns, as their own realm sees them
  const foreignC = (q) => { if (!Cf.has(q.id)) { const d = state.civs[q.owner]; Cf.set(q.id, conditions(state, d, q, hostileArmies(state, d))); } return Cf.get(q.id); };
  const foreignIn = {};
  for (const j of state.journeys) if (j.dest != null) foreignIn[j.to] = (foreignIn[j.to] || 0) + j.people;
  const foreignRoom = (q, kind) => {
    const adm = state.civs[q.owner].admission || 'capacity';
    if (kind === 'refugee' && adm === 'open') return Infinity;
    const room = Math.max(0, housingCap(q) - q.pop.civilians - (foreignIn[q.id] || 0));
    const vacCiv = Math.max(0, jobs(q) - workers(q)) / ECON.workerShare;
    const intake = Math.floor(Math.max(vacCiv, q.pop.civilians * MIGRATION.intake) * (adm === 'open' ? 2 : 1));
    return kind === 'refugee' ? room : Math.min(room, Math.max(0, intake - (foreignIn[q.id] || 0)));
  };
  const C = new Map(towns.map(p => [p.id, conditions(state, civ, p, hostile)]));
  const incoming = {};
  for (const j of state.journeys) if (j.civ === civ.id ? j.dest == null : j.dest === civ.id) incoming[j.to] = (incoming[j.to] || 0) + j.people;
  const roomOf = (p) => Math.max(0, housingCap(p) - p.pop.civilians - (incoming[p.id] || 0));
  const intakeOf = (p) => {
    const vacCiv = Math.max(0, jobs(p) - workers(p)) / ECON.workerShare;
    return Math.max(0, Math.floor(Math.max(vacCiv, p.pop.civilians * MIGRATION.intake)) - (M.byProv[p.id]?.coming || 0));
  };
  const mob = civ.mobility || 'free';
  for (const p of towns) {
    const c = C.get(p.id), n = p.pop.civilians;
    const rec = (M.byProv[p.id] ||= { out: 0, in: 0, fled: 0, sheltered: 0 });
    rec.why = c.why; rec.draw = c.draw; rec.score = c.score;
    if (n < 1) continue;
    // forced: flight from danger, thirst and hunger, to the nearest safe town (even a crowded one)
    let flee = 0, cause = null;
    if (c.pass === 'besieged') { flee = MIGRATION.flee.besieged; cause = 'the siege'; }
    else if (c.pass === 'occupied') { flee = MIGRATION.flee.occupied; cause = 'the occupation'; }
    else if (c.pass === 'enemy') { flee = MIGRATION.flee.enemy; cause = 'an enemy army'; }
    else if (c.water < 0.6) { flee = MIGRATION.flee.thirst * (1 - c.water) / 0.4; cause = 'thirst'; }
    else if (c.food < 0.6) { flee = MIGRATION.flee.hunger * (1 - c.food) / 0.4; cause = 'hunger'; }
    if (flee > 0) {
      const k = Math.floor(n * Math.min(flee, MIGRATION.flee.besieged));
      if (k >= 1) {
        const d = routes(state, civ, p.id, hostile, memo);
        let best = null, any = null;
        for (const [id, cost] of d) {
          if (id === p.id || !C.has(id) || !safeTown(state, civ, state.provinces[id], hostile, memo) || C.get(id).danger >= 1) continue;
          const better = !any || cost < any[1] || (cost === any[1] && id < any[0]);
          if (better) any = [id, cost];
          if (roomOf(state.provinces[id]) >= k && (!best || cost < best[1] || (cost === best[1] && id < best[0]))) best = [id, cost];
        }
        let to = best || any;
        if (!to) {
          // nowhere safe at home: over the border, to a realm not at war with them that lets them in
          const ab = new Map(), d2 = routes(state, civ, p.id, hostile, memo, ab);
          for (const [id, c] of d2) { const q = state.provinces[id]; if (q.owner != null && q.owner !== civ.id && q.settlement) ab.set(id, Math.min(ab.get(id) ?? Infinity, c)); }
          let far = null, refused = null;
          for (const [id, cost] of ab) {
            const q = state.provinces[id], dc = state.civs[q.owner];
            if ((dc.admission || 'capacity') === 'closed' && !atWar(state, civ.id, dc.id) && (civ.knowledge?.[id] || 0) >= 1) { if (!refused || cost < refused[1]) refused = [dc, cost]; continue; }
            if (!foreignOk(state, civ, q, 'refugee') || foreignRoom(q, 'refugee') < k) continue;
            if (!far || cost < far[1] || (cost === far[1] && id < far[0])) far = [id, cost];
          }
          if (far) {
            const dest = state.provinces[far[0]].owner;
            depart(state, civ, p, far[0], k, far[1], 'refugee', M, dest);
            foreignIn[far[0]] = (foreignIn[far[0]] || 0) + k;
            rec.cause = cause; rec.abroad = dest;
            if (!(prev.byProv?.[p.id]?.fled > 0)) log(state, civ.id, `${k.toLocaleString('en')} people flee ${p.name} from ${cause}, over the border to ${state.provinces[far[0]].name} (${state.civs[dest].short}).`);
            continue;
          }
          if (refused) { remember(state, civ, refused[0], 'refused', k); rec.cause = cause; rec.turnedAway = refused[0].id; }
        }
        if (to) {
          depart(state, civ, p, to[0], k, to[1], 'refugee', M);
          incoming[to[0]] = (incoming[to[0]] || 0) + k;
          rec.cause = cause;
          if (!(prev.byProv?.[p.id]?.fled > 0)) log(state, civ.id, `${k.toLocaleString('en')} people flee ${p.name} from ${cause}, making for ${state.provinces[to[0]].name}.`);
        }
      }
      continue; // a town in flight sends no ordinary migrants
    }
    // voluntary
    const idleCiv = Math.max(0, Math.min(Math.floor(n * ECON.workerShare), workers(p) - jobs(p))) / ECON.workerShare;
    let want = Math.floor(Math.min(n * MIGRATION.maxShare * (mob === 'directed' ? 2 : 1), idleCiv * MIGRATION.idleShare * (mob === 'directed' ? 2 : 1) + n * MIGRATION.pushShare * Math.max(0, -c.score)));
    if (want < 1) continue;
    if (mob === 'bound') { rec.held = want; continue; }
    const gainMin = MIGRATION.gainMin * (mob === 'directed' ? 0.5 : 1);
    const homeBetter = towns.some(q => q !== p && C.get(q.id).score - c.score > gainMin);
    const border = p.neighbors.some(x => { const q = state.provinces[x]; return q.owner != null && q.owner !== civ.id; }) || c.score < -FOREIGN.gainMin;
    if (!homeBetter && !border) continue; // nowhere better, whatever the journey
    const ab = new Map(), d = routes(state, civ, p.id, hostile, memo, ab);
    const cands = [];
    for (const [id, cost] of d) {
      const q = state.provinces[id];
      if (id === p.id) continue;
      if (q.owner != null && q.owner !== civ.id) { if (q.settlement) ab.set(id, Math.min(ab.get(id) ?? Infinity, cost)); continue; }
      if (!C.has(id) || !safeTown(state, civ, q, hostile, memo)) continue;
      const gain = C.get(id).score - c.score - cost * MIGRATION.costWeight;
      if (gain > gainMin) cands.push({ id, cost, gain });
    }
    // and abroad: towns they know of, in realms at peace with theirs that let them in
    let abroadLeft = Math.floor(n * FOREIGN.maxShare);
    for (const [id, cost] of ab) {
      const q = state.provinces[id];
      if (!foreignOk(state, civ, q, 'migrant')) continue;
      const gain = foreignC(q).score - c.score - cost * MIGRATION.costWeight - (q.pop.ancestry !== p.pop.ancestry ? FOREIGN.otherPeople : 0);
      if (gain > FOREIGN.gainMin) cands.push({ id, cost, gain, dest: q.owner });
    }
    cands.sort((a, b) => b.gain - a.gain || a.id - b.id);
    for (const x of cands) {
      if (want < 1) break;
      const q = state.provinces[x.id];
      if (x.dest != null) {
        const k = Math.floor(Math.min(want, abroadLeft, foreignRoom(q, 'migrant')));
        if (k < 1) continue;
        depart(state, civ, p, x.id, k, x.cost, 'migrant', M, x.dest);
        foreignIn[x.id] = (foreignIn[x.id] || 0) + k;
        want -= k; abroadLeft -= k;
        continue;
      }
      const k = Math.floor(Math.min(want, roomOf(q), intakeOf(q)));
      if (k < 1) continue;
      depart(state, civ, p, x.id, k, x.cost, 'migrant', M);
      incoming[x.id] = (incoming[x.id] || 0) + k;
      want -= k;
    }
  }
  if (mob === 'directed' && M.moved > 0) {
    const fee = Math.min(civ.stock.gold, Math.round(M.moved / 100 * MIGRATION.directedGold * 100) / 100);
    if (fee > 0) { post(civ, 'gold', -fee, 'directed settlement'); M.paid = fee; }
  }
  M.onRoad = onTheRoad(state, civ.id);
  civ.migration = M;
  return M;
}

// how the people of a town see it (for the province panel)
export function peopleReport(state, civ, p) {
  const r = civ.migration?.byProv?.[p.id];
  const road = (state.journeys || []).filter(j => j.civ === civ.id && (j.to === p.id || j.from === p.id));
  const foreign = (state.journeys || []).filter(j => j.dest === civ.id && j.to === p.id);
  return { r, toward: road.filter(j => j.to === p.id && j.dest == null), away: road.filter(j => j.from === p.id && j.to !== p.id), foreign, newcomers: p.pop?.newcomers || null };
}
