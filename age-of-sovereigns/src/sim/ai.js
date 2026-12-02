// Basic sovereign AI (ch. 28, AI-01). It proposes typed actions, checks them with
// the same validators the player sees, scores them and executes through
// applyCommand — no hidden facts, no cheating, waiting is always an option.

import { FIELDS, TECHS, TRADITIONS, BUILDINGS, MILITARY, FRONTIER } from './data.js';
import {
  tick, applyCommand, settledProvinces, whyNotBuild, whyNotClaim, whyNotSettle,
  whyNotUpgrade, whyNotTradition, whyNotRecruit, whyNotClear, whyNotTrade, threatOdds, netFlow,
  workers, jobs, slotsUsed, slotCap, countType, marketRoom, charterSlots, has, findPath,
} from './sim.js';
import { TIERS } from './data.js';
import { rand } from './rng.js';
import {
  nodeView, choose, whyNotExpedition, knownSites, discoveryAvailable, PROFESSIONS, hireCost,
} from './sites.js';

export function advance(state) {
  tick(state);
  for (const exp of state.expeditions) {
    if (exp.decision && exp.phase === 'site' && state.civs[exp.civ].ai) autoDecide(state, exp);
  }
  if (state._aiQueue) {
    const q = state._aiQueue; delete state._aiQueue;
    for (const id of q) planCiv(state, state.civs[id]);
  }
}

// Expedition leader's judgement for AI realms (and delegated player parties):
// take the best known odds, avoid deadly options unless clearly better, withdraw when odds are poor.
export function autoDecide(state, exp) {
  const civ = state.civs[exp.civ];
  const view = nodeView(state, exp);
  if (view.choices) {
    const site = state.provinces[exp.site].site;
    if (site.sanctum !== 'intact') { choose(state, exp, 'document'); return; }
    const r = rand(state, 'ai:sanctum:' + civ.id);
    choose(state, exp, r < 0.6 ? 'recover' : r < 0.9 ? 'document' : 'seal');
    return;
  }
  const scored = view.options.filter(o => !o.why).map(o => ({
    o, s: o.chance - (o.ap.lethal ? 0.25 : 0) - (o.ap.id === 'advance' ? 0.35 : 0) - (o.ap.fail === 'injury' ? 0.05 : 0),
  })).sort((a, b) => b.s - a.s);
  if (!scored.length || scored[0].s < 0.25) { choose(state, exp, 'withdraw'); return; }
  const best = scored[0].o;
  choose(state, exp, best.ap.id, best.actor ? best.actor.id : null);
}

export function advanceDays(state, n) { for (let i = 0; i < n; i++) advance(state); }

function act(state, civ, cmd, reason) {
  const r = applyCommand(state, { civ: civ.id, ...cmd });
  if (r.ok) {
    civ.aiLog.push({ day: state.day, text: reason });
    if (civ.aiLog.length > 30) civ.aiLog.shift();
  }
  return r.ok;
}

const RESEARCH_PRIORITY = ['crop_rotation', 'surveying_tools', 'public_archives', 'refined_metallurgy', 'masonry', 'systematic_inquiry', 'folk_remedies', 'irrigation', 'frontier_law', 'road_building', 'deep_excavation', 'star_calendars', 'ruin_lore', 'mechanical_principles'];
const TRADITION_ORDER = [['expansion', 'adopt'], ['prosperity', 'adopt'], ['expansion', 0], ['expansion', 1], ['prosperity', 0], ['expansion', 2], ['prosperity', 1], ['prosperity', 2]];

