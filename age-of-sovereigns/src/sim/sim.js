// Age of Sovereigns — simulation core (Prototypes A–D, with OPS-01 special operations).
// No DOM here: the browser UI and the headless test harness both drive this module.
//
// Day order (ch. 28): validate queued commands → advance movement/arrivals →
// advance projects/charters/operations → at month end settle the ledger.

import {
  DATA_VERSION, GOODS, ALL_STOCKS, FIELDS, SCHOLARS, CAPS, MONTH_DAYS, MONTH_NAMES, ANCESTRIES, ANCESTRY_ORDER,
  TERRAIN, TIERS, BUILDINGS, BUILDING_ORDER, ECON, MARKET, FRONTIER, EXPLORE, MILITARY, TECHS,
  TRADITIONS, TRADITION_COSTS, THREATS, INFRA, METAL, goodName, REANIMATION } from './data.js';
import { orderPlan, whyNotCommand, setCommander } from './command.js';
import { rand, makeLocalRng, hashString } from './rng.js';
import { generateWorld, geographicGeo, CIV_DEFS, SIZES, civCountFor } from './worldgen.js';
import { TOPOLOGIES, crossTravel } from './geography.js';
import { granaryPost, syncGranary, feedRealm } from './supply.js';
import { monthlyWater, waterFarm, waterWork, waterHome } from './water.js';
import { monthlyMigration, onTheRoad, MOBILITY, ADMISSION, FOREIGN } from './migration.js';
import { householdsPayTax, startMoneyMonth, privateUpkeep, monthlyInvestment, PRIVATE, MONEY, whyNotLevy, levy, privateMade, buyFromTownsfolk } from './money.js';
import { monthlyPrices, priceIdx } from './prices.js';
import { monthlyCredit, whyNotBorrow, borrow, whyNotRepay, repay, whyNotBorrowAbroad, lenderAnswer, lendAbroad } from './credit.js';
import { bonus, pct } from './bonus.js';
import { sanitizeGovernment, foundingGovernment, startReign, successorName, lifespan, monthlyGovernment, govLegit, whyNotCivic, adoptCivic, whyNotReform, reform } from './government.js';
import { CIVICS, AUTHORITIES, techCost, GOV } from './data.js';
import {
  tickExpeditions, monthlyCharacters, startingParty, startClasses, refreshHall, launch, choose, whyNotExpedition,
  hireCost, discoveryAvailable, discoveryCost, VARIANTS, ATTRS,
  pickRoute,
} from './sites.js';
import {
  monthlyEnvironment, payRestoration, envHabDelta, envOutputFactor, envBuildMult, envHappiness, envGrowth,
  methodEnvOk, methodEnvText, computeStage,
} from './env.js';
import {
  evidenceFromSurvey, whyNotLaw, setLaw, whyNotLayToRest, layToRest, monthlyReanimation, reanimationHappiness,
} from './paths.js';
import { whyNotTalent, learnTalent, hasTalent } from './talents.js';
import { INFLUENCES, ENV, WAR, DIPLO, DOMAINS, MANDATE } from './data.js';
import {
  tickArmies, monthlyWar, whyNotMuster, muster, whyNotMove, moveArmy, whyNotDisband, disband, whyNotSplit, splitArmy, whyNotPlan,
  whyNotDeclare, declareWar, whyNotPeace, peaceUtility, makePeace, opponentLeader, canEnter, armyPath, inBattle, atWar, whyNotRetreat, soundRetreat,
} from './war.js';
import { syncMix } from './units.js';
import { stanceOrders, whyNotStance, setStance, RISK } from './stances.js';
import { whyNotBuildFleet, buildFleet, whyNotSail, sailFleet, whyNotDisbandFleet, disbandFleet, tickFleets, monthlyFleets } from './navy.js';
import { monthlyOrder } from './order.js';
import { monthlyAccords, whyNotAccord, makeAccord, accordUtility, endAccord, breachAccord } from './accords.js';
import { monthlyInfluence } from './influence.js';
import { monthlySituations, whyNotInitiative, initiative, answerDemand, answerInspection } from './situations.js';
import { monthlyDiplomacy, whyNotTreaty, treatyUtility, makeTreaty, cancelTreaty, accordHooks, diploUsed, diploCapacity, whyNotGift, sendGift } from './diplo.js';
import {
  tickOps, monthlyOps, formCompany, whyNotForm, whyNotJoin, joinCompany, leaveCompany, companyOf, activeMembers,
  whyNotOp, launchOp, recallOp, whyNotGuard, setGuard, whyNotRansom, payRansom, readyMembers, busyWhy, sendHomeToRest,
} from './ops.js';
import { OPS, ORIGINS, START, HERALDRY, sanitizeArms } from './data.js';
import { scanEvents, ackEvent } from './events.js';
import { monthlyThreats } from './threats.js';
import { monthlyAges, guaranteeNearCapitals, investigate, ageAt, ageStarts } from './ages.js';
import { monthlyDiffusion, whyNotSecrecy } from './diffusion.js';
import { monthlyPolitics, politicalGate, whyNotPolitics, doPolitics, blocTake } from './politics.js';
import { monthlyInstitutions, instOutput, buildDays, worksOutput, physicOutput, physicRelief, whyNotInstitution, respond, whyNotAppoint, appoint } from './institutions.js';
import { monthlyLegacy, whyNotRename, renameEntry } from './legacy.js';
import { initLinks, migrateLinks, travelFactor, whyNotLinks, bestLink, whyNotBuildLink, buildLink, whyNotDamageLink, damageLink, dailyLinks, monthlyLinks } from './links.js';
import { initClosure, monthlyAmbitions, whyNotProclaim, proclaim, whyNotAnchor, startAnchor, whyNotHeart, startHeart, abandon } from './ambition.js';
import { fightWyrm } from './creatures.js';
import { placeReckoning, monthlyReckoning, whyNotVigil, keepVigil, monthlyWorldCrisis, whyNotReckon, startReckon, stepReckonOp, whyNotCovenant, joinCovenant, leaveCovenant } from './reckoning.js';
import { placeCrisis, monthlyCrisis, whyNotCrisis, startCrisis, stepCrisisOp, isOvergrown, CRISIS } from './crisis.js';
import { whyNotUnite, uniteCrowns } from './dynasty.js';
import { monthlyFaith, ensureFaith, faithMood, cultureMood, whyNotAdopt, adoptFaith, whyNotPolicy, setPolicy, whyNotAccept, acceptCulture, releaseCulture, whyNotReform as whyNotReformation, reform as reformation } from './faith.js';
import { monthlyHybrids } from './hybrids.js';
import { monthlyRegions, regionControl, regionMood, regionTax, regionCommand } from './regions.js';
import { placeSeaFinds, tickVoyages, monthlyVoyages, whyNotVoyage, launchVoyage, voyChoose, voyageRecall, whyNotRoles, whyNotChartSea, chartSeaDays, surveyorsChart, voyageCharted } from './voyages.js';
import { legacyOf } from './professions.js';
import { whyNotAdvance, startAdvance } from './training.js';
import { schoolGate, foundSchool, migrateSchools, loreFromKnown } from './schools.js'; // MSC-01
import { monthlyArcana, arcanaEvents } from './arcana.js'; // MPA-01
import { monthlyMind } from './mind.js'; // LIS-01
import { industryEvents, monthlyIndustry, schematicsFromKnown, whyNotRefit, refitFleet } from './industry.js'; // IND-01
import { rosterOf, sellFind, whyNotBuyRelic, buyRelic, whyNotRetire, retire, licenceFactor, migrateMortal } from './mortal.js';
import { initLand, landCap, landGraze, landAqueduct, landHab, landMood, landWhy, surveyLand, monthlyLand, landCommand } from './land.js';
import { monthlyReigns, whyNotAim, chooseAim } from './reigns.js';
import { monthlySummits, summitOf, whyNotVote, castVote } from './summits.js';
import { FORMS, POLICIES, UNION, whyNotUnion, formClauses, makeUnion, leaveUnion, refreshBonuses, unionsOf, monthlyUnions } from './unions.js';
import { setupStory, monthlyStories, setAsideStory, isStory } from './origins.js';
import { castSpell, aiMagic, altarTithe, setTithe } from './magic.js';
import { swearPact, feedPatron, renounce, monthlyInfernal } from './infernal.js'; // Demonology
import { monthlyPyro } from './pyro.js'; // Pyromancy
import { monthlyFrost, storesKeep } from './frost.js'; // Cryomancy
import { beginWork, abandonWork, unleash, monthlyWorks, aiWorks } from './legend.js';
import { monthlyCatalogue, toggleWish, wishedIn, wishRoads } from './catalogue.js';
import { setPattern, aiPatterns } from './patterns.js';
import { placeMinors, monthlyMinors, aiMinors, minorById, courtMinor, answerQuest, hire, integrate, subdue } from './minors.js';
import { monthlyDecisions, expireMods, chooseEvent, surveyAnomaly, placeAnomalies, placeLandAnomalies, modSum, anomaliesLeft, DECISIONS } from './decisions.js';
import { observe, lessonTechs, whyNotDoctrine, setDoctrine } from './doctrine.js';
import { settleMages, scholarFactor } from './specialists.js';
import { whyNotAscend, ascend, monthlyAscension } from './ascension.js';
import { weightedPick, whyNotDirect, directCost, monthlyBranches, revealBranch, studyCost, whyNotShelve, practiceGap, offerSlots, evenSplit, retrainScholars, scholarSplit, migrateFields, whyNotFocus, toggleFocus } from './knowledge.js';
import { masteryWork } from './late.js'; // LATE-01: field mastery

const r2 = (x) => Math.round(x * 100) / 100;
// Transient (not saved): input fulfilment of each building in the last production pass.
// how fully each building's inputs were met last month (shown in the UI, read by influence pressure)
export const fulfilOf = (b) => b.fulfil ?? 1;

// ------------------------------------------------------------------ calendar
export function dateOf(day) {
  const year = Math.floor(day / 365) + 1;
  let d = day % 365, m = 0;
  while (d >= MONTH_DAYS[m]) { d -= MONTH_DAYS[m]; m++; }
  return { year, month: m, day: d + 1 };
}
export function formatDate(day) {
  const { year, month, day: dd } = dateOf(day);
  return `${dd} ${MONTH_NAMES[month]} ${year} AS`;
}
export function isMonthEnd(day) {
  const a = dateOf(day), b = dateOf(day + 1);
  return a.month !== b.month;
}

