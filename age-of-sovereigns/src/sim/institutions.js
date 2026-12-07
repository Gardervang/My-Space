// INS-01 · Institutions as political powers, MAT-01 · Conventional mastery, and the civilian
// roles of vocations (PRG-01), GDD v1.6 ch. 11, 12 and 19.
//
// Institutions. The guilds, orders, academies and leagues that carry a vocation path grow into
// powers of their own. Each has influence (0–100), loyalty (0–100), a treasury kept by the realm's
// ledger (dues paid in, seized on confrontation) and, from time to time, a demand. Influence moves
// towards the weight of its path in the realm: staffed sites, members in the hall, knowledge of its
// path and privileges granted; a restriction holds it down. The crown may appease (meet the demand),
// restrict, reform or confront, each with a price. At 60 influence an institution blocks laws and
// civic changes against its interests; at 80 with loyalty below 40 it seeks autonomy: it pays no
// more dues, its sites work worse and the crown loses Authority until it is won back or broken.
//
// Conventional mastery. Seven pillars built from what the realm already has (academies, guilds,
// a standing army, siege schools, knightly orders, banking houses, a civil service). Each pillar
// stands while its conditions hold and carries a modest standing effect; four pillars make a realm
// of conventional identity (its works neither industrial nor magical) a Martial Mastery or a
// Classical Civilization. No new currency, and nothing that resists magic.
//
// Court offices. A character at home may serve as Master of works (an engineer or artificer) or as
// Court alchemist (an alchemist); the office's power is the holder's proficiency in their class.

import { householdsPay, guildWages } from './money.js';
import { INSTITUTIONS, INST, PILLARS, MASTERY, POSTS, TECHS, CIVICS } from './data.js';
import { post, log, has, settledProvinces, staffing } from './sim.js';
import { makeLocalRng, hashString } from './rng.js';
import { chronicle } from './legacy.js';
import { grantXp } from './sites.js';
import { permits, whyNotLaw, setLaw, pathProfile } from './paths.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = (x) => Math.round(x * 100) / 100;
const alive = (state, civ) => state.characters.filter(c => c.civ === civ.id && c.health !== 'dead');

// ------------------------------------------------------------------ institutions
// the weight of an institution's path in the realm: what its influence moves towards
export function instWeight(state, civ, id) {
  const I = INSTITUTIONS[id];
  let sites = 0;
  for (const p of settledProvinces(state, civ)) {
    const st = staffing(p);
    for (const b of p.settlement.buildings) if (I.buildings.includes(b.type) && (st.get(b.id) ?? 0) > 0) sites++;
  }
  const members = alive(state, civ).filter(c => I.members.includes(c.profession)).length;
  const techs = I.techs.filter(t => civ.known[t]).length;
  const inst = (civ.institutions || {})[id];
  const privileges = inst ? inst.privileges : 0;
  const parts = { sites: sites * INST.perSite, members: members * INST.perMember, techs: techs * INST.perTech, privileges: privileges * INST.perPrivilege };
  let total = parts.sites + parts.members + parts.techs + parts.privileges;
  if (inst && inst.restricted > state.day) total -= INST.restrictBy;
  return { total: clamp(Math.round(total), 0, 100), parts };
}

export const instOf = (civ, id) => (civ.institutions || {})[id] || null;
export const institutionsOf = (civ) => Object.keys(civ.institutions || {});
export const loyalInst = (i) => i && !i.autonomy && i.loyalty >= INST.autonomyLoyalty;

// output factor of a building from the institution whose site it is
export function instOutput(civ, type) {
  let f = 1;
  for (const id in civ.institutions || {}) {
    const i = civ.institutions[id];
    if (!INSTITUTIONS[id].buildings.includes(type)) continue;
    if (i.autonomy) f *= 0.9;
    else if (i.loyalty >= INST.autonomyLoyalty) f *= 1 + i.influence * INST.output / 100;
  }
  return f;
}

function nextDemandDay(state, civ, id) {
  const rng = makeLocalRng(hashString(`inst:${state.seed}:${civ.id}:${id}:${state.day}`));
  const [lo, hi] = INST.demandEvery;
  return state.day + Math.round((lo + rng() * (hi - lo)) * 30.4);
}

