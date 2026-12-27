// The board: a squashed, playable Kolkata. Positions are schematic, not surveyed.
// Each row is [y, name, x, name, x, ...]. Station numbers follow this order.
const ROWS = [
  [45, 'Bally', 80, 'Dakshineswar', 330, 'Dunlop', 452, 'Belgharia', 580, 'Birati', 725, 'Airport', 900],
  [128, 'Belur Math', 142, 'Baranagar', 385, 'Sinthi', 505, 'Noapara', 640, 'Nagerbazar', 775, 'Kaikhali', 940],
  [208, 'Liluah', 62, 'Ghusuri', 168, 'Cossipore', 338, 'Chiria More', 442, 'Dum Dum', 572, 'Lake Town', 702, 'Baguiati', 850],
  [290, 'Salkia', 88, 'Bagbazar', 352, 'Shyambazar', 470, 'Belgachhia', 600, 'Ultadanga', 720, 'Kestopur', 838, 'Chinar Park', 948],
  [368, 'Bandhaghat', 170, 'Ahiritola', 335, 'Hatibagan', 440, 'Maniktala', 548, 'Kankurgachi', 662, 'Bidhannagar', 785, 'Eco Park', 925],
  [446, 'Howrah Maidan', 52, 'Howrah Station', 158, 'Burrabazar', 322, 'Girish Park', 425, 'College Street', 525, 'Phoolbagan', 632, 'Karunamoyee', 748, 'City Centre', 858, 'New Town', 958],
  [526, 'Kadamtala', 70, 'Fairlie Place', 292, 'Lalbazar', 392, 'Bowbazar', 490, 'Sealdah', 594, 'Beleghata', 705, 'Salt Lake Stadium', 818, 'Sector V', 932],
  [606, 'Shibpur', 48, 'Babughat', 268, 'Esplanade', 368, 'Moulali', 540, 'Entally', 642, 'Tangra', 756, 'Nicco Park', 878],
  [684, 'Mandirtala', 92, 'Prinsep Ghat', 246, 'Maidan', 345, 'Park Street', 450, 'Mullick Bazar', 562, 'Topsia', 676, 'Science City', 800, 'Chowbaga', 940],
  [764, 'Botanical Garden', 40, 'Hastings', 225, 'Victoria', 328, 'Camac Street', 430, 'Park Circus', 536, 'Tiljala', 642, 'VIP Bazar', 752, 'Bantala', 890],
  [842, 'Kidderpore', 192, 'Alipore Zoo', 296, 'Rabindra Sadan', 396, 'Ballygunge', 505, 'Picnic Garden', 612, 'Kasba', 722, 'Ruby', 838, 'Anandapur', 950],
  [922, 'Metiabruz', 66, 'Garden Reach', 168, 'Mominpur', 272, 'Hazra', 378, 'Gariahat', 485, 'Bosepukur', 598, 'Haltu', 712, 'Mukundapur', 872],
  [1002, 'Taratala', 110, 'Majerhat', 222, 'Chetla', 326, 'Kalighat', 430, 'Dhakuria', 552, 'Santoshpur', 668, 'Kalikapur', 788, 'Ajoy Nagar', 918],
  [1082, 'Parnasree', 58, 'Behala', 168, 'New Alipore', 280, 'Rabindra Sarobar', 385, 'Lake Gardens', 495, 'Jadavpur', 610, 'Survey Park', 735, 'Panchasayar', 862],
  [1162, 'Thakurpukur', 96, 'Haridevpur', 218, 'Tollygunge', 338, 'Golf Green', 450, 'Bijoygarh', 560, 'Baghajatin', 676, 'Patuli', 800, 'Chak Garia', 930],
  [1244, 'Joka', 54, 'Kabardanga', 172, 'Kudghat', 296, 'Bansdroni', 424, 'Naktala', 548, 'Garia', 676, 'New Garia', 812, 'Sonarpur', 940],
];

export const WIDTH = 1000;
export const HEIGHT = 1300;

// Centre line of the Hooghly, north to south, then west towards the sea.
export const RIVER = [[190, -500], [215, -40], [232, 60], [258, 170], [262, 290], [248, 400], [238, 490], [196, 580], [166, 680], [150, 765], [118, 838], [48, 880], [-60, 888], [-900, 900]];

const BRIDGES = [['Bally', 'Dakshineswar'], ['Howrah Station', 'Burrabazar'], ['Mandirtala', 'Prinsep Ghat']];