// ------------------------------------------------------------------ new game
// opts.faction: a player-made realm { name, short, ruler, color, ancestry, heraldry, origin }
// that takes the player's starting slot. Every realm starts with one province (its capital);
// all other land is unknown until it is explored.
export function newGame(seed, opts = {}) {
  const playerSlot = opts.playerCiv ?? 0;
  const mapSize = SIZES[opts.mapSize] ? opts.mapSize : 'standard';
  const defs = CIV_DEFS.slice(0, civCountFor(mapSize)).map(d => ({ ...d }));
  const fac = opts.faction;
  if (fac) {
    const d = defs[playerSlot];
    Object.assign(d, {
      name: String(fac.name || d.name).slice(0, 40), short: String(fac.short || fac.name || d.short).slice(0, 16),
      color: fac.color || d.color, ancestry: ANCESTRIES[fac.ancestry] ? fac.ancestry : 'human',
      heraldry: HERALDRY[fac.heraldry] ? fac.heraldry : d.heraldry, path: 'conventional', origin: ORIGINS[fac.origin] ? fac.origin : null,
      ruler: String(fac.ruler || '').slice(0, 40) || null,
    });
    if (fac.authority || fac.civics) { const g = sanitizeGovernment(fac.authority, fac.civics); d.authority = g.authority; d.civics = g.civics; }
    d.arms = sanitizeArms(fac.arms ? { ...fac.arms, charge: fac.arms.charge || d.heraldry } : null, d.heraldry);
    d.heraldry = d.arms.charge;
    if (!/^#[0-9a-f]{6}$/i.test(d.color)) d.color = CIV_DEFS[playerSlot].color;
    // a rival wearing the player's colours gives them up for the slot's own
    for (const o of defs) if (o !== d && o.color.toLowerCase() === d.color.toLowerCase()) o.color = CIV_DEFS[playerSlot].color;
  }
  // Mixed peoples: each rival court is drawn from any ancestry (its own seeded stream, so the classic
  // world stays exactly as it was). A rival of a new people takes a name and ruler of that people.
  if (opts.peoples === 'mixed') {
    const r = makeLocalRng(hashString('peoples:' + seed));
    const pick = (a) => a[Math.floor(r() * a.length)];
    const govR = makeLocalRng(hashString('rule:' + seed));
    const used = new Set(defs.map(d => d.short));
    // a shuffled deal of peoples, the player's own people last, so the rivals are as varied as can be
    const own = fac ? defs[playerSlot].ancestry : null;
    const deal = ANCESTRY_ORDER.filter(k => k !== own).map(k => [r(), k]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    for (const [i, d] of defs.entries()) {
      if (i === playerSlot && fac) continue;
      // more courts than peoples (the eight-realm slice): deal a second shuffled round
      if (!deal.length) deal.push(...ANCESTRY_ORDER.map(k => [r(), k]).sort((x, y) => x[0] - y[0]).map(x => x[1]));
      const anc = deal.shift();
      if (anc === d.ancestry) continue;
      const A = ANCESTRIES[anc];
      let place = pick(A.places);
      for (let k = 0; k < 8 && used.has(place); k++) place = pick(A.places);
      used.add(place);
      Object.assign(d, { ancestry: anc, name: `${pick(A.forms)} ${place}`, short: place, ruler: pick(A.rulers) });
      // its people's own form of rule (a separate stream, so names and peoples stay as they were)
      const g = foundingGovernment(govR, anc, d.path, d.civics);
      if (g) { d.authority = g.authority; d.civics = g.civics; }
    }
  }
  // WGN-01: a geography-first world unless the classic generator is asked for (the reference worlds)
  const topology = TOPOLOGIES[opts.topology] ? opts.topology : 'classic';
  const world = generateWorld(seed, defs.map(d => d.ancestry), mapSize, topology);
  const state = {
    version: 5, vocations: 2, dataVersion: DATA_VERSION, seed, mapSize, day: 0, nextId: 1,
    ...(topology !== 'classic' ? { topology, worldAttempt: world.attempt, worldGen: world.worldGen, regions: world.regions, landmasses: world.landmasses, strategy: world.strategy, landmarks: world.landmarks } : {}),
    armies: [], battles: [], wars: [], treaties: [], truces: [], offers: [], fleets: [], seaBattles: [], accords: [], situations: [],
    companies: [], ops: [], suspicion: {}, suspEst: {},
    rules: { noWar: !!opts.noWar, noEvents: !!opts.noEvents, sandbox: !!opts.sandbox, ...(opts.aiSkill && opts.aiSkill !== 'normal' ? { aiSkill: opts.aiSkill } : {}) }, peoples: opts.peoples === 'mixed' ? 'mixed' : 'classic',
    characters: [], expeditions: [], voyages: [], items: [], finds: [], pairs: {},
    rng: {},
    provinces: world.provinces.map(p => ({
      ...p,
      owner: null, control: 0, settlement: null,
      pop: null, happiness: 50, stability: 50,
      site: p.ruin ? newSite(p.siteVariant) : null,
    })),
    seas: world.seas,
    civs: [], explorers: [], operations: [], chronicle: [],
    playerCiv: opts.playerCiv ?? 0,
    violations: [],
  };
  placeAnomalies(state);
  for (const p of state.provinces) if (p.site) p.site.route = pickRoute(state.seed, p.id); // each ruin's own way in
  const geo = world.geo;

  world.realms.forEach((realm, i) => {
    const def = defs[i];
    const civ = {
      id: i, name: def.name, short: def.short, color: def.color, heraldry: def.heraldry, arms: sanitizeArms(def.arms, def.heraldry),
      ancestry: def.ancestry, ai: opts.allAI ? true : i !== state.playerCiv,
      capital: realm[0],
      stock: { ...START.stock },
      unity: 50, authority: 100, legitimacy: ECON.legitimacyBase,
      troops: START.troops, readiness: 1, troopsAway: 0,
      research: {}, known: {},
      traditions: {}, traditionHistory: [],
      knowledge: new Array(state.provinces.length).fill(0), // 0 unknown, 1 discovered, 2 surveyed
      deepSurveyed: new Array(state.provinces.length).fill(false),
      charters: [], offices: 1,
      marketUsed: {}, arrears: 0,
      ledger: null, lastLedger: null,
      stats: { births: 0, deaths: 0, raised: 0, crumbled: 0, laid: 0, slain: 0, popIn: 0, popOut: 0, undeadIn: 0, undeadOut: 0 },
      trust: {}, exhaustion: 0, monthLosses: 0, armyCount: 0, breaches: 0,
      laws: { reanimation: 'forbidden' }, magic: {}, path: def.path,
      aiLog: [], lastAiMonth: -1, ruler: def.ruler || null, origin: def.origin || null,
      ...(() => { const g = sanitizeGovernment(def.authority, def.civics); return { authorityType: g.authority, civics: g.civics }; })(), rulers: [],
      evidence: {}, discoveries: [], hall: null,
      intel: {}, security: {}, spied: {}, opProgress: {}, opCount: {}, borders: 'restricted',
      autoTrain: true, pending: [], mods: [], anomFound: {}, evDone: {},
    };
    for (const f of FIELDS) civ.research[f] = { offers: [], active: null, progress: 0, offerHistory: [] };
    civ.scholars = { focus: [], want: evenSplit(), now: evenSplit() };
    state.civs.push(civ);
    startReign(state, civ, Math.round((28 + Math.floor(rand(state, `reign:${civ.id}`) * 18)) * lifespan(civ)));
    if (!civ.ruler) civ.ruler = successorName(state, civ);
    civ.rulerClass = legacyOf(startClasses(civ.ancestry)[0]); // the founder follows the people's first calling

    // one-province start: the capital Town only
    const [cap] = realm;
    const anc = def.ancestry;
    const setup = (pid, tier, civilians, buildings) => {
      const p = state.provinces[pid];
      p.owner = i; p.control = 100;
      p.settlement = { tier, buildings: [], construction: [], upgrade: null };
      p.pop = { ancestry: anc, civilians, frac: 0, undead: 0, ufrac: 0 };
      for (const t of buildings) p.settlement.buildings.push({ id: state.nextId++, type: t, method: 'traditional' });
    };
    setup(cap, 2, START.capitalPop, START.buildings[anc] || START.buildings.human);
    civ.knowledge[cap] = 2; // neighbouring land stays unknown until explored
    // Test fixtures only: an established realm a few years in (capital plus two villages, all surveyed around).
    if (opts.established) {
      const [, a, b] = realm;
      if (anc === 'dwarf') { setup(a, 1, 8000, ['farm', 'farm', 'farm']); setup(b, 1, 4500, ['mine', 'forest', 'quarry']); }
      else { setup(a, 1, 6500, ['farm', 'forest']); setup(b, 1, 6500, ['farm', 'quarry', 'mine']); }
      civ.troops = 1000;
      for (const pid of realm) {
        civ.knowledge[pid] = 2;
        for (const n of state.provinces[pid].neighbors) civ.knowledge[n] = Math.max(civ.knowledge[n], 1);
      }
    }
    const O = civ.origin && ORIGINS[civ.origin];
    if (O) {
      for (const [k, v] of Object.entries(O.stock || {})) civ.stock[k] += v;
      if (O.troops) civ.troops += O.troops;
      if (O.tech) { civ.known[O.tech] = 1; loreFromKnown(civ, O.tech, O.label); } // MSC-01: the origin's art is the realm's
      if (O.legit) civ.legitimacy = Math.min(100, civ.legitimacy + O.legit);
      if (O.authority) civ.authority = Math.min(CAPS.authority, civ.authority + O.authority);
      if (O.unity) civ.unity = Math.min(CAPS.unity, civ.unity + O.unity);
      if (O.foodMult) civ.stock.food = Math.round(civ.stock.food * O.foodMult);
      if (O.popMult) { const c = state.provinces[civ.capital]; c.pop.civilians = Math.round(c.pop.civilians * O.popMult); }
      if (O.bank) for (const f of FIELDS) civ.research[f].bank = (civ.research[f].bank || 0) + O.bank;
      if (O.classOpen) civ.classesOpen = [...new Set([...(civ.classesOpen || []), O.classOpen])];
    }
    if (isStory(civ.origin)) setupStory(state, civ, { newSite: (v) => newSite(v) }); // ASP-1: the origin's starting situation and opening story
    state.explorers.push({ id: state.nextId++, civ: i, prov: cap, path: [], daysLeft: 0, task: null, name: 'Royal Surveyors' });
  });
  for (const civ of state.civs) {
    syncGranary(state, civ); // NOD-01: the realm's food starts in the capital's granary
    civ.knownAtStart = Object.keys(civ.known).filter(k => civ.known[k]).length; // the guide's first research aim
    for (const f of FIELDS) drawOffers(state, civ, f);
    // three named adventurers, drawn from the capital's people (CHR-01: no free people)
    const party = startingParty(state, civ);
    // an origin's fourth adventurer follows the people's calling; the origin's own calling opens from the start
    if (civ.origin && ORIGINS[civ.origin].adventurer) { party.push(...startingParty(state, civ, [[startClasses(civ.ancestry)[1], 2]])); civ.classesOpen = [...new Set([...(civ.classesOpen || []), ORIGINS[civ.origin].adventurer])]; }
    state.provinces[civ.capital].pop.civilians -= party.length;
    formCompany(state, civ, null, party.map(c => c.id));
    refreshHall(state, civ);
    openLedger(civ);
  }
  // Prototype E: the hidden regional crisis and the closure rules are fixed at setup
  initClosure(state, opts);
  placeCrisis(state, opts.crisis !== false);
  placeReckoning(state);
  if (opts.minors !== false) placeMinors(state); // ASP-4: the free peoples between the realms
  guaranteeNearCapitals(state);
  initLinks(state);
  ensureFaith(state); // ASP-8: every realm founds a faith and a culture
  initLand(state); // LGS-01: families, environmental regions, biomes, features, blockers and the old world
  placeLandAnomalies(state); // LOR-01: what only one kind of land hides
  placeSeaFinds(state); // VOY-01: the far isles and the ancient wrecks, from their own seed
  state.age = 1; state.ageBegan = { 1: 0 };
  log(state, null, 'The old world fell long ago. Four realms rise from the ruin of the Sundering.', true);
  state.msc = 1; // MSC-01: schools of magic begin with the world
  arcanaEvents(); // MPA-01
  industryEvents(); state.ind = 1; for (const c of state.civs) schematicsFromKnown(c); // IND-01
  return { state, geo };
}

export function newSite(variant) {
  return { variant, causeway: false, door: null, guardian: 'active', sanctum: 'intact', progress: {} };
}

// Bring a Prototype A save up to the current shape.
export function migrate(state) {
  state.accords ||= []; state.situations ||= []; // ORD-01
  if (state.version === 1) {
    const w = generateWorld(state.seed);
    state.characters = []; state.expeditions = []; state.items = []; state.pairs = {};
    state.provinces.forEach((p, i) => { p.siteVariant = w.provinces[i].siteVariant; p.site = p.ruin ? newSite(p.siteVariant) : null; });
    for (const civ of state.civs) {
      civ.evidence = {}; civ.discoveries = []; civ.hall = null;
      const party = startingParty(state, civ);
      state.provinces[civ.capital].pop.civilians -= party.length;
      refreshHall(state, civ);
    }
    state.version = 2;
  }
  if (state.version === 2) {
    const w = generateWorld(state.seed);
    state.provinces.forEach((p, i) => {
      const q = w.provinces[i];
      p.deposits.coal = q.deposits.coal || 0;
      if (q.envActor) { p.envActor = q.envActor; p.env = { ...q.env }; p.envStage = { ...q.envStage }; }
      if (p.pop) { p.pop.undead ||= 0; p.pop.ufrac ||= 0; }
    });
    state.civs.forEach((civ, i) => {
      civ.stock.coal ||= 0;
      civ.laws ||= { reanimation: 'forbidden' }; civ.magic ||= {}; civ.path ||= CIV_DEFS[i].path;
      Object.assign(civ.stats, { raised: 0, crumbled: 0, laid: 0, ...civ.stats });
      if (civ.ledger) { civ.ledger.opening.coal = civ.stock.coal; civ.ledger.flows.coal = {}; }
    });
    for (const c of state.characters) c.talents ||= [];
    for (const civ of state.civs) for (const c of civ.hall || []) c.talents ||= [];
    state.version = 3;
  }
  if (state.version === 3) {
    Object.assign(state, { armies: [], battles: [], wars: [], treaties: [], truces: [], offers: [], rules: { noWar: false } });
    for (const civ of state.civs) {
      Object.assign(civ.stats, { slain: 0, popIn: 0, popOut: 0, undeadIn: 0, undeadOut: 0, ...civ.stats });
      Object.assign(civ, { trust: {}, exhaustion: 0, monthLosses: 0, armyCount: 0, breaches: 0, ...civ });
    }
    state.version = 4;
  }
  if (state.version === 4) {
    Object.assign(state, { companies: [], ops: [], suspicion: {}, suspEst: {} });
    for (const c of state.characters) c.company = null;
    for (const civ of state.civs) {
      Object.assign(civ, { intel: {}, security: {}, spied: {}, opProgress: {}, opCount: {}, borders: 'restricted' });
      const living = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead').slice(0, OPS.maxMembers);
      if (living.length) {
        const k = formCompany(state, civ, null, []);
        for (const c of living) { k.members.push(c.id); c.company = k.id; }
      }
    }
    state.version = 5;
  }
  // within version 5: treasure finds, coats of arms and sea zones arrived later
  state.finds ||= [];
  state.fleets ||= []; state.seaBattles ||= [];
  if (!state.seas || state.seas.some(z => z.ocean === undefined)) {
    const w = generateWorld(state.seed, null, state.mapSize || 'small');
    state.seas = w.seas;
    state.provinces.forEach((p, i) => { p.seas = w.provinces[i].seas; });
  }
  for (const civ of state.civs) civ.arms = sanitizeArms(civ.arms, civ.heraldry);
  if (state.provinces.some(p => !p.anomalies)) {
    placeAnomalies(state);
    // land already surveyed counts its first find as made
    for (const civ of state.civs) {
      civ.anomFound ||= {};
      state.provinces.forEach(p => { if (civ.knowledge[p.id] === 2 && p.anomalies.length) civ.anomFound[p.id] = 1; });
    }
  }
  for (const civ of state.civs) { civ.pending ||= []; civ.mods ||= []; civ.anomFound ||= {}; civ.evDone ||= {}; }
  if (!state.minors && state.civs.length) placeMinors(state); // ASP-4: older saves gain the free peoples
  initClosure(state);
  for (const civ of state.civs) if ((civ.known.blast_furnace || civ.known.steel_making) && !civ.known.ironworking) civ.known.ironworking = Math.max(1, state.day); // bronze-age saves
  for (const p of state.provinces) if (p.deposits && p.deposits.copper == null) { p.deposits.copper = p.deposits.iron || 0; p.deposits.tin = false; }
  migrateLinks(state); // older saves: capitals' links and those their towns' tiers need
  state.age ||= ageAt(state); // older saves: the age is read from the calendar, with no retroactive wave
  if (!state.ageBegan) { const s = ageStarts(state); state.ageBegan = {}; for (let n = 1; n <= state.age; n++) state.ageBegan[n] = s[n - 1] * 365; }
  placeCrisis(state);
  placeReckoning(state); // older saves: the dangers and their omen sites
  if (!state.envRegions || state.provinces.some(p => !p.land)) initLand(state); // LGS-01: older saves read their land from the seed
  arcanaEvents(); // MPA-01: the paths' decisions exist before any pending one is shown
  if (!state.msc) { migrateSchools(state); state.msc = 1; } // MSC-01: arts already practised keep their schools
  industryEvents(); if (!state.ind) { for (const c of state.civs) { schematicsFromKnown(c); if (c.known.steam_power) c.steamAsked = 1; } state.ind = 1; } // IND-01: machines already built keep their schematics
  migrateMortal(state); // GEN-01: ages, background traits, company purses and owners
  state.voyages ||= []; placeSeaFinds(state); // VOY-01
  for (const civ of state.civs) if (!civ.scholars || civ.research.mysticism || !civ.research.nature) {
    migrateFields(civ); // older saves: three research fields become four
    for (const f of FIELDS) if (!civ.research[f].offers.length && !civ.research[f].active) drawOffers(state, civ, f);
  }
  return state;
}

export function attachGeo(state) {
  if (state.topology && state.topology !== 'classic') return geographicGeo(state.seed, state.mapSize || 'standard', state.topology, state.worldAttempt || 0, state.worldGen || 0);
  return generateWorld(state.seed, null, state.mapSize || 'small').geo;
}

// ------------------------------------------------------------------ helpers
export function log(state, civId, text, pub = false) {
  state.chronicle.push({ day: state.day, civ: civId, text, pub });
  if (state.chronicle.length > 400) state.chronicle.splice(0, state.chronicle.length - 400);
}
function aiNote(civ, state, text) {
  civ.aiLog.push({ day: state.day, text });
  if (civ.aiLog.length > 30) civ.aiLog.shift();
}

export function settledProvinces(state, civ) {
  return state.provinces.filter(p => p.owner === civ.id && p.settlement);
}
export function ownedProvinces(state, civ) {
  return state.provinces.filter(p => p.owner === civ.id);
}
export function has(civ, techId) { return !!civ.known[techId]; }
export function hasNode(civ, fam, node) {
  const t = civ.traditions[fam];
  return !!(t && (node === 'adopt' ? t.adopted : t.nodes.includes(node)));
}

function canPay(civ, cost) {
  for (const k in cost) if ((civ.stock[k] ?? 0) < cost[k] - 1e-9) return false;
  return true;
}
function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${goodName(k)}`).join(', ');
}
export function missingText(civ, cost) {
  const miss = Object.entries(cost).filter(([k, v]) => (civ.stock[k] ?? 0) < v).map(([k, v]) => `${Math.ceil(v - civ.stock[k])} ${goodName(k)}`);
  return miss.length ? 'Need ' + miss.join(', ') + ' more' : null;
}

// ------------------------------------------------------------------ ledger (ch. 9)
// closing = opening + Σ flows; every change goes through post().
export function openLedger(civ) {
  const l = { opening: {}, flows: {} };
  for (const k of ALL_STOCKS) { l.opening[k] = civ.stock[k]; l.flows[k] = {}; }
  l.opening.unity = civ.unity; l.flows.unity = {};
  l.opening.authority = civ.authority; l.flows.authority = {};
  civ.ledger = l;
}
// `at`: for food, the province whose granary gains or gives it (NOD-01); otherwise the capital's
export function post(civ, res, amt, cat, at) {
  amt = r2(amt);
  if (amt === 0) return;
  const cur = res === 'unity' ? civ.unity : res === 'authority' ? civ.authority : civ.stock[res];
  const next = r2(cur + amt);
  if (next < -1e-9) throw new Error(`Ledger violation: ${civ.short} ${res} would go negative (${cur} + ${amt}, ${cat})`);
  if (res === 'unity') civ.unity = next;
  else if (res === 'authority') civ.authority = next;
  else civ.stock[res] = next;
  if (res === 'food') granaryPost(civ, amt, at);
  const f = civ.ledger.flows[res];
  f[cat] = r2((f[cat] || 0) + amt);
}
function payCost(civ, cost, cat) {
  for (const k in cost) post(civ, k, -cost[k], cat);
}
function closeLedger(state, civ) {
  const l = civ.ledger;
  l.closing = {};
  for (const k of [...ALL_STOCKS, 'unity', 'authority']) {
    const closing = k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k];
    l.closing[k] = closing;
    const sum = r2(l.opening[k] + Object.values(l.flows[k]).reduce((a, b) => a + b, 0));
    if (Math.abs(sum - closing) > 0.05) state.violations.push(`${formatDate(state.day)} ${civ.short} ${k}: ledger ${sum} ≠ stock ${closing}`);
    if (closing < 0) state.violations.push(`${formatDate(state.day)} ${civ.short} ${k} negative`);
  }
  civ.lastLedger = l;
}

// ------------------------------------------------------------------ geography
export function slotCap(state, civ, p, type) {
  const t = TERRAIN[p.terrain];
  const b = BUILDINGS[type];
  switch (type) {
    // LGS-01: the land's soil, biome, features and blockers widen or narrow the terrain's room
    case 'farm': return Math.max(0, t.farm + (p.river ? 2 : 0) + (p.river && has(civ, 'irrigation') ? 1 : 0) + landCap(p, 'farm'));
    case 'forest': return Math.max(0, t.forest + landCap(p, 'forest'));
    case 'quarry': return Math.max(0, t.quarry + (p.deposits.stone && civ.knowledge[p.id] === 2 ? 2 : 0) +
      ((p.terrain === 'hills' || p.terrain === 'mountains') && has(civ, 'masonry') ? 1 : 0) + landCap(p, 'quarry'));
    case 'mine': return landCap(p, 'mine') < 0 ? 0 : oreCap(civ, p, 'copper') + oreCap(civ, p, 'iron');
    case 'colliery': return civ.knowledge[p.id] === 2 && has(civ, 'coal_prospecting') ? (p.deposits.coal || 0) : 0;
    case 'crystal': return civ.knowledge[p.id] === 2 && has(civ, 'crystal_lore') ? (p.deposits.mana || 0) : 0;
    case 'stud': return p.terrain === 'plains' || p.terrain === 'hills' || landGraze(p) ? b.max + landCap(p, 'stud') : 0;
    case 'aqueduct': return p.neighbors.some(n => state.provinces[n].river) || landAqueduct(p) ? b.max : 0;
    case 'smithy': case 'workshop': return (b.max || 99) + (hasNode(civ, 'prosperity', 'guild_halls') ? 1 : 0);
    default: return b.max || 99;
  }
}
// ---- Metal (GDD v1.6): bronze from copper (and tin), iron from iron seams once Ironworking is known.
// Each mine works one seam; a province holds as many mines of each ore as it has seams.
export function oreCap(civ, p, ore) {
  if (civ.knowledge[p.id] !== 2) return 0;
  if (ore === 'copper') return p.deposits.copper || 0;
  return has(civ, 'ironworking') ? (p.deposits.iron || 0) + (civ.deepSurveyed[p.id] ? p.deposits.deepIron || 0 : 0) : 0;
}
export const mineOre = (method) => (BUILDINGS.mine.methods[method] || BUILDINGS.mine.methods.traditional).ore;
export function oreUsed(p, ore, except = null) {
  const s = p.settlement; if (!s) return 0;
  return s.buildings.filter(b => b.type === 'mine' && b !== except && mineOre(b.method) === ore).length;
}
// the method a new mine starts with: bronze while copper seams are free, else iron
export function defaultMineMethod(civ, p) {
  if (oreUsed(p, 'copper') < oreCap(civ, p, 'copper')) return 'traditional';
  if (oreUsed(p, 'iron') < oreCap(civ, p, 'iron')) return 'iron';
  return 'traditional';
}
export function whyNotMethod(state, civ, p, b, method) {
  const m = BUILDINGS[b.type].methods[method];
  if (!m) return 'Unknown method';
  if (m.needs && !has(civ, m.needs)) return `Requires ${TECHS[m.needs].label}`;
  if (!methodEnvOk(p, m)) return `Needs ${methodEnvText(m)} land here`;
  if (b.type === 'mine' && m.ore && mineOre(b.method) !== m.ore && oreUsed(p, m.ore, b) >= oreCap(civ, p, m.ore))
    return m.ore === 'copper' ? 'No free copper seam here' : 'No free iron seam here';
  return null;
}
// tin: a known deposit in your own land, or a trade contract with a realm that holds one
export function holdsTin(state, civ) {
  return state.provinces.some(p => p.owner === civ.id && p.occupier == null && p.deposits.tin && civ.knowledge[p.id] === 2);
}
export function tinAccess(state, civ) {
  if (holdsTin(state, civ)) return 'own';
  const partner = state.treaties.find(t => t.kind === 'trade' && (t.a === civ.id || t.b === civ.id) && holdsTin(state, state.civs[t.a === civ.id ? t.b : t.a]));
  return partner ? 'trade' : null;
}
const BRONZE_IMPORT = (() => { const m = BUILDINGS.mine.methods.traditional; return { ...m, label: 'Bronze smelting (merchant tin)', in: { ...m.in, gold: METAL.tinImportGold } }; })();

export function countType(p, type) {
  const s = p.settlement; if (!s) return 0;
  return s.buildings.filter(b => b.type === type).length + s.construction.filter(c => c.type === type).length;
}
export function slotsUsed(p) {
  // wells and aqueducts are works of the town, not districts: they take no building slot (NOD-01)
  const s = p.settlement; return s ? s.buildings.filter(b => !BUILDINGS[b.type].free).length + s.construction.filter(c => !BUILDINGS[c.type].free).length : 0;
}
// amenities and local effects of staffed-or-not institutions other than the temple (vertical slice)
function localSum(p, key) {
  let s = 0;
  for (const b of p.settlement.buildings) if (b.type !== 'temple') s += BUILDINGS[b.type][key] || 0;
  return s;
}
export function housingCap(p) {
  if (!p.settlement || !p.pop) return 0;
  const hab = Math.max(10, ANCESTRIES[p.pop.ancestry].hab[p.terrain] + envHabDelta(p) + landHab(p, p.pop.ancestry));
  return Math.round(TIERS[p.settlement.tier].housing * (0.5 + hab / 200));
}
// Reanimated labourers work but are not citizens: no food, no goods, no taxes.
export function workers(p) { return p.pop ? Math.floor(p.pop.civilians * ECON.workerShare) + (p.pop.undead || 0) : 0; }
export function jobs(p) {
  return p.settlement ? p.settlement.buildings.reduce((s, b) => s + BUILDINGS[b.type].jobs, 0) : 0;
}

// Staffing: farms first (food security), then everything else proportionally.
export function staffing(p) {
  const out = new Map();
  if (!p.settlement) return out;
  let w = workers(p);
  const bs = p.settlement.buildings;
  const farms = bs.filter(b => b.type === 'farm');
  const farmJobs = farms.reduce((s, b) => s + BUILDINGS.farm.jobs, 0);
  const fFarm = farmJobs ? Math.min(1, w / farmJobs) : 1;
  for (const b of farms) out.set(b.id, fFarm);
  w = Math.max(0, w - farmJobs * fFarm);
  const rest = bs.filter(b => b.type !== 'farm');
  const restJobs = rest.reduce((s, b) => s + BUILDINGS[b.type].jobs, 0);
  const fRest = restJobs ? Math.min(1, w / restJobs) : 1;
  for (const b of rest) out.set(b.id, fRest);
  return out;
}
export function productivity(p) {
  return Math.min(1.2, Math.max(0.8, 1 + 0.004 * (p.stability - 50)));
}

export function isConnected(state, civ, p) {
  return p.neighbors.some(n => { const q = state.provinces[n]; return q.owner === civ.id && q.control >= FRONTIER.connectedControl; });
}

// ------------------------------------------------------------------ frontier load (ch. 7)
export function adminLoad(state, civ) {
  let load = civ.charters.length;
  for (const p of ownedProvinces(state, civ)) {
    if (p.settlement) continue;
    load += p.control < FRONTIER.connectedControl ? 1 : 0.25;
  }
  return load;
}
export function adminCapacity(civ) {
  return FRONTIER.officeLoadCap * civ.offices + (has(civ, 'frontier_law') ? 2 : 0) + (hasNode(civ, 'expansion', 'adopt') ? FRONTIER.officeLoadCap : 0) +
    (civ.steward ? 1 : 0);
}
export function charterSlots(civ) {
  return civ.offices + (hasNode(civ, 'expansion', 'adopt') ? 1 : 0);
}
export function charterCost(state, civ) {
  const over = 1 + Math.max(0, adminLoad(state, civ) / adminCapacity(civ) - 1);
  return Math.ceil(FRONTIER.charterAuthority * over * pct(civ, 'charter'));
}

// ------------------------------------------------------------------ validators
// Each returns null when allowed or a plain-language reason when blocked.
// Construction cost in this province (Verdant land is costlier to build on).
export function buildCost(p, type, civ = null) {
  let base = BUILDINGS[type].cost;
  // Fortress society: walls for half the cost
  if (type === 'walls' && civ && (civ.civics || []).some(c => CIVICS[c]?.wallsCost)) base = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Math.ceil(v * 0.5)]));
  const m = p ? envBuildMult(p) : 1;
  if (m === 1) return { ...base };
  const out = {};
  for (const k in base) out[k] = k === 'civgoods' ? base[k] : Math.ceil(base[k] * m);
  return out;
}
export function whyNotBuild(state, civ, p, type, opts = null) {
  if (p.owner !== civ.id) return 'Not your province';
  if (!p.settlement) return 'No settlement here yet';
  const def = BUILDINGS[type];
  if (def.needs && !has(civ, def.needs)) return `Requires ${TECHS[def.needs].label}`;
  if (def.needTier && p.settlement.tier < def.needTier) return `Needs a ${TIERS[def.needTier].name.toLowerCase()} or larger`;
  if (!def.free && slotsUsed(p) >= TIERS[p.settlement.tier].slots) return `All ${TIERS[p.settlement.tier].slots} building slots are used`;
  const cap = slotCap(state, civ, p, type);
  if (countType(p, type) >= cap) {
    if (cap === 0 && landWhy(p, type)) return landWhy(p, type);
    if (type === 'mine' && cap === 0) return civ.knowledge[p.id] === 2 ? 'No known iron deposit' : 'Province not surveyed';
    if (type === 'colliery' && cap === 0) return civ.knowledge[p.id] === 2 ? 'No known coal seam' : 'Province not surveyed';
    if (type === 'crystal' && cap === 0) return civ.knowledge[p.id] === 2 ? 'No known crystal vein' : 'Province not surveyed';
    if (type === 'stud' && cap === 0) return 'Horses need open grass: plains, hills or grazing land';
    if (type === 'aqueduct' && cap === 0) return 'No neighbouring river to draw from';
    if (cap === 0) return `${TERRAIN[p.terrain].label} has no room for this district`;
    return `Limit of ${cap} here`;
  }
  if (opts?.private) return def.unityCost || def.path ? 'Not for townsfolk to build' : null; // they pay their own way (NOD-01)
  if (def.unityCost && civ.unity < def.unityCost) return `Needs ${def.unityCost} Unity`;
  return missingText(civ, buildCost(p, type, civ));
}
export function whyNotUpgrade(state, civ, p, opts = null) {
  if (p.owner !== civ.id || !p.settlement) return 'No settlement';
  const s = p.settlement;
  if (s.upgrade) return 'Already being upgraded';
  const next = TIERS[s.tier + 1];
  if (!next) return 'Already the highest tier';
  if (p.pop.civilians < next.needPop) return `Needs ${next.needPop.toLocaleString('en')} residents`;
  if (next.needBuilding && !s.buildings.some(b => b.type === next.needBuilding)) return `Needs a ${BUILDINGS[next.needBuilding].label.toLowerCase()}`;
  const links = whyNotLinks(state, p, s.tier + 1); if (links) return links;
  if (opts?.private) return null; // townsfolk pay their own way (NOD-01)
  return missingText(civ, next.cost);
}
export function whyNotClaim(state, civ, p) {
  if (p.owner !== null) return p.owner === civ.id ? 'Already yours' : `Owned by ${state.civs[p.owner].short}`;
  if (civ.knowledge[p.id] < 2) return 'Survey it first';
  if (civ.charters.some(c => c.prov === p.id)) return 'Charter already in progress';
  if (p.threat) return `${THREATS[p.threat.kind].label} blocks a lawful claim`;
  if (p.minor != null) return 'A free people lives here: win them over and they may join you, or subdue them'; // ASP-4
  if (!isConnected(state, civ, p)) return 'Not adjacent to land you control (61+ control)';
  if (civ.charters.length >= charterSlots(civ)) return 'Charter office is busy';
  const cost = charterCost(state, civ);
  if (civ.authority < cost) return `Needs ${cost} Authority`;
  return null;
}
export function settleCost(civ) {
  const c = { ...FRONTIER.settleCost };
  if (hasNode(civ, 'expansion', 'settler_societies')) { delete c.civgoods; c.gold -= 30; }
  return c;
}
export function settleSource(state, civ, p) {
  // nearest owned settlement with enough people, by graph distance through owned land
  const d = new Map([[p.id, 0]]); const q = [p.id]; let best = null;
  for (let i = 0; i < q.length; i++) {
    const cur = state.provinces[q[i]];
    for (const n of cur.neighbors) {
      const np = state.provinces[n];
      if (d.has(n) || np.owner !== civ.id) continue;
      d.set(n, d.get(cur.id) + 1); q.push(n);
      if (np.settlement && np.pop.civilians >= FRONTIER.settleMinSource && (!best || np.pop.civilians > best.pop.civilians && d.get(n) <= d.get(best.id))) best = np;
    }
  }
  return best;
}
export function whyNotSettle(state, civ, p) {
  if (p.owner !== civ.id) return 'You must own the province';
  if (p.settlement) return 'Already settled';
  if (state.operations.some(o => o.type === 'settle' && o.prov === p.id)) return 'Settlers already on the way';
  if (p.control < FRONTIER.connectedControl) return `Control ${Math.floor(p.control)} — needs ${FRONTIER.connectedControl}`;
  if (p.threat) return 'A local threat must be dealt with';
  if (!settleSource(state, civ, p)) return `No connected settlement with ${FRONTIER.settleMinSource.toLocaleString('en')}+ residents`;
  return missingText(civ, settleCost(civ));
}
export function whyNotResearch(state, civ, field, tech) {
  const r = civ.research[field];
  if (r.active) return 'A project is already running in this field';
  if (!r.offers.includes(tech)) return 'Not on offer';
  return null;
}
export function traditionCost(civ, kind) {
  const completed = Object.values(civ.traditions).filter(t => t.nodes.length === 3).length;
  const mult = 1 + 0.1 * completed;
  return Math.round((kind === 'adopt' ? TRADITION_COSTS.adopt : TRADITION_COSTS.nodes[kind]) * mult);
}
export function whyNotTradition(state, civ, fam, nodeIdx) {
  const t = civ.traditions[fam];
  if (nodeIdx === 'adopt') {
    if (t) return 'Already adopted';
    if (Object.keys(civ.traditions).length >= 6) return 'All six tradition slots are full';
    const gap = practiceGap(state, civ, fam, 'adopt'); if (gap) return `Not yet practised: ${gap}`;
    const cost = traditionCost(civ, 'adopt');
    return civ.unity >= cost ? null : `Needs ${cost} Unity`;
  }
  if (!t) return 'Adopt the tradition first';
  const node = TRADITIONS[fam].nodes[nodeIdx];
  if (t.nodes.includes(node.id)) return 'Already taken';
  if (nodeIdx > 0 && !t.nodes.includes(TRADITIONS[fam].nodes[nodeIdx - 1].id)) return 'Take the previous node first';
  const gap = practiceGap(state, civ, fam, nodeIdx); if (gap) return `Not yet practised: ${gap}`;
  const cost = traditionCost(civ, nodeIdx);
  return civ.unity >= cost ? null : `Needs ${cost} Unity`;
}
export function marketPrice(civ, good, side) {
  const ref = MARKET.ref[good];
  const charters = hasNode(civ, 'prosperity', 'adopt');
  return ref * priceIdx(civ, good) * (side === 'buy' ? (charters ? 1.25 : MARKET.buyMult) : (charters ? 0.75 : MARKET.sellMult)); // NOD-01: around the realm's own price
}
export function marketRoom(civ, good) {
  return MARKET.monthlyLimit[good] - (civ.marketUsed[good] || 0);
}
export function whyNotTrade(state, civ, good, qty) {
  if (!GOODS.includes(good) || !qty) return 'Nothing to trade';
  if (Math.abs(qty) > marketRoom(civ, good)) return `Merchants handle only ${marketRoom(civ, good).toLocaleString('en')} more this month`;
  if (qty > 0) {
    const cost = r2(qty * marketPrice(civ, good, 'buy'));
    return civ.stock.gold >= cost ? null : `Costs ${Math.ceil(cost)} gold`;
  }
  return civ.stock[good] >= -qty ? null : 'Not enough in stock';
}
export function whyNotRecruit(state, civ) {
  const cap = state.provinces[civ.capital];
  if (cap.occupier != null) return 'Your capital is occupied';
  if (!cap.pop || cap.pop.civilians < MILITARY.recruitBatch + 2000) return 'Capital cannot spare the recruits';
  if (state.operations.some(o => o.civ === civ.id && o.type === 'recruit')) return 'Already training recruits';
  return missingText(civ, recruitCost(civ));
}
// recruitment cost and time follow the realm's institutions (civics)
export function recruitCost(civ) { return Object.fromEntries(Object.entries(MILITARY.recruitCost).map(([k, v]) => [k, Math.ceil(v * pct(civ, 'recruitCost'))])); }
export function recruitDays(civ) { return Math.max(10, Math.round(MILITARY.recruitDays * pct(civ, 'recruitDays'))); }
// Effective strength your troops face (Sustained Ward halves restless spirits).
export function threatStrength(state, civ, p) {
  const s = p.threat.strength;
  if (p.threat.kind === 'haunting' && state.characters.some(c => c.civ === civ.id && c.status === 'home' && c.health === 'healthy' && hasTalent(c, 'protection_e'))) return Math.round(s / 2);
  return s;
}
export function threatOdds(civ, troops, strength) {
  const power = troops * (0.4 + 0.6 * civ.readiness);
  return power / (power + strength * 1.2);
}
export function whyNotClear(state, civ, p, troops) {
  if (!p.threat) return 'No known threat';
  if (civ.knowledge[p.id] < 2) return 'Survey the province to locate it';
  if (state.operations.some(o => o.type === 'clear' && o.prov === p.id && o.civ === civ.id)) return 'A force is already on its way';
  if (!p.neighbors.some(n => state.provinces[n].owner === civ.id) && p.owner !== civ.id) return 'Must border your territory';
  if (troops < 100) return 'Send at least 100 troops';
  if (troops > civ.troops) return `Only ${civ.troops} troops at home`;
  return null;
}

// UX-01: an army may march on a lair or a creature and assault it, as a garrison force would
export function whyNotAssault(state, civ, a, pid) {
  const p = state.provinces[pid];
  if (!a || a.civ !== civ.id) return 'Not your army';
  if (!p?.threat) return 'No known threat there';
  if (civ.knowledge[pid] < 2) return 'Survey the province to locate it';
  if (a.men < 100) return 'At least 100 soldiers are needed';
  if (a.prov === pid) return inBattle(state, a) ? 'Engaged in battle' : null;
  return whyNotMove(state, civ, a, pid);
}
// the end of an army's orders so far: where a queued march would start from
export const orderEnd = (a) => a.queue?.length ? a.queue[a.queue.length - 1].to : a.path.length ? a.path[a.path.length - 1] : a.prov;
export function whyNotQueue(state, civ, a, pid) {
  if (!a || a.civ !== civ.id) return 'Not your army';
  if ((a.queue || []).length >= 8) return 'At most eight orders may wait';
  const from = orderEnd(a);
  if (from === pid) return 'Already its last destination';
  if (civ.knowledge[pid] < 1) return 'Unknown land';
  if (!canEnter(state, civ, state.provinces[pid])) return `${state.civs[state.provinces[pid].owner].short} grants you no access`;
  if (!armyPath(state, civ, from, pid)) return 'No route your army may take';
  return null;
}
// each day, after the marches: assaults on arrival, then the next queued order
function armyOrders(state) {
  for (const a of state.armies) {
    if (a.path.length || inBattle(state, a) || a.rest > 0) continue;
    const civ = state.civs[a.civ];
    if (a.task?.kind === 'clear') {
      const p = state.provinces[a.task.prov];
      if (a.prov === p.id && p.threat) armyAssault(state, civ, a, p);
      a.task = null;
    }
    while (a.queue?.length && !a.path.length) {
      const next = a.queue.shift();
      const why = next.task === 'clear' ? whyNotAssault(state, civ, a, next.to) : whyNotMove(state, civ, a, next.to);
      if (why) { log(state, civ.id, `The ${a.name} cannot go on to ${state.provinces[next.to].name}: ${why}. Its remaining orders are cancelled.`); a.queue = []; break; }
      a.task = next.task === 'clear' ? { kind: 'clear', prov: next.to } : null;
      if (a.prov !== next.to) moveArmy(state, a, next.to);
      else break;
    }
  }
}
function armyAssault(state, civ, a, p) {
  const T = THREATS[p.threat.kind].label.toLowerCase();
  const men = a.men;
  if (p.threat.kind === 'wyrm') {
    const r = fightWyrm(state, civ, men, p.threat.strength);
    const losses = Math.min(a.men, r.lost);
    a.men -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses; syncMix(state, a);
    revealBranch(state, civ, 'draconic', 'Your soldiers brought back scales, torn membrane and the measure of its breath from the wyrm');
    if (r.win) { p.threat = null; log(state, civ.id, `The ${a.name} drove the wyrm from its roost in ${p.name}, losing ${losses}.`, true); }
    else { p.threat.strength = Math.max(200, Math.round(p.threat.strength * (0.6 + 0.4 * r.hpShare))); log(state, civ.id, `The ${a.name}'s assault on the wyrm in ${p.name} failed; ${losses} soldiers died.`, true); }
    return;
  }
  const odds = threatOdds(civ, men, threatStrength(state, civ, p));
  const win = rand(state, 'war:' + civ.id) < odds;
  const cr = rand(state, 'war:' + civ.id);
  const losses = Math.min(a.men, Math.round(p.threat.strength * (win ? 0.15 + 0.2 * cr : 0.35 + 0.3 * cr) * (has(civ, 'comparative_anatomy') ? 2 / 3 : 1)));
  a.men -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses; syncMix(state, a);
  if (win) { log(state, civ.id, `The ${a.name} cleared the ${T} in ${p.name}, losing ${losses}.`, true); p.threat = null; }
  else { p.threat.strength = Math.max(100, Math.round(p.threat.strength - men * 0.3)); log(state, civ.id, `The ${a.name}'s assault on the ${T} in ${p.name} failed; ${losses} soldiers died.`, true); }
}

