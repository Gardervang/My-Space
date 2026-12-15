// Schools of magic (MSC-01): magic is found, then studied, then founded, then mastered.
//
//  1. Lore. A realm learns that an art exists only when its company brings the knowledge home:
//     from a ruin's sanctum (the relic's own arts are likeliest), from a far isle, or written in a
//     rare treasure. Signs in the realm's own land (a grove, a barrow field, answered prayers,
//     leyline crystal, a thinning veil) make the matching art likelier to be recognised.
//  2. The path. Lore opens the school's founding technique (and the foundations it rests on) to
//     research. Without lore those techniques are not offered and cannot be directed.
//  3. The school. Once the founding technique is known, the crown founds the school at a seat (a
//     library, academy, temple or the like). Only a founded school casts its spells.
//  4. Mastery. Each founded school can be studied further, as research in the supernatural field:
//     Adept (II) opens the school's advanced spells; Master (III) and Grandmaster (IV) make every
//     spell of the school cheaper and its casters rest less.
// All state is plain data on the civ: civ.lore = { school: { day, how } },
// civ.schools = { school: { level, seat, day } }. Mastery is ordinary known techniques.
import { TECHS, BRANCHES } from './data.js';
import { rand } from './rng.js';
import { log, post, settledProvinces } from './sim.js';

export const SCHOOLS = {
  arcane: { label: 'Arcane', root: 'arcane_theory', seat: ['academy', 'library'], sign: null, lore: 'the grammar beneath every spell' },
  conjuration: { label: 'Conjuration', root: 'arcane_theory', seat: ['academy', 'library'], sign: 'planar', lore: 'the old way of opening gates between places' },
  abjuration: { label: 'Abjuration', root: 'warding_circles', seat: ['academy', 'library', 'temple'], sign: null, lore: 'wards that turn spells aside' },
  divination: { label: 'Divination', root: 'crystal_lore', seat: ['academy', 'library'], sign: 'leyline', lore: 'seeing far through leyline crystal' },
  evocation: { label: 'Evocation', root: 'elemental_binding', seat: ['academy', 'library'], sign: 'leyline', lore: 'binding fire, storm and earth to a will' },
  pyromancy: { label: 'Pyromancy', root: 'pyromancy', seat: ['academy', 'library', 'temple'], sign: null, lore: 'reading and commanding flame' },
  cryomancy: { label: 'Cryomancy', root: 'cryomancy', seat: ['academy', 'library', 'temple'], sign: null, lore: 'calling the cold and the long winter' },
  necromancy: { label: 'Necromancy', root: 'death_lore', seat: ['ossuary', 'academy', 'temple'], sign: 'deathly', lore: 'what the dead remember, and how they rise' },
  haruspicy: { label: 'Haruspicy', root: 'haruspicy', seat: ['temple', 'stud'], sign: null, lore: 'reading the future in sacrifice' },
  druidism: { label: 'Druidism', root: 'grove_rites', seat: ['grove', 'temple'], sign: 'verdant', lore: 'the rites by which groves answer' },
  divine: { label: 'Divine', root: 'liturgy', seat: ['temple'], sign: 'divine', lore: 'prayers that are answered' },
  illusion: { label: 'Illusion', root: 'veil_studies', seat: ['academy', 'library'], sign: 'planar', lore: 'how thin the veil of the world can be made' },
  demonology: { label: 'Demonology', root: 'rift_lore', seat: ['academy', 'library', 'temple'], sign: 'planar', lore: 'the names of what waits beyond the rifts' },
  exorcism: { label: 'Exorcism', root: 'exorcism', seat: ['temple'], sign: 'divine', lore: 'driving out what does not belong' },
  transmutation: { label: 'Transmutation', root: 'reality_weaving', seat: ['academy', 'library'], sign: 'leyline', lore: 'reweaving the substance of the land' },
};
export const SCHOOL_ORDER = Object.keys(SCHOOLS);
export const schoolKey = (label) => SCHOOL_ORDER.find(k => SCHOOLS[k].label === label) || null;

