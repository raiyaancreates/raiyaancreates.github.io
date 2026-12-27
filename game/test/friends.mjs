// Plays as N friends against a running server, for trying the game alone: node test/friends.mjs CODE 7
import WebSocket from 'ws';
import { winChance } from '../shared/odds.js';
import { WORLD as map } from '../shared/world.js';
const [code, n = 7, url = 'ws://localhost:8080/', pace = 600] = process.argv.slice(2);
const names = ['Zara', 'Ishaan', 'Maya', 'Omar', 'Tara', 'Kabir', 'Leo'];
for (let i = 0; i < n; i++) {
  const ws = new WebSocket(url); let me = -1, lands, left = 0;
  const say = (m) => ws.send(JSON.stringify(m));
  ws.on('open', () => say({ t: 'join', name: names[i], code }));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'you') me = m.player;
    if (m.t === 'state') ({ lands } = m);
    if (m.t === 'place') lands[m.l][1] = m.v;
    if (m.t === 'trade' && m.l >= 0) lands[m.l][1] = m.lv;
    if (m.t === 'hand' && m.cards.length > 2) say({ t: 'trade' });
    if (m.t === 'trade' && m.p === me) left += m.v;
    if (m.t === 'move') { lands[m.a][1] = m.at; lands[m.b][1] = m.bt; }
    if (m.t === 'atk') { lands[m.a][1] = m.at; lands[m.b][1] = m.bt; if (m.win) lands[m.b][0] = m.p; }
    if (m.t === 'round') { const inc = m.inc.find((x) => x.p === me); if (inc) { left = inc.reserve; setTimeout(turn, pace * (0.5 + Math.random()), 3); } }
    if (m.t === 'over') setTimeout(say, 3000 + Math.random() * 3000, { t: 'ready' });
  });
  const turn = (tries) => {
    let best;
    lands.forEach(([o, t], a) => { if (o === me) for (const b of map.lands[a].n) if (lands[b][0] !== me) { const c = winChance(t - 1 + left, lands[b][1]); if (!best || c > best.c) best = { a, b, c }; } });
    if (!best || best.c < 0.5 || !tries) return say({ t: 'done' });
    if (left) say({ t: 'place', l: best.a, n: left });
    left = 0; say({ t: 'go', a: best.a, b: best.b }); setTimeout(turn, pace * (0.6 + Math.random()), tries - 1);
  };
}
