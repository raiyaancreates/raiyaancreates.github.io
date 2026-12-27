// The screens. Session owns the state; this file only shows it and reports taps.
import { TILES, GROUPS, DECKS, SIZE, STATION_RENT, WORKS_MULT, BAIL, siblings } from './data.js';
import { TOKENS, COLORS, MAX, CASH_OPTIONS, TIMER_OPTIONS, ROUND_OPTIONS, player, current, alive, owner, tilesOf, hasSet, setBuilt, owed, canRoll, canEnd, redeemCost, rentFor, worth, raisable, buildProblem, sellProblem, mortgageProblem, tradeProblem } from './engine.js';
import { token, icon, tileIcon, glyph, scene } from './art.js';
import { play, unlock, buzz, isMuted, toggleMute } from './sound.js';
import { Session, seatId, newCode, cleanCode, forgetOldRooms, store } from './session.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rs = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let ses = null, V = null;           // V is the state on screen; the session's may be a few animations ahead
let queue = [], playing = false, busy = 0, rolling = null;
let sheet = null, pane = null, tab = 'chat', chats = [], unread = 0, missing = false, linkUp = true, wake = null;
const me = () => (V && ses ? player(V, ses.me) : null);
const myTurn = () => V && V.phase === 'play' && current(V) && current(V).id === ses.me;
const nameOf = (id) => { const p = V && player(V, id); return p ? esc(p.name) : 'Someone'; };
const tint = (id) => { const p = V && player(V, id); return p ? COLORS[p.token] : 'var(--soft)'; };
const tokenOf = (id) => { const p = V && player(V, id); return p ? token(p.token) : ''; };
const who = (id) => `<b>${nameOf(id)}</b>`;
const plain = (s) => s.replace(/\u00ad/g, '');

/* ---------- small helpers for the page ---------- */
const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; return true; } return false; };
const btn = (act, label, { v = '', cls = '', off = false, g = '' } = {}) => `<button class="btn ${cls}" data-act="${act}" data-v="${esc(v)}" ${off ? 'disabled' : ''}>${g ? glyph(g) : ''}${label}</button>`;
const round = (act, g, label, x = '') => `<button class="round" data-act="${act}" aria-label="${label}" title="${label}" ${x}>${glyph(g)}</button>`;
const soundBtn = () => round('mute', isMuted() ? 'mute' : 'sound', isMuted() ? 'Turn sound on' : 'Turn sound off');
function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = text;
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  box.append(el); setTimeout(() => el.remove(), 3200);
}
function screen(name) {
  if (document.body.dataset.screen === name && !$('#' + name).hidden) return;
  document.body.dataset.screen = name;
  for (const s of ['home', 'lobby', 'game']) $('#' + s).hidden = s !== name;
  scrollTo(0, 0);
  if (name === 'game') layout();
}

/* ---------- home ---------- */
function home() {
  const invited = cleanCode(location.hash);
  const last = store.get('para.last');
  const saved = last && (store.get(`para.room.${last.room}`) || {});
  const resume = !invited && saved && saved.s && saved.s.phase === 'play' && Date.now() - saved.at < 36e5 * 24 && last;
  put($('#home'), `${scene()}
    <div class="top">${round('help', 'list', 'How to play')}${soundBtn()}</div>
    <div class="brand"><h1>para</h1><p>Buy the whole para.</p></div>
    <form class="enter" data-form="${invited ? 'join' : 'create'}">
      <input class="field" name="name" maxlength="14" autocomplete="nickname" placeholder="Your name" aria-label="Your name" value="${esc(store.get('para.name') || '')}">
      ${invited ? `<input type="hidden" name="code" value="${esc(invited)}"><button class="btn go">Join ${esc(invited)}</button>${btn('fresh', 'Start a different room')}`
    : `${resume ? btn('resume', last.solo ? 'Carry on your game' : `Back to ${esc(last.room)}`) : ''}
      <button class="btn go">Start a room</button>
      <div class="two">${btn('joinsheet', 'Join a room')}${btn('solo', 'Play with bots')}</div>`}
    </form>`);
  screen('home');
}
const nameGiven = () => {
  const n = ($('#home [name=name]') || {}).value;
  if (n !== undefined && !n.trim()) { $('#home [name=name]').focus(); toast('Type your name first.'); return null; }
  const name = (n || store.get('para.name') || 'Someone').trim().slice(0, 14);
  store.set('para.name', name);
  return name;
};

async function enter(room, { create = false, solo = false, name = store.get('para.name') } = {}) {
  if (ses) ses.close();
  V = null; queue = []; playing = false; busy = 0; rolling = null; chats = []; unread = 0; missing = false; pane = null; linkUp = true;
  closeSheet(); $('#board')._k = null; $('#lobby')._h = null; $('#now') && ($('#now')._h = null);
  const id = await seatId(room);
  store.set('para.last', { room, solo });
  forgetOldRooms(room);
  if (!solo) history.replaceState(null, '', `#${room}`); else history.replaceState(null, '', location.pathname);
  const mine = ses = new Session({ room, me: id, solo, on: {
    state: (s) => { if (ses === mine) receive(s); },
    chat: (m) => { if (ses === mine) heard(m); },
    status: (up) => { if (ses !== mine) return; linkUp = up; if (V) drawAll(); },
    error: (m) => { if (ses === mine) { busy = 0; toast(m); if (V) drawAll(); } },
    missing: () => { if (ses === mine && !missing) { missing = true; looking(); } },
  } });
  if (!create && !mine.state) looking();
  await mine.open({ create, name, token: store.get('para.token') });
}
function looking() {
  $('#lobby')._h = null;
  $('#lobby').innerHTML = `<div class="bar">${round('quit', 'back', 'Leave')}</div><div class="lob" style="grid-template-columns:1fr;text-align:center;justify-items:center">
    <div><div class="code">${esc(ses.room)}</div><p class="sub" style="margin:20px auto">${missing ? 'Nobody from this room is here right now. Keep this open and you’ll be let in when they’re back. If it takes long, check the code.' : 'Finding the room…'}</p></div></div>`;
  screen('lobby');
}
function quit() {
  if (ses) ses.close();
  ses = null; V = null; queue = []; closeSheet(); $('#pop').hidden = true;
  if (wake) { wake.release().catch(() => {}); wake = null; }
  history.replaceState(null, '', location.pathname);
  home();
}

