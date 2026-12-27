import { Game, findSet } from './shared/engine.js';
import { botStep } from './shared/bot.js';
import { winChance } from './shared/odds.js';
import { WORLD } from './shared/world.js';

const $ = (id) => document.getElementById(id);
const COLORS = [ // paint, dark edge, ink. Same order as the rows of pieces.webp
  ['#e5231b', '#8f0f0a', '#fff'], ['#1f5fe0', '#0d3184', '#fff'], ['#f8c21c', '#8a6200', '#2b1d00'], ['#148a45', '#07471f', '#fff'],
  ['#7d3bd6', '#42178a', '#fff'], ['#f58220', '#8a4100', '#2b1200'], ['#1fb6cc', '#07606d', '#00262c'], ['#30333b', '#08090b', '#fff'],
];
const LAND = ['#e3bb57', '#cf7058', '#7f9cc4', '#c2945c', '#93b06c', '#a98abb']; // North America, South America, Europe, Africa, Asia, Australia
const SIGN = [[62, 262], [196, 424], [356, 236], [446, 470], [958, 356], [738, 528]]; // where each continent's plaque hangs
const EMOTES = ['😂', '😡', '👀', '🤝', '💀'];
const FACE = 'Cinzel, "Times New Roman", serif', BODY = 'Inter, system-ui, sans-serif';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const outCubic = (t) => 1 - (1 - t) ** 3;
const buzz = (p) => { if (!demo && navigator.vibrate) navigator.vibrate(p); };

const PATHS = WORLD.lands.map((l) => { const p = new Path2D(); for (const ring of l.p) { ring.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } return p; });
const ALL = new Path2D(); PATHS.forEach((p) => ALL.addPath(p));
const EDGE = WORLD.sea[0]; // Alaska and Kamchatka meet around the back of the map
// Where land b appears when you look from land a, going around the back if that is the way.
const seenFrom = (a, b) => { const B = WORLD.lands[b]; return { x: B.x + (a === EDGE[0] && b === EDGE[1] ? -WORLD.w : a === EDGE[1] && b === EDGE[0] ? WORLD.w : 0), y: B.y }; };
const sprites = new Image(); sprites.src = 'pieces.webp'; sprites.onload = () => wake();

// ---------- state ----------
let S = null;            // the game on screen
let me = -1, code = '', token = '', lobby = null, demo = null;
const pend = new Map();  // troops I placed that the server has not confirmed
const seen = JSON.parse(store.get('gl-seen') || '{}');

const live = () => S && !S.over && S.round > 0;
const ghost = () => me >= 0 && S.players[me] && !S.players[me].alive;
const myGo = () => !demo && live() && me >= 0 && S.players[me].alive && (S.mode === 'live' || S.cur === me);
const unsent = () => [...pend.values()].reduce((a, b) => a + b, 0);
const hand = () => (S && me >= 0 ? S.players[me].reserve : 0);

function load(m) {
  S = m; S.fx = []; S.battles = []; S.floats = []; S.focus = 0; S.shake = 0;
  pend.clear(); drag = null; sel = -1; boardOld = true;
  S.cells = WORLD.lands.map((l, i) => { const [o, t] = m.lands[i]; return { i, x: l.x, y: l.y, r: l.rad, n: l.n, reg: l.r, o, t, vo: o, vt: t, s: m.fresh && !calm ? 0 : 1, sv: 0, wait: m.fresh ? l.x * 0.9 : 0, flood: null, flash: 0 }; });
  S.born = performance.now();
  layout(); wake();
}

// ---------- layout: the board is wide, so on an upright phone the whole game is drawn sideways ----------
const canvas = $('c'), ctx = canvas.getContext('2d');
let view = { k: 1, x: 0, y: 0, d: 1, u: 1 }, turned = false, stageW = 0, stageH = 0, awake = 0, running = false, last = 0, sharp = 3, slow = 0;
const base = document.createElement('canvas'), board = document.createElement('canvas'), ink = document.createElement('canvas');
const stale = new Set(); // lands whose colour on the board is out of date
let boardOld = true, baseKey = '', heldKey = '';

const toStage = (x, y) => (turned ? { x: y, y: innerWidth - x } : { x, y });

function layout() {
  const wide = ['game', 'over'].includes(document.body.dataset.screen);
  turned = wide && innerHeight > innerWidth;
  stageW = turned ? innerHeight : innerWidth; stageH = turned ? innerWidth : innerHeight;
  document.body.classList.toggle('turned', turned);
  Object.assign($('stage').style, { width: `${stageW}px`, height: `${stageH}px` });
  const d = Math.min(devicePixelRatio || 1, sharp), w = Math.round(stageW * d), h = Math.round(stageH * d);
  if (canvas.width !== w || canvas.height !== h) for (const c of [canvas, base, board, ink]) { c.width = w; c.height = h; }
  const r = $('zone').getBoundingClientRect(), a = toStage(turned ? r.right : r.left, r.top), zw = turned ? r.height : r.width, zh = turned ? r.width : r.height;
  const k = Math.min(zw / WORLD.w, zh / WORLD.h);
  view = { k, d, x: a.x + (zw - WORLD.w * k) / 2, y: a.y + (zh - WORLD.h * k) / 2, u: clamp(k / 0.58, 0.62, 2) / k }; // u: map units in one "phone pixel"
  const key = [w, h, k, view.x, view.y, document.fonts?.status].join();
  if (key !== baseKey) { baseKey = key; paintBase(); paintInk(); boardOld = true; }
}
const onMap = (c, jx = 0, jy = 0) => c.setTransform(view.k * view.d, 0, 0, view.k * view.d, (view.x + jx) * view.d, (view.y + jy) * view.d);