// ------------------------------------------------------------------ commands
// Happiness and stability of a town, term by term (ch. 10 prototype formula). The month's tick
// sums these terms in this order; the interface lists the same terms to explain the figures, so
// every number the player sees can be followed to its causes. ff: share of the town's food need
// met; cg: share of civilian goods met; unpaid: bills the treasury could not pay.
export function moodParts(state, civ, p, ff = p.fed ?? 1, cg = civ.lastMonth?.cgFulfil ?? 1, unpaid = civ.lastMonth?.unpaid ?? 0) {
  const w = workers(p), j = jobs(p);
  const unemployment = w ? Math.max(0, w - j) / w : 0;
  const warded = p.settlement.buildings.some(b => b.type === 'temple' && b.method === 'warding');
  const mg = civ.migration?.byProv?.[p.id];
  const H = [
    ['base', 'Baseline', 50],
    ['food', ff >= 0.999 ? 'Well fed' : 'Hunger', ff >= 0.999 ? 8 : -40 * (1 - ff)],
    ['water', 'Water short', -25 * (1 - waterHome(p))],
    ['goods', 'Civilian goods', (cg - 0.7) * 30],
    ['jobs', 'Unemployment', -Math.max(0, unemployment - 0.25) * 40],
    ['crowd', 'Overcrowding', p.pop.civilians > housingCap(p) ? -10 : 0],
    ['temple', 'Temple', p.settlement.buildings.some(b => b.type === 'temple') ? BUILDINGS.temple.amenity + (hasNode(civ, 'prosperity', 'festivals') ? 6 : 0) : 0],
    ['amenity', 'Amenities', localSum(p, 'amenity')],
    ['threat', 'Threat nearby', !warded && !p.settlement.buildings.some(b => b.type === 'watchtower') && p.neighbors.some(n => state.provinces[n].threat) ? -6 : 0],
    ['env', 'The land around', envHappiness(p)],
    ['land', 'The place itself', landMood(p)],
    ['dead', 'The raised dead', reanimationHappiness(civ, p)],
    ['held', 'People held back', mg?.held ? -3 : 0],
    ['friction', 'Newcomers and old folk', mg?.friction ? -FOREIGN.frictionHappiness : 0],
    ['poor', 'Poor households', p.hh?.poor ? -MONEY.poorHappiness : 0],
    ['comfort', 'Comfort', p.hh?.comfort > 0 ? MONEY.comfortHappiness : 0],
    ['war', 'War weariness', -Math.min(12, (civ.exhaustion || 0) / 8)],
    ['occupied', 'Occupation', p.occupier != null ? -10 : 0],
    ['faith', 'Faith', faithMood(state, civ, p)],
    ['culture', 'Culture', cultureMood(state, civ, p)],
    ['region', 'Distance and regional rule', regionMood(state, civ, p)],
    ['realm', 'Traditions, laws and edicts', modSum(civ, 'happiness', p.id)],
  ];
  let happy = 0;
  for (const [, , v] of H) happy += v;
  const happiness = Math.max(0, Math.min(100, r2(happy)));
  const S = [
    ['legit', 'Legitimacy', (civ.legitimacy - 50) * 0.2],
    ['unpaid', 'Unpaid bills', unpaid > 0 ? -8 : 0],
    ['capital', 'The capital', p.id === civ.capital ? 5 : 0],
  ];
  const rawOther = S.reduce((a, [, , v]) => a + v, 0);
  const other = Math.max(-30, Math.min(30, rawOther));
  const target = Math.max(0, Math.min(100, 50 + 0.4 * (happiness - 50) + other));
  return { H, happiness, S, other, capped: other !== rawOther, target, unemployment, workers: w, jobs: j };
}

