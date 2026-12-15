// The guide: what a new ruler should be trying to do now, and which panels matter yet.
//
// Aims. The opening is a short arc of stages, each a single concrete aim with visible progress;
// each one leads into the system the next one needs (surveying finds land to claim, a village
// feeds research and soldiers, ruins hold the discoveries behind the Grand Ambitions, a
// neighbour brings trade, rivalry and war). Once the arc is done the aim points at the age itself.
//
// Panels. A panel opens when there is something in it for the player to do: War when there is a
// neighbour, an army or a threat; Diplomacy and Operations once another court is met; Ambition
// once a Grand Ambition is known or the age turns. Settings can show every panel from the start.
import { settledProvinces, ownedProvinces } from './sim.js';
import { polKind } from './politics.js';
import { knownAmbitions } from './ambition.js';
import { SPELLS, SPELL_ORDER } from './magic.js';
import { GREAT_WORKS } from './data.js'; // ASP-3

export const metCourts = (state, m) => new Set(state.provinces.filter(p => p.owner !== null && p.owner !== m.id && (m.knowledge[p.id] || 0) > 0).map(p => p.owner));
const surveyed = (state, m) => state.provinces.filter(p => (m.knowledge[p.id] || 0) >= 2).length;
const techs = (m) => Object.keys(m.known || {}).filter(k => m.known[k]).length;
const delved = (state, m) => state.expeditions.some(e => e.civ === m.id) || (m.sanctums || 0) > 0 || (m.discoveries || []).length > 0;

export const AIMS = [
  { id: 'explore', title: 'Explore', aim: 'Send your surveyors into the dark land: survey four provinces.', panel: null, n: 4, of: (s, m) => surveyed(s, m) },
  { id: 'claim', title: 'Expand', aim: 'Claim surveyed land with Authority and found a village there.', panel: null, n: 2, of: (s, m) => settledProvinces(s, m).length },
  { id: 'learn', title: 'Learn', aim: 'Complete a research project in any field.', panel: 'knowledge', n: 1, of: (s, m) => Math.max(0, techs(m) - (m.knownAtStart ?? techs(m))) },
  { id: 'delve', title: 'Delve', aim: 'Send your company into a ruin your surveyors found.', panel: 'companies', n: 1, of: (s, m) => (delved(s, m) ? 1 : 0) },
  { id: 'grow', title: 'Grow', aim: 'Hold four settlements: villages feed research, trade and soldiers.', panel: null, n: 4, of: (s, m) => settledProvinces(s, m).length },
  { id: 'contact', title: 'Meet the world', aim: 'Find a neighbouring court: survey toward the edges of your land.', panel: null, n: 1, of: (s, m) => Math.min(1, metCourts(s, m).size) },
  { id: 'ready', title: 'Stand ready', aim: 'Muster a field army and set its doctrine in the War panel.', panel: 'war', n: 2, of: (s, m) => (s.armies.some(a => a.civ === m.id) ? 1 : 0) + (m.doctrine ? 1 : 0) },
];
// The current aim (or null once the opening arc is done), with its progress.
export function currentAim(state, m) {
  for (const A of AIMS) {
    const have = Math.min(A.n, A.of(state, m));
    if (have < A.n) return { ...A, have, step: AIMS.indexOf(A) + 1, of: AIMS.length };
  }
  return null;
}

export const PANEL_RULES = {
  ops: { why: 'another court is met', open: (s, m) => metCourts(s, m).size > 0 },
  diplomacy: { why: 'another court is met', open: (s, m) => metCourts(s, m).size > 0 },
  courts: { why: 'another court is met', open: (s, m) => metCourts(s, m).size > 0 }, // LIS-01
  minds: { why: 'debugging', open: () => false }, // LIS-01: shown only with 'All panels from the start'
  order: { why: 'another court is met', open: (s, m) => metCourts(s, m).size > 0 }, // ORD-01
  war: { why: 'there is a neighbour, an army or a threat', open: (s, m) => metCourts(s, m).size > 0 || s.armies.some(a => a.civ === m.id) || s.wars.some(w => !w.ended && (w.att.includes(m.id) || w.def.includes(m.id))) || ownedProvinces(s, m).some(p => p.threat || p.neighbors.some(n => s.provinces[n].threat && (m.knowledge[n] || 0) >= 2)) },
  politics: { why: 'your form of rule has a political life of its own', open: (s, m) => !!polKind(m) },
  spells: { why: 'your scholars have mastered an art that opens a spell', open: (s, m) => SPELL_ORDER.some(k => m.known[SPELLS[k].tech]) }, // ASP-2
  minors: { why: 'your surveyors have found a free people', open: (s, m) => (s.minors || []).some(x => (m.knowledge[x.prov] || 0) >= 1) }, // ASP-4
  works: { why: 'your realm has an art that opens a great work, or another court has begun one', open: (s, m) => Object.values(GREAT_WORKS).some(d => m.known[d.tech]) || (s.works || []).some(x => x.known.includes(m.id)) || Object.keys(s.wonders || {}).length > 0 }, // ASP-3
  ambition: { why: 'a Grand Ambition is known or the age turns', open: (s, m) => (s.age || 1) >= 2 || knownAmbitions(s, m).length > 0 || !!m.ambition },
};
export const panelOpen = (state, m, id) => !PANEL_RULES[id] || PANEL_RULES[id].open(state, m);
