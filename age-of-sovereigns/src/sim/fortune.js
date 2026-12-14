// Fortune: the favour of the gods and of the green world, as a realm stat.
// Divine and druidic arts (and a holy or druid ruler) raise it (bonus key `luck`). It never decides
// anything by itself: it tilts dice the game already rolls, always in the realm's favour.
//   battle      the day's fortune roll leans your way          wound    beaten commanders fall less often
//   gamble      risky event choices come good more often       d20      +1 to expedition checks per 10 fortune
//   treasure    finds along the way are likelier               omen     the entrails speak kindly more often
//   shelter     wildfire and killing frost reach your land less often
import { bonus } from './bonus.js';

export const FORTUNE = { cap: 30, battle: 1 / 200, wound: 1 / 50, gamble: 1 / 100, gambleMax: 0.95, d20Per: 10, treasure: 1 / 200, omen: 1 / 100, omenMax: 0.95, shelter: 1 / 50 };

export const fortune = (civ) => (civ ? Math.max(0, Math.min(FORTUNE.cap, bonus(civ, 'luck'))) : 0);
// a 0…1 roll nudged upward (the roll is still made, so other streams are untouched)
export const luckyRoll = (civ, r) => Math.min(1, r + fortune(civ) * FORTUNE.battle);
export const d20Luck = (civ) => Math.floor(fortune(civ) / FORTUNE.d20Per);
// the share of misfortune that still lands (1 = all of it); never below 0.4
export const shelter = (civ) => Math.max(0.4, 1 - fortune(civ) * FORTUNE.shelter);
export const woundShare = (civ) => Math.max(0.4, 1 - fortune(civ) * FORTUNE.wound);
export const gambleOdds = (civ, p) => Math.min(Math.max(p, FORTUNE.gambleMax), p + fortune(civ) * FORTUNE.gamble);
