// CLS-01 · Visual progression: a small drawn portrait for every adventurer. The people sets the
// face; the profession's line sets the clothing colour and headgear; the tier adds trim, a mantle,
// a halo of light and, for the exceptional, an aura. Deterministic from the person's name.
import { PROFESSIONS, TIER_LOOK, rootsOf } from '../sim/professions.js';
import { hashString } from '../sim/rng.js';

const SKIN = {
  human: ['#e8c3a0', '#c99a72', '#8d5e3c', '#f1d2b6'], dwarf: ['#e0b48f', '#c48d68', '#a26f4d'], elf: ['#f3dcc6', '#e6c6a6', '#d7b28f'],
  orc: ['#7f9a5a', '#6c8a4b', '#8aa766'], halfling: ['#efc8a2', '#d9a77d'], lizardfolk: ['#5f8f6a', '#4f7c5c', '#7aa07c'],
  gnome: ['#f0cfb0', '#dcb18e'], goblin: ['#8fa456', '#7a9146'], centaur: ['#d8ad86', '#a8774f'], minotaur: ['#7a5a44', '#5e4433'],
  drakari: ['#8a4a3a', '#5f6e4a', '#9a7a3e', '#4a5a6e'], lynari: ['#c9a06a', '#a8805a', '#d8c098', '#6e5a48'],
  murrik: ['#8a7f74', '#6e625a', '#a89a8a', '#5a5048'],
  naga: ['#3f8a86', '#2f6f7a', '#5aa08a', '#6a8f5a'],
  vashkar: ['#4f7fa0', '#5f9a8a', '#3f6f8f', '#6a8faa'], corvani: ['#2e2e36', '#4a4048', '#5a4a3a', '#3a3f4a'],
  thurgar: ['#a08a6a', '#8a7a62', '#9a8a7a'], skethari: ['#3a2f40', '#2f2a36', '#4a3a3f'],
};
const HAIR = ['#2b2118', '#5a3b22', '#8b5a2b', '#c49a5a', '#d8d0c0', '#3d3d3d', '#7a2e1e'];
// clothing by the line's root
const LINE = { warrior: '#8b3a32', scout: '#4f6b3a', thief: '#3a3a44', scholar: '#36507a', monk: '#b5762a', herbalist: '#5f7340', craftsman: '#7a5634', storyteller: '#6a3f78' };
const HAT = {
  knight: 'helm', champion: 'helm', blademaster: 'band', berserker: 'horns', paladin: 'helm', death_knight: 'helm', dragon_knight: 'helm',
  mage: 'hood', archmage: 'tall', loremaster: 'hood', grand_sage: 'tall', warlock: 'hood', necromancer: 'hood', lich: 'crown', chronomancer: 'tall', planeswalker: 'tall', voidwalker: 'hood',
  priest: 'mitre', high_priest: 'mitre', hierophant: 'mitre', cleric: 'hood', inquisitor: 'hat',
  druid: 'wreath', archdruid: 'wreath', shaman: 'feather', spirit_walker: 'feather', soulbinder: 'feather', geomancer: 'wreath', beastmaster: 'feather',
  rogue: 'hood', assassin: 'hood', spy: 'hat', shadowmaster: 'hood', spymaster: 'hat',
  ranger: 'hood', warden: 'hood', pathfinder: 'band', master_hunter: 'band',
  bard: 'hat', master_bard: 'hat', envoy: 'hat', diplomat: 'hat', grand_envoy: 'crown',
  engineer: 'band', grand_engineer: 'band', mechanist: 'goggles', artificer: 'goggles', master_artificer: 'goggles', technomancer: 'goggles', runemaster: 'band', spellblade: 'band',
};