export function planCiv(state, civ) {
  const lm = civ.lastMonth || { foodNeed: 25000, cgFulfil: 1 };
  const goldReserve = 150;
  const spare = (cost) => civ.stock.gold - (cost.gold || 0) >= goldReserve;

  // --- research: one project per idle field
  for (const f of FIELDS) {
    const r = civ.research[f];
    if (r.active || !r.offers.length) continue;
    const choice = [...r.offers].sort((a, b) => RESEARCH_PRIORITY.indexOf(a) - RESEARCH_PRIORITY.indexOf(b))[0];
    act(state, civ, { type: 'research', field: f, tech: choice }, `Research ${TECHS[choice].label}: best available ${f} offer.`);
  }
  // methods unlocked by research
  for (const p of settledProvinces(state, civ)) for (const b of p.settlement.buildings) {
    if (b.type === 'farm' && b.method === 'traditional' && has(civ, 'crop_rotation') && civ.stock.equipment > 80 && netFlow(civ, 'equipment') > 2)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'improved' }, `Switch a farm in ${p.name} to improved rotation.`);
    if (b.type === 'farm' && b.method === 'improved' && civ.stock.equipment < 20)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'traditional' }, `Revert a farm in ${p.name}: equipment is short.`);
    if (b.type === 'smithy' && b.method === 'traditional' && has(civ, 'refined_metallurgy'))
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'refined' }, `Adopt refined forging in ${p.name}.`);
  }

  // --- adventurers: spend attribute points, hire, mount expeditions, study discoveries
  planAdventurers(state, civ);

  // --- traditions
  for (const [fam, node] of TRADITION_ORDER) {
    if (!whyNotTradition(state, civ, fam, node)) {
      const label = node === 'adopt' ? TRADITIONS[fam].adopt.label : TRADITIONS[fam].nodes[node].label;
      act(state, civ, { type: 'tradition', family: fam, node }, `Adopt ${label} with spare Unity.`);
      break;
    }
  }

  // --- explorers: survey the nearest unsurveyed province
  for (const ex of state.explorers) {
    if (ex.civ !== civ.id || ex.task) continue;
    const target = nearestUnsurveyed(state, civ, ex.prov);
    if (target !== null) act(state, civ, { type: 'explore', explorer: ex.id, target }, `Send ${ex.name} to survey ${state.provinces[target].name}.`);
  }

  // --- food security
  const cover = civ.stock.food / Math.max(1, lm.foodNeed);
  if (cover < 2 && netFlow(civ, 'food') < 0) {
    const qty = Math.min(marketRoom(civ, 'food'), Math.floor(civ.stock.gold * 0.4 / 0.006));
    if (qty > 500 && !whyNotTrade(state, civ, 'food', qty)) act(state, civ, { type: 'trade', good: 'food', qty }, `Import ${qty} food: only ${cover.toFixed(1)} months of stock.`);
  }

  // --- materials the realm cannot produce: import while solvent
  for (const g of ['timber', 'stone', 'iron']) {
    if (civ.stock[g] < 60 && netFlow(civ, g) <= 0 && civ.stock.gold > 300) {
      const qty = Math.min(marketRoom(civ, g), 40);
      if (qty > 0 && !whyNotTrade(state, civ, g, qty)) act(state, civ, { type: 'trade', good: g, qty }, `Import ${qty} ${g}: stock is low and not growing.`);
    }
  }

  // --- construction: fill free slots where there are idle workers
  const need = buildNeeds(state, civ, lm);
  for (const p of settledProvinces(state, civ)) {
    const idle = workers(p) - jobs(p) - p.settlement.construction.reduce((s, c) => s + BUILDINGS[c.type].jobs, 0);
    if (slotsUsed(p) >= TIERS[p.settlement.tier].slots || idle < 250) continue;
    const options = Object.keys(BUILDINGS)
      .map(t => ({ t, score: need[t] + (p.id === civ.capital && (t === 'temple' || t === 'library') ? 0.2 : 0) }))
      .filter(o => o.score > 0 && !whyNotBuild(state, civ, p, o.t) && spare(BUILDINGS[o.t].cost))
      .sort((a, b) => b.score - a.score);
    if (options.length) {
      const o = options[0];
      if (act(state, civ, { type: 'build', prov: p.id, building: o.t }, `Build ${BUILDINGS[o.t].label} in ${p.name} (${idle} idle workers; need score ${o.score.toFixed(1)}).`)) need[o.t] *= 0.5;
    }
  }
  for (const p of settledProvinces(state, civ)) {
    const next = TIERS[p.settlement.tier + 1];
    if (next && !whyNotUpgrade(state, civ, p) && spare(next.cost) && slotsUsed(p) >= TIERS[p.settlement.tier].slots - 1)
      act(state, civ, { type: 'upgrade', prov: p.id }, `Promote ${p.name} to ${next.name}.`);
  }

  // --- expansion
  if (civ.charters.length < charterSlots(civ)) {
    const cands = state.provinces.filter(p => !whyNotClaim(state, civ, p))
      .map(p => ({ p, v: provinceValue(state, civ, p) })).sort((a, b) => b.v - a.v);
    if (cands.length) act(state, civ, { type: 'claim', prov: cands[0].p.id }, `Charter ${cands[0].p.name} (value ${cands[0].v.toFixed(1)}).`);
  }
  for (const p of state.provinces) {
    if (p.owner === civ.id && !p.settlement && !whyNotSettle(state, civ, p) && spare({ gold: 60 }) && provinceValue(state, civ, p) >= 3) {
      act(state, civ, { type: 'settle', prov: p.id }, `Found a village in ${p.name}.`);
      break;
    }
  }

  // --- local threats: only attack with good odds
  for (const p of state.provinces) {
    if (!p.threat || civ.knowledge[p.id] < 2) continue;
    const send = Math.min(civ.troops - 200, Math.round(p.threat.strength * 3.2 / 50) * 50);
    if (send < 100) continue;
    if (threatOdds(civ, send, p.threat.strength) >= 0.7 && !whyNotClear(state, civ, p, send))
      act(state, civ, { type: 'clear', prov: p.id, troops: send }, `Send ${send} troops against the threat in ${p.name}.`);
  }

  // --- army size
  const wantTroops = 800 + 150 * settledProvinces(state, civ).length;
  if (civ.troops + civ.troopsAway < wantTroops && civ.stock.equipment > 60 && spare(MILITARY.recruitCost) && !whyNotRecruit(state, civ))
    act(state, civ, { type: 'recruit' }, `Recruit ${MILITARY.recruitBatch}: army below ${wantTroops}.`);

  // --- solvency: sell surplus when gold is low
  if (civ.stock.gold < 120 && netFlow(civ, 'gold') < 0) {
    if (cover > 8) {
      const qty = Math.min(marketRoom(civ, 'food'), Math.floor((cover - 6) * lm.foodNeed));
      if (qty > 1000) act(state, civ, { type: 'trade', good: 'food', qty: -qty }, `Sell ${qty} surplus food to stay solvent.`);
    }
    for (const g of ['stone', 'iron', 'timber']) {
      if (civ.stock[g] > 250) {
        const qty = Math.min(marketRoom(civ, g), Math.floor(civ.stock[g] - 200));
        if (qty > 0) act(state, civ, { type: 'trade', good: g, qty: -qty }, `Sell ${qty} ${g} to stay solvent.`);
      }
    }
  }
}

