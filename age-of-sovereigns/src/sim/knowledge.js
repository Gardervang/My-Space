// Emergent knowledge (EKP): what a realm does shapes what it is offered to learn.
//
// Offers stay drawn from what the realm could learn (prerequisites and evidence still apply),
// but each eligible technique is weighted by the realm's activities: a realm at war is offered
// military study more often, a coastal one navigation, a mining one metallurgy, one that delves
// ruins lost lore. Nothing is unlocked by activity; it only shifts the odds.
//
// Directed research is the guard against bad luck: any eligible ordinary technique of a field
// can be pursued deliberately, at half again its cost. Discoveries (hidden branches) cannot be
// directed: they must be found first.
import { schoolGate } from './schools.js'; // MSC-01
import { engineStudyMult } from './industry.js'; // IND-01
import { isAny } from './professions.js';
import { TECHS, BRANCHES, FIELDS, SCHOLARS, LABEL } from './data.js';
import { settledProvinces, techAvailable, log, has, hasNode } from './sim.js';

const share = (n, d) => (d ? Math.min(1, n / d) : 0);
const builds = (state, civ, type) => settledProvinces(state, civ).reduce((s, p) => s + p.settlement.buildings.filter(b => b.type === type).length, 0);
const recentWar = (state, civ) => state.wars.some(w => (w.att.includes(civ.id) || w.def.includes(civ.id)) && (!w.ended || state.day - w.ended <= 10 * 365));

// Each activity: how strongly the realm practises it (0–1), and the techniques and branches it draws study toward.
export const ACTIVITIES = {
  war: { label: 'your wars', of: (s, c) => (recentWar(s, c) ? 1 : 0) + share((c.lessons && Object.keys(c.lessons).length) || 0, 2) * 0.5,
    techs: ['drill_regulations', 'professional_regiments', 'longbows', 'logistics', 'plate_armour', 'siege_engineering', 'fortification', 'steel_making', 'field_surgery'] },
  sea: { label: 'your coastal towns', of: (s, c) => { const t = settledProvinces(s, c); return share(t.filter(p => p.seas && p.seas.length).length * 2, t.length || 1); },
    techs: ['cartography', 'star_calendars', 'astronomy', 'shipwrights', 'navigation', 'guild_charters'] },
  ruins: { label: 'your expeditions into ruins', of: (s, c) => share(s.expeditions.filter(e => e.civ === c.id).length + (c.discoveries || []).length + (c.sanctums || 0), 3),
    techs: ['systematic_inquiry', 'ruin_lore', 'arcane_theory', 'crystal_lore', 'cartography'], branch: 'relic' },
  faith: { label: 'your temples', of: (s, c) => share(builds(s, c, 'temple'), 3),
    techs: ['poor_relief', 'folk_remedies', 'warding_circles', 'liturgy'], branch: 'divine' },
  mining: { label: 'your mines', of: (s, c) => share(builds(s, c, 'mine') + builds(s, c, 'quarry') + builds(s, c, 'colliery'), 4),
    techs: ['ironworking', 'deep_excavation', 'refined_metallurgy', 'steel_making', 'masonry', 'mechanical_principles', 'coal_prospecting', 'blast_furnace'], branch: 'machine' },
  forest: { label: 'your forest settlements', of: (s, c) => { const t = settledProvinces(s, c); return share(t.filter(p => p.terrain === 'forest').length * 2, t.length || 1); },
    techs: ['folk_remedies', 'alchemy', 'grove_rites', 'heartwood_pact', 'herbalism'], branch: 'verdant' },
  undead: { label: 'your encounters with the dead', of: (s, c) => (c.magic?.deathly ? 0.6 : 0) + (s.civs.some(o => o !== c && o.laws?.reanimation === 'permitted') ? 0.4 : 0),
    techs: ['death_lore', 'warding_circles', 'liturgy'], branch: 'deathly' },
  horse: { label: 'your horse herds', of: (s, c) => share(builds(s, c, 'stud'), 2) * 0.5 + share(s.armies.filter(a => a.civ === c.id).reduce((x, a) => x + Object.entries(a.mix || {}).reduce((y, [k, n]) => y + (/horse|knights|lancers|cavalry/.test(k) ? n : 0), 0), 0), 500) * 0.5,
    techs: ['horse_breeding', 'logistics', 'drill_regulations', 'professional_regiments'] },
  trade: { label: 'your trade', of: (s, c) => share(s.treaties.filter(t => t.kind === 'trade' && (t.a === c.id || t.b === c.id)).length + builds(s, c, 'market'), 3),
    techs: ['guild_charters', 'census_rolls', 'diplomatic_corps', 'road_building', 'water_mills', 'navigation'] },
  learning: { label: 'your libraries', of: (s, c) => share(builds(s, c, 'library') + 2 * builds(s, c, 'academy'), 4),
    techs: ['public_archives', 'astronomy', 'civil_service', 'systematic_inquiry', 'alchemy', 'arcane_theory'] },
  farming: { label: 'your fields', of: (s, c) => share(builds(s, c, 'farm'), 10),
    techs: ['crop_rotation', 'irrigation', 'water_mills', 'herbalism'] },
};
export const AFFINITY = 3;        // weight of a technique = 1 + AFFINITY × the strongest activity that draws toward it
export const DIRECT_MULT = 1.5;   // directed research costs half again as much

