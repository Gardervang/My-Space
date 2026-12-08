// ASP-4: the free peoples in the interface. The Free peoples tab (Diplomacy window): every people the
// realm knows, who their patron is, where your favour stands against your rivals', what they ask for and
// what they give; the right-click entries on their land; and the line in the outliner when one asks for help.
import { MINOR_KINDS, MINOR } from '../sim/data.js';
import { minorsKnown, minorAt, infOf, whyNotCourt, whyNotQuest, whyNotHire, whyNotIntegrate, whyNotSubdue, questText, questCost } from '../sim/minors.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const RES = { iron: 'metal', civgoods: 'goods' };
const gives = (g) => Object.entries(g || {}).map(([k, v]) => `${v} ${RES[k] || k}`).join(', ');
const bonusLine = (b) => Object.entries(b || {}).map(([k, v]) => {
  const L = { tax: '% tax', recruitExp: ' recruit experience', growth: '% growth', b_farm: '% farm output', b_mine: '% mine output', march: '% march time', research: ' research a month', portGold: ' gold per port' };
  return `${v > 0 ? '+' : ''}${v}${L[k] || ' ' + k}`;
}).join(', ');

function favourBar(state, m, me) {
  const rows = Object.entries(m.inf).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!rows.some(([id]) => Number(id) === me.id)) rows.push([String(me.id), m.inf[me.id] || 0]);
  return `<div class="minor__fav">${rows.map(([id, v]) => { const c = state.civs[id]; return `<span class="${Number(id) === me.id ? 'me' : ''}"><i style="background:${c.color};width:${Math.round(v)}%"></i><b>${esc(Number(id) === me.id ? 'You' : c.short)}</b> ${Math.round(v)}</span>`; }).join('')}</div>`;
}

export function minorsPanel(state) {
  const me = state.civs[state.playerCiv];
  const known = minorsKnown(state, me).sort((a, b) => infOf(b, me.id) - infOf(a, me.id));
  const card = (m) => {
    const D = MINOR_KINDS[m.kind], p = state.provinces[m.prov];
    const pat = m.patron != null ? state.civs[m.patron] : null;
    const btn = (label, a, why, solid = true) => `<button class="btn ${!why && solid ? 'solid' : ''}" ${act(a, { minor: m.id })} ${why ? `disabled title="${esc(why)}"` : ''}>${esc(label)}</button>`;
    const q = m.quest ? `<p class="small"><b>They ask:</b> ${esc(questText(m.quest))} (${questCost(m).toLocaleString('en')} ${esc(RES[m.quest.good] || m.quest.good)}), for ${Math.max(0, Math.round((m.quest.until - state.day) / 30))} more months. Answer first: +${MINOR.quest.influence} favour.</p>` : '';
    const acts = [btn(`Envoys and gifts (${MINOR.court.gold} gold)`, 'courtMinor', whyNotCourt(state, me, m))];
    if (m.quest) acts.push(btn('Answer their request', 'minorQuest', whyNotQuest(state, me, m)));
    if (D.hire) acts.push(btn(`Hire ${D.hire.men} soldiers (${D.hire.gold} gold)`, 'hireMinor', whyNotHire(state, me, m)));
    acts.push(btn('Ask them to join the realm', 'integrateMinor', whyNotIntegrate(state, me, m)));
    acts.push(btn('Subdue them', 'subdueMinor', whyNotSubdue(state, me, m), false));
    return `<div class="minor ${m.patron === me.id ? 'minor--mine' : ''}">
      <div class="minor__h"><i>${D.icon}</i><b>${esc(m.name)}</b><span class="minor__kind">${esc(D.label)} · ${esc(p.name)}</span></div>
      <p class="small">${esc(D.desc)} About ${m.pop.toLocaleString('en')} people, ${m.guard.toLocaleString('en')} fighters.</p>
      <p class="small">Patron: ${pat ? `<b style="color:${pat.color}">${esc(pat.id === me.id ? 'your realm' : pat.short)}</b>` : '<span class="muted">none</span>'} · their patron gains ${esc(bonusLine(D.bonus))}${gives(D.gives) ? ` and ${esc(gives(D.gives))} a month` : ''}.${D.raids ? ' <span class="bad">They raid the towns of courts that have not won them over.</span>' : ''}</p>
      ${favourBar(state, m, me)}${q}
      <div class="minor__acts">${acts.join('')}<button class="linkbtn" ${act('goto', { prov: p.id })}>Show →</button></div></div>`;
  };
  return `<h2>Free peoples</h2>
    <p class="lore">Between the realms live peoples who answer to no crown: free cities, mountain holds, druid circles, nomad hordes, wizards' towers, pirate havens, companies of mercenaries. Courts compete for their favour. The court they favour most (${MINOR.patron}+, and ${MINOR.lead} ahead of the next) is their patron and shares in what they have. Favour fades a little every month unless it is kept up.</p>
    ${known.length ? known.map(card).join('') : '<p class="muted">Your surveyors have found no free people yet. They live in the unclaimed land between the realms.</p>'}
    <p class="small muted">A patron with ${MINOR.integrate.influence} favour whose land borders theirs may ask them to join the realm (${MINOR.integrate.authority} Authority). Their land and people join peacefully. Or an army beside them that outnumbers their fighters may subdue them; every court that was their friend will remember it.</p>`;
}

