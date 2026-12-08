// ASP-3: great works in the interface. The Great Works tab (Economy window): your work in progress,
// every wonder and doom weapon of the world with where it stands or who races for it, and the
// world's answer to doom weapons; the right-click entries (begin a work in a town, unleash a doom
// weapon on an enemy province); the outliner line; and the completion event.
import { GREAT_WORKS, TECHS } from '../sim/data.js';
import { WORK_ORDER, LEGEND, projectOf, holderOf, knowsProject, techsFor, siteText, whyNotBegin, whyNotSite, whyNotUnleash, weaponsOf, progressOf } from '../sim/legend.js';
import { settledProvinces } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const RES = { iron: 'metal', civgoods: 'goods', mana: 'mana', essence: 'essence' };
const costLine = (c) => Object.entries(c || {}).map(([k, v]) => `${v} ${RES[k] || k}`).join(', ');
const bonusLine = (b) => Object.entries(b || {}).map(([k, v]) => {
  const L = { research: 'research a month', opinion: 'opinion abroad', portGold: 'gold per port', survey: '% survey time', growth: '% growth', happiness: 'happiness', defence: '% defence', upkeep: '% army upkeep', legit: 'legitimacy', unity: 'unity a month', tax: '% tax', b_farm: '% farm output', b_grove: '% grove output', b_market: '% market output' };
  return `${v > 0 ? '+' : ''}${v}${(L[k] || k).startsWith('%') ? '' : ' '}${L[k] || k}`;
}).join(', ');

function bar(share) { return `<span class="work__bar"><i style="width:${Math.round(share * 100)}%"></i></span>`; }

export function worksPanel(state) {
  const m = state.civs[state.playerCiv];
  const mine = projectOf(state, m.id);
  let cur = '';
  if (mine) {
    const d = GREAT_WORKS[mine.id], g = progressOf(mine), p = state.provinces[mine.prov];
    const answer = d.kind === 'doom' ? ({ asked: 'The courts have demanded an answer.', inspect: mine.inspect > state.day ? `Inspectors are on the site: ${mine.inspect - state.day} days more.` : 'The inspectors have come and gone.', refuse: 'You refused the courts: sanctions, and the risk of war on the site.' }[mine.answer] || (mine.known.length ? 'Known abroad.' : 'Still hidden from the other courts.')) : '';
    cur = `<div class="work work--now">
      <div class="work__h"><i>${d.icon}</i><b>${esc(d.label)}</b><span class="muted">in ${esc(p.name)}</span><span class="work__kind">${d.kind === 'doom' ? 'Doom weapon' : 'Wonder'}</span></div>
      <p class="small">Stage ${mine.stage + 1} of ${d.stages.length}: <b>${esc(g.stage.label)}</b>, month ${mine.months} of ${g.stage.months}. ${g.left} months to completion if the work never stops.</p>
      ${bar(g.share)}
      <p class="small">Each month: ${esc(costLine(g.stage.monthly))}.${mine.stage + 1 < d.stages.length ? ` The next stage begins with ${esc(costLine(d.stages[mine.stage + 1].start))}.` : ''}</p>
      ${mine.stalled ? `<p class="small bad">The work stands still: ${esc(mine.stalled)}.</p>` : ''}
      ${answer ? `<p class="small">${esc(answer)}</p>` : ''}
      <div class="work__f"><button class="linkbtn" ${act('goto', { prov: p.id })}>Show ${esc(p.name)} →</button><button class="btn" ${act('abandonWork')} title="Half the stone and timber laid down is carted back; the rest is lost">Give it up</button></div></div>`;
  }
  const towns = settledProvinces(state, m);
  const row = (id) => {
    const d = GREAT_WORKS[id], h = holderOf(state, id);
    const techOk = techsFor(id).every(t => m.known[t]);
    const racers = (state.works || []).filter(x => x.id === id && x.civ !== m.id && knowsProject(state, m, x));
    let status;
    if (h) {
      const who = state.civs[h.civ];
      status = `<span class="${h.civ === m.id ? 'up' : ''}">Stands in ${esc(state.provinces[h.prov].name)}, held by ${h.civ === m.id ? 'your realm' : esc(who.short)}</span>`;
      if (d.kind === 'doom' && h.civ === m.id) {
        const why = whyNotUnleash(state, m, id, -1);
        const ready = !why || why === 'Choose a province';
        status += ` · ${ready ? 'ready' : esc(why)}${ready ? ` <button class="btn solid" ${act('unleashWork', { work: id })}>Unleash…</button>` : ''}`;
      }
    } else {
      const parts = [];
      if (!techOk) parts.push(`Needs ${techsFor(id).filter(t => !m.known[t]).map(t => esc(TECHS[t]?.label || t)).join(' and ')}`);
      if (racers.length) parts.push(`Being raised by ${racers.map(x => `${esc(state.civs[x.civ].short)} (stage ${x.stage + 1})`).join(', ')}`);
      if (mine && mine.id === id) parts.push('<span class="up">Your builders are at work</span>');
      status = parts.join(' · ') || 'Not yet begun anywhere you know of';
    }
    let begin = '';
    if (!h && techOk && !mine) {
      const sites = towns.filter(p => !whyNotSite(state, m, id, p));
      begin = sites.length ? `<div class="work__sites"><span class="small muted">Begin in:</span>${sites.slice(0, 5).map(p => { const why = whyNotBegin(state, m, id, p.id); return `<button class="btn ${why ? '' : 'solid'}" ${act('beginWork', { work: id, prov: p.id })} ${why ? `disabled title="${esc(why)}"` : ''}>${esc(p.name)}</button>`; }).join('')}</div>`
        : `<p class="small muted">No town of yours is fit: needs ${esc(siteText(id))}.</p>`;
    }
    return `<div class="work ${h ? 'work--done' : techOk ? '' : 'work--locked'} ${d.kind === 'doom' ? 'work--doom' : ''}">
      <div class="work__h"><i>${d.icon}</i><b>${esc(d.label)}</b><span class="work__kind">${d.kind === 'doom' ? 'Doom weapon' : 'Wonder'}</span></div>
      <p class="small">${esc(d.text)}</p>
      <p class="small">${d.kind === 'doom' ? `<b>Strike:</b> ${esc(d.strike)} Costs ${esc(costLine(Object.fromEntries(Object.entries(d.use).filter(([k]) => k !== 'cd'))))}; three years to recharge.` : `<b>Holding it:</b> ${esc(bonusLine(d.bonus))}.`}</p>
      <p class="small muted">Site: ${esc(siteText(id))}. ${d.stages.map(s => `${esc(s.label)} (${s.months} months)`).join(' → ')}. To begin: ${esc(costLine(d.stages[0].start))}.</p>
      <p class="small">${status}</p>${begin}</div>`;
  };
  const wonders = WORK_ORDER.filter(id => GREAT_WORKS[id].kind === 'wonder'), dooms = WORK_ORDER.filter(id => GREAT_WORKS[id].kind === 'doom');
  const order = (ids) => [...ids].sort((a, b) => (techsFor(b).every(t => m.known[t]) ? 1 : 0) - (techsFor(a).every(t => m.known[t]) ? 1 : 0));
  const sanc = m.sanctions && m.sanctions.until > state.day ? `<p class="bad small">Under sanctions from ${m.sanctions.by.map(id => esc(state.civs[id].short)).join(', ')} for ${Math.round((m.sanctions.until - state.day) / 30)} more months: no trade with them.</p>` : '';
  return `<h2>Great works</h2>
    <p class="lore">Works that take years and that the whole world watches. A wonder stands once in the world: the first realm to finish it holds it, and whoever takes its town takes it. A doom weapon can be hidden only while it is young. Once the courts know of it, they will demand that it stop.</p>
    ${sanc}${cur || '<p class="muted small">Your builders have no great work in hand. One at a time.</p>'}
    <h3>Wonders of the world</h3>${order(wonders).map(row).join('')}
    <h3>Doom weapons</h3>${order(dooms).map(row).join('')}
    <p class="small muted">How the world answers a doom weapon: stand down (half the stone and timber back, and a better name for ${LEGEND.opinion.stoodYears} years), admit inspectors (a year with no progress; the anger halves), or refuse (sanctions, and courts that hate it may march on the site wherever it stands). A Greater Ward halves a strike.</p>`;
}

