// v1.8 · Military doctrine as behaviour, and military adaptation.
//
// Doctrine. A realm's doctrine is not a set of bonuses: it decides how its commanders act.
//   aggression  (0–100)  how readily a commander turns to the assault when the enemy line breaks,
//                        and how late it orders a fighting withdrawal when its own line fails
//   reserve     (0–50%)  the share of the front line held back: fewer blows at first, but fresh
//                        troops to rotate in, refill cohesion and close a gap. Drill regulations
//                        allow 30%, Professional regiments 50%; without drill there is no reserve.
//   retreat     (10–60)  the army morale at which the commander gives up the field (the plan's own
//                        threshold is moved by as much as this differs from 25)
//   target      support | flank   where a breakthrough goes: into the enemy's support line, or
//                        (with Drill regulations) round onto the flanks of the sections beside it
// Commanders carry doctrine out within their command delay (CMB-01): orders take time to arrive.
//
// Adaptation. What an army suffers, its survivors report. A battle or an encounter teaches a lesson
// only if some of the army lived to tell it; each lesson names the problem and the techniques the
// realm's officers and scholars would study. A lesson puts one of those techniques among the realm's
// research offers when it becomes available, and the AI studies it first. Nothing is learned that
// the realm could not learn anyway: prerequisites and evidence still apply. Lessons fade in 15 years.
import { has, log } from './sim.js';
import { TECHS } from './data.js';
import { orderPlan } from './command.js';

export const DOCTRINE = {
  def: { aggression: 45, reserve: 0, retreat: 25, target: 'support' },
  reserveMax: (civ) => (has(civ, 'professional_regiments') ? 50 : has(civ, 'drill_regulations') ? 30 : 0),
  assaultAt: 60, withdrawAt: 35, withdrawMargin: 12,
};
export const TARGETS = {
  support: { label: 'Exploit into the support line', desc: 'A breakthrough pours into the enemy\'s missile troops and casters behind the line.' },
  flank: { label: 'Roll up the line', desc: 'A breakthrough turns onto the flanks of the enemy sections beside it (needs Drill regulations).', needs: 'drill_regulations' },
};
export const doctrineOf = (civ) => ({ ...DOCTRINE.def, ...(civ?.doctrine || {}) });

export function whyNotDoctrine(state, civ, d) {
  if (d.aggression != null && !(d.aggression >= 0 && d.aggression <= 100)) return 'Aggression runs from 0 to 100';
  if (d.retreat != null && !(d.retreat >= 10 && d.retreat <= 60)) return 'The retreat threshold runs from 10 to 60';
  if (d.reserve != null && !(d.reserve >= 0 && d.reserve <= DOCTRINE.reserveMax(civ))) return DOCTRINE.reserveMax(civ) ? `At most ${DOCTRINE.reserveMax(civ)}% in reserve` : 'Holding a reserve needs Drill regulations';
  if (d.target != null) { const T = TARGETS[d.target]; if (!T) return 'Unknown target'; if (T.needs && !has(civ, T.needs)) return `Needs ${TECHS[T.needs].label}`; }
  return null;
}
export function setDoctrine(state, civ, d) {
  civ.doctrine = { ...doctrineOf(civ), ...Object.fromEntries(Object.entries(d).filter(([k]) => k in DOCTRINE.def)) };
}

// The AI's doctrine follows its path and form of rule, and what its wars have taught it:
//   a small army holds nothing back (a reserve only pays where the line is long enough to need it);
//   a realm whose line was broken by cavalry or pinned by missiles keeps a larger reserve to close gaps;
//   a war-weary realm gives up the field sooner to save its soldiers, and turns cautious.
export function aiDoctrine(state, civ) {
  const martial = civ.path === 'martial', deathly = civ.path === 'deathly';
  const d = { aggression: martial ? 65 : deathly ? 55 : 45, retreat: martial ? 20 : deathly ? 15 : 25, reserve: martial ? 20 : 10, target: martial && has(civ, 'drill_regulations') ? 'flank' : 'support' };
  if (civ.authorityType === 'warchief') d.aggression += 10;
  const recent = (k) => civ.lessons?.[k] && state.day - civ.lessons[k].day <= LESSON_YEARS * 365;
  if (recent('cavalry') || recent('missiles')) d.reserve += 15;
  const men = state.armies.reduce((s, a) => s + (a.civ === civ.id ? a.men : 0), 0);
  if (men < 1500) d.reserve = 0;
  if ((civ.exhaustion || 0) > 20) { d.retreat += 15; d.aggression = Math.min(d.aggression, 35); }
  d.reserve = Math.min(DOCTRINE.reserveMax(civ), Math.round(d.reserve / 10) * 10);
  const cur = civ.doctrine || {};
  if (Object.keys(d).some(k => cur[k] !== d[k])) civ.doctrine = d;
}

