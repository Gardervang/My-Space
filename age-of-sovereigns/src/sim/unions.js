// ASP-7: political unions. Nine forms of integration between courts, each a standing accord built
// from clauses (accords.js), so they run on the same war rules, ledgers and breach rules:
//
//   alliance       protect + nap                       two to six equals defend each other
//   trade_league   trade_pref + nap                    members' merchants trade on better terms
//   protectorate   guarantee + ward                    a strong court shields a small one, which
//                                                       makes no war without its protector's leave
//   tributary      payment + nap                       a subordinate pays a yearly tribute, ruling itself
//   vassal         fealty + guarantee                  a vassal kingdom: a share of its taxes, its
//                                                       armies in its overlord's wars, no foreign policy
//   federation     protect, nap, access, research,     equals with a federal council: a rotating
//                  trade_pref                          presidency and a common policy voted each year
//   communion      communion + nap + forbid (dead)     courts under a shared faith
//   concord        concord + research                  magical courts coordinate their arts
//   confederation  imperial + protect + nap            several realms acknowledge a common emperor
//
// Subordinate members of a union keep a loyalty (0–100) toward its head. It drifts with opinion, the
// balance of power, the burden of the levy and whether the head kept its word; a vassal with little
// loyalty and enough strength renounces its fealty (a breach, seen by every court).
// Union bonuses are kept on the civ (`civ.ub`) and read by bonus.js; every union is in state.accords.
import { realmPower, dissolve, bordering } from './war.js';
import { log, post } from './sim.js';
import { accordsOf, makeAccord, breachAccord, accordName } from './accords.js';
import { religiosity } from './order.js';
import { spellsKnown } from './magic.js';

export const UNION = {
  years: 1000,          // a union stands until it is ended or broken
  loyaltyStart: 60,     // a union signed freely
  loyaltyWar: 30,       // one imposed by a peace
  secede: 20,           // a vassal below this loyalty...
  secedeStrength: 0.6,  // ...and at least this strong against its overlord renounces its fealty
  levies: { light: 0.1, standard: 0.2, heavy: 0.3 },
  levyLoyalty: { light: 10, standard: 0, heavy: -15 },
  tribute: 0.1,         // a tributary pays a tenth of its yearly taxes (at least 12 gold)
  tradePref: 3,         // +3% taxes for each other member of a trade league (at most +12%)
  councilEvery: 12,     // the federal council votes once a year
  aiEvery: 12,          // an AI court weighs one union a year
  vassalPower: 3,       // a court fears to refuse fealty to one this much stronger
  integrate: { years: 40, loyalty: 70, size: 0.5 }, // LATE-01: a long and loyal vassal, half the overlord's size or less, is absorbed
  outgrown: { ratio: 1.5, loyalty: -20, secede: 40 }, // LATE-02: a vassal half again its overlord's strength chafes, and leaves sooner
  frays: { years: 25, age: 3, ratio: 1.5 },          // LATE-02: after a long world peace in the later ages, a strong court leaves a union with a weaker neighbour
};
const FRAY_FORMS = ['federation', 'trade_league', 'alliance', 'communion', 'concord', 'protectorate', 'tributary', 'confederation'];

export const FORMS = {
  alliance:      { label: 'Defensive alliance', min: 2, max: 6, desc: 'Independent realms promise to defend one another.' },
  trade_league:  { label: 'Trade league', min: 2, max: 8, desc: `Members trade on preferential terms: +${UNION.tradePref}% taxes for each other member (at most +12%).` },
  protectorate:  { label: 'Protectorate', min: 2, max: 2, head: true, desc: 'A strong court guarantees a small one, which keeps its own rule but makes no war without its protector\'s leave. The ward is calmer (+2 happiness); the protector gains standing (+3 legitimacy).' },
  tributary:     { label: 'Tributary', min: 2, max: 2, head: true, desc: `The subordinate pays a tribute of about ${UNION.tribute * 100}% of its taxes each year and keeps its government; neither may attack the other.` },
  vassal:        { label: 'Vassal kingdom', min: 2, max: 2, head: true, desc: 'The vassal pays a levy on its taxes, marches in its overlord\'s wars and conducts no foreign policy of its own; the overlord defends it.' },
  federation:    { label: 'Federation', min: 3, max: 8, desc: 'Equals with shared institutions: mutual defence, open borders, shared research and trade, and a federal council that votes a common policy each year under a rotating presidency.' },
  communion:     { label: 'Religious communion', min: 2, max: 8, desc: 'Devout courts cooperate under a shared faith: +3 happiness and +5 legitimacy, and none may raise the dead.', needs: 'devout' },
  concord:       { label: 'Arcane concord', min: 2, max: 6, desc: 'Magical courts coordinate research and ritual: spells cost a fifth less mana, and scholars are shared.', needs: 'magic' },
  personal:      { label: 'Personal union', min: 2, max: 2, head: true, dynastic: true, desc: 'One monarch wears two crowns: the junior realm keeps its own land and laws, marches in the head\'s wars and makes no treaties of its own. After 25 loyal years the crowns may be united for ever.' },
  confederation: { label: 'Imperial confederation', min: 3, max: 8, head: true, desc: 'Several realms acknowledge a common emperor: all defend one another; the emperor gains Authority and legitimacy, the members +10% defence.' },
};
export const FORM_ORDER = Object.keys(FORMS);

