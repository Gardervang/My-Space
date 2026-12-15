// Paths of magic (MPA-01): every art a realm finds opens a questline, and the questline asks the
// crown, step by step, what the art is to become in the realm.
//
//  The questline. When the lore of an art reaches the realm (schools.js), its path begins:
//    I   First Lessons    research the founding technique and found the school
//    II  The Deeper Art   adepts (rank II) and practice: spells of the art cast, years of the school
//    III Mastery          masters (rank III) and more practice
//    IV  The Binding      grandmasters (rank IV) and long practice: only for a realm wholly devoted
//  Each of the first three chapters ends in a decision: embrace the art (devotion), embrace it with
//  safeguards (devotion, at a price, and a likelier binding), or keep it one art among many (breadth).
//
//  Devotion. A realm can be devoted to one art only. Each step deepens it (1 to 3): the art's spells
//  grow cheaper and its casters rest less; the realm's other arts grow weaker; and the realm itself
//  changes into a reflection of the art (standing bonuses and a new name for its people). Stepping
//  back (breadth on the devoted art) releases the devotion and the change fades.
//  Breadth. Each art kept as one among many makes every spell a little cheaper (at most 20%).
//
//  The Binding. A realm that walked all three steps of one art's path with it, to grandmasters, makes
//  a last attempt to master the art completely. It has two outcomes:
//    control  The art is mastered (Ascendancy). Its full power, stronger still, with no corruption:
//             the realm's land is cleansed of corruption and demon-ash, and the courts respect it.
//    pawn     The art masters the realm. Its power is greater yet, but the realm serves it: its other
//             arts wither, its courts are feared, and the land corrupts. The corruption starts at the
//             school's seat, spreads through the realm's land and into all it conquers, and seeps
//             across its borders. Corrupted land feeds the art mana but its people sicken and its
//             fields fail. And the art hungers: it must be fed with war and destruction (the dead of
//             the realm's wars, the land it conquers), or it makes demands, then feeds on the realm,
//             then devours its armies.
//  Reaching the Binding is the work of a long reign, but devotion shortens it: each step makes the
//  art's ranks 15% cheaper to study, and the devoted are likelier to receive a revelation (half the
//  work of a rank under study, or a chapter's practice fulfilled at once).
//  The odds: 45%, +10% for each step taken with safeguards, −10% for each embraced without, + the
//  preparations made for the attempt, +5% with a school of Abjuration or Exorcism (10% to 90%).
//
// State, all plain data: civ.arcana = { art: { ch, done: {step: day}, wait, over, began } },
// civ.devotion = { art, depth, embraced, tempered }, civ.breadth, civ.bound = { art, fate, day },
// civ.casts = { art: n }, civ.ab (the reflection's bonuses, read by bonus.js),
// p.corrupt (0–100) and p.corruptArt on provinces.
import { SCHOOLS, SCHOOL_ORDER, hasLore, schoolOf, MPA, pathCut } from './schools.js';
import { DECISIONS, EFFECT_HOOKS } from './decisions.js';
import { TECHS } from './data.js';
import { log, post, settledProvinces, formatDate } from './sim.js';
import { addTaint, taintOf } from './infernal.js';
import { rand } from './rng.js';
import { atWar, killFrom } from './war.js';
import { arcanaWeight } from './mind.js'; // LIS-01: a court answers the art by its nature
import { AGES, currentAge } from './ages.js'; // LATE-01

export const ARCANA = {
  practice: [0, 3, 8, 15],               // practice needed by chapter (II, III, IV)
  odds: { base: 0.45, temper: 0.1, embrace: -0.1, ward: 0.05, min: 0.1, max: 0.9 },
  prep: { wards: 0.15, sacrifice: 0.1, will: 0 },
  breadthMax: 5,
  reflect: { control: 4.5, pawn: 6 },    // the reflection's strength once bound (devotion steps count 1 each)
  corrupt: { seat: 40, capital: 30, near: 4, far: 1, spreadAt: 30, fringeAt: 60, fringe: 1, fringeCap: 25,
    heal: 1, healExorcism: 3, cleanse: 8, cleanseNear: 4, min: 10, growth: 0.1, happy: 0.05, farm: 0.4, mana: 25 },
  hunger: { start: 30, grow: 3, perTown: 0.2, perDead: 30, own: 0.5, perConquest: 10, restless: 50, starving: 80,
    demandPop: 0.015, demandStability: 15, starvePop: 0.02, starveCorrupt: 3, starveLegit: 2,
    devourArmy: 0.15, devourStability: 25, surge: 10, afterDevour: 70 },
  reveal: { base: 0.01, perDepth: 0.015, study: 0.5 },
  pawnBonus: { legit: -10, opinion: -25, happiness: -2, defence: 10 }, // LATE-01: the art defends its vessel
  bindAge: 4,                            // LATE-01: the Binding is endgame: no court attempts it before the fourth age
  ripen: { perYear: 0.02, max: 0.2 },    // LATE-01: each year a devoted court waits for the age, the Binding grows likelier
  hour: { waited: 6, fresh: 1.5 },        // LATE-02: once the age allows it, grandmasters choose their hour (up to 6 years after a long wait, 1.5 otherwise)
  early: 3,                               // LATE-02: a court fully ripened may attempt it in the third age
  controlBonus: { legit: 5, opinion: 5 },
  ashCleanse: 2,
};

