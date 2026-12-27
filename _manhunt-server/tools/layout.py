"""Lays out the London board: 199 numbered stations, every route between them, and the scenery.
Writes ../board.json (read by map.js) and scenery.json (read by paint.py).

    pip install numpy shapely pillow
    python3 layout.py && python3 paint.py
"""
import json, math, os, random
import numpy as np
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
random.seed(1983)
W, H, TOTAL, GAP = 1720, 1200, 199, 80
LON, LAT = (-0.2010, -0.0640), (51.4768, 51.5362)
xy = lambda lon, lat: np.array([(lon - LON[0]) / (LON[1] - LON[0]) * W, (LAT[1] - lat) / (LAT[1] - LAT[0]) * H])

# Real places at their real coordinates.
PLACES = {k: xy(*v) for k, v in {
    'Paddington': (-.1755, 51.5154), 'Edgware Road': (-.1679, 51.5199), 'Baker Street': (-.1571, 51.5215), 'Great Portland Street': (-.1438, 51.5232),
    'Euston': (-.1337, 51.5282), "King's Cross": (-.1240, 51.5304), 'Angel': (-.1058, 51.5322), 'Old Street': (-.0873, 51.5256),
    'Farringdon': (-.1048, 51.5203), 'Moorgate': (-.0886, 51.5190), 'Liverpool Street': (-.0813, 51.5178), 'Aldgate': (-.0737, 51.5143),
    'Tower Hill': (-.0767, 51.5105), 'Bank': (-.0886, 51.5135), "St Paul's": (-.0984, 51.5160), 'Chancery Lane': (-.1116, 51.5182),
    'Holborn': (-.1200, 51.5174), 'Russell Square': (-.1244, 51.5235), 'Tottenham Court Road': (-.1303, 51.5165), 'Oxford Circus': (-.1415, 51.5152),
    'Bond Street': (-.1494, 51.5142), 'Marble Arch': (-.1586, 51.5141), 'Lancaster Gate': (-.1756, 51.5122), 'Queensway': (-.1871, 51.5112),
    'Notting Hill Gate': (-.1966, 51.5090), 'High Street Kensington': (-.1925, 51.5008), "Earl's Court": (-.1936, 51.4914), 'Gloucester Road': (-.1829, 51.4945),
    'South Kensington': (-.1738, 51.4935), 'Sloane Square': (-.1565, 51.4924), 'Knightsbridge': (-.1606, 51.5005), 'Hyde Park Corner': (-.1522, 51.5025),
    'Victoria': (-.1439, 51.4958), 'Green Park': (-.1428, 51.5072), 'Piccadilly Circus': (-.1340, 51.5101), 'Leicester Square': (-.1281, 51.5118),
    'Covent Garden': (-.1225, 51.5129), 'Charing Cross': (-.1253, 51.5075), 'Temple': (-.1131, 51.5119), 'Mansion House': (-.0940, 51.5122),
    'Monument': (-.0850, 51.5108), 'London Bridge': (-.0863, 51.5042), 'Borough': (-.0937, 51.5005), 'Elephant and Castle': (-.1006, 51.4943),
    'Lambeth North': (-.1118, 51.4988), 'Waterloo': (-.1132, 51.5040), 'Westminster': (-.1262, 51.5015), "St James's Park": (-.1343, 51.4988),
    'Pimlico': (-.1336, 51.4895), 'Kennington': (-.1054, 51.4884), 'Oval': (-.1125, 51.4819), 'Goodge Street': (-.1347, 51.5205),
    'Barbican': (-.0979, 51.5207), "World's End": (-.1815, 51.4812), 'Chelsea': (-.1660, 51.4875), 'Battersea': (-.1700, 51.4785),
    'Royal Albert Hall': (-.1774, 51.4999), 'Little Venice': (-.1830, 51.5215), 'Maida Vale': (-.1855, 51.5298), "Lord's": (-.1727, 51.5290),
    'Mornington Crescent': (-.1387, 51.5342), 'Shoreditch': (-.0767, 51.5245), 'Hoxton': (-.0800, 51.5318), 'Whitechapel': (-.0680, 51.5170),
    "Bricklayer's Arms": (-.0830, 51.4945), 'Walworth': (-.0950, 51.4865), 'Bermondsey': (-.0740, 51.4985), 'Nine Elms': (-.1330, 51.4800),
    'Strand': (-.1178, 51.5110), 'Clerkenwell': (-.1080, 51.5250), 'Bayswater': (-.1880, 51.5150), 'Brompton': (-.1690, 51.4975),
}.items()}

