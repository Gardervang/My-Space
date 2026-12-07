// 03 ClimateGenerator: temperature by latitude and height; westerly winds carry rain and drop it
// on the slopes they climb (rain shadows behind ranges); the dry band an archetype asks for
// (a river civilization in hard country). Then biomes, cell by cell, once the rivers are known.

import { fbm, gridField, quantile } from './util.js';

export const TN = ['plains', 'forest', 'hills', 'mountains', 'marsh', 'desert', 'tundra'];
export const TI = Object.fromEntries(TN.map((t, i) => [t, i]));

export function makeClimate(rng, W, H, L) {
  const { land, elev, coastD, dryF, T } = L, N = W * H;
  const tnzf = fbm(rng, 4, W, H, 3), rnzf = fbm(rng, 4, W, H);
  const tnz = gridField(tnzf, W, H, 4), rnz = gridField(rnzf, W, H, 2), rnz2 = gridField(rnzf, W, H, 2, 2);
  const temp = new Float32Array(N), rain = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    let m = 1, prev = 0;
    const v = y / H, sub = 0.24 * Math.exp(-(((v - 0.8) / 0.1) ** 2));
    for (let x = 0; x < W; x++) {
      const c = y * W + x;
      if (!land[c]) { m = Math.min(1, m + 0.03); prev = 0.1; continue; }
      const climb = Math.max(0, elev[c] - prev);
      m = Math.max(0.03, m - m * (0.0032 + 0.6 * climb)); prev = prev * 0.9 + elev[c] * 0.1;
      const en = (elev[c] - T.eMin) / (T.eMax - T.eMin || 1);
      temp[c] = 0.04 + 0.96 * v - 0.4 * Math.max(0, en - 0.35) / 0.65 + (tnz(x, y) - 0.5) * 0.26 + dryF[c] * 0.35;
      rain[c] = 0.62 * m + 0.25 * Math.exp(-coastD[c] / (0.03 * W)) * rnz2(x, y) * 1.6 + (rnz(x, y) - 0.5) * 0.45 - sub + 0.05 - dryF[c] * 1.4;
    }
  }
  return { temp, rain };
}

// biomes: height first, then cold, dry, wet; a great river turns dry country beside it into
// farmland (the floodplain of a river civilization)
export function makeBiomes(W, H, L, C, Hy) {
  const { land, elev, det, T } = L, { temp, rain } = C, N = W * H;
  const rs0 = [];
  for (let c = 0; c < N; c += 3) if (land[c]) rs0.push(rain[c]);
  const rs = Float32Array.from(rs0).sort();
  const dryT = quantile(rs, 0.14), wetT = quantile(rs, 0.65), fenT = quantile(rs, 0.5);
  const ter = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    if (!land[c]) continue;
    const e = elev[c], t = temp[c], r = rain[c];
    let k;
    if (e >= T.mtT) k = TI.mountains;
    else if (e >= T.hillT) k = TI.hills;
    else if (t < 0.17) k = TI.tundra;
    else if (r < dryT && t > 0.45) k = Hy.nearBig[c] ? TI.plains : TI.desert;
    else if (e <= T.lowT && r > fenT && det((c % W) * 1.9, ((c / W) | 0) * 1.9) > 0.5) k = TI.marsh;
    else if (r > wetT) k = TI.forest;
    else k = TI.plains;
    // a heartland's lowland is farmland, whatever the rain
    if (L.heart[c] > 0.5 && (k === TI.desert || k === TI.forest || k === TI.marsh)) k = TI.plains;
    ter[c] = k;
  }
  return ter;
}
