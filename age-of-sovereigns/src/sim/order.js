// ORD-01, first slice: the living world order. What each court wants (interests) and what it
// believes about the others (beliefs), and what it does about it.
//
// Beliefs are stored, because they outlive what caused them: a court that saw an ossuary in a
// neighbour's town goes on suspecting the dead are raised there until a sign confirms it or a
// report clears it. They come only from what the court could observe: land it has surveyed or
// that borders its own, armies that marched where it could see them, word of a law, its envoys
// at an allied court, and the reports of its own spies (which may be stale, partial or false).
// So a court can believe what is not true (an ossuary used only for rites) and miss what is.
//
// Interests are not stored state but a reading of the world, renewed once a year: lost land,
// a pass on the border, iron that comes from abroad, a sea its ships share, a faith that abhors
// the raised dead, a neighbour's dangerous arts, a blight creeping over the border, a rival's
// Grand Ambition. Each names its cause, and every reaction an AI court takes names the interest
// it serves. A reaction is always an action through the ordinary commands (research, alliances,
// pacts, investigation, trade), never a hidden modifier.

import { accordHas } from './accords.js';
import { BRANCH_AVOID } from './ai.js';
import { has, settledProvinces, dateOf } from './sim.js';
import { permits, totalUndead } from './paths.js';
import { stageOf } from './env.js';
import { bordering, hasTreaty, realmPower, atWar } from './war.js';
import { portsOn } from './navy.js';
import { knownAmbitions } from './ambition.js';
import { threatOf } from './victories.js';
import { TECHS, OPS } from './data.js';
import { diploCapacity, opinionOf, diploUsed } from './diplo.js';

export const ORDER = {
  every: 3,          // beliefs are renewed every three months
  fade: 4,           // confidence lost at each renewal without a fresh sign
  forget: 15,        // below this a belief is dropped
  suspect: 35, believe: 60, sure: 85,
  react: 30,         // an interest must weigh this much before an AI court acts on it
  keep: 5,           // interests kept per court
  reportFresh: 3 * 365,
};

// Developments other courts react to. `techs` are read from reports and envoys; `counter` is what
// a worried court studies against it; `danger` is how much each kind of realm fears it.
export const CAPS = {
  dead:      { label: 'raises the dead', noun: 'raised dead', counter: ['grave_wardens', 'consecration', 'warding_circles'],
               danger: { conventional: 1, martial: 0.9, industrial: 0.7, verdant: 1.1, deathly: 0 } },
  necromancy:{ label: 'studies the arts of death', noun: 'necromancy', techs: ['death_lore', 'reanimation', 'soul_binding'], counter: ['grave_wardens', 'warding_circles'],
               danger: { conventional: 0.6, martial: 0.5, industrial: 0.4, verdant: 0.7, deathly: 0 } },
  industry:  { label: 'burns coal in manufactories', noun: 'industry', techs: ['manufactories', 'blast_furnace'], counter: [],
               danger: { conventional: 0.2, martial: 0.3, industrial: 0, verdant: 0.8, deathly: 0.2 } },
  groves:    { label: 'tends druidic groves', noun: 'groves', techs: ['grove_rites', 'heartwood_pact'], counter: [],
               danger: { conventional: 0.1, martial: 0.1, industrial: 0.5, verdant: 0, deathly: 0.4 } },
  arcane:    { label: 'trains battle magic', noun: 'battle magic', techs: ['arcane_theory', 'elemental_binding', 'stormcalling', 'veil_studies'], counter: ['warding_circles'],
               danger: { conventional: 0.5, martial: 0.6, industrial: 0.4, verdant: 0.3, deathly: 0.3 } },
  machines:  { label: 'builds ancient machines', noun: 'ancient machinery', techs: ['clockwork', 'automata', 'enchanted_machinery'], counter: ['fortification'],
               danger: { conventional: 0.4, martial: 0.5, industrial: 0.2, verdant: 0.6, deathly: 0.3 } },
  veil:      { label: 'opens paths beyond the Veil', noun: 'planar paths', techs: ['planar_paths'], counter: ['warding_circles'],
               danger: { conventional: 0.9, martial: 0.8, industrial: 0.8, verdant: 0.9, deathly: 0.6 } },
  dragons:   { label: 'commands dragons', noun: 'dragons', techs: ['dragon_rider_orders', 'draconic_binding'], counter: ['longbows', 'mechanical_principles', 'draconic_anatomy'],
               danger: { conventional: 0.7, martial: 0.8, industrial: 0.6, verdant: 0.6, deathly: 0.5 } },
};
const CAP_ORDER = Object.keys(CAPS);

