// ORD-01, fourth slice: influence and great powers.
//
// A court is great by what others depend on it for, not only by its armies. Influence of a court
// A over a court B is measured from B's real dependencies on A, in six kinds:
//   military      A protects B (alliance, protection, guarantee), holds the passes above B, or overawes it
//   economic      B's goods come from A, B owes A money, A pays B
//   cultural      A's people live in B's towns, they are kin, they are governed alike, A's traditions are richer
//   religious     A is a court of faith that B, itself devout, looks to; A leads the cause B believes in
//   scientific    B's knowledge came from A (diffusion, masters, shared research), and B still wants to learn from it
//   supernatural  B depends on A's mana or essence, or on A's extraordinary arts for its protection
// Each kind is 0–100. A court's *reach* is its total influence over all others; its *standing*
// weighs its power (40%) and its reach (60%), so a small court whose banks, scholars or temples the
// world depends on can stand among the great powers without conquering anyone.
//
// Influence is read every three months. It changes opinion (a court thinks well of those it depends
// on), the weight of proposals (an influential court's offers count for more), and situations:
// a court that depends heavily on the subject supports it; one that depends heavily on a demander
// follows its lead.

import { MARKET, ANCESTRIES } from './data.js';
import { dateOf, log } from './sim.js';
import { realmPower, bordering, hasTreaty } from './war.js';
import { accordsOf } from './accords.js';
import { openSituations } from './situations.js';
import { religiosity, beliefOf, ORDER, interestsOf } from './order.js';

export const INFLUENCE = {
  every: 3,                // months between readings
  client: 40,              // a court this dependent on another follows it in situations
  opinionAt: 20,           // dependence that shows in opinion
  great: 80,               // standing of a great power; the first quarter of the world's courts are great too
  regional: 45,            // standing of a regional power
  fade: 0.987,             // techniques learned from a court weigh less as the years pass (about 5% a year)
};
export const KINDS6 = {
  military:     { label: 'Military',     icon: '⚔', how: 'protect others by alliance, protection or guarantee; hold the passes; be strong' },
  economic:     { label: 'Economic',     icon: '⚖', how: 'supply goods by contract or accord, lend gold abroad, pay contributions' },
  cultural:     { label: 'Cultural',     icon: '❦', how: 'your people settle abroad; develop traditions; govern as others do' },
  religious:    { label: 'Religious',    icon: '✚', how: 'be a court of faith (a theocracy, a holy order, Devotion), lead the causes the devout share' },
  scientific:   { label: 'Scientific',   icon: '✎', how: 'let your knowledge spread: diffusion, masters sent, shared research programmes' },
  supernatural: { label: 'Supernatural', icon: '✦', how: 'sell mana and essence; protect others with arts they lack' },
};
export const KIND6_ORDER = Object.keys(KINDS6);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const alive = (state) => state.civs.filter(c => !c.fallen);
const toList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const contact = (state, a, b) => bordering(state, a.id, b.id) || a.knowledge[b.capital] > 0 || b.knowledge[a.capital] > 0 || state.treaties.some(t => (t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id));

