// CMB-01 · DMG-01 battle engine (GDD v1.7): rounds, sections, lines and the damage formula.
//
// A battle day is four rounds. Each side deploys into three sections (left, centre, right), each
// a third of the terrain's frontage, with a protected support line behind and a reserve. Horse
// keeps to the wings; foot fills the centre first. Large individuals (riders) take 2.5 places of
// frontage. Whatever does not fit waits in reserve and refills the sections as they thin.
//
// The first day opens with two approach rounds: ranged formations loose their volleys and the horse
// charges at the end of the approach; braced spears and pikes meet the charge. From then on the
// front lines fight hand to hand while the support line keeps shooting at the enemy front, at full
// rate while its ammunition lasts (eight rounds), at half after.
//
// Damage (DMG-01): Raw = N × A × B × H, with N the attackers engaged (times a contact constant), A
// attacks per round, B base damage, H the hit chance (accuracy − evasion, +10% against large
// targets, clamped to 5–95%). Raw is split into channels; each channel is cut by the target's
// defence layers: armour (physical channels, reduced by penetration), shield (frontal
// projectiles), the barrier of battle mages (ranged attacks), and resistances (multipliers:
// the dead shrug off arrows and burn under radiant fire). Casualties are damage divided by the
// integrity of one individual: 100 for a standing soldier, 300 for horse and rider.
//
// Each section has cohesion, from experience. Losses wear it down and reserves restore it; a
// section at 15 or below breaks. The enemy section facing it then breaks through into the support
// line, the sections beside the gap are flanked, and the whole side suffers a shock to morale.
// When enough reserves arrive, the gap is closed again.
import { UNITS, profileOf, CAV_TERRAIN, syncMix } from './units.js';
import { profileFor } from './patterns.js';
import { WAR, TERRAIN } from './data.js';
import { killFrom } from './war.js';
import { FORMATIONS, COMMAND, chooseFormation, commanderOf, tactics } from './command.js';
import { rand } from './rng.js';
import { COND, SCHOOLS, initConditions, conditioned, afterRound, chooseSchool } from './conditions.js';
import { reserveShare, targetOf } from './doctrine.js';
import { noteMageLoss } from './specialists.js';
import { goodOmen, MAGIC as SPELL_RULES } from './magic.js'; // Haruspicy

// ATR-01 · Detection and eligibility. At the start of a battle each side reads the other: scouts
// (light horse above all, any horse a little), a ranger's eye and the commander's tactics against
// the enemy's concealment (the ground, a small force, light troops, a prepared position; horse and
// guns give themselves away). The result is one of five states. Before the lines meet, direct
// attacks need the target identified and area attacks need it located; a side that was undetected
// springs an ambush: its blows land harder through the approach, and the surprised lines lose
// cohesion. Contact strips concealment: from the first melee everyone stands identified (and an
// ambusher, exposed for the rest of the day).
export const DETECT = {
  states: ['undetected', 'suspected', 'located', 'identified', 'exposed'],
  conceal: { plains: 0, hills: 15, forest: 35, marsh: 25, mountains: 25, desert: 0, tundra: 5 },
  at: { identified: 60, located: 40, suspected: 20 },
  base: 80, ambush: 1.25, surprise: 10, exposed: 1.1, variation: 10,
};
const MAGIC = ['arcane', 'radiant', 'force', 'psychic', 'necrotic', 'fire'];
// The five checks before any attack. Returns null when the attack may be made, or the reason.
export function eligible(atk, T, o = {}) {
  const seen = o.seen || 'identified';
  if (seen === 'undetected' || seen === 'suspected' || (seen === 'located' && !atk.area)) return 'not detected';
  if (!(atk.reach || ['ground']).includes(T.layer || 'ground')) return 'out of reach';
  if (o.inRange === false) return 'out of range';
  if (T.phase === 'incorporeal' && !Object.keys(atk.ch).some(c => MAGIC.includes(c))) return 'cannot harm it';
  if (o.budget === 0) return 'no ammunition';
  return null;
}
function shares(state, armies) {
  let men = 0, light = 0, horse = 0, skirm = 0;
  for (const a of armies) for (const [k, n] of Object.entries(a.mix || {})) {
    const U = UNITS[k]; if (!U) continue;
    men += n;
    if (k === 'light_horse') light += n; else if (U.mounted) horse += n;
    if ((U.evasion || 0) >= 0.08 || U.ranged) skirm += n;
  }
  const dead = armies.reduce((s, a) => s + a.dead, 0);
  const tot = Math.max(1, men + dead);
  return { men: men + dead, light: light / tot, horse: (horse + light) / tot, skirm: skirm / tot, guns: armies.reduce((s, a) => s + (a.guns || 0), 0) };
}
// How side X sees side Y at the start of the battle.
export function detectionScore(state, b, X, armies, foes, terrain, foePrepared) {
  const me = shares(state, armies), them = shares(state, foes);
  const big = [...armies].sort((x, y) => (y.men + y.dead) - (x.men + x.dead))[0];
  const c = big ? commanderOf(state, big) : null;
  const scout = 120 * me.light + 30 * me.horse + 3 * (c?.prof?.ranger || 0) + tactics(c) + (armies.some(a => goodOmen(state, a)) ? SPELL_RULES.omenScout : 0); // Haruspicy: the omen foresaw them
  const conceal = (DETECT.conceal[terrain] || 0) + (them.men < 1500 ? 15 : them.men > 6000 ? -20 : 0) + 20 * them.skirm - 15 * them.horse - (them.guns ? 30 : 0) + (foePrepared ? 10 : 0);
  const v = DETECT.base + scout - conceal + (rand(state, 'battle:' + b.id) * 2 - 1) * DETECT.variation;
  return Math.round(v);
}
export const detectionState = (v) => (v >= DETECT.at.identified ? 'identified' : v >= DETECT.at.located ? 'located' : v >= DETECT.at.suspected ? 'suspected' : 'undetected');

export const BATTLE = {
  rounds: 4, approach: 2, contact: 0.0152, volleys: 2, ammoRounds: 8, ammoAfter: 0.5,
  // v1.8 sizes: integrity per place of frontage 100 / 120 / 275 / 375; the great pay in upkeep and supply
  width: { standard: 1, large: 2.5, monstrous: 4, colossal: 8 }, integrity: { standard: 100, large: 300, monstrous: 1100, colossal: 3000 },
  largeHit: 0.1, hitMin: 0.05, hitMax: 0.95,
  chargeMul: 2, closeHorse: 0.5,
  cohBase: 55, cohExp: 0.45, cohLoss: 300, cohBreak: 15, cohRefill: 3, cohReform: 50, mindless: 0.5,
  breakShock: 8, flank: 1.3, flankHorse: 1.6, exposed: 1.15,
  radiant: 0.3, barrierCap: 0.4,
  // conditions: stamina wears down in melee and limits who can still fight; strength is what is
  // left of a section's first deployment (below half, cohesion goes faster)
  stamMelee: 6, stamOpen: 2, stamRotate: 4, stamNight: 15, stamFloor: 0.6, depleted: 0.5, depletedLoss: 1.5, cohRoundCap: 12,
};
export const SECTIONS = ['left', 'centre', 'right'];

