"""Paints the board as an old printed street map: blocks, parks, river, landmarks, street names and routes.
Also works out the curve of every route and stores it in ../board.json so the page can light routes up."""
import json, math, os, random, subprocess, sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely import affinity, prepared

HERE = os.path.dirname(os.path.abspath(__file__))
random.seed(7)
B = json.load(open(f'{HERE}/../board.json')); C = json.load(open(f'{HERE}/scenery.json'))
W, H = B['width'], B['height']; P = {s['n']: np.array([s['x'], s['y']], float) for s in B['stations']}; ALL = np.array(list(P.values())); IDS = list(P)

# ---------- routes: bend gently round stations they don't stop at ----------
used, T = {}, np.linspace(.06, .94, 17)[:, None]
curve = lambda a, c, b, t: (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b
for e in sorted(B['edges'], key=lambda e: ['taxi', 'bus', 'metro', 'ferry'].index(e['type'])):
    a, b = P[e['a']], P[e['b']]; d = b - a; n = np.array([-d[1], d[0]]) / np.linalg.norm(d); k = (e['a'], e['b']); lane = used.get(k, 0); used[k] = lane + 1
    rest = ALL[[i for i, q in enumerate(IDS) if q not in k]]; best = None
    for o in [0, 7, -7, 13, -13, 22, -22, 34, -34, 50, -50, 70, -70, 95, -95, 125, -125]:
        if e['type'] == 'ferry': break
        if lane and abs(o) < 7 * lane: continue
        if e['type'] == 'taxi' and abs(o) > 22: continue
        c = (a + b) / 2 + n * o * 2; q = curve(a, c, b, T); gap = np.linalg.norm(q[:, None] - rest[None], axis=2).min()
        score = min(gap, 34) * 3 - abs(o) * .8
        if best is None or score > best[0]: best = (score, c)
    if e['type'] == 'ferry':   # follow the river
        r = LineString(C['river']); s0, s1 = r.project(Point(a)), r.project(Point(b))
        mid = [r.interpolate(s0 + (s1 - s0) * t).coords[0] for t in np.linspace(.03, .97, 14)]
        pts = [a, *mid, b]; e['d'] = 'M' + 'L'.join(f'{p[0]:.0f} {p[1]:.0f}' for p in pts); e['line'] = LineString(pts)
    else:
        c = best[1]; e['d'] = f'M{a[0]:.0f} {a[1]:.0f}Q{c[0]:.0f} {c[1]:.0f} {b[0]:.0f} {b[1]:.0f}'; e['line'] = LineString(curve(a, c, b, np.linspace(0, 1, 15)[:, None]))

# ---------- ground ----------
def smooth(points, k=12, closed=False):
    p = [np.array(q) for q in points]; out = []
    n = len(p); idx = range(n if closed else n - 1)
    for i in idx:
        p0, p1, p2, p3 = (p[(i + j) % n] if closed else p[min(max(i + j, 0), n - 1)] for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, k, endpoint=False): out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return out if closed else out + [p[-1]]
sheet = box(0, 0, W, H)
river = LineString(smooth(C['river'])).buffer(C['riverHalf'])
parks = {k: Polygon(smooth(v, 6, True)).buffer(0).difference(river.buffer(6)) for k, v in C['parks'].items()}
lakes = [LineString(smooth(v)).buffer(8) for v in C['lakes']]
green = unary_union(list(parks.values()))
main = unary_union([e['line'].buffer(8.5) for e in B['edges'] if e['type'] == 'taxi'] + [e['line'].buffer(6) for e in B['edges'] if e['type'] == 'bus'])
land = sheet.difference(river.buffer(7)).difference(green.buffer(5)).difference(main)

def split(g, depth=0):   # cut a district into blocks, square to its longest side, the way old streets do
    if g.is_empty: return
    if g.geom_type != 'Polygon':
        for q in g.geoms:
            if q.geom_type == 'Polygon': yield from split(q, depth)
        return
    if g.area < 130: return
    r = list(g.minimum_rotated_rectangle.exterior.coords); s1, s2 = (np.array(r[1]) - r[0], np.array(r[2]) - r[1])
    long, short = (s1, s2) if np.linalg.norm(s1) > np.linalg.norm(s2) else (s2, s1)
    if g.area < 620 * random.uniform(.6, 1.7) or depth > 9: yield g; return
    c = np.array(g.centroid.coords[0]) + long * random.uniform(-.14, .14); u = short / (np.linalg.norm(short) or 1); t = random.uniform(-.1, .1); u = np.array([u[0] - u[1] * t, u[1] + u[0] * t])
    yield from split(g.difference(LineString([c - u * 900, c + u * 900]).buffer(1.9 if depth > 2 else 2.8)), depth + 1)
blocks = [b.buffer(-.8).buffer(.5) for b in split(land)]

# ---------- drawing ----------
def path(g):
    if g.is_empty: return ''
    if hasattr(g, 'geoms'): return ''.join(path(q) for q in g.geoms if q.geom_type in ('Polygon', 'MultiPolygon'))
    return ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in r.coords[:-1]) + 'Z' for r in [g.exterior, *g.interiors])
