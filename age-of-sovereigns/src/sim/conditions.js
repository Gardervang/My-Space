// v1.8 conditions and interactions. A section of the battle line can carry conditions; a condition
// changes how later blows behave against it, by an explicit rule (never a universal combination):
//
//   condition   comes from                              effect / interaction
//   wet         marsh, a river, or nothing else          lightning conducts (×1.5); fire cannot take
//                                                        hold; frost freezes it at once
//   burning     fire hits on a dry section (forest:      0.6% of the section a round, −2 cohesion;
//               it spreads to the next section)          frost puts it out
//   chilled     frost hits                               blows ×0.85 (stiff hands); chilled again
//                                                        becomes frozen
//   frozen      frost on a wet or chilled section        brittle: blunt blows ×1.5; fire thaws it
//   corroded    acid hits on armoured troops             armour ×0.6 for the rest of the battle
//   exposed     a breached or flanked section            +15% to be hit
//
// Battle mages know one school per technique (fire always; frost with Arcane theory; storm with
// Warding circles; corrosion with Systematic inquiry) and choose, each round, the school that does
// most against what the enemy line has become: lightning into a wet line, frost onto a wet one to
// freeze it, acid onto heavy armour. Their cooperation with the ground and with each other is not
// written anywhere: it follows from the table.
import { has } from './sim.js';

export const COND = {
  burn: { share: 0.004, rounds: 3, kill: 0.006, coh: 2, spread: 'forest' },
  chill: { share: 0.004, rounds: 2, out: 0.85 },
  frozen: { rounds: 2, blunt: 1.5 },
  corrode: { share: 0.004, armour: 0.6, minArmour: 0.2 },
  wetLightning: 1.5, exposedHit: 0.15,
};
export const LABELS = {
  wet: 'Wet', burning: 'Burning', chilled: 'Chilled', frozen: 'Frozen', corroded: 'Corroded', exposed: 'Exposed',
};
export const SCHOOLS = {
  fire:  { label: 'Fire', ch: { fire: 0.7, force: 0.3 } },
  frost: { label: 'Frost', ch: { cold: 0.8, force: 0.2 }, needs: 'arcane_theory' },
  storm: { label: 'Storm', ch: { lightning: 0.8, force: 0.2 }, needs: 'warding_circles' },
  acid:  { label: 'Corrosion', ch: { acid: 0.8, force: 0.2 }, needs: 'systematic_inquiry' },
};
export const schoolsOf = (civ) => Object.keys(SCHOOLS).filter(k => !SCHOOLS[k].needs || (civ && has(civ, SCHOOLS[k].needs)));

// The conditions of each section at the start of a battle.
export function initConditions(p) {
  const wet = p.terrain === 'marsh' || !!p.river;
  return [0, 1, 2].map(() => ({ wet, burning: 0, chilled: 0, frozen: 0, corroded: false, exposed: false }));
}

// A profile as the conditions of its section leave it (cached).
const cache = new Map();
export function conditioned(P, c) {
  if (!c || !(c.wet || c.frozen || c.corroded || c.exposed)) return P;
  const key = `${P.label}|${c.wet ? 'w' : ''}${c.frozen ? 'f' : ''}${c.corroded ? 'c' : ''}${c.exposed ? 'x' : ''}`;
  let v = cache.get(key);
  if (!v) {
    const res = { ...(P.res || {}) };
    if (c.wet) res.lightning = (res.lightning ?? 1) * COND.wetLightning;
    if (c.frozen) res.blunt = (res.blunt ?? 1) * COND.frozen.blunt;
    v = { ...P, label: key, res, armour: c.corroded ? (P.armour || 0) * COND.corrode.armour : P.armour, evasion: (P.evasion || 0) - (c.exposed ? COND.exposedHit : 0) };
    cache.set(key, v);
  }
  return v;
}

// After a round: what the blows a section took did to its conditions. `got` is integrity damage
// by channel; `size` the section's integrity (bodies × integrity). Returns lines for the battle log.
export function afterRound(c, got, size, armour, terrain) {
  const out = [];
  if (!size) return out;
  const sh = (ch) => (got[ch] || 0) / size;
  if (c.burning) c.burning--;
  if (c.chilled) c.chilled--;
  if (c.frozen) c.frozen--;
  if (sh('fire') >= COND.burn.share) {
    if (c.frozen) { c.frozen = 0; out.push('thawed by fire'); }
    else if (c.wet) { /* fire cannot take hold in the wet */ }
    else if (!c.burning) { c.burning = COND.burn.rounds; out.push(`set alight${terrain === 'forest' ? ' among the trees' : ''}`); }
  }
  if (sh('cold') >= COND.chill.share) {
    if (c.burning) { c.burning = 0; out.push('the flames put out by frost'); }
    if (c.wet || c.chilled) { if (!c.frozen) out.push('frozen: armour and bone gone brittle'); c.frozen = COND.frozen.rounds; c.chilled = 0; }
    else { c.chilled = COND.chill.rounds; out.push('chilled'); }
  }
  if (sh('acid') >= COND.corrode.share && armour >= COND.corrode.minArmour && !c.corroded) { c.corroded = true; out.push('its armour eaten by acid'); }
  return out;
}

// The best school for battle mages of `civ` against an enemy line with these conditions: the
// expected effect of each, counting the condition it would set up.
export function chooseSchool(civ, conds, armour, hv) {
  let best = 'fire', score = -1;
  for (const k of schoolsOf(civ)) {
    let s = 0;
    for (const c of conds) {
      let v = hv(SCHOOLS[k].ch, c);
      if (k === 'fire' && !c.wet && !c.burning && !c.frozen) v *= 1.3;
      if (k === 'frost' && (c.wet || c.chilled) && !c.frozen) v *= 1.5;
      if (k === 'frost' && c.burning) v *= 1.1;
      if (k === 'acid' && armour >= COND.corrode.minArmour && !c.corroded) v *= 1 + armour;
      s += v;
    }
    if (s > score + 1e-9) { score = s; best = k; }
  }
  return best;
}
