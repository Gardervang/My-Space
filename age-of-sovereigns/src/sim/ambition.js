// Grand Ambition and campaign closure (Prototype E, ch. 25).
//
// One contestable Grand Ambition: the Great Restoration (the World Engine family). A realm that
// has recovered precursor knowledge proclaims it, raises Restoration anchors on ancient ruins it
// holds, builds the Engine's heart in its capital and must then keep the Engine running for 24
// months. Every stage is paid for month by month from real stocks; work stalls when the stocks run
// short. Rivals see the works, fear them and can stop them: occupying or besieging an anchor pauses
// the Engine, taking one destroys it and resets the hold. AI courts form a coalition against a
// running Engine ("Not Today").
//
// Closure: the first completion records a victory (simultaneous completions share it); a rival's
// victory is the player's defeat; a realm whose every settlement is occupied for six months has
// fallen. A target year triggers a review with a historical score, never a victory by itself.
// After an ending the world may continue as a sandbox with the result recorded.

import { post, log, settledProvinces, has, totalPopulation, dateOf } from './sim.js';
import { rand } from './rng.js';
import { atWar, warsOf, hasTreaty, truceUntil } from './war.js';

export const AMB = {
  label: 'The Great Restoration',
  precursor: ['precursor_mechanics', 'ward_lore', 'precursor_agronomy'],
  precursorNeeded: 2,
  needsTech: 'mechanical_principles',
  proclaim: { authority: 250, unity: 300 },
  anchors: { standard: 3, small: 2 },
  // building materials up front, then the workers' keep month by month
  anchorMonths: 12, anchorStart: { stone: 40, timber: 60 }, anchorCost: { gold: 4, food: 4000 },
  heartMonths: 24, heartStart: { stone: 80, timber: 120, authority: 100 }, heartCost: { gold: 8, food: 8000 },
  upkeep: { gold: 6, food: 6000 },
  holdMonths: 24,
  cooldownDays: 5 * 365,      // after abandoning before it can be proclaimed again
  fallMonths: 6,              // every settlement occupied this long: the realm has fallen
  opinion: { works: -15, engine: -30 },
};

export const STAGES = {
  anchors: 'Raising the anchors',
  heart: 'Building the heart',
  running: 'The Engine runs',
  done: 'Restored',
  abandoned: 'Abandoned',
};

const costText = (c) => Object.entries(c).map(([k, v]) => `${v} ${k}`).join(', ');
export const anchorsNeeded = (state) => AMB.anchors[state.mapSize === 'small' ? 'small' : 'standard'];
export const ambitionOf = (state, civId) => (state.ambitions || []).find(a => a.civ === civId && a.stage !== 'abandoned' && a.stage !== 'done') || null;
export const activeAmbitions = (state) => (state.ambitions || []).filter(a => a.stage !== 'abandoned' && a.stage !== 'done');
export const anchorAt = (state, pid) => { for (const a of activeAmbitions(state)) { const x = a.anchors.find(n => n.prov === pid); if (x) return { amb: a, anchor: x }; } return null; };

export function initClosure(state, opts = {}) {
  state.ambitions ||= [];
  state.result ??= null;
  const yrs = opts.campaignYears === 0 ? 0 : (opts.campaignYears || 100);
  // the historical score's definition is frozen at setup and never changes mid-campaign
  state.closure ||= { targetYear: yrs || null, weights: { prosperity: 25, stability: 25, discovery: 25, sovereignty: 25 }, reviewed: false, fallen: {} };
}

// ------------------------------------------------------------------ eligibility
export function precursorKnown(civ) { return AMB.precursor.filter(t => civ.known[t]); }

export function eligibleRuins(state, civ) {
  return state.provinces.filter(p => p.ruin && p.owner === civ.id && civ.knowledge[p.id] === 2);
}

