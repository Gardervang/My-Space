# Age of Sovereigns

A fantasy grand strategy game in the Paradox tradition, playable in the browser. You guide one
realm through the ages of a procedurally generated world: survey and settle the land, feed and
house your people, research four fields of knowledge, govern through houses, senates or councils,
trade, make accords and wars, and send adventuring companies into ancient ruins. The world itself
changes around you: its ages turn, its crises wake, and three Grand Ambitions can decide it.

The interface takes its structure from **Stellaris** (HUD, outliner, windows, unit commands), its
geography and economy from **Europa Universalis V** (map modes, selective automation, building on
the map) and its politics and characters from **Crusader Kings III** (interaction menus, nested
tooltips, the council). Someone who knows those games should know how to select an army, build,
or read the economy at once, and spend their time on what is new here.

## At a glance

| | |
|---|---|
| **World** | Seeded, geography-first generation: continents, rivers and basins, climate, seven terrains, 64 to 150 provinces, named seas; a World Forge to design your own (`src/sim/geography.js`, `src/sim/geo/`) |
| **Peoples and courts** | Ten peoples, eight courts in a Grand world, nine forms of authority with 20 civics, houses, senates and succession (`government.js`, `politics.js`) |
| **Economy** | One ledger per realm (opening + flows = closing, checked monthly); food held and moved regionally, water by river basin, households with their own savings, employers, wages, moving prices, credit (`supply.js`, `water.js`, `money.js`, `prices.js`, `credit.js`) |
| **People** | Births, deaths, migration and refugees between realms; happiness and stability built from listed terms you can inspect (`migration.js`, `sim.js`) |
| **Knowledge** | Four research fields with offers drawn from what the realm does, hidden branches, traditions earned by evidence, combinable ascensions (`knowledge.js`, `ascension.js`) |
| **War** | Armies of 19 unit kinds, battles fought in sections with momentum and morale, sieges, attrition, supply, fleets and blockades, standing orders for commanders (`war.js`, `battle.js`, `navy.js`, `stances.js`) |
| **The world order** | Opinion with visible reasons, beliefs about other courts, international situations, an accord designer, influence and great powers, gifts and royal marriages (`diplo.js`, `order.js`, `situations.js`, `accords.js`, `influence.js`) |
| **Adventure** | Companies of named characters with classes and talents; ruins with routes, guardians and sanctums; operations abroad; voyages at sea (`sites.js`, `ops.js`, `talents.js`, `voyages.js`) |
| **The age** | Five ages of the world, crises, the Reckoning, three Grand Ambitions, a chronicle and an epilogue (`ages.js`, `crisis.js`, `reckoning.js`, `ambition.js`, `legacy.js`) |
| **AI** | Every rival court plays through the same commands and validators as the player and logs its reasons (`ai.js`, `ai_war.js`, `ai_ops.js`) |

It has no build step: plain ES modules, served as static files (GitHub Pages). Play it at
`age-of-sovereigns/index.html` on the site.

## Controls at a glance

| Where | What |
|---|---|
| Top left | Your realm's arms, name, ruler and form of government |
| Top bar | Gold, goods, unity, authority, research and stability, each with last month's change. Hover any number for its causes, then hover a cause for its own (up to four levels) |
| Top right | Date, pause (<kbd>Space</kbd>) and speeds <kbd>1</kbd>–<kbd>4</kbd> |
| Left sidebar | Eight windows: **Government** (council advice <kbd>U</kbd>, realm <kbd>R</kbd>, court and politics <kbd>P</kbd>, administration <kbd>J</kbd>), **Economy** <kbd>E</kbd>, **Population** <kbd>H</kbd>, **Knowledge** <kbd>K</kbd>, **Military** (armies and wars <kbd>W</kbd>, battles <kbd>B</kbd>), **Diplomacy** (<kbd>D</kbd>, world order <kbd>I</kbd>), **Adventuring** (companies <kbd>C</kbd>, operations <kbd>O</kbd>), **Chronicle** (<kbd>L</kbd>, ages <kbd>G</kbd>, ambition <kbd>A</kbd>) |
| Right sidebar | The **outliner** (<kbd>F2</kbd>): situations, council advice, settlements, armies, fleets, adventurers and works under way. Click selects, right-click centres the map, headings fold and sort; 📌 on a card pins it at the top |
| Bottom left | The inspector for what is selected, with its actions |
| Bottom centre | Map modes (<kbd>M</kbd> cycles): Political, Terrain, Expansion, Economy (population, development, food, stability, work, resources), Environment, Diplomacy, Networks |
| Bottom right | The minimap: click or drag to look there |

**Left-click selects; right-click acts.** With an army, fleet, surveyors or a company selected,
right-click gives it the order that fits the target (march, attack, besiege, survey, explore), with
a preview of route, days, supply and risk; hold right-click for standing orders (defend, patrol,
guard, secure, relieve, hunt, support). With nothing that takes orders selected, right-click opens
the object's interaction menu: for a foreign ruler relations, accords, gifts, marriage, investigating
their court and war; for your town building, roads, recruiting, trade and private investment; for
a ruin expeditions and claims; for your army its commander, reinforcing, splitting, sending home.
The menu is a **shortlist** (UX-04): its header names the place and the few facts that decide what to
do there (people, relations, a threat, mysteries left, decisions waiting; click it, or press Enter, to
inspect), then at most five things you most likely came to do, best first, numbered 1–5 on the keyboard.
A decision waiting on that place leads, then a threat to deal with, a mystery to survey again, a place
to settle or claim; what cannot be done drops out unless too little can, and what cannot apply here (a
spell with no mana in store, war on an ally) waits under *More*.

**Automation is per domain.** In Government → Administration each of ten domains (research,
public construction, trade, credit, private investment, settlement, relief, surveyors, local
threats, recruitment) is Auto or Manual, and the council works to your mandate: a priority for
public works, a monthly budget, a treasury reserve, and approval for great works. **Council Advice** ranks what the realm needs now, Urgent
to Optional, from its real condition, and opens the place to act.

Also: <kbd>/</kbd> search, <kbd>Backspace</kbd> back, <kbd>Home</kbd> capital, <kbd>T</kbd> road
tool, Shift+<kbd>1</kbd>–<kbd>9</kbd> army groups, <kbd>N</kbd> news, <kbd>Esc</kbd> closes the
top window or opens the game menu.

## Development history

The game grew in milestones from the *Age of Sovereigns Game Design Document v1.4* (ch. 29) and
later design documents; each section below records one. The first was this:


A playable browser build of milestones **A · Foundation**, **B · First discovery**, **C · Paths
of development**, **D · War, diplomacy and trade**, **E · Campaign loop** and **F · Vertical slice** from the *Age of Sovereigns Game Design Document v1.4* (ch. 29). Prototype A gives
a seeded map, time with pause, a monthly ledger, ordinary surveys, frontier claims, settlement
development and a basic AI. Prototype B adds a named adventuring party, persistent ancient sites,
encounter checks with exact odds, character progression and a discovery that changes what your
realm can build. Prototype C adds conventional, industrial and magical development paths with real
costs, environmental influence (Verdant, Deathly, Industrial) with its own map mode, one population
transformation (the Reanimated) and the 30-node starter talent set. Prototype D adds armies,
automatic battles, sieges and occupation, war score and validated peace treaties, diplomacy with
visible reasons, trade contracts that move real goods, counterplay between the paths, and the first
special operations (OPS-01): intelligence, knowledge acquisition and counterespionage carried out by
named adventuring companies. Prototype E closes the loop: a regional crisis with a hidden nature
(the Weeping Forest), one contestable Grand Ambition (the Great Restoration) and campaign closure
with victory, defeat, a closing-year review and play-on. Prototype F is the vertical slice: a
150-province Grand world with eight courts, 41 technologies, 20 buildings, six tradition families,
three Grand Ambitions (the Great Restoration, the Eternal Empire, the End of Mortality), Martial
Mastery as a fourth identity and three more special operations. It has no
build step: plain ES modules, served as static files (GitHub Pages).

Play it at `age-of-sovereigns/index.html` on the site.

## What is in it

| GDD scope (Prototype A)                         | Here                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 30 provinces, seeded map                        | `src/sim/worldgen.js` — noisy-Dijkstra provinces on one landmass; hidden deposits, threats, ruins. Standard worlds now have 64 provinces and 16 seas; the 30-province small world remains (Settings) |
| 4 civilizations, 2 ancestries                   | Two human and two dwarven realms; habitability is terrain × ancestry, never a flat bonus   |
| 6 goods + Gold, Unity, Authority                | One ledger per realm: opening + flows = closing, checked every month                       |
| 4 research fields                               | Society / Natural Philosophy / Engineering / Supernatural, sharing one body of scholars; 1 offer per field (2 with Open Inquiry) (RES-01) |
| 8 basic buildings                               | Farm, forest camp, quarry, mine & smelter, smithy, artisan workshop, temple, library       |
| Claims, ordinary surveys, settlement            | Survey → charter (20 Authority, 12 months) → control 61 → found a village → develop        |
| Basic AI                                        | `src/sim/ai.js` — same validators and commands as the player; logs its reasons             |
| Time, save/load                                 | 365-day year, speeds 1/3/8/20 days/s, monthly settlement, JSON saves with RNG streams      |

Beyond the minimum: two tradition families (Unity), local threats you clear with troops,
foreign merchants as a stand-in for trade, production-method switching (crop rotation,
refined forging), storage limits, and an autopilot that hands your realm to the AI council.

## Playing it

The title screen has a traditional main menu: **1 New Game**, **2 Load Game**, **3 Settings**, **4 How
to Play** (the number keys work too). Load Game lists the save slots kept in this browser (an
autosave and three slots, each with the realm, its date and when it was saved) and loads from a
file; in a running game, Esc opens the game menu with Save Game, Load Game and Settings. Settings
are remembered: whether society events pause the game, autosave (every season, every year or off),
the size of new worlds (standard: 64 provinces and 16 seas; small: 30 and 9), the red danger edge,
the news box, text size and map detail.

**New Game** opens faction creation: pick one of the four
realm slots (or a preset), name your realm and ruler, choose ancestry, origin, colour and arms, and
set the world seed. An illustrated briefing then tells you where you stand before the clock starts.

**Eighteen peoples.** Each starts on the land it loves, with its own growth, appetite, names, rulers and
the tendencies its heroes inherit:

| People | Growth/yr | Food | At home on | Heroes |
|---|---|---|---|---|
| Humans | 1.4% | 1.0 | plains, forest | adaptable |
| Dwarves | 0.9% | 1.0 | mountains, hills | +Stamina, −Dexterity |
| Elves | 0.7% | 0.9 | forest, plains | +Dexterity, +Wisdom, −Stamina |
| Orcs | 1.6% | 1.2 | hills, plains | +Strength, +Stamina, −Charisma |
| Halflings | 1.7% | 0.8 | plains, hills | +Dexterity, +Charisma, −Strength |
| Lizardfolk | 1.2% | 0.9 | marsh, forest | +Stamina, +Wisdom, −Charisma |
| Gnomes | 1.1% | 0.8 | hills, forest | +Intelligence, +Dexterity, −Strength |
| Goblins | 2.0% | 0.9 | forest, marsh | +Dexterity, +Intelligence, −Strength, −Charisma |
| Centaurs | 1.0% | 1.3 | plains | +Stamina, +Wisdom, −Dexterity |
| Minotaurs | 1.0% | 1.2 | hills, mountains | +2 Strength, +Stamina, −Intelligence, −Dexterity |
| Drakari | 0.9% | 1.1 | hills, mountains, desert | +Strength, +Charisma, −Dexterity |
| Lynari | 1.5% | 0.9 | plains, forest | +Dexterity, +Charisma, −Stamina |
| Murrik | 2.2% | 0.75 | marsh, hills, forest | +Dexterity, +Intelligence, +Stamina, −Strength, −Charisma |
| Naga | 1.1% | 1.0 | marsh and any coast | +Dexterity, +Wisdom, −Strength |
| Vashkar | 1.3% | 1.1 | forest, jungle, marsh | +Strength, +Stamina, −Intelligence |
| Corvani | 1.2% | 0.85 | hills, mountains, peaks | +Intelligence, +Wisdom, −Strength |
| Thurgar | 0.9% | 1.6 | hills, mountains | +2 Strength, +Stamina, −Intelligence, −Charisma |
| Skethari | 1.4% | 0.9 | hills, mountains, caverns | +Dexterity, +Intelligence, −Charisma |

**Drakari and Lynari.** The *Drakari* are scaled, dragon-blooded folk of hot crags and dry uplands:
proud and long-lived (up to 180 years), slow to multiply and hungry, they thrive on volcanic ash slopes,
lava fields, geyser basins, mesas and stony desert. They keep an ancestor cult and favour military
autocracy, hereditary monarchy or a warchief. The *Lynari* are lithe cat-folk of warm grasslands and
forest edges, night-sighted hunters and caravan traders who grow quickly and eat little; savanna and
grass steppe suit them best. They look to the Sky Father and favour merchant republics, tribal
confederations or cartels. Both have their own rulers, realm forms, places and names, and portraits
(horns and scaled skin; tufted ears and whiskers).

**Murrik.** The *Murrik* are quick, whiskered rat-folk of fens, caves and old ruins who live in great
warrens. No people multiplies faster (2.2% a year) or eats less (0.75), but none lives shorter (up to
55 years, old at 32). Reed fens, peat bogs, karst hills and great caverns suit them best. Sickness
takes only half as many of them: a fever event kills half the usual share, and so does the breath of
a Plague Spire (which stacks with Epidemiology). Their first adventurers are rogues and rangers; they
keep the deep faith and favour tribal confederations, cartels or elective warren councils. They have
their own rulers (Warren-Mothers, Tunnel-Lords, Elder Whiskers), realm forms, places, names and
portraits with round ears, a long snout and whiskers.

**Naga.** The *Naga* are serpent-bodied folk of warm coasts, reefs and sunken shores. A Naga realm
always begins on a coast (the world is chosen so that one of its capitals lies on the sea), and any
coastal province gives them +15 habitation, more on salt marsh, mangrove and pearl shores; inland,
dry or high country suits them poorly. Their fleets fight a sixth better (quality ×1.15), and a
healthy Naga aboard a voyage swims ahead of the ship: +1 against the sea's dangers (storm, calm,
fog, fever, raiders, beasts, ice). They live long (up to 160 years), keep the deep faith, begin
with rangers and warriors, and favour theocracy, hereditary monarchy or a merchant republic. Their
rulers are Tide-Queens, Coral-Kings, Deep Oracles and Pearl-Lords; their portraits have a golden
fin-crest, slit eyes and scales.

**Vashkar, Corvani, Thurgar and Skethari.** Four peoples carry a nature of their own into the
realm's standing bonuses (`ANCESTRIES[k].bonus`, read by `src/sim/bonus.js` like any other source):
- *Vashkar*: tall, tusked, long-eared folk of jungles and island forests whose wounds close
  overnight. Their heroes heal twice as fast (`REGEN`), and their soldiers fight a little harder
  (+5% combat). At home in lowland and cloud forest; they favour a warchief, theocracy or
  confederation and worship the war gods.
- *Corvani*: crow-headed, feather-cloaked scholars of the high peaks. Surveys take a quarter less
  time and they gain +1 research in every field; alpine peaks and cloud forest suit them. They look
  to the Sky Father and favour theocracy or an elective crown.
- *Thurgar*: hulking, thick-hided giants with bottomless appetites (1.6 food, the hungriest
  people). Their soldiers hit far harder (+15% combat) but cost more to keep (+15% army upkeep).
  High pasture suits them; they favour a warchief, military autocracy or cartel.
- *Skethari*: many-legged spider-folk of deep caverns who weave silk and web their tunnels.
  Garrisons hold far better (+20% defence) and workshops yield +15%; great caverns and karst suit
  them. They keep the deep faith and favour a hivemind, theocracy or military autocracy.

Each has its own rulers, realm forms, places and names, and a portrait (long ears and upturned tusks;
a beak and feather crest; a broad head and heavy tusks; a cluster of red eyes and mandibles).

Under World, **Rival peoples** chooses *Mixed* (the default: every rival court is dealt a different
people from yours, with a name and ruler of that people) or *Classic* (two human and two dwarven
courts). The same seed deals the same peoples.

Every realm begins with **one province**: a capital town of about 14,000 people, 500 troops, and a
free building slot. Everything around it is unknown. Your Royal Surveyors reveal the land,
province by province; claims, settlers and armies follow what they find.

The map is the game. Click a province, army, surveyor party or company on it, and a small inspector
opens with tabs (Overview, Settlement, Land & ruin, Military) so you see one thing at a time.
Right-click (long-press on touch screens) acts on a province with what you have selected: march an
army, send surveyors. (The realm-wide screens and the alert bar of this first prototype have since
become the eight windows and the outliner described under *Controls at a glance*.)

Adventurers work as **companies**. A company is assessed as one group: an archetype from its two
strongest ratings (Raiders, Ruin-delvers, Loremasters, Envoys and so on), a grade from its average
level (Green, Seasoned, Veteran, Legendary), what it excels at and where it is weak. Companies go
into ruins, abroad on operations, or stay on home duty as a group. Training can run automatically.

**Click anything on the map.** Your home garrison stands as a banner beside the capital: click it
to recruit, disband or muster an army. Armies, surveyors and companies on the road, settlements,
ruins (◈) and lairs (⚔) are all clickable and open the inspector at the right tab. An army's
inspector gives its orders: plan, march (right-click a province), return home, reinforce, disband.

**Story events.** When something happens that a ruler should hear about, a pop-up with a painted
scene and a short story pauses the game until you answer: first contact with another realm, a
ruin or a lair found by your surveyors, research mastered, treasure and relics, a declaration of
war, an envoy's offer (accept or decline on the spot), a new village, a company coming home.

**Rarity.** Research and finds are graded white (common), green (uncommon), blue (rare), purple
(epic) and orange (legendary). A technology's grade follows its depth: cost, a development path, or
precursor knowledge. Companies find treasure in ruins (its own random stream, so it never changes
anything else); keep it in the treasury or sell it to merchants. Relics of the old world are
legendary.

**Arms.** A realm's coat of arms has a field colour, a charge (24 symbols), a division (14: per pale,
quarterly, chevron, saltire, chequy…), a second tincture, a charge colour, a shield shape and a motto.
The same arms appear in the creation screen, the top bar, the inspector, on the map and in events.

**Companies rest.** After every expedition or operation a company comes home on its own and rests
for about a month before it can be sent again.

**The map.** Land is painted with relief (hill shading from terrain height), forest canopy,
fields and meadows on the plains (farmland grows around settlements), rocky and snow-capped
mountains, marsh pools, beaches, and rivers that run from their springs to the sea. Water deepens
away from the shore. A town in a province on the sea stands on the shore, with its harbour.

**Seas.** The water is divided into named sea zones (bays, straits, sounds, deeps). Surveying or
holding a coast charts its sea; uncharted water stays dark. Click a sea to see its known coasts,
your ports and the lanes from them. An army in a port you hold (one of your settlements on that
sea) can sail to any shore of the same sea: a few days to embark, then about a day per nine leagues.

**Fleets and war at sea.** Ships are built at a port from gold, timber and iron (20, 30 and 4 a
ship) and crewed from the soldier reserve (25 a ship); a new fleet fits out for 30 days and costs
upkeep in gold and timber. Fleets sail between sea zones; seas that reach the map edge are joined
by the open ocean, a longer way round. A fleet holds the sea it lies in: where your ships hold a sea
and the enemy's do not, enemy armies cannot cross it, armies already crossing are caught (30% lost,
turned back), and enemy ports on it are blockaded (gold lost each month; blockade is worth up to ±10
war score). Fleets of realms at war that share a sea fight a sea battle in daily rounds until one
line breaks: ships sink, part of their crews drown, and the beaten fleet runs for home waters or,
with nowhere to go, scatters. Fleets refit in home waters. The AI builds and sails fleets through
the same commands, defending its waters, hunting weaker fleets and blockading enemy ports.

**The life of your realm.** About once or twice a year something happens in your society, in the
manner of EU4's events: a harvest festival, a guild dispute, plague, fire, robbers on the roads,
whispers at court, a comet, migrants at the gates, a new preacher, a tinkerer, drought, a royal
wedding, a mine collapse, veterans asking for their pensions. Each event shows its choices with
exactly what they cost and bring (gold and goods through the ledger, unity, authority, legitimacy,
research, people, or a modifier on happiness, taxes, growth or research for some months, here or
across the realm). Unaffordable choices are greyed out with the reason. Unanswered, the court
decides after two months with the quietest option. Rival realms meet the same events and choose by
weight. Events roll on their own random stream (`src/sim/decisions.js`).

**Mysteries.** Each province hides up to three strange things: standing stones, hot springs, giant
bones, a hidden valley, an old battlefield, strange lights, a hermit, a sunken shrine, a fallen
star, a smugglers' cave, a whispering grove, an abandoned camp, wild herds, a beast pack's tracks.
Each survey uncovers one and asks what to do with it; a ✧ on the map and in the inspector marks
land that still hides more, until it is fully explored. Mysteries are placed from their own seed,
so the land itself is unchanged.

**Threats grow.** Bandit camps and wolf packs left alone do not stay small. Every month they grow
(bandits slowly become a brigand stronghold), raid the settlements around them (bandits take gold
and goods, wolves take food, and both kill people; the raided province is unhappy for a while; towns
behind walls are raided half as often), and once strong enough a band splits off into the empty,
unclaimed land next door. The threat's card says how fast it grows and how often it raids. Rival
realms keep soldiers at home to clear what raids their towns (`src/sim/threats.js`).

**Danger.** When the realm is in trouble (enemy armies on your land, a siege, a battle, an
occupied province, a blockaded port, enemy ships in your waters, famine, a raid, a disaster awaiting your
decision) the edges of the screen glow red and a line says why.

**The map.** The standard world is 64 provinces and 16 seas. The land has a climate: the same
terrain looks different north and south (tundra meadow, grassland and dry steppe; pine taiga and
broadleaf woods; heath, green and dry hills; snowy peaks, grey crags and red rock; peat bog and reed
fen), shown in the inspector. Zoomed in, forests show their trees, mountains their peaks, hills and
reeds their shapes, and roads join the neighbouring towns of each realm. The unknown is drawn as
drifting cloud.

**Attrition.** Armies lose men every month in enemy-held land (×1.3 in forest and hills, ×1.8 in
marsh, ×2 in mountains, ×1.5 in winter), where monsters roam outside your borders, and when out of
supply. The army card shows the rate and the reasons; the realm hears of it in the news.

**News.** A box at the bottom left (N folds it) lists what happens in your realm (a building
finished, a battle won or lost, a survey, a charter) and what the world hears of the realms you
have met (wars declared and ended, treaties, broken pacts). Click an item to go there.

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

## Prototype D · War, diplomacy and trade

| GDD scope (Prototype D)                  | Here                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| Armies and movement (ch. 16, 19)         | Muster soldiers from the reserve (plus raised dead or artillery where the realm can field them); march along province adjacency; access only to your own, unclaimed, enemy or treaty-granted land; a hostile settlement stops the march (zone of control) |
| Fast automated battles (WAR-01)          | `src/sim/war.js` and `src/sim/battle.js`: daily cycles (four rounds each, three sections and a support line) of deployment (frontage by terrain), ranged (guns), melee, recovery (reanimation) and resolution (morale, destruction, stalemate after two idle cycles or 20 days); simultaneous resolution from a snapshot; ±10% bounded variation; fractional damage carried; battle reports list the decisive factors |
| Battle plans                             | Hold and defend, aggressive assault, fighting withdrawal, and one counter-capability plan: Consecrate the fallen |
| Retreat orders                           | Above every battle's tabs (and on a fighting army's card): **Fighting withdrawal** sets every army of yours to the withdrawal plan (after the command delay, no pursuit); **⚑ Sound the retreat** leaves the field at once (`soundRetreat` in `war.js`). The enemy rides after the rear guard at 60% of a rout's pursuit (25% if already withdrawing) and morale falls 10. With allies on the field only your armies leave and they fight on. An army with every way out blocked is flagged before you order it: it would surrender. |
| Logistics and experience                 | Supply from own or allied land (otherwise attrition), automatic reinforcement in home territory, weighted experience replacement, guns that need coal every month |
| Sieges and occupation                    | Siege progress from strength against garrison (guns and assault speed it); occupation is separate from ownership and costs the owner taxes and production; liberation by the owner's side |
| War score and peace (fixtures)           | Signed, capped ±100: objective held over time ±40, other occupation ±30, battles as relative losses ±20, blockade ±10 (no fleets yet). Exhaustion is separate. Demands priced 5–17 per province, 50 gold = 1, validated against the score and actual control; acceptance utility exactly as the GDD's prototype formula; white peace always proposable; capitals cannot be ceded; truce afterwards |
| Diplomacy (ch. 13)                       | `src/sim/diplo.js`: opinion, trust and fear kept separately with listed reasons; non-aggression pacts, defensive alliances (bound to answer), military access, trade contracts; envoy capacity from towns; breaking a pact costs trust with every court |
| Trade                                    | Contracts deliver a fixed monthly quantity at the reference price (better than merchants for both sides), overland through land not held by an enemy of either; war embargoes, a cut route or three short months end them |
| Counterplay between paths                | Deathly: the raised feel no fear and a deathly host raises the fallen, but they crumble away from deathly land and Consecration denies them. Industrial: artillery dominates open ground and sieges, but needs coal monthly and is hampered in forest, marsh and mountains. Verdant: the living woods fight for a grove realm (+25%) and wear invaders down, unless cannon fire burns them. Conventional: cheap, scalable, gains experience, and drill improves recruits |
| AI (ch. 28)                              | `src/sim/ai_war.js`: keeps a field army, declares war only with a clear edge and poor relations (personality changes the threshold, never eligibility), intercepts invaders it can beat and otherwise holds its capital, besieges the objective, sues for peace on the same utility the player sees, signs pacts and alliances against common threats, and trades surpluses for wants published on each court's market board |

Every acceptance preview in the War and Diplomacy tabs uses the same function the AI uses to
decide, so the numbers shown are the reasons. Wars are reported in the chronicle and pause the
game when they reach you.

Measured across the 100 seeded 50-year campaigns (all realms AI-run): 357 wars in 77 campaigns,
713 battles, 323 wars ended in concessions and 28 in white peace, about 1.3 trade contracts
running per campaign at the end. Every path declares wars and every path both wins and loses
them. All invariants hold throughout: no negative stock, every ledger reconciles, people and the
raised are conserved through battles, surrenders and cessions, and no province is occupied
outside a war. Known gaps: defensive alliances only, no subjects
or federations, and the paths' military counters are first calibration values.

## Prototype D · Special operations (OPS-01, GDD v1.4 ch. 14)

| GDD scope (milestone D)                  | Here                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| Adventuring companies                    | `src/sim/ops.js`: each realm starts with one named company (its three adventurers); form more, move members, keep a dated record. Up to six named members |
| Derived capability display               | Combat, Infiltration, Intelligence, Diplomacy and Special operations shown as bands (Poor … Exceptional) computed from current members' attributes, proficiencies, health and cohesion; never stored, never a 0–100 score |
| Staged, persistent operations            | Assignment → preparation → entry → investigation → operation → extraction → consequences, saved with the state and its RNG streams. Each stage is an EXP-01 d20 check by the best member (attribute + ⌊proficiency/2⌋ + situational capped ±6); the plan shows the exact odds per stage. No rerolling; success and survival are separate |
| Intelligence                             | A dated report on a realm: soldiers, field armies, raised dead, strength, treasury, research under way and the knowledge it holds. Exact, approximate or partial by result; a bad failure can produce false intelligence that looks ordinary until a later report exposes it |
| Knowledge acquisition                    | Needs a report showing the target holds the knowledge. Exceptional success: a research opportunity at 60% cost; success: an opportunity; partial: fragments (+2 to a later attempt); failure: papers that prove incomplete halfway through the research. Never a building, resource, access or prerequisite: those still apply |
| Counterespionage                         | Station a company at home (3 gold per member a month). Each month it checks for foreign agents at work; hits raise their suspicion and, once a covert company is hunted, arrest them. Towns and security memory give a little protection without one |
| Movement and border policy               | Legal visitors or covert entry. Open borders admit companies; restricted borders need a treaty; closed borders need military access and make covert entry harder; war forbids legal entry. Border policy never grants military access |
| Suspicion and exposure                   | Per host and company, 0–100 (25 observed, 50 investigated −2, 75 hunted −4, 100 exposed), decaying 5 a month while absent. The operator sees only an estimated range (±5 with a fresh report, otherwise ±15). Exposure: expulsion or imprisonment, "Caught spying" opinion (−30, five years), trust −15, and host security that makes later operations harder |
| Prisoners                                | Captured members are held by the host; a ransom (60 gold per level) frees them, or they are expelled after three years |
| Refusal                                  | Shown at assignment with its reason: the proud will not enter covertly, priests will not carry necromancy home, the cautious will not go where the company is hunted. Refusers stay home; the others go |
| AI (AI-01)                               | `src/sim/ai_ops.js`: same commands, its own reports and estimates only; investigates enemies and neighbours, acquires knowledge it can use, stations counterespionage when threatened, closes borders in war, ransoms its people |

Measured across the 100 seeded 50-year campaigns: 7,913 operations completed (about 20 per realm),
301 of them knowledge acquisition bringing home 157 research opportunities; 102 companies exposed,
986 agents imprisoned over the period, and 117 companies on home duty at the end. Every character
holds at most one assignment at a time throughout.

Deferred to later milestones, as the GDD stages them: unofficial diplomacy, acquisition of relics,
rescue, sabotage, supernatural operations, assassination (F) and political interference (G);
company doctrines; governor automation of routine intelligence; achievements.

## Prototype E · Campaign loop (GDD v1.4 ch. 14, 25, 29)

**The Great Restoration** (`src/sim/ambition.js`, Ambition screen, key A) is the one Grand
Ambition, from the World Engine family. It is open to any realm, AI or player, under the same rules:

| Stage | What it takes |
| --- | --- |
| Eligible | 2 of the 3 precursor discoveries from the ruins, Mechanical principles, and as many surveyed ruins as needed (3 on a standard world, 2 on a small one) |
| Proclaim | 250 Authority and 300 Unity |
| Anchors | one per ruin: 40 stone and 60 timber, then 4 gold and 4,000 food a month for 12 months, built in parallel |
| Heart | in the capital: 80 stone, 120 timber, 100 Authority, then 8 gold and 8,000 food a month for 24 months |
| Engine | 6 gold and 6,000 food a month; it must run 24 months |

Work stalls in any month the stocks cannot pay. Rivals learn of it once an anchor is three months
along (if they know the ruin), and every court hears when the heart is begun. A court that knows
counts it against you in its opinion. A war may target a known anchor even without a shared border.
An occupied or besieged anchor, or capital, pauses the Engine; an anchor whose province changes
hands is torn down, the Engine falls silent and the hold starts again. AI courts proclaim it when
they can, and declare war on a rival whose Engine is near or running ("Not Today"), and courts that
fear a running Engine join wars already fought against it. Once any anchor stands, rival courts send
saboteurs every month they can: the age is at stake, so they accept long odds (20%) and spend their
last gold on it. Every wrecked work and every war declared to stop it is recorded on the ambition.
Measured in the AI-only test campaigns (three standard worlds, 60 years): 23 works wrecked,
4 wars declared to stop it, 2 anchors torn down; two worlds completed it in year 56, the third never
did. Before saboteurs acted, no rival ever contested it and worlds finished as early as year 29.

**The Weeping Forest** (`src/sim/crisis.js`) is the regional crisis. At world generation one wild
forest away from every capital is chosen (an ancient grove when there is one) and its true nature
fixed: a sapient forest, trees altered by the Sundering, or an old ward that is failing. Years in it
wakes (warning), then spreads, a push a month along its edge and faster once it covers seven
provinces, up to ten. Worked fields resist it. Overgrown land carries Verdant pressure through the
environment system, its roads take 40% longer, frontier control falls, and towns lose 8 happiness, a
quarter of their taxes and 40% of their growth. Any realm the forest touches can answer it:

| Answer | Cost | What happens |
| --- | --- | --- |
| Study | 60 gold, 10,000 food, 5 months | you learn what it is |
| Envoys | 50 gold, 20,000 food, 4 months | a sapient forest answers and stops ("Let the Forest Speak"); anything else does not |
| Renew the ward | 60 stone, 100 Unity, 6 months, Ward lore | only if you know it is a ward: the forest recedes |
| Cut it back | soldiers for 4 months | clears one province (odds rise with numbers); it cannot spread from where they work; some die |
| Burn the heart | 1,000+ soldiers for 5 months | altered trees die back (timber); a sapient forest is killed (−5 legitimacy, remembered); a ward breaks, releasing restless spirits and Deathly influence |

Cut back to its heart and held there for 24 months, it falls dormant. Contributions are counted
once per realm and named when it ends. The crisis can be switched off when creating a world.

**Closure.** The first completed Restoration decides the age; completions in the same month share
it. The winner sees Victory, every rival Defeat. A realm whose every town is occupied for six months
has fallen. A closing year (60, 100 or 150, or none) brings a review: the historical score
(prosperity, stability, discovery and sovereignty, 25 points each against the best realm, weights
frozen at setup), which never outranks a completed ambition. After any ending you can play on, hand
the realm to the council and watch, or return to the main menu.

## Prototype F · Vertical slice (GDD v1.4 ch. 29)

**The Grand world** (World options → Size → Grand, or Settings): 150 provinces, 25 seas, eight
courts and a 150-year reference horizon. Four new realms join: the March of Ostrava (human,
Martial), the Silverwood Court (elves, Verdant), the Hordes of Gragmar (orcs, Martial) and the
Marshes of Ssethka (lizardfolk, Deathly). Headless, the simulation runs several thousand days a
second on it (the gate is 30).

