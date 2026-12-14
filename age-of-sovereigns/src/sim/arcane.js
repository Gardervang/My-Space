// Arcane: the scholar's magic. Its spells undo and steal other magic, and turn mana into knowledge.
// Arcane spells cost less the more mages the realm has trained in its libraries and academies
// (1% per 10 trained mages beyond the first hundred, at most 40%).
//   Dispel          (Arcane theory)  end hostile magic in a province: wards, deep winter, fire walls, veils, ice
//   Arcane Insight  (Arcane theory)  mana poured into study: research work in every field
//   Siphon          (Spellweaving)   drain an enemy realm's mana crystals into your own
//   Unweave         (Spellweaving)   tear the enemy court's spellcraft: its casters rest four months longer
import { log, post } from './sim.js';
import { atWar } from './war.js';
import { FIELDS } from './data.js';
import { rand } from './rng.js';

export const ARCANE = { perMages: 10, maxOff: 0.4, insightBase: 25, insightPerMages: 10, insightMax: 120, siphonShare: 0.4, siphonMax: 400, unweaveDays: 120 };
const R = (state) => rand(state, 'arcane');

// trained mages beyond the first hundred make arcane spells cheaper
export function scholarship(civ) {
  const extra = Math.max(0, Math.round(civ.mageBase ?? 100) - 100);
  return Math.min(ARCANE.maxOff, Math.floor(extra / ARCANE.perMages) / 100);
}
export const arcaneFactor = (civ) => 1 - scholarship(civ);

// what Dispel would undo in a province, for this realm
export function dispellable(state, civ, p) {
  const out = [];
  if (p.ward && p.ward.until > state.day && p.ward.by !== civ.id) out.push('ward');
  if (p.deepWinter && p.deepWinter.until > state.day && p.deepWinter.by !== civ.id) out.push('winter');
  if (p.firewall && p.firewall.until > state.day && p.firewall.by !== civ.id) out.push('firewall');
  for (const a of state.armies) {
    if (a.prov !== p.id) continue;
    if (a.civ !== civ.id && a.veil > state.day) out.push('veil');
    if (a.civ === civ.id && a.frozen > state.day) out.push('ice');
  }
  return out;
}
const WORDS = { ward: 'a ward', winter: 'the deep winter', firewall: 'the wall of fire', veil: 'a veil of shadows', ice: 'the ice on your army' };
export function dispel(state, civ, p) {
  const undone = dispellable(state, civ, p);
  if (p.ward && p.ward.by !== civ.id) delete p.ward;
  if (p.deepWinter && p.deepWinter.by !== civ.id) {
    delete p.deepWinter;
    for (const c of state.civs) if (c.mods) c.mods = c.mods.filter(m => !(m.src === 'Deep winter' && m.prov === p.id));
  }
  if (p.firewall && p.firewall.by !== civ.id) delete p.firewall;
  for (const a of state.armies) {
    if (a.prov !== p.id) continue;
    if (a.civ !== civ.id && a.veil > state.day) a.veil = state.day;
    if (a.civ === civ.id && a.frozen > state.day) a.frozen = state.day;
  }
  return [...new Set(undone)].map(k => WORDS[k]);
}

export const insightOf = (civ) => Math.min(ARCANE.insightMax, ARCANE.insightBase + Math.floor(Math.max(0, (civ.mageBase ?? 100) - 100) / ARCANE.insightPerMages));
export function insight(state, civ) {
  const n = insightOf(civ);
  for (const f of FIELDS) {
    const r = civ.research[f]; if (!r) continue;
    if (r.active) r.progress = Math.round((r.progress + n) * 100) / 100; else r.bank = (r.bank || 0) + n;
  }
  return n;
}

export function siphon(state, civ, foe) {
  const take = Math.min(ARCANE.siphonMax, Math.floor((foe.stock.mana || 0) * ARCANE.siphonShare));
  if (take) { post(foe, 'mana', -take, 'siphoned'); post(civ, 'mana', take, 'siphoned'); } // through the ledger, as every other transfer
  if (take) log(state, foe.id, `${civ.name} drew ${take} mana crystals out of your stores by sorcery.`);
  return take;
}

export function unweave(state, civ, foe) {
  const until = (cd) => Math.max(cd ?? 0, state.day) + ARCANE.unweaveDays;
  foe.spellCd ||= {};
  let n = 0;
  for (const k of Object.keys(foe.spellCd)) { foe.spellCd[k] = until(foe.spellCd[k]); n++; }
  foe.unwoven = state.day + ARCANE.unweaveDays; // spells never cast rest too
  for (const a of state.armies) if (a.civ === foe.id && a.veil > state.day) a.veil = state.day;
  log(state, foe.id, `${civ.name} tore at your court's spellcraft: your casters cannot work for four months.`);
  return n;
}
export const unwoven = (state, civ) => (civ.unwoven || 0) > state.day;

// rival courts: dispel what the enemy laid on their land, drain a foe's crystals, study with spare mana
export function aiArcane(state, civ, castSpell) {
  if (!civ.ai || !civ.known.arcane_theory || R(state) > 0.4) return;
  for (const p of state.provinces) {
    if (p.owner !== civ.id) continue;
    const d = dispellable(state, civ, p).filter(k => k !== 'veil' || state.armies.some(a => a.prov === p.id && a.civ !== civ.id && atWar(state, civ.id, a.civ)));
    if (d.length && !castSpell(state, civ, 'dispel', { prov: p.id })) return;
  }
  if (civ.known.spellweaving) {
    const foes = state.civs.filter(c => !c.fallen && c.id !== civ.id && atWar(state, civ.id, c.id));
    const rich = foes.find(c => (c.stock.mana || 0) >= 300);
    const town = (c) => state.provinces.find(p => p.owner === c.id && p.settlement && !(p.ward && p.ward.until > state.day));
    if (rich && town(rich) && !castSpell(state, civ, 'siphon', { prov: town(rich).id })) return;
    const caster = foes.find(c => Object.keys(c.spellCd || {}).length >= 2 && !unwoven(state, c));
    if (caster && town(caster) && !castSpell(state, civ, 'unweave', { prov: town(caster).id })) return;
  }
  if (civ.stock.mana > 600) {
    const t = state.provinces.find(p => p.owner === civ.id && p.settlement?.buildings.some(b => b.type === 'library' || b.type === 'academy'));
    if (t) castSpell(state, civ, 'arcane_insight', { prov: t.id });
  }
}
