// ASP-7: royal marriages that matter. A court that betroths its heir to a foreign court signs a
// marriage alliance (protect + nap, 20 years). When the heir is crowned, the new monarch's children
// carry the blood of both houses: the realm gains a dynastic claim on the other throne. Where the
// two peoples cannot have children together (their biology differs too far), the couple adopts a
// ward of the other house and designates it: a weaker claim, but a claim.
//
// When the other court's crown passes in crisis (legitimacy below the crisis line, or a child on the
// throne), a claimant strong enough may bring it into a personal union: one monarch, two realms
// (unions.js, form 'personal'). After 25 years of loyal union the head may unite the crowns for
// good. A claim that is not taken up may still be pressed in war: a peace that makes the beaten
// realm swear fealty to a claimant gives a personal union instead.
import { GOV } from './data.js';
import { rand } from './rng.js';
import { log, post } from './sim.js';
import { realmPower, atWar } from './war.js';
import { makeAccord, accordUtility } from './accords.js';
import { makeUnion, overlordUnion, unionsOf, refreshBonuses } from './unions.js';

export const DYN = {
  allianceYears: 20,
  claimYears: 60,        // a claim fades after three generations
  adopted: 0.5,          // an adopted ward's claim weighs half
  unionChance: 0.6,      // chance a blood claimant takes a crown in crisis (× claim strength)
  unionPower: 0.8,       // the claimant must be at least this strong against the realm in crisis
  uniteYears: 25,
  uniteLoyalty: 70,
  uniteAuthority: 100,
};

// peoples who can have children together; any other pairing adopts
const BLOOD = [['human', 'elf', 'orc', 'halfling'], ['dwarf', 'gnome'], ['orc', 'goblin'], ['human', 'halfling', 'gnome']];
export const canBear = (a, b) => a === b || BLOOD.some(g => g.includes(a) && g.includes(b));
const isCourt = (civ) => (civ.authorityType || 'hereditary_monarchy') === 'hereditary_monarchy' || civ.authorityType === 'elective_monarchy';

// the claims `civ` holds on other thrones: { [otherId]: { since, kind: 'blood'|'adopted', strength } }
export const claimsOf = (civ) => civ.dynClaims || {};
export function claimOn(state, civ, otherId) {
  const c = claimsOf(civ)[otherId];
  if (!c || state.day - c.since > DYN.claimYears * 365) return null;
  return c;
}

// May the heir of `civ` be betrothed to the court of `other`? (politics.js calls this)
export function whyNotMatch(state, civ, other, hooks) {
  if (!isCourt(other)) return `${other.short} has no royal house to marry into`;
  if (atWar(state, civ.id, other.id)) return 'Not while at war with them';
  if (other.ai && hooks?.opinion) {
    const ev = matchUtility(state, civ, other, hooks);
    if (!ev.accept) return `${other.short} declines the match (${ev.u}): ${ev.factors.slice().sort((a, b) => a[1] - b[1]).slice(0, 2).map(([l, v]) => `${l} ${v > 0 ? '+' : ''}${v}`).join(', ')}`;
  }
  return null;
}
export function matchUtility(state, civ, other, hooks) {
  const ev = accordUtility(state, civ, other, [{ type: 'protect' }, { type: 'nap' }], hooks);
  const f = [...ev.factors, ['A royal match', 12]];
  if (!canBear(civ.ancestry, other.ancestry)) f.push(['Our peoples have no children together: a ward is adopted', -4]);
  if (claimOn(state, civ, other.id)) f.push(['They hold a claim on our throne already', -10]);
  const u = f.reduce((s, [, v]) => s + v, 0);
  return { u, accept: u >= 0, factors: f };
}
// the betrothal is a marriage alliance
export function onBetrothal(state, civ, other) {
  makeAccord(state, [civ.id, other.id], [{ type: 'protect' }, { type: 'nap' }], { years: DYN.allianceYears, marriage: true, name: `The Marriage Alliance of ${civ.short} and ${other.short}` });
}
// politics.js, when a betrothed heir is crowned: the blood of both houses, and a claim
export function onWedding(state, civ, otherId) {
  const other = state.civs[otherId];
  if (!other || other.fallen) return '';
  const blood = canBear(civ.ancestry, other.ancestry);
  (civ.dynClaims ||= {})[otherId] = { since: state.day, kind: blood ? 'blood' : 'adopted', strength: blood ? 1 : DYN.adopted };
  log(state, other.id, `${civ.short}'s new monarch is wed to a child of our house: ${civ.short} now holds a claim on our throne.`, true);
  return blood ? ` The new monarch's children carry the blood of ${other.short}'s house: a claim on its throne.` : ` The couple adopts a ward of ${other.short}'s house and names it heir: a designated claim on its throne.`;
}

