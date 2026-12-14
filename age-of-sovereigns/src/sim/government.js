// Government (GDD ch. 5 and 13): the realm's authority (how it is ruled) and its civics (how its
// institutions work). Authority decides succession and legitimacy; civics give institutions real
// mechanics through the standing-bonus keys (bonus.js). Rulers age and die; what follows depends on
// the authority. Every cost goes through the ledger; every choice is validated here for player and
// AI alike.
import { legacyOf } from './professions.js';
import { onReignEnd } from './reigns.js';
import { claimThrone } from './regions.js';
import { AUTHORITIES, CIVICS, GOV, ANCESTRIES, TECHS, RULER_CLASS, ORIGINS, CAPS } from './data.js';
import { warsOf } from './war.js';
import { openClasses } from './sites.js';
import { chronicle, legacyLegit } from './legacy.js';
import { instBlocks } from './institutions.js';
import { rand } from './rng.js';
import { post, log, has, settledProvinces } from './sim.js';
import { onSuccession, holdElection, ensurePolitics } from './politics.js';
import { afterSuccession } from './dynasty.js';

const YEAR = 365;
export const authorityOf = (civ) => civ.authorityType && AUTHORITIES[civ.authorityType] ? civ.authorityType : 'hereditary_monarchy';
export const civicsOf = (civ) => (civ.civics || []).filter(id => CIVICS[id]);
export const civicSlots = (civ) => GOV.slots + (has(civ, GOV.extraSlotTech) ? 1 : 0);
export const hasCivic = (civ, id) => civicsOf(civ).includes(id);
export const rulerAge = (state, civ) => civ.reign ? Math.floor((state.day - civ.reign.born) / YEAR) : null;

// a valid starting government: unknown or conflicting choices are dropped, never trusted
export function sanitizeGovernment(authority, civics) {
  const a = AUTHORITIES[authority] ? authority : 'hereditary_monarchy';
  const out = [];
  for (const id of civics || []) {
    if (out.length >= GOV.slots) break;
    if (!whyCivicConflicts(a, out, id)) out.push(id);
  }
  return { authority: a, civics: out };
}
function whyCivicConflicts(authority, current, id) {
  const C = CIVICS[id];
  if (!C) return 'Unknown civic';
  if (current.includes(id)) return 'Already adopted';
  if (C.auth && !C.auth.includes(authority)) return `Only under ${C.auth.map(x => AUTHORITIES[x].label.toLowerCase()).join(', ')}`;
  const clash = current.find(x => (C.excl || []).includes(x) || (CIVICS[x].excl || []).includes(id));
  if (clash) return `Cannot stand beside ${CIVICS[clash].label}`;
  return null;
}

export function startReign(state, civ, age) {
  civ.reign = { born: state.day - age * YEAR, since: state.day, n: (civ.reign?.n || 0) + 1 };
  if (AUTHORITIES[authorityOf(civ)].term) civ.reign.termEnd = state.day + AUTHORITIES[authorityOf(civ)].term * YEAR;
}

const canPay = (civ, cost) => Object.entries(cost).find(([k, v]) => (k === 'unity' ? civ.unity : k === 'authority' ? civ.authority : civ.stock[k] ?? 0) < v);
const pay = (civ, cost, cat) => { for (const [k, v] of Object.entries(cost)) post(civ, k, -v, cat); };
const costText = (cost) => Object.entries(cost).map(([k, v]) => `${v} ${k === 'unity' ? 'Unity' : k === 'authority' ? 'Authority' : k}`).join(', ');