export function whyNotProclaim(state, civ) {
  if (state.result) return 'The age has already been decided';
  if (ambitionOf(state, civ.id)) return 'Your realm already pursues it';
  const last = (state.ambitions || []).filter(a => a.civ === civ.id && a.stage === 'abandoned').pop();
  if (last && state.day - last.ended < AMB.cooldownDays) return 'Too soon after abandoning it';
  const pk = precursorKnown(civ).length;
  if (pk < AMB.precursorNeeded) return `Recover precursor knowledge first (${pk}/${AMB.precursorNeeded} discoveries from the ruins)`;
  if (!has(civ, AMB.needsTech)) return 'Needs Mechanical principles';
  const n = anchorsNeeded(state), r = eligibleRuins(state, civ).length;
  if (r < n) return `Hold ${n} surveyed ruins to anchor it (you hold ${r})`;
  if (civ.authority < AMB.proclaim.authority) return `Needs ${AMB.proclaim.authority} Authority`;
  if (civ.unity < AMB.proclaim.unity) return `Needs ${AMB.proclaim.unity} Unity`;
  return null;
}

export function proclaim(state, civ) {
  post(civ, 'authority', -AMB.proclaim.authority, 'ambition');
  post(civ, 'unity', -AMB.proclaim.unity, 'ambition');
  const a = { id: state.nextId++, civ: civ.id, kind: 'restoration', stage: 'anchors', since: state.day, anchors: [], heart: 0, hold: 0,
    paused: null, known: [civ.id], stalled: null, history: [{ day: state.day, text: 'Proclaimed' }] };
  state.ambitions.push(a);
  log(state, civ.id, `${civ.short} proclaims ${AMB.label}: the old world's engines shall turn again. Raise ${anchorsNeeded(state)} anchors on the ancient ruins, then build the heart.`);
  return a;
}

export function whyNotAnchor(state, civ, p) {
  const a = ambitionOf(state, civ.id);
  if (!a) return 'Proclaim the Great Restoration first';
  if (a.stage !== 'anchors' && a.anchors.filter(n => n.done).length >= anchorsNeeded(state)) return 'Enough anchors stand';
  if (!p || !p.ruin) return 'Anchors stand only on ancient ruins';
  if (p.owner !== civ.id) return 'Not your province';
  if (civ.knowledge[p.id] < 2) return 'Survey the ruin first';
  if (p.occupier != null) return 'Occupied by the enemy';
  if (a.anchors.some(n => n.prov === p.id)) return 'An anchor is already raised here';
  if (a.anchors.length >= anchorsNeeded(state)) return `Only ${anchorsNeeded(state)} anchors are needed`;
  return short(civ, AMB.anchorStart);
}

export function startAnchor(state, civ, p) {
  const a = ambitionOf(state, civ.id);
  pay(civ, AMB.anchorStart);
  a.anchors.push({ prov: p.id, months: 0, done: false });
  log(state, civ.id, `Work begins on a Restoration anchor in the ruins of ${p.name}.`);
}

export function whyNotHeart(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (!a) return 'Proclaim the Great Restoration first';
  if (a.stage !== 'anchors') return 'The heart is already begun';
  const done = a.anchors.filter(n => n.done).length, n = anchorsNeeded(state);
  if (done < n) return `Raise ${n} anchors first (${done} stand)`;
  const cap = state.provinces[civ.capital];
  if (cap.owner !== civ.id || cap.occupier != null) return 'Your capital must be free';
  if (a.heart > 0) return null; // already paid for: it only resumes
  return short(civ, AMB.heartStart);
}

export function startHeart(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (!a.heart) pay(civ, AMB.heartStart);
  a.stage = 'heart'; a.heart ||= 0.001;
  a.history.push({ day: state.day, text: 'Heart begun' });
  reveal(state, a, null);
  log(state, civ.id, `${civ.short} begins the heart of the World Engine in ${state.provinces[civ.capital].name}. Every court hears of it.`, true);
}

