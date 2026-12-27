import { Game } from './shared/engine.js';
import { botStep } from './shared/bot.js';
import { winChance } from './shared/odds.js';

const $ = (id) => document.getElementById(id);
const COLORS = [ // face, edge, ink
  ['#ff4b3e', '#d4301f', '#fff'], ['#2f7bff', '#1a5cd6', '#fff'], ['#ffc21a', '#dd9f00', '#3b2b00'], ['#12a35c', '#0a7d45', '#fff'],
  ['#9b51f5', '#7630cf', '#fff'], ['#ff8a1f', '#d96a04', '#3d1c00'], ['#1fc4da', '#0a9bb0', '#00323a'], ['#2f323a', '#101114', '#fff'],
];
const EMOTES = ['😂', '😡', '👀', '🤝', '💀'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const outCubic = (t) => 1 - (1 - t) ** 3;
const buzz = (p) => { if (!demo && navigator.vibrate) navigator.vibrate(p); };

// ---------- state ----------
let S = null;            // the game on screen
let me = -1, code = '', token = '', lobby = null, demo = null;
let hidden = 0;          // bonus die troops not revealed yet
const pend = new Map();  // troops I placed that the server has not confirmed
const seen = JSON.parse(store.get('gl-seen') || '{}');

const live = () => S && !S.over && S.round > 0;
const ghost = () => me >= 0 && S.players[me] && !S.players[me].alive;
const myGo = () => !demo && live() && me >= 0 && S.players[me].alive && (S.mode === 'live' || S.cur === me);
const unsent = () => [...pend.values()].reduce((a, b) => a + b, 0);
const hand = () => (S && me >= 0 ? S.players[me].reserve - hidden : 0);

function load(m) {
  S = m; S.fx = []; S.battles = []; S.floats = []; S.focus = 0; S.shake = 0;
  pend.clear(); hidden = 0; drag = null; sel = -1;
  S.cells = m.map.lands.map((l, i) => {
    let r = 1e9;
    l.p.forEach(([x, y], k) => { const [u, v] = l.p[(k + 1) % l.p.length], len = Math.hypot(u - x, v - y) || 1; r = Math.min(r, Math.abs((v - y) * (l.x - x) - (u - x) * (l.y - y)) / len); });
    const [o, t] = m.lands[i];
    return { path: soft(l.p, 20), x: l.x, y: l.y, r, n: l.n, reg: l.r, o, t, vo: o, vt: t, s: m.fresh && !calm ? 0 : 1, sv: 0, wait: m.fresh ? (l.x + l.y) / 5 : 0, flood: null, flash: 0 };
  });
  S.badge = new Map(m.map.regions.map((r) => [r.badge, r.bonus]));
  S.born = performance.now();
  layout(); wake();
}

function soft(p, rad) { // polygon with rounded corners
  const path = new Path2D(), n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  path.moveTo(...mid(p[n - 1], p[0]));
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    path.arcTo(b[0], b[1], c[0], c[1], Math.min(rad, Math.hypot(a[0] - b[0], a[1] - b[1]) / 2.6, Math.hypot(c[0] - b[0], c[1] - b[1]) / 2.6));
    path.lineTo(...mid(b, c));
  }
  path.closePath();
  return path;
}

// ---------- drawing ----------
const canvas = $('c'), ctx = canvas.getContext('2d');
let view = { k: 1, x: 0, y: 0, d: 1 }, awake = 0, running = false, last = 0, sharp = 3, slow = 0;

function layout() {
  const d = Math.min(devicePixelRatio || 1, sharp), w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  if (!S) return;
  const z = $('zone').getBoundingClientRect(), k = Math.min(z.width / S.map.w, z.height / S.map.h);
  view = { k, d, x: z.left + (z.width - S.map.w * k) / 2, y: z.top + (z.height - S.map.h * k) / 2 };
}

