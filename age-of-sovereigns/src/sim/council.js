// UX-02: Council Advice. The council reads the realm as it stands and says what it would do,
// with its reasons. Nothing here is scripted: every piece of advice is drawn from the same
// records the simulation keeps (granaries, water, workers and jobs, deposits, imports, ruins,
// threats, the treasury, research), and disappears once its cause is gone. A beginner can follow
// it; a veteran can ignore it. Advice never acts by itself: its button opens the place to act.
//
// Each entry: { id, title, text, tag, kind, prov?, act: { a, arg } } where tag ranks it
// (Urgent, Important, Recommended, Optional) and kind says what sort of matter it is.

import { settledProvinces, workers, jobs, housingCap, slotsUsed, whyNotBuild, whyNotUpgrade, whyNotClaim, marketPrice, marketRoom } from './sim.js';
import { TIERS, THREATS, FIELDS, TECHS, MANDATE } from './data.js';
import { shortage } from './supply.js';
import { waterReport } from './water.js';

const RANK = { Urgent: 0, Important: 1, Recommended: 2, Optional: 3 };
const METALS = { iron: 'iron', copper: 'copper', tin: 'tin' };
// when to suggest selling: gold below `thin`, under `months` of a monthly loss, or below `modest` while
// a good lies `pile` times over its keep; and stock above what the realm keeps for its own works
// warn when a store will last fewer than `warn` months at last month's use; `urgent` raises it to Important
const FIELD_NAME = { society: 'Society', nature: 'Natural Philosophy', engineering: 'Engineering', supernatural: 'the Supernatural' };
const RUNOUT = { warn: 6, urgent: 3 };
const SELL = { thin: 150, months: 24, pile: 5, modest: 400, keep: { timber: 120, stone: 150, iron: 80, civgoods: 80 } };

