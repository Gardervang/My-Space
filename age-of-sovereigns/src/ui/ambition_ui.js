// Prototype E in the interface: the Grand Ambition screen (the Great Restoration, rivals' works and
// how to stop them), the Weeping Forest and its answers, province lines for the inspector, alerts,
// danger reasons, and the closing screen (victory, defeat, the chronicle's verdict).

import { formatDate, dateOf } from '../sim/sim.js';
import {
  AMB, STAGES, anchorsNeeded, ambitionOf, knownAmbitions, precursorKnown, eligibleRuins, whyNotProclaim, whyNotAnchor,
  whyNotHeart, anchorAt, stageLine, historicalScores, costText, disruption,
} from '../sim/ambition.js';
import { CRISIS, ACTIONS, crisisActive, crisisVisible, whyNotCrisis, natureKnown, crisisStatus, isOvergrown } from '../sim/crisis.js';
import { TECHS } from '../sim/data.js';
import { whyNotDeclare, atWar } from '../sim/war.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');
const bar = (frac, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const tick = (ok, text) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : '○'}</i><span>${text}</span></li>`;

function progressOf(state, a) {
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
    h += `<p class="note ${state.result.winners.includes(m.id) ? 'good' : 'bad'}">${w.map(c => esc(c.short)).join(' and ')} completed ${AMB.label} in ${formatDate(state.result.day)}. The age is decided; the world goes on.</p>`;
  }
  h += restorationBlock(state, m);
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

function rivalsBlock(state, m) {
  const rivals = knownAmbitions(state, m);
  if (!rivals.length) return '<h3>Rivals</h3><p class="small muted">No court you know of is trying to restart the old world. Word spreads when their works are seen.</p>';
  let h = '<h3>Rivals</h3>';
  for (const a of rivals) {
    const c = state.civs[a.civ];
    const d = a.stage === 'running' ? disruption(state, a) : null;
    h += `<div class="card"><div class="row">${chip(c)}<b>${STAGES[a.stage]}</b></div>${bar(progressOf(state, a), a.stage === 'running' ? 'bad' : 'warn')}<p class="small">${esc(stageLine(state, a))}${d ? ` · stopped: ${esc(d)}` : ''}</p>`;
    const targets = a.anchors.map(x => state.provinces[x.prov]);
    h += `<p class="small">Anchors: ${targets.map(p => `<button class="linkbtn" ${act('goto', { prov: p.id })}>${esc(p.name)}</button>${p.occupier != null ? ' (occupied)' : ''}`).join(', ') || 'none yet'}</p>`;
    if (atWar(state, m.id, c.id)) h += '<p class="small good">You are at war with them: take or besiege an anchor to stop the Engine.</p>';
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
    lines.push(['⌬', `${c.id === m.id ? 'Your' : esc(c.short) + "'s"} Restoration anchor: ${anc.anchor.done ? 'it stands' : `${anc.anchor.months}/${AMB.anchorMonths} months built`}`]);
  } else if (p.ruin && p.owner === m.id && m.knowledge[p.id] === 2) {
    const a = ambitionOf(state, m.id);
    if (a && a.anchors.length < anchorsNeeded(state)) {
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
    if (a.stage === 'anchors' && a.anchors.filter(x => x.done).length < anchorsNeeded(state)) continue;
    A.push({ i: '⌬', t: `${state.civs[a.civ].short}: ${a.stage === 'running' ? `World Engine running ${a.hold}/${AMB.holdMonths}` : 'building the World Engine'}`, a: 'screen', arg: { id: 'ambition' }, tone: 'bad' });
  }
  const mine = ambitionOf(state, m.id);
  if (mine && mine.stalled) A.push({ i: '⌬', t: `Restoration stalled: ${mine.stalled}`, a: 'screen', arg: { id: 'ambition' }, tone: 'bad' });
  if (mine && mine.stage === 'anchors' && !whyNotHeart(state, m) && !mine.heart) A.push({ i: '⌬', t: 'The anchors stand: begin the heart', a: 'screen', arg: { id: 'ambition' }, tone: 'good' });
  if (!mine && !whyNotProclaim(state, m)) A.push({ i: '⌬', t: 'You can proclaim the Great Restoration', a: 'screen', arg: { id: 'ambition' }, tone: 'good' });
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
  for (const a of knownAmbitions(state, m)) if (a.stage === 'running' && !disruption(state, a)) out.push(`${state.civs[a.civ].short}'s World Engine is running`);
  const c = state.crisis;
  if (crisisActive(state) && c.stage === 'spreading' && c.provs.some(id => state.provinces[id].owner === m.id && state.provinces[id].settlement)) out.push('The Weeping Forest is in your towns');
  return out;
}

// ------------------------------------------------------------------ the closing screen
export function endingView(state, e) {
  const m = state.civs[state.playerCiv];
  let title, text, cls;
  if (e.why === 'restoration' && e.kind === 'victory') {
    title = 'Victory'; cls = 'good';
    text = `<p class="lore">${esc(m.name)} completed ${AMB.label}. Under ${m.ruler ? esc(m.ruler) : 'your rule'}, the engines of the old world turn again for the first time since the Sundering. The age is yours.</p>`;
    if (e.winners.length > 1) text += `<p>The victory is shared with ${e.winners.filter(id => id !== m.id).map(id => esc(state.civs[id].short)).join(' and ')}, who completed it in the same month.</p>`;
  } else if (e.why === 'restoration') {
    title = 'Defeat'; cls = 'bad';
    text = `<p class="lore">${e.winners.map(id => esc(state.civs[id].name)).join(' and ')} completed ${AMB.label}. Their Engine turns, and the age belongs to them. ${esc(m.name)} endures, but it will not be remembered as the realm that remade the world.</p>`;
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