// ---------- the board: paper, sea, land, names ----------
const grain = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 192;
  const g = c.getContext('2d'), im = g.createImageData(192, 192);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; im.data[i] = v; im.data[i + 1] = v * 0.94; im.data[i + 2] = v * 0.8; im.data[i + 3] = Math.random() * 26; }
  g.putImageData(im, 0, 0); return c;
})();

function paintBase() {
  const g = base.getContext('2d'), { k, d, u } = view;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const sea = g.createRadialGradient(base.width / 2, base.height / 2, 0, base.width / 2, base.height / 2, Math.hypot(base.width, base.height) / 1.9);
  sea.addColorStop(0, '#c3d6d0'); sea.addColorStop(0.65, '#a9c4c0'); sea.addColorStop(1, '#7d9f9e');
  g.fillStyle = sea; g.fillRect(0, 0, base.width, base.height);
  onMap(g); g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = '#4f757333'; g.lineWidth = 0.8 * u; g.beginPath();
  for (let i = -6; i <= 18; i++) { g.moveTo(i * 84, -600); g.lineTo(i * 84, 1200); }
  for (let i = -6; i <= 14; i++) { g.moveTo(-600, i * 84 - 1); g.lineTo(1700, i * 84 - 1); }
  g.stroke();
  for (const [w, c] of [[30, '#ffffff1c'], [20, '#ffffff26'], [10, '#ffffff38']]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(ALL); } // ripples along the coast
  rose(g, 704, 440, 34);
  // sea routes
  g.setLineDash([1.5 * u, 4.5 * u]); g.lineWidth = 2 * u; g.strokeStyle = '#7b3b22';
  for (const [a, b] of WORLD.sea) for (const [p, q] of a === EDGE[0] && b === EDGE[1] ? [[a, b], [b, a]] : [[a, b]]) { const A = WORLD.lands[p], B = seenFrom(p, q); g.beginPath(); g.moveTo(A.x, A.y); g.quadraticCurveTo((A.x + B.x) / 2, (A.y + B.y) / 2 - Math.min(16, Math.abs(B.x - A.x) * 0.12), B.x, B.y); g.stroke(); }
  g.setLineDash([]);
  g.save(); g.shadowColor = '#2a180a88'; g.shadowBlur = 7 * k * d; g.shadowOffsetY = 3.5 * k * d; g.fillStyle = '#6b4d2a'; g.fill(ALL); g.restore();
  WORLD.lands.forEach((l, i) => {
    g.fillStyle = LAND[l.r]; g.fill(PATHS[i]);
    g.save(); g.clip(PATHS[i]);
    const s = g.createRadialGradient(l.x - 8, l.y - 10, 4, l.x, l.y, 105); s.addColorStop(0, '#fff6d955'); s.addColorStop(0.5, '#fff6d900'); s.addColorStop(1, '#3a210833'); g.fillStyle = s; g.fillRect(l.x - 260, l.y - 260, 520, 520);
    g.restore();
  });
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, base.width, base.height);
  const v = g.createRadialGradient(base.width / 2, base.height / 2, Math.min(base.width, base.height) * 0.45, base.width / 2, base.height / 2, Math.hypot(base.width, base.height) / 1.8);
  v.addColorStop(0, '#2a180a00'); v.addColorStop(1, '#2a180a59'); g.fillStyle = v; g.fillRect(0, 0, base.width, base.height);
}

function rose(g, x, y, r) {
  g.save(); g.translate(x, y); g.globalAlpha = 0.55; g.strokeStyle = g.fillStyle = '#5b4327'; g.lineWidth = 1;
  g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.moveTo(r * 0.52, 0); g.arc(0, 0, r * 0.52, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { const L = i % 2 ? r * 0.55 : r; g.save(); g.rotate((i * Math.PI) / 4); g.beginPath(); g.moveTo(0, -L); g.lineTo(r * 0.13, -r * 0.13); g.lineTo(0, 0); g.fill(); g.beginPath(); g.moveTo(0, -L); g.lineTo(-r * 0.13, -r * 0.13); g.lineTo(0, 0); g.closePath(); g.stroke(); g.restore(); }
  g.restore();
}

function paintOwner(g, i, o, mine) {
  const u = view.u;
  g.save(); g.clip(PATHS[i]);
  g.globalAlpha = 0.1; g.fillStyle = COLORS[o][0]; g.fill(PATHS[i]); g.globalAlpha = 1;
  if (mine) { g.strokeStyle = '#fffbe9'; g.lineWidth = 9.5 * u; g.stroke(PATHS[i]); }
  g.strokeStyle = COLORS[o][0]; g.lineWidth = (mine ? 6 : 5) * u; g.stroke(PATHS[i]);
  g.restore();
}

const shown = (c) => (c.flood ? c.flood.old : c.vo);
const holder = (r) => { const o = S.cells[r.lands[0]].vo; return r.lands.every((l) => S.cells[l].vo === o) ? o : -1; };

function paintInk() { // outlines and names never change, so they are drawn once
  const g = ink.getContext('2d'), u = view.u;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ink.width, ink.height); onMap(g); g.lineJoin = 'round';
  g.strokeStyle = '#2f1c0c'; g.lineWidth = 1.3 * u; g.stroke(ALL);
  if (view.k * 11.5 < 5.5) return;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b1808'; g.strokeStyle = '#f7ebcb99'; g.lineWidth = 2.4;
  g.font = `700 ${Math.max(9.6, 6.2 * u)}px ${FACE}`;
  WORLD.lands.forEach((l) => { const w = l.name.replace('United States', 'U.S.').split(' '), lines = w.length > 1 ? [w.slice(0, -1).join(' '), w.at(-1)] : w; lines.forEach((t, j) => { const y = l.y + 15 * u + j * 6.4 * u; g.strokeText(t, l.x, y); g.fillText(t, l.x, y); }); });
}

