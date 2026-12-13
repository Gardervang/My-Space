// ASP-10: ruler ambitions and the legacies of reigns. Each ruler brings a personal aim, drawn from
// who they are (their class), what the realm has lived through (a lost war, land held by others, a
// holy city in unbelieving hands) and what it has done (libraries, roads, great works). The court is
// offered three and chooses one; a court that does not choose within a year takes the first. An aim
// has a measure and a deadline (and every aim ends with the reign):
//   fulfilled  +legitimacy, +Authority, a line in the chronicle, and an epithet the ruler keeps in the
//              list of past rulers ("Aldis the Scholar")
//   failed     a little legitimacy is lost, and the chronicle remembers the unfinished aim
// The list of past reigns, each with its aim and its outcome, is the realm's history told as chapters.
import { TECHS, GREAT_WORKS, CAPS } from './data.js';
import { log, post } from './sim.js';
import { rand } from './rng.js';
import { chronicle } from './legacy.js';

export const REIGN = {
  offers: 3,
  chooseDays: 360,       // a court that does not choose takes the first aim
  reward: { legit: 12, authority: 50 },
  failLegit: 5,
  nextYears: 4,          // after an aim is fulfilled, the ruler sets another after this many years
};

const YEAR = 365;
const owned = (st, c) => st.provinces.filter(p => p.owner === c.id);
const towns = (st, c) => owned(st, c).filter(p => p.settlement);
const count = (st, c, ...types) => towns(st, c).reduce((s, p) => s + p.settlement.buildings.filter(b => types.includes(b.type)).length, 0);
const pop = (st, c) => towns(st, c).reduce((s, p) => s + (p.pop?.civilians || 0), 0);
const atWar = (st, c) => st.wars.some(w => !w.ended && (w.att.includes(c.id) || w.def.includes(c.id)));
const charted = (c) => Object.values(c.knowledge || {}).filter(k => k >= 2).length;
const allies = (st, c) => new Set([...st.treaties.filter(t => t.kind === 'alliance' && (t.a === c.id || t.b === c.id)).map(t => (t.a === c.id ? t.b : t.a)),
  ...(st.accords || []).filter(x => x.form && x.parties.includes(c.id)).flatMap(x => x.parties).filter(id => id !== c.id)]).size;
const won = (st, c, foe, since) => st.wars.some(w => w.ended != null && w.ended >= since && w.loser === foe && (w.att.includes(c.id) || w.def.includes(c.id)) && (w.att.includes(foe) || w.def.includes(foe)));
const name = (st, id) => st.civs[id]?.short || 'a rival';
const pname = (st, id) => st.provinces[id]?.name || 'a lost province';