out = []; put = out.append
put(f'<rect width="{W}" height="{H}" fill="#fbf3dd"/>')
tones = ['#e7cfa6', '#ecd8b4', '#e2c598', '#efdfc0', '#dfbf95', '#e9c9a5', '#e5d3ad', '#e3bd96']
for t in tones: put(f'<path d="{"".join(path(b) for b in blocks if random.Random(b.area).choice(tones) == t)}" fill="{t}" stroke="#b99a6b" stroke-width=".7"/>')
yards = [affinity.scale(b, .42, .42) for b in blocks if b.area > 420]   # courtyards
put(f'<path d="{"".join(map(path, yards))}" fill="#fbf3dd" stroke="#c9ac7d" stroke-width=".5"/>')
squares = [b for b in blocks if 260 < b.area < 700 and random.random() < .045]
put(f'<path d="{"".join(map(path, squares))}" fill="#a9c77c" stroke="#7f9f55" stroke-width=".8"/>')
put(f'<path d="{path(green)}" fill="#a5c676" stroke="#6f9148" stroke-width="2"/>')
for g in parks.values():   # footpaths and trees
    x0, y0, x1, y1 = g.bounds
    for _ in range(int(g.area / 5200) + 2):
        a, b = ([random.uniform(x0, x1), random.uniform(y0, y1)] for _ in 'ab'); q = LineString(smooth([a, [(a[0] + b[0]) / 2 + random.uniform(-25, 25), (a[1] + b[1]) / 2 + random.uniform(-25, 25)], b])).intersection(g.buffer(-5))
        for l in getattr(q, 'geoms', [q]):
            if l.geom_type == 'LineString' and l.length > 20: put(f'<path d="M{"L".join(f"{x:.1f} {y:.1f}" for x, y in l.coords)}" fill="none" stroke="#e8e3b4" stroke-width="2"/>')
    ok = prepared.prep(g.buffer(-8).difference(unary_union(lakes).buffer(6)))
    for _ in range(int(g.area / 230)):
        x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        if ok.contains(Point(x, y)): r = random.uniform(3, 5.2); put(f'<circle cx="{x + 1:.1f}" cy="{y + 1.4:.1f}" r="{r:.1f}" fill="#5f8240" opacity=".55"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{random.choice(["#7fa653", "#8bb25c", "#76a04e"])}"/>')
for l in lakes: put(f'<path d="{path(l)}" fill="#8ec4dc" stroke="#5a94b3" stroke-width="1.5"/>')
put(f'<path d="{path(river.buffer(6).intersection(sheet.buffer(50)))}" fill="#d9c493" stroke="#8d774c" stroke-width="1"/><path d="{path(river)}" fill="#8ec4dc" stroke="#4f8cad" stroke-width="2"/>')
rl = LineString(smooth(C['river']))
for _ in range(330):
    s = random.uniform(0, rl.length); o = random.uniform(-19, 19); p, q = (np.array(rl.interpolate(s + k).coords[0]) for k in (0, random.uniform(9, 20))); n = np.array([-(q - p)[1], (q - p)[0]]) / (np.linalg.norm(q - p) or 1) * o
    put(f'<path d="M{p[0] + n[0]:.1f} {p[1] + n[1]:.1f}L{q[0] + n[0]:.1f} {q[1] + n[1]:.1f}" stroke="#c4e2ee" stroke-width="1.1" opacity=".8"/>')
for a, b, name in C['bridges']:
    p, q = P[a], P[b]; put(f'<path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="#7b6844" stroke-width="19"/><path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="#fbf3dd" stroke-width="15"/>')