// v1.8 battlefield pressure. Regiments press on each other in ways other than killing:
//   suppression  missile fire and shot keep heads down: a suppressed section strikes and braces worse
//                (decays fast: it must be kept up)
//   disorder     the shock of an impact (a charge, a flank) breaks a formation's order: it braces
//                worse, fights worse and its cohesion goes faster
//   cohesion     the section's will to stand (morale): losses, flanks and broken neighbours
//   stamina      exhaustion from sustained fighting (as before)
// A charge is resolved physically: the attacker's impetus (mass × speed × ground) against the
// defender's resistance (bracing × reach, and the mass of the line), both worn by pressure. So archers
// that suppress pikemen open them to a charge, pikes that keep their order break it, and the same rule
// serves a knight, an ogre or anything else heavy enough to charge.
export const PRESS = {
  supK: 2600, supDecay: 0.5, supOut: 0.5, supBrace: 0.7,
  disDecay: 0.7, disOut: 0.35, disCoh: 0.5, flankDis: 12,
  impetusK: 10, ref: 15, braceK: 20, massK: 5, shock: 70, recoil: 45, failAt: 0.45,
  reach: [0.6, 1.6],
  // section states: derived, never a health pool of their own
  pressured: { coh: 0.55, dis: 35, sup: 45 }, breached: { coh: 30, dis: 70 }, leak: 0.3, reform: 2,
};
// v1.8 attack patterns: how an attack's damage is spread. The damage of one hit cannot kill more
// bodies than its pattern reaches: a lance thrust kills one man however hard it strikes, a fireball
// kills as many as stand in the blast. Dense patterns reach more bodies in a dense formation and
// fewer among large creatures (each fills more of the blast). Damage beyond what the pattern can
// reach is wasted: small creatures survive through numbers, large ones through durability.
export const PATTERNS = {
  single:  { cap: 2, label: 'Single target', desc: 'One body per blow (an attack in the formula is a short exchange, at most two): precise, wasted on the small.' },
  cleave:  { cap: 4, label: 'Cleave', desc: 'The body struck and those beside it.' },
  trample: { cap: null, label: 'Trample', desc: 'A charging mass rides down as many as four times its mass.' },
  cone:    { cap: 8, dense: true, label: 'Cone', desc: 'Breath and sweeping magic: a widening wedge of the line.' },
  area:    { cap: 12, dense: true, label: 'Area', desc: 'Explosions and shot: everyone in the blast.' },
  line:    { cap: 6, dense: true, label: 'Line', desc: 'Beams and penetrating shot: a file of bodies.' },
  chain:   { cap: 4, label: 'Chain', desc: 'An effect that jumps between bodies, dense or not.' },
};
export const DENSITY = { line: 1, shield_wall: 1.2, pike: 1.25, loose: 0.6, wedge: 1.1, square: 1.3, skirmish: 0.5, dispersed: 0.6 };
export const patternOf = (atk) => atk.pattern || (atk.area ? 'area' : 'single');
// Bodies one hit of this pattern can reach in a target of profile T standing in formation TF.
export function reachCap(atk, T, TF, charger = null) {
  const pat = charger ? 'trample' : patternOf(atk), D = PATTERNS[pat];
  let cap = pat === 'trample' ? Math.max(2, Math.round(4 * (charger.mass ?? 3))) : D.cap;
  if (D.dense) cap *= (DENSITY[TF?.key] ?? 1) / width(T);
  return Math.max(D.dense ? 0.5 : 1, cap);
}
export const SECTION_STATES = {
  secure: 'Secure: the line holds and protects the support line.',
  contested: 'Contested: both sides are fighting at full effect.',
  pressured: 'Pressured: order is failing and the section is exposed.',
  breached: 'Breached: enemies are reaching the support line behind it.',
  collapsed: 'Collapsed: the survivors have fled or fallen back to reform.',
};
const groundSpeed = (P, terrain) => { const c = CAV_TERRAIN[terrain] ?? 1; return P.mounted ? c : (1 + c) / 2; };
const massOf = (P) => P.mass ?? ({ standard: 1, large: 3, monstrous: 7, colossal: 14 }[P.size] || 1);
// How hard a body of P strikes when it charges over this ground.
export const impetus = (P, terrain) => massOf(P) * (P.run ?? 0.35) * groundSpeed(P, terrain) * PRESS.impetusK;
// How ready a section is: pressure takes the edge off its bracing and its blows.
const readiness = (C, i) => (i == null || !C.sup ? 1 : (1 - PRESS.supBrace * C.sup[i] / 100) * (1 - C.dis[i] / 100));
// What a group sets against an impact: braced reach, and the mass of the line.
export function resistance(g, TF, C, i) {
  const n = count(g);
  if (!n) return 0;
  const brace = g.reduce((s, t) => s + (t.f.P.brace || 0) * Math.sqrt(t.f.P.reach || 1) * t.n, 0) / n * (TF?.brace || 1) * readiness(C, i);
  const mass = g.reduce((s, t) => s + massOf(t.f.P) * t.n, 0) / n;
  return PRESS.braceK * brace + PRESS.massK * mass;
}
export function sectionState(C, i, manned = true, engaged = true) {
  if (C.broken[i]) return 'collapsed';
  if (!manned) return 'secure';
  const B = PRESS.breached, Q = PRESS.pressured;
  if (C.coh[i] <= B.coh || C.dis[i] >= B.dis) return 'breached';
  if (C.coh[i] < Q.coh * C.max || C.dis[i] >= Q.dis || C.sup[i] >= Q.sup) return 'pressured';
  return engaged ? 'contested' : 'secure';
}
const PHYS = { piercing: 1, slashing: 1, blunt: 1 };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const width = (P) => BATTLE.width[P.size] || 1;
const integrity = (P) => BATTLE.integrity[P.size] || 100;
const sideName = (X) => (X === 'att' ? 'the attackers' : 'the defenders');
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const note = (b, t) => { if (!b.notes.includes(t)) { b.notes.push(t); (b.log ||= []).push({ r: b.round || 0, t }); if (b.log.length > 60) b.log.shift(); } };

// Damage per attack of profile `atk` against one individual of profile T, before N, A and modifiers.
const memo = new Map();
export function hitValue(atk, T, ranged = false, radiant = false) {
  const key = `${atk.B}|${atk.acc}|${atk.pen}|${atk.del}|${JSON.stringify(atk.ch)}|${T.label}|${ranged}|${radiant}`;
  let v = memo.get(key);
  if (v != null) return v;
  const H = clamp(atk.acc - (T.evasion || 0) + (T.size !== 'standard' ? BATTLE.largeHit : 0), BATTLE.hitMin, BATTLE.hitMax);
  const scale = radiant ? 1 - BATTLE.radiant : 1;
  let sum = 0;
  for (const [ch, share] of Object.entries(atk.ch)) {
    let m = share * scale;
    if (PHYS[ch]) m *= 1 - (T.armour || 0) * (1 - (atk.pen || 0));
    m *= T.res?.[ch] ?? 1;
    sum += m;
  }
  if (radiant) sum += BATTLE.radiant * (T.res?.radiant ?? 1);
  if (ranged && atk.del === 'projectile') sum *= 1 - (T.shield || 0);
  v = atk.B * H * sum;
  memo.set(key, v);
  return v;
}

