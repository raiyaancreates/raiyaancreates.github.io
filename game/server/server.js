// Serves the page and runs the rooms. Everything lives in memory: a restart ends the games in progress.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game, MAX_PLAYERS } from '../shared/engine.js';
import { botStep } from '../shared/bot.js';

const ROOT = new URL('../', import.meta.url);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp' };
const FILES = new Set(['index.html', 'client.js', 'style.css', 'pieces.webp', 'shared/odds.js', 'shared/world.js', 'shared/engine.js', 'shared/bot.js']);
const BOT_NAMES = ['Mango', 'Pickle', 'Biscuit', 'Noodle', 'Waffle', 'Pepper', 'Tofu', 'Toast'];
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const EMOTES = 5, MAX_ROOMS = 500;
const AWAY_LOBBY = 180000, AWAY_BOT = 8000, EMPTY_ROOM = 600000;

const secure = () => randomInt(2 ** 32) / 2 ** 32;
const rooms = new Map(), cache = new Map();

const http = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://x').pathname.replace(/^\/(game\/)?/, '');
  if (path === 'health') return res.end('ok');
  if (path === '') path = 'index.html';
  if (!FILES.has(path)) { res.writeHead(404); return res.end('Not found'); }
  let file = cache.get(path);
  if (!file) {
    const raw = await readFile(new URL(path, ROOT)), type = path.split('.').pop();
    file = { raw, zip: type === 'webp' ? null : gzipSync(raw), type: TYPES[type], tag: `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"` };
    if (process.env.NODE_ENV !== 'development') cache.set(path, file);
  }
  const head = { 'content-type': file.type, 'cache-control': 'no-cache', etag: file.tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
  if (req.headers['if-none-match'] === file.tag) { res.writeHead(304, head); return res.end(); }
  const zip = file.zip && /gzip/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, zip ? { ...head, 'content-encoding': 'gzip' } : head);
  res.end(zip ? file.zip : file.raw);
});

const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };

class Room {
  constructor(code) { Object.assign(this, { code, seats: [], mode: 'live', game: null, again: 0, emptyAt: Date.now() }); }

  all(m) { const s = JSON.stringify(m); for (const q of this.seats) send(q.ws, s); }
  humans() { return this.seats.filter((q) => !q.bot); }
  online() { return this.seats.filter((q) => q.ws); }
  host() { return this.online()[0] || this.humans()[0]; }
  playing() { return this.game && !this.game.over; }

  lobby() {
    const host = this.host();
    this.all({ t: 'lobby', code: this.code, mode: this.mode, playing: !!this.playing(), again: this.again ? Math.max(0, this.again - Date.now()) : 0,
      seats: this.seats.map((q) => ({ name: q.name, bot: q.bot, away: !q.bot && !q.ws, host: q === host, wins: q.wins, ready: q.ready })) });
  }

  hello(q) { send(q.ws, { t: 'you', seat: this.seats.indexOf(q), token: q.token, code: this.code, player: q.player ?? -1 }); this.lobby(); if (this.game) send(q.ws, { t: 'state', ...this.game.snapshot(q.player) }); }

  join(ws, name, token) {
    let q = token && this.seats.find((s) => !s.bot && s.token === token);
    if (q) { if (q.ws && q.ws !== ws) { const old = q.ws; q.ws = null; old.seat = null; old.close(4001, 'moved'); } }
    else {
      const bot = this.playing() && this.seats.find((s) => s.bot && this.game.players[s.player]?.alive);
      if (bot) q = bot; // late friends take over a bot
      else if (this.seats.length < MAX_PLAYERS) this.seats.push((q = { wins: 0, player: -1 }));
      else if (!this.playing() && (q = this.seats.find((s) => s.bot))) q.player = -1;
      else return false;
      Object.assign(q, { bot: false, token: randomBytes(12).toString('hex'), name, memory: {} });
      if (this.playing() && q.player >= 0) { this.game.players[q.player].name = name; this.all({ t: 'name', p: q.player, name }); }
    }
    q.ws = ws; q.awayAt = 0; ws.seat = q; ws.room = this; this.emptyAt = 0;
    this.hello(q);
    return true;
  }

  leave(q) {
    q.ws = null; q.awayAt = Date.now(); q.ready = false;
    if (!this.online().length) this.emptyAt = Date.now();
    this.lobby();
  }

  drop(q) {
    this.seats.splice(this.seats.indexOf(q), 1);
    this.lobby();
  }

  bots(n) {
    if (this.playing()) return;
    if (n > 0 && this.seats.length < MAX_PLAYERS) {
      const used = new Set(this.seats.map((s) => s.name));
      this.seats.push({ bot: true, name: BOT_NAMES.find((b) => !used.has(b)) || 'Bot', wins: 0, memory: {}, player: -1, nerve: 0.58 + Math.random() * 0.16 });
    } else if (n < 0) { const i = this.seats.findLastIndex((s) => s.bot); if (i >= 0) this.seats.splice(i, 1); }
    this.lobby();
  }

