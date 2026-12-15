// Decision events in the interface: the pop-up with its choices, the mysteries of a province,
// and the red edge of the screen when something bad is happening to the realm.

import { DECISIONS, eventText, effectText, whyNotOption, anomaliesLeft } from '../sim/decisions.js';
import { formatDate } from '../sim/sim.js';
import { atWar, warsOf } from '../sim/war.js';
import { blockaded, homeSeas } from '../sim/navy.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Painted scenes for events (assets/events/<id>.webp); a story's later steps reuse its first scene.
// An event without one keeps the scene drawn in code.
export const EVENT_IMAGES = new Set(['a_answering_well', 'a_lake_footprints', 'a_hungry_field', 'a_grave_rows', 'a_sleeping_town',
  'a_ageing_portrait', 'a_bell_below', 'a_hollow_return', 'a_counting_dark', 'a_book_of_names', 'a_silent_watch', 'a_door_in_hill',
  'dr_well', 'dr_dark', 'dr_lake', 'dr_watch', 'dr_portrait', 'dr_names',
  'dr_rows', 'dr_sleep', 'dr_field', 'dr_hollow', 'dr_lake_warned',
  // regular anomalies
  'a_stones', 'a_crater', 'a_dragon_skull', 'a_mirror_lake', 'a_lights', 'a_crystal_cave',
  'a_haunted_mill', 'a_shrine', 'a_grove', 'a_echo_canyon', 'a_battlefield', 'a_cave_library', 'a_strata', 'a_barrow', 'a_lost_village',
  'a_eldest', 'a_valley', 'a_migration', 'a_mirage', 'a_geysers', 'a_springs', 'a_glacier', 'a_mangrove',
  'a_camp', 'a_hermit', 'a_lair', 'a_wild_grain', 'a_tar_pit',
  'a_amber', 'a_wreck', 'a_salt_pans', 'a_bee_trees', 'a_old_road', 'a_cave', 'a_ore_vein', 'a_herd', 'a_seahall',
  // society events
  'great_fire', 'inventor', 'heresy', 'guild_dispute', 'bandits', 'comet', 'intrigue', 'plague', 'harvest_festival',
  // the turning points of an origin's story
  'story_gate_prison', 'story_tyrant', 'story_swords', 'story_shattered_crown', 'story_nameless', 'story_one_banner']);
// anomalies that share a scene, and those with more than one (chosen by the province, so a place keeps its look)
const SAME_SCENE = { a_bones: 'a_strata', story_gate_road: 'story_gate_prison', story_gate_lie: 'story_gate_prison',
  story_exiled: 'story_shattered_crown', migrants: 'story_nameless' };
const VARIANTS = { a_lost_village: ['a_lost_village', 'a_lost_village_2'],
  guild_dispute: ['guild_dispute', 'guild_dispute_2', 'guild_dispute_3'] };
const CHAIN_IMAGE = { dread_well: 'a_answering_well', dread_lake: 'a_lake_footprints', dread_field: 'a_hungry_field', dread_rows: 'a_grave_rows',
  dread_sleep: 'a_sleeping_town', dread_portrait: 'a_ageing_portrait', dread_hollow: 'a_hollow_return', dread_dark: 'a_counting_dark',
  dread_names: 'a_book_of_names', dread_watch: 'a_silent_watch' };
export function eventImage(ev, prov = null) {
  const base = SAME_SCENE[ev] || ev;
  let id = EVENT_IMAGES.has(base) ? base : CHAIN_IMAGE[DECISIONS[ev]?.chainId];
  if (id && VARIANTS[id]) id = VARIANTS[id][(prov ?? 0) % VARIANTS[id].length];
  return id ? `assets/events/${id}.webp` : null;
}
// A painting for each settlement tier that has one (1 Village … 5 Great City); others show none.
export const SETTLE_IMAGES = new Set([1, 2, 3, 4, 5]);
export const settleImage = (tier) => (SETTLE_IMAGES.has(tier) ? `assets/settlements/settle_${tier}.webp` : null);

