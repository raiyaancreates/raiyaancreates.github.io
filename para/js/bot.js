// Computer players. choose(state, id) returns the next action for that player, or null to wait.
import { TILES, siblings, BAIL } from './data.js';
import { player, current, owner, tilesOf, hasSet, owed, canRoll, canEnd, buildProblem, sellProblem, mortgageProblem, redeemCost, raisable, setBuilt, tradeProblem } from './engine.js';

// How much a tile is worth to this player, given what they already hold.
function value(s, i, id, extra = []) {
  const sib = siblings(i), mine = sib.filter((k) => k !== i && (owner(s, k) === id || extra.includes(k))).length;
  let v = TILES[i].price * (s.own[i] && s.own[i].m ? 0.55 : 1);
  if (mine === sib.length - 1) v *= TILES[i].kind === 'street' ? 2.3 : 1.7;
  else if (mine) v *= 1.3;
  const rival = sib.filter((k) => k !== i).map((k) => owner(s, k));
  if (!mine && rival.length && rival.every((o) => o && o === rival[0] && o !== id)) v *= 1.4; // worth blocking
  return v;
}
const act = (id, type, x = {}) => ({ type, by: id, ...x });

export function judge(s, tr) {
  const get = tr.give, give = tr.get, me = tr.to, other = tr.from;
  let v = get.cash - give.cash + (get.passes - give.passes) * 45;
  get.tiles.forEach((i) => (v += value(s, i, me, get.tiles)));
  give.tiles.forEach((i) => {
    v -= value(s, i, me);
    const rest = siblings(i).filter((k) => !give.tiles.includes(k));
    if (TILES[i].kind === 'street' && rest.every((k) => owner(s, k) === other)) v -= TILES[i].price * 0.9; // handing over a full para
  });
  return v;
}

export function choose(s, id, rnd = Math.random) {
  const p = player(s, id);
  if (!p || p.out || s.phase !== 'play') return null;

  const tr = !s.auction && s.trades.find((t) => t.to === id);
  if (tr) return act(id, !tradeProblem(s, tr) && judge(s, tr) > 0 ? 'accept' : 'decline', { id: tr.id });

  if (s.auction) {
    const x = s.auction;
    if (x.by === id || x.out.includes(id)) return null;
    const max = Math.min(value(s, x.t, id) * (0.75 + ((x.t * 7 + p.name.length * 13) % 20) / 100), p.cash - 40);
    const n = x.bid ? x.bid + (max - x.bid > 60 ? 20 : 5) : Math.max(10, Math.round(TILES[x.t].price * 0.03) * 10);
    return n <= max ? act(id, 'bid', { n }) : act(id, 'fold');
  }
  if (current(s) !== p) return null;

  const mine = tilesOf(s, id);
  if (owed(p)) {
    if (raisable(s, id) < owed(p)) return act(id, 'giveup');
    const spare = mine.filter((i) => !mortgageProblem(s, i, id)).sort((a, b) => hasSet(s, a, id) - hasSet(s, b, id) || TILES[a].price - TILES[b].price);
    if (spare.length) return act(id, 'mortgage', { t: spare[0] });
    const floors = mine.filter((i) => !sellProblem(s, i, id)).sort((a, b) => TILES[a].price - TILES[b].price);
    return floors.length ? act(id, 'sell', { t: floors[0] }) : act(id, 'giveup');
  }
  if (s.stage === 'buy') {
    const cost = TILES[p.pos].price, keep = value(s, p.pos, id) > cost * 1.6 ? 10 : 90;
    return p.cash - cost >= keep ? act(id, 'buy') : act(id, 'pass');
  }
  const danger = Math.min(500, 120 + s.round * 8);
  const plot = mine.filter((i) => !buildProblem(s, i, id)).sort((a, b) => s.own[a].l - s.own[b].l || TILES[b].price - TILES[a].price)[0];
  if (plot !== undefined && p.cash - TILES[plot].build >= danger) return act(id, 'build', { t: plot });
  const debt = mine.filter((i) => s.own[i].m && p.cash - redeemCost(i) > danger + 200).sort((a, b) => hasSet(s, b, id) - hasSet(s, a, id))[0];
  if (debt !== undefined) return act(id, 'redeem', { t: debt });

  if (p.lock && s.stage === 'roll') {
    const early = Object.keys(s.own).length < 22;
    if (p.passes.length && early) return act(id, 'usepass');
    if (early && p.cash > BAIL + 150) return act(id, 'bail');
  }
  if (canEnd(s) && rnd() < 0.25) { const o = idea(s, p); if (o) return o; }
  if (canRoll(s)) return act(id, 'roll');
  if (canEnd(s)) return act(id, 'end');
  return null;
}

// One street short of a full set: ask for it. A swap that finishes both sets comes first, then rising cash offers.
function idea(s, p) {
  if (s.trades.some((t) => t.from === p.id)) return null;
  const short = (id) => tilesOf(s, id).filter((i) => TILES[i].kind === 'street').flatMap((i) => {
    const gone = siblings(i).filter((k) => owner(s, k) !== id);
    return gone.length === 1 && owner(s, gone[0]) && !setBuilt(s, gone[0]) ? gone : [];
  });
  const offers = [];
  for (const t of new Set(short(p.id))) {
    const who = player(s, owner(s, t));
    if (who.out) continue;
    const back = [...new Set(short(who.id))].find((k) => owner(s, k) === p.id && TILES[k].g !== TILES[t].g);
    if (back !== undefined) offers.push({ to: who.id, give: { cash: Math.max(0, Math.min(p.cash - 60, TILES[t].price - TILES[back].price)), tiles: [back], passes: 0 }, get: { cash: 0, tiles: [t], passes: 0 } });
    // The longer the game, the more a finished para is worth paying for.
    const cash = Math.round((TILES[t].price * (1.5 + (s.round % 8) * 0.25 + Math.min(2, s.round / 40))) / 10) * 10;
    if (cash <= p.cash - 120) offers.push({ to: who.id, give: { cash, tiles: [], passes: 0 }, get: { cash: 0, tiles: [t], passes: 0 } });
  }
  return offers.length ? act(p.id, 'offer', offers[s.round % offers.length]) : null;
}