export const INTERESTS = {
  historical:    { label: 'Historical',    icon: '⌛' },
  territorial:   { label: 'Territorial',   icon: '⛰' },
  economic:      { label: 'Economic',      icon: '⚖' },
  commercial:    { label: 'Commercial',    icon: '⚓' },
  religious:     { label: 'Religious',     icon: '✝' },
  security:      { label: 'Security',      icon: '⛨' },
  scientific:    { label: 'Scientific',    icon: '✎' },
  ideological:   { label: 'Ideological',   icon: '⚑' },
  environmental: { label: 'Environmental', icon: '❦' },
  existential:   { label: 'Existential',   icon: '☠' },
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const pathOf = (civ) => civ.path || 'conventional';
const alive = (state) => state.civs.filter(c => !c.fallen);

// ------------------------------------------------------------------ truth (for tests and reports)
export function truth(state, civ, cap) {
  const T = CAPS[cap];
  if (cap === 'dead') return permits(civ) && (totalUndead(state, civ) > 0 || state.armies.some(a => a.civ === civ.id && a.dead > 0));
  if (cap === 'industry') return settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'factory' || b.type === 'colliery'));
  if (cap === 'groves') return settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'grove'));
  return (T.techs || []).some(t => civ.known[t]);
}

// ------------------------------------------------------------------ signs and beliefs
// Every sign the observer has of each development in the subject's realm: [confidence, what].
export function signsOf(state, obs, sub) {
  const out = {};
  const add = (cap, c, why) => { if (!out[cap] || out[cap][0] < c) out[cap] = [c, why]; };
  // what can be seen: surveyed land of theirs, and land on our border
  const ours = new Set(state.provinces.filter(p => p.owner === obs.id).map(p => p.id));
  const sees = (p) => obs.knowledge[p.id] >= 2 || ours.has(p.id) || p.neighbors.some(n => ours.has(n));
  for (const p of state.provinces) {
    if (p.owner !== sub.id || !p.settlement || !sees(p)) continue;
    for (const b of p.settlement.buildings) {
      if (b.type === 'ossuary') { add('dead', ORDER.suspect + 5, `an ossuary stands at ${p.name}`); add('necromancy', ORDER.sure, `an ossuary stands at ${p.name}`); }
      if (b.type === 'factory' || b.type === 'colliery') add('industry', 95, `smoke rises over ${p.name}`);
      if (b.type === 'grove') add('groves', 95, `a druidic grove grows at ${p.name}`);
      if (b.type === 'academy') add('arcane', ORDER.suspect, `an academy teaches at ${p.name}`);
      if (b.type === 'crystal') add('arcane', ORDER.suspect - 5, `leyline crystal is cut at ${p.name}`);
    }
    if ((p.pop.undead || 0) > 0) add('dead', 95, `the dead work the fields of ${p.name}`);
  }
  // armies that marched where we could see them
  for (const a of state.armies) {
    if (a.civ !== sub.id) continue;
    const p = state.provinces[a.prov];
    if (!p || !(obs.knowledge[p.id] >= 2 || ours.has(p.id))) continue;
    if (a.dead > 0) add('dead', 100, `their raised dead marched through ${p.name}`);
    if ((a.units?.battle_mages || 0) > 0) add('arcane', 90, `battle mages march with their army at ${p.name}`);
    if ((a.units?.dragon_riders || 0) > 0) add('dragons', 100, `dragon riders flew over ${p.name}`);
  }
  const contact = obs.knowledge[sub.capital] > 0 || bordering(state, obs.id, sub.id) || state.treaties.some(t => (t.a === obs.id && t.b === sub.id) || (t.b === obs.id && t.a === sub.id));
  // a law is proclaimed, and word of it travels
  if (contact && permits(sub)) add('dead', ORDER.believe, 'their crown has permitted the raising of the dead');
  // envoys at an allied court see what it knows
  if (hasTreaty(state, 'alliance', obs.id, sub.id)) {
    for (const cap of CAP_ORDER) {
      const t = (CAPS[cap].techs || []).find(x => sub.known[x]);
      if (t) add(cap, 75, `our envoys at their court speak of ${TECHS[t].label}`);
    }
  }
  // our own spies' report, while fresh: it may be partial, or false
  const rep = obs.intel?.[sub.id];
  if (rep && state.day - rep.day <= ORDER.reportFresh) {
    const c = rep.quality === 'exact' ? 95 : 75;
    for (const cap of CAP_ORDER) {
      const t = (CAPS[cap].techs || []).find(x => (rep.techs || []).includes(x));
      if (t) add(cap, c, `our report of ${dayText(rep.day)} names ${TECHS[t].label}`);
    }
    if ((rep.dead || 0) > 0) add('dead', c, `our report of ${dayText(rep.day)} counts ${rep.dead.toLocaleString('en')} raised dead`);
  }
  return out;
}
const dayText = (day) => { const d = dateOf(day); return `year ${d.year}`; };

