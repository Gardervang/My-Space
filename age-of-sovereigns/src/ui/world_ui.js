// The world's ages: where the world stands, the signs of the next age and how far they have spread,
// the window in which it can begin, and the omens of what may end it (GDD: the five ages).
import { AGES, epochProgress, currentAge, ageWindow, breadthNeed } from '../sim/ages.js';
import { omensFor } from '../sim/reckoning.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const yearOf = (day) => Math.floor(day / 365) + 1;
const NUM = ['', 'I', 'II', 'III', 'IV', 'V'];

export function worldPanel(state) {
  const m = state.civs[state.playerCiv];
  const n = currentAge(state), A = AGES[n];
  const began = (state.ageBegan || {})[n] ?? 0;
  const cause = (state.ageCause || {})[n];
  let h = `<div class="card agecard"><p class="eyebrow">${NUM[n]} · ${esc(A.genre)}</p><h3 class="agecard__name">The ${esc(A.name)}</h3>
    <p><i>${esc(A.question)}</i> · ${esc(A.theme)}</p>
    <p class="small">${esc(A.text[0].toUpperCase() + A.text.slice(1))}</p>
    <p class="small muted">Since year ${yearOf(began)}${n > 1 ? (cause === 'time' ? ', when long years carried the world on' : ', when its signs had spread across the world') : ''}.</p></div>`;
  // the five ages as a line
  h += '<ol class="ages">' + [1, 2, 3, 4, 5].map(k => {
    const b = (state.ageBegan || {})[k];
    const w = k > 1 ? ageWindow(state, k) : null;
    const when = b != null ? `from year ${yearOf(b)}` : `years ${w.floor}–${w.deadline}`;
    return `<li class="${k === n ? 'now' : k < n ? 'past' : ''}"><b>${NUM[k]}</b> ${esc(AGES[k].name.replace('Age of ', ''))}<span class="small muted">${esc(AGES[k].genre)} · ${when}</span></li>`;
  }).join('') + '</ol>';
  // the signs of the next age
  const pr = epochProgress(state);
  if (pr) {
    const N = AGES[pr.age];
    h += `<h3>Signs of the ${esc(N.name)}</h3>`;
    h += pr.age === 5
      ? `<p class="small">The last age has no signs to gather. It begins when a Grand Ambition is set in motion or a hidden danger breaks through, or by year <b>${pr.deadline}</b> at the latest.</p>`
      : `<p class="small">${pr.need} of ${pr.milestones.length} signs begin it. A sign counts when it has spread: <b>${breadthNeed(state)}</b> realms must share it, so no single realm drags the world on. It cannot begin before year <b>${pr.earliest}</b>; by year <b>${pr.deadline}</b> it begins regardless.</p>`;
    h += '<table class="tbl"><tr><th>Sign</th><th>Realms</th><th>Yours</th></tr>';
    for (const x of pr.milestones) {
      const mine = x.realms.includes(m.id);
      const count = x.need > 1 || x.realms.length ? `${x.realms.length} realm${x.realms.length === 1 ? '' : 's'} · ${x.need} needed` : (x.met ? 'yes' : 'not yet');
      h += `<tr><td>${x.met ? '✓ ' : ''}<b>${esc(x.label)}</b><br><span class="small muted">${esc(x.desc)}</span></td><td class="${x.met ? 'good' : ''}">${count}</td><td>${x.need > 1 || x.realms.length ? (mine ? '✓' : '–') : ''}</td></tr>`;
    }
    h += `</table><p class="small"><b>${pr.met} of ${pr.need}</b> signs${pr.met >= pr.need ? (state.day / 365 < pr.earliest ? `: the age is ready, and begins in year ${pr.earliest}` : ': it is upon the world') : ''}.</p>`;
  } else h += '<p class="small">This is the last age of the world.</p>';
  // omens of the Reckoning
  const om = omensFor(state, m);
  if (om) h += om;
  return h;
}