// What each art makes of a devoted realm: what its people become at each step, what they are once the
// art is mastered or masters them, the standing bonus of one step, and what its corruption looks like.
export const PATH_ARTS = {
  arcane: { steps: ['Scholar-mages', 'A court of sorcerers', 'The Arcane Commonwealth'], control: 'The Archmagisterium', pawn: 'Thralls of the Weave', bonus: { research: 2 }, rot: 'unravelling', glyph: '✧' },
  conjuration: { steps: ['Gate-openers', 'A realm of many doors', 'The Gated Realm'], control: 'Lords of the Threshold', pawn: 'Doorways for Others', bonus: { siege: 4, authority: 0.3 }, rot: 'gate-wounds', glyph: '⌂' },
  abjuration: { steps: ['Ward-keepers', 'A warded people', 'The Unbreachable'], control: 'The Ward Eternal', pawn: 'Prisoners of the Circle', bonus: { defence: 4 }, rot: 'smothering wards', glyph: '⛉' },
  divination: { steps: ['Seers', 'A people who see far', 'The Watching Realm'], control: 'The All-Seeing Court', pawn: 'Slaves of the Vision', bonus: { research: 1, control: 2 }, rot: 'sleepless visions', glyph: '◉' },
  evocation: { steps: ['Storm-callers', 'A people of the storm', 'The Tempest Realm'], control: 'Masters of the Elements', pawn: 'Vessels of the Storm', bonus: { combat: 3 }, rot: 'storm-scar', glyph: 'ϟ' },
  pyromancy: { steps: ['Flame-touched', 'Children of the flame', 'The Pyre Realm'], control: 'The Kindled Throne', pawn: 'Fuel for the Fire', bonus: { combat: 2, siege: 3 }, rot: 'cinders', glyph: '🔥' },
  cryomancy: { steps: ['Frost-born', 'A people of the long winter', 'The Winter Realm'], control: 'The Winter Crown', pawn: 'Frozen Hearts', bonus: { defence: 3, upkeep: -3 }, rot: 'creeping rime', glyph: '❄' },
  necromancy: { steps: ['Grave-speakers', 'A people at peace with death', 'The Deathless Realm'], control: 'Masters of Death', pawn: 'Servants of the Grave', bonus: { upkeep: -4, recruitCost: -4 }, rot: 'grave-rot', glyph: '☠' },
  haruspicy: { steps: ['Omen-readers', 'A people of signs', 'The Augur Realm'], control: 'Keepers of Fate', pawn: 'Bound by the Entrails', bonus: { combat: 2, authority: 0.3 }, rot: 'bleeding omens', glyph: '☽' },
  druidism: { steps: ['Grove-kin', 'A people of root and leaf', 'The Green Realm'], control: 'The Wildwood Accord', pawn: 'Swallowed by the Green', bonus: { growth: 3, b_farm: 5 }, rot: 'strangling growth', glyph: '🌿' },
  divine: { steps: ['The Blessed', 'A people of answered prayer', 'The Holy Realm'], control: 'The Radiant Throne', pawn: 'Zealots of a Hungry Light', bonus: { legit: 3, happiness: 1 }, rot: 'blinding zeal', glyph: '☀' },
  illusion: { steps: ['Veil-weavers', 'A people of masks', 'The Veiled Realm'], control: 'Masters of the Veil', pawn: 'Lost in the Dream', bonus: { tax: 3, control: 2 }, rot: 'false light', glyph: '◐' },
  demonology: { steps: ['Rift-touched', 'A people who bargain', 'The Infernal Court'], control: 'Chainers of Demons', pawn: 'The Possessed', bonus: { combat: 4, opinion: -3 }, rot: 'hellscar', glyph: '⛧' },
  exorcism: { steps: ['Cleansers', 'A people of the pure flame', 'The Purified Realm'], control: 'Wardens of the Pure', pawn: 'Hunters Who Burn All', bonus: { happiness: 1, legit: 2 }, rot: 'scouring fire', glyph: '✠' },
  transmutation: { steps: ['Changers', 'A people who reshape the world', 'The Remade Realm'], control: 'Masters of Substance', pawn: 'The Unmade', bonus: { tax: 4, b_mine: 5 }, rot: 'unmaking', glyph: '⚗' },
};

