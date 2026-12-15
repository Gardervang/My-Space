// IND-01 · The engines of the old world on the Knowledge screen: what has been found, what it opens.
import { engineView, industryLadder, IND } from '../sim/industry.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function enginesBlock(state, m) {
  const v = engineView(m);
  const found = v.filter(x => x.found).length;
  let h = `<details class="card"${found ? ' open' : ''}><summary><b>Engines of the old world</b> <span class="small muted">· ${found} of ${v.length} schematics found</span></summary>
    ${ladderLine(m)}
    <p class="small muted">Arms and armour are ordinary smithing. Industry is not: its secrets lie in the ruins of the old world. Send your companies into ruins (the engineers' and forgewrights' vaults likeliest), dive old wrecks, and look inside fine treasures. A found schematic is then studied as research.${m.path === 'industrial' ? ` As an industrial realm you recognise them ${IND.path}× as readily and study all industrial research for ${Math.round(IND.study * 100)}% of the work.` : ''}</p>`;
  for (const x of v) {
    h += `<div class="row"><span>${x.glyph}</span><b class="${x.found ? '' : 'muted'}">${esc(x.found ? x.label : 'Not yet found')}</b>
      <span class="small">${x.techs.map(t => `<span class="chip ${t.known ? 'up' : ''}">${esc(t.label)}${t.known ? ' ✓' : x.found && t.ready ? ' · can be studied' : ''}</span>`).join(' ')}</span></div>`;
    if (x.found) h += `<p class="small muted">${esc(x.lore)}. ${esc(x.found.how)}.</p>`;
  }
  if (m.steam) h += `<p class="small">The age of steam: <b>${esc(IND.steam[m.steam].label)}</b>.</p>`;
  return h + '</details>';
}

// LATE-02: the road of industry at a glance, from the first engine to the iron fleets
export function ladderLine(m) {
  const L = industryLadder(m), next = L.find(x => !x.done);
  return `<p class="ladder small">${L.map(x => `<span class="chip ${x.done ? 'up' : x.found ? '' : 'muted'}" title="${esc(x.how)}">${x.glyph} ${esc(x.label)}${x.done ? ' ✓' : x.found ? ' ◐' : ''}</span>`).join(' → ')}</p>
    <p class="small">${next ? `Next on the road: <b>${esc(next.label)}</b>. ${esc(next.how)}.` : '<b>The road of industry is complete</b>: the realm builds every engine of the old world.'}</p>`;
}
