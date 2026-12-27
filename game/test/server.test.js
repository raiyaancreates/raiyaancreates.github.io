import test from 'node:test';
import { WORLD } from '../shared/world.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 18000 + (process.pid % 2000), url = `ws://localhost:${PORT}/`;
let proc;
test.before(() => new Promise((ok, no) => {
  proc = spawn(process.execPath, [new URL('../server/server.js', import.meta.url).pathname], { env: { ...process.env, PORT } });
  proc.stdout.once('data', ok); proc.once('exit', no);
}));
test.after(() => proc.kill());

function client(name, code = '', token = '') {
  const ws = new WebSocket(url), c = { ws, name, log: [], me: -1, lands: null, reserve: 0, say: (m) => ws.readyState === 1 && ws.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  ws.on('open', () => c.say({ t: 'join', name, code, token }));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw); c.log.push(m);
    if (m.t === 'you') { c.me = m.player; c.token = m.token; c.code = m.code; }
    if (m.t === 'state') { c.lands = m.lands; }
    if (m.t === 'place') c.lands[m.l][1] = m.v;
    if (m.t === 'move') { c.lands[m.a][1] = m.at; c.lands[m.b][1] = m.bt; }
    if (m.t === 'atk') { c.lands[m.a][1] = m.at; c.lands[m.b][1] = m.bt; if (m.win) c.lands[m.b][0] = m.p; }
    if (m.t === 'trade' && m.l >= 0) c.lands[m.l][1] = m.lv;
    c.on?.(m);
  });
  c.until = (f, ms = 8000) => new Promise((ok, no) => { const t0 = Date.now(), i = setInterval(() => { const m = c.log.find(f); if (m) { clearInterval(i); ok(m); } else if (Date.now() - t0 > ms) { clearInterval(i); no(new Error(`${name} waited for ${f}`)); } }, 10); });
  return c;
}

test('eight friends play a whole game and all see the same board', async () => {
  const host = client('Host'); await host.until((m) => m.t === 'you');
  const all = [host];
  for (let i = 1; i < 8; i++) { const c = client(`P${i}`, host.code); await c.until((m) => m.t === 'you'); all.push(c); }
  const ninth = client('Late', host.code); assert.equal((await ninth.until((m) => m.t === 'no')).why, 'full'); ninth.ws.close();

  for (const c of all) c.on = (m) => {
    if (m.t !== 'round') return;
    const inc = m.inc.find((i) => i.p === c.me); if (!inc) return;
    const mine = c.lands.map((l, i) => [l, i]).filter(([l]) => l[0] === c.me).map(([, i]) => i);
    const a = mine.find((i) => WORLD.lands[i].n.some((n) => c.lands[n][0] !== c.me)), b = WORLD.lands[a]?.n.find((n) => c.lands[n][0] !== c.me);
    if (a !== undefined) { c.say({ t: 'place', l: a, n: inc.reserve }); c.say({ t: 'go', a, b }); }
    c.say({ t: 'trade' }); c.say({ t: 'done' });
  };
  all[3].say({ t: 'start' }); // not the host: ignored
  host.say({ t: 'start' });
  await Promise.all(all.map((c) => c.until((m) => m.t === 'over', 20000)));
  for (const c of all) assert.deepEqual(c.lands, host.lands);

  // Coming back with the same token gives the same seat and the same board.
  const { token, me } = all[2]; all[2].ws.close();
  const back = client('P2', host.code, token); await back.until((m) => m.t === 'state');
  assert.equal(back.me, me); assert.deepEqual(back.lands, host.lands);
  all[2] = back;

  all.forEach((c) => { c.log.length = 0; c.on = null; c.say({ t: 'ready' }); });
  await Promise.all(all.map((c) => c.until((m) => m.t === 'state' && m.fresh)));
  all.forEach((c) => c.ws.close());
});

test('a bot covers for someone who drops, and a late friend takes over a bot', async () => {
  const a = client('A'); await a.until((m) => m.t === 'you');
  const b = client('B', a.code); await b.until((m) => m.t === 'you');
  a.say({ t: 'bots', n: 1 }); await a.until((m) => m.t === 'lobby' && m.seats.length === 3);
  a.say({ t: 'start' }); await a.until((m) => m.t === 'round');
  b.ws.close();
  await a.until((m) => m.p === 1 && ['place', 'atk', 'move', 'done'].includes(m.t), 16000);
  const c = client('Late', a.code); await c.until((m) => m.t === 'state');
  assert.equal(c.me, 2); await a.until((m) => m.t === 'name' && m.name === 'Late');
  a.ws.close(); c.ws.close();
});

test('junk, floods and wrong rooms do no harm', async () => {
  const a = client('<b>x</b>\u202e  spaced   out name', 'QQQQ'); assert.equal((await a.until((m) => m.t === 'no')).why, 'gone');
  a.say({ t: 'join', name: '   ' }); await a.until((m) => m.t === 'you');
  for (const j of ['{', 'null', '[]', '5', '{"t":"place","l":"__proto__","n":1}', '{"t":"go"}', '{"t":"bots","n":"x"}', '{"t":"emote","k":-1}', '{"t":"mode","mode":"constructor"}', '{"t":"start"}']) a.say(j);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(a.ws.readyState, 1);
  assert.equal(a.log.filter((m) => m.t === 'lobby').at(-1).seats[0].name, 'Someone');
  const closed = new Promise((r) => a.ws.once('close', r)); for (let i = 0; i < 300; i++) a.say({ t: 'ping' });
  assert.equal(await closed, 4008);
  assert.equal((await fetch(`http://localhost:${PORT}/health`)).status, 200);
  for (const p of ['/server/server.js', '/package.json', '/..%2f..%2findex.html']) assert.equal((await fetch(`http://localhost:${PORT}${p}`)).status, 404);
});
