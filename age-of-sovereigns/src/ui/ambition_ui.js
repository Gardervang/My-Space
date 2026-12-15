// Prototype E in the interface: the Grand Ambition screen (the Great Restoration, rivals' works and
// how to stop them), the Weeping Forest and its answers, province lines for the inspector, alerts,
// danger reasons, and the closing screen (victory, defeat, the chronicle's verdict).

import { formatDate, dateOf } from '../sim/sim.js';
import {
  AMB, STAGES, anchorsNeeded, ambitionOf, knownAmbitions, precursorKnown, eligibleRuins, whyNotProclaim, whyNotAnchor,
  whyNotHeart, anchorAt, stageLine, historicalScores, costText, disruption, labelOf, anchorMonthsOf,
} from '../sim/ambition.js';
import { EMPIRE, MORTALITY, KIND_LABEL, MORTALITY_STAGES, EMPIRE_STAGES, empireMeasure, sanctumSites, sanctumsNeeded, mortalityMeasure, keepersOf } from '../sim/victories.js';
import { KEEPERS_OF_THE_DEAD, PROFESSIONS } from '../sim/professions.js';
import { permits } from '../sim/paths.js';
import { CRISIS, ACTIONS, crisisActive, crisisVisible, whyNotCrisis, natureKnown, crisisStatus, isOvergrown } from '../sim/crisis.js';
import { TECHS } from '../sim/data.js';
import { whyNotDeclare, atWar } from '../sim/war.js';
import { DANGERS } from '../sim/reckoning.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');
const bar = (frac, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const tick = (ok, text) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : '○'}</i><span>${text}</span></li>`;

const kindOf = (a) => a.kind || 'restoration';
const lc = (k) => KIND_LABEL[k || 'restoration'].replace(/^The /, 'the ');
const stageName = (a) => ({ empire: EMPIRE_STAGES, mortality: MORTALITY_STAGES }[kindOf(a)] || STAGES)[a.stage];
function progressOf(state, a) {
  if (kindOf(a) === 'empire') return Math.min(1, (a.measure?.prov || 0) / (EMPIRE.provShare * 100)) / 2 + (a.stage === 'running' ? a.hold / EMPIRE.holdMonths / 2 : 0);
  if (kindOf(a) === 'mortality') {
    const n = anchorsNeeded(state, a);
    const anchors = a.anchors.reduce((s, x) => s + (x.done ? 1 : x.months / MORTALITY.anchorMonths), 0) / n;
    return (Math.min(1, anchors) + Math.min(1, (a.riteMonths || 0) / MORTALITY.ritualMonths) + (a.stage === 'running' ? a.hold / MORTALITY.holdMonths : 0)) / 3;
  }
  const n = anchorsNeeded(state);
  const anchors = a.anchors.reduce((s, x) => s + (x.done ? 1 : x.months / AMB.anchorMonths), 0) / n;
  return (Math.min(1, anchors) + Math.min(1, a.heart / AMB.heartMonths) + (a.stage === 'running' ? a.hold / AMB.holdMonths : 0)) / 3;
}

// ------------------------------------------------------------------ the screen
export function ambitionPanel(state) {
  const m = state.civs[state.playerCiv];
  let h = `<h2>Grand Ambition</h2>`;
  if (state.result) {
    const w = state.result.winners.map(id => state.civs[id]);
    h += `<p class="note ${state.result.winners.includes(m.id) ? 'good' : 'bad'}">${w.map(c => esc(c.short)).join(' and ')} completed ${lc(state.result.kind)} in ${formatDate(state.result.day)}. The age is decided; the world goes on.</p>`;
  }
  const mine = ambitionOf(state, m.id);
  if (!mine) h += `<p class="small">A Grand Ambition decides the age. A realm pursues one at a time; each is seen by its rivals, and each can be stopped. Three are known in this world.</p>`;
  if (!mine || kindOf(mine) === 'restoration') h += restorationBlock(state, m);
  if (!mine || kindOf(mine) === 'empire') h += empireBlock(state, m, mine);
  if (!mine || kindOf(mine) === 'mortality') h += mortalityBlock(state, m, mine);
  h += rivalsBlock(state, m);
  h += crisisBlock(state, m);
  h += verdictBlock(state, m);
  return h;
}

function restorationBlock(state, m) {
  const a = ambitionOf(state, m.id);
  const n = anchorsNeeded(state);
  let h = `<h3>${AMB.label}</h3><p class="small">Restart the engines of the old world. Raise ${n} anchors on ancient ruins you hold, build the heart in your capital, then keep the Engine running for ${AMB.holdMonths} months. Rivals will see the works and may go to war to stop them: an anchor that is occupied or besieged stops the Engine, an anchor that is taken is torn down.</p>`;
  if (!a) {
    const pk = precursorKnown(m), ruins = eligibleRuins(state, m);
    h += `<ul class="checks">
      ${tick(pk.length >= AMB.precursorNeeded, `Precursor knowledge from the ruins: ${pk.length}/${AMB.precursorNeeded}${pk.length ? ` (${pk.map(t => TECHS[t].label).join(', ')})` : ''}`)}
      ${tick(!!m.known[AMB.needsTech], `${TECHS[AMB.needsTech].label}`)}
      ${tick(ruins.length >= n, `Surveyed ruins you hold: ${ruins.length}/${n}${ruins.length ? ` (${ruins.map(p => esc(p.name)).join(', ')})` : ''}`)}
      ${tick(m.authority >= AMB.proclaim.authority && m.unity >= AMB.proclaim.unity, `${AMB.proclaim.authority} Authority and ${AMB.proclaim.unity} Unity to proclaim it (you have ${Math.floor(m.authority)} and ${Math.floor(m.unity)})`)}
    </ul>`;
    const why = whyNotProclaim(state, m);
    h += `<div class="cta"><button class="btn solid" ${why ? 'disabled' : ''} ${act('amb', { action: 'proclaim' })}>Proclaim the Great Restoration</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
    h += `<p class="small muted">Each anchor: ${costText(AMB.anchorStart)} to begin, then ${costText(AMB.anchorCost)} a month for ${AMB.anchorMonths} months. The heart: ${costText(AMB.heartStart)}, then ${costText(AMB.heartCost)} a month for ${AMB.heartMonths} months. The running Engine: ${costText(AMB.upkeep)} a month.</p>`;
    return h;
  }
  h += `<div class="card"><div class="row"><b>${STAGES[a.stage]}</b><span class="small muted">proclaimed ${formatDate(a.since)}</span></div>${bar(progressOf(state, a), 'good')}<p class="small">${esc(stageLine(state, a))}</p>${a.stalled ? `<p class="small bad">Work stalled: ${esc(a.stalled)}.</p>` : ''}</div>`;
  h += '<ul class="facts">';
  for (const x of a.anchors) {
    const p = state.provinces[x.prov];
    h += `<li><i>⌬</i><span><button class="linkbtn" ${act('goto', { prov: p.id })}>${esc(p.name)}</button>: ${x.done ? 'anchor stands' : `${x.months}/${AMB.anchorMonths} months`}${p.occupier != null ? ' · <b class="bad">occupied</b>' : p.siege ? ' · <b class="bad">besieged</b>' : ''}</span></li>`;
  }
  const open = eligibleRuins(state, m).filter(p => !a.anchors.some(x => x.prov === p.id));
  if (a.anchors.length < n) for (const p of open) {
    const why = whyNotAnchor(state, m, p);
    h += `<li><i>◈</i><span>${esc(p.name)} <button class="btn tiny ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('amb', { action: 'anchor', prov: p.id })} title="${esc(why || costText(AMB.anchorStart))}">Raise an anchor</button>${why ? ` <span class="muted small">${esc(why)}</span>` : ''}</span></li>`;
  }
  h += '</ul>';
  if (a.anchors.length < n && open.length + a.anchors.length < n) h += `<p class="small muted">You need ${n - a.anchors.length - open.length} more surveyed ruin${n - a.anchors.length - open.length > 1 ? 's' : ''}: claim one, or take one in war.</p>`;
  if (a.stage === 'anchors') {
    const why = whyNotHeart(state, m);
    h += `<div class="cta"><button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('amb', { action: 'heart' })}>${a.heart > 0 ? 'Resume the heart' : 'Begin the heart'}</button>${why ? `<span class="small muted">${esc(why)}</span>` : `<span class="small muted">${a.heart > 0 ? 'Already paid for' : esc(costText(AMB.heartStart))}</span>`}</div>`;
  }
  if (a.stage === 'running') {
    const d = disruption(state, a);
    h += `<p class="note ${d ? 'bad' : 'good'}">${d ? `The Engine is paused: ${esc(d)}.` : `The Engine runs. ${AMB.holdMonths - a.hold} months to go.`}</p>`;
  }
  const known = a.known.filter(id => id !== m.id).map(id => state.civs[id]);
  h += `<p class="small">${known.length ? `Known to ${known.map(c => esc(c.short)).join(', ')}. They count it against you in their opinion of your court.` : 'No other court has noticed yet: the works are seen once they are three months along.'}</p>`;
  h += `<div class="cta"><button class="btn" ${act('amb', { action: 'abandon' })}>Abandon it</button><span class="small muted">What is spent stays spent.</span></div>`;
  return h;
}

