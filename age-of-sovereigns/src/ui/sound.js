// UX-01 feedback: short synthesised cues, so an order is heard as well as seen. No sound files:
// each cue is a few oscillator notes through one gain, made the first time the player acts (browsers
// only allow audio after a gesture). The volume is a setting; 0 is silence.

let ac = null, master = null, last = {};
const CUES = {
  select: [[660, 0.05, 'triangle', 0.5]],
  order: [[520, 0.06, 'triangle', 0.7], [780, 0.08, 'triangle', 0.6, 0.05]],
  error: [[220, 0.12, 'square', 0.35], [180, 0.14, 'square', 0.3, 0.09]],
  build: [[392, 0.07, 'sine', 0.8], [523, 0.07, 'sine', 0.7, 0.06], [659, 0.12, 'sine', 0.6, 0.12]],
  war: [[147, 0.35, 'sawtooth', 0.45], [110, 0.5, 'sawtooth', 0.4, 0.18]],
  alert: [[880, 0.08, 'sine', 0.5], [880, 0.08, 'sine', 0.4, 0.14]],
};

export function cue(name, volume = 0.5) {
  if (!volume || !CUES[name]) return;
  const now = performance.now();
  if (now - (last[name] || 0) < 70) return; // a box of ten armies is one sound, not ten
  last[name] = now;
  try {
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); master = ac.createGain(); master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    master.gain.value = Math.max(0, Math.min(1, volume)) * 0.25;
    const t0 = ac.currentTime;
    for (const [f, d, type, g, at = 0] of CUES[name]) {
      const o = ac.createOscillator(), v = ac.createGain();
      o.type = type; o.frequency.value = f;
      v.gain.setValueAtTime(0.0001, t0 + at);
      v.gain.exponentialRampToValueAtTime(g, t0 + at + 0.012);
      v.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
      o.connect(v); v.connect(master); o.start(t0 + at); o.stop(t0 + at + d + 0.02);
    }
  } catch (e) { /* no audio: the cue is only a courtesy */ }
}