const R = (state, civ) => rand(state, 'arcana:' + civ.id);
const L = (k) => SCHOOLS[k].label;
export const questOf = (civ, k) => civ.arcana?.[k] || null;
export const devotedTo = (civ) => civ.devotion?.art || null;
export const boundTo = (civ) => civ.bound || null;
export const isPawn = (civ) => civ?.bound?.fate === 'pawn';
export const isAscendant = (civ) => civ?.bound?.fate === 'control';

// practice: spells of the art cast, and each full year its school has worked
export function practiceOf(state, civ, k) {
  const s = schoolOf(civ, k);
  return (civ.casts?.[k] || 0) + (s ? Math.floor(Math.max(0, state.day - (s.day || 0)) / 365) : 0);
}

// ------------------------------------------------------------------ the chapters
const st = (id, t, n, of) => ({ id, t, n, of });
export const CHAPTERS = [
  { title: 'First Lessons', text: (k) => `The lore of ${L(k)} is only words until scholars master it and a school is founded to teach it.`,
    steps: (k) => [st('root', `Research ${TECHS[SCHOOLS[k].root].label}.`, 1, (s, c) => (c.known[SCHOOLS[k].root] ? 1 : 0)),
      st('school', `Found a school of ${L(k)}.`, 1, (s, c) => (schoolOf(c, k) ? 1 : 0))] },
  { title: 'The Deeper Art', text: (k) => `The school of ${L(k)} has its first students. To go deeper, it needs adepts, and practice.`,
    steps: (k) => [st('adept', `Raise the school to adepts (${TECHS[`school_${k}_2`].label}).`, 1, (s, c) => (c.known[`school_${k}_2`] ? 1 : 0)),
      st('practice', `Practise the art: cast its spells (each full year of the school counts too).`, ARCANA.practice[1], (s, c) => practiceOf(s, c, k))] },
  { title: 'Mastery', text: (k) => `The adepts of ${L(k)} want masters, and the art wants to be used.`,
    steps: (k) => [st('master', `Raise the school to masters (${TECHS[`school_${k}_3`].label}).`, 1, (s, c) => (c.known[`school_${k}_3`] ? 1 : 0)),
      st('practice', 'Practise the art further.', ARCANA.practice[2], (s, c) => practiceOf(s, c, k))] },
  { title: 'The Binding', text: (k) => `The realm has given itself to ${L(k)}. Only one step is left: to master the art completely, or be mastered by it.`,
    steps: (k) => [st('grand', `Raise the school to grandmasters (${TECHS[`school_${k}_4`].label}).`, 1, (s, c) => (c.known[`school_${k}_4`] ? 1 : 0)),
      st('practice', 'Practise the art until it answers like breath.', ARCANA.practice[3], (s, c) => practiceOf(s, c, k))] },
];

// ------------------------------------------------------------------ the decisions
const devNeed = (k) => (s, c) => (c.bound ? `Your realm is already bound to ${L(c.bound.art)}`
  : c.devotion?.art && c.devotion.art !== k ? `Your realm is devoted to ${L(c.devotion.art)}: only one art can be embraced` : null);
