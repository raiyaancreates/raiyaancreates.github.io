// The rules. Pure: reduce(state, action, ctx) returns a new state or throws an Error with a message for the player.
import { TILES, GROUPS, DECKS, SIZE, LOCKUP, BAIL, PASS_START, LAND_START, STATIONS, WORKS, STATION_RENT, WORKS_MULT, buyable, siblings } from './data.js';

export const TOKENS = ['taxi', 'tram', 'bhaar', 'ilish', 'cat', 'rosogolla', 'football', 'ghuri'];
// Eight colours can't all stay distinct for colour-blind players, so a colour never appears without its token picture.
export const COLORS = { taxi: '#ffd147', tram: '#ff7d6b', bhaar: '#f0954a', ilish: '#4fd3e0', cat: '#b79cff', rosogolla: '#dfe6fb', football: '#4fcb7d', ghuri: '#ff92cb' };
export const MAX = 8;
export const CASH_OPTIONS = [500, 1000, 1500, 2000, 3000];
export const TIMER_OPTIONS = [0, 45, 90];
export const ROUND_OPTIONS = [0, 15, 25, 40];
export const DEFAULTS = { cash: 1500, auction: true, pot: true, double: true, lockupRent: true, even: true, timer: 0, rounds: 0 };
const OPTIONS = { cash: CASH_OPTIONS, timer: TIMER_OPTIONS, rounds: ROUND_OPTIONS };
const AUCTION_MS = 9000;
const BOT_NAMES = ['Bapi', 'Mishti', 'Tuktuk', 'Poltu', 'Jhumpa', 'Ghontu', 'Rinku', 'Babai'];

export const newRoom = (room) => ({
  v: 1, room, phase: 'lobby', epoch: 1, rev: 0, hostId: null, settings: { ...DEFAULTS }, players: [],
  cur: 0, stage: 'roll', dice: [3, 4], doubles: 0, again: false, own: {}, pot: 0, auction: null, trades: [],
  decks: {}, log: [], ev: [], round: 1, deadline: null, winner: null, worth: {}, visits: {}, seq: 0, startedAt: null, endedAt: null, deals: 0,
});

/* ---------- questions about the state ---------- */
export const player = (s, id) => s.players.find((p) => p.id === id) || null;
export const current = (s) => s.players[s.cur] || null;
export const alive = (s) => s.players.filter((p) => !p.out);
export const owner = (s, i) => (s.own[i] ? s.own[i].o : null);
export const tilesOf = (s, id) => Object.keys(s.own).map(Number).filter((i) => s.own[i].o === id).sort((a, b) => a - b);
export const hasSet = (s, i, id) => siblings(i).every((k) => owner(s, k) === id);
export const setBuilt = (s, i) => siblings(i).some((k) => s.own[k] && s.own[k].l > 0);
export const owed = (p) => p.debts.reduce((n, d) => n + d.amt, 0);
export const canRoll = (s) => s.phase === 'play' && !s.auction && (s.stage === 'roll' || (s.stage === 'act' && s.again)) && owed(current(s)) === 0;
export const canEnd = (s) => s.phase === 'play' && !s.auction && s.stage === 'act' && !s.again && owed(current(s)) === 0;
export const redeemCost = (i) => Math.ceil((TILES[i].price / 2) * 1.1);

export function rentFor(s, i, dice = s.dice[0] + s.dice[1]) {
  const o = s.own[i], t = TILES[i];
  if (!o || o.m) return 0;
  const count = siblings(i).filter((k) => owner(s, k) === o.o && !s.own[k].m).length;
  if (t.kind === 'station') return STATION_RENT[count - 1];
  if (t.kind === 'works') return WORKS_MULT[count - 1] * dice;
  if (o.l === 0 && s.settings.double && hasSet(s, i, o.o)) return t.rent[0] * 2;
  return t.rent[o.l];
}

export function worth(s, id) {
  const p = player(s, id);
  if (!p || p.out) return 0;
  return tilesOf(s, id).reduce((n, i) => {
    const o = s.own[i];
    return n + (o.m ? TILES[i].price / 2 : TILES[i].price) + (o.l || 0) * (TILES[i].build || 0);
  }, p.cash - owed(p));
}

