// ASP-6: the regiment designer. Instead of hundreds of units, a realm sets a regimental pattern for
// each archetype it fields: the weight of its armour and what is worked into its steel. Dwarven heavy
// riflemen, enchanted shock cavalry, warded royal guards against magic: one archetype, many identities.
// A pattern changes the formation's battle profile, what each 100 cost to raise and keep, and how
// fast it marches. Patterns are realm-wide; each army raised from them carries the realm's pattern.
import { UNITS } from './units.js';
import { TECHS } from './data.js';

export const ARMOUR = {
  light: { label: 'Light', armour: -0.1, evasion: 0.04, speed: 1.1, equip: 0.6, text: 'Leather and padding: faster on the march and harder to hit, but cuts go home.' },
  standard: { label: 'Standard', armour: 0, evasion: 0, speed: 1, equip: 1, text: 'The archetype as drilled.' },
  heavy: { label: 'Heavy', armour: 0.15, evasion: -0.02, speed: 0.9, equip: 1.5, equipFlat: 5, text: 'Plate over mail: blows glance away, but the march is slower and the smithies work harder.' },
};
export const ENCHANT = {
  none: { label: 'None', text: 'Plain steel.' },
  enchanted: { label: 'Enchanted', needs: 'magical_metallurgy', ch: { arcane: 0.25 }, pen: 0.15, cost: { mana: 4 }, upkeep: { mana: 0.3 }, text: 'Crystal worked into the edge: a quarter of every blow is arcane, and it bites through armour.' },
  blessed: { label: 'Blessed', needs: 'liturgy', ch: { radiant: 0.2 }, res: { necrotic: 0.7, psychic: 0.8 }, cost: { civgoods: 3 }, text: 'Arms blessed at the altar: holy fire in each blow, and hearts that the dark does not easily touch.' },
  warded: { label: 'Warded', needs: 'warding_circles', barrier: 1, res: { arcane: 0.7, psychic: 0.7, fire: 0.85 }, cost: { mana: 3 }, upkeep: { mana: 0.2 }, text: 'Circles stitched into every coat: spells and missiles are turned aside, the anti-magic guard.' },
};
const DEFAULT = { armour: 'standard', ench: 'none' };

export const patternOf = (civ, k) => ({ ...DEFAULT, ...(civ?.patterns?.[k] || {}) });
export const isPlain = (p) => p.armour === 'standard' && p.ench === 'none';
export function whyNotPattern(civ, k, pat) {
  if (!UNITS[k]) return 'Unknown formation';
  if (!ARMOUR[pat.armour]) return 'Unknown armour';
  const E = ENCHANT[pat.ench];
  if (!E) return 'Unknown enchantment';
  if (E.needs && !civ.known[E.needs]) return `${E.label} arms need ${TECHS[E.needs].label}`;
  if (UNITS[k].eats === false && pat.armour !== 'standard') return `${UNITS[k].label} are not fitted with armour`;
  return null;
}
export function setPattern(civ, k, pat) {
  const why = whyNotPattern(civ, k, pat);
  if (why) return why;
  civ.patterns ||= {};
  if (isPlain(pat)) delete civ.patterns[k]; else civ.patterns[k] = { armour: pat.armour, ench: pat.ench };
  return null;
}

// one attack profile with a share of new damage channels worked in
function infuse(atk, ch, pen) {
  if (!atk) return atk;
  const add = Object.values(ch || {}).reduce((s, v) => s + v, 0);
  const out = { ...atk, ch: {} };
  for (const [c, v] of Object.entries(atk.ch)) out.ch[c] = v * (1 - add);
  for (const [c, v] of Object.entries(ch || {})) out.ch[c] = (out.ch[c] || 0) + v;
  if (pen) out.pen = Math.min(1, (atk.pen || 0) + pen);
  return out;
}
const memo = new Map();
// the battle profile of an archetype in a realm's pattern
export function profileFor(civ, k) {
  const P = UNITS[k], pat = patternOf(civ, k);
  if (!P || isPlain(pat)) return P;
  const key = `${k}|${pat.armour}|${pat.ench}`;
  if (memo.has(key)) return memo.get(key);
  const A = ARMOUR[pat.armour], E = ENCHANT[pat.ench];
  const tag = [pat.armour !== 'standard' ? A.label : '', pat.ench !== 'none' ? E.label : ''].filter(Boolean).join(' · ');
  const out = { ...P, label: `${P.label} (${tag})`, armour: Math.max(0, Math.min(0.85, (P.armour || 0) + A.armour)), evasion: Math.max(0, (P.evasion || 0) + A.evasion) };
  if (E.ch || E.pen) { out.melee = infuse(P.melee, E.ch, E.pen); if (P.ranged) out.ranged = infuse(P.ranged, E.ch, E.pen); }
  if (E.barrier) out.barrier = (P.barrier || 0) + E.barrier;
  if (E.res) { out.res = { ...(P.res || {}) }; for (const [c, v] of Object.entries(E.res)) out.res[c] = (out.res[c] ?? 1) * v; }
  out.d = (P.d || 1) * (1 + A.armour * 0.8);
  out.m = (P.m || 1) * (E.ch ? 1.08 : 1);
  memo.set(key, out);
  return out;
}
export const patternSpeed = (civ, k) => ARMOUR[patternOf(civ, k).armour].speed;

