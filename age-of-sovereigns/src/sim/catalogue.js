// ASP-5: the technology catalogue as something to aspire to. What each technique makes possible
// (unlock previews), the study a realm can see ahead of it without revealing hidden branches
// (future browsing), a short research wish list the scholars favour when they draw their next
// offers, and the one milestone that acts on its own each season: airships charting the unknown.
//
// The milestones' other capabilities live where they act: printing press in diffusion.js, central
// banking in credit.js, constitutional government and mastery of mortality in government.js,
// gunpowder in units.js, epidemiology, international law and ritual architecture in legend.js,
// spatial manipulation, planar summoning and reality weaving in magic.js.
import { schoolGate } from './schools.js'; // MSC-01
import { TECHS, BUILDINGS, GREAT_WORKS } from './data.js';
import { UNITS } from './units.js';
import { SPELLS } from './magic.js';
import { techAvailable, anyRouteKnown, log } from './sim.js';
import { rand } from './rng.js';

export const CATALOGUE = { wishMax: 3, chartEvery: 3, chartReach: 3 };

export const isMilestone = (id) => !!TECHS[id]?.milestone;
export const milestones = () => Object.keys(TECHS).filter(isMilestone);

// What a technique opens, in words: buildings, methods, formations, spells, great works, and the
// study it leads on to. Data only, so it can be shown for techniques not yet known.
export function unlocksOf(id) {
  const out = [];
  for (const [k, b] of Object.entries(BUILDINGS)) {
    if (b.needs === id) out.push({ kind: 'building', label: b.label || k });
    for (const m of Object.values(b.methods || {})) if (m.needs === id) out.push({ kind: 'method', label: `${b.label || k}: ${m.label}` });
  }
  for (const U of Object.values(UNITS)) if (U.needs === id || U.alt === id) out.push({ kind: 'formation', label: U.label });
  for (const S of Object.values(SPELLS)) if (S.tech === id) out.push({ kind: 'spell', label: S.label });
  for (const W of Object.values(GREAT_WORKS)) if (W.tech === id || W.tech2 === id) out.push({ kind: W.kind === 'doom' ? 'doom weapon' : 'wonder', label: W.label });
  for (const [k, t] of Object.entries(TECHS)) {
    if ((t.req || []).includes(id) || (t.reqAny || []).some(set => set.includes(id))) out.push({ kind: 'study', label: t.label, id: k });
  }
  return out;
}
export function unlocksText(id) {
  const u = unlocksOf(id);
  if (!u.length) return '';
  const by = {};
  for (const x of u) (by[x.kind] ||= []).push(x.label);
  const name = { building: 'Build', method: 'Method', formation: 'Raise', spell: 'Cast', wonder: 'Wonder', 'doom weapon': 'Doom weapon', study: 'Leads to' };
  return Object.entries(by).map(([k, v]) => `${name[k] || k}: ${v.join(', ')}`).join(' · ');
}

// hidden: a branch not yet found, or knowledge only ever discovered, never studied
export function hiddenTech(civ, id) {
  const t = TECHS[id];
  if (t.discovered) return true;
  if (t.evidence && !civ.magic?.[t.evidence]) return true;
  if (t.branch && !civ.magic?.[t.branch]) return true;
  if (!schoolGate(civ, id)) return true; // MSC-01: an art whose lore is not found, or a school not founded
  return false;
}
// what stands between the realm and a technique it can see but not yet study
export function missingFor(civ, id) {
  const t = TECHS[id], miss = (t.req || []).filter(r => !civ.known[r]).map(r => TECHS[r].label);
  if (!anyRouteKnown(civ, t)) miss.push(t.reqAny.map(set => set.map(r => TECHS[r].label).join(' and ')).join(' or '));
  return miss;
}
// the study ahead of the realm in one field: visible, not known, not yet open to it
export function futureTechs(civ, field) {
  return Object.keys(TECHS).filter(id => TECHS[id].field === field && !civ.known[id] && !hiddenTech(civ, id) && !techAvailable(civ, id))
    .sort((a, b) => TECHS[a].cost - TECHS[b].cost || missingFor(civ, a).length - missingFor(civ, b).length);
}
// how many techniques still lie hidden (counted, never named)
export const hiddenCount = (civ) => Object.keys(TECHS).filter(id => !civ.known[id] && hiddenTech(civ, id)).length;