**Reference content.** 41 technologies (20 new: civil service, census rolls, guild charters,
diplomatic corps, poor relief, imperial administration, logistics, professional regiments, water
mills, fortification, cartography, steel making, plate armour, siege engineering, longbows,
astronomy, arcane theory, warding circles, soul binding, the heartwood pact), 20 buildings (new:
market, granary, walls, barracks, courthouse, academy, infirmary, watchtower) and six tradition
families (new: discovery, martial, diplomacy, harmony). Standing bonuses (`src/sim/bonus.js`) are
derived from what a realm knows and has adopted, never stored: tax, growth, happiness, research,
Authority, Unity, upkeep, recruit experience, combat, defence, siege, march speed, survey speed,
frontier control, opinion and diplomatic capacity. Walls hold a garrison half again as well and
slow a siege; barracks drill recruits and cut upkeep; granaries keep food and spoil less.
With the larger pool, research keeps its lines: when a technology is mastered, the next step in
that line takes the free offer slot (RES-01 offers are otherwise still drawn at random).

**Martial Mastery** is the fourth identity: a martial court fields more soldiers of better quality,
takes the martial tradition and arms techniques first and goes to war more readily.

**Three Grand Ambitions** (`src/sim/ambition.js`, `src/sim/victories.js`; one per realm at a time):

| Ambition | Needs | How it is won | How it is stopped |
| --- | --- | --- | --- |
| The Great Restoration | precursor knowledge, ruins | anchors on ruins (4 on a Grand world), the heart, the Engine running 24 months | occupy, besiege or take an anchor; sabotage |
| The Eternal Empire | Imperial administration, 30% of the inhabited provinces, 200 Authority and Unity | the inhabited provinces at proclamation are the measure (land settled later is added, never removed); hold 70% of them and 60% of all people in stable, unoccupied towns for 24 months (10 gold a month) | liberation and rebellion: every lost province or town in unrest breaks the hold |
| The End of Mortality | Soul binding, the law permitting the raised, towns for the sanctums (by an ossuary or on Deathly land), 200 Authority and 250 Unity | Black Sanctums (3), then the Long Night for 24 months: its reach grows from the sanctums and binds 5% of the living a month as deathless (half again in the realm's own towns); then the bound must be at least 70% of those living when the rite began and 70% of all people for 12 months | wards (Warding circles, a warded temple, or the realm's keepers of the dead at home) cut binding to a fifth and lay 6% of the bound to rest each month; a taken or wrecked sanctum silences the rite |

The End of Mortality follows VIC-01: the baseline of the living is frozen when the rite begins, the
bound are counted against it on the books (each one a death and a raising), the bound never
crumble, and the Long Night casts Deathly pressure over its reach. It is not endless (CLS-01). After
48 months of binding without ending mortality, the rite spends itself: the ambition fails, the bound
fade like other raised dead, and that realm cannot proclaim another Long Night for 30 years. A hold
already under way runs to its end. AI courts pursue whichever
ambition they can, fear each by how close it is, sabotage its works and go to war to stop it.

**Government** (`src/sim/government.js`, Realm screen; GDD ch. 5). Every realm has one of nine
forms of rule and two civics (a third slot opens with Civil service), chosen when the realm is
founded:

| Authority | Character | When the ruler goes |
| --- | --- | --- |
| Hereditary monarchy | +5 legitimacy | the heir is crowned; below 40 legitimacy the succession is contested (−15) |
| Elective monarchy (Civil service) | +0.5 Authority a month | the houses elect: up to 40 Authority in favours, legitimacy back to 70 |
| Tribal confederation | +1 Unity, faster marches, seasoned recruits, −5 legitimacy | the clans quarrel: −10 legitimacy, −30 Unity |
| Merchant republic (Guild charters) | +10% taxes, +1 envoy, markets +25% | a doge serves six years, then the guilds vote (60 gold, +8 legitimacy) |
| Theocracy (a temple) | +2 Unity, +2 happiness, −1 research | the councils choose without strife |
| Military autocracy (Drill regulations) | +1 Authority, +5% combat, cheaper armies, −2 happiness | the strongest general takes over; with under 1,000 soldiers it is a coup (−20) |
| Warchief | +8% combat, seasoned recruits, −10% taxes; legitimacy target +15 at war, −10 after five years of peace | challenge: in war a champion is raised (−3); in peace challengers fight (−12 legitimacy, −20 Unity) |
| Cartel | +15% taxes, easier operations, markets +15%, −2 happiness, opinion −5; legitimacy +10 with 1,000+ gold, −15 under 200 | the families buy the seat for 120 gold; if none can pay, a war of the families (−15 legitimacy, −30 Authority) |
| Hivemind | +2 Unity, +3 happiness, +15 legitimacy, +1 research; opinion −10, one treaty fewer | a new mind wakes: no loss at all |

Rulers age and die (long-lived peoples age slowly: elves ×2.5, dwarves ×1.6); successors are
named and recorded. The 20 civics come from the GDD's catalogue (military, economic, political,
religious and knowledge families) and change rules rather than only adding percentages: a standing
army trains recruits in half the time, a citizen militia makes them cheap and towns hard to take,
a fortress society builds walls at half cost, maritime traders earn gold in every port, court
intrigue lowers your agents' DCs, noble houses cheapen charters, and so on. Some exclude each other
(standing army / citizen militia, rule of law / court intrigue) or need a form of rule (noble houses,
divine right). Adopting a civic costs 100 Unity; replacing one 100 Unity, 50 Authority and 5
legitimacy, and institutions need two years to settle. Reforming the form of rule costs 200
Authority, 200 Unity and 20 legitimacy, is impossible at war and allowed once a decade; civics the
new order forbids lapse. Courts that share a form of rule think better of each other.

AI courts use every form of rule (`aiGovernment`, `govFit` in `src/sim/government.js`). In a world of
mixed peoples a rival of a new people is founded under a form its people favour (orcs and minotaurs:
warchief or tribal confederation; drakari: military autocracy, hereditary monarchy or warchief;
lynari: merchant republic, confederation or cartel; murrik: confederation, cartel or elective monarchy; naga: theocracy, hereditary monarchy or merchant republic; vashkar, thurgar: warchief first; corvani: theocracy or elective monarchy; skethari: hivemind; goblins: cartel, warchief or confederation; lizardfolk: theocracy,
hivemind or confederation; gnomes and halflings: merchant republic, elective monarchy, cartel…), on its
own seeded stream so names and peoples stay as they were. Each year every court weighs how well each
form suits it (its path, people, wars, treasury, civics, legitimacy, origin) and reforms when another
fits clearly better (by 3) and it can pay with Authority and Unity to spare: a martial court of many
wars becomes a military autocracy, a horde that has known no war for years turns back into a
confederation, a crown in crisis becomes elective. Free civic slots go to the form of rule's own
institutions first (divine right for a theocracy, warrior culture for a warchief, court intrigue for a
cartel), then to the court's identity. A warchief whose warriors have had four years of peace looks
for a war with a smaller edge.

**Classes and peoples.** Every named character has one of sixteen fantasy classes and a people. The
class sets the character's main attributes and skill, and which talent branches, ruin approaches and
operations suit them:

| Class | Attributes | Strong at |
|---|---|---|
| Warrior | STR, STA | forcing doors, fighting guardians, combat |
| Ranger | WIS, DEX | old paths, tracking, watching |
| Rogue | DEX, INT | locks, traps, mechanisms, infiltration, sabotage |
| Mage | INT, WIS | inscriptions, records, copying knowledge, wards |
| Priest | WIS, CHA | healing in the field, rites; will not carry necromancy home |
| Paladin | STR, CHA | holy warrior: fighting, command, protection |
| Druid | WIS, STA | the wild: paths, herbs, groves, healing |
| Bard | CHA, DEX | envoys, informants, secret talks, legal cover |
| Warlock | CHA, INT | speaking with the old powers (the guardian's command), sabotage |
| Necromancer | INT, STA | death-lore: tomb records, special operations |
| Monk | DEX, WIS | slipping past guardians, combat, infiltration, healing talents |
| Death Knight | STR, INT | a warrior bound to death: combat, command, dark utility |
| Shaman | WIS, CHA | spirits and elements: field healing, special operations, protection |
| Artificer | INT, DEX | devices and infusions: full skill at every mechanical obstacle, infiltration, special operations |
| Engineer | INT, STR | builder and sapper: full skill at mechanical obstacles, logistics, defence; at court the Master of works |
| Alchemist | INT, WIS | medicines, preserves and dyes: restoration, precision; at court the Court alchemist |

Each people begins with two of the three basic callings (warrior, ranger, rogue), and its first
adventurers and first hall follow only those two:

| People | First callings |
|---|---|
| Humans, Dwarves, Lizardfolk, Minotaurs, Drakari, Thurgar | warrior, ranger |
| Centaurs, Naga | ranger, warrior |
| Elves, Lynari, Corvani | ranger, rogue |
| Halflings, Gnomes, Murrik | rogue, ranger |
| Orcs, Vashkar | warrior, rogue |
| Goblins, Skethari | rogue, warrior |

The other classes open with research:
- the missing basic calling: warriors with Refined metallurgy, rangers with Surveying instruments,
  rogues with Frontier law;
- mages: Systematic inquiry;
- priests: Folk remedies;
- bards: Public archives;
- paladins: Star calendars;
- druids: Grove rites;
- warlocks: Ruin lore;
- necromancers: Death lore;
- monks: Poor relief;
- shamans: Astronomy;
- death knights: Reanimation;
- artificers: Mechanical principles;
- engineers: Ironworking;
- alchemists: Alchemy (Natural Philosophy 300, needs Folk remedies and Public archives: writing turned on strange materials).

An origin's calling opens its class from the start, for example mages for Ruin-Delvers. Once you
hold a treaty with a realm of another people, a third of the candidates may come from that people.
Older saves carry over: scholars become mages, engineers rogues and physicians priests.

Rulers have a class as well. The founder follows the people's first calling, and each heir takes a
class the realm has opened. The class lends the realm a small bonus:

| Class | Bonus |
|---|---|
| Warrior | +5% combat |
| Ranger | faster surveys and marches |
| Rogue | −1 DC for your operations |
| Mage | +1 research per field |
| Priest | +1 Unity, +5 legitimacy |
| Paladin | +15% garrison defence, +3 legitimacy |
| Druid | +5% growth, +1 happiness |
| Bard | +5 opinion abroad, +2 happiness |
| Warlock | +1 Authority a month, −1 happiness |
| Necromancer | −15% building and −10% army upkeep, −5 opinion abroad |
| Monk | +10 recruit experience, +1 happiness |
| Death Knight | +8% combat, −2 happiness, −3 opinion abroad |
| Shaman | +1 Unity, faster marches |
| Artificer | +15% workshop output, +10% siege progress |

**Specialized resources** (`SPECIAL_GOODS` in `src/sim/data.js`, GDD ch. 9). Four goods beyond the
six ordinary ones, each hidden until a technique gives it a use, each made somewhere and spent somewhere:

| Good | Found by | Made by | Spent on |
|---|---|---|---|
| Coal | Coal prospecting | Collieries on known seams | coke smelting, manufactories, batteries |
| Horses | Horse breeding | Horse runs (plains or hills towns, 15 a month for 2,500 food) | cavalry: 20 / 25 / 30 per 100 light horse, lancers, knights |
| Mana crystals | Crystal lore | Crystal delvings on known leyline veins (12 a month) | battle mages (12 per 100), crystal lenses in libraries (+7 research per field for 4 mana) |
| Soul essence | Death lore | an ossuary's Soul harvest (10 a month) | the bound dead (15 per 100) |

Leyline veins are placed from their own random stream, so no other fact of the world changes. Older
saves gain empty stocks and the same veins. Horses are no longer tied to pasture: a realm can buy
them, and the horse runs need open grass. Militia were folded into spearmen, so battle mages and
the bound dead keep the count at 20 archetypes.

**Encounters** (`src/sim/sites.js`). Every ruin has its own way in, drawn from the seed: one of six
approaches (broken causeway, drowned stair, thorn maze, squatters, sinking ground, rotten bridge),
three entrances (sealed door, gate of faces, fallen entrance) and four inner halls (the hall, a
corridor of plates, spider galleries, flooded vaults), before the precursors' guardian (three kinds).
With the four kinds of lair in the open land that makes 20 encounter archetypes. Each obstacle offers
three or more ways through, for many callings, and every inner hall hides the guardian's old command.

**Discoveries.** Surveyors can now find 30 kinds of mystery, among them a singing crystal cave, a
barrow mound, a cave of books, a dragon's skull, a forgotten village and a mill that turns by itself.

**Fifteen origins** (`ORIGINS` in `src/sim/data.js`). The realm creator offers fifteen beginnings.
The newer ones also leave a lasting mark (an origin `bonus`, counted with the standing bonuses):

| Origin | Start |
|---|---|
| Keepers of the Granaries | +60,000 food |
| Merchant Charter | +400 gold |
| Ruin-Delvers | Systematic inquiry, a fourth adventurer, mages open |
| Marcher Wardens | +500 soldiers, +40 equipment |
| A New Crown | +15 legitimacy, +100 Authority |
| Forge-Masters | Refined metallurgy, +60 iron, +40 equipment |
| Children of the River | Crop rotation, +30,000 food |
| The Last Library | Public archives, +40 research per field, bards open |
| Mountain Holds | Masonry, +120 stone, +40 iron |
| Survivors of the Hunger (challenging) | half the food, +150 Unity |
| The Fallen Star | a crashed sky-ship: Mechanical principles, +60 research per field, +80 iron, artificers open; research +1, opinion −5 for good |
| Underdark Dwellers | +120 stone, +60 iron, rogues open; mines and quarries +20%, defence +10%, −1 happiness for good |
| The Changed | +100 Unity; +8% growth, +3% combat, opinion −8, −1 happiness for good |
| The Exiles (challenging) | a fifth fewer people in the capital, +250 gold, +100 Unity; opinion +5 for good |
| Cursed with Bloodlust (challenging) | +10% combat, recruits +10 experience, opinion −10; −1 Unity a month in peace, +1 at war |

**Story chains** (`src/sim/decisions.js`). Some choices lead on: an effect `next` queues the next
event of the story some months later (`civ.chainQ`). Chain steps never come from the common pool,
and a story that is running does not start again. Five chains, each of up to three steps:

- *The lost expedition*: a rescue party, a trail into a ruin, the survivors' journals (research, or
  Surveying instruments learned outright).
- *The prophet of the ash*: a preacher, pilgrims who settle, a prophecy (a temple that opens priests,
  or a heresy that strengthens the crown and angers the people).
- *The merchant prince*: fund a caravan; if it returns rich, a royal charter (+10% taxes for two years).
- *The singing stones*: watchers posted by the standing stones hear a song, then a voice offering a
  pact that opens warlocks.
- *The blood feud*: a killing at a wedding, a feud that spreads, a reconciliation or an exile.

Random events can be turned off; stories already begun still go on. Rival courts walk the chains too.

**Battle engine** (`src/sim/battle.js`, CMB-01 and DMG-01, GDD v1.7). A battle day is four
rounds. Each side deploys into three sections (left, centre, right), each a third of the terrain's
frontage, with a protected support line behind (bows, muskets, battle mages, engines, batteries)
and a reserve. Horse keeps to the wings and foot fills the centre first; a rider takes 2.5 places
of frontage. The first day opens with two approach rounds: volleys, then the charge at the end of
the approach, met by braced spears and pikes. After that the lines fight hand to hand while the
support line keeps shooting, at full rate for eight rounds of ammunition and at half after.

Every formation has an attack profile and defence layers. Damage is N × A × B × H: soldiers
engaged, attacks per round, base damage and hit chance (accuracy − evasion, +10% against large
targets, clamped to 5–95%). It is split into channels (piercing, slashing, blunt, fire, arcane,
force, radiant…). Armour cuts the physical channels after penetration; shields stop frontal
projectiles but not shot; a battle mage's barrier turns ranged attacks aside (up to 40%);
resistances multiply (the dead take little from arrows and burn under radiant fire, which a
consecrating army adds to its blows). Casualties are damage over integrity: 100 for a soldier,
300 for horse and rider.

Each section has cohesion, from experience; losses wear it down, fresh reserves restore it. A
section at 15 or below breaks: the side's morale takes a shock, the enemy section facing the gap
breaks through into the support line, and the sections beside it fight with an exposed flank.
Fresh reserves close the gap. A wider army envelops a narrow one: sections with no one in front
of them strike the next section's flank (+30%, horse +60%). Plans, ground, walls, living woods,
guns, reanimation, morale and pursuit work as before. The battle panel shows each section's
cohesion while the fight lasts.

**Commanders, formations, the command delay and stamina** (`src/sim/command.js`, CMB-01). An
army may be given a commander from the realm's own characters (War screen, the army's card); the
character is then busy and cannot hold a court office or join an expedition. There is no separate
list of commander stats: leadership comes from CHA and WIS, strategy (the best martial calling:
warrior, paladin, ranger, death knight) and the Command talents; tactics from INT, WIS and strategy.
Leadership lifts every section's cohesion and softens the shock of a broken section; tactics adds to
the damage dealt and shortens the command delay. The Command talents act on the field: Rally,
Formation Orders (changing formation costs no cohesion), Tactical Assessment (reads the enemy),
Coordinated Assault (+5%), Grand Strategy (half fatigue), Legendary Command (+10 cohesion).
Commanders earn experience from each battle; a beaten commander may be wounded in the rout and
leave the command. AI courts put their best leaders at the head of their armies.

At dawn the commander forms each section from what its soldiers are trained for: a pike block
(braced ×1.5, weak flanks), a shield wall (+25% shield against missiles, weak against flanks and
area fire), a wedge (+10% damage, blows that shatter cohesion, easily disrupted), a skirmish line
(+10% evasion, poor in melee), a defensive square (no flank bonus against it, charges blunted, little
reach), loose order (area fire ×0.6, weaker against a concentrated assault) or dispersed casters in
the support line. A commander with tactics 6+ or Tactical Assessment also answers what the enemy
fields: squares or pikes against horse, loose order against guns and battle magic. Without a
commander the sections form up by drill alone. A section that changes formation loses 5 cohesion.

A battle plan ordered during a battle reaches the line only after the command delay: a day (four
rounds) without a commander, shortened by tactics down to a single round. The army card shows the
order on its way. Stamina is a condition of each section: melee wears it down (the dead never tire),
fresh reserves rotating into the line restore it, and the night restores some; a tired section has
fewer soldiers actually fighting. A section worn below half of its first strength loses cohesion
half again as fast.

**Supply, attrition and detection** (`src/sim/attrition.js`, `src/sim/battle.js`, ATR-01). No army
loses soldiers merely for entering a kind of land; attrition has four separate causes:

- *Logistical*: an army needs supply for its soldiers (a rider's horse half again). Capacity is what
  the land yields where it stands (plains 100%, forest 80%, hills 75%, mountains 50%, marsh 45%; less
  in winter), plus the realm's sustainment where the army is connected to friendly land, multiplied by
  the INF-01 link throughput, plus a friendly settlement's stores. Shortage share = 1 − capacity ÷
  need. The army lives off its own stores first (a month, refilled when fed); then each day 0.2% ×
  shortage share of its soldiers become unavailable, four in ten dead and the rest sent home sick. An
  18,000-strong army fed for 1,250 in the mountains loses about a thousand a month.
- *Environmental*: winter cold on high or wet ground, marsh fever in summer, tainted air on industrial
  land, the raids of a lair. A ranger commander (proficiency 6+) halves it.
- *Movement*: each hard step on the march (mountains, marsh, forest, hills) strains the army; an
  established road (level 2+) removes it, engineers or a ranger commander halve it.
- *Equipment*: batteries break down beyond the supply lines.

The army card shows supply against need, where it comes from and the stores left.

Detection: at the start of a battle each side reads the other. Scouts (light horse above all), a
ranger's eye and the commander's tactics are set against the ground, a small force, light troops, a
prepared position (horse and guns give themselves away). The result is one of five states:
undetected, suspected, located, identified, exposed. Before the lines meet every attack passes five
checks: the target is detected enough (direct attacks need it identified, area attacks only located),
the attacker can reach its engagement layer, it is in range, the attack can harm its anatomy or phase
(arrows cannot harm a ghost; fire and magic can), and ammunition and action budget remain. An
undetected side springs an ambush: harder blows through the approach and a cohesion shock to the
surprised; contact strips all concealment, and the ambusher stands exposed for the rest of the day.

**v1.8 battlefield pressure, mass and momentum** (`src/sim/battle.js` `PRESS`, `src/sim/units.js`
`PHYSICAL`). Regiments press on each other in ways other than killing. Each section carries, besides
cohesion (its morale) and stamina (its exhaustion):

| Pressure | Comes from | Does |
|---|---|---|
| Suppression (0–100) | missile and area hits on the section (×2,600 per share killed; area ×1.5); halves each round | up to −50% of its blows, up to −70% of its bracing |
| Disorder (0–100) | the shock of a charge (impact × impetus), flanking blows (+12), a failed charge's recoil on the chargers; ×0.7 each round | up to −35% of its blows, −100% of its bracing, cohesion lost faster (up to ×1.5) |

A charge is resolved physically, not by bonuses against named classes. Every profile has a mass (by
size: standard 1, large 3, monstrous 7, colossal 14; knights 3.6), a charge speed `run` (horse 0.8–1,
foot 0.35) and a reach (sword 1, spear and halberd 2, pike 3). *Impetus* = mass × run × ground (horse
on plains 1, forest 0.6) × 10; the defender's *resistance* = 20 × bracing × √reach × readiness + 5 ×
mass of the line, where readiness = (1 − 0.7 × suppression)(1 − disorder). Impact = impetus ÷
(impetus + resistance) sets the charge's damage (×1 + 2 × impetus/15 × impact) and the disorder it
causes; below 45% the charge breaks and the chargers are thrown into disorder. Braced weapons strike
back first, scaled by √(their reach ÷ the charger's). So pikemen break knights (346 knights lost
against 1,500 pikemen, 47 against spearmen), but archers that suppress the pikes first let the same
knights through (64 lost, and they win); and an ogre, which is not cavalry, charges by the same rule.

Each section has a **state**, derived (never a health pool): *secure* (not engaged), *contested*,
*pressured* (cohesion < 55% of its start, disorder ≥ 35 or suppression ≥ 45), *breached* (cohesion ≤
30 or disorder ≥ 70: 30% of the enemy's blows pass through to the support line), *collapsed* (broken).
Reserves need two rounds to march up and close a collapsed section, and reform it in disorder. The
Battle Inspector shows every section's state, disorder and suppression, and the log says why: "the
charge broke on braced reach (impact 27%)", "the defenders were suppressed, their bracing 17% weaker".

**v1.8 attack patterns and great creatures** (`src/sim/battle.js` `PATTERNS`, `src/sim/creatures.js`).
The damage formula says how much damage an attack does; its *pattern* says how many bodies one hit
can reach. One "attack" in the formula is a short exchange, so a single-target blow reaches at most 2:

| Pattern | Bodies per hit | Used by |
|---|---|---|
| Single | 2 | infantry, bows, crossbows, muskets |
| Cleave | 4 | riders in melee; a wyrm's claws |
| Trample | 4 × mass | a charge (knights 14, lancers 12) |
| Cone | 8 × density ÷ width | breath, sweeping magic |
| Area | 12 × density ÷ width | siege engines, battle mages, batteries |
| Line / Chain | 6 × density ÷ width / 4 | beams; jumping effects |

Density comes from the formation (loose and dispersed 0.6, skirmish 0.5, line 1, shield wall 1.2,
pike 1.25, square 1.3); width from the target's size, so a blast catches 12 soldiers in a line, 7 in
loose order, 16 in a square and 1.5 giants. Damage beyond what the pattern reaches is *wasted* (the
Battle Inspector shows how much): numbers protect the small, durability the great. Sizes: integrity
per place of frontage standard 100, large 120, monstrous 275 (1,100 over 4 places), colossal 375
(3,000 over 8); large and greater are easier to hit and take braced reach's bonus.

**The wyrm.** Clearing a wyrm's roost is a fight, not a roll. The realm sends its usual mix of
soldiers. While the wyrm flies only missiles reach it, and 35% of their damage tears its wings; it
lands when its flight (wings, and stamina, which the air wears down) falls below 35, and then every
soldier fights it, braced reach first. Its breath is a cone (14 sweeps a round while its breath
lasts, then it must draw breath again); grounded, its claws cleave. It flees at a quarter of its
integrity (15 × its strength). 4,000 spearmen cannot touch it; 500 crossbowmen bring it down in a few
rounds and 1,500 pikemen finish it. A failed attack leaves it weaker.

**v1.8 conditions and interactions** (`src/sim/conditions.js`). A section of the line can carry
conditions, and each changes how later blows behave by an explicit rule, never a universal combination:

| Condition | Comes from | Effect and interaction |
|---|---|---|
| Wet | marsh or a river province | lightning conducts (×1.5); fire cannot take hold; frost freezes it at once |
| Burning | fire hits (≥ 0.4% of the section a round) on a dry section | 0.6% of the section and 2 cohesion a round for 3 rounds; in forest it spreads to the next section; frost puts it out |
| Chilled | frost hits | its own blows ×0.85 for 2 rounds; chilled again it freezes |
| Frozen | frost on a wet or chilled section | brittle: blunt blows ×1.5 for 2 rounds; fire thaws it |
| Corroded | acid hits on armoured troops (armour ≥ 0.2) | armour ×0.6 for the rest of the battle |
| Exposed | a breached or flanked section | 15% easier to hit |

Battle mages know a school for each technique (fire always; frost with Arcane theory; storm with
Warding circles; corrosion with Systematic inquiry) and choose, each round, the school that does most
against what the enemy line has become, counting the condition it would set up: frost on a wet line
to freeze it, lightning where frost is unknown, acid on plate, fire on a dry line. Nothing in the
code says "mages are good in marshes": it follows from the table. The Battle Inspector shows each
section's conditions and the school in use.

**v1.8 war shapes the realm** (`src/sim/doctrine.js`, `src/sim/specialists.js`, `src/sim/attrition.js`).

*Doctrine is behaviour, not a bonus.* The War panel sets four things, and commanders carry them out in battle within their command delay:

| Setting | Range | What commanders do |
|---|---|---|
| Aggression | 0–100 | at 60 or more they order the assault when an enemy section is breached or collapsed; at 35 or less they order a fighting withdrawal before a losing army breaks |
| Reserve | 0–50% | that share of the line is held back: fewer blows at first, but fresh troops rotate in, refill cohesion and close a gap (needs Drill regulations; 30% at most before Professional regiments) |
| Give up the field at | morale 10–60 | the plan's breaking point moves by as much as this differs from 25 (a withdrawal keeps its own 70) |
| Breakthrough | support line or roll up the line | a breakthrough pours into the enemy's missile troops and casters, or turns onto the flanks of the sections beside it (needs Drill regulations) |

AI realms choose a doctrine from their path and form of rule: martial realms are bold and roll up the line, deathly realms fight on, a warchief's horde is bolder still.

*Military adaptation.* What an army suffers, its survivors report, and only if some of the army lived to tell it. Each lesson names the problem and the techniques the realm's officers and scholars would study:

| Lesson | From | Urges |
|---|---|---|
| Cavalry broke our line | an enemy charge that broke in | Drill regulations, Professional regiments |
| Enemy missiles pinned us down | suppression of 50 or more | Plate armour, Fortification |
| Our blows glanced off their armour | 45% or more of our damage turned aside | Mechanical principles (crossbows), Refined metallurgy, Steel making |
| Enemy magic burned through our lines | 30% or more of what we took was magic | Arcane theory, Warding circles |
| We fought the raised dead | dead in the enemy army | Death lore |
| Nothing could reach a foe in the air | a wyrm that never landed | Longbows, Mechanical principles |
| We were ambushed | an undetected approach | Cartography, Horse breeding |

The realm's chronicle records the lesson. One of the urged techniques takes a research offer slot as soon as it can be studied, and the AI studies it first. Nothing is learned that the realm could not learn anyway: prerequisites and evidence still apply. A lesson fades after 15 years.

*Sustainment by what units actually use.* Only those who eat need food: the bound dead do not count against supply, hunger takes only the living, and heat, cold and sickness spare the dead. Battle mages use 1 mana crystal per 100 a month, and the bound dead use half a soul essence. Without it, a tenth of the mages go home each month and a tenth of the dead crumble, and the army's attrition line names the shortage.

*Specialist workforce.* Battle mages are not raised from the levy. They are the realm's trained mages: 100, plus one for each staffed academy job, plus one for every two staffed library jobs. A realm cannot muster more than it has free (the AI's armies respect the same limit). Every mage away at war or fallen in battle is missing from the academy and the libraries, whose output falls in proportion to no less than 30%. The fallen are replaced at about 3% of the loss a month.

**The Live Battle Inspector and the pre-battle assessment** (`src/ui/battle_ui.js`, GDD v1.7 ch. 16,
31). Press <kbd>B</kbd>, or *Open the Battle Inspector* on a province where a battle rages. The
inspector shows what the simulation does, never more than the realm knows:

- *Overview*: both sides' strength, morale and cohesion, the ground and its frontage, the momentum
  (who is winning, from losses, cohesion and broken sections), the decisive factors in plain words
  and the latest events; a schematic of the three sections with their front and support lines and
  reserves, engagements and breakthroughs.
- *Formations*: every regiment, where it stands, what it is fighting and, if it deals no damage, why
  (in reserve, no target it can see, out of reach…).
- *Damage*: dealt and taken by channel (slashing, piercing, blunt, fire…), resisted by armour and
  resistances, absorbed by barriers.
- *Conditions*: cohesion, stamina and formation of each section, detection, the ground.
- *Logistics*: supply against need, stores, ammunition, reinforcements and when each side would break.
- *Combat log*: everything that happened, by day and round.

Enemy information follows the realm's intelligence: a force not yet identified shows only approximate
numbers, and a realm that cannot see the field sees nothing of the regiments. When the battle ends the
inspector shows the after-action report.

With one of your armies selected, a province elsewhere shows a *pre-battle assessment*: what is known
of the land and its frontage, the supply your army would find there, the enemy forces seen, cavalry
ground and the march.

Battles no longer stop the game as ordinary news. Settings › *Battles*: when a major battle begins
(10,000 soldiers or more, anywhere you can see) or one of your own (from a size you choose), the game
pauses and opens the inspector, or drops to the slowest speed, or does nothing.

**Unit archetypes** (`src/sim/units.js`, GDD ch. 16–17). An army keeps one count of living
soldiers, which every ledger and casualty rule uses, and a composition across 17 formations. With
batteries and the raised dead, that makes 19 archetypes:

| Family | Formations (unlock) | What they do |
| --- | --- | --- |
| Infantry | spearmen, shield guards (Masonry), men-at-arms (Refined metallurgy), pikemen (Drill regulations), halberdiers (Steel making), sword regiments (Professional regiments) | the line: melee, armour; pikes and polearms stop horse |
| Ranged | slingers, archers, longbowmen (Longbows), crossbowmen (Mechanical principles), musketeers (Manufactories) | opening volleys (full for two days, then half); crossbows and muskets pierce armour |
| Cavalry | light horse, lancers (Drill regulations), knights (Plate armour); all need a town on plains or hills | a first-day charge (weak in forest, marsh and mountains, broken by pikes), double pursuit, faster marches when the whole army rides |
| Siege | engineers (Mechanical principles), siege engines (Siege engineering) | walls fall three or six times as fast; engines slow the march |

Special formations cost gold, equipment or timber per 100 at the muster, and horse, professionals,
engines and musket shot draw monthly pay; all of it goes through the ledger. Soldiers not given a
formation serve as spearmen, and so do replacements. Losses come off every formation in proportion.
Armour divides the damage a side takes, after the enemy's penetration. Battle reports say what
happened: the volleys, the charge, the pikes, the bolts through armour, the horse riding down the
beaten. AI courts muster mixed armies (shot, horse, engineers at war) as far as they can pay for
them.

**Special operations.** Three more operation kinds: *sabotage* (a building put out of action for
months, or an anchor or sanctum set back and silenced), *rescue* (one of your people held abroad
freed to ride home with the company) and *unofficial diplomacy* (with a Diplomatic corps: secret
talks that leave a deniable understanding for five years, better opinion and no war, with nothing
on the public record). The AI uses all three.

**AI economy.** AI courts build only when they have the hands to staff it (90% of a building's
jobs idle, 60% for path and special buildings), so jobs no longer run to two or three times the
workers. In peace an army is sized to what the treasury can pay after administration and
building upkeep; a court in arrears stands men down. Courts only press new claims with a monthly
surplus or a reserve, and only march on a threat they can beat. Bandit, brigand and wolf
strength is capped lower and raids kill fewer people, so a realm grows about 30% in its first 40
years rather than about 10%.

**Long campaigns (150 years).** A measured 150-year Grand run found two problems and both are
fixed. *Famine spiral:* settlers came from the largest town, usually the only farming one; its
farms went unstaffed while new mountain towns sat idle, and once the granaries emptied the
starving farmers made even less food. Now *people follow work*: each month 10% of a town's idle
workers move with their families to settlements of the same realm that have unfilled jobs and
housing (farms staff first; idle undead stay put), and the AI waits to found villages while food
is falling and short. Population per realm now grows from about 16k to 22–24k around year 100
(about 20k at year 150, as late wars take their toll) and no realm starves away. *Research ran out by year 45:* at the reference output (8–13
work a month per field) a 43-technique catalogue is exhausted early, as GDD v1.6 (RES-02) expects.
The answer is the v1.6 one, below: fixed bands, world ages and targeted investigation, not dearer
research. The AI weighs a study's length against its priority.
Industrial realms also turn a cold workshop or a watchtower over a known seam into a colliery
once a manufactory needs coal, and count market coal as a supply.
Measured player workload on the Grand map (an attentive player): about 8 society decisions, 9
inbox events and 3 expedition choices a year in the first decade, falling to 2–4 interruptions a
year after year 50, before the world ages were added; with them, leads and new anomalies keep
the late game supplied.

## GDD v1.6 · World ages, research bands and investigation

**Five world ages** (ch. 2, reworked as *world epochs*, `src/sim/ages.js`). The world enters a
new age because of what has happened in it, not because years have passed:

| Age | Genre | Theme | The question |
| --- | --- | --- | --- |
| I · Embers | Bronze Age | Survival and foundation | What can we build? |
| II · Awakening | Low fantasy | Discovery and wonder | What can we discover? |
| III · Wonders | High fantasy | Transformation and specialization | What can we become? |
| IV · Ascendancy | Mythic fantasy | Ambition and hubris | How powerful can we become? |
| V · Reckoning | Dark fantasy | Consequences and survival | Can we survive what we have unleashed? |

Each transition has five *signs* drawn from the simulation, and four of them begin the next age:

- *Awakening*: established kingdoms (three settlements with a town), iron in many hands, verified
  supernatural phenomena (two discoveries), ancient knowledge recovered (a find from the ruins or the
  lore of archives or ruins), regional trade and institutions (a trade agreement and an institution
  of influence 20).
- *Wonders*: reproducible magic (a magical art, crystal lore or warding circles), institutions of
  state (civil service), engineering breakthroughs (mechanical principles), extraordinary vocations
  (a mage, paladin, necromancer, druid, artificer… in service), institutions as powers (influence 40).
- *Ascendancy*: the deepest knowledge (four of the hardest techniques), mature institutions
  (influence 50), legendary heroes (level 9), great works (three pillars of mastery, ten tradition
  nodes or a city), a Grand Ambition proclaimed anywhere.
- *Reckoning*: no signs to gather. It begins when a Grand Ambition is set in motion (its heart
  raised, or an empire claimed) or when a hidden danger breaks through.

A sign counts only when it is *broad*: two realms, or a quarter of the living realms, must share
it, so no single realm drags the world forward. An age also has a *window*: never before its
earliest year (60% of the reckoned year, and a minimum stay in the current age of 6% of the
campaign), and by its *deadline* (135%, never after 85% of the campaign) the world drifts on
regardless. The reckoned years scale with the campaign (400-year reference: 50, 120, 200, 275;
Standard 300: 38, 90, 150, 206; an endless game follows Standard). In a 100-year game the AI's world
typically wakes in years 13–16, reaches Wonders in 20–23 and Ascendancy in 32–42; in long
campaigns the earliest years hold it back, since a world's signs come within decades.

An age changes the world, never a realm's research: a kingdom can stay conventional in the last
age. Each new age brings a wave of anomalies to about 15% of provinces, weighted towards the kinds
of that age, and wakes a new kind of lair in about 6% of the deep wild (never beside a settlement):
monster lairs in the Awakening (they eat the herds), rogue covens in Wonders and wyrms' roosts in
the Ascendancy (they take gold). Every lair grows stronger as the world ages (its limit ×1.15 per
age). The Weeping Forest wakes in the first half of the Awakening, counted from the day it begins,
and never earlier. The *Ages* screen (G, or click the age in the top bar) shows the current age,
the five ages with their windows, and each sign of the next with the realms that share it and
whether yours does. Older saves read their age from the calendar with no retroactive wave.

**Dread** (DRD-01, `src/sim/decisions.js`, placed by `stirDread` in `src/sim/ages.js`). The first age
holds none. As each later age begins, something dreadful stirs in a few more places (5% of provinces in
the Awakening, then 7%, 9% and 11%), on its own stream so the wonders stay where they were, and only
of kinds whose age has come. Twelve kinds: in the Awakening *the well that answers*, *footprints into
the lake*, *the hungry field* and *the rows of the dead*; in Wonders *the sleeping town*, *the ageing
portrait* and *the bell below*; in the Ascendancy *the surveyors come home* (changed), *the counting
dark* and *a book of names*; in the Reckoning *the silent watch* and *a door in the hill*. Each one costs
something real, and most come back if they are left alone or handled badly: half a year or a year later a
second event follows, worse than the first. Children vanish, the sleep spreads to your towns, the
portrait shows your ruler dead, the silent soldiers march. Consequences last. A place can turn
**Deathly for 20–30 years** (a cursed place is a source of Deathly influence whoever holds it later),
restless spirits, a monster, a coven or a host of the Deathless can take the land nearby (stronger in
later ages, like the lairs), and fear lowers happiness or growth across the realm for one or two years.
The quiet default is never the safe one. A **keeper of the dead** at home (a priest, cleric, paladin,
inquisitor, archmage or soulbinder, or a master of their lines) or an **inquisitor** opens a safer way
through each of them, and rival realms take it when they can.
Each dread event shows a painted scene (`assets/events/<id>.webp`, 1024×576, about 50 KB each), made
for this game. All 23 dread events now have their own painting; a later step without one would reuse its story's first, and any event without a painting keeps the
scene drawn in code (`src/ui/scenes.js`), so art can be added one event at a time.

**A new age dawns.** Each of the five ages has its own painting (`assets/ages/age_N.webp`): settlers ploughing
in the Embers, surveyors at a glowing relic in the Awakening, a city of towers and engines in the Wonders,
rulers over colossal works in the Ascendancy, and the dead marching on the walls in the Reckoning. When an
age turns, the world pauses on a full-screen card with its painting, name, question and theme (Escape or
*Onward* goes on), and the same painting heads the age card in the Chronicle's Ages tab.

**Settlement paintings.** A settled province's Settlement tab opens with a painting of its tier
(`assets/settlements/settle_N.webp`, 1 Village to 5 Great City). Tiers listed in `SETTLE_IMAGES`
(`src/ui/decide_ui.js`) have one for every tier, Village to Great City, all from the same hilltop by the carved stone ring, so a settlement is seen growing.

**Story turning points.** Six origin finales have their own painting:
- the sealed gate in the cliff, for all three truths of the Keepers of the Gate;
- the toppled tyrant's statue, for *A new order*;
- the war camp with its plough, for *Captains or councillors*;
- the empty throne with its torn banner, for *One crown or many*, which *The truth of the fall* of the Exiled shares;
- the many peoples at the village gate, for *What we are called*, which *Strangers at the gates* shares;
- the council of four peoples among the standing stones, for *Crown or council*.

**The Reckoning: pressure and omens** (`src/sim/reckoning.js`). Three dangers sleep in every world,
each with its own pressure (0–100) fed only by causes truly connected to it:

| Danger | Omen site | Fed by | Calmed by |
| --- | --- | --- | --- |
| The Deathless Age | a barrow of black stone | the raised dead, realms that permit raising them, the arts of death, the End of Mortality (+1.5/+3 a month), a ward of the old world broken (+15) | a vigil (a temple in the realm) |
| The World Reclaimed | a heart-tree | industrial taint, forests felled, the Weeping Forest spreading, slain (+20) or burned (+8) | the forest recognized (−15); tending (grove rites, heartwood pact or a verdant realm) |
| The Second Sundering | a buried obelisk | sanctums of the old world taken (+2), relics hoarded, leyline crystal mined, the Great Restoration (+1/+3 a month) | sanctums sealed (−2); warding (warding circles or ward lore) |

Causes count in proportion to the campaign's length, and one of the three is the world's hidden
*external* danger, which draws nearer on its own, reaching 100 by 90% of the way to the Reckoning's
deadline, so the Reckoning comes even to a world that avoided every dangerous path. A danger
breaks through only in the Age of Ascendancy and after the Reckoning's earliest year; until then its
seals strain at 99. A breach is a sign of the Reckoning (with a Grand Ambition set in motion, and
the deadline). Which danger rises then: the one that broke through; else the one a Grand Ambition
fed (the End of Mortality wakes the Deathless, the Restoration the Second Sundering); else the one
under most pressure.

*Omens.* Each danger has an omen site placed in the wild when the world is made, and sister sites
wake across the world in the Age of Wonders. A realm that surveys a site sees the first omen; as the
ages turn the omens it has seen deepen (four in all: the buried obelisk; it reacts to magic; an
ancient network; the forgotten warning). From the second omen the realm can read how restless the
danger is (quiet, stirring, restless, straining, broken) and can keep watch over it (80 gold,
60 Unity, −10 pressure, once in two years); from the third it learns what feeds it; from the fourth
its name, and whether it is the danger that comes on its own. The Ages screen shows the omens the
realm has seen; known sites carry a ⌖ on the map. AI realms keep watch when a danger they
understand passes 50. In a 100-year game a quiet world's external danger breaks through around
year 75; a Grand Ambition set in motion brings the Reckoning decades earlier.

**The Reckoning: the world crises** (`src/sim/reckoning.js`). When the Age of Reckoning begins, the
danger that has risen (see above) breaks out of its omen sites, which become its *sources*. Every realm
is warned; half a year later it rages. Each source has strength 50 × the number of living realms (so a
crowded world faces a stronger danger), grows back 2 a month, and is broken at nothing. When every
source is broken the crisis wanes for a year while the land heals, then ends: every realm that stood
against it gains the *world saviour* feat and legitimacy. A crisis that nobody breaks spends itself
after 15 years (−4 a month): the world *outlasts* it, with no saviours.

| Crisis | What it does | Answers |
|---|---|---|
| The Deathless Age | hosts of the Deathless (a new foe that grows, raids and spreads like any lair) march out of the barrows; deathly influence around them | storm a barrow (500+ soldiers; 1 strength per 25), consecrate it (needs a temple) |
| The World Reclaimed | roots spread from the heart-trees (up to 6 provinces each): overgrown towns lose 30% tax and half their growth; after two years roots break a building | cut back a province (300+ soldiers), storm a heart-tree at half effect, the grove rite (grove rites, heartwood pact, ward lore or a verdant realm) |
| The Second Sundering | the Unmaking spreads from the obelisks: 0.4% of the people vanish each month, growth and happiness fail | only the seal (warding circles or ward lore); swords are useless |

A rite costs 50 gold and 250 Unity, takes six months and wears a source down by 40; ×1.5 if the
realm read the omen's fourth stage, and ×1.5 again for a seal made with 15 leyline crystal. Answers go
through the command `reckon {action: rite|assault|prune, prov, troops}`. AI realms study what the
crisis needs, perform rites when they can afford them, storm the nearest source and cut back their
own overgrown towns. The Ages screen (G) shows the sources, their strength, and every realm's share;
the map marks sources ✹ and spread ❦/⁂. A **sandbox** world (chosen at creation) has the omens but no
crisis: the seals hold.

**The Covenant and the Age of Legacy** (`src/sim/reckoning.js`). When a world crisis rises the realms
are called to a *Covenant* against it. AI realms join at once; the player chooses (Ages screen,
command `covenant {join}`). Joining makes a white peace with every member you are at war with, and
members cannot declare war on one another while the crisis lives. Each member's rites and assaults
count 10% more for every other member (at most +50%). Leaving costs 10 legitimacy. A realm whose
Grand Ambition broke the seals is *shunned*: no-one will have it until it has answered the crisis
itself. When the crisis ends every member gains the *Covenant* feat, and the world enters its epilogue,
the **Age of Legacy**: nothing more is tested. The closing screen shows how the world came through
(survived or outlasted), who stood against the danger and who stood first, and the chronicle's
verdict on every realm; the player may play on, observe or leave. The HUD reads "Epilogue · Age of
Legacy".

**Research bands** (PRG-01): every technique costs its listed band (120 / 300 / 720 work).
Rediscovered knowledge from the ruins costs half its band (three quarters, or the full band, when
the sanctum is damaged), and no discount takes a project below 40% of its band (48 / 120 / 288).

**Targeted investigation** (RES-02): a field that has exhausted ordinary study keeps working.
Every 300 work its scholars trace old records to something hidden in land the realm knows: a new
anomaly, weighted by the age, announced as a lead to survey. In a 150-year Grand campaign each
realm finds about one to one and a half leads a year from year 40 on.

## GDD v1.6 · Infrastructure links (INF-01)

**Roads belong to the links between provinces**, not to provinces (`src/sim/links.js`). Every land
border has a level 0–5: wilderness, basic, established, developed, advanced and specialized.

| Level | Form | Travel | Supply | Upkeep/yr | Needs |
|---|---|---|---|---|---|
| 0 | trails and natural crossings | 100% | ×1 | 0 | — |
| 1 | dirt roads, wooden bridges | 85% | ×1.5 | 1 | — |
| 2 | maintained roads, stone bridges | 70% | ×2 | 2 | Masonry |
| 3 | paved roads, waystations | 55% | ×3 | 3 | Road building |
| 4 | highways, canals, depots | 40% | ×4 | 4 | Military logistics |
| 5 | railway / leyroad / living road | 30% | ×6 | 6 | Manufactories, Arcane theory or Heartwood pact |

- **Start:** capitals begin with level-1 links to every neighbour. Every other link starts as wilderness.
- **Building:** each level is a construction project of Gold, timber, stone and (from level 4) iron,
  taking 60 to 365 days. River crossings (ford, then bridge) cost a quarter more; mountain passes
  cost half again and take longer.
  - A link needs one end in your hands. If the other end belongs to another realm, you need a
    treaty with them (non-aggression, alliance, access or trade).
  - Build from the **Roads** section of a province's Land tab.
- **Travel:** a step is shortened by the link it crosses, for armies, explorers, companies, settlers
  and agents alike.
- **Supply:** an army is supplied up to two steps from your land along links of level 2 or more.
  Replacements reach an army at home faster on good roads (×supply of the best link).
- **Control:** a link raises the control its frontier province aims for, by +2 per level.
- **Upkeep:** each link costs Gold every month (ledger category *infrastructure*), shared by the
  owners of its two ends. A link above level 1 that goes unpaid for ten years falls a level.
- **Promotion:** a town needs a level-1 link to a neighbour, a city a level-2 link, a metropolis
  level 3 on two links and a great city level 4 on two links.
- **War:** an army standing at either end can wreck an enemy's link, lowering it a level. Repairing
  it means building that level again.
- **AI:** builds the links a growing town needs first, then roads between its towns and the land
  around them. It runs one project at a time (two when rich), and the map shows the network.
- **Old saves** gain the capitals' links, plus the links each town's present tier needs.

## GDD v1.6 · Metal: bronze and iron

The stock once called Iron is now **Metal**: usable bronze or iron, whichever made it. It keeps its
internal key `iron`, so recipes and saves are unchanged. Mines work one seam each:

| Method | Seam | Inputs | Output | Needs |
|---|---|---|---|---|
| Bronze smelting (start) | copper | 20 timber, and tin | 40 metal | — |
| Iron smelting | iron ore | 20 timber, no tin | 50 metal | Ironworking (Engineering, 300) |
| Coke smelting | iron ore | 15 coal | 65 metal | Blast furnaces (now also needs Ironworking) |

- **Copper:** common in hills and mountains (rarer elsewhere). Every capital has a copper seam.
- **Tin** is rare, about one province in twelve. A realm gets tin in one of three ways:
  - from a surveyed deposit in its own land;
  - through a trade contract with a realm that holds one;
  - from merchants, who charge 4 gold a month for every working bronze mine.
- **Seams:** a province holds as many mines of each ore as it has seams. Moving a mine onto an iron
  seam frees its copper for a new bronze mine.
- **AI:** courts research Ironworking early and move their mines onto iron seams.
- **UI:** surveys report copper, tin and iron ore. The map marks them Cu, Sn and Fe, and the
  economy panel says where your tin comes from.
- **Old saves:** an old iron seam counts as copper too, and realms that know blast furnaces or
  steel know Ironworking.

## GDD v1.6 · Knowledge diffusion (DIF-01)

Discoverers keep a head start, but the world catches up (`src/sim/diffusion.js`). For every
technique a realm knows, the realms connected to it gather diffusion points through real channels:

| Channel | Points |
|---|---|
| shared border | 5 a year |
| trade contract | 10 a year |
| alliance (scholars exchanged) | 15 a year |
| a town taken from a holder (its archives) | 20 at once, for each technique it knew |

- **What receives points:** points flow only towards knowledge the receiver could take up, meaning
  it is not yet known and its prerequisites are.
- **Opportunity:** at 100 points a **foreign-route opportunity** joins the realm's discoveries. It
  needs no offer slot and costs 10% less for each holder the realm is in contact with (at most
  40% less). It never goes below the 40% work floor. A field still runs one project at a time.
- **Guild secrecy** (Knowledge screen) halves what leaks from your realm for 8 gold a month. It
  lapses when the treasury cannot pay. AI courts keep their secrets when they lead their
  neighbours by six or more techniques and are rich.
- **Espionage** keeps its own faster route: knowledge operations turn stolen papers straight into
  opportunities.
- The Knowledge screen shows what is reaching you from abroad, and from whom.

## GDD v1.6 · Institutions (INS-01), national chronicle (LEG-01), conventional mastery (MAT-01)

**Institutions** (`src/sim/institutions.js`, Realm screen). Five institutions can form in a realm:

| Institution | Its sites | Its members | Guards at 60 influence |
|---|---|---|---|
| Smiths' and engineers' guild | smithies, mines, workshops, manufactories, collieries | engineers, artificers | Master craftsmen, Mining consortium |
| Holy order | temples, infirmaries | priests, paladins, monks | the dead stay forbidden; Divine right, Monastic society |
| Mage academy | academies, libraries, crystal delvings | mages, warlocks, alchemists | Scholarly society |
| Merchant league | markets, granaries | bards, rogues | Merchant guilds, Maritime traders |
| Necromantic society | ossuaries | necromancers, death knights | the dead stay permitted |

- **Weight and founding:** an institution's weight is 3 per staffed site, 6 per member, 3 per
  technique of its path and 10 per privilege, less 25 while restricted. It forms when the weight
  reaches 20.
- **Influence** (0–100) moves towards the weight by at most 2 a month.
- **Loyalty** (0–100) drifts towards 50. Privileges lift it and restriction lowers it.
- **Treasury:** the institution takes dues of 0.04 gold a month per point of influence, which the
  ledger books as *institutions*. It stops asking once its coffers hold 15× its influence.
- **Output:** a loyal institution (40+ loyalty) makes its sites work +1% per 10 influence.
- **Demands:** every 3–7 years an institution of 30+ influence makes a demand, drawn from its
  interests:
  - a subsidy;
  - a charter of privileges;
  - a law (the holy order wants the dead forbidden, the necromantic society wants them permitted).

  An unanswered demand costs 10 loyalty after a year.
- **Responses:**

  | Response | Cost | Effect |
  |---|---|---|
  | Appease | meet the demand | loyalty +15 |
  | Restrict | 25 Authority | ten years held down, loyalty −20 |
  | Reform | 150 gold, 15 Authority | influence −15, a privilege revoked, loyalty +5 |
  | Confront | 40 Authority | seize its treasury, influence and loyalty −30; −10 legitimacy if it held 60+ |

- **At 60 influence** it blocks laws and civic changes against its interests.
- **At 80 with loyalty below 40** it seeks **autonomy**: no dues, its sites work 10% worse, and
  the crown loses 1 Authority a month until loyalty is won back to 55 or it is confronted.
- **AI:** courts appease what they can afford, reform or confront a defiant institution, and a
  deathly court breaks a holy order that stands in its way.

**National chronicle** (Chronicle screen). Every realm keeps a chronicle generated from what
happened:

- **What enters it:**
  - the foundation;
  - each contact;
  - each calling opened;
  - institutions founded or defiant;
  - wars concluded, with victory, defeat or stalemate;
  - succession crises (10+ legitimacy lost);
  - the end of the world crisis;
  - new ages;
  - pillars and titles of mastery.
- **Entries:** each has a year, a generated title, a one-line summary and the ids it concerns. Any
  entry can be renamed.
- **Eras:** every year is read as war, decline, learning, growth or peace. When one mood holds 18
  of 25 years, a named era begins. A turn to scholarship with no industrial or magical knowledge
  may be called the *Mortal Renaissance*.
- **Entries are tags, not rewards.** The one reading is legitimacy: wars won in the last ten years
  add 3 each to its target and wars lost take 3 (at most ±6).
- **Both sides remember:** a war enters the chronicles of both sides.

**Conventional mastery** (Realm screen). Seven pillars are built from what a realm already has. Each
stands while its conditions hold:

| Pillar | Conditions | Effect |
|---|---|---|
| Royal military academy | Drill regulations, a staffed barracks, a warrior or ranger at home | +5 recruit experience, −15% training time |
| Master smiths' guild | Refined metallurgy, a smiths' guild of 40+ influence | +15% smithy output |
| Professional standing army | Professional regiments or Standing army, 1,500 soldiers | +3% combat, +10% army upkeep |
| Siege engineering school | Siege engineering, an engineer or artificer | +15% siege, +5% defence |
| Knightly orders | Horse breeding, a staffed stud, a holy order or a warrior/paladin of level 5+ | +4% combat |
| Banking houses | Guild charters, a merchant league of 40+ influence | +5% taxes, +10% market output |
| Civil service | Civil service, a staffed courthouse | +5 frontier control, +3 legitimacy |

Four pillars make a realm of conventional identity (its works neither industrial nor magical) a
**Martial Mastery** (mostly military pillars) or a **Classical Civilization**. The title is a
chronicle entry, not a further reward. No pillar gives resistance to magic.

**Court offices** (Realm screen). Engineer and Alchemist are vocations with civilian roles. A
character at home may hold an office, and its power is the holder's proficiency in their class
(0–20):

| Office | Holder | Effect |
|---|---|---|
| Master of works | engineer or artificer | buildings, town promotions and road links finish 1.5% sooner per point (at most 25%); mines and quarries +1% per point |
| Court alchemist | alchemist | food spoils 2% less and famine kills 2% fewer per point (at most 40%); workshops +1% per point |

- A holder who leaves on an expedition does not serve while away.
- AI courts fill their offices with their best.
- New ruler classes: Engineer (+10% mines and quarries, +5% siege) and Alchemist (+10% workshops,
  +1 happiness).

## Emergent Knowledge Progression

Stellaris-style research cards, reduced to a single offer per field and extended so that what a realm *does* shapes what it can learn, whole branches of knowledge stay hidden until found, traditions must be practised, and realms grow into ascensions that combine. Modules: `knowledge.js` (offers, directed research, branches, practice) and `ascension.js`.

**Activity-weighted offers.** Each eligible technique is drawn with weight 1 + 3 × the strongest activity that draws toward it (`ACTIVITIES`): wars and lessons toward military study, coastal towns toward navigation and star-lore, mines toward metallurgy, ruins toward lost lore, temples toward faith, forests toward herbalism and the groves, encounters with the dead toward necromancy and its countermeasures, studs and cavalry toward breeding and logistics, trade toward guilds and roads, libraries toward scholarship, farms toward agriculture. Nothing is unlocked by activity; it only shifts the odds. An offer shows what drew it ("Drawn by your mines").

**Never at the mercy of luck.** Any eligible ordinary technique can be *pursued deliberately* at ×1.5 cost (×1.25 with the Patent Rolls node). An offer can be *set aside*: it is not offered again, a new one is drawn, and when a field has nothing else its scholars turn to targeted investigation. Rediscovery and foreign acquisition work as before.

**Hidden branches** (`BRANCHES`). Six branches are invisible until found; the Knowledge panel shows only rumours. Finding one puts its first technique among the offers; studying it is a choice.

| Branch | Found by | Techniques |
|---|---|---|
| Necromancy | a barrow field or deathly land | Death lore, Reanimation, Soul binding, Grave wardens (lay the dead to rest: consecrate a barrow without a temple) |
| Druidism | an ancient grove or verdant land | Grove rites, Druidic herbalism, Heartwood pact, Living timber |
| Divine magic | two temples and a priest or paladin, or Ward lore | Liturgy, Sacred orders, Consecration |
| Ancient machinery | precursor gearing found in a ruin | Clockwork, Automata |
| Elemental magic | leyline crystal recognised | Elemental binding, Stormcalling |
| Beyond the Veil | Ward lore or a ward-stone | Veil studies, Planar paths |

Foreign knowledge of a hidden branch reaches only realms that have found it. *Breadth*: each other branch a realm has studied makes a branch technique 50% dearer, so realms deepen one or two. AI courts set aside branches that clash with their identity (a martial court rejects the supernatural altogether).

**Traditions need practice** (`PRACTICE`). Unity buys the institution, but only a realm that practises it may adopt it: Martial needs an army or a war, Iron Discipline a battle and War Colleges three; Diplomacy needs two courts met and then a treaty; Expansion two settlements; Prosperity four settlements, a market hall or a trade contract; Discovery a company in a ruin or eight provinces surveyed; Harmony a temple. Three new families, still at most six held: **Scholarship** (library; Collegium, Preserved Texts, Open Inquiry = two offers a field, The Great Library), **Devotion** (two temples, then a priest or paladin; Organized Faith, Holy Orders, Pilgrimages, Sanctified Rule) and **Ingenuity** (a workshop and smithy or a mine, then ten Engineering techniques; Engineers' Guild, Patent Rolls, Standard Measures, Invention).

**Ascension** (`ASCENSIONS`, Realm screen). What a realm becomes opens only on the road it walked, costs 400 Unity and 100 Authority (the second ×1.5), and needs monthly upkeep or its gifts fall silent. A realm holds at most two, so identities combine: an undead industrial empire (Eternal Dominion + Mechanical Age), holy knightly orders (Divine Apotheosis with the Martial tradition and Sacred orders). Mortal Sovereignty stands alone: the realm that rejected the supernatural. Opposed ascensions turn their realms against each other (−20 opinion).

| Ascension | Road | Upkeep |
|---|---|---|
| Mortal Sovereignty (stands alone) | no supernatural study, three traditions completed, thirty techniques | 6 gold |
| Arcane Ascendancy | Elemental magic ×2, Arcane theory and Warding circles, an academy | 3 mana |
| Eternal Dominion | Necromancy ×3, raising the dead permitted | 2 essence |
| The Mechanical Age | Ancient machinery ×2, blast furnaces or manufactories | 3 coal |
| Divine Apotheosis | Divine magic ×3, the Devotion tradition | 4 civilian goods |
| Primal Communion | Druidism ×3, the Harmony tradition | 3 gold |
| Beyond the Veil | Beyond the Veil ×2, Astronomy | 4 mana |
| Draconic Ascension | a wyrm driven from its roost or Dragon Rider Orders; Elemental binding, Draconic communion or Dragon husbandry | 2,000 food (1,000 with Dragon husbandry) |

The AI ascends only when its road is walked and its economy can carry the upkeep. Measured over three grand campaigns of 120 years: conventional realms became Divine, martial ones Mortal, verdant ones Primal (some adding Divine or the Veil), deathly ones Eternal, industrial ones Mechanical and the Veil; at year 80 no realm knew every branch (martial and conventional ones studied two at most).

## Four research fields

Research is divided into four ways of understanding the world, each a field with its own project and offer:

| Field | Understanding | Disciplines (families, not a catalogue) |
|---|---|---|
| **Society** | civilization | government, administration, economics, military doctrine, diplomacy, education, philosophy, theology, law, espionage |
| **Natural Philosophy** | the natural world | biology, anatomy, medicine, agriculture, botany, zoology, geology, geography, ecology, astronomy and climate |
| **Engineering** | the physical world | metallurgy, craft, architecture, weaponry, mechanics, infrastructure, shipbuilding, industry, automation, aviation |
| **Supernatural** | what lies beyond | arcane, elemental, divine, necromancy, souls, nature magic, forbidden arts, planes, cosmic forces, transformation |

Agriculture, medicine, breeding, astronomy, cartography, navigation, alchemy and living timber moved to Natural Philosophy; Mysticism became the Supernatural. Older saves migrate: projects follow their technique to its new field with their progress.

**One body of scholars** (`SCHOLARS`, `knowledge.js`). A fourth field does not add research, it divides it. The capital keeps 24 scholars, each staffed library 12 (21 with crystal lenses), archives 6 more per library; the court picks **two focus fields**, which take 40% each while the other two keep 10% (no field is ever abandoned; without a focus the scholars are spread evenly). A third pick replaces the earliest, and reassigned scholars retrain 5 points a month, because engineers cannot become necromancers overnight. Groves, ossuaries and academies still feed their own field; flat effects ("+1 research in every field") add to all four. AI courts focus by identity (industrial Engineering and Natural Philosophy, deathly Supernatural and Society, verdant Supernatural and Natural Philosophy, martial Engineering and Society, conventional Society and Engineering) and move the focus off a field with nothing left to study. This is what lets each path reach its identity with one offer per field: in the paired 50-year campaigns industrial and verdant realms reached theirs in every campaign, deathly in two of three.

**Interdisciplinary study.** Every technique has one primary field but may require knowledge from others; offers say what they draw on. New hybrids: Public health (Society; poor relief + folk remedies), Selective breeding and Comparative anatomy (Natural Philosophy), Mechanized agriculture (Engineering; mills + irrigation), Enchanted machinery (Engineering; automata + crystal lore, magitech), Biomancy (Natural Philosophy; field surgery + the heartwood pact). Eighteen techniques now draw on another field.

**Interactions over modifiers.** Comparative anatomy makes troops sent against beasts lose a third fewer. Fighting a wyrm (won or lost) brings back biological evidence and opens the hidden branch **Draconic studies**; Draconic anatomy then has archers aim for the wing membranes, so the wyrm is brought down sooner. It is not a damage bonus.

**Dragon riders: one capability, three routes** (`reqAny`). Dragon Rider Orders (Society, with drill regulations) can be reached by **husbandry and harness** (Dragon husbandry in Natural Philosophy, Flight harness in Engineering: aerial survey 25% faster, the Draconic ascension's food halved), by **communion** (Supernatural, with grove rites: +1 Unity) or by **binding** (Supernatural, after soul or elemental binding: +0.5 Authority, other courts −10 opinion). The Orders let armies field Dragon riders, the only soldiers who can strike a wyrm in the air.

## Asymmetric governance (GOV-01)

A form of rule is not a set of modifiers: it decides **who must agree**, **who controls the money** and **what can go wrong**. One political engine (`politics.js`) carries it: blocs with influence, loyalty, a purse and land; a vote on consequential measures; an override with its own price; crises raised by real actors. The five forms with politics each have their own window (**Politics**, P; the title is the body's name).

Only consequential measures go to a vote: **declaring war, adopting a civic, changing a law, reforming the realm**, plus each form's extraordinary acts (emergency powers, the war host). Everyday work is never put to the body. A bloc's stance is its loyalty plus its interest in the measure (a martial house wants war, the merchant party fears it, the old families oppose raising the dead, a war over land taken from us pleases everyone).

| | Royal Court (hereditary monarchy) | Senate (civic republic, new) | Great Moot (tribal confederation) |
|---|---|---|---|
| Body | three great houses (martial, pious, mercantile) | five parties, 100 seats: Legion, Merchant, Popular, Old families, Lyceum | four clans |
| Vote | the crown's legitimacy (60% of it) votes with the houses for, against those opposed: a respected crown rules alone | 51 seats; the consul's party leans in favour | each clan by its strength (its people); a clan that walked out is absent |
| Override | **royal decree**: Authority (20 + half the deficit); the houses that opposed it lose 8 loyalty | **bought votes**: 40 gold + 10 per missing seat; the Popular party and the opposition sour | **the chief's demand**: Unity (30 + 2 per missing percent); opposed clans lose 10 loyalty |
| Money | estates granted to a house: +20 loyalty, a quarter of their taxes to its purse; contributions from the purse | no land; parties are courted with gold (win over, +20 loyalty, once a year) | every new settlement goes to a clan, which keeps 20% of its taxes (+10% per right); contributions |
| Own acts | educate the heir (war, statecraft, learning, faith: the class they will rule as), betroth the heir into a house (+25 loyalty, a claim to the throne) or abroad (+15 opinion between the courts), grant and revoke estates | elections every four years re-deal the seats to what the realm is (army, markets, people, temples, schools); the largest party gives the consul; emergency powers in war (a year in which every measure passes) | raise the war host (loyal clans send 4% of their people to arms, trained in two weeks), share the spoils of a recent war, grant rights, settle feuds (blood-price or take a side) |
| What goes wrong | an underage heir means a regency (−8 legitimacy, houses gain influence); overmighty houses (influence 30+) grow restless; at a death a house with a **claim**, loyalty under 35 and influence 25+ goes to **war for the throne** | a deadlocked Senate (three measures failed) costs legitimacy; a refused war angers the Legion; a Legion party of **30+ seats** with loyalty under 30 that is not in power **plots**, and a finished plot is a **coup** into military autocracy | clans **feud** (−1 Unity a month); a clan below 20 loyalty **walks out** (keeps all its taxes); a strong clan that stays out a year **challenges for the chief's seat** |

**Strife** (a war of succession or a clan rising) is fought inside the realm: the rebels' strength is their influence, purse and claim, the crown's is the loyal blocs, the army and legitimacy; the rebel land pays the rebels everything and the realm loses 2 Unity a month. The crown may crush it (60 Authority) or come to terms (200 gold, −10 legitimacy). Crushed, the bloc loses its land and purse to the crown; victorious, its claimant takes the throne (or its chief the seat).

**Second stage: the Trade Assembly and the Holy Synod.**

| | Trade Assembly (merchant republic) | Holy Synod (theocracy) |
|---|---|---|
| Body | four trading companies (bankers, shipowners, venturers, guildmasters) | four orders: Order of the Lantern (orthodox), Mendicant Brothers (charitable), Hammer of the Faith (zealous), Circle of Stars (mystic) |
| Vote | more than half the shares; shares are capital, charters and what the realm owes the company | each order by its influence (parishes, temples, alms) |
| Override | **a loan**: the opposed companies take the realm's bonds (60 gold + 6 per missing share), paying 1% a month until repaid | **an edict of the Hierarch**: legitimacy (4 + a quarter of the deficit); opposed orders lose 10 loyalty |
| Money | charters send a fifth of a town's taxes to its company; the realm may borrow 80% of a company's purse; unpaid interest compounds and sours the creditor | every town is some order's parish and tithes a tenth of its taxes, a fifth where the order keeps a temple |
| Own acts | charter and revoke towns, borrow, repay; at each term the company with most shares gives the doge | sit in **council** every five years (80 Unity and a vote) to proclaim a doctrine: Orthodoxy (+10 legitimacy), Charity (+3 happiness), Crusade (+5% combat, +5 recruit experience), Contemplation (+1 research per field, +1 Unity) |
| What goes wrong | debt is influence: a company with **half the shares** and loyalty under 35 buys up the Assembly, and a finished purchase makes the republic a **cartel** | orders whose doctrine is not proclaimed lose faith, and raising the dead appals them; a strong order under 25 loyalty breaks away in a **schism**, and if it wins its Hierarch and doctrine rule |

AI courts play the same game: they school the heir for their path, grant estates to restless (not overmighty) houses, marry the heir, court sour parties, ask for emergency powers in war, pay blood-prices, grant rights to wavering clans, raise the host in war, crush or negotiate risings, and carry rejected measures by decree, bought votes or demand when they can afford to. AI Assemblies repay debt when they can and borrow when the treasury is empty; AI Synods sit in council for the doctrine their strongest order wants. The other forms of rule (elective monarchy, military autocracy, warchief, cartel, hivemind) keep the older government for now.

## No loot colours

Events, research and the treasury no longer show item-game rarity labels (Common to Legendary) or their colours.

- A treasure is described by its worth, in a steward's words, and its price: a trinket, a modest find, a fine piece, a rich prize, a king's ransom.
- Relics and finds worth 150 gold or more open in a brass-framed event.
- Research offers show the technique, its cost and its badges (discovered, development path, milestone).
- The tiers remain behind the scenes, setting treasure value and how the treasury is ordered.
- The Land screen's own rarity (ordinary to exceptional land) is unchanged.

## More of the old world and the land (LOR-01)

**Ruins.** Nine peoples of the old world now build ruins, up from three. A new map world deals them out from a shuffled deck, so the ruins of a small world are all different. Classic worlds keep the original three.

Each new people has its own hint, guardian, relic, research lead and price for taking the relic:

| People | Relic | Research lead (building method) | Taking the relic |
|---|---|---|---|
| Star-watchers | Orrery of the First Sky | Star tables: libraries make 18 scholars from 6 goods, with no mana | The rings stop; astrologers foretell ill (−5 legitimacy) |
| Healers of the sleeping wards | Vessel of Quiet Blood | Quiet-blood physic: infirmaries turn 3 goods into 2 Unity | A grey fever: each member may fall injured |
| Forge-wrights | The Ember Anvil | Ember forging: smithies make 24 equipment from 12 iron and 2 timber | The lower halls fall in, laying bare a rich iron seam |
| Beast-callers | Horn of the Herds | Beast-calling: studs make 24 horses from 1,500 food | The beasts run wild: a monster lair at the ruin |
| Tide-wrights | The Tide Compass | Tide-wright pumps: mines make 62 iron from 12 timber | The channels spill over and the ruin floods |
| Dreamers | Mirror of Far Sleep | Dream lore: academies make 9 supernatural research from 6 goods | The realm dreams of the same door (−30 Unity) |

All nine count toward the Great Restoration, which still needs two.

**Relics are drawn, not fixed (RLC-01).** The table above gives each people's own relic, and what it teaches best. A ruin no longer promises either:

- **Which relic.** It is drawn when a party first reaches the sanctum. The ruin's own people's relic is the likeliest (3 in 11), but any of the nine may lie there, carried in by trade, plunder or hiding; the sanctum then says so. Once drawn, it stays. The price of taking it (haunting, flood, fever, wild beasts…) follows the relic, not the ruin.
- **What it teaches.** It is drawn for your realm when you recover or document the relic. Each relic has three lessons, its best-known twice as likely as the others (the Gear-Heart: Precursor gearing, Tide-wright pumps or Ember forging), plus a chance of an *insight*: an ordinary technique of the relic's field whose prerequisites you have. A relic never teaches what you know or were already offered, so two realms, or two finds of the same relic, can teach different things. With nothing left to teach, it yields 120 research in its field. Your lesson is kept: document a sanctum and take the relic later, and it teaches the same thing.

The relic's event and the Treasury name what it teaches. The rules are in `src/sim/sites.js` (`drawRelic`, `drawLesson`, `RELIC_LESSONS`).

**Treasures.** There are now 54 kinds of treasure, up from 18. Each has its own description, from a bone flute that still plays three notes to the seed of the world-tree.

**Land.** There are 12 new local biomes within the same seven terrains:

- heather moorland, temperate rainforest, fjord coast, muskeg, glacier, badlands, karst hills, mesa country, mangrove coast, bamboo highlands, salt marsh and geyser basin.
- Each has a soil, a description and a modest effect: one more forest or quarry, grazing, or habitation for the peoples who like it.
- Farm capacity across a world is unchanged: 307 farm slots on the vertical reference world both before and after.

There are also 8 new natural features:

- wild horses, wild orchards, bird cliffs, wildflower meadows, a deep lake, great falls, obsidian flows, and a pearl and amber shore.
- Each touches one lever, as the others do.

**On the map.** The map now paints the land's own biome where it has a look of its own:

- glacier ice with blue crevasses, white salt crust in cracked plates, and the banded strata of mesas and badlands;
- dark volcanic ash with fire in its fissures, grey cracked dead land, standing water among mangrove roots, and pale karst limestone;
- dense evergreen canopy in jungles and rainforests, flat-topped acacias on the savanna, buttes in mesa country, and red peaks over volcanoes.

**Events.** Eight new survey mysteries can only be found in their own kind of land:

- something frozen in a glacier, singing geysers, a village among the mangrove roots, bones in a mesa cliff;
- the city on the salt, the great migration, the eldest tree, and a hall in a fjord's sea-cave.

They are placed from a stream of their own after the land is known, so every other mystery stays where it was, and no province holds more than three.

**One test adjusted.** A 120-year all-AI check on the vertical world required every realm to keep over 5,000 people. With the new land, that chaotic run now ends with one realm, beaten in war, at about 4,900 people. That realm still had food in store; it lost provinces in wars and people to emigration. The check now asks for over 4,000 people and food in store for every realm.

## Professions that grow with the civilisation (CLS-01)

Not every class is available from the start. Professions now evolve with the realm that trains them, in four tiers (`src/sim/professions.js`, `src/sim/training.js`).

| Tier | Professions |
|---|---|
| **I Foundational** (8) | Warrior, Scout, Thief, Scholar, Monk, Herbalist, Craftsman, Storyteller |
| **II Advanced** (23) | Knight, Berserker, Paladin · Ranger, Beastmaster, Pathfinder · Rogue, Spy, Assassin · Mage, Loremaster, Artificer · Priest, Cleric, Inquisitor · Druid, Alchemist, Shaman · Engineer, Mechanist · Bard, Envoy, Diplomat |
| **III Master** (16) | Champion, Blademaster · Warden, Master Hunter · Shadowmaster, Spymaster · Archmage, Grand Sage · High Priest, Hierophant · Archdruid, Spirit Walker · Grand Engineer, Master Artificer · Master Bard, Grand Envoy |
| **IV Exceptional** (13) | Warlock, Necromancer, Death Knight, Lich, Dragon Knight, Spellblade, Chronomancer, Planeswalker, Soulbinder, Geomancer, Runemaster, Technomancer, Voidwalker |

**Where people start.**
- Each people starts with two of Warrior, Scout and Thief, plus the Storyteller.
- The other foundational callings open with early knowledge: Public archives (Scholar), Folk remedies (Herbalist), Masonry (Craftsman) and Poor relief (Monk).
- The starting adventurers and the hall offer foundational callings only.

**Trees, not ladders.**
- Each profession lists the professions it can be trained from, so the trees branch and rejoin.
  - Paladin comes from Warrior or Monk. Artificer comes from Scholar or Craftsman. Spy comes from Thief or Storyteller.
- Nobody has to advance. A Scholar can stay a Scholar for life.

**Changing profession needs three things at once.** The adventurer's sheet lists every requirement as ✓ or ✗:
1. **The realm's knowledge.** Advanced and master professions need any one of their listed techniques; exceptional ones need every discovery they are tied to.
   - Example: the Chronomancer needs both the precursor star tables and Reality weaving, so few realms ever meet one.
   - Researching a profession changes no one. It only makes training possible.
2. **The person's qualifications.**
   - A minimum level: 5 for advanced, 9 for master, 5–12 for exceptional.
   - Attribute minimums.
   - A rank in the profession they come from (4 for advanced, 6 for master).
   - Exceptional professions may also ask for rank in a second line. The Spellblade needs both Warrior and Scholar lines.
3. **A training opportunity, plus gold and months.** The opportunity is one of:
   - a building of the right kind in a settled province: a library or academy for mages, a temple for priests, a grove for druids, barracks for knights, an ossuary for necromancers, and so on;
   - or a living teacher of the profession at rank 8, active or retired.
   - Advanced training costs about 120 gold and 12 months; master training about 300 gold and 18 months; exceptional training more.
   - Trainees are away from the road while they learn.

**Eldrin Ashveil (the prototype).**
- A level-6 Scholar with INT 15 and WIS 12.
- Becomes a Mage once the realm knows Arcane theory, has a library or academy (or a mage to teach), and pays 120 gold for 12 months of study.
- The Mage then gains Arcane: detecting magic, identifying artefacts and minor wards.

**Level and rank are separate.**
- Level is experience.
- Rank (0–20) is skill in one profession. It rises by one with each level gained in that profession, and with hard successes in the field.
- Training keeps level, experience, talents, personality, marks, history and every old rank. The new profession starts at rank 3.
- Every rank of a line counts for that line's checks. A Scout's rank counts where a Ranger is asked, and a Scholar's where a Mage is. So a level-15 Scholar out-reads a level-3 Mage.
- What an advanced profession adds is **capabilities** (CAP-01), not bigger numbers.
  - Each profession lists the capabilities it grants, and the capability layer reads those lists.
  - The Mage has Arcane; the Scholar never does.

**Knowledge diffusion.**
- Before a realm can train a profession, trained foreigners may still come to its hall from realms it holds a treaty with, marked "trained in …".
- A realm's own graduates join the hall once it can teach a profession.
- The hall offers advanced professionals only. Masters are made, never hired. An exceptional calling appears in the hall only where the realm opened it outright (a pact or an origin).

**Life stories and the Chronicle.**
- The first person a realm trains in a profession founds its tradition there, and the Chronicle records "The First Mage of …".
- A teacher whose third pupil completes training is remembered as the founder of a tradition ("The School of …").
- Each sheet shows the path walked (Scholar → Mage → Archmage).
- A retired veteran can teach the next generation.

**Visual progression.** Every adventurer has a drawn portrait:
- The people sets the face.
- The profession's line sets the clothing colour.
- An advanced profession adds headgear: a helm, hood, mitre, wreath, goggles and so on.
- The tier sets the frame: plain, blue trim, a gold double ring and mantle, or a violet aura for the exceptional.

**Keepers of the dead (the Age of Reckoning's specialists).**
- Priests, clerics, paladins, inquisitors, archmages and soulbinders, and the masters of their lines (the High Priest, the Hierophant), keep the dead in their graves.
- While one is at home, in service, in training or retired, every town of their realm is warded against a rival's Long Night, as Warding circles ward it. Warded towns are bound at a fifth of the rate, and their bound are laid to rest.
- A realm whose law permits raising the dead has no keepers.
- When a rival's Long Night is known, AI courts train keepers first.
- Keepers are a counter for a realm that has neither Warding circles nor a warded temple: they shield that realm's own people. They do not stop the rite itself. A ward slows binding; it does not prevent it.
- Before this, a Long Night also never ended. In 120-year AI test worlds, a deathly realm cycled its rite for forty years and bound most of the world, which fell from about 220,000 to 40,000 people. The old classes did this too, in one of four test seeds. What ended that was the rule that the rite now spends itself (see the End of Mortality), not the keepers: in the test world, the realms worst hit already knew Warding circles.

**Fixed alongside.** A region that seceded as a free city took the crown's reanimated labourers off the books without counting them as ceded. The ledger invariant caught this in one vertical-slice world. They are now counted out and released.

**Where to find it.** The Companies screen shows the realm's professions as trees, coloured by known and taught, known but nowhere to learn, or unknown. Each adventurer's sheet has an Advancement section for every path that leads on.

**How it fits the existing systems.** The older classes keep their ids and meanings.
- Older checks read lines: a Knight counts as a warrior for a court post, and a Monk does not count as a priest.
- Ruler classes and AI talent builds use the nearest older class. The storyteller's calling, open to every people, does not by itself put bards on thrones: heirs follow the callings a realm has opened beyond it. Without that rule, AI worlds fought markedly fewer wars.
- AI realms train their own people as their knowledge grows. In a 60-year test about six people per world change profession and found traditions, while most stay in their foundational callings.

## QA fixes (after LOR-01)

A browser QA scan of a full game (start, build, a year of play, mustering, marching, save and load, phone and small-laptop layouts) found these:

- **New games were slow (about 21 s, now about 5 s).** The background workers still built second-generator worlds, which the game then threw away and rebuilt on the main thread. They now build with the current generator.
- **Envoy letters could crash the event panel.** A loan request, accord or union proposal reached a letter that only knew treaties and peace. Those letters now name the request and send you to the Diplomacy screen, where the full terms are answered.
- **On a phone the outliner covered the map.** A fold set on a wide screen carried over to a narrow one. Phone and desktop widths now keep their own fold, and the outliner starts folded on a phone.
- **On a phone the selection card overlapped the dock.** The card now sits above the dock.

## A sharper map (MAP-HD)

The map stays crisp when you zoom in.

- **Woods and peaks at screen resolution.** Zoomed in, the trees, mountains, hills, reeds and dunes in view are redrawn as vector ink at your screen's full pixel density.
  - The redraw starts once the view rests (~0.1 s) and is spread over frames, so it never stalls the game.
  - Until it is ready, and beyond its panning margin, the world-wide ink layer is shown.
- **A finer ground painting.** Small and standard worlds are painted at three pixels per map cell instead of two. The largest world stays at two for memory.
  - Every texture scale was converted, so the look is the same, only sharper.
  - Repaints are incremental: only provinces whose look changed, and their neighbours, are painted again. This is checked to give exactly the same pixels as a full repaint.
  - A change on the map costs about 50 ms; a map-mode switch about 250 ms.
- **No stair-steps.**
  - Borders and coasts are cut through the middle of each cell step before they are rounded, so diagonals are straight.
  - The boundaries between sea zones are smooth dotted lines.
  - Coastal ripples and the shallows are drawn from a blended, smoothed sea distance.
  - The shoreline ink is anti-aliased.
- **Fields look like fields.** Farm plots have hedgerows and baulks between them, so close up they read as fields, not pixels.

## Natural coasts and climates (WGN-03, world generator 3)

New worlds are made by a third generator. Worlds saved by an older generator keep their maps: a save records its `worldGen`, and the old shapes are rebuilt from it unchanged.

- **No land bridges between continents.** The Great Continents plan no longer stamps an isthmus. The sea between two continents is carved on purpose and kept clear: no heartland, peninsula or range may fill it. On Twin Worlds the ocean between the two halves winds as well.
- **Coasts without ruled lines.** The seas between continents, the map's edge and the twin ocean are measured through wandering coordinates. They fall off softly, so each shore follows the land's own grain. A finer noise breaks coasts into capes, bays and offshore isles.
- **Biomes that grade into each other.**
  - A broader dry belt in the south gives more desert. Cool, dry land becomes steppe (plains), not sand.
  - Tundra has a wandering edge, not a straight latitude line.
  - The wet fringe along the coasts is patchy, so not every shore is ringed with forest.
  - Fens lie only by great rivers, lakes and low coasts.
  - The heartlands' farmland has a ragged edge, not a ruled circle.

## Guided Procedural Geography (WGN-02) and the World Forge

Not a planet simulation: a generator with *the appearance of natural geography and the strategic qualities of a deliberately designed map*. Recognisable structures come first, procedural variation after. The generator is split into seven modules under `src/sim/geo/`, run in order by `geography.js`:

| Module | What it does |
| --- | --- |
| `land.js`: GeographyGenerator | the shape of the world, then **geographical archetypes** inspired by real places, stamped in, rotated and scaled: *mountain barrier* (a wall with one or two passes), *peninsula* (on a narrow neck), *river civilization* (a great river through a dry band), *inland sea* (entered by a strait, or a lake with no way out), *island chain*, *continental crossroads* (an isthmus), *defensible basin* (a lowland ringed by heights). Mountain ranges are **ridge paths** that wander across the land, with gaps where the ridge drops, so ranges are continuous and their passes are real |
| `hydro.js`: HydrologyGenerator | priority flood; deep closed hollows keep their **lakes** (rivers run in and out); **Strahler order** for tributaries; the greatest rivers are traced up their main stem and **named** |
| `climate.js`: ClimateGenerator | latitude and height, westerly rain and rain shadows, the archetypes' dry bands; biomes, with farmland beside a great river in dry country (the floodplain) |
| `provinces.js`: ProvinceGenerator | dense where the land feeds many, sparse over desert, ice and mountains; costly to grow up a ridge, so borders follow crests and rivers. **Every province has a reason to exist**: delta, floodplain, oasis, natural harbour (rays cast over the water measure shelter), river valley, pass, highland, basin, isthmus, island, lakeshore, or plain coast and country |
| `connections.js`: ConnectionGenerator | **movement is not the same as a shared border**. `p.borders` are the provinces that touch; `p.neighbors` the ones you can move to. A border whose lowest point is still above the mountain line is a crest; the highest crests are closed as long as every landmass stays whole on foot and no province is shut in, and the crests that must stay open are the passes. Then the **strategic analysis**: travel times over the movement graph, Brandes betweenness weighted by the people at both ends of each journey, and for the busiest crossings the detour when each is closed (and, for the top five, the extra travel over all journeys in the world). The result is `p.strategic`, `p.value` (economic, defensive, commercial, logistical) and `state.strategy.crossings`, the **key crossings**, named (*Pelmer Pass*, *Straits of Arwen*, *Othholt Gap*) |
| `population.js`: WorldPopulationGenerator | landmasses, regions, seas; starting realms in **natural heartlands** (a fertile capital among fertile neighbours); deposits clustered along each range |
| `validate.js`: WorldValidator | hard rules (every province reachable, movement both ways, none shut in, mountains leave room to live, every realm has a home) and nine quality scores: mountain coherence, river coherence, coastal diversity, strategic depth, regional identity, starting viability, economic diversity, province quality, exploration value |

The game makes **two valid candidates** and keeps the better-scoring one. That is deliberately few: the generator should pick a good world, not polish one look to death. Landmarks are listed at three scales: continental (ranges and their key passes), regional (named rivers, lakes, peninsulas, isles, basins, valleys, isthmuses) and provincial (key crossings, harbours, oases, deltas). The province panel's **Land** section now says why the province is there, which crests it cannot cross, any key crossing it holds and what it is worth.

**The World Forge** (`forge.html`, linked from the title screen) is the map-generation laboratory. It offers:

- seed, size (Grand 150 by default), shape and parameters (land share, mountains, number of archetypes, crest closure);
- layers: terrain, relief, regions, rivers, province borders, connections (passes, river crossings, straits, sea lanes, closed crests, key crossings), strategic value, resources, starting realms and landmark names;
- the candidates the generator chose between, and why rejected attempts failed;
- the validator's scores and rules, key crossings with traffic, detour and cost of closure, and the landmark list;
- a province inspector (click: moves vs. borders, values, feature, river);
- a batch view of twelve seeds with their scores and weakest measure.

Saves: a new world has `state.worldGen = 2` and carries `strategy` and `landmarks`; a stage-one world (no `worldGen`) is rebuilt by `geography_v1.js`, a frozen copy of the stage-one generator, so old saves load unchanged.

**Heartlands.** Besides the seven archetypes, every world is given one lowland heartland per realm: a wide, far-apart stretch of open farmland, about four provinces across, kept clear of hills, forest, marsh and desert. Realms are founded there, so a world no longer fails for want of somewhere to start. They are listed as landmarks (*The Osdal Heartland*).

**Speed.** World building is a pure function of seed, size, shape and attempt, so it can run anywhere and still give the same world:

- *early rejection*: an attempt that cannot hold its realms (too few fertile provinces, too few heartlands) is dropped right after the provinces are drawn, before rivers are named, connections weighed or anything scored;
- *background workers*: a new world's attempts are built in two Web Workers in parallel (`src/sim/geoworker.js`, `src/sim/geojob.js`, `src/ui/prebuild.js`) while the page shows what is being shaped. They are handed to the game through `src/sim/geocache.js`, and the game's own world creation then finds them ready, so the world is exactly the one it would have built alone (a test checks this). Without workers the game simply builds the world itself;
- *map store*: the map of the last three worlds played is kept in the browser (IndexedDB `aos-maps`), so loading a save of one of them does not rebuild the map; any other save has its map rebuilt in a worker;
- *coarse noise*: smooth noise fields are sampled on a coarse grid and interpolated (`gridField`), which is about a seventh of the cost and looks the same.

Measured: an attempt takes about 1 s at Standard size and 2.5 s at Grand on one core. A new Standard world is ready in 3 to 5 s with the page responsive throughout, apart from a pause of about 1.5 s while the realms are founded; after the workers have done their part, the game needs a few tens of milliseconds for the world itself. Reloading a stored world takes about 1.4 s in all, mostly drawing the map. On a Small Archipelago (fewer than ten provinces per realm) each heartland is a larger home island, kept apart from the others by a winding channel, so 18 attempts in 20 succeed (half did before); on a Shattered World the rifts run through the heartlands too, so the shards stay apart.

The design's later phases (civilizations, ages that change what land is worth, gameplay built on the strategic layer) wait until the maps themselves are good to look at; the Forge is there to judge that.

## Living nodes, first slice (NOD-01): food is held and delivered regionally

The first step of the *Living Node Architecture* contract: **ownership is not delivery**. A realm's food is no longer one national heap. It lies in the granaries of its provinces (`civ.granary`), and the food shown at the top of the screen is only their sum (`src/sim/supply.js`).

- **The harvest stays where it grew.** Farms fill the granary of their own province. The army, the court and people on the road are fed at the capital.
- **Carriage.** Each month, after the harvest, surplus is carried over the movement network in three rounds: this month's eating; a reserve of three months in every town; then food a granary cannot hold, to granaries that can. Each town then eats from its own granary.
- **Limited, and can be cut.** A connection carries 8,000 food a month in the wilderness, multiplied by its road (×1.5 to ×6 by link level). A river crossing carries ×0.75, a strait ×0.5, a sea lane ×0.6 and a mountain pass ×0.4. Food moves through the realm's own land, unclaimed wilderness and the land of allies or realms granting access, never through land an enemy occupies, besieges or stands on. A blockaded coast loses its sea lanes, and a threat on the road halves what gets through and slows it. Distance costs a little on the way (*carriage losses*, about 1% per day's effort).
- **Hunger is local.** A besieged or cut-off town lives on its own store, then goes hungry alone; the rest of the realm eats. Growth, starvation and happiness are reckoned town by town.
- **Storage is local.** A town's granary holds 8 months of its own eating (12 with the *granaries* tradition). Each granary building adds a month of the realm's eating where it stands. Food above a granary's room rots fast, as it did nationally before.
- **Conservation.** Nothing is created or lost without a cause in the ledger. Moving food between granaries changes no total. A blocked road leaves the stock where it is. A province that changes hands takes its stores with it (*stores lost with land* / *stores captured*). Raids take food from the raided town.
- **Explained.** Every town that is going hungry, or will be within two months, is reported with its causes: besieged, occupied, an enemy army in the province, cut off (naming the provinces in the way), a road or pass that carries too little (naming it and its capacity), or the realm itself short. It also lists what could help, as estimates, not promises. The estimates are only actions the town could actually take: retake or clear the blocking land, break a blockade, raise a named link (with what it would then carry), clear a threat, build a farm the town could staff, a granary against the next siege, buy food. The province's *Settlement* tab has a **Food** section (eats, harvest, brought in, sent out, in store, months it lasts). Each hungry town gets an alert, and the food ledger shows how much was carried and lost on the way.
- **The AI reads the same account.** It raises a road named as too narrow before other roads, and favours a farm (or a granary) in a town short for a local reason.
- **Saves.** Older saves load with all their food in the capital's granary, and it spreads out with the first month's carriage.

Measured: about 12% more simulation time on a Grand map; over 30 years on a Standard map, populations and town counts are close to those under the national stockpile. Next: water by river basin (below).

## Living nodes, second slice (NOD-01): water by river basin

Water is the second resource the contract puts on the land rather than in a national total (`src/sim/water.js`). It is reckoned once a month for the whole world, before any realm settles its accounts.

- **Basins from the map.** Each province drains to its lowest lower neighbour on the same landmass; one that has none is an outlet. A basin is everything that drains to one outlet, named after its main river (*the Ister basin*). Maps without heights (classic) make each province its own basin, and a river there brings 8,000 a month from beyond.
- **Supply.** Rain on a province runs off in proportion to rain and area, and with the season (thaw and spring rain high, late summer low). Land the map calls farmland or forest holds water whatever the rain gauge says (a floor by terrain: heartland lowlands are farmland by design). A river town may draw 80% of the river plus its own runoff; a town without a river catches 60% of its streams and has springs (+3,000). Every town has groundwater (+4,000); lakes (+10,000) and oases (+4,000) add.
- **Headwaters first.** Provinces are worked from the highest down. What a town draws and does not consume flows on, with what it did not draw: households consume 30% of what they draw, fields 80%, workshops 20%. So a crowded or thirsty town upstream leaves less for the land below, across borders too.
- **Households first.** Demand is 0.8 per resident; irrigation 3,000 per staffed farm district in fully dry land (none in wet land); 1,500 per workshop or smithy, 3,000 per factory, 800 per mine or colliery. Households are served in full before fields and workshops share what is left in proportion to need (in a drought, 700 against 400 + 350 + 150 leaves 200 unmet, none of it at home).
- **Effects.** A dry field without water yields in proportion to how dry the land is (a field in land that is half dry yields 50% unwatered); a workshop without water works at half pace. A town whose households go short loses happiness (up to −25) and people (up to 2% a month).
- **Droughts are conditions of a basin**, not single-month dice: about once in 28 years for each basin, lasting 6–18 months, with water at 50–70% everywhere in it. Their own random stream: no other dice change. The realms with towns in the basin are told when it begins and when it breaks.
- **Wells and aqueducts.** A *well* (20 gold, 10 stone, two at most) adds 3,000 a month whatever the river does. An *aqueduct* (Masonry; 80 gold, 80 stone) brings water from the strongest neighbouring river: up to 8,000 a month, never more than 30% of its flow, and the river below has that much less. Both are works, not districts: they take no building slot, and wells serve unstaffed.
- **Explained.** The province's *Settlement* tab has a **Water** section: available (river or streams, what came down from upstream, groundwater, wells, aqueduct), households, irrigation and workshops served, and what flows on. A town short of water says why (drought, towns upstream, no river, dry fields) and what could help. A thirsty town gets an alert; so do fields drying out.
- **The AI** digs a well in a thirsty town even when its slots are full or it has no idle hands, and builds an aqueduct where the gap is larger than a well can fill.
- **Food carriage, two fixes found on the way.** A neighbouring granary holding crumbs (under one food) was taken as the nearest source; the load rounded to nothing and stopped every delivery to that town. Sources now need at least one. When no road into a short town is full, the explanation names the nearest full road further along the way, or says the realm's food lies farther than carts go in a month (naming the slowest stretch to raise).
- **Saves.** Water and droughts are saved and replay exactly; an older save starts with full water and is reckoned at the end of its first month.

Measured: on Standard maps over 30 years, under 1% of town-months are short in normal years; shortages come with droughts and in dry land without a river, and the AI answers them with wells. Next: migration, then household and institutional money (both below).

## Living nodes, third slice (NOD-01): migration and displacement

People no longer jump between towns: they travel (`src/sim/migration.js`). This replaces the old monthly *people follow work* transfer.

- **Journeys are records.** Each move has a count, origin, destination, kind (settlers or refugees), people and arrival day. The source loses them once when they set out; the destination gains them once when they arrive. Journeys use the food network's roads, passes, straits and sea lanes, about six days per unit of carting effort, never through land an enemy holds. People on the road are counted in the realm's population and fed from the capital. **A town's people plus everyone on the road always add up:** no move creates or loses anyone.
- **Voluntary migration** compares each town with the realm's others on what people know of them:
  - work (vacancies against idle hands);
  - housing room;
  - food and water received;
  - safety (siege, occupation, an enemy army, a threat nearby);
  - contentment.

  The journey counts against moving, and a destination must be clearly better. Only a bounded share moves in a month: 10% of a town's idle workers with their families, plus 1% per point of hardship, never more than 5% of the town. A town takes no more than its housing room and its job vacancies (or 5% of itself) in a month, counting people already on the way, so towns do not equalise at once.
- **Forced displacement.** A besieged or occupied town, one with an enemy army in it, or one whose households get under 60% of their water or food sends up to 4% of its people a month to the nearest safe town of the realm, crowded or not. The court is told when a town begins to empty. Refugees remain people: they arrive, crowd their hosts and work like anyone else.
- **Identity travels.** A journey carries the share of its people counted in the Long Night's baseline (the End of Mortality), so moving neither erases nor creates anyone the rite counts. Before this, leavers lost their tag, and the test campaign's rite stalled above its threshold.
- **Rerouting.** If a destination is occupied, besieged or lost while people are on the way, they turn to the nearest safe town. If the realm has none, they settle in the town they reached, whoever holds it now.
- **Policy** (Economy screen, *Movement of people*):
  - **Free movement** (the default).
  - **Directed settlement:** the court pays carts and land grants, 1 gold per 100 movers. Twice as many idle hands move (up to 10% of a town in a month), and smaller gains are worth the journey.
  - **Bound to the land:** nobody leaves but refugees, and towns people would leave lose 3 happiness.

  The AI directs settlement when it has more than 2,500 idle hands and gold to spare.
- **Explained.** The *Settlement* tab has a **People on the move** section: arrived, sheltered, left, fled, on the way here and on the way out (with origins, destinations and days), what drives people away and what draws them. It also shows who left for abroad, foreign settlers on the way, and newcomers still settling in. The Economy screen shows emigrants, refugees abroad and settlers from abroad by realm. Towns being fled get an alert.
- **Between realms.** People also leave for a foreign town, if:
  - their realm knows the town;
  - the two realms are not at war;
  - the town's realm admits them;
  - the town lies within a journey over land their realm may cross.

  The foreign town must be clearly better: a gain over 0.35 after the journey, and 0.15 more to settle among another people. No town sends more than 2% of its people abroad in a month. On arrival, the people change realm: the old realm counts them as gone, the new one as come. Nobody is created or lost on the way.
- **Refugees abroad.** When a realm has no safe town left, its refugees cross the border to the nearest foreign town that lets them in.
  - A realm remembers who sheltered its refugees (+10 opinion for three years).
  - It also remembers who turned them away at a closed border (−15). Turned-away refugees stay displaced.
  - If a border shuts while people are on the way, they turn back to the nearest safe town of their own.
- **Admission policy** (Economy screen, *Newcomers from other realms*):
  - **Admit within capacity** (the default): towns take newcomers as far as they have room and work.
  - **Welcome newcomers:** towns take twice as many in a month, and shelter refugees even where it is crowded.
  - **Admit no one.**

  The AI admits no one while it cannot feed its own people. It welcomes newcomers when its towns lack workers and it has few idle hands.
- **Newcomers.** Settlers of another people are counted as newcomers in their new town. They become the town's own at 5% a month. While they are more than a tenth of the town, it is unsettled (−2 happiness).
- **What they bring.** Settlers from another realm bring what they know. If the receiving realm has a library or an academy, they add 2 diffusion points per 1,000 people toward each technique their old realm holds and the new one could absorb (halved if the old realm keeps its secrets).

Measured: on Standard maps over 20 years, about 500–750 people a year move between towns in peace. Populations and town counts stay close to before. Between realms, 20–60 people a year emigrate in peace on Standard maps; refugees cross borders only when a realm has no safe town left.

## Living nodes, fourth slice (NOD-01): households and institutions hold their own money

*The national treasury is not the wealth of the civilization* (`src/sim/money.js`). Each town's households keep a purse (`p.purse`), and institutions keep their treasuries.

| Flow | Payer → recipient | Rule |
| --- | --- | --- |
| Wages | the month's work → households | per employed worker, 1.25× the tax due on a person (scaled by productivity and by tax bonuses); the idle earn 85% of a wage from their own plots and crafts; a hungry town earns up to half less. This is the one recorded source of household money. |
| Taxes | households → treasury | the same tax as before, paid out of the purse: a town that cannot pay in full pays what it has and is **poor** (−5 happiness). The treasury's tax line is exactly what households paid. |
| Dues | households → institutions | institution dues come from the members' purses (shared by their savings); the crown pays only what they cannot. |
| Purchases | households → treasury | townsfolk buy the materials for what they build from the realm's stores at merchant reference prices. |
| Construction | households → (sink) | the gold part of a building's cost. |
| Upkeep | households → (sink) | what townsfolk own, they keep up; the crown pays only what they cannot. |
| Comfort | households → (sink) | savings beyond 24 months of taxes are spent, 5% of the excess a month: +2 happiness. |
| Levy | households → treasury | the crown may take a quarter of every free town's savings once a year: −8 happiness for 12 months, −3 legitimacy. |

- **Private building.** Households keep six months of taxes in reserve. Beyond that they fund what their town lacks most:
  - a well when water is short;
  - a farm when food is;
  - a workshop when civilian goods are;
  - a temple when the town is unhappy;
  - otherwise a workshop, a forest camp or a market.

  They only build when there are idle hands to staff it. They also pay for the town to grow to its next tier when it is out of building slots and qualifies. The crown cannot cancel what they build. *Building is the crown's alone* (Economy screen) forbids it.
- **Property stays with its owner.** A purse belongs to the town: it stays with the province when the province changes hands. An occupied town neither earns nor pays.
- **A leak closed.** When an estate's or clan's purse was full (2,000), the share of tax it kept still left the treasury and vanished. Now a full purse takes no more, and the rest stays with the crown.
- **Explained.** The *Settlement* tab has a **Households** section: savings, earned, taxes paid of due, dues, upkeep, comfort, and what they own. The Economy screen sums the realm's households and offers the private-building policy and the levy.
- **The AI** levies savings when its treasury is empty in wartime, and leaves private building allowed.

Measured: over 30 years on a Standard map, treasuries are as before. Each realm's towns hold about 1,500–2,000 gold in savings, and taxes go unpaid only in hungry or workless towns. Private building is rare, because AI towns usually fill their slots. Employers and prices, and credit, came in later slices.

## Living nodes, fifth slice (NOD-01): employers, wages and prices that move

Every worker has an employer, or is idle, and every realm has its own prices (`src/sim/prices.js`, `src/sim/money.js`).

- **Employers.** A building's workers work for:
  - the **townsfolk**, if they own it;
  - an **institution** whose trade it is (the smiths' guild for smithies, mines and workshops; the holy order for temples; the merchant league for markets and granaries; and so on), if that institution exists and still answers to the crown;
  - otherwise the **crown**.

  The *Settlement* tab lists the town's workers by employer, and the idle.
- **Guild wages.** An institution pays the people who work its trades a premium, up to a quarter more than their wage. It pays from its own treasury, at most a tenth of it a month. Dues flow into the treasury from the households, and wages flow back out to them.
- **The crown buys what townsfolk own.** What a townsfolk-owned building makes goes to the realm's stores. The crown pays the owners half the local price for it. If the treasury cannot pay, the owners go short, and the Economy screen shows what was left unpaid.
- **Comfort buys goods.** Of what comfortable households spend on comfort, 60% buys civilian goods from the realm's stores at the local price (at most 5% of the stock a month). The gold goes to the treasury.
- **Prices that move.** Each realm has its own price for every good, as a multiple of the merchants' reference price.
  - The price follows how many months the stores would last at last month's use. Six months is a normal price, and the price varies as the square root of that ratio: scarce goods cost more, gluts less.
  - A need the realm could not meet (hunger, missing goods or equipment) raises the price to at least one over the share met.
  - Spoilage, storage losses and exports do not count as use. A good nobody uses settles at the reference price.
  - Prices move at most 15% of the reference in a month, and stay within ×0.5 and ×2.

  Prices are what merchants charge and pay, what townsfolk pay for materials and goods, and what the crown pays for their output. Trade contracts keep the reference price they were signed at. The Merchants list in the Economy screen marks each price that has moved, with the reason in its tooltip.

Measured: over 30 years on Standard maps, treasuries stay within the usual spread. Food is usually plentiful (about ×0.6–×0.8), and timber and metal are often in glut. Civilian goods and equipment go dear where they are short.

## Living nodes, sixth slice (NOD-01): credit

The crown may borrow, but only from those who have money (`src/sim/credit.js`): the households of its towns (their savings beyond their reserve) and its institutions (their treasuries). A loan moves real gold from the lenders to the treasury. Interest and principal move it back to the same lenders, in proportion to what each lent. Nothing is created: the realm's money only changes hands.

- **How much:** lenders put up at most half of what they could spare. A realm may owe at most 24 months of its tax income. The smallest loan is 50 gold.
- **What it costs:** 0.6% a month at the best standing (about 7% a year). A poor standing adds up to 1.2% more, and banking houses (a pillar of conventional mastery) take 0.2% off. A loan keeps the rate it was taken at.
- **Paying:** interest is paid first each month, out of the month's taxes, before any other expense. The principal falls due after 36 months, and can be repaid early, in part or in full. A loan that cannot be repaid when due runs on another 12 months at the current rate, for −5 standing.
- **Standing** (0–100, starting at 70) rises by 0.5 in each month all interest is paid, up to 90. Each missed month costs 5. Below 25, nobody lends.
- **Default:** three months without interest on a loan is a default. The lenders lose everything they lent:
  - standing −40 and legitimacy −10;
  - −10 happiness for two years in each town whose savings were lost;
  - −20 loyalty for each institution that lent.
- **The AI** borrows when its treasury runs low (at war or empty), but only as much as its monthly surplus can carry in interest. It repays its dearest loan when it has gold to spare, and it borrows before it levies.
- **Economy screen, *Credit*:** standing, the rate offered, what is owed and the limit, what could be borrowed now, Borrow buttons, and each loan with its rate, due date, missed months and a Repay button.

Measured: over 30 years on Standard maps, AI realms borrow seldom and repay, with no defaults. Treasuries and savings are as before.

### Between realms

Realms lend to one another.

- **Who lends:** a court at peace with the borrower that thinks well of it (opinion 0 or more), and whose standing with lenders is at least 40. It lends from its treasury (half of what it holds beyond 600 gold), then from its townsfolk's savings (their bankers lend abroad, on the same terms as at home).
- **What it costs:** 0.2% a month more than a loan at home. Foreign loans count toward the same limit of 24 months of taxes.
- **Paying:** interest and principal cross the border as real gold, back to the lender's treasury and the townsfolk who lent, in proportion.
- **War** between borrower and lender freezes the debt: no interest is paid, nothing counts as missed, and the due date moves on.
- **A fallen lender** takes its claims with it: the debt dies.
- **A default abroad** costs everything a default at home does. The lender also remembers it for five years (−30 opinion, −30 trust) and will not lend again in that time. Its lending towns get −10 happiness.
- **Opinion:** a borrower thinks better of its creditor (*Lent us gold*, +5). A creditor thinks better of a debtor that pays (*Pays what it owes us*, +5).
- **The player:** the Economy screen's *Credit* section lists every known court, with what it could lend and a Borrow button (disabled with the reason if it would refuse), and what others owe you. An AI court that cannot borrow enough at home may ask you for a loan, at most twice a year. The request appears in the Diplomacy screen and the alerts, with its rate and the borrower's standing.

Measured: AI courts seldom lend or borrow abroad. They rarely hold more than 600 gold, and their taxes usually fall short of their fixed expenses, so they borrow little. Foreign credit mostly serves a player who keeps a full treasury or needs gold quickly.

## The living world order, first slice (ORD-01): interests and beliefs

Other courts react to what your realm is becoming, but only to what they know of it, and through what they want (`src/sim/order.js`).

**Beliefs.** Each court keeps beliefs about every other court: that it raises the dead, studies the arts of death, burns coal in manufactories, tends druidic groves, trains battle magic, builds ancient machines, opens paths beyond the Veil, or commands dragons. A belief has a confidence (suspected 35, believed 60, certain 85) and names its sign. Signs come only from what the court could observe:

| Sign | Confidence |
| --- | --- |
| An ossuary in a town it has surveyed, or one on its border | the arts of death certain; the raised dead only suspected |
| Smoke over a manufactory or colliery, a druidic grove | certain |
| An academy, crystal being cut | battle magic suspected |
| The raised dead at work in a town it can see; their army marching through its land | certain |
| A law permitting the raising of the dead (word travels to every court in contact) | believed |
| Its envoys at an allied court | 75 for each art the ally knows |
| Its spies' report, for three years | 95 if exact, 75 otherwise; partial and false reports mislead |

Beliefs are renewed every three months. Without a fresh sign a belief fades (4 a renewal) and is dropped below 15. A fresh report that finds no raised dead, or none of an art's techniques, clears a suspicion at once, and a false report can clear a true one. So courts can be wrong: an ossuary kept for the old rites makes neighbours suspect the dead are raised, and opinion follows the belief (*Rumoured to raise the dead*, −10; *They raise the dead*, −25), not the truth.

**Interests.** Once a year each court reads its interests from the world and keeps its five strongest. Each has a weight and names its cause:

| Interest | Arises from |
| --- | --- |
| Historical | land taken from it, held by another court (35 + 15 a province) |
| Territorial | a pass, strait or mountain held by a neighbour above one of its towns (20 + a quarter of its fear) |
| Security | a neighbour whose forces are much stronger (fear − 20); a dangerous art it believes another court has, weighed by its own path (a deathly court does not fear the raised dead; a verdant one fears industry) |
| Economic | food, metal, coal, timber, equipment, mana or essence that reaches it by contract (more when its stocks are thin) |
| Commercial | a sea where two or more of its ports trade alongside other courts' |
| Religious | a theocracy, a holy order, the Devotion tradition or a divine ascension, against a court believed to raise the dead |
| Scientific | techniques it can see abroad (by report or alliance) and could take up |
| Ideological | a court governed as it is |
| Environmental | Deathly, industrial or Verdant land (stage 2+) on its border, of a kind its own path opposes |
| Existential | a rival's Grand Ambition it knows of; a court believed to open paths beyond the Veil |

**Reactions are actions.** Once a year an AI court answers each interest of weight 30 or more, and records what it did and why. It does this through the ordinary commands:

- It studies countermeasures to what it fears: grave wardens, consecration and warding against the dead; warding against battle magic and the Veil; longbows and crossbows against dragons. These go to the top of its research.
- It sends its agents to make sure of a suspicion before acting on it.
- It proposes alliances to courts that share its concern, and an alliance offer counts a *shared concern* about the same rival (weight ÷ 5).
- A court much weaker than the one it fears seeks protection, or a pact with that court.
- A court that depends on a neighbour's goods, or shares its form of rule, seeks a pact with it.
- Merchant republics and cartels sell civilian goods to courts believed to keep the dead, coal to industry, and mana to battle magic.

**What the player sees** (Diplomacy screen):

- Your own interests.
- What you believe of each court, with the sign behind each belief.
- Each court's interests: its strongest through your envoys once you have met it, and all of them with a fresh report on it or an alliance.
- What it believes of you, marked where it is mistaken, and how it has acted, with the same report or alliance.

Measured: on Standard maps over 30 AI years, every court holds 2–5 interests and 2–8 beliefs; reactions are a few a decade per court, mostly countermeasures, investigations and alliances against a shared rival. Ledgers and populations are as before.

## The living world order, second slice (ORD-01): international situations and accords

When something one court does concerns several others, it becomes an *international situation*: a dispute with a subject, parties, stances, a tension from 0 to 100, and a remedy (`src/sim/situations.js`). Settlements are *accords*, treaties made of clauses that run on the existing ledgers, rivers and war rules (`src/sim/accords.js`).

**Kinds.** Situations are looked for every three months:

| Situation | Opens when | Remedy sought |
| --- | --- | --- |
| The Question of the Raised Dead | two courts believe a court raises the dead, and one of them holds a religious or security interest of 30+ about it | forbid the raising of the dead, and admit inspectors |
| The Waters of a basin | a drought in a basin where one court's towns upstream drink the river dry for another court's town below | leave 30% of its fields' and workshops' draw in the river while the drought lasts |
| The Exodus | a court whose refugees other courts are sheltering | pay its hosts 25 gold for every thousand refugees |
| The Dispute of a Grand Ambition | a rival's Grand Ambition that other courts know of | admit inspectors to its works, and study them jointly |

Every court takes a stance from its own interests and beliefs, and the reason is shown: the subject *claims its right*; others *support* it (a deathly court will not condemn the dead), *profit* from it (a merchant court trading with it), *demand a remedy* (from a religious interest), *seek to contain it* (from a security interest), *propose joint investigation*, or stay *neutral*. Stances are reread every three months, so a court changes sides as its beliefs change.

**Tension** rises each month by the weight of the courts demanding a remedy, by each coalition member and by every refusal (+20), and falls with guarantees (−10), compliance and time. A situation ends when its cause passes (the belief fades, the drought ends), when no court has pressed it for a year, by an accord, or in war.

**Initiatives** (the same for AI courts and the player):

| Initiative | Cost | Effect |
| --- | --- | --- |
| Demand the remedy | 10 Authority, once every 2 years | the subject has 180 days to comply or refuse; no answer counts as refusal, and the demander remembers it (−15 opinion for 5 years) |
| Join or found a coalition | 20 Authority; needs tension 40 or a refused demand | members count in full against the subject; a war by one member on the subject brings in the rest, and so does a war by the subject on any member |
| Guarantee the subject | 10 Authority | a war on the subject becomes a war with the guarantor; opinion +15 |
| Propose inspection | 40 gold | if the subject admits inspectors, each party gets an exact report and its beliefs are renewed: an innocent subject clears its name, a guilty one is seen as it is. Refusing deepens suspicion (+10) |
| Declare neutrality | — | count on neither side and join no war over it |
| Comply | — | the subject makes the remedy an accord of its own accord |

**The AI** answers a demand by weighing the power against it (coalition members in full, others at 40%) against the power on its side (guarantors at 80%) and against what it would lose. A deathly realm gives up its dead only to an overwhelming coalition, while an innocent court admits inspectors gladly. A coalition leader declares war at tension 100 if its side is 1.3 times stronger than the subject and its guarantors. Otherwise the standoff stays cold.

**Accords.** An accord binds two or more courts for 10 years with any of these clauses:

| Clause | Effect |
| --- | --- |
| Non-aggression, protection, passage | the same as the treaty of that name: war on a protected party brings in the protector, and war on a partner breaks the pact |
| Guarantee | the guarantor defends the guaranteed in any war |
| Goods, payment | delivered or paid every month from stock and treasury |
| Joint research | each side learns the other's techniques faster (diffusion +15%) |
| Sending masters | a technique is taught to the partner (40 points a year) |
| Water sharing | the upstream court leaves 30% of its draw in the river during droughts |
| Forbid | the raising of the dead, or a branch of study |
| Inspections | an exact report on the bound court for every inspecting party, renewed each year |
| Cession | a province changes hands |

Kept accords build trust slowly (+0.25 a month). Three short months of goods or payment, raising the dead under a forbid, or studying a forbidden branch is a *breach*: the accord ends, every party loses 30 trust in the breaker, and the breaker loses legitimacy. Withdrawing early costs 10 trust with each party. War between parties ends their accords. A situation settled by an accord does not reopen while the accord holds.

**What the player sees** (Diplomacy screen): every situation that concerns the realm, or whose subject it knows, with its tension, the parties' stances and reasons, the power on each side, and what has happened. The initiatives open to you are shown with their costs and the reason any is closed. A demand or a request for inspectors arrives as an offer to comply or refuse, beside the weight against you. Your accords are listed, clause by clause.

Measured: on Standard maps over 45–60 AI years, worlds see one to three situations, most often about the raised dead or a Grand Ambition. Demands, refusals, guarantees and inspections follow from the courts' interests. About half are settled by accord, and the rest fade or stand cold at high tension against a subject too strong to coerce.

## The living world order, third slice (ORD-01): the accord designer

Any court can now assemble an accord from clauses (the table in the previous section) and offer it to one or more courts. It appears in the Diplomacy screen under *Design an accord*.

- **Assembling.** Choose the parties, then add clauses one at a time: who gives and who receives, the good and its quantity and price (price 0 means the goods are given as part of the bargain), the gold a year or once, the technique to teach, what is forbidden, or the province to cede. Each clause is checked as it is drafted: you cannot teach what you do not know, cede a capital, or name the same clause twice. An accord holds at most 8 clauses.
- **Weighing.** Each AI party weighs the whole accord as its AI does (`accordUtility`), and the designer shows the sum and the largest factors before anything is sent:
  - Its opinion of you and its trust in you.
  - The non-aggression, protection and passage clauses, weighed by exactly the factors of the treaty of that name: a much stronger court will not bind its own hand.
  - What it gives and what it gets: goods by what its market wants or has in surplus, and gold by amount.
  - Its interests:
    - A court that fears your dead values forbidding them and inspecting you.
    - A court with a scientific interest values your masters.
    - A court hiding the dead or the Veil dreads inspectors (−20).
    - A province it lost counts +15 to have back.

  It signs at 0 or more. So the way to an accord a court would refuse is to pay for it: gold once or yearly, goods it lacks, a technique it wants.
- **Envoys.** Each accord takes an envoy, like a treaty, on both sides.
- **Players.** A proposal to a court ruled by a player arrives as an offer listing the clauses.
- **The AI** also proposes accords: a court with a scientific interest of 30+ offers a shared research programme to the court it wants to learn from, if it thinks well of it (opinion 10+), no more than once in three years. AI courts sign among themselves by the same rule.

Measured: on Standard maps over 50 AI years, 2–3 research programmes are in force at a time, beside the situation settlements.

## The living world order, fourth slice (ORD-01): influence and great powers

A court is great by what others depend on it for, not only by its armies (`src/sim/influence.js`, the **World order** screen, key I). Every three months each court's influence over every other is read from real dependencies, in six kinds (0–100 each):

| Kind | Arises from |
| --- | --- |
| Military | guaranteeing the other (80 × its share of the two courts' strength), protection or alliance (60 ×), passage for its armies (5), holding the heights above the other's towns (half the territorial interest), or being much the stronger neighbour (from 1.5×) |
| Economic | goods it supplies by contract or accord (by their share of the other's imports and their value), gold the other owes it (principal ÷ 20, at most 50), contributions it pays (÷ 10) |
| Cultural | its people living in the other's towns (by share of the population), kinship (8), the same form of rule (6), richer traditions (4 a node, at most 25); needs contact |
| Religious | a court of faith (religiosity 20+), looked to most by devout courts (×1.5); leading a cause against the raised dead that the other shares (15). Nothing from a devout court that believes it raises the dead |
| Scientific | techniques that reached the other from it by diffusion (5 each, fading about 5% a year), masters sent (20), a shared research programme it leads, the other's wish to learn from it |
| Supernatural | mana and essence it supplies, and arts (battle magic, dragons, the Veil, the dead) with which it protects an ally that lacks them |

A court's influence over another is its strongest kind plus a quarter of the others, at most 100. Each kind keeps its causes, shown on hover.

**Standing.** A court's *reach* is the sum of its influence over all others. Its *standing* is 40% its strength and 60% its reach, each against the world's first. A standing of 80+ makes a *great power*, and so does being in the first quarter of the world's courts with 45+. 45+ makes a *regional power*, and below that a *minor court*. Rising or falling a tier is announced. So a small court whose goods, loans, scholars or temples others depend on can stand above a larger one that only fields armies.

**Effects:**
- **Opinion.** A court that depends on another 20+ thinks better of it: *We depend on them (economic)*, up to +12.
- **Proposals.** Treaties and accords from a court weigh more with those who depend on it (*Their influence over us*, influence ÷ 6).
- **Situations.** A court that depends on another 40+ is its client. In an international situation it stands by its patron when the patron is the subject, and follows its patron's demand when it would otherwise stay neutral. A party's weight in the balance of a situation is its strength × (1 + reach ÷ 300).

**The World order screen** shows:
- The powers of the world, ranked, with strength, reach and reach by kind. Courts you have not met stay unknown.
- Your influence over each court, and each court's over you, with causes.
- The web of clients and patrons among the courts you know.
- How each kind of influence is gained.

Measured: on Standard maps after 30 AI years, one or two great powers, one or two regional powers and the rest minor, with reaches of 60–200. On Vertical maps after 45 years, two or three great powers. A court with half the strength of another but wide scientific and cultural reach can stand above it.

## Contextual play, first slice (UX-01): selection, the right-click and its preview

*The map is where you play; windows are where you plan, investigate and manage.* One resolver,
`src/ui/context.js`, answers for whatever is selected and whatever the cursor is on: what a
right-click would do, what else could be done there, what it would mean, and, when it cannot be
done, why. It invents no rules. Every answer comes from the simulation's own validators
(`whyNotMove`, `whyNotAssault`, `whyNotQueue`, `whyNotSail`, `whyNotExplore`, `whyNotDeclare`) and
measures (`armyPath`, `pathDays`, `supplyOf`, `threatOdds`, `armyPower`), and every action is an
ordinary command through `applyCommand`, the same one the AI uses. Asking changes nothing.

| Selected | Under the cursor | Right-click |
|---|---|---|
| Armies | your land, or land open to you | move (to a fortified town of yours: move and defend) |
| Armies | an enemy army, at war | engage |
| Armies | an enemy settlement, at war | besiege |
| Armies | a surveyed lair or creature | attack it: the army marches and assaults on arrival |
| Armies | an army of yours | join it |
| Armies | foreign land or armies at peace | refused, with the reason; *Declare war…* is an alternative that opens a review and asks for confirmation |
| Fleet | a sea; an enemy fleet at war; an enemy port at war | sail; intercept; blockade |
| Surveyors | land not yet surveyed | survey |
| Company | a ruin or a creature | plan an expedition (opens the plan with the site chosen) |
| Nothing | unknown land; anything else | send surveyors; inspect |

**The preview.** Hovering with something selected draws the route on the map (gold, red when it
cannot be done), rings the destination and any enemy armies that lie on or beside the route, and
shows at the cursor the action, travel time, supply on arrival, risk (from known enemy strength
and the defender's terrain, or the odds against a lair), and warnings. When an order is given a
ring closes on its destination.

**Orders.** *Hold right-click* (or keep pressing) lists the alternatives, the impossible ones
with their reasons. *Shift+right-click* queues an order after those an army already has; the
queue is part of the simulation (`army.queue`, at most eight, each checked again when its turn
comes; an order that is no longer possible cancels the rest, with a note in the chronicle). A
plain order replaces the queue. An attack on a lair is an army task: the army fights it on
arrival with the same odds as the clearing operation.

**Selection.** Left-drag on the map draws a box that selects your armies; Shift+click adds or
removes one; double-click selects all of yours in view; Ctrl+1–9 stores a group and the digit
recalls it (twice: the camera follows). Several armies take the same order together; the preview
follows the slowest. The map moves with the middle or right button, the arrow keys, or a touch
drag (a setting gives left-drag back to the map). Esc closes the menu, then releases the selection.

## Contextual play, second slice (UX-01): the selection card and the situation centre

**Three layers of information.** Selecting anything (an army, several armies, a town, foreign
land, a fleet, surveyors, a company, the garrison, a sea) shows the same card at the bottom left:
its mark, name, a line on what it is doing, up to four figures, and the few things you would most
often do with it (*Construct*, *Return home*, *Reinforce*, *Recruit*, *Relations*, *Survey*…). That
is the quick layer. Hover a figure for how it is made up (supply: what the land and the lines
give against what the army eats). *Details* (or Enter) opens the full inspector on the right, the
third layer, at the tab the action needs. The inspector no longer opens by itself, so about four
fifths of the screen stays map; a setting restores the old behaviour. Esc closes the inspector,
then the selection. A plain left-click elsewhere lets go of the armies waiting for orders.

**The situation centre** (upper right) lists what needs you as situations, not symptoms. Every
problem in one town (hunger, flight, thirst, overcrowding) becomes one entry for that town: what
is wrong, the first cause the supply network finds and its suggested remedy, and buttons that go
straight to it (*Inspect supply*, *Arrange imports*, *See why*). Many of the same small thing
(surveyors waiting, provinces ready for settlers, towns with idle hands and a free slot) become
one line naming them. Serious entries come first; past six, *more…* shows the rest.

## Contextual play, third slice (UX-01): building on the map, and the networks made visible

**Roads on the map.** *Roads* in the map bar (or T) picks up the road tool. Click the province
where the road starts, hover where it should go: the route is drawn and the cursor shows how many
links would be raised and to what level, the cost, how long the works take, the travel time along
it before and after, and the transport capacity. Click to review (a table of requirements and
estimates, and each link on the route) and *Build*. The plan is the simulation's own
(`roadPlan` in `links.js`): it follows land you may build on (yours or a treaty partner's) by the
quickest way, raises every link on it that stands at the weakest level by one, and refuses with
the reason (no treaty, a level that needs a technique, what is missing from the treasury). Each
segment is an ordinary `buildLink` command. Esc restarts, then puts the tool away.

**The networks.** The *Networks* map mode draws the realm's living networks over a quiet ground,
one layer at a time, from the simulation's records rather than tables: **supply** (the food the
granaries sent each other last month, thicker for more, with your roads by level and towns going
short ringed red), **migration** (settlers, migrants and refugees on the road, each marker where
they are), **water** (what each town gets of the water its households and fields need),
**military** (roads by the supply they carry, your armies and enemies at war with where they can
go next), **trade** (contracts capital to capital, red when a war closes the route) and
**wellbeing** (towns by happiness and stability, overcrowded ones marked). A beginner can select a
hungry town and see where its food normally comes from; a veteran can read the whole web.

## Contextual play, fourth slice (UX-01): standing orders, navigation, nested tips, the living interface

**Standing orders.** Hold right-click with armies selected (or use the card) and, besides moving,
attacking and besieging, you can hand a commander a task to carry out by himself: **defend** a
region (the province and two steps around it), **patrol** its border, **guard** a road between
two towns, **secure** enemy land in a war, **relieve** a besieged town of yours, **hunt** a known
threat, **support** another of your armies, or **withdraw** to safety. Each order is checked by
`whyNotStance` and refused with a reason. Every three days (`stanceOrders` in `stances.js`) each
army with an order looks at its situation and acts through the very moves the player has
(`whyNotMove`, `moveArmy`, the clearing task): it engages what it can beat and falls back on the
chief town when it cannot, follows the army it supports, sits on the midpoint of the road it
guards. How much stronger it wants to be before it fights is the **risk** you set: cautious (1.5×
the enemy, weighted by terrain), balanced (1×) or bold (0.7×). The card shows the order and
offers *Release order*, *Withdraw* and the risk; the map shows a small badge on the banner and,
for a selected army that defends or patrols, its region ringed. A plain march order ends a
standing order. Orders that are fulfilled end themselves (a relieved town becomes a defence of
it; a hunted threat gone or an army under 100 men ends the hunt).

**Getting around.** Above the alerts sit the navigation strip and your pins. ‹ and › (or
Backspace, Alt+← and Alt+→) step back and forward through what you have selected; things that no
longer exist are skipped. The 📌 on the selection card pins a province or army to the strip, one
click away; ☆+ remembers the current view of the map (with its zoom) under the name of the place
in the middle. Pins and views are kept with the campaign in its save. **/** (or ⌕) searches the
world by name: provinces you know, armies you can see, realms you have met, techniques known or
on offer, adventurers, institutions and windows; Enter takes the first. **Home** returns to the
capital. Control groups are made with **Shift+1–9** as well as Ctrl+1–9 (browsers keep Ctrl+digit
for their tabs).

**Tips inside tips.** A tooltip stays open while the pointer travels into it. Words of the
glossary within it (supply, stability, unity, authority, upkeep, arrears, granary, famine, siege,
occupation, morale, migration, standing order) are underlined; hovering one opens a second tip
beside the first. The selection card's figures lead with their glossary word, so *Supply 82%*
explains the number and, one level down, what supply is.

**The map by distance.** Zoomed far out, the map keeps realm names, capitals, armies and dangers
(threats, crises, ambitions) and drops minor marks and town names. Close in, each town shows its
people, and for your own whether it is fed and its stability, under its name.

**Feedback and character.** Short synthesised cues (WebAudio, no sound files) answer a selection,
an order, building, a declaration of war, and an order that cannot be carried out; the volume is a
setting (off, quiet, normal, loud). The interface's accent colour follows the age, from the
bronze of Embers through the pale gold of Awakening, the violet of Wonders and the burning copper
of Ascendancy to the blood-rust of the Reckoning, and the HUD carries a line in the colour of your
realm's path and your realm's own colour beside its crest. Only accents change; text keeps its
contrast.

## Interface overhaul, first slice (UX-02): the outliner and interaction menus

The aim of UX-02 is that a player who knows grand strategy games finds the controls where they
expect them, and spends their time learning what is new here instead. The structure follows the
familiar pattern (assets in an outliner at the right, management windows at the left, the selected
object at the bottom left, map modes along the bottom), with the map's geography and economy and
the court's people and politics given the same care.

**The realm outliner** (right sidebar, F2 folds it) keeps every asset one click away: the
**situations** that need you (the situation centre, now its first category), what you **pinned**,
your **settlements** (people, and the one thing to know: hungry, unrest, labour shortage,
overcrowded, growing to the next tier, capital), **armies** with the garrison (marching, in
battle, holding a standing order, idle), **fleets**, **adventurers and surveyors** (on an
expedition, standing guard, available), and **construction** (buildings, towns growing a tier,
road works and charters, with progress). Left-click selects (Shift+click adds armies to the
selection), right-click looks at it on the map, each category folds, and the small button on a
category sorts it as listed, by name, or by size. Folds, sorting, pins and whether the outliner
is open are kept with the campaign. The list redraws only when something in it changed, so a
click is never lost to a refresh.

**Interaction menus.** When an army, fleet, surveyor or company is selected, a right-click gives
it the contextual order, as before. With nothing commanding selected, a right-click opens the
object's own menu, headed by its name, a court's answer to "what can we do about this?":
- *a foreign realm's land*: relations with them (the Diplomacy window opens on their card),
  propose an accord, investigate their court (operations), declare war (reviewed and confirmed;
  greyed with the reason when no objective is possible), inspect;
- *your settlement*: inspect, construct a building, build a road from it (the road tool opens with
  the town as its start), recruit soldiers (at the capital), trade and markets;
- *an ancient site*: send an expedition (with a free company), inspect the site, claim the land;
- *unclaimed land*: deal with a threat, claim it with a frontier charter, inspect;
- *your army*: command it, plan and commander, reinforce, return to garrison, defend its region,
  release its standing order;
- *the garrison*: inspect, recruit, muster an army;
- *unknown land*: send surveyors.

Entries that cannot be done now stay in the menu, greyed, with the reason. Every entry is an
existing command or window (`objectMenu` in `context.js`); nothing is offered that the game cannot
carry out. Elsewhere in the interface, such as an outliner row, the same object resolves to its
first entry.

## Interface overhaul, second slice (UX-02): the HUD and eight windows

**Where things are.** Top left: the realm's arms, name, ruler and form of rule (click for the
Government window). Top bar: resources, balances and national figures. Top right: date, speed and
the menu. Left: the eight windows. Right: the outliner, with the **minimap** under it (the whole
world, the part in view framed, your armies white and enemy armies red; click or drag on it to
look there). Bottom left: the selected object's card and the news. Bottom centre: the map modes,
the road tool, and a line of hints. Bottom right: zoom.

**Eight windows, one way of moving about.** Each has a title and, where it holds more than one
view, tabs under the title (a red dot marks a tab that wants you, and its window's button carries
it too):

| Window | Tabs | Keys |
|---|---|---|
| Government | Realm & council, court and politics | R, P |
| Economy | treasury, stocks, credit, merchants and markets | E |
| Population | towns (people, housing, workers, food, water, stability, happiness), needs, households, movement of people | H |
| Knowledge | research, traditions, discoveries | K |
| Military | armies and wars, battles | W, B |
| Diplomacy | realms and treaties, the world order | D, I |
| Adventuring | companies, operations | C, O |
| Chronicle | chronicle, the ages, ambition | L, G, A |

A window's button opens it on the tab you last used there; pressing it again closes it. The keys
still open their own tab directly. Tabs follow the same progressive disclosure as before (War,
Diplomacy, Operations, Politics and Ambition appear when they matter), and a window's button shows
once any of its tabs does. The Population window's table links each town to its selection; the
needs, households and movement blocks moved there from the Economy window, which keeps money and
goods.

## Interface overhaul, third slice (UX-02): following a number to its causes

Every meaningful figure can be followed down its chain of causes. A tooltip stays open while the
pointer moves into it; any underlined line in it opens the next tip beside it, up to four levels.
The next level opens once the pointer rests on a line (hover intent), so moving across other lines
toward an open tip does not replace it.

- **Stability** (the top bar, a town's card, the Population window): each town's stability is
  shown as the baseline, its happiness (× 0.4 around 50), legitimacy, unpaid bills and the capital,
  with where it is heading and where it stands now (it moves a fifth of the way each month).
- **Happiness**: every term the month adds up, in its order: fed or hungry, water, civilian goods,
  unemployment, overcrowding, temple, amenities, a threat nearby, the land around, the raised dead,
  people held back, newcomers, poor households, comfort, war weariness, occupation, and traditions,
  laws and edicts.
- **Each term's causes**: hunger shows how much of the need was met, why (siege, occupation, a
  road too narrow, the realm itself short) and what could help; water shows the river, the drought
  and the wells; unemployment shows the workers against the jobs, building by building, and whether
  there is room for another workshop; and so on.
- **The treasury**: in the gold tooltip, *taxes* opens taxes town by town (and why a town could not
  pay all), *military upkeep* each army and the garrison, *building upkeep* each town,
  *administration* what it is made of.

The figures come from the simulation itself: `moodParts` in `sim.js` returns each town's happiness
and stability as labelled terms, and the month's tick sums exactly those terms. A test checks that
the listed terms add up to the happiness the month set (the numbers are unchanged from before the
refactor, seed for seed). Each town also keeps the share of its food need met last month
(`p.fed`).

## Interface overhaul, fourth slice (UX-02): council advice and selective automation

- **Council Advice** (Government window, key U) is drawn from the same records the simulation keeps. It reads the treasury (unpaid upkeep), granaries (famine), water, housing near its limit, idle hands with free building slots, labour shortages, survey deposits that no mine works (stronger advice while the realm imports that metal), threats beside its towns, the nearest known ruin no expedition has reached, fields of study without a subject, and unclaimed land when the realm holds no charter. Each entry is ranked **Urgent**, **Important**, **Recommended** or **Optional**, names its kind (famine, shortage, future shortage, economic opportunity, security, discovery opportunity, knowledge, expansion) and has a button that opens the place to act. Advice never acts by itself, and it disappears once its cause is gone. The four most pressing entries head the outliner; clicking one goes there.
- **Administration** (Government window, key J) sets each domain to **Auto** or **Manual**: research, public construction, trade and distribution, credit and levies, population and settlement, regional relief, surveyors, local threats and military recruitment. An automated domain is run each month by the reasoning the other realms use (`planRealm`, `planForces` and `planSolvency` in `ai.js`, each gated by domain); everything else waits for your orders, and war, diplomacy, government and politics stay yours. The command is `delegateDomain`. The panel shows the last acts the council took. AI realms are unaffected: their play is byte-for-byte what it was before the split.

## Interface overhaul, fifth slice (UX-02): economic map modes and the atlas look

- **Economy map mode** (EU5-style), with six layers chosen in its legend: **Population** (people per known settlement, brightest at the largest town in the world), **Development** (buildings standing), **Food** (share of need met last month), **Stability**, **Work** (idle hands, balanced, or short of workers) and **Resources** (surveyed iron, copper, tin, coal, stone and mana). Your own towns show every layer; foreign towns you have surveyed show population and development only. The hover tip on the map gives the exact value for the layer shown.
- **M** cycles the map modes (Shift+M goes back).
- **The atlas look**: an inner brass rule on every frame, an ornamented window title and headings, a soft vignette at the map's edge, and a compass rose beside the outliner.
- The council now groups a town's unworked metals into one piece of advice.

## Interface overhaul, sixth slice (UX-03): the remaining interactions

- **Foreign rulers**: right-clicking their land with nothing selected now also offers **Send a gift** (50, 150 or 400 gold, the largest the treasury easily affords) and **Betroth your heir** to their court. A gift moves through both ledgers and buys goodwill (one point per 8 gold, at most 30) that fades over two years and appears as "Gifts" in their opinion of you. A second gift within half a year is refused.
- **Armies**: **Split into two armies** divides a halted army where it stands. Each kind of soldier, the dead and the guns are shared out; experience and morale go with both halves; the commander stays with the first (`splitArmy`).
- **Your towns**: the menu toggles **private investment**: townsfolk may build with their savings, or building is reserved to the crown.
- **Private investment** is a tenth Auto/Manual domain. On Auto, the stewards allow townsfolk to build while timber and stone are plentiful and reserve them for the crown's works when stocks run short.
- **Outliner**: companies on the road show how far they have come ("To Belmark · 42%"); a company at a ruin shows when it awaits orders.
- Governors and a per-town development policy are not part of the simulation yet, so the town menu does not offer them.

## After the design review: armies that scale, a council with a mandate, towns as nodes

- **The army limit grows with the realm** (`armyCap`, `armyCapParts` in `war.js`). Every realm commands three field armies. It gains one more for every four settlements beyond the first four, one for a standing barracks and one for the Martial tradition, up to eight. Splitting an army now counts against the limit too: before this, a realm at three armies could split past it. The Military window shows the limit and what makes it up ("Armies 3 of 3").
- **The council's mandate** (Government → Administration, `MANDATE` in `data.js`, command `setMandate`). Delegation now carries the ruler's intentions as well as Auto or Manual:
  - **a priority for public works**: Balanced, Economic expansion, Population and welfare, Military preparedness, or Regional infrastructure. Each weights what the council builds; infrastructure also lets it raise two roads at a time;
  - **the most it may spend in a month**, as a share of the month's income (no limit, 100%, 50%, 25% or 10%);
  - **a treasury reserve** it never spends below (0 to 1,200 gold);
  - **approval for great works**: works of 100 gold or more, and promoting a town, wait as proposals in Administration (Approve or Refuse, command `answerProposal`). A proposal stands 90 days, at most four wait at once, and Council Advice says when any wait.

  AI courts have no mandate: their play is unchanged, seed for seed.
- **Every town is a node** (`src/sim/nodes.js`; the *Connections* section of a town's Settlement tab). It shows:
  - each link out of the town: the kind (road, river crossing, pass, strait, sea lane), its level, what it can carry and what it carried last month, and whether it is closed (foreign land, occupied, besieged, an enemy army, a threat on the road, a blockade);
  - where the town sends food and where it receives it from, and how much passes through on its way elsewhere;
  - any key crossing of the world that it holds;
  - which of the realm's towns would lose their way to the capital without it;
  - its role in one word: *Capital*, *Lifeline* (towns are cut off without it), *Gateway* (a key crossing), *Hub* (three of your towns meet there, or 2,000 food a month passes through), *Dead end* or *Local town*.

  The food carriage now keeps what each road carried (`civ._foodEdges`, rebuilt every month).

## A lean Bronze Age start

A young realm used to begin with 1,000 gold, about four years of its surplus, and building works cost 25 to 150 gold each. Gold was never the limit: an idle realm doubled its treasury in five years, and AI courts sat on their gold for three years, then spent it all in a burst and fell into debt by year twelve.

- **Starting stores** (`START.stock` in `data.js`): 350 gold, 150 timber, 120 stone, 60 metal, 60 equipment and 50 civilian goods (food unchanged). That is enough for the first building and a village or two. After that, wealth is earned: taxes from a town that grows, villages founded, and materials worked and sold. The Merchant Charter origin now gives +200 gold, and The Exiles +120.
- **Selling surplus is advised.** With no unpaid bills, a thin treasury (under 150 gold, under two years of a monthly loss, or under 400 while a good lies five times over what the realm keeps), and timber, stone, metal or goods above what the realm keeps for its own works, Council Advice suggests selling. It names the good and roughly what merchants would pay this month. Stone stays above 150 before the council suggests selling it: without a quarry, it cannot be replaced.
- **Measured** over twelve years on four seeds with all AI courts:

  | | Old start | Lean start |
  | --- | --- | --- |
  | Towns, year 6 | 14–18 | 8–11 |
  | Towns, year 12 | 18–21 | 13–17 |
  | Buildings, year 12 | 55–57 | 48–60 |
  | Realms in debt, year 12 | 1–3 of 4 | none |

  The early years are slower and steadier, with no hoard to spend: expansion is paid for out of income.
- **AI courts hire to match.** An AI court hired adventurers only with 350 gold in hand and 300 kept after, a rule made for the old treasury. With the lean start AI courts hover near 150 gold, so by year eight only 2 of 8 had hired beyond their first two classes. It now hires with 180 gold in hand and keeps 120 (a hire costs 30–60), and 8 of 8 do. AI expeditions were not affected (12–13 in eight years either way).

## AI courts go to war

In 30-year runs with AI courts only, on every map size and with both the old and the lean start, no AI court ever declared war, even with eight realms sharing a map. At year 50 the AI realms held 0–1 armies, a few hundred troops and almost no gold. The cause was a chain:

1. **No metal.** The towns that hold a copper or iron seam are the oldest and their building slots are full, mostly with farms. The newer villages with free slots are too small to staff a mine. So courts built smithies that stood idle, and their equipment sat at zero.
2. **No readiness.** Without equipment, soldiers' readiness fell toward nothing. That lowered the odds of clearing a brigand camp, so camps beside the towns were never cleared.
3. **No army.** A court keeps enough soldiers at home to meet any camp or raiding pack next to its towns. With the camps never cleared, troops stayed home, no field army was mustered, and without a field army there is no war.
4. **No war chest.** War also needed 200 gold in hand, while AI courts spend down to a 150-gold reserve.

The fix:

- **Room for a mine** (`makeRoomForMine` in `ai.js`). Once a year, while metal is short and the court has no mine, the first full town with a workable seam gives up what it can best spare for a mine: a watchtower, walls, infirmary or granary, else a farm the realm does not need (or, with a year of food in store, a farm that is rebuilt at once in another town with room), else a second workshop. This applies to AI courts only; a ruler's own buildings are never pulled down for them, and the council warns instead.
- **A war chest** (`warChest` in `ai_war.js`). What a court can put behind a war is its gold in hand plus half a year of its steady surplus, against the same 200.

Measured over 30 years with AI courts only (seeds 1–3 standard, 4 and 7 on the large map):

| | Before | After |
| --- | --- | --- |
| Courts working a mine, year 12 (large map) | 1 of 8 | 8 of 8 |
| Readiness, year 12 | mostly 2–50% | mostly 99–100% |
| Wars, standard map | 0 | 1–3 |
| Wars, large map | 0 | 4–12 |
| Towns at year 30, standard map | 25–29 | 27–42 |
| Courts destroyed | 0 | 0 |

A war lasts three months to a year. Most end with one to three provinces ceded; some end in reparations or a white peace. Allies join the defence, and a court weakened by one war may be set upon by several neighbours at once. From the eighth year a neighbour may also march on the player.

## Story origins (ASP-1)

An origin can now be a playable opening, not only a starting bonus. When you found a realm, the creator offers fifteen **story origins** (marked 📜; the eight added later are described under *Origins of politics and mysteries* below). The old origins remain as **starting traditions**: a bonus, no story. A new realm starts as The First Kingdom unless you choose otherwise.

| Origin | Starting situation | Legacies to choose from |
|---|---|---|
| The First Kingdom | none: a conventional start | Kingdom of Law, of Arms or of Learning |
| Heirs of the Ancients | a ruin of the ancients within two steps of the capital | Inheritors of the Machine, Keepers of the Seal, What Lies Beneath (a gamble) |
| The Exiled | a sixth fewer people; the ruined old homeland 5–8 provinces away | Restoration, Vengeance, A New Identity |
| Under One Banner | a second, restless clan settlement, but lower legitimacy | The High Crown, Confederation of Clans, The Great Warband |
| The Cursed Bloodline | a barrow field nearby; an affliction (−5% growth, −1 happiness) until the story ends | The Blood Made Clean, Bearers of the Mark, Blood of the Barrows |
| Children of the Sacred Grove | an ancient grove beside the capital | Communion with the Grove, The Great Clearing, Wardens of the Grove |
| The Great Voyage | +200 timber; a far shore across the water where a sister ship burned | Masters of the Sea, Seekers of the Homeland, One People Here |

Each story origin has five parts:

- **An introductory narrative.** The opening screen tells it, with the first chapter's objectives.
- **A starting situation on the map**, as in the table above.
- **Three chapters**, each of two or three concrete objectives. Between them they teach the game without a tutorial: building, research, surveying, the adventuring company, settling, fleets and contact with other courts. Heirs of the Ancients, for example:
  - *Establishing the Realm*: construct your first library, complete a research project, survey the ancient works next door;
  - *Forgotten Knowledge*: send your company into the ancient works, hold two settlements;
  - *The Inheritance*: learn three techniques, bring home a relic, treasure or discovery.

  Each chapter pays a small reward when done (research, Unity, gold, timber or legitimacy).
- **A concluding decision.** It is a decision event like any other, and it waits half a year for your answer.
- **A lasting legacy.** The legacy you choose is a standing bonus, and some come with a technique (Mechanical principles, Death lore, Grove rites).

The story's current chapter heads the outliner's situations. The **Story** tab (Chronicle window, key Y) shows every chapter, its objectives with their progress, and the legacies still possible. Objectives stay met once met: a company that has come home still delved. The story is optional: **Set it aside** stops tracking it, and you can take it up again. Rival courts take no story origin. The rules live in `src/sim/origins.js`, and the interface in `src/ui/origin_ui.js`.

## Origins of politics and mysteries (ORG-02)

Eight more story origins. They follow one rule: **an origin decides your past, not your future.** Each one sets up a starting situation and three chapters; the legacy at the end is still your choice.

**Political origins**

| Origin | Starting situation | Legacies to choose from |
|---|---|---|
| The Shattered Crown | a successor court of a broken empire: −5 legitimacy, +100 authority; the old crown seat lies 2–4 provinces away | Heir of the Whole Crown, Concord of Successors, A Crown of Our Own |
| Swords into Ploughshares | a disbanded army: +800 troops and +60 equipment, but an empty treasury and −40 Unity | The Legion State, Veterans at the Plough, The Free Companies |
| A People Without a Name | refugees from three other peoples, who can join your company from the start; −50 Unity, +20000 food | A People of Many Voices, One Name, One People, The Wandering Nation |
| After the Tyrant | the tyrant is dead: −15 legitimacy, +120 Unity; one chapter asks you to adopt a civic of your own | The Republic of the Square, The Restored Crown, The Iron Peace |

**Mysteries (🔮).** Four origins hide a secret. Each has three possible truths, and **which one is real is decided by the world**: the same seed and realm always give the same truth, another world may give another. You learn a clue when the first chapter ends and the truth when the second ends; both go into the chronicle. The final decision and its three legacies depend on the truth, so the Story tab shows only "depends on what the truth turns out to be" until it is known.

| Origin | Starting situation | Possible truths |
|---|---|---|
| Keepers of the Gate | +5 legitimacy; the Sealed Gate 1–2 provinces away | a prison, a road elsewhere, a lie |
| The Empty Kingdom | a capital that already has a library and a temple, but no history; the sealed undercity next door | a plague, an exodus, sleepers |
| In the Shadow of Giants | +120 stone; a giant's skull 2–3 provinces away | a beast, a dead god, an engine |
| The Last Machine | a machine in the capital: craftsmen open and +30 engineering research | a weapon, a source of plenty, a beacon |

Each truth has its own finale and three legacies (36 in all). A realm run by the computer pursues its story too: it builds what the current chapter asks for.

**Five new starting traditions** (no story, a bonus only), making twenty:

- **The Long Winter**: +30000 food and +100 Unity; farms −15%, defence +5%.
- **The Divided People**: −1 happiness and −1 Unity a month; workshops and farms +10%.
- **The Crownless Kingdom**: −15 legitimacy target; +2 Unity a month and +1 happiness.
- **The Eternal Vigil**: +300 troops, defence +10%, recruits start seasoned (+5); tax −5%.
- **The Forbidden Art**: starts with Arcane theory and 30 research banked in each field; −4 opinion with other courts.

Not built from the design document: the Great Assembly (Under One Banner already covers a union of clans), and the survival and unconventional origins (besieged, poisoned earth, last harvest, beyond the wall, gathering storm, forgotten colony and the like). Mysteries live in `src/sim/origins.js` (`truths`, `drawTruth`, `truthView`).

## Schools of magic (MSC-01)

Magic is found before it is learned. There are fifteen arts, from Arcane and Divination to Necromancy, Pyromancy and Demonology. Each is mastered in four steps:

1. **Lore.** A realm learns that an art exists only when its company brings the knowledge home:
   - **from a ruin's sanctum**, recovered or documented. The relic's own arts are the likeliest (the Ember Anvil: Pyromancy, Evocation or Transmutation);
   - **from the temple of a far isle**, on a voyage;
   - **written in a rare treasure** (two in five legendary finds, one in five epic ones).

   A realm never finds the same art twice. Signs in its own land make an art three times likelier to be recognised: a grove for Druidism, a barrow field for Necromancy, answered prayers for Divine magic, leyline crystal for Divination, Evocation and Transmutation, a thinning veil for Illusion, Conjuration and Demonology. A sign no longer opens research by itself. A realm's chosen path inclines its scholars further: a deathly realm is six times likelier to recognise Necromancy, a verdant one Druidism.
2. **The path.** Lore opens the art's founding technique to research: it joins the offers and can be directed. So do the founding techniques it rests on; Exorcism's lore, for example, also opens Liturgy, Warding circles and Arcane theory. Without lore none of the fourteen founding techniques is offered, directed or overheard from neighbours.
3. **The school.** Knowing the technique is not yet a school. Found it at a seat (a library or academy for most arts, a temple for Divine magic and Exorcism, a grove or temple for Druidism, an ossuary for Necromancy) for 150 gold and 30 Authority. **Only a founded school casts its spells.**
4. **Mastery.** A founded school is studied further as research in the supernatural field:
   - **Adept** (II, 300): opens the school's advanced spells (Wall of Fire, Deep Winter, Raise the Fallen, Summon the Host, Siphon and the like);
   - **Master** (III, 550): its spells cost 15% less (mana and timber), and its casters rest 15% less;
   - **Grandmaster** (IV, 850): 30% less.

The **Spellbook** (key Q) lists every art: unknown (with any sign at home), lore found, ready to found (with the Found button), or founded with its rank and seat. Computer-run realms found their schools as soon as they can. An origin or decision that teaches a founding technique (The Forbidden Art: Arcane theory) brings its lore, but the school must still be founded. Older saves keep the arts they practised: each school whose founding technique was known is founded at the capital, as adepts if an advanced art was known. The rules are in `src/sim/schools.js`.

## The late game (LATE-01)

A 300-year game should end in a different world from the one it began in. Four rules keep the late ages moving.

**Realms can fall.**

- When every town of a computer-run realm is held by its enemies, the conqueror can demand **annexation** at the peace table. A realm with nothing left to defend cannot refuse.
- Each province goes to whoever holds it, and the realm is gone from the world: its armies, fleets and companies with it.
- A realm overrun for four months with no peace made falls all the same.
- A realm reduced to its capital can now be fought for that capital.
- Your own realm is never annexed. If every town you have is held for half a year, the game ends in defeat, as before.
- When the peace screen can offer annexation, it says so ("They would accept now").
- A vassal that has stayed loyal (loyalty 70 or more) for 40 years, and is half its overlord's size or less, is **integrated**: its crown yields, and its land becomes the overlord's.
- No court allies against its own ally, and a court already in two alliances is slow to sign a third. This keeps the world from locking itself into a web of alliances in which no one can fight.

**Old rivals.** Every war between two courts is remembered. After two wars, the rivals need less of an edge (×0.85) and tolerate warmer relations (+10 opinion) before fighting again. In the fourth age and after, every court needs 10% less of an edge, and a court three times as strong as its neighbour will fight it at relations 25 points warmer: the late ages are ages of empires. From the third age, two neighbouring realms of a size (each at least 8 provinces, the smaller at least 60% of the larger) eye each other as **rivals for mastery of the world**: −15 opinion, −30 from the fourth age, unless they are allied.

**Field mastery.** By about year 200 most realms have studied everything open to them. A field with nothing left to study keeps working: its targeted investigations still find hidden things, and the same work deepens the realm's **mastery** of the field, up to 10 levels. Each level costs 600 work plus 300 for each level already gained:

- **Society:** +1 legitimacy, +1% taxes.
- **Nature:** +1% growth, +2% farm output.
- **Engineering:** +3% factory output, +2% mine output.
- **The unseen:** +1% combat, +1 control.

The Knowledge screen shows each field's mastery under its investigations.

**The Binding is endgame.**

- A devoted court can finish its path of magic early, but its grandmasters cannot attempt the Binding before the **Age of Ascendancy** (the fourth age).
- Every year of waiting makes the Binding 2% likelier to hold, up to 20%.
- The magic panel shows the waiting and what it has gained.
- Courts that can afford wards now nearly always use them.

**Pawns fight back.** The art defends the realm that serves it: a pawn has +10 defence.

## Guns of the industrial path (GUN-01)

Two firearms only a realm on the **industrial path** can field. Any other realm is told "Only a realm on the industrial path fields them".
- **Shotgunners** (*Scatterguns*, after Manufactories). Front-line infantry with short barrels and a fistful of shot.
  - Weak at a distance and murderous up close.
  - They brace hard against a charge: in a test, lancers charging them lost about eight times as many as against spearmen.
  - They help to batter a siege.
- **Sharpshooters** (*Marksman rifles*, after Steam power). Long rifles with glass sights, firing from the support line.
  - They out-range and out-shoot riflemen.
  - Their purpose is the enemy's officers. Each share of sharpshooters in an army cuts the opposing commander's tactics and grip on the line, by up to half when they make a tenth of the army. That commander then no longer reads the battle.
  - The commander may also be shot and carried from the field, win or lose.
- An industrial computer-run realm adds both to its armies: more shotgunners when it means to storm walls.

## The late game, part two (LATE-02)

- **The fall is told.** When a realm falls, by conquest or by being integrated into its overlord, a story pop-up tells you, with a painting of a toppled king's statue and the names of the realms that took its land. Show me the land jumps to its old capital.
- **Your realm can fall too.** Computer-run realms are conquered after four months with every town held. Your own realm gets a year. After six months you see the existing "Your realm has fallen" screen and can keep fighting. After a full year, with no peace to save it, the realm is conquered and its land divided. A closing screen, *The end of your realm*, lets you watch the world go on. A peace that annexes your realm can never be imposed at the table.
- **Bindings no longer all land in one season.**
  - Once the fourth age allows it, each computer-run court's grandmasters choose their hour for the Binding. A court that waited for the age picks a date within six years; one that finishes later picks a date within a year and a half.
  - Your own court is ready the moment its ruler is.
  - A court whose waiting has fully ripened the art (ten years, +20%) may dare the Binding in the third age.
  - The magic panel shows the date or the early chance.
- **An outgrown vassal leaves.** A vassal at least 1.5 times its overlord's strength loses 20 loyalty ("They have outgrown the head") and renounces its fealty below 40.
- **The long peace frays.** In the third age and later, if no war has been fought anywhere for 25 years, each year the strongest computer-run court bound in a union to a weaker neighbour leaves it. This covers federations, trade leagues, alliances, communions, concords, and protectorates, tributaries and confederations it heads. One test world that had locked itself into permanent unions and never went to war now has about thirty wars in 300 years.
- **The road of industry.** The Knowledge screen's *Engines of the old world* card opens with the road of industry: Manufactories → Steam power → Railways → Steam tanks → War airships → Dreadnoughts. Each stage is marked done (✓), schematic found (◐) or not yet found. A line under it names the next stage and what it needs.

## Industry from the old world (IND-01)

Basic metalwork is ordinary research. Bronze, iron, the blast furnace and steel need nothing special. **Industry does.** The machines that make an industrial age were built once before, by the old world, and must be found again before anyone can study them. The search works the way magic does.

**Five schematics** lie in the ruins:

| Schematic | Unlocks research of |
|---|---|
| ⚙ The Old Engine | Manufactories, Steam power |
| 🛤 The Iron Road Plates | Rail transport |
| 🛡 The Crawling Fortress | Steam tanks |
| 🎈 The Sky-Hull Drawings | Aerial warships |
| ⚓ The Iron Leviathan | Dreadnoughts |

Until a realm holds a schematic, its techniques never appear among the research offers. They cannot spread by diffusion and cannot be taken from captured archives.

**Finding them.** Your companies find schematics in the old world:

- **Ruin sanctums:** 10% for each realm and site, doubled with an engineers', forgewrights', tidewrights' or starwatchers' relic.
- **Treasures:** legendary 12%, epic 4%.
- **Ancient wrecks** raised on voyages: 25%.

The Old Engine is the likeliest first find, and a relic's own kind of machine is likelier to follow.

**The industrial path** recognises the old works 2.5 times as readily as other realms. It also studies every industrial technique for three quarters of the work. A realm that knew these machines already, from an origin or an older save, keeps their schematics.

**The age of steam.** When the first engine turns, the realm decides what the engines will make of it:

- **Mills in every town:** factories +20, workshops +10, tax +3, happiness −1.
- **Under guild charter:** factories +8, legitimacy +5, happiness +1.
- **The arsenal first:** smithies +15, combat +5, siege +15.

The choice lasts for good.

**Machines of war:**

- **Steam tanks** are iron hulls on chains: a heavily armoured front-line construct with siege 4, fire-resistant. Each costs 70 gold, 40 equipment and 30 coal, with upkeep of 2 gold and 2 coal.
- **Aerial warships** now need the Sky-Hull schematic and Aerial warships studied.
- **Dreadnoughts:** once they are studied, a fleet in a sea with one of your ports can be rebuilt in iron and steam. Each ship costs 60 gold, 40 metal and 30 coal, and the fleet takes two months in the yards. It then fights 2.5 times as hard and takes half the damage. The AI rebuilds its fleets when it can afford to.

The Knowledge screen's **Engines of the old world** card shows each schematic: found or not, how it was found, and how far its study has come. The fleet panel has the **Rebuild as dreadnoughts** button.

## Living intelligence: the other courts (LIS-01)

The other courts do not simply play against you: each plays its own campaign. Four layers decide
what a court does.

**I · Identity.** Ten values from 0 to 100: aggression, commerce, curiosity, spirituality, care for
the land, ambition, honour, risk tolerance, cooperation and desire for control. They come from the
realm's path, its form of rule and its people, plus a seeded touch of its own. From them come its
**archetypes**, which are not exclusive: a court can be Mercantilist and Seekers of Knowledge at once
(Conquerors, Mercantilists, Seekers of Knowledge, the Devout, Guardians, Industrialists,
Isolationists, Unifiers, Ascendants, Opportunists).

**II · The ruler.** Each ruler has two or three of twelve traits, drawn again at every succession:
Ambitious, Paranoid, Compassionate, Greedy, Curious, Honourable, Deceitful, Zealous, Vengeful,
Cautious, Reckless, Pragmatic. A ruler's calling makes some traits likelier, and contradictory traits
never come together. Traits bend the values while the ruler lives: an Honourable ruler adds 25 to
honour. Some bend perception too: a Paranoid ruler believes others stronger than they are, a
Reckless one weaker. A Vengeful ruler holds grievances twice as hard and forgets them slowly. A
Pragmatic one changes plans more readily.

**III · The plan.** Each court holds one long-term agenda, chosen by utility (its values and its
situation) with an advantage for the standing plan, since a court does not change course lightly. The
agendas are: expansion by the sword, wealth through trade, the pursuit of knowledge, a realm of the
faithful, keeper of the balance, mills and forges, a closed and safe realm, many courts under one
banner, mastery of the arts, and profit from others' troubles. Two situational plans, **Recovery**
(famine, exhaustion, empty coffers) and **Survival** (invaded, or a far stronger neighbour), set
identity aside for a while. Each plan has objectives measured against where the court started, the
obstacle in its way and the court's planned answer. It is reviewed every year (on the courts' skill),
at once in a crisis, and with every new ruler; a fulfilled plan is followed by the next step.

**IV · The moment.** When a court weighs war, trade, an alliance, an expedition or a step on a path of
magic, it reads:

- its values and plan (a warlike, daring court needs a smaller edge and rolls for war more often; a
  curious court keeps less gold back before sending a company to a ruin; an ambitious, daring court
  embraces its art);
- **power as it believes it**: confirmed (a fresh report from its agents, or an ally's open
  council), estimated (envoys: the capital known, a shared border or a treaty), rumoured (some land
  known) or unknown, each misread by up to 5%, 20%, 40% or 60%, steady for a year, and through the
  ruler's bias;
- **what it remembers**: betrayal, invasion, defeat, defeat by the dead, victory, allies who stood
  with it, land lost, famine, magical disaster, learning shared, rescue by adventurers. Memories weigh
  on opinion ("Remembers: betrayed us") and fade by half in forty years (seventy under a vengeful
  ruler). The same thing again within five years deepens one memory. The same lesson three times (a
  defeat by the dead, twice) becomes the people's **culture**: "a people that has been betrayed: slow
  to trust a treaty". Each lesson moves the values a little, never more than 15 from what the people
  were;
- **the council**: the blocs of the realm's politics are hawks (martial houses, the Legion party, the
  Hammer of the Faith) or doves (merchants, the popular party, scholars, mendicants, mystics). The
  side that holds the council slows or quickens the march to war.

**The same situation draws different answers.** When a neighbour binds itself to an art as its
pawn, a Guardian court gathers others against it, the Devout denounce it, an Opportunist or Conqueror
sees a realm to exploit, Seekers and Ascendants covet its mastery (unless their own people were once
scarred by magic), and Isolationists and Mercantilists shut their doors. Each stance shows in opinion
and in the war sums, and the reaction is announced.

**Relationships are not exclusive**: historical ally, strategic partner, commercial partner,
ideological rival, historical enemy, feared power, useful counterweight, dependent state, respected
competitor.

**Foreign courts** (Diplomacy → Courts, <kbd>5</kbd>): each court's character, ruler and traits,
what it wants, its plan, the history it has learned, what it remembers of you, its opinion and trust,
its strength as you see it, how it sees you, its council, and an assessment. What you see depends on
what you know: unknown courts show nothing, envoys give rounded values and a hint of the plan, and
agents or an alliance open the council (exact values, the plan with its progress and obstacle, and
its memories of you).

**Difficulty without cheating.** New game → Rival courts: Easy, Normal or Hard. The courts review
their plans every 24, 12 or 6 months and misread others by 150%, 100% or 60% of the usual margin. No
court is ever given goods, soldiers or knowledge you are not.

**AI minds (debug)** (<kbd>0</kbd>, shown with *All panels from the start*): every court's values
(base and drift), traits, archetype scores, plan with its utilities, war and diplomacy leanings,
expedition reserve, council, memories, culture, stances, recent thoughts and recent acts.

## Paths of magic (MPA-01)

Every art a realm finds opens a **path**: a questline that asks, step by step, what the art is to
become in the realm (`src/sim/arcana.js`).

| Chapter | Objectives |
|---|---|
| I. First Lessons | research the art's founding technique; found its school |
| II. The Deeper Art | adepts (rank II); practice (3: spells of the art cast, plus each full year of the school) |
| III. Mastery | masters (rank III); practice 8 |
| IV. The Binding | grandmasters (rank IV); practice 15. Only for a realm wholly devoted to the art |

Chapters I to III each end in a decision:

- **Embrace** the art. The realm becomes devoted to it, one step deeper each time (1 to 3). The art's
  spells cost 10% less per step and its casters rest less. Every other art costs 5% more per step.
  The realm changes to reflect the art: a standing bonus that grows with each step, and a new name
  (Pyromancy: Flame-touched, Children of the flame, The Pyre Realm). It also gives mana and research.
- **Embrace it, with safeguards.** The same devotion, at a price in gold. It makes the Binding
  likelier to hold.
- **Keep it one art among many.** Breadth: every art costs 4% less, up to 20%. Choosing this on the
  devoted art releases the devotion, and the change it made fades.

Only one art can be embraced. A path that is not walked to full devotion ends after Mastery.

The end of a path is usually endgame content, but a dedicated or lucky realm gets there sooner.
Each step of devotion makes the art's ranks 15% cheaper to study, up to 45%. While the path runs,
the art sometimes reveals itself: each month 1% plus 1.5% for each step of devotion. A revelation
does half the work of the rank under study, or fulfils the chapter's practice at once.

**The Binding** is the last attempt to master the art completely. The court prepares with wards
(gold and mana, +15%), a great sacrifice (people, +10%) or will alone. The chance is 45%, +10% for
each step taken with safeguards, −10% for each embraced without, +5% with a school of Abjuration or
Exorcism. It is never below 10% or above 90%. There are two outcomes:

- **Control (Ascendancy).** The art is mastered. Its spells are 20% cheaper still, its reflection
  is at 4.5× strength, and the courts respect the realm. The realm's land cannot be corrupted.
  Corruption and demon-ash are cleansed from it and from the land beside it.
- **Pawn.** The art masters the realm. Its spells are 35% cheaper still and its reflection is at 6×
  strength, but every other art costs 25% more and the courts fear the realm (−25 opinion,
  −10 legitimacy). The art makes demands: people given to it, towns made to serve it. **Corruption**
  starts at the school's seat and spreads through the realm's land. Each province corrupts slowly,
  and faster beside corrupted land. It reaches everything the realm conquers, and seeps up to 25
  across its borders. Corrupted land loses growth, happiness and farm output, but it feeds the
  pawn's art mana. Each art corrupts in its own way: Necromancy's grave-rot, Pyromancy's cinders,
  Druidism's strangling growth. Corruption heals once no pawn feeds it, faster with Exorcism.
- **The pawn's hunger.** A mastered realm must sustain the art that rules it, and the art feeds
  only on war and destruction. Its hunger (0 to 100, starting at 30) grows about 3 a month, more
  for a larger realm. It is fed by the dead of the realm's wars: 30 enemy dead for each point, the
  realm's own dead counting half. Each province conquered feeds it 10, and each town 20. Sated (25
  or less), its spells are another 10% cheaper. Restless (50 and up), it makes demands: people
  given to it, towns made to serve it. Starving (80 and up), it feeds on the realm every month:
  people taken, corruption deepened, legitimacy lost. At 100 it devours 15% of the largest army,
  shakes the capital and surges the corruption, then settles back to 70. Computer-run pawns that
  hunger keep fewer soldiers home, raise armies even when broke, and go to war sooner, with less of
  an edge, whatever they think of their neighbours.

Rival realms walk the paths too. Their choices are drawn on their own random stream (`arcana`), so
the other events of the world are unchanged. Older saves open the paths of the arts they already hold.

## The strategic spellbook (ASP-2)

Magic is now a set of verbs, not just a column of bonuses. Each art of magic your scholars master opens a **spell**: something you cast on a place or an army on the map. Open the **Spellbook** (Knowledge window, key **Q**), press **Cast…** and click a target; or right-click a town or an army and pick a spell from the menu. The hover tip says what the spell will do there, or why it can't.

Spells cost **mana crystals** (from crystal works, after Crystal lore). The two necromantic spells also cost **soul essence**. The casters must rest between castings (a cooldown per spell).

| Spell | Art | Cost | Target | Effect |
|---|---|---|---|---|
| Verdant Renewal | Grove rites | 60 mana | your town | its farms yield 30% more for a year |
| Summon Rain | Stormcalling | 90 mana | any land | ends the drought in the river basin; the land's runoff doubles for half a year |
| Divine Restoration | Liturgy | 50 mana | your town | +15 stability, +6 happiness for half a year |
| Farsight | Crystal lore | 40 mana | anywhere | the province is surveyed, its neighbours come into view |
| Greater Ward | Warding circles | 120 mana | your town | for two years, hostile spells on the town, or on armies standing in it, are turned aside |
| Veil of Shadows | Veil studies | 80 mana | your army | for three months, rival realms cannot see the army |
| Arcane Gateway | Arcane theory | 150 mana | your army, then your town | the army steps through to the town at once |
| Raise the Fallen | Reanimation | 30 mana + 20 essence | your army on a recent battlefield | a quarter of the fallen rise and join it |
| Firestorm | Elemental binding | 140 mana | an enemy army in reach | an eighth of it burns, its morale drops by 20 |
| Blight | Death lore | 100 mana + 10 essence | an enemy town | its farms yield 40% less for a year |

**Counterplay.** Greater Ward turns aside Firestorm and Blight. Read the Entrails tears a Veil of Shadows. Veiled armies are hidden from rival AI and from the map. Rival realms cast too: they renew fields, restore stability, ward their towns and burn armies at war with them.

### Haruspicy: gut magic

The oldest magic does not need crystals at all. Its seers, the **haruspices**, read the future in the guts of sacrificed beasts, so their spells cost **food** (the beasts of the sacrifice) and no mana at all. **Haruspicy** (supernatural, needs Systematic inquiry and Horse breeding) opens the first two spells. The forbidden **Blood augury** (needs Haruspicy and Death lore) opens the third, and makes good omens more likely.

| Spell | Art | Cost | Target | Effect |
|---|---|---|---|---|
| Read the Entrails | Haruspicy | 4,000 food | land you know | every province within two steps is surveyed, and the armies there are laid bare. A Veil of Shadows over them is torn |
| Omen of Battle | Haruspicy | 3,000 food | your army | two times in three the omen is good (85% with Blood augury): +15 morale, and for two months +40 scouting in battle, so the army sees ambushes coming. Otherwise the omen is ill: −10 morale. One omen at a time |
| The Great Sacrifice | Blood augury | the lives of 1 in 50 of a town (300 to 2,000) | your town | soul essence and mana from the dead, and a good omen for every army you have. The town loses 25 stability and is miserable (−8 happiness) for a year. Every court that knows the town hears of it, and every other realm thinks less of you for three years (−20, or −35 for those that know Liturgy) |

**The altar tithe.** Gut magic is fuelled from the fields. With Haruspicy known, the Spellbook lets you give the altars **5, 10 or 20% of every harvest**. Each month that share of the food your farms grow is slaughtered at the altars, and the haruspices turn it into **mana crystals** (300 food for each, or a quarter more with Blood augury). A young realm can fuel its whole spellbook this way without a single crystal mine, but the granaries pay: a tenth of a starting realm's harvest (about 4,000 food a month) gives about 13 mana. The tithe appears in the ledger as *altars*. Rival courts feed their altars only from full granaries.

Rival courts at war sacrifice before their armies march. Omens show under *Magic at work* in the Spellbook, and the sacrifices leave smoke over the altar on the map.

### Pyromancy: fire fed with timber

Pyromancers burn **wood** instead of mana crystals. A **Drakari** court, born of fire, needs a quarter less, and sets the land alight by accident only half as often. **Pyromancy** (supernatural; needs Systematic inquiry) opens the first two spells. **Inferno lore** (needs Pyromancy and Elemental binding) opens the great fires.

| Spell | Art | Timber | Target | Effect |
|---|---|---|---|---|
| Read the Flames | Pyromancy | 30 | any province of another realm | the old art of fire-reading. You get a report on that realm: its armies and their strength (now on your map), how many of its soldiers stand at your border, what its scholars study, its wars, and what it thinks of you. If it hates you and its hosts gather at your border, the flames warn you to expect war. The report stays in the Spellbook |
| Scorched Earth | Pyromancy | 50 | a province of yours | burn your own fields ahead of the invader. For a year every army at war with you there starves, losing 4% of its soldiers and 8 morale a month. Your own farms there yield 60% less |
| Wall of Fire | Inferno lore | 80 | a province on or beside your land or an army of yours | for two months no army at war with you can march into it. Enemies already inside lose a twentieth of their soldiers |
| Conflagration | Inferno lore | 100 | an enemy town at war | 3% of its people die, it loses 15 stability, its farms yield 40% less for half a year, and a wildfire starts around it |

**Wildfire: the price of fire.** Fire spells can set the land alight: forest most readily, then open plains and hills. Marsh, mountains and tundra never burn. A drought doubles the chance, and land under called rain never burns. A wildfire burns for two to four months. While it burns, farms in the province yield 30% less, forest camps 50% less, its people are unhappy, and armies there lose men. Each month it may leap to the land next door, across borders and into your own realm. **Summon Rain** puts out every fire in the province and around it. Burnt land cannot burn again for two years. Rival courts burn their fields under an invader, and set enemy towns ablaze.

### Cryomancy: frost that answers freely in the cold

Frost costs mana, but in winter (December to February), or cast on tundra or mountains, it **costs nothing**. **Cryomancy** (supernatural; needs Systematic inquiry) opens the first three spells. **Deep winter** (needs Cryomancy and Stormcalling) opens the last.

| Spell | Art | Mana | Target | Effect |
|---|---|---|---|---|
| Frostbite | Cryomancy | 60 | an enemy army in reach | a tenth of its soldiers freeze, it loses 10 morale, and it is locked in ice for a month: it cannot march. Frost also puts out a wildfire where it falls |
| Ice Road | Cryomancy | 40 | an army of yours | for two months it marches twice as fast over frozen ground |
| Winter Stores | Cryomancy | 50 | a town of yours | for a year your food spoils only a quarter as fast |
| Deep Winter | Deep winter | 160 | an enemy town at war | four months of winter fall on it and the enemy land around it. Farms there yield half, the people are unhappy, the town loses 10 stability, and armies not your own lose 3% of their soldiers and 5 morale a month. Fires go out |

**Killing frost: the price of cold.** Frostbite and Deep Winter can send a killing frost onto the fields next door, whoever owns them, your own included: each has about a one-in-three chance of a quarter less harvest for three months. Rival courts lock invaders in ice, call winter down on enemy towns, and frost their granaries when they hold great stores.

### Arcane: the scholar's magic

The Arcane school is magic learned from books, not bargained for. Its spells **undo and steal other magic**, and turn mana into knowledge. They cost mana crystals, but **less with every mage your realm trains** in its libraries and academies: 1% for every 10 trained mages beyond the first hundred, at most 40% (`arcane.js`). The Spellbook shows your trained mages and the discount. **Arcane theory** (needs Ruin lore) opens the first two spells. **Spellweaving** (needs Arcane theory and Crystal lore) opens the last two.

| Spell | Art | Mana | Target | Effect |
|---|---|---|---|---|
| Dispel | Arcane theory | 70 | a province you know | another realm's Greater Ward, Deep Winter or Wall of Fire there ends; enemy armies there lose their Veil of Shadows; your own armies there are freed from the ice |
| Arcane Insight | Arcane theory | 100 | a town of yours with a library or academy | research work in every field: 25, plus 1 for every 10 trained mages beyond the first hundred (at most 120) |
| Siphon | Spellweaving | 60 | an enemy town at war | two fifths of that realm's mana crystals (at most 400) pass into your stores |
| Unweave | Spellweaving | 150 | an enemy town at war | for four months that court can cast no spell at all, and its veiled armies are seen |

A ward turns Siphon and Unweave aside, so a careful mage Dispels the ward first. Rival courts dispel hostile magic laid on their land, drain foes with full crystal stores, silence enemy courts that cast, and study with spare mana.

### Fortune: the favour of gods and green things

**Fortune** is a realm stat (0 to 30) that only divine and druidic magic raise. It never decides anything by itself. It tilts dice the game already throws, always in the realm's favour (`fortune.js`).

| Source | Fortune |
|---|---|
| Liturgy of the answered prayer, Consecration | +5 each |
| Sacred orders | +3 |
| Exorcism | +2 |
| Grove rites, Heartwood pact | +5 each |
| Living timber | +3 |
| A priest or druid ruler | +3 |

| Where it shows | At Fortune 30 |
|---|---|
| Battle: the day's chance roll leans your way | about +3% strength on an average day |
| A beaten commander falls wounded | 60% less often |
| Risky event choices come good | +30 points (at most 95%) |
| Expedition checks (d20) | +1 per 10 Fortune |
| Finds along an expedition's way | +15 points |
| Omen of Battle is good | +30 points (at most 95%) |
| Wildfire and killing frost reach your land | 60% less often |

Divine realms tend to collect it from their orders and consecrated ground, druidic realms from their groves; a realm that studies both reaches the cap. The Spellbook shows your Fortune, what it does and where it comes from.

### Demonology: pacts beyond the Veil

Some courts bargain with what lives past the Veil. **Rift lore** (supernatural; needs Veil studies) lets your realm swear a **pact** with one of three demon lords. You make the pact in the Spellbook. The lord grants a gift for as long as the pact holds:

| Demon lord | Gift |
|---|---|
| Vorzhul, the Cinder King | +10% combat strength |
| Ysmera of the Thousand Whispers | +12% taxes, and your agents' work goes easier |
| Gharoth, the Hungering Deep | 15 soul essence every month (but 4% slower growth) |

The pact opens **brimfire**: spells that cost no mana crystals at all. Each one adds **debt** to your patron instead.

| Spell | Debt | Target | Effect |
|---|---|---|---|
| Brimfire | 10 | an enemy army at war, within reach | a sixth of it burns and its morale drops by 25. The land where it falls turns **ashen** |
| Open the Vessels | 15 | your army | a fifth of its soldiers let a demon in and become **Possessed** |
| Whispers in the Dark | 8 | an enemy town at war | −30 stability, and −6 happiness for half a year |

**The Possessed** are a new kind of regiment (family *Infernal*). They hit hard with burning blows and know no fear, but holy (radiant) damage burns them. Possessed soldiers can also be recruited (gold and a little soul essence). Every Possessed soldier adds debt each month (1 for every 400).

**The patron collects.** From 30 debt, each month there is a chance (debt ÷ 250) that the patron takes something, and the debt eases by 12. It may take soldiers, who vanish from your largest army. It may possess a town, which loses 20 stability. Or it may turn the fields around a town to ash. **At 100 debt the Veil tears**: a **demon rift** opens in one of your towns, the most ashen first. It raids the land around like any lair, spreads, and burns the land. Clear it with an army. You can pay the debt down in the Spellbook with **soul essence** (2 for each point) or **gold** (12 for each). You can also **renounce** the pact: you lose the gift and 10 legitimacy, and no demon lord will answer you for ten years. If you owe more than 20 when you renounce, the patron takes its due as a rift.

**Ashen land.** Brimfire and rifts scorch the land (0–100, shown as drifting ash on the map and in the province survey). Ashen farms yield less (0.6% less for each point), and the people there are miserable, so they move away. Deep ash (40+) spreads to the land around. Without a source it heals by a point a month.

**The world's answer.** Every other court thinks less of a demon-sworn realm (−15, or −30 for realms that know Liturgy or Exorcism). **Exorcism** (supernatural; needs Liturgy and Warding circles) heals ashen land three times as fast, and opens two spells:
- **Cleanse the Taint** (60 mana): the ash of a province and the land around it falls, and a rift there is driven back to half its strength.
- **Banish** (80 mana): every Possessed soldier in an enemy army falls.

Greater Ward turns aside Brimfire and Whispers. Rival courts at war may swear pacts. They pay their patrons down when the debt runs high, and their exorcists cleanse their own ashen land.

## Great works and doom weapons (ASP-3)

Some works take years, and the whole world watches them. Open **Great works** (Economy window, key **V**), or right-click one of your towns, to begin one. A great work is raised in three stages in a town or larger. Beginning each stage costs goods, and every month of building costs more. The month does not count while the town is occupied or besieged, while the realm cannot pay, or while inspectors are on the site. The work in hand shows in the outliner with the months still to go. Your builders raise one great work at a time, and you can give one up for half the stone and timber laid down.

**Wonders of the world** exist once. Realms may race for the same wonder: the first to finish holds it, and the rivals' builders lay down their tools. A wonder gives its holder a lasting bonus and a good name abroad. Whoever takes its town takes the wonder.

| Wonder | Art | Site | Holding it |
|---|---|---|---|
| The Great Library | Public archives | a town with a library | +3 research a month, +3 opinion abroad |
| The Beacon of the Straits | Navigation | a coastal town | +4 gold per port, −20% survey time |
| The Garden Terraces | Irrigation | any town | +8% growth, +2 happiness |
| The Long Wall | Fortification | a town with walls | +20% defence, −5% army upkeep |
| The Sanctum of the Dawn | Consecration | a town with a temple | +10 legitimacy, +1 unity, +2 happiness |
| The World Tree | Heartwood pact | any town | +4% growth, +15% farms, +30% groves |
| The Grand Exchange | Guild charters | a town with a market hall | +10% tax, +20% markets |

**Doom weapons** are a different matter.

| Doom weapon | Arts | Strike (on a province of a realm at war with you; 3-year recharge; one doom weapon to a realm) |
|---|---|---|
| The Storm Engine | Stormcalling + Enchanted machinery | 250 mana: a fifth of the soldiers there fall; the town loses a twentieth of its people and a building |
| The Sun Lance | Elemental binding + Arcane theory | 300 mana: walls and two buildings destroyed, a twelfth of the people and a third of the soldiers burn |
| The Plague Spire | Death lore + Soul binding | 200 mana + 40 essence: an eighth of the people die, and a sixteenth in every province around, whoever holds them; the fields fail for a year; the dead feed the spire with essence |

How the world answers a doom weapon:

- **While it is young.** The first stage can be hidden: only courts that have surveyed the site know of it.
- **From the second stage.** Every court knows, and they **demand that it stop**. For the player this is a decision:
  - **Stand down.** The work is dismantled, with half its stone and timber returned. The courts think better of you for five years.
  - **Admit inspectors.** A year without progress, during which the courts' anger halves. This can be chosen only once.
  - **Refuse.** Courts that hate you impose **sanctions**: their trade routes with you are cut, and no new route can be signed for five years.
- **Coalitions.** Courts that hate a defiant or finished doom weapon join wars against its holder. They may also declare a war of their own aimed at the site, wherever it stands, without needing a shared border.
- **Using it.** Unleash a finished weapon from the Great works tab, which gives a map targeting tool, or right-click an enemy province. Every court remembers it (−40 opinion, fading over five years).
- **Wards and capture.** A Greater Ward (ASP-2) takes half the blow. Whoever takes the weapon's town takes the weapon.

Rival courts raise works of their own, answer the courts' demands by weighing the world's strength against their own, and use their weapons in war. Wonders and doom weapons are marked on the map (♜, ✸), dimmed while still being built.

## Free peoples (ASP-4)

Between the realms live peoples who answer to no crown. A new world places about one for every twenty provinces (at most one and a half per realm), at least three provinces from any capital, in land that suits them. Older saves gain them on loading. Each people lives in one unclaimed province that no court may claim while they live there. Their badge on the map takes their patron's colour, and they are listed in **Free peoples** (Diplomacy window, key **F**). Right-click their land for what you can do.

| People | Where | Their patron gains |
|---|---|---|
| Free city | anywhere | +5% tax, 8 gold a month |
| Mercenary company | anywhere | +5 recruit experience; friends (30+ favour) may hire 600 trained soldiers for 180 gold, once a year |
| Druid circle | forest, marsh | +3% growth, +5% farms, 2 mana a month |
| Mountain hold | mountains, hills | +10% mines, 6 metal and 4 stone a month |
| Nomad horde | plains, desert, tundra | −8% march time, 4 horses a month; **raids** the towns of courts that have not won them over |
| Wizards' tower | anywhere | +1 research a month, 4 mana a month |
| Pirate haven | coast | +2 gold per port, 4 gold a month; **raids** ports within three provinces |

**Winning their favour.** Each court has a favour score from 0 to 100 with each people.

- **Raising it.** Favour grows by sending **envoys and gifts** (60 gold for +10, at most every three months) and by **answering their requests**. Every year or two a people asks for goods it lacks, such as gold, timber, stone, food, equipment, goods or mana. The first court to give them gets +25.
- **Neighbours.** Living beside them adds a little each month.
- **Fading.** Favour fades by 1 a month.

**Their patron.** The court with 50+ favour that leads the next by 10 is their **patron**: it gets their bonus and the goods they send. Courts can lose the patronage to a rival who works harder.

**Integration.** A patron with 80 favour whose land borders theirs may **ask them to join the realm** (100 Authority). Their province becomes a settlement of yours with all their people, a town if they are 5,000 or more.

**Subduing them.** An army of yours beside them or among them that outnumbers their fighters by a fifth can **subdue** them. It loses a third of their fighters' number in soldiers, a fifth of the people die, and the rest join you. Every court that was their friend (20+ favour) remembers it, at −15 opinion fading over ten years.

**Rival courts** court the peoples near them, answer their requests when they have goods to spare, hire mercenaries at war, and take them in when they can.

## The technology catalogue (ASP-5)

Knowledge now reaches well past the medieval: 24 new techniques carry the four fields into printing, banking, international law, steam, rail, flight, gunpowder and the late arts of the Supernatural. Fourteen of them are **milestones** (★): techniques that change how the realm is played, not only how much it yields.

| Milestone | What changes |
|---|---|
| Printing press | +1.5 research a field, and knowledge crosses borders a quarter faster both to and from you |
| Central banking | Loans 0.2% a month cheaper; the realm may owe 36 months of taxes, not 24 |
| International law | Two more treaties, +5 opinion; sanctions against you last a third less |
| Constitutional government | No succession crisis from a weak claim; +10 legitimacy, +3 happiness |
| Epidemiology | +3% growth; plague (a Plague Spire's breath included) kills half as many (the Murrik lose half again) |
| Gunpowder | Sieges 40% faster, +6% combat, +10% garrisons; Musketeers without manufactories |
| Steam power / Rail transport | Manufactories, mines and collieries yield more; armies march 25% faster by rail |
| Aeronautics | Surveys 40% faster; every season airships chart land beyond your maps |
| Ritual architecture | Great works rise a third faster |
| Spatial manipulation | Armies march 20% faster; the Arcane Gateway recharges in half the time |
| Planar summoning | The spell **Summon the Host**: an army's morale restored and +25 experience |
| Mastery of mortality | Rulers live a third longer |
| Reality weaving | The spell **Weave the Land**: a town's farms +25% for good, curses on its fields undone |

The Council of Knowledge also shows:

- **Unlock previews.** Each offer and project lists what it opens: buildings, methods, formations, spells, wonders and doom weapons, and the study it leads on to.
- **The study ahead.** Each field has a fold-out list of the techniques your scholars can see but not yet study, with what each still needs. Hidden branches stay hidden; only their number is shown.
- **The research wish list.** Pin up to three techniques with ☆. When a field draws its next offer, a wish, or the next step on the road to one, is offered first. A wish leaves the list once learned.

Reaching a milestone is public news. Rival courts set their own hearts on a milestone that suits their path, and their scholars pursue the road to it.

## Military identity (ASP-6)

Armies now look like the realm that raised them. Nineteen new formations bring the roster to **38 living archetypes** (40 with batteries and the raised dead), across six military styles:

| Style | New formations (technique) |
|---|---|
| Conventional | Royal guards (imperial administration), horse archers (longbows) |
| Industrial | Grenadiers (gunpowder), riflemen and steam armour (steam power), clockwork constructs (automata), aerial warships (aeronautics) |
| Deathly | Wraiths and death knights (soul binding), bone colossi (mastery of mortality) |
| Verdant | Druids (herbalism), beast riders (biomancy), giant beetles (heartwood pact), treants (living timber) |
| Arcane | Spellblades (magical metallurgy), elementals (elemental binding) |
| Faith | Templars (sacred orders), paladins (consecration), war priests (liturgy) |

Each fights by the same battle model as the old roster: wraiths shrug off arrows and blades but holy light unmakes them, beast riders need no horses, treants dread fire, constructs need no bread. AI realms field the specials of their own path. Formations that draw mana or essence go home (mages, spellblades) or come apart (the rest) when the stores run dry.

**Regiments of renown.** Every army keeps a record: battles, victories, defeats, towns stormed, wars fought. After three victories or six battles it earns a name (“The Iron Serpents”), with words chosen by the realm's path. It also wins up to six battle honours (“Defenders of Ashford”, “Stormers of Highmere”, “Veterans of the War of …”) and distinctions that make it fight better:

| Distinction | Earned by | Effect |
|---|---|---|
| Disciplined | 5 battles | +4% quality |
| Elite | 8 victories | +6% quality |
| Siege veterans | 2 towns stormed | +20% siege craft |
| Resistant to supernatural fear | 2 battles against the dead or the arcane | +3% quality |
| Unbroken | Surviving 3 defeats | +2% quality |

A regiment split from a named army keeps its honours. When a named regiment is disbanded or destroyed, it goes into the **Hall of renown** in the Military window.

**Regiment designer.** In the Military window, set a pattern for each formation you field:

- **Armour:** light (faster, harder to hit, cheaper), standard, or heavy (+15% armour, slower, 1.5× the equipment).
- **Enchantment:** enchanted (magical metallurgy: an arcane edge that bites through armour, paid in mana), blessed (liturgy: holy fire, and resistance to necrotic and psychic harm, paid in goods), or warded (warding circles: a barrier and resistance to spells, paid in mana).

The designer shows offence, protection and mobility before you adopt a pattern, along with what it costs to raise and keep. Every regiment of that formation is then raised and fought in the pattern; in a straight fight, heavy spearmen lose about a sixth fewer men. Rival courts pick patterns each year to suit their path and their foes: blessed arms against the dead, wards against mages.

## Unions, royal blood and congresses (ASP-7)

Diplomacy is now a real alternative to conquest. Every form of political integration is a standing **union**: an accord of clauses, run on the same war rules, ledgers and breach rules as any treaty. A union lasts until it is ended or broken.

| Union | Clauses | What it does |
|---|---|---|
| Defensive alliance | protection, non-aggression | Two to six equals defend each other |
| Trade league | preferential trade, non-aggression | +3% taxes for each other member (at most +12%) |
| Protectorate | guarantee, ward | The protector shields a small court (+3 legitimacy); the ward is calmer (+2 happiness) but makes no war without leave |
| Tributary | tribute, non-aggression | About a tenth of the subordinate's taxes a year; it keeps its own government |
| Vassal kingdom | fealty, guarantee | A levy on the vassal's taxes; its armies march in the overlord's wars, both attack and defence; no treaties of its own |
| Federation | protection, non-aggression, passage, research, trade | Three to eight equals. A federal council votes each year on a common policy (common defence, open markets or a joint academy) under a rotating presidency |
| Religious communion | shared faith, non-aggression, no raised dead | For devout courts: +3 happiness, +5 legitimacy |
| Arcane concord | concord, research | For courts with spells: spells cost a fifth less mana |
| Imperial confederation | imperial authority, protection | Members acknowledge an emperor (+Authority and legitimacy); members get +10% defence |
| Personal union | one crown, protection | One monarch for two realms (see below) |

Subordinate members (vassals, wards, tributaries, confederates, junior crowns) keep a **loyalty** toward the head. It drifts toward a target shown with its reasons: opinion, the balance of power, years in the union, the levy (light 10%, standard 20%, heavy 30%), whether the head defended them, and how often it dragged them into its own wars. A vassal whose loyalty falls below 20 renounces its fealty once it is at least 0.6× its overlord's strength; that is a breach every court sees. A vassal can join a union only alongside its overlord.

Vassalage can also be a **peace term**. The beaten realm swears fealty, priced at half the value of its settled land. The AI asks it of small realms that would lose little else.

**Royal marriages.** Betrothing the heir to a foreign court needs that court's consent (weighed like a treaty) and makes a 20-year **marriage alliance**. When the heir is crowned, the new monarch's children carry the blood of both houses: a **dynastic claim** on the other throne. Some peoples cannot have children together (humans, elves, orcs and halflings can; so can dwarves and gnomes, orcs and goblins, and humans, halflings and gnomes). For other pairs, the couple adopts a ward of the other house and designates it heir: a claim at half weight. Claims fade after 60 years.

If the other crown passes in crisis (legitimacy below 40), a claimant at least 0.8× as strong may take it in a **personal union**: one monarch wears both crowns, and the junior realm keeps its land but follows the head in war and treaties. A claim can also be pressed in war: a fealty demand made by a claimant gives a personal union. After 25 loyal years (70+), the head may **unite the crowns** for 100 Authority, after which no succession can part them.

**Congresses.** An international situation that reaches tension 60, with three or more courts involved, is brought before a congress. The weightiest court not under accusation convenes it in its capital, e.g. "The Congress of Brynheath". It votes for three months on up to three resolutions: the remedy, international inspections, and a defensive coalition. Each court votes from its stance and interests; the player votes in Diplomacy. A resolution carried by a majority of the votes cast takes effect through the situation itself:

- The subject is called on to comply. A two-thirds majority weighs on its answer.
- Inspectors are requested.
- The coalition is formed without its usual cost in Authority.

After three congresses, the courts found a standing **World Congress**, which convenes from tension 40.

## Faith and culture (ASP-8)

Faiths and cultures are carried by people, not by realms. Every town holds a mix of both, as shares that add up to one.

**Founding.** Each realm founds a faith that suits its people: a pantheon, an ancestor cult, a grove faith, war gods, a deep mother, a sky father, or the Pale Choir of the dead. Each realm also founds a culture of its own. The capital is the faith's holy site.

**Spread.** Faiths and cultures move four ways:
- **Conversion.** The established faith gains on the others in the realm's towns. A temple doubles the pace and a loyal holy order adds half again.
- **Neighbours.** Beliefs and customs cross the borders from the towns next door.
- **Migrants.** Journeys carry their town's faith and culture to wherever they settle.
- **Assimilation.** A town's culture drifts toward its realm's. Libraries and academies speed this, and so do people of the realm's own ancestry. Culture is not species: a human town in a dwarven realm takes on dwarvish ways while its people stay human.

**Religious policy.** Set in the Faith & culture tab (X, Population window). It can change at most once in five years.

| Policy | Conversion | Effects |
|---|---|---|
| Secular | none | Minorities at ease; the faith's tenets give nothing; +0.5 research, −5 legitimacy |
| Tolerant | slow | Little friction |
| Established | steady | Minorities −6 happiness, believers +1, +3 legitimacy |
| Zealous | fast | Minorities −14 happiness, believers +3, +5 legitimacy, +0.5 Unity, more piety |

**Tenets and traits.** A faith's tenets are real bonuses: charity, pilgrimage, ancestors, sacred craft, stewardship, holy war, mysteries, scripture, asceticism and commerce. Every twenty years a culture gains a trait from its realm's history: seafaring, martial, monumental, learned, mercantile, pastoral, pious or arcane.

**Unease.** Towns with cultures the court has not accepted are unhappy. Accepting a culture costs 50 Authority, and a court may accept at most two. To establish another faith, at least 40% of the realm must hold it; it costs 100 Authority and 10 legitimacy.

**Between courts.**
- Courts of one faith think better of each other (+10). Unbelievers are judged by policy, down to −12 under zeal.
- A heresy, meaning a faith reformed from one's own, is worse.
- A court whose holy site is held by an unbeliever bears a grievance (−20).
- Pilgrims bring gold to whoever holds a holy site, on the ledger.
- A realm's faith and culture spreading abroad become religious and cultural influence.
- A secular court joins no religious communion.

**Reformations and prophets.**
- After thirty years a court may break with a faith headed by another court. The reformation founds a new church that keeps one tenet and finds another, and half the faithful follow.
- In unhappy towns, prophets arise and found new faiths.

The AI establishes the faith most of its realm holds, accepts large minorities, breaks with the faith of an enemy head, and sets its policy by its path and the realm's faiths.

**On the map.** The **Faith** and **Culture** map modes colour each town by its majority, with stripes where a second faith or culture holds a quarter. The province panel lists both.

## The living map (ASP-9)

The map shows what a realm has become, drawn from state the simulation already keeps.

**Towns.** As villages grow into great cities, more houses crowd in and a hall rises at the centre. Buildings show too:
- **Walls:** a ring with towers and a south gate, or a stone circle around the marker when zoomed out.
- **Temple:** a spire.
- **Library or academy:** a dome.
- **Factories and collieries:** chimneys and drifting smoke, with a plume over the town from afar.
- **Grove:** a sacred tree.
- **Ossuary:** a tomb.
- **Crystal works:** a glowing crystal.

Roofs take the colours of the realm's path: grey slate for the dead, moss for the Verdant, soot for industry.

**The land.** On the political map, industrial soot, the deathly blight and Verdant overgrowth tint surveyed land in proportion to their strength.

**Movement.**
- **Caravans:** carts in both partners' colours travel the open way between capitals joined by a trade agreement.
- **Travellers and refugees:** figures walk their journeys from town to town; refugees are marked in red.

**Magic.**
- **Ward:** a ring of runes turns over a warded town.
- **Rain:** falls over a province called to rain.
- **Spell effects on towns:** green motes rise from a renewed town, a gold halo hangs over a blessed one, and a miasma settles on a blighted one.
- **Lingering marks:** for six weeks after a spell, flames flicker where a firestorm fell, a gate shimmers at both ends of an Arcane Gateway, wisps rise where the dead were raised, and stars circle a summoned host.

**Great works.**
- **Under construction:** scaffolding beside the town grows with the work's progress, with a crane whose rope swings.
- **Finished wonders:** a golden tower stands beside the town.
- **Doom weapons:** a dark spire with a pulsing red aura.

**Armies.** A banner carries the mark of what the army mostly is:

| Mark | Army |
|---|---|
| ♞ | Horse |
| ➶ | Bows |
| ⚙ | Siege train |
| ☠ | The dead |
| ✦ | Battle mages |
| ✚ | Holy warriors |
| ❦ | Grove-kin |
| ⚒ | Constructs |
| ⇮ | Air |

A mostly-foot army shows its second arm when that arm is a third of it. Close in, a regiment's title is written under its banner.

## Ruler ambitions (ASP-10)

Each ruler brings a personal aim for the reign. Three are offered, drawn from three sources:
- **Who the ruler is.** A mage leans to libraries and secrets, a warrior to conquest, a priest to one faith, a bard to friends abroad, a ranger to the edges of the map.
- **What the realm has lived through.** A war lost in the last twenty years offers **revenge** on the victor. A province lost and held by another offers its **restoration**. A holy city in unbelieving hands offers a **crusade**.
- **What it can reach.** A technique within reach, a great work, a teeming realm, a full treasury, the long peace, or mastery of the art.

The court chooses within a year, or the first aim is taken; AI courts choose at once. Choose in the Government window's Realm tab; the outliner reminds you while the choice waits.

Each aim has a measure and a deadline, and every aim ends with the reign.
- **Fulfilled:** +12 legitimacy, +50 Authority, a deed in the chronicle, and an epithet the ruler keeps. Examples: Aldis the Scholar, Korrin the Great, Osric the Navigator, Elsbeth the Just.
- **Failed:** −5 legitimacy, and the aim is remembered as undone.

After an aim is fulfilled or failed, the ruler sets another four years later.

**Past reigns** lists each ruler with their epithet, the aims they took up and how each ended: the realm's history told as chapters.

## Hybrid techniques (ASP-11)

Twelve techniques sit where two fields meet. A realm that knows both parents sees the connection, and the hybrid appears among its discoveries ("Where two arts meet"). It is studied like any other discovery and is never offered in the ordinary way, so it rewards an unusual mix of learning.

| Hybrid | Parents |
|---|---|
| Living fields | Crop rotation + Grove rites |
| Miraculous healing | Field surgery + Liturgy of the answered prayer |
| The seeing web | Civil service + Crystal lore |
| Homunculi | Comparative anatomy + Magical metallurgy |
| Celestial rites | Astronomy + Leyline theory |
| Antimagic plate | Plate armour + Warding circles |
| Bone engines | Clockwork + Reanimation |
| Soul furnaces | Manufactories + Soul binding |
| Enchanted warships | Advanced shipbuilding + Stormcalling |
| Dragon forges | Blast furnaces + Dragon husbandry |
| Arcane artillery | Gunpowder + Elemental binding |
| Waygates | Mechanical principles + Spatial manipulation |

- **First in the world.** The first realm to master a hybrid is named in its chronicle, and every other court hears of it.
- **A realm of many arts.** Three hybrids or more give +0.5 Unity a month for the third and each one after it, and a chronicle entry.
- **Seeing what is near.** The Knowledge window's "Where the arts meet" lists hybrids mastered, hybrids open to study, and hybrids glimpsed (one parent known, the other in sight), with the realm that mastered each first.

## Regional governors and autonomy (ASP-12)

A large realm cannot be ruled from one hall. Each province is ruled from its nearest seat: the capital, or a regional capital. Distance is counted in steps through the realm's own land. Beyond 2 steps, every further step costs −8 control (up to −32) and −2 mood for its towns (up to −6). An exclave counts as far away.

- **Regional capitals.** A realm of 8+ provinces may raise one regional capital per 6 provinces, for 150 gold and 40 Authority. The seat must be a town at least 3 steps from the capital and from every other seat. It then rules the provinces nearer to it than to any other seat. Regions are in the Government window's **Regions** tab (Z).
- **Governors.** Each region may have a governor, chosen from three candidates for 40 gold and 10 Authority.
  - Ability (1–5) raises or lowers control and taxes around an average of 2.5.
  - Ambition (1–5) makes the governor's power grow and loyalty thin.
  - A governor is paid 2 gold a month plus 1 per point of ability. Unpaid, loyalty slips.
- **Autonomy.** The crown sets each region's autonomy:

  | Level | Taxes | Control | Mood |
  |---|---|---|---|
  | Direct rule | 0 | 0 | 0 |
  | Chartered | −15% | +10 | +2 |
  | Self-rule | −35% | +20 | +4 |

  Higher autonomy also makes the region more content, and the governor's power grows faster. Taking rights back costs 25 Authority and 20 loyalty.
- **What a region wants.** A region's interest comes from what it is, and whether it is met moves its contentment, which feeds the governor's loyalty:
  - a land of another faith wants tolerance;
  - a border march wants protection: an army of the crown within it, or five years of peace;
  - a port wants peace;
  - farmland wants a light hand.
- **Ambitious governors.**
  - **Overmighty.** A governor with 60+ power and loyalty under 35 withholds half the region's taxes. When the ruler dies, the governor claims the throne, and takes it if that power exceeds the realm's legitimacy. The chronicle remembers the usurpation.
  - **Dismissal.** An overmighty governor refuses dismissal.
  - **Revolt.** Under 15 loyalty the governor rises in revolt: the region pays nothing and slips from the crown's hold. The crown may concede self-rule (gold and −5 legitimacy), or bring 30 soldiers per point of power to the seat and arrest the governor.
  - **Secession.** A revolt left for three years ends in secession. The seat becomes a free city, which the realm can win back by favour or by force (see Minor peoples).
- **Honour at court.** Honouring a governor once a year (gold) buys +15 loyalty.
- **AI courts.** AI courts raise regions where their land is most remote, appoint able governors, honour wavering ones, grant autonomy to discontented regions, and arrest or concede when a governor rises.

## War aims (WAR-AIM)

Every declaration names what the war is for, chosen from the dispute itself, and the aim shapes the peace:

| Aim | When | At the peace |
|---|---|---|
| Claim | always | the objective costs a quarter less to demand |
| Reclaim | the objective was yours before | half the Authority to declare; the objective costs half to demand |
| Tribute | always | an imposed accord: a yearly payment (12 gold per town, 30–240) for ten years |
| Restriction | they raise the dead and you do not | an imposed accord forbidding them ever to raise the dead |
| Subjugation | a realm of at most four towns, answering to no one | fealty costs a third less to demand |
| Humiliation | always | an imposed accord admitting your inspectors for ten years; their legitimacy −15 |

The accords are the ordinary clause accords (payment, forbid, inspections), marked as imposed: leaving one early is a breach every court sees. In a war whose aim is not land, demanding land is overreach (×1.25). A leader who ends the war with the aim met gains legitimacy (+5) and unity (+30); one who comes home without it loses legitimacy (−5). The war card shows the aim, and the peace table offers it as a term. AI courts choose aims from their grievances (reclaim lost land, restrain the dead-raisers, bind small neighbours, tribute when the reign seeks treasure) and ask for the aim first.

## Capabilities (CAP-01)

One rule layer decides what a person, and so a company, can do at all. There are thirteen capabilities: Combat, Endurance, Investigation, Arcane, Spiritual, Natural, Engineering, Infiltration, Diplomacy, Survival, Medicine, Perception and (since VOY-01) Seafaring. Each comes from a class (one's own, or a second calling trained to 4), a talent, a background trait, or, for the few that aptitude can supply, a high attribute — a clever warrior (INT 14) can investigate, but only a mage, warlock or the like (or the arcane-sensitive) detects magic.

- **Ruins.** Mechanisms need Engineering, locks and traps Infiltration, inscriptions Investigation, talking a way past Diplomacy, and the old rites Natural or Spiritual. A missing capability closes the option instead of lowering the odds, and only a member who has it may attempt it. Every node keeps one way open to anyone (force, clear, advance, fight), so no company is shut out of a site, only out of its better ways in. A party without Arcane or Perception is not warned that forcing a door will rouse the guardian.
- **Operations.** Covert entry and rescues need Infiltration, intelligence needs Investigation, sabotage Engineering, secret talks Diplomacy, and stealing knowledge the capability of its field (Engineering, Arcane, Natural or Investigation), among the members who go.
- **Screens.** Each company shows its capabilities, lit or dark, with who provides each; each adventurer lists what they can do; each hall candidate shows what they would bring to each company. AI courts hire for the capabilities they lack.

## Mortal companies (GEN-01)

Adventurers grow old. Each people has its own span (humans grow old at about 55 and rarely pass 90; dwarves 170 and 260; elves 450 and 700; goblins 38 and 65), so an elf can serve through generations of human companions. Past old age, Strength, Dexterity and Stamina decline a little each year while Intelligence, Wisdom, Charisma and every skill remain. Each January the old may die in their beds — never in a ruin or a foreign cell — and at the greatest age death is certain. A death is noted in the company's history and roll, and the place stands open.

- **Retire to teach.** A veteran (level 4) or anyone past old age may retire. A retired mentor keeps no active place (at most two per company) and each month teaches the younger members at home, until they are within a level of their teacher.
- **Traits.** Besides a personality (which shapes friendships), every adventurer has a background trait with a plain effect: Observant, Patient, Inventive, Hardy, Nimble, Silver-tongued, Deceitful, Ambitious, Arcane-sensitive or Wayfarer. A grave wound may leave a lasting mark: Scarred, One-eyed or Lame. Effects apply only in the context they name, and show in each check's itemised modifiers.
- **Company purses.** Treasure belongs to the company that found it: sold, a third goes to the crown and the rest to the company's purse (unsold, the company sells it within the year). A relic also belongs to its finders; the crown has the first right to buy it (400 gold, moved to the purse) and until then studies it under licence, at a quarter more. A company pays its own members' wages from its purse and may hire from it, straight into its ranks.
- **The hall.** Candidates wait up to two years instead of being redrawn each December; new ones fill the empty places.
- **Memory.** A company whose last member is gone stays in the record as fallen; the Companies screen lists the retired and the remembered dead.
- **AI.** Rival courts retire their old to teach, buy relics when the treasury allows, and let full purses hire for themselves.

## Voyages (VOY-01)

Companies go to sea. A voyage sails from one of the realm's harbour towns on a chartered ship (40 gold, plus the party's provisions), along a route of sea zones the realm has charted. It is an expedition like a ruin: a fixed series of obstacles, each an ordinary check with three or more ways through, gated by capabilities, and one way always open to anyone with nerve.

- **Seafaring**, a thirteenth capability: rangers, rogues and shamans, the Wayfarer trait, and lizardfolk, who are born to the water. A seafarer aboard sails 15% faster, gives +1 to the party's other checks at sea, and opens the sea's better ways through.
- **The sea's obstacles** (on wreck and isle voyages). Near water: a storm, a calm, fog over the shoals, fever aboard, pirates. The open ocean: also a beast beneath the hull and drifting ice. One obstacle on a near voyage, two on the open ocean, drawn when the voyage sets out. Storm: ride it out (anyone), run before it (Seafaring) or rig storm canvas (Engineering). Pirates: outrun (Seafaring), parley (Diplomacy) or fight (anyone; it can kill).
- **Chart new water: the surveyors' work.** Charting a sea works like surveying land. Select a sea (or right-click it) and send the surveyors: they walk to the best port, sail the charted route out, chart the sea and sail back. There are no checks and no choices, only time: the route both ways plus a survey's days (half again on the open ocean). Its far coasts become known (so surveyors can explore them and fleets can sail there), its wrecks are found, and an open-ocean sea shows the far isles that lie beyond it. The first realm to chart a sea gains 15 Unity. Companies no longer chart; they go where a chart has shown the way.
- **Dive a wreck.** Each world has a few ancient wrecks (rare or epic treasure; half carry a sealed chart to a far isle). A sea battle that sinks two or more ships leaves its hulls as a wreck both sides know of (12 gold of salvage a ship). Diving needs a diving bell (Engineering), bound air (Arcane), or lungs (anyone).
- **Sail for a far isle** (needs Navigation). Past the edge of the map, 18 days out: make landfall (parley, scout by night, or land in force), then meet what the isle holds. A spice isle: found a trading post (6 gold a month to the crown for ten years, while no other realm holds it) or fill the hold. A drowned temple: take the Tide-Idol (a relic, the company's until the crown buys it, and Tide lore to research at half cost), copy its tide-tables, or leave an offering. Castaways: bring 240 of them home to the capital, or leave them well found (+5 legitimacy). A beast isle: gather its shed scales, or hunt it (or bind it asleep) for its hoard.
- **Finds belong to the company** that made them, as in the ruins: sold, two thirds to its purse and a third to the crown.
- **Ruins over the water.** A ruin no road reaches (on an island, or cut off) is now reached by ship from a port with a charted way to its shore, instead of by an impossible walk.
- **The world.** The far isles (two to six, one of each kind before any repeats) and the ancient wrecks are placed from their own seed when the world is made, and for older saves, so nothing else in a world changes.
- **AI.** Land comes first: rival surveyors take ship to chart a sea (the open ocean first) once the land in reach is surveyed, or when another group is already at work on land. Rival courts with 180 gold to spare send one voyage at a time with a free company, wrecks and far isles in turn once they know Navigation. Over three worlds and thirty years: 162 seas charted by surveyors, 16 wreck dives and 3 landfalls on far isles, with no invalid states.
- **Screens.** On the Companies screen (key C): *Send to sea* on a free company (a wreck or an isle, a destination, a pace), voyages under way, and *The sea*: your charts (★ where you were first), known wrecks and far isles, and your trading posts. A voyage awaiting orders opens its pop-up and an alert, like a ruin.

## Voyages that ask something of you (VOY-02)

Each sea has a character of its own: one danger a ship meets there, drawn from the sea's own seed (inner seas: storm, calm, fog, fever or raiders; open ocean: storm, fog, fever, a beast or ice). A voyage meets the dangers of its route, not a random draw: the goal sea's danger, and on a far voyage another from the ocean before the far isle or a sea passed on the way.

- **Threats and counters.** The voyage form lists the threats on the route and the goal, with the capabilities that open the better way through each. Green means someone aboard has one, red means only the hard way is left. A heading shows "N of M covered". Water the realm has not charted shows as *unknown waters*. The voyage meets exactly what the planner showed.
- **Posts aboard.** There are four posts, one per member, filled with the best-suited people by default and changeable in the form:
  - *Navigator* (needs Seafaring): sails 15% faster, gives +1 on Seafaring checks, and can thread the narrows.
  - *Lookout* (needs Perception): +1 against the sea's obstacles, +2 against fog, ice, raiders and beasts.
  - *Quartermaster* (anyone): 15 more days of stores; waiting and rowing cost half.
  - *Surgeon* (needs Medicine): +2 against fever, and once a voyage turns a grave wound into a light one.

  A post falls empty if its holder is gravely hurt or left behind.
- **Hard choices.** About a third of inner-sea voyages and three in five far ones meet one, hidden until it comes:
  - *the singing rocks*: listen, and learn of a far isle or old wreck, sometimes coming away siren-touched (+1 Intelligence, −1 Wisdom checks); or bleed at the ropes. Or stop your ears and row.
  - *between the cliff and the whirlpool*: a certain loss, an even gamble, or, with a navigator, threading the narrows.
  - *the lotus shore*: rest and resupply, but a cheerful or curious member may stay behind and come home one to three years later.
  - *the sun's cattle*: offered when stores run low. Eating them curses the company at sea for three years.
  - *a name across the water*: after a slain beast. A boast brings Unity and legitimacy, but for ten years every far voyage meets a beast, which fights harder.

AI captains use the same posts and make the same choices.

## Living geography (LGS-01, prototype)

Each province's land is described at three scales. The aim is that a place is worth understanding before it is worth taking.

| Scale | What it is | Example |
|---|---|---|
| Environmental family | the climate a province shares with its neighbours (12 families) | Arid deserts |
| Environmental region | a named, contiguous stretch of one family | The Southern Sand Sea |
| Local biome | what the province is within its family (30 biomes) | Salt flats |

**How the land is generated.** Continuous data comes first (elevation, warmth, rain, river and coast), then the family, then the biome. In geographic worlds rain and elevation are read as the province's rank among the world's land; classic worlds derive them from terrain and latitude.

**The 12 families.** Temperate heartlands, boreal wilderness, polar and subpolar, dry temperate, great steppes, arid deserts, tropical seasonal, tropical rainforest, wetland complexes, mountain systems, volcanic land and ecological dead zones. Supernatural conditions (Verdant, Deathly and Industrial influence, anomalies, ruins) remain a separate layer, shown as *Influences* in the Land tab: a cursed rainforest is still a rainforest.

**One lever per phenomenon.** Nothing is a percentage bonus, and nothing is counted twice.

| Lever | What changes it |
|---|---|
| Capacity (fields, forest districts, quarries, mines, studs) | **Soil** alone sets the fields: rich +1, fair 0, thin −1, sterile none ever. The river keeps its own +2 and the biome never adds it again. Biomes add forest or quarry room; features and blockers add or remove one district of a kind. |
| Access | Sterile ground holds no fields. An ancient ward or a sleeping giant forbids quarries and mines. Grazing land allows studs off the plains. An aquifer feeds an aqueduct without a river. |
| Habitation | Per people: dwarves like caverns, elves old woods, lizardfolk fens and dunes, centaurs the steppe. It feeds housing. |
| Mood | Healing herbs, hot springs, sacred springs and crossings lift a town; haunted ground and old battlefields weigh on it. |

**Characteristics and rarity.** Exact quotas per world: 55% of provinces are ordinary, 30% distinctive, 12% rare, 3% exceptional.

- **Features (15)** open opportunities: fertile alluvium, black earth, grazing grounds, game herds, fishing grounds, clay beds, marble, healing herbs, ancient woodland, salt pans, deep aquifer, hot springs, great caverns, gold-bearing gravels, sacred spring. The province's ore, stone, coal and crystal deposits are listed beside them.
- **Blockers (10)** each have a different answer:

  | Blocker | Answer |
  |---|---|
  | Dense thicket | Clear it: the ancient woodland and herbs go with it, and Verdant land recoils. |
  | Dangerous wildlife | Hunt them out with soldiers: the game herds go too. |
  | Shifting dunes | Bind them over a year. |
  | Flood-prone ground | Raise levees: the floods stop, and so does the alluvium they brought. |
  | Fever marsh | Drain it into rich fields: the marsh herbs are lost. |
  | Haunted ground | Consecrate it (Unity). |
  | Ancient ward | Unbind it (needs Systematic inquiry). |
  | Sleeping giant | Wake it and drive it off (soldiers die). |
  | Permafrost, sterile bedrock | Permanent: lived with, never removed. Hot springs ease permafrost. |

  Clearing is not always right.
- **The old world (7 traces).** Each world generates one simplified pre-history:
  - an empire with a name;
  - its ancient metropolis on good land by water, with imperial roads and terraces around it;
  - the cataclysm that ended it, which leaves a dead zone with permanently sterile soil;
  - two forgotten battlefields, the bones of a colossus and a sacred crossing.

  Surveying them yields salvage (stone, metal, Unity) and the story, which the Atlas tells once the metropolis has been surveyed.

**Progressive reveal.** Exploring shows a province's biome and region. A survey reads its soil, features, restrictions and past.

**Callings.** A town may be named a breadbasket, herding land, timber land, mining district, craft town, holy place or bulwark. A calling changes no output; it steers what the council and the AI build there first. The Land tab suggests one from the land. AI courts name every town's calling from its land and clear blockers when they can afford to. A green court keeps its thickets.

**Where to see it.**
- **Land tab** of a surveyed province: environment, developable land, habitability for every people, features, restrictions with their answers, the old world, and the calling.
- **Province Atlas** (S, Government window): every known province, searchable and sortable, with its region, biome, soil, fields, rarity and features.

**Not yet built.** This is the prototype the brief asked for. Propagation between provinces (pollution downstream, drought, wildfire, desertification) and the full supernatural catalogue are still to come. Influence spread (ENV-01) and water (NOD-01) remain the systems that carry effects across borders.

## An inked map

The map is redrawn as a hand-inked fantasy map: olive grassland with cream clearings and worn earth, dense stands of inked pines, tall two-toned mountains lit from the upper left, and grey-blue rivers between inked banks.

- **The ink layer** (`ink.js`). Once per world, about 25,000 stamps (pines, broadleaf trees, peaks, hill mounds, reeds, dunes) are drawn in ink and wash and sorted front to back. This takes about 0.4 s while the world loads. Each mountain has a craggy silhouette with a lower shoulder summit, a lit face and a shadowed face, hatching, snow where it is cold, and red rock in the south. Trees keep clear of rivers and of every town site.
- **The ground** (`map.js`). The ground is repainted in the same palette:
  - olive and straw grassland with bare earth;
  - dark forest floor;
  - rock and snow on the heights;
  - an inked shoreline with a strip of sand;
  - grey-blue shallows over slate sea, with inked ripple lines.
  
  Every town you know stands in a cleared, trodden patch that grows with its size.
- **Realms over the land.** Realms are no longer flooded with their colour. The land keeps its natural look under a light wash. Occupation, frontier claims and fog are drawn above the trees.
- **Smooth borders** (`borders.js`). Once per world, every boundary between two provinces, and between land and sea, is traced along the raster's cell edges. The traces are chained into lines and rounded off by corner cutting. They are drawn as vector ink at any zoom, with no stair-steps:
  - province edges are a fine line;
  - realm borders are a heavy ink line with a pale core, and the realm's coloured ribbon is blended smoothly inside them;
  - the known coast has an inked shoreline;
  - the edge of the unknown is a soft cut with a line of its own.
- **Towns and markers.** Once you zoom in, each town you know shows as an inked cluster of gabled houses in its clearing. Bigger towns get more houses and a hall roofed in the owner's colour, and the name hangs below the cluster. The houses are laid out once per town and size, so they stay put as you pan. From further out a town is a small cream keep with a flag in its owner's colour. Armies carry swallow-tailed cream pennants with an ink outline and a band in the realm's colour.
- **Windows.** Windows, the inspector, the outliner and the dock are framed sheets:
  - an ink rule with a cream hairline inside;
  - corner marks;
  - square corners and a faint hatched grain;
  - a parchment title cartouche with inked lettering.

  The main action button is a parchment plate.
- **Rivers and roads.** Rivers are drawn as continuous strokes: a sandy bank, inked edges, grey-blue water and pale riffles. They widen toward the sea. Roads are cream dirt tracks with inked edges.
- **The edges and the interface.** A dark vignette frames the view. The interface's colours move a little toward the same olive-black and cream.
- **Map modes.** In the data map modes (economy, environment, diplomacy, networks) the ink fades back so the colours carry the data.

## War score and war exhaustion (after EU4)

In *Europa Universalis IV* two numbers decide a peace. **War score** (−100 to +100) measures how the war is going: occupations, battles and the war goal. It sets how much you may demand. **War exhaustion** is how tired each realm is of the war. An exhausted enemy accepts harsher terms, and its own people grow restless. We already had both, but exhaustion rose so slowly that wars ended at 1–14 out of 100 and it barely mattered. It also sat in one line of small print. Now:

**Exhaustion that builds** (`exhaustionGain` in `war.js`, `WAR.exhaustion` in `data.js`). Each month at war a realm gains:

| Source | Each month |
| --- | --- |
| Being at war | +1.5 |
| The dead | +0.8 per soldier lost per 1,000 people (at most +20) |
| Towns under enemy occupation | +3 each, +6 more for the capital |
| At peace | −3 |

A short war that goes well leaves a realm *Eager* or *Weary*. A year of war with two towns occupied and a lost battle leaves it *Exhausted* or *Broken*.

**Five stages**, shown everywhere exhaustion appears:

| Exhaustion | Stage | What it means |
| --- | --- | --- |
| 0–19 | Eager | Ready to fight on |
| 20–39 | Weary | Tired, but not yet ready to give much |
| 40–59 | Tired of war | Concedes more than the war score alone |
| 60–79 | Exhausted | Can be made to cede unoccupied border land |
| 80–100 | Broken | Will give almost anything for peace |

**A tired enemy gives more** (`demandAllowance`, `cedable`, `bestDemand`):

- **The allowance.** What you may demand is your war score plus half of every point of the enemy's exhaustion above 40 (up to +30). With a score of +42 against an enemy at 66%, that is 42 + 13 = 55.
- **Border land.** From 60% (*Exhausted*), the enemy's unoccupied provinces next to your land or your occupied land can also be named, at 1.5× the usual price. Before, only land your armies held (or the war's objective) could ever be demanded.
- **Acceptance.** Exhaustion now weighs twice as much at the peace table (up to +40 toward accepting, was +20). It still never changes the war score.

**Shown clearly:**

- **Top bar.** While you are at war, a war pill shows the enemy, your war score and their stage, e.g. *War · Tlaxis +42 · them: exhausted*. Its tooltip breaks the score into objective, occupation, battles and blockade, gives both realms' exhaustion, and says what you may demand. Clicking it opens the war.
- **War window.** The war score is a tug-of-war bar from *They are winning* to *You are winning*, with a verdict: Crushing defeat, Losing, Behind, Even, Ahead, Winning, or Crushing victory in reach. Under it are two exhaustion meters, yours and the enemy's. Each shows its stage, ticks at 20/40/60/80, and how fast it is rising and why: the war itself, the dead, occupied towns.
- **Negotiate.** Spells out the sum: *You may demand 55 = war score 42 + 13 for Tlaxis's exhaustion*. It says what the next stage would unlock. **They would accept now** names the most land the enemy would yield at this moment, best towns first, checked against their real acceptance, and a **Demand this** button presents it. Border provinces are marked in the demand list.
- **Outliner.** *War score +42 (winning) · they are exhausted · you weary*.

**AI courts use the same rules.**

- An AI court demands land once its allowance (not just its score) reaches 15.
- It sues for peace once the enemy's allowance reaches 25 and it is itself *Tired of war*.
- It offers white peace after a year or past 50%.
- Battle doctrine turns cautious past 40%, and the veterans' petition comes past 30%.

Measured over 30 years with AI courts only (seeds 1–3 standard, 4 and 7 large):

- Wars last 3–12 months.
- A quick win ends with the loser *Weary* (14–24%).
- Wars that drag on to a white peace end at 34–47%.
- No court is destroyed.
- Over 120 years (seed 1), every realm still holds over 8,000 people.

## A review of the first years

A playthrough from the title screen, then the first decade, with long AI-only runs to check the wider world.

- **Research keeps its notes.** A field with no subject chosen used to lose its scholars' work every month. A new player whose first steps follow the intro (explore, expand, delve) could lose months in all four fields. The work is now kept, up to a year's worth, and starts the first project the player chooses. Council Advice says how much is saved and names each field's offer.
- **Surveyors can keep surveying.** The surveyors' card has *Keep surveying*: they go on to the nearest land not yet surveyed, again and again. It is the council's Surveyors domain, which until now was found only in Government → Administration. Before this, the first aim (survey four provinces) meant re-sending them every 45 days.
- **Stores warn before they run out.** The starting workshop uses metal and the garrison wears out equipment, and a realm without a mine and a smithy ran out of both within its first year. The only hint was an *Optional* note about deposits, and soldiers' readiness then fell month by month. Council Advice now names equipment or metal that will last fewer than six months at last month's use (Important under three months, or once gone), and the deposit advice rises to Recommended while metal is being used up.

## Moving armies: seeing where to go and whom to fight

A playtest of selecting an army, choosing a target and attacking an enemy army in the next province.

- **The army's reach on the map** (`armyReach` in `war.js`, `drawReach` in `map.js`). While an army is selected, every province it can reach within 30 days shows its marching days in gold, using the same roads, terrain, passage rules and sea lanes as the march. Hostile provinces within 90 days (an enemy army at war, or a settlement an enemy holds) show **⚔ days** in red. A neighbour it may not enter shows ✕. Before this, you had to hover each province one by one to learn whether the army could get there.
- **Enemy armies stand out.** An army of a realm at war with you gets a red frame and a ⚔ mark on its banner, and your own armies carry a gold pennant. Before this, every banner looked alike apart from its colour.
- **The order preview counts the whole march.** The travel days in the right-click preview (and in a stance's estimate) left out the first step, so an army in the next province showed no travel time and longer marches came out short.
- The outliner showed "War score NaN"; it now shows the score.
- The selected-army hint now explains the numbers on the map and the ⚔ mark.

## World generation: geography first (WGN-01, stage one)

*Generate a world with a history, not a randomized map with civilizations placed on it.* (Stage one, now `geography_v1.js`, kept for its saves.) A new world is no longer provinces with terrain scattered over them: the land is made first and the provinces are drawn over it.

| Step | What happens |
| --- | --- |
| 01 Continental structure | one of six **shapes of the world** (World options → *Shape of the world*); the land is drawn on warped coordinates so coasts wander, specks are sunk and small enclosed water filled |
| 02 Elevation | 10–16 drifting plates; where they press together the land rises into ranges, broken by passes; the land rises gently away from the coast |
| 03 Hydrology | every land cell drains to the water (priority flood); rivers are where enough rain gathers; across a filled basin the water wanders |
| 04 Climate | cold north, hot south, colder with height; westerly winds carry rain from the sea and drop it on rising ground (rain shadows); a dry belt in the south |
| 05 Biomes | mountains, hills, tundra, desert, marsh, forest, plains, cell by cell; **desert** (no farms but by a river: an *oasis*) and **tundra** are new terrains in every table (march, battle, supply, attrition, habitability of each people) |
| 06 Provinces | a variable-radius scatter: dense where the land can feed many (river valleys, coasts, plains), sparse over desert, ice and mountains; borders grow along the land and are costly across ridges and rivers. Every landmass holds at least one province. A desert, tundra or mountain province is about 1.6 times the size of a plains or forest one |
| 07 Crossings | the link between two provinces is a strategic asset: a **river crossing** or a **mountain pass** read from the shared border, a **strait** where water between landmasses is narrow (×1.5 march days, ferries cost 1.5× to build), a **sea lane** joining what would otherwise be apart (×3 days, packet routes 2×). The same links carry INF-01 roads, armies, surveyors and trade |
| 08 Regions and landmasses | provinces grouped by geography into named regions (*the Emerald Weald*, *the Copper Downs*, *the Northern Reach*) that cross political borders; continents and isles are named. A war takes the name of the region it is fought over: *The War of the Copper Downs*, then *The Second War of…* |
| 09 Starting realms | capitals that can feed themselves (never mountains, desert or tundra), apart by **travel time** (not straight-line distance), each with two provinces of its own and at least three nearer to it than to any rival, no threat next door; each people is matched to the homeland that suits its habitability (dwarves to hills where the world has them, but not by decree) |
| 10 Validation | 24 bounded attempts; a world that cannot be made says why (*"No valid Archipelago world of this size for seed 5 in 24 attempts: too few fertile heartlands (24)"*) |

| Shape | What it does to a campaign |
| --- | --- |
| Pangaea | one great landmass: long land borders, overland trade, continental wars |
| Great Continents (default) | two or three continents joined by sea lanes: regional powers, then competition across the sea |
| Archipelago | eight or more islands: sea lanes everywhere, isolated peoples |
| Inland Sea | land wrapped round one shared sea, with a strait out to the ocean |
| Twin Worlds | two worlds far apart, joined by one long sea lane: each grows alone until first contact |
| Shattered World | land broken by the Sundering into shards, rifts and many straits |
| Classic | the original one-landmass generator, unchanged (and still what old saves and the reference test worlds use) |

Deposits follow geology: iron where plates raised the land, each plate richer or poorer in iron and coal, so seams cluster. The province panel gains a **Land** section: region and landmass, climate, how much the land can carry, and the crossings that lead out. The map draws the real elevation, rivers traced from the drainage, and straits and sea lanes as dashed lines over the water.

A geography-first world is a pure function of its seed, size, shape and attempt; the save stores the shape and the attempt, and the raster is rebuilt on load. Measured: about 1.1 s to make a Standard world and 2.2 s a Grand one.

Later stages, from the same review: the ancient civilizations and their footprint under the modern map, the hidden crisis made with the world, kinds of unclaimed land (tribal, nomadic, abandoned, dangerous), geographical knowledge levels, ecosystems for wildlife and independent actors, and setup sliders (ocean, mountains, density, danger).

## Coherence: the systems serve each other

An audit of eighty-year campaigns found systems working for themselves: battle mages never fielded, every realm raising the dead, wars declared and ended without a battle, a battle engine whose depth no player could see. These changes tie them together.

- **Path identity.** Bound dead need the `reanimation` law (`permits` in paths.js); without it the muster is refused with the reason. The AI's special troops follow its path: deathly realms field bound dead (20%), magical realms battle mages (15%, still capped by trained mages), others a little of either.
- **The assessment surfaces the depth** (`matchup` in battle_ui.js). Once the enemy is known (knowledge 2), the pre-battle assessment says what the battle systems mean for this fight: braced polearms that will break your charge (and that missiles can suppress them), a charge your line cannot stop, armour your blows will not pierce, wet ground where fire fails and frost or storm magic works, fire that spreads in forest, acid against plate, enemy area fire, and what your doctrine will do.
- **War arises from the other systems.** Opinion now carries grievances: a frontier of unsettled land pressing on our towns (−5 each, to −20) and land the other court holds that was taken from us (−15 each, to −30; `civ.lost`, kept by `transferProvince`). A court with a dispute (opinion −20 or worse) needs a smaller edge in strength to declare. The coalition war against a runaway realm ("stop the engine") is declared only over a province its armies can reach within 240 days, so it is fought rather than ending in a hollow white peace.
- **Situational AI doctrine** (`aiDoctrine`). A small army (under 1,500) holds no reserve; a realm whose line was broken by cavalry or pinned by missiles keeps a larger reserve; a war-weary realm gives up the field sooner and stops pressing; a warchief presses harder.
- **Battle records keep more notes** (the first 10 and last 6 of up to 16), so lessons and the chronicle see the decisive moments.
- **Progressive disclosure and a guided opening** (guide.js). The first alert is the current aim of the opening arc (explore four provinces → found two villages → complete a project → send a company into a ruin → hold four settlements → meet a court → muster an army and set its doctrine), with progress, and clicking it goes where it is done. War, Diplomacy, Operations and Ambition stay off the left bar until there is something in them (a court met, an army, a threat, an age turned or ambition known), and a toast says why each one opens. Settings: *Guide* and *All panels from the start*.

Measured over five seeds × 80 years (AI-only): battle mages went from never fielded to a regular part of magical armies; mage school switches in battle 0 → 6; doctrine orders 0 → 2; only realms whose law permits it raise the dead; battles 62 → 83; coalition wars are declared over land within reach. Battles remain rare in the first decades, and battlefield conditions (wet, burning…) still trigger only occasionally.

## Layout

```
src/sim/       simulation, no DOM: every rule, validator and command
  sim.js         state, the daily tick, the monthly settlement, applyCommand
  data.js        every number and table (provisional tuning)
  geography.js, geo/   world generation; worldgen.js and geography_v1.js for older saves
  supply, water, money, prices, credit, migration   the living economy (NOD-01)
  war, battle, units, doctrine, attrition, command, stances, navy   armies, fleets, battle
  diplo, order, situations, accords, influence   the world order (ORD-01)
  government, politics, institutions   authority, civics, houses, senates, posts
  knowledge, diffusion, ascension, paths, env   research, magic and industry, the land's influence
  sites, ops, talents, specialists   ruins, companies, operations, characters
  ages, crisis, reckoning, ambition, victories, legacy   the age and how a campaign ends
  council.js     Council Advice; ai.js, ai_war.js, ai_ops.js the courts' reasoning (and delegated domains)
src/ui/        browser front end
  main.js        HUD, windows, outliner, tooltips, input; map.js the map, map modes and minimap
  context.js     what a right-click means, and each object's interaction menu
  *_ui.js        the windows' panels; front.js, forge.js the title screen and World Forge
tests/         headless acceptance tests
tests/     headless acceptance tests
```

## Tests

```
node tests/sim.test.mjs           # 100 seeds × 50 years (≈2.5 min)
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
paired equal-start campaigns showing each path's benefit and cost. Prototype D gates: battle length,
hold/assault/withdraw behaviour, terrain and frontage, stalemate termination, casualty conservation,
each path's counter (consecration against the raised, coal and terrain against guns, guns against
living woods), weighted experience replacement, bounded war-score categories with no double counting,
exhaustion that changes acceptance but never score, validated demands, actual transfer with people
recorded on both books, truces, allies answering the call, breach penalties, conserved trade, a
mid-war save that replays identically, and no occupation outside a war in any campaign. Special
operations: one assignment per character at a time and consistent company membership in every
campaign, ratings never stored, a staged operation through all five stages, an estimate that always
contains the true suspicion, counterespionage that measurably raises suspicion, exposure with its
diplomatic record and security learning, ransom paid to the captor, knowledge that arrives as an
opportunity whose prerequisites still apply, refusals at assignment, and a save taken mid-operation
that replays identically. Prototype E gates: the ambition refused without precursor knowledge,
every stage paid through the ledger, rivals who see the works and count them in their opinion, a
war that may strike a known anchor anywhere, an occupied anchor that pauses the hold, a taken anchor
that resets it, an uninterrupted Engine that ends the campaign in victory for its builder and defeat
for the rest, play-on afterwards with no second victory; the crisis seeded in wild land with a
nature fixed by the seed, its warning, spread and effects (Verdant pressure, slower roads), answers
limited to realms it touches, study, each nature answering only the right response, burning a ward
releasing what it held, containment after two years at its heart, and soldiers and people kept on
the books; a closing-year review, frozen score weights and fallen realms; and AI-only campaigns in
which the ambition is pursued and contested and every crisis that wakes is answered. Prototype F
gates: the Grand world's counts and the speed gate (≥ 30 days/sec on 150 provinces); every new
building, tradition and technology has a measurable effect; each ambition has a test fixture that
is won (the Eternal Empire held, mortality ended) and counterplay fixtures that stop it (liberation,
rebellion, wards, a taken sanctum); people are conserved through binding and rest; sabotage, rescue
and secret talks work and run to their end with every invariant intact; and 20 seeded Grand
campaigns, all realms AI-run (40 years each in quick mode, 150 in full), finish without a crash
or an invalid state. Government gates: nine authorities and 20 civics; starting choices sanitised;
slots, costs on the books, cooldowns and exclusions; each tested civic changing the rule it names
(training time, recruit cost, wall cost, charter cost, operation DCs, farm output, port gold);
reform requirements, lapsing civics and the ten-year wait; succession by heir (contested under a
weak crown), election, term, and coup; long-lived peoples; and save/load of it all.

Later milestones added their own gates to the same suite: the living economy (food, water,
migration, money and credit conserved), the world order, government and politics, geography, the
contextual interface's resolver and menus, the causal tooltips (the terms shown add up to the
numbers the month sets), Council Advice and per-domain delegation, gifts and split armies. Each
milestone section above records what its tests check.

All numbers live in `src/sim/data.js` and are provisional tuning fixtures, as in the GDD.