const TEXT = [
  null,
  (k) => `The first students of ${L(k)} in {prov} have learned enough to be dangerous. Their masters ask {ruler} how far {realm} means to go with the art: give the realm to it, or keep it one craft among many?`,
  (k) => `The adepts of ${L(k)} in {prov} can do things no one in {realm} has seen. They ask for more: more students, more freedom, more of the realm's heart. What will {ruler} allow?`,
  (k) => `Masters of ${L(k)} walk the streets of {prov}, and the people have begun to change around them. Will {ruler} let the art remake the realm, or step back while there is time?`,
];
// The decisions are made once every module has loaded (schools.js and decisions.js take part in an
// import cycle with sim.js, so nothing of theirs is touched while this module is being evaluated).
let made = false;
export function arcanaEvents() {
  if (made) return;
  made = true;
  hooks();
  for (const k of SCHOOL_ORDER) {
    const P = PATH_ARTS[k];
    for (let n = 1; n <= 3; n++) {
      DECISIONS[`arc_${k}_${n}`] = {
        title: `${L(k)}: ${['', 'the art stirs', 'the adepts ask', 'the art remakes'][n]}`, glyph: P.glyph, scope: 'settled', chain: true, raised: true, wait: 120, stream: 'arcana', arcana: k, // raised by the path, not by a choice
        text: TEXT[n](k),
        options: [
          { label: `Embrace ${L(k)}`, eff: { mana: 40 * n, research: { supernatural: 40 * n }, arcana: { art: k, pick: 'embrace', n } }, need: devNeed(k), ai: (st, c) => arcanaWeight(c, 'embrace') ?? 1 },
          { label: 'Embrace it, with safeguards', eff: { gold: -60 * n, arcana: { art: k, pick: 'temper', n } }, need: devNeed(k), ai: (st, c) => arcanaWeight(c, 'temper') ?? 2 },
          { label: n === 1 ? 'Keep it one art among many' : 'Step back: one art among many', eff: { research: { supernatural: 30 * n }, arcana: { art: k, pick: 'broad', n } }, ai: (st, c) => arcanaWeight(c, 'broad') ?? 2, auto: true },
        ],
      };
    }
    DECISIONS[`arc_${k}_bind`] = {
      title: `${L(k)}: the Binding`, glyph: P.glyph, scope: 'settled', chain: true, raised: true, wait: 365, stream: 'arcana', arcana: k,
      text: `The grandmasters of ${L(k)} gather in {prov}. The art has grown too strong to be left half-held: {ruler} must try to master it completely. If the attempt fails, the art will master {realm} instead.`,
      options: [
        { label: 'Bind it with wards and long preparation', eff: { gold: -200, mana: -100, binding: { art: k, prep: 'wards' } }, ai: (st, c) => arcanaWeight(c, 'wards') ?? 2 },
        { label: 'Bind it with a great sacrifice', eff: { pop: -0.03, binding: { art: k, prep: 'sacrifice' } }, ai: (st, c) => arcanaWeight(c, 'sacrifice') ?? 1 },
        { label: 'Bind it by will alone', eff: { binding: { art: k, prep: 'will' } }, ai: (st, c) => arcanaWeight(c, 'will') ?? 1, auto: true },
      ],
    };
  }
}
queueMicrotask(arcanaEvents);
function hooks() {
  EFFECT_HOOKS.arcana = {
    apply: (state, civ, e) => choose(state, civ, e),
    text: (e, civ) => {
      const k = e.art, d = civ?.devotion?.art === k ? civ.devotion.depth : 0;
      if (e.pick === 'broad') {
        const b = Math.min(ARCANA.breadthMax, (civ?.breadth || 0) + 1), out = [];
        if (d && !civ.bound) out.push(`release the devotion to ${L(k)} (its strength and the change it made fade)`);
        out.push(`breadth: every art ${Math.round(Math.min(MPA.broadMax, MPA.broad * b) * 100)}% cheaper`);
        if (e.n >= 3) out.push(`the path of ${L(k)} ends here`);
        return out.join('; ');
      }
      const next = Math.min(3, d + 1);
      return `devotion to ${L(k)} ${next} of 3: its spells cost ${Math.round(next * MPA.devote * 100)}% less, other arts ${Math.round(next * MPA.other * 100)}% more; the realm becomes known as ${PATH_ARTS[k].steps[next - 1]}${e.pick === 'temper' ? '; safeguards: the Binding +10% likelier to hold' : '; the Binding 10% less likely to hold'}`;
    },
  };
  EFFECT_HOOKS.binding = {
    apply: (state, civ, e) => bind(state, civ, e),
    text: (e, civ) => `the last attempt to master ${L(e.art)}: ${Math.round(bindOdds(civ || {}, e.art, e.prep) * 100)}% it holds (Ascendancy, no corruption), otherwise the realm becomes its pawn and its land corrupts`,
  };
}
export const arcanaEventIds = () => { arcanaEvents(); return Object.keys(DECISIONS).filter(id => DECISIONS[id].arcana); };

// the chance the Binding holds
export function bindOdds(civ, k, prep = 'will') {
  const d = civ.devotion?.art === k ? civ.devotion : { embraced: 0, tempered: 0 }, O = ARCANA.odds;
  const ward = schoolOf(civ, 'abjuration') || schoolOf(civ, 'exorcism') ? O.ward : 0;
  const p = O.base + O.temper * (d.tempered || 0) + O.embrace * (d.embraced || 0) + (ARCANA.prep[prep] || 0) + ward + (d.ripe || 0);
  return Math.round(Math.max(O.min, Math.min(O.max, p)) * 100) / 100;
}

// ------------------------------------------------------------------ what the art makes of the realm
export function reflectionOf(civ) {
  const d = civ.devotion;
  if (!d?.art || !d.depth) return null;
  const P = PATH_ARTS[d.art], b = civ.bound?.art === d.art ? civ.bound.fate : null;
  return { art: d.art, depth: d.depth, fate: b, title: b ? P[b] : P.steps[Math.min(3, d.depth) - 1], mult: b ? ARCANA.reflect[b] : d.depth };
}
export function reflect(civ) {
  const r = reflectionOf(civ);
  if (!r) { civ.ab = null; return; }
  const ab = {};
  for (const [key, v] of Object.entries(PATH_ARTS[r.art].bonus)) ab[key] = Math.round(v * r.mult * 100) / 100;
  for (const [key, v] of Object.entries(r.fate === 'pawn' ? ARCANA.pawnBonus : r.fate === 'control' ? ARCANA.controlBonus : {})) ab[key] = Math.round(((ab[key] || 0) + v) * 100) / 100;
  civ.ab = ab;
}
const BONUS_WORDS = { research: 'research a month', siege: '% siege', authority: 'Authority a month', defence: '% defence', control: 'control', combat: '% combat', upkeep: '% army upkeep', recruitCost: '% recruiting cost', growth: '% growth', b_farm: '% farm output', legit: 'legitimacy', happiness: 'happiness', tax: '% taxes', opinion: 'opinion of other courts', b_mine: '% mine output' };
export const bonusText = (ab) => Object.entries(ab || {}).map(([k, v]) => `${v > 0 ? '+' : ''}${v}${/^[%]/.test(BONUS_WORDS[k] || '') ? '' : ' '}${BONUS_WORDS[k] || k}`).join(', ');