// what a realm's patterns add to raising these formations, and to keeping them
export function patternCost(civ, units) {
  const out = {};
  for (const [k, n] of Object.entries(units || {})) {
    const pat = patternOf(civ, k), A = ARMOUR[pat.armour], E = ENCHANT[pat.ench], U = UNITS[k];
    if (!U || !n) continue;
    const eq = (U.cost?.equipment || 0) * (A.equip - 1) + (A.equipFlat || 0);
    if (eq) out.equipment = (out.equipment || 0) + eq * n / 100;
    for (const [g, v] of Object.entries(E.cost || {})) out[g] = (out[g] || 0) + v * n / 100;
  }
  for (const g of Object.keys(out)) { out[g] = Math.ceil(out[g]); if (out[g] <= 0) delete out[g]; }
  return out;
}
export function patternUpkeep(civ, mix) {
  const out = {};
  for (const [k, n] of Object.entries(mix || {})) for (const [g, v] of Object.entries(ENCHANT[patternOf(civ, k).ench].upkeep || {})) out[g] = (out[g] || 0) + Math.round(v * n) / 100;
  return out;
}

// the designer's read-out, 0–100: offence, protection, mobility; and what each 100 cost
export function patternStats(civ, k, pat = patternOf(civ, k)) {
  const save = civ.patterns;
  civ.patterns = { ...(save || {}), [k]: pat };
  const P = profileFor(civ, k), U = UNITS[k];
  const cost = patternCost(civ, { [k]: 100 }), up = patternUpkeep(civ, { [k]: 100 });
  civ.patterns = save;
  const atk = Math.max(P.melee ? P.melee.B * (P.melee.acc || 0.6) * (1 + (P.melee.pen || 0)) : 0, P.ranged ? P.ranged.B * (P.ranged.acc || 0.6) * (1 + (P.ranged.pen || 0)) : 0);
  const prot = (1 - (1 - (P.armour || 0)) * (1 - (P.shield || 0) * 0.5) * (1 - (P.evasion || 0))) * 100 + (P.barrier || 0) * 4;
  const mob = (U.speed || 1) * ARMOUR[pat.armour].speed * (U.mounted ? 1 : 0.6) * 60;
  const r = (x) => Math.max(1, Math.min(100, Math.round(x)));
  const base = { ...(U.cost || {}) };
  for (const [g, v] of Object.entries(cost)) base[g] = (base[g] || 0) + v;
  const keep = { ...(U.upkeep || {}) };
  for (const [g, v] of Object.entries(up)) keep[g] = Math.round(((keep[g] || 0) + v) * 100) / 100;
  return { offence: r(atk / 4), protection: r(prot), mobility: r(mob), cost: base, upkeep: keep };
}

// Rival courts set patterns once a year, in keeping with what they know and how they fight:
// martial realms armour their line, realms with enchanted steel or blessed arms use them on their
// best formations, and a realm fighting the dead blesses its arms.
export function aiPatterns(state, civ, foesDark = false) {
  const set = (k, pat) => { if (UNITS[k] && !whyNotPattern(civ, k, pat)) (civ.patterns ||= {})[k] = pat; };
  const ench = civ.known.magical_metallurgy ? 'enchanted' : foesDark && civ.known.liturgy ? 'blessed' : 'none';
  const line = ['royal_guards', 'swordsmen', 'templars', 'halberdiers', 'men_at_arms'];
  const horse = ['knights', 'paladins', 'lancers'];
  if (civ.path === 'martial' && (civ.stock.equipment || 0) > 400) for (const k of line) set(k, { armour: 'heavy', ench });
  else if (ench !== 'none') for (const k of line) set(k, { armour: 'standard', ench });
  if (ench !== 'none') for (const k of horse) set(k, { armour: 'standard', ench });
  if (civ.path === 'verdant' || civ.path === 'industrial') set('light_horse', { armour: 'light', ench: 'none' });
}
