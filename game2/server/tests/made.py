"""Pictures to test with: made-up drawings of whole ships, and what phones do to a page. Nothing here is used for training."""
import json
import os

import cv2
import numpy as np

from scanner.pens import curve, strokes
from scanner.shapes import SYMBOLS, cells

HERE = os.path.dirname(os.path.abspath(__file__))
PENS = {'sky': (255, 192, 115), 'black': (25, 25, 25), 'blue': (190, 70, 30), 'red': (40, 40, 200)}
SHIPS = ('ship1', 'ship2', 'ship3')
OLD = {'cannon': 'C', 'laser': 'L', 'rocket': 'M', 'area': 'S'}


def photo(name): return cv2.imread(os.path.join(HERE, 'photos', name + '.jpg'))


def answer(name):
    with open(os.path.join(HERE, 'answers', name + '.json')) as f: return json.load(f)


def block(symbol, x, y, w, h, side=None): return dict(symbol=symbol, x=x, y=y, w=w, h=h, **({'side': side} if side else {}))


def every_block():
    """One of everything, with room between."""
    rows = [('missile', 5, 0, 1, 2), ('rocket', 9, 1, 1, 3), ('laser', 12, 2, 2, 2), ('cannon', 3, 3, 1, 4), ('missile', 6, 3, 2, 1), ('cannon', 1, 5, 1, 2),
            ('reactiveArmour', 6, 5, 2, 2), ('energyShield', 9, 6, 2, 2), ('cannon', 2, 8, 2, 3, 'left'), ('cannon', 5, 8, 2, 3), ('amplifier', 12, 8, 2, 2),
            ('rangeExtender', 9, 10, 2, 2), ('reloader', 12, 11, 2, 2), ('area', 0, 12, 3, 2), ('shotgun', 6, 12, 1, 3), ('area', 9, 14, 1, 4),
            ('shotgun', 15, 1, 2, 3), ('torpedo', 15, 5, 1, 2), ('torpedo', 15, 8, 2, 4), ('aimingUnit', 17, 5, 1, 1), ('aimingUnit', 15, 13, 2, 2), ('torpedo', 15, 16, 1, 3, 'right'),
            ('area', 2, 15, 2, 2), ('laser', 12, 15, 1, 3), ('laser', 0, 1, 1, 1), ('shieldGenerator', 2, 0, 2, 2), ('rocket', 7, 8, 1, 2), ('engine', 6, 17, 2, 1), ('engine', 5, 18, 1, 1)]
    return dict(hull=[], blocks=[block(*r) for r in rows])


def made_up_ship(seed, new=False):
    """A mirrored ship with whatever a player might put in one: weapons in front and at the sides, engines at the back."""
    rnd = np.random.default_rng(seed)
    pick = lambda options: options[rnd.integers(len(options))]
    blocks, y = [], 0
    def row(kinds, half):
        """Blocks from the middle outwards, the same on both sides, all as high as the first."""
        nonlocal y
        x, high = 0, None
        for kind, sizes in kinds:
            sizes = [s for s in sizes if high in (None, s[1]) and x + s[0] <= half]
            if not sizes: continue
            w, h = pick(sizes); high = h
            for left in (x, -x - w): blocks.append(block(kind, left, y, w, h))
            x += w
        y += high or 0
    weapons = [('cannon', [(1, 2), (1, 3), (1, 4), (2, 3)]), ('laser', [(1, 1), (1, 3), (2, 2)]), ('rocket', [(1, 2), (1, 3), (2, 2)]), ('missile', [(1, 2), (2, 1)]), ('area', [(2, 2), (1, 4), (3, 2)])]
    if new: weapons += [('shotgun', [(1, 3), (2, 3), (2, 4), (3, 3)]), ('torpedo', [(1, 2), (1, 3), (1, 4), (2, 3), (2, 4)]), ('aimingUnit', [(1, 1), (2, 2), (1, 2)])]
    systems = [(k, [(1, 1), (2, 2), (3, 3)]) for k in ('reactor', 'tank', 'armour', 'armouredTank', 'energyShield', 'reactiveArmour', 'shieldGenerator')] + [('reloader', [(2, 2)]), ('amplifier', [(2, 2)])]
    row([pick(weapons) for _ in range(3)], 3); row([pick(weapons + systems) for _ in range(4)], 4)
    for _ in range(int(rnd.integers(2, 4))): row([pick(systems) for _ in range(4)], 6)
    start, half = y, 5
    row([pick(systems) for _ in range(3)], 4)
    wide = max(b['x'] + b['w'] for b in blocks if b['y'] == start)
    if y - start >= 2:           # guns at the sides
        for side, x in (('right', wide), ('left', -wide - 2)): blocks.append(block('cannon', x, start, 2, y - start, side)) if y - start == 3 else blocks.append(block('rocket', x + (side == 'left'), start, 1, 2, side))
    row([('engine', [(2, 1), (2, 2), (3, 3), (1, 2)]) for _ in range(3)], half)
    return with_hull(blocks)


