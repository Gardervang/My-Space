// 06 WorldPopulationGenerator: names the land (landmasses, regions, seas), places the starting
// realms in natural heartlands, and lays down the hidden facts (deposits clustered along the
// ranges, threats in their habitats, ruins). Ported from WGN-01 stage one.

import { makeLocalRng, hashString } from '../rng.js';
import { ANCESTRIES, TERRAIN } from '../data.js';
import { Heap, fbm, gridField, components, rootName, nb4 as nb4u } from './util.js';
import { crossTravel } from './connections.js';

export function nameLandmasses(rng, provinces, count, P) {
  const used = new Set(), out = [];
  for (let L = 0; L < count; L++) {
    const ps = provinces.filter(p => p.landmass === L);
    const r = rootName(rng, used);
    const kind = ps.length >= Math.max(4, P * 0.12) ? 'continent' : 'island';
    const name = kind === 'continent' ? r + rng.pick(['ia', 'or', 'ane', 'eth', 'und', 'ara']) : ps.length <= 2 ? `${r} Isle` : `The Isle of ${r}`;
    out.push({ id: L, name, kind, provinces: ps.length });
  }
  return out;
}

const NOUN = {
  mountains: ['Spine', 'Peaks', 'Heights', 'Crown', 'Teeth'], hills: ['Uplands', 'Downs', 'Marches', 'Wolds'],
  forest: ['Weald', 'Wood', 'Greenwood', 'Wilds'], plains: ['Expanse', 'Fields', 'Plain', 'Reach'],
  marsh: ['Fens', 'Mire', 'Marshes', 'Sloughs'], desert: ['Waste', 'Sands', 'Barrens', 'Dunes'],
  tundra: ['Frostlands', 'Rime', 'Snowfields', 'White Reach'], river: ['Basin', 'Vale', 'Valley'],
  coast: ['Coast', 'Shore', 'Strand'], isles: ['Isles', 'Shoals', 'Skerries'],
};
const ADJ = {
  mountains: ['Iron', 'Grey', 'Thunder', 'Storm', 'Silver', 'Ashen'], hills: ['Hollow', 'Green', 'Windward', 'Copper'],
  forest: ['Emerald', 'Whispering', 'Elder', 'Shadow'], plains: ['Golden', 'Wide', 'Amber', 'Windswept'],
  marsh: ['Hollow', 'Drowned', 'Misty', 'Black'], desert: ['Red', 'Burning', 'Scarlet', 'Bleached'],
  tundra: ['Pale', 'White', 'Frozen', 'Silent'], river: ['Emerald', 'Silver', 'Fair', 'Green'],
  coast: ['Ashen', 'Amber', 'Sapphire', 'Gull'], isles: ['Shattered', 'Scattered', 'Sapphire', 'Storm'],
};

