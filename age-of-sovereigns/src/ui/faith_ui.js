// ASP-8: faith and culture in the interface. The Faith & culture tab (Population window): the
// realm's faiths and cultures by share of its people, the established faith with its tenets and
// holy site, the religious policy, accepted cultures, the reformation, and the faiths of the world.
// Buttons send the 'faith' command (sim.js) through the default action handler.
import { FAITH, POLICIES, TENETS, TRAITS, realmFaiths, whyNotAdopt, whyNotPolicy, whyNotAccept, whyNotReform, faithOf, cultureOf, faithMood, cultureMood } from '../sim/faith.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const pct = (v) => `${Math.round(v * 100)}%`;
const rgb = (c) => (c ? `rgb(${c.join(',')})` : '#888');
const bonusText = (b) => Object.entries(b || {}).map(([k, v]) => {
  const L = { happiness: ' happiness', tax: '% taxes', legit: ' legitimacy', research: ' research', unity: ' Unity a month', combat: '% combat', growth: '% growth', upkeep: '% upkeep', portGold: ' gold per port', b_smithy: '% smithies', b_workshop: '% workshops', b_temple: '% temples' };
  return `${v > 0 ? '+' : ''}${v}${L[k] || ' ' + k}`;
}).join(', ');
const btn = (label, arg, why) => `<button class="btn ${why ? '' : 'solid'}" ${act('faith', arg)} ${why ? `disabled title="${esc(why)}"` : ''}>${esc(label)}</button>`;

function shareBar(state, mix, of) {
  return `<div class="fbar">${Object.entries(mix).filter(([, v]) => v >= 0.01).map(([k, v]) => `<i style="width:${(v * 100).toFixed(1)}%;background:${rgb(of(state, k)?.color)}" title="${esc(`${of(state, k)?.name || k}: ${pct(v)}`)}"></i>`).join('')}</div>`;
}

