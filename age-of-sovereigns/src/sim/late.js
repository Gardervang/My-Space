// LATE-01: the late game. When a field has exhausted ordinary study, its scholars still work: besides the
// targeted investigations (ages.js), every month's work deepens the realm's mastery of the field, a
// repeatable refinement with a small standing bonus at each level (civ.mb, read by bonus.js).
import { log } from './sim.js';

export const LATE = {
  mastery: { base: 600, step: 300, max: 10 },
};
export const MASTERY = {
  society: { label: 'Mastery of society', bonus: { legit: 1, tax: 1 } },
  nature: { label: 'Mastery of nature', bonus: { growth: 1, b_farm: 2 } },
  engineering: { label: 'Mastery of engineering', bonus: { b_factory: 3, b_mine: 2 } },
  supernatural: { label: 'Mastery of the unseen', bonus: { combat: 1, control: 1 } },
};
export const masteryCost = (n) => LATE.mastery.base + LATE.mastery.step * n;
export const masteryOf = (civ, f) => civ.fieldMastery?.[f]?.n || 0;

// the bonus layer of every mastered field
export function masteryBonus(civ) {
  const mb = {};
  for (const [f, M] of Object.entries(MASTERY)) {
    const n = masteryOf(civ, f);
    if (n) for (const [k, v] of Object.entries(M.bonus)) mb[k] = (mb[k] || 0) + v * n;
  }
  civ.mb = Object.keys(mb).length ? mb : null;
}

// a month's work of an exhausted field
export function masteryWork(state, civ, f, work) {
  const M = MASTERY[f]; if (!M || !(work > 0)) return;
  const m = ((civ.fieldMastery ||= {})[f] ||= { n: 0, work: 0 });
  if (m.n >= LATE.mastery.max) return;
  m.work = Math.round((m.work + work) * 100) / 100;
  if (m.work < masteryCost(m.n)) return;
  m.work = Math.round((m.work - masteryCost(m.n)) * 100) / 100; m.n++;
  masteryBonus(civ);
  log(state, civ.id, `${M.label} ${m.n} of ${LATE.mastery.max}: ${bonusWords(M.bonus)} more.`);
}
const WORDS = { legit: 'legitimacy', tax: '% taxes', growth: '% growth', b_farm: '% farm output', b_factory: '% factory output', b_mine: '% mine output', combat: '% combat', control: 'control' };
export const bonusWords = (b) => Object.entries(b).map(([k, v]) => `+${v}${/^%/.test(WORDS[k]) ? '' : ' '}${WORDS[k] || k}`).join(', ');
export function masteryView(civ, f) {
  const M = MASTERY[f]; if (!M) return null;
  const n = masteryOf(civ, f);
  return { label: M.label, n, max: LATE.mastery.max, work: civ.fieldMastery?.[f]?.work || 0, cost: masteryCost(n), each: bonusWords(M.bonus) };
}