// renew one court's beliefs about every other
export function renewBeliefs(state, obs) {
  const B = (obs.beliefs ||= {});
  for (const sub of state.civs) {
    if (sub === obs) continue;
    if (sub.fallen) { delete B[sub.id]; continue; }
    const s = signsOf(state, obs, sub);
    const cur = (B[sub.id] ||= {});
    // a fresh report that names none of an art clears a suspicion of it
    const rep = obs.intel?.[sub.id];
    const fresh = rep && state.day - rep.day <= OPS.reportFresh && rep.quality !== 'partial';
    for (const cap of CAP_ORDER) {
      const sign = s[cap];
      const b = cur[cap];
      if (sign && (!b || sign[0] >= b.c)) {
        cur[cap] = { c: sign[0], why: sign[1], since: b ? b.since : state.day, seen: state.day };
        continue;
      }
      if (!b) continue;
      if (sign) { b.c = Math.max(sign[0], b.c - ORDER.fade); b.seen = state.day; b.why = b.c === sign[0] ? sign[1] : b.why; continue; }
      // (a false report clears a true suspicion too: that is how courts miscalculate)
      const cleared = fresh && rep.day >= b.seen && (cap === 'dead' ? rep.dead != null && !(rep.dead > 0)
        : CAPS[cap].techs ? !CAPS[cap].techs.some(t => (rep.techs || []).includes(t)) : false);
      b.c = cleared ? 0 : b.c - ORDER.fade;
      if (cleared) b.cleared = rep.day;
      if (b.c < ORDER.forget) delete cur[cap];
    }
    if (!Object.keys(cur).length) delete B[sub.id];
  }
}
export const beliefOf = (obs, subId, cap) => obs.beliefs?.[subId]?.[cap] || null;
export const believes = (obs, subId, cap, level = ORDER.suspect) => (beliefOf(obs, subId, cap)?.c || 0) >= level;
export function confidenceText(c) { return c >= ORDER.sure ? 'certain' : c >= ORDER.believe ? 'believed' : c >= ORDER.suspect ? 'suspected' : 'rumoured'; }

