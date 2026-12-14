// ASP-3 · Legendary projects and doom weapons: long works that the whole world watches.
//
// A great work (data.js GREAT_WORKS) is raised in three stages in one of your towns. Beginning a
// stage costs goods; every month of building costs more. A month does not count while the site is
// occupied or besieged, while the realm cannot pay, or while inspectors are on the site. A realm
// raises one work at a time. Each work exists once in the world: realms may race for the same one,
// and the first to finish holds it; the others' builders lay down their tools.
//
// Wonders are public from the first stone. A finished wonder gives its holder a lasting bonus
// (bonus.js reads civ.works) and a good name abroad; whoever takes the town takes the wonder.
//
// Doom weapons are a different matter. The first stage can be hidden: only courts that have
// surveyed the site know of it. From the second stage on, every court knows. When a doom weapon
// becomes known, the world demands that it stop (for the player, a decision): stand down (the work
// is dismantled; good name), admit inspectors (a year without progress; the world's anger halves),
// or refuse (sanctions: trade routes with the angry courts are cut, and none will sign a new one).
// Courts that hate a defiant or finished doom weapon join wars against its holder, and may start
// one aimed at the site itself, wherever it stands (war.js lets a known site be the objective).
// A finished doom weapon is used in war on a known province (unleash): mana and a long recharge.
// Wards (ASP-2) halve a strike. Its use is remembered by every court for years.
// State: state.works [{ id, civ, prov, stage, months, began, known[], inspect, inspected, answer }],
// state.wonders { id: { civ, prov, day, used, cd } }, civ.works [ids held], civ.doomUsed (day),
// civ.stoodDown (day), civ.sanctions { by: [civ ids], until }.

import { GREAT_WORKS, BUILDINGS, sickShare } from './data.js';
import { post, log, settledProvinces, has } from './sim.js';
import { atWar, warsOf, sideOf, hasTreaty, truceUntil, realmPower, whyNotDeclare, declareWar, killFrom } from './war.js';
import { opinionOf } from './diplo.js';
import { rand } from './rng.js';
import { notify } from './events.js';

export const LEGEND = {
  minTier: 2,                  // a town or larger
  publicStage: 1,              // a doom weapon is known to every court from this stage (0-based)
  inspectDays: 360,
  refund: 0.5,                 // of the stone and timber laid down, when a work is given up
  opinion: { wonder: 4, wonderCap: 12, doomBuild: -15, doomInspected: -7, doomDefied: -25, doomHeld: -30, doomUsed: -40, usedYears: 5, stoodDown: 10, stoodYears: 5, sanction: -10 },
  sanctionDays: 1800,
  coalitionChance: 0.08,       // a month, for a court that hates a defiant doom weapon and can make war
  hate: -10,                   // opinion below which a court acts against a doom weapon
  aiUse: 0.15, aiFoe: 0.6,     // a rival court with a ready weapon uses it in a month with this chance, on a foe at least this strong
  ward: 0.5,                   // a warded province takes half a strike
  storm: { army: 0.2, pop: 0.05 },
  lance: { army: 0.33, pop: 0.08, buildings: 2 },
  plague: { pop: 0.125, around: 0.0625, farm: -50, essencePer: 200 },
};

export const WORK_ORDER = Object.keys(GREAT_WORKS);
const W = (id) => GREAT_WORKS[id];
const isDoom = (id) => W(id)?.kind === 'doom';

const projects = (state) => (state.works ||= []);
const wonders = (state) => (state.wonders ||= {});
export function projectOf(state, civId) { return projects(state).find(p => p.civ === civId) || null; }
export function holderOf(state, id) { const w = wonders(state)[id]; return w ? w : null; }
export const knowsProject = (state, civ, pr) => pr.civ === civ.id || pr.known.includes(civ.id);

