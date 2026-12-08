// NOD-01, seventh slice: credit. The crown may borrow, but only from those who have money: the
// households of its towns (their savings beyond their reserve) and its institutions (their
// treasuries). A loan moves real gold from lenders to the treasury; interest and principal move
// it back, to the same lenders, in proportion to what each lent. Nobody lends what they do not
// have, and nothing is created: the realm's money only changes hands.
//
// What a loan costs depends on the realm's standing with its lenders: repaid loans raise it,
// missed payments lower it, and a default ruins it. Banking houses (a pillar of conventional
// mastery) lend more cheaply. A realm may owe at most two years of its tax income. A default
// leaves the lenders with nothing: the townsfolk who lost their savings are bitter, the
// institutions that lent turn against the crown, and the court loses standing.
//
// Realms lend to one another, to courts they think well of and are at peace with, at a premium:
// from the treasury beyond a reserve, and from their townsfolk's savings (their bankers lend
// abroad with the court's leave; interest flows back to their purses). Payments cross the border as real gold. While the two
// are at war the debt is frozen; a realm that falls takes its claims with it; a default is
// remembered by the lender for five years.
import { MONEY } from './money.js';
import { post, log } from './sim.js';
import { atWar } from './war.js';
import { opinionOf } from './diplo.js';

export const CREDIT = {
  rate: 0.006,        // interest a month at the best standing (about 7% a year)
  extra: 0.012,       // a poor standing adds up to this much more
  banks: 0.002,       // banking houses lend this much more cheaply
  best: 90, start: 70, // standing (0–100)
  minStanding: 25,    // below this, nobody will lend
  capMonths: 24,      // a realm may owe at most this many months of its tax income
  term: 36,           // months until the principal falls due
  rollover: 12,       // a loan that cannot be repaid when due runs on this many months more...
  rolloverStanding: 5, // ...at this cost to standing
  lend: 0.5,          // lenders put up at most half of what they could spare
  minLoan: 50,
  miss: 3,            // months of missed interest before a default
  missStanding: 5,
  onTime: 0.5,        // standing gained in each month all interest is paid
  def: { standing: 40, legitimacy: 10, happiness: -10, months: 24, loyalty: 20 },
};
export const ABROAD = {
  reserve: 600,      // a realm lends only gold beyond this...
  share: 0.5,        // ...and at most half of it
  premium: 0.002,    // foreign loans cost this much more a month
  minOpinion: 0,     // the lender must think at least this well of the borrower
  minStanding: 40,   // and the borrower's standing must be at least this
  memory: 1800,      // a default is remembered for five years
  opinion: { lent: 5, owed: 5, defaulted: -30 },
  trust: 30,         // and costs this much of the lender's trust
  ask: 180,          // the AI asks the player for a loan at most this often
};
const r2 = (x) => Math.round(x * 100) / 100;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const standingOf = (civ) => civ.credit?.standing ?? CREDIT.start;
export const debtOf = (civ) => r2((civ.loans || []).reduce((s, l) => s + l.principal, 0));
export function rateOf(civ) {
  const s = standingOf(civ);
  const banks = ((civ.pillars || []).includes('banks') ? CREDIT.banks : 0) + (civ.known?.central_banking ? CREDIT.banks : 0); // ASP-5
  return Math.round(Math.max(0.002, CREDIT.rate + CREDIT.extra * clamp((CREDIT.best - s) / CREDIT.best, 0, 1) - banks) * 10000) / 10000;
}
// the most the realm may owe: two years of its taxes
export const debtMonths = (civ) => Math.round(CREDIT.capMonths * (civ.known?.central_banking ? 1.5 : 1));
export const debtCap = (civ) => Math.round(CREDIT.capMonths * (civ.known?.central_banking ? 1.5 : 1) * (civ.lastMonth?.tax || 0)); // ASP-5: a bank of the realm