// right-click entries: begin a work in this town, or unleash a doom weapon on this province
export function worksActs(state, civ, pid) {
  const out = [], p = state.provinces[pid];
  if (!p) return out;
  if (p.owner === civ.id && p.settlement && !projectOf(state, civ.id)) {
    for (const id of WORK_ORDER) {
      if (holderOf(state, id) || !techsFor(id).every(t => civ.known[t]) || whyNotSite(state, civ, id, p)) continue;
      const why = whyNotBegin(state, civ, id, pid), d = GREAT_WORKS[id];
      out.push({ key: 'work:' + id, label: `Begin ${d.label} here (${costLine(d.stages[0].start)})`, icon: d.icon, ok: !why, why, cmds: why ? [] : [{ type: 'beginWork', work: id, prov: pid }], alt: true });
    }
  }
  if (p.owner != null && p.owner !== civ.id) for (const id of weaponsOf(state, civ)) {
    const why = whyNotUnleash(state, civ, id, pid), d = GREAT_WORKS[id];
    out.push({ key: 'doom:' + id, label: `Unleash ${d.label} on ${p.name}`, icon: d.icon, ok: !why, why, cmds: why ? [] : [{ type: 'unleash', work: id, prov: pid }], alt: true, danger: true });
  }
  return out;
}

// the work in hand, in the outliner's situations
export function worksAlert(state) {
  const m = state.civs[state.playerCiv], pr = projectOf(state, m.id);
  if (!pr) return null;
  const d = GREAT_WORKS[pr.id], g = progressOf(pr);
  return { i: d.icon, t: `${d.label}: ${g.stage.label} (stage ${pr.stage + 1}/${d.stages.length})`, d: pr.stalled ? `Standing still: ${pr.stalled}` : `${g.left} months to completion`, a: 'screen', arg: { id: 'works' }, tone: pr.stalled ? 'warn' : 'aim' };
}

// inbox kind 'greatwork': a work of the player's is finished
export function greatWorkEvent(state, ev, base, when, ok, go) {
  const d = GREAT_WORKS[ev.work]; if (!d) return null;
  const p = state.provinces[ev.prov];
  return { ...base, art: { ...base.art, kind: 'age' }, eyebrow: `${when} · ${p.name}`, title: `${d.label} is complete`,
    html: d.kind === 'wonder' ? `<p>${esc(d.text)}</p><p>It is a wonder of the world, and it is yours: ${esc(bonusLine(d.bonus))}, while you hold ${esc(p.name)}.</p>`
      : `<p>${esc(d.text)}</p><p>${esc(d.strike)}</p><p class="muted">Every court knows. They will remember if you use it, and they may come for it.</p>`,
    buttons: [go('Great works', { screen: 'works' }), ok('Onward')] };
}