// ------------------------------------------------------------------ civics
export function whyNotCivic(state, civ, id, replace = null) {
  const C = CIVICS[id];
  if (!C) return 'Unknown civic';
  const cur = civicsOf(civ).filter(x => x !== replace);
  if (replace != null && !civicsOf(civ).includes(replace)) return 'That civic is not adopted';
  if (replace != null) { const b = instBlocks(state, civ, { dropCivic: replace }); if (b) return b; } // INS-01
  if (replace == null && cur.length >= civicSlots(civ)) return `All ${civicSlots(civ)} civic slots are taken: replace one`;
  const why = whyCivicConflicts(authorityOf(civ), cur, id);
  if (why) return why;
  if (civ.civicChanged != null && state.day - civ.civicChanged < GOV.civicCooldownDays) return `Institutions are still settling after the last change (until day ${civ.civicChanged + GOV.civicCooldownDays})`;
  const cost = replace != null ? GOV.swapCost : GOV.civicCost;
  const short = canPay(civ, cost);
  if (short) return `Needs ${costText(cost)}`;
  return null;
}
export function adoptCivic(state, civ, id, replace = null) {
  pay(civ, replace != null ? GOV.swapCost : GOV.civicCost, 'government');
  civ.civics = civicsOf(civ).filter(x => x !== replace);
  civ.civics.push(id);
  if (replace != null) civ.legitimacy = Math.max(0, civ.legitimacy - GOV.swapLegit);
  civ.civicChanged = state.day;
  log(state, civ.id, replace != null ? `${civ.short} sets aside ${CIVICS[replace].label} for ${CIVICS[id].label}.` : `${civ.short} adopts ${CIVICS[id].label}.`);
}

// ------------------------------------------------------------------ reform of the authority
export function whyNotReform(state, civ, to) {
  const A = AUTHORITIES[to];
  if (!A) return 'Unknown form of rule';
  if (to === authorityOf(civ)) return 'Already the form of rule';
  if (civ.reformed != null && state.day - civ.reformed < GOV.reformCooldownDays) return 'The last reform is too recent (ten years must pass)';
  if (A.needs && !has(civ, A.needs)) return `Needs ${TECHS[A.needs].label}`;
  if (A.needsBuilding && !settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === A.needsBuilding))) return `Needs a ${A.needsBuilding} in the realm`;
  if (state.wars?.some(w => !w.ended && (w.att.includes(civ.id) || w.def.includes(civ.id)))) return 'Not while at war';
  if (canPay(civ, GOV.reformCost)) return `Needs ${costText(GOV.reformCost)}`;
  return null;
}
export function reform(state, civ, to) {
  pay(civ, GOV.reformCost, 'government');
  imposeAuthority(state, civ, to);
}
// a change of the form of rule, by reform or by force (a coup: GOV-01)
export function imposeAuthority(state, civ, to) {
  const from = authorityOf(civ);
  civ.authorityType = to;
  civ.legitimacy = Math.max(0, civ.legitimacy - GOV.reformLegit);
  civ.reformed = state.day;
  // civics the new authority does not allow lapse
  const keep = [];
  for (const id of civicsOf(civ)) if (!whyCivicConflicts(to, keep, id)) keep.push(id); else log(state, civ.id, `${CIVICS[id].label} lapses under the new order.`);
  civ.civics = keep;
  if (AUTHORITIES[to].term) civ.reign.termEnd = state.day + AUTHORITIES[to].term * YEAR;
  else delete civ.reign.termEnd;
  ensurePolitics(state, civ); // GOV-01: the blocs of the new form of rule
  const an = (x) => (/^[aeiou]/.test(x) ? 'an ' : 'a ') + x;
  log(state, civ.id, `${civ.short} is no longer ${an(AUTHORITIES[from].label.toLowerCase())}: it is now ${an(AUTHORITIES[to].label.toLowerCase())}.`, true);
}

// ------------------------------------------------------------------ rulers and succession
// Monthly chance that a ruler of this age dies: small in youth, rising steeply after fifty.
// Long-lived peoples age more slowly: their ages scale by this factor.
export const LIFESPAN = { human: 1, dwarf: 1.6, elf: 2.5, orc: 0.85, halfling: 1.2, lizardfolk: 1, gnome: 1.8, goblin: 0.7, centaur: 1.1, minotaur: 1, drakari: 1.5, lynari: 1, murrik: 0.6, naga: 1.6, vashkar: 1.1, corvani: 1.2, thurgar: 1.1, skethari: 1.4 };
export const lifespan = (civ) => (LIFESPAN[civ.ancestry] || 1) * (civ.known?.mastery_of_mortality ? 4 / 3 : 1); // ASP-5: life prolonged by art
export const deathChance = (age) => age < 40 ? 0.0008 : Math.min(0.08, 0.0008 * Math.exp((age - 40) / 9));

