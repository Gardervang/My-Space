// Headless acceptance tests for Prototype A (GDD ch. 29, "Milestone acceptance gates":
// reproducible seed; save/load state hashes match; no negative inventory, duplicated
// population or invalid ownership in 100 seeded 50-year runs).
//
// Run:  node tests/sim.test.mjs            (100 seeds × 50 years)
//       node tests/sim.test.mjs --quick    (10 seeds × 20 years)

import { newGame, totalPopulation, whyNotBuild, settledProvinces, workers, jobs } from '../src/sim/sim.js';
import { advance, advanceDays } from '../src/sim/ai.js';
import { serialize, deserialize, stateHash } from '../src/sim/save.js';
import { BUILDING_ORDER } from '../src/sim/data.js';
import { passChance, grantXp, xpForLevel, nodeView, NODES, VARIANTS, makeCharacter } from '../src/sim/sites.js';
import { applyCommand } from '../src/sim/sim.js';

const quick = process.argv.includes('--quick');
const SEEDS = quick ? 10 : 100;
const YEARS = quick ? 20 : 50;
let failures = 0;
const fail = (msg) => { failures++; console.error('  ✗ ' + msg); };
const pass = (msg) => console.log('  ✓ ' + msg);

function checkInvariants(state, label) {
  const errs = [];
  for (const p of state.provinces) {
    if (p.owner !== null && !state.civs[p.owner]) errs.push(`${label}: ${p.name} owned by missing civ ${p.owner}`);
    if (p.settlement && p.owner === null) errs.push(`${label}: ${p.name} is settled but unowned`);
    if (p.pop && p.pop.civilians < 0) errs.push(`${label}: ${p.name} negative population`);
    if (p.control < 0 || p.control > 100) errs.push(`${label}: ${p.name} control ${p.control}`);
  }
  for (const c of state.civs) {
    for (const [k, v] of Object.entries(c.stock)) if (v < 0) errs.push(`${label}: ${c.short} ${k} = ${v}`);
    if (c.unity < 0 || c.unity > 1000) errs.push(`${label}: ${c.short} unity ${c.unity}`);
    if (c.authority < 0 || c.authority > 500) errs.push(`${label}: ${c.short} authority ${c.authority}`);
    if (c.troops < 0 || c.troopsAway < 0) errs.push(`${label}: ${c.short} troops ${c.troops}/${c.troopsAway}`);
    for (const ch of c.charters) if (state.provinces[ch.prov].owner !== null) errs.push(`${label}: ${c.short} charter on owned land`);
    // named characters: one assignment at a time, the dead never act
    const active = state.expeditions.filter(e => e.civ === c.id && e.phase !== 'done');
    const ids = active.flatMap(e => e.members);
    if (new Set(ids).size !== ids.length) errs.push(`${label}: ${c.short} has a character in two expeditions`);
    for (const e of active) for (const id of e.members) {
      const ch = state.characters.find(x => x.id === id);
      if (!ch) errs.push(`${label}: expedition member ${id} missing`);
      else if (ch.status === 'home') errs.push(`${label}: ${ch.name} is home while on an expedition`);
    }
    // Population conservation: now = start + births − deaths (transfers never create people)
    const expected = c._startPop + c.stats.births - c.stats.deaths;
    const actual = totalPopulation(state, c);
    if (expected !== actual) errs.push(`${label}: ${c.short} population ${actual} ≠ start + births − deaths ${expected}`);
  }
  for (const v of state.violations) errs.push(`${label}: ${v}`);
  // relics exist once, with a valid holder
  const origins = state.items.map(i => i.origin);
  if (new Set(origins).size !== origins.length) errs.push(`${label}: a relic was duplicated`);
  for (const i of state.items) if (!state.civs[i.holder]) errs.push(`${label}: relic with no holder`);
  return errs;
}

