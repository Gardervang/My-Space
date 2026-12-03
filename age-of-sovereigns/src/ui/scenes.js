// Procedural paintings for story events: one small scene per kind of event, in the realm's colours.
import { drawArms } from './heraldry.js';

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SKIES = {
  dawn: ['#1b2238', '#4a3d58', '#c27a5a', '#f0b878'],
  night: ['#05070f', '#111a2c', '#1f2a3c', '#2b3040'],
  dusk: ['#0d1220', '#2a2433', '#7a4b34', '#c98a4a'],
  blood: ['#12060a', '#3a0e12', '#7a2018', '#d0602a'],
  sick: ['#060a08', '#14201a', '#2a3a26', '#4a5a30'],
  day: ['#3a5a7a', '#6a8aa8', '#a8c0c8', '#e8dcb0'],
  study: ['#120d08', '#22180f', '#2e2015', '#3a2818'],
};

export function paintEvent(canvas, kind, o = {}) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(300, Math.round(r.width)), H = Math.max(150, Math.round(r.height));
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = rng(o.seed || 7);
  const mood = { contact: 'dawn', ruin: 'night', threat: 'sick', tech: 'study', find: 'night', relic: 'night', war: 'blood', offer: 'dusk', settled: 'day', home: 'dusk', age: 'dawn', lead: 'study' }[kind] || 'dusk';
  const sky = SKIES[mood];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  sky.forEach((c, i) => g.addColorStop(i / (sky.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const stars = (n) => { for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(240,230,210,${0.2 + R() * 0.6})`; ctx.fillRect(R() * W, R() * H * 0.55, 1, 1); } };
  const ridge = (base, amp, col, seedOff) => {
    const r2 = rng((o.seed || 7) + seedOff);
    ctx.beginPath(); ctx.moveTo(0, H);
    let y = base;
    for (let x = 0; x <= W; x += 6) { y += (r2() - 0.5) * 10; y = Math.max(base - amp, Math.min(base + amp * 0.3, y)); ctx.lineTo(x, y - Math.sin(x / W * Math.PI * (2 + seedOff % 3)) * amp * 0.5); }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  const glow = (x, y, rad, col, a = 0.55) => {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, hexA(col, a)); gg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gg; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  const flag = (x, y, h, color, arms) => {
    ctx.fillStyle = '#d8c79a'; ctx.fillRect(x - 1, y - h, 2, h);
    drawArms(ctx, x + h * 0.22, y - h * 0.72, h * 0.42, color || '#888', arms);
  };
  const people = (x, y, n, s, dir = 1) => {
    ctx.fillStyle = '#0a080b';
    for (let i = 0; i < n; i++) {
      const px = x + i * s * 2.2 * dir, py = y + (i % 2) * s * 0.2;
      ctx.fillRect(px - s * 0.25, py - s * 2, s * 0.5, s * 2);
      ctx.beginPath(); ctx.arc(px, py - s * 2.3, s * 0.35, 0, Math.PI * 2); ctx.fill();
    }
  };
  const accent = o.rarityColor || o.color || '#d9b44a';

  if (kind === 'contact' || kind === 'offer') {
    stars(40);
    glow(W * 0.5, H * 0.75, W * 0.5, '#f0b878', 0.35);
    ridge(H * 0.66, H * 0.12, '#2b2230', 1);
    ridge(H * 0.8, H * 0.1, '#17121a', 2);
    if (kind === 'contact') {
      flag(W * 0.22, H * 0.78, H * 0.4, o.color, o.arms);
      flag(W * 0.74, H * 0.74, H * 0.4, o.otherColor, o.otherArms);
      people(W * 0.27, H * 0.86, 3, H * 0.035);
      people(W * 0.7, H * 0.84, 3, H * 0.035, -1);
    } else {
      flag(W * 0.62, H * 0.8, H * 0.42, o.otherColor, o.otherArms);
      // a rider: the envoy
      ctx.fillStyle = '#0a080b';
      const x = W * 0.5, y = H * 0.86, s = H * 0.05;
      ctx.beginPath(); ctx.ellipse(x, y - s * 1.2, s * 1.4, s * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - s * 1.1, y - s, s * 0.25, s); ctx.fillRect(x + s * 0.9, y - s, s * 0.25, s);
      ctx.fillRect(x + s * 1.1, y - s * 2.1, s * 0.4, s * 0.9);
      ctx.fillRect(x - s * 0.2, y - s * 2.8, s * 0.45, s * 1.2); ctx.beginPath(); ctx.arc(x, y - s * 3.1, s * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'ruin' || kind === 'find' || kind === 'relic') {
    stars(120);
    ridge(H * 0.7, H * 0.12, '#141a26', 1);
    const cx = W * 0.5, base = H * 0.86;
    if (kind === 'ruin') {
      glow(cx, base - H * 0.2, H * 0.45, '#7fb0d8', 0.3);
      ctx.fillStyle = '#0b0d12';
      for (let i = -3; i <= 3; i++) { const h = H * (0.18 + (i % 2 ? 0.08 : 0.16) + R() * 0.04); ctx.fillRect(cx + i * W * 0.06 - W * 0.012, base - h, W * 0.024, h); }
      ctx.fillRect(cx - W * 0.1, base - H * 0.36, W * 0.2, H * 0.03);
    } else {
      glow(cx, base - H * 0.2, H * 0.6, accent, 0.65);
      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(cx - W * 0.09, base - H * 0.1, W * 0.18, H * 0.1); // altar
      ctx.fillRect(cx - W * 0.11, base - H * 0.12, W * 0.22, H * 0.025);
      // the object, lit from within
      ctx.save(); ctx.translate(cx, base - H * 0.24);
      ctx.fillStyle = accent; ctx.shadowColor = accent; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.moveTo(0, -H * 0.09); ctx.lineTo(H * 0.06, 0); ctx.lineTo(0, H * 0.09); ctx.lineTo(-H * 0.06, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, d = H * (0.1 + R() * 0.3); ctx.fillStyle = hexA(accent, 0.3 + R() * 0.6); ctx.fillRect(cx + Math.cos(a) * d, base - H * 0.24 + Math.sin(a) * d * 0.7, 2, 2); }
      people(cx - W * 0.25, base, 3, H * 0.04);
    }
    ridge(H * 0.9, H * 0.04, '#07080c', 3);
  } else if (kind === 'threat') {
    stars(20);
    glow(W * 0.7, H * 0.3, H * 0.4, '#a0c060', 0.2);
    ridge(H * 0.72, H * 0.1, '#0f1610', 1);
    ctx.fillStyle = '#070a07';
    for (let i = 0; i < 26; i++) { const x = R() * W, h = H * (0.25 + R() * 0.3), w = H * 0.07; ctx.beginPath(); ctx.moveTo(x, H * 0.92 - h); ctx.lineTo(x + w, H * 0.92); ctx.lineTo(x - w, H * 0.92); ctx.fill(); }
    ctx.fillRect(0, H * 0.9, W, H * 0.1);
    for (let i = 0; i < 6; i++) { const x = W * (0.2 + R() * 0.6), y = H * (0.7 + R() * 0.15); ctx.fillStyle = '#e8d040'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.arc(x + 7, y, 2, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === 'tech') {
    glow(W * 0.5, H * 0.55, W * 0.45, accent, 0.45);
    glow(W * 0.32, H * 0.4, H * 0.3, '#ffcf7a', 0.5);
    // shelves
    ctx.fillStyle = '#0d0906';
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(W * 0.62, H * (0.2 + s * 0.2), W * 0.3, H * 0.02);
      for (let b = 0; b < 12; b++) { ctx.fillStyle = `hsl(${20 + R() * 30},${30 + R() * 20}%,${12 + R() * 10}%)`; ctx.fillRect(W * 0.63 + b * W * 0.024, H * (0.2 + s * 0.2) - H * (0.1 + R() * 0.05), W * 0.018, H * (0.1 + R() * 0.05)); }
      ctx.fillStyle = '#0d0906';
    }
    // desk, candle and the open book
    ctx.fillStyle = '#0a0705'; ctx.fillRect(W * 0.12, H * 0.72, W * 0.6, H * 0.28);
    ctx.fillStyle = '#e8dcb5'; ctx.fillRect(W * 0.31, H * 0.36, 4, H * 0.08);
    ctx.fillStyle = '#ffcf7a'; ctx.beginPath(); ctx.ellipse(W * 0.31 + 2, H * 0.34, 3, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(W * 0.45, H * 0.68);
    ctx.fillStyle = '#efe2c0'; ctx.shadowColor = accent; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.moveTo(-W * 0.12, 0); ctx.quadraticCurveTo(-W * 0.06, -H * 0.06, 0, -H * 0.02); ctx.quadraticCurveTo(W * 0.06, -H * 0.06, W * 0.12, 0); ctx.lineTo(W * 0.12, H * 0.03); ctx.lineTo(-W * 0.12, H * 0.03); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = hexA(accent, 0.8); ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(W * 0.35, H * (0.665 + i * 0.008)); ctx.lineTo(W * 0.43, H * (0.665 + i * 0.008)); ctx.stroke(); }
  } else if (kind === 'war') {
    glow(W * 0.5, H * 0.9, W * 0.6, '#ff6a2a', 0.45);
    ridge(H * 0.7, H * 0.12, '#250b0c', 1);
    for (let i = 0; i < 5; i++) { const x = W * (0.1 + R() * 0.8); glow(x, H * 0.78, H * 0.12, '#ff9040', 0.6); ctx.fillStyle = 'rgba(40,20,20,.35)'; ctx.beginPath(); ctx.ellipse(x + 10, H * 0.5, 30, 70, 0.3, 0, Math.PI * 2); ctx.fill(); }
    flag(W * 0.2, H * 0.86, H * 0.42, o.color, o.arms);
    flag(W * 0.78, H * 0.86, H * 0.42, o.otherColor, o.otherArms);
    // crossed blades
    ctx.save(); ctx.translate(W * 0.5, H * 0.45); ctx.strokeStyle = '#e8dcb5'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const a of [-0.8, 0.8]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, -H * 0.2); ctx.lineTo(0, H * 0.16); ctx.stroke(); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-H * 0.05, H * 0.1); ctx.lineTo(H * 0.05, H * 0.1); ctx.stroke(); ctx.restore(); ctx.lineWidth = 4; }
    ctx.restore();
    ridge(H * 0.92, H * 0.04, '#0a0405', 3);
  } else if (kind === 'settled') {
    glow(W * 0.8, H * 0.2, H * 0.3, '#fff4c0', 0.6);
    ridge(H * 0.62, H * 0.1, '#5a7060', 1);
    ridge(H * 0.76, H * 0.08, '#3f5a38', 2);
    ctx.fillStyle = '#2e4428'; ctx.fillRect(0, H * 0.82, W, H * 0.18);
    for (let i = 0; i < 6; i++) {
      const x = W * (0.3 + i * 0.07), y = H * (0.84 - (i % 2) * 0.03), s = H * 0.06;
      ctx.fillStyle = '#5a4030'; ctx.fillRect(x - s * 0.6, y - s, s * 1.2, s);
      ctx.fillStyle = '#7a3a28'; ctx.beginPath(); ctx.moveTo(x - s * 0.8, y - s); ctx.lineTo(x, y - s * 1.7); ctx.lineTo(x + s * 0.8, y - s); ctx.fill();
      ctx.fillStyle = 'rgba(220,220,220,.25)'; ctx.beginPath(); ctx.ellipse(x + s * 0.3, y - s * 2.4 - i * 2, s * 0.25, s * 0.5, 0.3, 0, Math.PI * 2); ctx.fill();
    }
    flag(W * 0.24, H * 0.86, H * 0.38, o.color, o.arms);
  } else { // home
    stars(80);
    ridge(H * 0.66, H * 0.12, '#3b2c2e', 1);
    ridge(H * 0.8, H * 0.08, '#19151a', 3);
    // the capital ahead, a fire by the road
    const hx = W * 0.75, base = H * 0.72;
    ctx.fillStyle = '#0c0a0d';
    for (const [dx, th] of [[-2, 0.12], [-1, 0.18], [0, 0.25], [1, 0.16], [2, 0.11]]) ctx.fillRect(hx + dx * W * 0.03 - W * 0.012, base - H * th, W * 0.024, H * th + H * 0.1);
    for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(255,${190 + R() * 40},90,.8)`; ctx.fillRect(hx - W * 0.07 + R() * W * 0.14, base - R() * H * 0.15, 2, 3); }
    flag(hx, base - H * 0.25, H * 0.25, o.color, o.arms);
    glow(W * 0.3, H * 0.86, H * 0.2, '#ffa040', 0.7);
    ctx.fillStyle = '#ffb050'; ctx.beginPath(); ctx.moveTo(W * 0.3 - 6, H * 0.88); ctx.lineTo(W * 0.3, H * 0.84); ctx.lineTo(W * 0.3 + 6, H * 0.88); ctx.fill();
    people(W * 0.38, H * 0.9, 4, H * 0.04);
  }
  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
