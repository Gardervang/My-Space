// The world's ages: where the world stands, the signs of the next age and how far they have spread,
// the window in which it can begin, and the omens of what may end it (GDD: the five ages).
import { AGES, epochProgress, currentAge, ageWindow, breadthNeed } from '../sim/ages.js';
import { RECK, DANGERS, dangerView, whyNotVigil, pressureSources, WORLD_CRISIS, worldCrisis, crisisLive, whyNotReckon, riteLabel, COVENANT, whyNotCovenant, coalitionBonus } from '../sim/reckoning.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const yearOf = (day) => Math.floor(day / 365) + 1;
const NUM = ['', 'I', 'II', 'III', 'IV', 'V'];
// a painting for each age (assets/ages/age_N.webp)
export const ageImage = (n) => (n >= 1 && n <= 5 ? `assets/ages/age_${n}.webp` : null);
export function dawnView(n) {
  const A = AGES[n];
  return { image: ageImage(n), eyebrow: `${NUM[n]} · ${A.genre} · a new age`, title: `The ${A.name}`, question: A.question, text: `${A.theme}: ${A.text}` };
}

export function worldPanel(state) {
  const m = state.civs[state.playerCiv];
  const n = currentAge(state), A = AGES[n];
  const began = (state.ageBegan || {})[n] ?? 0;
  const cause = (state.ageCause || {})[n];
  let h = legacyBlock(state, m) + crisisBlock(state, m);
  h += `<div class="card agecard">${ageImage(n) ? `<img class="agecard__img" src="${ageImage(n)}" alt="" onerror="this.remove()">` : ''}<p class="eyebrow">${NUM[n]} · ${esc(A.genre)}</p><h3 class="agecard__name">The ${esc(A.name)}</h3>
    <p><i>${esc(A.question)}</i> · ${esc(A.theme)}</p>
    <p class="small">${esc(A.text[0].toUpperCase() + A.text.slice(1))}</p>
    <p class="small muted">Since year ${yearOf(began)}${n > 1 ? (cause === 'time' ? ', when long years carried the world on' : ', when its signs had spread across the world') : ''}.</p></div>`;
  // the five ages as a line
  h += '<ol class="ages">' + [1, 2, 3, 4, 5].map(k => {
    const b = (state.ageBegan || {})[k];
    const w = k > 1 ? ageWindow(state, k) : null;
    const when = b != null ? `from year ${yearOf(b)}` : `years ${w.floor}–${w.deadline}`;
    return `<li class="${k === n ? 'now' : k < n ? 'past' : ''}"><b>${NUM[k]}</b> ${esc(AGES[k].name.replace('Age of ', ''))}<span class="small muted">${esc(AGES[k].genre)} · ${when}</span></li>`;
  }).join('') + '</ol>';
  // the signs of the next age
  const pr = epochProgress(state);
  if (pr) {
    const N = AGES[pr.age];
    h += `<h3>Signs of the ${esc(N.name)}</h3>`;
    h += pr.age === 5
      ? `<p class="small">The last age has no signs to gather. It begins when a Grand Ambition is set in motion or a hidden danger breaks through, or by year <b>${pr.deadline}</b> at the latest.</p>`
      : `<p class="small">${pr.need} of ${pr.milestones.length} signs begin it. A sign counts when it has spread: <b>${breadthNeed(state)}</b> realms must share it, so no single realm drags the world on. It cannot begin before year <b>${pr.earliest}</b>; by year <b>${pr.deadline}</b> it begins regardless.</p>`;
    h += '<table class="tbl"><tr><th>Sign</th><th>Realms</th><th>Yours</th></tr>';
    for (const x of pr.milestones) {
      const mine = x.realms.includes(m.id);
      const count = x.need > 1 || x.realms.length ? `${x.realms.length} realm${x.realms.length === 1 ? '' : 's'} · ${x.need} needed` : (x.met ? 'yes' : 'not yet');
      h += `<tr><td>${x.met ? '✓ ' : ''}<b>${esc(x.label)}</b><br><span class="small muted">${esc(x.desc)}</span></td><td class="${x.met ? 'good' : ''}">${count}</td><td>${x.need > 1 || x.realms.length ? (mine ? '✓' : '–') : ''}</td></tr>`;
    }
    h += `</table><p class="small"><b>${pr.met} of ${pr.need}</b> signs${pr.met >= pr.need ? (state.day / 365 < pr.earliest ? `: the age is ready, and begins in year ${pr.earliest}` : ': it is upon the world') : ''}.</p>`;
  } else h += '<p class="small">This is the last age of the world.</p>';
  h += omensBlock(state, m);
  return h;
}