// ---------------------------------------------------------------- 1. start economy gate
console.log('Start economy (ch. 29 fixture)');
{
  const { state } = newGame(42);
  let ok = true;
  for (const c of state.civs) {
    const ps = settledProvinces(state, c);
    const pop = totalPopulation(state, c);
    if (ps.length !== 3) { ok = false; fail(`${c.short} has ${ps.length} settled provinces`); }
    if (pop < 23000 || pop > 26000) { ok = false; fail(`${c.short} starts with ${pop} people`); }
    if (ps.some(p => jobs(p) === 0 || workers(p) === 0)) { ok = false; fail(`${c.short} has an unstaffed province`); }
    const choices = ps.flatMap(p => BUILDING_ORDER.filter(t => !whyNotBuild(state, c, p, t)));
    if (!choices.length) { ok = false; fail(`${c.short} has no development choice at start`); }
  }
  if (ok) pass('every realm: 3 staffed settlements, ~25,000 people, at least one build choice');
}

// ---------------------------------------------------------------- 2. determinism
console.log('Determinism');
{
  const a = newGame(7, { allAI: true }).state, b = newGame(7, { allAI: true }).state;
  advanceDays(a, 365 * 10); advanceDays(b, 365 * 10);
  const ha = stateHash(a), hb = stateHash(b);
  ha === hb ? pass(`same seed, same commands → same state (hash ${ha})`) : fail(`hashes differ ${ha} vs ${hb}`);
  const c = newGame(8, { allAI: true }).state; advanceDays(c, 365 * 10);
  stateHash(c) !== ha ? pass('different seed → different state') : fail('different seeds produced identical state');
}

// ---------------------------------------------------------------- 3. save/load
console.log('Save / load');
{
  const { state } = newGame(11, { allAI: true });
  advanceDays(state, 365 * 8 + 123); // mid-month, with work in progress
  const json = serialize(state);
  const { state: loaded } = deserialize(json);
  stateHash(loaded) === stateHash(state) ? pass('reloaded state hash matches') : fail('reload changed the state');
  advanceDays(state, 365 * 8); advanceDays(loaded, 365 * 8);
  stateHash(loaded) === stateHash(state) ? pass('8 further years after reload stay identical') : fail('state diverged after reload');
}