THAMES = [xy(*p) for p in [(-.2130, 51.4640), (-.1880, 51.4700), (-.1790, 51.4768), (-.1722, 51.4811), (-.1667, 51.4822), (-.1580, 51.4836), (-.1499, 51.4846), (-.1430, 51.4842),
    (-.1350, 51.4852), (-.1269, 51.4876), (-.1236, 51.4915), (-.1226, 51.4950), (-.1217, 51.5008), (-.1200, 51.5062), (-.1160, 51.5087), (-.1100, 51.5099), (-.1045, 51.5099),
    (-.0943, 51.5089), (-.0877, 51.5077), (-.0815, 51.5067), (-.0754, 51.5055), (-.0680, 51.5040), (-.0500, 51.5010)]]
BRIDGES = {'Battersea Bridge': (-.1722, 51.4811), 'Chelsea Bridge': (-.1499, 51.4846), 'Vauxhall Bridge': (-.1269, 51.4876), 'Lambeth Bridge': (-.1228, 51.4944),
    'Westminster Bridge': (-.1217, 51.5008), 'Waterloo Bridge': (-.1168, 51.5085), 'Blackfriars Bridge': (-.1045, 51.5099), 'London Bridge': (-.0877, 51.5077), 'Tower Bridge': (-.0754, 51.5055)}

PARKS = {k: [xy(*p) for p in v] for k, v in {
    "REGENT'S PARK": [(-.1690, 51.5285), (-.1665, 51.5345), (-.1600, 51.5390), (-.1480, 51.5390), (-.1462, 51.5335), (-.1450, 51.5262), (-.1520, 51.5240), (-.1600, 51.5250)],
    'HYDE PARK': [(-.1735, 51.5110), (-.1600, 51.5128), (-.1540, 51.5037), (-.1600, 51.5023), (-.1735, 51.5017)],
    'KENSINGTON GARDENS': [(-.1868, 51.5097), (-.1737, 51.5110), (-.1737, 51.5017), (-.1868, 51.5024)],
    'GREEN PARK': [(-.1500, 51.5030), (-.1415, 51.5060), (-.1400, 51.5042), (-.1425, 51.5020)],
    "ST JAMES'S PARK": [(-.1395, 51.5036), (-.1300, 51.5050), (-.1290, 51.5017), (-.1390, 51.5010)],
    'BATTERSEA PARK': [(-.1640, 51.4813), (-.1505, 51.4831), (-.1490, 51.4775), (-.1630, 51.4772)],
}.items()}
LAKES = [[xy(*p) for p in [(-.1748, 51.5095), (-.1725, 51.5066), (-.1680, 51.5050), (-.1605, 51.5046)]], [xy(*p) for p in [(-.1378, 51.5024), (-.1310, 51.5032)]], [xy(*p) for p in [(-.1610, 51.5268), (-.1570, 51.5282), (-.1530, 51.5262)]]]
# Drawn on the board, so stations keep clear of them. name: (position, radius)
LANDMARKS = {k: (xy(*v[:2]), v[2]) for k, v in {
    'BUCKINGHAM PALACE': (-.1425, 51.4995, 40), 'HOUSES OF PARLIAMENT': (-.1262, 51.4978, 36), 'TOWER OF LONDON': (-.0712, 51.5078, 34), "ST PAUL'S": (-.0995, 51.5133, 34),
    'BRITISH MUSEUM': (-.1275, 51.5202, 34), 'NATURAL HISTORY MUSEUM': (-.1775, 51.4968, 34), 'BATTERSEA POWER STATION': (-.1440, 51.4807, 36), 'IMPERIAL WAR MUSEUM': (-.1080, 51.4950, 32)}.items()}

BUS = ["Notting Hill Gate,Queensway,Lancaster Gate,Marble Arch,Bond Street,Oxford Circus,Tottenham Court Road,Holborn,Chancery Lane,St Paul's,Bank,Aldgate,Whitechapel",
    "Maida Vale,Edgware Road,Marble Arch,Hyde Park Corner,Victoria,Vauxhall Bridge N,Vauxhall Bridge S,Oval,Kennington",
    "Little Venice,Paddington,Edgware Road,Baker Street,Great Portland Street,Euston,King's Cross,Angel,Old Street,Shoreditch,Liverpool Street",
    "Lord's,Baker Street,Bond Street,Green Park,Hyde Park Corner,Knightsbridge,Brompton,South Kensington,Gloucester Road,Earl's Court",
    "Notting Hill Gate,High Street Kensington,Royal Albert Hall,Knightsbridge,Sloane Square,Chelsea Bridge N,Chelsea Bridge S,Nine Elms,Vauxhall Bridge S,Elephant and Castle",
    "Earl's Court,World's End,Battersea Bridge N,Chelsea,Sloane Square,Victoria,St James's Park,Westminster,Westminster Bridge S,Lambeth North,Elephant and Castle,Bricklayer's Arms,Bermondsey",
    "Mornington Crescent,Euston,Goodge Street,Tottenham Court Road,Leicester Square,Charing Cross,Westminster",
    "Green Park,Piccadilly Circus,Charing Cross,Strand,Temple,Mansion House,Bank,Moorgate,Old Street,Hoxton",
    "King's Cross,Russell Square,Holborn,Strand,Waterloo Bridge S,Waterloo,Elephant and Castle,Walworth",
    "Angel,Clerkenwell,Farringdon,Blackfriars Bridge N,Blackfriars Bridge S,Elephant and Castle,Kennington",
    "Bank,Monument,London Bridge,Borough,Elephant and Castle", "Liverpool Street,Aldgate,Tower Hill,Tower Bridge S,Bermondsey", "Battersea Bridge N,Battersea,Chelsea Bridge S",
    "Oxford Circus,Piccadilly Circus", "Farringdon,Barbican,Moorgate,Liverpool Street", "Pimlico,Victoria", "Oxford Circus,Great Portland Street"]
