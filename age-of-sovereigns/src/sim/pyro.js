// Pyromancy: fire magic, fed with timber, and the old art of reading the future in the flames.
//
// Pyromancers burn wood instead of crystals (a Drakari court, born of fire, needs a quarter less).
// Their spells live in magic.js; this module keeps the fire itself:
//   wildfire    a fire spell cast on forest or open land may set it alight (more in a drought; a
//               Drakari court half as often; never where rain has been called). A wildfire burns two
//               to four months: its farms and forest camps fail, its people are miserable, armies in
//               it lose men, and each month it may leap to the land next door. Summon Rain puts it
//               out. Burnt land cannot burn again for two years.
//   scorched    Scorched Earth: a realm burns its own fields ahead of an invader. Enemy armies there
//               starve (men and morale each month) for a year; the owner's farms yield little.
//   firewall    Wall of Fire: for two months no army of a realm at war with the caster can enter.
//   scrying     Read the Flames: a report on another realm (its armies, its research, its wars, what
//               it thinks of you and whether its hosts are gathering on your border).
// State: p.wildfire {until, by}, p.burnt (day), p.scorched {until, by}, p.firewall {until, by},
// civ.scry {civ, day, lines}.

import { log } from './sim.js';
import { atWar, killFrom } from './war.js';
import { rand } from './rng.js';
import { basins } from './water.js';
import { TECHS } from './data.js';
import { shelter } from './fortune.js';

export const PYRO = {
  flammable: { forest: 0.3, plains: 0.12, hills: 0.08, desert: 0.04, marsh: 0, mountains: 0, tundra: 0 },
  drought: 2, drakari: 0.5, drakariCost: 0.75,
  burnMin: 60, burnMax: 120, burntDays: 730,
  fireFarm: -30, fireForest: -50, fireHappy: -3, fireLoss: 0.02,
  scorchDays: 365, scorchFarm: -60, scorchLoss: 0.04, scorchMorale: 8,
  wallDays: 60, wallLoss: 0.05,
};

const R = (state) => rand(state, 'pyro');
export const burning = (state, p) => !!(p && p.wildfire && p.wildfire.until > state.day);
export const firewalled = (state, p) => !!(p && p.firewall && p.firewall.until > state.day);
export const scorched = (state, p) => !!(p && p.scorched && p.scorched.until > state.day);
export function inDrought(state, pid) {
  if (!state.droughts) return false;
  const b = basins(state), r = b ? b.root[pid] : null;
  return r != null && !!state.droughts[r] && (state.droughts[r].until == null || state.droughts[r].until > state.day);
}
export const timberFactor = (civ) => (civ?.ancestry === 'drakari' ? PYRO.drakariCost : 1);
// the chance a fire spell sets this land alight
export function fireChance(state, p, civ = null) {
  if (!p || (p.rain2 && p.rain2.until > state.day) || (p.burnt && p.burnt > state.day)) return 0;
  return (PYRO.flammable[p.terrain] || 0) * (inDrought(state, p.id) ? PYRO.drought : 1) * (civ?.ancestry === 'drakari' ? PYRO.drakari : 1) * (p.owner != null ? shelter(state.civs[p.owner]) : 1); // Fortune shelters a blessed land
}
export function setFire(state, pid, by) {
  const p = state.provinces[pid];
  if (!p || burning(state, p) || !(PYRO.flammable[p.terrain] > 0) || (p.rain2 && p.rain2.until > state.day) || (p.burnt && p.burnt > state.day)) return false;
  p.wildfire = { until: state.day + PYRO.burnMin + Math.floor(R(state) * (PYRO.burnMax - PYRO.burnMin)), by };
  p.burnt = p.wildfire.until + PYRO.burntDays;
  if (p.owner != null) log(state, p.owner, `Wildfire! The land at ${p.name} is burning.`, true);
  return true;
}
// a fire spell may set the land alight
export function mayIgnite(state, pid, civ) { return R(state) < fireChance(state, state.provinces[pid], civ) ? setFire(state, pid, civ.id) : false; }
export function douse(state, pid) {
  let n = 0;
  for (const q of [pid, ...state.provinces[pid].neighbors]) { const p = state.provinces[q]; if (burning(state, p)) { p.wildfire.until = state.day; n++; } }
  return n;
}

// Wall of Fire: armies of a realm at war with the caster cannot enter (war.js canEnter)
export const fireBars = (state, civ, p) => firewalled(state, p) && p.firewall.by !== civ.id && atWar(state, civ.id, p.firewall.by);