function paintBoard() { // who owns what. One land at a time, unless a continent changed hands
  const g = board.getContext('2d'), u = view.u, held = WORLD.regions.map(holder), key = held.join() + !!S.over;
  const copy = (c) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore(); };
  if (!boardOld && key === heldKey) {
    onMap(g); g.lineJoin = 'round';
    for (const i of stale) { const c = S.cells[i]; g.save(); g.clip(PATHS[i]); copy(base); paintOwner(g, i, shown(c), !demo && shown(c) === me); copy(ink); g.restore(); }
    return stale.clear();
  }
  boardOld = false; heldKey = key; stale.clear();
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0); onMap(g); g.lineJoin = 'round';
  S.cells.forEach((c, i) => paintOwner(g, i, shown(c), !demo && shown(c) === me));
  copy(ink);
  WORLD.regions.forEach((r, i) => {
    if (held[i] >= 0 && !S.over) for (const [w, c] of [[7, '#fff3b040'], [4, '#fff3b070'], [1.8, '#fff8d8']]) { g.strokeStyle = c; g.lineWidth = w * u; for (const l of r.lands) g.stroke(PATHS[l]); }
    sign(g, i, r, held[i]);
  });
}

function sign(g, i, r, o) {
  const [x, y] = SIGN[i], u = view.u, words = r.name.toUpperCase().split(' ');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${7.4 * u}px ${FACE}`; g.fillStyle = '#3d2712';
  words.forEach((w, j) => g.fillText(w, x, y - 13 * u - (words.length - 1 - j) * 8 * u));
  g.beginPath(); const s = 8.5 * u; g.moveTo(x - s, y - s); g.lineTo(x + s, y - s); g.lineTo(x + s, y + s * 0.3); g.quadraticCurveTo(x + s, y + s, x, y + s * 1.35); g.quadraticCurveTo(x - s, y + s, x - s, y + s * 0.3); g.closePath();
  g.fillStyle = o >= 0 ? COLORS[o][0] : LAND[i]; g.fill(); g.strokeStyle = '#3d2712'; g.lineWidth = 1.3 * u; g.stroke();
  g.font = `800 ${10.5 * u}px ${BODY}`; g.fillStyle = o >= 0 ? COLORS[o][2] : '#2b1808'; g.fillText(r.bonus, x, y + 0.6 * u);
}

// ---------- every frame ----------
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
    c.sv += (1 - c.s) * 520 * dt; c.sv *= Math.exp(-15 * dt); c.s += c.sv * dt;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 1.8);
    if (c.flood && now - c.flood.t0 > c.flood.dur) { c.flood = null; stale.add(c.i); }
    if (!busy(c)) { const t = c.t + (pend.get(c) || 0); c.vt = Math.abs(t - c.vt) < 0.6 ? t : c.vt + (t - c.vt) * Math.min(1, dt * 18); }
  }
  for (const f of S.fx) { f.x += f.u * dt; f.y += f.v * dt; f.v += 900 * dt; f.r += f.w * dt; f.a -= dt / f.life; }
  S.fx = S.fx.filter((f) => f.a > 0);
  S.floats = S.floats.filter((f) => now - f.t0 < f.dur);
  S.focus += ((source() >= 0 ? 1 : 0) - S.focus) * Math.min(1, dt * 16);
  S.shake *= Math.exp(-9 * dt);
}

const busy = (c) => S.battles.some((b) => b.e.a === c.i || b.e.b === c.i);
const source = () => (drag?.from ?? -1) >= 0 && drag.moved ? drag.from : sel;

// One plastic piece, standing on (x, y). kind: 0 infantry, 1 cavalry, 2 artillery. h is in phone pixels.
function piece(kind, o, x, y, h, turn = 0) {
  if (!sprites.naturalWidth) return;
  const s = h * view.u;
  ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn);
  ctx.drawImage(sprites, kind * 220, o * 220, 220, 220, -s / 2, -s * 0.93, s, s);
  ctx.restore();
}

function army(c, o, n, scale, lift) { // like the real game: a horse is worth 5, a cannon 10
  const u = view.u, roomy = c.r > 21, y = c.y + 9 * u - lift * u, set = [];
  if (n >= 10) { set.push([2, 0, 0, 40]); if (n >= 15 && roomy) set.unshift([1, -16, -5, 37]); }
  else if (n >= 5) { set.push([1, 0, 0, 43]); if (n >= 7 && roomy) set.push([0, -14, 2, 35]); }
  else { set.push([0, 0, 0, 38]); if (n >= 2 && roomy) set.unshift([0, -11, -3, 35]); if (n >= 3 && roomy) set.unshift([0, 11, -4, 35]); }
  ctx.save(); ctx.fillStyle = '#1b0e0440'; ctx.beginPath(); ctx.ellipse(c.x + 2 * u, c.y + 9 * u, 13 * u, 4 * u, 0, 0, 7); ctx.fill(); ctx.restore();
  for (const [k, dx, dy, h] of set) piece(k, o, c.x + dx * u, y + dy * u, h * scale);
}

function count(c, o, n, scale, own) {
  const u = view.u * scale, text = String(Math.round(n)), x = c.x + 12 * view.u, y = c.y + 5 * view.u;
  ctx.font = `800 ${11.5 * u}px ${BODY}`;
  const w = Math.max(15 * u, ctx.measureText(text).width + 8 * u);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 7.5 * u, w, 15 * u, 7.5 * u);
  ctx.fillStyle = COLORS[o][0]; ctx.fill(); ctx.strokeStyle = own ? '#fff' : COLORS[o][1]; ctx.lineWidth = (own ? 1.8 : 1.2) * u; ctx.stroke();
  ctx.fillStyle = COLORS[o][2]; ctx.fillText(text, x, y + 0.7 * u);
}

function draw(now) {
  const src = source(), u = view.u, breathe = myGo() && hand() > 0 && !calm ? (Math.sin(now / 240) + 1) / 2 : 0;
  const shake = S.shake > 0.3 ? S.shake : 0, jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
  if (boardOld || stale.size) paintBoard();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.drawImage(board, jx * view.d, jy * view.d);
  onMap(ctx, jx, jy);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineCap = ctx.lineJoin = 'round';

  for (const c of S.cells) { // land changing hands: colour washes in from the attacker's side
    if (c.flood) {
      const q = outCubic(clamp((now - c.flood.t0) / c.flood.dur, 0, 1));
      ctx.save(); ctx.clip(PATHS[c.i]); ctx.globalAlpha = 0.75 * (1 - q * 0.35); ctx.fillStyle = COLORS[c.vo][0]; ctx.beginPath(); ctx.arc(c.flood.x, c.flood.y, q * 230, 0, 7); ctx.fill(); ctx.restore();
    }
    if (c.flash > 0) { ctx.globalAlpha = c.flash * 0.8; ctx.fillStyle = '#fffbe0'; ctx.fill(PATHS[c.i]); ctx.globalAlpha = 1; }
  }
  if (S.focus > 0.02) { // choosing: dim the world, keep the source and its neighbours lit
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(24,14,6,${0.55 * S.focus})`; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
    if (src >= 0) {
      const lit = [src, ...S.cells[src].n];
      ctx.save(); const p = new Path2D(); lit.forEach((l) => p.addPath(PATHS[l])); ctx.clip(p); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(board, 0, 0); ctx.restore();
      for (const l of lit) { const foe = S.cells[l].o !== me; ctx.strokeStyle = l === (drag?.to ?? -1) || l === src ? '#fff' : foe ? '#ffe9a8' : '#ffffff88'; ctx.lineWidth = (l === (drag?.to ?? -1) ? 3.4 : 1.8) * u; ctx.stroke(PATHS[l]); }
    }
  }
  if (press >= 0 && src < 0) { ctx.globalAlpha = 0.3; ctx.fillStyle = '#fff'; ctx.fill(PATHS[press]); ctx.globalAlpha = 1; }

  const order = [...S.cells].sort((a, b) => a.y - b.y);
  for (const c of order) {
    if (c.s < 0.02 || c.vt < 0.5) continue;
    const near = src < 0 || c.i === src || S.cells[src].n.includes(c.i), mine = c.vo === me && !demo;
    ctx.globalAlpha = near ? 1 : 1 - 0.65 * S.focus;
    army(c, c.vo, Math.round(c.vt), Math.min(c.s, 1.3), (1 - Math.min(1, c.s)) * 40 + Math.max(0, c.s - 1) * 26);
  }
  for (const c of order) {
    if (c.s < 0.5) continue;
    const near = src < 0 || c.i === src || S.cells[src].n.includes(c.i), mine = c.vo === me && !demo;
    ctx.globalAlpha = near ? 1 : 1 - 0.65 * S.focus;
    count(c, c.vo, c.vt, 1 + (mine ? breathe * 0.12 : 0) + Math.max(0, c.s - 1) * 0.6, mine);
  }
  ctx.globalAlpha = 1;

  for (const b of S.battles) march(b, now);
  for (const f of S.fx) { ctx.globalAlpha = clamp(f.a * 1.6, 0, 1); piece(f.k, f.o, f.x, f.y, 24, f.r); }
  ctx.globalAlpha = 1;
  if (src >= 0) aim(src);
  for (const b of S.battles) if (b.big) dice(b, now);
  for (const f of S.floats) {
    const q = (now - f.t0) / f.dur, s = f.size * u * (q < 0.15 ? 0.6 + q * 2.7 : 1), y = f.y - outCubic(q) * 30 * u;
    ctx.globalAlpha = q < 0.7 ? 1 : (1 - q) / 0.3; ctx.font = `800 ${s}px ${BODY}`;
    if (!f.plain) { ctx.lineWidth = 4 * u; ctx.strokeStyle = '#fff8e2'; ctx.strokeText(f.text, f.x, y); }
    ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

function march(b, now) { // attackers hop across the border
  const A = S.cells[b.e.a], ahead = seenFrom(b.e.a, b.e.b), back = seenFrom(b.e.b, b.e.a), B = S.cells[b.e.b], q = (now - b.t0) / b.dur, kind = b.from >= 10 ? 2 : b.from >= 5 ? 1 : 0;
  for (let i = 0; i < 3; i++) {
    const t = clamp(q * 1.5 - i * 0.16, 0, 1); if (t <= 0 || t >= 1) continue;
    const far = ahead.x !== B.x && t > 0.5, P = far ? back : A, Q = far ? B : ahead;
    piece(i ? 0 : kind, b.e.p, P.x + (Q.x - P.x) * t, P.y + (Q.y - P.y) * t + (4 - Math.abs(Math.sin(t * Math.PI * 4)) * 7) * view.u, i ? 24 : 30);
  }
}

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function die(x, y, s, n, red, turn, lost) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  ctx.fillStyle = '#1b0e0455'; ctx.beginPath(); ctx.roundRect(-s / 2 + s * 0.06, -s / 2 + s * 0.12, s, s, s * 0.2); ctx.fill();
  const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2); g.addColorStop(0, red ? '#f0483c' : '#ffffff'); g.addColorStop(1, red ? '#a81410' : '#d9d2c0');
  ctx.globalAlpha *= lost ? 0.45 : 1; ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.2); ctx.fill();
  ctx.fillStyle = red ? '#fff' : '#1c1410';
  for (const p of PIPS[n]) { ctx.beginPath(); ctx.arc(((p % 3) - 1) * s * 0.26, (((p / 3) | 0) - 1) * s * 0.26, s * 0.095, 0, 7); ctx.fill(); }
  ctx.restore();
}