function wake(ms = 700) { awake = Math.max(awake, performance.now() + ms); if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

function frame(now) {
  // A phone that cannot keep up gets fewer pixels, never fewer frames.
  slow = clamp(slow + (now - last > 24 ? 1 : -1), 0, 45);
  if (slow === 45 && sharp > 1.5) { sharp -= 0.5; slow = 0; layout(); }
  const dt = Math.min(0.032, (now - last) / 1000); last = now;
  if (S) { step(now, dt); draw(now); }
  const mustRun = now < awake || (S && (S.battles.length || S.fx.length || S.floats.length || drag || (myGo() && hand() > 0 && !calm)));
  if (mustRun && !document.hidden) requestAnimationFrame(frame); else running = false;
}

function step(now, dt) {
  for (const b of [...S.battles]) {
    const q = clamp((now - b.t0) / b.dur, 0, 1), i = Math.min(b.steps.length - 1, Math.floor(q * b.steps.length));
    if (i !== b.i) { b.i = i; const [x, y] = b.steps[i]; S.cells[b.e.a].vt = 1 + x; S.cells[b.e.b].vt = y; if (b.mine) sound.tick(i / b.steps.length); }
    if (q >= 1) settle(b);
  }
  for (const c of S.cells) {
    if (now - S.born < c.wait) continue;
    c.sv += (1 - c.s) * 520 * dt; c.sv *= Math.exp(-17 * dt); c.s += c.sv * dt;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 2.2);
    if (c.flood && now - c.flood.t0 > c.flood.dur) c.flood = null;
    if (!busy(c)) { const t = c.t + (pend.get(c) || 0); c.vt = Math.abs(t - c.vt) < 0.6 ? t : c.vt + (t - c.vt) * Math.min(1, dt * 18); }
  }
  for (const f of S.fx) { f.x += f.u * dt; f.y += f.v * dt; f.u *= 1 - 3 * dt; f.v *= 1 - 3 * dt; f.a -= dt / f.life; }
  S.fx = S.fx.filter((f) => f.a > 0);
  S.floats = S.floats.filter((f) => now - f.t0 < f.dur);
  S.focus += ((source() >= 0 ? 1 : 0) - S.focus) * Math.min(1, dt * 16);
  S.shake *= Math.exp(-9 * dt);
}

const busy = (c) => S.battles.some((b) => S.cells[b.e.a] === c || S.cells[b.e.b] === c);
const source = () => (drag?.from ?? -1) >= 0 && drag.moved ? drag.from : sel;