// The formations of one side: living archetypes, the raised dead and the batteries.
function sideForms(state, armies, s) {
  const n = {}, by = {};
  for (const a of armies) { syncMix(state, a); for (const [k, v] of Object.entries(a.mix)) if (v > 0) { n[k] = (n[k] || 0) + v; if (!by[k] || v > by[k].v) by[k] = { v, civ: a.civ }; } }
  // ASP-6: each formation fights in the regimental pattern of the realm that fields most of it
  const forms = Object.keys(n).sort().map(k => ({ k, n: n[k], P: state.civs[by[k].civ] ? profileFor(state.civs[by[k].civ], k) : UNITS[k], q: s.q }));
  if (s.dead > 0) forms.push({ k: 'dead', n: s.dead, P: profileOf('dead'), q: 1 });
  const anyFront = forms.some(f => f.P.role === 'front');
  for (const f of forms) f.front = anyFront ? f.P.role === 'front' : true; // no line: the bowmen stand in it
  if (s.guns > 0) forms.push({ k: 'guns', n: s.guns, P: profileOf('guns'), q: 1, front: false, guns: true });
  return forms;
}

// Deployment: three sections of a third of the frontage each; horse to the wings, foot to the centre.
// `hold`: the share of the front line doctrine keeps back as a reserve (v1.8).
export function deploy(forms, F, broken = [false, false, false], hold = 0) {
  const room = SECTIONS.map((_, i) => (broken[i] ? 0 : F / 3));
  const sec = [[], [], []];
  const put = (f, i, w) => {
    const x = Math.min(room[i], w);
    if (x <= 0) return 0;
    room[i] -= x;
    const e = sec[i].find(g => g.f === f);
    if (e) e.n += x / width(f.P); else sec[i].push({ f, n: x / width(f.P) });
    return x;
  };
  let reserve = 0, need = 0;
  const front = forms.filter(f => f.front);
  for (const f of [...front.filter(f => f.P.wings), ...front.filter(f => !f.P.wings)]) {
    let w = f.n * width(f.P);
    need += w;
    const kept = w * hold;
    w -= kept; reserve += kept;
    if (f.P.wings) { w -= put(f, 0, w / 2); w -= put(f, 2, w); w -= put(f, 0, w); w -= put(f, 1, w); }
    else { w -= put(f, 1, w); const h = w / 2; w -= put(f, 0, h); w -= put(f, 2, w); w -= put(f, 0, w); }
    reserve += w;
  }
  return { sec, reserve, need, support: forms.filter(f => !f.front) };
}

const count = (g) => g.reduce((s, x) => s + x.n, 0);

// Spread `raw` (damage before the target's defences, per unit of hitValue) over a target group.
// The same attack split by channel: what reached the target and what its defences turned aside,
// per unit of hit chance and base damage (for the inspector's damage breakdown).
const splitMemo = new Map();
export function channelSplit(atk, T, ranged = false, radiant = false) {
  const key = `${atk.B}|${atk.acc}|${atk.pen}|${atk.del}|${JSON.stringify(atk.ch)}|${T.label}|${ranged}|${radiant}`;
  let v = splitMemo.get(key);
  if (v) return v;
  const H = clamp(atk.acc - (T.evasion || 0) + (T.size !== 'standard' ? BATTLE.largeHit : 0), BATTLE.hitMin, BATTLE.hitMax);
  const scale = radiant ? 1 - BATTLE.radiant : 1;
  const shield = ranged && atk.del === 'projectile' ? 1 - (T.shield || 0) : 1;
  const post = {}, res = {};
  const chans = Object.entries(atk.ch).map(([c, sh]) => [c, sh * scale]);
  if (radiant) chans.push(['radiant', BATTLE.radiant]);
  for (const [c, sh] of chans) {
    const pre = atk.B * H * sh;
    let m = sh;
    if (PHYS[c]) m *= 1 - (T.armour || 0) * (1 - (atk.pen || 0));
    m *= T.res?.[c] ?? 1;
    const got = atk.B * H * m * shield;
    post[c] = (post[c] || 0) + got;
    res[c] = (res[c] || 0) + Math.max(0, pre - got);
  }
  v = { post, res };
  splitMemo.set(key, v);
  return v;
}

// A profile as it stands in a formation: shield walls and skirmish lines change its defences.
const formedCache = new Map();
function formed(P, TF) {
  if (!TF || (!TF.shield && !TF.evasion)) return P;
  const key = `${P.label}|${TF.label}`;
  let v = formedCache.get(key);
  if (!v) { v = { ...P, label: key, shield: Math.min(0.9, (P.shield || 0) + (TF.shield || 0)), evasion: (P.evasion || 0) + (TF.evasion || 0) }; formedCache.set(key, v); }
  return v;
}
// o: { TF the target's formation, flank (struck in the flank), shatter (cohesion weight of the blows) }
function strike(dmg, secLoss, Y, group, i, atk, ranged, radiant, raw, mul, brace, vsMen, o = {}) {
  const tot = count(group);
  if (tot <= 0) return;
  const TF = o.TF || FORMATIONS.line;
  for (const t of group) {
    const T = conditioned(formed(t.f.P, TF), o.cond);
    const why = eligible(atk, T, o);
    if (why) { if (o.blocked) o.blocked[why] = (o.blocked[why] || 0) + 1; continue; }
    let v = raw * (t.n / tot) * hitValue(atk, T, ranged, radiant);
    if (!ranged && T.size !== 'standard') v *= 1 + brace;
    if (vsMen && t.f.k !== 'dead') v *= vsMen;
    if (atk.area) v *= TF.areaTaken || 1;
    if (!ranged) v *= TF.meleeTaken || 1;
    if (o.flank) v *= TF.flankTaken || 1;
    v *= TF.taken || 1;
    let kills = v * mul / integrity(T);
    // the pattern caps the bodies one hit can reach: the rest of the blow is wasted
    const hit = clamp(atk.acc - (T.evasion || 0) + (T.size !== 'standard' ? BATTLE.largeHit : 0), BATTLE.hitMin, BATTLE.hitMax);
    const most = raw * (t.n / tot) * hit * reachCap(atk, T, TF, o.charger);
    if (kills > most) { if (o.tel) { const tw = o.tel[Y === 'att' ? 'def' : 'att']; tw.wasted = (tw.wasted || 0) + (kills - most) * integrity(T); } kills = most; }
    dmg[Y][t.f.k] = (dmg[Y][t.f.k] || 0) + kills;
    if (o.tel) { // telemetry for the inspector: damage by channel, resisted and absorbed
      const hv = hitValue(atk, T, ranged, radiant);
      const f = hv > 0 ? v * mul / hv : 0;
      const sp = channelSplit(atk, T, ranged, radiant);
      const X = Y === 'att' ? 'def' : 'att';
      const tx = o.tel[X], ty = o.tel[Y];
      for (const c in sp.post) { tx.ch[c] = (tx.ch[c] || 0) + f * sp.post[c]; ty.taken[c] = (ty.taken[c] || 0) + f * sp.post[c]; ty.res[c] = (ty.res[c] || 0) + f * sp.res[c]; }
      if (o.absorb > 0) ty.absorbed += kills * integrity(T) * o.absorb / (1 - o.absorb);
      if (o.from) { const fx = tx.forms[o.from] ||= { dealt: 0, kills: 0, taken: 0, target: null }; fx.dealt += kills * integrity(T); fx.kills += kills; if (o.target) fx.target = o.target; }
      const fy = ty.forms[t.f.k] ||= { dealt: 0, kills: 0, taken: 0, target: null }; fy.taken += kills;
    }
    if (i != null) secLoss[Y][i] += kills * (o.shatter || 1);
    if (ranged && i != null && o.sup) o.sup[Y][i] += kills * (atk.area ? 1.5 : 1);
    if (i != null && o.got) { const g = o.got[Y][i]; for (const [c, sh] of Object.entries(atk.ch)) g[c] = (g[c] || 0) + kills * integrity(T) * sh; }
  }
}

