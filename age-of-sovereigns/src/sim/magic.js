// ASP-2 · The strategic spellbook: magic as new verbs, not better numbers.
//
// A known technique opens a spell. A spell costs mana crystals (and some soul essence), is cast on
// a target on the map (a province, your army, an enemy army) and acts through the simulation's own
// machinery, so its consequences spread like any other change:
//   Verdant Renewal     farms of one town yield more for a year (a province modifier on production)
//   Summon Rain         a province's rain is doubled for half a year, and the basin's drought breaks:
//                       the extra water runs downstream to every town below (water.js)
//   Divine Restoration  a troubled town is calmed: stability, and happiness for half a year
//   Farsight            divination: a province and the land around it are surveyed from afar
//   Greater Ward        a town is warded for two years: hostile spells on it or on armies in it fail
//   Veil of Shadows     an army is hidden from other courts' scouts and maps for three months
//   Arcane Gateway      an army steps through a gate from one of your towns to another
//   Raise the Fallen    the dead of a recent battlefield rise to march with your army there
//   Firestorm           elemental fire on an enemy army at war, within reach of your land or armies
//   Blight              a curse on an enemy town at war: its farms wither for half a year
// Each spell has a cooldown per realm. Counterplay: wards (Warding circles) turn hostile magic aside,
// and the hostile spells are acts of war, so they need a war. Rival courts cast too (aiMagic).
// State: civ.spellCd {spell: day}, p.ward / p.rain {until}, a.veil (day), civ.mods for yields.

import { post, log, settledProvinces } from './sim.js';
import { atWar, inBattle, killFrom } from './war.js';
import { rand } from './rng.js';
import { basins } from './water.js';

import { manaFactor } from './unions.js';

export const SPELLS = {
  verdant_renewal: { label: 'Verdant Renewal', school: 'Druidism', icon: '❦', tech: 'grove_rites', mana: 60, cd: 60, target: 'own_town',
    text: 'Restore fertility and quicken the fields of one of your towns: its farms yield 30% more for a year.' },
  summon_rain: { label: 'Summon Rain', school: 'Evocation', icon: '☂', tech: 'stormcalling', mana: 90, cd: 120, target: 'land',
    text: 'Call rain over a province for half a year: twice the rain, and any drought in its river basin breaks. The water runs on downstream.' },
  divine_restoration: { label: 'Divine Restoration', school: 'Divine', icon: '✚', tech: 'liturgy', mana: 50, cd: 90, target: 'own_town',
    text: 'Bless a troubled town: +15 stability now and +6 happiness for half a year.' },
  farsight: { label: 'Farsight', school: 'Divination', icon: '◉', tech: 'crystal_lore', mana: 40, cd: 30, target: 'any',
    text: 'Look from afar: the province is surveyed at once, and the land around it comes into view.' },
  greater_ward: { label: 'Greater Ward', school: 'Abjuration', icon: '⛨', tech: 'warding_circles', mana: 120, cd: 180, target: 'own_town',
    text: 'Ward a town for two years: hostile spells cast on it, or on armies standing in it, are turned aside.' },
  veil_of_shadows: { label: 'Veil of Shadows', school: 'Illusion', icon: '☾', tech: 'veil_studies', mana: 80, cd: 90, target: 'own_army',
    text: 'Hide an army from ordinary enemy intelligence for three months: other courts do not see it on their maps.' },
  arcane_gateway: { label: 'Arcane Gateway', school: 'Conjuration', icon: '⌬', tech: 'arcane_theory', mana: 150, cd: 120, target: 'own_army', second: 'own_town',
    text: 'Open a gate: an army standing in one of your towns steps through to another of your towns at once.' },
  raise_fallen: { label: 'Raise the Fallen', school: 'Necromancy', icon: '☠', tech: 'reanimation', mana: 30, essence: 20, cd: 60, target: 'own_army',
    text: 'The dead of a battle fought here in the last four months rise and join this army: a quarter of those who fell.' },
  firestorm: { label: 'Firestorm', school: 'Evocation', icon: '♨', tech: 'elemental_binding', mana: 140, cd: 90, target: 'enemy_army',
    text: 'Fire from the sky on an enemy army at war, on or next to your land or an army of yours: an eighth of its soldiers fall and its morale breaks.' },
  blight: { label: 'Blight', school: 'Necromancy', icon: '⚘', tech: 'death_lore', mana: 100, essence: 10, cd: 120, target: 'enemy_town',
    text: 'Curse an enemy town at war: its farms yield 40% less for half a year.' },
  // ASP-5: the late arts
  summon_host: { label: 'Summon the Host', school: 'Conjuration', icon: '⚝', tech: 'planar_summoning', mana: 160, cd: 180, target: 'own_army',
    text: 'Spirits called from beyond the Veil ride with an army: its morale is restored in full and it gains 25 experience.' },
  weave_land: { label: 'Weave the Land', school: 'Transmutation', icon: '✺', tech: 'reality_weaving', mana: 250, cd: 720, target: 'own_town',
    text: 'Reweave a town\'s land at its roots: its farms yield 25% more for good, and curses laid on its fields are undone.' },
};
export const SPELL_ORDER = Object.keys(SPELLS);
export const MAGIC = { wardDays: 720, rainDays: 180, rainMult: 2, veilDays: 90, raiseShare: 0.25, raiseDays: 120, fireShare: 0.125, fireMorale: 20 };

