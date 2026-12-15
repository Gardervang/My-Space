import { rc } from './input.js';
// Fleets: the fleet card and inspector, the shipyard form at a port, the naval part of the War screen.
// Rendering only; buttons carry data-act and main.js routes them to validated commands.

import { WAR } from '../sim/data.js';
import { formatDate } from '../sim/sim.js';
import {
  fleetsOf, fleetReady, inSeaBattle, fleetPower, whyNotBuildFleet, whyNotDisbandFleet, shipCost, portsOn,
  blockaded, seaClosed, closedBy, seaHopDays, fleetPathDays, seaBattleAt, homeSeas,
} from '../sim/navy.js';
import { atWar } from '../sim/war.js';
import { whyNotRefit, refitCost } from '../sim/industry.js'; // IND-01

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const n0 = (x) => Math.round(x).toLocaleString('en');

export const nui = { selFleet: null, ships: {} };

export function fleetStatus(state, f) {
  const sea = state.seas[f.sea];
  if (!fleetReady(state, f)) return `Fitting out at ${esc(state.provinces[f.home].name)}: ready in ${f.readyDay - state.day} days`;
  if (inSeaBattle(state, f)) return `<span class="down">In battle in ${esc(sea.name)}</span>`;
  if (f.retreating) return `<span class="down">Running for home waters after a defeat</span>`;
  if (f.path.length) {
    const left = f.daysLeft + fleetPathDays(state, [f.path[0], ...f.path.slice(1)]);
    return `Sailing from ${esc(sea.name)} to ${esc(state.seas[f.path[f.path.length - 1]].name)}: ${left} days`;
  }
  const shut = state.provinces.filter(p => p.owner !== null && p.owner !== f.civ && p.settlement && (p.seas || []).includes(f.sea) && atWar(state, p.owner, f.civ));
  return `Holding ${esc(sea.name)}${shut.length ? ` · <span class="up">blockading ${shut.map(p => esc(p.name)).join(', ')}</span>` : ''}${f.rest ? ` · refitting ${f.rest} days` : ''}`;
}

export function fleetCard(state, m, f) {
  const mine = f.civ === m.id;
  const sel = nui.selFleet === f.id;
  const hold = portsOn(state, m, f.sea).length > 0 && !f.path.length;
  const whyD = whyNotDisbandFleet(state, m, f);
  const home = homeSeas(state, m);
  let h = `<div class="card ${sel ? 'sel' : ''}"><div class="row"><b>${f.dread ? '⚓' : '⛵'} ${esc(f.name)}</b>${f.dread ? '<span class="chip">Dreadnoughts</span>' : ''}<span class="small muted">${fleetStatus(state, f)}</span></div>
    <dl class="kv"><dt>Ships</dt><dd>${f.ships}</dd><dt>Crews</dt><dd>${n0(f.crew)} sailors</dd>
    <dt>Strength</dt><dd>${n0(fleetPower(state, f))}</dd><dt>Morale</dt><dd>${Math.round(f.morale)}</dd><dt>Experience</dt><dd>${Math.round(f.exp)}</dd>
    <dt>Upkeep</dt><dd>${(f.ships * WAR.fleet.upkeep.gold).toFixed(1)} gold, ${f.ships * WAR.fleet.upkeep.timber} timber a month</dd></dl>`;
  if (!mine) return h + '</div>';
  h += `<div class="row">
    <button class="btn ${sel ? 'solid' : ''}" ${act('selFleet', { id: f.id })} ${!fleetReady(state, f) ? 'disabled' : ''}>${sel ? `Selected: ${rc} a sea` : 'Select to sail'}</button>
    ${home.length && !home.includes(f.sea) ? `<button class="btn" ${act('sailFleet', { fleet: f.id, to: home[0] })}>Home waters</button>` : ''}
    <button class="btn" ${act('disbandFleet', { fleet: f.id })} ${whyD ? 'disabled' : ''} title="${esc(whyD || 'Crews return to the reserve; a third of the timber is salvaged')}">Pay off</button></div>`;
  if (m.known.dreadnoughts && !f.dread) { const whyR = whyNotRefit(state, m, f), c = refitCost(f); h += `<div class="row"><button class="btn" ${act('refitFleet', { fleet: f.id })} ${whyR ? 'disabled' : ''} title="${esc(whyR || 'Two months in the yards')}">⚓ Rebuild as dreadnoughts</button><span class="small muted">${c.gold} gold, ${c.iron} metal, ${c.coal} coal</span></div>`; } // IND-01
  if (hold) {
    const port = portsOn(state, m, f.sea)[0];
    h += shipForm(state, m, port, f);
  }
  h += `<p class="small muted">A fleet holds the sea it lies in. Where your ships hold a sea and the enemy's do not, enemy armies cannot cross it, armies at sea are caught, and enemy ports on it are blockaded. In home waters a fleet refits: morale recovers and damage is repaired.</p></div>`;
  return h;
}