function draw(now) {
  const { k, d, x, y } = view, src = source(), breathe = myGo() && hand() > 0 && !calm ? (Math.sin(now / 260) + 1) / 2 : 0;
  const jx = S.shake > 0.3 ? (Math.random() - 0.5) * S.shake : 0, jy = S.shake > 0.3 ? (Math.random() - 0.5) * S.shake : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k * d, 0, 0, k * d, (x + jx) * d, (y + jy) * d);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineCap = 'round';

  // Lands of one region sit on a shared plate. Held by one player, they melt into a single piece.
  const whole = new Set();
  ctx.lineJoin = 'round';
  S.map.regions.forEach((r, id) => {
    const cells = r.lands.map((l) => S.cells[l]), o = cells[0].vo;
    if (cells.some((c) => c.s < 0.9)) return;
    const held = cells.every((c) => c.vo === o && !c.flood) && r.lands.every((l) => press !== l && l !== src);
    ctx.globalAlpha = held && src >= 0 ? 1 - 0.68 * S.focus : 1; ctx.lineWidth = held ? 13 : 15;
    const rim = (color, down) => { ctx.fillStyle = ctx.strokeStyle = color; ctx.translate(0, down); for (const c of cells) { ctx.stroke(c.path); if (held) ctx.fill(c.path); } ctx.translate(0, -down); };
    if (!held) return rim('#e6e6eb', 5);
    whole.add(id);
    rim(COLORS[o][1], 9); rim(COLORS[o][0], 0);
    ctx.globalAlpha *= 0.55; ctx.strokeStyle = COLORS[o][1]; ctx.lineWidth = 4; ctx.beginPath();
    for (const [x1, y1, x2, y2] of r.seams) { ctx.moveTo(x1 + (x2 - x1) * 0.14, y1 + (y2 - y1) * 0.14); ctx.lineTo(x2 - (x2 - x1) * 0.14, y2 - (y2 - y1) * 0.14); }
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  S.cells.forEach((c, i) => {
    if (c.s < 0.02) return;
    const near = src < 0 || i === src || (c.n.includes(src));
    const mine = c.vo === me && !demo, col = COLORS[c.vo];
    const grow = c.s + (mine && src < 0 && !whole.has(c.reg) ? breathe * 0.022 : 0) + (i === src ? 0.05 : 0) + (press === i ? -0.05 : 0);
    ctx.save();
    ctx.translate(c.x, c.y); ctx.scale(grow, grow); ctx.translate(-c.x, -c.y);
    ctx.globalAlpha = near ? 1 : 1 - 0.68 * S.focus;
    const melted = whole.has(c.reg);
    if (!melted) { ctx.translate(0, 9); ctx.fillStyle = col[1]; ctx.fill(c.path); ctx.translate(0, -9); }
    if (melted && grow < 1.03) { /* already drawn with its region */ } else if (c.flood) {
      const q = outCubic(clamp((now - c.flood.t0) / c.flood.dur, 0, 1));
      ctx.fillStyle = COLORS[c.flood.old][0]; ctx.fill(c.path);
      ctx.save(); ctx.clip(c.path); ctx.fillStyle = col[0]; ctx.beginPath(); ctx.arc(c.flood.x, c.flood.y, q * 330, 0, 7); ctx.fill(); ctx.restore();
    } else { ctx.fillStyle = col[0]; ctx.fill(c.path); }
    if (c.flash > 0) { ctx.globalAlpha *= c.flash * 0.75; ctx.fillStyle = '#fff'; ctx.fill(c.path); ctx.globalAlpha = near ? 1 : 1 - 0.68 * S.focus; }
    if (mine) { ctx.save(); ctx.clip(c.path); ctx.strokeStyle = '#fff'; ctx.lineWidth = 15; ctx.stroke(c.path); ctx.restore(); }
    const badge = S.badge.get(i), size = clamp(c.r * 0.92, 44, 62), up = badge ? size * 0.3 : 0;
    ctx.fillStyle = col[2]; ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
    ctx.fillText(Math.round(c.vt), c.x, c.y - up + 3);
    if (badge) { ctx.globalAlpha *= 0.85; ctx.font = '700 30px Inter, system-ui, sans-serif'; ctx.fillText(`+${badge}`, c.x, c.y - up + size * 0.92); }
    ctx.restore();
  });

  for (const b of S.battles) { // troops streaming across
    const A = S.cells[b.e.a], B = S.cells[b.e.b], q = (now - b.t0) / b.dur;
    ctx.fillStyle = COLORS[b.e.p][0]; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      const t = (q * 2.4 + i / 6) % 1, w = Math.sin(i * 2.4) * 15, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
      ctx.globalAlpha = Math.sin(t * Math.PI);
      ctx.beginPath(); ctx.arc(A.x + dx * t - (dy / L) * w, A.y + dy * t + (dx / L) * w, 10, 0, 7); ctx.stroke(); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  for (const f of S.fx) { ctx.globalAlpha = clamp(f.a, 0, 1); ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * f.a, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (src >= 0) aim(src);
  for (const f of S.floats) {
    const q = (now - f.t0) / f.dur;
    ctx.globalAlpha = q < 0.7 ? 1 : (1 - q) / 0.3;
    const s = f.size * (q < 0.15 ? 0.6 + q * 2.7 : 1);
    ctx.font = `800 ${s}px Inter, system-ui, sans-serif`;
    ctx.lineJoin = 'round'; ctx.lineWidth = 14; ctx.strokeStyle = '#fff'; if (!f.plain) ctx.strokeText(f.text, f.x, f.y - outCubic(q) * 80);
    ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, f.y - outCubic(q) * 80);
  }
  ctx.globalAlpha = 1;
}

function aim(src) {
  const A = S.cells[src], to = drag?.to ?? -1;
  if (!drag?.moved) return;
  const B = to >= 0 ? S.cells[to] : { x: drag.x, y: drag.y }, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, px = -dy / L, py = dx / L;
  ctx.fillStyle = '#111'; ctx.globalAlpha = to >= 0 ? 1 : 0.25;
  const e = Math.max(0, L - 34), ex = A.x + (dx / L) * e, ey = A.y + (dy / L) * e;
  ctx.beginPath(); ctx.moveTo(A.x + px * 3, A.y + py * 3); ctx.lineTo(ex + px * 11, ey + py * 11); ctx.lineTo(ex + px * 28, ey + py * 28);
  ctx.lineTo(A.x + (dx / L) * (L + 6), A.y + (dy / L) * (L + 6)); ctx.lineTo(ex - px * 28, ey - py * 28); ctx.lineTo(ex - px * 11, ey - py * 11); ctx.lineTo(A.x - px * 3, A.y - py * 3); ctx.fill();
  ctx.globalAlpha = 1;
  if (to < 0) return;
  const mine = S.cells[to].o === me, n = A.t + (pend.get(A) || 0) - 1;
  const text = mine ? `Move ${n}` : `${clamp(Math.round(winChance(n, S.cells[to].t) * 100), 1, 99)}%`;
  ctx.font = '800 58px Inter, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 56, hx = clamp(Math.min(B.x, S.map.w), w / 2, S.map.w - w / 2), hy = Math.max(-20, Math.min(B.y, drag.y) - 165);
  ctx.beginPath(); ctx.roundRect(hx - w / 2, hy - 46, w, 92, 46); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(text, hx, hy + 4);
}

// ---------- effects ----------
function float(c, text, color, size = 62, plain) { S.floats.push({ x: c.x, y: c.y - 40, text, c: color, size, plain, t0: performance.now(), dur: plain ? 1600 : 900 }); wake(1700); }
function burst(c, color, n) {
  if (calm) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 160 + Math.random() * 420; S.fx.push({ x: c.x, y: c.y, u: Math.cos(a) * v, v: Math.sin(a) * v, r: 8 + Math.random() * 12, a: 1, life: 0.35 + Math.random() * 0.3, c: color }); }
}
const kick = (c, v) => { if (!calm) c.sv += v; };

function flood(c, o, from, dur = 420) {
  const dx = from.x - c.x, dy = from.y - c.y, L = Math.hypot(dx, dy) || 1;
  c.flood = calm ? null : { old: c.vo, x: c.x + (dx / L) * c.r, y: c.y + (dy / L) * c.r, t0: performance.now(), dur };
  c.vo = o;
}

function settle(b) {
  S.battles.splice(S.battles.indexOf(b), 1);
  const { e } = b, A = S.cells[e.a], B = S.cells[e.b], hurt = e.foe === me;
  A.vt = e.at; B.vt = e.bt;
  if (e.win) {
    const old = B.vo;
    flood(B, e.p, A); kick(B, 5);
    burst(B, COLORS[old][0], b.mine || hurt ? 14 : 6);
    if (b.mine) { sound.take(e.chain); buzz(12); if (e.chain > 1) float(B, `×${e.chain}`, COLORS[e.p][1]); }
    if (hurt) { sound.lose(); buzz([30, 40, 30]); S.shake = calm ? 0 : 5; }
    const r = S.map.regions[B.reg];
    if (r.lands.every((l) => S.cells[l].vo === e.p)) {
      r.lands.forEach((l) => { S.cells[l].flash = 1; kick(S.cells[l], 3); });
      if (b.mine) { sound.region(); toast(`Region held. +${r.bonus} every round`); }
    }
  } else { kick(B, 3); if (b.mine) { sound.thud(); buzz(25); float(A, 'Held off', '#111', 46); } else if (hurt) { sound.hold(); float(B, 'Held', COLORS[me][1], 50); } }
  if (e.kill && !demo) toast(hurt ? `${name(e.p)} knocked you out` : `${name(e.p)} knocked out ${name(e.foe)}`);
  wake();
}

function fight(e) {
  const A = S.cells[e.a], B = S.cells[e.b];
  for (const o of [...S.battles]) if ([o.e.a, o.e.b].some((l) => l === e.a || l === e.b)) settle(o);
  const mine = e.p === me && !demo;
  let y = e.r.reduce((s, r) => s + r[1], 0) + (e.win ? 0 : e.bt), x = e.r.reduce((s, r) => s + r[0], 0) + (e.win ? e.bt : 0);
  const steps = [[x, y]];
  for (const [al, dl] of e.r) steps.push([(x -= al), (y -= dl)]);
  A.t = e.at; B.t = e.bt; if (e.win) B.o = e.p;
  // Long, close fights are shown for longer: you watch the real dice swing.
  const dur = calm ? 60 : mine || e.foe === me ? clamp(220 + e.r.length * 65, 300, 850) : 320;
  S.battles.push({ e, steps, t0: performance.now(), dur, i: -1, mine });
  kick(A, -2.5); wake();
}

// ---------- sound: soft plucked notes, built in the browser ----------
const sound = (() => {
  let ac, out;
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const note = (semi, when = 0, len = 0.22, vol = 0.16, type = 'triangle') => {
    if (!ac || demo || ac.state !== 'running') return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.value = 261.63 * 2 ** (semi / 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const at = (i) => scale[clamp(i, 0, scale.length - 1)];
  return {
    unlock() {
      if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createDynamicsCompressor(); out.connect(ac.destination); }
      if (ac.state !== 'running') ac.resume();
    },
    place: (n) => note(at(n % 11) + 12, 0, 0.12, 0.09), tick: (q) => note(-12 + q * 5, 0, 0.05, 0.05, 'square'),
    take: (chain) => { note(at(chain - 1)); note(at(chain + 1), 0.06); note(at(chain + 3), 0.12, 0.35); },
    region: () => [0, 4, 7, 12, 16].forEach((s, i) => note(s, 0.1 + i * 0.07, 0.6, 0.13)),
    thud: () => note(-20, 0, 0.3, 0.3, 'sine'), hold: () => { note(-5); note(2, 0.07); }, lose: () => { note(-3, 0, 0.25); note(-8, 0.1, 0.4); },
    round: () => { note(7, 0, 0.18, 0.1); note(12, 0.09, 0.3, 0.1); }, die: () => note(19, 0, 0.2, 0.1), late: () => note(12, 0, 0.06, 0.06),
    win: () => [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => note(s, i * 0.1, 0.7, 0.14)), over: () => [7, 4, 0].forEach((s, i) => note(s, i * 0.16, 0.6, 0.12)),
  };
})();

// ---------- touch: tap your land to add troops, hold to pour, drag to attack or move ----------
let drag = null, sel = -1, press = -1, pour = 0;
const point = (e) => ({ x: (e.clientX - view.x) / view.k, y: (e.clientY - view.y) / view.k });

function hit({ x, y }) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let i = S.cells.findIndex((c) => ctx.isPointInPath(c.path, x, y));
  if (i < 0) { let bd = 75; S.cells.forEach((c, k) => { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; i = k; } }); }
  return i;
}

