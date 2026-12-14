// LEG-01 · National chronicle and civilizational legacy (GDD v1.6 ch. 12).
//
// Every realm keeps a readable national chronicle, generated from what actually happened, never
// scripted. An event enters it when it passes a significance threshold: the foundation, each first
// contact, a vocation opened, an institution founded, a war concluded, a succession crisis, a world
// crisis survived, a new age, a title of mastery. Each entry has a year, a generated title, a
// one-line summary and the ids it concerns; the player may rename it.
//
// Sustained shifts make named eras: every year is read as war, decline, learning, growth or peace,
// and when one mood holds 18 of the last 25 years a new era is named, starting where the shift began.
//
// Entries are eligibility tags, never stat rewards: they record what happened for events, titles
// and memory. The one standing reading is legitimacy, which wars won or lost in the last ten years
// support or undermine by a few points. Foreign realms remember what they witnessed: a war enters
// the chronicles of both sides, a contact those of both realms.

import { makeLocalRng, hashString } from './rng.js';
import { dateOf, totalPopulation } from './sim.js';
import { openClasses, PROFESSIONS } from './sites.js';
import { art } from './professions.js';
import { TECHS } from './data.js';

export const LEGACY = {
  max: 240,
  eraWindow: 25, eraNeed: 18,
  warMonths: 6, growth: 0.03, learning: 2,
  legitYears: 10, legitPerWar: 3, legitCap: 6,
};

const ERA_NAMES = {
  war:      ['The Iron Years', 'The Age of Banners', 'The Long War', 'The Red Years'],
  decline:  ['The Long Decline', 'The Grey Years', 'The Waning'],
  learning: ['The Age of Learning', 'The Lamplit Years', 'The Renaissance'],
  growth:   ['The Golden Age', 'The Great Growing', 'The Years of Plenty'],
  peace:    ['The Long Peace', 'The Quiet Years', 'The {realm} Peace'],
};
export const MOOD_LABEL = { war: 'war', decline: 'decline', learning: 'learning', growth: 'growth', peace: 'peace' };

const clean = (s) => String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

// record an entry; returns it
export function chronicle(state, civ, kind, title, text, ids = {}) {
  if (!civ || civ.fallen) return null;
  civ.annals ||= [];
  civ.annalSeq = (civ.annalSeq || 0) + 1;
  const e = { id: civ.annalSeq, day: state.day, kind, title, text, ids };
  civ.annals.push(e);
  if (civ.annals.length > LEGACY.max) {
    // keep the foundation and the eras; drop the oldest ordinary entry
    const i = civ.annals.findIndex(x => x.kind !== 'foundation' && x.kind !== 'era');
    civ.annals.splice(i < 0 ? 0 : i, 1);
  }
  return e;
}
export const entryTitle = (e) => e.name || e.title;

export function whyNotRename(civ, id, name) {
  if (!(civ.annals || []).some(e => e.id === id)) return 'No such entry';
  if (!clean(name)) return 'Give it a name';
  return null;
}
export function renameEntry(civ, id, name) {
  const e = civ.annals.find(x => x.id === id);
  e.name = clean(name);
  return e;
}

// the present era, if one has been named
export const currentEra = (civ) => [...(civ.annals || [])].reverse().find(e => e.kind === 'era') || null;

// legitimacy read from the chronicle: recent wars won and lost
export function legacyLegit(state, civ) {
  const since = state.day - LEGACY.legitYears * 365;
  let v = 0;
  for (const e of civ.annals || []) {
    if (e.kind !== 'war' || e.day < since) continue;
    if (e.ids.outcome === 'won') v += LEGACY.legitPerWar;
    else if (e.ids.outcome === 'lost') v -= LEGACY.legitPerWar;
  }
  return Math.max(-LEGACY.legitCap, Math.min(LEGACY.legitCap, v));
}

function founding(state, civ) {
  const e = chronicle(state, civ, 'foundation', `The Founding of ${civ.short}`, `${civ.name} is founded at ${state.provinces[civ.capital].name}${civ.ruler ? ` under ${civ.ruler}` : ''}.`, { prov: civ.capital });
  if (e) e.day = 0; // the realm began with the world
}

// first call for a realm: the foundation entry, and what it already knows is taken as seen
function init(state, civ) {
  civ.annals = [];
  founding(state, civ);
  civ.annalSeen = { civs: {}, cls: {}, wars: {} };
  scan(state, civ, false);
  civ.moods = [];
  civ.moodYear = { war: 0, pop: totalPopulation(state, civ), techs: Object.keys(civ.known).length, year: dateOf(state.day).year };
}