// ------------------------------------------------------------------ requirements
export function techsFor(id) { const d = W(id); return [d.tech, d.tech2].filter(Boolean); }
export function siteText(id) {
  const d = W(id);
  return [`a ${d.coastal ? 'coastal ' : ''}town or larger`, d.building ? `with a ${BUILDINGS[d.building].label.toLowerCase()}` : ''].filter(Boolean).join(' ');
}
export function whyNotSite(state, civ, id, p) {
  const d = W(id);
  if (!p || p.owner !== civ.id || !p.settlement) return 'Only in a town of yours';
  if (p.settlement.tier < LEGEND.minTier) return 'Needs a town or larger';
  if (p.occupier != null) return `${p.name} is occupied`;
  if (d.coastal && !(p.seas && p.seas.length)) return 'Needs a town on the coast';
  if (d.building && !p.settlement.buildings.some(b => b.type === d.building)) return `Needs a ${BUILDINGS[d.building].label.toLowerCase()} in the town`;
  return null;
}
function lacking(civ, cost) {
  for (const [k, v] of Object.entries(cost || {})) if ((civ.stock[k] || 0) < v) return `Needs ${v} ${k === 'iron' ? 'metal' : k === 'civgoods' ? 'goods' : k}`;
  return null;
}
function pay(civ, cost, cat = 'great works') { for (const [k, v] of Object.entries(cost || {})) post(civ, k, -v, cat); }

export function whyNotBegin(state, civ, id, pid) {
  const d = W(id);
  if (!d) return 'No such work';
  for (const t of techsFor(id)) if (!has(civ, t)) return `Needs ${t.replace(/_/g, ' ')}`;
  if (wonders(state)[id]) return `${d.label} already stands in ${state.provinces[wonders(state)[id].prov].name}`;
  if (d.kind === 'doom' && weaponsOf(state, civ).length) return `${civ.short} already holds ${W(weaponsOf(state, civ)[0]).label}: one doom weapon to a realm`;
  const mine = projectOf(state, civ.id);
  if (mine) return mine.id === id ? 'Already being raised' : `Your builders are raising ${W(mine.id).label}: one great work at a time`;
  const why = whyNotSite(state, civ, id, state.provinces[pid]);
  if (why) return why;
  return lacking(civ, d.stages[0].start);
}

export function beginWork(state, civ, id, pid) {
  const why = whyNotBegin(state, civ, id, pid);
  if (why) return why;
  const d = W(id), p = state.provinces[pid];
  pay(civ, d.stages[0].start);
  const pr = { id, civ: civ.id, prov: pid, stage: 0, months: 0, began: state.day, known: [], spent: { ...d.stages[0].start } };
  projects(state).push(pr);
  updateKnown(state, pr);
  if (d.kind === 'wonder') log(state, civ.id, `${civ.short} lays the first stones of ${d.label} in ${p.name}. The world will watch it rise.`, true);
  else log(state, civ.id, `In ${p.name}, behind screens and guards, work begins on ${d.label}.`);
  for (const o of state.civs) if (o.id !== civ.id && pr.known.includes(o.id)) log(state, o.id, `${d.kind === 'wonder' ? '' : 'Our surveyors report that '}${civ.short} has begun ${d.label} in ${p.name}.`);
  return null;
}

export function abandonWork(state, civ, quiet = false) {
  const pr = projectOf(state, civ.id);
  if (!pr) return 'No great work under way';
  endProject(state, pr, LEGEND.refund);
  if (!quiet) log(state, civ.id, `${civ.short} gives up ${W(pr.id).label}; some of the stone and timber are carted away for other work.`, isDoom(pr.id));
  return null;
}
function endProject(state, pr, refund = 0) {
  const civ = state.civs[pr.civ];
  if (refund && civ) for (const k of ['stone', 'timber']) if (pr.spent[k]) post(civ, k, Math.round(pr.spent[k] * refund), 'great works');
  state.works = projects(state).filter(x => x !== pr);
}

// Who knows of a project: a wonder at once; a doom weapon by survey until its second stage.
function updateKnown(state, pr) {
  for (const o of state.civs) {
    if (o.id === pr.civ || o.fallen || pr.known.includes(o.id)) continue;
    if (!isDoom(pr.id) || pr.stage >= LEGEND.publicStage || (o.knowledge?.[pr.prov] || 0) >= 2) pr.known.push(o.id);
  }
}

// ------------------------------------------------------------------ monthly
export function stall(state, pr) {
  const civ = state.civs[pr.civ], p = state.provinces[pr.prov];
  if (pr.inspect && pr.inspect > state.day) return 'inspectors are on the site';
  if (p.occupier != null) return `${p.name} is occupied`;
  if (p.siege) return `${p.name} is besieged`;
  const st = W(pr.id).stages[pr.stage];
  const need = lacking(civ, st.monthly);
  if (need) return need.replace(/^Needs/, 'short of');
  return null;
}