function shipForm(state, m, port, fleet = null) {
  const key = fleet ? `f${fleet.id}` : `p${port.id}`;
  const n = nui.ships[key] ?? (fleet ? 2 : 5);
  const why = whyNotBuildFleet(state, m, port.id, n, fleet ? fleet.id : null);
  const c = shipCost(n);
  return `<div class="row"><label class="small">Ships <input type="number" min="1" max="${WAR.fleet.maxShips}" value="${n}" data-ships="${key}"></label>
    <button class="btn ${fleet ? '' : 'solid'}" ${act('buildFleet', { port: port.id, fleet: fleet ? fleet.id : null, key })} ${why ? 'disabled' : ''}>${fleet ? 'Add ships' : `Build a fleet at ${esc(port.name)}`}</button></div>
    <p class="small muted">${c.gold} gold, ${c.timber} timber, ${c.iron} iron · ${n * WAR.fleet.crew} crew from the reserve${fleet ? '' : ` · fits out in ${WAR.fleet.fitDays} days`}</p>
    ${why ? `<div class="why">${esc(why)}</div>` : ''}`;
}

// The shipyard of a port (sea inspector, War screen).
export function shipyardBlock(state, m, port) {
  if (blockaded(state, port)) return `<p class="small down">${esc(port.name)} is blockaded by ${closedBy(state, m.id, (port.seas || []).find(s => seaClosed(state, m.id, s))).map(c => esc(state.civs[c].short)).join(', ')}: no ships can be built or sail out.</p>`;
  return `<div class="card"><b>Shipyard of ${esc(port.name)}</b>${shipForm(state, m, port)}</div>`;
}

export function fleetsBlock(state, m) {
  const ports = state.provinces.filter(p => p.owner === m.id && p.settlement && p.occupier == null && (p.seas || []).length);
  let h = '<h3>Fleets</h3>';
  const mine = fleetsOf(state, m.id);
  if (!ports.length && !mine.length) return h + '<p class="small muted">You hold no port. Settle a province on the sea to build ships.</p>';
  if (!mine.length) h += '<p class="small muted">No fleet. Ships hold seas, carry the fight to the enemy\'s waters and blockade its ports.</p>';
  for (const f of mine) h += fleetCard(state, m, f);
  if (mine.length < WAR.fleet.maxFleets) for (const p of ports.slice(0, 3)) h += shipyardBlock(state, m, p);
  return h;
}

// Inspector for a fleet on the map.
export function fleetInspector(state, id) {
  const f = (state.fleets || []).find(x => x.id === id);
  if (!f) return null;
  const m = state.civs[state.playerCiv], c = state.civs[f.civ];
  const chips = `<span class="chip owner" style="background:${c.color}">${esc(c.short)}</span><span class="chip">${f.ships} ships</span>${inSeaBattle(state, f) ? '<span class="chip warn">In battle</span>' : ''}${!fleetReady(state, f) ? '<span class="chip">Fitting out</span>' : ''}`;
  const html = () => {
    if (f.civ === m.id) return fleetCard(state, m, f);
    return `<p class="small">${esc(c.short)}'s ${esc(f.name)} in ${esc(state.seas[f.sea].name)}: ${f.ships} ships, strength about ${n0(Math.round(fleetPower(state, f) / 50) * 50)}.</p>${atWar(state, m.id, c.id) ? '<p class="note bad">You are at war with this realm. Its ships close the sea to your armies unless your own fleet is there.</p>' : ''}`;
  };
  return { title: f.name, glyph: '⛵', color: c.color, chips, tabs: [{ id: 'overview', label: 'Overview', html }] };
}

// Recent sea battles of a war, for the war card.
export function seaBattleLines(state, w) {
  const list = (w.seaBattles || []).slice(-3).reverse();
  if (!list.length) return '';
  const name = (s, b) => b.start[s].civs.map(id => esc(state.civs[id].short)).join(', ');
  return `<p class="small muted">${list.map(b => `${formatDate(b.day)} · ${esc(state.seas[b.sea].name)}: ${b.winner ? `${name(b.winner, b)} won` : 'no victor'} (ships lost ${b.lost.att}/${b.lost.def})`).join('<br>')}</p>`;
}
void seaHopDays; void seaBattleAt;
