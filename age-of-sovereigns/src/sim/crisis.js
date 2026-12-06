// The regional crisis (Prototype E, ch. 14 "The Weeping Forest", ch. 25 crisis validation).
//
// At world generation one wild forest is chosen and its true nature fixed: a sapient organism, a
// stand of altered trees, or an ancient ward that has begun to fail. Nobody knows which. Years
// later the trees begin to weep (warning), then the forest spreads into the land around it:
// it brings Verdant influence through the environment system, chokes roads, unsettles towns and
// slows their growth. It is a state machine: dormant → warning → spreading → receding → ended.
//
// Responses are real work with real costs, and what works depends on the hidden truth:
//   study   scholars learn what it is (gold, Unity, months)
//   prune   soldiers cut back one overgrown province (troops away for months, some die); they also
//           stop the forest spreading from where they work
//   burn    a large force destroys the heart: the forest dies back, but a broken ward releases
//           what it held and a slain sapient forest is a crime that is remembered
//   envoy   speak to it: only a sapient forest answers, and agrees to stop
//   ward    renew the ward with ward lore: the forest calms and recedes
// Pruned back to its heart and held there for two years, it falls dormant (contained).
// Contributions are recorded once per realm. Own random stream: 'crisis'.

import { chronicleAll } from './legacy.js';
import { ageStarts, ageWindow } from './ages.js';
import { rand, makeLocalRng, hashString } from './rng.js';
import { post, log, findPath, routeDays, has } from './sim.js';

export const CRISIS = {
  label: 'The Weeping Forest',
  warnMonths: 6,
  spread: 0.13, deepSpread: 0.18, heartOnly: 0.3, farmed: 0.5,
  region: 7, max: 10,
  happiness: -8, growth: -40, tax: -25, // growth and tax in percent
  pressure: 3, roads: 1.4, control: 20,
  study: { cost: { gold: 60, food: 10000 }, days: 150 },
  envoy: { cost: { gold: 50, food: 20000 }, days: 120 },
  ward: { cost: { stone: 60, unity: 100 }, days: 180, tech: 'ward_lore' },
  prune: { days: 120, min: 200, need: (size) => 450 + 60 * size, loss: [0.03, 0.08] },
  burn: { days: 150, min: 1000, loss: [0.06, 0.14] },
  containMonths: 24,
  natures: {
    sapient: { label: 'a sapient forest', text: 'It is one living mind, old and slow, and it is afraid.' },
    altered: { label: 'altered trees', text: 'The trees were changed by the Sundering: no mind, only hunger for light.' },
    ward:    { label: 'a failing ward', text: 'The forest grows from a ward of the old world, and the ward is failing.' },
  },
  outcomes: {
    recognized: 'The forest was heard and recognized. It stops where it stands.',
    sealed: 'The ward was renewed. The forest calms and draws back.',
    contained: 'Cut back to its heart and held there, the forest has fallen dormant.',
    burned: 'Its heart was burned. The altered trees die back.',
    slain: 'Its heart was burned. Something screamed as it died; the forest withers.',
    broken: 'Its heart was burned and the ward broke. The forest withers, and what the ward held is loose.',
  },
};

const r2 = (x) => Math.round(x * 100) / 100;

// ------------------------------------------------------------------ setup
export function placeCrisis(state, enabled = true) {
  if (state.crisis !== undefined) return;
  if (!enabled) { state.crisis = null; return; }
  const r = makeLocalRng(hashString('crisis:' + state.seed));
  const caps = state.civs.map(c => c.capital);
  const near = new Set(caps.flatMap(c => [c, ...state.provinces[c].neighbors]));
  const ok = (p) => p.owner === null && !p.settlement && !p.ruin && !near.has(p.id) && p.neighbors.length >= 3;
  let pool = state.provinces.filter(p => ok(p) && p.envActor === 'grove');
  if (!pool.length) pool = state.provinces.filter(p => ok(p) && p.terrain === 'forest');
  if (!pool.length) pool = state.provinces.filter(ok);
  if (!pool.length) { state.crisis = null; return; }
  const src = pool[Math.floor(r() * pool.length)];
  const grove = src.envActor === 'grove';
  const x = r();
  const nature = grove ? (x < 0.5 ? 'sapient' : x < 0.75 ? 'ward' : 'altered') : (x < 0.34 ? 'sapient' : x < 0.67 ? 'ward' : 'altered');
  // provisional: re-set to the first half of the Age of Awakening when that age begins
  const s = ageStarts(state);
  const wake = Math.round((s[1] + r() * (s[2] - s[1]) / 2) * 365);
  state.crisis = { kind: 'weeping', src: src.id, nature, wake, stage: 'dormant', provs: [], known: {}, tried: {}, contrib: {},
    quiet: 0, outcome: null, by: null, ended: null, history: [], deep: false, wardBroken: false };
}