export function councilAdvice(state, civ) {
  const out = [], P = state.provinces, towns = settledProvinces(state, civ);
  const add = (x) => out.push(x);
  const goto = (pid, tab = null) => ({ a: 'goto', arg: tab ? { prov: pid, tab } : { prov: pid } });

  // great works waiting for the ruler's seal (the council's mandate)
  const props = civ.proposals || [];
  if (props.length) add({ id: 'proposals', tag: 'Important', kind: 'Council', title: props.length === 1 ? 'A great work awaits your seal' : `${props.length} great works await your seal`,
    text: `Your mandate asks the council to seek approval for works of ${MANDATE.major} gold or more. ${props[0].text}`, act: { a: 'screen', arg: { id: 'admin' } } });

  // the treasury
  if ((civ.arrears || 0) > 0) add({ id: 'arrears', tag: 'Urgent', kind: 'Treasury', title: 'Pay the realm’s bills',
    text: `${Math.round(civ.arrears)} gold of upkeep went unpaid last month. Every town grows less stable while bills go unpaid, and legitimacy suffers. Cut upkeep, sell surplus, or borrow.`, act: { a: 'screen', arg: { id: 'economy' } } });

  // a thin treasury beside full storehouses: the materials a realm works are also its first trade
  const goldNet = Object.values(civ.lastLedger?.flows?.gold || {}).reduce((s, v) => s + v, 0);
  const piled = Object.entries(SELL.keep).some(([g, keep]) => civ.stock[g] > keep * SELL.pile);
  if (!(civ.arrears > 0) && (civ.stock.gold < SELL.thin || (goldNet < 0 && civ.stock.gold < -goldNet * SELL.months) || (piled && civ.stock.gold < SELL.modest))) {
    const offers = Object.entries(SELL.keep).map(([g, keep]) => {
      const q = Math.floor(Math.min(civ.stock[g] - keep, marketRoom(civ, g)));
      return [g, q, q * marketPrice(civ, g, 'sell')];
    }).filter(([, q, v]) => q >= 20 && v >= 10).sort((a, b) => b[2] - a[2]);
    if (offers.length) add({ id: 'sell', tag: 'Recommended', kind: 'Treasury', title: `Sell surplus ${offers[0][0] === 'civgoods' ? 'goods' : offers[0][0]}`,
      text: `The treasury holds ${Math.round(civ.stock.gold)} gold${goldNet < 0 ? ` and loses ${Math.round(-goldNet)} a month` : ''}. Merchants would pay about ${Math.round(offers[0][2])} gold for ${offers[0][1]} ${offers[0][0] === 'civgoods' ? 'civilian goods' : offers[0][0]} this month${offers.length > 1 ? `, and buy ${offers.slice(1).map(([g]) => g === 'civgoods' ? 'goods' : g).join(' and ')} too` : ''}. Whatever your forests, quarries, mines and workshops make beyond the realm's own use pays for the next work.`, act: { a: 'screen', arg: { id: 'economy' } } });
  }

  for (const p of towns) {
    // famine
    const sh = shortage(civ, p.id);
    if (sh) add({ id: 'food:' + p.id, tag: 'Urgent', kind: 'Famine', prov: p.id, title: `Feed ${p.name}`,
      text: `Its granary covers only part of what its people eat. ${sh.causes[0]?.text || ''} ${sh.actions[0] ? 'The council suggests: ' + sh.actions[0].text : ''}`.trim(), act: goto(p.id, 'settlement') });
    // water now, or soon
    const wr = waterReport(state, civ, p);
    if (wr?.short) add({ id: 'water:' + p.id, tag: 'Important', kind: 'Shortage', prov: p.id, title: `Expand ${p.name}’s water supply`,
      text: `Households have ${Math.round((p.water?.fH ?? 1) * 100)}% of the water they need; thirsty towns sicken and shrink. ${wr.actions[0] || ''}`.trim(), act: goto(p.id, 'settlement') });
    // room to grow
    const cap = housingCap(p), n = p.pop.civilians;
    if (n > cap * 0.92 && TIERS[p.settlement.tier + 1] && !p.settlement.upgrade) {
      const why = whyNotUpgrade(state, civ, p);
      add({ id: 'grow:' + p.id, tag: n > cap ? 'Important' : 'Recommended', kind: 'Future shortage', prov: p.id, title: `Make room in ${p.name}`,
        text: `${Math.round(n)} people in housing for ${Math.round(cap)}. Raising it to a ${TIERS[p.settlement.tier + 1].name.toLowerCase()} gives room and building slots${why ? ` (first: ${why.toLowerCase()})` : ''}.`, act: goto(p.id, 'settlement') });
    }
    // work and hands
    const w = workers(p), j = jobs(p), free = TIERS[p.settlement.tier].slots - slotsUsed(p);
    if (w > 0 && (w - j) / w > 0.3 && free > 0) add({ id: 'jobs:' + p.id, tag: 'Recommended', kind: 'Economic opportunity', prov: p.id, title: `Put ${p.name}’s idle hands to work`,
      text: `${Math.round(w - j)} people have no place of work, and the town has ${free} free building slot${free > 1 ? 's' : ''}. A workshop, farm or mine would employ them and add to the treasury.`, act: goto(p.id, 'settlement') });
    if (j - w > 400) add({ id: 'hands:' + p.id, tag: 'Optional', kind: 'Labour', prov: p.id, title: `${p.name} lacks hands`,
      text: `Its buildings need ${Math.round(j - w)} more workers than it has. Directed settlement (Population window) sends idle people from other towns; or let it grow.`, act: { a: 'screen', arg: { id: 'people' } } });
  }

  // stores running out: metal feeds workshops and smithies, equipment keeps the soldiers ready
  const net = (g) => Object.values(civ.lastLedger?.flows?.[g] || {}).reduce((s, v) => s + v, 0);
  const smithy = towns.some(p => p.settlement.buildings.some(b => b.type === 'smithy') || p.settlement.construction.some(c => c.type === 'smithy'));
  const mineAny = towns.some(p => p.settlement.buildings.some(b => b.type === 'mine') || p.settlement.construction.some(c => c.type === 'mine'));
  for (const [g, word] of [['equipment', 'equipment'], ['iron', 'metal']]) {
    const n = net(g), have = civ.stock[g] || 0;
    if (n >= 0 || !civ.lastLedger) continue;
    const months = have / -n;
    if (months >= RUNOUT.warn) continue;
    const gone = have < 1;
    const fix = g === 'equipment'
      ? (smithy ? 'A smithy is at work: it needs metal to make more.' : 'A smithy turns metal into equipment; or buy it at market.')
      : (mineAny ? 'Your mine cannot keep up: another, or metal bought at market, would.' : 'A mine on a metal deposit keeps it coming; or buy metal at market.');
    const what = g === 'equipment' ? `Your soldiers wear out ${Math.round(-n)} equipment a month. Without it their readiness falls month by month, and with it their worth in battle.` : `Workshops and smithies use ${Math.round(-n)} metal a month. Without it they stand idle.`;
    add({ id: 'runout:' + g, tag: gone || months < RUNOUT.urgent ? 'Important' : 'Recommended', kind: 'Future shortage', title: gone ? `The realm is out of ${word}` : `${word[0].toUpperCase() + word.slice(1)} runs out in ${Math.max(1, Math.round(months))} month${Math.round(months) === 1 ? '' : 's'}`,
      text: `${what} ${fix}`, act: { a: 'screen', arg: { id: 'economy' } } });
  }

  // deposits nobody works, while the realm buys the metal abroad
  const imports = (g) => Math.max(0, civ.lastLedger?.flows?.[g]?.imports || 0);
  for (const p of towns) {
    if (civ.knowledge[p.id] < 2) continue;
    const found = Object.keys(METALS).filter(d => p.deposits?.[d]);
    if (!found.length) continue;
    if (p.settlement.buildings.some(b => b.type === 'mine') || p.settlement.construction.some(c => c.type === 'mine')) continue;
    const why = whyNotBuild(state, civ, p, 'mine');
    const bought = found.map(d => [d, imports(METALS[d])]).filter(([, n]) => n > 0);
    add({ id: 'mine:' + p.id, tag: bought.length || net('iron') < 0 ? 'Recommended' : 'Optional', kind: 'Economic opportunity', prov: p.id, title: `Develop the ${found.join(' and ')} deposits at ${p.name}`,
      text: `${bought.length ? `The realm bought ${bought.map(([d, n]) => `${Math.round(n)} ${d}`).join(' and ')} abroad last month. ` : ''}A mine at ${p.name} would work the ${found.join(' and ')} found by the survey${why ? ` (first: ${why.toLowerCase()})` : ''}.`, act: goto(p.id, 'settlement') });
  }

  // threats near our towns
  for (const p of P) {
    if (!p.threat || civ.knowledge[p.id] < 1) continue;
    const near = towns.filter(t => t.neighbors.includes(p.id) || t.id === p.id);
    if (!near.length) continue;
    add({ id: 'threat:' + p.id, tag: 'Important', kind: 'Security', prov: p.id, title: `Clear the ${THREATS[p.threat.kind].label.toLowerCase()} at ${civ.knowledge[p.id] ? p.name : 'the border'}`,
      text: `It unsettles ${near.map(t => t.name).join(', ')} and may raid them. Send an army or troops, or build a watchtower.`, act: goto(p.id, 'land') });
  }

  // ruins the court knows of and no company has visited
  const freeCo = state.companies.find(c => c.civ === civ.id && !c.assignment);
  const ruins = P.filter(p => p.ruin && civ.knowledge[p.id] >= 1 && (p.site?.sanctum ?? 'intact') === 'intact' && !(state.expeditions || []).some(e => e.site === p.id && e.civ === civ.id));
  if (ruins.length) {
    const cap = P[civ.capital], r = ruins.sort((a, b) => Math.hypot(a.lx - cap.lx, a.ly - cap.ly) - Math.hypot(b.lx - cap.lx, b.ly - cap.ly))[0];
    add({ id: 'ruin:' + r.id, tag: 'Optional', kind: 'Discovery opportunity', prov: r.id, title: `Investigate the ruins at ${r.name}`,
      text: `Surveyors report old stonework at ${r.name}. An expedition could bring back forgotten knowledge or treasure${freeCo ? `; ${freeCo.name} is free` : '; form a company in the Adventuring window'}.`, act: freeCo ? goto(r.id, 'land') : { a: 'screen', arg: { id: 'companies' } } });
  }

  // research left idle
  const idle = FIELDS.filter(f => !civ.research[f].active && civ.research[f].offers.length);
  if (idle.length) add({ id: 'research', tag: 'Recommended', kind: 'Knowledge', title: idle.length > 1 ? `Give ${idle.length} fields of study a subject` : `Choose a study in ${FIELD_NAME[idle[0]]}`,
    text: `Scholars in ${idle.map(f => FIELD_NAME[f]).join(', ')} wait for a subject: ${idle.map(f => civ.research[f].offers[0]).map(id => TECHS[id]?.label).filter(Boolean).slice(0, 4).join(', ')} ${idle.length > 1 ? 'are' : 'is'} on offer.${idle.some(f => civ.research[f].bank > 0) ? ` Their notes are kept until you choose (${idle.map(f => Math.round(civ.research[f].bank || 0)).join(' · ')} work saved).` : ''}`, act: { a: 'screen', arg: { id: 'knowledge' } } });

  // land to claim
  if (civ.charters.length === 0) {
    const cand = P.find(p => !whyNotClaim(state, civ, p));
    if (cand) add({ id: 'claim', tag: 'Optional', kind: 'Expansion', prov: cand.id, title: `Claim ${cand.name}`,
      text: `It borders your land and lies unclaimed. A frontier charter makes it yours; a village can follow.`, act: goto(cand.id, 'land') });
  }

  return out.sort((a, b) => RANK[a.tag] - RANK[b.tag]);
}
