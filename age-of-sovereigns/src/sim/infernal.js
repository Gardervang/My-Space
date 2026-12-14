// Demonology: pacts with the demon lords beyond the Veil.
//
// A realm that knows Rift lore may swear a pact with one of three demon lords (data.js PATRONS). The
// patron grants a lasting gift, and opens brimfire: spells that cost no crystals at all. Each casting
// (and every Possessed soldier, every month) deepens the realm's debt instead. The patron collects:
//   from 30 debt, each month a chance (debt / 250) that soldiers vanish from an army, a town is
//   possessed (stability falls), or the land around a town turns ashen; each collection eases the debt
//   at 100 debt the Veil tears: a demon rift opens in one of the realm's towns. It raids and spreads
//   like any lair (threats.js), and the land around it burns.
// The debt can be paid down in soul essence or gold, and the pact can be renounced (if the debt is
// high, the patron takes its due in a rift). Ashen land (p.taint, 0–100) grows where brimfire falls
// and around a rift, spreads to its neighbours once deep, and slowly heals; its farms fail and its
// people are miserable (as province modifiers on the owner's ledger, refreshed monthly). Exorcism
// cleanses it. Every other court thinks less of a realm that consorts with demons.
// State: civ.pact {patron, debt, since, collected}, civ.pactBanned (day), p.taint.

import { PATRONS, THREATS } from './data.js';
import { log, post, settledProvinces } from './sim.js';
import { killFrom } from './war.js';
import { rand } from './rng.js';

export const INFERNAL = {
  collectAt: 30, collectPer: 250, tearAt: 100, afterTear: 35,
  possessedDebt: 1 / 400,          // debt per Possessed soldier each month
  vanish: 0.06, possess: 20, ashen: 25, ease: 12,
  essencePerDebt: 2, goldPerDebt: 12,
  rift: 450, riftPerDebt: 3, riftTaint: 6,
  renounceFree: 20, renounceLegit: 10, banDays: 3650,
  spreadAt: 40, spread: 2, heal: 1, healExorcism: 3,
  farm: 0.6, happy: 0.1, minTaint: 10,
  opinion: 15, opinionPious: 30,
};

const R = (state, civ) => rand(state, 'infernal:' + civ.id);
export const hasPact = (civ) => !!(civ && civ.pact);
export const taintOf = (p) => (p && p.taint) || 0;
export function addTaint(state, pid, n) {
  const p = state.provinces[pid]; if (!p) return;
  p.taint = Math.max(0, Math.min(100, Math.round(((p.taint || 0) + n) * 10) / 10));
  if (!p.taint) delete p.taint;
}

// ------------------------------------------------------------------ the pact
export function whyNotPact(state, civ, patron) {
  if (!civ.known.rift_lore) return 'Your realm does not know Rift lore';
  if (!PATRONS[patron]) return 'No such demon lord';
  if (civ.pact) return `Your realm is already sworn to ${PATRONS[civ.pact.patron].label}`;
  if (civ.pactBanned && civ.pactBanned > state.day) return `No demon lord will answer a realm that broke its pact (another ${Math.ceil((civ.pactBanned - state.day) / 365)} years)`;
  return null;
}
export function swearPact(state, civ, patron) {
  const why = whyNotPact(state, civ, patron); if (why) return why;
  civ.pact = { patron, debt: 0, since: state.day, collected: 0 };
  log(state, civ.id, `${civ.short} swears a pact with ${PATRONS[patron].label}. The gift: ${PATRONS[patron].gift}. The price will come later.`, true);
  for (const o of state.civs) if (o.id !== civ.id && !o.fallen) log(state, o.id, `Rumours from ${civ.short}: its court has made a pact with ${PATRONS[patron].label}.`);
  return null;
}
export function addDebt(state, civ, n) { if (civ.pact) civ.pact.debt = Math.round((civ.pact.debt + n) * 10) / 10; }