function target(p) { // the neighbour under the finger, or the one you are flicking towards
  const A = S.cells[drag.from], under = hit(p);
  if (A.n.includes(under)) return under;
  const dx = p.x - A.x, dy = p.y - A.y, L = Math.hypot(dx, dy);
  if (under === drag.from || L < 70) return -1;
  let best = -1, bd = 0.62;
  for (const n of A.n) { const c = S.cells[n], u = c.x - A.x, v = c.y - A.y, d = Math.acos(clamp((u * dx + v * dy) / (L * Math.hypot(u, v)), -1, 1)); if (d < bd) { bd = d; best = n; } }
  return best;
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock(); $('emotes').hidden = true;
  if (demo || !live() || drag || me < 0) return;
  const p = point(e), i = hit(p);
  if (i < 0) { sel = -1; return wake(); }
  const c = S.cells[i], mine = c.o === me;
  press = i; wake();
  if (sel >= 0 && S.cells[sel].n.includes(i)) { const s = sel; sel = -1; press = -1; return go(s, i); }
  sel = -1;
  if (!ghost() && !myGo()) { toast(S.mode === 'turns' ? `${name(S.cur)} is playing` : 'Hold on'); return; }
  if (!mine && !ghost()) { toast(`${name(c.o)}. Hold all ${S.map.regions[c.reg].lands.length} here for +${S.map.regions[c.reg].bonus}`); return; }
  canvas.setPointerCapture?.(e.pointerId);
  drag = { id: e.pointerId, from: i, to: -1, moved: false, poured: 0, ...p, sx: e.clientX, sy: e.clientY };
  if (hand() > 0) pour = setTimeout(pouring, 230);
});
function pouring() {
  if (!drag || drag.moved || hand() < 1) return;
  drag.poured++;
  place(drag.from, Math.min(hand(), 1 + Math.floor(drag.poured / 12)));
  pour = setTimeout(pouring, Math.max(45, 120 - drag.poured * 8));
}
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  Object.assign(drag, point(e));
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 12 && !ghost() && !drag.poured) { drag.moved = true; press = -1; clearTimeout(pour); }
  if (drag.moved) { const t = target(drag); if (t !== drag.to) { drag.to = t; if (t >= 0) buzz(6); } }
  wake();
});
function release(e, cancel) {
  press = -1;
  if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
  clearTimeout(pour);
  const g = drag; drag = null; wake();
  if (cancel || !live()) return;
  if (g.moved) { if (g.to >= 0) go(g.from, g.to); return; }
  if (g.poured) return;
  if (hand() > 0) place(g.from, 1);
  else if (!ghost()) sel = g.from;
}
canvas.addEventListener('pointerup', (e) => { sound.unlock(); release(e); });
canvas.addEventListener('pointercancel', (e) => release(e, true));
for (const ev of ['gesturestart', 'contextmenu']) document.addEventListener(ev, (e) => e.preventDefault());