function dice(b, now) { // the real roll behind each step of the fight: red attacks, white defends
  const u = view.u, B = S.cells[b.e.b], i = clamp(b.i, 0, b.e.r.length - 1), [, , red, white] = b.e.r[i], s = 19 * u;
  const q = clamp((now - b.t0) / b.dur, 0, 1) * b.steps.length - i, rolling = q < 0.4 && !calm, w = 3 * 22 * u;
  const x = clamp(B.x, w * 0.7, WORLD.w - w * 0.7), y = B.y > 105 ? B.y - 62 * u : B.y + 58 * u;
  ctx.fillStyle = '#2a180ae6'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 6 * u, y - 25 * u, w + 12 * u, 50 * u, 9 * u); ctx.fill();
  ctx.strokeStyle = '#c9a35a'; ctx.lineWidth = 1.2 * u; ctx.stroke();
  [[red, white, true, -11.5], [white, red, false, 11.5]].forEach(([mine, theirs, isRed, dy]) => mine.forEach((n, j) => {
    const face = rolling ? 1 + ((n + j + Math.floor(q * 25)) % 6) : n, pair = theirs[j], lost = !rolling && pair !== undefined && (isRed ? n <= pair : n < pair);
    die(x + (j - 1) * 22 * u, y + dy * u, s, face, isRed, rolling ? Math.sin(q * 40 + j) * 0.5 : (j - 1) * 0.06, lost);
  }));
}