// The forest wakes in the first half of the Age of Awakening, counted from the day that age begins.
export function crisisOnAge(state, n) {
  const c = state.crisis;
  if (n !== 2 || !c || c.stage !== 'dormant') return;
  const w = ageWindow(state, 3), r = makeLocalRng(hashString('crisis:wake:' + state.seed));
  const span = Math.max(1, w.ref - ageWindow(state, 2).ref);
  c.wake = state.day + Math.round(r() * span / 2 * 365);
}

export const crisisActive = (state) => !!(state.crisis && ['warning', 'spreading', 'receding'].includes(state.crisis.stage));
export const isOvergrown = (state, p) => !!(state.crisis && state.crisis.provs.includes(p.id));
export function crisisVisible(state, civ) {
  const c = state.crisis;
  if (!c || c.stage === 'dormant') return false;
  return c.provs.some(id => civ.knowledge[id] >= 1) || !!c.known[civ.id] || c.contrib[civ.id] != null || (c.stage === 'ended' && !!c.history.length);
}
export function natureKnown(state, civ) { return state.crisis && state.crisis.known[civ.id] ? state.crisis.nature : null; }

// ------------------------------------------------------------------ the monthly turn
export function monthlyCrisis(state) {
  const c = state.crisis;
  if (!c || (state.rules && state.rules.noEvents)) return;
  const R = () => rand(state, 'crisis');
  const src = state.provinces[c.src];
  if (c.stage === 'dormant') {
    if (state.day < c.wake || (state.age || 1) < 2) return;
    c.stage = 'warning'; c.warnUntil = state.day + CRISIS.warnMonths * 30;
    c.provs = [c.src];
    c.history.push({ day: state.day, text: 'The trees began to weep' });
    log(state, null, `In ${src.name} the trees have begun to weep: a pale sap runs from their bark, and the forest edge has moved.`, true);
    return;
  }
  if (c.stage === 'warning') {
    if (state.day < c.warnUntil) return;
    c.stage = 'spreading';
    c.history.push({ day: state.day, text: 'The forest began to spread' });
    log(state, null, `The Weeping Forest of ${src.name} is spreading. Roads close under roots; nearby towns are afraid.`, true);
    return;
  }
  if (c.stage === 'spreading') {
    const working = new Set(state.operations.filter(o => (o.type === 'prune' || o.type === 'burn') && o.phase === 'work').map(o => o.prov));
    // one push a month from somewhere along its edge; cut back to the heart it is weaker
    const chance = (c.deep ? CRISIS.deepSpread : CRISIS.spread) * (c.cut && c.provs.length === 1 ? CRISIS.heartOnly : 1);
    const edge = c.provs.filter(id => !working.has(id) && state.provinces[id].neighbors.some(n => !c.provs.includes(n) && state.provinces[n].terrain !== 'mountains'));
    if (edge.length && c.provs.length < CRISIS.max && R() < chance) {
      const from = state.provinces[edge[Math.floor(R() * edge.length)]];
      const opts = from.neighbors.map(n => state.provinces[n]).filter(q => !c.provs.includes(q.id) && q.terrain !== 'mountains' && !working.has(q.id));
      const q = opts[Math.floor(R() * opts.length)];
      // ploughed, worked fields resist the roots
      const farmed = q && q.settlement && q.settlement.buildings.some(b => b.type === 'farm');
      if (q && !(farmed && R() < CRISIS.farmed)) {
        c.provs.push(q.id);
        if (q.owner !== null) log(state, q.owner, `The Weeping Forest has spread into ${q.name}${q.settlement ? ': roots crack the walls and the fields go wild' : ''}.`, true);
      }
    }
    if (!c.deep && c.provs.length >= CRISIS.region) {
      c.deep = true;
      c.history.push({ day: state.day, text: 'The forest deepened' });
      log(state, null, `The Weeping Forest now covers ${c.provs.length} provinces and grows faster. It has become a danger to the whole region.`, true);
    }
    // held to its heart long enough, it falls dormant
    c.quiet = c.cut && c.provs.length === 1 ? c.quiet + 1 : 0;
    if (c.quiet >= CRISIS.containMonths) end(state, 'contained', null);
  } else if (c.stage === 'receding') {
    const outer = c.provs.filter(id => id !== c.src);
    if (outer.length) c.provs = c.provs.filter(id => id !== outer[Math.floor(R() * outer.length)]);
    else { c.provs = []; c.stage = 'ended'; c.ended = state.day; }
  }
  // effects on overgrown land the realms hold
  for (const id of c.provs) {
    const p = state.provinces[id];
    if (p.owner === null || !p.settlement) continue;
    const civ = state.civs[p.owner];
    civ.mods ||= [];
    civ.mods = civ.mods.filter(m => !(m.src === CRISIS.label && m.prov === id));
    const until = state.day + 31;
    civ.mods.push({ key: 'happiness', amt: CRISIS.happiness, until, prov: id, src: CRISIS.label });
    civ.mods.push({ key: 'growth', amt: CRISIS.growth, until, prov: id, src: CRISIS.label });
    civ.mods.push({ key: 'tax', amt: CRISIS.tax, until, prov: id, src: CRISIS.label });
  }
}

