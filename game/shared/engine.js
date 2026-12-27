// The rules. Pure logic, no network and no drawing, so it runs on the server, in tests and in the home-page demo.
import { WORLD } from './world.js';
import { compare, winChance } from './odds.js';

export const MAX_PLAYERS = 8;
const ARMIES = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20, 7: 18, 8: 16 }; // starting troops each
// Share of the map that wins on the spot. Bigger groups need less, or it never happens.
const GOAL = { 2: 0.75, 3: 0.6, 4: 0.5, 5: 0.45, 6: 0.4, 7: 0.37, 8: 0.35 };
export const ROUNDS = { live: 12, turns: 8 };
export const MS = { live: 30000, turns: 30000, first: 12000 };
export const GHOST_TROOPS = 2, HAND_LIMIT = 5;
const WILD = 3; // card kinds: 0 infantry, 1 cavalry, 2 artillery, 3 wild
const SETS = [4, 6, 8, 10, 12, 15];
export const setValue = (n) => SETS[n] ?? 15 + 5 * (n - 5);

// Three alike, one of each, or any two and a wild. Prefers a card you own the land of, and keeps wilds for later.
export function findSet(cards, owns = () => false) {
  let best = null;
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) for (let k = j + 1; k < cards.length; k++) {
    const three = [cards[i], cards[j], cards[k]], kinds = new Set(three.map((c) => c.k)), wild = three.filter((c) => c.k === WILD).length;
    if (!wild && kinds.size === 2) continue;
    const score = (three.some((c) => owns(c.l)) ? 1 : 0) - wild * 2;
    if (!best || score > best.score) best = { score, cards: three };
  }
  return best?.cards ?? null;
}

export class Game {
  constructor({ names, mode = 'live', random = Math.random, emit = () => {}, now = Date.now }) {
    const n = names.length;
    if (n < 2 || n > MAX_PLAYERS) throw new Error('2 to 8 players');
    Object.assign(this, { mode, random, emit, now, round: 0, cur: -1, over: null, log: [] });
    this.map = WORLD;
    this.rounds = ROUNDS[mode];
    this.goal = Math.ceil(this.map.lands.length * GOAL[n]);
    this.players = names.map((name) => ({ name, reserve: 0, took: false, alive: true, done: false, cards: [], taken: 0, chain: 0, lucky: null, cursed: null }));
    this.deal();
  }

  int(n) { return Math.floor(this.random() * n); }

  deal() {
    const N = this.map.lands.length, n = this.players.length, ids = [...Array(N).keys()];
    for (let i = N - 1; i > 0; i--) { const j = this.int(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.lands = Array.from({ length: N }, () => ({ o: 0, t: 1 }));
    const shift = this.int(n);
    ids.forEach((l, k) => { this.lands[l].o = (k + shift) % n; });
    // Same number of troops for everyone, scattered over their own land. 42 does not divide evenly, so some start with one land more.
    for (let p = 0; p < n; p++) { const mine = this.owned(p); for (let k = mine.length; k < ARMIES[n]; k++) this.lands[mine[this.int(mine.length)]].t++; }
    this.sets = 0; this.pile = [];
    this.deck = [...ids.map((l) => ({ l, k: l % 3 })), { l: -1, k: WILD }, { l: -1, k: WILD }];
    this.shuffle(this.deck);
  }

  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } }

  draw(p) {
    if (!this.deck.length) { this.deck = this.pile; this.pile = []; this.shuffle(this.deck); }
    const card = this.deck.pop();
    if (card) this.players[p].cards.push(card);
    return card;
  }

  hand(p, fresh) { this.emit({ t: 'hand', to: p, cards: this.players[p].cards, fresh }); }

  trade(p) {
    const q = this.players[p], set = this.canAct(p) && findSet(q.cards, (l) => this.lands[l]?.o === p);
    if (!set) return false;
    q.cards = q.cards.filter((c) => !set.includes(c)); this.pile.push(...set);
    const v = setValue(this.sets++), home = set.find((c) => this.lands[c.l]?.o === p);
    q.reserve += v;
    if (home) this.lands[home.l].t += 2; // two extra on a land you hold and traded the card of
    this.emit({ t: 'trade', p, v, next: setValue(this.sets), l: home ? home.l : -1, lv: home ? this.lands[home.l].t : 0, reserve: q.reserve, n: q.cards.length });
    this.hand(p);
    return true;
  }

  owned(p) { const out = []; this.lands.forEach((l, i) => { if (l.o === p) out.push(i); }); return out; }
  holds(p) { return this.map.regions.filter((r) => r.lands.every((l) => this.lands[l].o === p)); }
  canAct(p) { const q = this.players[p]; return !this.over && this.round > 0 && !!q && q.alive && (this.mode === 'live' || this.cur === p); }

  start() { this.nextRound(); }

  income(p) {
    const q = this.players[p], land = Math.max(3, Math.floor(this.owned(p).length / 3));
    const region = this.holds(p).reduce((s, r) => s + r.bonus, 0);
    const card = q.took ? this.draw(p) : null; // took land last round, so draw a card
    q.reserve += land + region;
    q.took = false; q.done = false; q.chain = 0;
    return { p, land, region, card, reserve: q.reserve };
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
    this.emit({ t: 'round', n: this.round, cur: this.cur, ms: this.total, inc: inc.map(({ card, ...i }) => i), cards: this.players.map((q) => q.cards.length), ghosts: this.players.map((q) => (q.alive ? 0 : q.reserve)) });
    for (const { p, card } of inc) { if (card) this.hand(p, card); while (this.players[p].cards.length >= HAND_LIMIT) this.trade(p); }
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
      const red = roll(Math.min(x, 3)), white = roll(Math.min(y, 2)), [al, dl] = compare(red, white);
      x -= al; y -= dl; r.push([al, dl, red.map((d) => d + 1), white.map((d) => d + 1)]);
    }
    const win = y === 0;
    A.t = 1;
    if (win) { B.o = p; B.t = x; q.took = true; q.taken++; q.chain++; } else B.t = y;
    if (win && (!q.lucky || chance < q.lucky)) q.lucky = chance;
    if (!win && (!q.cursed || chance > q.cursed)) q.cursed = chance;
    const ev = { t: 'atk', p, foe, a, b, r, win, at: A.t, bt: B.t, chain: q.chain, chance: Math.round(chance * 100) };
    if (win && !this.lands.some((l) => l.o === foe)) {
      const f = this.players[foe];
      f.alive = false; f.reserve = GHOST_TROOPS; ev.kill = true; ev.loot = f.cards.length;
      q.cards.push(...f.cards); f.cards = [];
    }
    this.emit(ev);
    if (ev.loot) { this.hand(p); while (q.cards.length > HAND_LIMIT) this.trade(p); }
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

  snapshot(p = -1) {
    return {
      hand: this.players[p]?.cards ?? [], next: setValue(this.sets), mode: this.mode, goal: this.goal, rounds: this.rounds, round: this.round, cur: this.cur, total: this.total,
      ms: Math.max(0, this.deadline - this.now()), over: this.over,
      lands: this.lands.map((l) => [l.o, l.t]),
      players: this.players.map((q) => ({ name: q.name, reserve: q.reserve, alive: q.alive, done: q.done, cards: q.cards.length })),
    };
  }
}
