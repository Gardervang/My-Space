// ASP-7: unions, royal claims and congresses in the Diplomacy window.
import { FORMS, FORM_ORDER, POLICIES, UNION, unionsOf, whyNotUnion, formClauses, loyaltyView } from '../sim/unions.js';
import { DYN, claimsOf, claimOn, whyNotUnite, canBear } from '../sim/dynasty.js';
import { SUMMIT, openSummits, whyNotVote, tally } from '../sim/summits.js';
import { accordName, clauseText, accordUtility } from '../sim/accords.js';
import { accordHooks, diploUsed, diploCapacity } from '../sim/diplo.js';
import { atWar } from '../sim/war.js';
import { formatDate } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const factorsTip = (f) => esc(`<table>${f.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${v > 0 ? '+' : ''}${v}</td></tr>`).join('')}</table>`);
const bar = (frac) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
function verdict(ev, yes, no) {
  const top = ev.factors.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(' · ');
  return `<p class="small ${ev.accept ? 'up' : 'down'}" data-tip="${factorsTip(ev.factors)}">${ev.accept ? yes : no} (${ev.u > 0 ? '+' : ''}${ev.u}): <span class="muted">${esc(top)}</span></p>`;
}

export const uui = { form: 'alliance', with: [], head: null };

// offers of a union waiting for the player's answer
export function unionOffers(state, m) {
  return state.offers.filter(x => x.to === m.id && x.kind === 'union').map(o => {
    const from = state.civs[o.from], parties = [from.id, ...o.o.with];
    const F = FORMS[o.o.form];
    const role = F.head ? (o.o.head === m.id ? 'with you at its head' : `under ${esc(state.civs[o.o.head].short)}`) : 'as equals';
    return `<div class="card offer"><b>${esc(from.short)} proposes a ${esc(F.label.toLowerCase())}, ${role}</b><p class="small">${esc(F.desc)}</p><ul class="plain">${formClauses(state, o.o.form, parties, o.o.head).map(c => `<li class="small">• ${esc(clauseText(state, c, parties))}</li>`).join('')}</ul><p class="small muted">Answer by ${formatDate(o.expires)}.</p>
      <div class="row"><button class="btn solid" ${act('answer', { id: o.id, accept: true })}>Accept</button><button class="btn" ${act('answer', { id: o.id, accept: false })}>Decline</button></div></div>`;
  }).join('');
}

// the unions the realm belongs to
export function unionsBlock(state, m) {
  const list = unionsOf(state, m.id);
  let h = `<h3>Unions</h3><p class="small muted">Standing unions bind courts until they are ended: defensive alliances, trade leagues, protectorates, tributaries, vassal kingdoms, federations, communions, concords, confederations and personal unions. Each is an accord of clauses, run on the same rules; subordinate members keep a loyalty toward the head.</p>`;
  if (!list.length) h += '<p class="small muted">The realm belongs to no union.</p>';
  for (const x of list) {
    const F = FORMS[x.form];
    const head = x.head != null ? state.civs[x.head] : null;
    h += `<div class="card"><div class="row"><b>${esc(accordName(state, x))}</b><span class="chip">${esc(F.label)}</span>${x.united ? '<span class="chip">United for ever</span>' : ''}</div>
      <p class="small">${x.parties.map(id => chip(state.civs[id]) + (id === x.head ? ' <span class="muted">(head)</span>' : '')).join(' ')} <span class="muted">· since ${formatDate(x.start)}</span></p>
      <ul class="plain">${x.clauses.map(c => `<li class="small">• ${esc(clauseText(state, c, x.parties))}</li>`).join('')}</ul>`;
    if (x.loyalty) for (const id of Object.keys(x.loyalty).map(Number)) {
      const lv = loyaltyView(state, x, id, accordHooks);
      h += `<div class="row small" data-tip="${factorsTip(lv.factors)}"><span>${esc(state.civs[id].short)}'s loyalty</span> <b>${Math.round(x.loyalty[id])}</b> ${bar(x.loyalty[id] / 100)} <span class="muted">→ ${Math.round(lv.v)}${x.form === 'vassal' ? ` · below ${UNION.secede}, a strong vassal renounces its fealty` : ''}</span></div>`;
    }
    if (x.form === 'vassal' && x.head === m.id) {
      h += `<div class="row"><span class="small muted">Levy (paid ${Math.round(x.paid || 0)} gold so far):</span>${Object.entries(UNION.levies).map(([k, v]) => `<button class="btn ${x.levy === k ? 'solid' : ''}" ${act('vassalLevy', { id: x.id, levy: k })} data-tip="${esc(`<p class='small'>${v * 100}% of the vassal's taxes; loyalty ${UNION.levyLoyalty[k] >= 0 ? '+' : ''}${UNION.levyLoyalty[k]}.</p>`)}">${k} ${v * 100}%</button>`).join('')}</div>`;
    }
    if (x.form === 'federation' && x.council) {
      const c = x.council;
      h += `<p class="small">Federal policy: <b>${esc(POLICIES[c.policy].label)}</b> <span class="muted">— ${esc(POLICIES[c.policy].text)} President: ${esc(state.civs[c.president].short)}; the council votes again on ${formatDate(c.next)}.</span></p>
        ${c.votes?.length ? `<p class="small muted">Last vote: ${c.votes.map(([id, k]) => `${esc(state.civs[id].short)} ${esc(POLICIES[k].label.toLowerCase())}`).join(' · ')}</p>` : ''}
        <div class="row"><span class="small muted">Our vote:</span>${Object.entries(POLICIES).map(([k, P]) => `<button class="btn ${m.fedVote === k ? 'solid' : ''}" ${act('fedVote', { policy: k })} data-tip="${esc(`<p class='small'>${esc(P.text)}</p>`)}">${esc(P.label)}</button>`).join('')}</div>`;
    }
    if (x.form === 'personal' && x.head === m.id && !x.united) {
      const why = whyNotUnite(state, m, x);
      h += `<div class="row"><button class="btn" ${act('unite', { id: x.id })} ${why ? 'disabled' : ''} data-tip="${esc(`<p class='small'>After ${DYN.uniteYears} years of loyal union (${DYN.uniteLoyalty}+), for ${DYN.uniteAuthority} Authority: the crowns are one for ever, and no succession can part them.</p>`)}">Unite the crowns</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
    }
    const sub = head && head.id !== m.id;
    const leave = x.united && sub ? '' : x.form === 'vassal' && sub
      ? `<button class="btn" ${act('endAccord', { id: x.id, renounce: true })} data-tip="${esc("<p class='small'>Renouncing fealty breaks the union: every court sees the breach.</p>")}">Renounce fealty</button>`
      : `<button class="btn" ${act('endAccord', { id: x.id })}>${head && head.id === m.id ? 'Release them' : 'Leave'}</button>`;
    h += `${leave ? `<div class="row">${leave}</div>` : ''}</div>`;
  }
  return h;
}

// the union designer: choose a form and partners, see each court's verdict before proposing
export function unionDesigner(state, m) {
  const U = uui;
  const met = state.civs.filter(c => c !== m && !c.fallen && !atWar(state, m.id, c.id) && state.provinces.some(p => p.owner === c.id && m.knowledge[p.id] > 0));
  U.with = U.with.filter(id => met.some(c => c.id === id));
  const F = FORMS[U.form];
  let h = `<h3>Found a union</h3><div class="row"><label class="small">Form <select data-act="unionDraft" data-field="form">${FORM_ORDER.filter(k => k !== 'personal').map(k => `<option value="${k}" ${k === U.form ? 'selected' : ''}>${esc(FORMS[k].label)}</option>`).join('')}</select></label></div>
    <p class="small muted">${esc(F.desc)} ${F.min === F.max ? `Two courts.` : `${F.min} to ${F.max} courts.`}</p>`;
  if (!met.length) return h + '<p class="small muted">No court you have met is free to join.</p>';
  h += `<div class="row"><span class="small muted">With:</span>${met.map(c => `<button class="btn ${U.with.includes(c.id) ? 'solid' : ''}" ${act('unionWith', { id: c.id })}>${esc(c.short)}</button>`).join('')}</div>`;
  if (F.head) {
    const parties = [m.id, ...U.with];
    if (!parties.includes(U.head)) U.head = m.id;
    h += `<div class="row"><span class="small muted">At its head:</span>${parties.map(id => `<button class="btn ${U.head === id ? 'solid' : ''}" ${act('unionHead', { id })}>${esc(state.civs[id].short)}</button>`).join('')}</div>`;
  } else U.head = null;
  if (!U.with.length) return h;
  const o = { form: U.form, with: U.with, head: U.head };
  const why = whyNotUnion(state, m, o);
  if (why) return h + `<div class="why">${esc(why)}</div>`;
  const parties = [m.id, ...U.with];
  const clauses = formClauses(state, U.form, parties, U.head);
  h += `<ul class="plain">${clauses.map(c => `<li class="small">• ${esc(clauseText(state, c, parties))}</li>`).join('')}</ul>`;
  for (const id of U.with) {
    const c = state.civs[id];
    if (!c.ai) { h += `<p class="small muted">${esc(c.short)} is ruled by a player: the proposal goes to them.</p>`; continue; }
    h += verdict(accordUtility(state, m, c, clauses, accordHooks), `${c.short} would join`, `${c.short} would refuse`);
  }
  const room = diploUsed(state, m) < diploCapacity(state, m);
  h += `<div class="row"><button class="btn solid" ${act('unionPropose')} ${room ? '' : 'disabled'}>Propose the ${esc(F.label.toLowerCase())}</button>${room ? '' : '<span class="small down">No envoys to spare</span>'}</div>`;
  return h;
}

// royal blood: our claims, theirs on us, the heir's match
export function dynastyBlock(state, m) {
  const ours = Object.keys(claimsOf(m)).map(Number).filter(id => claimOn(state, m, id));
  const theirs = state.civs.filter(c => c !== m && claimOn(state, c, m.id));
  const match = m.pol?.heir?.match?.civ;
  if (!ours.length && !theirs.length && match == null) return '';
  let h = `<h3>Royal blood</h3><p class="small muted">A betrothal abroad is a marriage alliance. When the betrothed heir is crowned, the new monarch's children carry both houses' blood: a claim on the other throne (where the peoples cannot have children together, an adopted ward makes a designated claim, at half weight). If that crown passes in crisis (legitimacy below 40), a strong claimant may take it in a personal union; a claim can also be pressed in war, by demanding fealty in the peace.</p><ul class="plain">`;
  if (match != null) h += `<li class="small">• The heir ${esc(m.pol.heir.name)} is betrothed to the court of ${chip(state.civs[match])}${canBear(m.ancestry, state.civs[match].ancestry) ? '' : ' <span class="muted">(our peoples have no children together: a ward will be adopted)</span>'}.</li>`;
  for (const id of ours) { const c = claimOn(state, m, id); h += `<li class="small">• We hold a ${c.kind === 'blood' ? 'blood' : 'designated'} claim on the throne of ${chip(state.civs[id])} <span class="muted">(weight ${c.strength}, since ${formatDate(c.since)}, fades after ${DYN.claimYears} years)</span></li>`; }
  for (const c of theirs) h += `<li class="small">• ${chip(c)} holds a ${claimOn(state, c, m.id).kind === 'blood' ? 'blood' : 'designated'} claim on our throne: keep legitimacy above 40 when the crown passes.</li>`;
  return h + '</ul>';
}

// congresses: open ones with their resolutions and our vote, and the last few closed
export function summitsBlock(state, m) {
  const open = openSummits(state).filter(x => x.parties.includes(m.id));
  const past = (state.summits || []).filter(x => x.closed && x.parties.includes(m.id)).slice(-3).reverse();
  if (!open.length && !past.length && !state.congress) return '';
  let h = `<h3>Congresses</h3><p class="small muted">A situation that grows tense (${state.congress ? SUMMIT.congressTension : SUMMIT.tension}+) and draws in ${SUMMIT.parties} or more courts is brought before a congress, which sits for three months. A resolution carried by a majority of the votes cast takes effect through the situation itself.${state.congress ? ` A standing World Congress has met at ${esc(state.congress.seat)} since ${formatDate(state.congress.founded)}.` : ` After ${SUMMIT.worldAfter} congresses the courts found a standing World Congress.`}</p>`;
  for (const x of open) {
    const s = (state.situations || []).find(q => q.id === x.sit);
    h += `<div class="card"><div class="row"><b>${esc(x.title)}</b><span class="small muted">closes ${formatDate(x.closes)} · ${x.parties.length} courts</span></div><p class="small muted">${esc(s?.title || '')} · tension ${x.tension} when it opened · convened by ${esc(state.civs[x.host].short)}</p>`;
    for (const r of x.resolutions) {
      const t = tally(r), mine = r.votes[m.id];
      const why = whyNotVote(state, m, x, r.k);
      h += `<p class="small"><b>${esc(r.text)}</b> <span class="muted">— yes ${t.yes} · no ${t.no}${t.abstain ? ` · abstain ${t.abstain}` : ''}</span></p>
        <div class="row">${['yes', 'no', 'abstain'].map(v => `<button class="btn ${mine === v ? 'solid' : ''}" ${act('vote', { id: x.id, res: r.k, vote: v })} ${why ? 'disabled' : ''}>${v}</button>`).join('')}<span class="small muted">${Object.entries(r.votes).filter(([id]) => +id !== m.id).map(([id, v]) => `${esc(state.civs[id].short)} ${v}`).join(' · ')}</span></div>`;
    }
    h += '</div>';
  }
  for (const x of past) h += `<p class="small"><b>${esc(x.title)}</b> <span class="muted">(${formatDate(x.closed)}):</span> ${x.resolutions.map(r => `${esc(r.text)} — <span class="${r.result === 'carried' ? 'up' : 'down'}">${r.result}</span> ${r.tally ? `${r.tally.yes}–${r.tally.no}` : ''}`).join('; ')}</p>`;
  return h;
}