// Fight one day of rounds. `ctx`: { p, arm, S, mod: {att, def}, rnd, taken, gunMul, consecrate }.
// Returns the day's losses by side and kind; casualties are applied to the armies.
export function fightRounds(state, b, ctx) {
  const { p, arm, S } = ctx;
  const F = WAR.frontage[p.terrain];
  const cav = CAV_TERRAIN[p.terrain] ?? 1;
  b.round ||= 0;
  if (!b.sec) {
    b.sec = {};
    for (const X of ['att', 'def']) {
      const men = arm[X].reduce((s, a) => s + a.men, 0);
      const exp = men ? arm[X].reduce((s, a) => s + a.exp * a.men, 0) / men : 50;
      const c = Math.round(BATTLE.cohBase + BATTLE.cohExp * exp + (ctx.cmd?.[X]?.coh || 0));
      b.sec[X] = { coh: [c, c, c], max: c, broken: [false, false, false] };
    }
  }
  for (const X of ['att', 'def']) {
    const C = b.sec[X];
    C.stam ||= [100, 100, 100]; C.form ||= ['line', 'line', 'line']; C.sform ||= 'line';
    C.sup ||= [0, 0, 0]; C.dis ||= [0, 0, 0]; C.state ||= ['secure', 'secure', 'secure']; C.reform ||= [0, 0, 0];
    if (b.day > 0) C.stam = C.stam.map(v => Math.min(100, v + BATTLE.stamNight)); // the night's rest
  }
  const cmd = ctx.cmd || { att: {}, def: {} };
  // detection at the start of the battle (ATR-01)
  if (!b.det) {
    b.det = {}; b.detScore = {};
    const holder = b.mover === 'att' ? 'def' : 'att';
    for (const X of ['att', 'def']) {
      const Y = X === 'att' ? 'def' : 'att';
      const prepared = Y === holder && arm[Y].some(a => a.plan === 'hold');
      b.detScore[X] = detectionScore(state, b, X, arm[X], arm[Y], p.terrain, prepared);
      b.det[X] = b.day === 0 ? detectionState(b.detScore[X]) : 'identified';
    }
    b.det0 = { ...b.det };
    for (const X of ['att', 'def']) {
      const Y = X === 'att' ? 'def' : 'att';
      if (b.det[X] === 'undetected') note(b, `${cap(sideName(Y))} lay hidden in the ${TERRAIN[p.terrain].label.toLowerCase()}: ${sideName(X)} marched into an ambush.`);
      else if (b.det[X] !== 'identified') note(b, `${cap(sideName(X))}' scouts had only ${b.det[X] === 'located' ? 'located' : 'suspected'} the enemy when the battle began.`);
    }
  }
  b.cond ||= { att: initConditions(p), def: initConditions(p) };
  b.school ||= {};
  const blocked = { att: {}, def: {} };
  // doctrine (v1.8): the reserve held back, and where a breakthrough goes
  const civOf = (X) => state.civs[arm[X][0]?.civ];
  const hold = { att: reserveShare(civOf('att')), def: reserveShare(civOf('def')) };
  const aimFor = { att: targetOf(civOf('att')), def: targetOf(civOf('def')) };
  if (b.day === 0 && !b.holdTold) { b.holdTold = 1; for (const X of ['att', 'def']) if (hold[X] > 0) note(b, `${cap(sideName(X))} held ${Math.round(hold[X] * 100)}% of the line back in reserve, by doctrine.`); }
  b.cmdNames = { att: cmd.att?.name || null, def: cmd.def?.name || null };
  b.frac.u ||= { att: {}, def: {} };
  const lost = { att: { men: 0, dead: 0 }, def: { men: 0, dead: 0 } };
  for (let r = 0; r < BATTLE.rounds; r++) {
    const opening = b.day === 0 && r < BATTLE.approach;
    const chargeRound = b.day === 0 && r === BATTLE.approach - 1;
    const ammo = b.round < BATTLE.ammoRounds ? 1 : BATTLE.ammoAfter;
    // orders given under fire take effect once the command delay has passed
    for (const X of ['att', 'def']) {
      let took = null;
      for (const a of arm[X]) if (a.planOrder && a.planOrder.due <= b.round) { a.plan = a.planOrder.plan; a.planOrder = null; took = a.plan; }
      if (took) {
        ctx.refresh?.();
        if (!cmd[X].freeChange) b.sec[X].coh = b.sec[X].coh.map(v => Math.max(0, v - COMMAND.roleChange));
        note(b, `${cap(sideName(X))} took up the new plan (${WAR.plans[took].label.toLowerCase()}) after the command delay.`);
      }
    }
    const stats = {}, forms = {}, D = {};
    for (const X of ['att', 'def']) {
      stats[X] = r === 0 ? S[X] : ctx.stats(arm[X]);
      forms[X] = sideForms(state, arm[X], stats[X]);
      D[X] = deploy(forms[X], F, b.sec[X].broken, hold[X]);
    }
    if (r === 0) for (const X of ['att', 'def']) {
      const Y = X === 'att' ? 'def' : 'att', C = b.sec[X];
      const fy = forms[Y].filter(f => !f.guns), ny = Math.max(1, fy.reduce((s, f) => s + f.n, 0));
      const foe = {
        mounted: fy.reduce((s, f) => s + (f.P.mounted ? f.n : 0), 0) / ny,
        ranged: fy.reduce((s, f) => s + (f.P.ranged ? f.n : 0), 0) / ny,
        area: (fy.reduce((s, f) => s + (f.P.ranged?.area ? f.n : 0), 0) + 50 * forms[Y].filter(f => f.guns).reduce((s, f) => s + f.n, 0)) / ny,
      };
      const civ = state.civs[arm[X][0]?.civ];
      const chosen = [];
      for (let i = 0; i < 3; i++) {
        const nf = civ ? chooseFormation(civ, D[X].sec[i], foe, stats[X].plan, !!cmd[X].reads) : 'line';
        if (nf !== C.form[i] && b.day > 0 && !cmd[X].freeChange) C.coh[i] = Math.max(0, C.coh[i] - COMMAND.roleChange);
        C.form[i] = nf;
        if (nf !== 'line' && D[X].sec[i].length) chosen.push(`${SECTIONS[i]} ${FORMATIONS[nf].label.toLowerCase()}`);
      }
      C.sform = civ ? chooseFormation(civ, D[X].support.filter(f => !f.guns).map(f => ({ f, n: f.n })), foe, stats[X].plan, !!cmd[X].reads, true) : 'line';
      if (b.day === 0) {
        C.str0 = D[X].sec.map(count);
        if (chosen.length) note(b, `${cap(sideName(X))}${cmd[X].name ? ` under ${cmd[X].name}` : ''} formed up: ${chosen.join(', ')}.`);
      }
    }
    if (r === 0 && b.day === 0) for (const X of ['att', 'def']) if (D[X].need > F) note(b, `${p.name}'s ${TERRAIN[p.terrain].label.toLowerCase()} limited the front to ${F.toLocaleString('en')}: reserves waited their turn.`);
    // concealment holds through the approach; contact strips it
    const seen = { att: opening ? b.det.att : 'identified', def: opening ? b.det.def : 'identified' };
    if (b.day === 0 && r === BATTLE.approach) for (const X of ['att', 'def']) {
      if (b.det[X] === 'undetected') { b.sec[X].coh = b.sec[X].coh.map(v => Math.max(0, v - DETECT.surprise)); b.det[X === 'att' ? 'def' : 'att'] ||= 'identified'; b.exposed = X === 'att' ? 'def' : 'att'; }
      b.det[X] = 'identified';
    }
    const dmg = { att: {}, def: {} }, secLoss = { att: [0, 0, 0], def: [0, 0, 0] };
    const tel = { att: { ch: {}, taken: {}, res: {}, absorbed: 0, forms: {} }, def: { ch: {}, taken: {}, res: {}, absorbed: 0, forms: {} } };
    const flanked = { att: [false, false, false], def: [false, false, false] };
    const supHit = { att: [0, 0, 0], def: [0, 0, 0] }, shock = { att: [0, 0, 0], def: [0, 0, 0] };
    const got = { att: [{}, {}, {}], def: [{}, {}, {}] };
    // conditions at work: fire burns, and battle mages choose the school that suits the enemy line
    for (const Y of ['att', 'def']) for (let i = 0; i < 3; i++) if (b.cond[Y][i].burning) {
      for (const t of D[Y].sec[i]) dmg[Y][t.f.k] = (dmg[Y][t.f.k] || 0) + t.n * COND.burn.kill;
      b.sec[Y].coh[i] = Math.max(0, b.sec[Y].coh[i] - COND.burn.coh);
    }
    for (const X of ['att', 'def']) {
      const mages = forms[X].find(f => f.k === 'battle_mages');
      if (!mages) continue;
      const Y = X === 'att' ? 'def' : 'att', civ = state.civs[arm[X][0]?.civ];
      const fy = forms[Y].filter(f => !f.guns && f.front).sort((a, c) => c.n - a.n)[0] || forms[Y].filter(f => !f.guns)[0];
      if (!fy) continue;
      const armour = fy.P.armour || 0;
      const k = chooseSchool(civ, b.cond[Y].filter((_, i) => D[Y].sec[i].length), armour, (ch, c) => hitValue({ ...mages.P.ranged, ch }, conditioned(fy.P, c), true));
      if (k !== b.school[X]) { if (b.school[X] || k !== 'fire') note(b, `${cap(sideName(X))}' battle mages turned to ${SCHOOLS[k].label.toLowerCase()} magic${k === 'storm' && b.cond[Y].some(c => c.wet) ? ' against the wet line' : k === 'frost' && b.cond[Y].some(c => c.wet || c.chilled) ? ' to freeze the enemy line' : k === 'acid' ? ' against heavy armour' : ''}.`); b.school[X] = k; }
    }
    for (const X of ['att', 'def']) {
      const Y = X === 'att' ? 'def' : 'att';
      const dy = D[Y];
      const mul = ctx.mod[X] * ctx.rnd[X] * ctx.taken[Y] * (cmd[X].dmg || 1)
        * (opening && seen[Y] === 'undetected' ? DETECT.ambush : 1) * (b.day === 0 && b.exposed === Y ? DETECT.exposed : 1);
      const radiant = !!ctx.consecrate[X];
      const vsMen = ctx.consecrate[X] ? WAR.plans.consecrate.vsMen : 0;
      const barrier = Math.min(BATTLE.barrierCap, (forms[Y].reduce((s, f) => s + (f.P.barrier || 0) * f.n, 0)) / Math.max(1, forms[Y].filter(f => !f.guns).reduce((s, f) => s + f.n, 0)));
      const yFront = dy.sec.some(g => g.length);
      // where section i of X strikes: its opposite; through a broken section into the support line;
      // past an empty one into the flank of the next
      const aim = (i) => {
        if (dy.sec[i].length) return { g: dy.sec[i], i, flank: false, exposed: dy.sec[i].length && (b.sec[Y].broken[i - 1] || b.sec[Y].broken[i + 1]) };
        if (b.sec[Y].broken[i] && aimFor[X] !== 'flank' && dy.support.some(f => !f.guns)) return { g: dy.support.filter(f => !f.guns).map(f => ({ f, n: f.n })), i: null, flank: false, through: true };
        const next = [i - 1, i + 1, 1].filter(j => j >= 0 && j < 3 && dy.sec[j].length).sort((a, c) => count(dy.sec[c]) - count(dy.sec[a]))[0];
        if (next != null) { if (b.sec[Y].broken[i] && aimFor[X] === 'flank') note(b, `${cap(sideName(X))} turned through the broken ${SECTIONS[i]} to roll up the enemy line, by doctrine.`); return { g: dy.sec[next], i: next, flank: true }; }
        const rest = dy.support.filter(f => !f.guns).map(f => ({ f, n: f.n }));
        return rest.length ? { g: rest, i: null, flank: false } : null;
      };
      for (let i = 0; i < 3; i++) {
        const mine = D[X].sec[i];
        if (!mine.length) continue;
        const tgt = aim(i);
        if (!tgt) continue;
        if (tgt.through) note(b, `${cap(sideName(X))} broke through the enemy ${SECTIONS[i]} into the support line.`);
        if (tgt.flank && tgt.i != null) flanked[Y][tgt.i] = true;
        const AF = FORMATIONS[b.sec[X].form[i]] || FORMATIONS.line;
        const TF = FORMATIONS[tgt.i != null ? b.sec[Y].form[tgt.i] : b.sec[Y].sform] || FORMATIONS.line;
        const stamF = BATTLE.stamFloor + (1 - BATTLE.stamFloor) * b.sec[X].stam[i] / 100;
        const CX = b.sec[X], CY = b.sec[Y];
        // pressure on this section takes the edge off its blows
        const pressF = (1 - PRESS.supOut * CX.sup[i] / 100) * (1 - PRESS.disOut * CX.dis[i] / 100) * (b.cond[X][i].chilled ? COND.chill.out : 1);
        const o = { TF, flank: !!(tgt.flank || tgt.exposed), shatter: AF.shatter, seen: seen[X], blocked: blocked[X], tel, sup: supHit, got, cond: tgt.i != null ? b.cond[Y][tgt.i] : null, target: tgt.i != null ? `enemy ${SECTIONS[tgt.i]}${tgt.flank ? ' (flank)' : ''}` : 'enemy support line' };
        if (tgt.flank && tgt.i != null) shock[Y][tgt.i] += PRESS.flankDis;
        // a breached section lets part of the blows through to the support line behind it
        const behind = tgt.i != null && CY.state[tgt.i] === 'breached' ? dy.support.filter(f => !f.guns).map(f => ({ f, n: f.n })) : [];
        const leak = behind.length ? PRESS.leak : 0;
        if (leak) note(b, `${cap(sideName(X))} pushed through the breached ${SECTIONS[tgt.i]} and reached the support line.`);
        for (const { f, n } of mine) {
          const P = f.P;
          if (f.guns) continue;
          let charging = null, atk = P.melee, ranged = false, A = 1, m = mul * f.q * stamF * (AF.out || 1) * pressF;
          if (opening) {
            if (P.ranged) { atk = P.ranged; ranged = true; A = BATTLE.volleys; }
            else if (chargeRound && P.charge) {
              charging = P;
              // the charge: impetus against resistance (both worn by pressure)
              const M = impetus(P, p.terrain) * (1 - CX.dis[i] / 100);
              const R = resistance(tgt.g, TF, CY, tgt.i);
              const I = M + R > 0 ? M / (M + R) : 0;
              m *= 1 + BATTLE.chargeMul * (M / PRESS.ref) * I * (TF.chargeTaken || 1);
              const share = Math.min(1, n * width(P) / Math.max(1, tgt.g.reduce((s, t) => s + t.n * width(t.f.P), 0)));
              if (tgt.i != null) shock[Y][tgt.i] += PRESS.shock * I * Math.min(2, M / PRESS.ref) * share;
              const supd = tgt.i != null ? CY.sup[tgt.i] : 0;
              if (I < PRESS.failAt) {
                shock[X][i] += PRESS.recoil * (PRESS.failAt - I) / PRESS.failAt;
                note(b, `${cap(sideName(X))}' ${P.label.toLowerCase()} charged the ${tgt.i != null ? SECTIONS[tgt.i] : 'line'} and the charge broke on braced reach (impact ${Math.round(I * 100)}%).`);
              } else note(b, `${cap(sideName(X))}' ${P.label.toLowerCase()} charged and broke into the enemy ${tgt.i != null ? SECTIONS[tgt.i] : 'line'} (impact ${Math.round(I * 100)}%${supd >= 20 ? `; the defenders were suppressed, their bracing ${Math.round(PRESS.supBrace * supd)}% weaker` : ''}).`);
              // braced reach meets the charge: the longer weapon strikes first
              for (const t of tgt.g) if (t.f.P.brace && t.f.P.melee) {
                const adv = clamp(Math.sqrt((t.f.P.reach || 1) / (P.reach || 1)), PRESS.reach[0], PRESS.reach[1]);
                strike(dmg, secLoss, X, [{ f, n }], i, t.f.P.melee, false, !!ctx.consecrate[Y], t.n * BATTLE.contact * t.f.P.brace * (TF.brace || 1) * adv * readiness(CY, tgt.i), ctx.mod[Y] * ctx.rnd[Y] * ctx.taken[X] * t.f.q * (cmd[Y].dmg || 1), 0, 0, { TF: AF, seen: seen[Y] });
              }
            } else continue;
          }
          if (!atk) continue;
          if (!ranged && P.mounted) m *= 1 - BATTLE.closeHorse * (1 - cav);
          if (!ranged) m *= AF.meleeOut || 1;
          if (tgt.flank) m *= P.mounted ? BATTLE.flankHorse : BATTLE.flank;
          if (tgt.exposed) m *= BATTLE.exposed;
          if (ranged) m *= 1 - barrier;
          const braceOut = ranged ? 0 : (P.brace || 0) * (AF.brace || 1) * readiness(CX, i);
          strike(dmg, secLoss, Y, tgt.g, tgt.i, atk, ranged, radiant, n * BATTLE.contact * A * (1 - leak), m, braceOut, vsMen, { ...o, from: f.k, absorb: ranged ? barrier : 0, charger: charging });
          if (leak) strike(dmg, secLoss, Y, behind, null, atk, ranged, radiant, n * BATTLE.contact * A * leak, m, braceOut, vsMen, { ...o, TF: FORMATIONS[CY.sform] || FORMATIONS.line, flank: false, cond: null, from: f.k, target: 'enemy support line (breach)', absorb: ranged ? barrier : 0 });
        }
      }
      // the support line shoots at the enemy front (or, with no front left, at whatever stands)
      const targets = yFront ? dy.sec.flatMap((g, i) => g.map(t => ({ ...t, i }))) : forms[Y].filter(f => !f.guns).map(f => ({ f, n: f.n, i: null }));
      if (targets.length) for (const f of D[X].support) {
        const P = f.k === 'battle_mages' && b.school[X] ? { ...f.P, ranged: { ...f.P.ranged, ch: SCHOOLS[b.school[X]].ch } } : f.P;
        if (!P.ranged) continue;
        let raw, m;
        if (f.guns) { raw = f.n * ctx.gunMul[X]; m = ctx.rnd[X] * ctx.taken[Y]; }
        else { raw = f.n * BATTLE.contact * BATTLE.volleys * ammo; m = mul * f.q * (1 - barrier); }
        // spread by section so cohesion feels the fire
        const tot = count(targets);
        for (let i = 0; i < 3; i++) {
          const g = targets.filter(t => t.i === i);
          if (g.length) strike(dmg, secLoss, Y, g, i, P.ranged, true, radiant, raw * count(g) / tot, m, 0, vsMen, { TF: FORMATIONS[b.sec[Y].form[i]], seen: seen[X], blocked: blocked[X], tel, sup: supHit, got, cond: b.cond[Y][i], from: f.k, target: 'the enemy front', absorb: f.guns ? 0 : barrier });
        }
        const loose = targets.filter(t => t.i == null);
        if (loose.length) strike(dmg, secLoss, Y, loose, null, P.ranged, true, radiant, raw * count(loose) / tot, m, 0, vsMen, { TF: FORMATIONS[b.sec[Y].sform], seen: seen[X], blocked: blocked[X], tel, from: f.k, target: 'whatever stands', absorb: f.guns ? 0 : barrier });
      }
    }
    // commit the round simultaneously
    for (const Y of ['att', 'def']) {
      for (const [k, v] of Object.entries(dmg[Y])) {
        const exact = v + (b.frac.u[Y][k] || 0);
        const kind = k === 'dead' ? 'dead' : 'men';
        let n = Math.floor(exact);
        b.frac.u[Y][k] = Math.round((exact - n) * 1000) / 1000;
        if (n <= 0) continue;
        n = kind === 'dead' ? applyDead(state, arm[Y], n) : killUnit(state, arm[Y], k, n);
        lost[Y][kind] += n;
        b.lost[Y][kind] += n;
      }
    }
    // cohesion: losses wear it down, reserves restore it, broken sections open the line
    for (const Y of ['att', 'def']) {
      const C = b.sec[Y], d = D[Y];
      // fresh reserves only: soldiers of a broken section rally behind the line, they do not refill it
      const fresh = C.broken.some(x => x) ? deploy(forms[Y], F, undefined, hold[Y]).reserve : d.reserve;
      for (let i = 0; i < 3; i++) {
        const n = count(d.sec[i]);
        if (C.broken[i]) {
          // reserves need time to march up and form a new line
          if (fresh >= F / 6) {
            if (!C.reform[i]) { C.reform[i] = PRESS.reform; note(b, `${cap(sideName(Y))}' reserves march up to the ${SECTIONS[i]}.`); }
            else if (--C.reform[i] <= 0) { C.reform[i] = 0; C.broken[i] = false; C.coh[i] = Math.min(C.max, BATTLE.cohReform); C.dis[i] = 20; C.sup[i] = 0; C.state[i] = 'pressured'; note(b, `${cap(sideName(Y))}' reserves closed the gap in the ${SECTIONS[i]}.`); }
          } else C.reform[i] = 0;
          continue;
        }
        // pressure: suppression from missiles, disorder from shock (both fade unless kept up)
        if (n) {
          C.sup[i] = Math.round(Math.min(100, C.sup[i] * PRESS.supDecay + PRESS.supK * supHit[Y][i] / n) * 10) / 10;
          C.dis[i] = Math.round(Math.min(100, C.dis[i] * PRESS.disDecay + shock[Y][i]) * 10) / 10;
          (C.supMax ||= [0, 0, 0])[i] = Math.max(C.supMax[i], C.sup[i]);
        }
        if (!n) continue;
        const mindless = d.sec[i].reduce((s, t) => s + (t.f.P.mindless ? t.n : 0), 0) / n;
        let loss = BATTLE.cohLoss * secLoss[Y][i] / n * (1 - BATTLE.mindless * mindless) * (FORMATIONS[C.form[i]]?.cohLoss || 1);
        if (flanked[Y][i]) loss += 1;
        loss *= 1 + PRESS.disCoh * C.dis[i] / 100;
        if (C.str0?.[i] > 0 && n / C.str0[i] < BATTLE.depleted) loss *= BATTLE.depletedLoss;
        // stamina: melee wears it down (the dead never tire); fresh reserves rotate into the line
        const drain = (opening ? BATTLE.stamOpen : BATTLE.stamMelee) * (cmd[Y].fatigue || 1) * (1 - mindless);
        C.stam[i] = Math.max(0, C.stam[i] - drain);
        if (fresh > 0) C.stam[i] = Math.min(100, C.stam[i] + BATTLE.stamRotate * Math.min(1, fresh / (F / 3)));
        C.stam[i] = Math.round(C.stam[i] * 10) / 10;
        C.coh[i] = Math.max(0, C.coh[i] - Math.min(BATTLE.cohRoundCap, loss));
        if (fresh > 0) C.coh[i] = Math.min(C.max, C.coh[i] + BATTLE.cohRefill * Math.min(1, fresh / (F / 3)));
        C.coh[i] = Math.round(C.coh[i] * 10) / 10;
        if (C.coh[i] <= BATTLE.cohBreak && SECTIONS.some((_, j) => j !== i && !C.broken[j] && count(d.sec[j]))) {
          C.broken[i] = true;
          b.morale[Y] = Math.max(0, Math.round((b.morale[Y] - BATTLE.breakShock * (cmd[Y].shock ?? 1)) * 10) / 10);
          note(b, `The ${SECTIONS[i]} of ${sideName(Y)} broke (cohesion ${Math.round(C.coh[i])}); the line was flanked.`);
        }
      }
      // conditions: what this round's blows did to each section, and fire spreading through woods
      for (let i = 0; i < 3; i++) {
        const c = b.cond[Y][i], n = count(d.sec[i]);
        if (!n) continue;
        const armour = d.sec[i].reduce((s, t) => s + (t.f.P.armour || 0) * t.n, 0) / n;
        const fresh = !c.burning;
        for (const line of afterRound(c, got[Y][i], n * 100, armour, p.terrain)) note(b, `The ${SECTIONS[i]} of ${sideName(Y)}: ${line}.`);
        if (fresh && c.burning && p.terrain === COND.burn.spread) for (const j of [i - 1, i + 1]) {
          const cj = b.cond[Y][j];
          if (cj && !cj.burning && !cj.wet && count(d.sec[j])) { cj.burning = COND.burn.rounds - 1; note(b, `The fire spread through the trees to the ${SECTIONS[j]} of ${sideName(Y)}.`); }
        }
        c.exposed = C.state[i] === 'breached' || flanked[Y][i];
      }
      // the state of each section, derived from cohesion, order and suppression
      for (let i = 0; i < 3; i++) {
        const was = C.state[i];
        const nowS = sectionState(C, i, count(d.sec[i]) > 0, !opening);
        if (nowS !== was) {
          C.state[i] = nowS;
          if (nowS === 'breached') note(b, `The ${SECTIONS[i]} of ${sideName(Y)} is breached${C.dis[i] >= PRESS.breached.dis ? ': its order is gone' : ''}.`);
          else if (nowS === 'pressured' && (was === 'secure' || was === 'contested') && !(C.told ||= {})[`p${i}`] && (C.told[`p${i}`] = 1)) note(b, `The ${SECTIONS[i]} of ${sideName(Y)} is under pressure (cohesion ${Math.round(C.coh[i])}, disorder ${Math.round(C.dis[i])}, suppression ${Math.round(C.sup[i])}).`);
        }
      }
    }
    recordView(b, D, forms, tel, F, opening);
    b.round++;
  }
  b.dayLost = { att: lost.att.men + lost.att.dead, def: lost.def.men + lost.def.dead };
  (b.log ||= []).push({ r: b.round, t: `Day ${b.day + 1}: the attackers lost ${b.dayLost.att.toLocaleString('en')}, the defenders ${b.dayLost.def.toLocaleString('en')}.` });
  if (b.log.length > 60) b.log.shift();
  for (const X of ['att', 'def']) for (const why of Object.keys(blocked[X])) {
    if (why === 'not detected') note(b, `${cap(sideName(X))} could not strike what they had not found during the approach.`);
    else note(b, `Some of ${sideName(X)}' attacks could not be made: ${why}.`);
  }
  return lost;
}