// The activities behind a technique, strongest first (only those actually practised).
export function drawsToward(state, civ, id) {
  const T = TECHS[id];
  const out = [];
  for (const [k, A] of Object.entries(ACTIVITIES)) {
    if (!A.techs.includes(id) && !(A.branch && T?.branch === A.branch)) continue;
    const v = Math.min(1, A.of(state, civ));
    if (v > 0) out.push({ id: k, label: A.label, v });
  }
  return out.sort((a, b) => b.v - a.v);
}
export const offerWeight = (state, civ, id) => 1 + AFFINITY * (drawsToward(state, civ, id)[0]?.v || 0);
// Why an offer is there, in words (null when it is chance alone).
export function offerReason(state, civ, id) {
  const d = drawsToward(state, civ, id).filter(x => x.v >= 0.3);
  return d.length ? `Drawn by ${d.slice(0, 2).map(x => x.label).join(' and ')}` : null;
}
// A weighted pick from a pool, on the given random draw (0–1).
export function weightedPick(state, civ, pool, u) {
  const w = pool.map(id => offerWeight(state, civ, id));
  let x = u * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { x -= w[i]; if (x < 0) return i; }
  return pool.length - 1;
}

// ------------------------------------------------------------------ directed research
// Breadth: a realm's scholars are spread thin across the branches it studies. Each other branch the
// realm has learned from makes a branch technique 50% dearer, so realms tend to deepen one or two.
export const BREADTH = 0.5;
export const branchesStudied = (civ) => [...new Set(Object.keys(civ.known).map(id => TECHS[id]?.branch).filter(Boolean))];
export function breadthMult(civ, id) {
  const b = TECHS[id]?.branch;
  return b ? 1 + BREADTH * branchesStudied(civ).filter(x => x !== b).length : 1;
}
// MPA-01: a realm devoted to an art studies its ranks faster (15% less for each step of devotion)
const devotedMult = (civ, id) => (TECHS[id]?.mastery && civ.devotion?.art === TECHS[id].mastery ? 1 - 0.15 * Math.min(3, civ.devotion.depth || 0) : 1);
export const studyCost = (civ, id) => Math.round(TECHS[id].cost * breadthMult(civ, id) * devotedMult(civ, id) * engineStudyMult(civ, id)); // IND-01: an industrial realm studies the machines for less
export const directMult = (civ) => (hasNode(civ, 'ingenuity', 'patent_rolls') ? 1.25 : DIRECT_MULT);
export function directCost(civ, id) { return Math.round(studyCost(civ, id) * directMult(civ)); }
// research offers per field: one, so each field's next study is a single opportunity (Open Inquiry adds a second)
export const offerSlots = (civ) => 1 + (hasNode(civ, 'scholarship', 'open_inquiry') ? 1 : 0);
export function directable(state, civ, field) {
  const r = civ.research[field];
  return Object.keys(TECHS).filter(id => TECHS[id].field === field && techAvailable(civ, id) && !r.offers.includes(id) && r.active !== id);
}
export function whyNotDirect(state, civ, field, id) {
  const T = TECHS[id], r = civ.research[field];
  if (!T || T.field !== field) return 'Not a technique of this field';
  if (r.active) return 'A project is already running in this field';
  if (civ.known[id]) return 'Already known';
  if (r.offers.includes(id)) return 'Already on offer: choose it as an ordinary project';
  if (!techAvailable(civ, id)) return T.evidence && !civ.magic?.[T.evidence] ? 'This branch of knowledge has not been found yet' : !schoolGate(civ, id) ? (T.engine ? 'Your companies have not found the schematic in the old world\'s ruins' : T.mastery ? 'Found the school first' : 'Your companies have not found the lore of this art') : 'Its prerequisites are not known';
  return null;
}