// Regions: provinces grouped by geography (crossing a pass or a strait is a boundary of its own),
// named for what defines them. They cross political borders and outlive every realm.
export function makeRegions(rng, provinces, P, W, H) {
  const target = Math.max(4, Math.min(30, Math.round(P / 7)));
  const cost = (p, n) => { const k = p.cross[n]; return 1 + (k === 'pass' ? 2.5 : k === 'strait' ? 2 : 0) + (provinces[n].terrain !== p.terrain ? 0.8 : 0); };
  // groups joined without sea lanes
  const grp = new Array(P).fill(-1), groups = [];
  for (const p of provinces) {
    if (grp[p.id] >= 0) continue;
    const g = groups.length, list = [p.id]; grp[p.id] = g;
    for (let i = 0; i < list.length; i++) for (const n of provinces[list[i]].neighbors) if (grp[n] < 0 && provinces[list[i]].cross[n] !== 'sea') { grp[n] = g; list.push(n); }
    groups.push(list);
  }
  const seeds = [];
  for (const list of groups) {
    const k = Math.max(1, Math.round(target * list.length / P));
    const first = list[Math.floor(rng() * list.length)];
    const mine = [first];
    const hops = (from) => { const d = new Map([[from, 0]]), qq = [from]; for (let i = 0; i < qq.length; i++) for (const n of provinces[qq[i]].neighbors) if (!d.has(n) && grp[n] === grp[from]) { d.set(n, d.get(qq[i]) + 1); qq.push(n); } return d; };
    const dm = [hops(first)];
    while (mine.length < k) {
      let best = -1, bd = -1;
      for (const id of list) { const d = Math.min(...dm.map(m => m.get(id) ?? 0)) + rng() * 0.5; if (d > bd) { bd = d; best = id; } }
      if (best < 0 || mine.includes(best)) break;
      mine.push(best); dm.push(hops(best));
    }
    seeds.push(...mine);
  }
  const reg = new Array(P).fill(-1), dd = new Array(P).fill(Infinity), hp = new Heap();
  seeds.forEach((s, i) => { dd[s] = 0; hp.push(0, s * 256 + i); });
  while (hp.size) {
    const v = hp.pop(), d = hp.lastKey, id = Math.floor(v / 256), r = v % 256;
    if (reg[id] >= 0) continue;
    reg[id] = r;
    for (const n of provinces[id].neighbors) {
      if (reg[n] >= 0 || provinces[id].cross[n] === 'sea') continue;
      const nd = d + cost(provinces[id], n);
      if (nd < dd[n]) { dd[n] = nd; hp.push(nd, n * 256 + r); }
    }
  }
  const used = new Set(), roots = new Set(), regions = [];
  seeds.forEach((s, r) => {
    const ps = provinces.filter(p => reg[p.id] === r);
    const tot = ps.reduce((a, p) => a + p.area, 0) || 1;
    const share = (f) => ps.filter(f).reduce((a, p) => a + p.area, 0) / tot;
    const lmSize = provinces.filter(p => p.landmass === ps[0].landmass).length;
    let type;
    if (lmSize <= 3 || ps.every(p => provinces.filter(q => q.landmass === p.landmass).length <= 3)) type = 'isles';
    else if (share(p => p.terrain === 'mountains') >= 0.4) type = 'mountains';
    else if (share(p => p.terrain === 'desert') >= 0.4) type = 'desert';
    else if (share(p => p.terrain === 'tundra') >= 0.4) type = 'tundra';
    else if (share(p => p.terrain === 'marsh') >= 0.35) type = 'marsh';
    else if (share(p => p.river) >= 0.6 && share(p => p.terrain === 'hills' || p.terrain === 'mountains') < 0.3) type = 'river';
    else if (share(p => p.terrain === 'forest') >= 0.45) type = 'forest';
    else if (share(p => p.terrain === 'hills' || p.terrain === 'mountains') >= 0.5) type = 'hills';
    else if (share(p => p.coastal) >= 0.85) type = 'coast';
    else type = 'plains';
    const cy = ps.reduce((a, p) => a + p.ly, 0) / ps.length, cx = ps.reduce((a, p) => a + p.lx, 0) / ps.length;
    const dir = cy < H * 0.3 ? 'Northern' : cy > H * 0.7 ? 'Southern' : cx < W * 0.3 ? 'Western' : cx > W * 0.7 ? 'Eastern' : null;
    let name;
    for (let t = 0; t < 30; t++) {
      const noun = rng.pick(NOUN[type]), roll = rng();
      name = roll < 0.25 && dir ? `The ${dir} ${noun}` : roll < 0.65 ? `The ${rng.pick(ADJ[type])} ${noun}` : `The ${rootName(rng, roots)} ${noun}`;
      if (!used.has(name)) break;
    }
    used.add(name);
    for (const p of ps) p.region = r;
    regions.push({ id: r, name, type, landmass: ps[0].landmass, provinces: ps.map(p => p.id) });
  });
  return regions;
}

// ------------------------------------------------------------------ seas
const SEA_A = ['Mer', 'Gal', 'Ves', 'Tor', 'Sil', 'Cair', 'Lun', 'Ost', 'Brin', 'Hael', 'Myr', 'Sar', 'Ulth', 'Kes', 'Dov', 'Ael', 'Iro', 'Thal'];
const SEA_B = ['wen', 'ath', 'ora', 'is', 'eld', 'ane', 'mor', 'ith', 'el', 'und'];
const SEA_KIND = [(n) => `The ${n} Sea`, (n) => `${n} Sound`, (n) => `Bay of ${n}`, (n) => `${n} Strait`, (n) => `The ${n} Deep`, (n) => `Gulf of ${n}`];