const armyOf = (state, id) => state.armies.find(a => a.id === id);
export const warded = (state, pid) => { const p = state.provinces[pid]; return !!(p && p.ward && p.ward.until > state.day); };
export const veiled = (state, a) => !!(a && a.veil && a.veil > state.day);
export const rainBoost = (state, p) => (p.rain2 && p.rain2.until > state.day ? MAGIC.rainMult : 1);
export const spellsKnown = (civ) => SPELL_ORDER.filter(k => civ.known[SPELLS[k].tech]);

// a recent battlefield where the dead have not yet been raised
export function battlefieldAt(state, pid) {
  for (const w of state.wars) for (const r of w.battles || []) {
    if (r.prov !== pid || state.day - r.day > MAGIC.raiseDays || r.raisedBy != null) continue;
    const fell = (r.lost?.att?.men || 0) + (r.lost?.def?.men || 0);
    if (fell > 0) return { rec: r, fell };
  }
  return null;
}
// an enemy army is within reach: on or next to your land, or next to one of your armies
function inReach(state, civ, pid) {
  const p = state.provinces[pid], near = [pid, ...p.neighbors];
  return near.some(q => state.provinces[q].owner === civ.id || state.armies.some(a => a.civ === civ.id && a.prov === q));
}

// Why a spell cannot be cast on this target now (null: it can). t = { prov, army, to }
export function whyNotCast(state, civ, id, t = {}) {
  const S = SPELLS[id];
  if (!S) return 'No such spell';
  if (!civ.known[S.tech]) return 'Your realm does not know the art';
  const cd = (civ.spellCd || {})[id];
  if (cd != null && cd > state.day) return `The casters are spent: again in ${cd - state.day} days`;
  const mana = manaCost(state, civ, id);
  if (civ.stock.mana < mana) return `Needs ${mana} mana crystals`;
  if (S.essence && (civ.stock.essence || 0) < S.essence) return `Needs ${S.essence} soul essence`;
  const p = t.prov != null ? state.provinces[t.prov] : null, a = t.army != null ? armyOf(state, t.army) : null;
  switch (S.target) {
    case 'own_town': if (!p || p.owner !== civ.id || !p.settlement) return 'Choose a town of yours'; break;
    case 'land': if (!p || (civ.knowledge[p.id] || 0) < 1) return 'Choose land your realm knows'; break;
    case 'any': if (!p) return 'Choose a province'; if ((civ.knowledge[p.id] || 0) >= 2 && p.neighbors.every(n => (civ.knowledge[n] || 0) >= 1)) return 'That land is already known'; break;
    case 'own_army': if (!a || a.civ !== civ.id) return 'Choose an army of yours'; break;
    case 'enemy_army': if (!a || !atWar(state, civ.id, a.civ)) return 'Choose an enemy army at war with you'; break;
    case 'enemy_town': if (!p || p.owner == null || !p.settlement || !atWar(state, civ.id, p.owner)) return 'Choose a town of a realm you are at war with'; break;
    default: break;
  }
  if (id === 'arcane_gateway') {
    const from = state.provinces[a.prov];
    if (from.owner !== civ.id || !from.settlement) return 'The army must stand in one of your towns';
    if (a.path && a.path.length) return 'The army is on the march';
    if (inBattle(state, a)) return 'The army is in battle';
    const to = t.to != null ? state.provinces[t.to] : null;
    if (!to || to.owner !== civ.id || !to.settlement || to.id === a.prov) return 'Choose another town of yours to open the gate to';
  }
  if (id === 'raise_fallen' && !battlefieldAt(state, a.prov)) return 'No battle was fought here in the last four months';
  if (id === 'firestorm') {
    if (!inReach(state, civ, a.prov)) return 'Too far: the army must be on or next to your land or one of your armies';
    if (warded(state, a.prov)) return `${state.provinces[a.prov].name} is warded: the fire is turned aside`;
  }
  if (id === 'blight' && warded(state, p.id)) return `${p.name} is warded: the curse is turned aside`;
  if (id === 'veil_of_shadows' && veiled(state, a)) return 'The army is already veiled';
  if (id === 'greater_ward' && warded(state, p.id)) return 'The town is already warded';
  if (id === 'weave_land' && (civ.mods || []).some(m => m.prov === p.id && m.src === S.label)) return `${p.name} is already rewoven`;
  if (id === 'summon_host' && (a.morale ?? 100) >= 100 && (a.exp || 0) >= 100) return 'The army needs no spirits';
  return null;
}