// ------------------------------------------------------------------ interests
const RELIGIOUS_FORMS = { theocracy: 40, hivemind: 0 };
export function religiosity(civ) {
  let r = RELIGIOUS_FORMS[civ.authorityType] || 0;
  const ho = civ.institutions?.holy_order;
  if (ho && !ho.autonomy) r += Math.round(ho.influence / 2);
  if (civ.traditions?.devotion?.adopted) r += 15;
  if ((civ.ascensions || []).includes('divine')) r += 20;
  if (civ.faithPolicy === 'zealous') r += 10; // ASP-8
  return r;
}
const KIN_FORMS = [['hereditary_monarchy', 'elective_monarchy'], ['merchant_republic', 'civic_republic', 'cartel'], ['tribal_confederation', 'warchief']];
const kindred = (a, b) => a === b || KIN_FORMS.some(g => g.includes(a) && g.includes(b));
const OPPOSED_ENV = { conventional: ['deathly', 'industrial'], martial: ['deathly'], industrial: ['deathly', 'verdant'], verdant: ['industrial', 'deathly'], deathly: ['verdant'] };
const ENV_WORD = { deathly: 'Deathly blight', industrial: 'industrial soot', verdant: 'Verdant overgrowth' };

export function computeInterests(state, civ) {
  const out = [];
  const add = (kind, w, text, why, extra = {}) => { if (w > 0) out.push({ kind, w: Math.round(clamp(w, 0, 100)), text, why, ...extra }); };
  const others = alive(state).filter(o => o !== civ);
  const mine = state.provinces.filter(p => p.owner === civ.id);
  const myTowns = new Set(mine.filter(p => p.settlement).map(p => p.id));
  const myPow = Math.max(1, realmPower(state, civ));
  for (const o of others) {
    // historical: land taken from us
    const held = (civ.lost || []).filter(id => state.provinces[id]?.owner === o.id);
    if (held.length) add('historical', 35 + 15 * held.length, `Reclaim ${held.slice(0, 2).map(id => state.provinces[id].name).join(' and ')}${held.length > 2 ? ` and ${held.length - 2} more` : ''} from ${o.short}`,
      `${o.short} holds land that was ours`, { civ: o.id, provs: held });
    if (!bordering(state, civ.id, o.id)) {
      // nothing on the border; only distant concerns below
    } else {
      // territorial: a pass, strait or mountain wall that opens onto our towns
      let gate = null;
      for (const p of state.provinces) {
        if (p.owner !== o.id) continue;
        const into = p.neighbors.find(n => myTowns.has(n));
        if (into == null) continue;
        const f = p.cross?.[into] || (p.terrain === 'mountains' ? 'pass' : null);
        if (f === 'pass' || f === 'strait' || p.terrain === 'mountains') { gate = { p, into: state.provinces[into], f: f || 'mountains' }; break; }
      }
      const fear = clamp(50 * realmPower(state, o) / myPow, 0, 100);
      if (gate) add('territorial', 20 + fear / 4, `Secure ${gate.p.name} as a defensive border`,
        `${o.short} holds the ${gate.f === 'strait' ? 'strait' : 'pass'} above ${gate.into.name}`, { civ: o.id, prov: gate.p.id });
      if (fear >= 60) add('security', fear - 20, `Contain ${o.short}'s armies`, `their forces are ${(realmPower(state, o) / myPow).toFixed(1)}× ours, on our border`, { civ: o.id });
    }
    // economic: goods that reach us only by contract
    for (const t of state.treaties) {
      if (t.kind !== 'trade' || t.b !== civ.id || t.a !== o.id) continue;
      if (!['food', 'iron', 'coal', 'timber', 'equipment', 'mana', 'essence'].includes(t.good)) continue;
      add('economic', 20 + ((civ.stock[t.good] || 0) < t.qty * 4 ? 15 : 0), `Keep ${o.short}'s ${t.good} coming`, `${t.qty.toLocaleString('en')} ${t.good} a month comes from ${o.short} by contract`, { civ: o.id, good: t.good });
    }
    // what we believe they are doing
    const bel = civ.beliefs?.[o.id] || {};
    const rel = religiosity(civ);
    for (const cap of CAP_ORDER) {
      const b = bel[cap];
      if (!b || b.c < ORDER.suspect) continue;
      const d = CAPS[cap].danger[pathOf(civ)] ?? 0.5;
      if (cap === 'dead' || cap === 'necromancy') {
        if (pathOf(civ) === 'deathly' || permits(civ)) continue;
        if (rel >= 20) add('religious', rel + b.c / 4, `Stamp out the raising of the dead in ${o.short}`, `${capitalize(b.why)} (${confidenceText(b.c)}); our faith abhors it`, { civ: o.id, cap });
      }
      if (cap === 'veil') { add('existential', 25 + b.c / 2, `Keep ${o.short} from opening the Veil`, `${capitalize(b.why)} (${confidenceText(b.c)})`, { civ: o.id, cap }); continue; }
      const near = bordering(state, civ.id, o.id) ? 1 : 0.6;
      if (d > 0) add('security', b.c * 0.6 * d * near, `Guard against ${o.short}'s ${CAPS[cap].noun}`, `${capitalize(b.why)} (${confidenceText(b.c)})`, { civ: o.id, cap });
    }
    // environmental: a blight creeping toward us from their land
    for (const kind of OPPOSED_ENV[pathOf(civ)] || []) {
      let worst = null;
      for (const p of state.provinces) {
        if (p.owner !== o.id || !p.neighbors.some(n => state.provinces[n].owner === civ.id)) continue;
        const st = stageOf(p, kind);
        if (st >= 2 && (!worst || st > worst.st)) worst = { p, st };
      }
      if (worst) add('environmental', 15 + 12 * worst.st, `Stop the ${ENV_WORD[kind]} spreading from ${worst.p.name}`, `${o.short}'s land at ${worst.p.name} is ${kind} (stage ${worst.st}) on our border`, { civ: o.id, prov: worst.p.id, env: kind });
    }
    // ideological: kindred rule abroad
    if (kindred(civ.authorityType || 'hereditary_monarchy', o.authorityType || 'hereditary_monarchy') && (bordering(state, civ.id, o.id) || hasTreaty(state, 'trade', civ.id, o.id) || hasTreaty(state, 'alliance', civ.id, o.id)))
      add('ideological', 12, `Stand with kindred rule in ${o.short}`, `${o.short} is governed as we are`, { civ: o.id, support: true });
    // scientific: knowledge we can see abroad and could take up
    const rep = civ.intel?.[o.id];
    const seen = new Set([...(rep && state.day - rep.day <= ORDER.reportFresh ? rep.techs || [] : []), ...(hasTreaty(state, 'alliance', civ.id, o.id) ? Object.keys(o.known) : [])]);
    const shunned = (t) => ['deathly', 'verdant'].includes(TECHS[t].branch) && TECHS[t].branch !== pathOf(civ);
    const want = [...seen].filter(t => TECHS[t] && !civ.known[t] && !shunned(t) && (TECHS[t].req || []).every(r => civ.known[r]) && (!TECHS[t].branch || civ.magic?.[TECHS[t].branch]));
    if (want.length) add('scientific', 10 + 5 * Math.min(4, want.length) + (civ.institutions?.mage_academy ? 10 : 0), `Learn ${TECHS[want[0]].label} from ${o.short}`, `${o.short} knows ${want.length} technique${want.length > 1 ? 's' : ''} we could take up`, { civ: o.id, tech: want[0] });
  }
  // commercial: seas our ports share with others
  const seas = new Map();
  for (const p of mine) if (p.settlement && p.occupier == null) for (const s of p.seas || []) seas.set(s, (seas.get(s) || 0) + 1);
  let best = null;
  for (const [sid, n] of seas) {
    const rivals = others.filter(o => portsOn(state, o, sid).length).map(o => o.id);
    if (n >= 2 && rivals.length && (!best || n > best.n)) best = { sid, n, rivals };
  }
  if (best) add('commercial', 10 + 6 * best.n, `Keep ${state.seas[best.sid]?.name || 'our sea'} open to our ships`, `${best.n} of our ports trade on it, as do ${best.rivals.length} other court${best.rivals.length > 1 ? 's' : ''}`, { sea: best.sid, rivals: best.rivals });
  // existential: a rival remaking the world
  for (const a of knownAmbitions(state, civ)) {
    const o = state.civs[a.civ];
    add('existential', 40 + 50 * threatOf(a), `Stop ${o.short}'s ${a.kind === 'empire' ? 'Eternal Empire' : a.kind === 'mortality' ? 'End of Mortality' : 'Great Restoration'}`,
      `its works are ${Math.round(threatOf(a) * 100)}% of the way`, { civ: o.id, ambition: a.kind || 'restoration' });
  }
  // one interest per (kind, court) pair, strongest first
  const seenKey = new Set();
  return out.sort((a, b) => b.w - a.w || a.kind.localeCompare(b.kind) || (a.civ ?? -1) - (b.civ ?? -1))
    .filter(i => { const k = `${i.kind}:${i.civ ?? i.sea}`; if (seenKey.has(k)) return false; seenKey.add(k); return true; })
    .slice(0, ORDER.keep);
}
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const interestKey = (i) => `${i.kind}:${i.civ ?? i.sea ?? ''}:${i.cap || i.good || i.prov || ''}`;
export const interestsOf = (civ) => civ.interests || [];
// does a court hold an interest against (or for) a given court
export function concernsAbout(civ, otherId, kinds = ['security', 'religious', 'existential', 'environmental']) {
  return interestsOf(civ).filter(i => i.civ === otherId && kinds.includes(i.kind) && !i.support);
}

