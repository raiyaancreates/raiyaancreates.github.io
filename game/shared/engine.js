// The rules. Pure logic, no network and no drawing, so it runs on the server, in tests and in the home-page demo.
import { makeMap } from './map.js';
import { compare, winChance } from './odds.js';

export const MAX_PLAYERS = 8;
const LANDS_EACH = { 2: 12, 3: 8, 4: 7, 5: 6, 6: 6, 7: 5, 8: 5 };
// Share of the map that wins on the spot. Bigger groups need less, or it never happens.
const GOAL = { 2: 0.75, 3: 0.6, 4: 0.5, 5: 0.45, 6: 0.4, 7: 0.37, 8: 0.35 };
export const ROUNDS = { live: 12, turns: 8 };
export const MS = { live: 30000, turns: 30000, first: 12000 };
export const KILL_BONUS = 5, GHOST_TROOPS = 2;

export class Game {
  constructor({ names, mode = 'live', seed = (Math.random() * 2 ** 31) | 0, random = Math.random, emit = () => {}, now = Date.now }) {
    const n = names.length;
    if (n < 2 || n > MAX_PLAYERS) throw new Error('2 to 8 players');
    Object.assign(this, { mode, random, emit, now, round: 0, cur: -1, over: null, log: [] });
    this.map = makeMap(seed, n * LANDS_EACH[n]);
    this.rounds = ROUNDS[mode];
    this.goal = Math.ceil(this.map.lands.length * GOAL[n]);
    this.players = names.map((name) => ({ name, reserve: 0, took: false, alive: true, done: false, taken: 0, chain: 0, lucky: null, cursed: null }));
    this.deal();
  }

  int(n) { return Math.floor(this.random() * n); }