function choose(state, civ, e) {
  const k = e.art, q = questOf(civ, k), n = e.n || 1;
  let note = '';
  if (e.pick === 'embrace' || e.pick === 'temper') {
    if (civ.bound || (civ.devotion?.art && civ.devotion.art !== k)) return '';
    const d = (civ.devotion?.art === k ? civ.devotion : (civ.devotion = { art: k, depth: 0, embraced: 0, tempered: 0 }));
    d.depth = Math.min(3, d.depth + 1);
    d[e.pick === 'embrace' ? 'embraced' : 'tempered']++;
    reflect(civ);
    const r = reflectionOf(civ);
    note = `${civ.short} gives itself to ${L(k)} (devotion ${d.depth} of 3): the realm becomes known as ${r.title}`;
    log(state, civ.id, `${note}. ${bonusText(civ.ab)}; the art's spells cost ${Math.round(pathCut(civ, k) * 100)}% less, the realm's other arts grow weaker.`, true);
  } else {
    if (civ.devotion?.art === k && !civ.bound) {
      note = `the devotion to ${L(k)} is released, and what it made of the realm fades`;
      civ.devotion = null; reflect(civ);
    }
    civ.breadth = Math.min(ARCANA.breadthMax, (civ.breadth || 0) + 1);
    note = [note, `breadth ${civ.breadth}: every art costs ${Math.round(Math.min(MPA.broadMax, MPA.broad * civ.breadth) * 100)}% less`].filter(Boolean).join('; ');
  }
  if (q) {
    q.wait = false;
    const full = civ.devotion?.art === k && civ.devotion.depth >= 3 && !civ.bound;
    if (n >= 3 && !full) { q.over = state.day || 1; note += `. The path of ${L(k)} ends here: the art settles into the realm`; }
  }
  return note;
}

function bind(state, civ, e) {
  const k = e.art, q = questOf(civ, k);
  if (q) { q.wait = false; q.over = state.day || 1; }
  if (civ.bound || civ.devotion?.art !== k) return '';
  const odds = bindOdds(civ, k, e.prep), held = R(state, civ) < odds;
  civ.bound = { art: k, fate: held ? 'control' : 'pawn', day: state.day, odds };
  if (!held) { civ.bound.hunger = ARCANA.hunger.start; civ.bound.seen = Object.fromEntries(state.civs.map(o => [o.id, fallenOf(o)])); }
  reflect(civ);
  const r = reflectionOf(civ), seat = schoolOf(civ, k)?.seat ?? civ.capital;
  if (held) {
    log(state, civ.id, `The Binding holds. ${civ.short} has mastered ${L(k)} completely: the realm is now known as ${r.title}. ${bonusText(civ.ab)}. Its land will know no corruption.`, true);
    for (const o of state.civs) if (o.id !== civ.id && !o.fallen) log(state, o.id, `${civ.short} has mastered ${L(k)} completely. Its court is spoken of with awe.`);
    return `the Binding holds: ${r.title}`;
  }
  corruptAt(state, seat, ARCANA.corrupt.seat, k);
  if (civ.capital !== seat) corruptAt(state, civ.capital, ARCANA.corrupt.capital, k);
  log(state, civ.id, `The Binding fails. ${L(k)} has mastered ${civ.short}: the realm is now known as ${r.title}. The art's power is greater than ever, but the realm serves it now: ${PATH_ARTS[k].rot} spreads from ${state.provinces[seat].name}, and the art must be fed with war and destruction, or it will feed on the realm. ${bonusText(civ.ab)}.`, true);
  for (const o of state.civs) if (o.id !== civ.id && !o.fallen) log(state, o.id, `Something has gone wrong in ${civ.short}: ${L(k)} has taken hold of its court, and ${PATH_ARTS[k].rot} creeps across its land.`);
  return `the Binding fails: ${r.title}`;
}

// ------------------------------------------------------------------ corruption
export const corruptOf = (p) => (p && p.corrupt) || 0;
export function corruptAt(state, pid, n, art) {
  const p = state.provinces[pid]; if (!p) return;
  const owner = p.owner != null ? state.civs[p.owner] : null;
  if (n > 0 && isAscendant(owner)) return; // a land whose art is mastered does not corrupt
  p.corrupt = Math.max(0, Math.min(100, Math.round(((p.corrupt || 0) + n) * 10) / 10));
  if (n > 0 && art) p.corruptArt = art;
  if (!p.corrupt) { delete p.corrupt; delete p.corruptArt; }
}