// The epilogue: the world after the Reckoning.
function legacyBlock(state, m) {
  const L = state.legacy;
  if (!L) return '';
  const D = DANGERS[L.kind];
  const mine = L.saviours.find(s => s.civ === m.id);
  return `<div class="card agecard"><p class="eyebrow">Epilogue</p><h3 class="agecard__name">The Age of Legacy</h3>
    <p><i>What will be remembered?</i></p>
    <p class="small">Since year ${yearOf(L.since)}, when the world ${L.outcome === 'outlasted' ? 'outlasted' : 'survived'} ${esc(D.label.replace(/^The /, 'the '))} after ${L.years < 1 ? 'less than a year' : `${L.years} year${L.years === 1 ? '' : 's'}`}. ${L.saviours.length ? `Those who stood against it: ${L.saviours.map(s => esc(state.civs[s.civ].short)).join(', ')}.` : 'No realm broke it.'}</p>
    <p class="small">${mine ? `${esc(m.short)} is among them${L.saviours[0].civ === m.id ? ', first of all' : ''}.` : `${esc(m.short)} is not among them.`} Nothing more is tested: the world goes on, and the chronicle weighs what each realm made of the ages.</p></div>`;
}

// The world crisis: its sources, how strong each still is, and what the realm can do against it.
const HOW = { breach: 'the seals broke', ambition: 'a Grand Ambition broke what held it', accident: 'the realms woke it, unmeaning', external: 'it came of itself' };
function crisisBlock(state, m) {
  const c = worldCrisis(state);
  if (!c) return '';
  const D = DANGERS[c.kind];
  const stage = { rising: 'rising', raging: 'raging', waning: 'waning', ended: c.outcome === 'outlasted' ? 'outlasted' : 'survived' }[c.stage];
  let h = `<div class="card crisis"><div class="row"><b>${esc(D.label)}</b><span class="chip ${c.stage === 'ended' || c.stage === 'waning' ? '' : 'warn'}">${stage}</span></div>`;
  if (c.stage === 'ended') {
    const names = Object.entries(c.contrib).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id]) => state.civs[id].short);
    return h + `<p class="small">The world ${c.outcome === 'outlasted' ? 'outlasted it: no realm broke it, and it spent itself' : 'survived it'}, in year ${yearOf(c.ended)}.${names.length ? ` Those who stood against it: ${names.map(esc).join(', ')}.` : ''}</p></div>`;
  }
  h += `<p class="small">Since year ${yearOf(c.since)}: ${esc(HOW[c.how])}. ${c.stage === 'rising' ? `It breaks upon the world in year ${yearOf(c.until)}.` : c.stage === 'waning' ? 'Every source is broken: the land heals.' : ''}</p>`;
  h += `<p class="small muted">${esc({
    deathless: 'Hosts of the Deathless march out of the barrows and raid the land around; clear them like any foe. Storm a barrow with an army, or consecrate it (a temple in your realm).',
    reclaimed: 'The roots spread from the heart-trees: overgrown towns lose trade, growth and at last their buildings. Cut the overgrowth back, storm a heart-tree (half the effect), or perform the grove rite.',
    sundering: 'The world comes apart around the obelisks: people vanish and order fails. Swords are useless; only the seal closes a rift, stronger with leyline crystal.',
  }[c.kind])}</p>`;
  if (c.sources.length) {
    h += '<table class="tbl"><tr><th>Source</th><th>Strength</th><th></th></tr>';
    for (const s of c.sources) {
      const p = state.provinces[s.prov];
      const rite = whyNotReckon(state, m, 'rite', s.prov), storm = whyNotReckon(state, m, 'assault', s.prov, Math.max(WORLD_CRISIS.assault.min, m.troops));
      h += `<tr><td><b>${esc(p.name)}</b><br><span class="small muted">${esc(D.site)}</span></td><td>${Math.max(0, Math.round(s.power))} / ${Math.round(s.full || WORLD_CRISIS.power)}</td><td>
        <button class="btn" ${act('goto', { prov: p.id })}>Show</button>
        <button class="btn ${rite ? '' : 'solid'}" ${act('reckon', { action: 'rite', prov: p.id })} ${rite ? `title="${esc(rite)}"` : ''}>${esc(riteLabel(c.kind))}</button>
        ${WORLD_CRISIS.effect[c.kind] ? `<button class="btn" ${act('reckon', { action: 'assault', prov: p.id })} ${storm ? `title="${esc(storm)}"` : ''}>Storm it</button>` : ''}</td></tr>`;
    }
    h += '</table>';
    const r = WORLD_CRISIS.rite;
    h += `<p class="small">${esc(riteLabel(c.kind))}: ${r.cost.gold} gold and ${r.cost.unity} Unity, ${Math.round(r.days / 30)} months; wears a source down by ${r.power}${(m.omens || {})[c.kind] >= 4 ? ` (×${r.understood}: you read the omens)` : ''}${c.kind === 'sundering' ? `, ×${r.crystal} with ${r.mana} leyline crystal` : ''}.`;
    if (WORLD_CRISIS.effect[c.kind]) h += ` Soldiers to storm or cut back with: <input id="reck-n" type="number" min="${WORLD_CRISIS.prune.min}" step="100" value="${Math.max(WORLD_CRISIS.assault.min, Math.min(m.troops, 2000))}" style="width:6em" aria-label="Soldiers"> (${WORLD_CRISIS.assault.min} at least to storm; each ${WORLD_CRISIS.assault.per} wear it down by 1${c.kind === 'reclaimed' ? ', half against a heart-tree' : ''}).`;
    h += '</p>';
  }
  if (c.kind === 'reclaimed' && c.taint.length) {
    const mine = c.taint.filter(id => !whyNotReckon(state, m, 'prune', id, WORLD_CRISIS.prune.min));
    h += `<p class="small">Overgrown: ${c.taint.map(id => esc(state.provinces[id].name)).join(', ')}.</p>`;
    if (mine.length) h += `<p>${mine.map(id => `<button class="btn" ${act('reckon', { action: 'prune', prov: id })}>Cut back ${esc(state.provinces[id].name)}</button>`).join(' ')}</p>`;
  } else if (c.kind === 'sundering' && c.taint.length) h += `<p class="small">The Unmaking has reached ${c.taint.map(id => esc(state.provinces[id].name)).join(', ')}.</p>`;
  const ops = state.operations.filter(o => o.type === 'reck' && o.civ === m.id);
  if (ops.length) h += `<p class="small">Under way: ${ops.map(o => `${o.action === 'rite' ? esc(riteLabel(c.kind)) : o.action === 'prune' ? 'cutting back' : 'storming'} at ${esc(state.provinces[o.prov].name)} (${o.daysLeft} days)`).join('; ')}.</p>`;
  if (c.stage !== 'ended') {
    const inC = c.covenant.includes(m.id), why = whyNotCovenant(state, m, !inC);
    h += `<p class="small"><b>The Covenant</b>: ${c.covenant.length ? c.covenant.map(id => esc(state.civs[id].short)).join(', ') : 'no realm yet'}. Members make peace with one another and cannot make war on each other while it lives; each member's rites and assaults count ${Math.round(COVENANT.per * 100)}% more for every other member (at most ${Math.round(COVENANT.max * 100)}%)${inC ? `: yours now ×${coalitionBonus(state, m).toFixed(1)}` : ''}.${c.shunned.length ? ` Shunned until it answers the crisis itself: ${c.shunned.map(id => esc(state.civs[id].short)).join(', ')}.` : ''}</p>
      <p><button class="btn ${inC ? '' : 'solid'}" ${act('covenant', { join: !inC })} ${why ? `disabled title="${esc(why)}"` : ''}>${inC ? `Leave the Covenant (−${COVENANT.leave} legitimacy)` : 'Stand in the Covenant'}</button>${why && !inC ? ` <span class="small muted">${esc(why)}</span>` : ''}</p>`;
  }
  const credit = Object.entries(c.contrib).sort((a, b) => b[1] - a[1]);
  if (credit.length) h += `<p class="small muted">Standing against it: ${credit.map(([id, v]) => `${esc(state.civs[id].short)} ${Math.round(v * 10) / 10}`).join(', ')}.</p>`;
  return h + '</div>';
}

