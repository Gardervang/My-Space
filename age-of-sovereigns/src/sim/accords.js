// ORD-01: accords. A treaty is a bundle of clauses, and every clause runs on a system the game
// already has, so its effects reach the ledgers, the roads and the rivers:
//
//   nap, protect, access    → the war rules (no declaration, allies called, armies may pass)
//   guarantee               → the guarantor joins a war declared on the guaranteed court
//   goods                   → a monthly delivery through the ledger (paid at a set price, or given)
//   payment                 → gold each month (or once) from one treasury to another
//   research                → a diffusion channel both ways (15 points a year, as an alliance)
//   teach                   → specialists sent: 40 points a year toward one technique
//   water_share             → upstream fields and workshops leave 30% of their draw in the river
//                             while the basin is in drought (read by water.js)
//   forbid                  → no raising of the dead, or no study of a branch; checked monthly
//   inspections             → each inspector receives an exact report on the inspected every year
//   cede                    → a province changes hands when the accord is signed
//
// A broken clause is a breach seen by every court: the accord ends, the other parties lose
// trust in the breaker, and the breaker's word counts for less everywhere.
import { DIPLO, MARKET, GOODS, TECHS, BRANCHES, WAR } from './data.js';
import { log, post, settledProvinces } from './sim.js';
import { permits } from './paths.js';
import { atWar, transferProvince, realmPower, bordering } from './war.js';
import { unionClauseUtility, unionForbidsTreaty } from './unions.js';

export const ACCORD = {
  years: 10,
  research: 15,      // diffusion points a year each way
  teach: 40,         // points a year toward the taught technique
  waterShare: 0.3,   // share of the upstream draw left in the river during a drought
  missed: 3,         // months of short deliveries before it is a breach
  breachTrust: -30,
  maxClauses: 8,
};