// What the inspector shows of the last round: each formation's place, what it did and why.
function recordView(b, D, forms, tel, F, opening) {
  const r2 = (x) => Math.round(x * 10) / 10;
  b.view = { round: b.round, frontage: F };
  b.tot ||= { att: { ch: {}, res: {}, absorbed: 0 }, def: { ch: {}, res: {}, absorbed: 0 } };
  for (const X of ['att', 'def']) {
    const d = D[X], t = tel[X];
    const rows = forms[X].map(f => {
      const secN = d.sec.map(g => g.filter(x => x.f.k === f.k).reduce((s, x) => s + x.n, 0));
      const deployed = secN.reduce((s, x) => s + x, 0);
      const fx = t.forms[f.k] || { dealt: 0, kills: 0, taken: 0, target: null };
      let why;
      if (f.guns) why = fx.dealt > 0 ? 'firing at the enemy front' : 'no target in reach';
      else if (!f.front) why = fx.dealt > 0 ? 'shooting from the support line' : f.P.ranged ? 'no target it can see' : 'in the support line';
      else if (deployed < 0.5) why = 'waiting in reserve: the frontage is full';
      else if (fx.dealt > 0) why = 'fighting in the front line';
      else why = opening ? 'closing in during the approach' : 'no enemy it can strike';
      return { k: f.k, label: f.P.label, n: Math.round(f.n), size: f.P.size, line: f.guns ? 'support' : f.front ? 'front' : 'support',
        sec: secN.map(Math.round), reserve: f.front ? Math.max(0, Math.round(f.n - deployed)) : 0,
        dealt: Math.round(fx.dealt), kills: r2(fx.kills), taken: r2(fx.taken), target: fx.target, why };
    });
    const T = b.tot[X];
    for (const c in t.ch) T.ch[c] = (T.ch[c] || 0) + t.ch[c];
    for (const c in t.res) T.res[c] = (T.res[c] || 0) + t.res[c];
    T.absorbed += t.absorbed;
    T.wasted = (T.wasted || 0) + (t.wasted || 0);
    const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
    b.view[X] = { rows, reserveW: Math.round(d.reserve), dealt: round(t.ch), taken: round(t.taken), resisted: round(t.res), absorbed: Math.round(t.absorbed) };
  }
}

