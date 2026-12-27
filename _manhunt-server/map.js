// The board. tools/layout.py lays it out and tools/paint.py draws it; this only loads the result.
import { readFileSync } from 'node:fs';

const board = JSON.parse(readFileSync(new URL('./board.json', import.meta.url)));
export const STATIONS = board.stations; // { n, x, y, name? }, STATIONS[i].n === i + 1
export const EDGES = board.edges;       // { a, b, type, d } with a < b; d is the drawn curve

// NEXT[n] = [{ to, type }], every way out of station n
export const NEXT = STATIONS.reduce((o, s) => (o[s.n] = [], o), {});
for (const { a, b, type } of EDGES) { NEXT[a].push({ to: b, type }); NEXT[b].push({ to: a, type }); }

// DIST[a][b] = fewest moves for a detective (no ferries)
export const DIST = {};
for (const { n } of STATIONS) {
  const d = DIST[n] = { [n]: 0 };
  for (const q = [n]; q.length;) {
    const c = q.shift();
    for (const e of NEXT[c]) if (e.type !== 'ferry' && d[e.to] === undefined) { d[e.to] = d[c] + 1; q.push(e.to); }
  }
}

export const PUBLIC_MAP = board;