export function successorName(state, civ) {
  const A = AUTHORITIES[authorityOf(civ)];
  const names = (ANCESTRIES[civ.ancestry] || ANCESTRIES.human).names.first;
  const first = names[Math.floor(rand(state, `reign:${civ.id}`) * names.length)];
  const base = `${A.title} ${first}`;
  const used = (civ.rulers || []).filter(r => r.name === base || r.name.startsWith(base + ' ')).length;
  return used ? `${base} ${['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][Math.min(7, used)] || used + 1}` : base;
}
// CLS-01: the ruling styles a realm's heirs may take: each opened profession's line (the storyteller's
// calling, open to every people from the start, does not of itself put bards on thrones).
export const rulerClasses = (civ) => [...new Set(openClasses(civ).filter(k => k !== 'storyteller' || (civ.classesOpen || []).includes('bard')).map(legacyOf))].filter(k => RULER_CLASS[k]);
// The heir's calling: any class the realm has opened (its own stream, so reign timing is unchanged).
export function successorClass(state, civ) {
  const open = rulerClasses(civ);
  return open[Math.floor(rand(state, `rulerClass:${civ.id}`) * open.length)] || open[0] || 'warrior';
}
const clsWord = (civ) => { const l = RULER_CLASS[rulerClassOf(civ)].label.toLowerCase(); return `${/^[aeiou]/.test(l) ? 'an' : 'a'} ${l}`; };
export const rulerClassOf = (civ) => (RULER_CLASS[civ.rulerClass] ? civ.rulerClass : 'warrior');
function ageFor(state, civ) {
  const [lo, hi] = AUTHORITIES[authorityOf(civ)].heir;
  return Math.round((lo + Math.floor(rand(state, `reign:${civ.id}`) * (hi - lo + 1))) * lifespan(civ));
}
const strongArmy = (civ) => civ.troops + civ.troopsAway >= 1000;

// Returns a short reason line for the log; changes legitimacy and pools through bounded steps.
export function succeed(state, civ, why) {
  const old = civ.ruler, legit0 = civ.legitimacy;
  (civ.rulers ||= []).push({ name: old || 'the founder', cls: civ.rulerClass || 'warrior', from: civ.reign?.since ?? 0, to: state.day, why });
  if (civ.rulers.length > 30) civ.rulers.shift();
  onReignEnd(state, civ); // ASP-10: the reign's aim ends with it; its epithet stays with the ruler
  const A = AUTHORITIES[authorityOf(civ)];
  const calm = hasCivic(civ, 'ancestral_traditions') || !!civ.known?.constitutional_government; // ASP-5: power written down
  let note;
  switch (A.succession) {
    case 'heir':
      if (civ.legitimacy < GOV.crisisLegit && !calm) { civ.legitimacy = Math.max(0, civ.legitimacy - 15); note = 'The succession is contested; the crown passes, weakened.'; }
      else { civ.legitimacy = Math.max(0, civ.legitimacy - (calm ? 0 : 3)); note = 'The heir is crowned.'; }
      break;
    case 'election': {
      const spend = Math.min(civ.authority, 40);
      post(civ, 'authority', -spend, 'government');
      civ.legitimacy = Math.max(civ.legitimacy, 70);
      note = `The great houses elect a successor (${Math.round(spend)} Authority in favours).`;
      break;
    }
    case 'clans':
      civ.legitimacy = Math.max(0, civ.legitimacy - (calm ? 2 : 10));
      post(civ, 'unity', -Math.min(civ.unity, calm ? 0 : 30), 'government');
      note = calm ? 'The clans honour the ancestors and agree.' : 'The clans quarrel before a chief is raised.';
      break;
    case 'term': {
      const g = Math.min(civ.stock.gold, 60);
      post(civ, 'gold', -g, 'government');
      civ.legitimacy = Math.min(100, civ.legitimacy + 8);
      note = `The Assembly votes (${Math.round(g)} gold in election costs).`;
      break;
    }
    case 'senate': // GOV-01: an election re-deals the seats
      note = holdElection(state, civ);
      break;
    case 'council':
      note = 'The councils choose a successor without strife.';
      break;
    case 'challenge': // warchief: the strongest warrior wins the ring; in war the horde closes ranks
      if (atWarNow(state, civ) || calm) { civ.legitimacy = Math.max(0, civ.legitimacy - 3); note = 'A champion wins the challenge and is raised on the shields.'; }
      else { civ.legitimacy = Math.max(0, civ.legitimacy - 12); post(civ, 'unity', -Math.min(civ.unity, 20), 'government'); note = 'Challengers fight for the horde: blood is spilt before a new warchief stands.'; }
      break;
    case 'buyout': { // cartel: the families buy the seat
      const price = 120;
      if (civ.stock.gold >= price) { post(civ, 'gold', -price, 'government'); civ.legitimacy = Math.max(0, civ.legitimacy - 2); note = `The families buy the seat (${price} gold changes hands).`; }
      else { civ.legitimacy = Math.max(0, civ.legitimacy - 15); post(civ, 'authority', -Math.min(civ.authority, 30), 'government'); note = 'No family can pay for the seat: a war of the families before a new kingpin rises.'; }
      break;
    }
    case 'hive': // hivemind: a new mind wakes without a pause
      note = 'A new mind wakes in the hive; nothing falters.';
      break;
    case 'generals':
      if (strongArmy(civ) || calm) { civ.legitimacy = Math.max(0, civ.legitimacy - 5); note = 'The strongest general takes command.'; }
      else { civ.legitimacy = Math.max(0, civ.legitimacy - 20); note = 'A coup: the army is too weak to keep order, and the officers fight over the baton.'; }
      break;
  }
  civ.ruler = successorName(state, civ);
  civ.rulerClass = successorClass(state, civ);
  startReign(state, civ, ageFor(state, civ));
  note += onSuccession(state, civ, why); // GOV-01: the heir, the regency, the claimants, the clans' choice
  note += afterSuccession(state, civ); // ASP-7: a junior crown follows its head; a crown in crisis, and the claimants abroad
  note += claimThrone(state, civ); // ASP-12: an overmighty governor may take the crown from the heir
  // LEG-01: a succession that costs 10+ legitimacy is a crisis the chronicle remembers
  if (legit0 - civ.legitimacy >= 10) chronicle(state, civ, 'succession', `The Succession Crisis of ${civ.ruler}`, `${note} ${civ.ruler} succeeds ${old || 'the founder'} (legitimacy ${Math.round(legit0)} → ${Math.round(civ.legitimacy)}).`, {});
  return note;
}