const BUS = [
  ['Bally', 'Ghusuri', 'Howrah Station', 'Fairlie Place', 'Esplanade', 'Mullick Bazar', 'Park Circus', 'Picnic Garden', 'Ruby', 'Ajoy Nagar', 'Patuli', 'New Garia'],
  ['Dakshineswar', 'Sinthi', 'Dum Dum', 'Shyambazar', 'Girish Park', 'Lalbazar', 'Esplanade', 'Maidan', 'Rabindra Sadan', 'Hazra', 'Kalighat', 'Rabindra Sarobar', 'Tollygunge', 'Bansdroni', 'Garia', 'New Garia'],
  ['Airport', 'Nagerbazar', 'Dum Dum'],
  ['Airport', 'Baguiati', 'Ultadanga', 'Phoolbagan', 'Sealdah', 'Moulali', 'Park Circus', 'Ballygunge', 'Gariahat', 'Dhakuria', 'Jadavpur', 'Baghajatin', 'Garia'],
  ['Airport', 'Chinar Park', 'New Town', 'Sector V', 'Salt Lake Stadium', 'Science City', 'VIP Bazar', 'Ruby'],
  ['Ultadanga', 'Bidhannagar', 'City Centre', 'Sector V'],
  ['Howrah Station', 'Mandirtala', 'Hastings', 'Kidderpore', 'Garden Reach', 'Taratala', 'Behala', 'Thakurpukur', 'Joka'],
  ['Esplanade', 'Hastings', 'Mominpur', 'Majerhat', 'Behala'],
  ['Shyambazar', 'Maniktala', 'Sealdah', 'Lalbazar'],
  ['Majerhat', 'Kalighat', 'Gariahat', 'Kasba', 'Ruby'],
  ['Joka', 'Kudghat', 'Tollygunge', 'Jadavpur', 'Kalikapur', 'Ajoy Nagar'],
];

const METRO = [
  ['Dakshineswar', 'Dum Dum', 'Girish Park', 'Esplanade', 'Rabindra Sadan', 'Kalighat', 'Tollygunge', 'New Garia'],
  ['Howrah Station', 'Esplanade', 'Sealdah', 'Salt Lake Stadium', 'Sector V'],
  ['Airport', 'Sector V', 'Ruby', 'New Garia'],
  ['Joka', 'Majerhat', 'Esplanade'],
];

const FERRY = [['Dakshineswar', 'Belur Math', 'Bagbazar', 'Howrah Station', 'Babughat', 'Botanical Garden', 'Metiabruz']];

export const STATIONS = []; // STATIONS[i] has number i + 1
const byName = new Map();
for (const [y, ...cells] of ROWS) {
  for (let i = 0; i < cells.length; i += 2) {
    const n = STATIONS.length + 1;
    // a fixed wobble so the rows don't read as rows
    const dy = Math.round(Math.sin(n * 2.4) * 13), dx = Math.round(Math.cos(n * 1.7) * 7);
    const s = { n, name: cells[i], x: cells[i + 1] + dx, y: y + dy };
    if (byName.has(s.name)) throw new Error(`two stations called ${s.name}`);
    byName.set(s.name, s);
    STATIONS.push(s);
  }
}
const at = name => { const s = byName.get(name); if (!s) throw new Error(`no station called ${name}`); return s; };

const cross = (a, b, c, d) => {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
const overRiver = (a, b) => RIVER.some((p, i) => i && cross([a.x, a.y], [b.x, b.y], RIVER[i - 1], p));
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export const EDGES = []; // { a, b, type } with a < b
const seen = new Set();
const add = (s, t, type) => {
  const [a, b] = s.n < t.n ? [s.n, t.n] : [t.n, s.n], key = `${type}${a}-${b}`;
  if (a !== b && !seen.has(key)) { seen.add(key); EDGES.push({ a, b, type }); }
};

// Taxi roads: neighbours with nothing in between (a Gabriel graph), thinned where it gets too meshy.
{
  let roads = [];
  STATIONS.forEach((s, i) => STATIONS.slice(i + 1).forEach(t => {
    const mid = { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 }, r = d2(s, t) / 4;
    if (!overRiver(s, t) && !STATIONS.some(u => u !== s && u !== t && d2(u, mid) < r)) roads.push([s, t]);
  }));
  const deg = new Map(STATIONS.map(s => [s, 0]));
  for (const r of roads) for (const s of r) deg.set(s, deg.get(s) + 1);
  roads.sort((p, q) => d2(...q) - d2(...p));
  roads = roads.filter(([s, t]) => {
    if (deg.get(s) + deg.get(t) < 8 || deg.get(s) < 4 || deg.get(t) < 4) return true;
    deg.set(s, deg.get(s) - 1); deg.set(t, deg.get(t) - 1);
    return false;
  });
  for (const [s, t] of roads) add(s, t, 'taxi');
  for (const [a, b] of BRIDGES) add(at(a), at(b), 'taxi');
}
for (const [type, lines] of [['bus', BUS], ['metro', METRO], ['ferry', FERRY]])
  for (const line of lines) line.forEach((name, i) => i && add(at(line[i - 1]), at(name), type));

// NEXT[n] = [{ to, type }], every way out of station n
export const NEXT = STATIONS.reduce((o, s) => (o[s.n] = [], o), {});
for (const { a, b, type } of EDGES) { NEXT[a].push({ to: b, type }); NEXT[b].push({ to: a, type }); }

// DIST[a][b] = fewest moves for a chaser (no ferries)
export const DIST = {};
for (const { n } of STATIONS) {
  const d = DIST[n] = { [n]: 0 };
  for (const q = [n]; q.length;) {
    const c = q.shift();
    for (const e of NEXT[c]) if (e.type !== 'ferry' && d[e.to] === undefined) { d[e.to] = d[c] + 1; q.push(e.to); }
  }
}

export const PUBLIC_MAP = { width: WIDTH, height: HEIGHT, river: RIVER, stations: STATIONS, edges: EDGES };