// ------------------------------------------------------------------ monthly
export function monthlyPyro(state) {
  const spread = [];
  for (const p of state.provinces) {
    if (burning(state, p)) {
      for (const a of state.armies) if (a.prov === p.id && a.men > 0) killFrom(state, a, 'men', Math.min(a.men, Math.max(1, Math.floor(a.men * PYRO.fireLoss))));
      for (const n of p.neighbors) if (R(state) < fireChance(state, state.provinces[n])) spread.push([n, p]);
    }
    if (scorched(state, p)) for (const a of state.armies) {
      if (a.prov !== p.id || a.men <= 0 || !atWar(state, a.civ, p.scorched.by)) continue;
      killFrom(state, a, 'men', Math.min(a.men, Math.max(1, Math.floor(a.men * PYRO.scorchLoss))));
      a.morale = Math.max(0, (a.morale ?? 100) - PYRO.scorchMorale);
    }
  }
  for (const [n, from] of spread) if (setFire(state, n, from.wildfire.by)) {
    const q = state.provinces[n];
    if (from.owner != null && from.owner !== q.owner) log(state, from.owner, `The fire at ${from.name} has leapt to ${q.name}.`);
  }
  // the ledger: burning and scorched land (province modifiers, refreshed monthly)
  for (const civ of state.civs) {
    if (civ.mods) civ.mods = civ.mods.filter(m => m.src !== 'Wildfire');
    for (const p of state.provinces) {
      if (p.owner !== civ.id || !burning(state, p)) continue;
      (civ.mods ||= []).push({ key: 'b_farm', amt: PYRO.fireFarm, until: state.day + 40, prov: p.id, src: 'Wildfire' });
      civ.mods.push({ key: 'b_forest', amt: PYRO.fireForest, until: state.day + 40, prov: p.id, src: 'Wildfire' });
      civ.mods.push({ key: 'happiness', amt: PYRO.fireHappy, until: state.day + 40, prov: p.id, src: 'Wildfire' });
    }
  }
}

// ------------------------------------------------------------------ Read the Flames
export function scry(state, civ, other, opinionOf) {
  const lines = [];
  const armies = state.armies.filter(a => a.civ === other.id && a.men + (a.dead || 0) > 0);
  const men = armies.reduce((t, a) => t + a.men + (a.dead || 0), 0);
  lines.push(`${armies.length} ${armies.length === 1 ? 'army' : 'armies'} in the field, ${men.toLocaleString('en')} strong.`);
  for (const a of armies) civ.knowledge[a.prov] = Math.max(civ.knowledge[a.prov] || 0, 1);
  const border = new Set();
  for (const p of state.provinces) if (p.owner === civ.id) for (const n of p.neighbors) border.add(n);
  const massed = armies.filter(a => border.has(a.prov) || state.provinces[a.prov].owner === civ.id).reduce((t, a) => t + a.men, 0);
  lines.push(massed > 0 ? `The flames show ${massed.toLocaleString('en')} of their soldiers on or at your border.` : 'None of their hosts stands at your border.');
  const study = Object.values(other.research || {}).map(r => r.active).filter(Boolean).map(t => TECHS[t]?.label || t);
  lines.push(study.length ? `Their scholars study ${study.join(', ')}.` : 'Their scholars study nothing in particular.');
  const wars = state.wars.filter(w => w.ended == null && (w.att.includes(other.id) || w.def.includes(other.id)));
  lines.push(wars.length ? `At war with ${wars.map(w => (w.att.includes(other.id) ? w.def : w.att).map(id => state.civs[id]?.short).join(' and ')).join('; ')}.` : 'They are at peace.');
  const op = opinionOf ? Math.round(opinionOf(state, other, civ)) : null;
  if (op != null) lines.push(`They think of you at ${op > 0 ? '+' : ''}${op}${op <= -40 && massed > 0 ? ': the fire burns red, and their hosts gather. Expect war' : op <= -40 ? ': they hate you' : op >= 30 ? ': warmly' : ''}.`);
  civ.scry = { civ: other.id, day: state.day, lines };
  return lines;
}

// ------------------------------------------------------------------ the AI
export function aiPyro(state, civ, castSpell) {
  if (!civ.ai || !civ.known.pyromancy || civ.stock.timber < 80) return;
  if (R(state) > 0.4) return;
  // burn the fields under an invader
  for (const a of state.armies) {
    const p = state.provinces[a.prov];
    if (p.owner === civ.id && atWar(state, civ.id, a.civ) && a.men >= 800 && !scorched(state, p)) { if (!castSpell(state, civ, 'scorched_earth', { prov: p.id })) return; }
  }
  if (civ.known.inferno_lore) {
    const foeTown = state.provinces.find(p => p.settlement && p.owner != null && atWar(state, civ.id, p.owner) && p.neighbors.some(n => state.provinces[n].owner === civ.id));
    if (foeTown && !castSpell(state, civ, 'conflagration', { prov: foeTown.id })) return;
  }
}
