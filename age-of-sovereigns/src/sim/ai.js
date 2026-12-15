// Basic sovereign AI (ch. 28, AI-01). It proposes typed actions, checks them with
// the same validators the player sees, scores them and executes through
// applyCommand — no hidden facts, no cheating, waiting is always an option.

import { aiSchools } from './schools.js'; // MSC-01
import { shortage } from './supply.js';
import { WATER } from './water.js';
import { whyNotLevy } from './money.js';
import { aiGovernment } from './government.js';
import { aiPolitics } from './politics.js';
import { anomaliesLeft } from './decisions.js';
import { FIELDS, SCHOLARS, TECHS, TRADITIONS, BUILDINGS, MILITARY, FRONTIER, ECON, techCost } from './data.js';
import {
  tick, applyCommand, settledProvinces, whyNotBuild, whyNotClaim, whyNotSettle,
  whyNotUpgrade, whyNotTradition, whyNotRecruit, whyNotClear, whyNotTrade, threatOdds, netFlow,
  workers, jobs, slotsUsed, slotCap, countType, whyNotMethod, marketRoom, charterSlots, has, findPath, threatStrength,
  whyNotCompanyExpedition, discoveryPrereq, ownedProvinces, housingCap, staffing,
} from './sim.js';
import { companiesOf, readyMembers, activeMembers } from './ops.js';
import { TIERS, OPS } from './data.js';
import { rand } from './rng.js';
import {
  nodeView, choose, knownSites, discoveryAvailable, PROFESSIONS, hireCost,
} from './sites.js';
import { aiPickTalent } from './talents.js';
import { whyNotLaw, permits } from './paths.js';
import { stageOf, envOf, methodEnvOk } from './env.js';
import { planWar, fleetOrders } from './ai_war.js';
import { expeditionReserve } from './mind.js'; // LIS-01
import { planOps } from './ai_ops.js';
import { warsOf, whyNotDisband } from './war.js';
import { aiAmbition, aiJoinCoalition, precursorKnown, ambitionOf } from './ambition.js';
import { aiCrisis } from './crisis.js';
import { aiVigil, aiWorldCrisis, crisisTechs, worldCrisis } from './reckoning.js';
import { aiSecrecy } from './diffusion.js';
import { aiInstitutions } from './institutions.js';
import { aiCredit } from './credit.js';
import { whyNotDirect, directable, studyCost, focusOf } from './knowledge.js';
import { aiAscension } from './ascension.js';
import { BRANCHES } from './data.js';
import { aiCommanders } from './command.js';
import { linkOf, linkLevel, linkCost, whyNotBuildLink, promotionLink, linkUpkeep } from './links.js';
import { lessonTechs, aiDoctrine } from './doctrine.js';
import { aiOrder, counterPriority } from './order.js';
import { aiUnions } from './unions.js';
import { aiMatch } from './dynasty.js';
import { aiFaith } from './faith.js';
import { aiRegions } from './regions.js';
import { rosterOf, aiMortal } from './mortal.js';
import { aiTraining } from './training.js';
import { missingCaps, capsOf } from './capabilities.js';
import { aiLand, designationWeight } from './land.js';
import { autoVoyage, aiVoyageChoice, chartTargets, whyNotChartSea, seaRoute } from './voyages.js';
import { accordHooks } from './diplo.js';
import { aiSituations } from './situations.js';
import { storyBuilds } from './origins.js';