  start() {
    if (this.playing() || this.seats.length < 2) return;
    this.again = 0;
    this.seats.forEach((q, i) => { q.player = i; q.ready = false; q.memory = {}; q.next = 0; });
    this.game = new Game({ names: this.seats.map((q) => q.name), mode: this.mode, random: secure, emit: (e) => this.event(e) });
    for (const q of this.online()) send(q.ws, { t: 'you', seat: this.seats.indexOf(q), token: q.token, code: this.code, player: q.player });
    for (const q of this.online()) send(q.ws, { t: 'state', ...this.game.snapshot(q.player), fresh: true });
    this.game.start();
  }

  event(e) {
    if (e.to !== undefined) return send(this.seats.find((q) => q.player === e.to)?.ws, e); // cards are private
    if (e.t === 'over') { const w = this.seats.find((q) => q.player === e.winner); if (w) w.wins++; }
    if (e.t === 'round') for (const q of this.seats) q.next = Date.now() + (e.n === 1 ? 4500 : 900) + Math.random() * 2500; // let people look first
    this.all(e);
    if (e.t === 'over') this.lobby();
  }

  // Next game starts when everyone online is ready, or ten seconds after half of them are.
  ready(q) {
    if (!this.game?.over || q.ready) return;
    q.ready = true;
    const on = this.online(), yes = on.filter((s) => s.ready).length;
    if (yes === on.length) return this.start();
    if (!this.again && yes * 2 >= on.length) this.again = Date.now() + 10000;
    this.lobby();
  }

  tick(now) {
    if (this.again && now >= this.again) this.start();
    if (this.playing()) {
      this.game.tick();
      for (const q of this.seats) {
        if (!this.playing()) break;
        const auto = q.bot || (!q.ws && now - q.awayAt > AWAY_BOT);
        if (!auto || q.player < 0 || now < (q.next || 0)) continue;
        q.memory ||= {};
        if (!this.game.canAct(q.player) || this.game.players[q.player].done) { q.next = now + 1200 + Math.random() * 2500; continue; }
        if (!botStep(this.game, q.player, q.memory, q.nerve)) this.game.done(q.player);
        q.next = now + 700 + Math.random() * 1500;
      }
    } else for (const q of this.humans()) if (!q.ws && now - q.awayAt > AWAY_LOBBY) this.drop(q);
    if (this.emptyAt && now - this.emptyAt > EMPTY_ROOM) rooms.delete(this.code);
  }
}

function newRoom() {
  if (rooms.size >= MAX_ROOMS) return null;
  let code;
  do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const r = new Room(code);
  rooms.set(code, r);
  return r;
}

const cleanName = (s) => String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 10).trim() || 'Someone';

function handle(ws, m) {
  if (m.t === 'join') {
    if (ws.seat) return;
    const code = String(m.code ?? '').toUpperCase(), room = code ? rooms.get(code) : newRoom();
    if (!room) return send(ws, { t: 'no', why: code ? 'gone' : 'busy' });
    if (!room.join(ws, cleanName(m.name), typeof m.token === 'string' ? m.token : '')) send(ws, { t: 'no', why: 'full' });
    return;
  }
  if (m.t === 'ping') return send(ws, { t: 'pong' });
  const { room, seat: q } = ws;
  if (!room || !q) return;
  const g = room.game, p = q.player, isHost = room.host() === q;
  switch (m.t) {
    case 'place': if (!g?.place(p, m.l, m.n)) send(ws, { t: 'sync', l: m.l, v: g?.lands[m.l]?.t, o: g?.lands[m.l]?.o, reserve: g?.players[p]?.reserve ?? 0 }); break;
    case 'go': if (g && !(g.lands[m.b]?.o === p ? g.move(p, m.a, m.b) : g.attack(p, m.a, m.b))) send(ws, { t: 'nope', a: m.a }); break;
    case 'done': g?.done(p); break;
    case 'trade': g?.trade(p); break;
    case 'emote': if (Number.isInteger(m.k) && m.k >= 0 && m.k < EMOTES && p >= 0 && Date.now() - (q.said || 0) > 900) { q.said = Date.now(); room.all({ t: 'emote', p, k: m.k }); } break;
    case 'ready': room.ready(q); break;
    case 'mode': if (isHost && !room.playing() && ['live', 'turns'].includes(m.mode)) { room.mode = m.mode; room.lobby(); } break;
    case 'bots': if (isHost) room.bots(m.n); break;
    case 'start': if (isHost) room.start(); break;
    case 'leave': room.leave(q); ws.seat = null; if (!room.playing()) room.drop(q); break;
  }
}

const wss = new WebSocketServer({ server: http, maxPayload: 1024 });
wss.on('connection', (ws) => {
  let budget = 60, last = Date.now();
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', (raw) => {
    const now = Date.now();
    budget = Math.min(60, budget + ((now - last) / 1000) * 30); last = now;
    if (--budget < 0) return ws.close(4008, 'slow down');
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m && typeof m === 'object') handle(ws, m);
  });
  ws.on('close', () => { if (ws.seat?.ws === ws) ws.room.leave(ws.seat); });
});

setInterval(() => { const now = Date.now(); for (const r of rooms.values()) r.tick(now); }, 100);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 10000);

http.listen(process.env.PORT || 8080, () => console.log(`grabland on http://localhost:${http.address().port}`));