function aim(src) {
  if (!drag?.moved) return;
  const A = S.cells[src], to = drag.to, u = view.u, B = to >= 0 ? seenFrom(src, to) : { x: drag.x, y: drag.y }, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, ex = dx / L, ey = dy / L, px = -ey, py = ex;
  const e = Math.max(0, L - 17 * u), at = (t, w) => [A.x + ex * t + px * w * u, A.y + ey * t + py * w * u];
  ctx.beginPath(); ctx.moveTo(...at(6 * u, 1.5)); ctx.lineTo(...at(e, 5)); ctx.lineTo(...at(e, 11)); ctx.lineTo(...at(L, 0)); ctx.lineTo(...at(e, -11)); ctx.lineTo(...at(e, -5)); ctx.lineTo(...at(6 * u, -1.5)); ctx.closePath();
  ctx.globalAlpha = to >= 0 ? 0.95 : 0.4; ctx.fillStyle = '#c4161c'; ctx.fill(); ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 1.6 * u; ctx.stroke(); ctx.globalAlpha = 1;
  if (to < 0) return;
  const n = A.t + (pend.get(A) || 0) - 1, mine = S.cells[to].o === me, title = WORLD.lands[to].name;
  const text = mine ? `Move ${n}` : `${clamp(Math.round(winChance(n, S.cells[to].t) * 100), 1, 99)}%`;
  ctx.font = `700 ${9.5 * u}px ${FACE}`; const w = Math.max(ctx.measureText(title).width + 26 * u, 74 * u), T = S.cells[to], h = 44 * u;
  const x = clamp(T.x, w / 2, WORLD.w - w / 2), y = T.y > 110 ? Math.min(T.y, drag.y) - 66 * u : T.y + 62 * u;
  ctx.fillStyle = '#f7ebcd'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 7 * u); ctx.fill(); ctx.strokeStyle = '#7a5428'; ctx.lineWidth = 1.5 * u; ctx.stroke();
  ctx.fillStyle = '#5b3d1c'; ctx.fillText(title, x, y - 11 * u);
  ctx.font = `800 ${20 * u}px ${BODY}`; ctx.fillStyle = '#1f1307'; ctx.fillText(text, x, y + 8 * u);
}

// ---------- effects ----------
function float(c, text, color, size = 20, plain) { S.floats.push({ x: c.x, y: c.y - 26 * view.u, text, c: color, size, plain, t0: performance.now(), dur: plain ? 1700 : 950 }); wake(1800); }
function topple(c, o, n) { // beaten pieces get knocked off the board
  if (calm) return;
  for (let i = 0; i < n; i++) S.fx.push({ k: i % 4 === 3 ? 1 : 0, o, x: c.x, y: c.y, u: (Math.random() - 0.5) * 340, v: -190 - Math.random() * 200, r: 0, w: (Math.random() - 0.5) * 16, a: 1, life: 0.6 + Math.random() * 0.25 });
}
const kick = (c, v) => { if (!calm) c.sv += v; };