export const MSC = {
  found: { gold: 150, authority: 30 },     // the price of founding a school
  mastery: [null, null, 300, 550, 850],    // research cost of levels II–IV
  advanced: 2,                             // the level that opens a school's advanced spells
  cut: [0, 0, 0, 0.15, 0.3],               // by level: lower spell costs and shorter rests
  affinity: 3, sign: 3, path: 6,                    // how much likelier a relic's own arts, and arts with a sign at home
  treasure: { legendary: 0.4, epic: 0.2 }, // chance a fine treasure carries a written art
  voyage: 1,                               // a recovered far-isle treasure always teaches an art
};
// A realm's chosen path inclines its scholars to recognise its own arts
export const PATH_ARTS = { deathly: ['necromancy'], verdant: ['druidism'] };
// Which arts each relic of the old world (sites.js VARIANTS) is likeliest to teach
export const RELIC_ARTS = {
  engineers: ['arcane', 'conjuration', 'transmutation'],
  wardens: ['abjuration', 'exorcism', 'necromancy'],
  archivists: ['arcane', 'divination', 'transmutation'],
  starwatchers: ['divination', 'evocation', 'cryomancy'],
  healers: ['divine', 'necromancy', 'druidism'],
  forgewrights: ['pyromancy', 'evocation', 'transmutation'],
  beastcallers: ['haruspicy', 'druidism', 'illusion'],
  tidewrights: ['cryomancy', 'evocation', 'conjuration'],
  dreamers: ['illusion', 'demonology', 'divination'],
};

const ROMAN = ['', 'I', 'II', 'III', 'IV'];
export const LEVEL_NAMES = ['', 'Founded', 'Adept', 'Master', 'Grandmaster'];
// Mastery is research: techniques school_<k>_<level>, offered only to a realm that has founded the school.
for (const k of SCHOOL_ORDER) {
  for (let n = 2; n <= 4; n++) {
    const id = `school_${k}_${n}`, S = SCHOOLS[k];
    TECHS[id] = {
      field: 'supernatural', cost: MSC.mastery[n], label: `${S.label} ${ROMAN[n]}: ${LEVEL_NAMES[n]}`, mastery: k, level: n, path: 'magical',
      req: n === 2 ? [S.root] : [`school_${k}_${n - 1}`],
      effect: n === 2 ? `Your school of ${S.label} reaches the rank of adepts: its advanced spells can be cast.`
        : `Your school of ${S.label} reaches the rank of ${n === 3 ? 'masters' : 'grandmasters'}: its spells cost ${Math.round(MSC.cut[n] * 100)}% less and its casters rest ${Math.round(MSC.cut[n] * 100)}% less.`,
    };
  }
}
// The founding techniques: lore, not chance, opens them (their old evidence gates give way to lore)
export const ROOTS = [...new Set(SCHOOL_ORDER.map(k => SCHOOLS[k].root))];
for (const id of ROOTS) { TECHS[id].schoolRoot = true; delete TECHS[id].evidence; }

export const hasLore = (civ, k) => !!civ.lore?.[k];
export const schoolOf = (civ, k) => civ.schools?.[k] || null;
export const schoolLevel = (civ, k) => {
  const s = civ.schools?.[k]; if (!s) return 0;
  let n = 1; while (n < 4 && civ.known[`school_${k}_${n + 1}`]) n++;
  return n;
};
// The techniques a realm's lore has opened: each art's founding technique and the founding
// techniques it rests on (Exorcism needs Liturgy and Warding circles, and those Arcane theory).
export function pathTechs(civ) {
  const out = new Set();
  const add = (id) => {
    if (out.has(id)) return; out.add(id);
    for (const r of TECHS[id].req || []) if (TECHS[r]?.schoolRoot) add(r);
  };
  for (const k of SCHOOL_ORDER) if (hasLore(civ, k)) add(SCHOOLS[k].root);
  return out;
}
// The gate read by techAvailable (sim.js) and the catalogue
export function schoolGate(civ, id) {
  const t = TECHS[id];
  if (t.engine && !civ.schematics?.[t.engine]) return false; // IND-01: industry is found, like the arts
  if (t.mastery) return !!schoolOf(civ, t.mastery);
  if (t.schoolRoot) return pathTechs(civ).has(id);
  return true;
}