// ------------------------------------------------------------------ hidden branches
// A branch is found, never researched into: until then the Knowledge panel shows only a rumour.
// Necromancy and Druidism are found by surveying (paths.js gainEvidence); the others here, monthly.
export const branchFound = (civ, k) => !!civ.magic?.[k];
const knowsOrFound = (civ, id) => !!civ.known[id] || (civ.discoveries || []).some(d => d.tech === id);
export const BRANCH_FINDS = {
  divine: (s, c) => (knowsOrFound(c, 'ward_lore') || (builds(s, c, 'temple') >= 2 && s.characters.some(x => x.civ === c.id && x.health !== 'dead' && isAny(x, ['priest', 'paladin']))))
    && 'Your priests report prayers that are answered',
  machine: (s, c) => knowsOrFound(c, 'precursor_mechanics') && 'The precursor gearing from the ruins can be copied',
  leyline: (s, c) => Object.keys(c.manaSeen || {}).length > 0 && 'The leyline crystal in your land holds forces that can be bound',
  planar: (s, c) => knowsOrFound(c, 'ward_lore') && 'The ward lore of the precursors speaks of what lies beyond',
};
export function revealBranch(state, civ, k, why) {
  civ.magic ||= {};
  if (civ.magic[k]) return false;
  civ.magic[k] = state.day || 1;
  const root = Object.keys(TECHS).find(id => TECHS[id].evidence === k);
  if (root) {
    const r = civ.research[TECHS[root].field];
    if (!civ.known[root] && !r.offers.includes(root) && r.active !== root) r.offers.push(root);
  }
  (civ.branchLog ||= []).push({ k, day: state.day, why });
  log(state, civ.id, `A hidden branch of knowledge opens: ${BRANCHES[k].label}. ${why}.${root ? ` ${TECHS[root].label} is now among your research offers.` : ''}`);
  return true;
}
export function monthlyBranches(state) {
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    for (const [k, f] of Object.entries(BRANCH_FINDS)) {
      if (branchFound(civ, k)) continue;
      const why = f(state, civ);
      if (why) revealBranch(state, civ, k, why);
    }
  }
}
// What the realm can see of the branches: found ones with their techniques, the rest as rumours.
export function branchView(state, civ) {
  return Object.entries(BRANCHES).map(([k, B]) => {
    const techs = Object.keys(TECHS).filter(id => TECHS[id].branch === k);
    return { k, ...B, found: branchFound(civ, k), known: techs.filter(id => civ.known[id]), techs };
  });
}

// Setting an offer aside: the realm is never obliged to study what it is offered. A set-aside
// technique is not offered again, though it can still be pursued deliberately; when a field has
// nothing else to offer, its scholars turn to targeted investigation.
export function whyNotShelve(state, civ, field, id) {
  const r = civ.research[field];
  if (!r || !r.offers.includes(id)) return 'Not on offer';
  return null;
}

