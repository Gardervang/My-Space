// ORD-01, fourth slice: the World order screen. Who the great powers are, and why: each court's
// strength and its reach (what others depend on it for), in six kinds of influence.
import { INFLUENCE, KINDS6, KIND6_ORDER, TIERS6, readInfluence } from '../sim/influence.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const tipOf = (m) => esc(Object.entries(m.kinds).map(([k, [v, why]]) => `<p class='small'><b>${KINDS6[k].icon} ${KINDS6[k].label} ${v}</b>: ${why.map(([w, x]) => `${esc(w)} (${x})`).join('; ')}</p>`).join(''));
const bar = (v, max = 100) => `<span class="bar" style="display:inline-block;width:60px;height:6px;background:var(--line,#ccc);vertical-align:middle"><span style="display:block;height:100%;width:${Math.round(100 * Math.min(1, v / max))}%;background:var(--accent,#a63)"></span></span>`;

export function orderPanel(state) {
  const m = state.civs[state.playerCiv];
  const I = state.influence || readInfluence(state);
  const met = (c) => c === m || state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0);
  let h = `<h2>World order</h2><p class="small muted">A court is great by what others depend on it for, not only by its armies. Its <b>reach</b> is the sum of its influence over every other court, in six kinds; its <b>standing</b> weighs its strength (40%) against its reach (60%), each measured against the world's first. Standing ${INFLUENCE.great}+ makes a great power, and so does being among the first quarter of the world's courts; ${INFLUENCE.regional}+ a regional power. Read every three months.</p>`;
  // the powers
  h += `<h3>The powers of the world</h3><table class="small"><tr><th></th><th>Court</th><th>Standing</th><th>Strength</th><th>Reach</th>${KIND6_ORDER.map(k => `<th title="${esc(KINDS6[k].label)}">${KINDS6[k].icon}</th>`).join('')}</tr>`;
  I.order.forEach((id, i) => {
    const c = state.civs[id];
    if (!met(c)) { h += `<tr><td>${i + 1}</td><td class="muted" colspan="${4 + KIND6_ORDER.length}">A court you have not met</td></tr>`; return; }
    h += `<tr${c === m ? ' class="mine"' : ''}><td>${i + 1}</td><td>${chip(c)} <span class="muted">${esc(TIERS6[I.tier[id]])}</span></td><td>${I.standing[id]} ${bar(I.standing[id])}</td><td>${Math.round(I.power[id])}</td><td>${I.reach[id]}</td>${KIND6_ORDER.map(k => `<td>${I.byKind[id][k] || ''}</td>`).join('')}</tr>`;
  });
  h += '</table>';
  // our influence over others, and theirs over us
  const row = (A, B) => {
    const x = I.of[A.id]?.[B.id];
    if (!x) return `<li class="small">${chip(B)} <span class="muted">none</span></li>`;
    return `<li class="small" data-tip="${tipOf(x)}">${chip(B)} <b>${x.total}</b> ${bar(x.total)} ${Object.entries(x.kinds).sort((a, b) => b[1][0] - a[1][0]).map(([k, [v]]) => `<span class="muted">${KINDS6[k].icon} ${esc(KINDS6[k].label.toLowerCase())} ${v}</span>`).join(' · ')}</li>`;
  };
  const others = state.civs.filter(c => c !== m && !c.fallen && met(c));
  h += `<h3>Our influence abroad</h3><p class="small muted">How much each court depends on us (0–100: the strongest kind, and a quarter of the others). A court that depends on us ${INFLUENCE.opinionAt}+ thinks better of us; our proposals count for more with it (influence ÷ 6); at ${INFLUENCE.client}+ it stands by us in international situations, or follows our demands.</p><ul class="plain">${others.map(c => row(m, c)).join('') || '<li class="small muted">We have met no court.</li>'}</ul>`;
  h += `<h3>Their influence over us</h3><p class="small muted">What we depend on others for. Hover for the causes.</p><ul class="plain">${others.map(c => { const x = I.of[c.id]?.[m.id]; return x ? row(c, m).replace(chip(m), chip(c)) : ''; }).join('') || '<li class="small muted">We depend on no one.</li>'}</ul>`;
  // the web between the others (as far as we know them)
  const web = [];
  for (const A of others) for (const B of others) { const x = I.of[A.id]?.[B.id]; if (x && x.total >= INFLUENCE.client) web.push([A, B, x]); }
  if (web.length) h += `<h3>Clients and patrons</h3><p class="small muted">Courts that depend on another ${INFLUENCE.client} or more: in a dispute, they side with their patron.</p><ul class="plain">${web.sort((a, b) => b[2].total - a[2].total).map(([A, B, x]) => `<li class="small" data-tip="${tipOf(x)}">${chip(B)} depends on ${chip(A)} <b>${x.total}</b> <span class="muted">(${esc(KINDS6[Object.entries(x.kinds).sort((a, b) => b[1][0] - a[1][0])[0][0]].label.toLowerCase())})</span></li>`).join('')}</ul>`;
  // how to grow
  h += `<details><summary class="small">How influence is gained</summary><ul class="plain">${KIND6_ORDER.map(k => `<li class="small">${KINDS6[k].icon} <b>${KINDS6[k].label}</b>: ${esc(KINDS6[k].how)}.</li>`).join('')}</ul></details>`;
  return h;
}