function place(l, n) {
  const c = S.cells[l];
  if (n < 1 || hand() < n || (!ghost() && (c.o !== me || !myGo()))) return;
  S.players[me].reserve -= n; pend.set(c, (pend.get(c) || 0) + n);
  c.vt = c.t + pend.get(c); kick(c, 2.4);
  sound.place(c.vt); buzz(5);
  tell({ t: 'place', l, n }); hud(); wake();
}
function go(a, b) {
  const A = S.cells[a];
  if (!myGo() || A.o !== me) return;
  if (A.t + (pend.get(A) || 0) < 2) { kick(A, 3); return toast('You need 2 troops to go'); }
  if (S.cells[b].o !== me) learn('attack');
  kick(A, -3); tell({ t: 'go', a, b }); wake();
}
const learn = (k) => { if (!seen[k]) { seen[k] = 1; store.set('gl-seen', JSON.stringify(seen)); hud(); } };

// ---------- messages from the game ----------
const name = (p) => (p === me && !demo ? 'You' : S.players[p]?.name ?? '');

function onGame(m) {
  const c = S.cells;
  switch (m.t) {
    case 'round': {
      S.round = m.n; S.cur = m.cur; S.total = S.ms = m.ms; sel = -1;
      S.players.forEach((q, p) => { q.done = false; if (!q.alive) q.reserve = m.ghosts[p]; });
      for (const i of m.inc) { const mine = i.p === me && !demo; S.players[i.p].reserve = i.reserve - (mine ? unsent() : 0); if (mine) gain(i); }
      clock(); break;
    }
    case 'place': {
      const k = c[m.l]; k.t = m.v; S.players[m.p].reserve = m.reserve;
      if (m.p === me && !demo) { const left = (pend.get(k) || 0) - m.n; left > 0 ? pend.set(k, left) : pend.delete(k); S.players[me].reserve -= unsent(); } else kick(k, 1.5);
      break;
    }
    case 'move': for (const b of [...S.battles]) if ([b.e.a, b.e.b].some((l) => l === m.a || l === m.b)) settle(b);
      c[m.a].t = m.at; c[m.b].t = m.bt; kick(c[m.b], 3); if (m.p === me && !demo) sound.place(3); break;
    case 'atk': if (m.kill) { const f = S.players[m.foe]; f.alive = false; S.players[m.p].reserve = m.reserve - (m.p === me && !demo ? unsent() : 0); if (m.foe === me && !demo) { drag = null; pend.clear(); hidden = 0; f.reserve = 2; } } fight(m); break;
    case 'done': S.players[m.p].done = true; break;
    case 'name': S.players[m.p].name = m.name; break;
    case 'emote': { const l = c.filter((x) => x.o === m.p).sort((a, b) => b.t - a.t)[0]; if (l) float(l, EMOTES[m.k], '#111', 120, true); break; }
    case 'over': S.over = m; drag = null; sel = -1; if (!demo) freeze(); setTimeout(ending, demo ? 0 : 900, S); break;
  }
  hud(); wake();
}