export function monthlyGovernment(state) {
  for (const civ of state.civs) {
    if (!civ.reign) startReign(state, civ, Math.round((30 + Math.floor(rand(state, `reign:${civ.id}`) * 15)) * lifespan(civ))); // older saves
    if (civ.fallen) continue;
    if (atWarNow(state, civ)) civ.lastWar = state.day;
    monthlyOrigin(state, civ);
    const A = AUTHORITIES[authorityOf(civ)];
    if (A.term && civ.reign.termEnd != null && state.day >= civ.reign.termEnd) {
      const old = civ.ruler, note = succeed(state, civ, 'term');
      log(state, civ.id, `${old || `The ${A.title.toLowerCase()}`}'s term ends. ${note} ${civ.ruler}, ${clsWord(civ)}, takes office.`, true);
      continue;
    }
    const age = rulerAge(state, civ);
    if (rand(state, `reign:${civ.id}`) < deathChance(age / lifespan(civ))) {
      const old = civ.ruler, note = succeed(state, civ, 'death');
      log(state, civ.id, `${old || 'The ruler'} has died, aged ${age}. ${note} ${civ.ruler}, ${clsWord(civ)}, now rules.`, true);
    }
  }
}

// Legitimacy that depends on how the realm stands (added to its target each month).
const atWarNow = (state, civ) => warsOf(state, civ.id).length > 0;
export function govLegit(state, civ) {
  const A = AUTHORITIES[authorityOf(civ)];
  const chron = legacyLegit(state, civ); // LEG-01: recent wars won or lost
  if (A.succession === 'challenge') {
    if (atWarNow(state, civ)) return A.legitWar + chron;
    return (state.day - (civ.lastWar ?? 0) > 5 * YEAR ? A.legitPeace : 0) + chron;
  }
  if (A.succession === 'buyout') return (civ.stock.gold >= 1000 ? A.legitRich : civ.stock.gold < 200 ? A.legitPoor : 0) + chron;
  return chron;
}
// Cursed with Bloodlust: the curse gnaws in peace and is fed by war.
function monthlyOrigin(state, civ) {
  const O = civ.origin && ORIGINS[civ.origin];
  if (!O || !O.bloodlust) return;
  if (atWarNow(state, civ)) { if (civ.unity < CAPS.unity) post(civ, 'unity', Math.min(1, CAPS.unity - civ.unity), 'government'); }
  else post(civ, 'unity', -Math.min(civ.unity, 1), 'government');
}

