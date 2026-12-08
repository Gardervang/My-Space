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
  };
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
    if (st.chapter >= S.chapters.length) {
      // the concluding decision: a story event that waits half a year for the crown's answer
      (civ.chainQ ||= []).push({ ev: S.finale, prov: civ.capital, due: state.day });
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
