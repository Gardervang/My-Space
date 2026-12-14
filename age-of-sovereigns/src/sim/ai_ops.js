// Sovereign AI for adventuring companies and special operations (OPS-01, AI-01).
// Same validators and commands as the player, and only the AI's own information:
// its reports, its estimates of suspicion, the agents its own counterespionage has found.

import { skill } from './professions.js';
import { investigateFirst } from './order.js';
import { OPS } from './data.js';
import { applyCommand, discoveryPrereq } from './sim.js';
import { rand } from './rng.js';
import { atWar, warsOf, bordering } from './war.js';
import { knownAmbitions } from './ambition.js';
import { threatOf } from './victories.js';
import { opinionOf } from './diplo.js';
import {
  companiesOf, activeMembers, readyMembers, whyNotOp, opCost, legalEntry, techsOnReport, suspicionEstimate,
  knownAgents, guardsOf, prisonersOf, ransomCost, ratingValue, previewOp, sabotageTarget,
} from './ops.js';

function act(state, civ, cmd, reason) {
  const r = applyCommand(state, { civ: civ.id, ...cmd });
  if (r.ok) {
    civ.aiLog.push({ day: state.day, text: reason });
    if (civ.aiLog.length > 30) civ.aiLog.shift();
  }
  return r;
}