// who could lend, and how much: half of what each could spare
export function lenders(state, civ) {
  const out = [];
  for (const p of state.provinces.filter(q => q.owner === civ.id && q.settlement && q.occupier == null).sort((a, b) => a.id - b.id)) {
    const spare = (p.purse || 0) - MONEY.reserveMonths * (p.hh?.due || 0);
    if (spare > 1) out.push({ kind: 'town', id: p.id, amt: Math.floor(spare * CREDIT.lend * 100) / 100 });
  }
  for (const id of Object.keys(civ.institutions || {}).sort()) {
    const i = civ.institutions[id];
    if (!i || i.autonomy || (i.treasury || 0) < 2) continue;
    out.push({ kind: 'inst', id, amt: Math.floor(i.treasury * CREDIT.lend * 100) / 100 });
  }
  return out;
}
export const available = (state, civ) => r2(lenders(state, civ).reduce((s, l) => s + l.amt, 0));
export const borrowRoom = (state, civ) => Math.max(0, Math.floor(Math.min(available(state, civ), debtCap(civ) - debtOf(civ))));

export function whyNotBorrow(state, civ, amt) {
  if (!(amt >= CREDIT.minLoan)) return `A loan is at least ${CREDIT.minLoan} gold`;
  if (standingOf(civ) < CREDIT.minStanding) return `Nobody will lend: your standing with lenders is ${Math.round(standingOf(civ))} (needs ${CREDIT.minStanding})`;
  if (debtOf(civ) + amt > debtCap(civ)) return `You may owe at most ${debtMonths(civ)} months of taxes (${debtCap(civ)} gold); you owe ${Math.round(debtOf(civ))}`;
  const av = available(state, civ);
  if (av < amt) return `Your townsfolk and institutions could lend only ${Math.floor(av)} gold`;
  return null;
}

// take the loan from every lender in proportion to what it could lend
export function borrow(state, civ, amt) {
  const L = lenders(state, civ), tot = L.reduce((s, l) => s + l.amt, 0);
  const from = { town: {}, inst: {} };
  let got = 0;
  for (const l of L) {
    const k = Math.floor(amt * l.amt / tot * 100) / 100;
    if (k <= 0) continue;
    if (l.kind === 'town') { const p = state.provinces[l.id]; p.purse = r2(p.purse - k); }
    else { const i = civ.institutions[l.id]; i.treasury = r2(i.treasury - k); }
    from[l.kind][l.id] = k; got = r2(got + k);
  }
  post(civ, 'gold', got, 'loans');
  const loan = { id: state.nextId++, principal: got, rate: rateOf(civ), day: state.day, due: state.day + CREDIT.term * 30, from, missed: 0 };
  (civ.loans ||= []).push(loan);
  civ.credit ||= { standing: CREDIT.start };
  log(state, civ.id, `${civ.short} borrows ${Math.round(got)} gold from its ${Object.keys(from.town).length ? 'townsfolk' : ''}${Object.keys(from.town).length && Object.keys(from.inst).length ? ' and ' : ''}${Object.keys(from.inst).length ? 'institutions' : ''} at ${(loan.rate * 100).toFixed(2)}% a month, due in ${CREDIT.term} months.`);
  return loan;
}

// pay a sum to a loan's lenders in proportion to what they lent (what they lent is reduced by `principal`)
function payLenders(state, civ, loan, amt, principal) {
  const parts = [...Object.entries(loan.from.town).map(([id, v]) => ['town', id, v]), ...Object.entries(loan.from.inst).map(([id, v]) => ['inst', id, v]), ...Object.entries(loan.from.realm || {}).map(([id, v]) => ['realm', id, v])];
  const tot = parts.reduce((s, [, , v]) => s + v, 0);
  let paid = 0;
  parts.forEach(([kind, id, v], n) => {
    const k = n === parts.length - 1 ? r2(amt - paid) : Math.floor(amt * v / tot * 100) / 100;
    if (k <= 0) return;
    if (kind === 'town') { const p = state.provinces[id]; p.purse = r2((p.purse || 0) + k); }
    else if (kind === 'realm') post(state.civs[id], 'gold', k, principal ? 'loans repaid to us' : 'interest received');
    else { const i = civ.institutions?.[id]; if (i) i.treasury = r2((i.treasury || 0) + k); else { const p = state.provinces[civ.capital]; p.purse = r2((p.purse || 0) + k); } }
    paid = r2(paid + k);
    if (principal) { const share = Math.floor(principal * v / tot * 100) / 100; loan.from[kind][id] = Math.max(0, r2(v - share)); }
  });
  return paid;
}

