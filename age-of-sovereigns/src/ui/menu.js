// The traditional menus: Load Game and Save Game (slots in this browser, or a file) and Settings.
// They work both from the title screen and in a running game.

import { settings, saveSettings, slotList, writeSlot, readSlot, deleteSlot } from './prefs.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let o = null, mode = 'load', confirm = null;

// opts: { canSave(), saveText(), saveInfo(), load(text), importFile(), exportFile(), changed(key), toast(text, bad) }
export function initMenus(opts) {
  o = opts;
  $('#slots').addEventListener('click', onSlots);
  $('#settings').addEventListener('change', onSetting);
}

function ago(t) {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export function openSlots(m) {
  mode = m; confirm = null;
  renderSlots();
  $('#slots').hidden = false;
}

function renderSlots() {
  const saving = mode === 'save';
  $('#slots-title').textContent = saving ? 'Save game' : 'Load game';
  const rows = slotList().map(s => {
    const name = s.id === 'auto' ? 'Autosave' : `Slot ${s.id}`;
    const info = s.empty ? '<span class="muted">Empty</span>' : `<b>${esc(s.title || 'A realm')}</b><span class="muted">${esc(s.sub || '')}</span>`;
    let btns = '';
    if (saving) {
      if (s.id !== 'auto') btns = `<button class="btn ${confirm === s.id ? 'danger' : 'solid'}" data-slot="save" data-id="${s.id}">${s.empty ? 'Save here' : confirm === s.id ? 'Overwrite?' : 'Save over'}</button>`;
    } else if (!s.empty) btns = `<button class="btn solid" data-slot="load" data-id="${s.id}">Load</button>`;
    if (!s.empty) btns += `<button class="btn" data-slot="delete" data-id="${s.id}" title="Delete this save">${confirm === 'del' + s.id ? 'Delete?' : '×'}</button>`;
    return `<li class="slot ${s.empty ? 'slot--empty' : ''}"><span class="slot__n">${name}</span><span class="slot__info">${info}</span><span class="slot__when muted small">${s.empty ? '' : ago(s.when)}</span><span class="slot__btns">${btns}</span></li>`;
  }).join('');
  $('#slots-body').innerHTML = `<ol class="slots">${rows}</ol>
    <div class="row slots__foot">${saving ? '<button class="btn" data-slot="export">Export to a file…</button>' : ''}<button class="btn" data-slot="import">Load from a file…</button></div>
    <p class="small muted">Saves are kept in this browser. Export a file to keep a game safe or move it to another device.</p>`;
}

function onSlots(e) {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  const k = b.dataset.slot, id = b.dataset.id;
  if (k === 'load') {
    const text = readSlot(id);
    if (!text) { o.toast('That save is empty or could not be read.', true); return; }
    $('#slots').hidden = true;
    o.load(text);
  } else if (k === 'save') {
    const s = slotList().find(x => x.id === id);
    if (!s.empty && confirm !== id) { confirm = id; renderSlots(); return; }
    const ok = writeSlot(id, o.saveText(), o.saveInfo());
    o.toast(ok ? `Saved in slot ${id}.` : 'This browser would not store the save. Export a file instead.', !ok);
    confirm = null; renderSlots();
  } else if (k === 'delete') {
    if (confirm !== 'del' + id) { confirm = 'del' + id; renderSlots(); return; }
    deleteSlot(id); confirm = null; renderSlots();
  } else if (k === 'export') o.exportFile();
  else if (k === 'import') { $('#slots').hidden = true; o.importFile(); }
}

export function openSettings() {
  const sel = (key, opts) => `<select data-set="${key}">${opts.map(([v, l]) => `<option value="${v}" ${settings[key] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const chk = (key) => `<input type="checkbox" data-set="${key}" ${settings[key] ? 'checked' : ''}>`;
  $('#settings-body').innerHTML = `<div class="settings">
    <h3>Game</h3>
    <label class="set"><span><b>Events pause the game</b><small>Events in your society open as pop-ups and wait for your decision. Off: they wait in the alerts and the court decides when time runs out.</small></span>${chk('pauseEvents')}</label>
    <label class="set"><span><b>Battles</b><small>When a major battle begins (10,000 soldiers or more, anywhere you can see) or one of your own armies is attacked or attacks: pause the game and open the Battle Inspector, or drop to the slowest speed.</small></span>${sel('battlePause', [['pause', 'Pause'], ['slow', 'Slow down'], ['off', 'Do nothing']])}</label>
    <label class="set"><span><b>Your battles from</b><small>Only your battles where your armies number at least this many trigger it.</small></span>${sel('battleSize', [['0', 'Any size'], ['2000', '2,000 soldiers'], ['5000', '5,000 soldiers'], ['10000', '10,000 soldiers']])}</label>
    <label class="set"><span><b>Autosave</b><small>Into the autosave slot.</small></span>${sel('autosave', [['season', 'Every season'], ['year', 'Every year'], ['off', 'Off']])}</label>
    <label class="set"><span><b>Size of new worlds</b><small>Grand: 150 provinces, 25 seas and eight realms. Standard: 64 provinces and 16 seas. Small: 30 provinces, a quicker game.</small></span>${sel('mapSize', [['standard', 'Standard'], ['small', 'Small'], ['vertical', 'Grand']])}</label>
    <h3>Interface</h3>
    <label class="set"><span><b>Guide</b><small>Show the current aim of the opening first among the alerts: explore, expand, learn, delve, grow, meet the world, stand ready.</small></span>${chk('guide')}</label>
    <label class="set"><span><b>All panels from the start</b><small>Otherwise War, Diplomacy, Operations and Ambition open on the left when there is something in them for you: a neighbour, an army, a threat, a Grand Ambition.</small></span>${chk('allPanels')}</label>
    <label class="set"><span><b>Open the full inspector on every selection</b><small>Otherwise selecting shows the small card at the bottom left, and Details (or Enter) opens the inspector.</small></span>${chk('autoInspect')}</label>
    <label class="set"><span><b>Left-drag moves the map</b><small>Otherwise a left-drag draws a box that selects your armies, and the map moves with the middle or right button, the arrow keys, or a touch drag.</small></span>${chk('dragPan')}</label>
    <label class="set"><span><b>Danger warning</b><small>The edges of the screen glow red while your realm is in danger: invasion, siege, battle, blockade, famine.</small></span>${chk('dangerEdge')}</label>
    <label class="set"><span><b>Fold the news</b><small>Start with the news box folded (N).</small></span>${chk('newsFolded')}</label>
    <label class="set"><span><b>Interface sounds</b><small>Short cues when you select, give an order, build, declare war, or when an order cannot be carried out.</small></span>${sel('sound', [['0', 'Off'], ['0.25', 'Quiet'], ['0.5', 'Normal'], ['1', 'Loud']])}</label>
    <label class="set"><span><b>Text size</b></span>${sel('textSize', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']])}</label>
    <label class="set"><span><b>Map detail</b><small>Trees, peaks and roads when zoomed in. Lower it on slow devices.</small></span>${sel('mapDetail', [['high', 'High'], ['low', 'Low']])}</label>
  </div>`;
  $('#settings').hidden = false;
}

function onSetting(e) {
  const t = e.target.closest('[data-set]'); if (!t) return;
  const k = t.dataset.set;
  settings[k] = t.type === 'checkbox' ? t.checked : t.value;
  saveSettings();
  o.changed(k);
}