function hat(kind, col, trim) {
  switch (kind) {
    case 'helm': return `<path d="M15 25 Q15 12 26 12 Q37 12 37 25 L35 26 Q26 22 17 26 Z" fill="#9aa3ad" stroke="#5b636c" stroke-width=".8"/><rect x="25" y="9" width="2" height="5" fill="${trim}"/>`;
    case 'hood': return `<path d="M12 33 Q11 11 26 10 Q41 11 40 33 L36 30 Q36 17 26 16 Q16 17 16 30 Z" fill="${col}" stroke="rgba(0,0,0,.35)" stroke-width=".6"/>`;
    case 'tall': return `<path d="M17 21 L26 2 L35 21 Z" fill="${col}" stroke="${trim}" stroke-width=".8"/><path d="M14 21 L38 21 L36 23 L16 23 Z" fill="${trim}"/>`;
    case 'mitre': return `<path d="M19 20 L19 10 L26 4 L33 10 L33 20 Z" fill="#efe6cf" stroke="${trim}" stroke-width=".9"/><path d="M26 6 V19 M22 12 H30" stroke="${trim}" stroke-width="1"/>`;
    case 'wreath': return `<path d="M16 19 Q26 12 36 19" fill="none" stroke="#5c8a3a" stroke-width="2.6" stroke-dasharray="2 1.2"/>`;
    case 'feather': return `<path d="M33 17 Q41 6 38 2 Q35 9 31 16 Z" fill="#c9a43a"/><path d="M17 19 Q26 14 35 19" fill="none" stroke="${col}" stroke-width="2"/>`;
    case 'hat': return `<ellipse cx="26" cy="17" rx="14" ry="3" fill="${col}"/><path d="M19 17 Q20 8 26 8 Q32 8 33 17 Z" fill="${col}" stroke="${trim}" stroke-width=".6"/>`;
    case 'crown': return `<path d="M17 18 L18 10 L22 14 L26 8 L30 14 L34 10 L35 18 Z" fill="#d9b44a" stroke="#8a6d1f" stroke-width=".6"/>`;
    case 'horns': return `<path d="M17 18 Q10 14 11 6 Q14 13 19 15 Z M35 18 Q42 14 41 6 Q38 13 33 15 Z" fill="#e6dcc4" stroke="#8a7a5c" stroke-width=".5"/>`;
    case 'band': return `<path d="M16 18 Q26 14 36 18" fill="none" stroke="${trim}" stroke-width="2"/>`;
    case 'goggles': return `<path d="M16 19 H36" stroke="#5b4a32" stroke-width="1.6"/><circle cx="21" cy="19" r="2.6" fill="#9fd3e6" stroke="#5b4a32" stroke-width="1"/><circle cx="31" cy="19" r="2.6" fill="#9fd3e6" stroke="#5b4a32" stroke-width="1"/>`;
    default: return '';
  }
}