function empireBlock(state, m, a) {
  let h = `<h3>${EMPIRE.label}</h3><p class="small">One crown over the known world. When proclaimed, the inhabited provinces of the world are fixed as the measure (land settled later is added, never removed). Hold ${EMPIRE.provShare * 100}% of them and ${EMPIRE.popShare * 100}% of all people through stable rule, not occupied and not in unrest (stability ${EMPIRE.stability}+), for ${EMPIRE.holdMonths} months. Liberation and rebellion break it, and the count starts again.</p>`;
  if (!a) {
    const ms = empireMeasure(state, m);
    h += `<ul class="checks">
      ${tick(!!m.known[EMPIRE.needsTech], 'Imperial administration')}
      ${tick(ms.prov >= EMPIRE.minShare, `Rule ${Math.round(EMPIRE.minShare * 100)}% of the inhabited provinces to make the claim (you rule ${Math.round(ms.prov * 100)}%, ${Math.round(ms.pop * 100)}% of the people)`)}
      ${tick(m.authority >= EMPIRE.proclaim.authority && m.unity >= EMPIRE.proclaim.unity, `${EMPIRE.proclaim.authority} Authority and ${EMPIRE.proclaim.unity} Unity (you have ${Math.floor(m.authority)} and ${Math.floor(m.unity)})`)}
    </ul>`;
    const why = whyNotProclaim(state, m, 'empire');
    h += `<div class="cta"><button class="btn solid" ${why ? 'disabled' : ''} ${act('amb', { action: 'proclaim', kind: 'empire' })}>Proclaim the Eternal Empire</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
    h += `<p class="small muted">While the hold counts: ${costText(EMPIRE.upkeep)} a month for governors and garrisons. The claim is public: every court learns of it at once.</p>`;
    return h;
  }
  h += `<div class="card"><div class="row"><b>${stageName(a)}</b><span class="small muted">proclaimed ${formatDate(a.since)}</span></div>${bar(progressOf(state, a), 'good')}<p class="small">${esc(stageLine(state, a))}</p></div>`;
  const ms = empireMeasure(state, m, a.baseline);
  h += `<p class="small">You hold ${ms.held} of the ${ms.of} provinces in the measure.</p>`;
  h += `<div class="cta"><button class="btn" ${act('amb', { action: 'abandon' })}>Abandon it</button><span class="small muted">What is spent stays spent.</span></div>`;
  return h;
}

function mortalityBlock(state, m, a) {
  const n = sanctumsNeeded(state);
  let h = `<h3>${MORTALITY.label}</h3><p class="small">A deathless realm can end death itself. Raise ${n} Black Sanctums in your towns (by an ossuary, or on land the Deathly influence has touched), then perform the Long Night: for ${MORTALITY.ritualMonths} months its reach grows from the sanctums, binding the living as deathless, your own people first. When the rite is done, the bound must be at least ${MORTALITY.threshold * 100}% of those living when it began and ${MORTALITY.threshold * 100}% of all people, for ${MORTALITY.holdMonths} months. Wards (Warding circles, a warded temple, or a realm's keepers of the dead at home) resist it and lay the bound to rest; a sanctum taken or wrecked silences it.</p>`;
  if (!a) {
    const sites = sanctumSites(state, m);
    h += `<ul class="checks">
      ${tick(!!m.known[MORTALITY.needsTech], 'Soul binding (after Reanimation)')}
      ${tick(permits(m), 'The law permits the raising of the dead')}
      ${tick(sites.length >= n, `Towns for the sanctums: ${sites.length}/${n}${sites.length ? ` (${sites.slice(0, 5).map(p => esc(p.name)).join(', ')})` : ''}`)}
      ${tick(m.authority >= MORTALITY.proclaim.authority && m.unity >= MORTALITY.proclaim.unity, `${MORTALITY.proclaim.authority} Authority and ${MORTALITY.proclaim.unity} Unity (you have ${Math.floor(m.authority)} and ${Math.floor(m.unity)})`)}
    </ul>`;
    const why = whyNotProclaim(state, m, 'mortality');
    h += `<div class="cta"><button class="btn solid" ${why ? 'disabled' : ''} ${act('amb', { action: 'proclaim', kind: 'mortality' })}>Resolve to end mortality</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
    h += `<p class="small muted">Each sanctum: ${costText(MORTALITY.anchorStart)}, then ${costText(MORTALITY.anchorCost)} a month for ${MORTALITY.anchorMonths} months. The rite: ${costText(MORTALITY.ritualCost)} a month.</p>`;
    return h;
  }
  h += `<div class="card"><div class="row"><b>${stageName(a)}</b><span class="small muted">proclaimed ${formatDate(a.since)}</span></div>${bar(progressOf(state, a), 'good')}<p class="small">${esc(stageLine(state, a))}</p>${a.stalled ? `<p class="small bad">Stalled: ${esc(a.stalled)}.</p>` : ''}</div>`;
  h += '<ul class="facts">';
  for (const x of a.anchors) {
    const p = state.provinces[x.prov];
    h += `<li><i>☠</i><span><button class="linkbtn" ${act('goto', { prov: p.id })}>${esc(p.name)}</button>: ${x.done ? 'the sanctum stands' : `${x.months}/${MORTALITY.anchorMonths} months`}${p.occupier != null ? ' · <b class="bad">occupied</b>' : p.siege ? ' · <b class="bad">besieged</b>' : ''}</span></li>`;
  }
  if (a.anchors.length < n) for (const p of sanctumSites(state, m).filter(p => !a.anchors.some(x => x.prov === p.id)).slice(0, 8)) {
    const why = whyNotAnchor(state, m, p);
    h += `<li><i>◈</i><span>${esc(p.name)} <button class="btn tiny ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('amb', { action: 'anchor', prov: p.id })} title="${esc(why || costText(MORTALITY.anchorStart))}">Raise a sanctum</button>${why ? ` <span class="muted small">${esc(why)}</span>` : ''}</span></li>`;
  }
  h += '</ul>';
  if (a.stage === 'anchors') {
    const why = whyNotHeart(state, m);
    h += `<div class="cta"><button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('amb', { action: 'heart' })}>${a.riteMonths ? 'Resume the Long Night' : 'Begin the Long Night'}</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
  }
  if (a.B) {
    const mm = mortalityMeasure(state, a);
    h += `<p class="small">Bound: ${n0(mm.bound)} (${Math.round(mm.base * 100)}% of the ${n0(a.B)} living when the rite began; ${Math.round(mm.share * 100)}% of all people). Living: ${n0(mm.living)}.</p>`;
  }
  const known = a.known.filter(id => id !== m.id).map(id => state.civs[id]);
  h += `<p class="small">${known.length ? `Known to ${known.map(c => esc(c.short)).join(', ')}.` : 'No other court has noticed yet.'}</p>`;
  h += `<div class="cta"><button class="btn" ${act('amb', { action: 'abandon' })}>Abandon it</button><span class="small muted">What is spent stays spent; the bound stay bound.</span></div>`;
  return h;
}

function rivalsBlock(state, m) {
  const rivals = knownAmbitions(state, m);
  if (!rivals.length) return '<h3>Rivals</h3><p class="small muted">No court you know of pursues a Grand Ambition. Word spreads when their works are seen.</p>';
  let h = '<h3>Rivals</h3>';
  for (const a of rivals) {
    const c = state.civs[a.civ];
    const d = a.stage === 'running' ? disruption(state, a) : null;
    const k = kindOf(a);
    h += `<div class="card"><div class="row">${chip(c)}<b>${esc(labelOf(a))}</b><span class="small muted">${stageName(a)}</span></div>${bar(progressOf(state, a), a.stage === 'running' ? 'bad' : 'warn')}<p class="small">${esc(stageLine(state, a))}${d ? ` · stopped: ${esc(d)}` : ''}</p>`;
    const targets = k === 'empire' ? state.provinces.filter(p => p.owner === c.id && p.settlement && p.id !== c.capital && m.knowledge[p.id] > 0) : a.anchors.map(x => state.provinces[x.prov]);
    if (k !== 'empire') h += `<p class="small">${k === 'mortality' ? 'Sanctums' : 'Anchors'}: ${targets.map(p => `<button class="linkbtn" ${act('goto', { prov: p.id })}>${esc(p.name)}</button>${p.occupier != null ? ' (occupied)' : ''}`).join(', ') || 'none yet'}. A company can also be sent to sabotage them (Companies).</p>`;
    else h += '<p class="small">Every province you free from it, and every town that rises against it, weakens its hold.</p>';
    if (k === 'mortality') {
      const ks = keepersOf(state, m);
      const ns = KEEPERS_OF_THE_DEAD.map(id => PROFESSIONS[id].label.toLowerCase()), names = `${ns.slice(0, -1).join(', ')} or ${ns.at(-1)}`;
      h += ks.length
        ? `<p class="small good">Your keepers of the dead (${ks.map(c => esc(c.name)).join(', ')}) ward every town of your realm: there the Long Night binds a fifth as many, and the bound are laid to rest.</p>`
        : `<p class="small">No keeper of the dead is at home in your realm. A ${names}, or a master of their lines (Professions), would ward all your towns against the Long Night${permits(m) ? ', but not while your law permits the raising of the dead' : ''}.</p>`;
    }
    if (atWar(state, m.id, c.id)) h += `<p class="small good">You are at war with them: ${k === 'empire' ? 'take its land' : `take or besiege a${k === 'mortality' ? ' sanctum' : 'n anchor'}`} to stop it.</p>`;
    else {
      const obj = targets.find(p => !whyNotDeclare(state, m, c.id, p.id));
      const why = obj ? null : targets.length ? whyNotDeclare(state, m, c.id, targets[0].id) : 'No anchor to strike yet';
      h += `<div class="cta"><button class="btn ${obj ? 'danger' : ''}" ${obj ? '' : 'disabled'} ${act('declareStop', { target: c.id, prov: obj ? obj.id : null })}>Declare war to stop it${obj ? `: strike ${esc(obj.name)}` : ''}</button>${why ? `<span class="small muted">${esc(why)}</span>` : ''}</div>`;
    }
    h += '</div>';
  }
  return h;
}

function crisisBlock(state, m) {
  const c = state.crisis;
  if (!c) return '';
  if (!crisisVisible(state, m)) return `<h3>${CRISIS.label}</h3><p class="small muted">No crisis troubles the lands you know. Somewhere, perhaps, something is waiting.</p>`;
  const src = state.provinces[c.src];
  const nature = natureKnown(state, m);
  let h = `<h3>${CRISIS.label}</h3><div class="card"><div class="row"><b>${crisisStatus(state)}</b><span class="small muted">${c.provs.length} province${c.provs.length === 1 ? '' : 's'} overgrown · heart in <button class="linkbtn" ${act('goto', { prov: src.id })}>${esc(src.name)}</button></span></div>`;
  if (c.outcome) h += `<p class="small">${esc(CRISIS.outcomes[c.outcome])}${c.by != null ? ` (${esc(state.civs[c.by].short)})` : ''}</p>`;
  h += `<p class="small">${nature ? `<b>What it is:</b> ${esc(CRISIS.natures[nature].label)}. ${esc(CRISIS.natures[nature].text)}` : '<b>What it is:</b> unknown. It could be one living mind, trees changed by the Sundering, or an old ward that is failing. What works against it depends on which.'}</p>`;
  if (c.provs.length) h += `<p class="small">Overgrown: ${c.provs.map(id => { const p = state.provinces[id]; return `<button class="linkbtn" ${act('goto', { prov: id })}>${esc(p.name)}</button>${p.owner !== null ? ` (${esc(state.civs[p.owner].short)})` : ''}`; }).join(', ')}</p>`;
  h += '<p class="small muted">Overgrown land: Verdant influence, roads take 40% longer, towns lose 8 happiness, a quarter of their taxes and much of their growth.</p></div>';
  if (crisisActive(state) && c.stage !== 'receding') {
    h += '<div class="answers">';
    for (const k of ['study', 'envoy', 'ward']) {
      const why = whyNotCrisis(state, m, k);
      const cost = costText(CRISIS[k].cost);
      h += `<div class="row"><button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} ${act('cri', { action: k })}>${ACTIONS[k].label}</button><span class="small">${k === 'study' ? 'Learn what it is.' : k === 'envoy' ? 'Try to speak to it. Only a mind can answer.' : 'Renew a failing ward (needs Ward lore).'} ${cost}, ${Math.round(CRISIS[k].days / 30)} months.${why ? ` <span class="muted">${esc(why)}</span>` : ''}</span></div>`;
    }
    h += '<p class="small">Soldiers can cut the forest back out of a province (select it on the map) or burn its heart. Where they work, it cannot spread.</p></div>';
  }
  const ops = state.operations.filter(o => o.civ === m.id && ['study', 'envoy', 'ward', 'prune', 'burn'].includes(o.type));
  if (ops.length) h += `<ul class="facts">${ops.map(o => `<li><i>⏳</i><span>${esc(ACTIONS[o.type].label)}${o.people ? ` · ${n0(o.people)} soldiers` : ''} · ${o.phase === 'travel' ? 'on the way' : o.phase === 'return' ? 'coming home' : 'at work'}, ${o.daysLeft} days</span></li>`).join('')}</ul>`;
  const credit = Object.entries(c.contrib).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
  if (credit.length) h += `<p class="small">Contributions: ${credit.map(([id, v]) => `${esc(state.civs[id].short)} ${v.toFixed(1)}`).join(' · ')}</p>`;
  return h;
}

function verdictBlock(state, m) {
  const y = state.closure && state.closure.targetYear;
  const now = dateOf(state.day).year;
  let h = `<h3>The chronicle's verdict</h3><p class="small">${y ? `In year ${y} the chronicle weighs the realms (you may play on after). ` : 'No closing year was set. '}The score is prosperity, stability, discovery and sovereignty, 25 points each against the best realm. It never outranks a completed Grand Ambition.</p>`;
  h += scoreTable(state, m);
  if (y) h += `<p class="small muted">Year ${now} of ${y}.</p>`;
  return h;
}

export function scoreTable(state, m) {
  const rows = historicalScores(state);
  const th = (l, sh) => `<th title="${l}"><span class="lg">${l}</span><span class="sh">${sh}</span></th>`;
  return `<div class="score-wrap"><table class="score"><tr><th></th>${th('Prosperity', 'Pros.')}${th('Stability', 'Stab.')}${th('Discovery', 'Disc.')}${th('Sovereignty', 'Sov.')}${th('Total', 'Total')}</tr>${rows.map(r => {
    const c = state.civs[r.civ];
    return `<tr class="${c.id === m.id ? 'me' : ''}"><td>${chip(c)}</td><td>${r.parts.prosperity}</td><td>${r.parts.stability}</td><td>${r.parts.discovery}</td><td>${r.parts.sovereignty}</td><td><b>${r.total}</b></td></tr>`;
  }).join('')}</table></div>`;
}

// ------------------------------------------------------------------ the inspector
export function provinceAmbitionLines(state, p) {
  const m = state.civs[state.playerCiv];
  const lines = [], ctas = [];
  const anc = anchorAt(state, p.id);
  if (anc && (anc.amb.civ === m.id || anc.amb.known.includes(m.id))) {
    const c = state.civs[anc.amb.civ];
    const mort = kindOf(anc.amb) === 'mortality';
    lines.push([mort ? '☠' : '⌬', `${c.id === m.id ? 'Your' : esc(c.short) + "'s"} ${mort ? 'Black Sanctum' : 'Restoration anchor'}: ${anc.anchor.done ? 'it stands' : `${anc.anchor.months}/${anchorMonthsOf(anc.amb)} months built`}`]);
  } else if (p.ruin && p.owner === m.id && m.knowledge[p.id] === 2) {
    const a = ambitionOf(state, m.id);
    if (a && kindOf(a) === 'restoration' && a.anchors.length < anchorsNeeded(state)) {
      const why = whyNotAnchor(state, m, p);
      ctas.push(`<button class="btn ${why ? '' : 'solid'}" ${why ? 'disabled' : ''} title="${esc(why || '')}" ${act('amb', { action: 'anchor', prov: p.id })}>Raise a Restoration anchor</button>`);
    } else if (!a) lines.push(['⌬', `A ruin that could anchor the Great Restoration <button class="linkbtn" ${act('screen', { id: 'ambition' })}>ambition</button>`]);
  }
  if (isOvergrown(state, p) && m.knowledge[p.id] >= 1) {
    const c = state.crisis;
    const heart = p.id === c.src;
    lines.push(['❦', `${heart ? 'The heart of the Weeping Forest' : 'Overgrown by the Weeping Forest'}: roads slow, towns suffer <button class="linkbtn" ${act('screen', { id: 'ambition' })}>crisis</button>`]);
    const action = heart ? 'burn' : 'prune';
    const need = heart ? CRISIS.burn.min : CRISIS.prune.need(c.provs.length);
    const why = whyNotCrisis(state, m, action, p.id, Math.min(m.troops, Math.max(need, heart ? CRISIS.burn.min : CRISIS.prune.min)));
    const blocking = why && !/troops/.test(why);
    if (!blocking) ctas.push(`<div class="row"><input id="cri-n" type="number" min="${heart ? CRISIS.burn.min : CRISIS.prune.min}" step="100" value="${Math.min(m.troops, Math.ceil(need / 100) * 100)}" style="width:6em"> <button class="btn ${why ? '' : 'solid'}" ${act('cri', { action, prov: p.id })}>${ACTIONS[action].label}</button><span class="small muted">${heart ? `at least ${CRISIS.burn.min} soldiers, ${Math.round(CRISIS.burn.days / 30)} months. What it is decides what follows.` : `about ${n0(need)} soldiers cut it back for sure; ${Math.round(CRISIS.prune.days / 30)} months, some die`}</span></div>`);
    else if (why) lines.push(['·', `<span class="muted">${esc(why)}</span>`]);
  }
  return { lines, ctas };
}

// ------------------------------------------------------------------ alerts and danger
export function ambitionAlerts(state) {
  const m = state.civs[state.playerCiv], A = [];
  for (const a of knownAmbitions(state, m)) {
    const k = kindOf(a);
    if (k === 'empire' ? a.stage !== 'running' : a.stage === 'anchors' && a.anchors.filter(x => x.done).length < anchorsNeeded(state, a) - (k === 'mortality' ? 0 : 0)) continue;
    const t = k === 'empire' ? `Eternal Empire holding ${a.hold}/${EMPIRE.holdMonths}` : k === 'mortality' ? (a.stage === 'running' ? `binding the world ${a.hold}/${MORTALITY.holdMonths}` : 'the Long Night') : a.stage === 'running' ? `World Engine running ${a.hold}/${AMB.holdMonths}` : 'building the World Engine';
    A.push({ i: k === 'mortality' ? '☠' : '⌬', t: `${state.civs[a.civ].short}: ${t}`, a: 'screen', arg: { id: 'ambition' }, tone: 'bad' });
  }
  const mine = ambitionOf(state, m.id);
  if (mine && mine.stalled) A.push({ i: '⌬', t: `${labelOf(mine).replace(/^The /, '')} stalled: ${mine.stalled}`, a: 'screen', arg: { id: 'ambition' }, tone: 'bad' });
  if (mine && kindOf(mine) !== 'empire' && mine.stage === 'anchors' && !whyNotHeart(state, m) && !mine.heart) A.push({ i: '⌬', t: kindOf(mine) === 'mortality' ? 'The sanctums stand: begin the Long Night' : 'The anchors stand: begin the heart', a: 'screen', arg: { id: 'ambition' }, tone: 'good' });
  if (!mine) for (const k of ['restoration', 'empire', 'mortality']) if (!whyNotProclaim(state, m, k)) { A.push({ i: '⌬', t: `You can proclaim ${lc(k)}`, a: 'screen', arg: { id: 'ambition' }, tone: 'good' }); break; }
  const c = state.crisis;
  if (crisisActive(state) && c.stage !== 'receding') {
    const own = c.provs.filter(id => state.provinces[id].owner === m.id);
    if (own.length) A.push({ i: '❦', t: `The Weeping Forest grows in ${state.provinces[own[0]].name}${own.length > 1 ? ` and ${own.length - 1} more` : ''}`, a: 'goto', arg: { prov: own[0] }, tone: 'bad' });
    else if (crisisVisible(state, m) && c.provs.some(id => state.provinces[id].neighbors.some(n => state.provinces[n].owner === m.id))) A.push({ i: '❦', t: 'The Weeping Forest is at your border', a: 'screen', arg: { id: 'ambition' }, tone: 'bad' });
  }
  return A;
}

export function ambitionDangers(state) {
  const m = state.civs[state.playerCiv], out = [];
  for (const a of knownAmbitions(state, m)) if (a.stage === 'running' && !disruption(state, a)) out.push(`${state.civs[a.civ].short}: ${kindOf(a) === 'empire' ? 'the Eternal Empire holds' : kindOf(a) === 'mortality' ? 'the world is being bound' : 'the World Engine is running'}`);
  const c = state.crisis;
  if (crisisActive(state) && c.stage === 'spreading' && c.provs.some(id => state.provinces[id].owner === m.id && state.provinces[id].settlement)) out.push('The Weeping Forest is in your towns');
  return out;
}

// ------------------------------------------------------------------ the closing screen
export function endingView(state, e) {
  const m = state.civs[state.playerCiv];
  let title, text, cls;
  const won = { restoration: 'the engines of the old world turn again for the first time since the Sundering', empire: 'one crown rules the known world, and it is yours', mortality: 'no one in the world will ever die again' }[e.ambition || 'restoration'];
  const lost = { restoration: 'Their Engine turns, and the age belongs to them', empire: 'Their crown rules the world', mortality: 'The Long Night has fallen over the world: no one dies, and no one lives as before' }[e.ambition || 'restoration'];
  const label = lc(e.ambition);
  if ((e.why === 'ambition' || e.why === 'restoration') && e.kind === 'victory') {
    title = 'Victory'; cls = 'good';
    text = `<p class="lore">${esc(m.name)} completed ${label}. Under ${m.ruler ? esc(m.ruler) : 'your rule'}, ${won}. The age is yours.</p>`;
    if (e.winners.length > 1) text += `<p>The victory is shared with ${e.winners.filter(id => id !== m.id).map(id => esc(state.civs[id].short)).join(' and ')}, who completed it in the same month.</p>`;
  } else if (e.why === 'ambition' || e.why === 'restoration') {
    title = 'Defeat'; cls = 'bad';
    text = `<p class="lore">${e.winners.map(id => esc(state.civs[id].name)).join(' and ')} completed ${label}. ${lost}. ${esc(m.name)} endures, but it will not be remembered as the realm that remade the world.</p>`;
  } else if (e.why === 'reckoning') {
    const L = state.legacy, D = DANGERS[L.kind], mine = L.saviours.find(s => s.civ === m.id);
    const first = L.saviours[0]?.civ === m.id;
    title = 'The Age of Legacy'; cls = mine ? 'good' : '';
    text = `<p class="lore">${L.outcome === 'outlasted'
      ? `No realm broke ${esc(D.label.replace(/^The /, 'the '))}. It raged for ${L.years < 1 ? 'less than a year' : `${L.years} year${L.years === 1 ? '' : 's'}`} and spent itself, and the world outlasted it, poorer and quieter.`
      : `${esc(D.label)} is over. After ${L.years < 1 ? 'less than a year' : `${L.years} year${L.years === 1 ? '' : 's'}`} the last of its sources was broken, and the world survived.`}
      ${mine ? `${esc(m.name)} stood against it${first ? ', first among all the realms' : ''}, and will be remembered for it.` : `${esc(m.name)} did not stand against it; others will be remembered for that.`}</p>
      <p>The ages are over. What follows is the Age of Legacy: nothing more is tested, and the chronicle weighs what each realm made of the world.</p>`;
  } else if (e.why === 'conquered') { // LATE-02
    title = 'The end of your realm'; cls = 'bad';
    text = `<p class="lore">For a year every town of ${esc(m.name)} was held by its enemies, and no peace came to save it. Its land is divided among the conquerors; its statues are pulled down and its banners burned. The realm is no more.</p><p>The chronicle remembers what it was. You may watch the world go on without it.</p>`;
  } else if (e.why === 'fallen') {
    title = 'Your realm has fallen'; cls = 'bad';
    text = `<p class="lore">Every town of ${esc(m.name)} has been in enemy hands for half a year. The court survives only in name. You may watch the world go on, or keep fighting from what is left.</p>`;
  } else {
    title = 'The chronicle closes'; cls = '';
    text = `<p class="lore">Year ${state.closure.targetYear} has come. No Grand Ambition has been completed; the chronicle weighs the realms instead.</p>`;
  }
  const rows = historicalScores(state);
  const rank = rows.findIndex(r => r.civ === m.id) + 1;
  const c = state.crisis;
  const feats = [];
  if (c && c.contrib[m.id] > 0) feats.push(`You stood against the Weeping Forest (${c.contrib[m.id].toFixed(1)}).`);
  if ((m.feats || []).includes('world_saviour')) feats.push(`World Saviour: you stood against ${state.legacy ? DANGERS[state.legacy.kind].label.replace(/^The /, 'the ') : 'the end of the world'}.`);
  if ((m.feats || []).includes('covenant')) feats.push('The Covenant: you stood with the other realms when the world was tested.');
  if (state.legacy && state.legacy.by === m.id && state.legacy.how === 'ambition') feats.push('Your Grand Ambition broke the seals.');
  if ((m.feats || []).includes('forest_speaks')) feats.push('Let the Forest Speak: you made peace with a thinking forest.');
  if ((m.feats || []).includes('forest_slayer')) feats.push('You burned a forest that could think.');
  const stoppers = (state.ambitions || []).filter(a => a.civ !== m.id && a.history.some(h => /Lost the anchor/.test(h.text)));
  if (stoppers.length && state.wars.some(w => w.att.includes(m.id) && stoppers.some(a => w.def.includes(a.civ)))) feats.push('Not Today: you went to war against a rival\'s World Engine.');
  return {
    cls, title,
    html: `${text}
      <h3>The chronicle's verdict · ${rank === 1 ? 'first among the realms' : `${rank}${rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th'} of ${rows.length}`}</h3>
      ${scoreTable(state, m)}
      ${feats.length ? `<ul class="facts">${feats.map(f => `<li><i>★</i><span>${esc(f)}</span></li>`).join('')}</ul>` : ''}
      <p class="small muted">${formatDate(state.day)}. Play on in the same world, watch it as an observer, or return to the main menu.</p>`,
  };
}
