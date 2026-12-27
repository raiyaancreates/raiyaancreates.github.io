// Small synthesised sounds, so there are no audio files to load.
let ctx, out, muted = false;
try { muted = localStorage.getItem('para.mute') === '1'; } catch {}
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; try { localStorage.setItem('para.mute', muted ? '1' : '0'); } catch {} return muted; }
export function unlock() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume();
}
function tone(f, at, len, vol = 0.2, type = 'sine', to) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
function knock(at, vol = 0.3, f = 1800) {
  const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * 0.04), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
  const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.5; g.gain.value = vol; s.connect(q).connect(g).connect(out); s.start(t);
}
const bell = (at, v = 0.16) => { tone(1318, at, 0.5, v); tone(2637, at, 0.3, v / 3); tone(1975, at, 0.35, v / 4); };
const S = {
  roll: () => [0, 0.07, 0.13, 0.22, 0.34, 0.5].forEach((t, i) => knock(t, 0.5 - i * 0.05, 1500 + (i % 3) * 500)),
  step: () => knock(0, 0.22, 900),
  buy: () => { knock(0, 0.35, 700); tone(660, 0.05, 0.12, 0.13); tone(990, 0.13, 0.25, 0.13); },
  pay: () => { tone(520, 0, 0.12, 0.12, 'triangle'); tone(390, 0.09, 0.2, 0.12, 'triangle'); },
  gain: () => { tone(784, 0, 0.12, 0.12); tone(1175, 0.08, 0.25, 0.12); },
  tram: () => { bell(0); bell(0.17); },
  horn: () => { tone(330, 0, 0.16, 0.09, 'square'); tone(415, 0, 0.16, 0.06, 'square'); tone(330, 0.22, 0.3, 0.09, 'square'); tone(415, 0.22, 0.3, 0.06, 'square'); },
  card: () => { knock(0, 0.18, 3000); tone(587, 0.04, 0.2, 0.1, 'triangle'); },
  lock: () => { knock(0, 0.5, 400); knock(0.12, 0.5, 300); tone(140, 0, 0.4, 0.2, 'triangle', 80); },
  bid: () => tone(880, 0, 0.09, 0.12, 'triangle'),
  build: () => { knock(0, 0.4, 800); knock(0.12, 0.4, 1000); knock(0.24, 0.4, 1200); },
  offer: () => { tone(698, 0, 0.12, 0.13); tone(880, 0.12, 0.22, 0.13); },
  turn: () => { bell(0, 0.2); },
  chat: () => tone(1046, 0, 0.07, 0.07),
  set: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.13)),
  out: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.35, 0.13, 'triangle')),
  win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.12, 0.4, 0.15)),
};
export function play(name) { if (muted || !ctx || ctx.state !== 'running' || document.hidden) return; try { S[name] && S[name](); } catch {} }
export function buzz(ms) { if (!muted && navigator.vibrate) try { navigator.vibrate(ms); } catch {} }
