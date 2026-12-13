// WAR-AIM · War aims tied to the dispute (Design Development V3, review recommendation 3).
//
// Every declaration names what the war is for. The aim is chosen from the dispute itself — land
// that was ours, a small neighbour to bind, a court that raises the dead, a rival to humble —
// and it shapes the peace:
//
//   claim      the objective province; demanding it costs a quarter less
//   reclaim    land the realm lost in an earlier war: half the Authority to declare, and the
//              objective costs half to demand
//   tribute    an imposed accord: a yearly payment for ten years (the accords' payment clause)
//   restrict   an imposed accord: the loser may never raise the dead (the accords' forbid clause)
//   subjugate  a small realm becomes a vassal kingdom: fealty costs a third less to demand
//   humble     an imposed accord: inspectors at the loser's court for ten years, and its
//              legitimacy falls by 15
//
// An aim that is not land makes land itself dearer to demand (overreach, ×1.25): a war for tribute
// is not a war for provinces. An imposed accord is binding: leaving it early is a breach that
// every court sees. A leader who ends the war with its aim met gains legitimacy and unity; one
// who made war and came home without it loses legitimacy.

import { log, post, settledProvinces } from './sim.js';
import { CAPS } from './data.js';
import { makeAccord } from './accords.js';
import { permits } from './paths.js';
import { overlordUnion } from './unions.js';

export const AIMS = {
  claim:     { label: 'Claim', land: true, desc: 'Take the province named in the declaration. Demanding it costs a quarter less.' },
  reclaim:   { label: 'Reclaim', land: true, desc: 'Take back land that was yours. Declaring costs half the Authority, and demanding it costs half.' },
  tribute:   { label: 'Tribute', desc: 'Impose a yearly tribute for ten years. Land is dearer to demand in such a war.' },
  restrict:  { label: 'Restriction', desc: 'Impose an accord that forbids them ever to raise the dead. Land is dearer to demand.' },
  subjugate: { label: 'Subjugation', desc: 'Make a small realm your vassal kingdom. Fealty costs a third less to demand.' },
  humble:    { label: 'Humiliation', desc: 'Impose inspectors on their court for ten years and break their standing (their legitimacy −15). Land is dearer to demand.' },
};
export const AIM_ORDER = Object.keys(AIMS);
export const AIM = {
  claimDiscount: 0.75, reclaimDiscount: 0.5, vassalDiscount: 0.67, overreach: 1.25,
  cost: { tribute: 20, restrict: 20, humble: 15 },   // war-score points to impose the accord
  tributeYears: 10, tributePerTown: 12, tributeMin: 30, tributeMax: 240,
  humbleLegitimacy: -15,
  met: { legitimacy: 5, unity: 30 }, failed: { legitimacy: -5 },
  smallRealm: 4,                                    // settled provinces, at most, to subjugate
};

// Which aims a declaration may name, and why the others may not.
export function aimWhy(state, civ, target, objective, kind) {
  const t = state.civs[target];
  if (!AIMS[kind]) return 'Choose a war aim';
  if (!t) return 'No such realm';
  if (kind === 'reclaim' && !(civ.lost || []).includes(objective)) return `${state.provinces[objective]?.name || 'That land'} was never yours`;
  if (kind === 'restrict' && !(permits(t) || (t.laws?.reanimation === 'permitted'))) return `${t.short} does not raise the dead`;
  if (kind === 'restrict' && permits(civ)) return 'You raise the dead yourselves';
  if (kind === 'subjugate') {
    if (settledProvinces(state, t).length > AIM.smallRealm) return `Only a realm of at most ${AIM.smallRealm} towns can be bound`;
    if (overlordUnion(state, target)) return `${t.short} already answers to another court`;
    if (overlordUnion(state, civ.id)) return 'You answer to another court';
  }
  return null;
}
export function aimsFor(state, civ, target, objective) {
  return AIM_ORDER.map(kind => ({ kind, why: aimWhy(state, civ, target, objective, kind) }));
}
export function defaultAim(state, civ, target, objective) {
  return aimWhy(state, civ, target, objective, 'reclaim') ? 'claim' : 'reclaim';
}
export function declareAuthority(base, kind) { return kind === 'reclaim' ? Math.round(base * 0.5) : base; }

