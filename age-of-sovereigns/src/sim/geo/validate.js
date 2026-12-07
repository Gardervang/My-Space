// 07 WorldValidator: hard rules a world must keep, and quality scores the generator uses to
// choose between candidate worlds. The scores reward what makes a map worth looking at and playing
// on; they are measured, not tuned towards a single ideal (a candidate only has to be the better
// of a few, so the generator never over-optimizes one look).

import { components } from './util.js';
import { TI } from './climate.js';

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const band = (v, lo, hi, soft) => (v >= lo && v <= hi ? 1 : Math.max(0, 1 - (v < lo ? lo - v : v - hi) / soft));

export const SCORE_LABELS = {
  mountains: 'Mountain coherence', rivers: 'River coherence', coast: 'Coastal diversity', strategy: 'Strategic depth',
  regions: 'Regional identity', starts: 'Starting viability', economy: 'Economic diversity', provinces: 'Province quality', exploration: 'Exploration value',
};
const WEIGHT = { mountains: 1, rivers: 1, coast: 0.8, strategy: 1.2, regions: 0.8, starts: 1.2, economy: 0.8, provinces: 1, exploration: 0.6 };

export function scoreWorld(world, realms) {
  const { provinces, geo, regions, strategy } = world, P = provinces.length, W = geo.w, H = geo.h, N = W * H;
  const rules = [], s = {};
  const rule = (name, ok, detail = '') => rules.push({ name, ok: !!ok, detail });

  // hard rules
  const reach = new Set([0]), q = [0];
  for (let i = 0; i < q.length; i++) for (const n of provinces[q[i]].neighbors) if (!reach.has(n)) { reach.add(n); q.push(n); }
  rule('Every province can be reached', reach.size === P, `${reach.size}/${P}`);
  rule('No province is shut in', provinces.every(p => p.neighbors.length >= 1), '');
  const sym = provinces.every(p => p.neighbors.every(n => provinces[n].neighbors.includes(p.id)));
  rule('Movement runs both ways', sym, '');
  const mtShare = provinces.filter(p => p.terrain === 'mountains').length / P;
  rule('Mountains leave room to live', mtShare <= 0.3, `${Math.round(mtShare * 100)}% mountain provinces`);
  rule('Every realm has a home', realms && realms.length > 0, realms ? `${realms.length} realms` : 'none');

  // mountain coherence: mountain land lies in long ranges, not scattered specks
  const mt = new Uint8Array(N);
  let mtCells = 0;
  for (let c = 0; c < N; c++) if (geo.ter[c] === TI.mountains + 1) { mt[c] = 1; mtCells++; }
  if (mtCells) {
    const mc = components(mt, W, H, 1), big = Math.max(60, mtCells * 0.04);
    s.mountains = clamp(100 * mc.sizes.reduce((a, z) => a + (z >= big ? z : 0), 0) / mtCells);
  } else s.mountains = 0;

  // rivers: enough provinces on a river, real river systems (tributaries), named rivers that reach the sea
  const rShare = provinces.filter(p => p.river).length / P;
  const sys = geo.rivers.filter(r => r.order >= 3).length;
  s.rivers = clamp(45 * band(rShare, 0.3, 0.5, 0.25) + 35 * Math.min(1, sys / 3) + 20 * Math.min(1, (geo.riverNames || []).length / 3));

  // coast: harbours, deltas, islands, straits
  const coastal = provinces.filter(p => p.coastal);
  const kinds = new Set(coastal.map(p => p.feature));
  const straits = geo.lanes.filter(l => l.kind === 'strait').length;
  s.coast = clamp(16 * Math.min(4, kinds.size) + 6 * Math.min(3, straits) + 18 * band(coastal.length / P, 0.3, 0.6, 0.3));

  // strategy: a few crossings that matter a great deal, and traffic that is neither even nor all on one road
  const keys = (strategy?.crossings || []).filter(c => c.detour >= 3);
  const B = provinces.map(p => p.strategic || 0).sort((a, b) => a - b);
  const mean = B.reduce((a, b) => a + b, 0) / P || 1;
  let gini = 0; B.forEach((v, i) => { gini += (2 * (i + 1) - P - 1) * v; }); gini /= P * P * mean;
  s.strategy = clamp(55 * band(keys.length, 3, 10, 5) + 45 * band(gini, 0.35, 0.6, 0.25));

  // regions: each one defined by its land, and the regions unlike one another
  const dom = regions.map(r => {
    const t = {}; for (const id of r.provinces) t[provinces[id].terrain] = (t[provinces[id].terrain] || 0) + 1;
    return Math.max(...Object.values(t)) / r.provinces.length;
  });
  const types = new Set(regions.map(r => r.type)).size;
  s.regions = clamp(60 * (dom.reduce((a, b) => a + b, 0) / (dom.length || 1)) + 8 * Math.min(5, types));

  // starts: every capital as well off as the others
  if (realms && realms.length) {
    const heart = (id) => provinces[id].capacity + provinces[id].neighbors.reduce((a, n) => a + provinces[n].capacity, 0) / provinces[id].neighbors.length;
    const hs = realms.map(r => heart(r[0]));
    s.starts = clamp(100 * Math.min(...hs) / Math.max(...hs));
  } else s.starts = 0;

  // economy: many kinds of land, deposits spread about
  const tc = {}; for (const p of provinces) tc[p.terrain] = (tc[p.terrain] || 0) + 1;
  let ent = 0; for (const k in tc) { const f = tc[k] / P; ent -= f * Math.log(f); }
  const iron = provinces.filter(p => p.deposits.iron > 0).length / P, coal = provinces.filter(p => p.deposits.coal > 0).length / P;
  s.economy = clamp(60 * ent / Math.log(7) + 20 * band(iron, 0.15, 0.4, 0.2) + 20 * band(coal, 0.15, 0.4, 0.2));

  // provinces: sizes vary with the land but not wildly; shapes compact
  const areas = provinces.map(p => p.area), am = areas.reduce((a, b) => a + b, 0) / P;
  const cv = Math.sqrt(areas.reduce((a, v) => a + (v - am) ** 2, 0) / P) / am;
  const comp = world.stats?.compactness ?? 1.5;
  s.provinces = clamp(50 * band(cv, 0.3, 0.45, 0.3) + 50 * band(comp, 1, 1.45, 0.4));

  // exploration: many kinds of place
  const feats = new Set(provinces.map(p => p.feature)).size;
  const lmKinds = new Set((world.landmarks || []).map(l => l.kind)).size;
  s.exploration = clamp(60 * Math.min(1, feats / 13) + 40 * Math.min(1, lmKinds / 9));

  let tw = 0, tot = 0;
  for (const k in WEIGHT) { tw += WEIGHT[k]; tot += WEIGHT[k] * s[k]; }
  const ok = rules.every(r => r.ok);
  return { ok, score: Math.round(tot / tw), scores: s, rules };
}