function monthlyCorruption(state) {
  const C = ARCANA.corrupt, add = new Map(), up = (id, n, art) => { const x = add.get(id) || { n: 0, art }; x.n += n; add.set(id, x); };
  const any = state.provinces.some(p => p.corrupt) || state.civs.some(c => isPawn(c) && !c.fallen);
  if (!any) return;
  for (const p of state.provinces) {
    const owner = p.owner != null ? state.civs[p.owner] : null;
    if (isPawn(owner)) {
      // the realm's own land: it spreads from corrupted land, slowly everywhere else; what it conquers too
      const k = owner.bound.art, seat = schoolOf(owner, k)?.seat;
      const near = p.id === seat || corruptOf(p) >= C.spreadAt || p.neighbors.some(n => corruptOf(state.provinces[n]) >= C.spreadAt);
      up(p.id, near ? C.near : C.far, k);
      // and it seeps across the border
      if (corruptOf(p) >= C.fringeAt) for (const n of p.neighbors) {
        const q = state.provinces[n];
        if (q.owner !== owner.id && corruptOf(q) < C.fringeCap) up(n, C.fringe, k);
      }
    }
  }
  for (const p of state.provinces) {
    const a = add.get(p.id);
    if (!a && !p.corrupt) continue;
    const owner = p.owner != null ? state.civs[p.owner] : null;
    if (a) { corruptAt(state, p.id, a.n, a.art); continue; }
    corruptAt(state, p.id, -(owner?.known?.exorcism || schoolOf(owner || {}, 'exorcism') ? C.healExorcism : C.heal));
  }
  // the ledger: corrupted land sickens its people and fails its fields; a pawn's art drinks from it
  for (const civ of state.civs) {
    if (civ.mods) civ.mods = civ.mods.filter(m => m.src !== 'Corrupted land');
    let mana = 0;
    for (const p of state.provinces) {
      if (p.owner !== civ.id || corruptOf(p) < C.min) continue;
      const n = corruptOf(p);
      (civ.mods ||= []).push({ key: 'growth', amt: -Math.round(n * C.growth), until: state.day + 40, prov: p.id, src: 'Corrupted land' });
      (civ.mods ||= []).push({ key: 'happiness', amt: -Math.max(1, Math.round(n * C.happy)), until: state.day + 40, prov: p.id, src: 'Corrupted land' });
      (civ.mods ||= []).push({ key: 'b_farm', amt: -Math.round(n * C.farm), until: state.day + 40, prov: p.id, src: 'Corrupted land' });
      if (isPawn(civ)) mana += n / C.mana;
    }
    if (mana >= 1) post(civ, 'mana', Math.round(mana), 'corruption');
  }
}

// Ascendancy: the realm's land, and the land beside it, is cleansed
function monthlyAscendancy(state) {
  for (const civ of state.civs) {
    if (!isAscendant(civ) || civ.fallen) continue;
    for (const p of state.provinces) {
      if (p.owner !== civ.id) continue;
      if (p.corrupt) corruptAt(state, p.id, -ARCANA.corrupt.cleanse);
      if (taintOf(p)) addTaint(state, p.id, -ARCANA.ashCleanse);
      for (const n of p.neighbors) if (state.provinces[n].corrupt && state.provinces[n].owner !== civ.id) corruptAt(state, n, -ARCANA.corrupt.cleanseNear);
    }
  }
}

