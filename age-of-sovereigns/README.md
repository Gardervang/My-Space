# Age of Sovereigns — Prototype A (Foundation)

A playable browser build of milestone **A · Foundation** from the *Age of Sovereigns Game Design
Document v1.3* (ch. 29): a seeded map, time with pause, a monthly ledger, ordinary surveys,
frontier claims, settlement development and a basic AI. It has no build step: plain ES modules,
served as static files (GitHub Pages).

Play it at `age-of-sovereigns/index.html` on the site.

## What is in it

| GDD scope (Prototype A)                         | Here                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 30 provinces, seeded map                        | `src/sim/worldgen.js` — noisy-Dijkstra provinces on one landmass; hidden deposits, threats, ruins |
| 4 civilizations, 2 ancestries                   | Two human and two dwarven realms; habitability is terrain × ancestry, never a flat bonus   |
| 6 goods + Gold, Unity, Authority                | One ledger per realm: opening + flows = closing, checked every month                       |
| 3 research flows                                | Society / Engineering / Mysticism; 3 offers per field, drawn only on completion (RES-01)   |
| 8 basic buildings                               | Farm, forest camp, quarry, mine & smelter, smithy, artisan workshop, temple, library       |
| Claims, ordinary surveys, settlement            | Survey → charter (20 Authority, 12 months) → control 61 → found a village → develop        |
| Basic AI                                        | `src/sim/ai.js` — same validators and commands as the player; logs its reasons             |
| Time, save/load                                 | 365-day year, speeds 1/3/8/20 days/s, monthly settlement, JSON saves with RNG streams      |

Beyond the minimum: two tradition families (Unity), local threats you clear with troops,
foreign merchants as a stand-in for trade, production-method switching (crop rotation,
refined forging), storage limits, and an autopilot that hands your realm to the AI council.

## Layout

```
src/sim/   simulation, no DOM (data, rng, worldgen, sim, ai, save)
src/ui/    map renderer and panels
tests/     headless acceptance tests
```

## Tests

```
node tests/sim.test.mjs           # 100 seeds × 50 years (≈70 s)
node tests/sim.test.mjs --quick   # 10 seeds × 20 years
```

The tests check the chapter 29 technical-prototype gates. The same seed always gives the same
state, and saving then loading changes nothing (the state hashes match). Across all 100 runs,
no stock goes negative, every monthly ledger reconciles, population always equals start +
births − deaths, and province ownership stays valid.

All numbers live in `src/sim/data.js` and are provisional tuning fixtures, as in the GDD.
