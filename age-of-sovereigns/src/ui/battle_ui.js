// The Live Battle Inspector (GDD v1.7, ch. 31) and the pre-battle assessment (ch. 16).
//
// The inspector shows what the simulation is doing, never more than the realm knows: both sides'
// strength, morale and (own) supply, the battlefield and its frontage, the momentum, the decisive
// factors in plain words and the latest events; a schematic of the three sections with front and
// support lines and reserves; and tabs for formations (what each fights, and why it is or is not
// attacking), the damage by channel (dealt, resisted, absorbed), the conditions (cohesion,
// stamina, formation, detection, ground), logistics (supply, stores, ammunition, reinforcements,
// when each side would break) and the full combat log. Enemy information follows the realm's
// intelligence: a force not yet identified is shown only as approximate numbers, or not at all.
import { WAR, TERRAIN } from '../sim/data.js';
import { battleAt, armiesIn, atWar, stepDays, escapeRoutes } from '../sim/war.js';
import { LABELS as CLABELS, SCHOOLS } from '../sim/conditions.js';
import { SECTIONS, momentum, momentumText, decisiveFactors, DETECT, SECTION_STATES, PRESS } from '../sim/battle.js';
import { FORMATIONS, commanderOf, delayRounds } from '../sim/command.js';
import { supplyOf, ATR } from '../sim/attrition.js';
import { CAV_TERRAIN, UNITS, syncMix } from '../sim/units.js';
import { schoolsOf } from '../sim/conditions.js';
import { doctrineOf, DOCTRINE, reserveShare } from '../sim/doctrine.js';
import { has } from '../sim/sim.js';
import { BATTLE, eligible } from '../sim/battle.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');
const bar = (frac, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const SIDE = { att: 'Attackers', def: 'Defenders' };
const TABS = [['overview', 'Overview'], ['formations', 'Formations'], ['damage', 'Damage'], ['conditions', 'Conditions'], ['logistics', 'Logistics'], ['log', 'Combat log']];

export const bui = { prov: null, tab: 'overview' };

// Which side the player stands on, if any, and how well each side is known.
function standing(state, b) {
  const me = state.playerCiv;
  const mine = (b.armies || []).map(id => state.armies.find(a => a.id === id)).filter(a => a && a.civ === me);
  const war = state.wars.find(w => w.id === b.war);
  const side = war ? (war.att.includes(me) ? 'att' : war.def.includes(me) ? 'def' : null) : null;
  const known = (X) => {
    if (side === X) return 'full';
    if (side) { const s = b.det?.[side] || 'identified'; return s === 'identified' || s === 'exposed' ? 'full' : s === 'located' ? 'approx' : 'none'; }
    return (state.civs[me].knowledge[b.prov] || 0) >= 2 ? 'full' : 'approx';
  };
  return { side: mine.length ? side : side, mine, intel: { att: known('att'), def: known('def') } };
}
const about = (n) => (n >= 100 ? `about ${n0(Math.round(n / 100) * 100)}` : 'a few');
const shown = (intel, n) => (intel === 'full' ? n0(n) : intel === 'approx' ? about(n) : 'unknown');

function sideArmies(state, b, X) {
  const war = state.wars.find(w => w.id === b.war);
  return armiesIn(state, b.prov).filter(a => war && war[X].includes(a.civ));
}

export function openBattleFor(pid) { bui.prov = pid; bui.tab = 'overview'; }

export function battleInspector(state) {
  let b = bui.prov != null ? battleAt(state, bui.prov) : null;
  if (!b) {
    // the player's own battle first, then any battle the realm can see
    const me = state.civs[state.playerCiv];
    b = state.battles.find(x => (x.armies || []).some(id => state.armies.find(a => a.id === id)?.civ === me.id))
      || state.battles.find(x => (me.knowledge[x.prov] || 0) > 0) || null;
    if (b) bui.prov = b.prov;
  }
  if (!b) return afterAction(state);
  const p = state.provinces[b.prov];
  const st = standing(state, b);
  let h = `<p class="small muted">${esc(p.name)} · ${esc(TERRAIN[p.terrain].label)} · day ${b.day + 1}, round ${(b.round || 0) % BATTLE.rounds + 1} of ${BATTLE.rounds}${st.side ? ` · you are with the ${SIDE[st.side].toLowerCase()}` : ' · observed from afar'}</p>`;
  h += `<div class="tabs">${TABS.map(([k, l]) => `<button class="${bui.tab === k ? 'on' : ''}" ${act('battleTab', { tab: k })}>${l}</button>`).join('')}</div>`;
  h += orders(state, b, st);
  const fn = { overview, formations, damage, conditions, logistics, log: combatLog }[bui.tab] || overview;
  h += `<div class="insp">${fn(state, b, st)}</div>`;
  return h;
}

// Your orders for the whole field: a fighting withdrawal (after the command delay, no pursuit)
// or an immediate retreat (now, with the rear guard paying), always in reach on every tab.
function orders(state, b, st) {
  if (!st.mine || !st.mine.length) return '';
  const R = WAR.retreatOrder, wd = st.mine.every(a => a.plan === 'withdraw' || a.planOrder?.plan === 'withdraw');
  const allies = st.side && (() => { const war = state.wars.find(w => w.id === b.war); return armiesIn(state, b.prov).some(a => war[st.side].includes(a.civ) && a.civ !== state.playerCiv); })();
  const trapped = st.mine.filter(a => !escapeRoutes(state, a).length);
  const tipW = WAR.plans.withdraw.desc + ' Reaches the line after the command delay.';
  const tipR = `Leave the field now. ${allies ? 'Your allies fight on without you.' : 'The enemy holds the field.'} The enemy rides after your rear guard (${Math.round(R.pursuit * 100)}% of a rout's pursuit, ${Math.round(R.inWithdrawal * 100)}% if already withdrawing); morale −${R.morale}.${trapped.length ? ` WARNING: ${trapped.map(a => a.name).join(', ')} has no way out and would surrender (half its soldiers lost).` : ''}`;
  return `<div class="row battle-orders">
    <button class="btn" ${act('battleWithdraw', { armies: st.mine.map(a => a.id) })} ${wd ? 'disabled' : ''} title="${esc(tipW)}">${wd ? 'Withdrawing…' : 'Fighting withdrawal'}</button>
    <button class="btn btn--retreat" ${act('battleRetreat', { battle: b.id })} title="${esc(tipR)}">⚑ Sound the retreat${trapped.length ? ' (no way out!)' : ''}</button>
  </div>${trapped.length ? `<p class="small down">${esc(trapped.map(a => a.name).join(', '))}: every way out is blocked. Retreating now means surrender.</p>` : ''}`;
}

// ---------------------------------------------------------------- overview
function overview(state, b, st) {
  const p = state.provinces[b.prov];
  let h = '<table class="tbl"><tr><th></th><th>Attackers</th><th>Defenders</th></tr>';
  const row = (l, f) => `<tr><td>${l}</td><td>${f('att')}</td><td>${f('def')}</td></tr>`;
  const now = (X) => sideArmies(state, b, X).reduce((s, a) => s + a.men + a.dead, 0);
  h += row('Realms', X => esc(b.start[X].civs.map(c => state.civs[c].short).join(', ')));
  h += row('Strength', X => `${shown(st.intel[X], now(X))} <span class="muted">of ${shown(st.intel[X], b.start[X].men + b.start[X].dead)}</span>`);
  h += row('Morale', X => st.intel[X] === 'full' ? `${Math.round(b.morale[X])} <span class="muted">(breaks at ${WAR.plans[sideArmies(state, b, X)[0]?.plan || 'hold'].breakAt})</span>${bar(b.morale[X] / 100, b.morale[X] < 35 ? 'warn' : '')}` : 'unknown');
  h += row('Supply', X => {
    if (st.side !== X) return '<span class="muted">unknown</span>';
    const s = sideArmies(state, b, X).map(a => supplyOf(state, a));
    const cap = s.reduce((t, x) => t + x.cap, 0), need = s.reduce((t, x) => t + x.need, 0);
    return cap >= need ? `fed (${n0(cap)} for ${n0(need)})` : `<span class="down">short: ${n0(cap)} for ${n0(need)}</span>`;
  });
  h += row('Commander', X => st.intel[X] === 'full' ? esc(b.cmdNames?.[X] || 'none') : 'unknown');
  h += '</table>';
  const F = WAR.frontage[p.terrain];
  h += `<p class="small"><b>Battlefield:</b> ${esc(TERRAIN[p.terrain].label.toLowerCase())}, frontage ${n0(F)} a side (${n0(F / 3)} a section). ${WAR.defTerrain[p.terrain] > 1 ? `The defenders' ground is worth +${Math.round((WAR.defTerrain[p.terrain] - 1) * 100)}%. ` : ''}${(CAV_TERRAIN[p.terrain] ?? 1) < 1 ? `Horse fights at ×${CAV_TERRAIN[p.terrain]} here.` : 'Open ground for horse.'}</p>`;
  const m = momentum(b);
  h += `<p class="small"><b>Momentum:</b> ${momentumText(m)} <span class="muted">(${m > 0 ? '+' : ''}${m})</span></p><div class="mom"><i style="left:${50 + m / 2}%"></i></div>`;
  const f = decisiveFactors(state, b);
  if (f.length) h += `<p class="small"><b>Decisive factors</b></p><ul class="small">${f.map(x => `<li>${esc(cap(x))}</li>`).join('')}</ul>`;
  h += schematic(state, b, st);
  const ev = (b.log || []).slice(-6).reverse();
  if (ev.length) h += `<p class="small"><b>Latest</b></p><ul class="small">${ev.map(e => `<li><span class="muted">d${Math.floor(e.r / BATTLE.rounds) + 1}·r${e.r % BATTLE.rounds + 1}</span> ${esc(e.t)}</li>`).join('')}</ul>`;
  for (const a of st.mine) {
    h += `<div class="row"><label class="small">${esc(a.name)} plan <select data-act="armyPlan" data-arg='${esc(JSON.stringify({ army: a.id }))}'>${Object.entries(WAR.plans).map(([k, P]) => `<option value="${k}" ${a.plan === k ? 'selected' : ''}>${P.label}</option>`).join('')}</select></label></div>`;
    if (a.planOrder) h += `<p class="small down">Ordered: ${esc(WAR.plans[a.planOrder.plan].label)}, reaching the line at round ${a.planOrder.due} (now ${b.round}). Pausing does not shorten the delay.</p>`;
    else h += `<p class="small muted">A new plan reaches the line after ${delayRounds(commanderOf(state, a))} round(s); sections that change role lose 5 cohesion.</p>`;
  }
  return h;
}

// The three sections, front and support lines and reserves, as formation counters.
function schematic(state, b, st) {
  const v = b.view;
  if (!v || !b.sec) return '';
  const W = 600, colW = W / 3;
  const rowsY = { def: { reserve: 14, support: 52, front: 92 }, att: { front: 168, support: 208, reserve: 246 } };
  let s = `<svg class="schem" viewBox="0 0 ${W} 272" role="img" aria-label="Battle lines">`;
  const counter = (x, y, w, label, sub, cls) => `<g class="${cls}"><rect x="${x}" y="${y}" width="${w}" height="30" rx="3"/><text x="${x + w / 2}" y="${y + 13}">${esc(label)}</text><text class="s" x="${x + w / 2}" y="${y + 25}">${esc(sub)}</text></g>`;
  for (const X of ['att', 'def']) {
    const V = v[X], C = b.sec[X], intel = st.intel[X], Y = rowsY[X];
    if (!V) continue;
    if (intel === 'none') { s += counter(20, Y.front, W - 40, 'An unknown force', 'not yet found', `side-${X} unk`); continue; }
    for (let i = 0; i < 3; i++) {
      const rows = V.rows.filter(r => r.sec[i] > 0);
      const x = i * colW + 6;
      if (C.broken[i]) { s += counter(x, Y.front, colW - 12, `${SECTIONS[i]}: broken`, 'the line is open', `side-${X} broken`); continue; }
      if (!rows.length) { s += `<text class="s muted" x="${x + colW / 2 - 6}" y="${Y.front + 18}">—</text>`; continue; }
      const n = rows.reduce((t, r) => t + r.sec[i], 0);
      const lab = intel === 'full' ? rows.map(r => r.label.split(' ')[0]).join(', ') : SECTIONS[i];
      const form = FORMATIONS[C.form?.[i]]?.label || 'Line';
      const st8 = C.state?.[i] || 'contested';
      s += counter(x, Y.front, colW - 12, lab, intel === 'full' ? `${n0(n)} · ${form} · ${st8}` : about(n), `side-${X}${st8 === 'breached' ? ' broken' : ''}`);
    }
    const sup = V.rows.filter(r => r.line === 'support' && r.n > 0);
    if (sup.length) s += counter(colW / 2, Y.support, W - colW, `Support: ${intel === 'full' ? sup.map(r => r.k === 'guns' ? `${r.n} guns` : `${n0(r.n)} ${r.label.toLowerCase()}`).join(', ') : 'missile troops'}`, intel === 'full' ? (sup.some(r => r.dealt > 0) ? 'shooting' : 'waiting') : '', `side-${X} sup`);
    const res = V.rows.reduce((t, r) => t + r.reserve, 0);
    if (res > 0) s += counter(colW, Y.reserve, colW, 'Reserve', intel === 'full' ? n0(res) : about(res), `side-${X} res`);
  }
  // engagement lines between the fronts
  for (let i = 0; i < 3; i++) {
    const a = v.att?.rows.some(r => r.sec[i] > 0) && !b.sec.att.broken[i], d = v.def?.rows.some(r => r.sec[i] > 0) && !b.sec.def.broken[i];
    const x = i * colW + colW / 2;
    if (a && d) s += `<line class="eng" x1="${x}" y1="122" x2="${x}" y2="168"/>`;
    else if (a && !d) s += `<line class="eng thru" x1="${x}" y1="168" x2="${i === 1 ? x : W / 2}" y2="${b.sec.def.broken[i] ? 82 : 122}"/>`;
    else if (d && !a) s += `<line class="eng thru" x1="${x}" y1="122" x2="${i === 1 ? x : W / 2}" y2="${b.sec.att.broken[i] ? 208 : 168}"/>`;
  }
  return s + '</svg>';
}

// ---------------------------------------------------------------- formations
function formations(state, b, st) {
  const v = b.view;
  if (!v) return '<p class="small muted">The armies are still deploying.</p>';
  let h = '';
  for (const X of ['att', 'def']) {
    const intel = st.intel[X];
    h += `<h3>${SIDE[X]}</h3>`;
    if (intel === 'none') { h += '<p class="small muted">Not yet found: nothing is known of its formations.</p>'; continue; }
    if (intel === 'approx') { h += `<p class="small muted">Located but not identified: ${about(v[X].rows.reduce((t, r) => t + r.n, 0))} soldiers; formations unknown.</p>`; continue; }
    h += '<table class="tbl small"><tr><th>Formation</th><th>Where</th><th>Soldiers</th><th>Last round</th><th>Doing</th></tr>';
    for (const r of v[X].rows) {
      const where = r.line === 'support' ? 'support line' : [...r.sec.map((n, i) => n > 0 ? `${SECTIONS[i]} ${n0(n)}` : null).filter(Boolean), r.reserve > 0 ? `reserve ${n0(r.reserve)}` : null].filter(Boolean).join(', ');
      const integ = r.k === 'guns' ? 'batteries' : `integrity ${BATTLE.integrity[r.size] || 100}`;
      h += `<tr><td><b>${esc(r.label)}</b><br><span class="muted">${integ}</span></td><td>${esc(where)}</td><td>${n0(r.n)}</td><td>dealt ${n0(r.dealt)} (${r.kills} down)<br><span class="muted">lost ${r.taken}</span></td><td>${esc(cap(r.why))}${r.target ? `<br><span class="muted">→ ${esc(r.target)}</span>` : ''}</td></tr>`;
    }
    h += '</table>';
  }
  return h;
}

// ---------------------------------------------------------------- damage by channel
function damage(state, b, st) {
  const v = b.view;
  if (!v) return '<p class="small muted">No blows struck yet.</p>';
  let h = '<p class="small muted">Damage in integrity points (a soldier 100, a rider 300). Resisted: turned aside by armour, shields and resistances. Absorbed: by battle mages\' barriers.</p>';
  for (const X of ['att', 'def']) {
    const Y = X === 'att' ? 'def' : 'att';
    h += `<h3>${SIDE[X]} — dealt</h3>`;
    if (st.intel[Y] !== 'full' && st.intel[X] !== 'full') { h += '<p class="small muted">Unknown.</p>'; continue; }
    const last = v[X].dealt, res = v[Y].resisted, tot = b.tot?.[X]?.ch || {}, totRes = b.tot?.[Y]?.res || {};
    const ch = [...new Set([...Object.keys(last), ...Object.keys(tot)])];
    if (!ch.length) { h += '<p class="small muted">Nothing yet.</p>'; continue; }
    h += `<table class="tbl small"><tr><th>Channel</th><th>Last round</th><th>Resisted</th><th>Whole battle</th><th>Resisted</th></tr>${ch.map(c => `<tr><td>${esc(c)}</td><td>${n0(last[c] || 0)}</td><td>${n0(res[c] || 0)}</td><td>${n0(tot[c] || 0)}</td><td>${n0(totRes[c] || 0)}</td></tr>`).join('')}</table>`;
    if ((b.tot?.[Y]?.absorbed || 0) > 0) h += `<p class="small">Barriers absorbed ${n0(b.tot[Y].absorbed)} of it.</p>`;
    if ((b.tot?.[X]?.wasted || 0) > 0) h += `<p class="small">${n0(b.tot[X].wasted)} more was wasted: blows heavier than their pattern could use (a lance kills one man however hard it strikes; a blast reaches only those in it).</p>`;
  }
  return h;
}

// ---------------------------------------------------------------- conditions
const condText = (c) => {
  if (!c) return '—';
  const on = Object.keys(CLABELS).filter(k => c[k]);
  return on.length ? on.map(k => `<span class="chip" title="${esc(CDESC[k])}">${esc(CLABELS[k])}</span>`).join(' ') : '—';
};
const CDESC = { wet: 'Lightning conducts (×1.5); fire cannot take hold; frost freezes it at once.', burning: 'Loses 0.6% a round and 2 cohesion; frost puts it out.', chilled: 'Its blows ×0.85; chilled again it freezes.', frozen: 'Brittle: blunt blows ×1.5; fire thaws it.', corroded: 'Armour ×0.6 for the rest of the battle.', exposed: 'Breached or flanked: 15% easier to hit.' };
function conditions(state, b, st) {
  const p = state.provinces[b.prov];
  let h = '';
  for (const X of ['att', 'def']) {
    h += `<h3>${SIDE[X]}</h3>`;
    if (st.intel[X] !== 'full' || !b.sec) { h += '<p class="small muted">Unknown.</p>'; continue; }
    const C = b.sec[X];
    h += '<table class="tbl small"><tr><th>Section</th><th>State</th><th>Formation</th><th>Cohesion</th><th>Disorder</th><th>Suppression</th><th>Stamina</th><th>Conditions</th></tr>';
    for (let i = 0; i < 3; i++) {
      const F = FORMATIONS[C.form?.[i]] || FORMATIONS.line;
      const S = C.state?.[i] || (C.broken[i] ? 'collapsed' : 'contested');
      const pr = (v) => (C.broken[i] || v == null ? '—' : `${Math.round(v)}${bar(v / 100, v >= 50 ? 'warn' : '')}`);
      h += `<tr><td>${cap(SECTIONS[i])}</td><td title="${esc(SECTION_STATES[S] || '')}" class="${S === 'breached' || S === 'collapsed' ? 'down' : S === 'secure' ? 'good' : ''}">${esc(S)}${C.reform?.[i] ? ' (reserves coming)' : ''}</td><td title="${esc(F.desc)}">${esc(F.label)}</td><td>${C.broken[i] ? '<span class="down">broken</span>' : `${Math.round(C.coh[i])} / ${C.max}${bar(C.coh[i] / Math.max(1, C.max), C.coh[i] <= 25 ? 'warn' : '')}`}</td><td>${pr(C.dis?.[i])}</td><td>${pr(C.sup?.[i])}</td><td>${C.stam ? `${Math.round(C.stam[i])}${bar(C.stam[i] / 100)}` : '—'}</td><td>${condText(b.cond?.[X]?.[i])}</td></tr>`;
    }
    if (b.school?.[X]) h += `<p class="small">Battle mages: ${esc(SCHOOLS[b.school[X]].label)} magic, chosen for what the enemy line has become.</p>`;
    h += `</table><p class="small muted">Support line: ${esc((FORMATIONS[C.sform] || FORMATIONS.line).label)}. Sections go secure → contested → pressured → breached → collapsed. Disorder (shock: charges, flanks) and suppression (missile fire) take up to ${Math.round(PRESS.disOut * 100)}% and ${Math.round(PRESS.supOut * 100)}% off a section's blows and wear its bracing; a breached section lets ${Math.round(PRESS.leak * 100)}% of the enemy's blows through to the support line; a broken one breaks at cohesion ${BATTLE.cohBreak} and needs ${PRESS.reform} rounds for reserves to close it.</p>`;
  }
  h += '<h3>Ground and effects</h3><ul class="small">';
  h += `<li>${esc(TERRAIN[p.terrain].label)}: frontage ${n0(WAR.frontage[p.terrain])}, defenders ×${WAR.defTerrain[p.terrain]}, horse ×${CAV_TERRAIN[p.terrain] ?? 1}, guns ×${WAR.gunTerrain[p.terrain]}, concealment ${DETECT.conceal[p.terrain] || 0}.</li>`;
  if (b.det) h += `<li>Detection at the start: the attackers saw the enemy as <b>${esc(b.det0?.att || b.det.att)}</b>, the defenders as <b>${esc(b.det0?.def || b.det.def)}</b>${st.side ? '' : ''}.</li>`;
  for (const t of b.notes.filter(t => /Consecration|living woods|ambush|silent|burning|formed up|command delay|charge|breached|suppressed/.test(t))) h += `<li>${esc(t)}</li>`;
  return h + '</ul>';
}

// ---------------------------------------------------------------- logistics
function logistics(state, b, st) {
  let h = '';
  const p = state.provinces[b.prov];
  for (const X of ['att', 'def']) {
    h += `<h3>${SIDE[X]}</h3>`;
    const arm = sideArmies(state, b, X);
    const plan = arm[0]?.plan || 'hold';
    if (st.side !== X) {
      h += `<p class="small muted">${st.intel[X] === 'full' ? `Plan as seen: ${esc(WAR.plans[plan].label.toLowerCase())}; it would break at morale ${WAR.plans[plan].breakAt} (now ${Math.round(b.morale[X])}).` : 'Their supply and intentions are unknown.'}</p>`;
      continue;
    }
    h += '<ul class="small">';
    for (const a of arm) {
      const s = supplyOf(state, a);
      h += `<li><b>${esc(a.name)}</b>: supply ${n0(s.cap)} for ${n0(s.need)}${s.share > 0 ? ` <span class="down">(short ${Math.round(s.share * 100)}%)</span>` : ''}, stores for ${Math.round(s.stores)} of ${ATR.stores} days${a.guns ? `, ${a.guns} batter${a.guns > 1 ? 'ies' : 'y'}${a.silent ? ' <span class="down">silent: no coal</span>' : ''}` : ''}.</li>`;
    }
    const full = Math.max(0, BATTLE.ammoRounds - (b.round || 0));
    h += `<li>Ammunition: ${full > 0 ? `${full} round${full > 1 ? 's' : ''} of full volleys left` : 'spent: volleys at half rate'}.</li>`;
    h += `<li>Breaks at morale ${WAR.plans[plan].breakAt} (${esc(WAR.plans[plan].label.toLowerCase())}); now ${Math.round(b.morale[X])}. A broken section costs ${BATTLE.breakShock} morale${b.cmdNames?.[X] ? ', less under a steady commander' : ''}.</li>`;
    // reinforcements on the way
    const war = state.wars.find(w => w.id === b.war);
    const coming = state.armies.filter(a => war && war[X].includes(a.civ) && a.prov !== b.prov && a.path?.length && a.path[a.path.length - 1] === b.prov);
    for (const a of coming) {
      let d = a.daysLeft || 0, q = a.prov;
      for (const n of a.path.slice(1)) { d += stepDays(state, a, n, q); q = n; }
      h += `<li>Coming: ${esc(a.name)} with ${n0(a.men)}, about ${d} days away.</li>`;
    }
    if (!coming.length) h += '<li>No reinforcements on the way.</li>';
    h += '</ul>';
  }
  void p;
  return h;
}

// ---------------------------------------------------------------- combat log
function combatLog(state, b) {
  const ev = (b.log || []).slice().reverse();
  if (!ev.length) return '<p class="small muted">Nothing yet.</p>';
  return `<ul class="small">${ev.map(e => `<li><span class="muted">day ${Math.floor(e.r / BATTLE.rounds) + 1}, round ${e.r % BATTLE.rounds + 1}</span> · ${esc(e.t)}</li>`).join('')}</ul>`;
}

// When no battle is raging: the last report the realm received.
function afterAction(state) {
  const me = state.playerCiv;
  const recs = state.wars.filter(w => w.att.includes(me) || w.def.includes(me)).flatMap(w => w.battles.map(r => ({ r, w }))).sort((x, y) => y.r.day - x.r.day);
  if (!recs.length) return '<p class="small muted">No battle is being fought that your realm can see, and your armies have fought none.</p>';
  const { r } = recs[0];
  const p = state.provinces[r.prov];
  let h = `<p class="small muted">No battle is raging. The last report: the battle of ${esc(p.name)}.</p>`;
  h += `<p class="small">${r.winner ? `${SIDE[r.winner]} won` : 'No victor'} after ${r.days} day${r.days === 1 ? '' : 's'}: ${esc(r.why)}. Losses: attackers ${n0(r.lost.att.men + r.lost.att.dead)}, defenders ${n0(r.lost.def.men + r.lost.def.dead)}.</p>`;
  if (r.line) h += `<p class="small muted">The lines at the end — attackers: ${esc(r.line.att)}; defenders: ${esc(r.line.def)}.</p>`;
  if (r.cmd && (r.cmd.att || r.cmd.def)) h += `<p class="small muted">Commanders: ${esc(r.cmd.att || 'none')} against ${esc(r.cmd.def || 'none')}.</p>`;
  h += `<ul class="small">${r.notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  return h;
}

// ---------------------------------------------------------------- pre-battle assessment
// Built only from what the realm knows: numbers it can see, what its army can and cannot harm,
// the ground and its frontage, the supply outlook there, and whether to scout first.
// v1.8: what the systems of the battle mean for this fight, said before it is fought.
export function matchup(state, m, a, foes, p) {
  const out = [];
  const share = (mix, fn) => { const t = Object.values(mix).reduce((x, n) => x + n, 0) || 1; return Object.entries(mix).reduce((x, [k, n]) => x + (UNITS[k] && fn(UNITS[k], k) ? n : 0), 0) / t; };
  const ours = syncMix(state, a), theirs = {};
  for (const f of foes) for (const [k, n] of Object.entries(syncMix(state, f))) theirs[k] = (theirs[k] || 0) + n;
  const lbl = (mix, fn) => Object.keys(mix).filter(k => UNITS[k] && fn(UNITS[k])).map(k => UNITS[k].label.toLowerCase()).join(' and ');
  const charge = (U) => (U.charge || 0) >= 1, braced = (U) => (U.brace || 0) >= 0.8, missile = (U) => !!U.ranged && U.role === 'support';
  if (share(ours, charge) >= 0.1 && share(theirs, braced) >= 0.25)
    out.push(`Their ${lbl(theirs, braced)} will break a charge of your ${lbl(ours, charge)} on braced reach. ${share(ours, missile) >= 0.15 ? 'Your missiles can suppress them first: suppression weakens bracing.' : 'Missile troops to suppress them first would weaken their bracing.'}`);
  if (share(theirs, charge) >= 0.1 && share(ours, braced) < 0.25)
    out.push(`Their ${lbl(theirs, charge)} will charge your line. ${has(m, 'drill_regulations') ? 'Pikes or halberds would meet it; your commanders may form a square.' : 'Braced polearms would stop it (Drill regulations brings pikes and the square).'}`);
  const arm = Object.entries(theirs).reduce((x, [k, n]) => x + (UNITS[k]?.armour || 0) * n, 0) / Math.max(1, Object.values(theirs).reduce((x, n) => x + n, 0));
  const pen = Object.entries(ours).reduce((x, [k, n]) => x + ((UNITS[k]?.ranged || UNITS[k]?.melee)?.pen || 0) * n, 0) / Math.max(1, a.men);
  if (arm >= 0.35 && pen < 0.3) out.push(`Their armour (${Math.round(arm * 100)}%) will turn many of your blows: crossbows, halberds or battle mages pierce it.`);
  if (ours.battle_mages) {
    const sch = schoolsOf(m), wet = p.terrain === 'marsh' || !!p.river;
    if (wet && sch.includes('frost')) out.push('The ground is wet: your battle mages can freeze the enemy line, leaving it brittle to blunt blows.');
    else if (wet && sch.includes('storm')) out.push('The ground is wet: your battle mages\' lightning will conduct through the enemy line.');
    else if (wet) out.push('The ground is wet: fire will not take hold here. Frost (Arcane theory) or storm magic (Warding circles) would.');
    else if (p.terrain === 'forest') out.push('In the woods your battle mages\' fire can set the enemy alight and spread from section to section.');
    if (arm >= 0.35 && sch.includes('acid')) out.push('Against their armour your battle mages can use corrosion to strip it.');
  }
  if (theirs.battle_mages || Object.keys(theirs).some(k => UNITS[k]?.ranged?.area)) out.push('They have area fire (battle mages or engines): it is deadly to a dense line; a commander who reads the field orders loose order.');
  const d = doctrineOf(m);
  out.push(`Your doctrine: ${d.aggression >= DOCTRINE.assaultAt ? 'assault when their line breaks' : d.aggression <= DOCTRINE.withdrawAt ? 'withdraw a losing army in good order' : 'hold to the plan'}; give up the field near morale ${d.retreat}${reserveShare(m) ? `; ${Math.round(reserveShare(m) * 100)}% held in reserve` : ''}.`);
  return out;
}

export function assessment(state, a, pid) {
  const m = state.civs[a.civ];
  const p = state.provinces[pid];
  const lines = [];
  const know = m.knowledge[pid] || 0;
  const foes = armiesIn(state, pid).filter(x => atWar(state, x.civ, m.id));
  const mine = a.men + a.dead;
  if (!know) lines.push('Nothing is known of this land: send scouts or surveyors first.');
  else if (!foes.length) lines.push(p.settlement && p.owner !== null && atWar(state, p.owner, m.id) ? `No field army is known there; ${p.name} itself would have to be besieged.` : 'No enemy army is known there.');
  else {
    const n = foes.reduce((s, x) => s + x.men + x.dead, 0);
    const seen = know >= 2 ? n0(n) : about(n);
    const ratio = mine / Math.max(1, n);
    lines.push(`Your ${n0(mine)} against ${seen} (${foes.map(x => esc(x.name)).join(', ')}): ${ratio >= 1.5 ? 'you outnumber them well' : ratio >= 1.05 ? 'you have the larger force' : ratio >= 0.8 ? 'close to even' : 'you are outnumbered'}.`);
    // engagement capability: can our attacks reach and harm what we know of?
    syncMix(state, a);
    const ours = Object.keys(a.mix).map(k => UNITS[k]).filter(Boolean);
    const theirs = know >= 2 ? [...new Set(foes.flatMap(x => Object.keys(syncMix(state, x))))].map(k => UNITS[k]).filter(Boolean) : [];
    const cannot = theirs.filter(T => !ours.some(U => [U.melee, U.ranged].filter(Boolean).some(atk => !eligible(atk, T, {}))));
    lines.push(cannot.length ? `Your army has no way to harm: ${cannot.map(T => T.label.toLowerCase()).join(', ')}.` : know >= 2 ? 'Your army can harm every enemy formation it knows of.' : 'Their formations are not yet identified.');
    if (know >= 2) lines.push(...matchup(state, m, a, foes, p));
  }
  const F = WAR.frontage[p.terrain];
  const share = Math.min(1, F / Math.max(1, mine));
  lines.push(`${TERRAIN[p.terrain].label}: ${n0(F)} can fight at once${share < 1 ? `, ${Math.round(share * 100)}% of your army; the rest wait in reserve` : ''}.${WAR.defTerrain[p.terrain] > 1 ? ` A defender holding it gains +${Math.round((WAR.defTerrain[p.terrain] - 1) * 100)}%.` : ''}${(CAV_TERRAIN[p.terrain] ?? 1) < 1 && Object.keys(a.mix || {}).some(k => UNITS[k]?.mounted) ? ` Your horse fights at ×${CAV_TERRAIN[p.terrain]}.` : ''}`);
  const s = supplyOf(state, { ...a, prov: pid });
  lines.push(s.share > 0 ? `Supply there: ${n0(s.cap)} for ${n0(s.need)}, short ${Math.round(s.share * 100)}%; your stores last ${Math.round(a.stores ?? ATR.stores)} days, then the army wears down.` : `Supply there: ${n0(s.cap)} for ${n0(s.need)}, enough${s.connected ? '' : ', from the land alone'}.`);
  const light = Object.entries(a.mix || {}).reduce((t, [k, n]) => t + (k === 'light_horse' ? n : 0), 0) / Math.max(1, a.men);
  const ranger = (commanderOf(state, a)?.prof?.ranger || 0) >= 6;
  if ((DETECT.conceal[p.terrain] || 0) >= 25 && light < 0.1 && !ranger) lines.push(`${TERRAIN[p.terrain].label} can hide a force: light horse or a ranger commander would scout it before you commit.`);
  return lines;
}
