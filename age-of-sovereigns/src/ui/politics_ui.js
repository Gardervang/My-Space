// GOV-01 · the government's own window: the Royal Court, the Senate or the Great Moot. Pure
// rendering; every button routes to a validated command ('politics', or the measure itself again
// with force when the player carries a rejected measure by decree, bought votes or demand).
import { AUTHORITIES, RULER_CLASS, DOCTRINES } from '../sim/data.js';
import { POL, EDUCATION, SENATE, COMPANY, ORDERS, polKind, ensurePolitics, tally, overrideCost, overrideName, measureLabel, whyNotPolitics, heirAge, holdingShare, totalDebt, costText } from '../sim/politics.js';
import { authorityOf } from '../sim/government.js';
import { formatDate } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div>`;
const cost = costText;

// the measure the body last rejected for the player (UI state, not saved)
export const polDraft = { pending: null };
export const politicsTitle = (civ) => POL.window[polKind(civ)] || 'Politics';

const HOW = {
  court: `The crown's legitimacy counts as its own vote (${Math.round(POL.crownWeight * 100)}% of it); each great house votes with its influence. War, civics, laws and reforms pass when the crown and the houses for it outweigh those against. When they do not, a <b>royal decree</b> carries the measure for Authority, and the houses that opposed it remember (loyalty −${POL.decree.anger}).`,
  senate: `A hundred seats, dealt at each election by what the realm is: army, markets, people, temples, schools. War, civics, laws and reforms need 51 seats. The consul's own party leans in favour. A rejected measure can be carried with <b>bought votes</b> (gold per missing seat), which sours the opposition and the Popular party. In war the Senate may grant <b>emergency powers</b>: for a year every measure passes.`,
  assembly: `Four trading companies hold the Assembly's shares by their capital, their charters and what the realm owes them. War, civics, laws and reforms need more than half the shares; the doge's company leans in favour. A charter sends a fifth of a town's taxes to its company. A rejected measure is carried by <b>a loan</b>: the companies that opposed it take the realm's bonds, which pay 1% a month until repaid, and unpaid interest is added to the debt and sours them. Debt is influence: a company that holds half the Assembly and has lost faith in the republic buys it, and the republic becomes a cartel.`,
  synod: `Four orders keep the realm's parishes and tithe a tenth of their towns' taxes (a fifth where the order keeps a temple). They vote with their influence; the Hierarch's own order leans in favour. Every five years the Synod may sit in <b>council</b> and proclaim a doctrine (each one order's wish). A rejected measure is carried by <b>an edict of the Hierarch</b>, paid in legitimacy, and the orders that opposed it remember. A strong order that has lost faith breaks away in a <b>schism</b>.`,
  moot: `Clans own the land: each new settlement goes to a clan, and a clan keeps ${Math.round(POL.share.moot * 100)}% of its land's taxes (more with rights). War and the war host are put to the Moot; each clan votes with its strength (its people). The chief may carry a rejected measure by <b>demand</b>, at a price in Unity, angering the clans that said no. A clan whose loyalty falls below ${POL.withdraw.below} walks out of the Moot and keeps everything; a strong one that stays out challenges for the chief's seat.`,
};

export function politicsPanel(state) {
  const m = state.civs[state.playerCiv];
  const kind = polKind(m);
  let h = `<h2>${esc(politicsTitle(m))}</h2>`;
  if (!kind) {
    return h + `<p class="small">Your realm is ${/^[aeiou]/i.test(AUTHORITIES[authorityOf(m)].label) ? 'an' : 'a'} ${esc(AUTHORITIES[authorityOf(m)].label.toLowerCase())}. Its politics are still the older, simpler kind: the ruler decides, institutions (Realm screen) may block laws and civics.</p>
      <p class="small muted">Five forms of rule have a political life of their own: the <b>hereditary monarchy</b> (Royal Court: great houses, estates, the heir), the <b>civic republic</b> (Senate: parties, elections, emergency powers) and the <b>tribal confederation</b> (Great Moot: clans that own the land, feuds, the war host). The <b>merchant republic</b> answers to a Trade Assembly (companies, charters, the realm's debt) and the <b>theocracy</b> to a Holy Synod (orders, parishes, doctrine).</p>`;
  }
  const pol = ensurePolitics(state, m);
  h += `<p class="small">${HOW[kind]}</p>`;
  h += pendingBlock(state, m);
  if (pol.strife) h += strifeBlock(state, m);
  if (kind === 'court') h += courtBlock(state, m);
  if (kind === 'senate') h += senateBlock(state, m);
  if (kind === 'moot') h += mootBlock(state, m);
  if (kind === 'assembly') h += assemblyBlock(state, m);
  if (kind === 'synod') h += synodBlock(state, m);
  h += votesBlock(m);
  return h;
}