export function monthlyWorks(state) {
  for (const pr of [...projects(state)]) {
    const civ = state.civs[pr.civ], p = state.provinces[pr.prov], d = W(pr.id);
    if (!civ || civ.fallen || p.owner !== pr.civ) { // the site is lost: the works are ruined
      if (civ && !civ.fallen) log(state, civ.id, `${p.name} is lost, and with it the half-built ${d.label}.`, true);
      endProject(state, pr); continue;
    }
    updateKnown(state, pr);
    if (isDoom(pr.id) && !pr.answer && pr.known.some(id => !state.civs[id].fallen)) demand(state, pr);
    const why = stall(state, pr);
    pr.stalled = why;
    if (why) continue;
    const st = d.stages[pr.stage];
    pay(civ, st.monthly);
    for (const k of ['stone', 'timber']) if (st.monthly[k]) pr.spent[k] = (pr.spent[k] || 0) + st.monthly[k];
    pr.months += civ.known?.ritual_architecture ? 1.5 : 1; // ASP-5: laid on the leylines, a third faster
    if (pr.months < st.months) continue;
    if (pr.stage + 1 < d.stages.length) {
      const next = d.stages[pr.stage + 1];
      if (lacking(civ, next.start)) { pr.months = st.months; pr.stalled = `the next stage needs ${Object.entries(next.start).map(([k, v]) => `${v} ${k}`).join(', ')}`; continue; }
      pay(civ, next.start);
      for (const k of ['stone', 'timber']) if (next.start[k]) pr.spent[k] = (pr.spent[k] || 0) + next.start[k];
      pr.stage++; pr.months = 0;
      log(state, civ.id, `${d.label}: ${st.label.toLowerCase()} done; now ${next.label.toLowerCase()}.`);
      if (isDoom(pr.id) && pr.stage === LEGEND.publicStage) {
        updateKnown(state, pr);
        log(state, civ.id, `${d.label} can no longer be hidden: every court now knows what ${civ.short} is building in ${p.name}.`, true);
      }
      continue;
    }
    complete(state, pr);
  }
  // a finished work passes to whoever holds its town
  for (const [id, w] of Object.entries(wonders(state))) {
    const p = state.provinces[w.prov];
    if (p.owner != null && p.owner !== w.civ) {
      const from = state.civs[w.civ], to = state.civs[p.owner];
      if (from) from.works = (from.works || []).filter(x => x !== id);
      (to.works ||= []).push(id);
      w.civ = to.id;
      log(state, to.id, `${to.short} takes ${p.name}, and ${W(id).label} with it.`, true);
    }
  }
  coalitions(state);
}

function complete(state, pr) {
  const civ = state.civs[pr.civ], d = W(pr.id), p = state.provinces[pr.prov];
  endProject(state, pr);
  wonders(state)[pr.id] = { civ: civ.id, prov: p.id, day: state.day, cd: 0, used: 0 };
  (civ.works ||= []).push(pr.id);
  civ.stats ||= {}; civ.stats.works = (civ.stats.works || 0) + 1;
  log(state, civ.id, d.kind === 'wonder' ? `${d.label} stands complete in ${p.name}: a wonder of the world.` : `${d.label} is finished in ${p.name}. ${civ.short} holds a weapon to end cities.`, true);
  notify(state, civ.id, { kind: 'greatwork', work: pr.id, prov: p.id });
  for (const rival of projects(state).filter(x => x.id === pr.id)) {
    const r = state.civs[rival.civ];
    log(state, r.id, `${civ.short} has finished ${d.label} first. ${r.short}'s builders lay down their tools.`, true);
    endProject(state, rival, LEGEND.refund);
  }
}

// ------------------------------------------------------------------ the world's answer to a doom weapon
function demand(state, pr) {
  const civ = state.civs[pr.civ];
  pr.answer = 'asked';
  if (civ.id === state.playerCiv && !civ.ai) { (civ.chainQ ||= []).push({ ev: 'doom_demand', prov: pr.prov, due: state.day }); return; }
  // a rival court weighs the world against its own strength
  const haters = pr.known.map(id => state.civs[id]).filter(o => !o.fallen && opinionOf(state, o, civ) < LEGEND.hate);
  const fear = haters.reduce((s, o) => s + realmPower(state, o), 0), own = realmPower(state, civ);
  const how = fear > own * 1.5 ? (rand(state, 'legend') < 0.5 ? 'halt' : 'inspect') : fear > own * 0.8 ? 'inspect' : 'refuse';
  answerDemand(state, civ, how);
}