export function planOps(state, civ) {
  // free imprisoned adventurers when the treasury allows
  for (const c of prisonersOf(state, civ.id)) {
    if (civ.stock.gold > ransomCost(c) + 300) act(state, civ, { type: 'ransom', char: c.id }, `Ransom ${c.name}.`);
  }

  // keep everyone in a company
  const loose = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead' && c.status === 'home' && c.company == null);
  for (const c of loose) {
    const k = companiesOf(state, civ.id).filter(x => !x.assignment && activeMembers(state, x).length < OPS.maxMembers)
      .sort((a, b) => activeMembers(state, a).length - activeMembers(state, b).length)[0];
    if (k) act(state, civ, { type: 'joinCompany', char: c.id, company: k.id }, `${c.name} joins ${k.name}.`);
    else act(state, civ, { type: 'formCompany', members: [c.id] }, `Found a new company around ${c.name}.`);
  }
  // a realm with one large company splits off a second for home duty
  const comps = companiesOf(state, civ.id).filter(k => activeMembers(state, k).length);
  if (comps.length === 1 && !comps[0].assignment) {
    const ready = readyMembers(state, comps[0]);
    if (ready.length >= 4) {
      const guard = ready.slice().sort((a, b) => (b.attrs.wis + skill(b, 'ranger') + skill(b, 'priest')) - (a.attrs.wis + skill(a, 'ranger') + skill(a, 'priest'))).slice(0, 2);
      act(state, civ, { type: 'formCompany', members: guard.map(c => c.id) }, 'Form a second company for home duty.');
    }
  }

  // borders: closed in war or after being spied on, otherwise restricted
  const threatened = warsOf(state, civ.id).length > 0 || Object.keys(civ.spied).length > 0 || knownAgents(state, civ).length > 0;
  const policy = threatened ? 'closed' : 'restricted';
  if (civ.borders !== policy && (threatened || state.day - (civ.bordersSince || 0) > 365)) {
    if (act(state, civ, { type: 'borders', value: policy }, `Set ${policy} borders.`).ok) civ.bordersSince = state.day;
  }

  // counterespionage: station a company when threatened, stand down after a quiet year
  if (threatened) civ.lastThreat = state.day;
  const guards = guardsOf(state, civ.id);
  if (threatened && !guards.length && civ.stock.gold > 200) {
    const idle = companiesOf(state, civ.id).filter(k => !k.assignment && activeMembers(state, k).some(c => c.status === 'home'));
    const best = idle.sort((a, b) => ratingValue(state, activeMembers(state, b), 'intelligence') - ratingValue(state, activeMembers(state, a), 'intelligence'))[0];
    if (best && (idle.length > 1 || companiesOf(state, civ.id).length === 1)) act(state, civ, { type: 'guard', company: best.id, on: true }, `Station ${best.name} against foreign agents.`);
  } else if (guards.length && !threatened && state.day - (civ.lastThreat || 0) > 365) {
    for (const k of guards) act(state, civ, { type: 'guard', company: k.id, on: false }, `Stand ${k.name} down.`);
  }

  // operations: occasionally, when solvent
  // a rival's Grand Ambition with works already standing is worth acting on every month
  const stake = (a) => a.anchors.length && (threatOf(a) >= 0.25 || a.anchors.some(x => x.done));
  const urgent = knownAmbitions(state, civ).some(stake);
  if (!urgent && rand(state, `aiops:${civ.id}`) > 0.2) return;
  const idle = companiesOf(state, civ.id).filter(k => !k.assignment && readyMembers(state, k).length);
  if (!idle.length) return;
  const others = state.civs.filter(c => c !== civ && state.provinces.some(p => p.owner === c.id && civ.knowledge[p.id] > 0));
  const METHOD = { intel: ['informants', 'watch'], knowledge: ['scholars', 'archives'], sabotage: ['labourers', 'night'], rescue: ['bribe', 'watch'], parley: ['envoys', 'favours'] };
  const tryOp = (k, target, kind, tech, extra = {}, stakes = false) => {
    const legal = legalEntry(state, civ, target.id).ok;
    const plan = {
      company: k.id, kind, target: target.id, tech: tech || null,
      cover: legal ? 'legal' : 'covert',
      method: METHOD[kind][legal ? 0 : 1], ...extra,
    };
    if (suspicionEstimate(state, civ, target.id, k.id).lo >= OPS.thresholds.investigated) return false;
    if (whyNotOp(state, civ, plan)) return false;
    // the same odds the player is shown; the age at stake justifies a long chance
    if (previewOp(state, civ, plan).some(st => st.chance < (stakes ? 0.2 : 0.35))) return false;
    const cost = opCost(state, k, kind, readyMembers(state, k).length); // upper bound: refusers stay home
    if (civ.stock.gold < cost.gold + (stakes ? 0 : 300)) return false; // no cushion kept back when the age is at stake
    const what = { intel: 'Investigate', knowledge: `Acquire ${tech} from`, sabotage: 'Sabotage the works of', rescue: 'Rescue our people from', parley: 'Open secret talks with' }[kind];
    return act(state, civ, { type: 'operation', ...plan }, `${what} ${target.short}.`).ok;
  };
  for (const k of idle) {
    // a rival's Grand Ambition whose works already stand: wreck them while they rise
    let struck = false;
    for (const a of knownAmbitions(state, civ)) {
      if (!stake(a)) continue;
      const site = a.anchors.map(n => state.provinces[n.prov]).find(p => p.owner === a.civ && sabotageTarget(state, p)?.anchor);
      if (site && tryOp(k, state.civs[a.civ], 'sabotage', null, { site: site.id }, true)) { struck = true; break; }
    }
    if (struck) continue;
    // our people in a foreign gaol with no ransom possible (war) or no gold for it
    const held = prisonersOf(state, civ.id).find(c => atWar(state, civ.id, c.heldBy) || civ.stock.gold < ransomCost(c) + 300);
    if (held && tryOp(k, state.civs[held.heldBy], 'rescue', null, { char: held.id })) continue;
    // quiet talks with a strong, unfriendly neighbour
    if (civ.known.diplomatic_corps) {
      const wary = others.filter(o => bordering(state, civ.id, o.id) && opinionOf(state, o, civ) < -10 && !((civ.pacts || {})[o.id] > state.day));
      if (wary.length && tryOp(k, wary[0], 'parley')) continue;
    }
    // knowledge first: a known secret whose prerequisites this realm meets
    let done = false;
    for (const t of others) {
      const techs = techsOnReport(state, civ, t.id).filter(id => !discoveryPrereq(civ, { tech: id }));
      if (techs.length && tryOp(k, t, 'knowledge', techs[0])) { done = true; break; }
    }
    if (done) continue;
    // then intelligence: enemies first, then neighbours with no or stale reports
    const stale = (t) => !civ.intel[t.id] || state.day - civ.intel[t.id].day > 2 * 365;
    // a court that suspects a rival of a dangerous art makes sure of it first (ORD-01)
    const first = investigateFirst(state, civ);
    const order = others.filter(t => stale(t) || t.id === first).sort((a, b) => ((b.id === first) - (a.id === first)) || (atWar(state, civ.id, b.id) - atWar(state, civ.id, a.id)) || (bordering(state, civ.id, b.id) - bordering(state, civ.id, a.id)));
    for (const t of order) if (tryOp(k, t, 'intel')) break;
  }
}