function end(state, outcome, by) {
  const c = state.crisis;
  c.outcome = outcome; c.by = by;
  c.stage = outcome === 'contained' || outcome === 'recognized' ? 'ended' : 'receding';
  if (c.stage === 'ended') { c.ended = state.day; if (outcome === 'contained') c.provs = []; }
  c.history.push({ day: state.day, text: CRISIS.outcomes[outcome] });
  log(state, by, `${CRISIS.label}: ${CRISIS.outcomes[outcome]}${by != null ? ` (${state.civs[by].short})` : ''}`, true);
  chronicleAll(state, 'crisis', `The End of the ${CRISIS.label.replace(/^The /, '')}`, `${CRISIS.outcomes[outcome]}${by != null ? ` (${state.civs[by].short})` : ''}`, { outcome, by }); // LEG-01
  // the realms that did the work are named; each contribution counted once
  const credit = Object.entries(c.contrib).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
  if (credit.length) log(state, null, `Those who stood against the Weeping Forest: ${credit.map(([id]) => state.civs[id].short).join(', ')}.`, true);
  for (const [id] of credit) { const civ = state.civs[id]; (civ.feats ||= []).includes('guardian') || civ.feats.push('guardian'); }
  if (outcome === 'recognized' && by != null) { const civ = state.civs[by]; (civ.feats ||= []).push('forest_speaks'); }
  if (outcome === 'recognized') {
    // it stops where it stands: towns are freed, wild land stays a living grove
    for (const id of c.provs) { const p = state.provinces[id]; if (!p.settlement && !p.envActor) p.envActor = 'grove'; }
    c.provs = [];
  }
}

// ------------------------------------------------------------------ responses
export const ACTIONS = {
  study: { label: 'Send scholars', verb: 'study' },
  envoy: { label: 'Send envoys', verb: 'speak to' },
  ward: { label: 'Renew the ward', verb: 'renew the ward of' },
  prune: { label: 'Cut back the forest', verb: 'cut back' },
  burn: { label: 'Burn the heart', verb: 'burn the heart of' },
};

const busy = (state, civ, type) => state.operations.some(o => o.civ === civ.id && o.type === type);
function reachable(state, civ, p) { return p.owner === civ.id || p.neighbors.some(n => state.provinces[n].owner === civ.id); }
function haveAll(civ, cost) {
  for (const [k, v] of Object.entries(cost)) {
    const have = k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k];
    if (have < v) return `Needs ${v} ${k}`;
  }
  return null;
}

