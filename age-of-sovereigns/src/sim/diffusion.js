// DIF-01 · Knowledge diffusion and absorption (GDD v1.6 ch. 11).
//
// Discoverers keep a head start, but the world gradually catches up. Once a realm holds a
// technique, the realms in contact with it gather diffusion points towards it through real
// channels: a shared border, a trade contract, an alliance (scholars exchanged), and the archives
// of towns taken in war. At 100 points a foreign-route opportunity appears among the realm's
// discoveries: it needs no offer slot (it bypasses rarity) and costs less the more holders the
// realm is in contact with (−10% each, at most −40%), never below the 40% work floor.
//
// Points flow only towards knowledge the receiver could absorb: not yet known, its prerequisites
// known. A field still works one project at a time, so one foreign project per field. A holder can
// keep its guilds' secrets (gold every month): what leaks from it is halved. Espionage keeps its
// own route (OPS-01 knowledge operations turn stolen papers straight into opportunities).

import { schoolGate } from './schools.js'; // MSC-01
import { researchPartners, ACCORD, setTeachHook } from './accords.js';
import { TECHS } from './data.js';
import { post, log } from './sim.js';
import { hasTreaty, bordering } from './war.js';

export const DIFFUSION = {
  threshold: 100,
  border: 5,        // a year, sharing a border with a holder
  trade: 10,        // a year, a trade contract with a holder
  alliance: 15,     // a year, allied courts exchange scholars
  archive: 20,      // once, for every town taken from a holder
  perHolder: 0.1, maxDiscount: 0.4,
  secrecy: { gold: 8, factor: 0.5 },
  immigrants: 2,    // per thousand people settling from a holder, if the realm has scholars to listen
};

// contact: a border, a treaty, or knowing where their capital lies
export function inContact(state, a, b) {
  if (a.id === b.id || b.fallen || a.fallen) return false;
  if (a.knowledge[b.capital] > 0) return true;
  return ['nap', 'alliance', 'access', 'trade'].some(k => hasTreaty(state, k, a.id, b.id)) || bordering(state, a.id, b.id);
}

// knowledge a realm could take up: unknown, not already waiting or in hand, its prerequisites met
export function absorbable(civ, id) {
  const t = TECHS[id];
  if (!t || civ.known[id]) return false;
  if ((t.req || []).some(r => !civ.known[r])) return false;
  if (t.reqAny && !t.reqAny.some(set => set.every(r => civ.known[r]))) return false;
  // papers on a hidden branch mean nothing to a realm that has not found it (EKP)
  if ((t.evidence && !civ.magic?.[t.evidence]) || (t.branch && !civ.magic?.[t.branch])) return false;
  if (!schoolGate(civ, id)) return false; // MSC-01: the arts are found by companies, not overheard
  if ((civ.discoveries || []).some(d => d.tech === id)) return false;
  if (Object.values(civ.research).some(r => r.active === id)) return false;
  return true;
}

// yearly points one holder sends one receiver, by channel
export function channels(state, to, from) {
  const out = [];
  if (bordering(state, to.id, from.id)) out.push(['border', DIFFUSION.border]);
  if (hasTreaty(state, 'trade', to.id, from.id)) out.push(['trade', DIFFUSION.trade]);
  if (hasTreaty(state, 'alliance', to.id, from.id)) out.push(['alliance', DIFFUSION.alliance]);
  if (researchPartners(state, to.id, from.id)) out.push(['research accord', ACCORD.research]); // ORD-01
  return out;
}
export const leakFactor = (civ) => (civ.secrecy ? DIFFUSION.secrecy.factor : 1);

function holdersOf(state, civ, id) {
  return state.civs.filter(h => h.known[id] && inContact(state, civ, h));
}
export function foreignCostMult(state, civ, id) {
  const n = holdersOf(state, civ, id).length;
  return Math.round((1 - Math.min(DIFFUSION.maxDiscount, DIFFUSION.perHolder * n)) * 100) / 100;
}