def with_hull(blocks):
    """Lines around the blocks at a little distance, row by row."""
    ys = range(min(b['y'] for b in blocks), max(b['y'] + b['h'] for b in blocks))
    right, left = [], []
    for y in ys:
        across = [b for b in blocks if b['y'] <= y < b['y'] + b['h']]
        a, z = min(b['x'] for b in across), max(b['x'] + b['w'] for b in across)
        right += [[z, y], [z, y + 1]]; left += [[a, y], [a, y + 1]]
    return dict(hull=[[[right[0][0] - .6, ys[0]], *right, *left[::-1]]], blocks=blocks)


with open(os.path.join(HERE, 'answers', 'game-symbols.json')) as f: GAME = json.load(f)


def copied(symbol, w, h, rnd):
    """A symbol as the game shows it, copied by a shaky hand: other shapes than the reader was trained on. In squares of the box."""
    lines = GAME.get(f'{symbol} {w}x{h}')
    if not lines: return None
    k, turn, slant, dx, dy = rnd.uniform(.75, 1.1), rnd.normal(0, .07), rnd.normal(0, .08), *rnd.normal(0, .04, 2) * min(w, h)
    move = lambda x, y: (w / 2 + dx + k * ((x - w / 2) - (turn + slant) * (y - h / 2)), h / 2 + dy + k * ((y - h / 2) + turn * (x - w / 2)))
    return [[(a + rnd.normal(0, .02), b + rnd.normal(0, .02)) for a, b in (move(x, y) for x, y in line)] for line in lines]


def draw(ship, seed, letters=False, pen='black', square=36, grid=205, width=3, repeat=.5, margin=2, copy=False):
    """The ship as a shaky hand would draw it. `letters` uses the old weapon letters; `repeat` is how often a weapon symbol fills every square of a long box. `copy` draws the game's own symbols."""
    rnd = np.random.default_rng(seed)
    pts = np.array([p for o in ship['hull'] for p in o] + [p for b in ship['blocks'] for p in ((b['x'], b['y']), (b['x'] + b['w'], b['y'] + b['h']))])
    x0, y0 = np.floor(pts.min(0)) - margin; x1, y1 = np.ceil(pts.max(0)) + margin
    W, H = int((x1 - x0) * square), int((y1 - y0) * square)
    img = np.full((H, W, 3), 255, np.uint8)
    if grid: img[::square] = grid; img[:, ::square] = grid
    def line(p, shake=.012):
        q = (np.array(curve([(float(a) - x0, float(b) - y0) for a, b in p], rnd, shake)) * square * 16).astype(np.int32)
        cv2.polylines(img, [q], False, PENS[pen], width, cv2.LINE_AA, 4)
    for o in ship['hull']: line([*o, o[0]], .03)
    for b in ship['blocks']:
        x, y, w, h, symbol = b['x'], b['y'], b['w'], b['h'], b['symbol']
        form = OLD.get(symbol, symbol) if letters else symbol
        c = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        if b.get('side'):     # a notch on the side it fires to
            right = b['side'] == 'right'; d, m = rnd.uniform(.22, .5), y + h / 2; e = x + w if right else x; o = e + (d if right else -d); half = .3 if h > 1 else .2
            n = [(e, m - half), (o, m - half), (o, m + half), (e, m + half)]
            c = c[:2] + n + c[2:] if right else c + n[::-1]
        c = [(a + rnd.normal(0, .04), d + rnd.normal(0, .04)) for a, d in c]
        line([*c, c[0]])
        if symbol == 'empty': continue      # a box with nothing in it
        lines = copied(symbol, w, h, rnd) if copy else None
        if lines:
            for s in lines: line([(x + u, y + v) for u, v in s], .008)
            continue
        if symbol in ('cannon', 'laser', 'rocket', 'missile', 'area') and min(w, h) == 1 < max(w, h) and rnd.random() < repeat:
            for i, j in sorted(cells((x, y, w, h))):
                for s in strokes(form, rnd): line([(i + .5 + (u - .5) * .85, j + .5 + (v - .5) * .85) for u, v in s], .008)
            continue
        k = min(w, h) * rnd.uniform(1, 1.3) * (.85 if min(w, h) == 1 else 1); sw, sh = min(w, k), min(h, k)
        if symbol in ('tank', 'rangeExtender', 'shieldGenerator') or symbol == 'engine' and w > h: sw, sh = w, h
        for s in strokes(form, rnd): line([(x + w / 2 + (u - .5) * sw, y + h / 2 + (v - .5) * sh) for u, v in s], .008)
    return img


