# Age of Sovereigns — Prototype C (Paths of development)

A playable browser build of milestones **A · Foundation**, **B · First discovery** and **C · Paths
of development** from the *Age of Sovereigns Game Design Document v1.3* (ch. 29). Prototype A gives
a seeded map, time with pause, a monthly ledger, ordinary surveys, frontier claims, settlement
development and a basic AI. Prototype B adds a named adventuring party, persistent ancient sites,
encounter checks with exact odds, character progression and a discovery that changes what your
realm can build. Prototype C adds conventional, industrial and magical development paths with real
costs, environmental influence (Verdant, Deathly, Industrial) with its own map mode, one population
transformation (the Reanimated) and the 30-node starter talent set. It has no
build step: plain ES modules, served as static files (GitHub Pages).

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

## Prototype B · First discovery

| GDD scope (Prototype B)               | Here                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Named adventuring party               | Three starting adventurers (scholar, warrior, engineer or rogue); a hall of hires each December |
| One persistent ancient site           | Every ruin keeps its state: cleared causeway, opened or forced door, guardian, sanctum          |
| Three feasible branches               | Each ruin has a hidden truth (engineers, wardens, archivists); each admits scholarly, mechanical, stealth and martial routes |
| Basic character progression (CHR-01)  | XP(L) = round(100·(L−1)^1.8), idempotent per accomplishment; talent and attribute points; proficiency grows with success |
| Encounter checks (EXP-01)             | d20 + attribute + proficiency/2 + situational vs DC 12/18/24; margin bands from exceptional to catastrophic |
| One consequential discovery           | Recover, document or seal the sanctum. The discovery opens a research option that unlocks a new production method |

How a visit plays: choose who goes and how (Cautious: 90 days of supplies and +1 to every check;
Balanced: 60 days; Bold: 40 days, cheapest). At each obstacle the decision card lists every
approach with its exact odds, who would attempt it, the risk if it fails and every modifier. A
partial failure gives +2 to the next attempt; a major failure injures or costs supplies and bars
that person from that approach for the rest of the visit; only a lethal approach can kill. Progress
persists, so a party that withdraws can come back and continue. What you do with the relic matters:
recovering it angers the site (a haunting, a flood or lost legitimacy, by site), documenting takes
half again as long to research, and sealing earns Unity and legitimacy instead.

Measured with the starting party and a sensible player: reach the sanctum and recover the relic in
84% of first visits on Cautious, 55% on Balanced and 22% on Bold (80 seeds each).

## Prototype C · Paths of development

| GDD scope (Prototype C)                    | Here                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Conventional, industrial and magical paths | Conventional: the Prototype A economy. Industrial: coal prospecting → collieries → coke smelting → manufactories. Magical: grove rites (nature communion) and death lore → reanimation |
| Real economic and political costs          | Pollution (happiness, habitability, farms), Unity for magical institutions, legitimacy and Authority for the reanimation law, spreading land, restoration bills |
| Verdant, Deathly, Industrial (ENV-01)      | `src/sim/env.js`: annual Δ = sources + spillover − resistance − decay, clamped −6…+4; stages with 5-point hysteresis; opposed pressure; effects through habitability, methods, farm output, building cost, happiness and births |
| Environment map mode                       | The fourth map mode; surveyed land only; hybrids striped                                    |
| One transformation state (BIO-01)          | The Reanimated: raised from the remains of the realm's own dead by ossuaries under a reanimation law. A separate segment that works but neither eats, pays tax nor votes; crumbles away from deathly land |
| 30-node starter talents (CHR-01)           | `src/sim/talents.js`: Command, Offence, Protection complete; Governance, Logistics, Defence, Precision, Restoration, Utility A/B; proficiency and deed gates; magic dormant without a known discipline |

Magic starts dormant. It becomes researchable only when your surveyors find real evidence: an
ancient grove (♣) for nature communion, a barrow field (⚱) for necromancy. Coal becomes a visible
good only once the realm knows how to use it. A realm's identity (Industrial, Verdant, Deathbound,
Mystic or Conventional) emerges from the institutions it actually runs; it is never a menu choice.

Measured trade-offs: each seed is played twice, once with every realm conventional and once with
the AI personalities (Aldmere conventional, Karak Dun industrial, Vey verdant, Deepholt deathly),
and each realm is compared with its own conventional self after 50 years. Industry makes far more
goods and equipment for some happiness and farm output; necromancy enlarges the workforce by about
a third at a heavy cost in happiness and food; nature communion grows more food per farm and gives
up goods to sustain its groves. `node tests/sim.test.mjs` prints the current numbers.

## Layout

```
src/sim/   simulation, no DOM (data, rng, worldgen, sim, sites, env, paths, talents, ai, save)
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
births − deaths, and province ownership stays valid. Prototype B gates: odds are exact for every
modifier and DC, each ruin variant admits four routes to the sanctum, recovering a relic leads to
research and a new building method, and an opportunity is suspended (not lost) when its relic
leaves your custody. Prototype C gates: the ENV-01 fixtures (decay rates, spillover formula and cap,
non-propagating Industrial, sourced Deathly spread, the −6…+4 clamp, hysteresis, opposed pressure),
magic dormant without evidence, the reanimation state machine stage by stage, conservation of the
Reanimated (present = raised − crumbled − laid to rest), the 30-node talent graph and its gates, and
paired equal-start campaigns showing each path's benefit and cost.

All numbers live in `src/sim/data.js` and are provisional tuning fixtures, as in the GDD.
