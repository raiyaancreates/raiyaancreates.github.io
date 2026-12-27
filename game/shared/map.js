// Makes a new map every game: a Voronoi pattern with bits of coast cut away, grouped into regions.
export const W = 1000, H = 1180;
const MIN_EDGE = 42;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Points carry `e`, the label of the edge that leaves them. Keeps the side where ax + by <= c.
function clip(poly, a, b, c, label) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = a * p.x + b * p.y - c, dq = a * q.x + b * q.y - c;
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, e: dp <= 0 ? label : p.e });
    }
  }
  return out;
}

function centroid(poly) {
  let A = 0, x = 0, y = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], k = p.x * q.y - q.x * p.y;
    A += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k;
  }
  return { x: x / (3 * A), y: y / (3 * A), area: Math.abs(A / 2) };
}

function frame() {
  const r = 150, out = [];
  for (const [cx, cy, from] of [[W - r, r, -90], [W - r, H - r, 0], [r, H - r, 90], [r, r, 180]])
    for (let k = 0; k <= 4; k++) {
      const t = ((from + k * 22.5) * Math.PI) / 180;
      out.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t), e: -1 });
    }
  return out;
}

function voronoi(sites) {
  return sites.map((s, i) => {
    let poly = frame();
    sites.forEach((o, j) => {
      if (i === j) return;
      const a = o.x - s.x, b = o.y - s.y;
      poly = clip(poly, a, b, (o.x * o.x + o.y * o.y - s.x * s.x - s.y * s.y) / 2, j);
    });
    return poly;
  });
}

function connected(ids, adj) {
  const set = new Set(ids), seen = new Set([ids[0]]), stack = [ids[0]];
  while (stack.length) for (const n of adj[stack.pop()]) if (set.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
  return seen.size === set.size;
}

export function makeMap(seed, count) {
  for (let tries = 0; tries < 60; tries++) {
    const m = attempt(rng(seed + tries * 7919), count);
    if (m) return m;
  }
  throw new Error('could not make a map');
}

function attempt(rand, count) {
  const total = Math.round(count * 1.16);
  let sites = Array.from({ length: total }, () => ({ x: 60 + rand() * (W - 120), y: 60 + rand() * (H - 120) }));
  for (let i = 0; i < 6; i++) sites = voronoi(sites).map((p, k) => (p.length > 2 ? centroid(p) : sites[k]));
  const raw = voronoi(sites);
  if (raw.some((p) => p.length < 3)) return null;

  const edgeLen = (p, k) => { const a = p[k], b = p[(k + 1) % p.length]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const adjAll = raw.map((p) => p.map((v, k) => (v.e >= 0 && edgeLen(p, k) >= MIN_EDGE ? v.e : -1)).filter((x) => x >= 0));

  // Cut water out of the shape, mostly at the coast, never splitting the land in two.
  let keep = raw.map((_, i) => i);
  const order = keep.map((i) => ({ i, w: rand() + (raw[i].some((v) => v.e < 0) ? 0 : 0.55) })).sort((a, b) => a.w - b.w);
  const water = new Set();
  for (const { i } of order) {
    if (keep.length === count) break;
    if (adjAll[i].some((n) => water.has(n))) continue;
    const next = keep.filter((k) => k !== i);
    if (connected(next, adjAll)) { keep = next; water.add(i); }
  }
  if (keep.length !== count) return null;

  const id = new Map(keep.map((k, n) => [k, n]));
  const polys = keep.map((k) => raw[k].map((v) => ({ ...v, e: id.has(v.e) ? id.get(v.e) : -1 })));
  const adj = keep.map((k) => adjAll[k].filter((n) => id.has(n)).map((n) => id.get(n)));
  if (adj.some((a) => a.length < 2)) return null;
  const mid = polys.map(centroid);

  // Grow regions evenly from seeds that start far apart.
  const R = Math.max(4, Math.round(count / 5.6)), dist = (a, b) => Math.hypot(mid[a].x - mid[b].x, mid[a].y - mid[b].y);
  const seeds = [Math.floor(rand() * count)];
  while (seeds.length < R) {
    let best = -1, bd = -1;
    for (let i = 0; i < count; i++) { const d = Math.min(...seeds.map((s) => dist(i, s))); if (d > bd) { bd = d; best = i; } }
    seeds.push(best);
  }
  const reg = new Array(count).fill(-1), groups = seeds.map((s, r) => { reg[s] = r; return [s]; });
  for (let left = count - R; left > 0; left--) {
    let pick = null;
    for (const r of groups.map((_, i) => i).sort((a, b) => groups[a].length - groups[b].length)) {
      const open = [...new Set(groups[r].flatMap((l) => adj[l]))].filter((l) => reg[l] < 0);
      if (!open.length) continue;
      open.sort((a, b) => dist(a, seeds[r]) - dist(b, seeds[r]));
      pick = [r, open[0]]; break;
    }
    if (!pick) return null;
    reg[pick[1]] = pick[0]; groups[pick[0]].push(pick[1]);
  }
  if (groups.some((g) => g.length < 3 || g.length > 8)) return null;

  const r1 = (n) => Math.round(n * 10) / 10;
  const lands = polys.map((poly, i) => {
    let p = poly;
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.01) return;
      const nx = (b.y - a.y) / len, ny = -(b.x - a.x) / len; // points outwards
      const gap = a.e >= 0 && reg[a.e] !== reg[i] ? 17 : 4;
      p = clip(p, nx, ny, nx * a.x + ny * a.y - gap, a.e);
    });
    if (p.length < 3) return null;
    const c = centroid(p);
    return { p: p.map((v) => [r1(v.x), r1(v.y)]), x: r1(c.x), y: r1(c.y), area: c.area, r: reg[i], n: adj[i] };
  });
  if (lands.some((l) => !l || l.area < 5200)) return null;

  const regions = groups.map((g, r) => {
    const doors = g.filter((l) => adj[l].some((n) => reg[n] !== r)).length;
    const seams = [];
    for (const i of g) polys[i].forEach((v, k) => {
      if (v.e > i && reg[v.e] === r) { const w = polys[i][(k + 1) % polys[i].length]; seams.push([v.x, v.y, w.x, w.y].map(r1)); }
    });
    const badge = g.reduce((a, b) => (lands[b].area > lands[a].area ? b : a));
    return { lands: g, bonus: Math.max(2, Math.round(g.length * 0.3 + doors * 0.35)), badge, seams };
  });
  return { w: W, h: H, lands: lands.map(({ area, ...l }) => l), regions };
}