export function advance(state) {
  tick(state);
  for (const exp of state.expeditions) {
    if (exp.decision && exp.phase === 'site' && state.civs[exp.civ].ai) autoDecide(state, exp);
  }
  for (const v of state.voyages || []) if (v.decision && v.phase === 'sea' && state.civs[v.civ].ai) autoVoyage(state, v); // VOY-01
  if (state.day % 7 === 3 && (state.fleets || []).length) for (const c of state.civs) if (c.ai && !c.fallen && state.fleets.some(f => f.civ === c.id)) fleetOrders(state, c);
  if (state._aiQueue) {
    const q = state._aiQueue; delete state._aiQueue;
    for (const id of q) if (!state.civs[id].fallen) planCiv(state, state.civs[id]); // LATE-01: a conquered realm makes no plans
    for (const c of state.civs) if (!c.ai && c.autoTrain) autoTrain(state, c);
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

const RESEARCH_PRIORITY = ['crop_rotation', 'surveying_tools', 'public_archives', 'ironworking', 'refined_metallurgy', 'masonry', 'systematic_inquiry', 'folk_remedies', 'horse_breeding', 'irrigation', 'frontier_law', 'road_building', 'deep_excavation', 'star_calendars', 'ruin_lore', 'mechanical_principles',
  'civil_service', 'census_rolls', 'water_mills', 'guild_charters', 'cartography', 'fortification', 'diplomatic_corps', 'astronomy', 'poor_relief',
  'imperial_administration', 'logistics', 'arcane_theory', 'crystal_lore', 'longbows', 'steel_making', 'professional_regiments', 'warding_circles', 'siege_engineering', 'plate_armour',
  'navigation', 'field_surgery', 'liturgy', 'haruspicy', 'clockwork', 'elemental_binding', 'grave_wardens', 'herbalism', 'consecration', 'automata', 'sacred_orders', 'veil_studies', 'stormcalling', 'planar_paths', 'living_timber',
  'selective_breeding', 'comparative_anatomy', 'mechanized_agriculture', 'public_health', 'draconic_anatomy', 'biomancy', 'enchanted_machinery', 'flight_harness', 'dragon_husbandry', 'draconic_communion', 'draconic_binding', 'dragon_rider_orders'];
// Which two fields each court focuses its scholars on, in order of preference. A field with nothing
// left to study gives way to the next, so scholars go where there is work.
const FOCUS_LEAN = {
  conventional: ['society', 'engineering', 'nature', 'supernatural'],
  martial: ['engineering', 'society', 'nature', 'supernatural'],
  industrial: ['engineering', 'nature', 'society', 'supernatural'],
  verdant: ['supernatural', 'nature', 'society', 'engineering'],
  deathly: ['supernatural', 'society', 'engineering', 'nature'],
};
function focusWish(state, civ) {
  const order = FOCUS_LEAN[civ.path] || FOCUS_LEAN.conventional;
  const idle = (f) => { const r = civ.research[f]; return !r.active && !r.offers.length && !directable(state, civ, f).length && !(civ.discoveries || []).some(d => TECHS[d.tech].field === f); };
  const busy = order.filter(f => !idle(f));
  return [...busy, ...order.filter(f => !busy.includes(f))].slice(0, SCHOLARS.focus);
}
const TRADITION_ORDER = [['expansion', 'adopt'], ['prosperity', 'adopt'], ['expansion', 0], ['expansion', 1], ['prosperity', 0], ['expansion', 2], ['prosperity', 1], ['prosperity', 2]];
// after the first two families each court leans toward its identity (vertical slice families)
const FAMILY_LEAN = {
  conventional: ['diplomacy', 'scholarship', 'devotion', 'harmony', 'discovery', 'ingenuity', 'martial'], martial: ['martial', 'devotion', 'discovery', 'harmony', 'ingenuity', 'diplomacy', 'scholarship'],
  industrial: ['ingenuity', 'discovery', 'scholarship', 'diplomacy', 'harmony', 'martial', 'devotion'], verdant: ['harmony', 'devotion', 'discovery', 'scholarship', 'diplomacy', 'martial', 'ingenuity'],
  deathly: ['discovery', 'scholarship', 'harmony', 'diplomacy', 'ingenuity', 'martial', 'devotion'],
};
function traditionOrder(civ) {
  const fams = FAMILY_LEAN[civ.path || 'conventional'] || FAMILY_LEAN.conventional;
  return [...TRADITION_ORDER, ...fams.flatMap(f => [[f, 'adopt'], [f, 0], [f, 1], [f, 2]])];
}

// UX-02: the domains a player may delegate to the administration. The same plan the AI courts
// follow runs for the player's realm each month, but only the sections whose domain is set to
// Auto; court, war, diplomacy and operations are never delegated.
import { DOMAINS, MANDATE } from './data.js';
export { DOMAINS };
export const delegated = (civ) => !civ.ai && civ.delegate && Object.values(civ.delegate).some(Boolean);
export function planCiv(state, civ) {
  // an AI court plans everything; a player's administration only what was delegated to it
  const gate = civ.ai ? null : (civ.delegate || {});
  const on = (d) => !gate || !!gate[d];
  const lm = civ.lastMonth || { foodNeed: 25000, cgFulfil: 1 };

  // --- research: the scholars split by what the realm is becoming (v1.8 four fields), then one project per idle field
  if (on('research')) {
  const wish = focusWish(state, civ), cur = focusOf(civ);
  for (const f of [...cur]) if (!wish.includes(f)) act(state, civ, { type: 'focus', field: f }, `Take the focus off ${f}.`);
  for (const f of wish) if (!focusOf(civ).includes(f)) act(state, civ, { type: 'focus', field: f }, `Focus the scholars on ${f}.`);
  for (const f of FIELDS) {
    const r = civ.research[f];
    if (r.active) continue;
    // a discovery from the ruins takes the idle field first (rare knowledge, the road to the Grand Ambitions)
    const shunned = (id) => (BRANCH_AVOID[civ.path || 'conventional'] || []).includes(TECHS[id]?.branch);
    const d = (civ.discoveries || []).find(x => TECHS[x.tech].field === f && !shunned(x.tech) && discoveryAvailable(state, civ, x) && !discoveryPrereq(civ, x));
    if (d && act(state, civ, { type: 'researchDiscovery', tech: d.tech }, `Study the discovery: ${TECHS[d.tech].label}.`)) continue;
    // what the age's crisis demands is pursued deliberately when chance does not offer it (EKP directed research)
    const urgent = crisisTechs(state).find(id => TECHS[id]?.field === f && !r.offers.includes(id) && !whyNotDirect(state, civ, f, id));
    if (urgent && act(state, civ, { type: 'directResearch', field: f, tech: urgent }, `Pursue ${TECHS[urgent].label} deliberately: the crisis demands it.`)) continue;
    // a realm on a path seeks out its keystones when chance withholds them (after its first years)
    // (not while a world crisis rages: then the gold and the scholars go to the crisis)
    const wc = worldCrisis(state), calm = !wc || wc.stage === 'ended';
    const keys = calm ? PATH_KEYS[civ.path] : null;
    if (keys && state.day > PATH_KEY_AFTER && !r.offers.some(id => keys.includes(id))) {
      const key = keys.find(id => TECHS[id]?.field === f && !whyNotDirect(state, civ, f, id));
      if (key && civ.stock.gold > 50 && act(state, civ, { type: 'directResearch', field: f, tech: key }, `Pursue ${TECHS[key].label} deliberately: the realm's path depends on it.`)) continue;
    }
    if (!r.offers.length) continue;
    const prio = [...crisisTechs(state), ...(calm && PATH_KEYS[civ.path] || []), ...lessonTechs(state, civ), ...counterPriority(state, civ), ...researchPriority(civ)];
    // knowledge recovered from the ruins comes first: it is rare and opens the Grand Ambitions
    const rank = (id) => { if (TECHS[id]?.discovered) return -1; const i = prio.indexOf(id); return i < 0 ? 99 : i; };
    // a long study counts against its rank: one deep project must not hold a field for decades
    const score = (id) => rank(id) + studyCost(civ, id) / 300;
    const shun = (id) => (BRANCH_AVOID[civ.path || 'conventional'] || []).includes(TECHS[id]?.branch);
    // a branch against the realm's identity is set aside, not studied (EKP)
    for (let i = 0; i < 30 && r.offers.some(shun); i++) { const x = r.offers.find(shun); act(state, civ, { type: 'shelve', field: f, tech: x }, `Set aside ${TECHS[x].label}: the realm will not study ${BRANCHES[TECHS[x].branch].label}.`); }
    if (!r.offers.length) continue;
    const fair = r.offers.filter(id => !shun(id));
    // only shunned branches on offer: pursue something else deliberately rather than stray from the realm's identity
    if (!fair.length) {
      const alt = directable(state, civ, f).filter(id => !shun(id)).sort((a, b) => score(a) - score(b))[0];
      if (alt && civ.stock.gold > 0 && act(state, civ, { type: 'directResearch', field: f, tech: alt }, `Pursue ${TECHS[alt].label} deliberately: the realm will not study ${BRANCHES[TECHS[r.offers[0]].branch].label}.`)) continue;
    }
    if (!fair.length) continue; // nothing but shunned study left: the field turns to investigation instead
    const choice = [...fair].sort((a, b) => score(a) - score(b))[0];
    act(state, civ, { type: 'research', field: f, tech: choice }, `Research ${TECHS[choice].label}: best available ${f} offer.`);
  }
  }
  // methods unlocked by research
  if (on('construction')) for (const p of settledProvinces(state, civ)) for (const b of p.settlement.buildings) {
    if (b.type === 'farm' && b.method === 'traditional' && has(civ, 'crop_rotation') && civ.stock.equipment > 80 && netFlow(civ, 'equipment') > 2)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'improved' }, `Switch a farm in ${p.name} to improved rotation.`);
    if (b.type === 'farm' && b.method === 'improved' && civ.stock.equipment < 20)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'traditional' }, `Revert a farm in ${p.name}: equipment is short.`);
    if (b.type === 'smithy' && b.method === 'traditional' && has(civ, 'refined_metallurgy'))
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'refined' }, `Adopt refined forging in ${p.name}.`);
    if (b.type === 'smithy' && b.method !== 'steel' && has(civ, 'steel_making') && BUILDINGS.smithy.methods.steel && civ.stock.iron > 60)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'steel' }, `Forge steel in ${p.name}.`);
    if (b.type === 'workshop' && b.method === 'traditional' && has(civ, 'water_mills') && BUILDINGS.workshop.methods.milled)
      act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method: 'milled' }, `Mill-driven crafts in ${p.name}.`);
    pathMethods(state, civ, p, b);
  }
  if (gate) { planDelegatedRest(state, civ, on, lm); return; }
  pathPolicies(state, civ);
  aiGovernment(state, civ, act);
  aiPolitics(state, civ, act); // GOV-01
  aiOrder(state, civ, act); // ORD-01: answer what the court fears and wants abroad
  aiSituations(state, civ, act); // ORD-01: demands, coalitions, guarantees, inspections
  aiUnions(state, civ, act, accordHooks); // ASP-7: federations, vassals, leagues
  aiMatch(state, civ, act, accordHooks); // ASP-7: a royal match abroad
  aiFaith(state, civ, act, accordHooks); // ASP-8: faith policy, accepted cultures, reformations
  if (civ.ai) aiRegions(state, civ, act); // ASP-12: regional capitals and governors
  if (civ.ai) aiLand(state, civ, act, (p, t) => slotCap(state, civ, p, t)); // LGS-01: towns' callings, clearing the land

  // --- adventurers: spend attribute points, hire, mount expeditions, study discoveries
  planAdventurers(state, civ);

  // --- ascension, once the realm has walked a road (EKP)
  aiAscension(state, civ, act);

  // --- traditions
  // the later families wait while an ambition needs the Unity
  // (Unity is saved for a Grand Ambition unless one is under way or the pool is nearly full)
  const later = civ.unity >= 800 || (ambitionOf(state, civ.id) && civ.unity >= 150);
  for (const [fam, node] of traditionOrder(civ)) {
    // a martial court's own family is part of its core, like expansion and prosperity
    if (!later && !['expansion', 'prosperity', ...(civ.path === 'martial' ? ['martial'] : [])].includes(fam)) break;
    if (!whyNotTradition(state, civ, fam, node)) {
      const label = node === 'adopt' ? TRADITIONS[fam].adopt.label : TRADITIONS[fam].nodes[node].label;
      act(state, civ, { type: 'tradition', family: fam, node }, `Adopt ${label} with spare Unity.`);
      break;
    }
  }

  const { cover } = planRealm(state, civ, () => true, lm);
  aiSecrecy(state, civ, act);
  aiInstitutions(state, civ, act);
  aiCommanders(state, civ);
  aiDoctrine(state, civ);

  planForces(state, civ, () => true);

  // --- war, peace and diplomacy (Prototype D)
  planWar(state, civ);

  // --- adventuring companies and special operations (OPS-01)
  planOps(state, civ);
  aiAmbition(state, civ);
  aiCrisis(state, civ);
  aiVigil(state, civ, act);
  aiWorldCrisis(state, civ);
  aiJoinCoalition(state, civ);

  planSolvency(state, civ, () => true, lm, cover);
}