export function answerDemand(state, civ, how) {
  const pr = projectOf(state, civ.id);
  if (!pr || !isDoom(pr.id)) return 'No doom weapon under way';
  const d = W(pr.id);
  if (how === 'halt') {
    abandonWork(state, civ, true);
    civ.stoodDown = state.day;
    log(state, civ.id, `${civ.short} yields to the world and dismantles ${d.label}.`, true);
    return null;
  }
  if (how === 'inspect') {
    if (pr.inspected) return 'The inspectors have already come';
    pr.inspect = state.day + LEGEND.inspectDays; pr.inspected = true; pr.answer = 'inspect';
    log(state, civ.id, `${civ.short} admits the courts' inspectors to ${d.label}: for a year the work stands still.`, true);
    return null;
  }
  pr.answer = 'refuse';
  sanction(state, civ);
  log(state, civ.id, `${civ.short} refuses the courts: ${d.label} will be finished.`, true);
  return null;
}

// Sanctions: every court that hates the builder cuts its trade routes and will sign no new one.
function sanction(state, civ) {
  const by = state.civs.filter(o => o !== civ && !o.fallen && opinionOf(state, o, civ) < LEGEND.hate).map(o => o.id);
  if (!by.length) return;
  civ.sanctions = { by, until: state.day + Math.round(LEGEND.sanctionDays * (civ.known?.international_law ? 2 / 3 : 1)) }; // ASP-5: international law
  const cut = state.treaties.filter(t => t.kind === 'trade' && ((t.a === civ.id && by.includes(t.b)) || (t.b === civ.id && by.includes(t.a))));
  state.treaties = state.treaties.filter(t => !cut.includes(t));
  log(state, civ.id, `Sanctions: ${by.map(id => state.civs[id].short).join(', ')} cut their trade with ${civ.short}${cut.length ? ` (${cut.length} route${cut.length > 1 ? 's' : ''} closed)` : ''}.`, true);
}
export function sanctionedBy(state, civ, otherId) {
  const s = civ.sanctions;
  return !!(s && s.until > state.day && s.by.includes(otherId));
}

// Courts that hate a defiant or finished doom weapon join wars on its holder, or start one aimed at it.
function threats(state) {
  const t = [];
  for (const pr of projects(state)) if (isDoom(pr.id) && pr.answer === 'refuse') t.push({ civ: pr.civ, prov: pr.prov, known: pr.known });
  for (const [id, w] of Object.entries(wonders(state))) if (isDoom(id)) t.push({ civ: w.civ, prov: w.prov, known: null });
  return t;
}
function coalitions(state) {
  if (state.rules && state.rules.noWar) return;
  for (const th of threats(state)) {
    const holder = state.civs[th.civ];
    if (!holder || holder.fallen) continue;
    const haters = state.civs.filter(o => o.ai && o !== holder && !o.fallen && (!th.known || th.known.includes(o.id)) &&
      !hasTreaty(state, 'alliance', o.id, holder.id) && opinionOf(state, o, holder) < LEGEND.hate);
    if (!haters.length) continue;
    for (const o of haters) {
      if (atWar(state, o.id, holder.id) || truceUntil(state, o.id, holder.id)) continue;
      // a war already fought against the holder, by no ally of ours' enemy
      const war = warsOf(state, holder.id).find(w => !w[sideOf(w, holder.id)].some(id => hasTreaty(state, 'alliance', o.id, id)));
      if (war) {
        const hs = sideOf(war, holder.id), side = hs === 'att' ? 'def' : 'att';
        war[side].push(o.id);
        state.treaties = state.treaties.filter(t => !((t.a === o.id && war[hs].includes(t.b)) || (t.b === o.id && war[hs].includes(t.a))));
        log(state, o.id, `${o.short} joins the war against ${holder.short}: its doom weapon must not stand.`, true);
        continue;
      }
      const power = haters.reduce((s, x) => s + realmPower(state, x), 0);
      if (power < realmPower(state, holder) * 0.8) continue;
      if (rand(state, 'legend:' + o.id) >= LEGEND.coalitionChance) continue;
      if (whyNotDeclare(state, o, holder.id, th.prov)) continue;
      declareWar(state, o, holder.id, th.prov);
      log(state, o.id, `${o.short} marches on ${state.provinces[th.prov].name} to throw down ${holder.short}'s doom weapon.`, true);
      break; // one declaration a month; the others join it next month
    }
  }
}