function flood(c, o, from, dur = 420) {
  const dx = from.x - c.x, dy = from.y - c.y, L = Math.hypot(dx, dy) || 1;
  c.flood = calm ? null : { old: c.vo, x: c.x + (dx / L) * 40, y: c.y + (dy / L) * 40, t0: performance.now(), dur };
  c.vo = o; if (calm) stale.add(c.i);
}

function settle(b) {
  S.battles.splice(S.battles.indexOf(b), 1);
  const { e } = b, A = S.cells[e.a], B = S.cells[e.b], hurt = e.foe === me && !demo;
  A.vt = e.at; B.vt = e.bt;
  if (e.win) {
    topple(B, B.vo, b.big ? 5 : 2);
    flood(B, e.p, seenFrom(e.b, e.a)); kick(B, 5);
    if (b.mine) { sound.take(e.chain); buzz(12); if (e.chain > 1) float(B, `×${e.chain}`, COLORS[e.p][0]); }
    if (hurt) { sound.lose(); buzz([30, 40, 30]); S.shake = calm ? 0 : 5; }
    const r = WORLD.regions[B.reg];
    if (r.lands.every((l) => S.cells[l].vo === e.p)) {
      r.lands.forEach((l) => { S.cells[l].flash = 1; kick(S.cells[l], 4); });
      if (!demo) { if (b.mine) sound.region(); toast(`${name(e.p)} ${b.mine ? 'hold' : 'holds'} ${r.name}. +${r.bonus} every round`); }
    }
  } else { topple(A, e.p, b.big ? 4 : 1); kick(B, 3); if (b.mine) { sound.thud(); buzz(25); float(A, 'Held off', '#5b1208', 15); } else if (hurt) { sound.hold(); float(B, 'Held', COLORS[me][1], 16); } }
  if (e.kill && !demo) toast(hurt ? `${name(e.p)} knocked you out` : `${name(e.p)} knocked out ${name(e.foe)}`);
  wake();
}

function fight(e) {
  const A = S.cells[e.a], B = S.cells[e.b];
  for (const o of [...S.battles]) if ([o.e.a, o.e.b].some((l) => l === e.a || l === e.b)) settle(o);
  const mine = e.p === me && !demo, big = !demo && (mine || e.foe === me);
  let y = e.r.reduce((s, r) => s + r[1], 0) + (e.win ? 0 : e.bt), x = e.r.reduce((s, r) => s + r[0], 0) + (e.win ? e.bt : 0);
  const from = x, steps = [[x, y]];
  for (const [al, dl] of e.r) steps.push([(x -= al), (y -= dl)]);
  A.t = e.at; B.t = e.bt; if (e.win) B.o = e.p;
  // Long, close fights are shown for longer: you watch the real dice swing.
  S.battles.push({ e, steps, from, big, mine, t0: performance.now(), dur: calm ? 300 : big ? clamp(260 + e.r.length * 170, 480, 1300) : 480, i: -1 });
  wake();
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
const point = (e) => { const p = toStage(e.clientX, e.clientY); return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k }; };

function hit({ x, y }) {
  const px = (d) => d * view.k; // small countries get a bigger target than their outline
  let near = -1, nd = 1e9;
  S.cells.forEach((c, i) => { const d = Math.hypot(c.x - x, c.y - 4 * view.u - y); if (d < nd) { nd = d; near = i; } });
  if (px(nd) < 13 * view.u * view.k) return near;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const inside = PATHS.findIndex((p) => ctx.isPointInPath(p, x, y));
  if (inside >= 0 && !(S.cells[near].r < 15 && px(nd) < 20)) return inside;
  return px(nd) < 34 * view.u * view.k ? near : inside;
}

function target(p) { // the neighbour under the finger, or the one you are flicking towards
  const A = S.cells[drag.from], under = hit(p);
  if (A.n.includes(under)) return under;
  const dx = p.x - A.x, dy = p.y - A.y, L = Math.hypot(dx, dy);
  if (under === drag.from && L * view.k < 26) return -1;
  let best = -1, bd = 0.6;
  for (const n of A.n) { const c = seenFrom(drag.from, n), u = c.x - A.x, v = c.y - A.y, d = Math.acos(clamp((u * dx + v * dy) / (L * Math.hypot(u, v)), -1, 1)); if (d < bd) { bd = d; best = n; } }
  return best;
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock(); $('emotes').hidden = true; $('fan').hidden = true;
  if (demo || !live() || drag || me < 0) return;
  const p = point(e), i = hit(p);
  if (i < 0) { sel = -1; return wake(); }
  const c = S.cells[i], mine = c.o === me;
  if (sel >= 0 && S.cells[sel].n.includes(i)) { const s = sel; sel = -1; return go(s, i); }
  press = i; sel = -1; wake();
  if (!ghost() && !myGo()) { toast(S.mode === 'turns' ? `${name(S.cur)} is playing` : 'Hold on'); return; }
  if (!mine && !ghost()) { toast(`${WORLD.lands[i].name}: ${name(c.o)}, ${c.t}`); return; }
  canvas.setPointerCapture?.(e.pointerId);
  drag = { id: e.pointerId, from: i, to: -1, moved: false, poured: 0, ...p, sx: e.clientX, sy: e.clientY };
  if (hand() > 0) pour = setTimeout(pouring, 230);
});
function pouring() {
  if (!drag || drag.moved || hand() < 1) return;
  drag.poured++;
  place(drag.from, Math.min(hand(), 1 + Math.floor(drag.poured / 8)));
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
  press = -1; wake();
  if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
  clearTimeout(pour);
  const g = drag; drag = null;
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
  c.vt = c.t + pend.get(c); kick(c, 3);
  sound.place(c.vt); buzz(5);
  tell({ t: 'place', l, n }); hud(); wake();
}
function go(a, b) {
  const A = S.cells[a];
  if (!myGo() || A.o !== me) return;
  if (A.t + (pend.get(A) || 0) < 2) { kick(A, 3); return toast('You need 2 troops to go'); }
  if (S.cells[b].o !== me) learn('attack');
  kick(A, -2); tell({ t: 'go', a, b }); wake();
}
const learn = (k) => { if (!seen[k]) { seen[k] = 1; store.set('gl-seen', JSON.stringify(seen)); hud(); } };