// A pending decision as an event view (the same frame as the story events).
export function decisionView(state, pe) {
  const m = state.civs[state.playerCiv], d = DECISIONS[pe.ev];
  if (!d) return null;
  const p = pe.prov != null ? state.provinces[pe.prov] : null;
  const kind = d.dread || d.chainId?.startsWith('dread') ? 'threat' : d.anomaly ? 'ruin' : d.danger ? 'threat' : 'settled';
  const left = pe.due - state.day;
  return {
    kind, rarity: null, decision: true, image: eventImage(pe.ev, pe.prov),
    art: { kind, seed: pe.id * 31 + state.seed, color: m.color, arms: m.arms },
    eyebrow: `${formatDate(pe.day)} · ${d.dread ? 'Something wrong' : d.anomaly ? 'Something strange' : d.chainId?.startsWith('dread') ? 'It comes back' : d.chainId ? 'A story unfolds' : 'Your realm'}${p ? ' · ' + p.name : ''}`,
    title: `${d.glyph} ${d.title}`,
    html: `<p>${esc(eventText(state, m, pe))}</p>${d.anomaly && p ? `<p class="muted">${anomaliesLeft(m, p) ? `Your surveyors believe ${esc(p.name)} hides more. Survey it again.` : `${esc(p.name)} is now fully explored.`}</p>` : ''}
      <p class="muted small">If no choice is made within ${left} days, the court decides for you.</p>`,
    options: d.options.map((o, i) => ({ i, label: o.label, effect: effectText(o.eff, m), why: whyNotOption(state, m, pe, i) })),
    prov: pe.prov,
  };
}

// The mysteries line in the province inspector.
export function mysteryLine(state, m, p) {
  if (m.knowledge[p.id] < 2) return '';
  const total = (p.anomalies || []).length, left = anomaliesLeft(m, p);
  if (!total) return '<li><i>✓</i><span>Fully explored: nothing more to find</span></li>';
  if (!left) return `<li><i>✓</i><span>Fully explored: ${total} ${total > 1 ? 'mysteries' : 'mystery'} found</span></li>`;
  return `<li><i>✧</i><span>${total - left ? `${total - left} found; ` : ''}the land hides more (${left}). Survey it again to explore further.</span></li>`;
}

// Why the edge of the screen glows red: a list of grave things happening to the realm right now.
export function dangers(state) {
  const m = state.civs[state.playerCiv], out = [];
  const foes = new Set();
  for (const w of warsOf(state, m.id)) for (const id of (w.att.includes(m.id) ? w.def : w.att)) foes.add(id);
  const mine = state.provinces.filter(p => p.owner === m.id);
  const inv = state.armies.filter(a => foes.has(a.civ) && state.provinces[a.prov] && state.provinces[a.prov].owner === m.id);
  if (inv.length) out.push(`Enemy armies in ${[...new Set(inv.map(a => state.provinces[a.prov].name))].slice(0, 2).join(', ')}`);
  const sieges = mine.filter(p => p.siege);
  if (sieges.length) out.push(`${sieges[0].name} is under siege`);
  const occ = mine.filter(p => p.occupier != null);
  if (occ.length) out.push(`${occ.length} province${occ.length > 1 ? 's' : ''} occupied`);
  if (state.battles.some(b => [...(b.start.att?.civs || []), ...(b.start.def?.civs || [])].includes(m.id) || (state.provinces[b.prov] && state.provinces[b.prov].owner === m.id))) out.push('A battle is being fought');
  const ports = mine.filter(p => p.settlement && blockaded(state, p));
  if (ports.length) out.push(`${ports[0].name} is blockaded`);
  const home = homeSeas(state, m);
  if ((state.fleets || []).some(f => foes.has(f.civ) && home.includes(f.sea))) out.push('Enemy ships in your waters');
  if (m.lastMonth && m.lastMonth.foodFulfil < 0.999) out.push('Famine');
  if (m.lastRaid && state.day - m.lastRaid.day <= 20) out.push(`Raiders struck ${state.provinces[m.lastRaid.prov].name}`);
  if ((m.pending || []).some(pe => DECISIONS[pe.ev] && DECISIONS[pe.ev].danger)) out.push('A disaster needs your decision');
  void atWar;
  return out;
}