// What a player could still raise by selling floors and mortgaging.
export const raisable = (s, id) => tilesOf(s, id).reduce((n, i) => n + ((s.own[i].l || 0) * (TILES[i].build || 0)) / 2 + (s.own[i].m ? 0 : TILES[i].price / 2), 0);

export function buildProblem(s, i, id) {
  const t = TILES[i], o = s.own[i];
  if (t.kind !== 'street') return 'You can’t build here.';
  if (!o || o.o !== id) return 'That isn’t yours.';
  if (!hasSet(s, i, id)) return `Own all of ${GROUPS[t.g].name} to build here.`;
  if (siblings(i).some((k) => s.own[k].m)) return 'Clear the mortgages in this set first.';
  if (o.l >= 5) return 'There is already a rajbari here.';
  if (s.settings.even && siblings(i).some((k) => s.own[k].l < o.l)) return 'Build evenly. Bring the others up first.';
  if (player(s, id).cash < t.build) return `You need ₹${t.build}.`;
  return null;
}
export function sellProblem(s, i, id) {
  const o = s.own[i];
  if (!o || o.o !== id) return 'That isn’t yours.';
  if (!o.l) return 'Nothing is built here.';
  if (s.settings.even && siblings(i).some((k) => s.own[k].l > o.l)) return 'Sell evenly. Take the taller ones down first.';
  return null;
}
export function mortgageProblem(s, i, id) {
  const o = s.own[i];
  if (!o || o.o !== id) return 'You don’t own this.';
  if (o.m) return 'Already mortgaged.';
  if (setBuilt(s, i)) return 'Sell the floors in this set first.';
  return null;
}
export function tradeProblem(s, tr) {
  const a = player(s, tr.from), b = player(s, tr.to);
  if (!a || !b || a.out || b.out || a === b) return 'That player is not in the game.';
  const side = (p, x) => {
    if (!Number.isInteger(x.cash) || x.cash < 0) return 'Cash has to be a whole number.';
    if (x.cash > p.cash) return `${p.name} doesn’t have ₹${x.cash}.`;
    if (!Number.isInteger(x.passes) || x.passes < 0 || x.passes > p.passes.length) return `${p.name} doesn’t have that pass.`;
    if (!Array.isArray(x.tiles) || new Set(x.tiles).size !== x.tiles.length) return 'That offer is not valid.';
    for (const i of x.tiles) {
      if (!TILES[i] || owner(s, i) !== p.id) return `${p.name} doesn’t own that any more.`;
      if (setBuilt(s, i)) return `Sell the floors around ${TILES[i].name} before trading it.`;
    }
    return null;
  };
  const empty = (x) => !x.cash && !x.passes && !x.tiles.length;
  if (!tr.give || !tr.get) return 'That offer is not valid.';
  const bad = side(a, tr.give) || side(b, tr.get);
  if (bad) return bad;
  if (empty(tr.give) && empty(tr.get)) return 'Put something in the offer first.';
  return null;
}

/* ---------- changing the state ---------- */
const fail = (m) => { throw new Error(m); };
const need = (ok, m) => { if (!ok) fail(m); };

