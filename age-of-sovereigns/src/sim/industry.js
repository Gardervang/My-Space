// IND-01 · Industry is found, not merely invented. Bronze, iron and steel (arms and armour) stay
// ordinary research: any smith can improve on the last. Industrialisation does not. Its secrets lie
// in the ruins of the old world, as the lore of magic does: an engine-heart seized in a vault, the
// plates of an iron road, the drawings of a sky-hull, the wreck of an iron leviathan. A company
// brings the schematic home; the scholars then study it as research; only then can the realm build.
//
//   engine       The Old Engine           opens Manufactories and Steam power (industrialisation)
//   rail         The Iron Road Plates     opens Rail transport
//   tank         The Crawling Fortress    opens Steam tanks (a land war machine)
//   airship      The Sky-Hull Drawings    opens War airships (aerial warships)
//   dreadnought  The Iron Leviathan       opens Dreadnoughts (a fleet refitted in iron and steam)
//
// Schematics are found in a ruin's sanctum (relics of the engineers and forgewrights likeliest),
// written in a fine treasure, or recovered from an old wreck at sea. A realm on the industrial path
// recognises them far more readily and studies them for less. The first engine raises a decision:
// what kind of industrial realm to become.
//
// State: civ.schematics = { kind: { day, how } }, civ.steam = 'mills' | 'guilds' | 'arsenal', civ.ib
// (the lasting bonus of that choice, read by bonus.js), fleet.dread (a refitted iron fleet).
import { TECHS } from './data.js';
import { rand } from './rng.js';
import { log, post, missingText } from './sim.js';
import { DECISIONS, EFFECT_HOOKS } from './decisions.js';

export const ENGINES = {
  engine: { label: 'The Old Engine', glyph: '⚙', techs: ['manufactories', 'steam_power'], lore: 'a boiler-heart of the old world, its pistons seized but whole', relics: ['engineers', 'forgewrights'] },
  rail: { label: 'The Iron Road Plates', glyph: '🛤', techs: ['rail_transport'], lore: 'cast plates and the gauge of a road of iron', relics: ['engineers', 'archivists'] },
  tank: { label: 'The Crawling Fortress', glyph: '🛡', techs: ['steam_tanks'], lore: 'the hull of an iron fortress that walked on chains', relics: ['forgewrights', 'wardens'] },
  airship: { label: 'The Sky-Hull Drawings', glyph: '🎈', techs: ['war_airships'], lore: 'drawings of a ship that sailed the air, with its guns', relics: ['starwatchers', 'dreamers'] },
  dreadnought: { label: 'The Iron Leviathan', glyph: '⚓', techs: ['dreadnoughts'], lore: 'an armoured warship of the old world, its boilers drowned', relics: ['tidewrights'] },
};
export const ENGINE_ORDER = Object.keys(ENGINES);

export const IND = {
  sanctum: 0.1,      // chance a ruin's sanctum holds a schematic...
  affinity: 2,       // ...doubled where its relic is of the engineering kind
  path: 2.5,         // a realm on the industrial path recognises them far more readily
  max: 0.9,
  treasure: { legendary: 0.12, epic: 0.04 },
  wreck: 0.25,        // an old wreck raised from the sea
  first: 4,          // the engine is likeliest to be the first schematic understood
  study: 0.75,       // an industrial realm studies all industrial research for 75% of the work
  dread: { quality: 2.5, armour: 0.5, cost: { gold: 60, iron: 40, coal: 30 } }, // per ship refitted
  steam: {           // the decision at the first engine: what kind of industrial realm
    mills: { label: 'Mills in every town', bonus: { b_factory: 20, b_workshop: 10, tax: 3, happiness: -1 } },
    guilds: { label: 'Under guild charter', bonus: { b_factory: 8, legit: 5, happiness: 1 } },
    arsenal: { label: 'The arsenal first', bonus: { b_smithy: 15, combat: 5, siege: 15 } },
  },
};

// The new war machines (the older steam techniques already stand in the catalogue).
Object.assign(TECHS, {
  steam_tanks: { field: 'engineering', cost: 1440, label: 'Steam tanks', req: ['steam_power', 'steel_making'], path: 'industrial', milestone: true, engine: 'tank', effect: 'The Crawling Fortress rebuilt: Steam tanks can be raised, iron hulls on chains with a gun in the bow that break lines and walls alike.' },
  war_airships: { field: 'engineering', cost: 1440, label: 'War airships', req: ['steam_power', 'aeronautics'], path: 'industrial', milestone: true, engine: 'airship', effect: 'The Sky-Hull Drawings understood: Aerial warships can be raised, bombing any formation from above.' },
  dreadnoughts: { field: 'engineering', cost: 1600, label: 'Dreadnoughts', req: ['steam_power', 'advanced_shipbuilding'], path: 'industrial', milestone: true, engine: 'dreadnought', effect: `The Iron Leviathan raised again: a fleet in a home sea can be refitted in iron and steam (per ship ${IND.dread.cost.gold} gold, ${IND.dread.cost.iron} metal, ${IND.dread.cost.coal} coal), fighting ${IND.dread.quality}× as hard and shrugging off half the damage.` },
});
for (const [k, E] of Object.entries(ENGINES)) for (const id of E.techs) if (TECHS[id]) TECHS[id].engine = k;