// The battle's momentum from the attackers' view, −100…100, from the last day's exchange and morale.
export function momentum(b) {
  const L = b.dayLost || { att: 0, def: 0 };
  const ex = L.att + L.def > 0 ? 50 * (L.def - L.att) / (L.att + L.def) : 0;
  const v = Math.round(ex + 0.5 * ((b.morale?.att || 0) - (b.morale?.def || 0)));
  return Math.max(-100, Math.min(100, v));
}
export const momentumText = (v) => (v >= 25 ? 'the attackers are winning' : v >= 8 ? 'the attackers are gaining' : v <= -25 ? 'the defenders are winning' : v <= -8 ? 'the defenders are gaining' : 'evenly poised');

// The three or four decisive factors, in plain language, from what actually happened.
export function decisiveFactors(state, b) {
  const out = [];
  const has = (re) => b.notes.some(t => re.test(t));
  const p = state.provinces[b.prov];
  for (const X of ['att', 'def']) if ((b.view?.[X]?.reserveW || 0) > 0 && (b.view?.[X]?.rows || []).some(r => r.reserve > 0)) out.push(`${cap(sideName(X))}' reserves held back by the frontage of the ${TERRAIN[p.terrain].label.toLowerCase()}`);
  if (has(/charge broke on braced reach/)) out.push('braced reach breaking a charge');
  else if (has(/charged and broke into/)) out.push(has(/defenders were suppressed|bracing \d+% weaker/) ? 'missiles suppressing a line before the charge struck it' : 'a charge breaking into the enemy line');
  if (has(/is breached/)) out.push('a breached section letting the enemy reach the support line');
  if (has(/ambush/)) out.push('an ambush before the lines met');
  if (has(/broke through/)) out.push('a broken section and an exposed support line');
  if (has(/living woods fought/)) out.push('the living woods fighting for their realm');
  if (has(/Consecration/)) out.push('consecration against the raised dead');
  if ((b.start.att.guns || b.start.def.guns) && !has(/silent/)) out.push('artillery on the field');
  if (has(/held the (hills|forest|marsh|mountains)/)) out.push('defenders holding strong ground');
  const C = b.sec;
  if (C) {
    const st = (X) => C[X].stam ? C[X].stam.reduce((s, v) => s + v, 0) / 3 : 100;
    if (Math.abs(st('att') - st('def')) >= 15) out.push(`${st('att') > st('def') ? 'the attackers' : 'the defenders'}' fresher lines`);
  }
  if (b.cmdNames && (b.cmdNames.att || b.cmdNames.def) && !(b.cmdNames.att && b.cmdNames.def)) out.push(`${b.cmdNames.att ? 'the attackers' : 'the defenders'}' commander, ${b.cmdNames.att || b.cmdNames.def}`);
  return out.slice(0, 4);
}