TUBE = ["Notting Hill Gate,Marble Arch,Oxford Circus,Holborn,Bank,Liverpool Street", "Paddington,Baker Street,King's Cross,Moorgate,Liverpool Street,Tower Hill",
    "Notting Hill Gate,Paddington", "Notting Hill Gate,Earl's Court,South Kensington,Victoria,Westminster,Temple,Bank,Tower Hill", "Baker Street,Oxford Circus,Charing Cross,Waterloo,Elephant and Castle",
    "King's Cross,Oxford Circus,Victoria,Vauxhall Bridge S", "King's Cross,Holborn", "South Kensington,Hyde Park Corner,Piccadilly Circus,Holborn", "Moorgate,Bank,London Bridge,Elephant and Castle,Oval", "King's Cross,Angel,Old Street,Moorgate"]
FERRY = ['Battersea Bridge N', 'Chelsea Bridge S', 'Westminster Bridge N', 'Blackfriars Bridge S', 'Tower Bridge S']

river = LineString(THAMES)
RIVER_HALF = 25
parks = {k: Polygon(v).buffer(-4) for k, v in PARKS.items()}

# A station at each end of every bridge.
bridge_pairs = []
for name, ll in BRIDGES.items():
    p = xy(*ll); s = river.project(Point(p))
    a, b = (np.array(river.interpolate(s + d).coords[0]) for d in (-14, 14))
    c = np.array(river.interpolate(s).coords[0]); n = np.array([(b - a)[1], -(b - a)[0]]); n /= np.linalg.norm(n)   # left of the flow = north/west
    PLACES[name + ' N'], PLACES[name + ' S'] = c + n * 54, c - n * 54
    bridge_pairs.append((name + ' N', name + ' S'))
for dup in ['Westminster', 'London Bridge']: PLACES.pop(dup)
BUS = [r.replace('Westminster,Westminster Bridge S', 'Westminster Bridge N,Westminster Bridge S').replace(',London Bridge,', ',London Bridge N,London Bridge S,') for r in BUS]
fix = lambda n: {'Westminster': 'Westminster Bridge N', 'London Bridge': 'London Bridge S'}.get(n, n)
BUS, TUBE = ([[fix(n) for n in r.split(',')] for r in L] for L in (BUS, TUBE))

names = list(PLACES); pts = [PLACES[n].copy() for n in names]; home = [p.copy() for p in pts]
fixed = [' Bridge ' in n for n in names]

def clear(p, pad=0):
    q = Point(p)
    return 38 < p[0] < W - 38 and 40 < p[1] < H - 44 and river.distance(q) > RIVER_HALF + 26 + pad and not any(g.buffer(14).contains(q) for g in parks.values()) \
        and all(np.linalg.norm(p - c) > r + 24 for c, r in LANDMARKS.values())
while len(pts) < TOTAL:   # fill the gaps, always in the emptiest spot found
    best = max((p for p in (np.array([random.uniform(0, W), random.uniform(0, H)]) for _ in range(900)) if clear(p, 4)), key=lambda p: min(np.linalg.norm(p - q) for q in pts))
    pts.append(best); names.append(None); home.append(best.copy()); fixed.append(False)