// ------------------------------------------------------------------ traditions need practice
// A tradition is the habit of something the realm already does: Unity buys the institution,
// but only a realm that practises it can adopt it. A court that has never fought cannot found
// War Colleges; one without a library cannot found a Collegium. Each entry: the step from which
// it applies (adopt, or a node index), what is needed in words, and the test.
const battles = (c) => c.stats?.battles || 0;
const engKnown = (c) => Object.keys(c.known).filter(id => TECHS[id]?.field === 'engineering').length;
const metCount = (s, c) => new Set(s.provinces.filter(p => p.owner !== null && p.owner !== c.id && (c.knowledge[p.id] || 0) > 0).map(p => p.owner)).size;
export const PRACTICE = {
  expansion: [['adopt', 'Hold two settlements', (s, c) => settledProvinces(s, c).length >= 2]],
  prosperity: [['adopt', 'Hold four settlements, or keep a market hall or a trade contract', (s, c) => settledProvinces(s, c).length >= 4 || builds(s, c, 'market') > 0 || s.treaties.some(t => t.kind === 'trade' && (t.a === c.id || t.b === c.id))]],
  discovery: [['adopt', 'Send a company into a ruin, or survey eight provinces', (s, c) => s.expeditions.some(e => e.civ === c.id) || (c.discoveries || []).length > 0 || s.provinces.filter(p => (c.knowledge[p.id] || 0) >= 2).length >= 8]],
  martial: [
    ['adopt', 'Raise an army or fight a war', (s, c) => s.armies.some(a => a.civ === c.id) || s.wars.some(w => w.att.includes(c.id) || w.def.includes(c.id))],
    [1, 'Fight a battle', (s, c) => battles(c) >= 1],
    [2, 'Fight three battles', (s, c) => battles(c) >= 3],
  ],
  diplomacy: [
    ['adopt', 'Meet two other courts', (s, c) => metCount(s, c) >= 2],
    [1, 'Sign a treaty', (s, c) => (c.stats?.treaties || 0) > 0 || s.treaties.some(t => t.a === c.id || t.b === c.id)],
  ],
  harmony: [['adopt', 'Keep a temple', (s, c) => builds(s, c, 'temple') >= 1]],
  scholarship: [
    ['adopt', 'Keep a library', (s, c) => builds(s, c, 'library') >= 1],
    [2, 'Keep an arcane academy or three libraries', (s, c) => builds(s, c, 'academy') >= 1 || builds(s, c, 'library') >= 3],
  ],
  devotion: [
    ['adopt', 'Keep two temples', (s, c) => builds(s, c, 'temple') >= 2],
    [2, 'A priest or paladin in your hall', (s, c) => s.characters.some(x => x.civ === c.id && x.health !== 'dead' && isAny(x, ['priest', 'paladin']))],
  ],
  ingenuity: [
    ['adopt', 'Keep a workshop and a smithy, or a mine', (s, c) => (builds(s, c, 'workshop') >= 1 && builds(s, c, 'smithy') >= 1) || builds(s, c, 'mine') >= 1],
    [2, 'Know ten Engineering techniques', (s, c) => engKnown(c) >= 10],
  ],
};
// What the realm has not yet practised for this step of a tradition (null when it has):
// the strongest requirement that applies at this step (adopt counts as step −1).
export function practiceGap(state, civ, fam, node) {
  const idx = node === 'adopt' ? -1 : node;
  const r = (PRACTICE[fam] || []).map(([f, text, fn]) => ({ at: f === 'adopt' ? -1 : f, text, fn })).filter(x => x.at <= idx).sort((a, b) => b.at - a.at)[0];
  return r && !r.fn(state, civ) ? r.text : null;
}

