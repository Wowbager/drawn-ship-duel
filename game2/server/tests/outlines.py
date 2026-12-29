"""Ships with an exactly known outline, drawn the way players do it: a side of a box is also the hull there, and lines are only drawn where the hull leaves the boxes.
And how far an outline is from the right one."""
import cv2
import numpy as np

from scanner.boxes import edges
from scanner.page import straighten
from scanner.pens import curve
from scanner.scan import hull_around
from tests import made

B = made.block
GAP = .02           # closer than this to a line is on it


def mirrored(middle, half, lines, hull, line):
    """A ship whose right half is given; everything is mirrored in x = `line` / 2."""
    turn = lambda p: (line - p[0], p[1])
    blocks = [*middle, *half, *[B(b['symbol'], line - b['x'] - b['w'], b['y'], b['w'], b['h']) for b in half]]
    right = [tuple(p) for p in hull]; left = [turn(p) for p in reversed(right) if p[0] * 2 != line]
    return dict(blocks=blocks, lines=[*lines, *[[turn(p) for p in l] for l in lines]], hull=[[*right, *left]])


# Nothing but boxes: the outline is theirs.
TOWER = mirrored([B('rocket', 2, 0, 1, 2), B('armour', 2, 2, 1, 1), B('armour', 2, 3, 1, 2), B('engine', 2, 5, 1, 3)], [B('tank', 3, 3, 1, 2), B('reactor', 3, 5, 1, 2)], [],
                 [(3, 0), (3, 3), (4, 3), (4, 7), (3, 7), (3, 8)], 5)
STAIRS = mirrored([B('shotgun', 6, 0, 2, 3)], [B('armour', 8, 1, 2, 2), B('armour', 10, 2, 1, 1), B('reactor', 7, 3, 3, 3), B('engine', 10, 3, 3, 3), B('tank', 10, 6, 2, 2), B('engine', 7, 6, 3, 2), B('armour', 12, 6, 1, 1)], [],
                  [(8, 0), (8, 1), (10, 1), (10, 2), (11, 2), (11, 3), (13, 3), (13, 7), (12, 7), (12, 8)], 14)
ARMS = mirrored([B('tank', 3, 2, 2, 2)], [B('torpedo', 7, 0, 1, 4), B('armour', 5, 2, 2, 2), B('reactor', 4, 4, 2, 2), B('armour', 6, 4, 1, 2), B('engine', 4, 6, 2, 2)], [],
                [(5, 2), (7, 2), (7, 0), (8, 0), (8, 4), (7, 4), (7, 6), (6, 6), (6, 8)], 8)
# Boxes with sharp hull lines from corner to corner.
SPIKES = mirrored([B('cannon', 5, 4, 1, 2), B('tank', 5, 6, 1, 2)], [B('reactor', 6, 5, 1, 2), B('engine', 6, 7, 1, 2), B('armour', 7, 8, 1, 1)],
                  [[(6, 4), (6, 1), (7, 5), (8, 8)], [(8, 8), (10, 10), (7, 9)]], [(6, 4), (6, 1), (7, 5), (8, 8), (10, 10), (7, 9), (6, 9), (6, 8)], 11)
WINGS = mirrored([B('cannon', 5, 0, 1, 2), B('tank', 5, 4, 1, 2)], [B('reactor', 6, 2, 1, 2), B('armour', 7, 5, 1, 1), B('engine', 6, 6, 1, 2)],
                 [[(6, 0), (7, 2)], [(7, 4), (6, 5), (9, 4), (6, 10), (6, 8)]], [(6, 0), (7, 2), (7, 4), (6, 5), (9, 4), (6, 10), (6, 6)], 11)
CASTLE = mirrored([B('tank', 4, 7, 1, 2)], [B('laser', 7, 2, 2, 2), B('reactor', 5, 4, 2, 1), B('armour', 5, 5, 2, 2), B('tank', 5, 7, 1, 2), B('engine', 6, 7, 3, 2)],
                  [[(7, 2), (8, -1.5), (9, 2)], [(4.5, 3), (7, 3)], [(9, 4), (8, 5.5), (9, 7)]], [(4.5, 3), (7, 3), (7, 2), (8, -1.5), (9, 2), (9, 4), (8, 5.5), (9, 7), (9, 9)], 9)