// A known doom weapon may be struck wherever it stands (war.js).
export function doomSiteKnown(state, civ, targetId, pid) {
  for (const th of threats(state)) if (th.civ === targetId && th.prov === pid) return true;
  const pr = projects(state).find(x => x.civ === targetId && x.prov === pid && isDoom(x.id));
  return !!(pr && pr.known.includes(civ.id));
}

// ------------------------------------------------------------------ opinion abroad
export function worksOpinion(state, civ, other) {
  const f = [], O = LEGEND.opinion;
  const held = (other.works || []);
  const won = held.filter(id => !isDoom(id)).length;
  if (won) f.push(['Wonders of the world', Math.min(O.wonderCap, O.wonder * won)]);
  if (held.some(isDoom)) f.push(['Holds a doom weapon', O.doomHeld]);
  const pr = projectOf(state, other.id);
  if (pr && isDoom(pr.id) && pr.known.includes(civ.id)) {
    f.push(pr.answer === 'refuse' ? ['Defies the world: builds a doom weapon', O.doomDefied]
      : pr.inspect ? ['Builds a doom weapon, under inspection', O.doomInspected] : ['Builds a doom weapon', O.doomBuild]);
  }
  if (other.doomUsed) { const v = Math.round(O.doomUsed * Math.max(0, 1 - (state.day - other.doomUsed) / (O.usedYears * 360))); if (v) f.push(['Unleashed a doom weapon', v]); }
  if (other.stoodDown) { const v = Math.round(O.stoodDown * Math.max(0, 1 - (state.day - other.stoodDown) / (O.stoodYears * 360))); if (v) f.push(['Stood down its doom weapon', v]); }
  if (sanctionedBy(state, other, civ.id)) f.push(['Under our sanctions', O.sanction]);
  return f;
}

// ------------------------------------------------------------------ unleashing a doom weapon
export function weaponsOf(state, civ) { return (civ.works || []).filter(isDoom); }
export function whyNotUnleash(state, civ, id, pid) {
  const d = W(id), w = wonders(state)[id];
  if (!d || d.kind !== 'doom') return 'Not a doom weapon';
  if (!w || w.civ !== civ.id) return `You do not hold ${d.label}`;
  const site = state.provinces[w.prov];
  if (site.occupier != null || site.siege) return `${site.name} is ${site.occupier != null ? 'occupied' : 'besieged'}`;
  if (w.cd > state.day) return `${d.label} gathers its strength: ready in ${w.cd - state.day} days`;
  for (const [k, v] of Object.entries(d.use)) if (k !== 'cd' && (civ.stock[k] || 0) < v) return `Needs ${v} ${k}`;
  const p = state.provinces[pid];
  if (!p) return 'Choose a province';
  if ((civ.knowledge[p.id] || 0) < 1) return 'Your realm does not know that land';
  if (p.owner == null || !atWar(state, civ.id, p.owner)) return 'Only on the land of a realm you are at war with';
  if (id === 'sun_lance' && !p.settlement) return 'The Lance needs a town to aim at';
  return null;
}