function pendingBlock(state, m) {
  const p = polDraft.pending;
  if (!p) return '';
  const meas = p.type === 'declare' ? { kind: 'war', target: p.target } : p.type === 'civic' ? { kind: 'civic', civic: p.civic } : p.type === 'reform' ? { kind: 'reform', to: p.to }
    : p.type === 'law' ? { kind: 'law', value: p.value } : p.action === 'emergency' ? { kind: 'emergency' } : p.action === 'council' ? { kind: 'doctrine', d: p.d } : { kind: 'mobilise' };
  const t = tally(state, m, meas);
  if (t.pass) { polDraft.pending = null; return ''; }
  const c = overrideCost(state, m, t);
  let h = `<div class="card offer"><div class="row"><b>Rejected: ${esc(measureLabel(state, meas))}</b><span class="small muted">${m.pol.kind === 'senate' ? `${t.yes} of 100 seats` : `${t.yes} for · ${t.no} against`}</span></div><ul class="small">`;
  if (t.crown) h += `<li>The crown: <b>for</b> (${t.crown})</li>`;
  for (const v of t.votes) h += `<li>${esc(v.name)}: ${v.away ? '<i>absent</i>' : v.yes ? '<b>for</b>' : '<b class="bad">against</b>'} (${v.w}${m.pol.kind === 'senate' ? ' seats' : ''}; leaning ${v.stance > 0 ? '+' : ''}${v.stance})</li>`;
  h += `</ul><div class="row"><button class="btn solid" ${act('polForce')}>Carry it by ${esc(overrideName(m))}: ${esc(cost(c))}</button><button class="btn tiny" ${act('polDrop')}>Let it fall</button></div></div>`;
  return h;
}

function blocCard(state, m, b, extra = '') {
  const pol = m.pol;
  const chips = [];
  if (pol.kind === 'senate' && pol.consul === b.id) chips.push('<span class="chip">Consul\'s party</span>');
  if (pol.kind === 'moot' && pol.chief === b.id) chips.push('<span class="chip">Chief\'s clan</span>');
  if (pol.kind === 'assembly' && pol.leader === b.id) chips.push('<span class="chip">The doge\'s company</span>');
  if (pol.kind === 'synod' && pol.leader === b.id) chips.push('<span class="chip">The Hierarch\'s order</span>');
  if (b.debt > 0) chips.push(`<span class="chip ${b.unpaid ? 'bad' : ''}">Owed ${Math.round(b.debt)} gold${b.unpaid ? ', unpaid' : ''}</span>`);
  if (b.claim) chips.push(`<span class="chip bad">Claim to the throne${b.claim > 1 ? ' ×' + b.claim : ''}</span>`);
  if (b.withdrawn) chips.push('<span class="chip bad">Walked out</span>');
  if (pol.strife?.bloc === b.id) chips.push('<span class="chip bad">In arms</span>');
  if (pol.feud && (pol.feud.a === b.id || pol.feud.b === b.id)) chips.push('<span class="chip bad">Feuding</span>');
  if (b.influence >= POL.overmighty && pol.kind !== 'senate' && b.id !== pol.chief) chips.push('<span class="chip">Overmighty</span>');
  const sub = pol.kind === 'court' ? `${b.trait} house` : pol.kind === 'senate' ? SENATE[b.id].desc : pol.kind === 'assembly' ? `${COMPANY[b.trait].label}: ${COMPANY[b.trait].desc}` : pol.kind === 'synod' ? ORDERS[b.trait].desc : `${b.rights ? `${b.rights} right${b.rights > 1 ? 's' : ''} · ` : ''}strength ${b.influence}%`;
  let h = `<div class="card"><div class="row"><b>${esc(b.name)}</b>${chips.join('')}<span class="small muted">${esc(sub)}</span></div>
    <div class="field"><div class="field__h"><span>Loyalty</span><span class="num">${Math.round(b.loyalty)}</span></div>${bar(b.loyalty, b.loyalty < 35 ? 'bad' : '')}</div>`;
  if (pol.kind === 'senate') h += `<div class="field"><div class="field__h"><span>Seats</span><span class="num">${b.seats}</span></div>${bar(b.seats)}</div>`;
  else {
    h += `<div class="field"><div class="field__h"><span>${pol.kind === 'moot' ? 'Strength' : pol.kind === 'assembly' ? 'Shares' : 'Influence'}</span><span class="num">${b.influence}</span></div>${bar(b.influence)}</div>`;
    const share = b.held.length ? Math.round(holdingShare(m, b.held[0], state.provinces[b.held[0]])[1] * 100) : 0;
    h += `<p class="small muted">Purse ${Math.floor(b.purse)} gold · ${b.held.length ? `holds ${b.held.map(id => esc(state.provinces[id].name)).join(', ')} (keeps ${share}% of their taxes)` : 'holds no land'}</p>`;
  }
  h += `<div class="row">${extra}</div></div>`;
  return h;
}
const btn = (state, m, label, cmd, title = '') => {
  const why = whyNotPolitics(state, m, cmd);
  return `<button class="btn tiny" ${why ? 'disabled' : ''} ${act('politics', cmd)} title="${esc(why || title)}">${esc(label)}</button>`;
};
const grantSelect = (state, m, b) => {
  const pol = m.pol;
  const opts = state.provinces.filter(p => p.owner === m.id && p.settlement && !b.held.includes(p.id) && !((pol.kind === 'court' || pol.kind === 'assembly') && p.id === m.capital));
  if (!opts.length || pol.strife?.bloc === b.id) return '';
  const holder = (pid) => pol.blocs.find(x => x.held.includes(pid));
  return `<select data-act="polSelect" data-arg='${esc(JSON.stringify({ action: 'grant', bloc: b.id, field: 'province' }))}' title="${POL.grant.authority} Authority: loyalty +${POL.grant.loyalty}"><option value="">${pol.kind === 'assembly' ? 'Charter a town…' : pol.kind === 'synod' ? 'Give a parish…' : 'Grant land…'}</option>${opts.map(p => `<option value="${p.id}">${esc(p.name)}${holder(p.id) ? ` (from ${esc(holder(p.id).name)})` : ''}</option>`).join('')}</select>`;
};

