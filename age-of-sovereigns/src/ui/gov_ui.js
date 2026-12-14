// Government block of the Realm screen: the authority (form of rule), its ruler and succession,
// and the civics (institutions). Pure rendering; buttons route to validated commands.
import { isAny } from '../sim/professions.js';
import { AUTHORITIES, CIVICS, GOV, TECHS, RULER_CLASS, INSTITUTIONS, INST, PILLARS, MASTERY, POSTS } from '../sim/data.js';
import { institutionsOf, instWeight, whyNotInstitution, postHolder, postPower } from '../sim/institutions.js';
import { authorityOf, civicsOf, civicSlots, whyNotCivic, whyNotReform, rulerAge, lifespan, govCostText, rulerClassOf } from '../sim/government.js';
import { formatDate } from '../sim/sim.js';
import { REIGN, AIMS, aimOf, aimView, rulerTitle } from '../sim/reigns.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;

export const govDraft = { replace: null, reform: false };

const KEY = {
  tax: (v) => `${v > 0 ? '+' : ''}${v}% taxes`, growth: (v) => `${v > 0 ? '+' : ''}${v}% growth`, happiness: (v) => `${v > 0 ? '+' : ''}${v} happiness`,
  research: (v) => `${v > 0 ? '+' : ''}${v} research per field`, authority: (v) => `${v > 0 ? '+' : ''}${v} Authority a month`, unity: (v) => `${v > 0 ? '+' : ''}${v} Unity a month`,
  upkeep: (v) => `${v > 0 ? '+' : ''}${v}% army upkeep`, recruitExp: (v) => `${v > 0 ? '+' : ''}${v} recruit experience`, combat: (v) => `${v > 0 ? '+' : ''}${v}% combat`,
  defence: (v) => `${v > 0 ? '+' : ''}${v}% garrison defence`, march: (v) => `${v > 0 ? '+' : ''}${v}% march speed`, survey: (v) => `${v}% survey time`,
  control: (v) => `+${v} frontier control`, opinion: (v) => `${v > 0 ? '+' : ''}${v} opinion abroad`, diploCap: (v) => `+${v} diplomatic capacity`,
  siege: (v) => `+${v}% siege progress`, legit: (v) => `${v > 0 ? '+' : ''}${v} legitimacy`, recruitCost: (v) => `${v}% recruit cost`, recruitDays: (v) => `${v}% training time`,
  charter: (v) => `${v}% charter cost`, buildUpkeep: (v) => `${v}% building upkeep`, portGold: (v) => `+${v} gold a month per port`, opsDc: (v) => `${v} DC for your operations`, luck: (v) => `${v > 0 ? '+' : ''}${v} Fortune`,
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
    <dl class="kv"><dt>Ruler</dt><dd>${esc(m.ruler || 'unnamed')}${m.epithet ? ` <b>${esc(m.epithet)}</b>` : ''}${age != null ? `, aged ${age}` : ''}${m.reign ? ` · since ${formatDate(m.reign.since)}` : ''}</dd>
    <dt>Class</dt><dd>${(() => { const R = RULER_CLASS[rulerClassOf(m)]; return `${esc(R.label)} <span class="muted">· ${esc(effectText(R.bonus))}</span>`; })()}</dd>
    ${m.reign?.termEnd != null ? `<dt>Term ends</dt><dd>${formatDate(m.reign.termEnd)}</dd>` : ''}
</dl>
    <p class="small muted">${esc(RULER_CLASS[rulerClassOf(m)].desc)} An heir may be of any class your realm has opened.</p>
    <p class="small"><b>Succession:</b> ${esc(SUCC[A.succession])}</p>
    ${lifespan(m) !== 1 ? `<p class="small muted">Your people ${lifespan(m) > 1 ? 'live long' : 'live hard and short'}: rulers age ${lifespan(m) > 1 ? 'more slowly' : 'faster'}.</p>` : ''}
    ${reignBlock(state, m)}
    ${(m.rulers || []).length ? `<details class="small"><summary>Past reigns (${m.rulers.length})</summary><ul class="chron">${m.rulers.slice().reverse().map(r => { const d = (m.deeds || []).filter(x => x.ruler === r.name && x.day <= r.to + 1 && x.day >= r.from); return `<li><span class="d">${formatDate(r.from)}–${formatDate(r.to)}</span><b>${esc(rulerTitle(r))}</b>${r.cls && RULER_CLASS[r.cls] ? ` (${esc(RULER_CLASS[r.cls].label.toLowerCase())})` : ''}: ${r.why === 'term' ? 'term ended' : 'died'}${d.map(x => `<br><span class="${x.done ? 'up' : 'muted'}">${x.done ? '✓' : '✗'} ${esc(x.label)}: ${esc(x.text)}${x.done ? '' : x.died ? ' (unfinished at the end of the reign)' : ' (failed)'}</span>`).join('')}</li>`; }).join('')}</ul></details>` : ''}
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

// ------------------------------------------------------------------ INS-01 institutions
const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
const RESP = {
  appease: 'Meet its demand: loyalty +15.',
  restrict: `Restrict it for ten years: its influence aims ${INST.restrictBy} lower, loyalty −20. ${govCostText(INST.cost.restrict)}.`,
  reform: `Reform its charter: influence −15, a privilege revoked, loyalty +5. ${govCostText(INST.cost.reform)}.`,
  confront: `Confront it: seize its treasury, influence −30, loyalty −30 (−10 legitimacy if it holds 60+ influence). ${govCostText(INST.cost.confront)}.`,
};
export function institutionsBlock(state, m) {
  const ids = institutionsOf(m);
  let h = `<h3>Institutions</h3><p class="small muted">Guilds, orders, academies and leagues grow with what you invest in their path: staffed sites, members in your hall, knowledge and privileges. At ${INST.block} influence they block laws and civic changes against their interests; at ${INST.autonomy} with loyalty below ${INST.autonomyLoyalty} they seek autonomy. A loyal institution's sites work better (+1% per 10 influence).</p>`;
  if (!ids.length) {
    const near = Object.keys(INSTITUTIONS).map(id => [id, instWeight(state, m, id).total]).sort((a, b) => b[1] - a[1])[0];
    return h + `<p class="small muted">None has formed yet. The nearest is the ${esc(INSTITUTIONS[near[0]].label.toLowerCase())} (${near[1]}/${INST.found}).</p>`;
  }
  for (const id of ids) {
    const I = INSTITUTIONS[id], i = m.institutions[id], w = instWeight(state, m, id);
    const state_ = i.autonomy ? '<span class="chip bad">Autonomous</span>' : i.influence >= INST.block ? '<span class="chip">Blocks laws</span>' : '';
    h += `<div class="card inst" data-inst="${id}"><div class="row"><b>${esc(I.label)}</b>${state_}<span class="small muted">treasury ${Math.round(i.treasury)} gold</span></div>
      <p class="small">${esc(I.desc)}</p>
      <div class="field"><div class="field__h"><span>Influence</span><span class="num">${Math.round(i.influence)} → ${w.total}</span></div>${bar(i.influence)}</div>
      <div class="field"><div class="field__h"><span>Loyalty</span><span class="num">${Math.round(i.loyalty)}</span></div>${bar(i.loyalty, i.loyalty < INST.autonomyLoyalty ? 'bad' : '')}</div>
      <p class="small muted">Weight: sites ${w.parts.sites} · members ${w.parts.members} · knowledge ${w.parts.techs} · privileges ${w.parts.privileges}${i.restricted > state.day ? ` · restricted until ${formatDate(i.restricted)}` : ''}</p>`;
    if (i.demand) h += `<p class="note">Demand: <b>${esc(i.demand.text)}</b> · until ${formatDate(i.demand.due)}</p>`;
    h += '<div class="row">';
    for (const a of ['appease', 'restrict', 'reform', 'confront']) {
      if (a === 'appease' && !i.demand) continue;
      const why = whyNotInstitution(state, m, id, a);
      h += `<button class="btn tiny" ${why ? 'disabled' : ''} ${act('institution', { inst: id, act: a })} title="${esc(why || RESP[a])}">${a[0].toUpperCase() + a.slice(1)}</button>`;
    }
    h += '</div></div>';
  }
  return h;
}

// ------------------------------------------------------------------ MAT-01 conventional mastery
export function masteryBlock(state, m) {
  const ps = m.pillars || [];
  let h = `<h3>Conventional mastery <span class="small muted">${ps.length}/${Object.keys(PILLARS).length}</span></h3>
    <p class="small muted">Pillars built from your vocations, traditions and institutions. Each stands while its conditions hold. ${MASTERY.title} pillars make a conventional realm a Martial Mastery or a Classical Civilization.${m.mastery ? '' : ' No pillar resists magic.'}</p>`;
  if (m.mastery) h += `<p class="note"><b>${esc(m.mastery)}</b>: so ${esc(m.short)} is known among the realms.</p>`;
  h += '<ul class="pillars">' + Object.entries(PILLARS).map(([k, P]) => `<li class="small ${ps.includes(k) ? '' : 'muted'}">${ps.includes(k) ? '✔' : '○'} <b>${esc(P.label)}</b> · ${esc(effectText(P.bonus))}<br><span class="muted">${esc(P.need)}</span></li>`).join('') + '</ul>';
  return h;
}

// ------------------------------------------------------------------ court offices (PRG-01)
export function postsBlock(state, m) {
  let h = '<h3>Court offices</h3><p class="small muted">A character at home may serve the realm in a civilian role. The office works by the holder\'s proficiency in their class.</p>';
  for (const [k, P] of Object.entries(POSTS)) {
    const c = postHolder(state, m, k);
    const cands = state.characters.filter(x => x.civ === m.id && x.health !== 'dead' && isAny(x, P.classes));
    h += `<div class="card"><div class="row"><b>${esc(P.label)}</b><span class="small muted">${c ? `${esc(c.name)} · power ${postPower(state, m, k)}${c.status !== 'home' ? ' (away)' : ''}` : 'vacant'}</span></div><p class="small">${esc(P.desc)}</p>`;
    if (cands.length) h += `<select data-act="appoint" data-arg='${esc(JSON.stringify({ post: k }))}'><option value="">— vacant —</option>${cands.map(x => `<option value="${x.id}" ${c && c.id === x.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.profession)}, proficiency ${x.prof[x.profession] || 0}${x.status !== 'home' ? ', away' : ''})</option>`).join('')}</select>`;
    else h += `<p class="small muted">No ${P.classes.join(' or ')} in your service. Hire one in the hall when the calling is open.</p>`;
    h += '</div>';
  }
  return h;
}