// Each kind: who wants it (fit: 0 = not offered), how it is set (make), how it is measured (have/need), its words.
// `make` returns the goal's own data; `have` and `need` read it back.
export const AIMS = {
  library: {
    label: 'The greatest library in the world', epithet: 'the Scholar', years: 25,
    fit: (st, c) => (['mage', 'bard', 'monk'].includes(c.rulerClass) ? 3 : 1),
    make: (st, c) => ({ start: count(st, c, 'library', 'academy') }),
    have: (st, c) => count(st, c, 'library', 'academy'),
    need: (st, c, g) => Math.max(g.start + 2, 3, ...st.civs.filter(o => o.id !== c.id && !o.fallen).map(o => count(st, o, 'library', 'academy') + 1)),
    text: (st, c, g) => 'Hold more libraries and academies than any other court',
  },
  revenge: {
    label: 'Revenge', epithet: 'the Avenger', years: 20,
    fit: (st, c) => (lastDefeat(st, c) ? (['warrior', 'death_knight', 'paladin'].includes(c.rulerClass) ? 5 : 3) : 0),
    make: (st, c) => ({ foe: lastDefeat(st, c), since: st.day }),
    have: (st, c, g) => (won(st, c, g.foe, g.since) ? 1 : 0), need: () => 1,
    text: (st, c, g) => `Win a war against ${name(st, g.foe)}, who humbled the realm`,
  },
  reclaim: {
    label: 'The lost province', epithet: 'the Restorer', years: 25,
    fit: (st, c) => (lostHeld(st, c) != null ? 4 : 0),
    make: (st, c) => ({ prov: lostHeld(st, c) }),
    have: (st, c, g) => (st.provinces[g.prov]?.owner === c.id ? 1 : 0), need: () => 1,
    text: (st, c, g) => `Bring ${pname(st, g.prov)} back into the realm`,
  },
  conquest: {
    label: 'A greater realm', epithet: 'the Great', years: 20,
    fit: (st, c) => (['warrior', 'death_knight', 'paladin', 'ranger'].includes(c.rulerClass) ? 3 : 1),
    make: (st, c) => ({ start: owned(st, c).length }),
    have: (st, c) => owned(st, c).length, need: (st, c, g) => g.start + Math.max(2, Math.round(g.start * 0.15)),
    text: (st, c, g) => `Rule ${AIMS.conquest.need(st, c, g)} provinces`,
  },
  discovery: {
    label: 'A secret of the world', epithet: 'the Wise', years: 15,
    fit: (st, c) => (nextTech(st, c) ? (['mage', 'warlock', 'druid'].includes(c.rulerClass) ? 4 : 2) : 0),
    make: (st, c) => ({ tech: nextTech(st, c) }),
    have: (st, c, g) => (c.known[g.tech] ? 1 : 0), need: () => 1,
    text: (st, c, g) => `Learn ${TECHS[g.tech]?.label || 'a new art'}`,
  },
  wonder: {
    label: 'A wonder of the age', epithet: 'the Builder', years: 30,
    fit: (st, c) => (Object.keys(GREAT_WORKS).length ? 2 : 0),
    make: (st, c) => ({ start: (c.works || []).length }),
    have: (st, c, g) => (c.works || []).length - g.start, need: () => 1,
    text: () => 'Complete a great work',
  },
  prosperity: {
    label: 'A teeming realm', epithet: 'the Fruitful', years: 20,
    fit: (st, c) => (['druid', 'bard', 'priest'].includes(c.rulerClass) ? 3 : 2),
    make: (st, c) => ({ start: pop(st, c) }),
    have: (st, c) => pop(st, c), need: (st, c, g) => Math.round(g.start * 1.2 / 100) * 100,
    text: (st, c, g) => `Grow the realm's people to ${AIMS.prosperity.need(st, c, g).toLocaleString('en')}`,
  },
  treasury: {
    label: 'A full treasury', epithet: 'the Rich', years: 15,
    fit: (st, c) => (['rogue', 'bard'].includes(c.rulerClass) || c.authorityType === 'merchant_republic' || c.authorityType === 'cartel' ? 3 : 1),
    make: (st, c) => ({ want: Math.max(800, Math.round((c.stock.gold * 1.4 + 600) / 100) * 100) }),
    have: (st, c) => Math.round(c.stock.gold), need: (st, c, g) => g.want,
    text: (st, c, g) => `Gather ${g.want.toLocaleString('en')} gold in the treasury`,
  },
  peace: {
    label: 'The long peace', epithet: 'the Peaceful', years: 20,
    fit: (st, c) => (['monk', 'priest', 'bard', 'druid'].includes(c.rulerClass) ? 3 : 1),
    make: (st, c) => ({ since: st.day }),
    have: (st, c, g) => Math.floor((st.day - Math.max(g.since, c.lastWar ?? -1e9)) / YEAR), need: () => 15,
    text: () => 'Keep the realm out of war for fifteen years',
  },
  faith: {
    label: 'One faith', epithet: 'the Pious', years: 20,
    fit: (st, c) => (c.faith && c.faithPolicy !== 'secular' ? (['priest', 'paladin', 'monk'].includes(c.rulerClass) ? 4 : 1) : 0),
    make: () => ({}),
    have: (st, c) => Math.round(100 * faithShare(st, c)), need: () => 90,
    text: () => 'Bring nine in ten of the realm\'s people to the established faith',
  },
  holy: {
    label: 'The holy city', epithet: 'the Crusader', years: 25,
    fit: (st, c) => { const F = st.faiths?.[c.faith], h = F && st.provinces[F.holy]; return h && h.owner != null && h.owner !== c.id && st.civs[h.owner]?.faith !== c.faith ? 5 : 0; },
    make: (st, c) => ({ prov: st.faiths[c.faith].holy }),
    have: (st, c, g) => (st.provinces[g.prov]?.owner === c.id ? 1 : 0), need: () => 1,
    text: (st, c, g) => `Take the holy city of ${pname(st, g.prov)} from the unbelievers`,
  },
  explore: {
    label: 'The edges of the map', epithet: 'the Navigator', years: 15,
    fit: (st, c) => (charted(c) < st.provinces.length * 0.8 ? (c.rulerClass === 'ranger' ? 4 : 1) : 0),
    make: (st, c) => ({ start: charted(c) }),
    have: (st, c) => charted(c), need: (st, c, g) => Math.min(st.provinces.length, g.start + 15),
    text: (st, c, g) => `Survey ${AIMS.explore.need(st, c, g) - g.start} more provinces`,
  },
  friends: {
    label: 'A ring of friends', epithet: 'the Just', years: 15,
    fit: (st, c) => (['bard', 'paladin', 'priest'].includes(c.rulerClass) ? 3 : 1),
    make: (st, c) => ({ start: allies(st, c) }),
    have: (st, c) => allies(st, c), need: (st, c, g) => Math.max(2, g.start + 1),
    text: (st, c, g) => `Count ${AIMS.friends.need(st, c, g)} courts as allies or partners in union`,
  },
  arcane: {
    label: 'Mastery of the art', epithet: 'the Sorcerer', years: 15,
    fit: (st, c) => (Object.keys(c.known).some(t => TECHS[t]?.branch === 'arcane') ? (['mage', 'warlock'].includes(c.rulerClass) ? 4 : 1) : 0),
    make: (st, c) => ({ start: c.stats?.spells || 0 }),
    have: (st, c, g) => (c.stats?.spells || 0) - g.start, need: () => 8,
    text: () => 'Cast eight spells of state',
  },
};
export const AIM_ORDER = Object.keys(AIMS);