export const warAim = (war) => war?.aim?.kind || 'claim';
export const aimLabel = (war) => AIMS[warAim(war)].label;
export function aimText(state, war) {
  const k = warAim(war), t = state.civs[war.def[0]], obj = state.provinces[war.goal.prov];
  switch (k) {
    case 'claim': return `to take ${obj.name}`;
    case 'reclaim': return `to take back ${obj.name}`;
    case 'tribute': return `to make ${t.short} pay tribute (${tributeOf(state, t)} gold a year)`;
    case 'restrict': return `to forbid ${t.short} the raising of the dead`;
    case 'subjugate': return `to make ${t.short} a vassal`;
    case 'humble': return `to humble ${t.short}`;
  }
  return '';
}
export function tributeOf(state, civ) {
  return Math.max(AIM.tributeMin, Math.min(AIM.tributeMax, settledProvinces(state, civ).length * AIM.tributePerTown));
}

// ------------------------------------------------------------------ the price of the terms
// Multiplier on a province's price in this war, and the price of imposing the aim's accord.
export function provinceFactor(war, p, giverIsTarget) {
  if (!war?.aim || !giverIsTarget) return 1;
  const k = warAim(war);
  if (p.id === war.goal.prov) return k === 'claim' ? AIM.claimDiscount : k === 'reclaim' ? AIM.reclaimDiscount : AIMS[k].land ? 1 : AIM.overreach;
  return AIMS[k].land || k === 'subjugate' ? 1 : AIM.overreach;
}
export function aimCost(war) { return AIM.cost[warAim(war)] || 0; }
export function vassalFactor(war) { return warAim(war) === 'subjugate' ? AIM.vassalDiscount : 1; }

// Only the attacker's leader imposes its aim's accord, on the defender's leader.
export function whyNotAimTerm(war, terms) {
  const k = warAim(war);
  if (!AIM.cost[k]) return `${AIMS[k].label} is won by the terms themselves, not by an accord`;
  if (terms.from !== war.def[0]) return 'Only the war\'s target can be bound by its aim';
  return null;
}

// Does this peace give the attacker what it went to war for?
export function aimMet(war, terms) {
  if (terms.from == null || terms.from !== war.def[0]) return false;
  const k = warAim(war);
  if (k === 'claim' || k === 'reclaim') return (terms.cede || []).includes(war.goal.prov);
  if (k === 'subjugate') return !!terms.vassal;
  return !!terms.aim;
}

// At the peace: impose the aim's accord, and judge the war.
export function settleAim(state, war, terms) {
  if (!war.aim) return;
  const att = state.civs[war.att[0]], tgt = state.civs[war.def[0]];
  const k = warAim(war);
  if (terms.aim && terms.from === tgt.id && AIM.cost[k]) {
    const clause = k === 'tribute' ? { type: 'payment', by: tgt.id, to: att.id, gold: tributeOf(state, tgt), tribute: true }
      : k === 'restrict' ? { type: 'forbid', by: tgt.id, what: 'dead' }
      : { type: 'inspections', by: tgt.id, to: att.id };
    makeAccord(state, [att.id, tgt.id], [clause], { years: AIM.tributeYears, imposed: true, war: war.id, name: `The ${AIMS[k].label} of ${tgt.short}` });
    if (k === 'humble') tgt.legitimacy = Math.max(0, tgt.legitimacy + AIM.humbleLegitimacy);
  }
  war.aimMet = aimMet(war, terms);
  if (war.aimMet) {
    att.legitimacy = Math.min(100, att.legitimacy + AIM.met.legitimacy);
    post(att, 'unity', Math.max(0, Math.min(AIM.met.unity, CAPS.unity - att.unity)), 'war aim');
    log(state, att.id, `${att.short} has what it went to war for: ${aimText(state, war).replace(/^to /, '')}.`, true);
  } else {
    att.legitimacy = Math.max(0, att.legitimacy + AIM.failed.legitimacy);
    log(state, att.id, `${att.short} made war ${aimText(state, war)} and came home without it (legitimacy ${AIM.failed.legitimacy}).`, true);
  }
}

// ------------------------------------------------------------------ the AI's choice
export function aiAim(state, civ, target, objective) {
  const ok = (k) => !aimWhy(state, civ, target, objective, k);
  if (ok('reclaim')) return 'reclaim';
  if (ok('restrict')) return 'restrict';
  if (ok('subjugate') && settledProvinces(state, state.civs[target]).length <= 2) return 'subjugate';
  if (civ.reignAim?.kind === 'treasury' && ok('tribute')) return 'tribute';
  return 'claim';
}
