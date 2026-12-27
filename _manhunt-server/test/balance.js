// Computer against computer, to see who the board favours. node test/balance.js [games]
import { newGame, moveRunner, movePawn } from '../rules.js';
import { botRunner, botPawn } from '../bots.js';

const N = +(process.argv[2] ?? 1500);
for (const length of ['quick', 'classic']) for (const pawns of [3, 4, 5]) {
  const why = {}; let runner = 0, moves = 0;
  for (let k = 0; k < N; k++) {
    const g = newGame({ length, pawns });
    while (g.phase !== 'over') {
      if (g.phase === 'runner') { const m = botRunner(g); moveRunner(g, m.to, m.ticket, m.double); continue; }
      for (let i = 0; i < pawns && g.phase === 'chasers'; i++) { const m = botPawn(g, i); if (m) movePawn(g, i, m.to, m.ticket); }
    }
    why[g.why] = (why[g.why] ?? 0) + 1; runner += g.winner === 'runner'; moves += g.log.length;
  }
  console.log(length.padEnd(8), `${pawns} chasers`, `runner wins ${(100 * runner / N).toFixed(1)}%`, `avg ${(moves / N).toFixed(1)} moves`, JSON.stringify(why));
}
