import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, EDGES, NEXT, DIST } from '../map.js';
import { newGame, runnerMoves, pawnMoves, moveRunner, movePawn, stranded, MIN_START_GAP } from '../rules.js';
import { botRunner, botPawn } from '../bots.js';

const num = name => STATIONS.find(s => s.name === name).n;
const seeded = s => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0) >>> 0) / 2 ** 32;

test('the board has 199 stations and matches its numbering', () => {
  assert.equal(STATIONS.length, 199);
  STATIONS.forEach((s, i) => assert.equal(s.n, i + 1));
});

test('every station is reachable and metro stops also have buses', () => {
  for (const s of STATIONS) {
    assert.equal(Object.keys(DIST[s.n]).length, STATIONS.length, s.name);
    const types = new Set(NEXT[s.n].map(e => e.type));
    assert.ok(types.has('taxi'), `${s.name} has a taxi`);
    if (types.has('metro')) assert.ok(types.has('bus'), `${s.name} has a bus`);
  }
  assert.ok(EDGES.every(e => e.a < e.b));
});

test('nobody starts next to the runner', () => {
  for (let i = 0; i < 300; i++) {
    const g = newGame({ pawns: 5, rng: seeded(i + 1) });
    assert.ok(g.pawns.every(p => DIST[g.runner.at][p.at] >= MIN_START_GAP));
    assert.ok(g.possible.has(g.runner.at));
    assert.equal(new Set(g.pawns.map(p => p.at)).size, 5);
  }
});

test('ferries need a black ticket and chasers never get one', () => {
  const g = newGame();
  g.pawns.forEach((p, i) => { p.at = num(['Angel', 'Hoxton', 'Walworth', "Lord's"][i]); });
  const { a, b } = EDGES.find(e => e.type === 'ferry');
  g.runner.at = a;
  const to = b;
  assert.deepEqual(runnerMoves(g).find(m => m.to === to).tickets, ['black']);
  assert.ok(moveRunner(g, to, 'taxi'));
  assert.equal(moveRunner(g, to, 'black'), null);
  assert.equal(g.runner.black, g.cfg.black - 1);
  g.pawns[0].at = a; g.phase = 'chasers';
  assert.ok(pawnMoves(g, 0).length);
  assert.ok(!pawnMoves(g, 0).some(m => m.to === to));
});

test('a double move lets the runner go twice, once', () => {
  const g = newGame({ rng: seeded(5) });
  let m = runnerMoves(g)[0];
  assert.equal(moveRunner(g, m.to, m.tickets[0], true), null);
  assert.equal(g.phase, 'runner');
  m = runnerMoves(g)[0];
  assert.ok(moveRunner(g, m.to, m.tickets[0], true), 'no double inside a double');
  assert.equal(moveRunner(g, m.to, m.tickets[0]), null);
  assert.equal(g.phase, 'chasers');
  assert.equal(g.log.length, 2);
  assert.equal(g.runner.doubles, g.cfg.doubles - 1);
});

test('landing on the runner wins, and tickets run out', () => {
  const g = newGame();
  g.phase = 'chasers';
  g.pawns.forEach((p, i) => { p.at = num(['Angel', 'Hoxton', 'Walworth', "Lord's"][i]); p.moved = false; });
  const next = NEXT[num('Angel')].find(e => e.type === 'taxi').to;
  g.runner.at = next;
  assert.equal(movePawn(g, 0, next, 'taxi'), null);
  assert.deepEqual([g.phase, g.winner, g.why], ['over', 'chasers', 'caught']);
  assert.equal(g.pawns[0].tickets.taxi, g.cfg.tickets.taxi - 1);
  assert.ok(stranded({ at: STATIONS.find(s => NEXT[s.n].every(e => e.type === 'taxi')).n, tickets: { taxi: 0, bus: 5, metro: 5 } }));
});

test('800 full games: always finish, clues never lie, tickets never go negative', () => {
  const why = new Set();
  for (let k = 0; k < 800; k++) {
    const rng = seeded(k * 7 + 3), pawns = 3 + (k % 3);
    const g = newGame({ length: k % 2 ? 'classic' : 'quick', pawns, rng });
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(++guard < 400, 'stuck');
      if (g.phase === 'runner') { const m = botRunner(g, rng); assert.equal(moveRunner(g, m.to, m.ticket, m.double), null); }
      else {
        const i = g.pawns.findIndex((_, i) => pawnMoves(g, i).length);
        assert.ok(i >= 0, 'chasers turn with nobody able to move');
        const m = botPawn(g, i, rng); assert.equal(movePawn(g, i, m.to, m.ticket), null);
      }
      if (g.phase !== 'over') assert.ok(g.possible.has(g.runner.at), 'the clue map ruled out the truth');
      assert.ok(g.pawns.every(p => Object.values(p.tickets).every(n => n >= 0)));
      assert.ok(g.runner.black >= 0 && g.runner.doubles >= 0 && g.log.length <= g.cfg.moves);
      assert.equal(new Set(g.pawns.map(p => p.at)).size, pawns, 'two chasers on one station');
    }
    why.add(g.why);
  }
  assert.ok(why.has('caught') && why.has('escaped'));
});