export function applyCommand(state, cmd) {
  const civ = state.civs[cmd.civ];
  if (!civ) return { ok: false, reason: 'No such realm' };
  const p = cmd.prov !== undefined ? state.provinces[cmd.prov] : null;
  let why = null, detail = null;
  const army = cmd.army != null ? state.armies.find(a => a.id === cmd.army) : null;
  switch (cmd.type) {
    // ---- war (Prototype D)
    case 'doctrine': {
      const d = {};
      for (const k of ['aggression', 'reserve', 'retreat']) if (cmd[k] != null) d[k] = Number(cmd[k]);
      if (cmd.target != null) d.target = String(cmd.target);
      why = whyNotDoctrine(state, civ, d); if (why) break;
      setDoctrine(state, civ, d);
      break;
    }
    case 'muster': {
      why = whyNotMuster(state, civ, cmd); if (why) break;
      detail = { army: muster(state, civ, cmd).id };
      break;
    }
    case 'march': {
      // UX-01: a march may be queued after the current one (Shift + right-click), and may carry a task
      if (cmd.queue && army && army.civ === civ.id && (army.path.length || army.queue?.length)) {
        why = whyNotQueue(state, civ, army, cmd.to); if (why) break;
        (army.queue ||= []).push({ to: cmd.to, task: cmd.task === 'clear' ? 'clear' : null });
        break;
      }
      if (cmd.task === 'clear') { why = whyNotAssault(state, civ, army, cmd.to); if (why) break; }
      else if (army?.prov !== cmd.to || !cmd.task) { why = whyNotMove(state, civ, army, cmd.to); if (why) break; }
      army.queue = [];
      army.stance = null; // a direct order takes the army back from its commander's standing order
      army.task = cmd.task === 'clear' ? { kind: 'clear', prov: cmd.to } : null;
      if (army.prov !== cmd.to) moveArmy(state, army, cmd.to);
      break;
    }
    case 'stance': {
      // UX-01: a standing order for the army's commander (defend, patrol, guard, secure, relieve, hunt, withdraw, support)
      if (cmd.kind == null) {
        if (!army || army.civ !== civ.id) { why = 'Not your army'; break; }
        if (cmd.risk) { if (!RISK[cmd.risk]) { why = 'No such risk'; break; } if (army.stance) army.stance.risk = cmd.risk; break; } // only the risk changes
        army.stance = null; break;
      }
      why = whyNotStance(state, civ, army, cmd); if (why) break;
      setStance(state, civ, army, cmd);
      break;
    }
    case 'refitFleet': { const f = (state.fleets || []).find(x => x.id === cmd.fleet); why = whyNotRefit(state, civ, f); if (!why) refitFleet(state, civ, f); break; } // IND-01
    case 'buildFleet': {
      why = whyNotBuildFleet(state, civ, cmd.port, cmd.ships, cmd.fleet ?? null); if (why) break;
      detail = { fleet: buildFleet(state, civ, cmd.port, cmd.ships, cmd.fleet ?? null).id };
      break;
    }
    case 'sailFleet': {
      const f = (state.fleets || []).find(x => x.id === cmd.fleet);
      why = whyNotSail(state, civ, f, cmd.to); if (why) break;
      sailFleet(state, f, cmd.to);
      break;
    }
    case 'disbandFleet': {
      const f = (state.fleets || []).find(x => x.id === cmd.fleet);
      why = whyNotDisbandFleet(state, civ, f); if (why) break;
      disbandFleet(state, f);
      break;
    }
    case 'disbandArmy': {
      why = whyNotDisband(state, civ, army); if (why) break;
      disband(state, army);
      break;
    }
    case 'retreatBattle': {
      const b = state.battles.find(x => x.id === cmd.battle) || null;
      why = whyNotRetreat(state, civ, b); if (why) break;
      detail = soundRetreat(state, civ, b);
      break;
    }
    case 'plan': {
      why = whyNotPlan(state, civ, army, cmd.plan); if (why) break;
      detail = orderPlan(state, army, cmd.plan, state.battles.find(b => b.prov === army.prov && (b.armies || []).includes(army.id)) || null);
      break;
    }
    case 'command': {
      why = whyNotCommand(state, civ, army, cmd.char ?? null); if (why) break;
      setCommander(state, civ, army, cmd.char ?? null);
      break;
    }
    case 'declare': {
      why = whyNotDeclare(state, civ, cmd.target, cmd.objective, cmd.aim || null); if (why) break;
      why = politicalGate(state, civ, { kind: 'war', target: cmd.target, also: { authority: WAR.declareAuthority } }, cmd.force || civ.ai); if (why) break; // GOV-01
      detail = { war: declareWar(state, civ, cmd.target, cmd.objective, cmd.aim || null).id };
      break;
    }
    case 'peace': {
      const war = state.wars.find(w => w.id === cmd.war);
      const terms = { from: cmd.from ?? null, cede: cmd.cede || [], gold: cmd.gold | 0, ...(cmd.vassal ? { vassal: true } : {}), ...(cmd.aim ? { aim: true } : {}), ...(cmd.annex ? { annex: true } : {}) }; // LATE-01: annexation
      why = whyNotPeace(state, civ, war, terms); if (why) break;
      const rec = state.civs[opponentLeader(war, civ.id)];
      if (!rec.ai) {
        if (state.offers.some(o => o.kind === 'peace' && o.war === war.id && o.from === civ.id)) { why = 'An offer is already waiting for an answer'; break; }
        state.offers.push({ id: state.nextId++, kind: 'peace', from: civ.id, to: rec.id, war: war.id, terms, expires: state.day + 30 });
        log(state, rec.id, `${civ.short} proposes peace: ${termsText(state, terms)}.`);
        detail = { pending: true };
        break;
      }
      const ev = peaceUtility(state, war, civ.id, rec.id, terms);
      detail = ev;
      if (!ev.accept) { why = `${rec.short} declines (${ev.u}): ` + ev.factors.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(', '); break; }
      makePeace(state, war, terms, `agreed between ${civ.short} and ${rec.short}`);
      break;
    }
    case 'treaty': {
      why = whyNotTreaty(state, civ, cmd); if (why) break;
      const other = state.civs[cmd.to];
      const o = { kind: cmd.kind, to: cmd.to, good: cmd.good, qty: cmd.qty | 0, sell: !!cmd.sell };
      if (!other.ai) {
        if (state.offers.some(x => x.kind === 'treaty' && x.from === civ.id && x.to === other.id && x.o.kind === o.kind)) { why = 'An offer is already waiting for an answer'; break; }
        state.offers.push({ id: state.nextId++, kind: 'treaty', from: civ.id, to: other.id, o, expires: state.day + 30 });
        log(state, other.id, `${civ.short} proposes a ${DIPLO.treaties[o.kind].label.toLowerCase()}${o.kind === 'trade' ? ` (${o.sell ? 'they sell' : 'they buy'} ${o.qty} ${o.good} a month)` : ''}.`);
        detail = { pending: true };
        break;
      }
      const ev = treatyUtility(state, civ, other, o);
      detail = ev;
      if (!ev.accept) { why = `${other.short} declines (${ev.u}): ` + ev.factors.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(', '); break; }
      makeTreaty(state, civ, other, o);
      break;
    }
    case 'situation': { // ORD-01: initiatives in an international situation
      const s = (state.situations || []).find(x => x.id === cmd.id);
      why = whyNotInitiative(state, civ, s, cmd.act, cmd); if (why) break;
      why = initiative(state, civ, s, cmd.act, cmd);
      break;
    }
    case 'accord': { // ORD-01: a treaty of several clauses
      const o = { with: [].concat(cmd.with).map(Number), clauses: cmd.clauses || [], name: cmd.name || null };
      why = whyNotAccord(state, civ, o); if (why) break;
      const others = o.with.map(id => state.civs[id]);
      if (diploUsed(state, civ) >= diploCapacity(state, civ)) { why = `Diplomatic capacity full (${diploCapacity(state, civ)}: grow towns to add envoys)`; break; }
      const busy = others.find(x => diploUsed(state, x) >= diploCapacity(state, x));
      if (busy) { why = `${busy.short} has no envoys to spare`; break; }
      const human = others.find(x => !x.ai);
      if (human) {
        if (state.offers.some(x => x.kind === 'accord' && x.from === civ.id && x.to === human.id)) { why = 'An offer is already waiting for an answer'; break; }
        state.offers.push({ id: state.nextId++, kind: 'accord', from: civ.id, to: human.id, o, expires: state.day + 60 });
        log(state, human.id, `${civ.short} proposes an accord.`);
        detail = { pending: true };
        break;
      }
      const evs = others.map(x => accordUtility(state, civ, x, o.clauses, accordHooks));
      detail = evs[0];
      const no = evs.findIndex(ev => !ev.accept);
      if (no >= 0) { const ev = evs[no]; why = `${others[no].short} declines (${ev.u}): ` + ev.factors.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(', '); break; }
      makeAccord(state, [civ.id, ...o.with], o.clauses, { name: o.name });
      break;
    }
    case 'endAccord': {
      const x = (state.accords || []).find(a => a.id === cmd.id && a.parties.includes(civ.id));
      if (!x) { why = 'No such accord'; break; }
      if (x.form) { // ASP-7: leaving a union
        if (x.form === 'vassal' && x.head !== civ.id) { why = 'A vassal cannot simply leave: its fealty must be renounced (it breaks the union)'; if (!cmd.renounce) break; why = null; breachAccord(state, x, civ.id, 'it renounced its fealty'); refreshBonuses(state); break; }
        leaveUnion(state, civ, x, civ.id === x.head ? 'its head released the others' : 'it chose to leave');
        break;
      }
      endAccord(state, civ, x);
      break;
    }
    case 'union': { // ASP-7: found a union with other courts
      const o = { form: cmd.form, with: [].concat(cmd.with || []).map(Number), head: cmd.head ?? (FORMS[cmd.form]?.head ? civ.id : null) };
      why = whyNotUnion(state, civ, o); if (why) break;
      const parties = [civ.id, ...o.with];
      const busy = parties.map(id => state.civs[id]).find(x => diploUsed(state, x) >= diploCapacity(state, x));
      if (busy) { why = busy === civ ? `Diplomatic capacity full (${diploCapacity(state, civ)}: grow towns to add envoys)` : `${busy.short} has no envoys to spare`; break; }
      const clauses = formClauses(state, o.form, parties, o.head);
      const human = o.with.map(id => state.civs[id]).find(x => !x.ai);
      if (human) {
        if (state.offers.some(x => x.kind === 'union' && x.from === civ.id && x.to === human.id)) { why = 'An offer is already waiting for an answer'; break; }
        state.offers.push({ id: state.nextId++, kind: 'union', from: civ.id, to: human.id, o, expires: state.day + 60 });
        log(state, human.id, `${civ.short} proposes a ${FORMS[o.form].label.toLowerCase()}.`);
        detail = { pending: true };
        break;
      }
      const evs = o.with.map(id => accordUtility(state, civ, state.civs[id], clauses, accordHooks));
      detail = evs[0];
      const no = evs.findIndex(ev => !ev.accept);
      if (no >= 0) { const ev = evs[no]; why = `${state.civs[o.with[no]].short} declines (${ev.u}): ` + ev.factors.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(', '); break; }
      makeUnion(state, o.form, parties, o.head);
      break;
    }
    case 'vassalLevy': { // ASP-7: the overlord sets its vassal's levy
      const x = (state.accords || []).find(a => a.id === cmd.id && a.form === 'vassal' && a.head === civ.id);
      if (!x) { why = 'No such vassal'; break; }
      if (!UNION.levies[cmd.levy]) { why = 'Choose a levy'; break; }
      x.levy = cmd.levy;
      log(state, civ.id, `The levy on ${state.civs[x.parties.find(p => p !== civ.id)].short} is set to ${cmd.levy} (${UNION.levies[cmd.levy] * 100}% of its taxes).`);
      break;
    }
    case 'unite': { // ASP-7: unite the crowns of a personal union
      const x = (state.accords || []).find(a => a.id === cmd.id);
      why = whyNotUnite(state, civ, x); if (why) break;
      uniteCrowns(state, civ, x);
      break;
    }
    case 'land': { const r = landCommand(state, civ, cmd); why = r.ok ? null : r.reason; break; } // LGS-01: clear a blocker, name a town's calling
    case 'region': { // ASP-12: regional capitals, governors, autonomy, risings
      why = regionCommand(state, civ, cmd);
      break;
    }
    case 'reignAim': { // ASP-10: the ruler chooses the aim of the reign
      why = whyNotAim(state, civ, cmd.i); if (why) break;
      chooseAim(state, civ, cmd.i);
      break;
    }
    case 'faith': { // ASP-8: the court's choices in matters of faith and culture
      const a = cmd.action;
      if (a === 'adopt') { why = whyNotAdopt(state, civ, cmd.faith); if (!why) adoptFaith(state, civ, cmd.faith); }
      else if (a === 'policy') { why = whyNotPolicy(state, civ, cmd.policy); if (!why) setPolicy(state, civ, cmd.policy); }
      else if (a === 'accept') { why = whyNotAccept(state, civ, cmd.culture); if (!why) acceptCulture(state, civ, cmd.culture); }
      else if (a === 'release') { if (!(civ.accepted || []).includes(cmd.culture)) why = 'Not an accepted culture'; else releaseCulture(state, civ, cmd.culture); }
      else if (a === 'reform') { why = whyNotReformation(state, civ); if (!why) reformation(state, civ); }
      else why = 'Unknown action';
      break;
    }
    case 'vote': { // ASP-7: a vote in an international congress
      const m = summitOf(state, cmd.id);
      why = whyNotVote(state, civ, m, cmd.res); if (why) break;
      castVote(state, civ, m, cmd.res, cmd.vote);
      break;
    }
    case 'fedVote': { // ASP-7: the player's vote in the federal council
      if (!POLICIES[cmd.policy]) { why = 'Choose a policy'; break; }
      if (!unionsOf(state, civ.id).some(x => x.form === 'federation')) { why = 'You belong to no federation'; break; }
      civ.fedVote = cmd.policy;
      break;
    }
    case 'cancelTreaty': {
      const t = state.treaties.find(x => x.id === cmd.id && (x.a === civ.id || x.b === civ.id));
      if (!t) { why = 'No such agreement'; break; }
      cancelTreaty(state, civ, t);
      break;
    }
    case 'answer': {
      const i = state.offers.findIndex(o => o.id === cmd.id && o.to === civ.id);
      if (i < 0) { why = 'No such offer'; break; }
      const o = state.offers[i];
      state.offers.splice(i, 1);
      const from = state.civs[o.from];
      // ORD-01: a demand or a request for inspectors in an international situation
      if (o.kind === 'situation' || o.kind === 'inspection') {
        const s = (state.situations || []).find(x => x.id === o.sit && !x.ended);
        if (!s) { why = 'The situation has ended'; break; }
        if (o.kind === 'situation') answerDemand(state, s, !!cmd.accept, cmd.accept ? 'by the crown\'s decision' : 'the crown will not bow');
        else answerInspection(state, s, o.from, !!cmd.accept);
        break;
      }
      if (!cmd.accept) { log(state, civ.id, `You declined ${from.short}'s offer.`); log(state, from.id, `${civ.short} declined our offer.`); break; }
      if (o.kind === 'loan') {
        why = whyNotBorrowAbroad(state, from, civ, o.amount); if (why) { why = 'No longer valid: ' + why; break; }
        lendAbroad(state, civ, from, o.amount);
      } else if (o.kind === 'accord') {
        why = whyNotAccord(state, from, o.o); if (why) { why = 'No longer valid: ' + why; break; }
        makeAccord(state, [from.id, ...[].concat(o.o.with)], o.o.clauses, { name: o.o.name || null });
      } else if (o.kind === 'union') { // ASP-7
        why = whyNotUnion(state, from, o.o); if (why) { why = 'No longer valid: ' + why; break; }
        makeUnion(state, o.o.form, [from.id, ...o.o.with], o.o.head);
      } else if (o.kind === 'peace') {
        const war = state.wars.find(w => w.id === o.war);
        why = whyNotPeace(state, from, war, o.terms); if (why) { why = 'No longer valid: ' + why; break; }
        makePeace(state, war, o.terms, `agreed between ${from.short} and ${civ.short}`);
      } else {
        why = whyNotTreaty(state, from, o.o); if (why) { why = 'No longer valid: ' + why; break; }
        makeTreaty(state, from, civ, o.o);
      }
      break;
    }
    case 'build': {
      why = whyNotBuild(state, civ, p, cmd.building); if (why) break;
      const def = BUILDINGS[cmd.building];
      const cost = buildCost(p, cmd.building, civ);
      payCost(civ, cost, 'construction');
      if (def.unityCost) post(civ, 'unity', -def.unityCost, 'institutions');
      const days = buildDays(state, civ, def.days); // a Master of works
      p.settlement.construction.push({ id: state.nextId++, type: cmd.building, daysLeft: days, total: days, paid: cost });
      break;
    }
    case 'institution': {
      why = whyNotInstitution(state, civ, cmd.inst, cmd.act); if (why) break;
      respond(state, civ, cmd.inst, cmd.act);
      break;
    }
    case 'appoint': {
      why = whyNotAppoint(state, civ, cmd.post, cmd.char ?? null); if (why) break;
      appoint(state, civ, cmd.post, cmd.char ?? null);
      break;
    }
    case 'renameEntry': {
      why = whyNotRename(civ, cmd.id, cmd.name); if (why) break;
      renameEntry(civ, cmd.id, cmd.name);
      break;
    }
    case 'secrecy': {
      why = whyNotSecrecy(state, civ, cmd.on); if (why) break;
      civ.secrecy = !!cmd.on;
      log(state, civ.id, cmd.on ? `${civ.short}'s guilds keep their secrets: half as much knowledge leaks abroad.` : `${civ.short} lifts guild secrecy.`);
      break;
    }
    case 'buildLink': {
      why = whyNotBuildLink(state, civ, cmd.from, cmd.to); if (why) break;
      buildLink(state, civ, cmd.from, cmd.to);
      break;
    }
    case 'damageLink': {
      why = whyNotDamageLink(state, civ, cmd.from, cmd.to); if (why) break;
      damageLink(state, civ, cmd.from, cmd.to);
      break;
    }
    case 'cancelBuild': {
      const s = p?.settlement; const i = s ? s.construction.findIndex(c => c.id === cmd.id) : -1;
      if (p?.owner !== civ.id || i < 0) { why = 'Nothing to cancel'; break; }
      if (s.construction[i].private) { why = 'The townsfolk are building it with their own money'; break; }
      // Work already done is spent; materials not yet used return in proportion.
      const c = s.construction[i]; const share = c.daysLeft / c.total;
      for (const k in c.paid) post(civ, k, Math.floor(c.paid[k] * share * 100) / 100, 'construction refund');
      s.construction.splice(i, 1);
      break;
    }
    case 'demolish': {
      const s = p?.settlement; const i = s ? s.buildings.findIndex(b => b.id === cmd.id) : -1;
      if (p?.owner !== civ.id || i < 0) { why = 'Nothing to demolish'; break; }
      s.buildings.splice(i, 1);
      break;
    }
    case 'borrow': {
      const amt = Math.floor(+cmd.amount || 0);
      why = whyNotBorrow(state, civ, amt); if (why) break;
      detail = { loan: borrow(state, civ, amt).id };
      break;
    }
    case 'borrowAbroad': {
      const L = state.civs[cmd.from], amt = Math.floor(+cmd.amount || 0);
      why = whyNotBorrowAbroad(state, civ, L, amt); if (why) break;
      if (!L.ai) {
        if (state.offers.some(x => x.kind === 'loan' && x.from === civ.id && x.to === L.id)) { why = 'A request is already waiting for an answer'; break; }
        state.offers.push({ id: state.nextId++, kind: 'loan', from: civ.id, to: L.id, amount: amt, expires: state.day + 30 });
        log(state, L.id, `${civ.short} asks us for a loan of ${amt} gold.`);
        detail = { pending: true };
        break;
      }
      const ans = lenderAnswer(state, L, civ, amt);
      if (!ans.ok) { why = `${L.short} declines: ${ans.why}`; break; }
      detail = { loan: lendAbroad(state, L, civ, amt).id };
      break;
    }
    case 'repay': {
      why = whyNotRepay(state, civ, cmd.id, +cmd.amount); if (why) break;
      detail = { gold: repay(state, civ, cmd.id, +cmd.amount) };
      break;
    }
    case 'levy': {
      why = whyNotLevy(state, civ); if (why) break;
      detail = { gold: levy(state, civ) };
      break;
    }
    case 'setPrivateBuilding': {
      if (!PRIVATE[cmd.value]) { why = 'Unknown policy'; break; }
      civ.privateBuilding = cmd.value;
      break;
    }
    case 'setMobility': {
      if (!MOBILITY[cmd.value]) { why = 'Unknown policy'; break; }
      civ.mobility = cmd.value;
      break;
    }
    case 'setAdmission': {
      if (!ADMISSION[cmd.value]) { why = 'Unknown policy'; break; }
      civ.admission = cmd.value;
      break;
    }
    case 'setMethod': {
      const b = p?.settlement?.buildings.find(x => x.id === cmd.id);
      const m = b && BUILDINGS[b.type].methods[cmd.method];
      if (p?.owner !== civ.id || !m) { why = 'Unknown method'; break; }
      why = whyNotMethod(state, civ, p, b, cmd.method); if (why) break;
      b.method = cmd.method;
      break;
    }
    case 'upgrade': {
      why = whyNotUpgrade(state, civ, p); if (why) break;
      const next = TIERS[p.settlement.tier + 1];
      payCost(civ, next.cost, 'construction');
      const days = buildDays(state, civ, next.days);
      p.settlement.upgrade = { toTier: p.settlement.tier + 1, daysLeft: days, total: days };
      break;
    }
    case 'explore': {
      const ex = state.explorers.find(e => e.id === cmd.explorer && e.civ === civ.id);
      if (!ex) { why = 'No such explorer'; break; }
      why = whyNotExplore(state, civ, cmd.target); if (why) break;
      const path = findPath(state, ex.prov, cmd.target);
      if (!path) { why = 'No route'; break; }
      ex.path = path.slice(1); ex.task = { type: 'survey', target: cmd.target };
      ex.daysLeft = ex.path.length ? moveDays(state, ex.path[0], ex.prov) : surveyDays(civ);
      if (!ex.path.length) ex.task.surveying = true;
      break;
    }
    case 'chartSea': { // surveyors chart a sea, as they survey land
      const ex = state.explorers.find(e => e.id === cmd.explorer && e.civ === civ.id);
      if (!ex) { why = 'No such surveyors'; break; }
      why = whyNotChartSea(state, civ, cmd.sea); if (why) break;
      const plan = chartSeaDays(state, civ, cmd.sea, surveyDays(civ));
      const path = findPath(state, ex.prov, plan.port);
      if (!path) { why = 'No road leads to a port'; break; }
      ex.path = path.slice(1); ex.task = { type: 'chart', sea: cmd.sea, target: plan.port };
      ex.daysLeft = ex.path.length ? moveDays(state, ex.path[0], ex.prov) : plan.sea;
      if (!ex.path.length) ex.task.surveying = true;
      detail = { days: (ex.path.length ? routeDays(state, path) : 0) + plan.sea };
      break;
    }
    case 'claim': {
      why = whyNotClaim(state, civ, p); if (why) break;
      const cost = charterCost(state, civ);
      post(civ, 'authority', -cost, 'frontier charters');
      civ.charters.push({ prov: p.id, daysLeft: FRONTIER.charterDays, total: FRONTIER.charterDays, cost });
      log(state, civ.id, `${civ.short} opened a frontier charter for ${p.name}.`, true);
      break;
    }
    case 'cancelClaim': {
      const i = civ.charters.findIndex(c => c.prov === cmd.prov);
      if (i < 0) { why = 'No charter'; break; }
      civ.charters.splice(i, 1); // Authority already committed is not refunded (work was done)
      break;
    }
    case 'settle': {
      why = whyNotSettle(state, civ, p); if (why) break;
      const src = settleSource(state, civ, p);
      const cost = settleCost(civ);
      payCost(civ, cost, 'colonization');
      src.pop.civilians -= FRONTIER.settlers;
      state.operations.push({ id: state.nextId++, civ: civ.id, type: 'settle', prov: p.id, from: src.id, people: FRONTIER.settlers, daysLeft: FRONTIER.settleDays, total: FRONTIER.settleDays });
      break;
    }
    case 'research': {
      why = whyNotResearch(state, civ, cmd.field, cmd.tech); if (why) break;
      const r = civ.research[cmd.field];
      r.active = cmd.tech; r.progress = r.bank || 0; r.bank = 0; r.cost = studyCost(civ, cmd.tech);
      break;
    }
    case 'tradition': {
      why = whyNotTradition(state, civ, cmd.family, cmd.node); if (why) break;
      const cost = traditionCost(civ, cmd.node);
      post(civ, 'unity', -cost, 'traditions');
      if (cmd.node === 'adopt') civ.traditions[cmd.family] = { adopted: true, nodes: [] };
      else civ.traditions[cmd.family].nodes.push(TRADITIONS[cmd.family].nodes[cmd.node].id);
      const label = cmd.node === 'adopt' ? TRADITIONS[cmd.family].adopt.label : TRADITIONS[cmd.family].nodes[cmd.node].label;
      civ.traditionHistory.push({ day: state.day, family: cmd.family, node: cmd.node });
      log(state, civ.id, `${civ.short} embraced the tradition of ${label}.`);
      if (cmd.node === 0 && cmd.family === 'expansion') {
        state.explorers.push({ id: state.nextId++, civ: civ.id, prov: civ.capital, path: [], daysLeft: 0, task: null, name: 'Pathfinders' });
      }
      break;
    }
    case 'trade': {
      why = whyNotTrade(state, civ, cmd.good, cmd.qty); if (why) break;
      const q = cmd.qty;
      if (q > 0) {
        post(civ, 'gold', -r2(q * marketPrice(civ, cmd.good, 'buy')), 'imports');
        post(civ, cmd.good, q, 'imports');
      } else {
        post(civ, cmd.good, q, 'exports');
        post(civ, 'gold', r2(-q * marketPrice(civ, cmd.good, 'sell')), 'exports');
      }
      civ.marketUsed[cmd.good] = (civ.marketUsed[cmd.good] || 0) + Math.abs(q);
      break;
    }
    case 'recruit': {
      why = whyNotRecruit(state, civ); if (why) break;
      payCost(civ, recruitCost(civ), 'recruitment');
      const cap = state.provinces[civ.capital];
      cap.pop.civilians -= MILITARY.recruitBatch;
      state.operations.push({ id: state.nextId++, civ: civ.id, type: 'recruit', people: MILITARY.recruitBatch, daysLeft: recruitDays(civ), total: recruitDays(civ) });
      break;
    }
    case 'disband': {
      const n = Math.min(cmd.n || MILITARY.recruitBatch, civ.troops);
      if (n <= 0 || civ.troops - n < 0) { why = 'No troops to disband'; break; }
      civ.troops -= n;
      state.provinces[civ.capital].pop.civilians += n;
      break;
    }
    case 'clear': {
      why = whyNotClear(state, civ, p, cmd.troops); if (why) break;
      civ.troops -= cmd.troops; civ.troopsAway += cmd.troops;
      const from = civ.capital;
      const path = findPath(state, from, p.id) || [from, p.id];
      const days = routeDays(state, path);
      state.operations.push({ id: state.nextId++, civ: civ.id, type: 'clear', prov: p.id, people: cmd.troops, daysLeft: days, total: days, back: days });
      break;
    }
    case 'office': {
      if (cmd.delta > 0) civ.offices += 1;
      else if (civ.offices > 1 && civ.charters.length < charterSlots(civ)) civ.offices -= 1;
      else why = 'Cannot close the office while it is busy';
      break;
    }
    case 'expedition': {
      // a company goes as one group; a loose list of adventurers is still accepted
      const k = cmd.company != null ? state.companies.find(x => x.id === cmd.company && x.civ === civ.id) : null;
      why = cmd.company != null ? whyNotCompanyExpedition(state, civ, cmd.site, cmd.company, cmd.policy) : whyNotExpedition(state, civ, cmd.site, cmd.members, cmd.policy);
      if (why) break;
      const members = k ? expeditionMembers(state, k) : cmd.members;
      const exp = launch(state, civ, cmd.site, members, cmd.policy || 'balanced');
      if (k) {
        exp.company = k.id;
        k.assignment = { kind: 'expedition', exp: exp.id };
        k.history.push({ day: state.day, text: `Set out for the ruin at ${state.provinces[cmd.site].name}.` });
      }
      break;
    }
    case 'autoTrain': civ.autoTrain = !!cmd.on; break;
    case 'ackEvent': why = ackEvent(civ, cmd.id); break;
    case 'chooseEvent': why = chooseEvent(state, civ, cmd.id, cmd.option); break;
    case 'setAsideStory': why = setAsideStory(state, civ, cmd.on !== false); break;
    case 'pact': why = swearPact(state, civ, cmd.patron); break; // Demonology
    case 'feedPatron': why = feedPatron(state, civ, cmd.what, cmd.amount); break;
    case 'renouncePact': why = renounce(state, civ); break;
    case 'tithe': why = setTithe(state, civ, cmd.share); break; // Haruspicy: the altars' share of the harvest
    case 'cast': why = castSpell(state, civ, cmd.spell, { prov: cmd.prov, army: cmd.army, to: cmd.to }); break; // ASP-2
    case 'beginWork': why = beginWork(state, civ, cmd.work, cmd.prov); break; // ASP-3
    case 'abandonWork': why = abandonWork(state, civ); break;
    case 'unleash': why = unleash(state, civ, cmd.work, cmd.prov); break;
    case 'courtMinor': why = courtMinor(state, civ, minorById(state, cmd.minor)); break; // ASP-4
    case 'minorQuest': why = answerQuest(state, civ, minorById(state, cmd.minor)); break;
    case 'hireMinor': why = hire(state, civ, minorById(state, cmd.minor)); break;
    case 'integrateMinor': why = integrate(state, civ, minorById(state, cmd.minor)); break;
    case 'subdueMinor': why = subdue(state, civ, minorById(state, cmd.minor)); break;
    case 'sellFind': {
      const f = (state.finds || []).find(x => x.id === cmd.id && x.holder === civ.id);
      if (!f) { why = 'Not in your treasury'; break; }
      sellFind(state, civ, f); // GEN-01: a company's find is split between its purse and the crown
      break;
    }
    case 'foundSchool': why = foundSchool(state, civ, cmd.school, cmd.prov); break; // MSC-01
    case 'buyRelic': {
      const item = state.items.find(i => i.id === cmd.item);
      why = whyNotBuyRelic(state, civ, item); if (why) break;
      buyRelic(state, civ, item);
      break;
    }
    case 'retire': {
      const c = state.characters.find(x => x.id === cmd.char);
      why = whyNotRetire(state, civ, c); if (why) break;
      retire(state, civ, c);
      break;
    }
    case 'voyage': { // VOY-01: a company at sea
      const k = state.companies.find(x => x.id === cmd.company && x.civ === civ.id);
      if (!k) { why = 'No such company'; break; }
      if (k.assignment) { why = busyWhy(state, k); break; }
      const members = expeditionMembers(state, k);
      if (!members.length) { why = `No one in ${k.name} is fit to sail`; break; }
      why = whyNotVoyage(state, civ, cmd.kind, cmd.target, members, cmd.policy || 'balanced') || whyNotRoles(state, members, cmd.roles);
      if (why) break;
      const v = launchVoyage(state, civ, cmd.kind, cmd.target, members, cmd.policy || 'balanced', cmd.roles || null);
      v.company = k.id;
      k.assignment = { kind: 'voyage', voy: v.id };
      k.history.push({ day: state.day, text: `Took ship at ${state.provinces[v.port].name}: ${v.title.replace(/^./, c => c.toLowerCase())}.` });
      detail = { voyage: v.id };
      break;
    }
    case 'voyChoose': {
      const v = (state.voyages || []).find(x => x.id === cmd.voy && x.civ === civ.id);
      why = v ? voyChoose(state, v, cmd.option, cmd.actor) : 'No such voyage';
      break;
    }
    case 'voyRecall': {
      const v = (state.voyages || []).find(x => x.id === cmd.voy && x.civ === civ.id);
      why = v ? voyageRecall(state, v) : 'No such voyage';
      break;
    }
    case 'expChoose': {
      const exp = state.expeditions.find(e => e.id === cmd.exp && e.civ === civ.id);
      if (!exp) { why = 'No such expedition'; break; }
      why = choose(state, exp, cmd.option, cmd.actor);
      break;
    }
    case 'expRecall': {
      const exp = state.expeditions.find(e => e.id === cmd.exp && e.civ === civ.id);
      if (!exp || exp.phase === 'done' || exp.phase === 'home') { why = 'Nothing to recall'; break; }
      if (exp.phase === 'out') { exp.phase = 'home'; exp.daysLeft = exp.travelDays - exp.daysLeft; exp.decision = null; }
      else { exp.acting = null; exp.phase = 'home'; exp.daysLeft = exp.travelDays; exp.decision = null; }
      exp.outcome = exp.outcome || 'recalled';
      exp.log.push({ day: state.day, text: 'Recalled by the crown.' });
      break;
    }
    case 'hire': {
      const cand = civ.hall && civ.hall[cmd.index];
      if (!cand) { why = 'No such candidate'; break; }
      const roster = rosterOf(state, civ.id); // GEN-01: the retired keep no active place
      if (roster.length >= 10) { why = 'Your hall holds at most ten adventurers'; break; }
      const capP = state.provinces[civ.capital];
      if (!capP.pop || capP.pop.civilians < 1000) { why = 'The capital cannot spare anyone'; break; }
      const cost = hireCost(cand);
      // GEN-01: a company may hire from its own purse, straight into its ranks
      const payer = cmd.company != null ? state.companies.find(x => x.id === cmd.company && x.civ === civ.id && !x.fallen) : null;
      if (cmd.company != null) {
        if (!payer) { why = 'No such company'; break; }
        if ((payer.funds || 0) < cost) { why = `${payer.name}'s purse holds ${Math.floor(payer.funds || 0)} of ${cost} gold`; break; }
        if (activeMembers(state, payer).length >= OPS.maxMembers) { why = `At most ${OPS.maxMembers} members`; break; }
        if (payer.assignment && payer.assignment.kind !== 'rest') { why = `${payer.name} is on assignment`; break; }
      } else if (civ.stock.gold < cost) { why = `Costs ${cost} gold`; break; }
      if (payer) { payer.funds -= cost; payer.history.push({ day: state.day, text: `Hired ${cand.name} for ${cost} gold from the purse.` }); }
      else post(civ, 'gold', -cost, 'adventurers');
      cand.id = state.nextId++; cand.civ = civ.id;
      capP.pop.civilians -= 1;
      cand.company = null;
      state.characters.push(cand);
      civ.hall.splice(cmd.index, 1);
      delete cand.until;
      if (payer) joinCompany(state, payer, cand);
      log(state, civ.id, `${cand.name}, ${ANCESTRIES[cand.ancestry]?.label.toLowerCase() || cand.ancestry} ${cand.profession.replace(/_/g, " ")}, joined your service.`);
      break;
    }
    case 'dismiss': {
      const c = state.characters.find(x => x.id === cmd.char && x.civ === civ.id);
      if (!c || c.health === 'dead' || c.status !== 'home') { why = 'Cannot dismiss now'; break; }
      if (companyOf(state, c)?.assignment) { why = 'Their company is on assignment'; break; }
      if (companyOf(state, c)) leaveCompany(state, companyOf(state, c), c, 'was dismissed');
      state.characters.splice(state.characters.indexOf(c), 1);
      state.provinces[civ.capital].pop.civilians += 1; // returns to ordinary life
      break;
    }
    case 'train': {
      const c = state.characters.find(x => x.id === cmd.char && x.civ === civ.id);
      if (!c || !ATTRS.includes(cmd.attr)) { why = 'Unknown'; break; }
      if (c.attrPoints <= 0) { why = 'No attribute points to spend'; break; }
      if (c.attrs[cmd.attr] >= 20) { why = 'Already at 20'; break; }
      c.attrs[cmd.attr] += 1; c.attrPoints -= 1; c.attrSpent += 1;
      break;
    }
    case 'advance': { // CLS-01: train into a new profession
      const c = state.characters.find(x => x.id === cmd.char && x.civ === civ.id);
      why = whyNotAdvance(state, civ, c, cmd.to); if (why) break;
      startAdvance(state, civ, c, cmd.to);
      break;
    }
    case 'ascend': {
      why = whyNotAscend(state, civ, cmd.ascension); if (why) break;
      ascend(state, civ, cmd.ascension);
      break;
    }
    case 'wish': why = toggleWish(state, civ, cmd.tech); break; // ASP-5: the research wish list
    case 'pattern': why = setPattern(civ, cmd.unit, { armour: cmd.armour, ench: cmd.ench }); break; // ASP-6: the regiment designer
    case 'shelve': {
      why = whyNotShelve(state, civ, cmd.field, cmd.tech); if (why) break;
      const r = civ.research[cmd.field];
      r.offers = r.offers.filter(x => x !== cmd.tech); (r.shelved ||= []).push(cmd.tech);
      drawOffers(state, civ, cmd.field);
      break;
    }
    case 'focus': {
      why = whyNotFocus(civ, cmd.field); if (why) break;
      toggleFocus(civ, cmd.field);
      break;
    }
    case 'directResearch': {
      why = whyNotDirect(state, civ, cmd.field, cmd.tech); if (why) break;
      const r = civ.research[cmd.field];
      r.active = cmd.tech; r.progress = r.bank || 0; r.bank = 0; r.cost = directCost(civ, cmd.tech); r.directed = true;
      civ.stats.directed = (civ.stats.directed || 0) + 1;
      log(state, civ.id, `${civ.short} sets its scholars deliberately on ${TECHS[cmd.tech].label}, at greater cost.`);
      break;
    }
    case 'researchDiscovery': {
      const d = (civ.discoveries || []).find(x => x.tech === cmd.tech);
      if (!d) { why = 'No such opportunity'; break; }
      const t = TECHS[d.tech]; const r = civ.research[t.field];
      if (r.active) { why = 'A project is already running in this field'; break; }
      if (!discoveryAvailable(state, civ, d)) { why = 'The relic this study depends on is not in your custody'; break; }
      why = discoveryPrereq(civ, d); if (why) break;
      r.active = d.tech; r.progress = 0; r.cost = Math.round(discoveryCost(d) * licenceFactor(state, civ, d)); r.falseLead = !!d.falseLead; // GEN-01: under licence
      break;
    }
    // ---- companies and special operations (OPS-01)
    case 'formCompany': {
      why = whyNotForm(state, civ, cmd.name, cmd.members); if (why) break;
      detail = { company: formCompany(state, civ, cmd.name, cmd.members).id };
      break;
    }
    case 'joinCompany': {
      const c = state.characters.find(x => x.id === cmd.char);
      const k = state.companies.find(x => x.id === cmd.company);
      if (!k) { why = 'No such company'; break; }
      why = whyNotJoin(state, civ, c, k); if (why) break;
      joinCompany(state, k, c);
      break;
    }
    case 'leaveCompany': {
      const c = state.characters.find(x => x.id === cmd.char && x.civ === civ.id);
      const k = c && companyOf(state, c);
      if (!k) { why = 'Not in a company'; break; }
      if (k.assignment) { why = `${k.name} is on assignment`; break; }
      leaveCompany(state, k, c);
      break;
    }
    case 'renameCompany': {
      const k = state.companies.find(x => x.id === cmd.company && x.civ === civ.id);
      const name = String(cmd.name || '').trim().slice(0, 40);
      if (!k || !name) { why = 'Give the company a name'; break; }
      k.history.push({ day: state.day, text: `Renamed from ${k.name}.` });
      k.name = name;
      break;
    }
    case 'operation': {
      const plan = { company: cmd.company, kind: cmd.kind, target: cmd.target, tech: cmd.tech || null, cover: cmd.cover, method: cmd.method, site: cmd.site ?? null, char: cmd.char ?? null };
      why = whyNotOp(state, civ, plan); if (why) break;
      detail = { op: launchOp(state, civ, plan).id };
      break;
    }
    case 'recallOp': {
      const op = state.ops.find(o => o.id === cmd.op && o.civ === civ.id && o.stage !== 'done');
      if (!op) { why = 'No such operation'; break; }
      if (op.stage === 'extract') { why = 'Already on the way home'; break; }
      recallOp(state, op);
      break;
    }
    case 'guard': {
      const k = state.companies.find(x => x.id === cmd.company);
      why = whyNotGuard(state, civ, k, !!cmd.on); if (why) break;
      setGuard(state, civ, k, !!cmd.on);
      break;
    }
    case 'ransom': {
      const c = state.characters.find(x => x.id === cmd.char);
      why = whyNotRansom(state, civ, c); if (why) break;
      payRansom(state, civ, c);
      break;
    }
    case 'borders': {
      if (!OPS.borders[cmd.value]) { why = 'Unknown policy'; break; }
      if (civ.borders === cmd.value) { why = 'Already the policy'; break; }
      civ.borders = cmd.value;
      log(state, civ.id, `${civ.short} adopts ${OPS.borders[cmd.value].label.toLowerCase()}.`, true);
      break;
    }
    case 'talent': {
      const c = state.characters.find(x => x.id === cmd.char && x.civ === civ.id);
      why = whyNotTalent(state, c, cmd.node); if (why) break;
      learnTalent(c, cmd.node);
      break;
    }
    case 'law': {
      why = whyNotLaw(state, civ, cmd.value); if (why) break;
      why = politicalGate(state, civ, { kind: 'law', value: cmd.value, also: { authority: cmd.value === 'permitted' ? REANIMATION.permitAuthority : REANIMATION.repealAuthority } }, cmd.force || civ.ai); if (why) break; // GOV-01
      setLaw(state, civ, cmd.value);
      break;
    }
    case 'layToRest': {
      why = whyNotLayToRest(state, civ, p); if (why) break;
      layToRest(state, civ, p);
      break;
    }
    case 'restore': {
      if (!p || p.owner !== civ.id) { why = 'Not your province'; break; }
      if (!INFLUENCES[cmd.kind] || !(p.env && p.env[cmd.kind])) { why = 'Nothing to restore'; break; }
      if (p.restore) { why = 'A restoration project is already running here'; break; }
      p.restore = { civ: civ.id, kind: cmd.kind, paid: false, since: state.day };
      break;
    }
    case 'cancelRestore': {
      if (!p || !p.restore || p.restore.civ !== civ.id) { why = 'No project to stop'; break; }
      delete p.restore;
      break;
    }
    // ---- Grand Ambition and the regional crisis (Prototype E)
    case 'civic': {
      const replace = cmd.replace != null && CIVICS[cmd.replace] ? cmd.replace : null;
      why = whyNotCivic(state, civ, cmd.civic, replace) || politicalGate(state, civ, { kind: 'civic', civic: cmd.civic, also: replace != null ? GOV.swapCost : GOV.civicCost }, cmd.force || civ.ai); // GOV-01
      if (!why) adoptCivic(state, civ, cmd.civic, replace);
      break;
    }
    case 'politics': { // GOV-01: the government's own actions
      why = whyNotPolitics(state, civ, cmd); if (why) break;
      if (cmd.action === 'emergency') { why = politicalGate(state, civ, { kind: 'emergency' }, cmd.force || civ.ai); if (why) break; }
      if (cmd.action === 'host') { why = politicalGate(state, civ, { kind: 'mobilise' }, cmd.force || civ.ai); if (why) break; }
      if (cmd.action === 'council') { why = politicalGate(state, civ, { kind: 'doctrine', d: cmd.d }, cmd.force || civ.ai); if (why) break; }
      detail = doPolitics(state, civ, cmd) || null;
      break;
    }
    case 'reform': {
      why = whyNotReform(state, civ, cmd.to) || politicalGate(state, civ, { kind: 'reform', to: cmd.to, also: GOV.reformCost }, cmd.force || civ.ai); // GOV-01
      if (!why) reform(state, civ, cmd.to);
      break;
    }
    case 'ambition': {
      const kind = ['restoration', 'empire', 'mortality'].includes(cmd.kind) ? cmd.kind : 'restoration';
      if (cmd.action === 'proclaim') { why = whyNotProclaim(state, civ, kind); if (!why) proclaim(state, civ, kind); }
      else if (cmd.action === 'anchor') { why = whyNotAnchor(state, civ, p); if (!why) startAnchor(state, civ, p); }
      else if (cmd.action === 'heart') { why = whyNotHeart(state, civ); if (!why) startHeart(state, civ); }
      else if (cmd.action === 'abandon') why = abandon(state, civ);
      else why = 'Unknown action';
      break;
    }
    case 'vigil': {
      why = whyNotVigil(state, civ, cmd.danger); if (!why) keepVigil(state, civ, cmd.danger);
      break;
    }
    case 'covenant': {
      why = whyNotCovenant(state, civ, cmd.join !== false); if (!why) (cmd.join !== false ? joinCovenant : leaveCovenant)(state, civ);
      break;
    }
    case 'reckon': {
      why = whyNotReckon(state, civ, cmd.action, cmd.prov, cmd.troops || 0); if (!why) startReckon(state, civ, cmd.action, cmd.prov, cmd.troops || 0);
      break;
    }
    case 'crisis': {
      why = whyNotCrisis(state, civ, cmd.action, cmd.prov, cmd.troops | 0); if (why) break;
      startCrisis(state, civ, cmd.action, cmd.prov, cmd.troops | 0);
      break;
    }
    case 'splitArmy': {
      why = whyNotSplit(state, civ, army); if (why) break;
      detail = { army: splitArmy(state, civ, army).id };
      break;
    }
    case 'gift': {
      why = whyNotGift(state, civ, cmd.to, cmd.amount); if (why) break;
      sendGift(state, civ, state.civs[cmd.to], cmd.amount);
      break;
    }
    case 'delegateDomain': {
      if (!DOMAINS[cmd.domain]) { why = 'No such domain'; break; }
      (civ.delegate ||= {})[cmd.domain] = !!cmd.on;
      break;
    }
    case 'setMandate': {
      const m = { ...MANDATE.defaults, ...(civ.mandate || {}) };
      if (cmd.focus != null) { if (!MANDATE.focus[cmd.focus]) { why = 'No such priority'; break; } m.focus = cmd.focus; }
      if (cmd.budget !== undefined) { if (!MANDATE.budgets.includes(cmd.budget)) { why = 'No such budget'; break; } m.budget = cmd.budget; }
      if (cmd.reserve != null) { if (!MANDATE.reserves.includes(cmd.reserve)) { why = 'No such reserve'; break; } m.reserve = cmd.reserve; }
      if (cmd.approve != null) m.approve = !!cmd.approve;
      civ.mandate = m;
      if (!m.approve) civ.proposals = [];
      break;
    }
    case 'answerProposal': {
      const i = (civ.proposals || []).findIndex(x => x.id === cmd.id);
      if (i < 0) { why = 'No such proposal'; break; }
      const pr = civ.proposals[i];
      if (cmd.accept) {
        const r = applyCommand(state, { ...pr.cmd, civ: civ.id });
        if (!r.ok) { why = r.reason; break; }
      }
      civ.proposals.splice(i, 1);
      break;
    }
    case 'delegate': {
      civ.ai = !!cmd.on;
      break;
    }
    default: why = 'Unknown command';
  }
  return why ? { ok: false, reason: why, detail } : { ok: true, detail };
}