// ------------------------------------------------------------------ measurement
// returns { kinds: {military: [value, [reasons]], ...}, total }
export function measure(state, A, B) {
  const out = {};
  const add = (k, v, why) => { v = Math.round(v); if (v > 0) { const o = (out[k] ||= [0, []]); o[0] += v; o[1].push([why, v]); } };
  if (A === B || A.fallen || B.fallen) return { kinds: {}, total: 0 };
  const pA = Math.max(1, realmPower(state, A)), pB = Math.max(1, realmPower(state, B));
  const share = pA / (pA + pB);
  const accords = accordsOf(state, A.id).filter(x => x.parties.includes(B.id));
  const clauses = accords.flatMap(x => x.clauses);
  // military
  const guarantee = clauses.some(c => c.type === 'guarantee' && c.by === A.id && toList(c.to).includes(B.id))
    || openSituations(state).some(s => s.subject === B.id && s.parties[A.id]?.stance === 'guarantees');
  if (guarantee) add('military', 80 * share, `guarantees ${B.short}'s sovereignty`);
  else if (clauses.some(c => c.type === 'protect') || hasTreaty(state, 'alliance', A.id, B.id)) add('military', 60 * share, `bound to defend ${B.short}`);
  if (clauses.some(c => c.type === 'access') || hasTreaty(state, 'access', A.id, B.id)) add('military', 5, 'its armies may march through');
  const terr = interestsOf(B).find(i => i.kind === 'territorial' && i.civ === A.id);
  if (terr) add('military', terr.w / 2, `holds the heights above ${B.short}'s towns`);
  if (pA > 1.5 * pB && contact(state, A, B)) add('military', clamp((pA / pB - 1.5) * 15, 0, 25), `${Math.round(pA / pB * 10) / 10}× ${B.short}'s strength`);
  // economic
  const goods = (good) => MARKET.ref[good] || 1;
  let supply = 0, supplySup = 0;
  for (const t of state.treaties) if (t.kind === 'trade' && t.a === A.id && t.b === B.id && !t.blocked) { supply += t.qty * goods(t.good); if (['mana', 'essence'].includes(t.good)) supplySup += t.qty * goods(t.good); }
  for (const c of clauses) if (c.type === 'goods' && c.by === A.id && c.to === B.id) { supply += c.qty * goods(c.good); if (['mana', 'essence'].includes(c.good)) supplySup += c.qty * goods(c.good); }
  if (supply > 0) {
    let all = 0;
    for (const t of state.treaties) if (t.kind === 'trade' && t.b === B.id && !t.blocked) all += t.qty * goods(t.good);
    for (const x of accordsOf(state, B.id)) for (const c of x.clauses) if (c.type === 'goods' && c.to === B.id) all += c.qty * goods(c.good);
    add('economic', 30 * supply / Math.max(supply, all) + Math.min(30, supply / 3), `supplies ${Math.round(supply)} gold of goods a month`);
  }
  const owed = (B.loans || []).filter(l => l.foreign === A.id).reduce((s, l) => s + l.principal, 0);
  if (owed > 0) add('economic', Math.min(50, owed / 20), `${B.short} owes it ${Math.round(owed)} gold`);
  const paid = clauses.filter(c => c.type === 'payment' && !c.once && c.by === A.id && c.to === B.id).reduce((s, c) => s + c.gold, 0);
  if (paid > 0) add('economic', Math.min(25, paid / 10), `pays ${B.short} ${paid} gold a year`);
  // cultural (needs contact)
  if (contact(state, A, B)) {
    let theirs = 0, pop = 0;
    for (const p of state.provinces) if (p.owner === B.id && p.pop) {
      pop += p.pop.civilians || 0;
      if (p.pop.ancestry === A.ancestry && A.ancestry !== B.ancestry) theirs += p.pop.civilians || 0;
      else theirs += (p.pop.newcomers?.[A.ancestry] || 0) * (A.ancestry !== B.ancestry ? 1 : 0);
    }
    if (theirs > 0) add('cultural', Math.min(40, 200 * theirs / Math.max(1, pop)), `${ANCESTRIES[A.ancestry]?.plural || A.ancestry} live in ${B.short}'s towns`);
    if (A.ancestry === B.ancestry) add('cultural', 8, `kin of ${B.short}'s people`);
    if (A.authorityType === B.authorityType) add('cultural', 6, 'governed alike');
    const nodes = (c) => Object.values(c.traditions || {}).reduce((s, t) => s + (t.adopted ? 1 : 0) + (t.nodes?.length || 0), 0);
    const d = nodes(A) - nodes(B);
    if (d > 0) add('cultural', Math.min(25, d * 4), `richer traditions (${nodes(A)} to ${nodes(B)})`);
    // ASP-8: A's way of life in B's towns
    const cu = mixShare(state, B, 'culture', (k) => k === A.culture && k !== B.culture);
    if (cu > 0.02) add('cultural', Math.min(30, cu * 60), `${Math.round(cu * 100)}% of ${B.short} live in the ${state.cultures?.[A.culture]?.name || ''} way`);
  }
  // ASP-8: B's people follow a faith A heads
  if (A.faithPolicy !== 'secular') {
    const fs = mixShare(state, B, 'faith', (k) => state.faiths?.[k]?.founder === A.id);
    if (fs > 0.02) add('religious', Math.min(40, fs * 50), `${Math.round(fs * 100)}% of ${B.short} follow the faith it heads`);
  }
  // religious
  const rA = religiosity(A), rB = religiosity(B);
  if (rA >= 20 && contact(state, A, B)) {
    const abhor = rB >= 20 && (beliefOf(B, A.id, 'dead')?.c || 0) >= ORDER.believe;
    if (!abhor) {
      add('religious', rA / 3 * (rB >= 20 ? 1.5 : 0.5), rB >= 20 ? `a court of faith the devout of ${B.short} look to` : 'a court of faith');
      for (const s of openSituations(state)) if (s.kind === 'dead' && s.subject !== B.id && ['demands', 'contain'].includes(s.parties[A.id]?.stance) && ['demands', 'contain'].includes(s.parties[B.id]?.stance))
        add('religious', 15, `leads the cause against ${state.civs[s.subject].short}'s dead`);
    }
  }
  // scientific
  const taught = Math.round(B.taughtBy?.[A.id] || 0);
  if (taught) add('scientific', Math.min(40, taught * 5), `${taught} technique${taught > 1 ? 's' : ''} came to ${B.short} from it lately`);
  if (clauses.some(c => c.type === 'research')) { const lag = Object.keys(A.known).filter(t => !B.known[t]).length; if (lag > 0) add('scientific', Math.min(20, lag * 2), 'leads a shared research programme'); }
  if (clauses.some(c => c.type === 'teach' && c.by === A.id && c.to === B.id)) add('scientific', 20, `its masters teach in ${B.short}`);
  const sci = interestsOf(B).find(i => i.kind === 'scientific' && i.civ === A.id);
  if (sci) add('scientific', sci.w / 3, `${B.short} wants to learn from it`);
  // supernatural
  if (supplySup > 0) add('supernatural', Math.min(40, supplySup / 2), `supplies ${B.short}'s mana and essence`);
  if (guarantee || clauses.some(c => c.type === 'protect') || hasTreaty(state, 'alliance', A.id, B.id)) {
    const arts = ['arcane', 'dragons', 'veil', 'dead'].filter(cap => (beliefOf(B, A.id, cap)?.c || 0) >= ORDER.believe && !(beliefOf(A, B.id, cap)?.c >= ORDER.believe));
    if (arts.length) add('supernatural', Math.min(40, 20 * arts.length), `protects ${B.short} with arts it lacks`);
  }
  const kinds = {};
  for (const k of KIND6_ORDER) if (out[k]) kinds[k] = [Math.min(100, out[k][0]), out[k][1]];
  const vals = Object.values(kinds).map(x => x[0]).sort((a, b) => b - a);
  const total = Math.round(Math.min(100, (vals[0] || 0) + 0.25 * vals.slice(1).reduce((s, v) => s + v, 0)));
  return { kinds, total };
}

