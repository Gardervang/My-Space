// Settings and save slots, kept in this browser (localStorage). Every access is guarded:
// private windows and blocked storage simply fall back to defaults and "no saves".

const SETTINGS_KEY = 'aos-settings';
const META_KEY = 'aos-slots';
const OLD_SAVE = 'aos-proto-a-save';
export const SLOTS = ['auto', '1', '2', '3'];

export const DEFAULTS = {
  dangerEdge: true,     // the red glow around the screen when the realm is in danger
  pauseEvents: true,    // events of your society open as pop-ups and pause the game
  newsFolded: false,
  autosave: 'year',     // 'season' | 'year' | 'off'
  textSize: 'normal',   // 'small' | 'normal' | 'large'
  mapDetail: 'high',    // 'high': trees, peaks and roads drawn when zoomed in
  mapSize: 'standard',  // size of new worlds
  battlePause: 'pause', // major battles and your own above battleSize: 'pause' | 'slow' | 'off'
  battleSize: '0',      // your battles pause only when your armies there number at least this many
  guide: true,          // the current aim of the opening, shown first among the alerts
  allPanels: false,     // show every realm panel from the start (otherwise each opens when it matters)
  autoInspect: false,   // the full inspector opens with every selection (otherwise from the selection card's Details, or Enter)
  dragPan: false,       // left-drag moves the map (otherwise it draws a box to select armies)
  sound: '0.5',         // volume of the interface's cues: '0' (off) | '0.25' | '0.5' | '1'
};
export const settings = { ...DEFAULTS };

function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

export function loadSettings() {
  try { Object.assign(settings, JSON.parse(get(SETTINGS_KEY) || '{}')); } catch (e) { /* defaults */ }
  for (const k of Object.keys(settings)) if (!(k in DEFAULTS)) delete settings[k];
  applySettings();
  return settings;
}
export function saveSettings() { set(SETTINGS_KEY, JSON.stringify(settings)); applySettings(); }
export function applySettings() {
  document.documentElement.dataset.text = settings.textSize;
}

// ---- save slots ----
function meta() {
  let m = {};
  try { m = JSON.parse(get(META_KEY) || '{}') || {}; } catch (e) { m = {}; }
  // a save from an earlier version of the game becomes the autosave
  if (!m.auto && get(OLD_SAVE)) {
    if (set('aos-slot-auto', get(OLD_SAVE))) { m.auto = { title: 'Earlier save', when: Date.now() }; set(META_KEY, JSON.stringify(m)); del(OLD_SAVE); }
  }
  return m;
}
export function slotList() {
  const m = meta();
  return SLOTS.map(id => ({ id, ...(m[id] || {}), empty: !m[id] || !get('aos-slot-' + id) }));
}
export function anySave() { return slotList().some(s => !s.empty); }
export function writeSlot(id, text, info) {
  if (!set('aos-slot-' + id, text)) return false;
  const m = meta(); m[id] = { ...info, when: Date.now() };
  return set(META_KEY, JSON.stringify(m));
}
export function readSlot(id) { return get('aos-slot-' + id); }
export function deleteSlot(id) {
  del('aos-slot-' + id);
  const m = meta(); delete m[id]; set(META_KEY, JSON.stringify(m));
}
export function latestSlot() {
  return slotList().filter(s => !s.empty).sort((a, b) => (b.when || 0) - (a.when || 0))[0] || null;
}