// the realm's own housekeeping: surveyors, food, materials, land, money, people and building
// Review: a player's council works within the ruler's mandate (priority, budget, reserve, approval).
// AI courts have no mandate: their plan is exactly what it was.
function mandateOf(civ) { return civ.ai ? null : { ...MANDATE.defaults, ...(civ.mandate || {}) }; }
export function mandateIncome(civ) {
  const f = civ.lastLedger?.flows.gold || {};
  return Math.max(0, ['taxes', 'exports', 'sea trade'].reduce((s, k) => s + Math.max(0, f[k] || 0), 0));
}
// a great work waits for the ruler's seal: kept as a proposal, answered in Administration
function propose(state, civ, cmd, reason, gold) {
  const key = JSON.stringify(cmd);
  const list = (civ.proposals ||= []);
  if (list.some(x => x.key === key) || list.length >= MANDATE.proposals) return false;
  civ.nextProposal = (civ.nextProposal || 0) + 1;
  list.push({ id: civ.nextProposal, key, cmd, text: reason, gold, day: state.day });
  return true;
}
function planRealm(state, civ, on, lm) {
  const mand = mandateOf(civ);
  const goldReserve = mand ? mand.reserve : 150;
  const g0 = civ.stock.gold, cap = mand && mand.budget != null ? mand.budget * mandateIncome(civ) : Infinity;
  if (mand) civ.proposals = (civ.proposals || []).filter(x => state.day - x.day < MANDATE.expires);
  const spare = (cost) => civ.stock.gold - (cost.gold || 0) >= goldReserve && (g0 - civ.stock.gold) + (cost.gold || 0) <= cap + 1e-9;
  const works = (cmd, reason, gold) => mand?.approve && gold >= MANDATE.major ? propose(state, civ, cmd, reason, gold) : act(state, civ, cmd, reason);
  // --- explorers: survey the nearest unsurveyed province
  if (on('exploration')) for (const ex of state.explorers) {
    if (ex.civ !== civ.id || ex.task) continue;
    // an opening story that asks for a survey sends the first idle explorer there
    const st = civ.story, goal = st && !st.finished && st.target != null && (civ.knowledge[st.target] || 0) < 2 ? st.target : null;
    if (goal !== null && !state.explorers.some(e => e.civ === civ.id && e.task?.target === goal)
      && act(state, civ, { type: 'explore', explorer: ex.id, target: goal }, `Send ${ex.name} to survey ${state.provinces[goal].name}, as the old story asks.`)) continue;
    const target = nearestUnsurveyed(state, civ, ex.prov);
    // land first: the surveyors take ship to chart a sea (the open ocean first) once the land in
    // reach is surveyed, or when another group is already at work on land
    const landBusy = state.explorers.some(e => e.civ === civ.id && e !== ex && e.task && e.task.type !== 'chart');
    if (target === null || landBusy) {
      const seas = chartTargets(state, civ).filter(z => !whyNotChartSea(state, civ, z.id));
      if (seas.length && (target === null || rand(state, 'ai:chart:' + civ.id) < 0.5)) {
        const sea = seas.map(z => ({ z, d: seaRoute(state, civ, z.id, { goalUncharted: true }).days - (z.ocean ? 20 : 0) })).sort((a, b) => a.d - b.d || a.z.id - b.z.id)[0];
        if (act(state, civ, { type: 'chartSea', explorer: ex.id, sea: sea.z.id }, `Send ${ex.name} to chart ${sea.z.name}.`)) continue;
      }
    }
    if (target !== null) act(state, civ, { type: 'explore', explorer: ex.id, target }, `Send ${ex.name} to survey ${state.provinces[target].name}.`);
  }

  // --- food security
  const cover = civ.stock.food / Math.max(1, lm.foodNeed);
  if (on('relief') && cover < 2 && netFlow(civ, 'food') < 0) {
    const qty = Math.min(marketRoom(civ, 'food'), Math.floor(civ.stock.gold * 0.4 / 0.006));
    if (qty > 500 && !whyNotTrade(state, civ, 'food', qty)) act(state, civ, { type: 'trade', good: 'food', qty }, `Import ${qty} food: only ${cover.toFixed(1)} months of stock.`);
  }

  // --- materials the realm cannot produce: import while solvent
  const usesCoal = settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'factory' || (b.type === 'mine' && b.method === 'coke')));
  if (on('trade')) for (const g of usesCoal ? ['timber', 'stone', 'iron', 'coal'] : ['timber', 'stone', 'iron']) {
    if (civ.stock[g] < 60 && netFlow(civ, g) <= 0 && civ.stock.gold > 220) {
      const qty = Math.min(marketRoom(civ, g), 40);
      if (qty > 0 && !whyNotTrade(state, civ, g, qty)) act(state, civ, { type: 'trade', good: g, qty }, `Import ${qty} ${g}: stock is low and not growing.`);
    }
  }

  // --- an army without arms: the forges want iron, and an empty armoury is filled from the market
  const eqNeed = lm.eqNeed || 0;
  if (on('trade') && eqNeed > 0 && civ.stock.equipment < eqNeed * 3) {
    if (civ.stock.iron < 30 && civ.stock.gold > 120) {
      const qty = Math.min(marketRoom(civ, 'iron'), 30, Math.floor((civ.stock.gold - 100) / 3.5));
      if (qty > 0 && !whyNotTrade(state, civ, 'iron', qty)) act(state, civ, { type: 'trade', good: 'iron', qty }, `Import ${qty} iron: the armoury is running low.`);
    }
    if (civ.stock.equipment < eqNeed && civ.stock.iron < 10 && (civ.readiness ?? 1) < 0.6 && civ.stock.gold > 200) {
      const qty = Math.min(marketRoom(civ, 'equipment'), Math.ceil(eqNeed / 2), Math.floor((civ.stock.gold - 150) / 8));
      if (qty > 0 && !whyNotTrade(state, civ, 'equipment', qty)) act(state, civ, { type: 'trade', good: 'equipment', qty }, `Buy ${qty} equipment: the soldiers stand without arms.`);
    }
  }

  // --- expansion
  // a new charter raises administration; only a court with a surplus (or savings) takes on more land
  if (on('settlement') && civ.charters.length < charterSlots(civ) && (monthlySurplus(civ) > 3 || civ.stock.gold > 500)) {
    const cands = state.provinces.filter(p => !whyNotClaim(state, civ, p))
      .map(p => ({ p, v: provinceValue(state, civ, p) })).sort((a, b) => b.v - a.v);
    if (cands.length) act(state, civ, { type: 'claim', prov: cands[0].p.id }, `Charter ${cands[0].p.name} (value ${cands[0].v.toFixed(1)}).`);
  }
  // settlers come from the largest town, often the granary: wait while food is falling and short
  const foodOk = netFlow(civ, 'food') > 0 || civ.stock.food > lm.foodNeed * 6;
  if (on('settlement')) for (const p of state.provinces) {
    if (foodOk && p.owner === civ.id && !p.settlement && !whyNotSettle(state, civ, p) && spare({ gold: 60 }) && provinceValue(state, civ, p) >= 3) {
      act(state, civ, { type: 'settle', prov: p.id }, `Found a village in ${p.name}.`);
      break;
    }
  }

  // keep the materials for the next village in reserve while frontier land waits
  const frontierPending = civ.charters.length > 0 || state.provinces.some(p => p.owner === civ.id && !p.settlement);
  const reserve = frontierPending ? FRONTIER.settleCost : {};
  const spareBuild = (cost) => spare(cost) && Object.entries(cost).every(([k, v]) => k === 'gold' || (civ.stock[k] || 0) - v >= (reserve[k] || 0));
  // --- construction: fill free slots where there are idle workers
  const need = buildNeeds(state, civ, lm);
  if (mand) for (const [t, w] of Object.entries(MANDATE.focus[mand.focus]?.weight || {})) if (need[t] > 0) need[t] *= w;
  if (on('construction')) makeRoomForPath(state, civ, need);
  if (on('relief')) relieveFamine(state, civ, lm, act);
  if (civ.ai && on('construction')) freeHands(state, civ, lm, act); // fields past need leave the forges empty
  if (civ.ai && on('construction')) makeRoomForMine(state, civ, lm, act); // a ruler's own buildings are not pulled down for them: the council warns instead
  // hands: the town's own idle workers, plus idle workers elsewhere in the realm who will move
  // in for the work (people follow work) as far as the town can house them
  const sprov = settledProvinces(state, civ);
  const idleOf = (p) => Math.max(0, workers(p) - jobs(p) - p.settlement.construction.reduce((s, c) => s + BUILDINGS[c.type].jobs, 0));
  let pool = sprov.reduce((s, p) => s + idleOf(p), 0);
  // NOD-01: an empty treasury at war taps the townsfolk's savings (once a year at most)
  const warNow = state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id)));
  if (on('finance')) aiCredit(state, civ, act, warNow); // NOD-01: borrow from townsfolk and institutions before levying them
  if (on('finance') && civ.stock.gold < 60 && warNow && !whyNotLevy(state, civ))
    act(state, civ, { type: 'levy' }, 'Levy the townsfolk\'s savings: the treasury is empty in wartime.');
  // NOD-01: with many idle hands and gold to spare the court pays for carts and land grants
  const wantMob = pool > 2500 && civ.stock.gold > 300 && sprov.length > 1 ? 'directed' : 'free';
  if (on('settlement') && (civ.mobility || 'free') !== wantMob && civ.mobility !== 'bound') act(state, civ, { type: 'setMobility', value: wantMob }, wantMob === 'directed' ? `Direct settlement: ${Math.round(pool)} idle hands while towns lack workers.` : 'Let people move freely again.');
  // NOD-01: hungry realms admit no one; realms short of hands welcome newcomers
  const fed = civ.lastMonth?.foodFulfil ?? 1;
  const vac = sprov.reduce((s, p) => s + Math.max(0, jobs(p) - workers(p)), 0);
  const wantAdm = fed < 0.85 ? 'closed' : (fed >= 1 && vac > 1500 && pool < 500 ? 'open' : 'capacity');
  if (on('settlement') && (civ.admission || 'capacity') !== wantAdm) act(state, civ, { type: 'setAdmission', value: wantAdm }, wantAdm === 'closed' ? 'Admit no one: we cannot feed our own.' : wantAdm === 'open' ? `Welcome newcomers: ${Math.round(vac)} places wait for workers.` : 'Admit newcomers within our towns\' capacity.');
  if (on('construction')) for (const p of sprov) {
    const own = idleOf(p);
    const room = Math.max(0, housingCap(p) - p.pop.civilians) * ECON.workerShare;
    const idle = Math.floor(own + Math.min(pool - own, room));
    const thirsty = localWater(p, 'well') > 0; // wells and cisterns serve unstaffed: a thirsty town digs one anyway
    if ((slotsUsed(p) >= TIERS[p.settlement.tier].slots && !thirsty) || (idle < 100 && !thirsty)) continue;
    const options = Object.keys(BUILDINGS)
      .filter(t => (slotsUsed(p) < TIERS[p.settlement.tier].slots || BUILDINGS[t].free) && ((t === 'well' && thirsty) || idle >= BUILDINGS[t].jobs * (BUILDINGS[t].path ? 0.25 : BUILDINGS[t].special ? 0.6 : 0.9))) // staff what is built: an empty building only costs upkeep
      // (a path institution draws its hands from humbler work: staffing is shared, and it makes more with them)
      .map(t => ({ t, score: (need[t] || 0) * (1 + 0.3 * designationWeight(p, t)) + (p.id === civ.capital && (t === 'temple' || t === 'library') ? 0.2 : 0) + localFood(civ, p, t) + localWater(p, t) })) // LGS-01: a town's calling steers what it builds
      .filter(o => o.score > 0 && !whyNotBuild(state, civ, p, o.t) && spareBuild(BUILDINGS[o.t].cost))
      .sort((a, b) => b.score - a.score);
    if (options.length) {
      const o = options[0];
      if (works({ type: 'build', prov: p.id, building: o.t }, `Build ${BUILDINGS[o.t].label} in ${p.name} (${idle} idle workers; need score ${o.score.toFixed(1)}).`, BUILDINGS[o.t].cost.gold || 0)) { need[o.t] *= 0.5; pool = Math.max(0, pool - BUILDINGS[o.t].jobs); }
    }
  }
  if (on('construction')) for (const p of settledProvinces(state, civ)) {
    const next = TIERS[p.settlement.tier + 1];
    if (next && !whyNotUpgrade(state, civ, p) && spareBuild(next.cost) && slotsUsed(p) >= TIERS[p.settlement.tier].slots - 1)
      works({ type: 'upgrade', prov: p.id }, `Promote ${p.name} to ${next.name}.`, Math.max(MANDATE.major, next.cost.gold || 0));
  }
  if (on('construction')) planLinks(state, civ, spareBuild, !!(mand && MANDATE.focus[mand.focus]?.roads));
  return { spareBuild, cover };
}
// local threats and the size of the standing army
function planForces(state, civ, on) {
  const spare = (cost) => civ.stock.gold - (cost.gold || 0) >= 150;
  // --- local threats: only attack with good odds; those menacing our towns first, accepting more risk
  const menace = (p) => [p.id, ...p.neighbors].some(id => state.provinces[id].owner === civ.id && state.provinces[id].settlement);
  const known = state.provinces.filter(p => p.threat && civ.knowledge[p.id] >= 2).sort((a, b) => menace(b) - menace(a) || b.threat.strength - a.threat.strength);
  for (const p of known) {
    const near = menace(p);
    const send = Math.min(civ.troops - (near ? 100 : 200), Math.round(p.threat.strength * (near ? 2.8 : 3.2) / 50) * 50);
    if (send < 100) continue;
    if (on('threats') && threatOdds(civ, send, threatStrength(state, civ, p)) >= (near ? 0.55 : 0.68) && !whyNotClear(state, civ, p, send))
      act(state, civ, { type: 'clear', prov: p.id, troops: send }, `Send ${send} troops against the threat in ${p.name}.`);
  }

  // --- army size
  // a wealthy treasury pays for a larger standing army
  // a camp or pack raiding our towns calls for enough soldiers to clear it
  const worst = known.filter(menace).reduce((m, p) => Math.max(m, p.threat.strength), 0);
  // Martial Mastery keeps a larger professional army in peace and war
  const martial = civ.path === 'martial' ? 1.4 : 1;
  const wantTroops = Math.max((300 + (warsOf(state, civ.id).length ? 350 : 200) * settledProvinces(state, civ).length + Math.min(2500, Math.max(0, civ.stock.gold - 800) / 6)) * martial, worst ? Math.min(3000, worst * 2.1 + 200) : 0);
  // in peace the standing army is what the treasury can pay: income less administration and buildings
  const atWarNow = warsOf(state, civ.id).length > 0;
  const budget = peaceArmyBudget(state, civ);
  const want = atWarNow || worst ? wantTroops : Math.min(wantTroops, budget);
  if (!on('recruitment')) return;
  if (civ.troops + civ.troopsAway < want && civ.stock.equipment > 60 && spare(MILITARY.recruitCost) && !whyNotRecruit(state, civ))
    act(state, civ, { type: 'recruit' }, `Recruit ${MILITARY.recruitBatch}: army below ${Math.round(want)}.`);
  else if (!atWarNow && !worst && civ.arrears > 0 && civ.troops + civ.troopsAway > budget + MILITARY.recruitBatch) {
    if (civ.troops >= MILITARY.recruitBatch)
      act(state, civ, { type: 'disband', n: MILITARY.recruitBatch }, `Send ${MILITARY.recruitBatch} soldiers home: the treasury cannot pay them (affordable about ${Math.round(budget)}).`);
    else { // the soldiers are all in the field: bring the army home to be paid off
      const a = state.armies.find(x => x.civ === civ.id && x.men >= MILITARY.recruitBatch && !whyNotDisband(state, civ, x));
      if (a) act(state, civ, { type: 'disbandArmy', army: a.id }, `Stand down the ${a.name}: the treasury cannot keep it in the field (affordable about ${Math.round(budget)}).`);
    }
  }

}
// solvency: sell surplus when gold is low
function planSolvency(state, civ, on, lm, cover) {
  // --- solvency: sell surplus when gold is low (food cover as it stood before the month's imports)
  if (on('trade') && civ.stock.gold < 120 && netFlow(civ, 'gold') < 0) {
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
// a player's administration: only the delegated housekeeping (never court, war or operations)
function planDelegatedRest(state, civ, on, lm) {
  if (on('investment')) { // UX-03: townsfolk build while materials are plentiful; the crown keeps them when short
    const want = civ.stock.timber >= 60 && civ.stock.stone >= 40 ? 'allowed' : 'forbidden';
    if ((civ.privateBuilding || 'allowed') !== want) act(state, civ, { type: 'setPrivateBuilding', value: want }, want === 'allowed' ? 'Let the townsfolk build with their savings: timber and stone are plentiful.' : 'Keep timber and stone for the crown\'s works: stocks are low.');
  }
  const { cover } = planRealm(state, civ, on, lm);
  planForces(state, civ, on);
  planSolvency(state, civ, on, lm, cover);
}

// Last month's recurring balance: income less administration, army and buildings, and any arrears.
export function monthlySurplus(civ) {
  const f = civ.lastLedger?.flows.gold || {};
  const keys = ['taxes', 'exports', 'sea trade', 'administration', 'military upkeep', 'building upkeep', 'adventurers'];
  return keys.reduce((s, k) => s + (f[k] || 0), 0) - (civ.arrears || 0);
}
// The army a realm's income can keep in peace (gold per month after administration and buildings).
export function peaceArmyBudget(state, civ) {
  const f = civ.lastLedger?.flows.gold || {};
  const income = (f.taxes || 0) + (f.exports || 0) + (f['sea trade'] || 0) + (f['trade contracts'] > 0 ? f['trade contracts'] : 0);
  const provs = settledProvinces(state, civ);
  const frontier = ownedProvinces(state, civ).filter(p => !p.settlement).length;
  const admin = ECON.adminBase + ECON.adminPerSettled * provs.length + ECON.adminPerFrontier * frontier + ECON.officeExtraSlotUpkeep * Math.max(0, (civ.offices || 1) - 1);
  const builds = provs.reduce((s, p) => s + p.settlement.buildings.reduce((a, b) => a + BUILDINGS[b.type].upkeep, 0), 0);
  return Math.max(400, (income - admin - builds - 4) * 0.8 / ECON.troopUpkeep);
}

// NOD-01: a town that cannot be fed from elsewhere grows its own food, and one cut off before keeps a granary
function localFood(civ, p, t) {
  const sh = shortage(civ, p.id);
  if (!sh) return 0;
  const cause = sh.causes[0]?.kind;
  if (t === 'farm') return ['cut', 'capacity', 'local', 'siege', 'occupied'].includes(cause) ? 2.5 : 1;
  if (t === 'granary') return ['cut', 'siege'].includes(cause) ? 1.2 : 0;
  return 0;
}

// NOD-01: a thirsty town digs wells, then brings a river in by aqueduct
function localWater(p, t) {
  const w = p.water;
  if (!w || w.fH == null || (t !== 'well' && t !== 'aqueduct')) return 0;
  const gap = w.H + w.I + w.W - (w.H * w.fH + w.I * w.fI + w.W * w.fW);
  if (gap < 300 && w.fH >= 0.999) return 0;
  if (t === 'well') return w.fH < 0.999 ? 2.8 : 1.6;
  return gap > WATER.well ? (w.fH < 0.999 ? 3 : 1.8) : 0;
}

function buildNeeds(state, civ, lm) {
  const n = (r) => netFlow(civ, r);
  const need = { farm: 0.4, forest: 0, quarry: 0, mine: 0, smithy: 0, workshop: 0, temple: 0, library: 0 };
  if (n('food') < lm.foodNeed * 0.05 || civ.stock.food < lm.foodNeed * 4) need.farm = 3;
  if (n('timber') < 10 || civ.stock.timber < 100) need.forest = 2.2;
  if (n('stone') < 6 || civ.stock.stone < 120) need.quarry = 1.4;
  if (n('iron') < 6 || civ.stock.iron < 60) need.mine = 1.6;
  if (civ.stock.equipment < 60) need.smithy = 2.6;
  else if (n('equipment') < 3) need.smithy = 1.2;
  if ((lm.cgFulfil ?? 1) < 1 || n('civgoods') < 4) need.workshop = 2;
  need.temple = 0.9; need.library = civ.reignAim?.kind === 'library' ? 2 : 0.6; // ASP-10: a ruler who wants the greatest library builds it
  need.colliery = 0; need.factory = 0; need.grove = 0; need.ossuary = 0;
  if (civ.path === 'industrial') {
    need.colliery = civ.stock.coal < 150 || n('coal') < 15 ? 2.4 : 0.5;
    need.factory = 2.6;
  } else if (civ.path === 'verdant') need.grove = 2.6;
  else if (civ.path === 'deathly') need.ossuary = 2.6;
  // vertical slice institutions
  const has_ = (t) => !!civ.known[t];
  need.market = has_('guild_charters') && civ.stock.civgoods > 150 ? 1.1 : 0;
  need.granary = civ.stock.food > lm.foodNeed * 6 ? 0.5 : 0;
  need.courthouse = has_('civil_service') ? 1.0 : 0;
  need.infirmary = 0.4;
  need.watchtower = 0.3;
  need.barracks = civ.path === 'martial' ? 1.6 : 0.5;
  need.walls = 0.45;
  need.academy = has_('arcane_theory') ? 1.0 : 0;
  // specialized resources: horses for the cavalry, crystal for battle mages and lenses
  need.stud = has_('horse_breeding') && civ.stock.horses < 150 && n('horses') < 10 ? (civ.path === 'martial' ? 1.7 : 0.8) : 0;
  need.crystal = has_('crystal_lore') && civ.stock.mana < 120 ? 1.3 : 0;
  if (civ.path === 'martial') { need.smithy = Math.max(need.smithy, civ.stock.equipment < 200 ? 2.4 : 1.2); need.mine = Math.max(need.mine, 1.8); }
  for (const t of storyBuilds(state, civ)) need[t] = Math.max(need[t] || 0, 2.5); // the opening story asks for it
  return need;
}

function provinceValue(state, civ, p) {
  let v = 1;
  v += Math.min(4, slotCap(state, civ, p, 'farm')) * 0.7;
  v += slotCap(state, civ, p, 'mine') * 1.2;
  v += Math.min(2, slotCap(state, civ, p, 'quarry')) * 0.4 + Math.min(2, slotCap(state, civ, p, 'forest')) * 0.4;
  if (p.river) v += 0.5;
  if (p.ruin && precursorKnown(civ).length) v += 2.5; // a court that reads the old world wants its ruins
  if (civ.path === 'industrial' && has(civ, 'coal_prospecting') && civ.knowledge[p.id] === 2) v += (p.deposits.coal || 0) * 1.5;
  return v;
}

function nearestUnsurveyed(state, civ, from) {
  const seen = new Set([from]); const q = [from];
  if (civ.knowledge[from] < 2) return from;
  const deep = has(civ, 'deep_excavation');
  const quiet = state.rules && state.rules.noEvents; // a world without events reveals no anomalies
  for (let i = 0; i < q.length; i++) {
    for (const n of state.provinces[q[i]].neighbors) {
      if (seen.has(n)) continue; seen.add(n); q.push(n);
      const p = state.provinces[n];
      if (civ.knowledge[n] < 2) return n;
      if (!quiet && (p.owner === civ.id || p.owner === null) && anomaliesLeft(civ, p) > 0) return n; // something new stirs in known land
      if (deep && !civ.deepSurveyed[n] && (p.terrain === 'hills' || p.terrain === 'mountains') && (p.owner === civ.id || p.owner === null)) return n;
    }
  }
  return null;
}

function planAdventurers(state, civ) {
  const roster = rosterOf(state, civ.id);
  autoTrain(state, civ);
  aiTraining(state, civ, act); // CLS-01: train the promising into advanced professions
  aiSchools(state, civ, act); // MSC-01: found a school as soon as the art is studied
  aiMortal(state, civ, act); // GEN-01: the old retire to teach; relics are bought from the companies
  // discovered research opportunities take priority in their field
  for (const d of civ.discoveries || []) {
    if ((BRANCH_AVOID[civ.path || 'conventional'] || []).includes(TECHS[d.tech]?.branch)) continue;
    if (discoveryAvailable(state, civ, d)) act(state, civ, { type: 'researchDiscovery', tech: d.tech }, `Study the discovery: ${d.tech}.`);
  }
  // hire to cover missing professions
  // a young court hires cheaply (30-60 gold) and keeps a small purse after (the lean start: realms hover near 150 gold)
  // GEN-01: a company with a full purse and an empty place hires for itself
  if (roster.length < 10 && civ.hall && civ.hall.length) {
    const k = companiesOf(state, civ.id).find(x => !x.fallen && activeMembers(state, x).length < OPS.maxMembers && (!x.assignment || x.assignment.kind === 'rest'));
    const miss = k ? missingCaps(activeMembers(state, k)) : [];
    const idx = k ? bestRecruit(civ.hall, miss, (c) => hireCost(c) <= (k.funds || 0)) : -1;
    if (idx >= 0) act(state, civ, { type: 'hire', index: idx, company: k.id }, `${k.name} hires ${civ.hall[idx].name} from its purse.`);
  }
  if (roster.length < 5 && civ.stock.gold > 180 && civ.hall && civ.hall.length) {
    const have = new Set(roster.map(c => c.profession));
    const ci = bestRecruit(civ.hall, missingCaps(roster), () => true); // CAP-01: hire for what the realm cannot yet do
    const idx = ci >= 0 ? ci : civ.hall.findIndex(c => !have.has(c.profession));
    if (idx >= 0 && civ.stock.gold - hireCost(civ.hall[idx]) > 120) act(state, civ, { type: 'hire', index: idx }, `Hire ${civ.hall[idx].name}, a ${civ.hall[idx].profession.replace(/_/g, " ")}.`);
  }
  if (civ.stock.gold < expeditionReserve(civ)) return; // LIS-01: a curious court sends its companies sooner
  const idle = () => companiesOf(state, civ.id).filter(x => !x.assignment && readyMembers(state, x).length >= 2)
    .sort((a, b) => readyMembers(state, b).length - readyMembers(state, a).length)[0];
  // one expedition at a time: the company with the most fit members goes, as one group
  if (!state.expeditions.some(e => e.civ === civ.id && e.phase !== 'done')) {
    const k = idle();
    if (!k) return;
    const sites = knownSites(state, civ).filter(p => !whyNotCompanyExpedition(state, civ, p.id, k.id, 'balanced'))
      .sort((a, b) => (findPath(state, civ.capital, a.id)?.length || 99) - (findPath(state, civ.capital, b.id)?.length || 99));
    if (sites.length) act(state, civ, { type: 'expedition', site: sites[0].id, company: k.id, policy: 'balanced' }, `Send ${k.name} to the ruin at ${sites[0].name}.`);
  }
  // VOY-01: and one voyage at a time, by another free company: a known wreck or a far isle (the surveyors chart the water)
  if ((state.voyages || []).some(v => v.civ === civ.id && v.phase !== 'done') || civ.stock.gold < 180) return;
  const k = idle();
  const c = k && aiVoyageChoice(state, civ);
  if (c) act(state, civ, { type: 'voyage', kind: c.kind, target: c.target, company: k.id, policy: 'balanced' }, `Send ${k.name} to sea (${c.kind}).`);
}

// The candidate who brings the most missing capabilities (−1 if none brings any).
function bestRecruit(hall, miss, ok) {
  let best = -1, score = 0;
  hall.forEach((c, i) => { if (!ok(c)) return; const n = capsOf(c).filter(id => miss.includes(id)).length; if (n > score) { score = n; best = i; } });
  return best;
}

// Spend talent and attribute points the way the AI would (also the player's auto-train option).
export function autoTrain(state, civ) {
  for (const c of state.characters.filter(x => x.civ === civ.id && x.health !== 'dead')) {
    for (let guard = 0; guard < 20 && c.talentPoints > 0; guard++) {
      const id = aiPickTalent(state, c);
      if (!id || !applyCommand(state, { civ: civ.id, type: 'talent', char: c.id, node: id }).ok) break;
    }
    while (c.attrPoints > 0) {
      const a = PROFESSIONS[c.profession].attrs.find(x => c.attrs[x] < 20);
      if (!a) break;
      if (!applyCommand(state, { civ: civ.id, type: 'train', char: c.id, attr: a }).ok) break;
    }
  }
}

// ------------------------------------------------------------------ development paths (Prototype C)
// Personalities lean toward a path; every action still passes the same validators.
// the techniques the industrial path cannot become itself without (pursued deliberately if never offered;
// the green and deathly paths find theirs by chance often enough, and chasing them weakens the world's answer to a crisis)
const PATH_KEYS = { industrial: ['mechanical_principles', 'coal_prospecting', 'blast_furnace', 'manufactories'] };
const PATH_KEY_AFTER = 8 * 365;
const PATH_TECHS = {
  conventional: [],
  industrial: ['masonry', 'mechanical_principles', 'coal_prospecting', 'ironworking', 'blast_furnace', 'manufactories', 'clockwork', 'automata', 'water_mills', 'steel_making', 'guild_charters', 'mechanized_agriculture', 'enchanted_machinery'],
  verdant: ['grove_rites', 'systematic_inquiry', 'herbalism', 'crystal_lore', 'heartwood_pact', 'living_timber', 'biomancy', 'draconic_communion'],
  deathly: ['death_lore', 'reanimation', 'systematic_inquiry', 'soul_binding', 'draconic_binding'],
  martial: ['horse_breeding', 'drill_regulations', 'refined_metallurgy', 'steel_making', 'professional_regiments', 'plate_armour', 'fortification', 'longbows', 'logistics', 'field_surgery', 'sacred_orders', 'comparative_anatomy', 'flight_harness', 'dragon_husbandry', 'dragon_rider_orders'],
};
// branches a court leaves alone, by its identity: a martial realm rejects the supernatural (its road is Mortal Sovereignty),
// industry distrusts the groves and the dead, the green realms the machine (EKP)
export const BRANCH_AVOID = {
  conventional: ['deathly', 'verdant', 'leyline', 'planar'], martial: ['deathly', 'verdant', 'leyline', 'planar', 'divine', 'machine'],
  industrial: ['deathly', 'verdant', 'divine'], verdant: ['deathly', 'machine'], deathly: ['verdant', 'divine'],
};
const AVOID = {
  conventional: ['grove_rites', 'death_lore', 'reanimation', 'coal_prospecting', 'blast_furnace', 'manufactories', 'soul_binding', 'heartwood_pact'],
  industrial: ['grove_rites', 'death_lore', 'reanimation', 'soul_binding', 'heartwood_pact'],
  verdant: ['death_lore', 'reanimation', 'blast_furnace', 'manufactories', 'soul_binding'],
  deathly: ['grove_rites', 'manufactories', 'heartwood_pact'],
  martial: ['grove_rites', 'death_lore', 'reanimation', 'coal_prospecting', 'blast_furnace', 'manufactories', 'soul_binding', 'heartwood_pact'],
};
function researchPriority(civ) {
  const path = civ.path || 'conventional';
  const avoid = AVOID[path] || [];
  return [...(PATH_TECHS[path] || []), ...RESEARCH_PRIORITY.filter(t => !(PATH_TECHS[path] || []).includes(t)), ...avoid]
    .filter((t, i, a) => a.indexOf(t) === i && (!avoid.includes(t) || a.lastIndexOf(t) === i));
}

function pathMethods(state, civ, p, b) {
  const path = civ.path;
  const m = (id) => BUILDINGS[b.type].methods[id];
  const set = (method, why) => act(state, civ, { type: 'setMethod', prov: p.id, id: b.id, method }, why);
  const can = (method) => !whyNotMethod(state, civ, p, b, method);
  if (path === 'industrial' && b.type === 'mine' && b.method !== 'coke' && has(civ, 'blast_furnace') && civ.stock.coal > 80 && netFlow(civ, 'coal') > 5 && can('coke'))
    set('coke', `Fire the mine in ${p.name} with coke: more metal, no timber.`);
  if (b.type === 'mine' && b.method === 'coke' && civ.stock.coal < 20) set('iron', `Return the mine in ${p.name} to charcoal: coal is short.`);
  // iron smelting yields more and needs no tin: move a bronze mine onto a free iron seam
  if (b.type === 'mine' && b.method === 'traditional' && can('iron')) set('iron', `Smelt iron at the mine in ${p.name}: more metal and no tin.`);
  if (b.type === 'factory' && b.method === 'traditional' && civ.stock.equipment < 40 && civ.stock.civgoods > 200) set('arms', `Turn the manufactory in ${p.name} to arms.`);
  if (b.type === 'factory' && b.method === 'arms' && civ.stock.equipment > 200) set('traditional', `Turn the manufactory in ${p.name} back to goods.`);
  if (b.type === 'ossuary' && b.method !== 'harvest' && has(civ, 'reanimation') && civ.stock.essence < 100) set('harvest', `Harvest soul essence at the ossuary of ${p.name} for the bound dead.`);
  if (b.type === 'ossuary' && b.method === 'harvest' && civ.stock.essence > 300) set('traditional', `The ossuary of ${p.name} returns to its rites: essence enough.`);
  if (b.type === 'library' && b.method !== 'lenses' && has(civ, 'crystal_lore') && civ.stock.mana > 60 && netFlow(civ, 'mana') > 4) set('lenses', `Fit crystal lenses in the library of ${p.name}.`);
  if (b.type === 'library' && b.method === 'lenses' && civ.stock.mana < 15) set('traditional', `The library of ${p.name} puts its lenses away: mana is short.`);
  if (path === 'verdant' && b.type === 'farm' && b.method !== 'arcane' && has(civ, 'grove_rites') && methodEnvOk(p, m('arcane')) && civ.stock.civgoods > 30)
    set('arcane', `Adopt arcane cultivation on the Verdant fields of ${p.name}.`);
  // arcane fields need a little civilian goods: without them they yield nothing, so fall back
  if (b.type === 'farm' && b.method === 'arcane' && civ.stock.civgoods < 5) set('traditional', `Return the fields of ${p.name} to the plough: civilian goods are short.`);
  if (path === 'verdant' && b.type === 'forest' && b.method !== 'living' && has(civ, 'grove_rites') && methodEnvOk(p, m('living')))
    set('living', `Harvest living timber in ${p.name}.`);
}

function pathPolicies(state, civ) {
  // the reanimation law: a deathly realm adopts it once it can afford the political cost
  if (civ.path === 'deathly' && !permits(civ) && !whyNotLaw(state, civ, 'permitted') && civ.authority >= 90 && civ.legitimacy >= 50)
    act(state, civ, { type: 'law', value: 'permitted' }, 'Permit the raising of the dead: labour without bread.');
  if (permits(civ) && civ.legitimacy < 25 && !whyNotLaw(state, civ, 'forbidden'))
    act(state, civ, { type: 'law', value: 'forbidden' }, 'Forbid reanimation: the realm\'s legitimacy is collapsing.');
  // restoration: fund a project against influences that harm this realm's way of life
  const harmful = { conventional: ['industrial', 'deathly', 'verdant'], martial: ['industrial', 'deathly', 'verdant'], industrial: ['verdant', 'deathly'], verdant: ['industrial', 'deathly'], deathly: ['industrial', 'verdant'] }[civ.path || 'conventional'];
  if (civ.stock.gold < 300) return;
  for (const p of settledProvinces(state, civ)) {
    if (p.restore) continue;
    const k = harmful.find(k => stageOf(p, k) >= 1 && !(k === 'verdant' && stageOf(p, k) < 2));
    if (k && act(state, civ, { type: 'restore', prov: p.id, kind: k }, `Fund restoration against ${k} land in ${p.name}.`)) break;
  }
  for (const p of settledProvinces(state, civ)) if (p.restore && !envOf(p, p.restore.kind)) act(state, civ, { type: 'cancelRestore', prov: p.id }, `Restoration in ${p.name} is complete.`);
}

// A path institution that cannot find a free slot may replace a duplicate
// smithy or workshop in a full settlement with idle workers.
// Famine: food is running out and every town that could farm has its slots full. The first such
// town gives up a building it can most easily spare (a watchtower, walls, an infirmary, a granary)
// for a farm. One a season: a realm of mountain towns lives on its few fields.
const SPARE = ['watchtower', 'walls', 'infirmary', 'granary'];
function relieveFamine(state, civ, lm, act) {
  if (netFlow(civ, 'food') >= 0 || civ.stock.food > lm.foodNeed * 12) return;
  if (state.day - (civ.famineFix ?? -1e9) < 90) return;
  for (const p of settledProvinces(state, civ)) {
    if (slotCap(state, civ, p, 'farm') <= countType(p, 'farm') || slotsUsed(p) < TIERS[p.settlement.tier].slots) continue;
    const b = SPARE.map(t => p.settlement.buildings.find(x => x.type === t)).find(Boolean);
    if (!b) continue;
    if (Object.entries(BUILDINGS.farm.cost || {}).some(([k, v]) => (civ.stock[k] || 0) < v)) return;
    if (act(state, civ, { type: 'demolish', prov: p.id, id: b.id }, `Famine looms: pull down the ${BUILDINGS[b.type].label.toLowerCase()} in ${p.name} for a farm.`)) {
      act(state, civ, { type: 'build', prov: p.id, building: 'farm' }, `Build a Farm in ${p.name} against the famine.`);
      civ.famineFix = state.day;
      return;
    }
  }
}

// Hands: the farms are staffed first, so a town with more fields than the realm needs can leave its
// smithy or workshop without a soul. Once a year, while the stores hold a year of food and grow,
// the first such town with two farms or more pulls one down.
function freeHands(state, civ, lm, act) {
  if (state.day - (civ.handsFix ?? -1e9) < 365) return;
  if (civ.stock.food < lm.foodNeed * 12 || netFlow(civ, 'food') <= 0) return;
  for (const p of settledProvinces(state, civ)) {
    const st = staffing(p), bs = p.settlement.buildings;
    const farms = bs.filter(b => b.type === 'farm');
    if (farms.length < 2 || !bs.some(b => b.type !== 'farm' && (BUILDINGS[b.type].jobs || 0) > 0 && (st.get(b.id) ?? 0) < 0.5)) continue;
    const b = farms.find(x => x.method === 'traditional') || farms[0];
    if (act(state, civ, { type: 'demolish', prov: p.id, id: b.id }, `Pull down a farm in ${p.name}: the realm has food to spare and its works stand without hands.`)) { civ.handsFix = state.day; return; }
  }
}

// Metal: smithies stand idle and soldiers lose their edge when the realm has no mine. The towns
// that hold a seam are often the oldest and full; once a year, while metal is short, the first
// such town gives up what it can best spare (a watchtower or the like, a farm the realm does
// not need, a second workshop) for a mine.
function makeRoomForMine(state, civ, lm, act) {
  if (state.day - (civ.mineFix ?? -1e9) < 365) return;
  if (civ.stock.iron >= 40 || netFlow(civ, 'iron') > 0) return;
  const towns = settledProvinces(state, civ);
  if (towns.some(p => countType(p, 'mine') > 0)) return;
  if (Object.entries(BUILDINGS.mine.cost || {}).some(([k, v]) => (civ.stock[k] || 0) < v)) return;
  // a farm may go only if the realm would still have food to spare without its whole harvest,
  // or, with deep stores, if another town can take a new farm in its place (built at once)
  const net = netFlow(civ, 'food');
  const fed = net > BUILDINGS.farm.methods.improved.out.food * 1.5 && civ.stock.food > lm.foodNeed * 8;
  const refarm = !fed && net > 0 && civ.stock.food > lm.foodNeed * 12 &&
    Object.entries(BUILDINGS.farm.cost).every(([k, v]) => (civ.stock[k] || 0) >= v + (BUILDINGS.mine.cost[k] || 0))
    ? towns.find(q => !whyNotBuild(state, civ, q, 'farm')) : null;
  for (const p of towns) {
    if (slotsUsed(p) < TIERS[p.settlement.tier].slots || slotCap(state, civ, p, 'mine') <= countType(p, 'mine')) continue;
    const bs = p.settlement.buildings;
    const b = SPARE.map(t => bs.find(x => x.type === t)).find(Boolean)
      || ((fed || (refarm && refarm !== p)) && countType(p, 'farm') > 1 ? bs.find(x => x.type === 'farm') : null)
      || (bs.filter(x => x.type === 'workshop').length > 1 ? bs.find(x => x.type === 'workshop') : null);
    if (!b) continue;
    if (act(state, civ, { type: 'demolish', prov: p.id, id: b.id }, `No metal: pull down the ${BUILDINGS[b.type].label.toLowerCase()} in ${p.name} for a mine.`)) {
      act(state, civ, { type: 'build', prov: p.id, building: 'mine' }, `Build a Mine in ${p.name}: the smithies need metal.`);
      if (b.type === 'farm' && !fed && refarm) act(state, civ, { type: 'build', prov: refarm.id, building: 'farm' }, `Build a Farm in ${refarm.name} for the one given up in ${p.name}.`);
      civ.mineFix = state.day;
      return;
    }
  }
}

function makeRoomForPath(state, civ, need) {
  const fired = settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'factory'));
  // a colliery too, once a manufactory stands cold: it is what feeds the machines
  const want = ['factory', 'grove', 'ossuary', 'colliery'].filter(t => need[t] > 2 && has(civ, BUILDINGS[t].needs) && (t !== 'colliery' || fired));
  if (!want.length) return;
  const provs = settledProvinces(state, civ);
  for (const t of want) {
    if (provs.some(p => countType(p, t) > 0)) continue;
    const realmIdle = provs.reduce((s, p) => s + Math.max(0, workers(p) - jobs(p)), 0);
    if (provs.some(p => !whyNotBuild(state, civ, p, t) && realmIdle >= BUILDINGS[t].jobs / 2)) continue; // a free slot with hands to staff it
    // a manufactory is the industrial successor of the artisan workshop: it takes the workshop's
    // place and its workers, where a town has no free hands for a new building
    // only with coal to run it: a cold manufactory makes nothing, and the workshop would be lost
    const coalSupply = civ.stock.coal >= 150 || provs.some(p => p.settlement.buildings.some(b => b.type === 'colliery' || (b.type === 'mine' && b.method === 'coke'))) ||
      (civ.stock.gold >= 400 && !whyNotTrade(state, civ, 'coal', 20)); // or coal bought on the market: a goods line pays for its fuel many times over
    if (t === 'factory' && coalSupply) {
      const town = provs.find(p => p.settlement.tier >= (BUILDINGS.factory.needTier || 0) && p.settlement.buildings.some(b => b.type === 'workshop') &&
        Object.entries(BUILDINGS.factory.cost).every(([k, v]) => (civ.stock[k] || 0) >= v + (k === 'gold' ? 100 : 0)));
      if (town) {
        const w = town.settlement.buildings.filter(b => b.type === 'workshop').pop();
        if (act(state, civ, { type: 'demolish', prov: town.id, id: w.id }, `Turn the workshop in ${town.name} into a manufactory.`)) {
          act(state, civ, { type: 'build', prov: town.id, building: 'factory' }, `Build a Manufactory in ${town.name}.`);
          return;
        }
      }
    }
    for (const p of provs) {
      if (slotsUsed(p) < TIERS[p.settlement.tier].slots || (BUILDINGS[t].needTier || 0) > p.settlement.tier) continue;
      const bs = p.settlement.buildings;
      if (t === 'colliery' && !slotCap(state, civ, p, 'colliery')) continue; // only over a known seam
      const dup = ['smithy', 'workshop'].find(x => bs.filter(b => b.type === x).length > 1) ||
        ['forest', 'quarry'].find(x => bs.some(b => b.type === x) && civ.stock[x === 'forest' ? 'timber' : 'stone'] > 200) ||
        (t === 'colliery' ? ['watchtower', 'granary', 'infirmary'].find(x => bs.some(b => b.type === x)) : null);
      if (!dup) continue;
      if (workers(p) - jobs(p) + (BUILDINGS[dup].jobs || 0) < BUILDINGS[t].jobs / 3) continue;
      const b = bs.filter(x => x.type === dup).pop();
      if (act(state, civ, { type: 'demolish', prov: p.id, id: b.id }, `Clear a ${BUILDINGS[dup].label.toLowerCase()} in ${p.name} to make room for a ${BUILDINGS[t].label.toLowerCase()}.`)) return;
    }
  }
}

