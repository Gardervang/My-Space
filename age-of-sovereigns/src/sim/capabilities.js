// CAP-01 · Capabilities: one rule layer for what a person, and so a company, can do at all
// (Design Development V3, part III: "Classes must grant distinct actions, not merely numerical
// modifiers… a clever warrior can investigate, but cannot detect magic").
//
// Thirteen capabilities (Seafaring came with VOY-01). Each is granted by a class (one's own calling, or a second calling trained
// to 4), by a talent, by a background trait, or, for the few that natural aptitude can supply, by a
// high attribute. Attributes and skills still set the odds; capabilities decide whether an
// approach can be attempted at all, and by whom. A missing capability does not only lower odds:
// it closes the option, or hides a danger (a party without Arcane or Perception is not warned
// that forcing a ward-door will rouse its guardian).
//
// Every ruin node keeps at least one approach that needs nothing but nerve (force, clear, advance,
// fight), so no company is ever locked out of a site: only of its better ways in.

export const CAPS = {
  combat:        { label: 'Combat',        classes: ['warrior', 'paladin', 'death_knight', 'monk'], attr: ['str', 15], desc: 'Fighting guardians and outlaws as a trained hand.' },
  endurance:     { label: 'Endurance',     classes: ['warrior', 'monk', 'druid', 'paladin'], attr: ['sta', 15], desc: 'Long marches, cold water, heavy loads.' },
  investigation: { label: 'Investigation', classes: ['mage', 'bard', 'rogue', 'alchemist', 'artificer', 'engineer', 'priest', 'necromancer'], attr: ['int', 14], desc: 'Reading inscriptions, records and the notes of the dead.' },
  arcane:        { label: 'Arcane',        classes: ['mage', 'warlock', 'necromancer', 'artificer', 'death_knight'], marks: ['arcane_sensitive'], talents: ['utility_a'], desc: 'Detecting wards and enchantments; reading what the old powers left.' },
  spiritual:     { label: 'Spiritual',     classes: ['priest', 'paladin', 'shaman', 'monk'], desc: 'Rites, prayers and the bindings of the dead.' },
  natural:       { label: 'Natural',       classes: ['druid', 'ranger', 'shaman'], desc: 'Living magic, beasts and the will of the wild.' },
  engineering:   { label: 'Engineering',   classes: ['rogue', 'artificer', 'engineer', 'mage', 'alchemist'], desc: 'Mechanisms, sluices, hoists, bridges and what to cut.' },
  infiltration:  { label: 'Infiltration',  classes: ['rogue', 'monk', 'ranger', 'bard'], attr: ['dex', 15], desc: 'Locks, traps, silent movement and false papers.' },
  diplomacy:     { label: 'Diplomacy',     classes: ['bard', 'priest', 'paladin', 'warlock'], attr: ['cha', 15], desc: 'Talking a way past, and secret talks with courts.' },
  survival:      { label: 'Survival',      classes: ['ranger', 'druid', 'shaman'], marks: ['wayfarer'], desc: 'Paths, weather and finding a way round.' },
  medicine:      { label: 'Medicine',      classes: ['priest', 'druid', 'shaman', 'alchemist'], talents: ['restoration_b'], desc: 'Treating wounds in the field.' },
  perception:    { label: 'Perception',    classes: ['ranger', 'rogue', 'monk'], marks: ['observant'], attr: ['wis', 15], desc: 'Noticing traps, watchers and the signs of danger.' },
  // VOY-01: the thirteenth, for voyages
  seafaring:     { label: 'Seafaring',     classes: ['ranger', 'rogue', 'shaman'], marks: ['wayfarer'], peoples: ['lizardfolk'], desc: 'Reading sky and current, piloting, handling a ship in weather.' },
};
export const CAP_ORDER = Object.keys(CAPS);
const SECOND = 4; // a second calling trained this far grants its capabilities too

// Why this person has the capability (a short source), or null.
export function capSource(c, id) {
  const C = CAPS[id];
  if (!c || !C || c.health === 'dead') return null;
  if (C.classes.includes(c.profession)) return c.profession.replace(/_/g, ' ');
  const second = C.classes.find(k => (c.prof[k] || 0) >= SECOND);
  if (second) return `trained ${second.replace(/_/g, ' ')}`;
  const t = (C.talents || []).find(x => (c.talents || []).includes(x));
  if (t) return 'talent';
  const m = (C.marks || []).find(x => (c.marks || []).includes(x));
  if (m) return m.replace(/_/g, '-');
  if ((C.peoples || []).includes(c.ancestry)) return `born to the water (${c.ancestry})`;
  if (C.attr && (c.attrs[C.attr[0]] || 0) >= C.attr[1]) return `${C.attr[0].toUpperCase()} ${c.attrs[C.attr[0]]}`;
  return null;
}
export const hasCap = (c, id) => !!capSource(c, id);
export function capsOf(c) { return CAP_ORDER.filter(id => hasCap(c, id)); }

// A group's capabilities: who provides each (the fit only: the dead, the gravely hurt and the
// imprisoned provide nothing).
export function groupCaps(members) {
  const fit = members.filter(c => c && c.health !== 'dead' && c.health !== 'grave' && c.status !== 'prisoner');
  return Object.fromEntries(CAP_ORDER.map(id => [id, fit.filter(c => hasCap(c, id))]));
}
export function missingCaps(members) {
  const g = groupCaps(members);
  return CAP_ORDER.filter(id => !g[id].length);
}
export function whoCan(id) {
  const C = CAPS[id];
  const parts = C.classes.slice(0, 4).map(k => k.replace(/_/g, ' '));
  return parts.join(', ') + (C.attr ? `, or ${C.attr[0].toUpperCase()} ${C.attr[1]}+` : '');
}
export const needText = (id) => `Needs ${CAPS[id].label} (${whoCan(id)})`;

// ------------------------------------------------------------------ ruins
// The capability an approach needs: its own `cap` if it names one (null: anyone may try),
// otherwise by the kind of act. Physical, survival and movement are open to all.
const TAG_CAP = { Mechanical: 'engineering', Stealth: 'infiltration', Intellectual: 'investigation', Social: 'diplomacy', Supernatural: 'arcane' };
export function approachCap(ap) {
  if (!ap || !ap.attr) return null;
  if (Object.prototype.hasOwnProperty.call(ap, 'cap')) return ap.cap;
  return TAG_CAP[ap.tag] || null;
}

// ------------------------------------------------------------------ operations
// What a planned operation needs from the members who go.
export function opCaps(plan, techField) {
  const out = [];
  if (plan.cover === 'covert') out.push('infiltration');
  if (plan.kind === 'intel') out.push('investigation');
  if (plan.kind === 'knowledge') out.push(techField === 'engineering' ? 'engineering' : techField === 'supernatural' ? 'arcane' : techField === 'nature' ? 'natural' : 'investigation');
  if (plan.kind === 'sabotage') out.push('engineering');
  if (plan.kind === 'rescue') out.push('infiltration');
  if (plan.kind === 'parley') out.push('diplomacy');
  return [...new Set(out)];
}