export function whyNotCrisis(state, civ, action, pid, troops = 0) {
  const c = state.crisis;
  if (!crisisActive(state) || c.stage === 'receding') return 'There is nothing to answer';
  if (!ACTIONS[action]) return 'Unknown action';
  const near = c.provs.some(id => reachable(state, civ, state.provinces[id]));
  if (!near) return 'The forest must touch or border your land';
  if (action === 'study') {
    if (c.known[civ.id]) return 'Your scholars already know what it is';
    if (busy(state, civ, 'study')) return 'Scholars are already at work';
    return haveAll(civ, CRISIS.study.cost);
  }
  if (action === 'envoy') {
    if (busy(state, civ, 'envoy')) return 'Envoys are already on their way';
    if (c.tried[civ.id]?.envoy) return 'Your envoys were not answered';
    return haveAll(civ, CRISIS.envoy.cost);
  }
  if (action === 'ward') {
    if (c.known[civ.id] !== true || c.nature !== 'ward') return 'Only a ward can be renewed, and you do not know it is one';
    if (!has(civ, CRISIS.ward.tech) && !has(civ, 'warding_circles')) return 'Needs Ward lore or Warding circles';
    if (busy(state, civ, 'ward')) return 'Your wardens are already at work';
    return haveAll(civ, CRISIS.ward.cost);
  }
  const p = state.provinces[pid];
  if (!p || !c.provs.includes(p.id)) return 'Choose an overgrown province';
  if (!reachable(state, civ, p)) return 'It must be yours or border your land';
  if (state.operations.some(o => o.civ === civ.id && (o.type === 'prune' || o.type === 'burn') && o.prov === p.id)) return 'Your soldiers are already there';
  if (action === 'prune') {
    if (p.id === c.src) return 'The heart cannot be cut back: burn it, or deal with what it is';
    if (troops < CRISIS.prune.min) return `Send at least ${CRISIS.prune.min} troops`;
  } else {
    if (p.id !== c.src) return 'Only the heart can be burned';
    if (troops < CRISIS.burn.min) return `Send at least ${CRISIS.burn.min} troops`;
  }
  if (troops > civ.troops) return `Only ${civ.troops} troops at home`;
  return null;
}

export function startCrisis(state, civ, action, pid, troops = 0) {
  const c = state.crisis;
  const from = civ.capital;
  if (action === 'study' || action === 'envoy' || action === 'ward') {
    const spec = CRISIS[action];
    for (const [k, v] of Object.entries(spec.cost)) post(civ, k, -v, 'crisis');
    state.operations.push({ id: state.nextId++, civ: civ.id, type: action, prov: c.src, daysLeft: spec.days, total: spec.days });
    log(state, civ.id, `${civ.short} sends ${action === 'study' ? 'scholars' : action === 'envoy' ? 'envoys' : 'wardens'} to ${ACTIONS[action].verb} the Weeping Forest.`);
    return;
  }
  const p = state.provinces[pid];
  const path = findPath(state, from, p.id) || [from, p.id];
  const days = Math.max(1, routeDays(state, path));
  civ.troops -= troops; civ.troopsAway += troops;
  state.operations.push({ id: state.nextId++, civ: civ.id, type: action, prov: p.id, people: troops, daysLeft: days, total: days, back: days, phase: 'travel' });
  log(state, civ.id, `${troops} soldiers march to ${ACTIONS[action].verb} the forest in ${p.name}.`);
}

// Called by the operations loop when an operation's days run out. Returns true when finished.
export function stepCrisisOp(state, op) {
  const c = state.crisis, civ = state.civs[op.civ];
  const R = () => rand(state, 'crisis');
  if (op.type === 'study') {
    if (c) { c.known[civ.id] = true; c.contrib[civ.id] = r2((c.contrib[civ.id] || 0) + 1); }
    if (c) log(state, civ.id, `Your scholars return from the Weeping Forest: it is ${CRISIS.natures[c.nature].label}. ${CRISIS.natures[c.nature].text}`);
    return true;
  }
  if (op.type === 'envoy') {
    if (!c || !crisisActive(state) || c.stage === 'receding') return true;
    if (c.nature === 'sapient') {
      c.known[civ.id] = true; c.contrib[civ.id] = r2((c.contrib[civ.id] || 0) + 4);
      end(state, 'recognized', civ.id);
    } else {
      (c.tried[civ.id] ||= {}).envoy = true;
      log(state, civ.id, 'Your envoys spoke to the trees for weeks. Nothing answered.');
    }
    return true;
  }
  if (op.type === 'ward') {
    if (c && crisisActive(state) && c.stage !== 'receding') { c.contrib[civ.id] = r2((c.contrib[civ.id] || 0) + 4); end(state, 'sealed', civ.id); }
    return true;
  }
  // soldiers: travel → work → return
  if (op.phase === 'travel') {
    op.phase = 'work';
    op.daysLeft = CRISIS[op.type].days; op.total = op.daysLeft;
    return false;
  }
  if (op.phase === 'work') {
    const spec = CRISIS[op.type];
    const lossRate = spec.loss[0] + (spec.loss[1] - spec.loss[0]) * R();
    const losses = Math.min(op.people, Math.round(op.people * lossRate));
    op.people -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses;
    const p = state.provinces[op.prov];
    const live = c && crisisActive(state) && c.stage !== 'receding' && c.provs.includes(p.id);
    if (live) {
      c.contrib[civ.id] = r2((c.contrib[civ.id] || 0) + op.people * spec.days / 30 / 1000);
      if (op.type === 'prune') {
        const odds = Math.min(0.95, op.people / spec.need(c.provs.length));
        if (R() < odds) {
          c.provs = c.provs.filter(id => id !== p.id);
          if (c.provs.length === 1) c.cut = true; // pruned back to its heart: it can be held there
          log(state, civ.id, `Your soldiers cut the Weeping Forest back out of ${p.name}, losing ${losses}.`, true);
        } else log(state, civ.id, `The forest in ${p.name} grew back faster than your soldiers could cut it; ${losses} died.`);
      } else burnHeart(state, civ, p, losses);
    }
    op.phase = 'return'; op.daysLeft = op.back;
    return false;
  }
  civ.troops += op.people; civ.troopsAway -= op.people;
  return true;
}