// ------------------------------------------------------------------ the pawn's hunger
// A mastered realm sustains the art that rules it, and the art feeds only on war and destruction:
// the dead of the realm's wars (its enemies' in full, its own at half) and the land it conquers.
// Its hunger (0–100) grows every month, faster the larger the realm. Sated, the art is stronger
// still; restless, it makes demands; starving, it feeds on the realm itself; at 100 it devours.
export const hungerOf = (civ) => (isPawn(civ) ? Math.round(civ.bound.hunger ?? 0) : 0);
export const hungerStage = (h) => (h <= MPA.satedAt ? 'sated' : h < ARCANA.hunger.restless ? 'fed' : h < ARCANA.hunger.starving ? 'restless' : 'starving');
const fallenOf = (c) => c.stats?.fallen || 0;
function feed(state, civ) {
  const b = civ.bound, H = ARCANA.hunger, seen = (b.seen ||= {});
  let blood = 0;
  for (const o of state.civs) {
    const now = fallenOf(o), was = seen[o.id] ?? now;
    seen[o.id] = now;
    if (now <= was) continue;
    if (o.id === civ.id) blood += (now - was) * H.own;
    else if (atWar(state, civ.id, o.id)) blood += now - was;
  }
  const feast = b.feast || 0; b.feast = 0;
  const fed = blood / H.perDead + feast * H.perConquest;
  const grow = H.grow + settledProvinces(state, civ).length * H.perTown;
  b.hunger = Math.round(Math.max(0, Math.min(100, (b.hunger ?? 0) + grow - fed)) * 10) / 10;
  b.fedLast = Math.round(fed * 10) / 10;
  return fed;
}
function hunger(state, civ) {
  feed(state, civ);
  const b = civ.bound, H = ARCANA.hunger, k = b.art, h = b.hunger;
  const towns = settledProvinces(state, civ);
  if (!towns.length) return;
  const worst = () => [...towns].sort((x, y) => corruptOf(y) - corruptOf(x) || x.id - y.id)[0];
  if (h >= 100) {
    // it devours: an army, or the soldiers at home, and the heart of the realm
    const army = state.armies.filter(a => a.civ === civ.id && a.men > 0).sort((x, y) => y.men - x.men || x.id - y.id)[0];
    let lost = 0;
    if (army) lost = killFrom(state, army, 'men', Math.max(1, Math.floor(army.men * H.devourArmy)));
    else { lost = Math.floor(civ.troops * H.devourArmy); civ.troops -= lost; civ.stats.deaths += lost; }
    const cap = state.provinces[civ.capital];
    if (cap) cap.stability = Math.max(0, (cap.stability ?? 50) - H.devourStability);
    for (const p of towns) corruptAt(state, p.id, H.surge, k);
    b.hunger = H.afterDevour;
    log(state, civ.id, `${L(k)} has gone unfed too long and devours: ${lost.toLocaleString('en')} soldiers${army ? ` of the ${army.name}` : ''} are gone, the capital reels, and the corruption surges.`, true);
    return;
  }
  if (h >= H.starving) {
    // it feeds on the realm that will not feed it
    const p = worst(), n = Math.round(p.pop.civilians * H.starvePop);
    p.pop.civilians -= n; civ.stats.deaths += n;
    for (const q of towns) corruptAt(state, q.id, H.starveCorrupt, k);
    civ.legitimacy = Math.max(0, civ.legitimacy - H.starveLegit);
    log(state, civ.id, `${L(k)} is starving and feeds on its own: ${n.toLocaleString('en')} people of ${p.name} are taken. Feed it with war, or it will devour the realm.`, true);
    return;
  }
  if (h >= H.restless && R(state, civ) < (h - H.restless + 10) / 100) {
    if (R(state, civ) < 0.5) {
      const p = worst(), n = Math.round(p.pop.civilians * H.demandPop);
      p.pop.civilians -= n; civ.stats.deaths += n;
      log(state, civ.id, `${L(k)} grows restless and demands its due: ${n.toLocaleString('en')} people of ${p.name} are given to the art.`, true);
    } else {
      const p = towns[Math.floor(R(state, civ) * towns.length)];
      p.stability = Math.max(0, (p.stability ?? 50) - H.demandStability);
      log(state, civ.id, `${L(k)} grows restless and demands its due: the people of ${p.name} are made to serve it, and the town's stability falls by ${H.demandStability}.`, true);
    }
  }
}

// ------------------------------------------------------------------ revelations
// Luck: now and then the art reveals itself to a realm that walks its path. The more devoted, the
// likelier. A revelation fulfils the chapter's practice, or does half the work of a rank in study.
function revelation(state, civ, k, q) {
  const d = civ.devotion?.art === k ? civ.devotion.depth : 0;
  if (R(state, civ) >= ARCANA.reveal.base + ARCANA.reveal.perDepth * d) return;
  const steps = CHAPTERS[q.ch].steps(k), rank = steps[0], practice = steps[1];
  const r = civ.research.supernatural, rankTech = q.ch >= 1 ? `school_${k}_${q.ch + 1}` : null;
  if (rankTech && !civ.known[rankTech] && r?.active === rankTech) {
    const add = Math.round((r.cost || TECHS[rankTech].cost) * ARCANA.reveal.study);
    r.progress = Math.round((r.progress + add) * 100) / 100;
    log(state, civ.id, `A revelation of ${L(k)}: the masters see in a night what years of study would have shown them (${TECHS[rankTech].label}: +${add}).`, true);
  } else if (practice && q.done[`${q.ch}:${practice.id}`] == null && rank.of(state, civ) >= 1) {
    q.done[`${q.ch}:${practice.id}`] = state.day;
    log(state, civ.id, `A revelation of ${L(k)}: the art answers your adepts as if they had practised it all their lives. The chapter “${CHAPTERS[q.ch].title}” needs no more practice.`, true);
  }
}

// LATE-02: the Binding belongs to the fourth age; a court whose art has fully ripened may dare it in the third
export function bindAllowed(state, civ) {
  const a = currentAge(state);
  return a >= ARCANA.bindAge || (a >= ARCANA.early && (civ.devotion?.ripe || 0) >= ARCANA.ripen.max);
}