function lastDefeat(st, c) {
  const w = st.wars.filter(x => x.ended != null && x.loser === c.id && st.day - x.ended < 20 * YEAR).sort((a, b) => b.ended - a.ended)[0];
  if (!w) return null;
  const foes = w.att.includes(c.id) ? w.def : w.att;
  return foes.find(id => !st.civs[id]?.fallen) ?? null;
}
function lostHeld(st, c) {
  const l = (c.lost || []).filter(id => { const o = st.provinces[id]?.owner; return o != null && o !== c.id; });
  return l.length ? l[l.length - 1] : null;
}
function nextTech(st, c) {
  const open = Object.keys(TECHS).filter(t => !c.known[t] && (TECHS[t].req || []).every(r => c.known[r]) && !(TECHS[t].branch && !c.magic?.[TECHS[t].branch]));
  if (!open.length) return null;
  return open.sort((a, b) => TECHS[a].cost - TECHS[b].cost || (a < b ? -1 : 1))[Math.min(open.length - 1, 2)];
}
function faithShare(st, c) {
  let t = 0, n = 0;
  for (const p of towns(st, c)) { const k = p.pop?.civilians || 0; n += k; t += (p.faith?.[c.faith] || 0) * k; }
  return n ? t / n : 0;
}

// ------------------------------------------------------------------ the aim of the reign
export const aimOf = (c) => c.reignAim || null;
export function aimView(st, c, g = aimOf(c)) {
  if (!g) return null;
  const A = AIMS[g.kind];
  const have = A.have(st, c, g), need = A.need(st, c, g);
  return { kind: g.kind, label: A.label, text: A.text(st, c, g), have, need, share: Math.max(0, Math.min(1, need ? have / need : 0)), until: g.until, epithet: A.epithet };
}
export function offerAims(st, c) {
  const cand = AIM_ORDER.map(k => [k, AIMS[k].fit(st, c)]).filter(([, w]) => w > 0);
  const out = [];
  while (out.length < REIGN.offers && cand.length) {
    const tot = cand.reduce((s, [, w]) => s + w, 0);
    let u = rand(st, `aim:${c.id}:${out.length}`) * tot, i = 0;
    for (; i < cand.length - 1; i++) { u -= cand[i][1]; if (u <= 0) break; }
    const [k] = cand.splice(i, 1)[0];
    const g = { kind: k, ...AIMS[k].make(st, c) };
    if (AIMS[k].have(st, c, g) >= AIMS[k].need(st, c, g)) continue; // already true: no aim at all
    out.push(g);
  }
  c.aimOffers = out; c.aimOffered = st.day;
  return out;
}
export function whyNotAim(st, c, i) {
  if (c.reignAim) return 'The ruler already pursues an aim';
  if (!c.aimOffers?.[i]) return 'No such aim';
  return null;
}
export function chooseAim(st, c, i) {
  const g = c.aimOffers[i];
  c.reignAim = { ...g, set: st.day, until: st.day + AIMS[g.kind].years * YEAR, ruler: c.ruler };
  c.aimOffers = null;
  const v = aimView(st, c);
  log(st, c.id, `${c.ruler} sets the aim of the reign: ${v.label.toLowerCase()} (${v.text.charAt(0).toLowerCase() + v.text.slice(1)}).`, true);
}