export const hasSchematic = (civ, k) => !!civ?.schematics?.[k];
export const engineGate = (civ, id) => !TECHS[id]?.engine || hasSchematic(civ, TECHS[id].engine);

// Which schematic a find holds: never one already known; the engine first; the relic's own kinds likeliest.
export function drawEngine(state, civ, relic = null) {
  const opts = ENGINE_ORDER.filter(k => !hasSchematic(civ, k));
  if (!opts.length) return null;
  const w = opts.map(k => (k === 'engine' ? IND.first : 1) * (ENGINES[k].relics.includes(relic) ? 3 : 1));
  let x = rand(state, 'schematic') * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < opts.length; i++) { if (x < w[i]) return opts[i]; x -= w[i]; }
  return opts[opts.length - 1];
}
const pathMult = (civ) => (civ.path === 'industrial' ? IND.path : 1);

// The schematic reaches the realm: its techniques join the research offers once their foundations are known.
export function gainSchematic(state, civ, k, how) {
  if (!ENGINES[k] || hasSchematic(civ, k)) return false;
  (civ.schematics ||= {})[k] = { day: state.day || 1, how };
  const E = ENGINES[k], ready = [];
  for (const id of E.techs) {
    const T = TECHS[id]; if (!T || civ.known[id]) continue;
    const r = civ.research[T.field];
    if ((T.req || []).every(x => civ.known[x]) && r && !r.offers.includes(id) && r.active !== id) { r.offers.push(id); ready.push(T.label); }
  }
  log(state, civ.id, `${how}: ${E.label}, ${E.lore}. ${ready.length ? `${ready.join(' and ')} ${ready.length > 1 ? 'are' : 'is'} now among your research offers.` : `Your scholars can study it once its foundations (${E.techs.map(id => (TECHS[id].req || []).filter(x => !civ.known[x]).map(x => TECHS[x]?.label)).flat().filter(Boolean).join(', ') || 'nothing more'}) are known.`}`, true);
  return true;
}
// A ruin's sanctum: once per realm and site, the old works may hold a schematic.
export function sanctumEngine(state, civ, ev, relic, p) {
  if (ev.engine === undefined) {
    const chance = Math.min(IND.max, IND.sanctum * (['engineers', 'forgewrights', 'tidewrights', 'starwatchers'].includes(relic) ? IND.affinity : 1) * pathMult(civ));
    ev.engine = rand(state, 'schematic') < chance ? drawEngine(state, civ, relic) : null;
  }
  if (ev.engine) gainSchematic(state, civ, ev.engine, `In the vaults of ${p.name}, ${civ.short}'s company found the old works`);
}
export function treasureEngine(state, civ, rarity, relic, name, p) {
  if (rand(state, 'schematic') >= Math.min(IND.max, (IND.treasure[rarity] || 0) * pathMult(civ))) return null;
  const k = drawEngine(state, civ, relic);
  if (k) gainSchematic(state, civ, k, `Folded inside the ${name} found in ${p.name}`);
  return k;
}
export function wreckEngine(state, civ, name) {
  if (rand(state, 'schematic') >= Math.min(IND.max, IND.wreck * pathMult(civ))) return null;
  const k = drawEngine(state, civ, 'tidewrights');
  if (k) gainSchematic(state, civ, k, `From the wreck of the ${name}`);
  return k;
}
// Machines a realm already knows (an origin, an old save) come with their schematics.
export function schematicsFromKnown(civ) {
  for (const [k, E] of Object.entries(ENGINES)) if (E.techs.some(id => civ.known?.[id]) && !hasSchematic(civ, k)) (civ.schematics ||= {})[k] = { day: 1, how: 'Known of old' };
}
// An industrial realm studies schematics for less (read by knowledge.js studyCost).
export const engineStudyMult = (civ, id) => ((TECHS[id]?.engine || TECHS[id]?.path === 'industrial') && civ.path === 'industrial' ? IND.study : 1);

