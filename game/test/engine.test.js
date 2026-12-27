import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAX_PLAYERS, findSet, setValue } from '../shared/engine.js';
import { WORLD } from '../shared/world.js';
import { winChance } from '../shared/odds.js';
import { botStep } from '../shared/bot.js';

const make = (n = 8, mode = 'live', more = {}) => { const events = []; const g = new Game({ names: Array(n).fill('x'), mode, now: () => 0, emit: (e) => events.push(e), ...more }); g.start(); return { g, events }; };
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

test('the board is the classic one: 42 lands, 83 routes, 6 continents', () => {
  const { lands, regions, sea } = WORLD, at = (n) => lands.findIndex((l) => l.name === n), seen = new Set([0]), q = [0];
  assert.equal(lands.length, 42); assert.equal(lands.reduce((t, l) => t + l.n.length, 0), 83 * 2);
  lands.forEach((l, i) => l.n.forEach((k) => assert.ok(lands[k].n.includes(i) && k !== i)));
  while (q.length) for (const k of lands[q.pop()].n) if (!seen.has(k)) { seen.add(k); q.push(k); }
  assert.equal(seen.size, 42);
  assert.deepEqual(regions.map((r) => [r.lands.length, r.bonus]), [[9, 5], [4, 2], [7, 5], [6, 3], [12, 7], [4, 2]]);
  regions.forEach((r, i) => r.lands.forEach((l) => assert.equal(lands[l].r, i)));
  assert.deepEqual(sea[0], [at('Alaska'), at('Kamchatka')], 'the client draws this one around the back');
  for (const [a, b] of sea) assert.ok(lands[a].n.includes(b));
});

test('everyone starts equal', () => {
  for (let n = 2; n <= MAX_PLAYERS; n++) {
    const { g } = make(n), size = (p) => g.owned(p).reduce((s, l) => s + g.lands[l].t, 0);
    for (let p = 1; p < n; p++) { assert.ok(Math.abs(g.owned(p).length - g.owned(0).length) <= 1); assert.equal(size(p), size(0)); }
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

test('knocking someone out wins their cards, and they come back as a ghost', () => {
  const { g } = make(3), [a, b] = border(g, 0), foe = g.lands[b].o;
  g.lands.forEach((l, i) => { if (l.o === foe && i !== b) l.o = 3 - foe; });
  g.lands[a].t = 60; g.lands[b].t = 1;
  g.players[foe].cards = [{ l: 3, k: 0 }, { l: 4, k: 1 }];
  assert.ok(g.attack(0, a, b));
  assert.equal(g.players[foe].alive, false);
  assert.equal(g.players[0].cards.length, 2); assert.equal(g.players[foe].cards.length, 0);
  assert.ok(!g.canAct(foe));
  assert.ok(g.place(foe, a, 1), 'a ghost can help any land');
});

test('taking land earns one private card next round, not taking land does not', () => {
  const { g, events } = make(8), [a, b] = border(g, 0);
  g.lands[a].t = 60; g.attack(0, a, b); g.advance();
  assert.equal(g.players[0].cards.length, 1); assert.equal(g.players[1].cards.length, 0);
  assert.deepEqual(events.filter((e) => e.t === 'round').at(-1).cards, [1, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(events.filter((e) => e.t !== 'hand').every((e) => !JSON.stringify(e).includes('"card"')), 'others never see which card');
  assert.ok(events.filter((e) => e.t === 'hand').every((e) => e.to === 0));
});

test('card sets: what counts, what they pay, and no card is ever lost', () => {
  const k = (...a) => a.map((v, l) => ({ k: v, l }));
  for (const yes of [[0, 0, 0], [0, 1, 2], [0, 0, 3], [3, 3, 1]]) assert.ok(findSet(k(...yes)), `${yes}`);
  for (const no of [[0, 0, 1], [2, 2, 0], [0, 1], []]) assert.equal(findSet(k(...no)), null);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(setValue), [4, 6, 8, 10, 12, 15, 20, 25]);
  const { g } = make(4), home = g.owned(0)[0], away = g.owned(1)[0], q = g.players[0], had = q.reserve, t = g.lands[home].t;
  assert.ok(!g.trade(0));
  q.cards = [{ l: home, k: 0 }, { l: away, k: 1 }, { l: -1, k: 3 }];
  assert.ok(g.trade(0)); assert.equal(q.reserve, had + 4); assert.equal(g.lands[home].t, t + 2); assert.equal(q.cards.length, 0); assert.ok(!g.trade(0));
});

test('games always finish, in both modes, for every group size', () => {
  for (const mode of ['live', 'turns']) for (let n = 2; n <= 8; n++) {
    const { g, events } = make(n, mode), mem = g.players.map(() => ({}));
    let guard = 0;
    while (!g.over && guard++ < 5000) if (!g.players.some((_, p) => botStep(g, p, mem[p]))) g.advance();
    assert.ok(g.over, `${mode} ${n}`); assert.equal(events.filter((e) => e.t === 'over').length, 1);
    assert.ok(g.lands.every((l) => l.t >= 1 && Number.isInteger(l.t)));
    assert.equal(g.deck.length + g.players.reduce((s, q) => s + q.cards.length, 0) + g.pile.length, 44);
  }
});