function fulfil(st, c) {
  const v = aimView(st, c);
  post(c, 'authority', Math.min(REIGN.reward.authority, Math.max(0, (CAPS.authority ?? 1e9) - c.authority)), 'reign');
  c.legitimacy = Math.min(100, c.legitimacy + REIGN.reward.legit);
  c.epithet = v.epithet;
  (c.deeds ||= []).push({ ruler: c.ruler, kind: v.kind, label: v.label, text: v.text, day: st.day, done: true });
  chronicle(st, c, 'deed', `${c.ruler} ${v.epithet}`, `${v.text}: the aim of the reign is fulfilled. The people call the ruler ${v.epithet}.`, {});
  log(st, c.id, `${c.ruler} fulfils the aim of the reign (${v.label.toLowerCase()}): +${REIGN.reward.legit} legitimacy. History will remember ${c.ruler} ${v.epithet}.`, true);
  c.reignAim = null; c.aimNext = st.day + REIGN.nextYears * YEAR;
}
function fail(st, c, why) {
  const v = aimView(st, c);
  c.legitimacy = Math.max(0, c.legitimacy - REIGN.failLegit);
  (c.deeds ||= []).push({ ruler: c.reignAim.ruler || c.ruler, kind: v.kind, label: v.label, text: v.text, day: st.day, done: false });
  log(st, c.id, `${why}: ${v.text.charAt(0).toLowerCase() + v.text.slice(1)} is left undone (−${REIGN.failLegit} legitimacy).`, true);
  c.reignAim = null; c.aimNext = st.day + REIGN.nextYears * YEAR;
}

// government.js: the old reign's aim ends with it; the new ruler will be offered aims next month
export function onReignEnd(st, c) {
  if (c.reignAim) {
    const v = aimView(st, c);
    (c.deeds ||= []).push({ ruler: c.reignAim.ruler || 'the last ruler', kind: v.kind, label: v.label, text: v.text, day: st.day, done: false, died: true });
    c.reignAim = null;
  }
  const last = (c.rulers || [])[c.rulers.length - 1];
  if (last && c.epithet) last.epithet = c.epithet;
  c.epithet = null; c.aimOffers = null; c.aimNext = null;
}

export function monthlyReigns(st) {
  for (const c of st.civs) {
    if (c.fallen || !c.ruler) continue;
    const g = c.reignAim;
    if (g) {
      if (!AIMS[g.kind]) { c.reignAim = null; continue; }
      const v = aimView(st, c);
      if (v.have >= v.need) fulfil(st, c);
      else if (st.day >= g.until) fail(st, c, 'The years run out');
      continue;
    }
    if (!c.aimOffers) {
      if (c.aimNext != null && st.day < c.aimNext) continue;
      offerAims(st, c); if (!c.aimOffers.length) { c.aimNext = st.day + YEAR; c.aimOffers = null; } continue;
    }
    // the AI chooses at once; the player has a year
    if (c.ai || st.day - c.aimOffered >= REIGN.chooseDays) {
      const i = c.ai ? aiPick(st, c) : 0;
      if (c.aimOffers[i]) chooseAim(st, c, i);
    }
  }
}
// the AI takes the aim it can most likely reach: how far along it is counts for little (a realm that must grow
// a fifth looks 83% done on the first day), what kind of aim it is counts for much (a court surveys and builds
// libraries readily; conquest and a holy city depend on wars it may not win)
const AI_REACH = { explore: 1, discovery: 0.9, library: 0.8, friends: 0.6, prosperity: 0.55, faith: 0.5, peace: 0.5, arcane: 0.45,
  treasury: 0.4, wonder: 0.3, conquest: 0.3, reclaim: 0.3, revenge: 0.3, holy: 0.2 };
function aiPick(st, c) {
  let best = 0, bv = -1;
  c.aimOffers.forEach((g, i) => { const v = aimView(st, c, g); const s = (AI_REACH[g.kind] ?? 0.4) * 0.7 + v.share * 0.3 + AIMS[g.kind].fit(st, c) * 0.03; if (s > bv) { bv = s; best = i; } });
  return best;
}
export const rulerTitle = (r) => (r.epithet ? `${r.name} ${r.epithet}` : r.name);