export function whyNotFeed(state, civ, what, amount) {
  if (!civ.pact) return 'Your realm has no pact';
  if (!(amount > 0)) return 'Choose how much to give';
  if (civ.pact.debt <= 0) return 'The patron is owed nothing';
  if (what === 'essence' && (civ.stock.essence || 0) < amount) return `Needs ${amount} soul essence`;
  if (what === 'gold' && civ.stock.gold < amount) return `Needs ${amount} gold`;
  if (what !== 'essence' && what !== 'gold') return 'The patron takes soul essence or gold';
  return null;
}
// Feed the patron: soul essence (2 for each point of debt) or gold (12 for each)
export function feedPatron(state, civ, what, amount) {
  const why = whyNotFeed(state, civ, what, amount); if (why) return why;
  const rate = what === 'essence' ? INFERNAL.essencePerDebt : INFERNAL.goldPerDebt;
  const pay = Math.min(amount, Math.ceil(civ.pact.debt * rate));
  post(civ, what, -pay, 'the pact');
  civ.pact.debt = Math.max(0, Math.round((civ.pact.debt - pay / rate) * 10) / 10);
  log(state, civ.id, `${PATRONS[civ.pact.patron].label} is fed ${pay} ${what === 'essence' ? 'soul essence' : 'gold'}. The debt stands at ${Math.round(civ.pact.debt)}.`);
  return null;
}

export function renounce(state, civ) {
  if (!civ.pact) return 'Your realm has no pact';
  const P = PATRONS[civ.pact.patron], debt = civ.pact.debt;
  civ.legitimacy = Math.max(0, (civ.legitimacy ?? 50) - INFERNAL.renounceLegit);
  civ.pact = null; civ.pactBanned = state.day + INFERNAL.banDays;
  if (debt > INFERNAL.renounceFree) {
    const p = tearVeil(state, civ, debt, `${P.label} takes what is owed`);
    log(state, civ.id, `${civ.short} renounces its pact. ${P.label} is owed ${Math.round(debt)}, and takes it${p ? `: a rift opens at ${p.name}` : ''}.`, true);
  } else log(state, civ.id, `${civ.short} renounces its pact with ${P.label}, owing little. The gift is gone.`, true);
  return null;
}

// A rift opens in one of the realm's towns (the most tainted, else a random one).
export function tearVeil(state, civ, debt, why) {
  const towns = settledProvinces(state, civ).filter(p => !p.threat);
  if (!towns.length) return null;
  const top = [...towns].sort((a, b) => taintOf(b) - taintOf(a) || a.id - b.id)[0];
  const p = taintOf(top) > 0 ? top : towns[Math.floor(R(state, civ) * towns.length)];
  p.threat = { kind: 'demons', strength: Math.round(INFERNAL.rift + debt * INFERNAL.riftPerDebt), since: state.day, by: civ.id };
  addTaint(state, p.id, 30);
  p.stability = Math.max(0, (p.stability ?? 50) - 25);
  civ.stats ||= {}; civ.stats.rifts = (civ.stats.rifts || 0) + 1;
  log(state, civ.id, `${why}: the Veil tears at ${p.name} and demons pour out (${THREATS.demons.label}, ${p.threat.strength} strong). Clear it with an army.`, true);
  for (const o of state.civs) if (o.id !== civ.id && !o.fallen && (o.knowledge?.[p.id] || 0) > 0) log(state, o.id, `The Veil has torn at ${p.name}, in ${civ.short}. Demons walk the land.`, true);
  return p;
}

// ------------------------------------------------------------------ monthly
export function monthlyInfernal(state) {
  for (const civ of state.civs) {
    if (!civ.pact || civ.fallen) continue;
    const P = PATRONS[civ.pact.patron];
    if (P.essence) post(civ, 'essence', P.essence, 'the pact');
    // the Possessed are lent, not given
    let possessed = 0;
    for (const a of state.armies) if (a.civ === civ.id) possessed += a.mix?.possessed || 0;
    if (possessed) addDebt(state, civ, possessed * INFERNAL.possessedDebt);
    const debt = civ.pact.debt;
    if (debt >= INFERNAL.tearAt) {
      tearVeil(state, civ, debt, `${P.label} collects in full`);
      civ.pact.debt = INFERNAL.afterTear;
      continue;
    }
    if (debt >= INFERNAL.collectAt && R(state, civ) < debt / INFERNAL.collectPer) collect(state, civ, P);
  }
  // ashen land: rifts burn the land, deep taint spreads, the rest heals
  const add = new Map();
  for (const p of state.provinces) {
    if (p.threat?.kind === 'demons') add.set(p.id, (add.get(p.id) || 0) + INFERNAL.riftTaint);
    if (taintOf(p) >= INFERNAL.spreadAt) for (const n of p.neighbors) if (taintOf(state.provinces[n]) < taintOf(p) - 20) add.set(n, (add.get(n) || 0) + INFERNAL.spread);
  }
  for (const p of state.provinces) {
    const up = add.get(p.id) || 0;
    if (!up && !p.taint) continue;
    const owner = p.owner != null ? state.civs[p.owner] : null;
    const heal = up ? 0 : owner?.known?.exorcism ? INFERNAL.healExorcism : INFERNAL.heal;
    addTaint(state, p.id, up - heal);
  }
  // the ledger: ashen farms fail, and their people are miserable
  for (const civ of state.civs) {
    if (civ.mods) civ.mods = civ.mods.filter(m => m.src !== 'Ashen land');
    for (const p of state.provinces) {
      if (p.owner !== civ.id || taintOf(p) < INFERNAL.minTaint) continue;
      (civ.mods ||= []).push({ key: 'b_farm', amt: -Math.round(taintOf(p) * INFERNAL.farm), until: state.day + 40, prov: p.id, src: 'Ashen land' });
      (civ.mods ||= []).push({ key: 'happiness', amt: -Math.max(1, Math.round(taintOf(p) * INFERNAL.happy)), until: state.day + 40, prov: p.id, src: 'Ashen land' });
    }
  }
}

