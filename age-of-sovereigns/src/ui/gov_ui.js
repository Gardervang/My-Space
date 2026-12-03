// Government block of the Realm screen: the authority (form of rule), its ruler and succession,
// and the civics (institutions). Pure rendering; buttons route to validated commands.
import { AUTHORITIES, CIVICS, GOV, TECHS, RULER_CLASS } from '../sim/data.js';
import { authorityOf, civicsOf, civicSlots, whyNotCivic, whyNotReform, rulerAge, lifespan, govCostText, rulerClassOf } from '../sim/government.js';
import { formatDate } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;

export const govDraft = { replace: null, reform: false };

const KEY = {
  tax: (v) => `${v > 0 ? '+' : ''}${v}% taxes`, growth: (v) => `${v > 0 ? '+' : ''}${v}% growth`, happiness: (v) => `${v > 0 ? '+' : ''}${v} happiness`,
  research: (v) => `${v > 0 ? '+' : ''}${v} research per field`, authority: (v) => `${v > 0 ? '+' : ''}${v} Authority a month`, unity: (v) => `${v > 0 ? '+' : ''}${v} Unity a month`,
  upkeep: (v) => `${v}% army upkeep`, recruitExp: (v) => `${v > 0 ? '+' : ''}${v} recruit experience`, combat: (v) => `${v > 0 ? '+' : ''}${v}% combat`,
  defence: (v) => `${v > 0 ? '+' : ''}${v}% garrison defence`, march: (v) => `${v > 0 ? '+' : ''}${v}% march speed`, survey: (v) => `${v}% survey time`,
  control: (v) => `+${v} frontier control`, opinion: (v) => `${v > 0 ? '+' : ''}${v} opinion abroad`, diploCap: (v) => `+${v} diplomatic capacity`,
  siege: (v) => `+${v}% siege progress`, legit: (v) => `${v > 0 ? '+' : ''}${v} legitimacy`, recruitCost: (v) => `${v}% recruit cost`, recruitDays: (v) => `${v}% training time`,
  charter: (v) => `${v}% charter cost`, buildUpkeep: (v) => `${v}% building upkeep`, portGold: (v) => `+${v} gold a month per port`, opsDc: (v) => `${v} DC for your operations`,
};
export function effectText(b) {
  return Object.entries(b || {}).map(([k, v]) => k.startsWith('b_') ? `+${v}% ${k.slice(2)} output` : KEY[k] ? KEY[k](v) : `${k} ${v}`).join(' · ');
}
const SUCC = {
  heir: 'An heir is crowned. Below 40 legitimacy the succession is contested (−15 legitimacy).',
  election: 'The great houses elect a successor: up to 40 Authority in favours, legitimacy restored to 70.',
  clans: 'The clans choose a chief: −10 legitimacy and −30 Unity unless the ancestors are honoured.',
  term: 'A doge serves six years, then the guilds vote (60 gold, +8 legitimacy). A death in office brings the vote early.',
  council: 'The councils choose a successor without strife.',
  generals: 'The strongest general takes command (−5 legitimacy). With fewer than 1,000 soldiers it is a coup (−20).',
};