function courtBlock(state, m) {
  const pol = m.pol;
  let h = '<h3>The heir</h3>';
  const heir = pol.heir;
  if (heir) {
    const age = heirAge(state, m);
    h += `<div class="card"><div class="row"><b>${esc(heir.name)}</b><span class="small muted">aged ${age}${age < 16 ? ' · a regency if the crown passes now' : ''}</span></div>
      <p class="small">Education: <b>${heir.edu ? esc(EDUCATION[heir.edu].label) : 'none chosen'}</b>${heir.edu ? ` · ${esc(EDUCATION[heir.edu].desc)} (${EDUCATION[heir.edu].cls.map(k => RULER_CLASS[k].label).join(', ')}: the first your realm has opened)` : ' · the heir will take whatever calling comes.'}</p>
      <div class="row">${Object.entries(EDUCATION).map(([k, E]) => btn(state, m, E.label, { action: 'educate', edu: k }, E.desc)).join('')}</div>
      <p class="small">Betrothal: ${heir.match ? (heir.match.bloc ? `into <b>${esc(pol.blocs.find(b => b.id === heir.match.bloc)?.name || 'a house')}</b>` : `to the court of <b>${esc(state.civs[heir.match.civ]?.short || '?')}</b>`) : 'none'}</p>`;
    if (!heir.match) {
      const courts = state.civs.filter(c => c.id !== m.id && !c.fallen && !whyNotPolitics(state, m, { action: 'marry', target: c.id }));
      h += `<p class="small muted">Into a house: its loyalty +${POL.marry.loyalty}, the others are slighted (−5), and the house gains a claim to the throne. Abroad: +${POL.marry.opinion} opinion between the courts.</p>`;
      if (courts.length) h += `<select data-act="polSelect" data-arg='${esc(JSON.stringify({ action: 'marry', field: 'target' }))}'><option value="">Betroth abroad…</option>${courts.map(c => `<option value="${c.id}">${esc(c.short)}</option>`).join('')}</select>`;
    }
    h += '</div>';
  }
  h += '<h3>The great houses</h3><p class="small muted">Estates buy a house\'s loyalty, but a quarter of their taxes goes to the house\'s purse, and a house above 30 influence grows overmighty. At the monarch\'s death, a house with a claim, loyalty under 35 and 25+ influence goes to war for the throne.</p>';
  for (const b of pol.blocs) {
    const extra = [grantSelect(state, m, b), ...b.held.map(pid => btn(state, m, `Revoke ${state.provinces[pid].name}`, { action: 'revoke', bloc: b.id, province: pid }, `${POL.revoke.authority} Authority: loyalty ${POL.revoke.loyalty}`)),
      btn(state, m, 'Ask a contribution', { action: 'contribution', bloc: b.id }, `${Math.round(POL.contribution.take * 100)}% of their purse; loyalty ${POL.contribution.loyalty}`),
      heir && !heir.match ? btn(state, m, 'Betroth the heir', { action: 'marry', bloc: b.id }) : ''].join('');
    h += blocCard(state, m, b, extra);
  }
  return h;
}