// Battle hooks.
export const reserveShare = (civ) => !civ ? 0 : Math.min(doctrineOf(civ).reserve, DOCTRINE.reserveMax(civ)) / 100;
export const breakShift = (civ) => !civ ? 0 : doctrineOf(civ).retreat - DOCTRINE.def.retreat;
export const targetOf = (civ) => { if (!civ) return 'support'; const t = doctrineOf(civ).target; return TARGETS[t]?.needs && !has(civ, TARGETS[t].needs) ? 'support' : t; };
// After a day of battle the commander acts on doctrine: press an advantage, or save the army.
export function doctrineOrders(state, b, arm, morale, breakAt, note) {
  for (const X of ['att', 'def']) {
    const Y = X === 'att' ? 'def' : 'att';
    const lead = arm[X][0];
    if (!lead) continue;
    const civ = state.civs[lead.civ], d = doctrineOf(civ);
    const plan = lead.plan;
    if (arm[X].some(a => a.planOrder)) continue;
    const C = b.sec?.[Y];
    const opening = C && C.state && C.state.some(s => s === 'breached' || s === 'collapsed');
    if (d.aggression >= DOCTRINE.assaultAt && opening && plan === 'hold' && morale[X] > breakAt(X) + 20) {
      for (const a of arm[X]) orderPlan(state, a, 'assault', b);
      note(`${X === 'att' ? 'The attackers' : 'The defenders'}' commander, true to doctrine, ordered the assault through the broken line.`);
    } else if (d.aggression <= DOCTRINE.withdrawAt && plan !== 'withdraw' && morale[X] <= breakAt(X) + DOCTRINE.withdrawMargin && morale[X] < morale[Y]) {
      for (const a of arm[X]) orderPlan(state, a, 'withdraw', b);
      note(`${X === 'att' ? 'The attackers' : 'The defenders'}' commander, true to a cautious doctrine, ordered a fighting withdrawal to save the army.`);
    }
  }
}

// ------------------------------------------------------------------ adaptation
export const LESSONS = {
  cavalry: { label: 'Cavalry broke our line', techs: ['drill_regulations', 'professional_regiments'], text: 'bracing drills and longer polearms' },
  missiles: { label: 'Enemy missiles pinned our regiments down', techs: ['plate_armour', 'fortification'], text: 'heavier armour and field works' },
  armour: { label: 'Our blows glanced off enemy armour', techs: ['mechanical_principles', 'refined_metallurgy', 'steel_making'], text: 'crossbows and better steel' },
  magic: { label: 'Enemy magic burned through our lines', techs: ['arcane_theory', 'warding_circles'], text: 'the study of wards' },
  dead: { label: 'We fought the raised dead', techs: ['death_lore'], text: 'how the dead are bound, and how they can be unbound' },
  air: { label: 'Nothing we carried could reach a foe in the air', techs: ['longbows', 'mechanical_principles'], text: 'longbows and crossbows to bring it down' },
  ambush: { label: 'We were ambushed', techs: ['cartography', 'horse_breeding'], text: 'maps and mounted scouts' },
  attrition: { label: 'The land wore our army down', techs: ['logistics', 'road_building'], text: 'logistics and roads' },
};
export const LESSON_YEARS = 15;
export function observe(state, civ, problem, prov) {
  if (!civ || !LESSONS[problem]) return;
  const L = (civ.lessons ||= {});
  const was = L[problem];
  L[problem] = { day: state.day, prov, times: (was?.times || 0) + 1 };
  if (!was || state.day - was.day > 365 * 3) {
    const where = prov != null ? ` at ${state.provinces[prov].name}` : '';
    const open = LESSONS[problem].techs.filter(t => TECHS[t] && !civ.known[t]);
    log(state, civ.id, `Lessons of war${where}: ${LESSONS[problem].label.toLowerCase()}. ${open.length ? `Our officers and scholars urge ${LESSONS[problem].text} (${open.map(t => TECHS[t].label).join(', ')}).` : 'We already know what there is to learn of it.'}`);
  }
}
export function lessonTechs(state, civ) {
  const out = [];
  for (const [k, l] of Object.entries(civ.lessons || {})) {
    if (state.day - l.day > LESSON_YEARS * 365) continue;
    for (const t of LESSONS[k].techs) if (TECHS[t] && !civ.known[t] && !out.includes(t)) out.push(t);
  }
  return out;
}
// What a battle taught each side that survived it.
export function battleLessons(state, b, arm) {
  for (const X of ['att', 'def']) {
    const Y = X === 'att' ? 'def' : 'att';
    const civ = state.civs[arm[X][0]?.civ];
    if (!civ || !arm[X].some(a => a.men > 0)) continue; // nobody lived to tell it
    const them = Y === 'att' ? 'The attackers' : 'The defenders';
    if (b.notes.some(t => t.startsWith(`${them}' `) && /charged and broke into/.test(t))) observe(state, civ, 'cavalry', b.prov);
    if (Math.max(...(b.sec?.[X]?.supMax || [0])) >= 50) observe(state, civ, 'missiles', b.prov);
    const dealt = Object.values(b.tot?.[X]?.ch || {}).reduce((s, v) => s + v, 0), resisted = Object.values(b.tot?.[Y]?.res || {}).reduce((s, v) => s + v, 0);
    if (dealt + resisted > 5000 && resisted / (dealt + resisted) >= 0.45) observe(state, civ, 'armour', b.prov);
    const took = b.tot?.[Y]?.ch || {}, tt = Object.values(took).reduce((s, v) => s + v, 0);
    const magic = ['fire', 'arcane', 'cold', 'lightning', 'acid', 'force', 'necrotic', 'psychic'].reduce((s, c) => s + (took[c] || 0), 0);
    if (tt > 5000 && magic / tt >= 0.3) observe(state, civ, 'magic', b.prov);
    if ((b.start?.[Y]?.dead || 0) > 0) observe(state, civ, 'dead', b.prov);
    if (b.det0?.[X] === 'undetected') observe(state, civ, 'ambush', b.prov);
  }
}
