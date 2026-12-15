// LIS-01 · The foreign courts as you can know them, and (for testing) every court's mind laid open.
import { courtView, debugView, values, VALUES, VALUE_KEYS, TRAITS, AGENDAS, MEMORY, ensureMind, mindOf, intelLevel, skillOf, agendaView, archetypesOf } from '../sim/mind.js';
import { opinionOf } from '../sim/diplo.js';
import { formatDate } from '../sim/sim.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chip = (civ) => `<span class="chip owner" style="background:${civ.color}">${esc(civ.short)}</span>`;
const bar = (frac, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%"></i></div>`;
const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
const LEVEL = {
  confirmed: ['Confirmed', 'A fresh report from your agents, or an ally\'s open council: what you see is so.'],
  estimated: ['Estimated', 'What envoys and a shared border tell: the broad shape is right, the numbers rounded.'],
  rumoured: ['Rumoured', 'Travellers\' tales: you know the ruler\'s name and little else. Send envoys or agents.'],
  unknown: ['Unknown', 'You have not met this court.'],
};
function valueWord(k, v) { const V = VALUES[k]; return v >= 65 ? V.hi : v <= 35 ? V.lo : null; }

// One court's card: what kind of court it is, who rules it, what it wants (with intelligence), how it sees you.
export function courtCard(state, m, c) {
  const theirOp = opinionOf(state, c, m);
  const v = courtView(state, m, c, theirOp);
  if (!v) return '';
  const [lvl, lvlTip] = LEVEL[v.level];
  let h = `<div class="card"><div class="row">${chip(c)}<b>${esc(c.name)}</b><span class="chip" data-tip="${esc(lvlTip)}">${lvl}</span></div>`;
  if (v.level === 'unknown') return h + `<p class="small muted">${esc(v.assessment)}</p></div>`;
  h += '<dl class="kv">';
  if (v.archetypes.length) h += `<dt>Character</dt><dd>${v.archetypes.map(a => esc(a.label)).join(' · ')}</dd>`;
  h += `<dt>Ruler</dt><dd>${esc(c.ruler || 'The ruler')}${v.traits.length ? ': ' + v.traits.map(t => `<span class="chip" data-tip="${esc(t.desc)}">${esc(t.label)}</span>`).join(' ') : ''}</dd>`;
  if (v.values) {
    const words = VALUE_KEYS.map(k => valueWord(k, v.values[k])).filter(Boolean);
    h += `<dt>Known interests</dt><dd>${words.length ? esc(words.join(', ')) : 'nothing out of the ordinary'}</dd>`;
  } else h += `<dt>Known interests</dt><dd class="muted">Hidden: you need envoys or agents</dd>`;
  if (v.agenda) h += `<dt>Its plan</dt><dd><b>${esc(v.agenda.label)}</b> ${bar(v.agenda.progress)}<span class="small">${v.agenda.goals.map(g => `${esc(g.text)} (${Math.max(0, g.have)}/${g.need})`).join(' · ')}<br>In the way: ${esc(v.agenda.obstacle)}. Its answer: ${esc(v.agenda.response)}.</span></dd>`;
  else if (v.agendaHint) h += `<dt>Its plan</dt><dd>Envoys say: <i>${esc(v.agendaHint)}</i> <span class="small muted">(agents would learn more)</span></dd>`;
  if (v.culture.length) h += `<dt>Its history</dt><dd class="small">${v.culture.map(x => esc(x.text)).join('<br>')}</dd>`;
  if (v.memories.length) h += `<dt>What it remembers of you</dt><dd class="small">${v.memories.map(x => `${esc(x.text)} (${formatDate(x.day)}, ${sign(x.w)})`).join('<br>')}</dd>`;
  h += `<dt>Its opinion of you</dt><dd>${sign(theirOp)}</dd><dt>Its trust in you</dt><dd>${v.trust}</dd>`;
  if (v.threat != null) h += `<dt>Its strength, as you see it</dt><dd>${v.threat.toFixed(1)}× yours${v.level !== 'confirmed' ? ' <span class="small muted">(an estimate)</span>' : ''}</dd>`;
  if (v.relations.length) h += `<dt>It sees you as</dt><dd>${v.relations.map(r => `<span class="chip">${esc(r)}</span>`).join(' ')}</dd>`;
  if (v.debate) h += `<dt>Its council</dt><dd>${esc(v.debate)}</dd>`;
  h += `<dt>Assessment</dt><dd>${esc(v.assessment)}</dd></dl></div>`;
  return h;
}

export function courtsPanel(state) {
  const m = state.civs[state.playerCiv];
  let h = `<h2>Foreign courts</h2><p class="small muted">Every court plays its own campaign: its people's character, its ruler's nature, a long plan, and a memory of what others did to it. What you see depends on what you know: envoys give estimates, agents and allies give the truth.</p>`;
  for (const c of state.civs) if (c !== m && !c.fallen) { ensureMind(state, c); h += courtCard(state, m, c); }
  // our own court, as the others are told of it
  const mine = mindOf(m);
  if (mine) {
    h += `<h3>Your own court</h3><div class="card"><dl class="kv"><dt>Your people</dt><dd>${archetypesOf(m, 2).map(a => esc(a.label)).join(' · ')}</dd>
      <dt>Your ruler</dt><dd>${mine.traits.map(t => `<span class="chip" data-tip="${esc(TRAITS[t].desc)}">${esc(TRAITS[t].label)}</span>`).join(' ')}</dd></dl>
      <p class="small muted">Other courts read your realm the same way: through envoys, spies and what you have done to them.</p></div>`;
  }
  return h;
}

// For testing and balancing: every court's mind, plan, memories and recent choices.
export function mindDebugPanel(state) {
  let h = `<h2>AI minds (debug)</h2><p class="small muted">Courts' skill: ${esc(skillOf(state))}. This view shows what no court could know of another.</p>`;
  for (const d of debugView(state)) {
    const c = state.civs[d.id];
    h += `<div class="card"><div class="row">${chip(c)}<b>${esc(d.short)}</b>${d.ai ? '' : '<span class="chip">player</span>'}<span class="small">${d.archetypes.map(a => `${esc(a.label)} ${a.s}`).join(' · ')}</span></div>
      <table class="small"><tr>${VALUE_KEYS.map(k => `<th title="${esc(VALUES[k].label)}">${esc(VALUES[k].label.slice(0, 5))}</th>`).join('')}</tr>
      <tr>${VALUE_KEYS.map(k => `<td title="base ${d.base[k]}, drift ${d.drift[k] || 0}">${d.values[k]}</td>`).join('')}</tr></table>
      <dl class="kv"><dt>Traits</dt><dd>${d.traits.map(t => esc(TRAITS[t].label)).join(', ')}</dd>
      <dt>Agenda</dt><dd>${d.agenda ? `${esc(d.agenda.label)} ${Math.round(d.agenda.progress * 100)}% · ${esc(d.agenda.why || '')} · revised ${d.agenda.revised}× · obstacle: ${esc(d.agenda.obstacle)}` : '—'}</dd>
      <dt>Utilities</dt><dd>${d.util.map(u => `${esc(AGENDAS[u.k].label)} ${u.u}`).join(' · ')}</dd>
      <dt>War lean</dt><dd>edge ×${d.lean.mult.toFixed(2)}, chance ×${d.lean.chance.toFixed(2)}</dd>
      <dt>Diplomacy</dt><dd>alliance −${d.diplo.ally}, pact −${d.diplo.nap}, trade ×${d.diplo.trade.toFixed(2)} · expedition reserve ${d.reserve}</dd>
      <dt>Council</dt><dd>${esc(d.debate.text || '—')} ${d.debate.voices.map(x => `${esc(x.name)} (${x.side}, ${x.inf})`).join(', ')}</dd>
      <dt>Memories</dt><dd>${d.mem.map(x => `${esc(MEMORY[x.kind].label)}${x.who != null ? ` (${esc(state.civs[x.who]?.short || '?')})` : ''} ${x.w}`).join(' · ') || '—'}</dd>
      <dt>Culture</dt><dd>${d.culture.map(x => esc(x.text)).join('<br>') || '—'}</dd>
      <dt>Stances</dt><dd>${d.stances.map(s => `${esc(s.who)}: ${esc(s.kind)}`).join(' · ') || '—'}</dd>
      <dt>Thoughts</dt><dd class="small">${d.log.map(x => `${formatDate(x.day)}: ${esc(x.text)}`).join('<br>') || '—'}</dd>
      <dt>Recent acts</dt><dd class="small">${d.aiLog.map(x => `${formatDate(x.day)}: ${esc(x.text)}`).join('<br>') || '—'}</dd></dl></div>`;
  }
  return h;
}
void values; void intelLevel; void agendaView;