function collect(state, civ, P) {
  const r = R(state, civ);
  const armies = state.armies.filter(a => a.civ === civ.id && a.men > 0);
  const towns = settledProvinces(state, civ);
  civ.pact.collected = (civ.pact.collected || 0) + 1;
  if (r < 0.4 && armies.length) {
    const a = [...armies].sort((x, y) => y.men - x.men || x.id - y.id)[0];
    const n = Math.max(1, Math.floor(a.men * INFERNAL.vanish));
    killFrom(state, a, 'men', Math.min(a.men, n));
    log(state, civ.id, `${P.label} collects: ${n.toLocaleString('en')} soldiers of the ${a.name} are gone in the night, and no one saw them go.`, true);
  } else if (r < 0.75 && towns.length) {
    const p = towns[Math.floor(R(state, civ) * towns.length)];
    p.stability = Math.max(0, (p.stability ?? 50) - INFERNAL.possess);
    log(state, civ.id, `${P.label} collects: something wears the faces of the people of ${p.name}. Its stability falls by ${INFERNAL.possess}.`, true);
  } else if (towns.length) {
    const p = towns[Math.floor(R(state, civ) * towns.length)];
    addTaint(state, p.id, INFERNAL.ashen);
    log(state, civ.id, `${P.label} collects: the fields around ${p.name} turn to ash.`, true);
  } else return;
  civ.pact.debt = Math.max(0, civ.pact.debt - INFERNAL.ease);
}

// ------------------------------------------------------------------ the world's view, and the AI
export function demonOpinion(state, viewer, doer) {
  if (!doer.pact || viewer.id === doer.id) return 0;
  return viewer.known?.exorcism || viewer.known?.liturgy ? INFERNAL.opinionPious : INFERNAL.opinion;
}

export function aiInfernal(state, civ, castSpell) {
  if (!civ.ai || civ.fallen) return;
  const atWarNow = state.wars.some(w => w.ended == null && (w.att.includes(civ.id) || w.def.includes(civ.id)));
  if (!civ.pact && civ.known.rift_lore && atWarNow && !whyNotPact(state, civ, 'vorzhul') && R(state, civ) < 0.05) {
    swearPact(state, civ, ['vorzhul', 'ysmera', 'gharoth'][Math.floor(R(state, civ) * 3)]);
  }
  if (civ.pact && civ.pact.debt >= 60) {
    if ((civ.stock.essence || 0) >= 40) feedPatron(state, civ, 'essence', Math.min(civ.stock.essence, Math.ceil(civ.pact.debt * INFERNAL.essencePerDebt / 2)));
    else if (civ.stock.gold > 600) feedPatron(state, civ, 'gold', Math.min(civ.stock.gold - 400, Math.ceil(civ.pact.debt * INFERNAL.goldPerDebt / 2)));
  }
  if (civ.known.exorcism && civ.stock.mana >= 60) {
    const p = settledProvinces(state, civ).filter(q => taintOf(q) >= 30).sort((a, b) => taintOf(b) - taintOf(a))[0];
    if (p) castSpell(state, civ, 'cleanse_taint', { prov: p.id });
  }
}