function gain(state, civ, id, pts, source) {
  if (!absorbable(civ, id)) return;
  pts *= (civ.known.printing_press ? 1.25 : 1) * (state.civs[source]?.known?.printing_press ? 1.25 : 1); // ASP-5: movable type, both ways
  const d = (civ.diffusion ||= {});
  const cur = d[id] || { pts: 0, from: {} };
  cur.pts = Math.round((cur.pts + pts) * 100) / 100;
  cur.from[source] = Math.round(((cur.from[source] || 0) + pts) * 100) / 100;
  d[id] = cur;
  if (cur.pts < DIFFUSION.threshold) return;
  // a foreign-route opportunity: from the holder that sent the most
  delete d[id];
  const main = Object.entries(cur.from).sort((x, y) => y[1] - x[1])[0][0];
  const costMult = foreignCostMult(state, civ, id);
  (civ.discoveries ||= []).push({ tech: id, evidence: 'diffusion', costMult, day: state.day, foreign: Number(main), route: 'diffusion' });
  civ.stats.diffused = (civ.stats.diffused || 0) + 1;
  (civ.taughtBy ||= {})[main] = (civ.taughtBy[main] || 0) + 1; // ORD-01: scientific influence
  log(state, civ.id, `Knowledge of ${TECHS[id].label} has reached you from ${state.civs[main].short}: a foreign-route opportunity at ${Math.round(costMult * 100)}% of the work.`);
}

setTeachHook((state, civ, id, pts, from) => gain(state, civ, id, pts, from)); // ORD-01: specialists sent by accord

export function monthlyDiffusion(state) {
  // secrecy is paid for, or it lapses
  for (const h of state.civs) {
    if (!h.secrecy) continue;
    if (h.stock.gold >= DIFFUSION.secrecy.gold) post(h, 'gold', -DIFFUSION.secrecy.gold, 'secrecy');
    else { h.secrecy = false; log(state, h.id, 'The treasury cannot pay the guilds to keep their secrets: secrecy lapses.'); }
  }
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    for (const h of state.civs) {
      if (h === civ || h.fallen) continue;
      const ch = channels(state, civ, h);
      if (!ch.length) continue;
      const pts = ch.reduce((s, [, v]) => s + v, 0) / 12 * leakFactor(h);
      for (const id in h.known) if (absorbable(civ, id)) gain(state, civ, id, pts, h.id);
    }
  }
}

// archives of a town taken from a holder
export function captureArchives(state, to, from, p) {
  if (!p.settlement || !from || from === to) return 0;
  let n = 0;
  for (const id in from.known) if (absorbable(to, id)) { gain(state, to, id, DIFFUSION.archive * leakFactor(from), from.id); n++; }
  if (n) log(state, to.id, `Scholars sift the archives of ${p.name}: ${n} technique${n > 1 ? 's' : ''} of ${from.short} come closer.`);
  return n;
}

// people who settle from another realm bring what they know; a realm with a library or an academy
// writes it down (points toward the techniques their old realm holds)
export function immigrantKnowledge(state, to, from, people) {
  if (!from || from === to || from.fallen || people <= 0) return 0;
  const learned = state.provinces.some(p => p.owner === to.id && p.settlement?.buildings.some(b => b.type === 'library' || b.type === 'academy'));
  if (!learned) return 0;
  const pts = DIFFUSION.immigrants * people / 1000 * leakFactor(from);
  let n = 0;
  for (const id in from.known) if (absorbable(to, id)) { gain(state, to, id, pts, from.id); n++; }
  return n;
}

// what is coming: the nearest foreign knowledge, with its points
export function diffusionView(state, civ, field = null) {
  return Object.entries(civ.diffusion || {})
    .filter(([id]) => TECHS[id] && (!field || TECHS[id].field === field) && absorbable(civ, id))
    .map(([id, v]) => ({ id, pts: v.pts, from: Object.keys(v.from).map(Number) }))
    .sort((a, b) => b.pts - a.pts);
}

export function whyNotSecrecy(state, civ, on) {
  if (!!civ.secrecy === !!on) return on ? 'Your guilds already keep their secrets' : 'No secrecy to lift';
  if (on && civ.stock.gold < DIFFUSION.secrecy.gold) return `Needs ${DIFFUSION.secrecy.gold} gold a month`;
  return null;
}

// AI: a realm well ahead of its neighbours keeps its secrets while it can pay easily
export function aiSecrecy(state, civ, act) {
  const others = state.civs.filter(h => h !== civ && !h.fallen && inContact(state, h, civ));
  const lead = Object.keys(civ.known).filter(id => others.filter(h => !h.known[id]).length >= Math.max(1, others.length / 2)).length;
  const want = lead >= 6 && civ.stock.gold > 1500;
  const keep = civ.secrecy && lead >= 4 && civ.stock.gold > 600;
  if (want && !civ.secrecy) act(state, civ, { type: 'secrecy', on: true }, `Keep the guilds' secrets: ${lead} techniques our neighbours lack.`);
  else if (civ.secrecy && !keep) act(state, civ, { type: 'secrecy', on: false }, 'Lift guild secrecy: it no longer pays.');
}
