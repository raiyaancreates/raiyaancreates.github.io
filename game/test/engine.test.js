import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAX_PLAYERS, KILL_BONUS } from '../shared/engine.js';
import { makeMap } from '../shared/map.js';
import { winChance } from '../shared/odds.js';
import { botStep } from '../shared/bot.js';

const make = (n = 8, mode = 'live', more = {}) => { const events = []; const g = new Game({ names: Array(n).fill('x'), mode, seed: 5, now: () => 0, emit: (e) => events.push(e), ...more }); g.start(); return { g, events }; };
const border = (g, p) => { for (const a of g.owned(p)) for (const b of g.map.lands[a].n) if (g.lands[b].o !== p) return [a, b]; };

test('dice odds match the published numbers', () => {
  assert.ok(Math.abs(winChance(1, 1) - 15 / 36) < 1e-9);
  assert.ok(Math.abs(winChance(10, 10) - 0.568) < 0.001);
  assert.ok(winChance(200, 100) > 0.99 && winChance(0, 3) === 0);
});

test('real fights land on the odds the player was shown', () => {
  let wins = 0; const N = 20000, { g } = make(2);
  const [a, b] = border(g, 0);
  for (let i = 0; i < N; i++) { g.over = null; g.lands[a] = { o: 0, t: 6 }; g.lands[b] = { o: 1, t: 5 }; g.attack(0, a, b); if (g.lands[b].o === 0) wins++; }
  assert.ok(Math.abs(wins / N - winChance(5, 5)) < 0.015, `${wins / N} vs ${winChance(5, 5)}`);
});

test('every map is connected, two-way and the right size', () => {
  for (const n of [24, 28, 30, 35, 36, 40]) for (let s = 0; s < 25; s++) {
    const m = makeMap(s * 97 + 3, n), seen = new Set([0]), q = [0];
    assert.equal(m.lands.length, n);
    m.lands.forEach((l, i) => l.n.forEach((k) => assert.ok(m.lands[k].n.includes(i))));
    while (q.length) for (const k of m.lands[q.pop()].n) if (!seen.has(k)) { seen.add(k); q.push(k); }
    assert.equal(seen.size, n);
    assert.equal(m.regions.reduce((t, r) => t + r.lands.length, 0), n);
  }
});

test('everyone starts equal', () => {
  for (let n = 2; n <= MAX_PLAYERS; n++) {
    const { g } = make(n), size = (p) => g.owned(p).reduce((s, l) => s + g.lands[l].t, 0);
    for (let p = 1; p < n; p++) { assert.equal(g.owned(p).length, g.owned(0).length); assert.equal(size(p), size(0)); }
  }
});

test('bad moves are refused and change nothing', () => {
  const { g } = make(), [a, b] = border(g, 0), before = JSON.stringify([g.lands, g.players]);
  g.lands[a].t = 3; const now = JSON.stringify([g.lands, g.players]);
  const far = g.lands.findIndex((l, i) => l.o !== 0 && !g.map.lands[a].n.includes(i));
  for (const f of [() => g.place(0, b, 1), () => g.place(0, a, 99), () => g.place(0, a, -1), () => g.place(0, a, 0.5), () => g.place(0, '__proto__', 1), () => g.place(-1, a, 1), () => g.place(undefined, a, 1),
    () => g.attack(0, a, far), () => g.attack(1, a, b), () => g.attack(0, a, a), () => g.attack(0, 'x', b), () => g.move(0, a, b), () => g.attack(0, undefined, undefined), () => g.done(99)]) assert.ok(!f());
  assert.equal(JSON.stringify([g.lands, g.players]), now); assert.ok(before);
});

test('in turn mode only the current player can act', () => {
  const { g } = make(4, 'turns'), other = (g.cur + 1) % 4;
  assert.ok(!g.place(other, g.owned(other)[0], 1));
  assert.ok(g.place(g.cur, g.owned(g.cur)[0], 1));
});

test('knocking someone out pays, and they come back as a ghost', () => {
  const { g } = make(3), [a, b] = border(g, 0), foe = g.lands[b].o;
  g.lands.forEach((l, i) => { if (l.o === foe && i !== b) l.o = 3 - foe; });
  g.lands[a].t = 60; g.lands[b].t = 1;
  const had = g.players[0].reserve;
  assert.ok(g.attack(0, a, b));
  assert.equal(g.players[foe].alive, false);
  assert.equal(g.players[0].reserve, had + KILL_BONUS);
  assert.ok(!g.canAct(foe));
  assert.ok(g.place(foe, a, 1), 'a ghost can help any land');
});

test('taking land earns a die roll next round, not taking land does not', () => {
  const { g, events } = make(8), [a, b] = border(g, 0);
  g.lands[a].t = 60; g.attack(0, a, b); g.advance();
  const inc = events.filter((e) => e.t === 'round').at(-1).inc;
  assert.ok(inc.find((i) => i.p === 0).die >= 1); assert.equal(inc.find((i) => i.p === 1).die, 0);
});

test('games always finish, in both modes, for every group size', () => {
  for (const mode of ['live', 'turns']) for (let n = 2; n <= 8; n++) {
    const { g, events } = make(n, mode, { seed: n * 31 }), mem = g.players.map(() => ({}));
    let guard = 0;
    while (!g.over && guard++ < 5000) if (!g.players.some((_, p) => botStep(g, p, mem[p]))) g.advance();
    assert.ok(g.over, `${mode} ${n}`); assert.equal(events.filter((e) => e.t === 'over').length, 1);
    assert.ok(g.lands.every((l) => l.t >= 1 && Number.isInteger(l.t)));
  }
});
