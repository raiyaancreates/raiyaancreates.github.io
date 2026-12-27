// Computer players. The chasers only ever look at public information (g.possible), never at g.runner.at.
import { NEXT, DIST } from './map.js';
import { runnerMoves, pawnMoves, spread, stranded } from './rules.js';

const near = (g, n) => g.pawns.filter(p => !stranded(p)).map(p => DIST[p.at][n]).sort((a, b) => a - b);

/** Can chaser p step onto n next turn with the tickets they hold? */
const canHit = (p, n) => NEXT[p.at].some(e => e.to === n && e.type !== 'ferry' && p.tickets[e.type] > 0);

function runnerScore(g, n, possible) {
  const d = near(g, n);
  const threats = g.pawns.filter(p => canHit(p, n)).length;
  const exits = new Set(NEXT[n].map(e => e.to)).size;
  const known = 1 / Math.max(1, possible.size);
  return -threats * (4 + 40 * known) + Math.min(d[0] ?? 9, 4) * 3 + (d[1] ?? 9) + exits * 0.5 + Math.log2(possible.size + 1) * 1.6;
}

export function botRunner(g, rng = Math.random) {
  const last = g.log.at(-1), hot = g.possible.size <= 3 || last?.at !== undefined;
  let best = null;
  for (const { to, tickets } of runnerMoves(g)) for (const ticket of tickets) {
    const surfacing = g.cfg.reveals.includes(g.log.length + 1);
    const possible = surfacing ? new Set([to]) : spread(g.possible, ticket, g.pawns);
    let s = runnerScore(g, to, possible) + rng() * 0.8;
    // black tickets are for when somebody is watching, and are wasted on a reveal
    if (ticket === 'black') s -= surfacing ? 6 : hot ? 1.2 : 4;
    if (!best || s > best.s) best = { to, ticket, s, possible };
  }
  if (!best) return null;
  const left = g.cfg.moves - g.log.length;
  const danger = g.pawns.some(p => canHit(p, best.to)) && best.possible.size <= 5;
  best.double = !g.doubling && g.runner.doubles > 0 && left >= 2 && (danger || (left <= g.runner.doubles * 3 && best.possible.size < 8));
  return best;
}

/** Best next step for one chaser, given where everyone else stands. */
export function botPawn(g, i, rng = Math.random) {
  const me = g.pawns[i], others = g.pawns.filter((p, j) => j !== i && !stranded(p));
  const spots = [...g.possible];
  let best = null;
  for (const { to, tickets } of pawnMoves(g, i)) for (const ticket of tickets) {
    let s = 0;
    for (const n of spots) {
      const mine = DIST[to][n], theirs = Math.min(9, ...others.map(p => DIST[p.at][n]));
      s -= Math.min(mine, theirs) * 1.5 + mine * 0.6; // cover the map together, but lean in
    }
    s /= Math.max(1, spots.length);
    if (g.possible.has(to)) s += 6 / spots.length;
    s += NEXT[to].length * 0.06 + rng() * 0.3;
    s -= { taxi: 0, bus: 0.15, metro: 0.4 }[ticket];
    if (me.tickets[ticket] <= 1) s -= 0.4;
    if (!best || s > best.s) best = { to, ticket, s };
  }
  return best;
}
