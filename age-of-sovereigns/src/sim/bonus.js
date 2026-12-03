// Standing bonuses from known techniques and adopted tradition nodes (vertical slice content).
// Each definition may carry `bonus: { key: amount }`. Keys:
//   tax, growth (percent)        happiness, research (flat)      authority, unity (per month)
//   upkeep (percent of military upkeep)  recruitExp (flat)       combat, defence, siege (percent)
//   march, survey (percent of days)      control (frontier target) opinion (others' view of us)
//   diploCap (treaty capacity)
// Bonuses are derived from state, never stored, so saves and the ledger are unaffected.
import { TECHS, TRADITIONS } from './data.js';

const cache = new WeakMap();
function table(civ) {
  const sig = Object.keys(civ.known).length + '|' + Object.entries(civ.traditions || {}).map(([k, t]) => k + (t.adopted ? 1 : 0) + t.nodes.join(',')).join(';');
  const hit = cache.get(civ);
  if (hit && hit.sig === sig) return hit.t;
  const t = {};
  const add = (b) => { if (b) for (const k in b) t[k] = (t[k] || 0) + b[k]; };
  for (const id in civ.known) add(TECHS[id]?.bonus);
  for (const [fam, tr] of Object.entries(civ.traditions || {})) {
    const def = TRADITIONS[fam]; if (!def) continue;
    if (tr.adopted) add(def.adopt.bonus);
    for (const n of tr.nodes) add(def.nodes.find(x => x.id === n)?.bonus);
  }
  cache.set(civ, { sig, t });
  return t;
}
export function bonus(civ, key) { return civ ? (table(civ)[key] || 0) : 0; }
// a multiplier for percentage keys (e.g. upkeep −20 → 0.8), never below 0.25
export function pct(civ, key) { return Math.max(0.25, 1 + bonus(civ, key) / 100); }