def on_small_squares(ship, seed, scale, square=80, **how):
    """The ship on bought paper, with `scale` printed squares along each of its own. The pen is as thick as ever, so it looks thinner in larger boxes."""
    pen = draw(ship, seed, square=square, width=4 if scale == 2 else 7, grid=0, **how)
    img = np.full_like(pen, 255); img[::square // scale] = 195; img[:, ::square // scale] = 195
    return np.minimum(img, pen)


def warp(img, k, turn):
    """The page seen at an angle, on a dark table."""
    h, w = img.shape[:2]
    a = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    b = np.float32([[w * k, h * k * .6], [w * (1 - k), 0], [w, h], [0, h * (1 - k * .3)]])
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    b = (b - [w / 2, h / 2]) @ np.float32([[c, s], [-s, c]]) + [w / 2, h / 2]
    b -= b.min(0); W, H = np.ceil(b.max(0)).astype(int)
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(a, b.astype(np.float32)), (int(W), int(H)), borderValue=(70, 85, 95))


def shade(img):
    h, w = img.shape[:2]
    ramp = np.linspace(.35, 1, w)[None, :, None] * np.linspace(1, .75, h)[:, None, None]
    return np.clip(img * ramp + np.random.default_rng(1).normal(0, 4, img.shape), 0, 255).astype(np.uint8)


def blur_corner(img):
    h, w = img.shape[:2]
    m = np.zeros((h, w, 1), np.float32); m[h // 2:, w // 2:] = 1
    m = cv2.GaussianBlur(m, (0, 0), 25)[..., None]
    return (img * (1 - m) + cv2.GaussianBlur(img, (0, 0), w / 200) * m).astype(np.uint8)


def jpeg(img, quality): return cv2.imdecode(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, quality])[1], 1)


# Harder versions of a photo.
STRESS = {
    'as taken': lambda i: i, 'tilted page': lambda i: warp(i, .07, 0), 'turned 8 degrees': lambda i: warp(i, .02, 8),
    'sideways': lambda i: np.rot90(i).copy(), 'upside down': lambda i: np.rot90(i, 2).copy(), 'uneven dim light': shade,
    'slight blur': lambda i: cv2.GaussianBlur(i, (0, 0), 1.6), 'warm lamp': lambda i: np.clip(i * [.72, .9, 1.08], 0, 255).astype(np.uint8),
    '70% size': lambda i: cv2.resize(i, None, fx=.7, fy=.7, interpolation=cv2.INTER_AREA),
    'strong JPEG': lambda i: jpeg(i, 35), 'one corner blurry': blur_corner,
}