// ------------------------------------------------------------------ the world's reading
export function readInfluence(state) {
  const civs = alive(state);
  const of = {};
  for (const A of civs) { of[A.id] = {}; for (const B of civs) if (A !== B) { const m = measure(state, A, B); if (m.total > 0) of[A.id][B.id] = m; } }
  const power = Object.fromEntries(civs.map(c => [c.id, realmPower(state, c)]));
  const reach = {}, byKind = {};
  for (const A of civs) {
    reach[A.id] = Object.values(of[A.id]).reduce((s, m) => s + m.total, 0);
    byKind[A.id] = Object.fromEntries(KIND6_ORDER.map(k => [k, Object.values(of[A.id]).reduce((s, m) => s + (m.kinds[k]?.[0] || 0), 0)]));
  }
  const maxP = Math.max(1, ...Object.values(power)), maxR = Math.max(1, ...Object.values(reach));
  const standing = Object.fromEntries(civs.map(c => [c.id, Math.round(40 * power[c.id] / maxP + 60 * reach[c.id] / maxR)]));
  const order = civs.map(c => c.id).sort((a, b) => standing[b] - standing[a] || a - b);
  const tier = {};
  const top = Math.max(1, Math.floor(civs.length / 4));
  order.forEach((id, i) => { tier[id] = (standing[id] >= INFLUENCE.great || (i < top && standing[id] >= INFLUENCE.regional)) ? 'great' : standing[id] >= INFLUENCE.regional ? 'regional' : 'minor'; });
  return { day: state.day, of, power, reach, byKind, standing, order, tier };
}
export const TIERS6 = { great: 'Great power', regional: 'Regional power', minor: 'Minor court' };