export function unleash(state, civ, id, pid) {
  const why = whyNotUnleash(state, civ, id, pid);
  if (why) return why;
  const d = W(id), w = wonders(state)[id], p = state.provinces[pid], foe = state.civs[p.owner], L = LEGEND;
  for (const [k, v] of Object.entries(d.use)) if (k !== 'cd') post(civ, k, -v, 'great works');
  w.cd = state.day + d.use.cd; w.used++;
  civ.doomUsed = state.day;
  civ.stats ||= {}; civ.stats.strikes = (civ.stats.strikes || 0) + 1;
  const k = p.ward && p.ward.until > state.day ? L.ward : 1;
  const hurt = (q, share) => {
    if (!q.pop || !q.pop.civilians) return 0;
    const n = Math.round(q.pop.civilians * share * k);
    q.pop.civilians -= n;
    const owner = state.civs[q.owner]; if (owner && owner.stats) owner.stats.deaths = (owner.stats.deaths || 0) + n;
    return n;
  };
  const burn = (share) => { let n = 0; for (const a of state.armies.filter(a => a.prov === p.id && a.civ !== civ.id)) { const m = Math.min(a.men, Math.round(a.men * share * k)); if (m) { killFrom(state, a, 'men', m); n += m; } } return n; };
  const wreck = (count, walls) => {
    const b = p.settlement ? p.settlement.buildings : null; if (!b || !b.length) return [];
    const gone = [];
    if (walls) { const i = b.findIndex(x => x.type === 'walls'); if (i >= 0) gone.push(b.splice(i, 1)[0].type); }
    for (let j = 0; j < Math.round(count * k) && b.length; j++) gone.push(b.splice(Math.floor(rand(state, 'legend') * b.length), 1)[0].type);
    return gone;
  };
  let what = '';
  if (id === 'storm_engine') {
    const men = burn(L.storm.army), dead = hurt(p, L.storm.pop), gone = wreck(1);
    what = `a storm breaks over ${p.name}: ${men.toLocaleString('en')} soldiers and ${dead.toLocaleString('en')} people die${gone.length ? `, and the ${BUILDINGS[gone[0]].label.toLowerCase()} is torn down` : ''}`;
  } else if (id === 'sun_lance') {
    const men = burn(L.lance.army), dead = hurt(p, L.lance.pop), gone = wreck(L.lance.buildings, true);
    what = `the sun falls on ${p.name}: ${dead.toLocaleString('en')} people and ${men.toLocaleString('en')} soldiers burn${gone.length ? `; ${gone.map(g => BUILDINGS[g].label.toLowerCase()).join(', ')} destroyed` : ''}`;
  } else if (id === 'plague_spire') {
    const shield = (q) => (q.owner != null ? (state.civs[q.owner]?.known?.epidemiology ? 0.5 : 1) * sickShare(state.civs[q.owner]) : 1); // ASP-5: epidemiology; a hardy people
    let dead = hurt(p, L.plague.pop * shield(p));
    for (const n of p.neighbors) dead += hurt(state.provinces[n], L.plague.around * shield(state.provinces[n]));
    if (p.settlement) (foe.mods ||= []).push({ key: 'b_farm', amt: L.plague.farm, until: state.day + 360, prov: p.id, src: d.label });
    post(civ, 'essence', Math.round(dead / L.plague.essencePer), 'great works');
    what = `plague breathes over ${p.name} and the land around it: ${dead.toLocaleString('en')} die`;
  }
  if (k < 1) what += ' (the ward took half the blow)';
  p.stability = Math.max(0, (p.stability ?? 50) - 20);
  log(state, civ.id, `${d.label}: ${what}.`, true);
  log(state, foe.id, `${civ.short} has unleashed ${d.label} on ${p.name}. Every court will remember it.`, true);
  return null;
}

// ------------------------------------------------------------------ rival courts
// A rich court with the art begins a work now and then: wonders mostly; a doom weapon if it is at
// war or feared. A court with a finished doom weapon uses it in war on the enemy's greatest town nearby.
export function aiWorks(state) {
  for (const civ of state.civs) {
    if (!civ.ai || civ.fallen) continue;
    for (const id of weaponsOf(state, civ)) {
      if (rand(state, 'legend:use:' + civ.id) > LEGEND.aiUse) continue;
      // only against a foe of real strength: a court does not burn a beaten enemy's towns
      const own = realmPower(state, civ);
      const targets = state.provinces.filter(p => p.owner != null && p.settlement && atWar(state, civ.id, p.owner) && (civ.knowledge[p.id] || 0) >= 1 && realmPower(state, state.civs[p.owner]) >= own * LEGEND.aiFoe)
        .sort((a, b) => (b.pop?.civilians || 0) - (a.pop?.civilians || 0));
      for (const t of targets) if (!unleash(state, civ, id, t.id)) break;
    }
    if (projectOf(state, civ.id) || civ.stock.gold < 400) continue;
    if (rand(state, 'legend:' + civ.id) > 0.06) continue;
    const towns = settledProvinces(state, civ).sort((a, b) => b.pop.civilians - a.pop.civilians);
    const opts = WORK_ORDER.filter(id => !isDoom(id) || warsOf(state, civ.id).length || rand(state, 'legend') < 0.25);
    outer: for (const id of opts) for (const p of towns) if (!whyNotBegin(state, civ, id, p.id)) { beginWork(state, civ, id, p.id); break outer; }
  }
}

// For the interface: the stage line of a project.
export function progressOf(pr) {
  const d = W(pr.id), total = d.stages.reduce((s, x) => s + x.months, 0);
  const done = d.stages.slice(0, pr.stage).reduce((s, x) => s + x.months, 0) + pr.months;
  return { done, total, share: done / total, stage: d.stages[pr.stage], left: total - done };
}