// ------------------------------------------------------------------ monthly
export function monthlyArcana(state) {
  arcanaEvents();
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    // a path opens with every art whose lore the realm holds
    for (const k of SCHOOL_ORDER) if (hasLore(civ, k) && !questOf(civ, k)) {
      (civ.arcana ||= {})[k] = { ch: 0, done: {}, wait: false, over: 0, began: state.day };
      log(state, civ.id, `A path of magic opens: ${L(k)}. ${CHAPTERS[0].text(k)}`);
    }
    for (const k of Object.keys(civ.arcana || {})) {
      const q = civ.arcana[k];
      if (q.over || q.wait || !SCHOOLS[k]) continue;
      if (q.ch >= 3 && !(civ.devotion?.art === k && civ.devotion.depth >= 3 && !civ.bound)) { q.over = state.day || 1; continue; }
      const ch = CHAPTERS[q.ch], steps = ch.steps(k);
      if (q.ch >= 1) revelation(state, civ, k, q);
      for (const x of steps) if (q.done[`${q.ch}:${x.id}`] == null && x.of(state, civ) >= x.n) q.done[`${q.ch}:${x.id}`] = state.day;
      if (!steps.every(x => q.done[`${q.ch}:${x.id}`] != null)) continue;
      if (q.ch >= 3 && !bindAllowed(state, civ)) { // LATE-01: the grandmasters wait for the age; the art ripens meanwhile
        if (!q.ripening) { q.ripening = state.day || 1; log(state, civ.id, `${L(k)}: the grandmasters are ready, but the world is not. The Binding cannot be attempted before the ${AGES[ARCANA.bindAge].name}; every year of waiting makes it likelier to hold, and a court whose art has fully ripened may dare it in the ${AGES[ARCANA.early].name}.`, true); }
        civ.devotion.ripe = Math.round(Math.min(ARCANA.ripen.max, (civ.devotion.ripe || 0) + ARCANA.ripen.perYear / 12) * 10000) / 10000;
        continue;
      }
      if (q.ch >= 3) { // LATE-02: the grandmasters choose their hour, so the courts of the world do not all bind in one season
        if (q.hour == null) {
          const span = civ.ai ? (q.ripening ? ARCANA.hour.waited : ARCANA.hour.fresh) * 365 : 0; // a player's court is ready when its ruler is
          q.hour = (state.day || 1) + Math.floor(rand(state, 'bind:' + civ.id) * span);
          if (q.hour > state.day) log(state, civ.id, `${L(k)}: the age has come. The grandmasters will choose their hour for the Binding (by ${formatDate(q.hour)}).`, true);
        }
        if (state.day < q.hour) continue;
      }
      const seat = schoolOf(civ, k)?.seat ?? civ.capital;
      const ev = q.ch >= 3 ? `arc_${k}_bind` : `arc_${k}_${q.ch + 1}`;
      log(state, civ.id, `${L(k)}: the chapter “${ch.title}” is complete.`);
      q.ch++; q.wait = true;
      (civ.chainQ ||= []).push({ ev, prov: seat, due: state.day });
    }
    if (isPawn(civ)) hunger(state, civ);
  }
  monthlyCorruption(state);
  monthlyAscendancy(state);
}

// For the interface: the path of one art, with each objective's progress.
export function pathView(state, civ, k) {
  const q = questOf(civ, k);
  if (!q) return null;
  const ch = CHAPTERS[Math.min(3, q.ch)];
  const steps = q.over || q.wait ? [] : ch.steps(k).map(x => {
    const have = q.done[`${q.ch}:${x.id}`] != null ? x.n : Math.min(x.n, x.of(state, civ));
    return { text: x.t, have, n: x.n, ok: have >= x.n };
  });
  return { k, ch: q.ch, title: ch.title, text: ch.text(k), steps, wait: q.wait, over: !!q.over, chapters: 4,
    ripening: q.ripening && !q.wait && !q.over && !bindAllowed(state, civ) ? { age: AGES[ARCANA.bindAge].name, early: AGES[ARCANA.early].name, ripe: civ.devotion?.ripe || 0, max: ARCANA.ripen.max } : null, // LATE-01
    hour: q.ch >= 3 && !q.wait && !q.over && q.hour > state.day ? q.hour : null }; // LATE-02
}
export function realmPath(state, civ) {
  const r = reflectionOf(civ);
  return {
    devotion: civ.devotion || null, breadth: civ.breadth || 0, bound: civ.bound || null, reflection: r,
    bonus: bonusText(civ.ab), corrupted: state.provinces.filter(p => p.owner === civ.id && corruptOf(p) >= ARCANA.corrupt.min).length,
    odds: civ.devotion?.art && !civ.bound ? bindOdds(civ, civ.devotion.art) : null,
  };
}