export function whyNotRepay(state, civ, id, amt) {
  const loan = (civ.loans || []).find(l => l.id === id);
  if (!loan) return 'No such loan';
  if (!(amt > 0)) return 'Nothing to repay';
  if (amt > loan.principal + 0.001) return `You owe ${Math.round(loan.principal)} on this loan`;
  if (civ.stock.gold < amt) return `Needs ${Math.ceil(amt)} gold`;
  return null;
}
export function repay(state, civ, id, amt) {
  const loan = civ.loans.find(l => l.id === id);
  amt = r2(Math.min(amt, loan.principal));
  post(civ, 'gold', -amt, 'loans repaid');
  payLenders(state, civ, loan, amt, amt);
  loan.principal = r2(loan.principal - amt);
  if (loan.principal < 0.01) { civ.loans = civ.loans.filter(l => l !== loan); log(state, civ.id, `${civ.short} repays a loan in full.`); }
  return amt;
}

function defaultOn(state, civ, loan) {
  civ.loans = civ.loans.filter(l => l !== loan);
  const C = (civ.credit ||= { standing: CREDIT.start });
  C.standing = Math.max(0, C.standing - CREDIT.def.standing);
  C.defaults = (C.defaults || 0) + 1;
  civ.legitimacy = Math.max(0, civ.legitimacy - CREDIT.def.legitimacy);
  const towns = Object.keys(loan.from.town).filter(id => loan.from.town[id] > 0).map(Number);
  for (const pid of towns) { const o = state.civs[state.provinces[pid].owner] || civ; (o.mods ||= []).push({ key: 'happiness', amt: CREDIT.def.happiness, until: state.day + CREDIT.def.months * 30, src: o === civ ? 'Savings lost to the crown\'s default' : `Savings lost to ${civ.short}'s default`, prov: pid }); }
  for (const id of Object.keys(loan.from.inst)) { const i = civ.institutions?.[id]; if (i && loan.from.inst[id] > 0) i.loyalty = clamp(i.loyalty - CREDIT.def.loyalty, 0, 100); }
  for (const id of loan.foreign != null ? [loan.foreign] : []) {
    const L = state.civs[id];
    if (!L || L.fallen) continue;
    (L.creditMemory ||= {})[civ.id] = state.day + ABROAD.memory;
    L.trust ||= {}; L.trust[civ.id] = clamp((L.trust[civ.id] || 0) - ABROAD.trust, -100, 100);
    log(state, L.id, `${civ.short} defaults on the ${Math.round(loan.principal)} gold we lent it. We will not forget.`, true);
  }
  C.lost = r2((C.lost || 0) + loan.principal);
  log(state, civ.id, `${civ.short} defaults on a loan of ${Math.round(loan.principal)} gold. Its lenders lose everything; its name will cost it dearly.`, true);
}

// Each month: interest to the lenders, principal when due (or the loan runs on), defaults.
export function monthlyCredit(state, civ) {
  const C = (civ.credit ||= { standing: CREDIT.start });
  C.interest = 0; C.missed = 0;
  if (!(civ.loans || []).length) { C.standing = r2(C.standing + clamp(CREDIT.start - C.standing, -0.25, 0.25)); return; }
  let allPaid = true;
  for (const loan of civ.loans.slice().sort((a, b) => a.id - b.id)) {
    if (loan.foreign != null) {
      const L = state.civs[loan.foreign];
      if (!L || L.fallen) { civ.loans = civ.loans.filter(l => l !== loan); log(state, civ.id, `Our debt of ${Math.round(loan.principal)} gold dies with ${L ? L.short : 'its lender'}.`); continue; }
      if (atWar(state, civ.id, L.id)) { loan.frozen = true; loan.due += 30; continue; } // frozen while we are at war
      loan.frozen = false;
    }
    const due = r2(loan.principal * loan.rate);
    if (civ.stock.gold >= due) {
      if (due > 0) { post(civ, 'gold', -due, 'interest'); payLenders(state, civ, loan, due, 0); }
      loan.missed = 0; C.interest = r2(C.interest + due);
    } else {
      allPaid = false; loan.missed++; C.missed++;
      C.standing = Math.max(0, C.standing - CREDIT.missStanding);
      if (loan.missed >= CREDIT.miss) { defaultOn(state, civ, loan); continue; }
      log(state, civ.id, `The treasury cannot pay ${due.toFixed(1)} gold interest on a loan (${loan.missed} of ${CREDIT.miss} months before default).`);
    }
    if (state.day >= loan.due) {
      if (civ.stock.gold >= loan.principal) repay(state, civ, loan.id, loan.principal);
      else {
        loan.due = state.day + CREDIT.rollover * 30; loan.rate = Math.max(loan.rate, rateOf(civ));
        C.standing = Math.max(0, C.standing - CREDIT.rolloverStanding);
        log(state, civ.id, `A loan of ${Math.round(loan.principal)} gold falls due and cannot be repaid: it runs on another ${CREDIT.rollover} months at ${(loan.rate * 100).toFixed(2)}%.`);
      }
    }
  }
  if (allPaid) C.standing = Math.min(CREDIT.best, r2(C.standing + CREDIT.onTime));
}