// Knowledge of a founding technique gained some other way (an origin, a decision) brings its lore.
export function loreFromKnown(civ, tech, how) {
  for (const k of SCHOOL_ORDER) if (SCHOOLS[k].root === tech && !hasLore(civ, k)) (civ.lore ||= {})[k] = { day: 1, how };
}
// The lore of an art reaches the realm. Opens the path: the founding technique joins the offers.
export function gainLore(state, civ, k, how) {
  if (!SCHOOLS[k] || hasLore(civ, k)) return false;
  (civ.lore ||= {})[k] = { day: state.day || 1, how };
  const S = SCHOOLS[k], T = TECHS[S.root];
  if (T.branch && BRANCHES[T.branch]) (civ.magic ||= {})[T.branch] ||= state.day || 1; // the branch is no longer a rumour
  const r = civ.research[T.field];
  const ready = !civ.known[S.root] && (T.req || []).every(x => civ.known[x]);
  if (ready && r && !r.offers.includes(S.root) && r.active !== S.root) r.offers.push(S.root);
  log(state, civ.id, `${how}: the lore of ${S.label}, ${S.lore}. ${civ.known[S.root] ? `Your scholars already know ${T.label}: the school can be founded.` : ready ? `${T.label} is now among your research offers.` : `The path to ${T.label} is open, once its foundations are known.`}`, true);
  return true;
}

// Which art a find teaches: weighted to the relic's own arts and to the signs in the realm's land,
// never one already known. Its own random stream, so finds never shift the odds of anything else.
export function drawArt(state, civ, relic = null) {
  const opts = SCHOOL_ORDER.filter(k => !hasLore(civ, k));
  if (!opts.length) return null;
  const w = opts.map(k => (RELIC_ARTS[relic]?.includes(k) ? MSC.affinity : 1) * (SCHOOLS[k].sign && civ.magic?.[SCHOOLS[k].sign] ? MSC.sign : 1) * (PATH_ARTS[civ.path]?.includes(k) ? MSC.path : 1));
  let x = rand(state, 'lore') * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < opts.length; i++) { if (x < w[i]) return opts[i]; x -= w[i]; }
  return opts[opts.length - 1];
}

// ------------------------------------------------------------------ founding
const seatsOf = (state, civ, k) => settledProvinces(state, civ).filter(p => p.settlement.buildings.some(b => SCHOOLS[k].seat.includes(b.type)));
export function whyNotFound(state, civ, k, prov) {
  const S = SCHOOLS[k];
  if (!S) return 'No such school';
  if (schoolOf(civ, k)) return 'Already founded';
  if (!hasLore(civ, k)) return 'Your realm has not found the lore of this art';
  if (!civ.known[S.root]) return `Research ${TECHS[S.root].label} first`;
  const p = prov != null ? state.provinces[prov] : seatsOf(state, civ, k)[0];
  const list = S.seat.map(b => `${/^[aeiou]/.test(b) ? 'an' : 'a'} ${b}`).join(' or ');
  if (!p || p.owner !== civ.id || !p.settlement) return `Needs a town of yours with ${list} to house the school`;
  if (!p.settlement.buildings.some(b => S.seat.includes(b.type))) return `${p.name} has no ${S.seat.join(' or ')} to house the school`;
  if (civ.stock.gold < MSC.found.gold) return `Needs ${MSC.found.gold} gold`;
  if (civ.authority < MSC.found.authority) return `Needs ${MSC.found.authority} Authority`;
  return null;
}
export function foundSchool(state, civ, k, prov) {
  const why = whyNotFound(state, civ, k, prov); if (why) return why;
  const p = prov != null ? state.provinces[prov] : seatsOf(state, civ, k)[0];
  post(civ, 'gold', -MSC.found.gold, 'schools');
  post(civ, 'authority', -MSC.found.authority, 'schools');
  (civ.schools ||= {})[k] = { level: 1, seat: p.id, day: state.day };
  const r = civ.research.supernatural, next = `school_${k}_2`;
  if (r && !civ.known[next] && !r.offers.includes(next) && r.active !== next) r.offers.push(next);
  log(state, civ.id, `${civ.short} founds a school of ${SCHOOLS[k].label} at ${p.name}. Its spells can now be cast; deeper study (${TECHS[next].label}) is among your research offers.`, true);
  return null;
}

