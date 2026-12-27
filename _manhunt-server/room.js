// One private room: who's in it, the game they're playing, and what each of them is allowed to see.
import { randomBytes } from 'node:crypto';
import { STATIONS } from './map.js';
import { LENGTHS, newGame, runnerMoves, pawnMoves, moveRunner, movePawn, stranded } from './rules.js';
import { botRunner, botPawn } from './bots.js';

export const MAX_PLAYERS = 6;
const TURN = { runner: 60_000, chasers: 90_000 };
const AWAY = 20_000;      // mid-game: how long we wait for someone who dropped out
const LOBBY_AWAY = 180_000; // in the lobby: long enough to go and paste the link in a chat
const DEFAULT_PACE = 900; // computer players pause so you can follow them

export const cleanName = s => String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 14);

export class Room {
  constructor(code, { pace = DEFAULT_PACE, turn = TURN, away = AWAY, lobbyAway = LOBBY_AWAY, rng = Math.random } = {}) {
    Object.assign(this, { code, pace, turn, away, lobbyAway, rng });
    this.players = [];
    this.opts = { runner: 'random', length: 'classic', pawns: 5, clues: false, timer: true };
    this.game = null;
    this.cast = null;       // { runner: playerId | null, pawns: [playerId | null] }, null = computer
    this.deadline = null;
    this.clock = null;
    this.wins = { runner: 0, chasers: 0 };
    this.touched = Date.now();
  }

  /* ---------- people ---------- */
  join(name, socket, token) {
    let p = token && this.players.find(p => p.token === token);
    if (p) {
      if (p.socket && p.socket !== socket) p.socket.close(4001, 'opened somewhere else');
      p.socket = socket;
    } else {
      if (this.players.length >= MAX_PLAYERS) return { err: 'that room is full' };
      name = cleanName(name) || 'someone';
      for (let base = name, k = 2; this.players.some(q => q.name === name); k++) name = `${base.slice(0, 11)} ${k}`;
      p = { id: randomBytes(4).toString('hex'), token: randomBytes(16).toString('hex'), name, socket };
      this.players.push(p);
    }
    this.host ??= p.id;
    this.changed();
    return { p };
  }

  drop(p, socket) {
    if (p.socket !== socket) return; // they already came back on a new connection
    p.socket = null;
    if (!this.playing) setTimeout(() => { if (!p.socket && !this.playing) this.leave(p); }, this.lobbyAway).unref?.();
    this.changed();
  }

  leave(p) {
    if (!this.players.includes(p)) return;
    this.players = this.players.filter(q => q !== p);
    p.socket = null;
    if (this.cast) { // the computer takes over
      if (this.cast.runner === p.id) this.cast.runner = null;
      this.cast.pawns = this.cast.pawns.map(id => (id === p.id ? null : id));
    }
    if (this.opts.runner === p.id) this.opts.runner = 'random';
    if (this.host === p.id) this.host = (this.players.find(q => q.socket) ?? this.players[0])?.id ?? undefined;
    this.changed();
  }

  get playing() { return !!this.game && this.game.phase !== 'over'; }
  get empty() { return !this.players.some(p => p.socket); }
  online(id) { return !!this.players.find(p => p.id === id)?.socket; }

  /* ---------- actions; each returns an error string or nothing ---------- */
  act(p, m) {
    this.touched = Date.now();
    switch (m.t) {
      case 'set': return this.set(p, m);
      case 'start': return this.start(p);
      case 'move': return this.move(p, m);
      case 'point': return this.point(p, m);
      case 'lobby':
        if (p.id !== this.host) return 'only the host can do that';
        if (this.playing) return 'finish this one first';
        this.game = this.cast = null;
        return void this.changed();
      case 'kick': {
        const q = this.players.find(q => q.id === m.id);
        if (p.id !== this.host || !q || q === p) return 'only the host can do that';
        const s = q.socket;
        this.leave(q);
        return void s?.close(4002, 'removed from the room');
      }
      default: return 'huh?';
    }
  }

  set(p, { key, value }) {
    if (p.id !== this.host) return 'only the host can change that';
    if (this.game) return 'not during a game';
    const ok = {
      runner: v => v === 'random' || v === 'bot' || this.players.some(q => q.id === v),
      length: v => Object.hasOwn(LENGTHS, v),
      pawns: v => [3, 4, 5].includes(v),
      clues: v => typeof v === 'boolean',
      timer: v => typeof v === 'boolean',
    };
    if (!Object.hasOwn(ok, key) || !ok[key](value)) return "that's not an option";
    this.opts[key] = value;
    this.changed();
  }