// ---------- messages from the game ----------
const name = (p) => (p === me && !demo ? 'You' : S.players[p]?.name ?? '');

function onGame(m) {
  const c = S.cells;
  switch (m.t) {
    case 'round': {
      S.round = m.n; S.cur = m.cur; S.total = S.ms = m.ms; sel = -1;
      S.players.forEach((q, p) => { q.done = false; q.cards = m.cards[p]; if (!q.alive) q.reserve = m.ghosts[p]; });
      for (const i of m.inc) { const mine = i.p === me && !demo; S.players[i.p].reserve = i.reserve - (mine ? unsent() : 0); if (mine) gain(i); }
      clock(); break;
    }
    case 'hand': S.hand = m.cards; if (m.fresh) reveal(m.fresh); break;
    case 'trade': {
      S.next = m.next; const mine = m.p === me && !demo, q = S.players[m.p]; q.cards = m.n; q.reserve = m.reserve - (mine ? unsent() : 0);
      if (m.l >= 0) { c[m.l].t = m.lv; kick(c[m.l], 3); }
      if (mine) { sound.region(); bump(); } if (!demo) toast(`${name(m.p)} traded cards for ${m.v}`);
      break;
    }
    case 'place': {
      const k = c[m.l]; k.t = m.v; S.players[m.p].reserve = m.reserve;
      if (m.p === me && !demo) { const left = (pend.get(k) || 0) - m.n; left > 0 ? pend.set(k, left) : pend.delete(k); S.players[me].reserve -= unsent(); } else kick(k, 1.5);
      break;
    }
    case 'move': for (const b of [...S.battles]) if ([b.e.a, b.e.b].some((l) => l === m.a || l === m.b)) settle(b);
      c[m.a].t = m.at; c[m.b].t = m.bt; kick(c[m.b], 3); if (m.p === me && !demo) sound.place(3); break;
    case 'atk': if (m.kill) { const f = S.players[m.foe]; f.alive = false; S.players[m.p].cards += m.loot; f.cards = 0; if (m.foe === me && !demo) { drag = null; pend.clear(); f.reserve = 2; S.hand = []; } } fight(m); break;
    case 'done': S.players[m.p].done = true; break;
    case 'name': S.players[m.p].name = m.name; break;
    case 'emote': { const l = c.filter((x) => x.o === m.p).sort((a, b) => b.t - a.t)[0]; if (l) float(l, EMOTES[m.k], '#111', 40, true); break; }
    case 'over': S.over = m; $('fan').hidden = true; $('emotes').hidden = true; drag = null; sel = -1; if (!demo) freeze(); setTimeout(ending, demo ? 0 : 1300, S); break;
  }
  hud(); wake();
}