# Hull lines on half squares, square corners and all.
STEPS = mirrored([B('aimingUnit', 5, 1, 1, 2), B('reactor', 4, 4, 3, 3)], [B('tank', 7, 2, 2, 2), B('torpedo', 9, 0, 1, 4), B('reactor', 9, 4, 1, 2), B('engine', 7, 7, 2, 2)],
                 [[(6, 2.5), (7, 2.5)], [(10, 2.5), (11, 2.5), (11, 6), (10.5, 6), (10.5, 7), (10, 7), (10, 7.5), (9.5, 7.5), (9.5, 8), (9, 8)], [(5.5, 7.5), (7, 7.5)]],
                 [(6, 1), (6, 2.5), (7, 2.5), (7, 2), (9, 2), (9, 0), (10, 0), (10, 2.5), (11, 2.5), (11, 6), (10.5, 6), (10.5, 7), (10, 7), (10, 7.5), (9.5, 7.5), (9.5, 8), (9, 8), (9, 9), (7, 9), (7, 7.5)], 11)
# A hull around everything, away from the boxes, must stay where it was drawn.
ROOM = mirrored([B('cannon', 3, 2, 2, 3), B('engine', 3, 7, 2, 2)], [B('reactor', 4, 5, 2, 2)], [[(4, 0), (6, 2), (7.5, 6), (6.5, 10), (4, 10)]], [(4, 0), (6, 2), (7.5, 6), (6.5, 10)], 8)
SHIPS = dict(tower=TOWER, stairs=STAIRS, arms=ARMS, spikes=SPIKES, wings=WINGS, castle=CASTLE, steps=STEPS, room=ROOM)


def sketch(ship, seed, square=70, width=5, off=.06, shake=.012, pen='blue', per=1):
    """The ship by hand. `off`: how far, in squares, corners land beside their place. The corners of boxes that touch are off in different ways, and lines run over a little. `per`: printed squares along one of the ship."""
    rnd = np.random.default_rng(seed); near = lambda p, k=1: (p[0] + float(np.clip(rnd.normal(0, off * k), -.2, .2)), p[1] + float(np.clip(rnd.normal(0, off * k), -.2, .2)))
    pts = np.array([p for o in ship['hull'] for p in o]); x0, y0 = np.floor(pts.min(0)).astype(int) - 2; x1, y1 = np.ceil(pts.max(0)).astype(int) + 2
    img = np.full(((y1 - y0) * square, (x1 - x0) * square, 3), 255, np.uint8); img[::square // per] = 205; img[:, ::square // per] = 205
    def line(p, k=shake):
        q = (np.array(curve([(float(a) - x0, float(b) - y0) for a, b in p], rnd, k)) * square * 16).astype(np.int32); cv2.polylines(img, [q], False, made.PENS[pen], width, cv2.LINE_AA, 4)
    for b in ship['blocks']:
        x, y, w, h = (b[k] for k in 'xywh'); a, c, d, e = (near(p) for p in ((x, y), (x + w, y), (x + w, y + h), (x, y + h)))
        for s, t in ((a, c), (c, d), (d, e), (e, a)):              # four strokes, a little too long or too short
            v = np.subtract(t, s) / max(1e-6, np.hypot(*np.subtract(t, s))); line([tuple(np.subtract(s, v * rnd.uniform(-.03, .1))), tuple(np.add(t, v * rnd.uniform(-.03, .1)))])
    for l in ship['lines']: line([near(p) for p in l])
    drawn = made.draw(dict(hull=[], blocks=ship['blocks']), seed, square=square, width=width, grid=0, pen=pen, margin=0)
    bx, by = min(b['x'] for b in ship['blocks']) - x0, min(b['y'] for b in ship['blocks']) - y0
    for b in ship['blocks']:                                      # only the symbols of that picture: its boxes are too neat
        m = int(.13 * square); X, Y = (b['x'] - x0) * square + m, (b['y'] - y0) * square + m; W, H = b['w'] * square - 2 * m, b['h'] * square - 2 * m
        part = drawn[Y - by * square:Y - by * square + H, X - bx * square:X - bx * square + W]; img[Y:Y + H, X:X + W] = np.minimum(img[Y:Y + H, X:X + W], part)
    return img, (x0, y0)


def along(hull, step=.05):
    """Points all along the outlines, with which way the line goes there."""
    out = []
    for o in hull:
        for a, b in zip(o, [*o[1:], o[0]]):
            n = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / step)); out += [(a[0] + (b[0] - a[0]) * (i + .5) / n, a[1] + (b[1] - a[1]) * (i + .5) / n) for i in range(n)]
    return np.array(out)