function senateBlock(state, m) {
  const pol = m.pol, mil = pol.blocs.find(b => b.id === 'military');
  let h = `<h3>The Senate</h3><div class="card"><dl class="kv"><dt>Consul</dt><dd>${esc(m.ruler || '')} · ${esc(pol.blocs.find(b => b.id === pol.consul)?.name || '')}</dd>
    ${m.reign?.termEnd != null ? `<dt>Next election</dt><dd>${formatDate(m.reign.termEnd)}</dd>` : ''}
    <dt>Emergency powers</dt><dd>${pol.emergency > state.day ? `until ${formatDate(pol.emergency)}` : 'none'}${pol.emergencyN ? ` (granted ${pol.emergencyN}×)` : ''}</dd></dl>
    <div class="row">${btn(state, m, 'Ask for emergency powers', { action: 'emergency' }, `In war: a vote; for a year every measure passes. Legitimacy ${POL.emergency.legit}; the Popular party resents it.`)}</div>`;
  if (pol.plot > 0) h += `<p class="note bad">Officers of the ${esc(mil.name)} are plotting (${Math.round(pol.plot)}%). A large military party (${POL.plot.seats}+ seats) with loyalty under ${POL.plot.loyalty} plots; win it over, or give it the war it wants.</p>`;
  h += '</div><h3>The parties</h3>';
  for (const b of pol.blocs) h += blocCard(state, m, b, btn(state, m, `Win over (${POL.winOver.base + POL.winOver.perSeat * b.seats} gold)`, { action: 'winover', bloc: b.id }, `Loyalty +${POL.winOver.loyalty}; once a year`));
  return h;
}

function mootBlock(state, m) {
  const pol = m.pol;
  let h = `<h3>The Great Moot</h3><div class="card"><dl class="kv"><dt>Chief's clan</dt><dd>${esc(pol.blocs.find(b => b.id === pol.chief)?.name || '')}</dd>
    <dt>War host</dt><dd>${pol.host != null ? `last raised ${formatDate(pol.host)}` : 'not yet raised'}</dd></dl>
    <div class="row">${btn(state, m, 'Raise the war host', { action: 'host' }, `A vote of the Moot. Loyal clans send ${Math.round(POL.host.share * 100)}% of their people (up to ${POL.host.cap}) to arms, trained in two weeks. Every two years.`)}
    ${btn(state, m, `Share the spoils (${POL.spoils.perClan * pol.blocs.length} gold)`, { action: 'spoils' }, `Within two years of a war: every clan's loyalty +${POL.spoils.loyalty}. Once a year.`)}</div>`;
  if (pol.feud) {
    const a = pol.blocs.find(b => b.id === pol.feud.a), c = pol.blocs.find(b => b.id === pol.feud.b);
    h += `<p class="note bad">Feud: <b>${esc(a.name)}</b> and <b>${esc(c.name)}</b> since ${formatDate(pol.feud.since)} (−1 Unity a month; both lose loyalty).</p><div class="row">
      ${btn(state, m, `Pay the blood-price (${POL.bloodPrice} gold)`, { action: 'feud' })}${btn(state, m, `Side with ${a.name}`, { action: 'feud', side: a.id })}${btn(state, m, `Side with ${c.name}`, { action: 'feud', side: c.id })}</div>`;
  }
  h += '</div><h3>The clans</h3>';
  for (const b of pol.blocs) h += blocCard(state, m, b, [grantSelect(state, m, b), btn(state, m, `Grant rights (${POL.rights.unity} Unity)`, { action: 'rights', bloc: b.id }, `Loyalty +${POL.rights.loyalty}; the clan keeps 10% more of its land's taxes`),
    btn(state, m, 'Ask a contribution', { action: 'contribution', bloc: b.id })].join(''));
  return h;
}