// ------------------------------------------------------------------ dreadnoughts
export function whyNotRefit(state, civ, f) {
  if (!f || f.civ !== civ.id) return 'No such fleet';
  if (!civ.known.dreadnoughts) return 'Study Dreadnoughts first';
  if (f.dread) return 'Already an iron fleet';
  if (state.day < f.readyDay) return 'The fleet is still fitting out';
  if ((state.seaBattles || []).some(b => b.fleets.includes(f.id))) return 'The fleet is in battle';
  const home = state.provinces.some(p => p.owner === civ.id && p.settlement && p.occupier == null && (p.seas || []).includes(f.sea));
  if (!home) return 'Bring the fleet into a sea with one of your ports';
  return missingText(civ, refitCost(f));
}
export const refitCost = (f) => Object.fromEntries(Object.entries(IND.dread.cost).map(([k, v]) => [k, v * f.ships]));
export function refitFleet(state, civ, f) {
  for (const [k, v] of Object.entries(refitCost(f))) post(civ, k, -v, 'shipbuilding');
  f.dread = true; f.readyDay = state.day + 60;
  log(state, civ.id, `The ${f.name} goes into the yards to be rebuilt in iron and steam: ${f.ships} dreadnoughts, ready in two months.`, true);
}
export const dreadQuality = (f) => (f?.dread ? IND.dread.quality : 1);
export const dreadArmour = (f) => (f?.dread ? IND.dread.armour : 1);

// ------------------------------------------------------------------ the age of steam (a decision)
let made = false;
export function industryEvents() {
  if (made) return;
  made = true;
  EFFECT_HOOKS.steam = {
    apply: (state, civ, k) => { civ.steam = k; civ.ib = { ...IND.steam[k].bonus }; return null; },
    text: (k) => `${IND.steam[k].label}: ${Object.entries(IND.steam[k].bonus).map(([b, v]) => `${b.replace(/^b_/, '').replace(/_/g, ' ')} ${v > 0 ? '+' : ''}${v}`).join(', ')}, for good`,
  };
  DECISIONS.ind_steam = {
    title: 'The age of steam', glyph: '⚙', scope: 'settled', chain: true, raised: true, wait: 180, stream: 'industry', industry: true,
    text: 'The first engine turns in {prov}. Smoke rises; the guilds watch; the generals ask what it can carry. {ruler} must decide what kind of realm the engines will make of {realm}.',
    options: [
      { label: 'Mills in every town', eff: { steam: 'mills' }, ai: (st, c) => (c.path === 'industrial' ? 3 : 1) },
      { label: 'Under guild charter', eff: { steam: 'guilds' }, ai: 2, auto: true },
      { label: 'The arsenal first', eff: { steam: 'arsenal' }, ai: (st, c) => (c.path === 'martial' ? 3 : 1) },
    ],
  };
}
queueMicrotask(industryEvents);

// each month: a realm whose first engine turns is asked what it will become
export function monthlyIndustry(state) {
  industryEvents();
  for (const civ of state.civs) {
    if (civ.fallen || civ.steamAsked || !civ.known.steam_power) continue;
    civ.steamAsked = state.day || 1;
    (civ.chainQ ||= []).push({ ev: 'ind_steam', prov: civ.capital, due: state.day });
  }
}

// For the Knowledge screen: each schematic, found or not, and how far its study has come.
export function engineView(civ) {
  return ENGINE_ORDER.map(k => {
    const E = ENGINES[k], s = civ.schematics?.[k];
    return { k, label: E.label, glyph: E.glyph, found: s || null, lore: E.lore,
      techs: E.techs.map(id => ({ id, label: TECHS[id].label, known: !!civ.known[id], ready: (TECHS[id].req || []).every(x => civ.known[x]) })) };
  });
}

// LATE-02: the road of industry in its stages, for the Knowledge screen: found (◐) once its schematic is home, done once studied
export function industryLadder(civ) {
  const st = (k, id, label, glyph) => {
    const found = hasSchematic(civ, k), T = TECHS[id], missing = (T.req || []).filter(x => !civ.known[x]).map(x => TECHS[x]?.label).filter(Boolean);
    const how = civ.known[id] ? `${label} is yours` : !found ? `Find ${ENGINES[k].label} in a ruin's vaults, an old wreck or a fine treasure` : missing.length ? `Its schematic is home; study ${missing.join(' and ')} first` : `Its schematic is home: study ${T.label}`;
    return { k, id, label, glyph, found, done: !!civ.known[id], how };
  };
  return [st('engine', 'manufactories', 'Manufactories', '⚙'), st('engine', 'steam_power', 'Steam power', '♨'), st('rail', 'rail_transport', 'Railways', '🛤'),
    st('tank', 'steam_tanks', 'Steam tanks', '🛡'), st('airship', 'war_airships', 'War airships', '🎈'), st('dreadnought', 'dreadnoughts', 'Dreadnoughts', '⚓')];
}