function burnHeart(state, civ, p, losses) {
  const c = state.crisis;
  log(state, civ.id, `${civ.short}'s soldiers burned the heart of the Weeping Forest in ${p.name}, losing ${losses}.`, true);
  c.known[civ.id] = true;
  if (c.nature === 'altered') {
    end(state, 'burned', civ.id);
    post(civ, 'timber', 300, 'crisis');
  } else if (c.nature === 'sapient') {
    end(state, 'slain', civ.id);
    civ.legitimacy = Math.max(0, civ.legitimacy - 5);
    (civ.feats ||= []).push('forest_slayer');
  } else {
    c.wardBroken = true;
    end(state, 'broken', civ.id);
    // what the ward held is loose: restless spirits and the touch of death around the heart
    p.threat = { kind: 'haunting', strength: 600 };
    for (const q of [p, ...p.neighbors.map(n => state.provinces[n])]) {
      q.env ||= {};
      q.env.deathly = Math.min(100, (q.env.deathly || 0) + (q === p ? 40 : 20));
    }
  }
}

// ------------------------------------------------------------------ AI
export function aiCrisis(state, civ) {
  const c = state.crisis;
  if (!crisisActive(state) || c.stage !== 'spreading' || (state.rules && state.rules.noEvents)) return;
  const mine = c.provs.filter(id => state.provinces[id].owner === civ.id);
  const near = c.provs.filter(id => reachable(state, civ, state.provinces[id]));
  if (!near.length) return;
  const nature = c.known[civ.id] ? c.nature : null;
  const go = (action, pid, troops) => {
    if (whyNotCrisis(state, civ, action, pid, troops)) return false;
    startCrisis(state, civ, action, pid, troops);
    civ.aiLog.push({ day: state.day, text: `${ACTIONS[action].label}: the Weeping Forest threatens us.` });
    return true;
  };
  if (!nature && civ.stock.gold >= 90) { go('study'); return; }
  if (nature === 'ward' && go('ward')) return;
  if (nature === 'sapient' && go('envoy')) return;
  // cut back what grows on our land first, settlements before wilderness
  const reserve = 250;
  const spare = civ.troops - reserve;
  if (nature === 'altered' && spare >= CRISIS.burn.min && reachable(state, civ, state.provinces[c.src]) && go('burn', c.src, Math.min(spare, 1500))) return;
  const targets = (mine.length ? mine : near).filter(id => id !== c.src)
    .sort((a, b) => (!!state.provinces[b].settlement - !!state.provinces[a].settlement) || a - b);
  for (const id of targets) {
    const need = CRISIS.prune.need(c.provs.length);
    if (spare < Math.min(need, 400)) break;
    if (go('prune', id, Math.min(spare, need + 100))) break;
  }
}

export function crisisStatus(state) {
  const c = state.crisis;
  if (!c) return 'None';
  return { dormant: 'Dormant', warning: 'The trees weep', spreading: c.deep ? 'Spreading fast' : 'Spreading', receding: 'Receding', ended: 'Ended' }[c.stage];
}