function ending(game) {
  if (S !== game) return;
  const { winner, how, awards } = S.over, from = S.cells.filter((c) => c.vo === winner)[0] || S.cells[0];
  for (const b of [...S.battles]) settle(b);
  S.cells.forEach((c) => setTimeout(() => { if (S === game) { if (c.vo !== winner) flood(c, winner, from, 500); kick(c, 3); wake(900); } }, calm ? 0 : Math.hypot(c.x - from.x, c.y - from.y) * 0.8));
  if (demo) return;
  winner === me ? sound.win() : sound.over(); buzz(winner === me ? [20, 60, 20, 60, 60] : 40);
  $('endTitle').textContent = `${name(winner)} ${winner === me ? 'win' : 'wins'}`;
  const lines = { lucky: (v) => `won a fight with a ${v}% chance`, cursed: (v) => `lost a fight at ${v}%`, taken: (v) => `took ${v} lands, the most` };
  $('awards').replaceChildren(...[...(how === 'time' ? [[winner, `held the most, with ${S.over.lands} lands`]] : []), ...awards.map((a) => [a.p, lines[a.k](a.v)])].slice(0, 4).map(([p, text]) => {
    const li = document.createElement('li'), b = document.createElement('b'); b.textContent = name(p); li.append(b, ` ${text}`); return li;
  }));
  setTimeout(() => { if (S === game) screen('over'); }, 1000);
}

let tock = 0;
function freeze() { clearInterval(tock); const bar = $('clock').firstElementChild; bar.style.transform = getComputedStyle(bar).transform; bar.style.transition = 'none'; }
function clock() {
  clearInterval(tock);
  if (demo) return;
  const bar = $('clock').firstElementChild, end = performance.now() + S.ms;
  $('clock').className = ''; bar.style.transition = 'none'; bar.style.transform = `scaleX(${S.ms / S.total})`; bar.offsetWidth;
  bar.style.transition = `transform ${S.ms}ms linear`; bar.style.transform = 'scaleX(0)';
  tock = setInterval(() => { const left = end - performance.now(); if (left < 5200 && left > 200 && !S.over) { $('clock').className = 'late'; if (myGo() && !S.players[me].done) sound.late(); } if (left < 0) clearInterval(tock); }, 1000);
}

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
let gainTimers = [];
function gain({ land, region, die }) {
  gainTimers.forEach(clearTimeout); gainTimers = [];
  const later = (f, ms) => gainTimers.push(setTimeout(f, ms)), face = (n) => [...$('die').children].forEach((d, i) => { d.style.opacity = PIPS[n].includes(i) ? 1 : 0; });
  hidden = die; sound.round();
  $('gainText').textContent = `+${land} land${region ? `\n+${region} region` : ''}`;
  $('die').style.display = die ? '' : 'none';
  $('hand').className = 'gaining';
  if (die) {
    $('die').className = 'roll';
    if (!calm) for (let i = 0; i < 7; i++) later(() => face(1 + ((i * 5 + die) % 6)), i * 80); else face(die);
    later(() => { face(die); $('die').className = 'land'; hidden = 0; sound.die(); buzz(10); bump(); hud(); }, calm ? 50 : 620);
  }
  later(() => { $('hand').className = ''; }, 2000);
}
function bump() { const r = $('reserve'); r.classList.remove('bump'); r.offsetWidth; r.classList.add('bump'); }

