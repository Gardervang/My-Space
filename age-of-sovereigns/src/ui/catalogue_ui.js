// ASP-5: the technology catalogue in the Council of Knowledge: what a technique opens, the study
// the realm can see ahead in each field (hidden branches stay hidden), the research wish list,
// and the milestones that change how the realm is played.
import { TECHS, LABEL } from '../sim/data.js';
import { hybridHints, hybridIds, HYBRID } from '../sim/hybrids.js';
import { unlocksText, futureTechs, missingFor, whyNotWish, hiddenCount, isMilestone, milestones, CATALOGUE } from '../sim/catalogue.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;

export const milestoneBadge = (id) => (isMilestone(id) ? '<span class="badge mile" title="A milestone: it changes how the realm is played">★ Milestone</span>' : '');
// the "Opens" line under an offer or a project
export function opensLine(id) {
  const t = unlocksText(id);
  return t ? `<span class="small opens">${esc(t)}</span>` : '';
}

// the wish list at the top of the panel
export function wishBlock(state, m) {
  const w = m.wish || [];
  let h = `<div class="field wish"><div class="field__h"><span>Research wish list</span><span class="num">${w.length}/${CATALOGUE.wishMax}</span></div>`;
  h += `<p class="small muted">Pin up to ${CATALOGUE.wishMax} techniques from the study ahead. When a field draws its next offer, a wish (or the next step on the road to one) is offered first.</p>`;
  if (!w.length) h += '<p class="small muted">Nothing pinned. Use ☆ in the study ahead of each field.</p>';
  for (const id of w) {
    const miss = missingFor(m, id);
    h += `<div class="row wishrow"><b>${milestoneBadge(id)} ${esc(TECHS[id].label)}</b><span class="small muted">${LABEL[TECHS[id].field]} · ${miss.length ? `needs ${esc(miss.join(', '))}` : 'can be offered now'}</span><button class="btn" ${act('wish', { tech: id })} title="Take it off the list">Unpin</button></div>`;
  }
  return h + '</div>';
}

// which fields' study-ahead lists the player has unfolded, kept across redraws of the panel
const openAhead = new Set();
if (typeof document !== 'undefined') document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d?.classList?.contains('ahead') && d.dataset.field) { if (d.open) openAhead.add(d.dataset.field); else openAhead.delete(d.dataset.field); }
}, true);

// the study ahead in one field
export function aheadBlock(state, m, f) {
  const ids = futureTechs(m, f);
  if (!ids.length) return '';
  const rows = ids.map(id => {
    const T = TECHS[id], on = (m.wish || []).includes(id), why = whyNotWish(m, id);
    return `<li class="${isMilestone(id) ? 'mile' : ''}"><button class="linkbtn wpin${on ? ' on' : ''}" ${act('wish', { tech: id })} ${why ? `disabled title="${esc(why)}"` : `title="${on ? 'Unpin' : 'Pin to the wish list'}"`}>${on ? '★ pinned' : '☆ pin'}</button> <b>${esc(T.label)}</b>${isMilestone(id) ? ' <span class="badge mile">★ Milestone</span>' : ''} <span class="small muted">${T.cost} work · needs ${esc(missingFor(m, id).join(', '))}</span><br><span class="small">${esc(T.effect)}</span>${unlocksText(id) ? `<br>${opensLine(id)}` : ''}</li>`;
  }).join('');
  const open = openAhead.has(f) || ids.some(id => (m.wish || []).includes(id));
  return `<details class="ahead" data-field="${f}"${open ? ' open' : ''}><summary class="small">The study ahead: ${ids.length} technique${ids.length > 1 ? 's' : ''}${ids.some(isMilestone) ? ` (${ids.filter(isMilestone).length} milestone${ids.filter(isMilestone).length > 1 ? 's' : ''})` : ''}</summary><ul class="ahead-list">${rows}</ul></details>`;
}

// the milestones reached, and how many techniques lie hidden
export function milestoneSummary(state, m) {
  const all = milestones(), got = all.filter(id => m.known[id]);
  const hid = hiddenCount(m);
  return `<p class="small muted">Milestones reached: ${got.length}/${all.length}${got.length ? ` (${got.map(id => esc(TECHS[id].label)).join(', ')})` : ''}. ${hid ? `${hid} techniques are still hidden from your scholars.` : 'Nothing remains hidden.'}</p>`;
}

// ASP-11: where the arts meet. Hybrids the realm has mastered, can study now, or glimpses with one
// parent known (named only once both are).
export function hybridBlock(state, m) {
  const H = hybridHints(m);
  if (!H.length) return '';
  const first = state.hybridFirst || {};
  const row = (x) => {
    const T = TECHS[x.id], a = TECHS[x.a].label, b = TECHS[x.b].label;
    if (x.state === 'known') return `<li><b class="up">✓ ${esc(T.label)}</b> <span class="small muted">${esc(a)} + ${esc(b)}${first[x.id] === m.id ? ' · first in the world' : ''}</span><br><span class="small">${esc(T.effect)}</span></li>`;
    if (x.state === 'open') return `<li><b>${esc(T.label)}</b> <span class="small muted">${esc(a)} + ${esc(b)} · ${T.cost} work in ${esc(LABEL[T.field] || T.field)}: among your discoveries</span><br><span class="small">${esc(T.effect)}</span></li>`;
    return `<li><b>?</b> <span class="small muted">${esc(m.known[x.a] ? a : b)} + <b>${esc(TECHS[x.need].label)}</b> (not yet known): something lies where these meet</span></li>`;
  };
  const n = H.filter(x => x.state === 'known').length;
  return `<details class="ahead hybrids"${H.some(x => x.state === 'open') ? ' open' : ''}><summary class="small">Where the arts meet: ${n} of ${hybridIds().length} hybrid techniques mastered${n >= HYBRID.manyArts ? ' · a realm of many arts' : ` · ${HYBRID.manyArts} make a realm of many arts (+Unity)`}</summary><ul class="ahead-list">${H.sort((x, y) => ['known', 'open', 'glimpsed'].indexOf(x.state) - ['known', 'open', 'glimpsed'].indexOf(y.state)).map(row).join('')}</ul></details>`;
}