export const POLICIES = {
  common_defence: { label: 'Common defence', bonus: { defence: 10, combat: 3 }, text: 'A federal war council: +10% defence and +3% combat for every member.' },
  open_markets:   { label: 'Open markets', bonus: { tax: 5 }, text: 'No tolls between members: +5% taxes.' },
  joint_academy:  { label: 'Joint academy', bonus: { research: 1.5 }, text: 'Scholars of every member study together: +1.5 research in each field.' },
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const r2 = (x) => Math.round(x * 100) / 100;
export const unionsOf = (state, id) => accordsOf(state, id).filter(x => x.form);
export const unionOf = (state, id, form) => unionsOf(state, id).find(x => x.form === form) || null;
// the union in which `id` is a subordinate (vassal, ward, tributary, imperial member), if any
export const overlordUnion = (state, id) => unionsOf(state, id).find(x => x.head != null && x.head !== id) || null;
export const isVassal = (state, id) => unionsOf(state, id).some(x => x.form === 'vassal' && x.head !== id);
export const vassalsOf = (state, id) => unionsOf(state, id).filter(x => x.form === 'vassal' && x.head === id).map(x => x.parties.find(p => p !== id));
export const subjectsOf = (state, id) => unionsOf(state, id).filter(x => x.head === id).flatMap(x => x.parties.filter(p => p !== id));
const devout = (civ) => religiosity(civ) >= 15 && !['deathly'].includes(civ.path);
const magical = (civ) => spellsKnown(civ).length > 0;

// ------------------------------------------------------------------ the clauses each form is made of
export function formClauses(state, form, parties, head) {
  const subs = parties.filter(id => id !== head);
  switch (form) {
    case 'alliance': return [{ type: 'protect' }, { type: 'nap' }];
    case 'trade_league': return [{ type: 'trade_pref' }, { type: 'nap' }];
    case 'protectorate': return [{ type: 'guarantee', by: head, to: subs[0] }, { type: 'ward', by: subs[0], to: head }];
    case 'tributary': return [{ type: 'nap' }, { type: 'payment', by: subs[0], to: head, gold: tributeOf(state, state.civs[subs[0]]), tribute: true }];
    case 'vassal': return [{ type: 'fealty', by: subs[0], to: head }, { type: 'guarantee', by: head, to: subs[0] }];
    case 'federation': return [{ type: 'protect' }, { type: 'nap' }, { type: 'access' }, { type: 'research' }, { type: 'trade_pref' }];
    case 'communion': return [{ type: 'communion' }, { type: 'nap' }, ...parties.map(id => ({ type: 'forbid', by: id, what: 'dead' }))];
    case 'concord': return [{ type: 'concord' }, { type: 'research' }];
    case 'personal': return [{ type: 'protect' }, { type: 'nap' }, { type: 'crown', by: subs[0], to: head }];
    case 'confederation': return [{ type: 'protect' }, { type: 'nap' }, ...subs.map(id => ({ type: 'imperial', by: id, to: head }))];
  }
  return [];
}
export function tributeOf(state, civ) {
  const taxes = Math.max(0, civ.lastLedger?.flows.gold?.taxes || 0) * 12;
  return Math.max(12, Math.round(taxes * UNION.tribute));
}
const formName = (state, form, parties, head) => {
  const n = (id) => state.civs[id].short;
  const subs = parties.filter(id => id !== head);
  switch (form) {
    case 'trade_league': return `The ${state.provinces[state.civs[parties[0]].capital]?.name || n(parties[0])} League`;
    case 'protectorate': return `Protectorate of ${n(subs[0])}`;
    case 'tributary': return `Tribute of ${n(subs[0])} to ${n(head)}`;
    case 'vassal': return `Fealty of ${n(subs[0])} to ${n(head)}`;
    case 'federation': return `The Federation of ${parties.map(n).slice(0, -1).join(', ')} and ${n(parties[parties.length - 1])}`;
    case 'communion': return `The Communion of ${parties.map(n).join(', ')}`;
    case 'concord': return `The Arcane Concord of ${parties.map(n).join(', ')}`;
    case 'confederation': return `The Confederation under ${n(head)}`;
    case 'personal': return `The Union of the Crowns of ${n(head)} and ${n(subs[0])}`;
  }
  return `Alliance of ${parties.map(n).join(', ')}`;
};

// ------------------------------------------------------------------ may these courts form it
export function whyNotUnion(state, civ, o) {
  const F = FORMS[o.form];
  if (!F) return 'Choose a form of union';
  const parties = [civ.id, ...[].concat(o.with || []).map(Number)];
  if (new Set(parties).size !== parties.length) return 'A court cannot join twice';
  if (parties.length < F.min) return `${F.label}: at least ${F.min} courts`;
  if (parties.length > F.max) return `${F.label}: at most ${F.max} courts`;
  if (parties.some(id => !state.civs[id] || state.civs[id].fallen)) return 'Choose a court';
  const head = F.head ? (o.head ?? civ.id) : null;
  if (F.head && !parties.includes(head)) return 'The head must be a party';
  for (const id of parties) {
    const c = state.civs[id];
    if (unionOf(state, id, o.form) && o.form !== 'alliance') return `${c.short} already belongs to a ${F.label.toLowerCase()}`;
    const lord = unionsOf(state, id).find(x => (x.form === 'vassal' || x.form === 'personal') && x.head !== id);
    if (lord && !parties.includes(lord.head)) return `${c.short} answers to ${state.civs[lord.head].short}: it joins no union without its overlord`;
    if (F.head && id !== head && overlordUnion(state, id)) return `${c.short} already answers to ${state.civs[overlordUnion(state, id).head].short}`;
    if (F.head && id === head && overlordUnion(state, id)) return `${c.short} answers to another court and cannot head a union`;
    if (F.needs === 'devout' && c.faithPolicy === 'secular') return `${c.short} keeps a secular court: it joins no communion`; // ASP-8
    if (F.needs === 'devout' && !devout(c)) return `${c.short} is not devout enough for a communion (piety ${religiosity(c)} of 15; no court of the dead)`;
    if (F.needs === 'magic' && !magical(c)) return `${c.short} commands no spells`;
  }
  if (o.form === 'confederation' || o.form === 'vassal' || o.form === 'protectorate') {
    const hp = realmPower(state, state.civs[head]);
    for (const id of parties) if (id !== head && realmPower(state, state.civs[id]) > hp) return `${state.civs[id].short} is stronger than the would-be ${o.form === 'confederation' ? 'emperor' : 'head'}`;
  }
  return null;
}

// ------------------------------------------------------------------ founding
export function makeUnion(state, form, parties, head = null, loyalty = UNION.loyaltyStart) {
  const F = FORMS[form];
  head = F.head ? head : null;
  const clauses = formClauses(state, form, parties, head);
  const x = makeAccord(state, parties, clauses, { years: UNION.years, form, head, name: formName(state, form, parties, head) });
  if (F.head) { x.loyalty = {}; for (const id of parties) if (id !== head) x.loyalty[id] = loyalty; }
  if (form === 'vassal') x.levy = 'standard';
  if (form === 'federation') { x.council = { president: parties[0], policy: 'common_defence', next: state.day + 365, votes: [] }; }
  refreshBonuses(state);
  return x;
}

// ------------------------------------------------------------------ what each court thinks of the new clauses
// accords.js calls this for clause types it does not know.
export function unionClauseUtility(state, civ, other, c, add, hooks) {
  const me = other.id;
  const gives = c.by === me, gets = [].concat(c.to).includes(me);
  const ratio = (a, b) => realmPower(state, a) / Math.max(1, realmPower(state, b));
  const threat = () => hooks.fear ? Math.max(0, ...state.civs.filter(x => x !== other && x !== civ && !x.fallen).map(x => hooks.fear(state, other, x))) : 0;
  switch (c.type) {
    case 'fealty':
      if (gives) {
        const over = state.civs[c.to], r = ratio(over, other);
        add('Our crown would bow', -30);
        add(`${over.short} is ${r.toFixed(1)}× our strength`, clamp((r - UNION.vassalPower) * 6, -10, 20));
        add('Protection from our enemies', threat() / 4);
      } else if (gets) add('A vassal kingdom', 20);
      break;
    case 'ward':
      if (gives) { add('No war without their leave', -8); add('Protection from our enemies', 4 + threat() / 4); }
      else if (gets) add('A court under our protection', 4);
      break;
    case 'crown':
      if (gives) add('Our crown on a foreign head', -35);
      else if (gets) add('A second crown', 20);
      break;
    case 'imperial':
      if (gives) { const head = state.civs[c.to]; add('An emperor over us', -15); add('The emperor\'s strength', clamp((ratio(head, other) - 1.5) * 5, -10, 12)); add('Protection from our enemies', threat() / 5); }
      else if (gets) add('A crown among the confederates', 12);
      break;
    case 'trade_pref':
      add('Preferential trade', 5);
      break;
    case 'communion':
      add('A shared faith', devout(other) ? 4 + religiosity(other) / 5 : -20);
      break;
    case 'concord':
      add('A concord of the arts', magical(other) ? 10 : -10);
      break;
  }
  void civ;
}

// ------------------------------------------------------------------ bonuses (read by bonus.js)
export function refreshBonuses(state) {
  for (const civ of state.civs) civ.ub = {};
  for (const x of state.accords || []) {
    if (!x.form) continue;
    const add = (id, b) => { const u = state.civs[id].ub; for (const k in b) u[k] = r2((u[k] || 0) + b[k]); };
    const others = x.parties.length - 1;
    for (const id of x.parties) {
      if (x.clauses.some(c => c.type === 'trade_pref')) add(id, { tax: Math.min(12, UNION.tradePref * others) });
      if (x.form === 'communion') add(id, { happiness: 3, legit: 5 });
      if (x.form === 'concord') add(id, { research: 0.5 });
      if (x.form === 'federation' && x.council) add(id, POLICIES[x.council.policy]?.bonus || {});
      if (x.form === 'protectorate') add(id, id === x.head ? { legit: 3 } : { happiness: 2 });
      if (x.form === 'personal') add(id, id === x.head ? { authority: 0.5, legit: 3 } : x.united ? { happiness: 2 } : {});
      if (x.form === 'confederation') add(id, id === x.head ? { authority: 0.4 * others, legit: 5 } : { defence: 10 });
    }
  }
}
// spells cost a fifth less in an arcane concord (magic.js)
export const manaFactor = (state, civ) => (unionsOf(state, civ.id).some(x => x.form === 'concord') ? 0.8 : 1);

// ------------------------------------------------------------------ war: who marches with whom
// war.js: subordinates called to their head's war (attack or defence)
export function vassalCallers(state, headId) {
  return unionsOf(state, headId).filter(x => (x.form === 'vassal' || x.form === 'personal') && x.head === headId).map(x => x.parties.find(p => p !== headId));
}
// war.js: may this court declare war at all
export function unionForbidsWar(state, civId, targetId) {
  for (const x of unionsOf(state, civId)) {
    if (x.head == null || x.head === civId) continue;
    if (x.form === 'vassal') return `${state.civs[civId].short} is a vassal of ${state.civs[x.head].short}: its overlord decides war and peace`;
    if (x.form === 'personal') return `${state.civs[x.head].ruler} wears your crown: war and peace are decided in ${state.civs[x.head].short}`;
    if (x.form === 'protectorate' && targetId !== x.head) return `Under ${state.civs[x.head].short}'s protection: no war without your protector's leave`;
  }
  return null;
}
// accords and treaties: a vassal conducts no foreign policy of its own
export function unionForbidsTreaty(state, civId, others) {
  const x = unionsOf(state, civId).find(u => (u.form === 'vassal' || u.form === 'personal') && u.head !== civId);
  if (!x) return null;
  if ([].concat(others).every(id => id === x.head)) return null;
  return x.form === 'personal' ? `In personal union with ${state.civs[x.head].short}: its crown makes the treaties` : `A vassal of ${state.civs[x.head].short} makes no treaties of its own`;
}

// war.js, when a war begins: a head that defends its subordinate keeps its word; one that drags it
// into its own attack wears its loyalty down
export function noteUnionWar(state, war) {
  for (const x of state.accords || []) {
    if (!x.form || x.head == null) continue;
    for (const sub of x.parties) if (sub !== x.head) {
      if (war.def[0] === sub && war.def.includes(x.head)) x.kept = (x.kept || 0) + 1;
      if (war.att[0] === x.head && war.att.includes(sub)) x.dragged = (x.dragged || 0) + 1;
    }
  }
}

// ------------------------------------------------------------------ monthly
export function monthlyUnions(state, hooks = {}) {
  const month = Math.floor(state.day / 30);
  for (const x of [...(state.accords || [])]) {
    if (!x.form || !(state.accords || []).includes(x)) continue;
    if (x.form === 'vassal') vassalMonth(state, x, hooks);
    else if (x.head != null && x.loyalty) subordinateMonth(state, x, hooks);
    if (x.form === 'federation' && x.council && state.day >= x.council.next) councilVote(state, x, hooks);
  }
  longPeace(state);
  refreshBonuses(state);
  void month;
}
// LATE-02: the long peace frays. When no war has been fought anywhere for a generation, in the later
// ages, the strongest court that is bound in a union to a much weaker neighbour leaves it (one a year).
export function peaceYears(state) {
  let last = 0;
  for (const w of state.wars) last = Math.max(last, w.ended ?? state.day, w.start ?? 0);
  return Math.floor((state.day - last) / 365);
}
function longPeace(state) {
  const F = UNION.frays;
  if ((state.age || 1) < F.age || state.rules?.noWar || state.day < (state.peaceFrayed || 0) + 365 || peaceYears(state) < F.years) return;
  const power = new Map(state.civs.filter(c => !c.fallen).map(c => [c.id, realmPower(state, c)]));
  let best = null;
  for (const c of state.civs) {
    if (c.fallen || !c.ai) continue;
    for (const x of state.accords || []) {
      if (!FRAY_FORMS.includes(x.form) || !x.parties.includes(c.id) || (x.head != null && x.head !== c.id)) continue;
      const weak = x.parties.find(o => o !== c.id && power.has(o) && bordering(state, c.id, o) && power.get(c.id) >= F.ratio * power.get(o));
      if (weak != null && (!best || power.get(c.id) > best.p)) best = { c, x, weak, p: power.get(c.id) };
    }
  }
  if (!best) return;
  state.peaceFrayed = state.day;
  leaveUnion(state, best.c, best.x, `after ${peaceYears(state)} years without war its court no longer sees what the union gives it beside ${state.civs[best.weak].short}`);
}
function loyaltyTarget(state, x, sub, hooks) {
  const head = state.civs[x.head], s = state.civs[sub];
  const op = hooks.opinion ? hooks.opinion(state, s, head) : 0;
  const r = realmPower(state, head) / Math.max(1, realmPower(state, s));
  const f = [];
  f.push(['Base', 45]);
  f.push(['Their opinion of the head', Math.round(clamp(op / 3, -20, 20))]);
  f.push([r >= 2 ? 'The head is far stronger' : r >= 1.2 ? 'The head is stronger' : 'The head is hardly stronger', r >= 2 ? 15 : r >= 1.2 ? 5 : -15]);
  f.push(['Years in the union', Math.round(Math.min(15, (state.day - x.start) / 365))]);
  if (x.form === 'vassal') f.push([`Levy (${x.levy || 'standard'})`, UNION.levyLoyalty[x.levy || 'standard']]);
  if (r * UNION.outgrown.ratio <= 1) f.push(['They have outgrown the head', UNION.outgrown.loyalty]); // LATE-02
  if (x.kept) f.push(['The head defended them', Math.min(15, 5 * x.kept)]);
  if (x.dragged) f.push(['Dragged into the head\'s wars', -Math.min(15, 3 * x.dragged)]);
  return { v: clamp(f.reduce((a, [, v]) => a + v, 0), 0, 100), factors: f };
}
export function loyaltyView(state, x, sub, hooks) { return loyaltyTarget(state, x, sub, hooks); }
function drift(state, x, sub, hooks) {
  const t = loyaltyTarget(state, x, sub, hooks).v;
  const l = x.loyalty[sub] ?? UNION.loyaltyStart;
  x.loyalty[sub] = r2(l + clamp(t - l, -2, 2));
  return x.loyalty[sub];
}
function vassalMonth(state, x, hooks) {
  const sub = x.parties.find(p => p !== x.head);
  const s = state.civs[sub], head = state.civs[x.head];
  // the levy: a share of last month's taxes
  const taxes = Math.max(0, s.lastLedger?.flows.gold?.taxes || 0);
  const g = r2(Math.min(Math.max(0, s.stock.gold), taxes * UNION.levies[x.levy || 'standard']));
  if (g > 0) { post(s, 'gold', -g, 'fealty'); post(head, 'gold', g, 'vassals'); x.paid = r2((x.paid || 0) + g); }
  const l = drift(state, x, sub, hooks);
  const I = UNION.integrate;
  if (s.ai && !s.fallen && !head.fallen && l >= I.loyalty && state.day - x.start >= I.years * 365) { // LATE-01: integration
    let ns = 0, nh = 0; for (const p of state.provinces) { if (p.owner === sub) ns++; else if (p.owner === x.head) nh++; }
    if (ns <= I.size * nh && !state.wars.some(w => !w.ended && (w.att.includes(sub) || w.def.includes(sub)))) {
      state.accords = state.accords.filter(a => a !== x);
      dissolve(state, s, x.head, null, `${s.short} is integrated into ${head.short}: after ${Math.floor((state.day - x.start) / 365)} years of loyal fealty its court yields its crown, and its ${ns} provinces become ${head.short}'s.`);
      refreshBonuses(state);
      return;
    }
  }
  const ps = realmPower(state, s), ph = realmPower(state, head);
  if ((l < UNION.secede && ps >= UNION.secedeStrength * ph) || (l < UNION.outgrown.secede && ps >= UNION.outgrown.ratio * ph)) { // LATE-02: or it has outgrown its lord
    breachAccord(state, x, sub, 'it renounced its fealty');
    for (const id of [sub, x.head]) log(state, id, `${s.short} renounces its fealty to ${head.short} and stands alone.`, true);
    refreshBonuses(state);
  }
}
function subordinateMonth(state, x, hooks) {
  for (const sub of x.parties) if (sub !== x.head) {
    if (x.united) continue; // united crowns are one realm's loyalty
    const l = drift(state, x, sub, hooks);
    // a ward or confederate that has lost all faith in its head simply leaves
    if (l < UNION.secede / 2) {
      leaveUnion(state, state.civs[sub], x, 'it lost all faith in its head');
      return;
    }
  }
}
// a member leaves a union of several (the rest stand); a union of two ends
export function leaveUnion(state, civ, x, why) {
  if (x.parties.length <= 2 || civ.id === x.head) {
    state.accords = state.accords.filter(a => a !== x);
    for (const id of x.parties) log(state, id, `The ${accordName(state, x)} is dissolved: ${civ.short} ${why}.`, true);
  } else {
    x.parties = x.parties.filter(id => id !== civ.id);
    x.clauses = x.clauses.filter(c => c.by !== civ.id && ![].concat(c.to ?? []).includes(civ.id));
    if (x.loyalty) delete x.loyalty[civ.id];
    if (x.council && x.council.president === civ.id) x.council.president = x.parties[0];
    for (const id of [civ.id, ...x.parties]) log(state, id, `${civ.short} leaves the ${accordName(state, x)}: ${why}.`, true);
  }
  for (const o of x.parties) if (o !== civ.id) { const c = state.civs[o]; c.trust ||= {}; c.trust[civ.id] = clamp((c.trust[civ.id] || 0) - 10, -100, 100); }
  refreshBonuses(state);
}
// the federal council: each member votes for the policy that serves it best; the president breaks ties
function councilVote(state, x, hooks) {
  const want = (c) => {
    const atWarSoon = hooks.fear ? Math.max(0, ...state.civs.filter(o => !x.parties.includes(o.id) && !o.fallen).map(o => hooks.fear(state, c, o))) : 0;
    const s = { common_defence: atWarSoon / 2, open_markets: 15 + (c.stock.gold < 200 ? 10 : 0), joint_academy: 12 + (c.path === 'conventional' || c.path === 'industrial' ? 5 : 0) };
    return Object.entries(s).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  };
  const tally = {};
  const votes = x.parties.map(id => { const k = state.civs[id].fedVote && !state.civs[id].ai ? state.civs[id].fedVote : want(state.civs[id]); tally[k] = (tally[k] || 0) + 1; return [id, k]; });
  const presVote = votes.find(([id]) => id === x.council.president)?.[1];
  const rank = (k) => (tally[k] || 0) * 10 + (k === presVote ? 1 : 0);
  const best = Object.keys(tally).sort((a, b) => rank(b) - rank(a) || (a < b ? -1 : 1))[0];
  const i = x.parties.indexOf(x.council.president);
  const was = x.council.policy;
  x.council.policy = best;
  x.council.votes = votes;
  x.council.president = x.parties[(i + 1) % x.parties.length];
  x.council.next = state.day + 365;
  for (const id of x.parties) log(state, id, `The federal council of the ${accordName(state, x)} votes ${tally[best]} of ${x.parties.length} for ${POLICIES[best].label.toLowerCase()}${was === best ? ' again' : ''}; ${state.civs[x.council.president].short} takes the presidency.`);
}

// ------------------------------------------------------------------ the AI: one union weighed a year
export function aiUnions(state, civ, act, hooks) {
  if (!civ.ai || civ.fallen) return;
  if ((Math.floor(state.day / 30) + civ.id * 5) % UNION.aiEvery !== 0) return;
  if (state.day < 365 * 12) return; // courts must know each other first
  const met = state.civs.filter(o => o !== civ && !o.fallen && state.provinces.some(p => p.owner === o.id && civ.knowledge[p.id] > 0));
  const op = (a, b) => (hooks.opinion ? hooks.opinion(state, a, b) : 0);
  const try1 = (form, withIds, head, why) => {
    const o = { form, with: withIds, head };
    if (whyNotUnion(state, civ, o)) return false;
    return act(state, civ, { type: 'union', form, with: withIds, head }, why);
  };
  const power = realmPower(state, civ);
  // a much stronger court asks fealty of a weak, fearful neighbour
  for (const o of met.filter(o => o.ai && power >= UNION.vassalPower * realmPower(state, o) && op(o, civ) >= -10).sort((a, b) => realmPower(state, a) - realmPower(state, b))) {
    if (subjectsOf(state, civ.id).length >= 2) break;
    if (try1('vassal', [o.id], civ.id, `Ask fealty of ${o.short}, far weaker and in need of a shield.`)) return;
    if (try1('protectorate', [o.id], civ.id, `Offer ${o.short} our protection.`)) return;
  }
  // friends of like mind: a federation, a communion, a concord, a league
  const friends = met.filter(o => op(civ, o) >= 15 && op(o, civ) >= 10).sort((a, b) => op(civ, b) - op(civ, a));
  if (friends.length >= 2 && !unionOf(state, civ.id, 'federation') && try1('federation', friends.slice(0, 2).map(o => o.id), null, `Found a federation with ${friends.slice(0, 2).map(o => o.short).join(' and ')}.`)) return;
  if (devout(civ)) { const d = friends.filter(devout); if (d.length && try1('communion', d.slice(0, 2).map(o => o.id), null, 'Join the faithful in a communion.')) return; }
  if (magical(civ)) { const d = met.filter(o => magical(o) && op(civ, o) >= 0); if (d.length && try1('concord', d.slice(0, 2).map(o => o.id), null, 'Bind the arcane courts in a concord.')) return; }
  const traders = met.filter(o => state.treaties.some(t => t.kind === 'trade' && ((t.a === civ.id && t.b === o.id) || (t.b === civ.id && t.a === o.id))) && op(civ, o) >= 0);
  if (traders.length && try1('trade_league', traders.slice(0, 3).map(o => o.id), null, 'Found a trade league with our partners.')) return;
}