STYLE = {'taxi': ('#f3b700', 4.2, ''), 'bus': ('#128a5b', 4.2, ''), 'metro': ('#d8232f', 5.2, 'stroke-dasharray="13 7"'), 'ferry': ('#1a1a1a', 4, 'stroke-dasharray="2 8" stroke-linecap="round"')}
for t in ('taxi', 'ferry', 'metro', 'bus'):
    c, w, x = STYLE[t]; d = ''.join(e['d'] for e in B['edges'] if e['type'] == t)
    if t != 'ferry': put(f'<path d="{d}" fill="none" stroke="{"#a87c00" if t == "taxi" else "#fff"}" stroke-width="{w + (1.6 if t == "taxi" else 2.2)}" opacity="{1 if t == "taxi" else .85}"/>')
    put(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" {x}/>')

# landmarks, as little engravings
INK = 'stroke="#4a3418" stroke-width="1.3" stroke-linejoin="round"'
R = lambda x, y, w, h, f='#f4dfae': f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{f}" {INK}/>'
G = lambda d, f='#f4dfae': f'<path d="{d}" fill="{f}" {INK}/>'
windows = lambda x, y, w, n, h=5: ''.join(f'<rect x="{x + w / n * (i + .3):.1f}" y="{y}" width="{w / n * .4:.1f}" height="{h}" fill="#6b4d25"/>' for i in range(n))
ROOF, STONE = '#9db0a8', '#d8c096'
ART = {
    'BUCKINGHAM PALACE': R(-34, -8, 68, 20) + R(-37, -12, 14, 24) + R(23, -12, 14, 24) + G('M-11 -10L0 -19L11 -10Z', STONE) + R(-9, -10, 18, 22) + windows(-34, -4, 68, 13) + windows(-34, 4, 68, 13, 6) + G('M0 -19V-30L10 -27L0 -24', '#c8102e'),
    'HOUSES OF PARLIAMENT': R(-26, 0, 46, 16) + ''.join(G(f'M{x} 0L{x + 2.5} -8L{x + 5} 0Z', STONE) for x in range(-24, 18, 7)) + windows(-26, 5, 46, 10, 7) + R(18, -18, 11, 34) + G('M17 -18L23.5 -36L30 -18Z', ROOF) + '<circle cx="23.5" cy="-11" r="4" fill="#fff" stroke="#4a3418"/><path d="M23.5 -14V-11H26" stroke="#4a3418" fill="none"/>' + R(-31, -12, 11, 28) + windows(-31, -7, 11, 2, 6),
    'TOWER OF LONDON': R(-20, -8, 40, 24) + ''.join(R(x, -16, 9, 32) + G(f'M{x - 1} -16Q{x + 4.5} -31 {x + 10} -16Z', ROOF) for x in (-25, 16)) + windows(-14, -2, 28, 4, 7) + ''.join(R(x, -11, 4, 4) for x in range(-15, 14, 7)),
    "ST PAUL'S": R(-26, 2, 52, 14) + windows(-26, 6, 52, 8, 7) + R(-12, -8, 24, 12) + G('M-14 -8C-14 -28 14 -28 14 -8Z', ROOF) + R(-3, -29, 6, 7) + G('M0 -38V-29M-3 -34H3') + ''.join(R(x, -10, 8, 26) + G(f'M{x} -10L{x + 4} -19L{x + 8} -10Z', ROOF) for x in (-30, 22)),
    'BRITISH MUSEUM': R(-30, -2, 60, 17) + G('M-17 -4L0 -15L17 -4Z', STONE) + ''.join(R(x, -4, 3.4, 19, '#fff4d2') for x in range(-28, 28, 6)) + R(-33, 14, 66, 4, STONE),
    'NATURAL HISTORY MUSEUM': R(-30, -4, 60, 20, '#e3b98a') + ''.join(R(x, -22, 8, 38, '#e3b98a') + G(f'M{x - 1} -22L{x + 4} -34L{x + 9} -22Z', ROOF) for x in (-11, 3)) + windows(-30, 1, 60, 10, 9),
    'BATTERSEA POWER STATION': R(-26, -6, 52, 22, '#c98a62') + ''.join(R(x, -13, 11, 29, '#c98a62') + R(x + 3, -36, 5, 23, '#f5ead0') for x in (-29, 18)) + windows(-16, -1, 32, 5, 13),
    'IMPERIAL WAR MUSEUM': R(-28, -2, 56, 16) + G('M-10 -4L0 -11L10 -4Z', STONE) + R(-6, -17, 12, 8) + G('M-7 -17C-7 -28 7 -28 7 -17Z', ROOF) + windows(-28, 2, 56, 11, 7),
}
def label(x, y, s, size=11, fill='#4a3418', extra='', halo='#fbf3dd'):
    put(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" text-anchor="middle" stroke="{halo}" stroke-width="{size * .3:.1f}" paint-order="stroke" stroke-linejoin="round" {extra}>{s}</text>')
for k, (x, y, r) in C['landmarks'].items():
    put(f'<ellipse cx="{x}" cy="{y + 15}" rx="{r * 1.02}" ry="{r * .42}" fill="#cfe0a5" stroke="#8fae62" stroke-width="1"/><g transform="translate({x} {y})">{ART[k]}</g>')
    ws = k.split(); cut = [k] if len(k) < 13 else [' '.join(ws[:-1]), ws[-1]] if len(ws) < 4 else [' '.join(ws[:2]), ' '.join(ws[2:])]
    for i, w in enumerate(cut): label(x, y + 30 + i * 10, w, 9.5, extra='font-weight="700" letter-spacing=".4"')
for k, g in parks.items():
    x, y = g.representative_point().coords[0]; ws = k.split(' ', 1); big = g.area > 25000; f = 17 if big else 10.5
    for i, w in enumerate(ws): label(x, y + i * f * 1.15, w, f, '#2f4d17', 'font-style="italic" font-weight="700" letter-spacing="1.5"', '#a5c676')

# street names, on the streets they belong to
num = C['num']; busy = [Point(p).buffer(20) for p in P.values()] + [Point(x, y + 8).buffer(r * .95) for x, y, r in C['landmarks'].values()]
STREETS = [('OXFORD STREET', 'Marble Arch', 'Oxford Circus'), ('HIGH HOLBORN', 'Holborn', 'Chancery Lane'), ('PICCADILLY', 'Green Park', 'Hyde Park Corner'), ('PARK LANE', 'Marble Arch', 'Hyde Park Corner'), ('EUSTON ROAD', 'Euston', "King's Cross"),
    ('MARYLEBONE ROAD', 'Baker Street', 'Great Portland Street'), ('BAYSWATER ROAD', 'Queensway', 'Lancaster Gate'), ('BAKER STREET', 'Baker Street', 'Bond Street'), ('EDGWARE ROAD', 'Edgware Road', 'Marble Arch'), ('PENTONVILLE ROAD', "King's Cross", 'Angel'),
    ('CITY ROAD', 'Angel', 'Old Street'), ('BISHOPSGATE', 'Liverpool Street', 'Bank'), ('COMMERCIAL STREET', 'Shoreditch', 'Aldgate'), ('CHEAPSIDE', "St Paul's", 'Bank'), ('KINGSWAY', 'Holborn', 'Strand'), ('REGENT STREET', 'Oxford Circus', 'Piccadilly Circus'),
    ('STRAND', 'Charing Cross', 'Strand'), ('FLEET STREET', 'Strand', 'Temple'), ('QUEEN VICTORIA STREET', 'Temple', 'Mansion House'), ('CROMWELL ROAD', 'Gloucester Road', 'South Kensington'), ('KENSINGTON ROAD', 'High Street Kensington', 'Royal Albert Hall'),
    ('BROMPTON ROAD', 'Brompton', 'Knightsbridge'), ("KING'S ROAD", 'Chelsea', "World's End"), ('SLOANE STREET', 'Knightsbridge', 'Sloane Square'), ('BUCKINGHAM PALACE ROAD', 'Victoria', 'Sloane Square'), ('VICTORIA STREET', 'Victoria', "St James's Park"),
    ('VAUXHALL BRIDGE ROAD', 'Pimlico', 'Victoria'), ('LAMBETH ROAD', 'Lambeth North', 'Elephant and Castle'), ('WATERLOO ROAD', 'Waterloo', 'Lambeth North'), ('BOROUGH HIGH STREET', 'Borough', 'London Bridge S'), ('NEW KENT ROAD', 'Elephant and Castle', "Bricklayer's Arms"),
    ('KENNINGTON ROAD', 'Kennington', 'Lambeth North'), ('WALWORTH ROAD', 'Elephant and Castle', 'Walworth'), ('TOOLEY STREET', 'London Bridge S', 'Tower Bridge S'), ("GRAY'S INN ROAD", "King's Cross", 'Chancery Lane'), ('TOTTENHAM CT RD', 'Goodge Street', 'Tottenham Court Road'),
    ('SOUTHAMPTON ROW', 'Russell Square', 'Holborn'), ('WHITEHALL', 'Charing Cross', 'Westminster Bridge N'), ('CLERKENWELL ROAD', 'Clerkenwell', 'Farringdon'), ('OLD STREET', 'Old Street', 'Shoreditch'), ('BATTERSEA PARK ROAD', 'Battersea', 'Chelsea Bridge S'),
    ('EARLS COURT ROAD', "Earl's Court", 'High Street Kensington'), ('WAPPING HIGH STREET', 'Tower Hill', 'Whitechapel'), ('HARROW ROAD', 'Little Venice', 'Paddington'), ('ALBERT EMBANKMENT', 'Vauxhall Bridge S', 'Lambeth Bridge S'), ('NINE ELMS LANE', 'Nine Elms', 'Vauxhall Bridge S')]
for name, a, b in STREETS:
    p, q = P[num[a]], P[num[b]]
    if p[0] > q[0]: p, q = q, p
    ang = math.degrees(math.atan2(*(q - p)[::-1])); ln = len(name) * 5.6; best = None
    for t in np.linspace(.15, .85, 15):
        for off in (-13, 13, -19, 19, -26, 26):
            u = (q - p) / np.linalg.norm(q - p); c = p + (q - p) * t + np.array([-u[1], u[0]]) * off; tag = LineString([c - u * ln / 2, c + u * ln / 2]).buffer(5)
            hit = sum(tag.intersects(g) for g in busy) + 3 * (not sheet.buffer(-14).contains(tag)); score = hit * 100 + abs(off) + abs(t - .5) * 20
            if best is None or score < best[0]: best = (score, c, tag)
    if best[0] < 100: c = best[1]; busy.append(best[2]); label(0, 3, name, 9, '#5b4120', f'transform="translate({c[0]:.1f} {c[1]:.1f}) rotate({ang:.1f})" letter-spacing=".5"')
for s0, word in ((.17, 'RIVER'), (.24, 'THAMES'), (.72, 'RIVER'), (.79, 'THAMES')):
    s = rl.length * s0; p, q = (np.array(rl.interpolate(s + k).coords[0]) for k in (-20, 20)); m = (p + q) / 2; a = math.degrees(math.atan2(*(q - p)[::-1]))
    label(0, 6, word, 17, '#2d6787', f'transform="translate({m[0]:.1f} {m[1]:.1f}) rotate({a:.1f})" font-style="italic" font-weight="700" letter-spacing="4"', '#8ec4dc')
# compass
put('<g transform="translate(1655 1130)"><circle r="30" fill="#fbf3dd" stroke="#4a3418" stroke-width="1.5"/>' + ''.join(f'<path transform="rotate({k * 90})" d="M0 -27L5 -5L0 0Z" fill="#4a3418"/><path transform="rotate({k * 90})" d="M0 -27L-5 -5L0 0Z" fill="#e9c98f" stroke="#4a3418" stroke-width=".6"/>' for k in range(4)) + '</g>') if min(np.linalg.norm(p - [1655, 1130]) for p in P.values()) > 55 else None

fonts = sys.argv[1] if len(sys.argv) > 1 else ''
face = ''.join(f'@font-face{{font-family:Map;font-weight:{w};font-style:{s};src:url(file://{fonts}/libre-baskerville-latin-{w}-{s}.woff2)}}' for w in (400, 700) for s in ('normal', 'italic')) if fonts else ''
open(f'{HERE}/board.html', 'w').write(f'<style>{face}body{{margin:0}}text{{font-family:Map,"Libre Baskerville",Georgia,serif}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{"".join(x for x in out if x)}</svg>')
open(f'{HERE}/shoot.cjs', 'w').write("""const{chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:%d,height:%d},deviceScaleFactor:2});await p.goto('file://%s/board.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:'%s/board.png'});await b.close()})()""" % (W, H, HERE, HERE))
subprocess.run(['node', f'{HERE}/shoot.cjs'], check=True)
from PIL import Image
Image.open(f'{HERE}/board.png').convert('RGB').save(f'{HERE}/../../manhunt/board.webp', quality=80, method=5)
for f in ('board.html', 'shoot.cjs', 'board.png'): os.remove(f'{HERE}/{f}') if '--keep' not in sys.argv else None
for e in B['edges']: e.pop('line')
json.dump(B, open(f'{HERE}/../board.json', 'w'), separators=(',', ':'))
print(len(blocks), 'blocks,', os.path.getsize(f'{HERE}/../../manhunt/board.webp') // 1024, 'KB')