export const CLAUSES = {
  nap:         { label: 'Non-aggression', mutual: true, desc: 'Neither may declare war on the other.' },
  protect:     { label: 'Mutual protection', mutual: true, desc: 'If either is attacked, the other joins the war.' },
  guarantee:   { label: 'Guarantee of sovereignty', desc: 'The guarantor joins any war declared on the guaranteed court.' },
  access:      { label: 'Military passage', mutual: true, desc: 'Armies of both may march through each other\'s land.' },
  goods:       { label: 'Deliveries', desc: 'A quantity of a good each month, paid at the stated price (0 = given as part of the bargain).' },
  payment:     { label: 'Annual contribution', desc: 'Gold each year, paid monthly (or once, at signing).' },
  research:    { label: 'Shared research programme', mutual: true, desc: `Scholars exchanged: ${ACCORD.research} diffusion points a year toward what the other knows, both ways.` },
  teach:       { label: 'Specialists sent', desc: `Masters of one technique teach at the other court: ${ACCORD.teach} points a year toward it.` },
  water_share: { label: 'Shared water management', desc: `In a drought, the upstream court's fields and workshops leave ${ACCORD.waterShare * 100}% of their draw in the river for the court below.` },
  forbid:      { label: 'Restriction', desc: 'A court binds itself not to raise the dead, or not to study a forbidden branch.' },
  inspections: { label: 'International inspections', desc: 'Inspectors receive an exact report on the inspected court every year.' },
  cede:        { label: 'Transfer of territory', desc: 'A province changes hands when the accord is signed.' },
  // ASP-7: clauses that only unions carry (unions.js)
  fealty:      { label: 'Fealty', union: true, desc: 'The vassal pays a levy on its taxes, marches in its overlord\'s wars and makes no treaties of its own.' },
  ward:        { label: 'Under protection', union: true, desc: 'The ward makes no war without its protector\'s leave.' },
  crown:       { label: 'One crown', union: true, desc: 'The junior realm shares its monarch with the head of the union.' },
  imperial:    { label: 'Imperial authority', union: true, desc: 'The member acknowledges the emperor.' },
  trade_pref:  { label: 'Preferential trade', mutual: true, union: true, desc: 'Members\' merchants trade on better terms (+3% taxes for each other member, at most +12%).' },
  communion:   { label: 'Shared faith', mutual: true, union: true, desc: 'The courts worship together: +3 happiness, +5 legitimacy.' },
  concord:     { label: 'Arcane concord', mutual: true, union: true, desc: 'Spells cost a fifth less mana; scholars of the arts are shared.' },
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const r2 = (x) => Math.round(x * 100) / 100;
const toList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
export const accordsOf = (state, id) => (state.accords || []).filter(a => a.parties.includes(id));
export const accordBetween = (state, a, b) => (state.accords || []).filter(x => x.parties.includes(a) && x.parties.includes(b));
// does a clause bind these two courts to each other
export function accordHas(state, type, a, b) {
  for (const x of state.accords || []) {
    if (!x.parties.includes(a) || !x.parties.includes(b)) continue;
    for (const c of x.clauses) {
      if (c.type !== type) continue;
      if (CLAUSES[type].mutual) return true;
      if ((c.by === a && toList(c.to).includes(b)) || (c.by === b && toList(c.to).includes(a))) return true;
    }
  }
  return false;
}
// guarantors and protectors of a court that is attacked by `attacker`
export function accordDefenders(state, targetId, attackerId) {
  const out = [];
  for (const x of state.accords || []) {
    if (!x.parties.includes(targetId)) continue;
    for (const c of x.clauses) {
      if (c.type === 'protect') for (const p of x.parties) if (p !== targetId && p !== attackerId) out.push(p);
      if (c.type === 'guarantee' && toList(c.to).includes(targetId) && c.by !== attackerId) out.push(c.by);
      if (c.type === 'fealty' && c.to === targetId && c.by !== attackerId) out.push(c.by); // ASP-7: vassals defend their overlord
    }
  }
  return [...new Set(out)];
}

export function clauseText(state, c, parties) {
  const n = (id) => state.civs[id]?.short || '?';
  const T = CLAUSES[c.type];
  if (T.mutual) return T.label;
  switch (c.type) {
    case 'guarantee': return `${n(c.by)} guarantees ${toList(c.to).map(n).join(', ')}`;
    case 'goods': return `${n(c.by)} sends ${c.qty.toLocaleString('en')} ${c.good} a month to ${n(c.to)}${c.price ? ` at ${c.price} gold each` : ', given'}`;
    case 'payment': return `${n(c.by)} pays ${n(c.to)} ${c.gold} gold${c.once ? ' once' : ' a year'}${c.tribute ? ' in tribute' : ''}`;
    case 'fealty': return `${n(c.by)} owes fealty to ${n(c.to)}`;
    case 'ward': return `${n(c.by)} makes no war without ${n(c.to)}'s leave`;
    case 'imperial': return `${n(c.by)} acknowledges ${n(c.to)} as emperor`;
    case 'crown': return `${n(c.by)} shares its monarch with ${n(c.to)}`;
    case 'teach': return `${n(c.by)} sends masters of ${TECHS[c.tech]?.label || c.tech} to ${n(c.to)}`;
    case 'water_share': return `${n(c.by)} leaves water in the river for ${n(c.to)} in drought`;
    case 'forbid': return `${n(c.by)} ${c.what === 'dead' ? 'raises no dead' : `studies no ${BRANCHES[c.what]?.label || c.what}`}`;
    case 'inspections': return `${n(c.by)} admits inspectors from ${toList(c.to).map(n).join(', ')}`;
    case 'cede': return `${n(c.by)} cedes ${state.provinces[c.prov]?.name || '?'} to ${n(c.to)}`;
  }
  return T.label;
}
export const accordName = (state, x) => x.name || `Accord of ${x.parties.map(id => state.civs[id].short).join(' and ')}`;

// ------------------------------------------------------------------ validity
export function whyNotClause(state, parties, c) {
  const T = CLAUSES[c.type];
  if (!T) return 'Unknown clause';
  if (!T.mutual) {
    if (!parties.includes(c.by)) return 'The giver must be a party';
    if (toList(c.to).some(t => !parties.includes(t) || t === c.by)) return 'The receiver must be another party';
  }
  const by = state.civs[c.by];
  switch (c.type) {
    case 'goods':
      if (!GOODS.includes(c.good)) return 'Choose a good';
      if (!(c.qty >= 1) || c.qty > DIPLO.tradeMaxQty[c.good]) return `Between 1 and ${DIPLO.tradeMaxQty[c.good].toLocaleString('en')} ${c.good} a month`;
      if (!(c.price >= 0)) return 'Choose a price';
      break;
    case 'payment':
      if (!(c.gold >= 1)) return 'Choose an amount';
      if (c.once && by.stock.gold < c.gold) return `${by.short} holds only ${Math.floor(by.stock.gold)} gold`;
      break;
    case 'teach':
      if (!TECHS[c.tech] || !by.known[c.tech]) return `${by.short} does not know it`;
      if (state.civs[c.to].known[c.tech]) return 'They know it already';
      break;
    case 'forbid':
      if (c.what !== 'dead' && !BRANCHES[c.what]) return 'Choose what is forbidden';
      break;
    case 'cede': {
      const p = state.provinces[c.prov];
      if (!p || p.owner !== c.by) return 'The province must be the giver\'s';
      if (p.id === by.capital) return 'A capital cannot be ceded';
      if (p.occupier != null && p.occupier !== c.to) return 'Occupied by another court';
      break;
    }
    case 'water_share':
      break;
  }
  return null;
}
export function whyNotAccord(state, civ, o) {
  const parties = [civ.id, ...toList(o.with)];
  if (parties.length < 2 || parties.some(id => !state.civs[id] || state.civs[id].fallen)) return 'Choose a court';
  if (new Set(parties).size !== parties.length) return 'A court cannot sign with itself';
  if (parties.some((a, i) => parties.some((b, j) => j > i && atWar(state, a, b)) )) return 'You are at war';
  if (!o.clauses?.length) return 'Add at least one clause';
  if (o.clauses.some(c => CLAUSES[c.type]?.union)) return 'Found a union for that (Diplomacy: unions)';
  for (const id of parties) { const w = unionForbidsTreaty(state, id, parties.filter(p => p !== id)); if (w) return w; }
  if (o.clauses.length > ACCORD.maxClauses) return `At most ${ACCORD.maxClauses} clauses`;
  for (const c of o.clauses) { const w = whyNotClause(state, parties, c); if (w) return `${CLAUSES[c.type]?.label || c.type}: ${w}`; }
  const seen = new Set();
  for (const c of o.clauses) { const k = JSON.stringify({ ...c, qty: 0, price: 0, gold: 0 }); if (seen.has(k)) return `${CLAUSES[c.type]?.label || c.type} appears twice`; seen.add(k); }
  return null;
}

// ------------------------------------------------------------------ signing
export function makeAccord(state, parties, clauses, extra = {}) {
  const x = { id: state.nextId++, parties: [...parties], clauses: clauses.map(c => ({ ...c, ...(c.type === 'goods' ? { missed: 0 } : {}) })), start: state.day, end: state.day + (extra.years || ACCORD.years) * 365, ...extra };
  delete x.years;
  (state.accords ||= []).push(x);
  for (const c of x.clauses) {
    if (c.type === 'payment' && c.once) { pay(state, c.by, c.to, c.gold); c.done = true; }
    if (c.type === 'cede') transferProvince(state, state.provinces[c.prov], c.to);
    if (c.type === 'forbid' && c.what !== 'dead') c.knownAt = Object.keys(state.civs[c.by].known).filter(t => TECHS[t]?.branch === c.what);
    if (c.type === 'forbid' && c.what === 'dead' && permits(state.civs[c.by])) {
      state.civs[c.by].laws = { ...(state.civs[c.by].laws || {}), reanimation: 'forbidden' };
      log(state, c.by, `${state.civs[c.by].short} forbids the raising of the dead, as the ${accordName(state, x)} binds it.`, true);
    }
    if (c.type === 'inspections') inspect(state, c);
  }
  for (const id of parties) {
    log(state, id, `${accordName(state, x)} signed: ${x.clauses.map(c => clauseText(state, c, parties)).join('; ')}.`, true);
    const c = state.civs[id]; c.stats ||= {}; c.stats.treaties = (c.stats.treaties || 0) + 1;
  }
  return x;
}
function pay(state, from, to, gold) {
  const a = state.civs[from], b = state.civs[to];
  const g = r2(Math.min(gold, Math.max(0, a.stock.gold)));
  if (g <= 0) return 0;
  post(a, 'gold', -g, 'accords'); post(b, 'gold', g, 'accords');
  return g;
}

// an exact report, as the inspectors write it (the same snapshot a spy would steal)
var snapshot; // var, no initializer: set by ops.js during a circular import, which may run before this module body
export function setSnapshot(fn) { snapshot = fn; }
function inspect(state, c) {
  const host = state.civs[c.by];
  if (!snapshot) return;
  for (const id of toList(c.to)) {
    const civ = state.civs[id];
    if (!civ || civ.fallen) continue;
    civ.intel[host.id] = { day: state.day, quality: 'exact', inspected: true, ...snapshot(state, host) };
  }
  c.last = state.day;
}

export function breachAccord(state, x, civId, what) {
  const civ = state.civs[civId];
  state.accords = state.accords.filter(a => a !== x);
  for (const id of x.parties) {
    if (id === civId) continue;
    const o = state.civs[id]; o.trust ||= {}; o.trust[civId] = clamp((o.trust[civId] || 0) + ACCORD.breachTrust, -100, 100);
  }
  civ.breaches = (civ.breaches || 0) + 1;
  (state.betrayals ||= []).push({ n: (state.betrayalSeq = (state.betrayalSeq || 0) + 1), by: civId, to: x.parties.filter(id => id !== civId), day: state.day, what }); // LIS-01
  if (state.betrayals.length > 60) state.betrayals.shift();
  civ.legitimacy = Math.max(0, civ.legitimacy + WAR.breachLegitimacy);
  for (const id of x.parties) log(state, id, `${civ.short} broke the ${accordName(state, x)}: ${what}.`, true);
  x.broken = { by: civId, day: state.day, what };
  (state.brokenAccords ||= []).push({ id: x.id, by: civId, day: state.day, situation: x.situation ?? null });
  if (state.brokenAccords.length > 40) state.brokenAccords.shift();
}
export function endAccord(state, civ, x) {
  // WAR-AIM: a peace imposed in war binds the loser; leaving it early is a breach every court sees
  if (x.imposed && x.clauses.some(c => c.by === civ.id)) { breachAccord(state, x, civ.id, 'left an accord imposed at the peace'); return; }
  state.accords = state.accords.filter(a => a !== x);
  for (const id of x.parties) {
    if (id === civ.id) continue;
    const o = state.civs[id]; o.trust ||= {}; o.trust[civ.id] = clamp((o.trust[civ.id] || 0) - 10, -100, 100);
    log(state, id, `${civ.short} withdrew from the ${accordName(state, x)}.`, true);
  }
  log(state, civ.id, `${civ.short} withdraws from the ${accordName(state, x)}.`, true);
}

// ------------------------------------------------------------------ monthly
export function monthlyAccords(state) {
  for (const x of [...(state.accords || [])]) {
    if (x.parties.some(id => state.civs[id].fallen)) { state.accords = state.accords.filter(a => a !== x); continue; }
    if (x.end <= state.day) {
      state.accords = state.accords.filter(a => a !== x);
      for (const id of x.parties) log(state, id, `The ${accordName(state, x)} has run its term.`);
      continue;
    }
    // kept agreements build trust slowly
    for (const a of x.parties) for (const b of x.parties) if (a !== b) { const c = state.civs[a]; c.trust ||= {}; c.trust[b] = clamp((c.trust[b] || 0) + 0.25, -100, 50); }
    let broke = null;
    for (const c of x.clauses) {
      const by = state.civs[c.by];
      if (c.type === 'goods') {
        const to = state.civs[c.to];
        if (atWar(state, c.by, c.to)) continue;
        let n = Math.min(c.qty, Math.floor(by.stock[c.good] || 0));
        if (c.price) n = Math.min(n, Math.floor(to.stock.gold / c.price));
        if (n > 0) {
          post(by, c.good, -n, 'accords'); post(to, c.good, n, 'accords');
          if (c.price) { const g = r2(n * c.price); post(to, 'gold', -g, 'accords'); post(by, 'gold', g, 'accords'); }
          c.delivered = (c.delivered || 0) + n;
        }
        const short = n < c.qty && (by.stock[c.good] || 0) < c.qty; // the giver's fault, not the buyer's purse
        c.missed = short ? (c.missed || 0) + 1 : 0;
        if (c.missed >= ACCORD.missed) broke = broke || [c.by, `${c.qty.toLocaleString('en')} ${c.good} a month went undelivered`];
      } else if (c.type === 'payment' && !c.once) {
        const due = r2(c.gold / 12);
        const paid = pay(state, c.by, c.to, due);
        c.missed = paid < due - 0.01 ? (c.missed || 0) + 1 : 0;
        if (c.missed >= ACCORD.missed) broke = broke || [c.by, `its contribution went unpaid`];
      } else if (c.type === 'forbid') {
        if (c.what === 'dead' && permits(by)) broke = broke || [c.by, 'it raised the dead again'];
        if (c.what !== 'dead' && Object.keys(by.known).some(t => TECHS[t]?.branch === c.what && !(c.knownAt || []).includes(t)))
          broke = broke || [c.by, `it studied ${BRANCHES[c.what]?.label || c.what}`];
      } else if (c.type === 'inspections') {
        if (!c.last || state.day - c.last >= 365) inspect(state, c);
      } else if (c.type === 'teach') {
        if (!state.civs[c.to].known[c.tech] && teachHook) teachHook(state, state.civs[c.to], c.tech, ACCORD.teach / 12, c.by);
      }
    }
    if (broke) breachAccord(state, x, broke[0], broke[1]);
  }
}
var teachHook; // var, no initializer: set by diffusion.js during a circular import, which may run before this module body
export function setTeachHook(fn) { teachHook = fn; }

// water.js: how much of a province's fields' and workshops' draw it must leave in the river
export function waterPledge(state, p, root) {
  for (const x of state.accords || []) for (const c of x.clauses) {
    if (c.type !== 'water_share' || c.by !== p.owner) continue;
    if (c.basin == null || c.basin === root) return ACCORD.waterShare;
  }
  return 0;
}
// diffusion.js: shared research programmes
export const researchPartners = (state, a, b) => accordHas(state, 'research', a, b);

// ------------------------------------------------------------------ what a court would think of it
// The court that decides (`other`) weighs each clause by what it gives and gets, and by its own
// interests; the sum must be 0 or more. Returns the same visible factors as treatyUtility.
export function accordUtility(state, civ, other, clauses, hooks = {}) {
  const f = [];
  const add = (label, v) => { v = Math.round(clamp(v, -30, 30)); if (v) f.push([label, v]); };
  const me = other.id, them = civ.id;
  const interests = other.interests || [];
  const concernAbout = (id) => interests.filter(i => i.civ === id && ['security', 'religious', 'existential', 'environmental'].includes(i.kind)).reduce((m, i) => Math.max(m, i.w), 0);
  const opin = hooks.opinion ? hooks.opinion(state, other, civ) : 0;
  const trust = (other.trust || {})[them] || 0;
  add('Opinion', opin / 6);
  add('Trust', trust / 5);
  if (hooks.dependence) add('Their influence over us', hooks.dependence(state, civ, other) / 6); // ORD-01
  for (const c of clauses) {
    const T = CLAUSES[c.type];
    const gives = !T.mutual && c.by === me, gets = !T.mutual && toList(c.to).includes(me);
    switch (c.type) {
      case 'nap': case 'protect': case 'access': {
        // the same weighing as the treaty of that name (diplo.js treatyUtility), less opinion and trust, counted once above
        const kind = c.type === 'protect' ? 'alliance' : c.type;
        if (hooks.treaty) for (const [l, v] of hooks.treaty(state, civ, other, { to: other.id, kind }).factors) if (!['Opinion', 'Trust', 'No envoys to spare', 'Their influence over us'].includes(l)) add(`${T.label}: ${l.toLowerCase()}`, v);
        break;
      }
      case 'guarantee':
        if (gets) add('Guarantee of our sovereignty', 6 + (hooks.fear ? Math.max(...state.civs.filter(x => x !== other && x !== civ && !x.fallen).map(x => hooks.fear(state, other, x)), 0) / 5 : 0));
        if (gives) add('A guarantee to honour', -10 - 6 * state.wars.filter(w => w.ended == null && w.def.includes(c.to)).length);
        break;
      case 'goods': {
        const v = c.qty * (MARKET.ref[c.good] || 1);           // reference value a month
        const board = hooks.board ? hooks.board(state, other) : { wants: [], low: [], surplus: [] };
        if (gets) {
          const need = board.wants.includes(c.good) ? 1.5 : board.low.includes(c.good) ? 1.2 : board.surplus.includes(c.good) ? 0.2 : 0.8;
          add(`${c.good} delivered`, (v * need - c.qty * (c.price || 0)) / 3 + (c.price && c.price <= MARKET.ref[c.good] ? 3 : 0));
          if (c.price && other.stock.gold < c.qty * c.price * 6) add('Cannot pay for it long', -15);
        }
        if (gives) {
          const spare = board.surplus.includes(c.good) ? 0.25 : board.wants.includes(c.good) ? 2 : 0.8;
          add(`${c.good} sent away`, -(v * spare - c.qty * (c.price || 0) * 0.9) / 3);
          if ((other.stock[c.good] || 0) < c.qty * 3) add('Hardly any to spare', -15);
        }
        break;
      }
      case 'payment': {
        const v = c.once ? c.gold / 8 : c.gold / 6;
        if (gets) add('Gold received', v);
        if (gives) { add('Gold paid', -v); if (!c.once && other.stock.gold < c.gold) add('A burden on the treasury', -10); }
        break;
      }
      case 'research': {
        const lag = (a, b) => Object.keys(b.known).filter(t => TECHS[t] && !a.known[t]).length;
        add('Shared research: we learn', Math.min(15, lag(other, civ) * 2));
        add('Shared research: they learn', -Math.min(15, lag(civ, other) * 2));
        break;
      }
      case 'teach':
        if (gets) add(`Masters of ${TECHS[c.tech]?.label}`, 10 + (interests.some(i => i.kind === 'scientific' && i.civ === them) ? 5 : 0));
        if (gives) add(`Our masters of ${TECHS[c.tech]?.label} abroad`, -6);
        break;
      case 'water_share':
        if (gets) add('Water in drought', 12);
        if (gives) add('Our fields leave water in the river', -12);
        break;
      case 'forbid':
        if (gives) {
          if (c.what === 'dead') add('Forbid our raised dead', permits(other) ? ((other.path || '') === 'deathly' ? -45 : -18) : -3);
          else add(`Forbid ${BRANCHES[c.what]?.label || c.what}`, Object.keys(other.known).some(t => TECHS[t]?.branch === c.what) ? -15 : -2);
        } else add('Their arts restrained', concernAbout(c.by) / 3);
        break;
      case 'inspections':
        if (gives) add('Inspectors in our realm', hooks.hiding && hooks.hiding(state, other) ? -20 : -6);
        else add('We may inspect them', concernAbout(c.by) / 3 + 2);
        break;
      case 'fealty': case 'ward': case 'imperial': case 'crown': case 'trade_pref': case 'communion': case 'concord':
        unionClauseUtility(state, civ, other, c, add, hooks);
        break;
      case 'cede': {
        const p = state.provinces[c.prov];
        const value = (p.settlement ? 10 * p.settlement.tier + p.pop.civilians / 1000 : 4);
        if (gives) add(`Cede ${p.name}`, -value * 1.5 - 5);
        if (gets) add(`Gain ${p.name}`, value + ((other.lost || []).includes(p.id) ? 15 : 0));
        break;
      }
    }
  }
  const u = f.reduce((s, [, v]) => s + v, 0);
  return { u, accept: u >= 0, factors: f };
}

void settledProvinces; void bordering;