// Cast a spell. Returns null or why not.
export function castSpell(state, civ, id, t = {}) {
  const why = whyNotCast(state, civ, id, t);
  if (why) return why;
  const S = SPELLS[id];
  post(civ, 'mana', -manaCost(state, civ, id), 'spells');
  if (S.essence) post(civ, 'essence', -S.essence, 'spells');
  state.fx = (state.fx || []).filter(f => state.day - f.day < 60); // ASP-9: the marks a spell leaves on the map
  state.fx.push({ spell: id, prov: t.prov ?? (t.army != null ? armyOf(state, t.army)?.prov : null), to: t.to ?? null, day: state.day });
  (civ.spellCd ||= {})[id] = state.day + Math.round(S.cd * (id === 'arcane_gateway' && civ.known.spatial_manipulation ? 0.5 : 1)); // ASP-5: space folded
  civ.stats ||= {}; civ.stats.spells = (civ.stats.spells || 0) + 1;
  const p = t.prov != null ? state.provinces[t.prov] : null, a = t.army != null ? armyOf(state, t.army) : null;
  let what = '';
  switch (id) {
    case 'verdant_renewal':
      (civ.mods ||= []).push({ key: 'b_farm', amt: 30, until: state.day + 360, prov: p.id, src: S.label });
      if (p.env) p.env.verdant = Math.min(100, (p.env.verdant || 0) + 4);
      what = `the fields of ${p.name} quicken`; break;
    case 'summon_rain': {
      p.rain2 = { until: state.day + MAGIC.rainDays, by: civ.id };
      let broke = false;
      if (state.droughts) for (const [r, d] of Object.entries(state.droughts)) if (d && rootOf(state, p.id) === Number(r)) { delete state.droughts[r]; broke = true; }
      what = `rain falls over ${p.name}${broke ? ' and the drought breaks' : ''}`; break;
    }
    case 'divine_restoration':
      p.stability = Math.min(100, (p.stability ?? 50) + 15);
      (civ.mods ||= []).push({ key: 'happiness', amt: 6, until: state.day + 180, prov: p.id, src: S.label });
      what = `${p.name} is blessed`; break;
    case 'farsight': {
      civ.knowledge[p.id] = 2;
      for (const n of p.neighbors) civ.knowledge[n] = Math.max(civ.knowledge[n] || 0, 1);
      what = `the seers look upon ${p.name}`; break;
    }
    case 'greater_ward': p.ward = { until: state.day + MAGIC.wardDays, by: civ.id }; what = `${p.name} is warded`; break;
    case 'veil_of_shadows': a.veil = state.day + MAGIC.veilDays; what = `the ${a.name} vanishes from sight`; break;
    case 'arcane_gateway': {
      const from = state.provinces[a.prov].name;
      a.prov = t.to; a.path = []; a.daysLeft = 0;
      what = `the ${a.name} steps through a gate from ${from} to ${state.provinces[t.to].name}`; break;
    }
    case 'raise_fallen': {
      const bf = battlefieldAt(state, a.prov), n = Math.max(1, Math.round(bf.fell * MAGIC.raiseShare));
      bf.rec.raisedBy = civ.id;
      a.dead = (a.dead || 0) + n;
      civ.stats.raised = (civ.stats.raised || 0) + n;
      what = `${n.toLocaleString('en')} of the fallen at ${state.provinces[a.prov].name} rise to march with the ${a.name}`; break;
    }
    case 'firestorm': {
      const n = Math.max(1, Math.floor(a.men * MAGIC.fireShare));
      killFrom(state, a, 'men', Math.min(a.men, n));
      a.morale = Math.max(0, (a.morale ?? 100) - MAGIC.fireMorale);
      const foe = state.civs[a.civ];
      log(state, foe.id, `Fire fell from the sky on the ${a.name}: ${n.toLocaleString('en')} soldiers died, and ${civ.short}'s mages are blamed.`, true);
      what = `fire falls on ${foe.short}'s ${a.name}: ${n.toLocaleString('en')} fall`; break;
    }
    case 'blight': {
      const foe = state.civs[p.owner];
      (foe.mods ||= []).push({ key: 'b_farm', amt: -40, until: state.day + 180, prov: p.id, src: `${civ.short}'s blight` });
      log(state, foe.id, `A blight from ${civ.short} withers the fields of ${p.name}.`, true);
      what = `the fields of ${foe.short}'s ${p.name} wither`; break;
    }
    case 'summon_host':
      a.morale = 100; a.exp = Math.min(100, (a.exp || 0) + 25);
      what = `spirits from beyond the Veil ride with the ${a.name}`; break;
    case 'weave_land': {
      (civ.mods ||= []).push({ key: 'b_farm', amt: 25, until: state.day + 365 * 1000, prov: p.id, src: S.label });
      let undone = 0;
      for (const c of state.civs) if (c.mods) { const n = c.mods.length; c.mods = c.mods.filter(m => !(m.prov === p.id && m.key === 'b_farm' && m.amt < 0)); undone += n - c.mods.length; }
      what = `the land of ${p.name} is rewoven${undone ? ' and the curses on its fields come undone' : ''}`; break;
    }
    default: break;
  }
  log(state, civ.id, `${S.label}: ${what}.`);
  return null;
}

