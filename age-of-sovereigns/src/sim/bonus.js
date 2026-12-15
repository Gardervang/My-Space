// Standing bonuses from known techniques and adopted tradition nodes (vertical slice content).
// Each definition may carry `bonus: { key: amount }`. Keys:
//   tax, growth (percent)        happiness, research (flat)      authority, unity (per month)
//   upkeep (percent of military upkeep)  recruitExp (flat)       combat, defence, siege (percent)
//   march, survey (percent of days)      control (frontier target) opinion (others' view of us)
//   diploCap (treaty capacity)
// Government adds: legit (legitimacy target), b_<building> (that building's output, percent),
//   recruitCost, recruitDays, charter, buildUpkeep (percent), portGold (per port), opsDc (own ops)
// Sources: known techniques, ascensions, adopted tradition nodes, the realm's authority, its civics, the ruler's class, its origin
// and the standing pillars of conventional mastery (MAT-01).
// Bonuses are derived from state, never stored, so saves and the ledger are unaffected.
import { ANCESTRIES, TECHS, TRADITIONS, AUTHORITIES, CIVICS, RULER_CLASS, ORIGINS, ORIGIN_LEGACIES, PILLARS, ASCENSIONS, DOCTRINES, GREAT_WORKS, MINOR_KINDS, PATRONS } from './data.js';

const cache = new WeakMap();
function table(civ) {
  const sig = (civ.ancestry || '') + '@' + (civ.pact?.patron || '') + '#' + (civ.ascensions || []).map(k => k + (civ.ascStrained?.[k] ? '!' : '')).join(',') + '|' + (civ.pillars || []).join(',') + '|' + (civ.origin || '') + (civ.legacy || '') + '|' + (civ.works || []).join(',') + '|' + (civ.patronOf || []).join(',') + '|' + (civ.authorityType || '') + '|' + (civ.pol?.kind === 'synod' ? civ.pol.doctrine || '' : '') + '|' + (civ.rulerClass || '') + '|' + (civ.civics || []).join(',') + '|' + Object.keys(civ.known).length + '|' + Object.entries(civ.traditions || {}).map(([k, t]) => k + (t.adopted ? 1 : 0) + t.nodes.join(',')).join(';');
  const hit = cache.get(civ);
  if (hit && hit.sig === sig) return hit.t;
  const t = {};
  const add = (b) => { if (b) for (const k in b) t[k] = (t[k] || 0) + b[k]; };
  for (const id in civ.known) add(TECHS[id]?.bonus);
  add(ANCESTRIES[civ.ancestry]?.bonus); // a people's own nature (the Vashkar, Corvani, Thurgar, Skethari)
  add(AUTHORITIES[civ.authorityType || 'hereditary_monarchy']?.bonus);
  if (civ.pol?.kind === 'synod') add(DOCTRINES[civ.pol.doctrine]?.bonus); // GOV-01: the Synod's doctrine
  for (const id of civ.civics || []) add(CIVICS[id]?.bonus);
  add(RULER_CLASS[civ.rulerClass || 'warrior']?.bonus);
  if (civ.origin) add(ORIGINS[civ.origin]?.bonus); // an origin's lasting mark
  if (civ.origin && !civ.legacy) add(ORIGINS[civ.origin]?.untilLegacy); // ASP-1: a story's burden, until its ending
  if (civ.legacy) add(ORIGIN_LEGACIES[civ.legacy]?.bonus); // ASP-1: the legacy a story origin left
  for (const k of civ.works || []) add(GREAT_WORKS[k]?.bonus); // ASP-3: wonders of the world held
  for (const k of civ.patronOf || []) add(MINOR_KINDS[k]?.bonus); // ASP-4: patron of a free people
  if (civ.pact) add(PATRONS[civ.pact.patron]?.bonus); // Demonology: the demon lord's gift, while the pact holds
  for (const k of civ.pillars || []) add(PILLARS[k]?.bonus); // MAT-01 pillars of conventional mastery
  for (const k of civ.ascensions || []) if (!civ.ascStrained?.[k]) add(ASCENSIONS[k]?.bonus); // EKP ascensions, while their upkeep is paid
  for (const [fam, tr] of Object.entries(civ.traditions || {})) {
    const def = TRADITIONS[fam]; if (!def) continue;
    if (tr.adopted) add(def.adopt.bonus);
    for (const n of tr.nodes) add(def.nodes.find(x => x.id === n)?.bonus);
  }
  cache.set(civ, { sig, t });
  return t;
}
export function bonus(civ, key) { return civ ? (table(civ)[key] || 0) + (civ.ub?.[key] || 0) + (civ.rb?.[key] || 0) + (civ.hb?.[key] || 0) + (civ.ab?.[key] || 0) + (civ.ib?.[key] || 0) + (civ.mb?.[key] || 0) : 0; } // LATE-01: field mastery (late.js) // IND-01: the age of steam (industry.js) // ASP-7 union bonuses (unions.js), ASP-8 faith and culture (faith.js), ASP-11 many arts (hybrids.js), MPA-01 what the realm's magic made of it (arcana.js)
// a multiplier for percentage keys (e.g. upkeep −20 → 0.8), never below 0.25
export function pct(civ, key) { return Math.max(0.25, 1 + bonus(civ, key) / 100); }