export function abandon(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (!a) return 'Nothing to abandon';
  a.stage = 'abandoned'; a.ended = state.day;
  a.history.push({ day: state.day, text: 'Abandoned' });
  log(state, civ.id, `${civ.short} abandons ${AMB.label}. What was spent is spent.`, a.known.length > 1);
  return null;
}

// ------------------------------------------------------------------ what rivals know
function reveal(state, a, onlyFor) {
  for (const c of state.civs) {
    if (c.id === a.civ || a.known.includes(c.id)) continue;
    if (onlyFor && !onlyFor(c)) continue;
    a.known.push(c.id);
    log(state, c.id, `Word reaches ${c.short}: ${state.civs[a.civ].short} is trying to restart the engines of the old world. If it is not stopped, the age will be theirs.`);
  }
}
export function knownAmbitions(state, civ) {
  return activeAmbitions(state).filter(a => a.civ !== civ.id && a.known.includes(civ.id));
}
// for diplomacy: how a court regards a rival that is remaking the world
export function ambitionOpinion(state, civ, other) {
  const a = ambitionOf(state, other.id);
  if (!a || !a.known.includes(civ.id)) return null;
  return a.stage === 'anchors' ? ['Seeks to remake the world', AMB.opinion.works] : ['Its Engine would end the age', AMB.opinion.engine];
}

// Why the Engine is not counting this month (null when it is).
export function disruption(state, a) {
  const civ = state.civs[a.civ];
  for (const n of a.anchors.filter(x => x.done)) {
    const p = state.provinces[n.prov];
    if (p.occupier != null) return `${p.name} is occupied`;
    if (p.siege) return `${p.name} is besieged`;
  }
  const cap = state.provinces[civ.capital];
  if (cap.occupier != null) return 'The capital is occupied';
  if (cap.siege) return 'The capital is besieged';
  return null;
}

function canPay(civ, cost) {
  for (const [k, v] of Object.entries(cost)) {
    const have = k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k];
    if (have < v) return k;
  }
  return null;
}
function short(civ, cost) { const k = canPay(civ, cost); return k ? `Needs ${cost[k]} ${k}` : null; }
function pay(civ, cost) { for (const [k, v] of Object.entries(cost)) post(civ, k, -v, 'ambition'); }

