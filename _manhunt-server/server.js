import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { PUBLIC_MAP } from './map.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no accidental words
const MAX_ROOMS = 500, IDLE = 30 * 60_000, EMPTY = 15 * 60_000;
const HOME = ['https://raiyaanlikesbread.tech', 'https://www.raiyaanlikesbread.tech', 'https://raiyaancreates.github.io'];

export function startServer({ port = 0, origins = HOME, dev = false, room: roomOpts = {} } = {}) {
  const rooms = new Map();

  const http = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/health') return res.end('ok');
    if (dev) { // on your own machine the server also hands out the page
      const file = path === '/manhunt/' ? 'index.html' : path.match(/^\/manhunt\/((?:fonts\/)?[a-z0-9-]+\.(?:js|css|webp|woff2))$/)?.[1];
      if (file) try {
        res.setHeader('content-type', { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2' }[file.split('.').pop()]);
        return res.end(await readFile(new URL(`../manhunt/${file}`, import.meta.url)));
      } catch { /* fall through to 404 */ }
    }
    res.statusCode = 404;
    res.end('this is the game server. play at raiyaanlikesbread.tech/manhunt');
  });

  const wss = new WebSocketServer({
    server: http, maxPayload: 2048,
    verifyClient: ({ origin }) => dev || origins.includes(origin),
  });

  const newCode = () => {
    for (;;) {
      const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      if (!rooms.has(code)) return code;
    }
  };

  wss.on('connection', ws => {
    let room = null, me = null, budget = 40, misses = 0;
    const refill = setInterval(() => { budget = Math.min(40, budget + 10); }, 1000);
    const say = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
    const enter = (r, name, token) => {
      const { p, err } = r.join(name, ws, token);
      if (err) return say({ t: 'err', msg: err });
      room = r; me = p;
      say({ t: 'in', code: r.code, token: p.token });
    };
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    say({ t: 'map', map: PUBLIC_MAP });

    ws.on('message', raw => {
      if (--budget < 0) return ws.close(4008, 'slow down');
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (me && !room.players.includes(me)) room = me = null; // left or removed since
      if (!me) {
        if (m.t === 'make') {
          if (rooms.size >= MAX_ROOMS) return say({ t: 'err', msg: 'too many rooms right now. try again soon.' });
          const r = new Room(newCode(), roomOpts);
          rooms.set(r.code, r);
          return enter(r, m.name);
        }
        if (m.t === 'join') {
          const r = rooms.get(String(m.code ?? '').toUpperCase());
          if (!r) {
            if (++misses > 10) return ws.close(4008, 'slow down'); // no guessing codes
            return say({ t: 'err', msg: "there's no room with that code", gone: true });
          }
          return enter(r, m.name, typeof m.token === 'string' ? m.token : undefined);
        }
        return;
      }
      if (m.t === 'leave') { room.leave(me); room = me = null; return say({ t: 'out' }); }
      const err = room.act(me, m);
      if (err) say({ t: 'err', msg: err });
    });

    ws.on('close', () => { clearInterval(refill); if (me) room.drop(me, ws); });
  });

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }
    for (const [code, r] of rooms) {
      if (r.empty) r.emptySince ??= now; else r.emptySince = null;
      if (now - r.touched > IDLE || (r.emptySince && now - r.emptySince > EMPTY)) { r.close(); rooms.delete(code); }
    }
  }, 20_000);

  return new Promise(done => http.listen(port, () => done({
    port: http.address().port, rooms,
    stop: () => { clearInterval(sweep); for (const r of rooms.values()) r.close(); for (const c of wss.clients) c.terminate(); return new Promise(r => http.close(r)); },
  })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dev = process.argv.includes('--dev'); // serves the page too, and lets any origin in
  const { port } = await startServer({ port: +(process.env.PORT ?? 8787), dev });
  console.log(dev ? `play at http://localhost:${port}/manhunt/` : `listening on ${port}`);
}