// ---- Four fields, one workforce (v1.8 research) ----
// The realm's scholars (the capital's institutions, libraries) are shared among the four fields.
// The court picks two focus fields: they take most of the scholars, the other two keep a trickle,
// so no field is ever abandoned. Without a focus the scholars are spread evenly. Scholars retrain
// toward the new split a few points a month, because engineers cannot become necromancers
// overnight. Specialist institutions (groves, ossuaries, academies) feed their own field.
export const evenSplit = () => Object.fromEntries(FIELDS.map(f => [f, 100 / FIELDS.length]));
export function focusSplit(focus) {
  if (!focus || focus.length < SCHOLARS.focus) return evenSplit();
  return Object.fromEntries(FIELDS.map(f => [f, focus.includes(f) ? SCHOLARS.focusShare : SCHOLARS.restShare]));
}
export function scholarSplit(civ) {
  civ.scholars ||= { focus: [], want: evenSplit(), now: evenSplit() };
  civ.scholars.focus ||= [];
  for (const f of FIELDS) { if (civ.scholars.want[f] == null) civ.scholars.want[f] = 0; if (civ.scholars.now[f] == null) civ.scholars.now[f] = 0; }
  return civ.scholars;
}
export const focusOf = (civ) => scholarSplit(civ).focus;
export function whyNotFocus(civ, field) {
  if (!FIELDS.includes(field)) return 'No such field';
  return null;
}
// Toggle a focus field. A third pick replaces the one chosen earliest.
export function toggleFocus(civ, field) {
  const s = scholarSplit(civ);
  if (s.focus.includes(field)) s.focus = s.focus.filter(f => f !== field);
  else { s.focus.push(field); if (s.focus.length > SCHOLARS.focus) s.focus.shift(); }
  s.want = focusSplit(s.focus);
}
export function setFocus(civ, fields) {
  const s = scholarSplit(civ);
  s.focus = [...new Set(fields)].filter(f => FIELDS.includes(f)).slice(0, SCHOLARS.focus);
  s.want = focusSplit(s.focus);
}
// monthly: move every field toward the wish by the same fraction, so the shares always sum to 100
export function retrainScholars(civ) {
  const s = scholarSplit(civ);
  const gap = Math.max(...FIELDS.map(f => Math.abs(s.want[f] - s.now[f])));
  if (gap < 0.01) { for (const f of FIELDS) s.now[f] = s.want[f]; return; }
  const k = Math.min(1, SCHOLARS.retrain / gap);
  for (const f of FIELDS) s.now[f] = Math.round((s.now[f] + k * (s.want[f] - s.now[f])) * 100) / 100;
}
// Interdisciplinary research: a technique belongs to one field, but draws on what other fields
// already found (its prerequisites). Returns the other fields it builds on.
export function drawsOnFields(id) {
  const t = TECHS[id]; if (!t) return [];
  const reqs = [...(t.req || []), ...(t.reqAny || []).flat()];
  return [...new Set(reqs.map(r => TECHS[r]?.field).filter(f => f && f !== t.field))];
}
export const fieldLabel = (f) => LABEL[f] || f;
// older saves: three fields become four. Projects follow their technique to its new field; offers
// that no longer belong to a field are dropped and redrawn; Mysticism's progress becomes Supernatural's.
export function migrateFields(civ) {
  const R = civ.research;
  if (R.mysticism) { R.supernatural = R.mysticism; delete R.mysticism; }
  for (const f of FIELDS) R[f] ||= { offers: [], active: null, progress: 0, offerHistory: [] };
  for (const f of FIELDS) {
    const r = R[f];
    r.offers = r.offers.filter(id => TECHS[id]?.field === f);
    r.shelved = (r.shelved || []).filter(id => TECHS[id]?.field === f);
    const t = r.active && TECHS[r.active];
    if (t && t.field !== f) {
      const to = R[t.field];
      if (!to.active) { Object.assign(to, { active: r.active, progress: r.progress, cost: r.cost, directed: r.directed, falseLead: r.falseLead }); }
      else to.bank = (to.bank || 0) + r.progress;
      Object.assign(r, { active: null, progress: 0, cost: null, directed: false, falseLead: false });
    }
  }
  if (civ.lastGains && civ.lastGains.mysticism != null) { civ.lastGains.supernatural = civ.lastGains.mysticism; delete civ.lastGains.mysticism; }
  scholarSplit(civ);
}