export function makeSeas(rng, W, H, cells, provinces, target, meanArea) {
  const N = W * H;
  const wmask = new Uint8Array(N);
  for (let c = 0; c < N; c++) wmask[c] = cells[c] < 0 ? 1 : 0;
  const wc = components(wmask, W, H, 1);
  const seaMin = Math.max(1200, meanArea * 1.5);
  const isSea = wc.sizes.map((s, i) => wc.edge[i] || s >= seaMin);
  const o4 = [0, 0, 0, 0], nb4 = (c) => nb4u(c, W, H, o4);
  const dist = new Uint16Array(N).fill(65535), dq = [];
  for (let c = 0; c < N; c++) if (wmask[c] && nb4(c).some(n => n >= 0 && cells[n] >= 0)) { dist[c] = 1; dq.push(c); }
  for (let i = 0; i < dq.length; i++) for (const n of nb4(dq[i])) if (n >= 0 && wmask[n] && dist[n] > dist[dq[i]] + 1) { dist[n] = dist[dq[i]] + 1; dq.push(n); }
  const total = wc.sizes.reduce((a, s, i) => a + (isSea[i] ? s : 0), 0) || 1;
  const byBody = new Map();
  for (let c = 0; c < N; c++) if (wmask[c] && isSea[wc.comp[c]]) { const b = wc.comp[c]; if (!byBody.has(b)) byBody.set(b, []); byBody.get(b).push(c); }
  const seeds = [];
  for (const [b, list] of [...byBody].sort((x, y) => x[0] - y[0])) {
    const n = Math.max(1, Math.round(target * wc.sizes[b] / total));
    let pool = list.filter(c => dist[c] >= 6 && dist[c] <= 40);
    if (!pool.length) pool = list;
    let minD = Math.sqrt(wc.sizes[b] / n) * 0.9, mine = [];
    for (let t = 0; t < 6000 && mine.length < n; t++) {
      const c = pool[Math.floor(rng() * pool.length)], x = c % W, y = (c / W) | 0;
      if (mine.every(s => (s.x - x) ** 2 + (s.y - y) ** 2 >= minD * minD)) mine.push({ x, y, c });
      if (t % 1000 === 999) minD *= 0.85;
    }
    if (!mine.length) { const c = pool[0]; mine.push({ x: c % W, y: (c / W) | 0, c }); }
    seeds.push(...mine);
  }
  if (seeds.length > 120) seeds.length = 120;
  const zone = new Int8Array(N).fill(-1), dd = new Float32Array(N).fill(Infinity), hp = new Heap();
  seeds.forEach((s, i) => { dd[s.c] = 0; hp.push(0, s.c * 128 + i); });
  const roughF = gridField(fbm(rng, 3, W, H), W, H, 2, 2), rough = new Float32Array(N);
  for (let c = 0; c < N; c++) if (wmask[c]) rough[c] = roughF(c % W, (c / W) | 0);
  while (hp.size) {
    const packed = hp.pop(), d = hp.lastKey, c = Math.floor(packed / 128), z = packed % 128;
    if (zone[c] >= 0) continue;
    zone[c] = z;
    for (const n of nb4(c)) {
      if (n < 0 || !wmask[n] || zone[n] >= 0 || !isSea[wc.comp[n]]) continue;
      const nd = d + 0.7 + rough[n] * 1.4;
      if (nd < dd[n]) { dd[n] = nd; hp.push(nd, n * 128 + z); }
    }
  }
  const Z = seeds.length;
  const coasts = Array.from({ length: Z }, () => new Set()), adj = Array.from({ length: Z }, () => new Set());
  const sx = new Array(Z).fill(0), sy = new Array(Z).fill(0), sn = new Array(Z).fill(0), edge = new Array(Z).fill(false);
  for (let c = 0; c < N; c++) {
    const z = zone[c]; if (z < 0) continue;
    const x = c % W, y = (c / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge[z] = true;
    if (dist[c] <= 30) { sx[z] += x; sy[z] += y; sn[z]++; }
    for (const n of nb4(c)) {
      if (n < 0) continue;
      if (cells[n] >= 0) coasts[z].add(cells[n]);
      else if (zone[n] >= 0 && zone[n] !== z) adj[z].add(zone[n]);
    }
  }
  const used = new Set(), seas = [];
  const zmx = [], zmy = [], zbest = seeds.map(s => s.c), zbd = new Array(Z).fill(Infinity);
  for (let z = 0; z < Z; z++) { zmx.push(sn[z] ? sx[z] / sn[z] : seeds[z].x); zmy.push(sn[z] ? sy[z] / sn[z] : seeds[z].y); }
  for (let c = 0; c < N; c++) {
    const z = zone[c]; if (z < 0 || dist[c] < 5) continue;
    const e = (c % W - zmx[z]) ** 2 + (((c / W) | 0) - zmy[z]) ** 2; if (e < zbd[z]) { zbd[z] = e; zbest[z] = c; }
  }
  for (let z = 0; z < Z; z++) {
    const best = zbest[z];
    let name;
    for (let t = 0; t < 30; t++) { name = rng.pick(SEA_KIND)(rng.pick(SEA_A) + rng.pick(SEA_B)); if (!used.has(name)) break; }
    used.add(name);
    seas.push({ id: z, name, lx: best % W, ly: (best / W) | 0, coasts: [...coasts[z]].sort((a, b) => a - b), neighbors: [...adj[z]].sort((a, b) => a - b), ocean: edge[z], fish: 1 + Math.floor(rng() * 3) });
  }
  for (const p of provinces) p.seas = seas.filter(s => s.coasts.includes(p.id)).map(s => s.id);
  return { seas, seaCells: zone, dist };
}

// ------------------------------------------------------------------ 09 starting realms
// Fairness, not symmetry: every capital can feed itself, has land to grow into and room from its
// rivals by travel time; each people is matched to the homeland that suits it best. Returns
// { realms } or { why } when this world cannot hold the realms asked for.
export function placeRealms(world, ancestries, count, seed, attempt) {
  const rng = makeLocalRng(hashString(`realms:${seed}:${attempt}`));
  const prov = world.provinces, P = prov.length;
  const lmSize = {};
  for (const p of prov) lmSize[p.landmass] = (lmSize[p.landmass] || 0) + 1;
  const farm = (p) => TERRAIN[p.terrain].farm + (p.river ? 2 : 0);
  const cands = prov.filter(p => farm(p) >= 3 && p.neighbors.length >= 3 && lmSize[p.landmass] >= Math.min(5, Math.ceil(P / 10)) && !['mountains', 'desert', 'tundra'].includes(p.terrain)).map(p => p.id);
  if (cands.length < count * 2) return { why: 'too few fertile heartlands' };
  const travel = (from) => {
    const d = new Array(P).fill(Infinity); d[from] = 0;
    const hp = new Heap(); hp.push(0, from);
    while (hp.size) {
      const c = hp.pop(), k = hp.lastKey; if (k > d[c]) continue;
      for (const n of prov[c].neighbors) { const nd = k + TERRAIN[prov[n].terrain].move * crossTravel(prov[c], n); if (nd < d[n]) { d[n] = nd; hp.push(nd, n); } }
    }
    return d;
  };
  const D = {};
  for (const c of cands) D[c] = travel(c);
  let best = null, bestScore = -Infinity, why = 'capitals too crowded';
  for (let t = 0; t < 300; t++) {
    const set = [cands[Math.floor(rng() * cands.length)]];
    while (set.length < count) {
      let far = -1, fd = -1;
      for (const c of cands) { if (set.includes(c)) continue; const md = Math.min(...set.map(s => D[s][c])) * (0.9 + rng() * 0.2); if (md > fd) { fd = md; far = c; } }
      set.push(far);
    }
    const hops = (a, b) => prov[a].neighbors.includes(b);
    if (set.some((a, i) => set.some((b, j) => i < j && (a === b || hops(a, b) || prov[a].neighbors.some(n => prov[b].neighbors.includes(n)))))) continue;
    // land to grow into: provinces nearer this capital than any other, within three steps
    const near = set.map(() => 0);
    for (const p of prov) {
      let bi = -1, bd = Infinity;
      set.forEach((s, i) => { if (D[s][p.id] < bd) { bd = D[s][p.id]; bi = i; } });
      if (bi >= 0 && p.id !== set[bi] && bd <= 3 * 24) near[bi]++;
    }
    if (Math.min(...near) < 3) { why = 'a capital had no room to grow'; continue; }
    const minPair = Math.min(...set.flatMap((a, i) => set.slice(i + 1).map(b => D[a][b])));
    // natural heartlands: a fertile capital among fertile neighbours
    const heart = (id) => prov[id].capacity + prov[id].neighbors.reduce((a, n) => a + prov[n].capacity, 0) / Math.max(1, prov[id].neighbors.length);
    // a sea people needs a coastal capital among the set (worlds without one are scored as before)
    const coastNeed = (ancestries || []).slice(0, count).filter(a => ANCESTRIES[a]?.home?.coast).length;
    const coastShort = coastNeed ? Math.max(0, coastNeed - set.filter(s => prov[s].coastal).length) : 0;
    const score = minPair + 2 * Math.min(...set.map(s => prov[s].capacity)) + Math.min(...near) + Math.min(...set.map(heart)) - coastShort * 1000;
    if (score > bestScore) { bestScore = score; best = set; }
  }
  if (!best) return { why };
  // each people to the homeland that suits it best, the player's slot first
  const left = [...best], realms = [];
  for (let i = 0; i < count; i++) {
    const anc = (ancestries && ancestries[i]) || 'human', A = ANCESTRIES[anc] || ANCESTRIES.human, Hm = A.home;
    const fit = (id) => { const p = prov[id]; return (A.hab[p.terrain] || 0) + (p.terrain === Hm.cap ? 15 : 0) + (p.neighbors.some(n => prov[n].terrain === Hm.a) ? 5 : 0) + (p.neighbors.some(n => prov[n].terrain === Hm.b) ? 5 : 0) + p.capacity + (Hm.coast && p.coastal ? 100 : 0); };
    left.sort((a, b) => fit(b) - fit(a));
    const cap = left.shift();
    const taken = new Set([...best, ...realms.flat()]);
    const others = best.filter(o => o !== cap);
    const priv = prov[cap].neighbors.filter(n => !taken.has(n) && !others.some(o => prov[o].neighbors.includes(n)) && prov[cap].cross[n] !== 'sea');
    if (priv.length < 2) return { why: 'a capital had no land of its own around it' };
    const a = [...priv].sort((x, y) => (farm(prov[y]) + (prov[y].terrain === Hm.a ? 3 : 0)) - (farm(prov[x]) + (prov[x].terrain === Hm.a ? 3 : 0)))[0];
    const hi = (p) => (p.terrain === 'hills' || p.terrain === 'mountains' ? 3 : 0) + (p.terrain === Hm.b ? 2 : 0);
    const b = priv.filter(n => n !== a).sort((x, y) => hi(prov[y]) - hi(prov[x]))[0];
    realms.push([cap, a, b]);
    // the starting deposits the reference economy needs
    const C = prov[cap], Bp = prov[b];
    C.deposits.iron = Math.max(1, C.deposits.iron || 0);
    if (Hm.capStone) C.deposits.stone = true;
    Bp.deposits.iron = 2; Bp.deposits.stone = true;
  }
  return { realms };
}

// ------------------------------------------------------------------ hidden facts
// Deposits follow geology: ores where plates pressed the land up, each plate richer or poorer in
// iron and coal, so deposits cluster. Threats keep to their habitats and away from capitals.
// Who built a ruin (LOR-01): the three first peoples, then six more. A world deals them out
// shuffled from a stream of its own, so the ruins of a small world are all different.
export const RUIN_PEOPLES = ['engineers', 'wardens', 'archivists', 'starwatchers', 'healers', 'forgewrights', 'beastcallers', 'tidewrights', 'dreamers'];
export function dealVariants(seed, n) {
  const r = makeLocalRng(hashString(`ruins:${seed}`)), deck = [];
  while (deck.length < n) deck.push(...RUIN_PEOPLES.map(v => [r(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]));
  return deck.slice(0, n);
}
export function placeFacts(world, realms, seed, attempt) {
  const rng = makeLocalRng(hashString(`facts:${seed}:${attempt}`));
  const prov = world.provinces, P = prov.length;
  const start = new Set(realms.flat()), caps = new Set(realms.map(r => r[0]));
  const nearCap = new Set(); for (const c of caps) { nearCap.add(c); for (const n of prov[c].neighbors) nearCap.add(n); }
  const ironR = [], coalR = [];
  for (let i = 0; i < 64; i++) { ironR.push(0.5 + rng() * 1.1); coalR.push(0.5 + rng() * 1.1); }
  for (const p of prov) {
    const t = p.terrain, high = t === 'hills' || t === 'mountains', ir = ironR[p._plate % 64], cr = coalR[p._plate % 64];
    if (!start.has(p.id)) {
      if (high) {
        if (rng() < Math.min(0.9, (0.35 + p._upl * 1.2) * ir)) p.deposits.iron = rng.int(1, 3);
        if (rng() < 0.6) p.deposits.stone = true;
        if (rng() < (t === 'mountains' ? 0.55 : 0.35)) p.deposits.deepIron = rng.int(1, 2);
      } else if (rng() < 0.1 * ir) p.deposits.iron = 1;
      if ((t === 'plains' || t === 'desert') && rng() < 0.22) p.deposits.stone = true;
    }
    const chance = { hills: 0.5, mountains: 0.3, marsh: 0.35, forest: 0.2, tundra: 0.2, desert: 0.12, plains: 0.1 }[t] * cr;
    p.deposits.coal = rng() < chance ? rng.int(1, 2) : 0;
  }
  const wild = prov.filter(p => !start.has(p.id) && !nearCap.has(p.id)).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const scale = P / 30;
  const nT = Math.round(rng.int(5, 7) * scale);
  for (const p of wild.slice(0, nT)) {
    const t = p.terrain;
    const kind = t === 'forest' || t === 'mountains' || t === 'tundra' ? (rng() < 0.6 ? 'wolves' : 'bandits') : t === 'desert' ? (rng() < 0.4 ? 'brigands' : 'bandits') : (rng() < 0.3 ? 'brigands' : 'bandits');
    p.threat = { kind, strength: kind === 'brigands' ? rng.int(600, 900) : rng.int(200, 550) };
  }
  rng.int(0, 2); // the old three-way offset, still drawn so every later fact keeps its seed
  const ruins = wild.slice(nT, nT + Math.round(rng.int(3, 4) * scale)), dealt = dealVariants(seed, ruins.length);
  ruins.forEach((p, i) => { p.ruin = true; p.siteVariant = dealt[i]; });
  const free = prov.filter(p => !start.has(p.id) && !p.ruin && !p.threat);
  const pickActor = (pred, n) => {
    const pool = free.filter(p => !p.envActor && pred(p)).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = [];
    for (const p of pool) { if (out.length >= n) break; if (out.some(o => o.neighbors.includes(p.id))) continue; out.push(p); }
    return out;
  };
  let groves = pickActor(p => p.terrain === 'forest' || p.terrain === 'marsh', 2);
  if (groves.length < 2) groves = groves.concat(pickActor(p => p.terrain !== 'mountains' && !groves.some(g => g === p || g.neighbors.includes(p.id)), 2 - groves.length));
  for (const p of groves) { p.envActor = 'grove'; const v = rng.int(55, 75); p.env = { verdant: v }; p.envStage = { verdant: v >= 60 ? 3 : 2 }; }
  for (const p of pickActor(p => p.terrain !== 'mountains', 2)) { p.envActor = 'barrow'; const v = rng.int(40, 55); p.env = { deathly: v }; p.envStage = { deathly: 2 }; }
  for (const p of prov) { delete p._upl; delete p._plate; }
}