// ------------------------------------------------------------------ the monthly turn
export function monthlyAmbitions(state) {
  if (state.rules && state.rules.noEvents) return;
  initClosure(state);
  const finished = [];
  for (const a of activeAmbitions(state)) {
    const civ = state.civs[a.civ];
    a.stalled = null;
    // an anchor whose land changed hands is torn down
    for (const n of [...a.anchors]) {
      const p = state.provinces[n.prov];
      if (p.owner !== civ.id) {
        a.anchors = a.anchors.filter(x => x !== n);
        const who = p.owner !== null ? state.civs[p.owner].short : 'no one';
        log(state, civ.id, `The Restoration anchor in ${p.name} was torn down: the land now belongs to ${who}.`, a.known.length > 1);
        if (a.stage !== 'anchors') {
          a.stage = 'anchors'; a.hold = 0;
          a.history.push({ day: state.day, text: `Lost the anchor in ${p.name}` });
          log(state, civ.id, `Without the anchor in ${p.name} the Engine falls silent. Raise another to start it again.`, true);
        }
      }
    }
    if (a.stage === 'anchors') {
      // anchors are built in parallel, each paid for separately; heart resumes automatically when rebuilt
      for (const n of a.anchors.filter(x => !x.done)) {
        const p = state.provinces[n.prov];
        if (p.occupier != null || p.siege) { a.stalled = `${p.name} is held by the enemy`; continue; }
        const short = canPay(civ, AMB.anchorCost);
        if (short) { a.stalled = `Short of ${short}`; continue; }
        pay(civ, AMB.anchorCost);
        if (++n.months >= AMB.anchorMonths) {
          n.done = true;
          log(state, civ.id, `The Restoration anchor in ${p.name} is complete.`);
        }
      }
      // rivals who know the ruin see the works
      for (const n of a.anchors.filter(x => x.done || x.months >= 3)) reveal(state, a, (c) => c.knowledge[n.prov] >= 1);
      // a heart already built only needs its anchors back
      if (a.heart >= AMB.heartMonths && a.anchors.filter(x => x.done).length >= anchorsNeeded(state)) {
        a.stage = 'running'; a.hold = 0;
        log(state, civ.id, `${civ.short}'s World Engine turns again.`, true);
      }
      continue;
    }
    if (a.stage === 'heart') {
      const d = disruption(state, a);
      if (d) { a.stalled = d; continue; }
      const short = canPay(civ, AMB.heartCost);
      if (short) { a.stalled = `Short of ${short}`; continue; }
      pay(civ, AMB.heartCost);
      if ((a.heart = Math.floor(a.heart) + 1) >= AMB.heartMonths) {
        a.stage = 'running'; a.hold = 0;
        a.history.push({ day: state.day, text: 'The Engine runs' });
        log(state, civ.id, `${civ.short}'s World Engine wakes. If it runs for ${AMB.holdMonths} months, the age is theirs.`, true);
      }
      continue;
    }
    if (a.stage === 'running') {
      const d = disruption(state, a);
      a.paused = d;
      if (d) continue;
      const short = canPay(civ, AMB.upkeep);
      if (short) { a.paused = `Short of ${short} to keep it running`; continue; }
      pay(civ, AMB.upkeep);
      if (++a.hold >= AMB.holdMonths) finished.push(a);
    }
  }
  // victory is recorded after all effects of the month; simultaneous completions share it
  if (finished.length && !state.result) {
    for (const a of finished) { a.stage = 'done'; a.history.push({ day: state.day, text: 'Completed' }); }
    const winners = finished.map(a => a.civ);
    state.result = { kind: 'restoration', winners, day: state.day, seen: false };
    log(state, winners[0], `${winners.map(id => state.civs[id].short).join(' and ')} completed ${AMB.label}. The engines of the old world turn again, and the age is theirs.`, true);
  }
  // fallen realms: every settlement occupied for six months
  for (const civ of state.civs) {
    const s = settledProvinces(state, civ);
    const lost = s.length > 0 && s.every(p => p.occupier != null);
    civ.fallMonths = lost ? (civ.fallMonths || 0) + 1 : 0;
    if (civ.fallMonths === AMB.fallMonths && !state.closure.fallen[civ.id]) {
      state.closure.fallen[civ.id] = state.day;
      log(state, civ.id, `${civ.short} has fallen: every town has been in enemy hands for half a year.`, true);
    }
  }
}

// ------------------------------------------------------------------ AI: pursue and contest
export function aiAmbition(state, civ) {
  if (state.rules && (state.rules.noEvents || state.rules.noWar) || state.result) return;
  const a = ambitionOf(state, civ.id);
  if (!a) {
    if (whyNotProclaim(state, civ) || warsOf(state, civ.id).length) return;
    // a court weighs it before committing (a few percent a month once it can)
    if (rand(state, 'ai:ambition:' + civ.id) > 0.05) return;
    proclaim(state, civ);
    civ.aiLog.push({ day: state.day, text: 'Proclaim the Great Restoration: we hold the ruins and the knowledge.' });
    return;
  }
  if (a.stage === 'anchors') {
    for (const p of eligibleRuins(state, civ)) if (!whyNotAnchor(state, civ, p)) startAnchor(state, civ, p);
    if (!whyNotHeart(state, civ) && a.heart < AMB.heartMonths) startHeart(state, civ);
  }
}