// government.js, after any succession in `civ`: a crown in crisis, and the claimants abroad
export function afterSuccession(state, civ) {
  // a junior realm in personal union keeps its monarch: the head's
  const pu = unionsOf(state, civ.id).find(x => x.form === 'personal' && x.head !== civ.id);
  if (pu) { civ.ruler = state.civs[pu.head].ruler; return ''; }
  const crisis = isCourt(civ) && civ.legitimacy < GOV.crisisLegit;
  if (!crisis) return '';
  const claimants = state.civs.filter(c => c !== civ && !c.fallen && claimOn(state, c, civ.id) && !atWar(state, c.id, civ.id) && !overlordUnion(state, c.id) && !overlordUnion(state, civ.id)
    && realmPower(state, c) >= DYN.unionPower * realmPower(state, civ)).sort((a, b) => claimOn(state, b, civ.id).strength - claimOn(state, a, civ.id).strength || a.id - b.id);
  for (const c of claimants) {
    const cl = claimOn(state, c, civ.id);
    if (rand(state, `union:${civ.id}`) >= DYN.unionChance * cl.strength) continue;
    personalUnion(state, c, civ);
    return ` The crown passes to ${c.ruler} of ${c.short}, who holds the ${cl.kind === 'blood' ? 'blood' : 'designated'} claim: ${civ.short} enters a personal union.`;
  }
  if (claimants.length) for (const c of claimants) log(state, c.id, `${civ.short}'s crown passes in crisis; our claim on it stands.`, true);
  return '';
}
export function personalUnion(state, head, junior, loyalty = 60) {
  const x = makeUnion(state, 'personal', [head.id, junior.id], head.id, loyalty);
  junior.ruler = head.ruler;
  delete (head.dynClaims || {})[junior.id];
  for (const id of [head.id, junior.id]) log(state, id, `${head.ruler} wears both crowns: ${head.short} and ${junior.short} are joined in a personal union.`, true);
  return x;
}

// the head may unite the crowns for good after a long and loyal union
export function whyNotUnite(state, civ, x) {
  if (!x || x.form !== 'personal' || x.head !== civ.id) return 'No personal union under your crown';
  if (x.united) return 'The crowns are already united';
  const sub = x.parties.find(p => p !== civ.id);
  const years = (state.day - x.start) / 365;
  if (years < DYN.uniteYears) return `The union must stand ${DYN.uniteYears} years (${Math.floor(years)} so far)`;
  if ((x.loyalty?.[sub] ?? 0) < DYN.uniteLoyalty) return `${state.civs[sub].short} must be loyal (${Math.round(x.loyalty?.[sub] ?? 0)} of ${DYN.uniteLoyalty})`;
  if (civ.authority < DYN.uniteAuthority) return `Needs ${DYN.uniteAuthority} Authority`;
  return null;
}
export function uniteCrowns(state, civ, x) {
  post(civ, 'authority', -DYN.uniteAuthority, 'unions');
  x.united = true;
  x.name = `The United Crowns of ${civ.short} and ${state.civs[x.parties.find(p => p !== civ.id)].short}`;
  for (const id of x.parties) log(state, id, `${x.name}: the two realms are one crown for ever. No succession can part them.`, true);
  refreshBonuses(state);
}

// AI: a court with an unbetrothed heir seeks a match abroad with a friendly court
export function aiMatch(state, civ, act, hooks) {
  const h = civ.pol?.heir;
  if (!h || h.match != null || !isCourt(civ) || civ.pol.kind !== 'court') return;
  if ((Math.floor(state.day / 30) + civ.id * 7) % 24 !== 0) return;
  const cands = state.civs.filter(o => o !== civ && !o.fallen && isCourt(o) && hooks.opinion(state, civ, o) >= 10 && state.provinces.some(p => p.owner === o.id && civ.knowledge[p.id] > 0))
    .sort((a, b) => hooks.opinion(state, civ, b) - hooks.opinion(state, civ, a));
  for (const o of cands.slice(0, 2)) if (act(state, civ, { type: 'politics', action: 'marry', target: o.id }, `Betroth the heir ${h.name} to the court of ${o.short}.`)) return;
}
