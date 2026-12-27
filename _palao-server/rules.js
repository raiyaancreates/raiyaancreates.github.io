// The whole game with no networking: pure state in, pure state out (mutated in place).
import { STATIONS, NEXT, DIST } from './map.js';

export const LENGTHS = {
  quick: { moves: 14, reveals: [3, 6, 9, 12, 14], tickets: { taxi: 8, bus: 5, metro: 3 }, doubles: 1, black: 3 },
  classic: { moves: 24, reveals: [3, 8, 13, 18, 24], tickets: { taxi: 11, bus: 8, metro: 4 }, doubles: 2, black: 5 },
};
export const MIN_START_GAP = 3; // the runner never starts closer than this to a chaser

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export function newGame({ length = 'quick', pawns = 4, rng = Math.random } = {}) {
  const cfg = LENGTHS[length];
  const spots = [];
  while (spots.length < pawns) {
    // spread the chasers out, relaxing if the dice are unkind
    const far = STATIONS.filter(s => spots.every(p => DIST[s.n][p] >= 3));
    spots.push(pick(far.length ? far : STATIONS.filter(s => !spots.includes(s.n)), rng).n);
  }
  const starts = STATIONS.filter(s => spots.every(p => DIST[s.n][p] >= MIN_START_GAP)).map(s => s.n);
  if (!starts.length) return newGame({ length, pawns, rng });
  const start = pick(starts, rng);
  return {
    length, cfg,
    phase: 'runner', // runner | chasers | over
    pawns: spots.map(at => ({ at, tickets: { ...cfg.tickets }, moved: false, trail: [at] })),
    runner: { at: start, start, black: cfg.black, doubles: cfg.doubles, path: [] },
    log: [], // public: { ticket, at (only if surfaced), double }
    possible: new Set(starts), // public: everywhere the chasers can't rule out
    doubling: false,
    winner: null, why: null,
  };
}

const occupied = (g, n) => g.pawns.some(p => p.at === n);

/** Every legal runner move as { to, tickets: [...] }. */
export function runnerMoves(g) {
  if (g.phase !== 'runner') return [];
  const out = new Map();
  for (const { to, type } of NEXT[g.runner.at]) {
    if (occupied(g, to)) continue;
    const t = out.get(to) ?? out.set(to, new Set()).get(to);
    if (type !== 'ferry') t.add(type);
    if (g.runner.black > 0) t.add('black');
  }
  return [...out].filter(([, t]) => t.size).map(([to, t]) => ({ to, tickets: [...t] }));
}

/** Every legal move for chaser i. */
export function pawnMoves(g, i) {
  const p = g.pawns[i];
  if (g.phase !== 'chasers' || !p || p.moved) return [];
  const out = new Map();
  for (const { to, type } of NEXT[p.at]) {
    if (type === 'ferry' || !(p.tickets[type] > 0) || occupied(g, to)) continue;
    (out.get(to) ?? out.set(to, new Set()).get(to)).add(type);
  }
  return [...out].map(([to, t]) => ({ to, tickets: [...t] }));
}

/** A chaser with no ticket that works from where they stand. They're out of the hunt. */
export const stranded = p => !NEXT[p.at].some(e => e.type !== 'ferry' && p.tickets[e.type] > 0);

const over = (g, winner, why) => { g.phase = 'over'; g.winner = winner; g.why = why; };

export function spread(possible, ticket, pawns) {
  const next = new Set();
  for (const n of possible) for (const e of NEXT[n])
    if ((ticket === 'black' || e.type === ticket) && !pawns.some(p => p.at === e.to)) next.add(e.to);
  return next;
}

/** Returns an error string, or null when the move was made. */
export function moveRunner(g, to, ticket, double = false) {
  const m = runnerMoves(g).find(m => m.to === to);
  if (!m || !m.tickets.includes(ticket)) return "you can't get there like that";
  if (double) {
    if (g.doubling) return "you're already in a double move";
    if (!g.runner.doubles) return 'no double moves left';
    if (g.cfg.moves - g.log.length < 2) return 'too late for a double move';
    g.runner.doubles--;
  }
  if (ticket === 'black') g.runner.black--;
  g.runner.at = to;
  g.runner.path.push({ to, ticket });
  g.possible = spread(g.possible, ticket, g.pawns);
  const entry = { ticket, double: double || g.doubling };
  g.log.push(entry);
  if (g.cfg.reveals.includes(g.log.length)) { entry.at = to; g.possible = new Set([to]); }

  g.doubling = double;
  if (g.doubling && runnerMoves(g).length) return null; // go again
  g.doubling = false;
  g.phase = 'chasers';
  for (const p of g.pawns) p.moved = false;
  settle(g);
  return null;
}

export function movePawn(g, i, to, ticket) {
  const m = pawnMoves(g, i).find(m => m.to === to);
  if (!m || !m.tickets.includes(ticket)) return "you can't get there like that";
  const p = g.pawns[i];
  p.tickets[ticket]--;
  p.at = to;
  p.moved = true;
  p.trail.push(to);
  if (to === g.runner.at) { over(g, 'chasers', 'caught'); return null; }
  g.possible.delete(to);
  settle(g);
  return null;
}

// Ends the chasers' turn once nobody left can move. Someone boxed in by a teammate gets
// their chance as soon as that teammate steps away.
function settle(g) {
  if (g.pawns.every(stranded)) return over(g, 'runner', 'stranded');
  if (g.pawns.some((_, i) => pawnMoves(g, i).length)) return;
  if (g.log.length >= g.cfg.moves) return over(g, 'runner', 'escaped');
  g.phase = 'runner';
  if (!runnerMoves(g).length) over(g, 'chasers', 'cornered');
}