function buildNeeds(state, civ, lm) {
  const n = (r) => netFlow(civ, r);
  const need = { farm: 0.4, forest: 0, quarry: 0, mine: 0, smithy: 0, workshop: 0, temple: 0, library: 0 };
  if (n('food') < lm.foodNeed * 0.05 || civ.stock.food < lm.foodNeed * 4) need.farm = 3;
  if (n('timber') < 10 || civ.stock.timber < 100) need.forest = 2.2;
  if (n('stone') < 6 || civ.stock.stone < 120) need.quarry = 1.4;
  if (n('iron') < 6 || civ.stock.iron < 60) need.mine = 1.6;
  if (n('equipment') < 3 || civ.stock.equipment < 60) need.smithy = 1.2;
  if ((lm.cgFulfil ?? 1) < 1 || n('civgoods') < 4) need.workshop = 2;
  need.temple = 0.9; need.library = 0.6;
  return need;
}

function provinceValue(state, civ, p) {
  let v = 1;
  v += Math.min(4, slotCap(state, civ, p, 'farm')) * 0.7;
  v += slotCap(state, civ, p, 'mine') * 1.2;
  v += Math.min(2, slotCap(state, civ, p, 'quarry')) * 0.4 + Math.min(2, slotCap(state, civ, p, 'forest')) * 0.4;
  if (p.river) v += 0.5;
  return v;
}

function nearestUnsurveyed(state, civ, from) {
  const seen = new Set([from]); const q = [from];
  if (civ.knowledge[from] < 2) return from;
  const deep = has(civ, 'deep_excavation');
  for (let i = 0; i < q.length; i++) {
    for (const n of state.provinces[q[i]].neighbors) {
      if (seen.has(n)) continue; seen.add(n); q.push(n);
      const p = state.provinces[n];
      if (civ.knowledge[n] < 2) return n;
      if (deep && !civ.deepSurveyed[n] && (p.terrain === 'hills' || p.terrain === 'mountains') && (p.owner === civ.id || p.owner === null)) return n;
    }
  }
  return null;
}

function planAdventurers(state, civ) {
  const roster = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead');
  for (const c of roster) {
    while (c.attrPoints > 0) {
      const a = PROFESSIONS[c.profession].attrs.find(x => c.attrs[x] < 20);
      if (!a) break;
      applyCommand(state, { civ: civ.id, type: 'train', char: c.id, attr: a });
    }
  }
  // discovered research opportunities take priority in their field
  for (const d of civ.discoveries || []) {
    if (discoveryAvailable(state, civ, d)) act(state, civ, { type: 'researchDiscovery', tech: d.tech }, `Study the discovery: ${d.tech}.`);
  }
  // hire to cover missing professions
  if (roster.length < 5 && civ.stock.gold > 350 && civ.hall && civ.hall.length) {
    const have = new Set(roster.map(c => c.profession));
    const idx = civ.hall.findIndex(c => !have.has(c.profession));
    if (idx >= 0 && civ.stock.gold - hireCost(civ.hall[idx]) > 300) act(state, civ, { type: 'hire', index: idx }, `Hire ${civ.hall[idx].name}, a ${civ.hall[idx].profession}.`);
  }
  // one expedition at a time
  if (state.expeditions.some(e => e.civ === civ.id && e.phase !== 'done')) return;
  const ready = roster.filter(c => c.status === 'home' && c.health === 'healthy');
  if (ready.length < 2 || civ.stock.gold < 200) return;
  const members = ready.sort((a, b) => b.level - a.level).slice(0, 4).map(c => c.id);
  const sites = knownSites(state, civ).filter(p => !whyNotExpedition(state, civ, p.id, members, 'balanced'))
    .sort((a, b) => (findPath(state, civ.capital, a.id)?.length || 99) - (findPath(state, civ.capital, b.id)?.length || 99));
  if (sites.length) act(state, civ, { type: 'expedition', site: sites[0].id, members, policy: 'balanced' }, `Send an expedition to the ruin at ${sites[0].name}.`);
}