const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
// The omens the realm has seen: what they say, how restless each danger is, what feeds it.
function omensBlock(state, m) {
  const R = state.reckoning;
  if (!R) return '';
  const views = RECK.kinds.map(k => dangerView(state, m, k)).filter(Boolean);
  let h = '<h3>Omens</h3>';
  if (!views.length) return h + '<p class="small muted">Your surveyors have found nothing that speaks of the end of things. Somewhere in the wild there may be signs older than the kingdoms.</p>';
  const src = pressureSources(state);
  for (const v of views) {
    const why = whyNotVigil(state, m, v.kind);
    const feeds = v.feeds ? src[v.kind].filter(([w]) => w !== 'something beyond the world' || v.external) : [];
    h += `<div class="card omen"><div class="row"><b>${esc(v.name)}</b>${v.word ? `<span class="chip ${['restless', 'straining', 'broken'].includes(v.word) ? 'warn' : ''}">${esc(v.word)}</span>` : ''}</div>
      <p class="small">${esc(v.text)}</p>
      ${v.site.length ? `<p class="small muted">${v.site.map(id => esc(state.provinces[id].name)).join(', ')}</p>` : ''}
      ${v.feeds ? `<p class="small">Fed by ${esc(v.feeds)}.${feeds.length ? ` Now: ${feeds.map(([w]) => esc(w)).join(', ')}.` : ''}${v.external ? ' <b>It draws nearer on its own.</b>' : ''}</p>` : ''}
      ${R.crisis ? '' : `<p><button class="btn" ${act('vigil', { danger: v.kind })} ${why ? `disabled title="${esc(why)}"` : ''}>${esc(DANGERS[v.kind].vigil.label)} · ${RECK.vigil.cost.gold} gold, ${RECK.vigil.cost.unity} Unity</button>${why ? ` <span class="small muted">${esc(why)}</span>` : ''}</p>`}</div>`;
  }
  return h;
}
