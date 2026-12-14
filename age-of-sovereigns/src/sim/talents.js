// The 30-node starter talent subset (ch. 12, CHR-01). Complete branches:
// Leadership·Command, Combat·Offence, Magic·Protection. A/B only: Governance,
// Logistics, Defence, Precision, Restoration, Utility.
// Graph per branch: A entry; B and C need A; D needs B; E needs C; F needs D and E.
// A/B/C need access; D/E need relevant proficiency 8/12; F needs 16 and a major deed.
// Magic needs an actual discipline known to the realm; points cannot buy magic.

import { skill, legacyOf } from './professions.js';
import { PROFESSIONS } from './sites.js';

export const BRANCHES = {
  command:     { tree: 'Leadership', label: 'Command',     profs: ['warrior', 'ranger', 'paladin', 'bard', 'death_knight'] },
  governance:  { tree: 'Leadership', label: 'Governance',  profs: ['mage', 'priest', 'bard', 'engineer', 'alchemist'] },
  logistics:   { tree: 'Leadership', label: 'Logistics',   profs: ['ranger', 'druid', 'rogue', 'shaman', 'artificer', 'engineer'] },
  offence:     { tree: 'Combat',     label: 'Offence',     profs: ['warrior', 'rogue', 'paladin', 'monk', 'death_knight'] },
  defence:     { tree: 'Combat',     label: 'Defence',     profs: ['warrior', 'paladin', 'monk', 'death_knight', 'engineer'] },
  precision:   { tree: 'Combat',     label: 'Precision',   profs: ['rogue', 'ranger', 'monk', 'artificer', 'alchemist'] },
  protection:  { tree: 'Magic',      label: 'Protection',  profs: ['mage', 'priest', 'paladin', 'warlock', 'shaman', 'artificer'], magic: ['ward_lore', 'grove_rites', 'death_lore'] },
  restoration: { tree: 'Magic',      label: 'Restoration', profs: ['priest', 'druid', 'paladin', 'shaman', 'monk', 'alchemist'], magic: ['grove_rites'] },
  utility:     { tree: 'Magic',      label: 'Utility',     profs: ['mage', 'warlock', 'necromancer', 'druid', 'death_knight'], magic: ['ward_lore', 'grove_rites', 'death_lore'] },
};

const N = (branch, letter, label, effect) => ({ id: `${branch}_${letter.toLowerCase()}`, branch, letter, label, effect });
export const TALENTS = [
  N('command', 'A', 'Rally', '+1 to cooperative checks while in the party.'),
  N('command', 'B', 'Formation Orders', 'Helpers can add up to +3 to cooperative checks instead of +2.'),
  N('command', 'C', 'Tactical Assessment', 'The party reads the ground: +1 to Survival and Physical checks by others.'),
  N('command', 'D', 'Coordinated Assault', '+1 more to cooperative checks while in the party.'),
  N('command', 'E', 'Grand Strategy', 'Fatigue costs the party half as much (rounded down).'),
  N('command', 'F', 'Legendary Command', 'Party cohesion +10.'),
  N('offence', 'A', 'Weapon Training', '+1 to this character\'s Physical checks.'),
  N('offence', 'B', 'Powerful Strike', '+1 more when forcing a door or fighting a guardian.'),
  N('offence', 'C', 'Armour Penetration', 'Guardians are 2 easier for this character to fight.'),
  N('offence', 'D', 'Weapon Mastery', '+1 more to this character\'s Physical checks.'),
  N('offence', 'E', 'Finishing Technique', 'A failed fight by this character is never disastrous: at worst a major failure.'),
  N('offence', 'F', 'Legendary Warrior', 'This character cannot be killed outright: a deadly blow leaves a grave wound.'),
  N('protection', 'A', 'Minor Ward', 'The first injury the party takes on each visit is turned aside.'),
  N('protection', 'B', 'Resistance Practice', '+1 to every check at a guardian.'),
  N('protection', 'C', 'Counterspell', '+2 to slip past or command a guardian of the wardens\' kind.'),
  N('protection', 'D', 'Greater Barrier', 'Grave wounds to party members are reduced to ordinary injuries.'),
  N('protection', 'E', 'Sustained Ward', 'While this character is at home, restless spirits are half as strong against your troops.'),
  N('protection', 'F', 'Master of Protection', 'No one in the party can be killed outright.'),
  N('governance', 'A', 'Administration', 'At home, holds the charter office: +1 administrative capacity.'),
  N('governance', 'B', 'Budget Review', 'At home, administration costs 10% less.'),
  N('logistics', 'A', 'Supply Planning', 'Expeditions with this character carry 15 more days of supplies.'),
  N('logistics', 'B', 'Reserve Discipline', 'Supplies lost to failures are halved.'),
  N('defence', 'A', 'Shield Training', '+2 to this character\'s Stamina checks (escapes, endurance).'),
  N('defence', 'B', 'Armour Mastery', 'This character\'s wounds heal in half the time.'),
  N('precision', 'A', 'Quick Reflexes', '+1 to this character\'s Dexterity checks.'),
  N('precision', 'B', 'Marksmanship', '+1 more to this character\'s Stealth checks.'),
  N('restoration', 'A', 'Recovery Theory', 'At home, the realm\'s wounded adventurers heal twice as fast.'),
  N('restoration', 'B', 'Efficient Restoration', 'Can treat wounds in the field as a priest does.'),
  N('utility', 'A', 'Magical Detection', 'On arrival at a ruin, recognises what kind of site it is.'),
  N('utility', 'B', 'Efficient Casting', '+1 to Intellectual checks at ancient sites.'),
];
export const TALENT = Object.fromEntries(TALENTS.map(t => [t.id, t]));
const PREREQ = { A: [], B: ['A'], C: ['A'], D: ['B'], E: ['C'], F: ['D', 'E'] };
const PROF_NEED = { D: 8, E: 12, F: 16 };

