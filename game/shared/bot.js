// A simple opponent. It fills empty seats and looks after a friend's land while they are offline.
import { winChance } from './odds.js';

const enemies = (g, p, l) => g.map.lands[l].n.filter((n) => g.lands[n].o !== p);

function value(g, p, target) {
  const region = g.map.regions[g.map.lands[target].r], foe = g.lands[target].o;
  const mine = region.lands.filter((l) => g.lands[l].o === p).length;
  let v = 1 + (mine / region.lands.length) * 1.6;
  if (mine === region.lands.length - 1) v += 1.5;
  if (region.lands.every((l) => g.lands[l].o === foe)) v += 1.2;
  if (g.owned(foe).length === 1) v += 1.5;
  if (g.owned(foe).length >= g.goal * 0.7) v += 1.2;
  return v;
}

function best(g, p, extra) {
  let top = null;
  for (const a of g.owned(p)) for (const b of enemies(g, p, a)) {
    const chance = winChance(g.lands[a].t - 1 + extra, g.lands[b].t), score = chance * chance * value(g, p, b) * (0.85 + g.random() * 0.3);
    if (!top || score > top.score) top = { a, b, chance, score };
  }
  return top;
}

// Does one thing and returns true, or returns false when it has nothing left to do.
export function botStep(g, p, memory, nerve = 0.66) {
  const q = g.players[p];
  if (!g.canAct(p)) return false;
  if (memory.round !== g.round) { memory.round = g.round; memory.attacks = 0; memory.moves = 0; }
  if (q.cards.length > 2 && g.trade(p)) return true;
  if (q.reserve > 0) {
    const plan = best(g, p, q.reserve);
    if (!plan) return false;
    return g.place(p, plan.a, q.reserve);
  }
  if (memory.attacks < 4) {
    const plan = best(g, p, 0);
    if (plan && plan.chance >= nerve) { memory.attacks++; return g.attack(p, plan.a, plan.b); }
  }
  if (memory.moves < 3) {
    for (const a of g.owned(p)) {
      if (g.lands[a].t < 2 || enemies(g, p, a).length) continue;
      const step = towardsFront(g, p, a);
      if (step >= 0) { memory.moves++; return g.move(p, a, step); }
    }
  }
  return false;
}

function towardsFront(g, p, from) {
  const first = new Map([[from, -1]]), queue = [from];
  while (queue.length) {
    const l = queue.shift();
    if (l !== from && enemies(g, p, l).length) return first.get(l);
    for (const n of g.map.lands[l].n) if (g.lands[n].o === p && !first.has(n)) { first.set(n, l === from ? n : first.get(l)); queue.push(n); }
  }
  return -1;
}