function found(state, civ, id) {
  const I = INSTITUTIONS[id];
  civ.institutions ||= {};
  civ.institutions[id] = { influence: 10, loyalty: 60, treasury: 0, privileges: 0, founded: state.day, demand: null, next: state.day + INST.firstDemand * 30, restricted: 0, autonomy: false };
  log(state, civ.id, `A ${I.label.toLowerCase()} is founded in ${civ.short}: ${I.desc}`, true);
  chronicle(state, civ, 'institution', `The Founding of the ${I.label}`, `The ${I.label.toLowerCase()} of ${civ.short} is founded.`, { inst: id });
}

// what an institution asks for, drawn from its interests
function makeDemand(state, civ, id) {
  const I = INSTITUTIONS[id], i = civ.institutions[id];
  if (I.guards.law === 'forbidden' && permits(civ)) return { kind: 'law', value: 'forbidden', text: 'Forbid the raising of the dead' };
  if (I.guards.law === 'permitted' && civ.known.reanimation && !permits(civ)) return { kind: 'law', value: 'permitted', text: 'Permit the raising of the dead by law' };
  const rng = makeLocalRng(hashString(`demand:${state.seed}:${civ.id}:${id}:${state.day}`));
  if (rng() < 0.55) {
    const gold = Math.round(i.influence * 3 / 10) * 10;
    return { kind: 'subsidy', gold, text: `A subsidy of ${gold} gold for its works` };
  }
  return { kind: 'privilege', authority: 20, text: 'A charter of privileges (its influence grows)' };
}
export const demandCost = (d) => (d.kind === 'subsidy' ? { gold: d.gold } : d.kind === 'privilege' ? { authority: d.authority } : {});

const short = (civ, cost) => Object.entries(cost).find(([k, v]) => (k === 'authority' ? civ.authority : k === 'unity' ? civ.unity : civ.stock[k] ?? 0) < v);
const costText = (cost) => Object.entries(cost).map(([k, v]) => `${v} ${k === 'authority' ? 'Authority' : k}`).join(' and ');

export function whyNotInstitution(state, civ, id, action) {
  const i = instOf(civ, id);
  if (!INSTITUTIONS[id] || !i) return 'No such institution in your realm';
  if (action === 'appease') {
    if (!i.demand) return 'It asks for nothing now';
    if (i.demand.kind === 'law') return whyNotLaw(state, civ, i.demand.value);
    const s = short(civ, demandCost(i.demand)); return s ? `Needs ${costText(demandCost(i.demand))}` : null;
  }
  if (!INST.cost[action]) return 'Unknown response';
  if (action === 'restrict' && i.restricted > state.day) return 'Already restricted';
  if (action === 'reform' && i.influence < 10) return 'Too weak to need reform';
  const s = short(civ, INST.cost[action]);
  return s ? `Needs ${costText(INST.cost[action])}` : null;
}

export function respond(state, civ, id, action) {
  const I = INSTITUTIONS[id], i = civ.institutions[id];
  const pay = (cost) => { for (const [k, v] of Object.entries(cost)) post(civ, k, -v, 'institutions'); };
  switch (action) {
    case 'appease': {
      const d = i.demand;
      if (d.kind === 'law') setLaw(state, civ, d.value);
      else pay(demandCost(d));
      if (d.kind === 'subsidy') i.treasury = r2(i.treasury + d.gold);
      if (d.kind === 'privilege') i.privileges++;
      i.loyalty = clamp(i.loyalty + 15, 0, 100);
      if (i.autonomy && i.loyalty >= INST.returnLoyalty) { i.autonomy = false; log(state, civ.id, `The ${I.label.toLowerCase()} returns to the crown's obedience.`, true); }
      log(state, civ.id, `${civ.short} meets the demand of the ${I.label.toLowerCase()}: ${d.text.toLowerCase()}.`);
      i.demand = null; i.next = nextDemandDay(state, civ, id);
      break;
    }
    case 'restrict':
      pay(INST.cost.restrict);
      i.restricted = state.day + INST.restrictMonths * 30;
      i.loyalty = clamp(i.loyalty - 20, 0, 100);
      i.demand = null; i.next = nextDemandDay(state, civ, id);
      log(state, civ.id, `${civ.short} restricts the ${I.label.toLowerCase()} for ten years.`);
      break;
    case 'reform':
      pay(INST.cost.reform);
      i.influence = clamp(i.influence - 15, 0, 100);
      i.privileges = Math.max(0, i.privileges - 1);
      i.loyalty = clamp(i.loyalty + 5, 0, 100);
      i.demand = null; i.next = nextDemandDay(state, civ, id);
      log(state, civ.id, `${civ.short} reforms the charter of the ${I.label.toLowerCase()}.`);
      break;
    case 'confront': {
      pay(INST.cost.confront);
      const seized = i.treasury;
      if (seized > 0) post(civ, 'gold', seized, 'institutions');
      i.treasury = 0;
      if (i.influence >= INST.block) civ.legitimacy = Math.max(0, civ.legitimacy - 10);
      i.influence = clamp(i.influence - 30, 0, 100);
      i.loyalty = clamp(i.loyalty - 30, 0, 100);
      i.privileges = 0; i.autonomy = false;
      i.demand = null; i.next = nextDemandDay(state, civ, id);
      log(state, civ.id, `${civ.short} confronts the ${I.label.toLowerCase()}${seized > 0 ? ` and seizes its treasury (${Math.round(seized)} gold)` : ''}.`, true);
      break;
    }
  }
}