// ------------------------------------------------------------------ between realms
// what a realm could lend from its treasury
const treasuryPart = (L) => Math.max(0, Math.floor((L.stock.gold - ABROAD.reserve) * ABROAD.share));
const townLenders = (state, L) => lenders(state, L).filter(l => l.kind === 'town');
export const canLend = (state, L) => Math.floor(treasuryPart(L) + townLenders(state, L).reduce((s, l) => s + l.amt, 0)); // what its court and townsfolk could lend
export const foreignRate = (civ) => Math.round((rateOf(civ) + ABROAD.premium) * 10000) / 10000;
// is the loan possible at all (whoever decides)?
export function whyNotBorrowAbroad(state, civ, L, amt) {
  if (!L || L === civ || L.fallen) return 'No such realm';
  if (!(amt >= CREDIT.minLoan)) return `A loan is at least ${CREDIT.minLoan} gold`;
  if (atWar(state, civ.id, L.id)) return 'You are at war';
  if (debtOf(civ) + amt > debtCap(civ)) return `You may owe at most ${debtMonths(civ)} months of taxes (${debtCap(civ)} gold); you owe ${Math.round(debtOf(civ))}`;
  if (canLend(state, L) < amt) return `${L.short} could lend only ${canLend(state, L)} gold (it keeps ${ABROAD.reserve} in reserve)`;
  return null;
}
// the lender's answer, by visible reasons (the AI decides by these; the player decides for itself)
export function lenderAnswer(state, L, civ, amt) {
  const why = whyNotBorrowAbroad(state, civ, L, amt);
  if (why) return { ok: false, why };
  if ((L.creditMemory?.[civ.id] || 0) > state.day) return { ok: false, why: `${L.short} remembers your default` };
  if (standingOf(civ) < ABROAD.minStanding) return { ok: false, why: `${L.short} doubts you will repay (standing ${Math.round(standingOf(civ))}, needs ${ABROAD.minStanding})` };
  const op = opinionOf(state, L, civ);
  if (op < ABROAD.minOpinion) return { ok: false, why: `${L.short} thinks too ill of you (opinion ${op})` };
  return { ok: true, why: null };
}
export function lendAbroad(state, L, civ, amt) {
  // the treasury first, then the townsfolk in proportion to what they could lend
  const fromT = Math.min(amt, treasuryPart(L));
  if (fromT > 0) post(L, 'gold', -fromT, 'loans to realms');
  const town = {}, TL = townLenders(state, L), tot = TL.reduce((s, l) => s + l.amt, 0);
  let got = fromT;
  for (const l of TL) {
    const k = Math.min(l.amt, Math.floor((amt - fromT) * l.amt / Math.max(1, tot) * 100) / 100);
    if (k <= 0) continue;
    const p = state.provinces[l.id]; p.purse = r2(p.purse - k); town[l.id] = k; got = r2(got + k);
  }
  amt = r2(got);
  post(civ, 'gold', amt, 'loans');
  const loan = { id: state.nextId++, principal: amt, rate: foreignRate(civ), day: state.day, due: state.day + CREDIT.term * 30, from: { town, inst: {}, realm: fromT > 0 ? { [L.id]: fromT } : {} }, foreign: L.id, missed: 0 };
  (civ.loans ||= []).push(loan);
  civ.credit ||= { standing: CREDIT.start };
  log(state, civ.id, `${L.short} lends us ${Math.round(amt)} gold at ${(loan.rate * 100).toFixed(2)}% a month, due in ${CREDIT.term} months.`, true);
  log(state, L.id, `We lend ${civ.short} ${Math.round(amt)} gold at ${(loan.rate * 100).toFixed(2)}% a month.`, true);
  return loan;
}
// what others owe a realm
export function claimsOf(state, L) {
  const out = [];
  for (const c of state.civs) for (const l of c.loans || []) if (l.foreign === L.id) out.push({ civ: c, loan: l });
  return out;
}
// opinion: a creditor is thought of kindly while it is paid; a defaulter is not forgiven soon
export function creditOpinion(state, civ, other) {
  const f = [];
  if ((civ.creditMemory?.[other.id] || 0) > state.day) f.push(['Defaulted on our loan', ABROAD.opinion.defaulted]);
  if ((civ.loans || []).some(l => l.foreign === other.id)) f.push(['Lent us gold', ABROAD.opinion.lent]);
  if ((other.loans || []).some(l => l.foreign === civ.id && !l.missed && !l.frozen)) f.push(['Pays what it owes us', ABROAD.opinion.owed]);
  return f;
}