/* ---------- lobby ---------- */
const RULES = [
  ['cash', 'Starting cash', 'More cash, longer game.', CASH_OPTIONS.map((n) => [n, rs(n)])],
  ['rounds', 'Game length', 'After the last round, the richest player wins.', ROUND_OPTIONS.map((n) => [n, n ? `${n} rounds` : 'Last one standing'])],
  ['timer', 'Turn timer', 'When it runs out, the game plays on for you.', TIMER_OPTIONS.map((n) => [n, n ? `${n} seconds` : 'Off'])],
  ['auction', 'Auctions', 'If someone passes on an area, everyone can bid.'],
  ['pot', 'Puja pot', 'Taxes and fines pile up. Land on the Maidan to take it all.'],
  ['double', 'Double rent on a full set', 'Own every area of a colour and empty plots pay twice.'],
  ['lockupRent', 'No rent from Lalbazar', 'You can’t collect while you’re locked up.'],
  ['even', 'Build evenly', 'No towers next to empty plots.'],
];
function lobby() {
  const s = V, boss = s.hostId === ses.me, mine = me();
  const seats = s.players.map((p) => `<li>${token(p.token)}<b>${esc(p.name)}</b><span class="muted">${[p.id === ses.me && 'you', p.id === s.hostId && !ses.solo && 'host', p.bot && 'bot', !p.online && 'away'].filter(Boolean).join(', ')}</span>${boss && p.id !== ses.me ? `<button class="x" data-act="kick" data-v="${p.id}" aria-label="Remove ${esc(p.name)}">${glyph('close')}</button>` : ''}</li>`).join('');
  const rules = RULES.map(([k, t, d, opts]) => `<div class="rule"><span><b id="r-${k}">${t}</b><small>${d}</small></span>${opts
    ? `<select data-rule="${k}" aria-labelledby="r-${k}" ${boss ? '' : 'disabled'}>${opts.map(([v, l]) => `<option value="${v}" ${s.settings[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    : `<button class="switch" role="switch" aria-checked="${s.settings[k]}" aria-labelledby="r-${k}" data-act="rule" data-v="${k}" ${boss ? '' : 'disabled'}></button>`}</div>`).join('');
  put($('#lobby'), `<div class="bar">${round('quit', 'back', 'Leave')}<span style="display:flex;gap:8px">${round('help', 'list', 'How to play')}${soundBtn()}</span></div>
    <div class="lob"><section>
      ${ses.solo ? '<h2>You and the bots</h2>' : `<p class="muted">Room</p><div class="code">${esc(s.room)}</div><div class="share">${btn('share', 'Send the link', { g: 'link', cls: 'small' })}</div>`}
      <ul class="seats">${seats}</ul>
      ${boss ? btn('bot', 'Add a bot', { g: 'plus', cls: 'small', off: s.players.length >= MAX }) : ''}
      ${mine ? `<div class="mepick" style="margin-top:32px"><h2 style="margin:0">Your token</h2><div class="pick">${TOKENS.map((t) => `<button data-act="token" data-v="${t}" aria-label="${t}" aria-pressed="${mine.token === t}" ${s.players.some((p) => p.token === t && p !== mine) ? 'disabled' : ''}>${token(t)}</button>`).join('')}</div></div>` : ''}
    </section><section><h2>House rules</h2><div class="rules">${rules}</div></section></div>
    <div class="startbar">${!linkUp ? '<p>Reconnecting…</p>' : boss ? btn('start', s.players.length < 2 ? 'Waiting for one more' : 'Start the game', { cls: 'go', off: s.players.length < 2 }) : `<p>${mine ? 'Waiting for the host to start' : s.players.length >= MAX ? 'This room is full' : 'Joining…'}</p>`}</div>`);
  screen('lobby');
}

/* ---------- board ---------- */
let shape = null, spots = [], fits = [], pawns = {}, shownPos = {}, unit = 60;
function layout() {
  if (document.body.dataset.screen !== 'game') return;
  const w = innerWidth, h = innerHeight, compact = w < 1000 || h < 560;
  document.body.classList.toggle('compact', compact);
  const box = $('#table').getBoundingClientRect();
  if (box.width < 50 || box.height < 50) return;
  const ratio = box.width / box.height;
  const kind = ratio < 0.8 ? 'tall' : ratio > 1.75 && box.height < 520 ? 'wide' : 'square';
  const [cols, rows] = kind === 'tall' ? [7, 15] : kind === 'wide' ? [15, 7] : [11, 11];
  const edgeX = kind === 'tall' ? 1.62 : kind === 'wide' ? 1.15 : 1.4, edgeY = kind === 'tall' ? 1.4 : 1.4;
  let bw = Math.floor(box.width), bh = Math.floor(box.height);
  if (kind === 'square') { bw = Math.min(bw, Math.floor(bh * 1.2)); bh = Math.min(bh, Math.floor(bw * 1.02)); }
  else if (kind === 'tall') bh = Math.min(bh, Math.floor(bw * 2));
  const ux = bw / (cols - 2 + 2 * edgeX), uy = bh / (rows - 2 + 2 * edgeY);
  unit = Math.min(ux, uy);
  const b = $('#board'), side = kind === 'tall' ? ux * edgeX : ux;
  b.style.cssText = `width:${bw}px;height:${bh}px;grid-template:${edgeY}fr repeat(${rows - 2},minmax(0,1fr)) ${edgeY}fr/${edgeX}fr repeat(${cols - 2},minmax(0,1fr)) ${edgeX}fr`;
  const fs = kind === 'square' ? Math.max(8, Math.min(15, ux * 0.152)) : Math.max(8.4, Math.min(15, Math.min(side * 0.142, kind === 'wide' ? 11 : uy * 0.25, ux * (kind === 'tall' ? 0.2 : 0.18))));
  b.style.setProperty('--fs', fs + 'px');
  b.style.setProperty('--is', (kind === 'square' ? unit * 0.38 : Math.min(uy * 0.45, 26)) + 'px');
  b.style.setProperty('--bw', Math.max(8, unit * (kind === 'square' ? 0.19 : 0.2)) + 'px');
  b.style.setProperty('--ts', (kind === 'square' ? Math.min(44, unit * 0.52) : Math.max(24, Math.min(34, unit * 0.62))) + 'px');
  shape = kind; b.dataset.shape = kind;
  spots = TILES.map((_, i) => {
    const L = rows - 1, T = L + cols - 1, R = T + rows - 1;
    if (i <= L) return { r: rows - i, c: 1, side: 'l', corner: i === 0 || i === L };
    if (i <= T) return { r: 1, c: 1 + i - L, side: i === T ? 'r' : 't', corner: i === T };
    if (i < R) return { r: 1 + i - T, c: cols, side: 'r' };
    if (i === R) return { r: rows, c: cols, side: 'r', corner: true };
    return { r: rows, c: cols - (i - R), side: 'b' };
  });
  if (b._k !== kind) {
    b._k = kind;
    b.querySelectorAll('.tile').forEach((t) => t.remove());
    const f = document.createDocumentFragment();
    TILES.forEach((t, i) => {
      const el = document.createElement('button'), s = spots[i];
      el.className = 'tile'; el.dataset.act = 'tile'; el.dataset.v = i; el.dataset.side = s.side;
      el.style.gridArea = `${s.r}/${s.c}`;
      f.append(el);
    });
    b.prepend(f);
    $('#mid').style.gridArea = `2/2/${rows}/${cols}`;
    if (!$('#mid')._built) {
      $('#mid')._built = true;
      $('#mid').innerHTML = `<div class="clock" hidden><i></i></div><div class="dice" aria-hidden="true">${[0, 1].map(() => `<div class="die">${[1, 2, 3, 4, 5, 6].map((n) => `<div class="f${n}">${PIPS[n].map((c) => `<i style="grid-area:${Math.ceil(c / 3)}/${((c - 1) % 3) + 1}"></i>`).join('')}</div>`).join('')}</div>`).join('')}</div><div id="now"></div><ul class="last"></ul>`;
    }
  }
  // Shrink a name just enough that its longest word never breaks.
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = `600 100px Hind, sans-serif`;
  const strip = parseFloat(b.style.getPropertyValue('--bw')), ico = parseFloat(b.style.getPropertyValue('--is'));
  fits = TILES.map((t, i) => {
    const s = spots[i], across = s.side === 'l' || s.side === 'r', w = s.c === 1 || s.c === cols ? ux * edgeX : ux;
    const room = w - 9 - (t.kind === 'street' && across ? strip : 0) - (t.kind !== 'street' && across && !s.corner ? ico + 8 : 0);
    const need = Math.max(...t.short.split(/[ \u00ad]/).map((x) => pen.measureText(x).width)) / 100 * fs * 1.06 * (s.corner && t.kind !== 'street' ? 1.2 : 1);
    return need > room ? (room / need).toFixed(3) : '';
  });
  if (V) { drawTiles(); drawPawns(true); drawMid(); }
  requestAnimationFrame(() => V && drawPawns(true));
}
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
let turns = 0;
function setDice(d, spin) {
  if (spin) turns++;
  document.querySelectorAll('.die').forEach((el, i) => {
    const [x, y] = FACE[d[i]];
    el.style.transform = `rotateX(${x + turns * 360 * (i ? 1 : 2) - 14}deg) rotateY(${y + turns * 360 * (i ? -1 : 1) + (i ? -14 : 14)}deg)`;
  });
}

function drawTiles() {
  const kids = $('#board').children, focus = sheet && sheet.kind === 'deed' ? sheet.t : null;
  TILES.forEach((t, i) => {
    const el = kids[i], o = V.own[i], sp = spots[i], built = o ? o.l : 0;
    const g = t.kind === 'street' ? GROUPS[t.g].color : '';
    const cls = ['tile', t.kind === 'street' ? 'st' : t.kind === 'card' ? t.deck : t.kind, sp.corner && t.kind !== 'street' && 'corner', o && 'owned', o && o.m && 'mort', (V.phase === 'play' && !playing && V.stage === 'buy' && current(V).pos === i || focus === i) && 'hot'].filter(Boolean).join(' ');
    const keep = el.classList.contains('fresh') ? ' fresh' : '';
    if (el.className !== cls + keep) el.className = cls + keep;
    el.style.setProperty('--g', g || ''); if (!g) el.style.removeProperty('--g');
    const floors = built === 5 ? icon('rajbari') : '<i></i>'.repeat(built);
    const small = shape !== 'square', price = t.price ? (o ? `${tokenOf(o.o)}${o.m ? 'closed' : t.kind === 'works' ? `${rentFor(V, i, 1)}×` : rs(rentFor(V, i))}` : rs(t.price)) : t.flat ? rs(t.flat) : t.pct ? `${t.pct}%` : t.kind === 'rest' && V.pot ? rs(V.pot) : '';
    const pic = t.kind === 'street' ? '' : small && ( (shape === 'wide' && price)) ? '' : icon(tileIcon(t));
    const text = t.kind !== 'street' && !sp.corner && (sp.side === 'l' || sp.side === 'r')
      ? `<span class="row">${pic}<span><span class="nm"${fits[i] ? ` style="zoom:${fits[i]}"` : ''}>${t.short}</span>${price ? `<span class="pr">${price}</span>` : ''}</span></span>`
      : small && !sp.corner && t.kind !== 'street' && price ? `${pic}<span class="nm"${fits[i] ? ` style="zoom:${fits[i]}"` : ''}>${t.short}</span><span class="pr">${price}</span>`
        : `<span class="nm"${fits[i] ? ` style="zoom:${fits[i]}"` : ''}>${t.short}</span>${pic}${price ? `<span class="pr">${price}</span>` : ''}`;
    if (put(el, `${t.kind === 'street' ? `<span class="band">${floors}</span>` : ''}${text}`)) el.setAttribute('aria-label', `${plain(t.name)}${o ? `, owned by ${nameOf(o.o)}` : t.price ? `, for sale at ${rs(t.price)}` : ''}`);
  });
}

function spotFor(i, k, n) {
  const el = $('#board').children[i], s = spots[i];
  let x = el.offsetLeft + el.offsetWidth / 2, y = el.offsetTop + el.offsetHeight / 2;
  const ts = parseFloat($('#board').style.getPropertyValue('--ts')) || 24;
  // Stand on the inner edge of the tile, so the street name stays readable.
  const across = s.side === 'l' || s.side === 'r', len = across ? el.offsetHeight : el.offsetWidth, big = shape === 'square';
  const per = big && n > 4 ? 4 : n, row = Math.floor(k / per), inRow = Math.min(per, n - row * per);
  const step = inRow > 1 ? Math.min(ts * 0.8, Math.max(ts * 0.42, (len - ts * 0.8) / (inRow - 1))) : 0;
  const d = ((k % per) - (inRow - 1) / 2) * step, out = ts * (big ? 0.36 + row * 0.72 : 0.1);
  if (s.corner) { x += d; y += ts * (big ? 0.1 : 0.16) + row * ts * 0.6; }
  else if (across) { y += d; x = s.side === 'l' ? el.offsetLeft + el.offsetWidth + out : el.offsetLeft - out; }
  else { x += d; y = s.side === 't' ? el.offsetTop + el.offsetHeight + out : el.offsetTop - out; }
  return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
}
function drawPawns(still) {
  const box = $('#tokens'), live = alive(V);
  for (const id in pawns) if (!live.some((p) => p.id === id)) { pawns[id].remove(); delete pawns[id]; }
  const at = {};
  live.forEach((p) => { const pos = shownPos[p.id] ?? p.pos; (at[pos] = at[pos] || []).push(p); });
  live.forEach((p) => {
    let el = pawns[p.id];
    if (!el || el._t !== p.token) { if (el) el.remove(); el = pawns[p.id] = document.createElement('div'); el.className = 'pawn'; el._t = p.token; el.innerHTML = token(p.token); box.append(el); still = still || !el.style.transform; }
    const pos = shownPos[p.id] ?? p.pos, here = at[pos];
    if (still) { el.style.transition = 'none'; }
    el.style.transform = spotFor(pos, here.indexOf(p), here.length);
    if (still) { el.offsetWidth; el.style.transition = ''; }
    el.classList.toggle('now', V.phase === 'play' && current(V) === p);
    el.classList.toggle('jail', p.lock > 0);
    el.style.zIndex = current(V) === p ? 9 : 1;
  });
}

/* ---------- people along the top ---------- */
function drawPeople() {
  const box = $('#people'), key = V.players.map((p) => p.id + p.token).join();
  if (box._k !== key) {
    box._k = key;
    box.innerHTML = V.players.map((p) => `<button class="who" data-act="who" data-v="${p.id}" style="--c:${COLORS[p.token]}">${token(p.token)}<span><i></i><span class="num"></span></span></button>`).join('') + `<span class="desk" style="margin-left:4px">${round('menu', 'more', 'Menu')}</span>`;
  }
  V.players.forEach((p, i) => {
    const el = box.children[i], now = V.phase === 'play' && current(V) === p;
    el.classList.toggle('now', now); el.classList.toggle('out', p.out); el.classList.toggle('off', !p.online && !p.out && !p.bot);
    $('i', el).textContent = p.id === ses.me ? 'You' : p.name;
    $('.num', el).textContent = p.out ? 'out' : owed(p) ? rs(-owed(p)) : rs(p.cash);
    if (now && el._now !== V.cur && document.body.classList.contains('compact')) el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    el._now = now ? V.cur : null;
  });
}
function floaty(id, n) {
  const i = V.players.findIndex((p) => p.id === id), el = $('#people').children[i];
  if (!el || !n) return;
  const f = document.createElement('span');
  f.className = `float ${n > 0 ? 'up' : 'down'}`; f.textContent = (n > 0 ? '+' : '') + rs(n);
  el.append(f); setTimeout(() => f.remove(), 1700);
}

/* ---------- the middle of the board ---------- */
const line = (e) => e.m.replace(/₹\{n\}/g, () => rs(e.n)).replace(/\{(\w)\}/g, (_, k) => k === 'p' || k === 'q' ? who(e[k]) : k === 't' ? `<b>${plain(TILES[e.t].name)}</b>` : k === 'g' ? `<b>${GROUPS[e.g].name}</b>` : k === 'd' ? DECKS[e.d].name : k === 'c' ? DECKS[e.d].cards[e.c].text : '');
const sign = (i) => { const t = TILES[i]; return `<div class="sign" style="--g:${t.kind === 'street' ? GROUPS[t.g].color : '#e4eaff'}"><span lang="bn">${t.bn}</span><b>${plain(t.name)}</b></div>`; };

function drawMid() {
  if (!$('#now')) return;
  const s = V, c = current(s), mine = me(), p = c && c.id === ses.me ? mine : null, off = busy > Date.now() || !linkUp;
  let h = '';
  const say = (a, b = '') => `<p class="say">${a}</p>${b ? `<p class="sub">${b}</p>` : ''}`;
  const acts = (...b) => `<div class="acts">${b.filter(Boolean).join('')}</div>`;
  if (!linkUp) h = say('Reconnecting…', 'Your seat is safe.');
  else if (s.phase === 'over') h = say(`${nameOf(s.winner)} owns the para`) + acts(btn('ending', 'See how it went', { cls: 'go' }));
  else if (rolling) h = say(rolling);
  else if (playing) h = say(p ? 'Your turn' : `${nameOf(c.id)}’s turn`);
  else if (s.auction) {
    const x = s.auction, folded = mine && x.out.includes(mine.id), top = x.by === ses.me, can = mine && !mine.out && !owed(mine);
    const base = x.bid || 0, steps = base ? [10, 50, 100] : [10, 50, 100];
    h = `${sign(x.t)}<div class="bid num">${x.bid ? rs(x.bid) : 'No bids yet'}</div><p class="sub">${x.by ? (top ? 'You’re winning' : `${nameOf(x.by)} is winning`) : `It costs ${rs(TILES[x.t].price)} normally`}${mine && !mine.out ? `. You have ${rs(mine.cash)}` : ''}</p>`
      + (can ? acts(...steps.map((n) => btn('bid', `+${n}`, { v: base + n, cls: top || n > 10 ? '' : 'go', off: off || top || base + n > mine.cash })), !top && !folded && btn('fold', 'I’m out', { off })) : '')
      + (folded && !top ? '<p class="sub">You’re out, but you can still jump back in.</p>' : '');
  } else if (p) {
    if (owed(p)) {
      const can = raisable(s, p.id) >= owed(p);
      h = say(`You owe ${rs(owed(p))}`, can ? 'Mortgage something, sell floors or make a trade. The money goes straight to the debt.' : 'Your areas can’t cover this. A trade might, or it’s over.') + acts(btn('mine', 'Raise money', { cls: can ? 'go' : '' }), btn('newtrade', 'Trade'), btn('giveup', 'Give up', { cls: 'bad' }));
    } else if (s.stage === 'buy') {
      const t = TILES[p.pos], short = t.price - p.cash;
      h = sign(p.pos) + `<p class="sub">${short > 0 ? `You’re ${rs(short)} short. You can mortgage something first.`   : progress(p.pos, p.id) || plain(t.note)}</p>` + acts(btn('buy', `Buy for ${rs(t.price)}`, { cls: 'go', off: off || short > 0 }), btn('pass', s.settings.auction ? 'Auction it' : 'Pass', { off }));
    } else if (p.lock && s.stage === 'roll') h = say('You’re in Lalbazar', `Roll a double to walk out. ${p.lock === 1 ? `Last try, then it’s ${rs(BAIL)} bail.` : `${p.lock} tries left.`}`) + acts(btn('roll', 'Roll', { cls: 'go', off }), btn('bail', `Pay ${rs(BAIL)}`, { off: off || p.cash < BAIL }), p.passes.length ? btn('usepass', 'Use your pass', { off }) : '');
    else if (canRoll(s)) h = say(s.again ? 'A double! Go again' : 'Your turn') + acts(btn('roll', 'Roll the dice', { cls: 'go', off }));
    else if (canEnd(s)) h = say(p.lock ? 'Stuck in Lalbazar' : `You’re at ${plain(TILES[p.pos].name)}`, p.lock ? 'Better luck next turn.' : '') + acts(btn('end', 'End turn', { cls: 'go', off }));
  } else if (c) {
    const what = !c.online && !c.bot ? 'They dropped out. If they’re not back soon, the game plays on for them.' : owed(c) ? `Trying to find ${rs(owed(c))}` : s.stage === 'buy' ? `Thinking about ${plain(TILES[c.pos].name)}` : c.lock ? 'Locked up in Lalbazar' : '';
    h = say(`${nameOf(c.id)}’s turn`, what);
  }
  put($('#now'), h);
  $('.dice').hidden = !!s.auction && !playing;
  put($('.last'), s.log.slice(-1).reverse().map((e) => `<li>${line(e)}</li>`).join(''));
  $('.last').hidden = shape === 'wide' || !!s.auction;
}
// Countdown bar for auctions and timed turns.
setInterval(() => {
  const el = $('.clock');
  if (!el || !V || !ses) return;
  const a = V.auction, end = a ? a.ends : V.deadline, full = a ? (a.bid ? 9000 : 12000) : V.settings.timer * 1000;
  el.hidden = !end || playing || V.phase !== 'play';
  if (el.hidden) return;
  const left = Math.max(0, end - ses.now());
  el.firstChild.style.transform = `scaleX(${Math.min(1, left / full)})`;
  el.classList.toggle('low', left < (a ? 3000 : 10000));
}, 100);

/* ---------- side rail, or the sheets behind the dock on a phone ---------- */
const chip = (i, { act = 'tile', on = null, off = false } = {}) => {
  const t = TILES[i], o = V.own[i] || {};
  return `<button class="chip ${o.m ? 'mort' : ''}" data-act="${act}" data-v="${i}" ${on === null ? '' : `aria-pressed="${on}"`} ${off ? 'disabled' : ''} style="--g:${t.kind === 'street' ? GROUPS[t.g].color : 'var(--soft)'}">${plain(t.short)}${o.l ? `<small>${o.l === 5 ? 'rajbari' : `${o.l} floor${o.l > 1 ? 's' : ''}`}</small>` : ''}</button>`;
};
const passText = (n) => (n ? `<p class="why">${n === 1 ? 'You’re holding a pass' : `You’re holding ${n} passes`} out of Lalbazar.</p>` : '');
// Your areas by set, with how close each one is to being whole.
const sets = (tiles) => {
  const rows = Object.values(GROUPS).map((g) => [g.name, g.color, g.tiles]).concat([['Stations', '#fff', TILES.filter((t) => t.kind === 'station').map((t) => t.i)], ['Landmarks', '#fff', TILES.filter((t) => t.kind === 'works').map((t) => t.i)]]);
  return rows.map(([name, color, all]) => { const mine = all.filter((i) => tiles.includes(i)); return mine.length ? `<div class="set ${mine.length === all.length ? 'full' : ''}" style="--g:${color}"><span class="pips" role="img" aria-label="${mine.length} of ${all.length} in ${name}">${all.map((i) => `<i class="${mine.includes(i) ? 'on' : ''}"></i>`).join('')}</span>${mine.map((i) => `<button data-act="tile" data-v="${i}" class="${V.own[i].m ? 'mort' : ''}">${plain(TILES[i].short)}</button>`).join('')}</div>` : ''; }).join('');
};
// The nudge that matters most: how this buy moves you towards a full set.
const progress = (i, id) => {
  const all = siblings(i), have = all.filter((k) => owner(V, k) === id).length, name = TILES[i].kind === 'street' ? GROUPS[TILES[i].g].name : TILES[i].kind === 'station' ? 'the stations' : 'the landmarks';
  if (have === all.length - 1) return `This completes ${name}!`;
  return have ? `You’d have ${have + 1} of ${all.length} in ${name}.` : '';
};
function drawRail() {
  const mine = me(), compact = document.body.classList.contains('compact'), live = V.phase === 'play' && mine && !mine.out;
  const tiles = mine ? tilesOf(V, mine.id) : [];
  put($('#mine'), mine ? `<h2>Your areas${!compact && live ? btn('newtrade', 'Trade', { cls: 'small', g: 'trade' }) : ''}</h2>${tiles.length ? `<div class="sets">${sets(tiles)}</div>` : '<p class="why">Nothing yet. Land on an area to buy it.</p>'}${passText(mine.passes.length)}` : '<h2>You’re watching</h2><p class="why">You can join in when this game is over.</p>');
  const offers = V.trades.filter((t) => t.to === ses.me || t.from === ses.me).map((t) => {
    const inn = t.to === ses.me, other = inn ? t.from : t.to;
    return `<div class="offer">${tokenOf(other)}<span>${inn ? `${nameOf(other)} has an offer` : `Waiting on ${nameOf(other)}`}</span>${btn('offer', 'Look', { v: t.id, cls: `small ${inn ? 'go' : ''}` })}</div>`;
  }).join('');
  put($('#offers'), offers || compact ? `<h2>Trades</h2>${offers || '<p class="why">No offers right now.</p>'}${compact && live ? `<div class="acts" style="margin-top:12px">${btn('newtrade', 'Make an offer', { cls: 'go', g: 'trade' })}</div>` : ''}` : '');
  const inbox = V.trades.filter((t) => t.to === ses.me).length;
  put($('#dock'), [['mine', 'home', 'Areas', 0], ['offers', 'trade', 'Trade', inbox], ['talk', ses.solo ? 'list' : 'chat', ses.solo ? 'Log' : 'Chat', unread], ['menu', 'more', 'Menu', 0]].map(([k, g, l, n]) => `<button data-act="${k === 'menu' ? 'menu' : 'pane'}" data-v="${k}" ${k === 'menu' ? '' : `aria-expanded="${pane === k}"`}>${glyph(g)}${l}${n ? `<em>${n > 9 ? '9+' : n}</em>` : ''}</button>`).join(''));
  for (const k of ['mine', 'offers', 'talk']) $('#' + k).classList.toggle('open', pane === k);
  drawTalk();
}
function drawTalk() {
  if (ses.solo) tab = 'log';
  $('.tabs').innerHTML = (ses.solo ? [['log', 'What happened']] : [['chat', 'Chat'], ['log', 'What happened']]).map(([k, l]) => `<button role="tab" data-act="tab" data-v="${k}" aria-selected="${tab === k}">${l}</button>`).join('');
  $('#chat').hidden = tab !== 'chat'; $('#log').hidden = tab !== 'log';
  $('#react').hidden = $('#say').hidden = ses.solo;
  const el = tab === 'chat' ? $('#chat') : $('#log');
  const html = tab === 'chat' ? chats.map((m) => `<div>${who(m.from)} ${esc(m.m)}</div>`).join('') || '<p class="why">Say hi.</p>' : V.log.map((e) => `<div>${line(e)}</div>`).join('');
  const low = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  if (put(el, html) && (low || !el._seen)) { el.scrollTop = 1e6; el._seen = true; }
}
function heard(m) {
  if (V) {
    const el = $('#people').children[V.players.findIndex((p) => p.id === m.from)];
    if (el && V.phase !== 'lobby') {
      el.querySelectorAll('.bubble').forEach((b) => b.remove());
      const b = document.createElement('span');
      b.className = `bubble ${m.t === 'react' ? 'big' : ''}`; b.textContent = (document.body.classList.contains('compact') ? `${player(V, m.from).name}: ` : '') + m.m.slice(0, 80);
      el.append(b); setTimeout(() => b.remove(), 3600);
    }
  }
  if (m.t === 'react') { play('chat'); return; }
  chats.push(m); if (chats.length > 100) chats.shift();
  if (m.from !== ses.me) { play('chat'); if (document.body.classList.contains('compact') && pane !== 'talk') unread++; }
  if (V && V.phase !== 'lobby') drawRail();
}

function drawAll() {
  if (!V) return;
  if (V.phase === 'lobby') { lobby(); drawSheet(); return; }
  screen('game');
  drawPeople();
  if (!$('#board')._k) layout();
  drawTiles(); drawPawns(); drawMid(); drawRail(); drawSheet();
}

/* ---------- state arriving, one animation at a time ---------- */
function receive(s) {
  missing = false; busy = 0;
  queue.push(s);
  if (!playing) run();
}
async function run() {
  const mine = ses;
  while (queue.length && ses === mine) {
    const s = queue.shift(), old = V;
    const fresh = !old || old.epoch !== s.epoch || s.rev !== old.rev + 1 || old.phase === 'lobby' || document.hidden || queue.length > 5;
    if (!fresh && s.ev.length) {
      playing = true;
      if (s.ev.some((e) => e.k === 'roll')) { drawMid(); drawTiles(); }
      for (const e of s.ev) { await before(e, s); if (ses !== mine) return; }
    }
    V = s; playing = false; rolling = null; shownPos = {}; $('#pop').hidden = true;
    if (s.phase === 'play' && (!old || old.phase !== 'play')) { keepAwake(); if (sheet && sheet.kind !== 'help') closeSheet(); }
    drawAll(); if (s.phase !== 'lobby') setDice(s.dice);
    if (!fresh || (old && old.phase === 'lobby')) s.ev.forEach((e) => after(e, s));
    if (s.phase === 'over' && (!old || old.phase !== 'over')) { if (old) await wait(600); if (ses === mine) openSheet({ kind: 'end' }); }
    if (s.phase === 'lobby' && sheet && sheet.kind === 'end') closeSheet();
  }
}
async function before(e, s) {
  if (e.k === 'roll') {
    const p = player(s, e.p);
    rolling = p.id === ses.me ? 'Rolling…' : `${esc(p.name)} rolls`;
    drawMid(); play('roll'); setDice(e.d, true); await wait(calm.matches ? 150 : 880);
    rolling = `${p.id === ses.me ? 'You' : esc(p.name)} rolled ${e.d[0] + e.d[1]}`; drawMid();
  } else if (e.k === 'move') {
    const el = pawns[e.p];
    if (!el || calm.matches || e.jump) {
      if (el) el.classList.add('fly');
      shownPos[e.p] = e.to; drawPawns(); await wait(calm.matches ? 60 : 620); if (el) el.classList.remove('fly');
      return;
    }
    const dir = Math.sign(e.n);
    for (let k = 1; k <= Math.abs(e.n); k++) {
      shownPos[e.p] = (((e.from + k * dir) % SIZE) + SIZE) % SIZE;
      el.classList.remove('hop'); el.offsetWidth; el.classList.add('hop');
      drawPawns(); play('step');
      await wait(155);
    }
    el.classList.remove('hop');
    const t = TILES[e.to];
    if (t.kind === 'station' && t.icon === 'metro') play('tram');
    await wait(140);
  } else if (e.k === 'card') {
    const d = DECKS[e.deck], x = d.cards[e.c], n = x.each ? `${x.each > 0 ? 'Collect' : 'Pay'} ₹${Math.abs(x.each)} ${x.each > 0 ? 'from' : 'to'} everyone` : x.cash ? `${x.cash > 0 ? 'Collect' : 'Pay'} ${rs(Math.abs(x.cash))}` : '';
    $('#pop').innerHTML = `<div class="draw" style="--g:${'#2350d8'}">${icon(e.deck)}<h2>${d.name}</h2><p>${x.text}</p><small>${[e.p === ses.me ? '' : `${nameOf(e.p)} drew this`, n].filter(Boolean).join('. ')}</small></div>`;
    $('#pop').hidden = false; play('card');
    await Promise.race([wait(e.p === ses.me ? 3400 : 2500), new Promise((r) => { $('#pop').onclick = r; })]);
    $('#pop').hidden = true;
  } else if (e.k === 'pay') { floaty(e.from, -e.n); if (e.to) floaty(e.to, e.n); if (e.from === ses.me || e.to === ses.me || e.n >= 100) play(e.to === ses.me ? 'gain' : 'pay'); if (e.from === ses.me) buzz(20); }
  else if (e.k === 'gain' || e.k === 'pot') { floaty(e.p, e.n); play(e.k === 'pot' ? 'set' : 'gain'); }
}
function after(e, s) {
  const mine = ses.me, el = e.t !== undefined && $('#board').children[e.t];
  const pop = () => { if (el) { el.classList.remove('fresh'); el.offsetWidth; el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 700); } };
  switch (e.k) {
    case 'join': play('chat'); break;
    case 'start': play('set'); break;
    case 'buy': pop(); floaty(e.p, -e.n); play('buy'); break;
    case 'sold': pop(); toast(`${e.p === mine ? 'You' : player(s, e.p).name} won ${plain(TILES[e.t].name)}`); break;
    case 'set': play('set'); if (e.p === mine) petals(24); siblings(e.t).forEach((k, n) => setTimeout(() => { const x = $('#board').children[k]; x.classList.remove('fresh'); x.offsetWidth; x.classList.add('fresh'); setTimeout(() => x.classList.remove('fresh'), 700); }, n * 120)); break;
    case 'build': pop(); play('build'); break;
    case 'sell': case 'mortgage': pop(); play('gain'); break;
    case 'redeem': pop(); play('buy'); break;
    case 'auction': play('horn'); if (pane) { pane = null; drawRail(); } if (sheet && sheet.kind !== 'trade') closeSheet(); break;
    case 'bid': play('bid'); break;
    case 'lock': play('lock'); if (e.p === mine) buzz([40, 60, 40]); break;
    case 'free': play('tram'); break;
    case 'turn': if (e.p === mine) { play('turn'); buzz(30); } break;
    case 'offer': if (e.to === mine) { play('offer'); buzz(30); if (!sheet && !pane && !(document.activeElement && document.activeElement.matches('input'))) openSheet({ kind: 'offer', id: e.id }); else toast(`${player(s, e.p).name} has an offer for you`); } break;
    case 'deal': play('set'); if (e.p === mine) toast(`${player(s, e.q).name} said yes`); break;
    case 'nodeal': if (e.p === mine) toast(`${player(s, e.q).name} said no`); break;
    case 'debt': if (e.p === mine) buzz([60, 60, 60]); break;
    case 'out': play('out'); toast(`${player(s, e.p).name} is out`); break;
    case 'win': play('win'); petals(); break;
  }
}
function petals(count = 70) {
  if (calm.matches) return;
  const box = $('#petals'), c = ['#ffd147', '#ffffff', '#ffd147', '#8fb0ff'];
  box.innerHTML = Array.from({ length: count }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${c[i % 4]};--x:${Math.random() * 160 - 80}px;--r:${Math.random() * 900}deg;animation-duration:${3 + Math.random() * 3}s;animation-delay:${Math.random() * 1.8}s"></i>`).join('');
  setTimeout(() => (box.innerHTML = ''), 8000);
}
// Keep the phone from locking mid-game: a locked phone drops out of the room.
async function keepAwake() {
  try { if (navigator.wakeLock && !document.hidden && V && V.phase === 'play') wake = await navigator.wakeLock.request('screen'); } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

/* ---------- sheets ---------- */
const dlg = $('#modal');
function openSheet(x) { sheet = x; dlg._h = null; dlg.className = x.kind === 'trade' || x.kind === 'offer' || x.kind === 'end' ? 'big' : ''; drawSheet(); if (sheet && !dlg.open) dlg.showModal(); dlg.scrollTop = 0; if (V && V.phase !== 'lobby' && spots.length) drawTiles(); }
function closeSheet() { sheet = null; if (dlg.open) dlg.close(); if (V && V.phase !== 'lobby' && spots.length) drawTiles(); }
dlg.addEventListener('close', () => { if (sheet) { sheet = null; if (V && V.phase !== 'lobby') drawTiles(); } });
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeSheet(); });
const head = (t) => `<div class="dh"><h2>${t}</h2>${round('close', 'close', 'Close')}</div>`;
function drawSheet() {
  if (!sheet) return;
  const html = SHEETS[sheet.kind](sheet);
  if (html === null) return closeSheet();
  if (dlg._h !== html) {
    const f = document.activeElement, key = f && dlg.contains(f) && (f.dataset.act ? `[data-act="${f.dataset.act}"][data-v="${f.dataset.v ?? ''}"]` : f.name ? `[name="${f.name}"]` : null), top = dlg.scrollTop;
    dlg._h = html; dlg.innerHTML = html; dlg.scrollTop = top;
    if (key) { const again = $(key, dlg); if (again && !again.disabled) again.focus({ preventScroll: true }); }
  }
}
const emptySide = () => ({ cash: 0, tiles: [], passes: 0 });
const sideText = (x) => { const a = []; if (x.cash) a.push(`<b class="num">${rs(x.cash)}</b>`); if (x.passes) a.push('Lalbazar pass'); return `${a.length ? `<p style="margin-bottom:8px">${a.join(' and ')}</p>` : ''}<div class="hold" style="margin:0">${x.tiles.map((i) => chip(i)).join('')}</div>${!a.length && !x.tiles.length ? '<p class="muted">Nothing</p>' : ''}`; };
// Warn when a deal finishes someone's colour set.
function completes(tr) {
  const out = [];
  for (const [id, got, lost] of [[tr.to, tr.give.tiles, tr.get.tiles], [tr.from, tr.get.tiles, tr.give.tiles]]) for (const g in GROUPS) {
    const set = GROUPS[g].tiles;
    if (set.some((i) => got.includes(i)) && set.every((i) => got.includes(i) || (owner(V, i) === id && !lost.includes(i)))) out.push(`${id === ses.me ? 'you' : nameOf(id)} all of ${GROUPS[g].name}`);
  }
  return out.length ? `<p class="warn">This gives ${out.join(' and ')}.</p>` : '';
}
const SHEETS = {
  joinsheet: () => `${head('Join a room')}<form class="join" data-form="code"><input class="field" name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="luchi-274" aria-label="Room code" autofocus><button class="btn go">Join</button></form><p class="why">Whoever started the room can see its code.</p>`,
  deed: ({ t: i }) => {
    const t = TILES[i], o = V.own[i], mineIt = o && o.o === ses.me, turn = myTurn() && !V.auction && !playing, off = !turn || busy > Date.now();
    const row = (on, a, b) => `<tr class="${on ? 'on' : ''}"><td>${a}</td><td>${b}</td></tr>`;
    let rows = '', acts = [], why = '';
    if (t.kind === 'street') {
      const full = o && hasSet(V, i, o.o), dbl = V.settings.double;
      rows = row(o && !o.m && !o.l && !(full && dbl), 'Empty plot', rs(t.rent[0])) + (dbl ? row(o && !o.m && !o.l && full, 'Empty plot, full set', rs(t.rent[0] * 2)) : '') + [1, 2, 3, 4].map((n) => row(o && o.l === n, `${n} floor${n > 1 ? 's' : ''}`, rs(t.rent[n]))).join('') + row(o && o.l === 5, `${icon('rajbari')}Rajbari`, rs(t.rent[5])) + row(false, 'Each floor costs', rs(t.build));
    } else if (t.kind === 'station') { const n = o ? STATIONS_OF(o.o) : 0; rows = STATION_RENT.map((r, k) => row(o && !o.m && n === k + 1, `${k + 1} station${k ? 's' : ''}`, rs(r))).join(''); }
    else if (t.kind === 'works') rows = WORKS_MULT.map((m, k) => row(o && !o.m && siblings(i).filter((x) => owner(V, x) === o.o).length === k + 1, k ? 'Both landmarks' : 'One landmark', `${m} × the dice`)).join('');
    if (mineIt && V.phase === 'play' && !me().out) {
      const bad = t.kind === 'street' ? buildProblem(V, i, ses.me) : 'x';
      if (o.m) acts.push(btn('redeem', `Clear mortgage, ${rs(redeemCost(i))}`, { v: i, cls: 'go', off: off || me().cash < redeemCost(i) }));
      else if (t.kind === 'street') { acts.push(btn('build', o.l === 4 ? `Build a rajbari, ${rs(t.build)}` : `Add a floor, ${rs(t.build)}`, { v: i, cls: 'go', off: off || !!bad || owed(me()) > 0 })); if (bad && turn) why = bad; }
      if (o.l) acts.push(btn('sell', `Sell a floor, +${rs(t.build / 2)}`, { v: i, off: off || !!sellProblem(V, i, ses.me) }));
      else if (!o.m && !mortgageProblem(V, i, ses.me)) acts.push(btn('mortgage', `Mortgage, +${rs(t.price / 2)}`, { v: i, off }));
      if (!turn) why = 'You can do this on your turn.';
    } else if (o && !mineIt && me() && !me().out && V.phase === 'play') { acts.push(btn('ask', 'Ask to buy it', { v: i, g: 'trade', off: setBuilt(V, i) })); if (setBuilt(V, i)) why = 'There are floors in this set, so it can’t be traded.'; }
    const colour = t.kind === 'street' ? GROUPS[t.g].color : '#e4eaff';
    return `<div class="deed">${head(t.kind === 'street' ? GROUPS[t.g].name : t.price ? (t.kind === 'station' ? 'Station' : 'Landmark') : 'On the board')}<div class="sign" style="--g:${colour}"><span lang="bn">${t.bn}</span><b>${plain(t.name)}</b></div>${o ? `<p class="owner">${tokenOf(o.o)}<span>${mineIt ? 'You own this' : `${nameOf(o.o)} owns this`}${o.m ? '. Mortgaged, so no rent' : ''}</span></p>` : ''}
      <p class="note">${t.kind === 'card' ? `Draw from the ${t.name} deck. ${t.deck === 'adda' ? 'Gossip, favours and bad ideas over tea.' : 'Whatever the postman brings.'}` : t.note}${t.kind === 'rest' && V.settings.pot ? ` The Puja pot has ${rs(V.pot)} in it.` : ''}</p>
      ${rows ? `<table class="rents">${t.price ? row(false, 'Price', rs(t.price)) : ''}${rows}</table>` : ''}
      ${why ? `<p class="why">${why}</p>` : ''}${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</div>`;
  },
  who: ({ id }) => {
    const p = player(V, id); if (!p) return null;
    const list = tilesOf(V, id), boss = V.hostId === ses.me && id !== ses.me;
    return `${head(p.id === ses.me ? 'You' : esc(p.name))}<p class="muted">${p.out ? 'Bankrupt' : `${rs(p.cash)} in hand, worth ${rs(worth(V, id))} in all`}${p.passes.length ? ', holding a Lalbazar pass' : ''}${p.bot ? (p.away ? '. A bot is playing for them.' : '. Bot.') : ''}</p>
      ${list.length ? `<div class="hold">${list.map((i) => chip(i)).join('')}</div>` : '<p class="why">No areas yet.</p>'}
      <div class="acts">${id !== ses.me && !p.out && me() && !me().out && V.phase === 'play' ? btn('tradewith', 'Trade', { v: id, cls: 'go', g: 'trade' }) : ''}${boss && !p.bot && !p.out && V.phase === 'play' ? btn('kick', 'Let a bot take over', { v: id }) : ''}</div>`;
  },
  partner: () => `${head('Trade with')}<div class="partners">${alive(V).filter((p) => p.id !== ses.me).map((p) => `<button data-act="tradewith" data-v="${p.id}">${token(p.token)}${esc(p.name)}<small>${rs(p.cash)}, ${tilesOf(V, p.id).length} areas</small></button>`).join('')}</div>`,
  trade: ({ d }) => {
    const a = me(), b = player(V, d.to);
    if (!a || !b || a.out || b.out || V.phase !== 'play') return null;
    for (const [p, x] of [[a, d.give], [b, d.get]]) { x.tiles = x.tiles.filter((i) => owner(V, i) === p.id && !setBuilt(V, i)); x.cash = Math.min(x.cash, p.cash); x.passes = Math.min(x.passes, p.passes.length); }
    const col = (p, k, title) => `<div><h3>${token(p.token)}${title}</h3><div class="cash"><label>Cash<input type="number" inputmode="numeric" name="${k}" min="0" max="${p.cash}" value="${d[k].cash || ''}" placeholder="0"></label><input type="range" name="${k}" aria-label="${title} cash" min="0" max="${p.cash}" step="10" value="${d[k].cash}"></div>
      <div class="hold" style="margin:0">${tilesOf(V, p.id).map((i) => chip(i, { act: 'pick', on: d[k].tiles.includes(i), off: setBuilt(V, i) })).join('') || '<p class="muted">No areas</p>'}${p.passes.length ? `<button class="chip" data-act="pickpass" data-v="${k}" aria-pressed="${!!d[k].passes}">Lalbazar pass</button>` : ''}</div></div>`;
    return `${head(d.counter ? 'Make a counter-offer' : 'Make an offer')}<div class="sides">${col(a, 'give', 'You give')}${col(b, 'get', `${esc(b.name)} gives`)}</div><div id="tw">${completes({ from: a.id, to: b.id, give: d.give, get: d.get })}</div><div class="acts">${btn('sendoffer', 'Send offer', { cls: 'go' })}</div>`;
  },
  offer: ({ id }) => {
    const t = V.trades.find((x) => x.id === id); if (!t) return null;
    const inn = t.to === ses.me, other = inn ? t.from : t.to;
    if (!inn && t.from !== ses.me) return null;
    return `${head(inn ? `${nameOf(other)} has an offer` : `Your offer to ${nameOf(other)}`)}<div class="sides"><div><h3>${tokenOf(other)}${nameOf(other)} gives</h3>${sideText(inn ? t.give : t.get)}</div><div><h3>${tokenOf(ses.me)}You give</h3>${sideText(inn ? t.get : t.give)}</div></div>${completes(t)}
      <div class="acts">${inn ? btn('accept', 'Deal', { v: id, cls: 'go' }) + btn('counter', 'Counter', { v: id }) + btn('decline', 'No thanks', { v: id }) : btn('decline', 'Take it back', { v: id })}</div>`;
  },
  menu: () => `${head(ses.solo ? 'Game' : `Room ${esc(V.room)}`)}<div class="menu">${ses.solo ? '' : btn('share', 'Send the link', { g: 'link' })}${btn('mute', isMuted() ? 'Turn sound on' : 'Turn sound off', { g: isMuted() ? 'mute' : 'sound' })}${btn('help', 'How to play', { g: 'list' })}${me() && me().away ? btn('back', 'Take back my seat', { cls: 'go' }) : ''}${me() && !me().out && V.phase === 'play' ? btn('giveup', 'Give up', { cls: 'bad' }) : ''}${btn('quit', V.phase === 'play' && !ses.solo ? 'Go home, keep my seat' : 'Go home', { g: 'back' })}</div>${V.settings.rounds ? `<p class="why">Round ${V.round} of ${V.settings.rounds}.</p>` : `<p class="why">Round ${V.round}.</p>`}`,
  giveup: () => `${head('Give up?')}<p>Your areas go ${owed(me()) && me().debts[0].to ? `to ${nameOf(me().debts[0].to)}` : 'back on sale'}, and you’re out for the rest of this game.</p><div class="acts">${btn('reallygiveup', 'Give up', { cls: 'bad' })}${btn('close', 'Keep playing')}</div>`,
  help: () => `${head('How to play')}<div class="help">
    <p>Roll, move, and buy the area you land on. When someone lands on yours, they pay you rent. Last one with money wins.</p>
    <h3>Get the whole set</h3><p>Areas of one colour are a set. Own all of them and you can build: four floors, then a rajbari. That’s where the real rent is, so trade for the ones you’re missing.</p>
    <h3>Trade any time</h3><p>Areas, cash and Lalbazar passes, with anyone, even when it isn’t your turn.</p>
    <h3>Lalbazar</h3><p>Three doubles in a row, a bad card or the traffic sergeant puts you in the lock-up. Roll a double, pay ₹50, or use a pass.</p>
    <h3>Out of money</h3><p>Sell floors, mortgage areas or make a trade until the debt is paid. If you can’t, you’re out, and whoever you owe gets everything.</p>
    <h3>Howrah Bridge</h3><p>₹200 each time you cross it. ₹300 if you stop right on it.</p></div>`,
  end: () => {
    if (V.phase !== 'over') return null;
    const w = player(V, V.winner), boss = V.hostId === ses.me;
    const rank = [...V.players].sort((a, b) => (b.id === w.id) - (a.id === w.id) || (a.out ? a.place : 0) - (b.out ? b.place : 0) || worth(V, b.id) - worth(V, a.id));
    const [spot, n] = Object.entries(V.visits).filter(([k]) => k !== 'lock' && TILES[k].price).sort((a, b) => b[1] - a[1])[0] || [];
    return `<div class="end">${token(w.token)}<h2>${w.id === ses.me ? 'You own the para' : `${esc(w.name)} owns the para`}</h2>${chart()}
      <ol class="places">${rank.map((p) => `<li>${token(p.token)}${esc(p.name)}<span class="num">${p.out ? 'bankrupt' : rs(worth(V, p.id))}</span></li>`).join('')}</ol>
      <p class="muted">${[`${V.round} rounds`, V.deals && `${V.deals} trade${V.deals > 1 ? 's' : ''}`, V.visits.lock && `${V.visits.lock} trip${V.visits.lock > 1 ? 's' : ''} to Lalbazar`].filter(Boolean).join(', ')}.${spot ? ` Busiest spot: ${plain(TILES[spot].name)}, ${n} visits.` : ''}</p>
      <div class="acts">${boss ? btn('again', 'Play again', { cls: 'go' }) : ''}${btn('quit', 'Go home')}</div>${boss ? '' : '<p class="why">The host can start another one.</p>'}</div>`;
  },
};
const STATIONS_OF = (id) => TILES.filter((t) => t.kind === 'station' && owner(V, t.i) === id && !V.own[t.i].m).length;

// Net worth over the game. Each line ends in its player's token, so nothing depends on colour alone.
function chart() {
  const ids = V.players.map((p) => p.id).filter((id) => (V.worth[id] || []).length > 1);
  if (!ids.length) return '';
  const W = 640, H = 170, n = Math.max(...ids.map((id) => V.worth[id].length)), top = Math.max(100, ...ids.flatMap((id) => V.worth[id]));
  const x = (i) => 4 + (i / (n - 1)) * (W - 44), y = (v) => 8 + (1 - Math.max(0, v) / top) * (H - 26);
  const ends = ids.map((id) => ({ id, y: y(V.worth[id].at(-1)) })).filter((e) => !player(V, e.id).out).sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 25); });
  const over = ends.length ? Math.max(0, ends.at(-1).y - (H - 12)) : 0;
  return `<figure class="graph"><figcaption>Net worth</figcaption><svg class="chart" viewBox="0 0 ${W} ${H}" data-n="${n}" role="img" aria-label="Net worth of each player over the game"><path d="M4 ${y(0)}H${W - 40}M4 ${y(top)}H${W - 40}" stroke="#d9e1fa"/><text x="4" y="${y(top) - 5 + 18}" fill="#5a678f" font-size="13">${rs(top)}</text>
    ${ids.map((id) => { const a = V.worth[id], end = player(V, id).out ? a.findIndex((v, i) => i && v === 0 && a.slice(i).every((z) => z === 0)) : -1; const b = end > 0 ? a.slice(0, end + 1) : a; return `<polyline fill="none" stroke="color-mix(in oklab, ${tint(id)} 82%, #14214f)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${b.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`; }).join('')}
    <line class="cross" y1="4" y2="${H - 18}" stroke="#14214f" stroke-opacity=".35" visibility="hidden"/>${ends.map((e) => `<g transform="translate(${W - 32} ${e.y - 12 - over}) scale(.5)">${token(player(V, e.id).token, '').replace('<svg class=""', '<svg width="48" height="48"')}</g>`).join('')}</svg><div class="tip" hidden></div></figure>`;
}
dlg.addEventListener('pointermove', (e) => {
  const g = e.target.closest && e.target.closest('.graph'), svg = $('.chart', dlg), tip = $('.tip', dlg);
  if (!svg || !tip) return;
  if (!g) { tip.hidden = true; $('.cross', svg).setAttribute('visibility', 'hidden'); return; }
  const r = svg.getBoundingClientRect(), n = +svg.dataset.n, i = Math.max(0, Math.min(n - 1, Math.round((((e.clientX - r.left) / r.width) * 640 - 4) / 596 * (n - 1))));
  const cx = 4 + (i / (n - 1)) * 596;
  const c = $('.cross', svg); c.setAttribute('x1', cx); c.setAttribute('x2', cx); c.setAttribute('visibility', 'visible');
  tip.hidden = false;
  tip.innerHTML = V.players.filter((p) => V.worth[p.id]).map((p) => [p, V.worth[p.id][i] || 0]).sort((a, b) => b[1] - a[1]).map(([p, v]) => `<div>${token(p.token)}<span>${esc(p.name)}</span><b class="num">${rs(v)}</b></div>`).join('');
  const px = (cx / 640) * r.width; tip.style.left = `${px > r.width / 2 ? px - tip.offsetWidth - 12 : px + 12}px`;
});

/* ---------- taps ---------- */
const send = (type, x = {}) => { if (busy > Date.now()) return; busy = Date.now() + 2500; if (!ses.act({ type, ...x })) busy = 0; else if (busy) { drawMid(); setTimeout(() => { if (busy && busy <= Date.now()) { busy = 0; if (V) drawAll(); } }, 2600); } };
const startTrade = (to, get = []) => openSheet({ kind: 'trade', d: { to, give: emptySide(), get: { ...emptySide(), tiles: get } } });
async function share() {
  const url = `${location.origin}${location.pathname}#${ses.room}`;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'para', text: 'Come play para.', url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Send it to your friends.'); } catch { toast(url); }
}
const ACTS = {
  mute() { toggleMute(); unlock(); if (V) { $('#lobby')._h = null; drawAll(); } else home(); if (!isMuted()) play('tram'); },
  help() { openSheet({ kind: 'help' }); }, close: closeSheet, joinsheet() { if (nameGiven()) openSheet({ kind: 'joinsheet' }); },
  fresh() { history.replaceState(null, '', location.pathname); home(); },
  async solo() { const name = nameGiven(); if (!name) return; const room = `solo-${Date.now().toString(36)}`; await enter(room, { create: true, solo: true, name }); for (let i = 0; i < 3; i++) ses.act({ type: 'bot' }); },
  resume() { const l = store.get('para.last'); if (nameGiven()) enter(l.room, { solo: l.solo }); },
  quit() { if (V && V.phase === 'lobby' && ses && !ses.solo && me()) { ses.left = true; ses.act({ type: 'leave' }); } quit(); },
  share, bot: () => ses.act({ type: 'bot' }), kick: (v) => { ses.act({ type: 'kick', id: v }); if (V.phase !== 'lobby') closeSheet(); }, start: () => ses.act({ type: 'start' }),
  token: (v) => { store.set('para.token', v); ses.act({ type: 'profile', token: v }); }, rule: (v) => ses.act({ type: 'setting', key: v, value: !V.settings[v] }),
  tile: (v) => { if (V.phase !== 'lobby') openSheet({ kind: 'deed', t: +v }); }, who: (v) => openSheet({ kind: 'who', id: v }), menu: () => openSheet({ kind: 'menu' }), ending: () => openSheet({ kind: 'end' }),
  roll: () => send('roll'), buy: () => send('buy'), pass: () => send('pass'), end: () => send('end'), bail: () => send('bail'), usepass: () => send('usepass'), fold: () => send('fold'), bid: (v) => send('bid', { n: +v }),
  build: (v) => send('build', { t: +v }), sell: (v) => send('sell', { t: +v }), mortgage: (v) => send('mortgage', { t: +v }), redeem: (v) => send('redeem', { t: +v }),
  giveup: () => openSheet({ kind: 'giveup' }), reallygiveup() { closeSheet(); send('giveup'); }, back() { closeSheet(); send('back'); }, again: () => send('again'),
  mine() { if (document.body.classList.contains('compact')) ACTS.pane('mine'); else toast('Pick one of your areas on the right.'); },
  pane(v) { pane = pane === v ? null : v; if (pane === 'talk') { unread = 0; $('#chat')._h = $('#log')._h = null; $('#chat')._seen = $('#log')._seen = false; } drawRail(); },
  tab(v) { tab = v; $('#' + v)._h = null; $('#' + v)._seen = false; drawTalk(); },
  newtrade() { pane = null; drawRail(); const o = alive(V).filter((p) => p.id !== ses.me); if (o.length === 1) startTrade(o[0].id); else openSheet({ kind: 'partner' }); },
  tradewith: (v) => startTrade(v), ask: (v) => startTrade(owner(V, +v), [+v]),
  pick(v) { const i = +v, x = owner(V, i) === ses.me ? sheet.d.give : sheet.d.get; x.tiles = x.tiles.includes(i) ? x.tiles.filter((k) => k !== i) : [...x.tiles, i]; drawSheet(); },
  pickpass(v) { sheet.d[v].passes = sheet.d[v].passes ? 0 : 1; drawSheet(); },
  sendoffer() { const d = sheet.d, bad = tradeProblem(V, { from: ses.me, to: d.to, give: d.give, get: d.get }); if (bad) return toast(bad); closeSheet(); ses.act({ type: 'offer', to: d.to, give: d.give, get: d.get, counter: d.counter }); toast(`Sent to ${player(V, d.to).name}`); },
  offer: (v) => { pane = null; drawRail(); openSheet({ kind: 'offer', id: v }); },
  accept(v) { closeSheet(); ses.act({ type: 'accept', id: v }); }, decline(v) { closeSheet(); ses.act({ type: 'decline', id: v }); },
  counter(v) { const t = V.trades.find((x) => x.id === v); if (t) openSheet({ kind: 'trade', d: { to: t.from, give: structuredClone(t.get), get: structuredClone(t.give), counter: v } }); },
  react: (v) => ses.talk('react', v),
};
document.addEventListener('click', (e) => {
  unlock();
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { e.preventDefault(); ACTS[b.dataset.act](b.dataset.v); return; }
  if (pane && !e.target.closest('.pane, #dock, dialog')) { pane = null; drawRail(); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault(); unlock();
  const f = e.target, kind = f.dataset.form;
  if (f.id === 'say') { const m = f.m.value.trim(); if (m) ses.talk('chat', m); f.m.value = ''; return; }
  if (kind === 'code') { const c = cleanCode(f.code.value); if (!c) return toast('Type the room code.'); closeSheet(); enter(c, {}); return; }
  const name = nameGiven(); if (!name) return;
  if (kind === 'join') enter(cleanCode(f.code.value), { name }); else enter(newCode(), { create: true, name });
});
document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.rule; if (k) ses.act({ type: 'setting', key: k, value: +e.target.value }); });
dlg.addEventListener('input', (e) => {
  if (!sheet || sheet.kind !== 'trade') return;
  const k = e.target.name, max = +e.target.max, n = Math.max(0, Math.min(max, Math.floor(+e.target.value || 0)));
  sheet.d[k].cash = n;
  dlg.querySelectorAll(`[name=${k}]`).forEach((i) => { if (i !== e.target || +i.value > max) i.value = n; });
});
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || dlg.open || !V || V.phase !== 'play' || e.target.matches('input, button, select')) return;
  const b = $('#now .btn.go:not(:disabled)'); if (b) { e.preventDefault(); b.click(); }
});
new ResizeObserver(() => { cancelAnimationFrame(layout.t); layout.t = requestAnimationFrame(layout); }).observe($('#table'));
addEventListener('resize', layout);
document.fonts.ready.then(layout);
document.fonts.addEventListener('loadingdone', layout);
addEventListener('hashchange', () => { const c = cleanCode(location.hash); if (c && (!ses || ses.room !== c)) { if (ses) quit(); location.hash = c; home(); } });

$('#react').innerHTML = ['😂', '😭', '🔥', '👏', '😤', '🙏', '👀'].map((e) => `<button data-act="react" data-v="${e}" aria-label="Send ${e}">${e}</button>`).join('');
$('#say button').innerHTML = glyph('send');
// Coming back after a refresh puts you straight into your seat.
const room = cleanCode(location.hash), was = store.get('para.last');
if (room && was && was.room === room && store.get('para.name') && store.get(`para.room.${room}`)) enter(room, {}); else home();
