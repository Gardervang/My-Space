// v1.8 great creatures: legendary foes fought with the ordinary combat rules.
// A great creature is not a bigger health bar. It has functional capabilities (flight, breath,
// stamina) that decide which of the soldiers sent against it can fight at all:
//   - while it flies only missiles can reach it (eligible(): melee is 'out of reach'); missiles
//     that strike its wings wear its flight down;
//   - when flight fails, or it tires, it must land: it is grounded, and every soldier with a
//     weapon can fight it, braced reach first (the same anti-large rule as against horse);
//   - its breath is a cone (PATTERNS): deadly to a dense line, weak against loose order, and
//     it needs to draw breath again (a reserve that refills slowly).
// A realm does not need to deal the wyrm's whole integrity: it needs to bring it down, then hold.
// The encounter is fought in rounds, deterministically from the state's random streams.
import { UNITS, aiComposition, profileOf } from './units.js';
import { hitValue, reachCap, BATTLE } from './battle.js';
import { FORMATIONS } from './command.js';
import { rand } from './rng.js';

export const WYRM = {
  label: 'Wyrm', size: 'colossal', layer: 'air', armour: 0.5, evasion: 0.1, mass: 14, res: { fire: 0.1, poison: 0.5 },
  hpPerStrength: 15, wingShare: 0.35, wingShareStudied: 0.7, wingHp: 0.12, landAt: 35, tire: 7, rounds: 14,
  breath: { B: 2400, acc: 0.8, pen: 0.3, ch: { fire: 1 }, pattern: 'cone', cost: 34, regen: 6, sweeps: 14 },
  claws: { B: 900, acc: 0.7, pen: 0.4, ch: { slashing: 0.6, piercing: 0.4 }, pattern: 'cleave', strikes: 12 },
  flee: 0.25, rout: 0.45,
};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// The soldiers a realm sends: the kinds it can field, in its usual proportions.
export function partyOf(state, civ, men) {
  const units = aiComposition(state, civ, men);
  return Object.entries(units).filter(([, n]) => n > 0).map(([k, n]) => ({ k, n, P: profileOf(k) }));
}

export function fightWyrm(state, civ, men, strength, opts = {}) {
  const W = WYRM, R = () => rand(state, 'creature:' + civ.id);
  const party = opts.party || partyOf(state, civ, men);
  const start = party.reduce((s, x) => s + x.n, 0);
  const hp0 = strength * W.hpPerStrength, wing0 = hp0 * W.wingHp;
  const w = { hp: hp0, wings: wing0, flight: 100, breath: 100, stamina: 100, grounded: false };
  const notes = [];
  const loose = party.some(x => x.P.role === 'support' && x.P.ranged) && opts.loose !== false; // missile troops spread out
  const TF = FORMATIONS[opts.formation || 'line'];
  // draconic anatomy: the archers know where the membranes tear (interactions, not a damage bonus)
  const wingShare = civ.known?.draconic_anatomy ? W.wingShareStudied : W.wingShare;
  let lost = 0, round = 0, landedAt = null;
  for (; round < W.rounds; round++) {
    const alive = party.reduce((s, x) => s + x.n, 0);
    if (alive <= start * (1 - W.rout)) { notes.push(`The soldiers broke and fled after losing ${lost}.`); break; }
    if (w.hp <= hp0 * W.flee) { notes.push(`Wounded to the bone, the wyrm fled its roost.`); break; }
    // the soldiers strike: missiles at whatever flies, everyone once it is down
    const T = { ...W, label: w.grounded ? 'Wyrm (grounded)' : 'Wyrm', layer: w.grounded ? 'ground' : 'air', evasion: w.grounded ? 0 : W.evasion };
    let dmg = 0, wing = 0;
    for (const x of party) {
      if (x.n <= 0) continue;
      const atk = x.P.ranged || x.P.melee;
      if (!atk) continue;
      const ranged = atk === x.P.ranged;
      if (!w.grounded && !ranged && !(atk.reach || []).includes('air')) continue; // out of reach while it flies, unless the rider flies too
      let v = x.n * BATTLE.contact * (ranged ? BATTLE.volleys : 1) * hitValue(atk, T, ranged);
      if (!ranged) v *= 1 + (x.P.brace || 0) * Math.sqrt(x.P.reach || 1) / 1.5; // braced reach against the great
      dmg += v;
      if (ranged && !w.grounded) wing += v * wingShare;
    }
    w.hp -= dmg; w.wings = Math.max(0, w.wings - wing);
    w.stamina = Math.max(0, w.stamina - (w.grounded ? 2 : W.tire));
    w.flight = Math.round(100 * Math.min(w.wings / wing0, 0.3 + 0.7 * w.stamina / 100));
    if (!w.grounded && w.flight < W.landAt) {
      w.grounded = true; landedAt = round + 1;
      notes.push(w.wings / wing0 < 0.5
        ? `Round ${round + 1}: torn by ${party.filter(x => x.P.ranged).map(x => x.P.label.toLowerCase()).join(' and ') || 'missiles'}, its wings failed and the wyrm came down among the soldiers.`
        : `Round ${round + 1}: tired from the long fight in the air, the wyrm landed.`);
    }
    // the wyrm strikes: breath while it has it, claws once it is down
    const tot = party.reduce((s, x) => s + x.n, 0);
    if (!tot) break;
    let kills = 0;
    const strikeAt = (atk, times) => {
      for (const x of party) {
        if (x.n <= 0) continue;
        const share = x.n / tot, P = x.P;
        const XF = P.role === 'support' && loose ? FORMATIONS.loose : TF;
        const hv = hitValue(atk, P, false) * (XF.areaTaken && atk.pattern === 'cone' ? XF.areaTaken : 1);
        const integ = BATTLE.integrity[P.size] || 100;
        const k = Math.min(times * share * hv / integ, times * share * reachCap(atk, P, XF) * atk.acc);
        const n = Math.min(x.n, Math.round(k * (0.85 + 0.3 * R())));
        x.n -= n; kills += n;
      }
    };
    if (w.breath >= W.breath.cost) { strikeAt(W.breath, W.breath.sweeps); w.breath -= W.breath.cost; }
    else w.breath = Math.min(100, w.breath + W.breath.regen);
    if (w.grounded) strikeAt(W.claws, W.claws.strikes);
    lost += kills;
  }
  const win = w.hp <= hp0 * W.flee;
  if (!win && round >= W.rounds) notes.push('Night fell and the soldiers withdrew; the wyrm still holds its roost.');
  return { win, slain: w.hp <= 0, lost, landedAt, flight: w.flight, hpShare: Math.max(0, w.hp / hp0), notes, party: party.map(x => ({ k: x.k, n: x.n })) };
}