// at 60 influence a loyal-or-not institution blocks what touches its interests
export function instBlocks(state, civ, what) {
  for (const id in civ.institutions || {}) {
    const i = civ.institutions[id], G = INSTITUTIONS[id].guards || {};
    if (i.influence < INST.block) continue;
    if (what.law && G.law && what.law !== G.law) return `The ${INSTITUTIONS[id].label.toLowerCase()} (influence ${Math.round(i.influence)}) blocks it`;
    if (what.dropCivic && (G.civics || []).includes(what.dropCivic)) return `The ${INSTITUTIONS[id].label.toLowerCase()} (influence ${Math.round(i.influence)}) will not let ${CIVICS[what.dropCivic].label} be set aside`;
  }
  return null;
}

export function monthlyInstitutions(state) {
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    for (const id of Object.keys(INSTITUTIONS)) {
      const w = instWeight(state, civ, id);
      const i = instOf(civ, id);
      if (!i) { if (w.total >= INST.found) found(state, civ, id); continue; }
      const I = INSTITUTIONS[id];
      i.influence = clamp(r2(i.influence + clamp(w.total - i.influence, -INST.step, INST.step)), 0, 100);
      // loyalty drifts towards 50, lifted by privileges, held down while restricted
      const lt = 50 + Math.min(30, i.privileges * 10) - (i.restricted > state.day ? 15 : 0);
      i.loyalty = clamp(r2(i.loyalty + clamp(lt - i.loyalty, -0.5, 0.5)), 0, 100);
      // dues into its treasury, or Authority lost while it stands apart
      if (i.autonomy) post(civ, 'authority', -Math.min(civ.authority, 1), 'institutions');
      else {
        const dues = r2(i.influence * INST.dues);
        if (i.treasury >= i.influence * 15) { /* its coffers are full: it asks no dues */ }
        else if (dues > 0) {
          // NOD-01: members pay their dues from their own purses; the crown makes up the rest
          const own = householdsPay(state, civ, dues), rest = r2(dues - own);
          if (rest <= 0 || civ.stock.gold >= rest) { if (rest > 0) post(civ, 'gold', -rest, 'institutions'); i.treasury = r2(i.treasury + dues); }
          else { i.treasury = r2(i.treasury + own); i.loyalty = clamp(i.loyalty - 1, 0, 100); }
        }
        guildWages(state, civ, id, i); // NOD-01: it pays those who work in its trades
      }
      // demands
      if (i.demand && state.day >= i.demand.due) {
        i.loyalty = clamp(i.loyalty - 10, 0, 100);
        log(state, civ.id, `The ${I.label.toLowerCase()} took it ill that its demand went unanswered (loyalty −10).`);
        i.demand = null; i.next = nextDemandDay(state, civ, id);
      } else if (!i.demand && state.day >= i.next && i.influence >= 30) {
        i.demand = { ...makeDemand(state, civ, id), due: state.day + INST.demandMonths * 30 };
        log(state, civ.id, `The ${I.label.toLowerCase()} demands: ${i.demand.text.toLowerCase()}.`);
      }
      // autonomy
      if (!i.autonomy && i.influence >= INST.autonomy && i.loyalty < INST.autonomyLoyalty) {
        i.autonomy = true;
        log(state, civ.id, `The ${I.label.toLowerCase()} no longer answers to the crown: it governs its estates as it pleases.`, true);
        chronicle(state, civ, 'autonomy', `The Defiance of the ${I.label}`, `The ${I.label.toLowerCase()} seeks autonomy (influence ${Math.round(i.influence)}, loyalty ${Math.round(i.loyalty)}).`, { inst: id });
      } else if (i.autonomy && i.loyalty >= INST.returnLoyalty) {
        i.autonomy = false;
        log(state, civ.id, `The ${I.label.toLowerCase()} returns to the crown's obedience.`, true);
      }
    }
    monthlyPillars(state, civ);
    monthlyPosts(state, civ);
  }
}