function ending(game) {
  if (S !== game) return;
  const { winner, how, awards } = S.over, from = S.cells.filter((c) => c.vo === winner)[0] || S.cells[0];
  for (const b of [...S.battles]) settle(b);
  S.cells.forEach((c) => setTimeout(() => { if (S === game) { if (c.vo !== winner) { topple(c, c.vo, 1); flood(c, winner, from, 500); } kick(c, 3); wake(900); } }, calm ? 0 : Math.hypot(c.x - from.x, c.y - from.y) * 1.1));
  if (demo) return;
  winner === me ? sound.win() : sound.over(); buzz(winner === me ? [20, 60, 20, 60, 60] : 40);
  $('endTitle').textContent = `${name(winner)} ${winner === me ? 'win' : 'wins'}`;
  const lines = { lucky: (v) => `won a fight with a ${v}% chance`, cursed: (v) => `lost a fight at ${v}%`, taken: (v) => `took ${v} territories, the most` };
  $('awards').replaceChildren(...[...(how === 'time' ? [[winner, `held the most, with ${S.over.lands} territories`]] : []), ...awards.map((a) => [a.p, lines[a.k](a.v)])].slice(0, 4).map(([p, text]) => {
    const li = document.createElement('li'), b = document.createElement('b'); b.textContent = name(p); li.append(b, ` ${text}`); return li;
  }));
  setTimeout(() => { if (S === game) screen('over'); }, 1500);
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

let gainTimer;
function gain({ land, region }) {
  sound.round(); bump(); clearTimeout(gainTimer);
  $('gain').textContent = `+${land} territories${region ? `\n+${region} continents` : ''}`;
  $('hand').className = 'gaining'; gainTimer = setTimeout(() => { $('hand').className = ''; }, 2000);
}
function bump() { const r = $('reserve'); r.classList.remove('bump'); r.offsetWidth; r.classList.add('bump'); }

// ---------- territory cards ----------
const KINDS = ['Infantry', 'Cavalry', 'Artillery', 'Wild'];
function card(c) {
  const li = document.createElement('div'), t = document.createElement('b'), k = document.createElement('i'), s = document.createElement('small'); li.className = 'card';
  t.textContent = c.l >= 0 ? WORLD.lands[c.l].name : 'Any'; k.className = `k${c.k}`; s.textContent = KINDS[c.k]; li.append(t);
  if (c.l >= 0) {
    const xs = WORLD.lands[c.l].p.flat(), x0 = Math.min(...xs.map((p) => p[0])), x1 = Math.max(...xs.map((p) => p[0])), y0 = Math.min(...xs.map((p) => p[1])), y1 = Math.max(...xs.map((p) => p[1]));
    const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(v.namespaceURI, 'path');
    v.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`); p.setAttribute('d', WORLD.lands[c.l].p.map((r) => `M${r.join('L')}Z`).join('')); p.setAttribute('fill', LAND[WORLD.lands[c.l].r]); v.append(p); li.append(v);
  }
  li.append(k, s); return li;
}
let revealTimer;
function reveal(c) {
  $('newCard').replaceChildren(card(c)); $('newCard').className = ''; $('newCard').offsetWidth; $('newCard').className = 'on'; setTimeout(sound.die, 250);
  clearTimeout(revealTimer); revealTimer = setTimeout(() => { $('newCard').className = ''; }, 1900);
}
const mySet = () => (myGo() ? findSet(S.hand || [], (l) => S.cells[l]?.o === me) : null);

// ---------- panels ----------
function hud() {
  if (!S || demo) return;
  $('round').textContent = `${clamp(S.round, 1, S.rounds)}/${S.rounds}`;
  const who = $('who'); who.classList.toggle('turns', S.mode === 'turns' && !S.over);
  while (who.children.length > S.players.length) who.lastChild.remove();
  S.players.forEach((q, p) => {
    let li = who.children[p];
    if (!li) { li = document.createElement('li'); li.append(document.createElement('b'), document.createElement('span'), document.createElement('u')); who.append(li); }
    const n = S.cells.filter((c) => c.o === p).length, [b, s] = li.children;
    li.style.cssText = `--c:${COLORS[p][0]};--e:${COLORS[p][1]};--i:${COLORS[p][2]};--p:${Math.min(1, n / S.goal)}`;
    const up = +b.textContent < n && b.textContent !== '';
    b.textContent = q.alive ? n : '👻'; s.textContent = p === me ? 'You' : q.name;
    li.className = [p === me && 'me', !q.alive && 'out', q.done && S.mode === 'live' && !S.over && 'done', p === S.cur && 'go', up && 'up'].filter(Boolean).join(' ');
  });
  $('goal').textContent = `Take ${S.goal} to win`;
  $('play').style.visibility = $('side').style.visibility = S.over ? 'hidden' : '';
  $('side').hidden = me < 0;
  if (me < 0) { $('reserve').className = 'zero'; $('hint').textContent = 'You join in the next game.'; return; }
  const n = hand(), q = S.players[me], r = $('reserve'), cards = S.hand || [], set = mySet();
  r.textContent = n; r.classList.toggle('zero', n < 1); r.style.setProperty('--row', me);
  $('done').hidden = !q.alive; $('done').disabled = !myGo() || q.done; $('done').textContent = q.done ? 'Waiting' : 'Done';
  $('deck').hidden = !q.alive; $('deck').disabled = !cards.length; $('deck').firstElementChild.textContent = cards.length;
  $('trade').hidden = !set; $('trade').textContent = `Trade +${S.next}`;
  if (!$('fan').hidden) $('fan').replaceChildren(...cards.map(card));
  $('hint').textContent = !q.alive ? (n ? 'Ghost: tap a land to help it' : 'More next round')
    : !myGo() ? (S.cur >= 0 ? `${name(S.cur)} is playing.` : 'Get ready.')
    : n > 0 ? (seen.pour ? 'to place' : 'Tap or hold your land')
    : q.done ? 'You can still move.' : seen.attack ? 'Drag to attack.' : 'Drag to a neighbour to attack.';
  if (n < 1 && q.alive && myGo() && S.round > 1) learn('pour');
}

let lastScreen = '';
function screen(s) {
  document.body.dataset.screen = s; layout(); wake();
  if (s === 'game' && lastScreen !== 'game' && lastScreen !== 'over' && turned) { $('turn').className = 'on'; setTimeout(() => { $('turn').className = ''; }, 1900); }
  lastScreen = s;
}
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
$('deck').onclick = () => { $('fan').hidden = !$('fan').hidden; hud(); };
$('trade').onclick = () => tell({ t: 'trade' });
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
document.fonts?.ready.then(() => { layout(); wake(); });

$('name').value = store.get('gl-name') || '';
const linked = location.hash.slice(1).toUpperCase();
startDemo(); screen('home');
if (/^[A-Z]{4}$/.test(linked)) {
  wantCode = linked;
  if (store.get(`gl-${linked}`) && $('name').value) enter(linked);
  else { $('make').textContent = `Join room ${linked}`; $('codeRow').hidden = true; }
}
if (location.search.includes('test')) window.__gl = { feed: onGame, get S() { return S; }, get me() { return me; }, get view() { return view; }, get demo() { return demo; } };