export function monthlyInfluence(state) {
  const m = dateOf(state.day).month;
  if (state.influence && m % INFLUENCE.every !== 2) return;
  const prev = state.influence?.tier || {};
  for (const c of state.civs) for (const k of Object.keys(c.taughtBy || {})) { c.taughtBy[k] = Math.round(c.taughtBy[k] * INFLUENCE.fade * 1000) / 1000; if (c.taughtBy[k] < 0.5) delete c.taughtBy[k]; }
  state.influence = readInfluence(state);
  for (const [id, t] of Object.entries(state.influence.tier)) {
    if (!prev[id] || prev[id] === t) continue;
    const c = state.civs[id];
    const up = ['minor', 'regional', 'great'].indexOf(t) > ['minor', 'regional', 'great'].indexOf(prev[id]);
    log(state, c.id, `${c.short} ${up ? 'rises to be' : 'falls to be'} ${t === 'minor' ? 'a minor court' : `a ${TIERS6[t].toLowerCase()}`} (standing ${state.influence.standing[id]}).`, true);
  }
}

// how much B depends on A (0–100), as last read
export const dependence = (state, A, B) => state.influence?.of?.[A.id ?? A]?.[B.id ?? B]?.total || 0;
export function patronOf(state, B) {
  let best = null;
  for (const [a, row] of Object.entries(state.influence?.of || {})) { const t = row[B.id]?.total || 0; if (t >= INFLUENCE.client && (!best || t > best.t)) best = { id: Number(a), t }; }
  return best;
}
export function topKind(state, A, B) {
  const m = state.influence?.of?.[A.id]?.[B.id];
  if (!m) return null;
  return Object.entries(m.kinds).sort((x, y) => y[1][0] - x[1][0])[0]?.[0] || null;
}

// opinion: we think well of those we depend on
export function influenceOpinion(state, civ, other) {
  const d = dependence(state, other, civ);
  if (d < INFLUENCE.opinionAt) return [];
  const k = topKind(state, other, civ);
  return [[`We depend on them (${KINDS6[k]?.label.toLowerCase() || 'in many ways'})`, Math.min(12, Math.round(d / 6))]];
}

// ASP-8: the share of a realm's people whose faith or culture passes a test
function mixShare(state, B, key, test) {
  let t = 0, pop = 0;
  for (const p of state.provinces) if (p.owner === B.id && p.pop && p[key]) {
    const n = p.pop.civilians || 0; pop += n;
    for (const [k, v] of Object.entries(p[key])) if (test(k)) t += v * n;
  }
  return pop ? t / pop : 0;
}
