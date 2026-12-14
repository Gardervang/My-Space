// Story origins (ASP-1): an origin as a playable opening, not only a starting bonus.
//
// Each story origin has five parts:
//  - an introductory narrative (shown when the game begins);
//  - a starting situation on the map (`setup`: a ruin under the capital, an old homeland far away,
//    a grove, a clan village, the far shore where a sister ship was lost);
//  - three chapters of concrete objectives (30–60 minutes of play), each teaching a system:
//    building, research, surveying, the adventuring company, settling, fleets, contact;
//  - a concluding decision (a decision event, answered like any other), and
//  - a lasting legacy chosen there (ORIGIN_LEGACIES, a standing bonus read by bonus.js).
//
// The questline is optional: the player may set it aside (`setAsideStory`), and the origin's
// starting situation stays. Objectives are latched: once met they stay met (a company that came
// home still delved). Rival realms do not take story origins. All state is plain data on the civ:
// civ.story = { chapter, done: {stepId: day}, target, set: bool, finished: bool }.

import { settledProvinces, log } from './sim.js';
import { makeLocalRng, hashString } from './rng.js';
import { rootsOf } from './professions.js';
import { pickRoute } from './sites.js';
import { metCourts } from './guide.js';
import { ORIGINS, ORIGIN_LEGACIES } from './data.js';
import { notify } from './events.js';

const techs = (m) => Object.keys(m.known || {}).filter(k => m.known[k]).length;
const newTechs = (m) => Math.max(0, techs(m) - (m.knownAtStart ?? techs(m)));
const settledN = (s, m) => settledProvinces(s, m).length;
const surveyedN = (s, m) => s.provinces.filter(p => (m.knowledge[p.id] || 0) >= 2).length;
const built = (s, m, type) => settledProvinces(s, m).reduce((n, p) => n + p.settlement.buildings.filter(b => b.type === type).length, 0);
const target = (m) => m.story && m.story.target != null ? m.story.target : null;
const surveyedTarget = (s, m) => target(m) != null && (m.knowledge[target(m)] || 0) >= 2 ? 1 : 0;
const delvedAt = (s, m, pid) => s.expeditions.some(e => e.civ === m.id && (pid == null || e.site === pid)) ? 1 : 0;
const hasFleet = (s, m) => (s.fleets || []).some(f => f.civ === m.id && f.ships > 0);
const harbour = (s, m) => settledProvinces(s, m).some(p => p.id !== m.capital && (p.seas || []).length);
const army = (s, m) => s.armies.some(a => a.civ === m.id) ? 1 : 0;
const relicOrFind = (s, m) => s.items.some(i => i.holder === m.id) || (s.finds || []).some(f => f.holder === m.id) || (m.discoveries || []).length > 0 ? 1 : 0;

const owns = (s, m, pid) => pid != null && s.provinces[pid].owner === m.id && !!s.provinces[pid].settlement ? 1 : 0;
const holdsNear = (s, m) => { const t = target(m); if (t == null) return 0; return [t, ...s.provinces[t].neighbors].some(id => owns(s, m, id)) ? 1 : 0; };
const living = (s, m) => s.characters.filter(c => c.civ === m.id && c.health !== 'dead');
const peoplesServing = (s, m) => new Set(living(s, m).map(c => c.ancestry)).size;
const foreignServing = (s, m) => living(s, m).filter(c => c.ancestry !== m.ancestry).length;
const traditionsAdopted = (m) => Object.values(m.traditions || {}).filter(t => t.adopted).length;
const newCivics = (m) => (m.civics || []).filter(c => !(m.civicsAtStart || []).includes(c)).length;
const craftsfolk = (s, m) => living(s, m).filter(c => rootsOf(c.profession).includes('craftsman')).length;
const nearRuin = (state, civ, lo, hi, variant, name, h) => {
  const p = pickLand(state, civ, lo, hi, (q) => q.terrain !== 'mountains' || lo > 1);
  if (p) { makeRuin(state, p, variant, h.newSite); civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = name; }
  return p ? p.id : null;
};

// one objective: n is the goal, of() the current count
const step = (id, t, n, of, panel = null) => ({ id, t, n, of, panel });

// Map helpers for the starting situations: land by distance from the capital (in steps).
function ringsFrom(state, from) {
  const dist = new Map([[from, 0]]), q = [from];
  while (q.length) {
    const x = q.shift();
    for (const n of state.provinces[x].neighbors) if (!dist.has(n)) { dist.set(n, dist.get(x) + 1); q.push(n); }
  }
  return dist;
}
function pickLand(state, civ, lo, hi, pred = () => true) {
  const dist = ringsFrom(state, civ.capital);
  const taken = new Set(state.civs.map(c => c.capital));
  const ok = (p) => p.owner === null && !p.settlement && !taken.has(p.id) && pred(p);
  for (let d = lo; d <= hi + 6; d++) {
    const c = state.provinces.filter(p => dist.get(p.id) === d && ok(p) && d >= lo);
    if (c.length) return c[(state.seed + civ.id * 7) % c.length];
  }
  return null;
}
function makeRuin(state, p, variant, newSite) {
  if (p.ruin && p.site) return;
  p.ruin = true; p.siteVariant = variant; p.site = newSite(variant);
  p.site.route = pickRoute(state.seed, p.id); // the ruin's own way in, as for every other
  p.threat = null;
}