// --- roads (INF-01): first the links a growing town needs for promotion, then the roads between
// our own towns and the land around them. One project at a time (two for a rich realm), and the
// upkeep kept a small share of what the treasury holds.
function planLinks(state, civ, spareBuild, roads = false) {
  const mine = Object.values(state.links || {}).filter(l => l.build && l.build.civ === civ.id).length;
  if (mine >= (civ.stock.gold > 2500 || roads ? 2 : 1)) return;
  if (linkUpkeep(state, civ) * 25 > civ.stock.gold) return;
  const sprov = settledProvinces(state, civ);
  const tryBuild = (a, b, why) => {
    if (whyNotBuildLink(state, civ, a, b) || !spareBuild(linkCost(state, a, b, linkLevel(state, a, b) + 1))) return false;
    return act(state, civ, { type: 'buildLink', from: a, to: b }, why);
  };
  // NOD-01: a road too narrow to feed a town comes first (the same estimate the player is shown)
  for (const sh of civ.foodNet?.short || []) {
    const r = sh.actions.find(x => x.kind === 'road');
    if (r && tryBuild(r.a, r.b, `Raise the road from ${state.provinces[r.a].name} to ${state.provinces[r.b].name}: it carries too little food for ${state.provinces[sh.prov].name}.`)) return;
  }
  // a town close to the people of its next tier
  for (const p of sprov) {
    const next = TIERS[p.settlement.tier + 1];
    if (!next || p.pop.civilians < next.needPop * 0.8) continue;
    const n = promotionLink(state, civ, p);
    if (n != null && tryBuild(p.id, n, `Improve the road from ${p.name} to ${state.provinces[n].name}: the town will need it to grow into a ${next.name.toLowerCase()}.`)) return;
  }
  // roads out of our towns: level 1 everywhere around them, 2 with masonry between towns, 3 with road building
  const want = (p, q) => {
    if (q.owner !== civ.id) return 0;
    const both = !!q.settlement, cap = p.id === civ.capital || q.id === civ.capital;
    if (both && has(civ, 'road_building') && cap && civ.stock.gold > 1500) return 3;
    if (both && has(civ, 'masonry') && civ.stock.gold > 600) return 2;
    return 1;
  };
  const opts = [];
  for (const p of sprov) for (const n of p.neighbors) {
    const q = state.provinces[n], l = linkLevel(state, p.id, n), w = want(p, q);
    if (l >= w || (linkOf(state, p.id, n) || {}).build) continue;
    opts.push({ a: p.id, b: n, score: (w - l) * 2 + (q.settlement ? 2 : 0) + (p.id === civ.capital ? 1 : 0) - l });
  }
  opts.sort((x, y) => y.score - x.score || x.a - y.a || x.b - y.b);
  for (const o of opts.slice(0, 4)) if (tryBuild(o.a, o.b, `Build a road from ${state.provinces[o.a].name} to ${state.provinces[o.b].name}.`)) return;
}