export function termsText(state, terms) {
  if (terms.from == null) return 'white peace';
  const g = state.civs[terms.from];
  const parts = (terms.cede || []).map(pid => state.provinces[pid].name);
  if (terms.gold) parts.push(`${terms.gold} gold`);
  if (terms.annex) return `${g.short} is annexed: every town goes to its conqueror`; // LATE-01
  if (terms.vassal) return `${g.short} ${parts.length ? `gives ${parts.join(', ')} and ` : ''}swears fealty`; // ASP-7
  if (terms.aim) return `${g.short} ${parts.length ? `gives ${parts.join(', ')} and ` : ''}accepts the war's aim`; // WAR-AIM
  return `${g.short} gives ${parts.join(', ')}`;
}

// ------------------------------------------------------------------ movement
// Days to step into a province: its terrain, shortened by the link it is entered along (INF-01).
export function moveDays(state, toId, fromId = null) {
  const p = state.provinces[toId];
  let d = Math.max(5, Math.min(25, TERRAIN[p.terrain].move - (p.river ? 2 : 0)));
  if (fromId != null && fromId !== toId) d = Math.max(2, Math.round(d * travelFactor(state, fromId, toId) * crossTravel(state.provinces[fromId], toId))); // WGN-01: straits and sea lanes are slower
  return isOvergrown(state, p) ? Math.round(d * CRISIS.roads) : d; // roots close the roads
}
// Days along a whole path of neighbouring provinces.
export function routeDays(state, path) {
  return path.slice(1).reduce((s, id, i) => s + moveDays(state, id, path[i]), 0);
}
export function surveyDays(civ) {
  let d = EXPLORE.surveyDays;
  if (has(civ, 'surveying_tools')) d = 25;
  return Math.max(10, Math.round(d * pct(civ, 'survey')));
}
export function findPath(state, from, to) {
  if (from === to) return [from];
  const prev = new Map([[from, -1]]); const q = [from];
  for (let i = 0; i < q.length; i++) {
    for (const n of state.provinces[q[i]].neighbors) {
      if (prev.has(n)) continue; prev.set(n, q[i]);
      if (n === to) {
        const path = [to]; let c = q[i];
        while (c !== -1) { path.unshift(c); c = prev.get(c); }
        return path;
      }
      q.push(n);
    }
  }
  return null;
}
// Companies on expeditions (OPS-01 companies, ch. 13 sites): its fit members go, up to six.
export function expeditionMembers(state, k) { return readyMembers(state, k).slice(0, 6).map(c => c.id); }
export function whyNotCompanyExpedition(state, civ, site, companyId, policy) {
  const k = state.companies.find(x => x.id === companyId && x.civ === civ.id);
  if (!k) return 'No such company';
  if (k.assignment) return busyWhy(state, k);
  const members = expeditionMembers(state, k);
  if (!members.length) return `No one in ${k.name} is fit to travel`;
  return whyNotExpedition(state, civ, site, members, policy);
}

