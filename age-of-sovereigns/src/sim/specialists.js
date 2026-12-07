// v1.8 · Specialist workforce. Battle mages are not raised from the levy: they are the realm's
// trained mages, the same people who staff its arcane academy and read in its libraries. A realm
// can field only as many as it has trained (100, plus one for each staffed academy job, plus one
// for every two staffed library jobs), and each one away at war or lost in battle is missing from
// the academy and the library: their output falls in proportion, to no less than 30%. The fallen
// are replaced slowly, about 3% of the loss a month, as new students finish their training.
export const MAGES = { base: 100, academy: 1, library: 0.5, regrow: 0.03, floor: 0.3 };

export const magesInField = (state, civ) => state.armies.reduce((s, a) => s + (a.civ === civ.id ? a.mix?.battle_mages || 0 : 0), 0);
export function magePool(state, civ) {
  const base = Math.round(civ.mageBase ?? MAGES.base), field = magesInField(state, civ), lost = Math.round(civ.mageLoss || 0);
  return { base, field, lost, free: Math.max(0, base - field - lost) };
}
// The share of academy and library work still done, with the mages drawn away to war.
export function scholarFactor(state, civ) {
  const m = magePool(state, civ);
  return m.base > 0 ? Math.max(MAGES.floor, Math.min(1, 1 - (m.field + m.lost) / m.base)) : 1;
}
// Monthly: how many the realm has trained (from this month's staffing), and the slow replacement.
export function settleMages(civ, runs) {
  let n = MAGES.base;
  for (const r of runs) if (r.b.type === 'academy' || r.b.type === 'library') n += (r.b.type === 'academy' ? MAGES.academy : MAGES.library) * r.jobs * r.st;
  civ.mageBase = Math.round(n);
  if (civ.mageLoss) civ.mageLoss = Math.max(0, Math.round(civ.mageLoss * (1 - MAGES.regrow) * 10) / 10);
}
export function noteMageLoss(civ, n) { if (n > 0) civ.mageLoss = (civ.mageLoss || 0) + n; }