// ------------------------------------------------------------------ what the player may see
// Our own interests, fully. Another court's: all of them with a fresh report on it or an alliance
// (our envoys hear its council); only the strongest with contact; nothing otherwise.
export function interestView(state, viewer, sub) {
  if (viewer === sub) return { level: 'own', list: interestsOf(sub) };
  const rep = viewer.intel?.[sub.id];
  if ((rep && state.day - rep.day <= ORDER.reportFresh) || hasTreaty(state, 'alliance', viewer.id, sub.id)) return { level: 'full', list: interestsOf(sub) };
  const contact = viewer.knowledge[sub.capital] > 0 || bordering(state, viewer.id, sub.id) || state.treaties.some(t => (t.a === viewer.id && t.b === sub.id) || (t.b === viewer.id && t.a === sub.id));
  if (contact) return { level: 'envoys', list: interestsOf(sub).slice(0, 1) };
  return { level: 'none', list: [] };
}
// what another court believes about us, if our spies or envoys can tell
export function beliefsAboutView(state, viewer, sub) {
  const rep = viewer.intel?.[sub.id];
  if (!((rep && state.day - rep.day <= ORDER.reportFresh) || hasTreaty(state, 'alliance', viewer.id, sub.id))) return null;
  return Object.entries(sub.beliefs?.[viewer.id] || {}).map(([cap, b]) => ({ cap, ...b, true: truth(state, viewer, cap) }));
}