// ---- the research wish list ----
export function whyNotWish(civ, id) {
  const t = TECHS[id];
  if (!t) return 'No such technique';
  if ((civ.wish || []).includes(id)) return null; // toggling off is always allowed
  if (civ.known[id]) return 'Already known';
  if (hiddenTech(civ, id)) return 'Your scholars do not know it exists';
  if ((civ.wish || []).length >= CATALOGUE.wishMax) return `At most ${CATALOGUE.wishMax} techniques on the wish list`;
  return null;
}
export function toggleWish(state, civ, id) {
  const why = whyNotWish(civ, id);
  if (why) return why;
  const w = (civ.wish ||= []);
  if (w.includes(id)) civ.wish = w.filter(x => x !== id);
  else w.push(id);
  return null;
}
// the wish the scholars can take up now, among what is left to draw
export const wishedIn = (civ, pool) => (civ.wish || []).find(id => pool.includes(id)) || null;
// the prerequisites still missing on the road to each wish, so the scholars favour those too
export function wishRoads(civ) {
  const out = new Set();
  const walk = (id, depth) => {
    if (depth > 6 || civ.known[id]) return;
    const t = TECHS[id];
    if (techAvailable(civ, id)) { out.add(id); return; }
    for (const r of t.req || []) walk(r, depth + 1);
    if (!anyRouteKnown(civ, t)) for (const r of (t.reqAny.find(set => set.every(x => !hiddenTech(civ, x))) || [])) walk(r, depth + 1);
  };
  for (const id of civ.wish || []) walk(id, 0);
  return [...out];
}

// ---- monthly: wishes granted fall off the list; airships chart the unknown ----
export function monthlyCatalogue(state) {
  const month = Math.floor(state.day / 30);
  for (const civ of state.civs) {
    if (civ.wish?.length) civ.wish = civ.wish.filter(id => TECHS[id] && !civ.known[id]);
    // a milestone reached is news the world hears
    for (const id of milestones()) if (civ.known[id] && !(civ.miles ||= []).includes(id)) {
      civ.miles.push(id);
      log(state, civ.id, `${civ.short} reaches a milestone: ${TECHS[id].label}.`, true);
    }
    // a rival court sets its heart on one milestone it can see, in keeping with its path
    if (civ.ai && !civ.wish?.length && month % 12 === 0 && state.day > 365 * 15) {
      const fits = (id) => !TECHS[id].path || (TECHS[id].path === 'industrial' ? civ.path === 'industrial' : !['industrial', 'conventional', 'martial'].includes(civ.path));
      const seen = milestones().filter(id => !civ.known[id] && !hiddenTech(civ, id) && fits(id));
      if (seen.length) civ.wish = [seen[Math.floor(rand(state, `wish:${civ.id}`) * seen.length)]];
    }
    if (!civ.known.aeronautics || month % CATALOGUE.chartEvery) continue;
    // a stretch of land beyond the edge of the realm's maps
    const edge = state.provinces.filter(p => !(civ.knowledge[p.id] > 0) && p.neighbors.some(n => civ.knowledge[n] > 0));
    if (!edge.length) continue;
    const start = edge[Math.floor(rand(state, `chart:${civ.id}`) * edge.length)];
    let n = 0;
    for (const q of [start, ...start.neighbors.map(x => state.provinces[x])]) {
      if (n >= CATALOGUE.chartReach) break;
      if (civ.knowledge[q.id] > 0) continue;
      civ.knowledge[q.id] = 1; n++;
    }
    log(state, civ.id, `Airships chart ${start.name} and the land beyond it.`);
  }
}
