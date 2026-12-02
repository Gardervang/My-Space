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
    // Population conservation: now = start + births − deaths (transfers never create people)
    const expected = c._startPop + c.stats.births - c.stats.deaths;
    const actual = totalPopulation(state, c);
    if (expected !== actual) errs.push(`${label}: ${c.short} population ${actual} ≠ start + births − deaths ${expected}`);
  }
  for (const v of state.violations) errs.push(`${label}: ${v}`);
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

console.log(failures ? `\n${failures} failure(s)` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