function scan(state, civ, emit) {
  const seen = civ.annalSeen;
  // contacts: any land of theirs the realm knows
  for (const p of state.provinces) {
    if (p.owner == null || p.owner === civ.id || !(civ.knowledge[p.id] > 0) || seen.civs[p.owner]) continue;
    seen.civs[p.owner] = state.day;
    if (!emit) continue;
    const o = state.civs[p.owner];
    const first = Object.keys(seen.civs).length === 1;
    chronicle(state, civ, 'contact', first ? `First Contact: ${o.short}` : `Contact with ${o.short}`, `${civ.short} meets ${o.name} at ${p.name}${first ? ', the first realm beyond its borders' : ''}.`, { civ: o.id, prov: p.id });
  }
  // vocations opened
  for (const k of openClasses(civ)) {
    if (seen.cls[k]) continue;
    seen.cls[k] = state.day;
    if (!emit) continue;
    const P = PROFESSIONS[k]; // CLS-01: a foundational calling is open at once; the others must now be trained
    if (P.tier === 1) chronicle(state, civ, 'vocation', `The First ${P.label}s`, `The ${P.label.toLowerCase()}'s calling is open to the people of ${civ.short}.`, { cls: k });
    else chronicle(state, civ, 'vocation', `The ${P.label}'s Art`, `${civ.short} learns what makes ${art(P.label)} ${P.label.toLowerCase()}; now someone must be trained in it.`, { cls: k });
  }
  // wars concluded
  for (const w of state.wars) {
    if (w.ended == null || seen.wars[w.id]) continue;
    const side = w.att.includes(civ.id) ? 'att' : w.def.includes(civ.id) ? 'def' : null;
    if (!side) continue;
    seen.wars[w.id] = state.day;
    if (!emit) continue;
    const foes = (side === 'att' ? w.def : w.att).map(id => state.civs[id]);
    const outcome = w.loser == null ? 'white' : (w[side].includes(w.loser) ? 'lost' : 'won');
    const foe = foes[0];
    const title = outcome === 'won' ? `Victory over ${foe.short}` : outcome === 'lost' ? `Defeat by ${foe.short}` : `The Stalemate with ${foe.short}`;
    const years = Math.max(1, Math.round((w.ended - (w.start ?? w.ended)) / 365));
    chronicle(state, civ, 'war', title, `After ${years} year${years > 1 ? 's' : ''} of war: ${w.result || 'peace'}.`, { war: w.id, civ: foe.id, outcome });
  }
}

// a year read as one mood
function moodOf(state, civ, y) {
  if (y.war >= LEGACY.warMonths) return 'war';
  const pop = totalPopulation(state, civ);
  const g = y.pop > 0 ? (pop - y.pop) / y.pop : 0;
  if (g <= -LEGACY.growth) return 'decline';
  if (Object.keys(civ.known).length - y.techs >= LEGACY.learning) return 'learning';
  if (g >= LEGACY.growth) return 'growth';
  return 'peace';
}

function eraName(state, civ, mood, year) {
  const rng = makeLocalRng(hashString(`era:${state.seed}:${civ.id}:${year}`));
  let list = ERA_NAMES[mood];
  if (mood === 'learning' && !Object.keys(civ.known).some(id => TECHS[id]?.path)) list = ['The Mortal Renaissance', ...list]; // scholarship and conventional arms
  return list[Math.floor(rng() * list.length)].replace('{realm}', civ.short);
}

function yearEnd(state, civ, atWar) {
  const y = civ.moodYear;
  const mood = moodOf(state, civ, y);
  civ.moods.push(mood);
  if (civ.moods.length > LEGACY.eraWindow) civ.moods.shift();
  civ.moodYear = { war: 0, pop: totalPopulation(state, civ), techs: Object.keys(civ.known).length, year: dateOf(state.day).year };
  void atWar;
  if (civ.moods.length < LEGACY.eraWindow) return;
  const count = {};
  for (const m of civ.moods) count[m] = (count[m] || 0) + 1;
  const [top, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (n < LEGACY.eraNeed) return;
  const cur = currentEra(civ);
  if (cur && cur.ids.mood === top) return;
  const from = y.year - LEGACY.eraWindow + 1 + civ.moods.indexOf(top);
  const name = eraName(state, civ, top, y.year);
  chronicle(state, civ, 'era', name, `An era of ${MOOD_LABEL[top]}: ${n} of the last ${LEGACY.eraWindow} years, since year ${from}.`, { mood: top, from });
}

export function monthlyLegacy(state, atWarOf) {
  const month = dateOf(state.day).month;
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    if (!civ.annals || !civ.annalSeen) { init(state, civ); continue; }
    scan(state, civ, true);
    if (atWarOf(civ)) civ.moodYear.war++;
    if (month === 0 && dateOf(state.day).year !== civ.moodYear.year) yearEnd(state, civ);
  }
}

// world events every living realm witnesses
export function chronicleAll(state, kind, title, text, ids = {}) {
  for (const civ of state.civs) if (!civ.fallen && civ.annals) chronicle(state, civ, kind, title, text, ids);
}