// Surveyors go to land the realm knows of, or into the unknown just past its edge.
// A sea is charted once you have surveyed or hold land on its shore; its far coasts can then be explored.
export function seaCharted(state, civ, sid) {
  const s = state.seas && state.seas[sid];
  return !!s && (s.coasts.some(q => civ.knowledge[q] === 2 || state.provinces[q].owner === civ.id) || (civ.charted && civ.charted[sid] != null)); // VOY-01: or charted by a voyage
}
export function whyNotExplore(state, civ, target) {
  const p = state.provinces[target];
  if (!p) return 'No such province';
  if (civ.knowledge[target] > 0) return null;
  if (p.neighbors.some(n => civ.knowledge[n] > 0)) return null;
  if ((p.seas || []).some(sid => seaCharted(state, civ, sid))) return null;
  return 'Too far into the unknown: explore the land next to what you know first, or a coast of a sea you have charted';
}

function discover(state, civ, pid) {
  civ.knowledge[pid] = Math.max(civ.knowledge[pid], 1);
  for (const n of state.provinces[pid].neighbors) civ.knowledge[n] = Math.max(civ.knowledge[n], 1);
}
function completeSurvey(state, civ, p) {
  const first = civ.knowledge[p.id] < 2;
  civ.knowledge[p.id] = 2;
  const found = [];
  if (p.deposits.copper && first) found.push(`copper (${p.deposits.copper} mine${p.deposits.copper > 1 ? 's' : ''})`);
  if (p.deposits.tin && first) found.push('tin, for bronze');
  if (p.deposits.iron && first) found.push(`iron ore (${p.deposits.iron} mine${p.deposits.iron > 1 ? 's' : ''} with Ironworking)`);
  if (p.deposits.stone && first) found.push('good building stone');
  if (has(civ, 'deep_excavation') && !civ.deepSurveyed[p.id] && (p.terrain === 'hills' || p.terrain === 'mountains')) {
    civ.deepSurveyed[p.id] = true;
    if (p.deposits.deepIron) found.push(`a deep iron seam (+${p.deposits.deepIron})`);
  }
  if (p.deposits.coal && has(civ, 'coal_prospecting') && !(civ.coalSeen ||= {})[p.id]) { civ.coalSeen[p.id] = true; found.push(`a coal seam (${p.deposits.coal} pit${p.deposits.coal > 1 ? 's' : ''})`); }
  if (p.deposits.mana && has(civ, 'crystal_lore') && !(civ.manaSeen ||= {})[p.id]) { civ.manaSeen[p.id] = true; found.push(`a vein of leyline crystal (${p.deposits.mana} delving${p.deposits.mana > 1 ? 's' : ''})`); }
  if (first) evidenceFromSurvey(state, civ, p, found);
  if (first) surveyLand(state, civ, p, found); // LGS-01: the survey reads the land's features, blockers and past
  if (p.threat && first) found.push(`a ${THREATS[p.threat.kind].label.toLowerCase()} (about ${roundStrength(p.threat.strength)} strong)`);
  if (p.ruin && first) {
    if (has(civ, 'systematic_inquiry')) { found.push(`an ancient site. ${VARIANTS[p.site.variant].hint}`); (civ.evidence[p.id] ||= {}).hint = true; }
    else found.push('an ancient ruin the locals avoid');
  }
  const anom = surveyAnomaly(state, civ, p);
  if (anom) found.push(`something strange: ${DECISIONS[anom].title.toLowerCase()}`);
  const left = anomaliesLeft(civ, p);
  log(state, civ.id, `Survey of ${p.name} complete${found.length ? ': ' + found.join(', ') : '. Nothing remarkable found'}.${left ? ` The surveyors believe ${p.name} hides more: survey it again.` : ''}`);
}
export function roundStrength(s) { return Math.round(s / 50) * 50; }