// What the school's level does to a spell of it (magic.js)
export const spellTier = (spell) => { const k = schoolKey(spell.school); return k && spell.tech !== SCHOOLS[k].root ? 2 : 1; };
export function schoolBar(civ, spell) {
  const k = schoolKey(spell.school); if (!k) return null;
  const n = schoolLevel(civ, k);
  if (!n) return hasLore(civ, k) ? `Found a school of ${SCHOOLS[k].label} first` : `Your realm has not found the lore of ${SCHOOLS[k].label}`;
  if (spellTier(spell) >= 2 && n < MSC.advanced) return `Needs a school of ${SCHOOLS[k].label} of adepts (${TECHS[`school_${k}_2`].label})`;
  return null;
}
// MPA-01: the path the realm took with its magic (arcana.js) moves the cut too. A devoted art grows
// stronger with each step of devotion, and stronger still once bound; the realm's other arts weaken,
// most of all in a realm the magic has made its pawn. Breadth (one art among many) eases every art.
export const MPA = { devote: 0.1, other: 0.05, broad: 0.04, broadMax: 0.2, control: 0.2, pawn: 0.35, pawnOther: 0.25, sated: 0.1, satedAt: 25, cutMax: 0.85 };
export function pathCut(civ, k) {
  const d = civ.devotion, b = civ.bound;
  let c = Math.min(MPA.broadMax, MPA.broad * (civ.breadth || 0));
  if (d?.art === k) c += d.depth * MPA.devote;
  else if (d?.art) c -= d.depth * MPA.other;
  if (b?.art === k) c += (b.fate === 'control' ? MPA.control : MPA.pawn) + (b.fate === 'pawn' && (b.hunger ?? 100) <= MPA.satedAt ? MPA.sated : 0); // a well-fed art is stronger still
  else if (b?.fate === 'pawn') c -= MPA.pawnOther;
  return Math.round(c * 100) / 100;
}
export const schoolCut = (civ, spell) => { const k = schoolKey(spell.school); return k ? Math.min(MPA.cutMax, (MSC.cut[schoolLevel(civ, k)] || 0) + pathCut(civ, k)) : 0; };

// The computer's crown founds a school as soon as it can.
export function aiSchools(state, civ, act) {
  for (const k of SCHOOL_ORDER) {
    if (schoolOf(civ, k) || !hasLore(civ, k) || !civ.known[SCHOOLS[k].root]) continue;
    const seat = seatsOf(state, civ, k)[0];
    if (seat && civ.stock.gold - MSC.found.gold > 100 && !whyNotFound(state, civ, k, seat.id)) act(state, civ, { type: 'foundSchool', school: k, prov: seat.id }, `Found a school of ${SCHOOLS[k].label} at ${seat.name}.`);
  }
}

// What the realm can see: every art, with how far it has come.
export function schoolsView(state, civ) {
  return SCHOOL_ORDER.map(k => {
    const S = SCHOOLS[k], s = schoolOf(civ, k), lvl = schoolLevel(civ, k);
    const stage = s ? 'founded' : civ.known[S.root] && hasLore(civ, k) ? 'ready' : hasLore(civ, k) ? 'path' : 'unknown';
    return { k, label: S.label, stage, level: lvl, levelName: LEVEL_NAMES[lvl] || '', lore: civ.lore?.[k] || null, root: S.root, seat: s ? state.provinces[s.seat]?.name : null, seats: S.seat,
      sign: S.sign && civ.magic?.[S.sign] ? BRANCHES[S.sign]?.label || S.sign : null, next: lvl && lvl < 4 ? `school_${k}_${lvl + 1}` : null, why: stage === 'ready' ? whyNotFound(state, civ, k) : null };
  });
}

// The advanced arts of each school (the techniques of its tier-II spells; checked against SPELLS by the tests)
export const ADVANCED = { evocation: ['stormcalling'], conjuration: ['planar_summoning'], necromancy: ['reanimation'], haruspicy: ['blood_augury'], pyromancy: ['inferno_lore'], cryomancy: ['deep_winter'], arcane: ['spellweaving'] };
// Older saves: arts already practised keep their schools (founded, and adept if an advanced art is known).
export function migrateSchools(state) {
  for (const civ of state.civs) {
    if (civ.schools) continue;
    civ.schools = {}; civ.lore ||= {};
    for (const k of SCHOOL_ORDER) {
      const root = SCHOOLS[k].root;
      if (!civ.known[root]) continue;
      civ.lore[k] ||= { day: 1, how: 'Known before the schools were founded' };
      civ.schools[k] = { level: 1, seat: civ.capital, day: 1 };
      if ((ADVANCED[k] || []).some(t => civ.known[t])) civ.known[`school_${k}_2`] = 1; // its advanced arts stay castable
    }
  }
}