// ------------------------------------------------------------------ monthly
const monthIndex = (state) => { const d = dateOf(state.day); return d.year * 12 + d.month; };
export function monthlyOrder(state) {
  const m = monthIndex(state);
  for (const civ of alive(state)) {
    if ((m + civ.id) % ORDER.every === 0) renewBeliefs(state, civ);
    if ((m + civ.id) % 12 === 0 || !civ.interests) civ.interests = computeInterests(state, civ);
  }
}

// ------------------------------------------------------------------ AI reactions
// Techniques a court studies against what it fears: offered first and pursued deliberately.
export function concernTechs(state, civ) {
  const out = [];
  for (const i of interestsOf(civ)) {
    if (!i.cap || i.w < ORDER.react) continue;
    for (const t of CAPS[i.cap].counter) if (!civ.known[t] && !out.includes(t)) out.push(t);
  }
  return out;
}
// whom a court would rather investigate first
export function investigateFirst(state, civ) {
  for (const i of interestsOf(civ)) {
    if (i.civ == null || !i.cap || i.w < ORDER.react) continue;
    const b = beliefOf(civ, i.civ, i.cap);
    const rep = civ.intel?.[i.civ];
    if (b && b.c < ORDER.sure && !(rep && state.day - rep.day < 365)) return i.civ;
  }
  return null;
}
// a third court that shares a concern about the same rival (for alliances, and their acceptance)
export function sharedConcern(state, a, b) {
  let best = null;
  for (const i of interestsOf(a)) {
    if (i.civ == null || i.civ === b.id || i.support || !['security', 'religious', 'existential', 'environmental', 'historical'].includes(i.kind)) continue;
    const j = interestsOf(b).find(x => x.civ === i.civ && !x.support && ['security', 'religious', 'existential', 'environmental', 'historical'].includes(x.kind));
    if (j && (!best || i.w + j.w > best.w)) best = { rival: i.civ, w: i.w + j.w, mine: i, theirs: j };
  }
  return best;
}