// ------------------------------------------------------------------ daily tick
export function tick(state) {
  // explorers
  for (const ex of state.explorers) {
    if (!ex.task) continue;
    const civ = state.civs[ex.civ];
    ex.daysLeft--;
    if (ex.daysLeft > 0) continue;
    if (ex.path.length) {
      ex.prov = ex.path.shift();
      discover(state, civ, ex.prov);
      if (ex.path.length) ex.daysLeft = moveDays(state, ex.path[0], ex.prov);
      else { ex.task.surveying = true; ex.daysLeft = ex.task.type === 'chart' ? (chartSeaDays(state, civ, ex.task.sea, surveyDays(civ))?.sea ?? surveyDays(civ)) : surveyDays(civ); }
    } else if (ex.task.surveying) {
      if (ex.task.type === 'chart') { if (!voyageCharted(civ, ex.task.sea)) surveyorsChart(state, civ, ex.task.sea, ex.name); } // charted from the port, back in port
      else completeSurvey(state, civ, state.provinces[ex.prov]);
      ex.task = null;
    }
  }
  dailyLinks(state);
  // construction & upgrades
  for (const p of state.provinces) {
    const s = p.settlement; if (!s) continue;
    for (let i = s.construction.length - 1; i >= 0; i--) {
      const c = s.construction[i];
      if (--c.daysLeft <= 0) {
        s.construction.splice(i, 1);
        s.buildings.push({ id: c.id, type: c.type, method: c.type === 'mine' && p.owner !== null ? defaultMineMethod(state.civs[p.owner], p) : 'traditional', ...(c.private ? { private: true } : {}) });
        if (p.owner !== null) log(state, p.owner, `${BUILDINGS[c.type].label} completed in ${p.name}.`);
      }
    }
    if (s.upgrade && --s.upgrade.daysLeft <= 0) {
      s.tier = s.upgrade.toTier; s.upgrade = null;
      log(state, p.owner, `${p.name} grew into a ${TIERS[s.tier].name.toLowerCase()}.`, true);
    }
  }
  // charters
  for (const civ of state.civs) {
    for (let i = civ.charters.length - 1; i >= 0; i--) {
      const ch = civ.charters[i]; const p = state.provinces[ch.prov];
      if (p.owner !== null || p.threat) {
        civ.charters.splice(i, 1);
        log(state, civ.id, `The charter for ${p.name} lapsed: ${p.owner !== null ? state.civs[p.owner].short + ' secured it first' : 'a hostile force holds it'}.`);
        continue;
      }
      if (!isConnected(state, civ, p)) continue; // paused, not refunded
      if (--ch.daysLeft <= 0) {
        civ.charters.splice(i, 1);
        p.owner = civ.id;
        p.control = hasNode(civ, 'expansion', 'wardens') ? 50 : FRONTIER.initialControl;
        log(state, civ.id, `${civ.short} now holds ${p.name} as frontier land.`, true);
        for (const rival of state.civs) {
          if (rival === civ) continue;
          const j = rival.charters.findIndex(c => c.prov === p.id);
          if (j >= 0) { rival.charters.splice(j, 1); log(state, rival.id, `The charter for ${p.name} lapsed: ${civ.short} secured it first.`); }
        }
      }
    }
  }
  // operations
  for (let i = state.operations.length - 1; i >= 0; i--) {
    const op = state.operations[i];
    if (--op.daysLeft > 0) continue;
    const civ = state.civs[op.civ];
    const p = op.prov !== undefined ? state.provinces[op.prov] : null;
    if (op.type === 'recruit') {
      civ.troops += op.people;
      state.operations.splice(i, 1);
      log(state, civ.id, `${op.people} recruits finished training.`);
    } else if (op.type === 'settle') {
      state.operations.splice(i, 1);
      if (p.owner === civ.id && !p.settlement) {
        p.settlement = { tier: 1, buildings: [], construction: [], upgrade: null };
        p.pop = { ancestry: state.provinces[op.from].pop?.ancestry || civ.ancestry, civilians: op.people, frac: 0 };
        p.control = 100;
        log(state, civ.id, `Settlers founded the village of ${p.name}.`, true);
      } else {
        // settlers return home: people are never created or lost silently
        // (to a town still their realm's; if it has none left, to the town they set out from, whoever holds it now)
        const mine = (q) => q && q.pop && q.owner === civ.id;
        const home = [state.provinces[op.from], state.provinces[civ.capital]].find(mine)
          || state.provinces.filter(q => mine(q) && q.settlement).sort((a, b) => a.id - b.id)[0]
          || [state.provinces[op.from], state.provinces[civ.capital]].find(q => q && q.pop);
        home.pop.civilians += op.people;
        if (home.owner !== civ.id && state.civs[home.owner]) { // they become another realm's people: on both books
          civ.stats.popOut = (civ.stats.popOut || 0) + op.people;
          state.civs[home.owner].stats.popIn = (state.civs[home.owner].stats.popIn || 0) + op.people;
        }
        log(state, civ.id, `Settlers bound for ${p.name} turned back${home.id !== op.from ? `, to ${home.name}` : ''}.`);
      }
    } else if (op.type === 'clear') {
      if (op.phase !== 'return') resolveClear(state, civ, op, p);
      else {
        civ.troops += op.people; civ.troopsAway -= op.people;
        state.operations.splice(i, 1);
      }
    } else if (op.type === 'reck') { if (stepReckonOp(state, op)) state.operations.splice(i, 1); }
    else if (stepCrisisOp(state, op)) state.operations.splice(i, 1);
  }

  tickExpeditions(state);
  for (const k of state.companies) {
    if (!k.assignment || k.assignment.kind !== 'expedition') continue;
    const exp = state.expeditions.find(e => e.id === k.assignment.exp);
    if (!exp || exp.phase === 'done') {
      if (!exp) { k.assignment = null; continue; }
      const text = `Home from ${state.provinces[exp.site].name}${exp.outcome === 'recovered' ? ' with the prize' : ''}.`;
      k.history.push({ day: state.day, text });
      sendHomeToRest(state, k, text);
    }
  }
  tickVoyages(state); // VOY-01
  for (const k of state.companies) {
    if (!k.assignment || k.assignment.kind !== 'voyage') continue;
    const v = (state.voyages || []).find(x => x.id === k.assignment.voy);
    if (!v) { k.assignment = null; continue; }
    if (v.phase === 'done') {
      const text = `Home from the sea: ${v.title.replace(/^./, c => c.toLowerCase())}${v.outcome ? ` (${v.outcome})` : ''}.`;
      k.history.push({ day: state.day, text });
      sendHomeToRest(state, k, text);
    }
  }
  // rested companies are ready again
  for (const k of state.companies) if (k.assignment && k.assignment.kind === 'rest' && state.day >= k.assignment.until) k.assignment = null;
  tickArmies(state);
  armyOrders(state); // UX-01: assaults on arrival and queued marches
  stanceOrders(state); // UX-01: commanders carry out their standing orders
  tickFleets(state);
  tickOps(state);

  scanEvents(state);
  if (isMonthEnd(state.day)) monthly(state);
  state.day++;
}

function resolveClear(state, civ, op, p) {
  if (!p.threat) { op.phase = 'return'; op.daysLeft = op.back; return; }
  if (p.threat.kind === 'wyrm') return resolveWyrm(state, civ, op, p);
  const odds = threatOdds(civ, op.people, threatStrength(state, civ, p));
  const roll = rand(state, 'war:' + civ.id);
  const casualtyRoll = rand(state, 'war:' + civ.id);
  const win = roll < odds;
  const losses = Math.min(op.people, Math.round(p.threat.strength * (win ? 0.15 + 0.2 * casualtyRoll : 0.35 + 0.3 * casualtyRoll) * (has(civ, 'comparative_anatomy') ? 2 / 3 : 1)));
  op.people -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses;
  if (win) {
    log(state, civ.id, `${civ.short}'s soldiers cleared the ${THREATS[p.threat.kind].label.toLowerCase()} in ${p.name}, losing ${losses}.`, true);
    p.threat = null;
  } else {
    p.threat.strength = Math.max(100, Math.round(p.threat.strength - op.people * 0.3));
    log(state, civ.id, `The attack on the ${THREATS[p.threat.kind].label.toLowerCase()} in ${p.name} failed; ${losses} soldiers died.`, true);
  }
  op.phase = 'return'; op.daysLeft = op.back;
}

// A wyrm is fought, not rolled for (creatures.js): only missiles reach it until it is brought down.
function resolveWyrm(state, civ, op, p) {
  const r = fightWyrm(state, civ, op.people, p.threat.strength);
  const losses = Math.min(op.people, r.lost);
  op.people -= losses; civ.troopsAway -= losses; civ.stats.deaths += losses;
  // whatever the outcome, the soldiers bring back biological evidence (v1.8: one find, many uses)
  revealBranch(state, civ, 'draconic', 'Your soldiers brought back scales, torn membrane and the measure of its breath from the wyrm');
  (civ.creatureFights ||= []).push({ day: state.day, prov: p.id, win: r.win, landed: r.landedAt, lost: losses, notes: r.notes });
  if (civ.creatureFights.length > 10) civ.creatureFights.shift();
  if (r.win) {
    (civ.feats ||= []).includes('wyrm_bane') || civ.feats.push('wyrm_bane');
    log(state, civ.id, `${civ.short}'s soldiers drove the wyrm from its roost in ${p.name}, losing ${losses}. ${r.notes.join(' ')}`, true);
    p.threat = null;
  } else {
    p.threat.strength = Math.max(200, Math.round(p.threat.strength * (0.6 + 0.4 * r.hpShare)));
    log(state, civ.id, `The attack on the wyrm in ${p.name} failed; ${losses} soldiers died. ${r.notes.join(' ')}${r.landedAt ? '' : ' Nothing your soldiers carried could reach it in the air.'}`, true);
  }
  noteObservation(state, civ, r.landedAt ? null : 'air', p.id);
  op.phase = 'return'; op.daysLeft = op.back;
}
// what an encounter taught the survivors (v1.8 military adaptation)
export function noteObservation(state, civ, problem, prov) { if (problem) observe(state, civ, problem, prov); }

// ------------------------------------------------------------------ research (RES-01)
// Acquired foreign knowledge is an opportunity, never a capability: prerequisites still apply.
export function discoveryPrereq(civ, d) {
  const t = TECHS[d.tech];
  const miss = (t.req || []).filter(r => !civ.known[r]);
  if (miss.length) return `Needs ${miss.map(r => TECHS[r].label).join(', ')} first`;
  if (!anyRouteKnown(civ, t)) return `Needs ${t.reqAny.map(set => set.map(r => TECHS[r].label).join(' and ')).join(', or ')} first`;
  if (t.evidence && !civ.magic?.[t.evidence]) return `Needs ${t.evidence} evidence in your own lands`;
  return null;
}
// a technique reachable by alternative routes (reqAny): any one complete set of prerequisites will do
export const anyRouteKnown = (civ, t) => !t.reqAny || t.reqAny.some(set => set.every(r => civ.known[r]));
export function techAvailable(civ, id) {
  const t = TECHS[id];
  return !t.discovered && !civ.known[id] && (t.req || []).every(r => civ.known[r]) && anyRouteKnown(civ, t) && (!t.evidence || !!civ.magic?.[t.evidence]) && schoolGate(civ, id); // MSC-01: lore opens magic
}
export function drawOffers(state, civ, field, after = null) {
  const r = civ.research[field];
  const pool = Object.keys(TECHS).filter(id => TECHS[id].field === field && techAvailable(civ, id) && !r.offers.includes(id) && r.active !== id && !(r.shelved || []).includes(id));
  // the next step in a line just finished suggests itself (one slot), the rest are drawn at random
  const next = after ? pool.filter(id => (TECHS[id].req || []).includes(after)) : [];
  if (next.length && r.offers.length < offerSlots(civ)) {
    const i = next.length > 1 ? Math.floor(rand(state, `research:${civ.id}:${field}`) * next.length) : 0;
    r.offers.push(next[i]); pool.splice(pool.indexOf(next[i]), 1);
  }
  // ASP-5: a wish on the court's list, or a step on the road to one, is taken up first
  const wish = wishedIn(civ, pool) || wishRoads(civ).find(id => pool.includes(id));
  if (wish && r.offers.length < offerSlots(civ) && !r.offers.includes(wish)) {
    r.offers.push(wish); pool.splice(pool.indexOf(wish), 1);
  }
  // a lesson of war puts what the officers urge among the offers (v1.8 adaptation)
  const urged = lessonTechs(state, civ).filter(id => pool.includes(id));
  if (urged.length && r.offers.length < offerSlots(civ) && !r.offers.some(id => lessonTechs(state, civ).includes(id))) {
    r.offers.push(urged[0]); pool.splice(pool.indexOf(urged[0]), 1);
  }
  // the rest are drawn at random, weighted by what the realm does (EKP: emergent knowledge)
  while (r.offers.length < offerSlots(civ) && pool.length) {
    const i = weightedPick(state, civ, pool, rand(state, `research:${civ.id}:${field}`));
    r.offers.push(pool.splice(i, 1)[0]);
  }
}
export function researchRate(state, civ, field) {
  return civ.lastGains ? civ.lastGains[field] : ECON.baseResearch;
}

// ------------------------------------------------------------------ monthly settlement
function monthly(state) {
  monthlyWater(state); // NOD-01: rivers are worked from the headwaters down, before any realm settles
  for (const civ of state.civs) { expireMods(state, civ); settleCiv(state, civ); }
  // frontier control & ownership hygiene
  for (const p of state.provinces) {
    if (p.owner === null || p.settlement) continue;
    const civ = state.civs[p.owner];
    let target = (isConnected(state, civ, p) ? (has(civ, 'road_building') ? 80 : 70) : 45) + bonus(civ, 'control') + INFRA.control[bestLink(state, p.id)] + regionControl(state, civ, p); // ASP-12: distance and regional rule
    if (p.threat) target -= 30;
    if (isOvergrown(state, p)) target -= CRISIS.control;
    const d = Math.max(-FRONTIER.maxControlStep, Math.min(FRONTIER.maxControlStep, target - p.control));
    p.control = Math.max(0, Math.min(100, p.control + d));
  }
  monthlyEnvironment(state, dateOf(state.day).month);
  monthlyThreats(state);
  monthlyAges(state);
  monthlyBranches(state);
  monthlyAscension(state);
  monthlyLinks(state);
  monthlyCrisis(state);
  monthlyReckoning(state);
  monthlyWorldCrisis(state);
  monthlyWar(state);
  monthlyFleets(state);
  monthlyDiplomacy(state);
  monthlyOrder(state); // ORD-01: what courts believe of each other, and what they want
  monthlyAccords(state); // ORD-01: clauses run on the ledger, the rivers and the war rules
  monthlyUnions(state, accordHooks); // ASP-7: levies, loyalty, the federal council
  monthlySituations(state); // ORD-01: disputes that draw in several courts
  monthlySummits(state, accordHooks); // ASP-7: congresses over tense situations
  monthlyFaith(state); // ASP-8: conversion, assimilation, pilgrims, prophets, cultural traits
  monthlyInfluence(state); // ORD-01: who depends on whom, and the great powers
  monthlyDiffusion(state);
  monthlyOps(state);
  aiMagic(state); // ASP-2: rival courts cast their spells
  monthlyInfernal(state); // Demonology: patrons collect, rifts burn, ashen land spreads and heals
  monthlyPyro(state); // Pyromancy: wildfires burn and spread, scorched fields starve invaders
  monthlyFrost(state); // Cryomancy: deep winter freezes armies and fields
  aiWorks(state); // ASP-3: rival courts raise great works, and use their doom weapons
  monthlyWorks(state); // ASP-3: great works rise; the world answers doom weapons
  aiMinors(state, (c) => state.wars.some(w => !w.ended && (w.att.includes(c.id) || w.def.includes(c.id)))); // ASP-4
  monthlyCatalogue(state); // ASP-5: wishes granted, airships charting
  monthlyHybrids(state); // ASP-11: where two fields meet, an insight
  if (Math.floor(state.day / 30) % 12 === 6) for (const c of state.civs) if (c.ai) aiPatterns(state, c, state.armies.some(a => a.dead > 0 && atWar(state, a.civ, c.id))); // ASP-6
  monthlyMinors(state); // ASP-4: the free peoples weigh the courts, ask for help, and raid
  monthlyStories(state); // ASP-1: the opening story's chapters, and its concluding decision
  monthlyArcana(state); // MPA-01: the paths of magic, their decisions, the Binding, and corruption
  monthlyIndustry(state); // IND-01: the first engine asks what the realm will become
  monthlyMind(state); // LIS-01: each court's values, ruler, memories, plan and reactions
  monthlyDecisions(state, dateOf(state.day).month);
  monthlyAmbitions(state);
  monthlyGovernment(state);
  monthlyReigns(state); // ASP-10: the aims of rulers, fulfilled or failed
  monthlyRegions(state); // ASP-12: regions, governors and autonomy
  monthlyLand(state); // LGS-01: work on the land, and what its features yield
  monthlyPolitics(state);
  monthlyInstitutions(state);
  monthlyLegacy(state, (civ) => state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id))));
  for (const civ of state.civs) {
    monthlyCharacters(state, civ);
    monthlyVoyages(state, civ); // VOY-01: trading posts on the far isles
    monthlyReanimation(state, civ);
    payRestoration(state, civ);
    monthlyPrices(state, civ); // NOD-01: prices follow the month's stores and use
    closeLedger(state, civ);
    openLedger(civ);
    civ.marketUsed = {};
  }
}