  deal() {
    const N = this.map.lands.length, n = this.players.length, ids = [...Array(N).keys()];
    for (let i = N - 1; i > 0; i--) { const j = this.int(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.lands = Array.from({ length: N }, () => ({ o: 0, t: 1 }));
    ids.forEach((l, k) => { this.lands[l].o = k % n; });
    // Same number of troops for everyone, scattered over their own land.
    for (let p = 0; p < n; p++) { const mine = this.owned(p); for (let k = 0; k < Math.round(mine.length * 1.4); k++) this.lands[mine[this.int(mine.length)]].t++; }
  }

  owned(p) { const out = []; this.lands.forEach((l, i) => { if (l.o === p) out.push(i); }); return out; }
  holds(p) { return this.map.regions.filter((r) => r.lands.every((l) => this.lands[l].o === p)); }
  canAct(p) { const q = this.players[p]; return !this.over && this.round > 0 && !!q && q.alive && (this.mode === 'live' || this.cur === p); }

  start() { this.nextRound(); }

  income(p) {
    const q = this.players[p], land = Math.max(3, Math.floor(this.owned(p).length / 3));
    const region = this.holds(p).reduce((s, r) => s + r.bonus, 0);
    const die = q.took ? 1 + this.int(6) : 0; // take land, roll the bonus die next round
    q.reserve += land + region + die;
    q.took = false; q.done = false; q.chain = 0;
    return { p, land, region, die, reserve: q.reserve };
  }

  nextRound() {
    this.round++;
    if (this.round > this.rounds) return this.finish();
    this.players.forEach((q) => { if (!q.alive) q.reserve = GHOST_TROOPS; });
    // A new order every round: with a fixed one, whoever moves last wins far too often.
    this.order = this.players.map((_, i) => i).filter((i) => this.players[i].alive);
    for (let i = this.order.length - 1; i > 0; i--) { const j = this.int(i + 1); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
    this.cur = this.mode === 'live' ? -1 : this.order.shift();
    this.begin();
  }

  begin() {
    const inc = this.players.map((_, p) => p).filter((p) => this.canAct(p)).map((p) => this.income(p));
    this.total = MS[this.mode] + (this.round === 1 ? MS.first : 0);
    this.deadline = this.now() + this.total;
    this.emit({ t: 'round', n: this.round, cur: this.cur, ms: this.total, inc, ghosts: this.players.map((q) => (q.alive ? 0 : q.reserve)) });
  }

  advance() {
    if (this.over) return;
    if (this.mode === 'live') return this.nextRound();
    const p = this.order.find((i) => this.players[i].alive);
    if (p === undefined) return this.nextRound();
    this.order.splice(0, this.order.indexOf(p) + 1);
    this.cur = p; this.begin();
  }

  tick() { if (!this.over && this.round > 0 && this.now() >= this.deadline) this.advance(); }

  done(p) {
    if (!this.canAct(p) || this.players[p].done) return false;
    this.players[p].done = true;
    this.emit({ t: 'done', p });
    if (this.players.every((_, i) => !this.canAct(i) || this.players[i].done)) this.advance();
    return true;
  }

  place(p, land, n) {
    const q = this.players[p], l = this.lands[land];
    if (this.over || !q || !Number.isInteger(land) || !l || !Number.isInteger(n) || n < 1 || n > q.reserve) return false;
    if (q.alive ? !this.canAct(p) || l.o !== p : this.round < 1) return false;
    q.reserve -= n; l.t += n;
    this.emit({ t: 'place', p, l: land, n, v: l.t, reserve: q.reserve });
    return true;
  }

  linked(p, a, b) {
    const A = this.lands[a], B = this.lands[b];
    return this.canAct(p) && A && B && A.o === p && A.t > 1 && this.map.lands[a].n.includes(b);
  }

  move(p, a, b) {
    if (!this.linked(p, a, b) || this.lands[b].o !== p) return false;
    const n = this.lands[a].t - 1;
    this.lands[a].t = 1; this.lands[b].t += n;
    this.emit({ t: 'move', p, a, b, n, at: 1, bt: this.lands[b].t });
    return true;
  }

  attack(p, a, b) {
    if (!this.linked(p, a, b) || this.lands[b].o === p) return false;
    const A = this.lands[a], B = this.lands[b], q = this.players[p], foe = B.o;
    let x = A.t - 1, y = B.t;
    const chance = winChance(x, y), r = [];
    while (x > 0 && y > 0) {
      const roll = (n) => Array.from({ length: n }, () => this.int(6));
      const [al, dl] = compare(roll(Math.min(x, 3)), roll(Math.min(y, 2)));
      x -= al; y -= dl; r.push([al, dl]);
    }
    const win = y === 0;
    A.t = 1;
    if (win) { B.o = p; B.t = x; q.took = true; q.taken++; q.chain++; } else B.t = y;
    if (win && (!q.lucky || chance < q.lucky)) q.lucky = chance;
    if (!win && (!q.cursed || chance > q.cursed)) q.cursed = chance;
    const ev = { t: 'atk', p, foe, a, b, r, win, at: A.t, bt: B.t, chain: q.chain, chance: Math.round(chance * 100) };
    if (win && !this.lands.some((l) => l.o === foe)) {
      const f = this.players[foe];
      f.alive = false; f.reserve = GHOST_TROOPS; q.reserve += KILL_BONUS;
      ev.kill = true; ev.reserve = q.reserve;
    }
    this.emit(ev);
    if (win && (this.owned(p).length >= this.goal || this.players.filter((f) => f.alive).length === 1)) this.finish(p);
    return true;
  }

  finish(p) {
    if (this.over) return;
    const size = (i) => this.owned(i).length * 1000 + this.owned(i).reduce((s, l) => s + this.lands[l].t, 0);
    const rank = this.players.map((_, i) => i).sort((a, b) => size(b) - size(a));
    const winner = p ?? rank[0];
    const best = (f) => this.players.map((q, i) => ({ p: i, v: f(q) })).filter((x) => x.v).sort((a, b) => b.v - a.v)[0];
    const lucky = best((q) => q.lucky && 1 - q.lucky), cursed = best((q) => q.cursed), taken = best((q) => q.taken);
    const awards = [];
    if (lucky && lucky.v > 0.5) awards.push({ k: 'lucky', p: lucky.p, v: Math.round((1 - lucky.v) * 100) });
    if (cursed && cursed.v > 0.5) awards.push({ k: 'cursed', p: cursed.p, v: Math.round(cursed.v * 100) });
    if (taken) awards.push({ k: 'taken', p: taken.p, v: taken.v });
    this.over = { winner, how: p === undefined ? 'time' : 'goal', awards, lands: this.owned(winner).length };
    this.emit({ t: 'over', ...this.over });
  }

  snapshot() {
    return {
      map: this.map, mode: this.mode, goal: this.goal, rounds: this.rounds, round: this.round, cur: this.cur, total: this.total,
      ms: Math.max(0, this.deadline - this.now()), over: this.over,
      lands: this.lands.map((l) => [l.o, l.t]),
      players: this.players.map((q) => ({ name: q.name, reserve: q.reserve, alive: q.alive, done: q.done })),
    };
  }
}