function assemblyBlock(state, m) {
  const pol = m.pol, debt = totalDebt(m);
  let h = `<h3>The Trade Assembly</h3><div class="card"><dl class="kv"><dt>Doge</dt><dd>${esc(m.ruler || '')} · ${esc(pol.blocs.find(b => b.id === pol.leader)?.name || '')}</dd>
    ${m.reign?.termEnd != null ? `<dt>Next election</dt><dd>${formatDate(m.reign.termEnd)}</dd>` : ''}
    <dt>The realm's debt</dt><dd>${Math.round(debt)} gold (interest ${Math.round(debt * POL.loan.interest)} a month; at most ${POL.loan.cap})</dd></dl>`;
  if (pol.plot > 0) { const top = [...pol.blocs].sort((a, b) => b.influence - a.influence)[0]; h += `<p class="note bad">${esc(top.name)} is buying up the Assembly (${Math.round(pol.plot)}%). A company with ${POL.capture.influence}+ shares and loyalty under ${POL.capture.loyalty} captures the republic: repay it, charter its rivals, or win it back.</p>`; }
  h += '</div><h3>The companies</h3>';
  for (const b of pol.blocs) h += blocCard(state, m, b, [grantSelect(state, m, b), ...b.held.map(pid => btn(state, m, `Revoke ${state.provinces[pid].name}`, { action: 'revoke', bloc: b.id, province: pid })),
    btn(state, m, `Borrow ${Math.floor(b.purse * POL.loan.borrow)} gold`, { action: 'borrow', bloc: b.id }, '1% a month until repaid; their shares grow with what you owe'),
    b.debt > 0 ? btn(state, m, `Repay ${Math.ceil(b.debt)} gold`, { action: 'repay', bloc: b.id }, 'Loyalty +5') : '',
    btn(state, m, 'Ask a contribution', { action: 'contribution', bloc: b.id })].join(''));
  return h;
}

function synodBlock(state, m) {
  const pol = m.pol, D = DOCTRINES[pol.doctrine];
  let h = `<h3>The Holy Synod</h3><div class="card"><dl class="kv"><dt>Hierarch</dt><dd>${esc(m.ruler || '')} · ${esc(pol.blocs.find(b => b.id === pol.leader)?.name || '')}</dd>
    <dt>Doctrine</dt><dd>${D ? `<b>${esc(D.label)}</b>: ${esc(D.desc)}` : 'none'}</dd>
    <dt>Last council</dt><dd>${pol.council != null ? formatDate(pol.council) : 'never'} · every five years, ${POL.council.unity} Unity and a vote</dd></dl>
    <div class="row">${Object.entries(DOCTRINES).map(([k, X]) => btn(state, m, X.label, { action: 'council', d: k }, `${X.desc} The wish of the ${ORDERS[X.order].name}.`)).join('')}</div></div>
    <h3>The orders</h3>`;
  for (const b of pol.blocs) h += blocCard(state, m, b, [grantSelect(state, m, b), btn(state, m, 'Ask a contribution', { action: 'contribution', bloc: b.id })].join(''));
  return h;
}

function strifeBlock(state, m) {
  const s = m.pol.strife, b = m.pol.blocs.find(x => x.id === s.bloc);
  const what = s.why === 'claim' ? `${b.name} wars for the throne` : s.why === 'schism' ? `${b.name} is in schism` : `${b.name} challenges for the chief's seat`;
  return `<div class="card offer"><div class="row"><b>${esc(what)}</b><span class="small muted">since ${formatDate(s.start)}</span></div>
    <div class="field"><div class="field__h"><span>The rising</span><span class="num">${Math.round(s.progress)} (−100 crushed · +100 it wins)</span></div>${bar(50 + s.progress / 2, s.progress > 0 ? 'bad' : '')}</div>
    <p class="small muted">The rebels' strength is their influence, purse and claim; yours is the loyal blocs, your army and your legitimacy. Their land pays them everything while it lasts; the realm loses 2 Unity a month. After two years it is decided by where it stands.</p>
    <div class="row">${btn(state, m, `Crush it (${POL.strife.crush.authority} Authority)`, { action: 'crush' })}${btn(state, m, `Come to terms (${POL.strife.negotiate.gold} gold, legitimacy ${POL.strife.negotiate.legit})`, { action: 'negotiate' })}</div></div>`;
}

function votesBlock(m) {
  const v = m.pol.votes;
  if (!v.length) return '<h3>Measures</h3><p class="small muted">No measure has been put yet. Declaring war, adopting a civic, changing a law or reforming the realm goes to a vote.</p>';
  const how = { vote: 'passed', emergency: 'passed under emergency powers', override: `carried by ${overrideName(m)}`, failed: 'rejected' };
  return `<h3>Measures</h3><ul class="chron small">${v.map(x => `<li><span class="d">${formatDate(x.day)}</span>${esc(x.label)}: <b>${how[x.how]}</b>${x.against.length ? ` <span class="muted">(against: ${esc(x.against.join(', '))})</span>` : ''}</li>`).join('')}</ul>`;
}