// ASP-10: the aim of the reign: the choice, or the aim pursued and how near it is
export function reignBlock(state, m) {
  const g = aimOf(m);
  if (g) {
    const v = aimView(state, m);
    const left = Math.max(0, Math.ceil((v.until - state.day) / 365));
    return `<div class="aim"><p class="small"><b>Aim of the reign: ${esc(v.label)}.</b> ${esc(v.text)}. <span class="muted">${left} year${left === 1 ? '' : 's'} left; fulfilled: +${REIGN.reward.legit} legitimacy, +${REIGN.reward.authority} Authority and the name ${esc(m.ruler)} ${esc(v.epithet)}.</span></p>`
      + `<div class="bar"><i style="width:${Math.round(v.share * 100)}%"></i></div><p class="small muted">${typeof v.have === 'number' ? `${v.have.toLocaleString('en')} of ${v.need.toLocaleString('en')}` : ''}</p></div>`;
  }
  if (m.aimOffers?.length) {
    const left = Math.max(0, Math.ceil((REIGN.chooseDays - (state.day - m.aimOffered)) / 30));
    return `<div class="aim"><p class="small"><b>${esc(m.ruler)} must choose the aim of the reign.</b> <span class="muted">Within ${left} month${left === 1 ? '' : 's'}, or the first is taken. Failing costs ${REIGN.failLegit} legitimacy; every aim ends with the reign.</span></p>`
      + m.aimOffers.map((x, i) => { const v = aimView(state, m, x); return `<button class="opt" ${act('reignAim', { i })}><b>${esc(v.label)}</b><span>${esc(v.text)} · ${AIMS[x.kind].years} years · ${esc(v.epithet)}</span></button>`; }).join('') + '</div>';
  }
  return '';
}
export function reignAlert(state) {
  const m = state.civs[state.playerCiv];
  if (!m.aimOffers?.length || m.reignAim) return null;
  return { i: '♛', t: `${m.ruler} must choose an aim for the reign`, d: m.aimOffers.map(x => AIMS[x.kind].label).join(' · '), a: 'screen', arg: { id: 'realm' }, tone: 'good' };
}
