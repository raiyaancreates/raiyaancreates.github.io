import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';

const fast = { pace: 1, away: 150, turn: { runner: 5000, chasers: 5000 } };
const player = (port, opts) => new Promise((done, fail) => {
  const ws = new WebSocket(`ws://localhost:${port}`, opts), seen = [], waiting = [];
  const c = {
    ws, seen, state: null, send: m => ws.send(JSON.stringify(m)),
    until: f => new Promise((ok, no) => {
      const hit = seen.find(f); if (hit) return ok(hit);
      const w = { f, ok }; waiting.push(w); setTimeout(() => no(new Error('timed out waiting: ' + f)), 4000).unref();
    }),
  };
  ws.on('message', raw => {
    const m = JSON.parse(raw); seen.push(m);
    if (m.t === 'state') c.state = m;
    for (const w of [...waiting]) if (w.f(m)) { waiting.splice(waiting.indexOf(w), 1); w.ok(m); }
  });
  ws.on('open', () => done(c)); ws.on('error', fail);
});
const table = async (port, n) => {
  const host = await player(port); host.send({ t: 'make', name: 'host' });
  const { code, token } = await host.until(m => m.t === 'in');
  const all = [Object.assign(host, { token })];
  for (let i = 1; i < n; i++) {
    const c = await player(port); c.send({ t: 'join', code: code.toLowerCase(), name: 'host' });
    c.token = (await c.until(m => m.t === 'in')).token; all.push(c);
  }
  await host.until(m => m.t === 'state' && m.players.length === n);
  return { code, all };
};

test('private rooms: join by code, unique names, nothing leaks between rooms', async t => {
  const s = await startServer({ dev: true, room: fast }); t.after(s.stop);
  const a = await table(s.port, 3), b = await table(s.port, 1);
  assert.notEqual(a.code, b.code);
  assert.deepEqual(a.all[0].state.players.map(p => p.name), ['host', 'host 2', 'host 3']);
  assert.equal(b.all[0].state.players.length, 1);
  const x = await player(s.port); x.send({ t: 'join', code: 'AAAA', name: 'x' });
  assert.match((await x.until(m => m.t === 'err')).msg, /no room/);
  a.all[1].send({ t: 'start' });
  assert.match((await a.all[1].until(m => m.t === 'err')).msg, /host/);
});

test('strangers from other websites are refused outside dev', async t => {
  const s = await startServer({ room: fast }); t.after(s.stop);
  await assert.rejects(player(s.port, { origin: 'https://evil.example' }));
  (await player(s.port, { origin: 'https://raiyaanlikesbread.tech' })).ws.close();
});

test('a whole game over the wire, and chasers are never told where the runner is', async t => {
  const s = await startServer({ dev: true, room: fast }); t.after(s.stop);
  const { all } = await table(s.port, 3), [host] = all;
  host.send({ t: 'set', key: 'runner', value: all[1].state?.you ?? host.state.players[1].id });
  host.send({ t: 'set', key: 'clues', value: false });
  await host.until(m => m.t === 'state' && m.opts.clues === false);
  host.send({ t: 'start' });
  await Promise.all(all.map(c => c.until(m => m.game)));
  assert.equal(host.state.game.cast.runner, all[1].state.you);
  for (let k = 0; k < 600 && host.state.game.phase !== 'over'; k++) {
    for (const c of all) for (const { pawn, moves } of c.state.game?.can ?? []) {
      const m = moves[Math.floor(Math.random() * moves.length)];
      if (m) c.send({ t: 'move', pawn, to: m.to, ticket: m.tickets[0] });
    }
    await new Promise(r => setTimeout(r, 130)); // stay inside the message limit
    if (k > 20) { all[1].send({ t: 'leave' }); break; }
  }
  for (const c of [all[0], all[2]]) for (const m of c.seen) if (m.t === 'state' && m.game && m.game.phase !== 'over') {
    assert.equal(m.game.runner, undefined);
    assert.equal(m.game.possible, undefined);
    m.game.log.forEach((e, i) => assert.equal(e.at !== undefined, m.game.reveals.includes(i + 1)));
  }
});

test('drop out and come back to the same seat; if you stay away the computer covers', async t => {
  const s = await startServer({ dev: true, room: fast }); t.after(s.stop);
  const { code, all: [host, pal] } = await table(s.port, 2);
  host.send({ t: 'set', key: 'runner', value: pal.state.you });
  host.send({ t: 'set', key: 'timer', value: false });
  await host.until(m => m.t === 'state' && m.opts.timer === false);
  host.send({ t: 'start' });
  await pal.until(m => m.game);
  const seat = pal.state.you;
  pal.ws.terminate();
  await host.until(m => m.game?.log.length === 1); // computer moved for them
  const back = await player(s.port); back.send({ t: 'join', code, name: 'pal', token: pal.token });
  await back.until(m => m.game?.runner);
  assert.equal(back.state.you, seat);
  assert.equal(back.state.players.length, 2);
});

test('points reach the team but not the runner', async t => {
  const s = await startServer({ dev: true, room: fast }); t.after(s.stop);
  const { all: [host, pal, run] } = await table(s.port, 3);
  host.send({ t: 'set', key: 'runner', value: run.state.you });
  host.send({ t: 'start' });
  await Promise.all([host, pal, run].map(c => c.until(m => m.game)));
  host.send({ t: 'point', at: 53 });
  assert.equal((await pal.until(m => m.t === 'point')).at, 53);
  await new Promise(r => setTimeout(r, 60));
  assert.ok(!run.seen.some(m => m.t === 'point'));
});

test('junk never takes the server down', async t => {
  const s = await startServer({ dev: true, room: fast }); t.after(s.stop);
  const { all: [host] } = await table(s.port, 1);
  for (const j of ['null', '[]', '{', '"x"', '{"t":"set","key":"__proto__","value":1}', '{"t":"set","key":"length","value":"constructor"}',
    '{"t":"move"}', '{"t":"kick"}', '{"t":"point","at":"x"}', '{"t":"start"}', '{"t":"move","pawn":-1,"to":{},"ticket":[]}', '{"t":"move","pawn":"0"}']) host.ws.send(j);
  await host.until(m => m.game);
  assert.equal(await (await fetch(`http://localhost:${s.port}/health`)).text(), 'ok');
});