// AI: meet what it can afford, restrain a rising power that is not loyal, break one that defies it
export function aiInstitutions(state, civ, act) {
  for (const id of institutionsOf(civ)) {
    const i = civ.institutions[id], I = INSTITUTIONS[id];
    const ok = (a) => !whyNotInstitution(state, civ, id, a);
    if (i.autonomy || (i.influence >= 70 && i.loyalty < 45)) {
      if (ok('confront') && civ.authority > 80) { act(state, civ, { type: 'institution', inst: id, act: 'confront' }, `Break the defiance of the ${I.label.toLowerCase()}.`); continue; }
      if (ok('reform') && civ.stock.gold > 600) { act(state, civ, { type: 'institution', inst: id, act: 'reform' }, `Reform the ${I.label.toLowerCase()}.`); continue; }
    }
    // a deathly realm does not let a holy order stand in its way
    if (civ.path === 'deathly' && I.guards.law === 'forbidden' && i.influence >= INST.block - 10) {
      if (ok('confront') && civ.authority > 60) { act(state, civ, { type: 'institution', inst: id, act: 'confront' }, `Confront the ${I.label.toLowerCase()}: it stands against the dead.`); continue; }
      if (ok('restrict')) { act(state, civ, { type: 'institution', inst: id, act: 'restrict' }, `Restrict the ${I.label.toLowerCase()}.`); continue; }
    }
    const d = i.demand; if (!d) continue;
    if (d.kind === 'law') {
      const wants = d.value === 'permitted' ? civ.path === 'deathly' : civ.path !== 'deathly';
      if (wants && ok('appease') && civ.authority > 60) act(state, civ, { type: 'institution', inst: id, act: 'appease' }, `Grant the ${I.label.toLowerCase()} its law.`);
      continue;
    }
    if (d.kind === 'subsidy' && ok('appease') && civ.stock.gold > d.gold * 3 + 300) act(state, civ, { type: 'institution', inst: id, act: 'appease' }, `Subsidise the ${I.label.toLowerCase()}.`);
    else if (d.kind === 'privilege' && ok('appease') && civ.authority > d.authority + 60 && i.influence < 60) act(state, civ, { type: 'institution', inst: id, act: 'appease' }, `Grant the ${I.label.toLowerCase()} a charter.`);
  }
}

// ------------------------------------------------------------------ conventional mastery
const staffedOf = (state, civ, type) => settledProvinces(state, civ).some(p => { const st = staffing(p); return p.settlement.buildings.some(b => b.type === type && (st.get(b.id) ?? 0) > 0); });
const home = (state, civ) => alive(state, civ).filter(c => c.status === 'home');
const infl = (civ, id) => (instOf(civ, id)?.influence || 0);

export function pillarHolds(state, civ, k) {
  switch (k) {
    case 'academy': return has(civ, 'drill_regulations') && staffedOf(state, civ, 'barracks') && home(state, civ).some(c => ['warrior', 'ranger'].includes(c.profession));
    case 'smiths': return has(civ, 'refined_metallurgy') && infl(civ, 'smiths_guild') >= 40;
    case 'standing': return (has(civ, 'professional_regiments') || (civ.civics || []).includes('standing_army')) && civ.troops + civ.troopsAway >= 1500;
    case 'siege': return has(civ, 'siege_engineering') && alive(state, civ).some(c => ['engineer', 'artificer'].includes(c.profession));
    case 'knights': return has(civ, 'horse_breeding') && staffedOf(state, civ, 'stud') && (!!instOf(civ, 'holy_order') || alive(state, civ).some(c => ['warrior', 'paladin'].includes(c.profession) && (c.level || 1) >= 5));
    case 'banks': return has(civ, 'guild_charters') && infl(civ, 'merchant_league') >= 40;
    case 'civil': return has(civ, 'civil_service') && staffedOf(state, civ, 'courthouse');
  }
  return false;
}
// conventional identity: the realm's works are neither industrial nor magical (knowing of such
// things, by diffusion or study, does not change what the realm is)
export const conventional = (state, civ) => pathProfile(state, civ).identity === 'Conventional realm';
export function masteryTitle(state, civ) {
  const ps = civ.pillars || [];
  if (ps.length < MASTERY.title || !conventional(state, civ)) return null;
  return ps.filter(k => PILLARS[k].martial).length * 2 > ps.length ? 'Martial Mastery' : 'Classical Civilization';
}