// ---------- panels ----------
function hud() {
  if (!S || demo) return;
  $('round').textContent = `Round ${clamp(S.round, 1, S.rounds)} of ${S.rounds}`;
  $('goal').textContent = `First to ${S.goal} lands`;
  const who = $('who'); who.classList.toggle('turns', S.mode === 'turns' && !S.over);
  while (who.children.length > S.players.length) who.lastChild.remove();
  S.players.forEach((q, p) => {
    let li = who.children[p];
    if (!li) { li = document.createElement('li'); li.append(document.createElement('b'), document.createElement('span'), document.createElement('u')); who.append(li); }
    const n = S.cells.filter((c) => c.o === p).length, [b, s] = li.children;
    li.style.cssText = `--c:${COLORS[p][0]};--i:${COLORS[p][2]};--p:${Math.min(1, n / S.goal)}`;
    const up = +b.textContent < n && b.textContent !== '';
    b.textContent = q.alive ? n : '👻'; s.textContent = p === me ? 'You' : q.name;
    li.className = [p === me && 'me', !q.alive && 'out', q.done && S.mode === 'live' && !S.over && 'done', p === S.cur && 'go', up && 'up'].filter(Boolean).join(' ');
  });
  document.querySelector('footer').style.visibility = S.over ? 'hidden' : '';
  if (me < 0) { $('reserve').className = 'zero'; $('hint').textContent = 'You join in the next game.'; $('done').hidden = $('say').hidden = true; return; }
  $('say').hidden = false;
  const n = hand(), q = S.players[me], r = $('reserve');
  r.textContent = n; r.classList.toggle('zero', n < 1);
  $('done').hidden = !q.alive; $('done').disabled = !myGo() || q.done; $('done').classList.toggle('wait', q.done || !myGo());
  $('done').textContent = q.done ? 'Waiting' : 'Done';
  $('hint').textContent = !q.alive ? (n ? 'You are a ghost. Tap any land to help it.' : 'Haunting. More troops next round.')
    : !myGo() ? (S.cur >= 0 ? `${name(S.cur)} is playing.` : 'Get ready.')
    : n > 0 ? (seen.pour ? 'to place' : 'Tap your land to add troops. Hold to pour.')
    : q.done ? 'You can still move.' : seen.attack ? 'Drag to attack.' : 'Drag to a neighbour to attack.';
  if (n < 1 && q.alive && myGo() && S.round > 1) learn('pour');
}

function screen(s) { document.body.dataset.screen = s; layout(); wake(); }
let toastTimer; function toast(text) { $('toast').textContent = text; $('toast').className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').className = ''; }, 1700); }

const MODES = { live: 'Everyone plays at the same time. About 6 minutes.', turns: 'One at a time, up to 30 seconds each. Better with 2 to 4 people.' };
let seatCount = 0;
function showLobby(m) {
  lobby = m;
  const mine = m.seats[mySeat], host = !!mine?.host;
  $('roomCode').textContent = m.code;
  $('seats').replaceChildren(...Array.from({ length: 8 }, (_, i) => {
    const li = document.createElement('li'), q = m.seats[i];
    if (!q) { li.textContent = 'Empty'; return li; }
    li.style.cssText = `--c:${COLORS[i][0]};--i:${COLORS[i][2]}`; li.textContent = q.name;
    const note = i === mySeat ? 'you' : q.away ? 'away' : q.bot ? 'bot' : '';
    const sm = document.createElement('small'); sm.textContent = q.wins ? `${'★'.repeat(Math.min(q.wins, 5))} ${note}` : note; li.append(sm);
    if (q.away) li.classList.add('away'); if (i >= seatCount) li.classList.add('in');
    return li;
  }));
  seatCount = m.seats.length;
  document.querySelectorAll('.seg button').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.mode === m.mode); b.disabled = !host && b.dataset.mode !== m.mode; });
  $('modeNote').textContent = MODES[m.mode];
  $('botLess').disabled = !host || !m.seats.some((q) => q.bot); $('botMore').disabled = !host || m.seats.length > 7;
  $('start').disabled = !host || m.seats.length < 2; $('start').textContent = host ? 'Start' : 'Waiting for host';
  const on = m.seats.filter((q) => !q.bot && !q.away), yes = on.filter((q) => q.ready).length;
  $('again').disabled = !!mine?.ready;
  $('again').textContent = !yes ? 'Play again' : `${yes} of ${on.length} ready${m.again ? ', starting soon' : ''}`;
  if (!S || demo) screen('lobby');
}

// ---------- connection ----------
let ws = null, mySeat = -1, retry = 0, retryTimer = 0, heard = 0, wantCode = '';
const tell = (m) => { if (!demo && ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const server = () => { const s = document.querySelector('meta[name=game-server]').content; return s || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/`; };

function connect(room) {
  clearTimeout(retryTimer); wantCode = room;
  const s = (ws = new WebSocket(server()));
  s.onopen = () => { heard = Date.now(); s.send(JSON.stringify({ t: 'join', code: room, name: store.get('gl-name') || '', token: room ? store.get(`gl-${room}`) || '' : '' })); };
  s.onmessage = (e) => { if (ws !== s) return; heard = Date.now(); receive(JSON.parse(e.data)); };
  s.onclose = (e) => {
    if (ws !== s) return; ws = null;
    if (e.code === 4001) { goHome(); return note('You opened this room somewhere else.'); }
    if (!code) { goHome(); return note('Could not reach the game. Try again.'); }
    if (retry) toast('Reconnecting');
    retryTimer = setTimeout(connect, Math.min(4000, 300 * 1.7 ** retry++), code);
  };
}

function receive(m) {
  if (m.t === 'you') {
    retry = 0; code = m.code; mySeat = m.seat; me = m.player; store.set(`gl-${code}`, m.token);
    if (location.hash.slice(1) !== code) history.replaceState(null, '', `#${code}`);
  } else if (m.t === 'lobby') showLobby(m);
  else if (m.t === 'state') { stopDemo(); load(m); screen(m.over ? 'over' : 'game'); hud(); if (m.over) ending(S); else if (S.round) clock(); awakeLock(); }
  else if (m.t === 'no') { const why = m.why; code = ''; ws.onclose = null; ws.close(); ws = null; goHome(); note({ gone: 'That room has closed.', full: 'That room is full.', busy: 'Too many rooms right now.' }[why]); }
  else if (m.t === 'sync') { if (!S || demo) return; const c = S.cells[m.l]; if (c) { pend.delete(c); if (m.v !== undefined) c.t = m.v; } if (me >= 0) S.players[me].reserve = m.reserve; hud(); wake(); }
  else if (m.t === 'nope') { if (S && !demo) kick(S.cells[m.a], 3); }
  else if (m.t !== 'pong' && S && !demo) onGame(m);
}

setInterval(() => { if (!ws || ws.readyState !== 1) return; if (Date.now() - heard > 9000) { const s = ws; s.onclose({}); s.onclose = null; s.close(); } else tellRaw({ t: 'ping' }); }, 3000);
const tellRaw = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  layout(); wake(); awakeLock();
  if (code && (!ws || Date.now() - heard > 4000)) { if (ws) { ws.onclose = null; ws.close(); } retry = 0; connect(code); }
});
async function awakeLock() { try { if (live() && !demo) await navigator.wakeLock?.request('screen'); } catch { /* battery saver */ } }