export function reduce(prev, a, ctx = {}) {
  const s = structuredClone(prev);
  const now = ctx.now ?? Date.now();
  const rnd = ctx.rnd ?? (() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
  const die = () => 1 + Math.floor(rnd() * 6);
  const id = () => `${++s.seq}`;
  const shuffle = (x) => { for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  s.ev = [];
  s.rev++;
  const ev = (e) => s.ev.push(e);
  // Log lines are data, never markup: {p}, {q} are player ids, {t} a tile index.
  const log = (m, x = {}) => { s.log.push({ n: id(), m, ...x }); if (s.log.length > 60) s.log.shift(); };
  const me = player(s, a.by);
  const clock = () => { s.deadline = s.settings.timer && s.phase === 'play' ? now + s.settings.timer * 1000 : null; };

  const settle = (p) => {
    while (p.debts.length && p.cash > 0) {
      const d = p.debts[0], x = Math.min(d.amt, p.cash);
      p.cash -= x; d.amt -= x;
      const to = d.to && player(s, d.to);
      if (to && !to.out) gain(to, x);
      else if (s.settings.pot) s.pot += x;
      if (d.amt === 0) { p.debts.shift(); if (!p.debts.length) log('{p} is out of debt', { p: p.id }); }
    }
  };
  const gain = (p, n) => { p.cash += n; settle(p); };
  // Money owed to the bank goes into the Puja pot when that rule is on.
  const pay = (p, n, to, why) => {
    if (n <= 0) return;
    ev({ k: 'pay', from: p.id, to: to ? to.id : null, n, why });
    const x = Math.min(p.cash, n);
    p.cash -= x;
    if (to) gain(to, x); else if (s.settings.pot) s.pot += x;
    if (n > x) { p.debts.push({ to: to ? to.id : null, amt: n - x }); ev({ k: 'debt', p: p.id, n: n - x }); }
  };
  const spend = (p, n) => { need(p.cash >= n, `You need ₹${n}. You have ₹${p.cash}.`); p.cash -= n; };

  const lockUp = (p, why) => {
    const from = p.pos;
    p.pos = LOCKUP; p.lock = 3; s.again = false; s.doubles = 0;
    ev({ k: 'move', p: p.id, from, to: LOCKUP, jump: true });
    ev({ k: 'lock', p: p.id });
    log(why, { p: p.id });
    s.visits.lock = (s.visits.lock || 0) + 1;
    s.stage = 'act';
  };
  const walk = (p, n) => {
    const from = p.pos, raw = from + n, to = ((raw % SIZE) + SIZE) % SIZE;
    p.pos = to;
    ev({ k: 'move', p: p.id, from, to, n });
    if (n > 0 && raw >= SIZE) {
      const x = to === 0 ? LAND_START : PASS_START;
      gain(p, x);
      ev({ k: 'gain', p: p.id, n: x });
      log(to === 0 ? '{p} stopped on Howrah Bridge and collected ₹{n}' : '{p} crossed Howrah Bridge and collected ₹{n}', { p: p.id, n: x });
    }
    land(p);
  };
  const land = (p) => {
    const i = p.pos, t = TILES[i];
    s.visits[i] = (s.visits[i] || 0) + 1;
    s.stage = 'act';
    if (buyable(i)) {
      const o = s.own[i];
      if (!o) { s.stage = 'buy'; return; }
      if (o.o === p.id || o.m) return;
      const to = player(s, o.o);
      if (to.lock && s.settings.lockupRent) { log('{q} is in Lalbazar, so {p} paid nothing at {t}', { p: p.id, q: to.id, t: i }); return; }
      const n = rentFor(s, i);
      log('{p} paid {q} ₹{n} for {t}', { p: p.id, q: to.id, n, t: i });
      pay(p, n, to, 'rent');
    } else if (t.kind === 'tax') {
      const n = t.flat || Math.round((p.cash * t.pct) / 100);
      log('{p} paid ₹{n} at {t}', { p: p.id, n, t: i });
      pay(p, n, null, 'tax');
    } else if (t.kind === 'rest') {
      if (s.pot > 0) {
        const n = s.pot; s.pot = 0;
        ev({ k: 'pot', p: p.id, n });
        log('{p} found the Puja pot on the Maidan: ₹{n}', { p: p.id, n });
        gain(p, n);
      }
    } else if (t.kind === 'sergeant') lockUp(p, 'The sergeant sent {p} to Lalbazar');
    else if (t.kind === 'card') draw(p, t.deck);
  };
  const draw = (p, name) => {
    const d = s.decks[name], cards = DECKS[name].cards;
    let c;
    do { c = d.order[d.at % d.order.length]; d.at++; } while (cards[c].pass && s.players.some((q) => q.passes.includes(name)));
    const x = cards[c];
    ev({ k: 'card', p: p.id, deck: name, c });
    log('{p} drew {d}: {c}', { p: p.id, d: name, c });
    if (x.cash > 0) { gain(p, x.cash); ev({ k: 'gain', p: p.id, n: x.cash }); }
    else if (x.cash) pay(p, -x.cash, null, 'card');
    else if (x.pass) p.passes.push(name);
    else if (x.lock) lockUp(p, '{p} is off to Lalbazar');
    else if (x.step) walk(p, x.step);
    else if (x.go !== undefined) walk(p, ((x.go - p.pos + SIZE) % SIZE) || SIZE);
    else if (x.near) {
      const set = x.near === 'station' ? STATIONS : WORKS;
      let n = 1;
      while (!set.includes((p.pos + n) % SIZE)) n++;
      walk(p, n);
    } else if (x.repair) {
      const n = tilesOf(s, p.id).reduce((m, i) => m + (s.own[i].l === 5 ? x.repair[1] : (s.own[i].l || 0) * x.repair[0]), 0);
      pay(p, n, null, 'card');
    } else if (x.each) {
      for (const q of alive(s)) {
        if (q === p) continue;
        if (x.each > 0) { const n = Math.min(q.cash, x.each); q.cash -= n; gain(p, n); if (n) ev({ k: 'pay', from: q.id, to: p.id, n, why: 'card' }); }
        else pay(p, -x.each, q, 'card');
      }
    }
  };

  const take = (p, i, n) => {
    spend(p, n);
    s.own[i] = { o: p.id, l: 0, m: false };
    ev({ k: 'buy', p: p.id, t: i, n });
    if (hasSet(s, i, p.id) && TILES[i].kind === 'street') { ev({ k: 'set', p: p.id, t: i }); log('{p} now owns all of {g}', { p: p.id, g: TILES[i].g }); }
  };
  // One net-worth sample a round, thinned out on long games so the state stays small.
  const sample = () => {
    s.players.forEach((p) => (s.worth[p.id] = s.worth[p.id] || []).push(Math.round(worth(s, p.id))));
    if (Object.values(s.worth)[0].length > 80) for (const k in s.worth) s.worth[k] = s.worth[k].filter((_, i) => i % 2 === 0);
  };
  const finish = (winner) => {
    sample();
    s.phase = 'over'; s.winner = winner.id; s.auction = null; s.trades = []; s.deadline = null; s.endedAt = now;
    ev({ k: 'win', p: winner.id });
    log('{p} owns the para', { p: winner.id });
  };
  const next = () => {
    s.doubles = 0; s.again = false; s.stage = 'roll'; s.auction = null;
    do {
      s.cur++;
      if (s.cur >= s.players.length) {
        s.cur = 0; s.round++; sample();
        if (s.settings.rounds && s.round > s.settings.rounds) {
          s.round--;
          return finish(alive(s).reduce((b, p) => (worth(s, p.id) > worth(s, b.id) ? p : b)));
        }
      }
    } while (s.players[s.cur].out);
    clock();
    ev({ k: 'turn', p: current(s).id });
  };
  const bankrupt = (p) => {
    const wasTurn = current(s) === p;
    const to = p.debts.length && p.debts[0].to ? player(s, p.debts[0].to) : null;
    const heir = to && !to.out ? to : null;
    let cash = p.cash;
    for (const i of tilesOf(s, p.id)) {
      cash += ((s.own[i].l || 0) * (TILES[i].build || 0)) / 2;
      if (heir) s.own[i] = { o: heir.id, l: 0, m: s.own[i].m }; else delete s.own[i];
    }
    if (heir) { heir.passes.push(...p.passes); p.debts = []; }
    Object.assign(p, { out: true, cash: 0, debts: [], passes: [], lock: 0, place: alive(s).length });
    if (heir) gain(heir, cash);
    s.trades = s.trades.filter((t) => t.from !== p.id && t.to !== p.id);
    if (s.auction && s.auction.by === p.id) { s.auction.by = null; s.auction.bid = 0; }
    ev({ k: 'out', p: p.id });
    log(heir ? '{p} is bankrupt. {q} takes everything' : '{p} is bankrupt. Their areas are for sale again', { p: p.id, q: heir && heir.id });
    const left = alive(s);
    if (left.length === 1) finish(left[0]);
    else if (wasTurn) next();
  };
  const closeAuction = () => {
    const x = s.auction, top = x.by && player(s, x.by), w = top && top.cash >= x.bid ? top : null;
    s.auction = null; s.stage = 'act';
    if (w) { take(w, x.t, x.bid); log('{p} won {t} for ₹{n}', { p: w.id, t: x.t, n: x.bid }); ev({ k: 'sold', p: w.id, t: x.t }); }
    else log('Nobody wanted {t}', { t: x.t });
    clock();
  };
  const roll = (p) => {
    const d = [die(), die()], dbl = d[0] === d[1], n = d[0] + d[1];
    s.dice = d; s.again = false;
    ev({ k: 'roll', p: p.id, d });
    if (p.lock) {
      if (dbl) { p.lock = 0; log('{p} rolled a double and walked out of Lalbazar', { p: p.id }); return walk(p, n); }
      p.lock--;
      if (p.lock) { s.stage = 'act'; log('{p} stays in Lalbazar', { p: p.id }); return; }
      log('{p} paid ₹{n} bail', { p: p.id, n: BAIL });
      pay(p, BAIL, null, 'bail');
      return walk(p, n);
    }
    if (dbl && ++s.doubles === 3) return lockUp(p, 'Three doubles. {p} was driving too fast');
    s.again = dbl;
    walk(p, n);
  };

  const lobby = () => need(s.phase === 'lobby', 'The game has already started.');
  const host = () => need(a.by === s.hostId, 'Only the host can do that.');
  const turn = () => {
    need(s.phase === 'play', 'The game is not running.');
    need(me && !me.out, 'You are not in this game.');
    need(current(s) === me, 'It’s not your turn.');
  };
  const clean = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Someone';
  const freeToken = (want) => (TOKENS.includes(want) && !s.players.some((p) => p.token === want) ? want : TOKENS.find((t) => !s.players.some((p) => p.token === t)));
  const seat = (x) => ({ cash: 0, pos: 0, lock: 0, passes: [], debts: [], out: false, online: true, bot: false, ...x });

  switch (a.type) {
    case 'join': {
      if (me) { me.online = true; break; }
      lobby(); need(s.players.length < MAX, 'This para is full.');
      s.players.push(seat({ id: a.by, name: clean(a.name), token: freeToken(a.token) }));
      if (!s.hostId) s.hostId = a.by;
      ev({ k: 'join', p: a.by });
      break;
    }
    case 'profile':
      lobby(); need(me, 'Join first.');
      if (a.name !== undefined) me.name = clean(a.name);
      if (a.token && a.token !== me.token) { need(TOKENS.includes(a.token) && !s.players.some((p) => p.token === a.token), 'Someone already picked that one.'); me.token = a.token; }
      break;
    case 'setting':
      lobby(); host();
      need(a.key in DEFAULTS, 'Unknown rule.');
      need(OPTIONS[a.key] ? OPTIONS[a.key].includes(a.value) : typeof a.value === 'boolean', 'Unknown value.');
      s.settings[a.key] = a.value;
      break;
    case 'bot': {
      lobby(); host(); need(s.players.length < MAX, 'This para is full.');
      const name = BOT_NAMES.find((n) => !s.players.some((p) => p.name === n)) || 'Bot';
      s.players.push(seat({ id: `bot-${id()}`, name, token: freeToken(), bot: true }));
      ev({ k: 'join', p: s.players.at(-1).id });
      break;
    }
    case 'kick': {
      host(); need(a.id !== s.hostId, 'You can’t remove yourself.');
      const p = player(s, a.id); need(p, 'They already left.');
      if (s.phase === 'lobby') s.players = s.players.filter((q) => q !== p);
      else if (!p.bot && !p.out) { p.bot = true; p.away = true; log('A bot is playing for {p} now', { p: p.id }); }
      break;
    }
    case 'leave':
      need(me, 'You already left.');
      if (s.phase === 'lobby') {
        s.players = s.players.filter((q) => q !== me);
        if (s.hostId === a.by) s.hostId = (s.players.find((p) => !p.bot && p.online) || {}).id || null;
      } else if (s.phase === 'play' && !me.out) { me.debts = []; bankrupt(me); }
      break;
    case 'start':
      lobby(); host(); need(s.players.length >= 2, 'You need at least two players. Add a bot if you’re alone.');
      shuffle(s.players);
      s.players.forEach((p) => Object.assign(p, { cash: s.settings.cash, pos: 0, lock: 0, passes: [], debts: [], out: false }));
      for (const d in DECKS) s.decks[d] = { order: shuffle(DECKS[d].cards.map((_, i) => i)), at: 0 };
      Object.assign(s, { phase: 'play', cur: 0, stage: 'roll', round: 1, doubles: 0, again: false, own: {}, pot: 0, worth: {}, visits: {}, log: [], trades: [], startedAt: now, deals: 0, winner: null });
      s.players.forEach((p) => (s.worth[p.id] = [p.cash]));
      log('{p} goes first', { p: s.players[0].id });
      ev({ k: 'start' }); ev({ k: 'turn', p: s.players[0].id });
      clock();
      break;
    case 'again':
      need(s.phase === 'over', 'This game is still going.'); host();
      s.players = s.players.filter((p) => p.bot ? !p.away : p.online).map((p) => seat({ id: p.id, name: p.name, token: p.token, bot: p.bot }));
      Object.assign(s, { phase: 'lobby', own: {}, trades: [], auction: null, winner: null, log: [], worth: {}, deadline: null });
      break;

    case 'roll':
      turn(); need(owed(me) === 0, 'Clear your debt first.'); need(canRoll(s), s.stage === 'buy' ? 'Buy it or pass first.' : 'You already rolled.');
      roll(me); if (s.phase === 'play') clock();
      if (me.lock === 3 && s.stage === 'act' && !owed(me)) next();
      break;
    case 'buy':
      turn(); need(s.stage === 'buy' && !s.auction, 'Nothing to buy here.');
      take(me, me.pos, TILES[me.pos].price); log('{p} bought {t} for ₹{n}', { p: me.id, t: me.pos, n: TILES[me.pos].price });
      s.stage = 'act'; clock();
      break;
    case 'pass':
      turn(); need(s.stage === 'buy' && !s.auction, 'Nothing to pass on.');
      if (s.settings.auction) {
        s.auction = { t: me.pos, bid: 0, by: null, out: [], ends: now + AUCTION_MS + 3000 };
        s.deadline = null;
        ev({ k: 'auction', t: me.pos }); log('{t} is up for auction', { t: me.pos });
      } else { s.stage = 'act'; clock(); }
      break;
    case 'bid': {
      need(s.auction, 'That auction is over.'); need(me && !me.out, 'You are not in this game.');
      need(!me.debts.length, 'Clear your debt first.');
      need(Number.isInteger(a.n) && a.n >= s.auction.bid + (s.auction.bid ? 1 : 10), 'Bid higher than that.');
      need(a.n <= me.cash, `You only have ₹${me.cash}.`);
      need(now <= s.auction.ends + 600, 'Too late, it’s sold.');
      Object.assign(s.auction, { bid: a.n, by: me.id, ends: now + AUCTION_MS, out: s.auction.out.filter((x) => x !== me.id) });
      ev({ k: 'bid', p: me.id, n: a.n });
      break;
    }
    case 'fold':
      need(s.auction, 'That auction is over.'); need(me && !me.out && s.auction.by !== me.id, 'You are the highest bidder.');
      if (!s.auction.out.includes(me.id)) s.auction.out.push(me.id);
      if (alive(s).every((p) => p.id === s.auction.by || s.auction.out.includes(p.id))) closeAuction();
      break;
    case 'build': {
      turn(); need(!s.auction, 'Wait for the auction.'); need(!me.debts.length, 'Clear your debt first.');
      const bad = buildProblem(s, a.t, me.id); need(!bad, bad);
      spend(me, TILES[a.t].build); s.own[a.t].l++;
      ev({ k: 'build', p: me.id, t: a.t, l: s.own[a.t].l });
      log(s.own[a.t].l === 5 ? '{p} built a rajbari on {t}' : '{p} added a floor on {t}', { p: me.id, t: a.t });
      break;
    }
    case 'sell': {
      turn(); const bad = sellProblem(s, a.t, me.id); need(!bad, bad);
      s.own[a.t].l--; gain(me, TILES[a.t].build / 2);
      ev({ k: 'sell', p: me.id, t: a.t }); log('{p} sold a floor on {t}', { p: me.id, t: a.t });
      break;
    }
    case 'mortgage': {
      turn(); const bad = mortgageProblem(s, a.t, me.id); need(!bad, bad);
      s.own[a.t].m = true; gain(me, TILES[a.t].price / 2);
      ev({ k: 'mortgage', p: me.id, t: a.t }); log('{p} mortgaged {t}', { p: me.id, t: a.t });
      break;
    }
    case 'redeem':
      turn(); need(owner(s, a.t) === me.id && s.own[a.t].m, 'That isn’t mortgaged.'); need(!me.debts.length, 'Clear your debt first.');
      need(!s.auction, 'Wait for the auction.'); spend(me, redeemCost(a.t)); s.own[a.t].m = false;
      ev({ k: 'redeem', p: me.id, t: a.t }); log('{p} cleared the mortgage on {t}', { p: me.id, t: a.t });
      break;
    case 'bail':
      turn(); need(me.lock && s.stage === 'roll', 'You’re not in Lalbazar.');
      spend(me, BAIL); if (s.settings.pot) s.pot += BAIL;
      me.lock = 0; ev({ k: 'free', p: me.id }); log('{p} paid ₹{n} bail', { p: me.id, n: BAIL });
      break;
    case 'usepass':
      turn(); need(me.lock && s.stage === 'roll', 'You’re not in Lalbazar.'); need(me.passes.length, 'You don’t have a pass.');
      me.passes.pop(); me.lock = 0; ev({ k: 'free', p: me.id }); log('{p} made one phone call and walked out', { p: me.id });
      break;
    case 'end':
      turn(); need(!s.auction, 'Wait for the auction.'); need(!me.debts.length, 'Clear your debt first.');
      need(canEnd(s), s.again ? 'You rolled a double. Roll again.' : s.stage === 'buy' ? 'Buy it or pass first.' : 'Roll the dice first.');
      next();
      break;
    case 'giveup':
      need(s.phase === 'play' && me && !me.out, 'You are not in this game.');
      bankrupt(me);
      break;

    case 'offer': {
      need(s.phase === 'play', 'The game is not running.'); need(me && !me.out, 'You are not in this game.');
      const tr = { id: id(), from: me.id, to: a.to, give: a.give, get: a.get };
      const bad = tradeProblem(s, tr); need(!bad, bad);
      if (a.counter) s.trades = s.trades.filter((t) => !(t.id === a.counter && (t.to === me.id || t.from === me.id)));
      need(s.trades.filter((t) => t.from === me.id).length < 4, 'You have four offers waiting already.');
      s.trades.push(tr);
      ev({ k: 'offer', p: me.id, to: a.to, id: tr.id }); log('{p} made {q} an offer', { p: me.id, q: a.to });
      break;
    }
    case 'accept': {
      const tr = s.trades.find((t) => t.id === a.id); need(tr, 'That offer is gone.'); need(tr.to === a.by, 'That offer isn’t for you.');
      const bad = tradeProblem(s, tr); need(!bad, bad);
      const p = player(s, tr.from), q = me;
      // A standing bid is money already promised.
      for (const [who, net] of [[p, tr.get.cash - tr.give.cash], [q, tr.give.cash - tr.get.cash]]) need(!s.auction || s.auction.by !== who.id || who.cash + net >= s.auction.bid, `${who.name} needs that cash for the auction. Try again after it.`);
      p.cash -= tr.give.cash; q.cash -= tr.get.cash;
      tr.give.tiles.forEach((i) => (s.own[i].o = q.id)); tr.get.tiles.forEach((i) => (s.own[i].o = p.id));
      q.passes.push(...p.passes.splice(0, tr.give.passes)); p.passes.push(...q.passes.splice(0, tr.get.passes));
      gain(q, tr.give.cash); gain(p, tr.get.cash);
      s.trades = s.trades.filter((t) => t !== tr && !tradeProblem(s, t));
      s.deals++;
      ev({ k: 'deal', p: p.id, q: q.id }); log('{p} and {q} made a deal', { p: p.id, q: q.id });
      break;
    }
    case 'decline': {
      const tr = s.trades.find((t) => t.id === a.id); need(tr, 'That offer is gone.'); need(tr.to === a.by || tr.from === a.by, 'That offer isn’t yours.');
      s.trades = s.trades.filter((t) => t !== tr);
      if (tr.to === a.by) { ev({ k: 'nodeal', p: tr.from, q: tr.to }); log('{q} said no to {p}', { p: tr.from, q: tr.to }); }
      break;
    }

    // Sent only by the host's own browser.
    case 'tick':
      if (s.auction && now >= s.auction.ends) closeAuction();
      break;
    case 'online': {
      for (const p of s.players) if (!p.bot || p.away) {
        const was = p.online;
        p.online = a.ids.includes(p.id);
        if (p.away && p.online && !was) { p.bot = false; p.away = false; }
      }
      break;
    }
    case 'back':
      need(me && me.away, 'You are already playing.'); me.bot = false; me.away = false; me.online = true;
      break;
    case 'takeover':
      s.epoch++; s.hostId = a.id;
      break;
    default: fail('Unknown move.');
  }
  return s;
}