  start(p) {
    if (p.id !== this.host) return 'only the host can start';
    if (this.playing) return 'already playing';
    const here = this.players.filter(q => q.socket).map(q => q.id);
    let runner = this.opts.runner;
    if (runner === 'random') {
      // alone, you chase or run on a coin flip; with friends, nobody runs twice in a row
      const pool = here.length === 1 ? [here[0], null] : here.filter(id => id !== this.lastRunner);
      runner = pool[Math.floor(this.rng() * pool.length)];
    } else if (runner === 'bot' || !here.includes(runner)) runner = null;
    this.lastRunner = runner;
    const chasers = here.filter(id => id !== runner).sort(() => this.rng() - 0.5);
    this.game = newGame({ length: this.opts.length, pawns: this.opts.pawns, rng: this.rng });
    this.cast = { runner, pawns: this.game.pawns.map((_, i) => (chasers.length ? chasers[i % chasers.length] : null)) };
    this.newTurn();
    this.changed();
  }

  move(p, { pawn, to, ticket, double }) {
    const g = this.game;
    if (!g || g.phase === 'over') return 'no game on';
    let err;
    if (g.phase === 'runner') err = this.cast.runner === p.id ? moveRunner(g, to, ticket, double === true) : "it's not your turn";
    else err = Number.isInteger(pawn) && this.cast.pawns[pawn] === p.id ? movePawn(g, pawn, to, ticket) : "it's not your turn";
    if (err) return err;
    this.after();
  }

  // chasers can point at a station for their team; the runner never hears about it
  point(p, { at }) {
    if (!this.playing || p.id === this.cast.runner) return;
    const now = Date.now();
    if (!Number.isInteger(at) || at < 1 || at > STATIONS.length || now - (p.pointed ?? 0) < 400) return;
    p.pointed = now;
    for (const q of this.players) if (q.id !== this.cast.runner) this.send(q, { t: 'point', at, by: p.name });
  }

  /* ---------- the clock ---------- */
  newTurn() {
    const g = this.game;
    this.deadline = this.opts.timer && g.phase !== 'over' ? Date.now() + this.turn[g.phase] : null;
    this.turnKey = `${g.phase}${g.log.length}`;
  }

  after() {
    const g = this.game;
    if (g.phase === 'over') { this.wins[g.winner]++; this.deadline = null; }
    else if (this.turnKey !== `${g.phase}${g.log.length}`) this.newTurn();
    this.changed();
  }

  // Who has to move, and when should the computer do it for them?
  schedule() {
    clearTimeout(this.clock);
    const g = this.game;
    if (!this.playing) return;
    const wait = id => {
      if (id === null) return this.pace;
      if (!this.online(id)) return this.deadline ? Math.min(this.away, Math.max(0, this.deadline - Date.now())) : this.away;
      return this.deadline ? Math.max(0, this.deadline - Date.now()) : Infinity;
    };
    let next = null;
    if (g.phase === 'runner') next = { ms: wait(this.cast.runner), go: () => { const m = botRunner(g, this.rng); moveRunner(g, m.to, m.ticket, m.double); } };
    else g.pawns.forEach((_, i) => {
      if (!pawnMoves(g, i).length) return;
      const ms = wait(this.cast.pawns[i]);
      if (!next || ms < next.ms) next = { ms, go: () => { const m = botPawn(g, i, this.rng); movePawn(g, i, m.to, m.ticket); } };
    });
    if (next && next.ms !== Infinity) { this.clock = setTimeout(() => { next.go(); this.after(); }, next.ms); this.clock.unref?.(); }
  }

  /* ---------- what everyone sees ---------- */
  view(p) {
    const g = this.game, v = {
      t: 'state', code: this.code, you: p.id, host: this.host, opts: this.opts, wins: this.wins,
      players: this.players.map(q => ({ id: q.id, name: q.name, on: !!q.socket })),
    };
    if (!g) return v;
    const isRunner = this.cast.runner === p.id, done = g.phase === 'over';
    v.game = {
      phase: g.phase, length: g.length, moves: g.cfg.moves, reveals: g.cfg.reveals, log: g.log,
      cast: this.cast, left: this.deadline && Math.max(0, this.deadline - Date.now()),
      black: g.runner.black, doubles: g.runner.doubles, doubling: g.doubling,
      pawns: g.pawns.map(q => ({ at: q.at, tickets: q.tickets, moved: q.moved, out: stranded(q) })),
      winner: g.winner, why: g.why,
    };
    if (this.opts.clues || isRunner || done) v.game.possible = [...g.possible];
    // Only the runner, or everyone once it's over, learns where the runner is.
    if (isRunner || done) v.game.runner = { at: g.runner.at, start: g.runner.start, path: g.runner.path };
    if (isRunner) v.game.can = [{ pawn: null, moves: runnerMoves(g) }];
    else v.game.can = this.cast.pawns.flatMap((id, i) => (id === p.id ? [{ pawn: i, moves: pawnMoves(g, i) }] : []));
    return v;
  }

  send(p, m) { if (p.socket?.readyState === 1) p.socket.send(JSON.stringify(m)); }
  changed() { this.schedule(); for (const p of this.players) this.send(p, this.view(p)); }
  close() { clearTimeout(this.clock); for (const p of this.players) p.socket?.close(4003, 'room closed'); }
}