export function faithPanel(state) {
  const me = state.civs[state.playerCiv];
  if (!me.faith || !state.faiths) return '<h2>Faith &amp; culture</h2><p class="muted">The realm has no faith yet.</p>';
  const R = realmFaiths(state, me), F = faithOf(state, me.faith), C = cultureOf(state, me.culture);
  let h = `<h2>Faith &amp; culture</h2><p class="small muted">Faiths and cultures live in the people, not the court. They spread through conversion, neighbours, migrants and schooling. Minorities of another faith, and cultures you have not accepted, are less happy.</p>`;
  // the established faith
  const holy = state.provinces[F.holy], holder = holy?.owner != null ? state.civs[holy.owner] : null;
  const head = F.founder != null ? state.civs[F.founder] : null;
  h += `<h3>${esc(F.name)}</h3><dl class="kv">`
    + `<dt>Head</dt><dd>${head ? esc(head.id === me.id ? 'You' : head.short) : 'None: a prophet\'s faith'}${F.parent ? ` (reformed from ${esc(faithOf(state, F.parent)?.name || '')})` : ''}</dd>`
    + `<dt>Holy site</dt><dd>${esc(holy?.name || '—')}${holder ? `, held by ${esc(holder.id === me.id ? 'you' : holder.short)}` : ''}${holder && holder.id === me.id && me.pilgrimGold ? ` (+${me.pilgrimGold} gold a month from pilgrims)` : ''}</dd>`
    + `<dt>Followers</dt><dd>${Math.round(state.followers?.[F.id] || 0).toLocaleString('en')} in the world</dd>`
    + `<dt>Tenets</dt><dd>${F.tenets.map(t => `<span data-tip="${esc(TENETS[t]?.text || '')}"><b>${esc(TENETS[t]?.label || t)}</b></span>`).join(', ')}${me.faithPolicy === 'secular' ? ' <span class="muted">(no effect under a secular court)</span>' : ''}</dd></dl>`;
  // religious policy
  h += `<h3>Religious policy</h3><div class="grid2">`;
  for (const [k, P] of Object.entries(POLICIES)) {
    const cur = me.faithPolicy === k;
    h += `<div class="card ${cur ? 'card--on' : ''}"><b>${esc(P.label)}</b>${cur ? ' <span class="up">(current)</span>' : ''}<p class="small">${esc(P.desc)}</p>`
      + `<p class="small muted">Conversion ×${P.conv}; minorities ${P.minority} happiness; believers ${P.majority >= 0 ? '+' : ''}${P.majority}.${Object.keys(P.bonus).length ? ' ' + esc(bonusText(P.bonus)) + '.' : ''}</p>`
      + (cur ? '' : btn('Adopt', { action: 'policy', policy: k }, whyNotPolicy(state, me, k))) + '</div>';
  }
  h += '</div>';
  // faiths of the realm
  h += `<h3>Faiths of the realm</h3>${shareBar(state, R.faith, faithOf)}<table class="ledger"><tr><th>Faith</th><th>Share</th><th>Head</th><th></th></tr>`;
  for (const [k, v] of Object.entries(R.faith).slice(0, 8)) {
    const G = faithOf(state, k), gh = G?.founder != null ? state.civs[G.founder] : null;
    h += `<tr><td><i class="swatch" style="background:${rgb(G?.color)}"></i> ${esc(G?.name || k)}${k === me.faith ? ' <b>(established)</b>' : ''}</td><td>${pct(v)}</td><td>${esc(gh ? gh.short : G?.prophet ? 'a prophet' : '—')}</td>`
      + `<td>${k === me.faith ? '' : btn(`Establish (${FAITH.adopt.authority} Authority)`, { action: 'adopt', faith: k }, whyNotAdopt(state, me, k))}</td></tr>`;
  }
  h += '</table>';
  if (F.founder !== me.id) h += `<p class="small">A <b>reformation</b> breaks with ${esc(F.name)} and its head: a new church under your court, keeping one tenet and finding another; half the faithful follow. ${btn(`Reform the faith (${FAITH.reform.authority} Authority)`, { action: 'reform' }, whyNotReform(state, me))}</p>`;
  // cultures
  h += `<h3>Cultures of the realm</h3>${shareBar(state, R.culture, cultureOf)}<p class="small">Your own way of life: <b>${esc(C.name)}</b>${C.traits.length ? ` — ${C.traits.map(t => `<span data-tip="${esc(TRAITS[t].text)}">${esc(TRAITS[t].label)}</span>`).join(', ')}` : ' — no marks yet; history will give it some (one every ' + FAITH.traitEvery + ' years)'}.</p>`;
  h += `<table class="ledger"><tr><th>Culture</th><th>Share</th><th>Standing</th><th></th></tr>`;
  for (const [k, v] of Object.entries(R.culture).slice(0, 8)) {
    const K = cultureOf(state, k), acc = (me.accepted || []).includes(k);
    h += `<tr><td><i class="swatch" style="background:${rgb(K?.color)}"></i> ${esc(K?.name || k)}</td><td>${pct(v)}</td><td>${k === me.culture ? 'Your own' : acc ? '<span class="up">Accepted</span>' : '<span class="down">Not accepted</span>'}</td>`
      + `<td>${k === me.culture ? '' : acc ? btn('Release', { action: 'release', culture: k }, null) : btn(`Accept (${FAITH.accept.authority} Authority)`, { action: 'accept', culture: k }, whyNotAccept(state, me, k))}</td></tr>`;
  }
  h += '</table>';
  // the unsettled towns
  const towns = state.provinces.filter(p => p.owner === me.id && p.settlement && p.faith).map(p => [p, faithMood(state, me, p), cultureMood(state, me, p)]).filter(([, a, b]) => a + b < -1).sort((x, y) => (x[1] + x[2]) - (y[1] + y[2])).slice(0, 6);
  if (towns.length) h += `<h3>Unsettled towns</h3><ul class="small">${towns.map(([p, a, b]) => `<li class="rowlink" ${act('goto', { prov: p.id })}>${esc(p.name)}: faith ${a}, culture ${b} happiness</li>`).join('')}</ul>`;
  // the faiths of the world
  const world = Object.values(state.faiths).filter(G => (state.followers?.[G.id] || 0) >= 1).sort((a, b) => (state.followers[b.id] || 0) - (state.followers[a.id] || 0));
  h += `<h3>The faiths of the world</h3><table class="ledger"><tr><th>Faith</th><th>Followers</th><th>Established in</th><th>Holy site</th></tr>`;
  for (const G of world.slice(0, 12)) {
    const courts = state.civs.filter(c => c.faith === G.id && !c.fallen).map(c => c.id === me.id ? 'you' : c.short);
    h += `<tr><td><i class="swatch" style="background:${rgb(G.color)}"></i> ${esc(G.name)}</td><td>${Math.round(state.followers[G.id]).toLocaleString('en')}</td><td>${esc(courts.join(', ') || '—')}</td><td>${esc(state.provinces[G.holy]?.name || '—')}</td></tr>`;
  }
  h += '</table>';
  return h;
}

// the province panel: one line on the town's faith and culture
export function faithLine(state, p) {
  if (!p.faith || !state.faiths) return '';
  const top = (mix, of) => Object.entries(mix).slice().sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${esc(of(state, k)?.name || k)} ${pct(v)}`).join(', ');
  return `<p class="small"><b>Faith:</b> ${top(p.faith, faithOf)}<br><b>Culture:</b> ${top(p.culture || {}, cultureOf)}</p>`;
}