function settleCiv(state, civ) {
  const provs = settledProvinces(state, civ);
  startMoneyMonth(state, civ); // NOD-01: the households' accounts for the month
  // Governance talents apply only for a character at home in the realm's service.
  const home = state.characters.filter(c => c.civ === civ.id && c.status === 'home' && c.health !== 'dead');
  civ.steward = home.some(c => hasTalent(c, 'governance_a'));
  civ.budgetReview = home.some(c => hasTalent(c, 'governance_b'));
  // Research (v1.8): the realm's scholars are one workforce split among four fields as the court
  // directs; specialist institutions add to their own field; flat effects add to every field.
  retrainScholars(civ);
  const fieldsGain = Object.fromEntries(FIELDS.map(f => [f, 0]));
  let scholarsN = SCHOLARS.base;
  let unityGain = ECON.baseUnity;
  for (const f of Object.keys(fieldsGain)) fieldsGain[f] += modSum(civ, 'research');

  // 1. Production pass: inputs are limited by stock at the start of the pass.
  const runs = [];
  const tin = tinAccess(state, civ);
  civ.tin = tin; // shown in the economy panel
  for (const p of provs) {
    if (p.occupier != null) continue; // occupied: the enemy holds the fields and workshops
    const st = staffing(p);
    const prod = productivity(p);
    for (const b of p.settlement.buildings) {
      if (b.down > state.day) continue; // sabotaged: out of action
      let m = BUILDINGS[b.type].methods[b.method] || BUILDINGS[b.type].methods.traditional;
      if (!methodEnvOk(p, m)) m = BUILDINGS[b.type].methods.traditional; // land no longer supports it
      if (m.tin && !tin) m = BRONZE_IMPORT; // no tin of your own: merchants sell it for gold
      const scale = (st.get(b.id) ?? 0) * prod;
      if (scale <= 0) continue;
      runs.push({ p, b, m, scale, st: st.get(b.id) ?? 0, jobs: BUILDINGS[b.type].jobs || 0, env: envOutputFactor(p, b, m === BUILDINGS[b.type].methods[b.method] ? b.method : 'traditional') });
    }
  }
  settleMages(civ, runs);
  const scholars = scholarFactor(state, civ); // trained mages away at war leave the academy and library short
  const demand = {};
  for (const run of runs) for (const k in run.m.in) demand[k] = (demand[k] || 0) + run.m.in[k] * run.scale;
  const avail = {};
  for (const k in demand) avail[k] = Math.min(1, demand[k] > 0 ? Math.max(0, civ.stock[k] - 0.05) / demand[k] : 1);
  const out = {}, harvest = {};
  for (const run of runs) {
    let f = 1;
    for (const k in run.m.in) f = Math.min(f, avail[k]);
    run.f = f;
    for (const k in run.m.in) post(civ, k, -Math.floor(run.m.in[k] * run.scale * f * 100) / 100, 'production inputs', run.p.id);
    // institutions (civics, authority, INS-01 guilds and orders) and court offices that favour this work
    const inst = pct(civ, 'b_' + run.b.type) * instOutput(civ, run.b.type) * worksOutput(state, civ, run.b.type) * physicOutput(state, civ, run.b.type)
      * (run.b.type === 'academy' || run.b.type === 'library' ? scholars : 1)
      * Math.max(0, 1 + (civ.mods || []).reduce((t, m) => t + (m.key === 'b_' + run.b.type && m.prov === run.p.id ? m.amt : 0), 0) / 100); // ASP-2: spells on one town's work
    const wet = run.b.type === 'farm' ? waterFarm(run.p) : waterWork(run.p, run.b.type); // NOD-01: dry fields, idle wheels
    for (const k in run.m.out) {
      const q = run.m.out[k] * run.scale * f * run.env * inst * wet;
      if (run.b.private) privateMade(civ, run.p, k, q); // NOD-01: what the townsfolk's own buildings make, the crown buys
      if (k === 'food') harvest[run.p.id] = (harvest[run.p.id] || 0) + q; // NOD-01: the harvest stays where it grew
      else out[k] = (out[k] || 0) + q;
    }
    run.b.fulfil = f; // kept on the building, so saves replay exactly (a module cache was shared between games)
  }
  buyFromTownsfolk(state, civ);
  let authExtra = 0;
  for (const k in out) {
    if (k === 'unity') unityGain += out[k];
    else if (k === 'authority') authExtra += out[k];
    else if (k in fieldsGain) fieldsGain[k] += out[k];
    else if (k === 'scholars') scholarsN += out[k];
    else post(civ, k, out[k], 'production');
  }
  for (const k of Object.keys(harvest).map(Number).sort((a, b) => a - b)) post(civ, 'food', harvest[k], 'production', k);
  altarTithe(state, civ, harvest); // Haruspicy: the altars take their share of the harvest and turn it into mana
  if (has(civ, 'public_archives')) for (const run of runs) if (run.b.type === 'library') scholarsN += SCHOLARS.archives * run.scale * run.f;
  const split = scholarSplit(civ).now;
  for (const f of FIELDS) fieldsGain[f] += scholarsN * split[f] / 100;
  civ.scholarsN = r2(scholarsN);

  // 2. Consumption: food for everyone once (civilians, soldiers, settlers in transit).
  let civilians = 0;
  for (const p of provs) civilians += p.pop.civilians;
  const transit = state.operations.filter(o => o.civ === civ.id && (o.type === 'settle' || o.type === 'recruit')).reduce((s, o) => s + o.people, 0) + onTheRoad(state, civ.id);
  const soldiers = civ.troops + civ.troopsAway;
  const named = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead').length;
  const foodNeed = Math.round((civilians + transit + soldiers + named) * ANCESTRIES[civ.ancestry].food);
  // NOD-01: each town eats from its own granary, after the month's carriage; the army, the court
  // and people on the road are fed at the capital
  const needs = {};
  for (const p of provs) needs[p.id] = p.pop.civilians * ANCESTRIES[civ.ancestry].food;
  needs[civ.capital] = (needs[civ.capital] || 0) + (transit + soldiers + named) * ANCESTRIES[civ.ancestry].food;
  for (const k in needs) needs[k] = Math.round(needs[k]);
  const fed = feedRealm(state, civ, needs, harvest, foodNeed);
  const foodFulfil = fed.fulfil;
  const fulfilAt = (p) => (needs[p.id] ? Math.min(1, (fed.got[p.id] || 0) / needs[p.id]) : 1);

  const cgNeed = r2(civilians * ECON.civgoodsPerPerson);
  const cgGot = Math.min(cgNeed, civ.stock.civgoods);
  post(civ, 'civgoods', -cgGot, 'households');
  const cgFulfil = cgNeed ? cgGot / cgNeed : 1;

  const eqNeed = r2(soldiers / 100 * ECON.equipmentPer100Troops);
  const eqGot = Math.min(eqNeed, civ.stock.equipment);
  post(civ, 'equipment', -eqGot, 'army upkeep');
  const eqFulfil = eqNeed ? eqGot / eqNeed : 1;
  civ.readiness = r2(civ.readiness + (eqFulfil - civ.readiness) * 0.25);

  // spoilage and storage (ch. 9: perishable food, storage caps)
  let spoil = ECON.spoilage;
  if (has(civ, 'star_calendars')) spoil /= 2;
  if (hasNode(civ, 'prosperity', 'granaries')) spoil /= 2;
  spoil *= storesKeep(state, civ); // Cryomancy: Winter Stores
  if (provs.some(p => p.settlement.buildings.some(b => b.type === 'granary'))) spoil *= 0.85;
  spoil *= physicRelief(state, civ); // a court alchemist's preserves
  const caps = storageCaps(state, civ, foodNeed);
  // each granary spoils its own store, and what it cannot hold rots faster
  for (const k of Object.keys(civ.granary).map(Number).sort((a, b) => a - b)) {
    const have = civ.granary[k] || 0, room = civ.foodNet.prov[k]?.cap ?? 0, over = Math.max(0, have - room);
    const loss = Math.min(have, Math.floor((have - over) * spoil + over * 0.25 * storesKeep(state, civ)));
    if (loss > 0) post(civ, 'food', -loss, 'spoilage', k);
  }
  for (const g of GOODS) {
    if (g === 'food') continue;
    const over = civ.stock[g] - caps[g];
    if (over > 0) post(civ, g, -Math.floor(over * 0.1 * 100) / 100, 'storage losses');
  }

  // 3. Treasury: taxes, then expenses paid in priority order; unpaid becomes arrears.
  let tax = 0, kept = 0;
  for (const p of provs) if (p.occupier == null) {
    const taxMult = Math.max(0, 1 + modSum(civ, 'tax', p.id) / 100);
    const due = p.pop.civilians * ECON.taxPerCivilian * productivity(p) * taxMult * Math.max(0, 1 + regionTax(state, civ, p.id) / 100); // ASP-12: what a region keeps
    // NOD-01: households earn their wages and pay the tax out of their own purse
    const t = householdsPayTax(civ, p, due, taxMult, fulfilAt(p));
    tax += t;
    if (civ.pol) kept += blocTake(civ, p.id, t, p); // GOV-01: estates and clan lands keep a share
  }
  post(civ, 'gold', tax, 'taxes');
  if (kept > 0) post(civ, 'gold', -Math.min(kept, civ.stock.gold), 'estates and clans');
  const portGold = bonus(civ, 'portGold');
  if (portGold) { const ports = provs.filter(p => p.occupier == null && p.seas && p.seas.length).length; if (ports) post(civ, 'gold', portGold * ports, 'sea trade'); }
  const frontier = ownedProvinces(state, civ).filter(p => !p.settlement).length;
  civ.barracks = provs.filter(p => p.occupier == null && p.settlement.buildings.some(b => b.type === 'barracks')).length;
  const expenses = [
    ['administration', (ECON.adminBase + ECON.adminPerSettled * provs.length + ECON.adminPerFrontier * frontier + ECON.officeExtraSlotUpkeep * (civ.offices - 1)) * (civ.budgetReview ? 0.9 : 1)],
    ['military upkeep', soldiers * ECON.troopUpkeep * pct(civ, 'upkeep') * (1 - 0.05 * Math.min(3, civ.barracks))],
    ['building upkeep', provs.reduce((s, p) => s + p.settlement.buildings.reduce((a, b) => a + (b.private ? 0 : BUILDINGS[b.type].upkeep), 0), 0) * pct(civ, 'buildUpkeep')
      + privateUpkeep(civ, provs, pct(civ, 'buildUpkeep'))], // what townsfolk own, they keep up (what they cannot, the crown does)
  ];
  monthlyCredit(state, civ); // NOD-01: the crown's lenders are paid first, out of the month's taxes
  let unpaid = 0;
  for (const [cat, amt] of expenses) {
    const paid = Math.min(r2(amt), civ.stock.gold);
    post(civ, 'gold', -paid, cat);
    unpaid += r2(amt) - paid;
  }
  civ.arrears = r2(unpaid);

  // 4. Commitment pools
  unityGain += bonus(civ, 'unity');
  const authGain = 1 + civ.legitimacy / 35 + bonus(civ, 'authority') + authExtra;
  addPool(civ, 'unity', unityGain);
  addPool(civ, 'authority', authGain);
  civ.legitimacy = Math.max(0, Math.min(100, civ.legitimacy + (unpaid > 0 ? -2 : (Math.max(0, Math.min(100, ECON.legitimacyBase + bonus(civ, 'legit') + govLegit(state, civ))) - civ.legitimacy) * 0.1)));
  civ.lastGains = { unity: r2(unityGain), authority: r2(authGain), ...Object.fromEntries(Object.entries(fieldsGain).map(([k, v]) => [k, r2(v)])) };

  // 5. Research: one active project per field.
  for (const f of FIELDS) {
    const r = civ.research[f];
    // an exhausted field (no offers, no discoveries waiting) turns to targeted investigation (RES-02)
    if (!r.active && !r.offers.length && !(civ.discoveries || []).some(d => TECHS[d.tech].field === f)) {
      if (!(state.rules && state.rules.noEvents)) investigate(state, civ, f, fieldsGain[f]);
      masteryWork(state, civ, f, fieldsGain[f]); // LATE-01: an exhausted field deepens its mastery
      continue;
    }
    // no subject chosen yet: the scholars' notes are kept for the next project (up to a year's work)
    if (!r.active) { r.bank = r2(Math.min((r.bank || 0) + fieldsGain[f], Math.max(r.bank || 0, fieldsGain[f] * 12))); continue; }
    r.progress = r2(r.progress + fieldsGain[f]);
    const t = TECHS[r.active];
    // false intelligence (OPS-01): revealed only when the work is half done
    if (r.falseLead && r.progress >= (r.cost || techCost(r.active)) / 2) {
      r.falseLead = false;
      r.progress = r2(r.progress / 2);
      log(state, civ.id, `Your scholars find that the foreign papers on ${t.label} were incomplete and partly wrong. Half the work is lost.`);
    }
    if (r.progress >= (r.cost || techCost(r.active))) {
      civ.known[r.active] = state.day;
      log(state, civ.id, `${civ.short} mastered ${t.label}. ${t.effect}`);
      if (r.active === 'coal_prospecting') {
        const seams = state.provinces.filter(q => civ.knowledge[q.id] === 2 && q.deposits.coal);
        for (const q of seams) (civ.coalSeen ||= {})[q.id] = true;
        log(state, civ.id, seams.length ? `Prospectors re-read old survey notes: coal in ${seams.map(q => q.name).join(', ')}.` : 'No coal is known in surveyed land yet. New surveys will look for it.');
      }
      if (r.active === 'crystal_lore') {
        const veins = state.provinces.filter(q => civ.knowledge[q.id] === 2 && q.deposits.mana);
        for (const q of veins) (civ.manaSeen ||= {})[q.id] = true;
        log(state, civ.id, veins.length ? `Scholars re-read old survey notes: leyline crystal in ${veins.map(q => q.name).join(', ')}.` : 'No leyline crystal is known in surveyed land yet. New surveys will look for it.');
      }
      r.offers = r.offers.filter(x => x !== r.active);
      civ.discoveries = (civ.discoveries || []).filter(d => d.tech !== r.active);
      r.offerHistory.push(r.active);
      const done = r.active;
      r.active = null; r.progress = 0; r.cost = null; r.falseLead = false; r.directed = false;
      drawOffers(state, civ, f, done);
    }
  }
  // fields that were empty may get new offers once prerequisites unlock (field setup)
  for (const f of FIELDS) if (!civ.research[f].offers.length) drawOffers(state, civ, f);

  // 6. Population (aggregated communities, ch. 10)
  const famineFactor = (has(civ, 'folk_remedies') ? 0.5 : 1) * physicRelief(state, civ); // and medicines
  for (const p of provs) {
    const anc = ANCESTRIES[p.pop.ancestry];
    const K = housingCap(p);
    const n = p.pop.civilians;
    let delta;
    const ff = fulfilAt(p);
    if (ff < 0.999) delta = -n * (1 - ff) * ECON.starvation * famineFactor;
    else if (n < K) delta = n * anc.growth / 12 * (1 - n / K) * (0.7 + 0.3 * cgFulfil) * envGrowth(p) * Math.max(0, 1 + (modSum(civ, 'growth', p.id) + localSum(p, 'growth')) / 100);
    else delta = -(n - K) * 0.02;
    delta -= n * (1 - waterHome(p)) * 0.02; // NOD-01: without enough water people sicken and leave
    const exact = delta + p.pop.frac;
    const whole = exact >= 0 ? Math.floor(exact) : -Math.floor(-exact);
    p.pop.frac = r2(exact - whole);
    const change = Math.max(-n, whole); // an empty province loses no one, however its remainder runs
    p.pop.civilians = n + change;
    if (change > 0) civ.stats.births += change; else civ.stats.deaths += -change;
  }
  monthlyMigration(state, civ, provs); // NOD-01: people move as journeys; refugees flee danger, thirst and hunger

  // 7. Happiness and stability (ch. 10 prototype formula)
  for (const p of provs) {
    const ff = fulfilAt(p);
    p.fed = r2(ff); // UX-02: kept so the interface can explain this month's mood
    const mood = moodParts(state, civ, p, ff, cgFulfil, unpaid);
    p.happiness = mood.happiness;
    p.stability = r2(p.stability + (mood.target - p.stability) * 0.2);
  }
  monthlyInvestment(state, civ, provs); // NOD-01: savings beyond the reserve become buildings
  civ.lastMonth = { foodNeed, foodFulfil: r2(foodFulfil), cgNeed, cgFulfil: r2(cgFulfil), eqNeed, eqFulfil: r2(eqFulfil), tax: r2(tax), expenses: expenses.map(([c, a]) => [c, r2(a)]), unpaid: r2(unpaid) };

  // the AI courts plan every month, and so does a player's administration for what was delegated to it
  if (civ.ai || (civ.delegate && Object.values(civ.delegate).some(Boolean))) state._aiQueue = (state._aiQueue || []).concat(civ.id);
}

// Storage: food keeps for about eight months of demand; other goods in warehouses
// sized by settlement tiers. Stock above the cap decays (rot, theft, weathering).
// People follow work (and flee danger) as journeys: see migration.js (NOD-01).
export function storageCaps(state, civ, foodNeed) {
  const tiers = settledProvinces(state, civ).reduce((s, p) => s + p.settlement.tier, 0);
  const need = foodNeed ?? civ.lastMonth?.foodNeed ?? 25000;
  const granaries = settledProvinces(state, civ).filter(p => p.settlement.buildings.some(b => b.type === 'granary')).length;
  const caps = { food: Math.round(need * ((hasNode(civ, 'prosperity', 'granaries') ? 12 : 8) + Math.min(4, granaries))) };
  for (const g of GOODS) if (g !== 'food') caps[g] = 300 + 150 * tiers;
  return caps;
}

function addPool(civ, pool, amt) {
  const cap = CAPS[pool];
  const cur = pool === 'unity' ? civ.unity : civ.authority;
  const add = Math.max(0, Math.min(amt, cap - cur));
  post(civ, pool, add, 'generation');
}

// ------------------------------------------------------------------ queries for UI/tests
export function nationalStability(state, civ) {
  const ps = settledProvinces(state, civ);
  const pop = ps.reduce((s, p) => s + p.pop.civilians, 0);
  return pop ? ps.reduce((s, p) => s + p.stability * p.pop.civilians, 0) / pop : 0;
}
export function totalPopulation(state, civ) {
  const civilians = settledProvinces(state, civ).reduce((s, p) => s + p.pop.civilians, 0);
  // settlers and recruits on the road; soldiers away (clearing, pruning, burning) are in troopsAway
  const transit = state.operations.filter(o => o.civ === civ.id && (o.type === 'settle' || o.type === 'recruit')).reduce((s, o) => s + o.people, 0) + onTheRoad(state, civ.id);
  const named = state.characters.filter(c => c.civ === civ.id && c.health !== 'dead').length;
  return civilians + transit + civ.troops + civ.troopsAway + named;
}
export function netFlow(civ, res) {
  const l = civ.lastLedger; if (!l) return 0;
  return r2(Object.values(l.flows[res]).reduce((a, b) => a + b, 0));
}