export function governmentBlock(state, m) {
  const a = authorityOf(m), A = AUTHORITIES[a];
  const age = rulerAge(state, m);
  let h = `<h3>Government</h3><div class="card"><div class="row"><b>${esc(A.label)}</b><span class="small muted">${esc(effectText(A.bonus))}</span></div>
    <p class="small">${esc(A.desc)}</p>
    <dl class="kv"><dt>Ruler</dt><dd>${esc(m.ruler || 'unnamed')}${age != null ? `, aged ${age}` : ''}${m.reign ? ` · since ${formatDate(m.reign.since)}` : ''}</dd>
    <dt>Class</dt><dd>${(() => { const R = RULER_CLASS[rulerClassOf(m)]; return `${esc(R.label)} <span class="muted">· ${esc(effectText(R.bonus))}</span>`; })()}</dd>
    ${m.reign?.termEnd != null ? `<dt>Term ends</dt><dd>${formatDate(m.reign.termEnd)}</dd>` : ''}
</dl>
    <p class="small muted">${esc(RULER_CLASS[rulerClassOf(m)].desc)} An heir may be of any class your realm has opened.</p>
    <p class="small"><b>Succession:</b> ${esc(SUCC[A.succession])}</p>
    ${lifespan(m) !== 1 ? `<p class="small muted">Your people ${lifespan(m) > 1 ? 'live long' : 'live hard and short'}: rulers age ${lifespan(m) > 1 ? 'more slowly' : 'faster'}.</p>` : ''}
    ${(m.rulers || []).length ? `<details class="small"><summary>Past rulers (${m.rulers.length})</summary><ul class="chron">${m.rulers.slice().reverse().map(r => `<li><span class="d">${formatDate(r.to)}</span>${esc(r.name)}${r.cls && RULER_CLASS[r.cls] ? ` (${esc(RULER_CLASS[r.cls].label.toLowerCase())})` : ''}: ${r.why === 'term' ? 'term ended' : 'died'}</li>`).join('')}</ul></details>` : ''}
  </div>`;
  // reform
  h += `<div class="row"><button class="linkbtn" ${act('govSet', { reform: !govDraft.reform })}>${govDraft.reform ? 'Hide reforms' : 'Reform the government…'}</button></div>`;
  if (govDraft.reform) {
    h += `<p class="small muted">A reform costs ${govCostText(GOV.reformCost)} and ${GOV.reformLegit} legitimacy, cannot happen at war, and the next must wait ten years. Civics the new order does not allow lapse.</p>`;
    for (const [k, X] of Object.entries(AUTHORITIES)) {
      if (k === a) continue;
      const why = whyNotReform(state, m, k);
      h += `<div class="card"><div class="row"><b>${esc(X.label)}</b><span class="small muted">${esc(effectText(X.bonus))}</span></div><p class="small">${esc(X.desc)}${X.needs ? ` Needs ${esc(TECHS[X.needs].label)}.` : ''}${X.needsBuilding ? ` Needs a ${esc(X.needsBuilding)}.` : ''}</p>
        <div class="row"><button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('reform', { to: k })}>Reform: ${esc(X.label.toLowerCase())}</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div></div>`;
    }
  }
  // civics
  const mine = civicsOf(m), slots = civicSlots(m), full = mine.length >= slots;
  if (govDraft.replace && !mine.includes(govDraft.replace)) govDraft.replace = null;
  h += `<h3>Civics <span class="small muted">${mine.length}/${slots}</span></h3><p class="small muted">Institutions: how the realm works. ${slots < GOV.slots + 1 ? `A third slot opens with ${esc(TECHS[GOV.extraSlotTech].label)}. ` : ''}Adopting costs ${govCostText(GOV.civicCost)}; replacing one costs ${govCostText(GOV.swapCost)} and ${GOV.swapLegit} legitimacy. After a change, institutions need two years to settle.</p>`;
  h += mine.map(id => `<div class="card ${govDraft.replace === id ? 'offer' : ''}"><div class="row"><b>${esc(CIVICS[id].label)}</b><span class="chip">${esc(CIVICS[id].family)}</span></div><p class="small">${esc(CIVICS[id].desc)}</p><p class="small muted">${esc(effectText(CIVICS[id].bonus))}</p>
    ${full ? `<button class="btn tiny" ${act('govSet', { replace: govDraft.replace === id ? null : id })}>${govDraft.replace === id ? 'Keep it' : 'Replace this…'}</button>` : ''}</div>`).join('') || '<p class="small muted">None adopted.</p>';
  if (!full || govDraft.replace) {
    h += `<details ${govDraft.replace ? 'open' : ''}><summary class="small">${govDraft.replace ? `Choose what replaces ${esc(CIVICS[govDraft.replace].label)}` : 'Adopt a civic'}</summary>`;
    let fam = null;
    for (const [id, C] of Object.entries(CIVICS)) {
      if (mine.includes(id)) continue;
      if (C.family !== fam) { fam = C.family; h += `<h4 class="small">${esc(fam)}</h4>`; }
      const why = whyNotCivic(state, m, id, govDraft.replace);
      h += `<div class="row small"><button class="btn tiny ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('civic', { civic: id, replace: govDraft.replace })} title="${esc(why || C.desc)}">${esc(C.label)}</button><span class="muted">${esc(effectText(C.bonus))}${C.wallsCost ? ' · walls at half cost' : ''}${C.calmSuccession ? ' · calm successions' : ''}${why ? ` · <i>${esc(why)}</i>` : ''}</span></div>`;
    }
    h += '</details>';
  }
  return h;
}