function monthlyPillars(state, civ) {
  const now = Object.keys(PILLARS).filter(k => pillarHolds(state, civ, k));
  const was = civ.pillars || [];
  for (const k of now) if (!was.includes(k)) {
    log(state, civ.id, `${PILLARS[k].label}: a pillar of conventional mastery stands in ${civ.short}.`);
    if (!(civ.pillarsEver || []).includes(k)) { (civ.pillarsEver ||= []).push(k); chronicle(state, civ, 'pillar', `The ${PILLARS[k].label}`, `${civ.short} raises a pillar of conventional mastery: ${PILLARS[k].label.toLowerCase()}.`, { pillar: k }); }
  }
  civ.pillars = now;
  const t = masteryTitle(state, civ);
  if (t && civ.mastery !== t) {
    civ.mastery = t;
    log(state, civ.id, `${civ.short} is recognised as a ${t}.`, true);
    chronicle(state, civ, 'mastery', `${civ.short}, a ${t}`, `With ${now.length} pillars standing, ${civ.short} is recognised as a ${t}.`, { title: t });
  } else if (!t && civ.mastery) civ.mastery = null;
}

// ------------------------------------------------------------------ court offices
export const postHolder = (state, civ, k) => {
  const id = (civ.posts || {})[k];
  return id == null ? null : state.characters.find(c => c.id === id && c.civ === civ.id) || null;
};
export function postPower(state, civ, k) {
  const c = postHolder(state, civ, k);
  if (!c || c.status !== 'home' || c.health === 'dead') return 0;
  return Math.min(20, c.prof[c.profession] || 0);
}
export function buildDays(state, civ, days) {
  if (!civ) return days;
  return Math.max(1, Math.round(days * (1 - Math.min(0.25, postPower(state, civ, 'works') * 0.015))));
}
export const worksOutput = (state, civ, type) => (type === 'mine' || type === 'quarry' ? 1 + postPower(state, civ, 'works') / 100 : 1);
export const physicOutput = (state, civ, type) => (type === 'workshop' ? 1 + postPower(state, civ, 'physic') / 100 : 1);
export const physicRelief = (state, civ) => 1 - Math.min(0.4, postPower(state, civ, 'physic') * 0.02);

export function whyNotAppoint(state, civ, k, charId) {
  const P = POSTS[k];
  if (!P) return 'No such office';
  if (charId == null) return (civ.posts || {})[k] == null ? 'The office is empty' : null;
  const c = state.characters.find(x => x.id === charId && x.civ === civ.id);
  if (!c || c.health === 'dead') return 'No such character';
  if (!P.classes.includes(c.profession)) return `Only ${P.classes.join(' or ')}s may serve as ${P.label}`;
  if (c.status !== 'home') return `${c.name} is away`;
  if ((civ.posts || {})[k] === charId) return 'Already in office';
  return null;
}
export function appoint(state, civ, k, charId) {
  civ.posts ||= {};
  for (const o in civ.posts) if (charId != null && civ.posts[o] === charId) civ.posts[o] = null;
  civ.posts[k] = charId ?? null;
  const c = charId != null && state.characters.find(x => x.id === charId);
  log(state, civ.id, c ? `${c.name} is appointed ${POSTS[k].label}.` : `The office of ${POSTS[k].label} is left empty.`);
}
function monthlyPosts(state, civ) {
  for (const k in POSTS) {
    const id = (civ.posts || {})[k];
    if (id == null) {
      if (civ.id === state.playerCiv) continue;
      // rival courts fill their offices with their best
      const best = home(state, civ).filter(c => POSTS[k].classes.includes(c.profession)).sort((a, b) => (b.prof[b.profession] || 0) - (a.prof[a.profession] || 0))[0];
      if (best && !Object.values(civ.posts || {}).includes(best.id)) appoint(state, civ, k, best.id);
      continue;
    }
    const c = postHolder(state, civ, k);
    if (!c || c.health === 'dead') { civ.posts[k] = null; log(state, civ.id, `The office of ${POSTS[k].label} falls vacant.`); continue; }
    if (c.status === 'home') grantXp(c, 3); // service at court teaches too
  }
}