// the river basin a province drains into (water.js keeps the map)
function rootOf(state, pid) { const b = basins(state); return b ? b.root[pid] : null; }

// Rival courts cast too: a realm with mana to spare blesses its own towns, wards the threatened
// ones and turns fire on enemy armies near its land. One spell a month at most.
export function aiMagic(state) {
  for (const civ of state.civs) {
    if (!civ.ai || civ.stock.mana < 60) continue;
    const known = spellsKnown(civ);
    if (!known.length) continue;
    if (rand(state, 'magic:' + civ.id) > 0.35) continue;
    const towns = settledProvinces(state, civ);
    const tries = [];
    if (known.includes('firestorm')) for (const a of state.armies) if (atWar(state, civ.id, a.civ) && a.men >= 1000) tries.push(['firestorm', { army: a.id }]);
    if (known.includes('greater_ward')) for (const p of towns) if (state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id))) && p.settlement.tier >= 2) tries.push(['greater_ward', { prov: p.id }]);
    if (known.includes('divine_restoration')) for (const p of towns) if ((p.stability ?? 50) < 40) tries.push(['divine_restoration', { prov: p.id }]);
    if (known.includes('verdant_renewal')) { const p = [...towns].sort((x, y) => y.pop.civilians - x.pop.civilians)[0]; if (p) tries.push(['verdant_renewal', { prov: p.id }]); }
    for (const [id, t] of tries) if (!castSpell(state, civ, id, t)) break;
  }
}

// The spell's line in the interface: label, cost and what it does.
// ASP-7: an arcane concord shares the burden of the rites
export const manaCost = (state, civ, id) => Math.round(SPELLS[id].mana * (civ ? manaFactor(state, civ) : 1));
export function costText(id) { const S = SPELLS[id]; return `${S.mana} mana${S.essence ? ` + ${S.essence} essence` : ''}`; }