// Casualties by formation: the soldiers of archetype k leave the armies that hold them.
export function killUnit(state, armies, k, n) {
  const hold = armies.filter(a => (a.mix?.[k] || 0) > 0);
  const total = hold.reduce((s, a) => s + a.mix[k], 0);
  if (!total) return 0;
  n = Math.min(n, total);
  const shares = hold.map(a => Math.floor(n * a.mix[k] / total));
  let left = n - shares.reduce((s, x) => s + x, 0);
  for (let i = 0; left > 0 && i < hold.length * 2; i++) { const j = i % hold.length; if (hold[j].mix[k] - shares[j] > 0) { shares[j]++; left--; } }
  let done = 0;
  hold.forEach((a, i) => { const x = Math.min(shares[i], a.mix[k], a.men); if (x > 0) { a.mix[k] -= x; const d = killFrom(state, a, 'men', x); done += d; if (k === 'battle_mages') noteMageLoss(state.civs[a.civ], d); } });
  return done;
}
function applyDead(state, armies, n) {
  const total = armies.reduce((s, a) => s + a.dead, 0);
  n = Math.min(n, total);
  if (!n) return 0;
  const shares = armies.map(a => Math.floor(n * a.dead / total));
  let left = n - shares.reduce((s, x) => s + x, 0);
  for (let i = 0; left > 0 && i < armies.length * 2; i++) { const j = i % armies.length; if (armies[j].dead - shares[j] > 0) { shares[j]++; left--; } }
  let done = 0;
  armies.forEach((a, i) => { done += killFrom(state, a, 'dead', shares[i]); });
  return done;
}

// A readable picture of the line for the report and the later inspector.
export function lineText(b, X) {
  const C = b.sec?.[X];
  if (!C) return '';
  return SECTIONS.map((s, i) => {
    if (C.broken[i]) return `${s} broken`;
    const f = C.form?.[i] && C.form[i] !== 'line' ? `, ${FORMATIONS[C.form[i]].label.toLowerCase()}` : '';
    const st = C.stam ? `, stamina ${Math.round(C.stam[i])}` : '';
    return `${s} ${Math.round(C.coh[i])}${f}${st}`;
  }).join(' · ');
}