def away(points, hull):
    """How far each point is from the nearest line of the outlines."""
    best = np.full(len(points), 1e9)
    for o in hull:
        for a, b in zip(o, [*o[1:], o[0]]):
            a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((points - a) @ d) / max(1e-9, d @ d), 0, 1); best = np.minimum(best, np.hypot(*(points - a - t[:, None] * d).T))
    return best


def sides(blocks):
    """Points along every side of a box that no other box touches."""
    taken = {(b['x'] + i, b['y'] + j) for b in blocks for i in range(b['w']) for j in range(b['h'])}; out = []
    for x, y in taken:
        for dx, dy, a, b in ((0, -1, (x, y), (x + 1, y)), (0, 1, (x, y + 1), (x + 1, y + 1)), (-1, 0, (x, y), (x, y + 1)), (1, 0, (x + 1, y), (x + 1, y + 1))):
            if (x + dx, y + dy) not in taken: out += [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in np.arange(.05, 1, .1)]
    return np.array(out)


def judge(hull, right, blocks):
    """`far`: the largest distance between the two outlines, in squares. `crooked`: the share of the hull made by sides of boxes that doesn't lie on them. `extra`: corners too many."""
    if not hull: return dict(far=99., mean=99., crooked=1., extra=0)
    there, back = away(along(right), hull), away(along(hull), right); s = sides(blocks); s = s[away(s, right) < GAP]
    return dict(far=float(max(there.max(), back.max())), mean=float((there.mean() + back.mean()) / 2), crooked=float((away(s, hull) > GAP).mean()) if len(s) else 0., extra=sum(map(len, hull)) - sum(map(len, right)))


def placed(page, ship):
    """The ship's boxes and outline in squares of this page, found by where its boxes would have pen on every side."""
    hor, ver = edges(page.ship.ink); H, W = ver.shape[0], hor.shape[1]; best = None
    x0, y0 = min(b['x'] for b in ship['blocks']), min(b['y'] for b in ship['blocks'])
    for dx in range(-x0, W - x0):
        for dy in range(-y0, H - y0):
            got = 0
            for b in ship['blocks']:
                x, y, w, h = b['x'] + dx, b['y'] + dy, b['w'], b['h']
                if x + w > W or y + h > H: got = -1; break
                got += sum(float(e.mean()) for e in (hor[y, x:x + w], hor[y + h, x:x + w], ver[y:y + h, x], ver[y:y + h, x + w]))
            if best is None or got > best[0]: best = (got, dx, dy)
    _, dx, dy = best
    return [{**b, 'x': b['x'] + dx, 'y': b['y'] + dy} for b in ship['blocks']], [[(x + dx, y + dy) for x, y in o] for o in ship['hull']]


def drawn_and_followed(name, seed, per=1):
    """One of the ships as a photo-like page, its outline as the scanner follows it, and how far off that is."""
    ship = SHIPS[name]; page = straighten(sketch(ship, seed, per=per, square=70 * per, width=5 + per)[0]).scaled(per)
    blocks, right = placed(page, ship); return judge(hull_around(page, blocks), right, blocks)


def crossings(hull):
    """How often an outline crosses itself."""
    n = 0
    for o in hull:
        for i in range(len(o)):
            for j in range(i + 2, len(o)):
                if i == 0 and j == len(o) - 1: continue
                a, b, c, d = (np.array(o[k % len(o)], float) for k in (i, i + 1, j, j + 1)); side = lambda p, q, r: (q - p)[0] * (r - p)[1] - (q - p)[1] * (r - p)[0]
                n += side(a, b, c) * side(a, b, d) < -1e-9 and side(c, d, a) * side(c, d, b) < -1e-9
    return n
