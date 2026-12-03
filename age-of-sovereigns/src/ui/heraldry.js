// Coats of arms: one geometry (a 100 × 120 box) drawn as SVG for panels and on canvas for the map.
import { HERALDRY, TINCTURES, defaultArms } from '../sim/data.js';

const SHAPE = {
  heater: 'M0,0 H100 V55 C100,90 72,110 50,120 C28,110 0,90 0,55 Z',
  round: 'M0,60 A50,50 0 1 0 100,60 A50,50 0 1 0 0,60 Z',
  kite: 'M50,0 C80,0 100,14 100,38 C100,74 72,104 50,120 C28,104 0,74 0,38 C0,14 20,0 50,0 Z',
  banner: 'M0,0 H100 V96 L50,120 L0,96 Z',
  swallow: 'M0,0 H100 V120 L50,90 L0,120 Z',
};
function chequy() {
  let d = '';
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2) d += `M${c * 20},${r * 20} h20 v20 h-20 Z `;
  return d;
}
const DIV = {
  plain: '',
  perPale: 'M50,0 H100 V120 H50 Z',
  perFess: 'M0,58 H100 V120 H0 Z',
  perBend: 'M0,0 H100 V120 Z',
  quarterly: 'M50,0 H100 V58 H50 Z M0,58 H50 V120 H0 Z',
  chevron: 'M0,92 L50,44 L100,92 L100,116 L50,68 L0,116 Z',
  saltire: 'M0,0 L15,0 L100,105 L100,120 L85,120 L0,15 Z M100,0 L100,15 L15,120 L0,120 L0,105 L85,0 Z',
  cross: 'M40,0 H60 V120 H40 Z M0,46 H100 V66 H0 Z',
  pale: 'M34,0 H66 V120 H34 Z',
  fess: 'M0,44 H100 V74 H0 Z',
  chief: 'M0,0 H100 V34 H0 Z',
  bordure: '',
  paly: 'M20,0 H40 V120 H20 Z M60,0 H80 V120 H60 Z',
  chequy: chequy(),
};

export function armsOf(civ) { return civ && civ.arms ? civ.arms : defaultArms(civ && civ.heraldry); }
export function glyphOf(civ) { return HERALDRY[armsOf(civ).charge] || '♜'; }

let uid = 0;
// Inline SVG of the arms. size is the height in pixels.
export function armsSVG(color, arms, size = 40, opts = {}) {
  arms = arms || defaultArms();
  const id = `arms${++uid}`;
  const tinc = TINCTURES[arms.tincture] || TINCTURES.or, ch = TINCTURES[arms.chargeColor] || TINCTURES.or;
  const shape = SHAPE[arms.shape] || SHAPE.heater;
  const cy = arms.division === 'chief' ? 72 : arms.shape === 'banner' || arms.shape === 'swallow' ? 52 : 60;
  const glyph = HERALDRY[arms.charge] || '♜';
  const inner = arms.division === 'bordure'
    ? `<path d="${shape}" fill="${tinc}"/><path d="${shape}" fill="${color}" transform="translate(50 60) scale(.8) translate(-50 -60)"/>`
    : `<rect x="0" y="0" width="100" height="120" fill="${color}"/>${DIV[arms.division] ? `<path d="${DIV[arms.division]}" fill="${tinc}"/>` : ''}`;
  return `<svg class="arms ${opts.cls || ''}" viewBox="-5 -5 110 130" width="${Math.round(size * 110 / 130)}" height="${size}" aria-hidden="true">
    <defs><clipPath id="${id}"><path d="${shape}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs>
    <g clip-path="url(#${id})">${inner}
      <text x="50" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="56" fill="${ch}" stroke="rgba(0,0,0,.45)" stroke-width="2.5" paint-order="stroke" style="font-family:'Segoe UI Symbol','Noto Sans Symbols 2','DejaVu Sans',serif">${glyph}</text>
      <rect x="0" y="0" width="100" height="120" fill="url(#${id}g)"/></g>
    <path d="${shape}" fill="none" stroke="${opts.stroke || '#e8dcb5'}" stroke-width="${opts.sel ? 7 : 4}"/></svg>`;
}

const p2d = {};
const P = (d) => (p2d[d] ||= new Path2D(d));
// Canvas: arms centred at (x, y), h pixels tall.
export function drawArms(ctx, x, y, h, color, arms, opts = {}) {
  arms = arms || defaultArms();
  const s = h / 120;
  const shape = P(SHAPE[arms.shape] || SHAPE.heater);
  const tinc = TINCTURES[arms.tincture] || TINCTURES.or;
  ctx.save();
  ctx.translate(x - 50 * s, y - 60 * s);
  ctx.scale(s, s);
  ctx.save(); ctx.translate(3, 4); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill(shape); ctx.restore();
  ctx.save();
  ctx.clip(shape);
  if (arms.division === 'bordure') {
    ctx.fillStyle = tinc; ctx.fill(shape);
    ctx.translate(50, 60); ctx.scale(0.8, 0.8); ctx.translate(-50, -60); ctx.fillStyle = color; ctx.fill(shape);
  } else {
    ctx.fillStyle = color; ctx.fillRect(0, 0, 100, 120);
    if (DIV[arms.division]) { ctx.fillStyle = tinc; ctx.fill(P(DIV[arms.division])); }
  }
  ctx.restore();
  ctx.save(); ctx.clip(shape);
  const glyph = opts.glyph || HERALDRY[arms.charge] || '♜';
  ctx.font = `700 ${opts.glyph ? 64 : 58}px "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.5)';
  const cy = arms.division === 'chief' ? 74 : arms.shape === 'banner' || arms.shape === 'swallow' ? 54 : 62;
  ctx.strokeText(glyph, 50, cy);
  ctx.fillStyle = opts.glyph ? '#f6eed8' : (TINCTURES[arms.chargeColor] || TINCTURES.or); ctx.fillText(glyph, 50, cy);
  ctx.restore();
  ctx.lineWidth = opts.sel ? 10 : 6; ctx.strokeStyle = opts.sel ? '#f0d78c' : '#e8dcb5'; ctx.stroke(shape);
  ctx.restore();
}