for step in range(500):   # ease apart anything too close, without straying far from where it belongs
    A = np.array(pts); d = A[:, None] - A[None]; l = np.linalg.norm(d, axis=2) + 1e-6
    push = (d / l[..., None] * np.clip(GAP - l, 0, None)[..., None] * (l < GAP)[..., None] * .22).sum(1)
    for i, p in enumerate(pts):
        if names[i]: push[i] += (home[i] - p) * (.12 if fixed[i] else .04)
        q = Point(p); c = np.array(river.interpolate(river.project(q)).coords[0]); l = np.linalg.norm(p - c) or .1
        if l < RIVER_HALF + 29:
            push[i] += (p - c) / l * (RIVER_HALF + 29 - l) * .6
        for c, r in LANDMARKS.values():
            d = p - c; l = np.linalg.norm(d) or .1
            if l < r + 22: push[i] += d / l * (r + 22 - l) * .5
        for g in parks.values():
            if g.contains(q):
                e = np.array(g.exterior.interpolate(g.exterior.project(q)).coords[0]); push[i] += (e - p) * .4
        pts[i] = np.clip(p + push[i], [36, 38], [W - 36, H - 42])

# Number them the way you read: across, then down.
order = sorted(range(len(pts)), key=lambda i: (round(pts[i][1] / 74), pts[i][0]))
S = [{'n': k + 1, 'x': round(float(pts[i][0])), 'y': round(float(pts[i][1])), **({'name': names[i].replace(' N', '').replace(' S', '') if fixed[i] else names[i]} if names[i] else {})} for k, i in enumerate(order)]
num = {names[i]: k + 1 for k, i in enumerate(order) if names[i]}
P = {s['n']: np.array([s['x'], s['y']], float) for s in S}
edges = {}
def add(a, b, kind):
    a, b = sorted((a, b)); edges.setdefault((a, b, kind), 1)

wet = river.buffer(RIVER_HALF - 6)
D = lambda a, b: float(np.linalg.norm(P[a] - P[b]))
roads = []
for a in P:
    for b in P:
        if a >= b or D(a, b) > 235: continue
        m, r = (P[a] + P[b]) / 2, D(a, b) / 2
        if any(np.linalg.norm(P[c] - m) < r * .985 for c in P if c not in (a, b)): continue
        line = LineString([P[a], P[b]])
        if line.intersects(river) or line.intersection(wet).length > 8: continue
        if any(line.intersection(g).length > 60 for g in parks.values()): continue
        if any(line.distance(Point(c)) < rr * .55 for c, rr in LANDMARKS.values()): continue
        roads.append((a, b))
deg = {n: 0 for n in P}
for a, b in roads: deg[a] += 1; deg[b] += 1
for a, b in bridge_pairs: deg[num[a]] += 1; deg[num[b]] += 1
for a, b in sorted(roads, key=lambda e: -D(*e)):
    if deg[a] + deg[b] >= 8 and min(deg[a], deg[b]) >= 4: deg[a] -= 1; deg[b] -= 1; continue
    add(a, b, 'taxi')
for a, b in bridge_pairs: add(num[a], num[b], 'taxi')
for L, kind in ((BUS, 'bus'), (TUBE, 'metro'), ([FERRY], 'ferry')):
    for r in L:
        for a, b in zip(r, r[1:]): add(num[a], num[b], kind)

E = [{'a': a, 'b': b, 'type': t} for a, b, t in edges]
json.dump({'width': W, 'height': H, 'stations': S, 'edges': E}, open(f'{HERE}/../board.json', 'w'), separators=(',', ':'))
L = lambda v: [[round(float(c), 1) for c in p] for p in v]
json.dump({'river': L(THAMES), 'riverHalf': RIVER_HALF, 'parks': {k: L(v) for k, v in PARKS.items()}, 'lakes': [L(v) for v in LAKES], 'landmarks': {k: [*L([c])[0], r] for k, (c, r) in LANDMARKS.items()},
    'bridges': [[num[a], num[b], a[:-2]] for a, b in bridge_pairs], 'num': num}, open(f'{HERE}/scenery.json', 'w'))

# sanity
seen, todo = {1}, [1]
nxt = {n: set() for n in P}
for e in E:
    if e['type'] != 'ferry': nxt[e['a']].add(e['b']); nxt[e['b']].add(e['a'])
while todo:
    for m in nxt[todo.pop()] - seen: seen.add(m); todo.append(m)
kinds = {n: {e['type'] for e in E if n in (e['a'], e['b'])} for n in P}
print(len(S), 'stations', {t: sum(e['type'] == t for e in E) for t in ('taxi', 'bus', 'metro', 'ferry')}, 'reachable', len(seen), 'closest', round(min(D(a, b) for a in P for b in P if a < b)))
print('stops: bus', sum('bus' in k for k in kinds.values()), 'underground', sum('metro' in k for k in kinds.values()), '| taxi exits', sorted(sum(e['type'] == 'taxi' and n in (e['a'], e['b']) for e in E) for n in P)[:6])
print('underground without bus or taxi:', [n for n, k in kinds.items() if 'metro' in k and not {'bus', 'taxi'} <= k], 'no taxi', [n for n, k in kinds.items() if 'taxi' not in k])