def photograph(img, seed=0, shown=850, around=True, phone=1600, tint=(1.12, 1.0, .86), tilt=.05, turn=2, blur=.8, light=.9, glare=0, fill=1.12, moire=1):
    """The picture on a 1600x1000 screen, seen by a phone that is a little tilted."""
    rnd = np.random.default_rng(seed)
    scr = np.full((1000, 1600, 3), 250, np.uint8)
    k = min(shown / img.shape[0], 1300 / img.shape[1]); pic = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    h, w = pic.shape[:2]; x, y = 800 - w // 2, 500 - h // 2
    if around:
        cv2.rectangle(scr, (0, 0), (1600, 46), (60, 50, 45), -1)
        for r in range(90, 960, 34):
            cv2.putText(scr, 'ship drawing hull and blocks text', (30, r), 0, .6, (60, 60, 60) if r % 3 else (200, 90, 20), 1, cv2.LINE_AA)
            cv2.putText(scr, 'open link about ships', (1240, r), 0, .6, (200, 90, 20) if r % 2 else (60, 60, 60), 1, cv2.LINE_AA)
    scr[y:y + h, x:x + w] = pic
    big = cv2.resize(scr, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST).astype(np.float32)
    # Red, green and blue stripes with a dark line between pixels: this is what causes moire.
    m = np.full((3, 3, 3), .55, np.float32)
    for c in range(3): m[:, 2 - c, c] = 1.35
    m[2] *= .7
    big *= np.tile(m, (1000, 1600, 1))
    vh, vw = phone, int(phone * .75)
    f = max(h * 3 * fill / vh, w * 3 * fill / vw)
    cx, cy = (x + w / 2) * 3, (y + h / 2) * 3
    q = np.float32([[-vw / 2, -vh / 2], [vw / 2, -vh / 2], [vw / 2, vh / 2], [-vw / 2, vh / 2]]) * f
    q *= 1 + tilt * np.float32([[1, 1], [1, 1], [-1, -1], [-1, -1]]) * .6
    a = np.radians(turn); q = q @ np.float32([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + [cx, cy]
    M = cv2.getPerspectiveTransform(q.astype(np.float32), np.float32([[0, 0], [vw, 0], [vw, vh], [0, vh]]))
    big = cv2.GaussianBlur(big, (0, 0), max(.3, f * .35 / moire))
    o = cv2.warpPerspective(big, M, (vw, vh), flags=cv2.INTER_LINEAR, borderValue=(20, 20, 20))
    o = cv2.GaussianBlur(o, (0, 0), blur) * np.array(tint, np.float32) * light
    yy, xx = np.mgrid[0:vh, 0:vw]
    o *= (1 - .25 * np.hypot((xx - vw / 2) / vw, (yy - vh / 2) / vh))[..., None]
    if glare:                                                 # a window or lamp reflected in the screen
        o += glare * 255 * np.exp(-(((xx - vw * .25) / (vw * .3)) ** 2 + ((yy - vh * .3) / (vh * .22)) ** 2))[..., None]
    return jpeg(np.clip(o + rnd.normal(0, 3, o.shape), 0, 255).astype(np.uint8), 90)


# Photos of a drawing on a computer or tablet.
SCREEN = {'good': {}, 'far away': dict(phone=1080), 'small on screen': dict(shown=520), 'tilted': dict(tilt=.16, turn=5), 'blurry': dict(blur=1.8),
          'bluer screen': dict(tint=(1.25, 1, .75)), 'dim': dict(light=.5), 'only the picture': dict(around=False),
          'glare': dict(glare=.35), 'strong glare': dict(glare=.6), 'small in frame': dict(fill=2, shown=600), 'moire': dict(moire=2.2, blur=.5)}


def on_paper(img, seed):
    """A photo of a real page: uneven light, grain, a slight angle."""
    rnd = np.random.default_rng(seed)
    big = cv2.copyMakeBorder(img, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=(248, 248, 248))
    o = warp(big, rnd.uniform(0, .06), rnd.uniform(-5, 5)).astype(np.float32)
    h, w = o.shape[:2]
    light = np.linspace(rnd.uniform(.5, 1), rnd.uniform(.5, 1), w)[None, :, None] * np.linspace(rnd.uniform(.7, 1), rnd.uniform(.7, 1), h)[:, None, None]
    o = cv2.GaussianBlur(o * light * [rnd.uniform(.75, 1), rnd.uniform(.9, 1), 1], (0, 0), rnd.uniform(.5, 1.3))
    return jpeg(np.clip(o + rnd.normal(0, 4, o.shape), 0, 255).astype(np.uint8), 88)


# The two sheets drawn with a real stylus in drawings/: symbol, x, y, w, h from the first block's corner, and which way it fires.
SHEETS = {
    1: [('missile', 5, 0, 1, 2), ('missile', 9, 1, 1, 3), ('laser', 12, 2, 2, 2), ('cannon', 3, 3, 1, 4), ('missile', 6, 3, 2, 1), ('cannon', 1, 5, 1, 2),
        ('reactiveArmour', 6, 5, 2, 2), ('energyShield', 9, 6, 2, 2), ('cannon', 2, 8, 2, 3, 'left'), ('cannon', 5, 8, 2, 3), ('amplifier', 12, 8, 2, 2),
        ('rangeExtender', 9, 11, 2, 2), ('reloader', 12, 11, 2, 2), ('area', 0, 12, 3, 2), ('area', 9, 14, 1, 4),
        ('area', 2, 15, 2, 2), ('laser', 12, 15, 1, 3)],
    3: [('cannon', 0, 0, 2, 3, 'right'), ('cannon', 8, 0, 2, 3, 'right'), ('cannon', 0, 6, 2, 3, 'right'), ('cannon', 8, 6, 2, 3, 'right'), ('missile', 12, 6, 1, 2)]}


def stylus_sheet(n):
    img = cv2.imread(os.path.join(HERE, 'drawings', f'user{n}.png'))
    if n == 1:                   # a T-shaped block that never made it into the game, and the antimatter reactor that is gone from it
        for (x0, y0), (x1, y1), rows, columns in (((780, 335), (1010, 490), (350, 414, 477), (798, 861, 925, 988)), ((342, 780), (560, 995), (795, 858, 921, 985), (354, 418, 481, 544))):
            cv2.rectangle(img, (x0, y0), (x1, y1), (255, 255, 255), -1)
            for a, b in [((x0, y), (x1 + 11, y)) for y in rows] + [((x, y0 - 5), (x, y1 + 5)) for x in columns]: cv2.line(img, a, b, (30, 26, 24), 5)
    return img, dict(hull=[], blocks=[block(*k) for k in SHEETS[n]])


assert set(OLD) <= set(SYMBOLS)