export function portrait(c, size = 52) {
  const P = PROFESSIONS[c.profession] || PROFESSIONS.warrior;
  const look = TIER_LOOK[P.tier] || TIER_LOOK[1];
  const h = hashString(c.name + c.ancestry);
  const skins = SKIN[c.ancestry] || SKIN.human;
  const skin = skins[h % skins.length], hair = HAIR[(h >>> 4) % HAIR.length];
  const root = rootsOf(c.profession)[0] || 'warrior';
  const col = LINE[root] || '#555';
  const trim = look.ring;
  const id = `pg${h.toString(36)}`;
  let s = `<svg class="portrait t${P.tier}" width="${size}" height="${size}" viewBox="0 0 52 52" role="img" aria-label="${P.label}">`;
  s += `<defs><radialGradient id="${id}" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="${look.glow || 'rgba(255,255,255,0.08)'}"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient><clipPath id="${id}c"><circle cx="26" cy="26" r="24"/></clipPath></defs>`;
  s += `<circle cx="26" cy="26" r="24" fill="#1d1a16"/><circle cx="26" cy="26" r="24" fill="url(#${id})"/>`;
  s += `<g clip-path="url(#${id}c)">`;
  if (P.tier === 4) for (let i = 0; i < 7; i++) { const a = (h >>> i) % 360 * Math.PI / 180, r = 14 + (i * 5) % 9; s += `<circle cx="${(26 + Math.cos(a) * r).toFixed(1)}" cy="${(24 + Math.sin(a) * r).toFixed(1)}" r="${(0.7 + (i % 3) * 0.4).toFixed(1)}" fill="${look.ring}" opacity=".85"/>`; }
  if (P.tier >= 3) s += `<circle cx="26" cy="20" r="15" fill="none" stroke="${look.ring}" stroke-width=".8" opacity=".55"/>`;
  // body: tunic in the line's colour; trim from tier II; a mantle from tier III
  s += `<path d="M6 52 Q8 36 26 34 Q44 36 46 52 Z" fill="${col}"/>`;
  if (P.tier >= 2) s += `<path d="M26 34 V52" stroke="${trim}" stroke-width="1.6"/><path d="M14 38 Q26 44 38 38" fill="none" stroke="${trim}" stroke-width="1.1"/>`;
  if (P.tier >= 3) s += `<path d="M6 52 Q7 38 17 35 L20 52 Z M46 52 Q45 38 35 35 L32 52 Z" fill="${look.robe}" stroke="${trim}" stroke-width=".7"/>`;
  // head
  if (c.ancestry === 'elf') s += `<path d="M16 22 L11 15 L18 20 Z M36 22 L41 15 L34 20 Z" fill="${skin}"/>`;
  if (c.ancestry === 'drakari') s += `<path d="M18 15 Q14 7 19 3 Q18 9 22 13 Z M34 15 Q38 7 33 3 Q34 9 30 13 Z" fill="#3a2e28"/>`;
  if (c.ancestry === 'lynari') s += `<path d="M15 19 L14 7 L22 14 Z M37 19 L38 7 L30 14 Z" fill="${skin}"/><path d="M14 7 l0 -3 M38 7 l0 -3" stroke="#2b2118" stroke-width="1.2"/>`;
  if (c.ancestry === 'murrik') s += `<circle cx="15" cy="13" r="5.5" fill="${skin}"/><circle cx="37" cy="13" r="5.5" fill="${skin}"/><circle cx="15" cy="13" r="3.2" fill="#d9a3a0"/><circle cx="37" cy="13" r="3.2" fill="#d9a3a0"/>`;
  if (c.ancestry === 'naga') s += `<path d="M17 16 L12 8 L19 12 L18 5 L24 11 L26 3 L28 11 L34 5 L33 12 L40 8 L35 16 Z" fill="#c9a43a" opacity=".9"/><path d="M18 13 L19 12 M24 11 L26 4 M28 11 L26 4 M34 5 L33 12" stroke="#2a5a5e" stroke-width=".6"/>`;
  if (c.ancestry === 'vashkar') s += `<path d="M17.5 23 L5 11 L19 19 Z M34.5 23 L47 11 L33 19 Z" fill="${skin}"/>`;
  if (c.ancestry === 'corvani') s += `<path d="M20 14 Q22 3 26 8 Q29 1 31 8 Q35 4 33 15 Z" fill="#1d1a20"/>`;
  if (c.ancestry === 'minotaur') s += `<path d="M16 16 Q8 12 9 5 Q13 12 19 13 Z M36 16 Q44 12 43 5 Q39 12 33 13 Z" fill="#e6dcc4"/>`;
  s += `<ellipse cx="26" cy="23" rx="${c.ancestry === 'thurgar' ? 11 : c.ancestry === 'dwarf' || c.ancestry === 'orc' ? 9.5 : 8.5}" ry="10" fill="${skin}"/>`;
  if (c.ancestry !== 'corvani' && c.ancestry !== 'skethari') s += `<path d="M17.5 20 Q19 11 26 11 Q33 11 34.5 20 Q30 15 26 15 Q22 15 17.5 20 Z" fill="${hair}"/>`; // feathers and chitin, no hair
  s += `<circle cx="22.5" cy="23" r="1.1" fill="#1d1a16"/><circle cx="29.5" cy="23" r="1.1" fill="#1d1a16"/>`;
  if (c.ancestry === 'dwarf' || ((h & 7) === 1 && !['corvani', 'skethari', 'naga'].includes(c.ancestry))) s += `<path d="M18 26 Q26 ${c.ancestry === 'dwarf' ? 42 : 36} 34 26 Q30 30 26 30 Q22 30 18 26 Z" fill="${hair}"/>`;
  else s += `<path d="M23 28.5 Q26 30 29 28.5" fill="none" stroke="#5a3b2a" stroke-width=".8"/>`;
  if (c.ancestry === 'lynari') s += `<path d="M21 27 L14 25.5 M21 28 L14 29 M31 27 L38 25.5 M31 28 L38 29" stroke="#efe6cf" stroke-width=".6"/><path d="M25 26.2 L27 26.2 L26 27.4 Z" fill="#5a3b2a"/>`;
  if (c.ancestry === 'murrik') s += `<path d="M22 26 Q26 33.5 30 26 Z" fill="${skin}"/><circle cx="26" cy="31.6" r="1.2" fill="#d9a3a0"/><path d="M24 30 L15 28.5 M24 31 L15 32 M28 30 L37 28.5 M28 31 L37 32" stroke="#efe6cf" stroke-width=".5"/><path d="M25.2 33.2 h1.6 v1.4 h-1.6 Z" fill="#efe6cf"/>`;
  if (c.ancestry === 'naga') s += `<path d="M22.5 21.9 V24.1 M29.5 21.9 V24.1" stroke="#e6c84a" stroke-width=".7"/><path d="M20 26 l1.4 .8 l-1.4 .8 M32 26 l-1.4 .8 l1.4 .8 M23 18.5 l1.2 .7 M29 18.5 l-1.2 .7" fill="none" stroke="#2a5a5e" stroke-width=".6"/>`;
  if (c.ancestry === 'drakari') s += `<path d="M26 12 L24.6 15 L26 14.4 L27.4 15 Z M20 19.5 l1.4 .8 M32 19.5 l-1.4 .8" fill="#3a2e28" stroke="#3a2e28" stroke-width=".7"/>`;
  if (c.ancestry === 'vashkar') s += `<path d="M22 28.5 Q20.5 25 21 22.5 M30 28.5 Q31.5 25 31 22.5" fill="none" stroke="#efe6cf" stroke-width="1.5" stroke-linecap="round"/>`;
  if (c.ancestry === 'corvani') s += `<path d="M22.5 25 L26 35 L29.5 25 Z" fill="#c9a43a" stroke="#6a5420" stroke-width=".5"/><path d="M23.5 27 H28.5" stroke="#6a5420" stroke-width=".5"/>`;
  if (c.ancestry === 'thurgar') s += `<path d="M20 29 L19.5 25.8 M32 29 L32.5 25.8" stroke="#efe6cf" stroke-width="1.8" stroke-linecap="round"/><path d="M19 20 L25 21.5 M33 20 L27 21.5" stroke="#3a2e28" stroke-width="1.2"/>`;
  if (c.ancestry === 'skethari') s += `<circle cx="24" cy="19.6" r=".8" fill="#c0402e"/><circle cx="28" cy="19.6" r=".8" fill="#c0402e"/><circle cx="20.5" cy="20.5" r=".6" fill="#c0402e"/><circle cx="31.5" cy="20.5" r=".6" fill="#c0402e"/><path d="M23.5 29 Q22 33 24.5 34 M28.5 29 Q30 33 27.5 34" fill="none" stroke="#1d1a16" stroke-width="1.2" stroke-linecap="round"/>`;
  if (c.ancestry === 'orc' || c.ancestry === 'goblin') s += `<path d="M22 28 L21.5 25.5 M30 28 L30.5 25.5" stroke="#efe6cf" stroke-width="1.2"/>`;
  s += hat(P.tier >= 2 ? HAT[c.profession] : null, col, trim);
  s += `</g>`;
  s += `<circle cx="26" cy="26" r="24" fill="none" stroke="${trim}" stroke-width="${P.tier >= 3 ? 2.4 : 1.6}"/>`;
  if (P.tier >= 3) s += `<circle cx="26" cy="26" r="21.6" fill="none" stroke="${trim}" stroke-width=".6" opacity=".7"/>`;
  s += `<circle cx="43" cy="43" r="7.5" fill="#1d1a16" stroke="${trim}" stroke-width="1"/><text x="43" y="46.3" text-anchor="middle" font-size="9">${P.icon || ''}</text>`;
  return s + '</svg>';
}