// ------------------------------------------------------------------ AI
// AI realms use every form of rule. A rival of a new people (mixed peoples) is founded under a form
// that suits its people; every court reviews its form of rule once a year and reforms when another
// suits it clearly better (and it can afford the cost); its civic slots favour its form of rule first.
const LEAN = {
  conventional: ['rule_of_law', 'efficient_bureaucracy', 'agrarian_commonwealth', 'merchant_guilds', 'scholarly_society'],
  industrial: ['master_craftsmen', 'mining_consortium', 'efficient_bureaucracy', 'scholarly_society'],
  verdant: ['agrarian_commonwealth', 'monastic_society', 'regional_autonomy', 'scholarly_society'],
  deathly: ['ancestral_traditions', 'court_intrigue', 'monastic_society', 'efficient_bureaucracy'],
  martial: ['warrior_culture', 'standing_army', 'frontier_rangers', 'fortress_society'],
};
const AUTH_LEAN = {
  hereditary_monarchy: ['divine_right', 'noble_houses'], elective_monarchy: ['noble_houses'],
  tribal_confederation: ['warrior_culture', 'ancestral_traditions'], merchant_republic: ['merchant_guilds', 'maritime_traders'],
  theocracy: ['divine_right', 'monastic_society'], military_autocracy: ['standing_army', 'noble_houses'],
  warchief: ['warrior_culture', 'frontier_rangers'], cartel: ['court_intrigue', 'merchant_guilds'], hivemind: ['monastic_society', 'efficient_bureaucracy'],
  civic_republic: ['rule_of_law', 'scholarly_society'],
};
// the forms of rule each people tends to found (weights), for rivals of a new people
export const PEOPLE_RULE = {
  orc: { warchief: 5, tribal_confederation: 5 },
  goblin: { cartel: 5, warchief: 3, tribal_confederation: 2 },
  minotaur: { warchief: 6, tribal_confederation: 4 },
  centaur: { tribal_confederation: 7, warchief: 3 },
  drakari: { military_autocracy: 4, hereditary_monarchy: 3, warchief: 3 },
  lynari: { merchant_republic: 5, tribal_confederation: 3, cartel: 2 },
  murrik: { tribal_confederation: 4, cartel: 3, elective_monarchy: 3 },
  naga: { theocracy: 4, hereditary_monarchy: 4, merchant_republic: 2 },
  vashkar: { warchief: 4, theocracy: 3, tribal_confederation: 3 },
  corvani: { theocracy: 4, elective_monarchy: 4, hereditary_monarchy: 2 },
  thurgar: { warchief: 5, military_autocracy: 3, cartel: 2 },
  skethari: { hivemind: 5, theocracy: 3, military_autocracy: 2 },
  lizardfolk: { theocracy: 4, hivemind: 3, tribal_confederation: 3 },
  gnome: { merchant_republic: 5, elective_monarchy: 5 },
  halfling: { merchant_republic: 4, hereditary_monarchy: 3, cartel: 3 },
  dwarf: { elective_monarchy: 5, hereditary_monarchy: 5 },
  elf: { hereditary_monarchy: 5, theocracy: 3, elective_monarchy: 2 },
};
const TRIBAL = ['orc', 'goblin', 'minotaur', 'centaur', 'lizardfolk', 'vashkar', 'thurgar'];
// The starting government of a rival of a new people: a form its people favours, civics re-dealt.
export function foundingGovernment(r, ancestry, path, civics) {
  const w = PEOPLE_RULE[ancestry];
  if (!w) return null;
  const tot = Object.values(w).reduce((s, x) => s + x, 0);
  let x = r() * tot, auth = Object.keys(w)[0];
  for (const [k, v] of Object.entries(w)) { if ((x -= v) < 0) { auth = k; break; } }
  const want = [...(AUTH_LEAN[auth] || []), ...(civics || []), ...(LEAN[path] || LEAN.conventional)];
  return sanitizeGovernment(auth, want);
}

