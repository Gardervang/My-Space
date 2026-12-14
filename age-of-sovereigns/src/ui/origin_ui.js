// ASP-1: the origin story in the interface: the Story tab (chapters, objectives, legacy), the line in
// the outliner's situations, and the chapter events.
import { STORIES, storyView, rewardText } from '../sim/origins.js';
import { ORIGIN_LEGACIES, ORIGINS } from '../sim/data.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

export function storyPanel(state) {
  const m = state.civs[state.playerCiv], v = storyView(state, m);
  if (!v) {
    const O = m.origin && ORIGINS[m.origin];
    return `<h2>Origin</h2><p>${O ? `<b>${esc(O.label)}</b>: ${esc(O.desc)}` : 'Your realm began without a particular story.'}</p>
      <p class="muted small">Story origins (chosen when a realm is founded) come with an opening questline and a lasting legacy.</p>`;
  }
  const S = STORIES[m.origin];
  const chap = (c, i) => {
    const state_ = i < v.chapter || v.finished ? 'done' : i === v.chapter && !v.awaiting ? 'now' : 'later';
    const head = `<h3>Chapter ${ROMAN[i]} · ${esc(c.title)}${state_ === 'done' ? ' <span class="badge">complete</span>' : ''}</h3>`;
    if (state_ === 'later') return `<div class="story__ch story__ch--later">${head}<p class="muted small">Still to come.</p></div>`;
    if (state_ === 'done') return `<div class="story__ch story__ch--done">${head}<p class="muted small">${esc(c.text)} Reward: ${esc(rewardText(c.reward))}.</p></div>`;
    return `<div class="story__ch story__ch--now">${head}<p>${esc(v.chText)}</p>
      <ul class="story__steps">${v.steps.map(x => `<li class="${x.ok ? 'ok' : ''}"><i>${x.ok ? '✓' : '○'}</i><span>${esc(x.text)}</span><b>${x.have}/${x.n}</b>${!x.ok && x.panel ? `<button class="linkbtn" ${act('screen', { id: x.panel })}>Open →</button>` : ''}</li>`).join('')}</ul>
      <p class="muted small">When the chapter is complete: ${esc(rewardText(c.reward))}.</p></div>`;
  };
  const legacy = v.legacy ? `<div class="story__legacy"><h3>Legacy · ${esc(v.legacy.label)}</h3><p>${esc(v.legacy.desc)}</p></div>` : '';
  const pending = v.awaiting ? `<p class="allow">The opening story has reached its end. The court awaits your decision: answer it in the situations list.</p>` : '';
  // ORG-02: a mystery's legacies depend on its truth, which stays hidden until the second chapter
  const mv = v.mystery, mine = Object.values(ORIGIN_LEGACIES).filter(l => l.story === m.origin && (!l.truth || (mv && mv.known === 'truth' && l.truth === m.story.truth)));
  const options = v.legacy ? '' : mv && mv.known !== 'truth'
    ? `<p class="small muted">The possible legacies depend on what the truth turns out to be.</p>`
    : `<p class="small muted">Possible legacies: ${mine.map(l => `<b>${esc(l.label)}</b>`).join(', ')}.</p>`;
  const mystery = !mv ? '' : `<div class="story__mystery"><h3>The mystery</h3>${mv.known === 'none'
    ? `<p class="small">Nobody knows the truth. There are ${mv.count} possibilities, and in every world it is a different one.</p>`
    : mv.known === 'clue' ? `<p><b>A clue:</b> ${esc(mv.clue)}</p><p class="small muted">The truth will be known when the second chapter is complete.</p>`
      : `<p><b>${esc(mv.label)}.</b> ${esc(mv.truth)}</p>`}</div>`;
  const target = v.target != null ? `<p class="small"><button class="linkbtn" ${act('goto', { prov: v.target })}>Show ${esc(state.provinces[v.target].storyName || state.provinces[v.target].name)} on the map →</button></p>` : '';
  const aside = v.finished ? '' : `<p class="small">${v.set ? `The story is set aside; its objectives are not tracked. <button class="btn" ${act('storyAside', { on: false })}>Take it up again</button>` : `The opening story is optional. <button class="btn" ${act('storyAside', { on: true })}>Set it aside</button>`}</p>`;
  return `<p class="story__title">${esc(S.title)}</p><p class="lore">${esc(S.intro)}</p>${target}${mystery}${pending}${legacy}${S.chapters.map(chap).join('')}${options}${aside}`;
}

// The current chapter in the outliner's situations (or nothing once done or set aside).
export function storyAlert(state) {
  const m = state.civs[state.playerCiv], v = storyView(state, m);
  if (!v || v.set || v.finished || v.awaiting) return null;
  const next = v.steps.find(x => !x.ok);
  return { i: '📜', t: `${v.title} · Chapter ${ROMAN[v.chapter]}: ${v.chTitle}`, d: v.steps.map(x => `${x.ok ? '✓' : '○'} ${x.text} (${x.have}/${x.n})`).join('  '), a: 'screen', arg: { id: 'story' }, tone: 'aim', next };
}

// The chapter event (inbox kind 'chapter').
export function chapterEvent(state, ev, base, when, ok, go) {
  const S = STORIES[ev.story]; if (!S) return null;
  const c = S.chapters[ev.chapter], m = state.civs[state.playerCiv];
  const nx = S.chapters[ev.chapter + 1];
  return { ...base, art: { ...base.art, kind: 'age' }, eyebrow: `${when} · ${S.title}`, title: `Chapter ${ROMAN[ev.chapter]} complete: ${c.title}`,
    html: `<p>${esc(c.text)} That part of the story is told.</p><p class="muted">Reward: ${esc(rewardText(c.reward))}.</p>
      ${ev.last ? `<p>The opening of ${esc(m.short)}'s story is at its end. The court must now make a choice that will mark the realm for generations.</p>`
        : nx ? `<p><b>Chapter ${ROMAN[ev.chapter + 1]} · ${esc(nx.title)}.</b> ${esc(nx.text)}</p>` : ''}`,
    buttons: [go('Open the story', { screen: 'story' }), ok('Onward')] };
}
