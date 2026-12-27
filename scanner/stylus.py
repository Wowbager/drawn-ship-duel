"""Draws the three ships again and again as a shaky stylus would, photographs them off a screen, and counts mix-ups."""
import json, os, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from page import ScanError
from scan import HERE, SYMBOL, compare, scan_image
from screen import photograph
from shapes import BLOCK_SHAPE, cells
from symbols import CORNERS, curve, strokes

PENS = {'sky': (255, 192, 115), 'black': (25, 25, 25), 'blue': (190, 70, 30), 'red': (40, 40, 200)}
KIND = {'speedEngine': 'arch', 'turnEngine': 'arch', 'titanEngine': 'arch', 'rocket': 'M', 'neutron': 'C', 'shotgun': 'C', 'laser': 'L', 'pulsar': 'S', 'missile': 'arrow', 'missiles': 'arrow',
        'beam': 'L', 'lightning': 'L', 'pulse': 'C', 'acid': 'S', 'plasmaWeb': 'S'}
NEW = {'missile', 'missiles', 'pulse', 'plasmaWeb'}         # one symbol in every square


def sheet():
    """Every new block once, laid out like the sheet in drawings/user1.png."""
    from drawings import KEY
    out = [dict(type=t[0], x=t[1], y=t[2], w=t[3], h=t[4], **({'angle': 90 * t[5]} if len(t) > 5 else {})) for t in KEY[1]]
    out += [dict(type='lightning', x=0, y=1, w=1, h=1), dict(type='shieldGenerator', x=2, y=0, w=2, h=2)]
    return dict(hull=[], blocks=[{**b, **({'mark': 2} if b['type'] == 'pulsar' else {})} for b in out])


def draw(ship, seed, pen='black', square=36, grid=205, width=3):
    rnd = np.random.default_rng(seed)
    pts = np.array([p for o in ship['hull'] for p in o] or [p for b in ship['blocks'] for p in ((b['x'], b['y']), (b['x'] + b['w'], b['y'] + b['h']))]); x0, y0 = np.floor(pts.min(0)) - 2; x1, y1 = np.ceil(pts.max(0)) + 2
    off = min(b['x'] for b in ship['blocks']) % 1
    x0 += off
    W, H = int((x1 - x0) * square), int((y1 - y0) * square)
    img = np.full((H, W, 3), 255, np.uint8)
    if grid:
        img[::square] = grid; img[:, ::square] = grid
    def line(p, shake=.012):
        q = (np.array(curve([(float(a) - x0, float(b) - y0) for a, b in p], rnd, shake)) * square * 16).astype(np.int32)
        cv2.polylines(img, [q], False, PENS[pen], width, cv2.LINE_AA, 4)
    for o in ship['hull']: line(o + [o[0]], .03)
    for b in ship['blocks']:
        x, y, w, h = b['x'], b['y'], b['w'], b['h']
        c = [(x + a, y + d) for a, d in CORNERS[BLOCK_SHAPE[b['type']]]] if b['type'] in BLOCK_SHAPE else [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        if b['type'] == 'shotgun' and (not ship['hull'] or 'notch' in b):     # a notch on the side it fires to
            d, m = rnd.uniform(.22, .5), y + h / 2; e = x if b['angle'] < 0 else x + w; o = e + (d if b['angle'] > 0 else -d)
            n = [(e, m - .3), (o, m - .3), (o, m + .3), (e, m + .3)]
            c = c[:2] + n + c[2:] if b['angle'] > 0 else c + n[::-1]
        c = [(a + rnd.normal(0, .04), d + rnd.normal(0, .04)) for a, d in c]
        line(c + [c[0]])
        if b['type'] in NEW or (not ship['hull'] and w == 1):
            for i, j in sorted(cells((x, y, w, h))):
                for s in strokes(KIND[b['type']], rnd): line([(i + .5 + (u - .5) * .85, j + .5 + (v - .5) * .85) for u, v in s], .008)
            continue
        k = min(w, h) * rnd.uniform(1, 1.3); sw, sh = min(w, k), min(h, k)
        if b['type'] in ('turnEngine', 'tank', 'antimatter', 'rangeExtender', 'shieldGenerator'): sw, sh = w, h
        for s in strokes(KIND.get(b['type'], b['type']), rnd): line([(x + w / 2 + (u - .5) * sw, y + h / 2 + (v - .5) * sh) for u, v in s], .008)
    return img


def one(job):
    name, seed, pen, grid = job
    cv2.setNumThreads(1)
    ship = sheet() if name == 'new' else json.load(open(os.path.join(HERE, '..', 'src', 'ships', name + '.json')))
    rnd = np.random.default_rng(seed + 99)
    img = photograph(draw(ship, seed, pen, grid=grid), seed, tilt=rnd.uniform(0, .12), turn=rnd.uniform(-5, 5), blur=rnd.uniform(.6, 1.3), light=rnd.uniform(.6, 1), glare=rnd.uniform(0, .3))
    try: _, r = scan_image(img)
    except ScanError as e: return name, pen, grid, 0, len(ship['blocks']), Counter({('page', str(e)[:30]): 1})
    c = compare(r['blocks'], ship['blocks'])
    n = lambda b: b['type'] if name == 'new' else KIND.get(b['type'], b['type'])
    mix = Counter((n(k), n(b)) for k, b in c['wrong'] if n(k) != n(b)); mix.update((n(k), 'missed') for k in c['missing'])
    return name, pen, grid, c['right' if name == 'new' else 'symbol'], c['total'], mix


if __name__ == '__main__':
    jobs = [('new', 50 + j, 'sky', 30) for j in range(9)] + [(s, i * 7 + j, pen, grid) for s in ('new', 'ship1', 'ship2', 'ship3') for i, pen in enumerate(PENS) for j in range(3) for grid in (205,)] + [('ship2', 1, 'black', 0), ('ship1', 1, 'black', 235), ('ship2', 1, 'black', 235)]
    got, mixes = {}, Counter()
    with ProcessPoolExecutor(6) as pool:
        for name, pen, grid, a, b, mix in pool.map(one, jobs):
            k = (name, pen, grid); got.setdefault(k, []).append(f'{a}/{b}')
            if grid in (30, 205): mixes += mix
            elif mix: print('  ', k, dict(mix))
    for k, v in got.items(): print(k, *v)
    print(mixes.most_common(20))