// ---------------------------------------------------------------- 4. seeded campaigns
console.log(`Seeded campaigns: ${SEEDS} seeds × ${YEARS} years, all realms AI-run`);
{
  const t0 = Date.now();
  const summary = { provinces: [], settled: [], pop: [], clearedThreats: 0, crashes: 0 };
  let invariantErrors = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    let state;
    try {
      state = newGame(seed, { allAI: true }).state;
      for (const c of state.civs) c._startPop = totalPopulation(state, c);
      const threats0 = state.provinces.filter(p => p.threat).length;
      for (let y = 0; y < YEARS; y++) {
        for (let d = 0; d < 365; d++) advance(state);
        const errs = checkInvariants(state, `seed ${seed} year ${y + 1}`);
        if (errs.length) { invariantErrors += errs.length; errs.slice(0, 3).forEach(fail); break; }
      }
      summary.clearedThreats += threats0 - state.provinces.filter(p => p.threat).length;
      for (const c of state.civs) {
        summary.provinces.push(state.provinces.filter(p => p.owner === c.id).length);
        summary.settled.push(settledProvinces(state, c).length);
        summary.pop.push(totalPopulation(state, c));
      }
    } catch (e) {
      summary.crashes++; fail(`seed ${seed} crashed: ${e.message}`);
    }
  }
  const avg = (a) => (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1);
  const range = (a) => `${Math.min(...a)}–${Math.max(...a)}`;
  if (!summary.crashes && !invariantErrors) pass(`no crashes, no negative stock, no ledger mismatch, people conserved, ownership valid`);
  console.log(`    provinces per realm at year ${YEARS}: mean ${avg(summary.provinces)} (${range(summary.provinces)}); settled ${avg(summary.settled)} (${range(summary.settled)})`);
  console.log(`    population per realm: mean ${avg(summary.pop)} (${range(summary.pop)}); threats cleared: ${summary.clearedThreats}`);
  console.log(`    ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}


// ---------------------------------------------------------------- 5. Prototype B fixtures
console.log('Encounters and characters (EXP-01, CHR-01)');
{
  // exact probabilities against all 20 rolls
  let ok = true;
  for (let mod = -12; mod <= 18; mod++) for (const dc of [12, 18, 24, 30, 36]) {
    let n = 0; for (let r = 1; r <= 20; r++) if (r + mod >= dc) n++;
    if (passChance(mod, dc) !== n / 20) ok = false;
  }
  ok ? pass('pass chance is exact for every modifier and DC band') : fail('pass chance mismatch');
  // XP curve, points and idempotence
  const xpOk = xpForLevel(1) === 0 && xpForLevel(2) === 100 && xpForLevel(3) === Math.round(100 * 2 ** 1.8);
  xpOk ? pass('XP(L) = round(100 × (L − 1)^1.8)') : fail('XP curve wrong');
  const { state } = newGame(3);
  const c = makeCharacter(state, 0, 'human', 'scholar', 't', 1);
  grantXp(c, 400, 'deed-1'); grantXp(c, 400, 'deed-1');
  (c.xp === 400) ? pass('the same accomplishment ID grants XP once') : fail(`XP duplicated: ${c.xp}`);
  (c.level === 3 && c.talentPoints === 3 && c.attrPoints === 1) ? pass('level 3: three talent points, one attribute point') : fail(`points wrong L${c.level} T${c.talentPoints} A${c.attrPoints}`);
}

console.log('The ancient site (Prototype B gates)');
{
  // Run a scripted expedition with a single specialist whose checks always pass,
  // choosing the given approach at each node. Returns the node sequence reached.
  function runRoute(variant, profession, plan, seed = 21) {
    const { state } = newGame(seed);
    const civ = state.civs[0];
    const site = state.provinces.find(p => p.site);
    site.site.variant = variant;
    civ.knowledge[site.id] = 2;
    civ.stock.gold = 5000;
    const hero = makeCharacter(state, civ.id, civ.ancestry, profession, 'fixture', 1);
    hero.id = state.nextId++; for (const a in hero.attrs) hero.attrs[a] = 30; hero.prof = { [profession]: 20 };
    state.characters.push(hero); state.provinces[civ.capital].pop.civilians -= 1;
    const r = applyCommand(state, { civ: civ.id, type: 'expedition', site: site.id, members: [hero.id], policy: 'cautious' });
    if (!r.ok) return { err: r.reason };
    const exp = state.expeditions.at(-1);
    const seen = [];
    for (let d = 0; d < 400 && exp.phase !== 'done'; d++) {
      if (exp.decision) {
        seen.push(exp.node);
        const want = plan[exp.node];
        const res = applyCommand(state, { civ: civ.id, type: 'expChoose', exp: exp.id, option: want || 'withdraw' });
        if (!res.ok) return { err: `${exp.node}: ${res.reason}`, seen };
      }
      advance(state);
    }
    return { state, civ, exp, seen, site };
  }
  const routes = {
    scholarly: ['scholar', { causeway: 'path', door: 'translate', hall: 'records', guardian: 'password', sanctum: 'document' }],
    mechanical: ['engineer', { causeway: 'path', door: 'mechanism', hall: 'passage', sanctum: 'recover' }],
    stealth: ['rogue', { causeway: 'path', door: 'pick', hall: 'advance', guardian: 'sneak', sanctum: 'recover' }],
    martial: ['warrior', { causeway: 'clear', door: 'force', hall: 'advance', guardian: 'fight', sanctum: 'seal' }],
  };
  let allOk = true;
  // the scholarly route reads the records first, then advances to the guardian
  for (const v of Object.keys(VARIANTS)) {
    for (const [name, [prof, plan]] of Object.entries(routes)) {
      let hallVisits = 0;
      const dyn = new Proxy(plan, { get: (t, k) => {
        if (k === 'hall' && name === 'scholarly') return hallVisits++ === 0 ? 'records' : 'advance';
        if (k === 'causeway' && prof === 'warrior') return 'clear';
        return t[k];
      } });
      // Feasible = reachable by some seed: dangerous checks (DC 24) can fail even for the best.
      let res;
      for (let seed = 21; seed < 31; seed++) {
        hallVisits = 0;
        res = runRoute(v, prof, dyn, seed);
        if (!res.err && res.seen.includes('sanctum') && res.exp.phase === 'done') break;
      }
      if (res.err || !res.seen.includes('sanctum') || res.exp.phase !== 'done') { allOk = false; fail(`${v}/${name}: ${res.err || 'did not reach the sanctum'} (${(res.seen || []).join(' → ')})`); }
    }
  }
  if (allOk) pass('every hidden truth admits scholarly, mechanical, stealth and martial routes to the sanctum');

  // a discovery changes a real development option
  {
    const res = runRoute('archivists', 'engineer', { causeway: 'path', door: 'mechanism', hall: 'passage', sanctum: 'recover' });
    const { state, civ } = res;
    const farm = state.provinces[civ.capital].settlement.buildings.find(b => b.type === 'farm');
    const before = applyCommand(state, { civ: civ.id, type: 'setMethod', prov: civ.capital, id: farm.id, method: 'precursor' });
    const d = civ.discoveries.find(x => x.tech === 'precursor_agronomy');
    const relic = state.items.find(i => i.holder === civ.id);
    const r1 = applyCommand(state, { civ: civ.id, type: 'researchDiscovery', tech: 'precursor_agronomy' });
    if (civ.research.society.active && civ.research.society.active !== 'precursor_agronomy') { civ.research.society.active = null; applyCommand(state, { civ: civ.id, type: 'researchDiscovery', tech: 'precursor_agronomy' }); }
    for (let i = 0; i < 365 * 4 && !civ.known.precursor_agronomy; i++) advance(state);
    const after = applyCommand(state, { civ: civ.id, type: 'setMethod', prov: civ.capital, id: farm.id, method: 'precursor' });
    (!before.ok && d && relic && after.ok) ? pass('recovering the Codex → research opportunity → farms can use Precursor rotation') : fail(`discovery chain broken: before ${before.ok}, opp ${!!d}, relic ${!!relic}, research ${r1.ok}, after ${after.ok}`);
    // custody: the opportunity is suspended while the relic is elsewhere
    const { state: s2, civ: c2 } = runRoute('archivists', 'engineer', { causeway: 'path', door: 'mechanism', hall: 'passage', sanctum: 'recover' });
    s2.items.find(i => i.holder === c2.id).holder = (c2.id + 1) % 4;
    c2.research.society.active = null;
    const blocked = applyCommand(s2, { civ: c2.id, type: 'researchDiscovery', tech: 'precursor_agronomy' });
    !blocked.ok ? pass('without the relic in custody, the opportunity is suspended but kept') : fail('opportunity usable without the relic');
    (c2.discoveries.some(x => x.tech === 'precursor_agronomy')) ? pass('the suspended opportunity keeps its evidence ID') : fail('opportunity lost');
  }
  // information parity: the password option is hidden without evidence
  {
    const { state } = newGame(21);
    const civ = state.civs[0]; const site = state.provinces.find(p => p.site);
    civ.knowledge[site.id] = 2;
    const exp = { id: 999, civ: civ.id, members: state.characters.filter(c => c.civ === civ.id).map(c => c.id), site: site.id, node: 'guardian', attempted: {}, phase: 'site' };
    const pw = nodeView(state, exp).options.find(o => o.ap.id === 'password');
    pw && pw.why ? pass('the old command cannot be used until the records are read') : fail('password usable without evidence');
  }
}

console.log(failures ? `\n${failures} failure(s)` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