// ---------- home ----------
const note = (t) => { $('homeNote').textContent = t || ''; };
function goHome() {
  code = ''; me = mySeat = -1; seatCount = 0; lobby = null; clearInterval(tock);
  history.replaceState(null, '', location.pathname + location.search);
  wantCode = ''; $('make').textContent = 'Make a room'; $('codeRow').hidden = false; $('make').disabled = false;
  startDemo(); screen('home');
}
function enter(room) {
  const n = $('name').value.trim();
  if (!n) { $('name').focus(); return note('Type a name first.'); }
  store.set('gl-name', n); note(''); sound.unlock(); $('make').disabled = true; $('name').blur();
  retry = 0; connect(room);
}
$('home').addEventListener('submit', (e) => { e.preventDefault(); enter(wantCode || ''); });
$('join').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (c.length === 4) enter(c); else { $('code').focus(); note('Room codes have 4 letters.'); } };
$('code').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('join').click(); } };
$('leave').onclick = $('endLeave').onclick = () => { tellRaw({ t: 'leave' }); if (ws) { ws.onclose = null; ws.close(); ws = null; } goHome(); };
$('invite').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${code}`;
  try { if (navigator.share) await navigator.share({ title: 'grabland', text: `Join my room, ${code}`, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (e) { if (e.name !== 'AbortError') toast(`Room code ${code}`); }
};
document.querySelectorAll('.seg button').forEach((b) => { b.onclick = () => tellRaw({ t: 'mode', mode: b.dataset.mode }); });
$('botMore').onclick = () => tellRaw({ t: 'bots', n: 1 }); $('botLess').onclick = () => tellRaw({ t: 'bots', n: -1 });
$('start').onclick = () => { sound.unlock(); tellRaw({ t: 'start' }); };
$('again').onclick = () => tell({ t: 'ready' });
$('done').onclick = () => { sel = -1; tell({ t: 'done' }); };
$('say').onclick = () => { $('emotes').hidden = !$('emotes').hidden; };
$('emotes').append(...EMOTES.map((e, k) => { const b = document.createElement('button'); b.textContent = e; b.onclick = () => { tell({ t: 'emote', k }); $('emotes').hidden = true; }; return b; }));

// The home page plays itself, using the same rules as the real game.
function startDemo() {
  stopDemo();
  const g = new Game({ names: Array(6).fill(''), emit: (e) => { if (S && demo) onGame(e); }, now: () => 0 }), mem = g.players.map(() => ({}));
  demo = setInterval(() => {
    if (document.hidden) return;
    if (g.over) { clearInterval(demo); demo = setTimeout(startDemo, 3500); return; }
    if (![...mem.keys()].sort(() => Math.random() - 0.5).some((p) => botStep(g, p, mem[p]))) g.advance();
  }, calm ? 2500 : 420);
  load({ ...g.snapshot(), fresh: true });
  g.start();
}
function stopDemo() { clearInterval(demo); clearTimeout(demo); demo = null; }

addEventListener('resize', () => { layout(); wake(); });
new ResizeObserver(() => { layout(); wake(); }).observe($('zone'));
document.fonts?.ready.then(() => wake());

$('name').value = store.get('gl-name') || '';
const linked = location.hash.slice(1).toUpperCase();
startDemo(); screen('home');
if (/^[A-Z]{4}$/.test(linked)) {
  wantCode = linked;
  if (store.get(`gl-${linked}`) && $('name').value) enter(linked);
  else { $('make').textContent = `Join room ${linked}`; $('codeRow').hidden = true; }
}
if (location.search.includes('test')) window.__gl = { feed: onGame, get S() { return S; }, get me() { return me; }, get view() { return view; }, get demo() { return demo; } };