const MERCHANT_FORMS = ['merchant_republic', 'cartel'];
export function aiOrder(state, civ, act) {
  if ((monthIndex(state) + civ.id) % 12 !== 1) return; // once a year, the month after interests are renewed
  const log = (civ.orderLog ||= []);
  const note = (i, text) => { log.push({ day: state.day, kind: i.kind, interest: i.text, why: i.why, text }); if (log.length > 24) log.shift(); };
  const room = () => diploUsed(state, civ) < diploCapacity(state, civ);
  for (const i of interestsOf(civ)) {
    if (i.w < ORDER.react) continue;
    const o = i.civ != null ? state.civs[i.civ] : null;
    if (o && (o.fallen || atWar(state, civ.id, o.id))) continue;
    // 1. study what answers it
    if (i.cap) {
      const t = CAPS[i.cap].counter.find(x => !civ.known[x] && TECHS[x] && !shunned(civ, x)); // only an answer the realm would study
      if (t) {
        (civ.counterTechs ||= {})[t] = state.day;
        if (!log.some(e => e.text.includes(TECHS[t].label) && state.day - e.day < 3 * 365)) note(i, `The scholars are told to study ${TECHS[t].label}.`);
      }
      // 2. make sure of it before acting on a suspicion
      const find = `Find out what ${o.short} truly does: send our agents.`;
      if (investigateFirst(state, civ) === o.id && !log.some(e => e.text === find && state.day - e.day < 365)) note(i, find);
    }
    if (!o) continue;
    // 3. seek allies who share the concern, or protection when weak
    if (['security', 'religious', 'existential', 'historical'].includes(i.kind) && !i.support && room()) {
      const weak = realmPower(state, civ) < 0.6 * realmPower(state, o);
      const allied = state.treaties.some(t => t.kind === 'alliance' && (t.a === civ.id || t.b === civ.id));
      if (!allied) {
        const cand = alive(state).filter(y => y !== civ && y !== o && !atWar(state, civ.id, y.id) && !hasTreaty(state, 'alliance', civ.id, y.id))
          .map(y => ({ y, s: (sharedConcern(state, civ, y)?.rival === o.id ? sharedConcern(state, civ, y).w : 0) + (weak ? realmPower(state, y) / Math.max(1, realmPower(state, civ)) * 10 : 0) }))
          .filter(x => x.s >= 30).sort((a, b) => b.s - a.s || a.y.id - b.y.id);
        for (const { y } of cand.slice(0, 2)) {
          const r = act(state, civ, { type: 'treaty', to: y.id, kind: 'alliance' }, `Ally with ${y.short}: ${i.text.toLowerCase()} (${i.why}).`);
          if (r?.ok ?? r) { note(i, `Proposed an alliance to ${y.short}${weak ? ', seeking protection' : ''}.`); break; }
        }
      }
      if (weak && i.kind === 'security' && !hasTreaty(state, 'nap', civ.id, o.id) && room() && bordering(state, civ.id, o.id)) {
        const r = act(state, civ, { type: 'treaty', to: o.id, kind: 'nap' }, `Seek a pact with ${o.short}: we cannot stand against them alone.`);
        if (r?.ok ?? r) note(i, `Sought a non-aggression pact with ${o.short}: too strong to defy.`);
      }
    }
    // 4. an economic dependency: keep the supplier sweet
    if (i.kind === 'economic' && !hasTreaty(state, 'nap', civ.id, o.id) && room() && bordering(state, civ.id, o.id)) {
      const r = act(state, civ, { type: 'treaty', to: o.id, kind: 'nap' }, `A pact with ${o.short}: our ${i.good} depends on them.`);
      if (r?.ok ?? r) note(i, `Sought a pact with ${o.short} to keep the ${i.good} coming.`);
    }
    // 5. kindred rule: friendly ties
    if (i.kind === 'ideological' && room() && !hasTreaty(state, 'nap', civ.id, o.id) && bordering(state, civ.id, o.id)) {
      const r = act(state, civ, { type: 'treaty', to: o.id, kind: 'nap' }, `Friendship with kindred ${o.short}.`);
      if (r?.ok ?? r) note(i, `Offered ${o.short} a pact of friendship.`);
    }
  }
  // 7. knowledge abroad: a shared research programme with a court we stand well with (ORD-01 accords)
  const sci = interestsOf(civ).find(i => i.kind === 'scientific' && i.w >= ORDER.react && i.civ != null);
  if (sci && room()) {
    const o = state.civs[sci.civ];
    if (!o.fallen && !atWar(state, civ.id, o.id) && !accordHas(state, 'research', civ.id, o.id) && opinionOf(state, civ, o) >= 10
      && !log.some(e => e.kind === 'scientific' && e.text.startsWith('Proposed a shared research') && state.day - e.day < 3 * 365)) {
      const r = act(state, civ, { type: 'accord', with: [o.id], clauses: [{ type: 'research' }] }, `A shared research programme with ${o.short}: ${sci.why}.`);
      if (r?.ok ?? r) note(sci, `Proposed a shared research programme to ${o.short}.`);
    }
  }
  // 6. merchants profit from what others' new arts need
  if (MERCHANT_FORMS.includes(civ.authorityType)) {
    for (const o of alive(state)) {
      if (o === civ || atWar(state, civ.id, o.id)) continue;
      const b = civ.beliefs?.[o.id] || {};
      const good = (b.dead?.c >= ORDER.suspect || b.necromancy?.c >= ORDER.suspect) ? 'civgoods' : b.industry?.c >= ORDER.suspect ? 'coal' : b.arcane?.c >= ORDER.believe ? 'mana' : null;
      if (!good || (civ.stock[good] || 0) < 200) continue;
      if (state.treaties.some(t => t.kind === 'trade' && t.a === civ.id && t.b === o.id && t.good === good)) continue;
      const r = act(state, civ, { type: 'treaty', to: o.id, kind: 'trade', good, qty: 20, sell: true }, `Sell ${good} to ${o.short}: their new works need it, and it pays.`);
      if (r?.ok ?? r) note({ kind: 'commercial', text: `Profit from ${o.short}'s ${good === 'civgoods' ? 'institutions' : 'works'}`, why: `${o.short} ${CAPS[b.dead ? 'dead' : good === 'coal' ? 'industry' : 'arcane'].label}` }, `Contracted to sell ${good} to ${o.short}.`);
    }
  }
}
// techniques a court has been told to study (fades after five years)
const shunned = (civ, t) => (BRANCH_AVOID[civ.path || 'conventional'] || []).includes(TECHS[t]?.branch);
export function counterPriority(state, civ) {
  return Object.entries(civ.counterTechs || {}).filter(([t, d]) => state.day - d < 5 * 365 && !civ.known[t] && !shunned(civ, t)).map(([t]) => t);
}
void has;