export function branchProf(c, branch) {
  return Math.max(0, ...BRANCHES[branch].profs.map(p => skill(c, p))); // CLS-01: any rank of the line
}

// Access: some relevant proficiency (or the profession itself); magic also needs
// a discipline the realm actually knows.
export function branchAccess(state, c, branch) {
  const b = BRANCHES[branch];
  if (b.magic) {
    const civ = state.civs[c.civ];
    if (!civ || !b.magic.some(t => civ.known[t])) return 'Dormant: your realm knows no discipline for this magic';
  }
  if (branchProf(c, branch) < 1) return `Needs training as ${b.profs.map(p => PROFESSIONS[p].label.toLowerCase()).join(' or ')}`;
  return null;
}

export function whyNotTalent(state, c, id) {
  const t = TALENT[id];
  if (!t) return 'Unknown talent';
  if (!c || c.health === 'dead') return 'Cannot learn';
  c.talents ||= [];
  if (c.talents.includes(id)) return 'Already learned';
  if ((c.talentPoints || 0) < 1) return 'No talent points';
  const acc = branchAccess(state, c, t.branch);
  if (acc) return acc;
  for (const L of PREREQ[t.letter]) if (!c.talents.includes(`${t.branch}_${L.toLowerCase()}`)) return `Requires ${TALENT[`${t.branch}_${L.toLowerCase()}`].label}`;
  const need = PROF_NEED[t.letter];
  if (need && branchProf(c, t.branch) < need) return `Requires ${BRANCHES[t.branch].label} proficiency ${need} (${BRANCHES[t.branch].profs.map(p => PROFESSIONS[p].label).join('/')})`;
  if (t.letter === 'F' && !(c.deeds && c.deeds.length)) return 'Requires a major deed';
  return null;
}

export function learnTalent(c, id) {
  c.talents ||= [];
  c.talents.push(id);
  c.talentPoints -= 1;
}

export const hasTalent = (c, id) => !!(c && c.talents && c.talents.includes(id));
export const partyHas = (members, id) => members.some(c => c.health !== 'dead' && hasTalent(c, id));

// AI and delegated builds: follow the profession's natural branches, cheapest first.
const AI_BRANCHES = {
  warrior: ['offence', 'command', 'defence'], ranger: ['command', 'precision', 'logistics'],
  rogue: ['precision', 'offence', 'logistics'], mage: ['utility', 'protection', 'governance'],
  priest: ['restoration', 'protection', 'governance'], paladin: ['defence', 'command', 'protection'],
  druid: ['restoration', 'logistics', 'utility'], bard: ['command', 'governance'],
  warlock: ['protection', 'utility'], necromancer: ['utility'],
  monk: ['precision', 'defence', 'restoration'], death_knight: ['offence', 'defence', 'utility'], shaman: ['restoration', 'protection', 'logistics'],
  artificer: ['precision', 'logistics', 'protection'],
  engineer: ['logistics', 'defence', 'governance'], alchemist: ['restoration', 'precision', 'governance'],
};
export function aiPickTalent(state, c) {
  for (const br of AI_BRANCHES[legacyOf(c.profession)] || []) {
    for (const L of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const id = `${br}_${L.toLowerCase()}`;
      if (TALENT[id] && !whyNotTalent(state, c, id)) return id;
    }
  }
  return null;
}