// right-click on their land
export function minorActs(state, civ, pid) {
  const m = minorAt(state, pid);
  if (!m || (civ.knowledge[m.prov] || 0) < 1) return [];
  const D = MINOR_KINDS[m.kind], out = [];
  const e = (key, label, icon, why, cmd) => out.push({ key, label, icon, ok: !why, why, cmds: why ? [] : [cmd], alt: true });
  e('minor:court', `Envoys and gifts to ${m.name} (${MINOR.court.gold} gold)`, '✉', whyNotCourt(state, civ, m), { type: 'courtMinor', minor: m.id });
  if (m.quest) e('minor:quest', `Answer their request: ${questText(m.quest)}`, '❖', whyNotQuest(state, civ, m), { type: 'minorQuest', minor: m.id });
  if (D.hire) e('minor:hire', `Hire ${D.hire.men} of their soldiers (${D.hire.gold} gold)`, '⚔', whyNotHire(state, civ, m), { type: 'hireMinor', minor: m.id });
  if (m.patron === civ.id) e('minor:join', `Ask ${m.name} to join the realm`, '⚐', whyNotIntegrate(state, civ, m), { type: 'integrateMinor', minor: m.id });
  e('minor:subdue', `Subdue ${m.name} by force`, '⚔', whyNotSubdue(state, civ, m), { type: 'subdueMinor', minor: m.id });
  out.unshift({ key: 'minor:open', label: `${D.icon} ${m.name}: favour, patron, requests`, icon: '⌕', ok: true, open: { screen: 'minors' } });
  return out;
}

// a request from a free people you know, in the outliner
export function minorsAlert(state) {
  const me = state.civs[state.playerCiv];
  const m = minorsKnown(state, me).filter(x => x.quest).sort((a, b) => infOf(b, me.id) - infOf(a, me.id))[0];
  if (!m) return null;
  return { i: MINOR_KINDS[m.kind].icon, t: `${m.name} asks for help`, d: `${questText(m.quest)} · +${MINOR.quest.influence} favour to the first court to answer`, a: 'screen', arg: { id: 'minors' }, tone: 'good' };
}

// the map's line for their land
export function minorTip(state, me, pid) {
  const m = minorAt(state, pid);
  if (!m || (me.knowledge[pid] || 0) < 1) return '';
  const pat = m.patron != null ? state.civs[m.patron].short : 'no patron';
  return ` · ${m.name} (${MINOR_KINDS[m.kind].label.toLowerCase()}, ${pat}; your favour ${infOf(m, me.id)})${m.quest ? ' · asks for help' : ''}`;
}