// AI: borrow in need (at war, or the treasury empty), repay the dearest loan when flush
export function aiCredit(state, civ, act, atWarNow) {
  const debt = debtOf(civ);
  // only what the month's surplus could carry: taxes beyond expenses must cover the interest
  const lm = civ.lastMonth || {};
  const surplus = (lm.tax || 0) - (lm.expenses || []).reduce((s, [, a]) => s + a, 0) - (civ.credit?.interest || 0);
  if (civ.stock.gold < (atWarNow ? 100 : 20) && (civ.loans || []).length < 3) {
    const amt = Math.floor(Math.min(borrowRoom(state, civ), Math.max(CREDIT.minLoan, 12 * (lm.tax || 0)), surplus / Math.max(0.001, rateOf(civ)) * 0.5));
    if (amt >= CREDIT.minLoan && !whyNotBorrow(state, civ, amt) && rateOf(civ) <= 0.015) { act(state, civ, { type: 'borrow', amount: amt }, `Borrow ${amt} gold: the treasury is ${atWarNow ? 'low in wartime' : 'empty'}.`); return; }
    // too little at home: ask a realm that thinks well of us (the player is asked, not obliged)
    const want = Math.floor(Math.min(debtCap(civ) - debtOf(civ), Math.max(CREDIT.minLoan, 12 * (lm.tax || 0)), surplus / Math.max(0.001, foreignRate(civ)) * 0.5));
    if (want >= CREDIT.minLoan && foreignRate(civ) <= 0.015) {
      const L = state.civs.filter(x => x !== civ && !x.fallen && (x.ai ? lenderAnswer(state, x, civ, want).ok : !whyNotBorrowAbroad(state, civ, x, want) && state.day - (civ.askedLoan || -1e9) >= ABROAD.ask && opinionOf(state, civ, x) >= 0))
        .sort((a, b) => canLend(state, b) - canLend(state, a) || a.id - b.id)[0];
      if (L) { if (!L.ai) civ.askedLoan = state.day; act(state, civ, { type: 'borrowAbroad', from: L.id, amount: want }, `Ask ${L.short} for a loan of ${want} gold.`); return; }
    }
  }
  if (debt > 0 && civ.stock.gold > 600) {
    const loan = civ.loans.slice().sort((a, b) => b.rate - a.rate || a.id - b.id)[0];
    const amt = r2(Math.min(loan.principal, civ.stock.gold - 400));
    if (amt > 0 && !whyNotRepay(state, civ, loan.id, amt)) act(state, civ, { type: 'repay', id: loan.id, amount: amt }, `Repay ${Math.round(amt)} gold of a loan at ${(loan.rate * 100).toFixed(2)}%.`);
  }
}