// A court that fears a rival's Engine joins any war already fought against it.
export function aiJoinCoalition(state, civ) {
  if (state.rules && state.rules.noWar) return;
  for (const amb of knownAmbitions(state, civ)) {
    if (amb.stage === 'anchors') continue;
    const target = amb.civ;
    if (atWar(state, civ.id, target) || hasTreaty(state, 'alliance', civ.id, target) || truceUntil(state, civ.id, target)) continue;
    const war = state.wars.find(w => !w.ended && w.def.includes(target) && !w.def.includes(civ.id) && !w.att.includes(civ.id) &&
      !w.att.some(id => atWar(state, civ.id, id)) && !w.def.some(id => hasTreaty(state, 'alliance', civ.id, id)));
    if (!war) continue;
    war.att.push(civ.id);
    state.treaties = state.treaties.filter(t => !((t.a === civ.id && war.def.includes(t.b)) || (t.b === civ.id && war.def.includes(t.a))));
    log(state, civ.id, `${civ.short} joins the war against ${state.civs[target].short}: the World Engine must not run.`, true);
    return;
  }
}

// ------------------------------------------------------------------ closure
// Historical score, 0–100: normalized prosperity, stability/continuity, discovery and sovereignty,
// weights frozen at setup. Informative only: it never overrides a completed Grand Ambition.
export function historicalScores(state) {
  initClosure(state);
  const W = state.closure.weights;
  const raw = state.civs.map(c => {
    const settled = settledProvinces(state, c);
    const happy = settled.length ? settled.reduce((s, p) => s + p.happiness, 0) / settled.length : 0;
    const finds = (state.finds || []).filter(f => f.civ === c.id).length;
    const fallen = state.closure.fallen[c.id] ? 0.5 : 1;
    return {
      civ: c.id,
      prosperity: totalPopulation(state, c),
      stability: (happy + c.legitimacy) / 2 * fallen,
      discovery: Object.keys(c.known).length + 2 * Object.keys(c.anomFound || {}).length + 3 * finds,
      sovereignty: state.provinces.filter(p => p.owner === c.id && p.occupier == null).length,
    };
  });
  const keys = Object.keys(W);
  const max = Object.fromEntries(keys.map(k => [k, Math.max(1e-9, ...raw.map(r => r[k]))]));
  return raw.map(r => {
    const parts = Object.fromEntries(keys.map(k => [k, Math.round(W[k] * r[k] / max[k])]));
    return { civ: r.civ, parts, raw: r, total: keys.reduce((s, k) => s + parts[k], 0) };
  }).sort((x, y) => y.total - x.total || x.civ - y.civ);
}

// What the closing screen should show now, for a given realm (null: nothing).
export function endingFor(state, civId) {
  initClosure(state);
  if (state.result && !state.result.seenBy?.includes(civId)) {
    return { kind: state.result.winners.includes(civId) ? 'victory' : 'defeat', why: 'restoration', winners: state.result.winners, day: state.result.day };
  }
  const f = state.closure.fallen[civId];
  if (f != null && !state.closure.fallSeen?.includes(civId)) return { kind: 'defeat', why: 'fallen', day: f };
  const y = state.closure.targetYear;
  if (y && !state.closure.reviewed && dateOf(state.day).year >= y + 1) return { kind: 'review', why: 'year', day: state.day };
  return null;
}
export function ackEnding(state, civId, e) {
  if (!e) return;
  if (e.why === 'restoration') { state.result.seenBy ||= []; state.result.seenBy.push(civId); }
  else if (e.why === 'fallen') { (state.closure.fallSeen ||= []).push(civId); }
  else state.closure.reviewed = true;
}

export function stageLine(state, a) {
  const n = anchorsNeeded(state);
  if (a.stage === 'anchors') return `Anchors ${a.anchors.filter(x => x.done).length}/${n}${a.anchors.some(x => !x.done) ? ` (${a.anchors.filter(x => !x.done).map(x => `${state.provinces[x.prov].name} ${x.months}/${AMB.anchorMonths}`).join(', ')})` : ''}`;
  if (a.stage === 'heart') return `Heart ${a.heart}/${AMB.heartMonths} months`;
  if (a.stage === 'running') return `Engine running ${a.hold}/${AMB.holdMonths} months${a.paused ? ` · paused: ${a.paused}` : ''}`;
  return STAGES[a.stage];
}
export { costText };