export const STORIES = {
  exiled: {
    title: 'The Exiled',
    intro: 'Your people fled the fall of an older kingdom, carrying what they could. Its name is still spoken at every hearth, and so is the question nobody can answer: what destroyed it? Far away, the old homeland lies in ruin.',
    setup(state, civ, h) {
      const cap = state.provinces[civ.capital];
      cap.pop.civilians = Math.round(cap.pop.civilians * 0.85);
      const p = pickLand(state, civ, 5, 8);
      if (p) { makeRuin(state, p, 'wardens', h.newSite); civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = 'the old homeland'; }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'A New Hearth', text: 'Before anything else, the exiles need a home that will last.', reward: { unity: 60 },
        steps: [step('village', 'Found a village beside your capital.', 2, settledN), step('temple', 'Raise a temple to the old gods.', 1, (s, m) => built(s, m, 'temple'))] },
      { title: 'The Road Back', text: 'The elders remember the way. The ruins of the homeland are waiting.', reward: { gold: 80 },
        steps: [step('survey_home', 'Survey the old homeland ({target}).', 1, surveyedTarget), step('delve_home', 'Send your company into the ruins of the homeland.', 1, (s, m) => delvedAt(s, m, target(m)), 'companies')] },
      { title: 'What Undid Us', text: 'What the company found raises more questions than it answers.', reward: { legitimacy: 5 },
        steps: [step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge'), step('hold', 'Hold three settlements.', 3, settledN)] },
    ],
    finale: 'story_exiled',
  },
  ancients: {
    title: 'Heirs of the Ancients',
    intro: 'Your ancestors told stories of the structures beneath your homeland: halls of metal, lights that never went out. Now that your realm is united, you finally have the means to investigate them.',
    setup(state, civ, h) {
      const p = pickLand(state, civ, 1, 2);
      if (p) { makeRuin(state, p, 'engineers', h.newSite); civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = 'the ancient works'; }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'Establishing the Realm', text: 'A realm that would study the ancients needs books, scholars and its own land surveyed.', reward: { research: { engineering: 40 } },
        steps: [step('library', 'Construct your first library.', 1, (s, m) => built(s, m, 'library')), step('research', 'Complete a research project.', 1, (s, m) => newTechs(m), 'knowledge'), step('survey_ruin', 'Survey the ancient works next door ({target}).', 1, surveyedTarget)] },
      { title: 'Forgotten Knowledge', text: 'The surveyors found sealed doors and machines that are still warm.', reward: { research: { supernatural: 40 } },
        steps: [step('delve', 'Send your company into the ancient works.', 1, (s, m) => delvedAt(s, m, target(m)), 'companies'), step('grow', 'Hold two settlements to feed the work.', 2, settledN)] },
      { title: 'The Inheritance', text: 'Deep below, something hums. The court must decide what to do with it.', reward: { unity: 60 },
        steps: [step('learn3', 'Learn three new techniques in all.', 3, (s, m) => newTechs(m), 'knowledge'), step('evidence', 'Bring home a relic, treasure or discovery.', 1, relicOrFind, 'companies')] },
    ],
    finale: 'story_ancients',
  },
  one_banner: {
    title: 'Under One Banner',
    intro: 'Several clans have only just sworn to a single ruler. The oath is fresh and the old feuds are not forgotten. Hold them together long enough, and a lasting realm will grow from it.',
    setup(state, civ, h) {
      const p = pickLand(state, civ, 1, 1, (q) => q.terrain !== 'mountains');
      if (p) {
        p.owner = civ.id; p.control = 100;
        p.settlement = { tier: 1, buildings: [], construction: [], upgrade: null };
        p.pop = { ancestry: civ.ancestry, civilians: 3500, frac: 0, undead: 0, ufrac: 0 };
        for (const t of ['farm', 'forest']) p.settlement.buildings.push({ id: state.nextId++, type: t, method: 'traditional' });
        p.stability = 40; p.storyName = 'the clan hold';
        civ.knowledge[p.id] = 2;
      }
      civ.legitimacy = Math.max(0, civ.legitimacy - 10);
      return p ? p.id : null;
    },
    chapters: [
      { title: 'The Oath of Clans', text: 'The clans watch each other more than they watch the crown.', reward: { authority: 60 },
        steps: [step('third', 'Found a third settlement.', 3, settledN), step('legit', 'Raise the crown\'s legitimacy to 55.', 55, (s, m) => Math.round(m.legitimacy))] },
      { title: 'One Law', text: 'Shared rites and shared arms make one people of many.', reward: { unity: 80 },
        steps: [step('temple', 'Raise a temple where all clans can pray.', 1, (s, m) => built(s, m, 'temple')), step('army', 'Muster a field army of all the clans.', 1, army, 'war'), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'Crown or Council', text: 'The realm holds. Now the clans ask what kind of realm it is to be.', reward: { legitimacy: 5 },
        steps: [step('four', 'Hold four settlements.', 4, settledN), step('meet', 'Meet a neighbouring court.', 1, (s, m) => Math.min(1, metCourts(s, m).size))] },
    ],
    finale: 'story_one_banner',
  },
  cursed_line: {
    title: 'The Cursed Bloodline',
    intro: 'For generations an affliction has haunted your people: fevers in the young, visions in the old, and children born with eyes like coals. Some call it a curse. Some whisper that it is a gift. Near your capital lies a barrow field where the dead do not lie quiet.',
    setup(state, civ) {
      const p = pickLand(state, civ, 1, 3, (q) => !q.envActor);
      if (p) { p.envActor = 'barrow'; civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = 'the barrow field'; }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'The Fevers', text: 'Healers and priests are the first to look for a cause.', reward: { unity: 60 },
        steps: [step('temple', 'Raise a temple for the afflicted.', 1, (s, m) => built(s, m, 'temple')), step('survey_barrow', 'Survey the barrow field ({target}).', 1, surveyedTarget)] },
      { title: 'Old Graves', text: 'The barrows are older than your people. Whatever lies in them knew your blood.', reward: { research: { supernatural: 50 } },
        steps: [step('delve', 'Send your company into any ruin.', 1, (s, m) => delvedAt(s, m, null), 'companies'), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'Curse or Gift', text: 'The truth is known now. What the realm does with it is the crown\'s choice.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('learn3', 'Learn three new techniques in all.', 3, (s, m) => newTechs(m), 'knowledge')] },
    ],
    finale: 'story_cursed_line',
  },
  sacred_grove: {
    title: 'Children of the Sacred Grove',
    intro: 'Your ancestors made their home beside an ancient living thing: a grove whose trees seem to listen, and sometimes answer. Your people have always lived by its leave. Now the realm grows, and the grove grows restless.',
    setup(state, civ) {
      const p = pickLand(state, civ, 1, 2, (q) => !q.envActor && q.terrain !== 'mountains' && q.terrain !== 'desert');
      if (p) {
        p.envActor = 'grove'; p.env = { ...(p.env || {}), verdant: 65 }; p.envStage = { ...(p.envStage || {}), verdant: 3 };
        civ.knowledge[p.id] = 2; p.storyName = 'the sacred grove';
      }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'Beneath the Boughs', text: 'The grove expects its children to know the land it shelters.', reward: { unity: 60 },
        steps: [step('survey', 'Survey four provinces.', 4, surveyedN), step('village', 'Found a village.', 2, settledN)] },
      { title: 'The Listening Trees', text: 'Priests and foresters argue over what the grove wants.', reward: { research: { nature: 50 } },
        steps: [step('temple', 'Raise a temple to the grove.', 1, (s, m) => built(s, m, 'temple')), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'Root and Axe', text: 'The realm needs timber and fields. The grove needs room. Both cannot have everything.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('delve', 'Send your company into a ruin to learn what the old world knew of groves.', 1, (s, m) => delvedAt(s, m, null), 'companies')] },
    ],
    finale: 'story_sacred_grove',
  },
  great_voyage: {
    title: 'The Great Voyage',
    intro: 'Your people came across an unknown ocean in a fleet of ships. Storms scattered the fleet; only your ships made landfall. Somewhere across the water, a sister ship was seen burning on a far shore.',
    setup(state, civ) {
      civ.stock.timber += 200;
      const p = pickLand(state, civ, 4, 9, (q) => (q.seas || []).length > 0);
      if (p) { civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = 'the far shore'; }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'Landfall', text: 'The ships are beached and half broken. First, a foothold.', reward: { timber: 120 },
        steps: [step('survey', 'Survey four provinces.', 4, surveyedN), step('village', 'Found a village.', 2, settledN)] },
      { title: 'Rebuild the Fleet', text: 'The shipwrights have timber again, and the elders have a heading.', reward: { gold: 80 },
        steps: [step('fleet', 'Raise a fleet, or found a harbour town on the coast.', 1, (s, m) => (hasFleet(s, m) || harbour(s, m) ? 1 : 0), 'navy'), step('far_shore', 'Survey the far shore where the sister ship burned ({target}).', 1, surveyedTarget)] },
      { title: 'Who Else Survived', text: 'There are tracks on the far shore, and they lead inland.', reward: { legitimacy: 5 },
        steps: [step('meet', 'Meet another court.', 1, (s, m) => Math.min(1, metCourts(s, m).size)), step('hold', 'Hold three settlements.', 3, settledN)] },
    ],
    finale: 'story_great_voyage',
  },

  // ---- ORG-02: origins of politics, war and identity -------------------------------------------
  shattered_crown: {
    title: 'The Shattered Crown',
    intro: 'Your realm is one of several heirs of a great kingdom that broke apart a generation ago. Its crown is lost, its seat stands empty, and every successor claims to be its true heir. Some neighbours are kin; all of them are rivals.',
    setup(state, civ) {
      civ.legitimacy = Math.max(0, civ.legitimacy - 5); civ.authority += 100;
      const p = pickLand(state, civ, 2, 4, (q) => q.terrain !== 'mountains' && q.terrain !== 'desert');
      if (p) { civ.knowledge[p.id] = Math.max(civ.knowledge[p.id], 1); p.storyName = 'the old crown seat'; }
      return p ? p.id : null;
    },
    chapters: [
      { title: 'Heirs of the Broken Throne', text: 'Before the crown can be claimed, its heir must be known to the world, and its old seat seen again.', reward: { authority: 60 },
        steps: [step('survey_seat', 'Survey the old crown seat ({target}).', 1, surveyedTarget), step('meet', 'Meet another successor court.', 1, (s, m) => Math.min(1, metCourts(s, m).size))] },
      { title: 'The Old Crown Lands', text: 'A claim on parchment is worth nothing. A town on the old crown lands is worth a great deal.', reward: { legitimacy: 5 },
        steps: [step('crown_lands', 'Hold a settlement at the old crown seat or beside it.', 1, holdsNear), step('legit', 'Raise the crown\'s legitimacy to 55.', 55, (s, m) => Math.round(m.legitimacy))] },
      { title: 'One Crown or Many', text: 'The successors watch you. What you do with the old seat will decide what you are to them.', reward: { gold: 100 },
        steps: [step('hold', 'Hold four settlements.', 4, settledN), step('meet2', 'Meet two other courts.', 2, (s, m) => Math.min(2, metCourts(s, m).size))] },
    ],
    finale: 'story_shattered_crown',
  },
  swords_ploughshares: {
    title: 'Swords into Ploughshares',
    intro: 'Your founders were a mercenary army that fought for a dozen crowns and was paid by none of them. At last its captains took land instead of coin. The camp is a town now, full of veterans who know how to hold a line and not how to plant a field.',
    setup(state, civ) {
      civ.troops += 800; civ.stock.equipment += 60;
      civ.stock.gold = Math.max(60, civ.stock.gold - 150);
      civ.unity = Math.max(0, civ.unity - 40);
      return null;
    },
    chapters: [
      { title: 'Breaking Camp', text: 'A camp is not a country. The captains must build something that will outlast the next war.', reward: { timber: 100 },
        steps: [step('village', 'Found a village.', 2, settledN), step('workshop', 'Raise a second workshop for the camp-smiths.', 2, (s, m) => built(s, m, 'workshop'))] },
      { title: 'The Plough and the Sword', text: 'Veterans grumble at the plough; farmers grumble at the veterans. The treasury grumbles at both.', reward: { unity: 80 },
        steps: [step('farms', 'Work four farms across the realm.', 4, (s, m) => built(s, m, 'farm')), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'Captains or Councillors', text: 'The realm can feed itself. Now it must decide whether it is still an army.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('gold', 'Fill the treasury to 400 gold.', 400, (s, m) => Math.floor(m.stock.gold))] },
    ],
    finale: 'story_swords',
  },
  nameless_people: {
    title: 'A People Without a Name',
    intro: 'Refugees, wanderers and outcasts of many peoples came together on this land because nowhere else would have them. They share a town and a hard winter behind them, but not a language, a faith or a name.',
    setup(state, civ) {
      // three other peoples walk among them from the start: their hall takes them in
      const r = makeLocalRng(hashString(`nameless:${state.seed}:${civ.id}`));
      const pool = Object.keys(state.civs.reduce((o, c) => (o[c.ancestry] = 1, o), {})).concat(['human', 'dwarf', 'elf', 'orc', 'halfling', 'goblin', 'gnome', 'lynari', 'murrik']).filter(a => a !== civ.ancestry);
      const deck = [...new Set(pool)].map(a => [r(), a]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      civ.welcome = deck.slice(0, 3);
      civ.unity = Math.max(0, civ.unity - 50); civ.stock.food += 20000;
      return null;
    },
    chapters: [
      { title: 'Many Hearths', text: 'Every family keeps its own fire and its own customs. Some of them are skilled; the hall should know them.', reward: { unity: 60 },
        steps: [step('foreign', 'Take into service an adventurer of another people.', 1, foreignServing, 'companies'), step('village', 'Found a village.', 2, settledN)] },
      { title: 'Common Ground', text: 'Festivals borrowed from four peoples begin to blur into one. The court can shape what they become.', reward: { research: { society: 50 } },
        steps: [step('tradition', 'Adopt a tradition the whole realm can share.', 1, (s, m) => traditionsAdopted(m), 'knowledge'), step('temple', 'Raise a temple open to every faith.', 1, (s, m) => built(s, m, 'temple'))] },
      { title: 'What We Are Called', text: 'Strangers ask what to call your people. For the first time, there is an answer to give.', reward: { legitimacy: 5 },
        steps: [step('peoples', 'Have adventurers of three peoples in your service.', 3, peoplesServing, 'companies'), step('hold', 'Hold three settlements.', 3, settledN)] },
    ],
    finale: 'story_nameless',
  },
  after_tyrant: {
    title: 'After the Tyrant',
    intro: 'A month ago the tyrant who ruled your people for thirty years was dragged from the palace. The square is full of speeches; the cellars are full of loyalists. Nobody agrees on what comes next, only that it must not be what came before.',
    setup(state, civ) {
      civ.legitimacy = Math.max(0, civ.legitimacy - 15); civ.unity += 120;
      civ.civicsAtStart = [...(civ.civics || [])];
      return null;
    },
    chapters: [
      { title: 'The Empty Palace', text: 'Order first. The people must believe that the new court can keep the peace.', reward: { authority: 60 },
        steps: [step('legit', 'Restore the court\'s legitimacy to 50.', 50, (s, m) => Math.round(m.legitimacy)), step('build', 'Raise a library or temple as a sign of the new order.', 1, (s, m) => built(s, m, 'library') + built(s, m, 'temple'))] },
      { title: 'Movements in the Square', text: 'Three movements compete for the future; the old loyalists wait for one of them to fail.', reward: { unity: 80 },
        steps: [step('civic', 'Adopt a new civic institution.', 1, (s, m) => newCivics(m), 'realm'), step('army', 'Muster a field army to keep the loyalists quiet.', 1, army, 'war')] },
      { title: 'A New Order', text: 'The realm has survived its first years without a tyrant. Now it must say what it is instead.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('meet', 'Meet a neighbouring court.', 1, (s, m) => Math.min(1, metCourts(s, m).size))] },
    ],
    finale: 'story_tyrant',
  },
  // ---- ORG-02: mysteries with hidden truths ----------------------------------------------------
  // Each has several truths; which one is real is drawn when the world is made. A clue comes with
  // the first chapter, the truth itself with the second, and the final choice depends on it.
  keepers_gate: {
    title: 'Keepers of the Gate',
    intro: 'Beside your homeland stands a gate of black stone, taller than any tower, sealed with a door no ram has dented. Your ancestors swore to guard it. They did not write down what it guards.',
    setup(state, civ, h) { civ.legitimacy = Math.min(100, civ.legitimacy + 5); return nearRuin(state, civ, 1, 2, 'wardens', 'the Sealed Gate', h); },
    chapters: [
      { title: 'The Oath', text: 'The rites of the gate are older than the realm. Keep them, and look at the gate with fresh eyes.', reward: { unity: 60 },
        steps: [step('survey_gate', 'Survey the Sealed Gate ({target}).', 1, surveyedTarget), step('temple', 'Raise a temple to keep the rites of the gate.', 1, (s, m) => built(s, m, 'temple'))] },
      { title: 'Beyond the Door', text: 'A side passage, long walled up, leads into the gatehouse itself.', reward: { research: { supernatural: 50 } },
        steps: [step('delve', 'Send your company into the Sealed Gate.', 1, (s, m) => delvedAt(s, m, target(m)), 'companies'), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'What We Guard', text: 'Now the court knows what the gate is. It must decide what the keepers will do.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('evidence', 'Bring home a relic, treasure or discovery.', 1, relicOrFind, 'companies')] },
    ],
    truths: {
      prison: { label: 'A prison', clue: 'Scratches on the inner face of the door: something has been trying to get out.', truth: 'The gate is a prison. Behind it something vast sleeps in chains, and the chains are wearing thin.' },
      road: { label: 'A road', clue: 'The air at the threshold smells of salt and spice, from no sea or market you know.', truth: 'The gate is a road. Beyond it lies another land, under another sky: the place your ancestors came from, or fled.' },
      lie: { label: 'A lie', clue: 'The newest carvings on the gate are no older than your grandparents\' grandparents.', truth: 'Behind the door is bare rock. The gate guards nothing: your founders built it so that a people of strangers would have one oath to share.' },
    },
    finale: (st) => `story_gate_${st.truth}`,
  },
  empty_kingdom: {
    title: 'The Empty Kingdom',
    intro: 'Your people found a city standing empty: streets swept, granaries full, doors unlocked, and not one body. They moved in. Its halls serve you well. Some of its doors still do not open, and below them lie chambers no one has entered.',
    setup(state, civ, h) {
      const cap = state.provinces[civ.capital];
      for (const t of ['library', 'temple']) if (!cap.settlement.buildings.some(b => b.type === t)) cap.settlement.buildings.push({ id: state.nextId++, type: t, method: 'traditional' });
      return nearRuin(state, civ, 1, 1, 'archivists', 'the sealed undercity', h);
    },
    chapters: [
      { title: 'Borrowed Halls', text: 'The halls are better than anything your people could build. It would be wise to learn how they were built.', reward: { research: { engineering: 40 } },
        steps: [step('survey_under', 'Survey the sealed undercity ({target}).', 1, surveyedTarget), step('learn', 'Complete a research project.', 1, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'The Locked Doors', text: 'Beneath the city the doors are marked with a sign your scholars cannot read.', reward: { research: { society: 50 } },
        steps: [step('delve', 'Send your company into the undercity.', 1, (s, m) => delvedAt(s, m, target(m)), 'companies'), step('village', 'Found a village beyond the old walls.', 2, settledN)] },
      { title: 'Where They Went', text: 'Now the court knows what became of the builders. Living in their city means living with that.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('learn3', 'Learn three new techniques in all.', 3, (s, m) => newTechs(m), 'knowledge')] },
    ],
    truths: {
      plague: { label: 'A sickness', clue: 'In the deepest cellars, every lamp was put out from the inside, as if no one should come down.', truth: 'The builders died of a sickness they sealed below with them. It sleeps in the dust of the undercity still.' },
      exodus: { label: 'An exodus', clue: 'The city\'s carts, horses and boats are all gone; nothing else is.', truth: 'The builders left, all at once, following a sign in the sky. Their road leads far beyond the edge of your maps.' },
      sleepers: { label: 'Sleepers', clue: 'Your guards swear they hear breathing behind the lowest door.', truth: 'The builders never left. They lie below in a sleep of their own making, and one day they will wake in a city full of strangers.' },
    },
    finale: (st) => `story_empty_${st.truth}`,
  },
  shadow_giants: {
    title: 'In the Shadow of Giants',
    intro: 'Your town is built inside the ribcage of something enormous. Its bones arch over the rooftops and lie scattered across the hills for days around. Children play in its eye sockets. Nobody knows what it was.',
    setup(state, civ, h) {
      civ.stock.stone += 120;
      const t = nearRuin(state, civ, 2, 3, 'beastcallers', 'the giant\'s skull', h);
      return t;
    },
    chapters: [
      { title: 'Bone and Stone', text: 'The bones are harder than granite and lighter than oak. Surveyors follow them out into the hills.', reward: { stone: 100 },
        steps: [step('survey', 'Survey four provinces where the bones lie.', 4, surveyedN), step('survey_skull', 'Survey the giant\'s skull ({target}).', 1, surveyedTarget)] },
      { title: 'Inside the Skull', text: 'The skull is hollow, and something was written on the inside of it.', reward: { research: { nature: 50 } },
        steps: [step('delve', 'Send your company into the giant\'s skull.', 1, (s, m) => delvedAt(s, m, target(m)), 'companies'), step('library', 'Build a library to hold what was found.', 1, (s, m) => built(s, m, 'library'))] },
      { title: 'What the Giant Was', text: 'Now the court knows what lies over its rooftops. The people will want to know what that makes them.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('learn', 'Learn two new techniques.', 2, (s, m) => newTechs(m), 'knowledge')] },
    ],
    truths: {
      beast: { label: 'A beast', clue: 'Fresh tracks the size of a house circle the furthest bones, and go away again.', truth: 'The giant was a beast of flesh and blood, the last of a kind thought extinct. It was not the last.' },
      god: { label: 'A god', clue: 'Priests sleeping among the bones all dream the same prayer, in a language none of them speaks.', truth: 'The giant was a god, slain in a war of gods before your people came. It is dead, but it is not entirely gone.' },
      engine: { label: 'A made thing', clue: 'Inside one great bone, under the surface, run seams of metal like veins.', truth: 'The giant was built. Someone made it as a weapon, and it fell here in a war no one remembers.' },
    },
    finale: (st) => `story_giants_${st.truth}`,
  },
  last_machine: {
    title: 'The Last Machine',
    intro: 'In the hall of your capital stands a machine your ancestors carried out of the old world before it ended: gears of unknown metal, a heart of glass, a thousand parts. It has not moved in living memory. Every generation has sworn to make it work again.',
    setup(state, civ) {
      civ.classesOpen = [...new Set([...(civ.classesOpen || []), 'craftsman'])];
      for (const f of ['engineering']) civ.research[f].bank = (civ.research[f].bank || 0) + 30;
      return civ.capital;
    },
    chapters: [
      { title: 'Taking It Apart', text: 'Nobody has opened the machine for a hundred years. Hands that build must learn how it was built.', reward: { iron: 60 },
        steps: [step('craftsfolk', 'Take a craftsman, engineer or artificer into your service.', 1, craftsfolk, 'companies'), step('learn', 'Complete a research project.', 1, (s, m) => newTechs(m), 'knowledge')] },
      { title: 'The Missing Parts', text: 'Parts are missing. Some might be forged; some might be found in the ruins of the old world.', reward: { research: { engineering: 60 } },
        steps: [step('workshop', 'Raise a second workshop to forge parts.', 2, (s, m) => built(s, m, 'workshop')), step('delve', 'Send your company into a ruin to look for parts.', 1, (s, m) => delvedAt(s, m, null), 'companies')] },
      { title: 'The First Turn', text: 'The machine is whole. Now the court knows what it does, and must decide whether to let it.', reward: { legitimacy: 5 },
        steps: [step('learn3', 'Learn three new techniques in all.', 3, (s, m) => newTechs(m), 'knowledge'), step('hold', 'Hold three settlements.', 3, settledN)] },
    ],
    truths: {
      weapon: { label: 'A weapon', clue: 'One part, cleaned, is a barrel; another is a lens that focuses heat.', truth: 'The machine is a weapon, built to end a war in the old world. Whole again, it could end one in this one.' },
      plenty: { label: 'An engine of plenty', clue: 'Seeds of a dozen plants are sealed in its glass heart.', truth: 'The machine is an engine of plenty: it turns water, sun and seed into food and warmth for a city.' },
      beacon: { label: 'A beacon', clue: 'When the glass heart is touched, it hums a note that echoes from somewhere very far away.', truth: 'The machine is a beacon. Turned on, it will call to whoever built it, wherever they are now.' },
    },
    finale: (st) => `story_machine_${st.truth}`,
  },
  first_kingdom: {
    title: 'The First Kingdom',
    intro: 'Your people have built their first lasting town. They have no prophecy, no curse and no lost homeland: only the land, and whatever they make of it.',
    setup() { return null; },
    chapters: [
      { title: 'Foundations', text: 'Know the land and claim it.', reward: { unity: 60 },
        steps: [step('survey', 'Survey four provinces.', 4, surveyedN), step('village', 'Found a village.', 2, settledN)] },
      { title: 'Learning and Daring', text: 'A kingdom grows by what it knows and what it dares.', reward: { gold: 80 },
        steps: [step('learn', 'Complete a research project.', 1, (s, m) => newTechs(m), 'knowledge'), step('delve', 'Send your company into a ruin.', 1, (s, m) => delvedAt(s, m, null), 'companies'), step('build', 'Construct a library or a temple.', 1, (s, m) => built(s, m, 'library') + built(s, m, 'temple'))] },
      { title: 'A Place in the World', text: 'Others are out there. The kingdom must decide what it stands for.', reward: { legitimacy: 5 },
        steps: [step('hold', 'Hold three settlements.', 3, settledN), step('meet', 'Meet a neighbouring court.', 1, (s, m) => Math.min(1, metCourts(s, m).size))] },
    ],
    finale: 'story_first_kingdom',
  },
};

export const isStory = (key) => !!STORIES[key];

// At the start of a new game: the origin's map situation, then the questline begins.
export function setupStory(state, civ, helpers) {
  const S = STORIES[civ.origin];
  if (!S) return;
  const t = S.setup(state, civ, helpers);
  civ.story = { chapter: 0, done: {}, target: t ?? null, set: false, finished: false, began: state.day };
  if (S.truths) civ.story.truth = drawTruth(state, civ, S); // ORG-02: the hidden truth, fixed when the world is made
}
// ORG-02: which truth is real, from the world's seed: the same origin tells a different story each world.
export function drawTruth(state, civ, S = STORIES[civ.origin]) {
  const keys = Object.keys(S.truths); // the hash itself: a first draw from a fresh stream leans toward one truth
  return keys[hashString(`truth:${state.seed}:${civ.id}:${civ.origin}`) % keys.length];
}
const finaleOf = (S, st) => (typeof S.finale === 'function' ? S.finale(st) : S.finale);
// what the court knows of the truth: nothing, a clue (after chapter I) or the truth (after chapter II)
export function truthView(civ) {
  const st = civ.story, S = st && STORIES[civ.origin];
  if (!S || !S.truths || !st.truth) return null;
  const T = S.truths[st.truth], known = st.finished || st.chapter >= 2 ? 'truth' : st.chapter >= 1 ? 'clue' : 'none';
  return { known, label: known === 'truth' ? T.label : null, clue: known !== 'none' ? T.clue : null, truth: known === 'truth' ? T.truth : null, count: Object.keys(S.truths).length };
}

// The current chapter, with each objective's progress (for the guide and the interface).
export function storyView(state, civ) {
  const st = civ.story, S = st && STORIES[civ.origin];
  if (!S) return null;
  const tname = st.target != null ? state.provinces[st.target].name : 'the place';
  const ch = S.chapters[Math.min(st.chapter, S.chapters.length - 1)];
  return {
    title: S.title, intro: S.intro, set: st.set, finished: st.finished, awaiting: !st.finished && st.chapter >= S.chapters.length,
    chapter: st.chapter, chapters: S.chapters.length, target: st.target,
    chTitle: ch.title, chText: ch.text,
    steps: ch.steps.map(x => {
      const have = st.done[`${st.chapter}:${x.id}`] != null ? x.n : Math.min(x.n, x.of(state, civ));
      return { id: x.id, text: x.t.replace('{target}', tname), have, n: x.n, ok: have >= x.n, panel: x.panel };
    }),
    legacy: civ.legacy ? ORIGIN_LEGACIES[civ.legacy] : null,
    mystery: truthView(civ),
  };
}

// What the current chapter still asks to be built (for AI courts running a story realm).
const BUILD_STEP = { library: 'library', temple: 'temple', workshop: 'workshop', farms: 'farm', build: 'library' };
export function storyBuilds(state, civ) {
  const st = civ.story, S = st && STORIES[civ.origin];
  if (!S || st.set || st.finished || st.chapter >= S.chapters.length) return [];
  return S.chapters[st.chapter].steps.filter(x => BUILD_STEP[x.id] && st.done[`${st.chapter}:${x.id}`] == null).map(x => BUILD_STEP[x.id]);
}

// Monthly: latch met objectives, close chapters, raise the concluding decision.
export function monthlyStories(state) {
  for (const civ of state.civs) {
    const st = civ.story, S = st && STORIES[civ.origin];
    if (!S || st.set || st.finished || st.chapter >= S.chapters.length) continue;
    const ch = S.chapters[st.chapter];
    for (const x of ch.steps) {
      const k = `${st.chapter}:${x.id}`;
      if (st.done[k] == null && x.of(state, civ) >= x.n) st.done[k] = state.day;
    }
    if (!ch.steps.every(x => st.done[`${st.chapter}:${x.id}`] != null)) continue;
    grant(civ, ch.reward);
    log(state, civ.id, `${S.title}: the chapter “${ch.title}” is complete.`);
    st.chapter++;
    if (S.truths && st.truth) { // ORG-02: a clue, then the truth
      const T = S.truths[st.truth];
      if (st.chapter === 1) log(state, civ.id, `${S.title}: a clue. ${T.clue}`, true);
      if (st.chapter === 2) log(state, civ.id, `${S.title}: the truth. ${T.truth}`, true);
    }
    if (st.chapter >= S.chapters.length) {
      // the concluding decision: a story event that waits half a year for the crown's answer
      (civ.chainQ ||= []).push({ ev: finaleOf(S, st), prov: civ.capital, due: state.day });
      notify(state, civ.id, { kind: 'chapter', story: civ.origin, chapter: st.chapter - 1, last: true });
    } else notify(state, civ.id, { kind: 'chapter', story: civ.origin, chapter: st.chapter - 1 });
  }
}

function grant(civ, r) {
  if (!r) return;
  for (const k of ['gold', 'timber', 'stone', 'iron']) if (r[k]) civ.stock[k] += r[k];
  if (r.unity) civ.unity = Math.min(1000, civ.unity + r.unity);
  if (r.authority) civ.authority = Math.min(500, civ.authority + r.authority);
  if (r.legitimacy) civ.legitimacy = Math.min(100, civ.legitimacy + r.legitimacy);
  if (r.research) for (const [f, v] of Object.entries(r.research)) if (civ.research[f]) civ.research[f].bank = (civ.research[f].bank || 0) + v;
}
export const rewardText = (r) => !r ? '' : [
  ...['gold', 'timber', 'stone', 'iron', 'unity', 'authority', 'legitimacy'].filter(k => r[k]).map(k => `+${r[k]} ${k}`),
  ...Object.entries(r.research || {}).map(([f, v]) => `+${v} ${f} research`),
].join(', ');

// The decision's legacy is set by its effect (`legacy` in decisions.js); the story ends there.
export function endStory(civ, legacy) {
  if (!ORIGIN_LEGACIES[legacy]) return;
  civ.legacy = legacy;
  if (civ.story) civ.story.finished = true;
}

// Optional: the player may put the questline aside (and take it up again while it is unfinished).
export function setAsideStory(state, civ, on = true) {
  if (!civ.story || civ.story.finished) return 'There is no unfinished story';
  civ.story.set = !!on;
  return null;
}

// What the origin label says in the creator: a story origin, or a starting tradition.
export const originKind = (k) => (ORIGINS[k] && ORIGINS[k].story ? 'story' : 'tradition');
