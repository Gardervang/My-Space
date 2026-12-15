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
import { EMPIRE, MORTALITY, KIND_LABEL, MORTALITY_STAGES, EMPIRE_STAGES, sanctumsNeeded, sanctumSites, whyNotEmpire, proclaimEmpire,
  whyNotMortality, proclaimMortality, stepVictory, startRite, threatOf, monthlyRest } from './victories.js';

export const AMB = {
  label: 'The Great Restoration',
  precursor: ['precursor_mechanics', 'ward_lore', 'precursor_agronomy', 'precursor_astronomy', 'precursor_medicine', 'precursor_metallurgy', 'beast_lore', 'precursor_hydraulics', 'dream_lore'],
  precursorNeeded: 2,
  needsTech: 'mechanical_principles',
  proclaim: { authority: 250, unity: 300 },
  anchors: { vertical: 4, standard: 3, small: 2 },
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
// per-kind anchor rules: the Restoration's anchors on ruins, the End of Mortality's Black Sanctums
const KIND = {
  restoration: { months: AMB.anchorMonths, start: AMB.anchorStart, cost: AMB.anchorCost, name: 'Restoration anchor' },
  mortality: { months: MORTALITY.anchorMonths, start: MORTALITY.anchorStart, cost: MORTALITY.anchorCost, name: 'Black Sanctum' },
};
const kindOf = (a) => a.kind || 'restoration';
export const anchorsNeeded = (state, a = null) => a && kindOf(a) === 'mortality' ? sanctumsNeeded(state) : AMB.anchors[state.mapSize === 'small' ? 'small' : state.mapSize === 'vertical' ? 'vertical' : 'standard'];
export const anchorMonthsOf = (a) => (KIND[kindOf(a)] || KIND.restoration).months;
export const labelOf = (a) => KIND_LABEL[kindOf(a)];
export const AMBITION_KINDS = ['restoration', 'empire', 'mortality'];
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

export function whyNotProclaim(state, civ, kind = 'restoration') {
  if (state.result) return 'The age has already been decided';
  const cur = ambitionOf(state, civ.id);
  if (cur) return kindOf(cur) === kind ? 'Your realm already pursues it' : `Your realm already pursues ${labelOf(cur)}`;
  const last = (state.ambitions || []).filter(a => a.civ === civ.id && a.stage === 'abandoned' && kindOf(a) === kind).pop();
  // an ended ambition sets when it may be tried again (older saves: the ordinary cooldown)
  if (last && state.day < (last.retryDay ?? last.ended + AMB.cooldownDays)) return last.spent ? `The last Long Night spent itself: no court will try again for ${MORTALITY.spentCooldownYears} years` : 'Too soon after abandoning it';
  if (kind === 'empire') return whyNotEmpire(state, civ);
  if (kind === 'mortality') return whyNotMortality(state, civ);
  const pk = precursorKnown(civ).length;
  if (pk < AMB.precursorNeeded) return `Recover precursor knowledge first (${pk}/${AMB.precursorNeeded} discoveries from the ruins)`;
  if (!has(civ, AMB.needsTech)) return 'Needs Mechanical principles';
  const n = anchorsNeeded(state), r = eligibleRuins(state, civ).length;
  if (r < n) return `Hold ${n} surveyed ruins to anchor it (you hold ${r})`;
  if (civ.authority < AMB.proclaim.authority) return `Needs ${AMB.proclaim.authority} Authority`;
  if (civ.unity < AMB.proclaim.unity) return `Needs ${AMB.proclaim.unity} Unity`;
  return null;
}

export function proclaim(state, civ, kind = 'restoration') {
  if (kind === 'empire') return proclaimEmpire(state, civ);
  if (kind === 'mortality') return proclaimMortality(state, civ);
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
  const k = kindOf(a);
  if (k === 'empire') return 'The Eternal Empire raises no anchors';
  const need = anchorsNeeded(state, a);
  if (a.stage !== 'anchors' && a.anchors.filter(n => n.done).length >= need) return 'Enough anchors stand';
  if (k === 'mortality') {
    if (!p || !sanctumSites(state, civ).includes(p)) return 'A Black Sanctum needs a free town of yours with an ossuary or Deathly land';
  } else {
    if (!p || !p.ruin) return 'Anchors stand only on ancient ruins';
    if (p.owner !== civ.id) return 'Not your province';
    if (civ.knowledge[p.id] < 2) return 'Survey the ruin first';
  }
  if (p.occupier != null) return 'Occupied by the enemy';
  if (a.anchors.some(n => n.prov === p.id)) return `A ${KIND[k].name.toLowerCase()} is already raised here`;
  if (a.anchors.length >= need) return `Only ${need} are needed`;
  return short(civ, KIND[k].start);
}

export function startAnchor(state, civ, p) {
  const a = ambitionOf(state, civ.id);
  const K = KIND[kindOf(a)];
  pay(civ, K.start);
  a.anchors.push({ prov: p.id, months: 0, done: false });
  log(state, civ.id, kindOf(a) === 'mortality' ? `Work begins on a Black Sanctum beneath the ossuary of ${p.name}.` : `Work begins on a Restoration anchor in the ruins of ${p.name}.`);
}

export function whyNotHeart(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (!a) return 'Proclaim the Great Restoration first';
  if (kindOf(a) === 'empire') return 'The Eternal Empire has no heart to build';
  if (a.stage !== 'anchors') return kindOf(a) === 'mortality' ? 'The Long Night has begun' : 'The heart is already begun';
  const done = a.anchors.filter(n => n.done).length, n = anchorsNeeded(state, a);
  if (kindOf(a) === 'mortality') return done < n ? `Raise ${n} Black Sanctums first (${done} stand)` : (a.heart > 0 ? null : short(civ, MORTALITY.ritualCost));
  if (done < n) return `Raise ${n} anchors first (${done} stand)`;
  const cap = state.provinces[civ.capital];
  if (cap.owner !== civ.id || cap.occupier != null) return 'Your capital must be free';
  if (a.heart > 0) return null; // already paid for: it only resumes
  return short(civ, AMB.heartStart);
}

export function startHeart(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (kindOf(a) === 'mortality') { if (a.riteMonths >= MORTALITY.ritualMonths) { a.stage = 'running'; a.hold = 0; } else startRite(state, civ, a); return; }
  if (!a.heart) pay(civ, AMB.heartStart);
  a.stage = 'heart'; a.heart ||= 0.001;
  a.history.push({ day: state.day, text: 'Heart begun' });
  reveal(state, a, null);
  log(state, civ.id, `${civ.short} begins the heart of the World Engine in ${state.provinces[civ.capital].name}. Every court hears of it.`, true);
}

export function abandon(state, civ) {
  const a = ambitionOf(state, civ.id);
  if (!a) return 'Nothing to abandon';
  a.stage = 'abandoned'; a.ended = state.day; a.retryDay = state.day + AMB.cooldownDays;
  a.history.push({ day: state.day, text: 'Abandoned' });
  log(state, civ.id, `${civ.short} abandons ${labelOf(a)}. What was spent is spent.`, a.known.length > 1);
  return null;
}

// ------------------------------------------------------------------ what rivals know
function reveal(state, a, onlyFor) {
  for (const c of state.civs) {
    if (c.id === a.civ || a.known.includes(c.id)) continue;
    if (onlyFor && !onlyFor(c)) continue;
    a.known.push(c.id);
    log(state, c.id, kindOf(a) === 'mortality' ? `Word reaches ${c.short}: ${state.civs[a.civ].short} is raising Black Sanctums. It means to end mortality itself.`
      : `Word reaches ${c.short}: ${state.civs[a.civ].short} is trying to restart the engines of the old world. If it is not stopped, the age will be theirs.`);
  }
}
export function knownAmbitions(state, civ) {
  return activeAmbitions(state).filter(a => a.civ !== civ.id && a.known.includes(civ.id));
}
// for diplomacy: how a court regards a rival that is remaking the world
export function ambitionOpinion(state, civ, other) {
  const a = ambitionOf(state, other.id);
  if (!a || !a.known.includes(civ.id)) return null;
  const k = kindOf(a);
  if (k === 'empire') return a.stage === 'running' ? ['Holds the world in its fist', EMPIRE.opinion.hold] : ['Claims dominion over all', EMPIRE.opinion.claim];
  if (k === 'mortality') return a.stage === 'anchors' ? ['Raises Black Sanctums', MORTALITY.opinion.works] : ['Brings the Long Night', MORTALITY.opinion.rite];
  return a.stage === 'anchors' ? ['Seeks to remake the world', AMB.opinion.works] : ['Its Engine would end the age', AMB.opinion.engine];
}

// Why the Engine is not counting this month (null when it is).
export function disruption(state, a) {
  const civ = state.civs[a.civ];
  if (kindOf(a) === 'empire') return null;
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
  monthlyRest(state);
  for (const a of activeAmbitions(state)) {
    const civ = state.civs[a.civ];
    a.stalled = null;
    const k = kindOf(a), K = KIND[k];
    if (k === 'empire') { if (stepVictory(state, a, null)) finished.push(a); continue; }
    // an anchor whose land changed hands is torn down
    for (const n of [...a.anchors]) {
      const p = state.provinces[n.prov];
      if (p.owner !== civ.id) {
        a.anchors = a.anchors.filter(x => x !== n);
        const who = p.owner !== null ? state.civs[p.owner].short : 'no one';
        log(state, civ.id, `The ${K.name} in ${p.name} was torn down: the land now belongs to ${who}.`, a.known.length > 1);
        if (a.stage !== 'anchors') {
          a.stage = 'anchors'; a.hold = 0;
          a.history.push({ day: state.day, text: `Lost the ${k === 'mortality' ? 'sanctum' : 'anchor'} in ${p.name}` });
          log(state, civ.id, k === 'mortality' ? `With the sanctum in ${p.name} broken, the Long Night falters. Raise another to resume it.` : `Without the anchor in ${p.name} the Engine falls silent. Raise another to start it again.`, true);
        }
      }
    }
    if (a.stage === 'anchors') {
      // anchors are built in parallel, each paid for separately; heart resumes automatically when rebuilt
      for (const n of a.anchors.filter(x => !x.done)) {
        const p = state.provinces[n.prov];
        if (p.occupier != null || p.siege) { a.stalled = `${p.name} is held by the enemy`; continue; }
        const short = canPay(civ, K.cost);
        if (short) { a.stalled = `Short of ${short}`; continue; }
        pay(civ, K.cost);
        if (++n.months >= K.months) {
          n.done = true;
          log(state, civ.id, `The ${K.name} in ${p.name} is complete.`);
        }
      }
      if (k === 'mortality') {
        for (const n of a.anchors.filter(x => x.done || x.months >= 3)) reveal(state, a, (c) => c.knowledge[n.prov] >= 1);
        // a rite already begun resumes once the sanctums stand again
        if (a.heart > 0 && a.anchors.filter(x => x.done).length >= anchorsNeeded(state, a)) {
          a.stage = a.riteMonths >= MORTALITY.ritualMonths ? 'running' : 'heart'; a.hold = 0;
          log(state, civ.id, `${civ.short}'s Black Sanctums stand again. The Long Night resumes.`, true);
        }
        continue;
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
    if (k === 'mortality') { if (stepVictory(state, a, disruption(state, a))) finished.push(a); continue; }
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
    const kind = kindOf(finished[0]);
    state.result = { kind, winners, day: state.day, seen: false };
    const how = { restoration: 'The engines of the old world turn again', empire: 'One crown rules the world', mortality: 'No one will ever die again' }[kind];
    log(state, winners[0], `${winners.map(id => state.civs[id].short).join(' and ')} completed ${KIND_LABEL[kind]}. ${how}, and the age is theirs.`, true);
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
    if (warsOf(state, civ.id).length) return;
    const kind = AMBITION_KINDS.find(k => !whyNotProclaim(state, civ, k));
    if (!kind) return;
    // a court weighs it before committing (a few percent a month once it can)
    if (rand(state, 'ai:ambition:' + civ.id) > 0.05) return;
    proclaim(state, civ, kind);
    civ.aiLog.push({ day: state.day, text: { restoration: 'Proclaim the Great Restoration: we hold the ruins and the knowledge.', empire: 'Proclaim the Eternal Empire: the world is nearly ours.', mortality: 'Resolve to end mortality: our sanctums are ready.' }[kind] });
    return;
  }
  if (a.stage === 'anchors' && kindOf(a) !== 'empire') {
    const sites = kindOf(a) === 'mortality' ? sanctumSites(state, civ) : eligibleRuins(state, civ);
    for (const p of sites) if (!whyNotAnchor(state, civ, p)) startAnchor(state, civ, p);
    if (!whyNotHeart(state, civ) && (kindOf(a) === 'mortality' || a.heart < AMB.heartMonths)) startHeart(state, civ);
  }
}

// A court that fears a rival's Engine joins any war already fought against it.
export function aiJoinCoalition(state, civ) {
  if (state.rules && state.rules.noWar) return;
  for (const amb of knownAmbitions(state, civ)) {
    if (threatOf(amb) < 0.3) continue;
    const target = amb.civ;
    if (atWar(state, civ.id, target) || hasTreaty(state, 'alliance', civ.id, target) || truceUntil(state, civ.id, target)) continue;
    const war = state.wars.find(w => !w.ended && w.def.includes(target) && !w.def.includes(civ.id) && !w.att.includes(civ.id) &&
      !w.att.some(id => atWar(state, civ.id, id)) && !w.def.some(id => hasTreaty(state, 'alliance', civ.id, id)));
    if (!war) continue;
    war.att.push(civ.id);
    state.treaties = state.treaties.filter(t => !((t.a === civ.id && war.def.includes(t.b)) || (t.b === civ.id && war.def.includes(t.a))));
    log(state, civ.id, `${civ.short} joins the war against ${state.civs[target].short}: ${labelOf(amb).replace(/^The /, 'the ')} must not come to pass.`, true);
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
    return { kind: state.result.winners.includes(civId) ? 'victory' : 'defeat', why: 'ambition', ambition: state.result.kind || 'restoration', winners: state.result.winners, day: state.result.day };
  }
  const me = state.civs[civId];
  if (me?.fallen && !state.closure.conquestSeen?.includes(civId)) return { kind: 'defeat', why: 'conquered', day: me.fallen }; // LATE-02
  const f = state.closure.fallen[civId];
  if (f != null && !state.closure.fallSeen?.includes(civId)) return { kind: 'defeat', why: 'fallen', day: f };
  if (state.legacy && !state.legacy.seenBy.includes(civId)) return { kind: 'legacy', why: 'reckoning', day: state.legacy.since };
  const y = state.closure.targetYear;
  if (y && !state.closure.reviewed && dateOf(state.day).year >= y + 1) return { kind: 'review', why: 'year', day: state.day };
  return null;
}
export function ackEnding(state, civId, e) {
  if (!e) return;
  if (e.why === 'ambition' || e.why === 'restoration') { state.result.seenBy ||= []; state.result.seenBy.push(civId); }
  else if (e.why === 'fallen') { (state.closure.fallSeen ||= []).push(civId); }
  else if (e.why === 'conquered') { (state.closure.conquestSeen ||= []).push(civId); (state.closure.fallSeen ||= []).push(civId); }
  else if (e.why === 'reckoning') { state.legacy.seenBy.push(civId); state.closure.reviewed = true; }
  else state.closure.reviewed = true;
}

export function stageLine(state, a) {
  const k = kindOf(a);
  if (k === 'empire') {
    const m = a.measure || { prov: 0, pop: 0 };
    const base = `${m.prov}% of provinces, ${m.pop}% of people (need ${EMPIRE.provShare * 100}% and ${EMPIRE.popShare * 100}%)`;
    if (a.stage === 'running') return `Holding ${a.hold}/${EMPIRE.holdMonths} months · ${base}${a.paused ? ` · paused: ${a.paused}` : ''}`;
    return a.stage === 'claim' ? `Claiming · ${base}` : EMPIRE_STAGES[a.stage];
  }
  const n = anchorsNeeded(state, a);
  if (a.stage === 'anchors') return `${k === 'mortality' ? 'Sanctums' : 'Anchors'} ${a.anchors.filter(x => x.done).length}/${n}${a.anchors.some(x => !x.done) ? ` (${a.anchors.filter(x => !x.done).map(x => `${state.provinces[x.prov].name} ${x.months}/${anchorMonthsOf(a)}`).join(', ')})` : ''}`;
  if (k === 'mortality') {
    if (a.stage === 'heart') return `The Long Night ${a.riteMonths || 0}/${MORTALITY.ritualMonths} months${a.stalled ? ` · stalled: ${a.stalled}` : ''}`;
    if (a.stage === 'running') return `Binding ${a.hold}/${MORTALITY.holdMonths} months · ${a.measure ? `${a.measure.base}% of the tagged living, ${a.measure.share}% of all` : ''}${a.paused ? ` · ${a.paused}` : ''} · spends itself after ${MORTALITY.spendMonths} months of binding (${a.riteMonths || 0} so far)`;
    if (a.spent) return 'The Long Night spent itself';
    return MORTALITY_STAGES[a.stage];
  }
  if (a.stage === 'heart') return `Heart ${a.heart}/${AMB.heartMonths} months`;
  if (a.stage === 'running') return `Engine running ${a.hold}/${AMB.holdMonths} months${a.paused ? ` · paused: ${a.paused}` : ''}`;
  return STAGES[a.stage];
}
export { costText };