const warsFought = (state, civ) => (state.wars || []).filter(w => w.att.includes(civ.id) || w.def.includes(civ.id)).length;
// How well each form of rule suits a court now (higher is better; reasons for the AI log).
export function govFit(state, civ, auth) {
  const path = civ.path || 'conventional', c = civicsOf(civ), tribal = TRIBAL.includes(civ.ancestry);
  const peace = state.day - (civ.lastWar ?? 0);
  switch (auth) {
    case 'hereditary_monarchy': return 1 + (civ.legitimacy >= 60 ? 1 : 0) - (tribal ? 1 : 0);
    case 'elective_monarchy': return 1 + (civ.legitimacy < 45 ? 2 : 0) + (path === 'industrial' ? 1 : 0) - (tribal ? 2 : 0);
    case 'tribal_confederation': return (tribal ? 3 : 0) + (path === 'martial' ? 1 : 0);
    case 'merchant_republic': return (path === 'conventional' || path === 'verdant' ? 1 : 0) + (c.includes('merchant_guilds') || c.includes('maritime_traders') ? 2 : 0) + (civ.stock.gold >= 2500 ? 1 : 0);
    case 'civic_republic': return (path === 'conventional' ? 1 : 0) + (c.includes('rule_of_law') ? 2 : 0) + (civ.legitimacy < 45 ? 1 : 0) - (tribal ? 2 : 0);
    case 'theocracy': return (path === 'deathly' || path === 'verdant' ? 1 : 0) + (c.includes('monastic_society') || c.includes('divine_right') ? 2 : 0);
    case 'military_autocracy': return (path === 'martial' ? 3 : 0) + (warsFought(state, civ) >= 2 ? 1 : 0) - (tribal ? 1 : 0);
    case 'warchief': return (path === 'martial' ? 1 : 0) + (tribal ? 2 : 0) + (warsFought(state, civ) >= 2 ? 1 : 0) + (civ.origin === 'bloodlust' ? 2 : 0) - (peace > 8 * YEAR && warsFought(state, civ) === 0 ? 2 : 0);
    case 'cartel': return (civ.stock.gold >= 2500 ? 1 : -1) + (c.includes('court_intrigue') ? 2 : 0) + (civ.ancestry === 'goblin' || civ.ancestry === 'halfling' ? 1 : 0);
    case 'hivemind': return civ.origin === 'mutants' ? 5 : civ.ancestry === 'lizardfolk' && path === 'deathly' ? 2 : -5;
  }
  return 0;
}
export const AI_GOV = { reviewDays: 365, margin: 3, authority: 260, unity: 300, legit: 40 };

export function aiGovernment(state, civ, act) {
  // a yearly review of the form of rule
  if (state.day - (civ.govReview ?? -AI_GOV.reviewDays) >= AI_GOV.reviewDays) {
    civ.govReview = state.day;
    const cur = authorityOf(civ), base = govFit(state, civ, cur);
    const best = Object.keys(AUTHORITIES).filter(k => k !== cur).map(k => [k, govFit(state, civ, k)]).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
      .find(([k, f]) => f - base >= AI_GOV.margin && !whyNotReform(state, civ, k));
    if (best && civ.authority >= AI_GOV.authority && civ.unity >= AI_GOV.unity && civ.legitimacy >= AI_GOV.legit) {
      act(state, civ, { type: 'reform', to: best[0] }, `Reform the realm into a ${AUTHORITIES[best[0]].label.toLowerCase()}: it suits the realm better (${best[1]} against ${base}).`);
      return;
    }
  }
  // fill a free civic slot, the form of rule's own institutions first (never swaps)
  if (civicsOf(civ).length >= civicSlots(civ)) return;
  for (const id of [...(AUTH_LEAN[authorityOf(civ)] || []), ...(LEAN[civ.path] || LEAN.conventional), ...Object.keys(CIVICS)]) {
    if (!whyNotCivic(state, civ, id) && civ.unity >= GOV.civicCost.unity + 150) {
      act(state, civ, { type: 'civic', civic: id }, `Adopt ${CIVICS[id].label}: a free institution slot.`);
      return;
    }
  }
}

export { costText as govCostText };
