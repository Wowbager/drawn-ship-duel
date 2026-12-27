"""Turns a photo of a drawn ship into the game's ship format.

    python scan.py photo.jpg                     prints the ship as JSON
    python scan.py photo.jpg --key ship.json     also compares it with a typed ship
    python scan.py --test                        scores all three reference photos
"""
import argparse
import json
import os
from collections import Counter

import cv2
import numpy as np

from boxes import covered, find_boxes, find_hull, notch, unread_boxes
from page import NO_GRID, S, ScanError, straighten
from symbols import Reader

HERE = os.path.dirname(os.path.abspath(__file__))
SURE = 0.8           # below this, the player is asked to check the block
_reader = None


def reader():
    global _reader
    if _reader is None: _reader = Reader()
    return _reader


def block_type(kind, w, h):
    """The symbol and the box together decide the block. Cannons are settled later, from where they sit."""
    if kind == 'arch': return 'turnEngine' if w > h else 'titanEngine' if w == h and w >= 3 else 'speedEngine'
    if kind == 'arrow': return 'missiles' if w > h else 'rocket' if h > 2 * w else 'missile'
    if kind == 'C': return 'neutron' if w > 1 or h > 2 else 'pulse'
    if kind == 'L': return 'lightning' if w == h == 1 else 'laser' if w != h else 'beam'
    if kind == 'S': return 'acid' if w > h else 'plasmaWeb' if h > 2 * w else 'pulsar'
    return 'rocket' if kind == 'M' else kind


def point_guns(blocks, ink):
    """A notch on the left or right makes a weapon fire to that side. A large C is a shotgun with a notch and a neutron cannon without."""
    for b in blocks:
        if b['symbol'] not in ('C', 'L', 'S', 'M', 'arrow') or b['type'] == 'pulsar': continue
        side, _ = notch(ink, b, blocks)
        b['notch'], b['blocked'] = side, bool(side) and covered(ink, b, blocks)
        if b['symbol'] == 'C' and b['w'] > 1: b['type'] = 'shotgun' if side else 'neutron'
        if side: b['angle'] = 90 * side
    fan_shotguns(blocks)


def fan_shotguns(blocks):
    """Shotguns on one side point sideways and fan out in steps of 10 degrees, front to back."""
    for side in (-1, 1):
        guns = sorted((b for b in blocks if b['type'] == 'shotgun' and b.get('angle') and b['angle'] * side > 0), key=lambda b: b['y'])
        for i, b in enumerate(guns): b['angle'] = side * max(45, min(135, 90 + 10 * (i - (len(guns) - 1) / 2)))


def assemble(found, ink):
    """Blocks and hull in page squares -> a ship whose top-left block corner is at 0, 0."""
    blocks = []
    for b in found:
        o = dict(type=block_type(b['kind'], b['w'], b['h']), x=b['x'], y=b['y'], w=b['w'], h=b['h'],
                 symbol=b['kind'], sure=b['sure'], other=block_type(b['other'], b['w'], b['h']) if b['other'] != 'none' else None)
        if o['type'] == 'pulsar': o['mark'] = 2
        blocks.append(o)
    point_guns(blocks, ink)
    return blocks


def blurry_areas(flat, ink, boxes):
    """Parts of the drawing that are clearly softer than a sharp photo would be, as page squares."""
    if not boxes: return []
    out = []
    g = cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY).astype(np.float32)
    edge = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(g, cv2.CV_32F, 0, 1) / 8)
    dark = cv2.dilate((ink > .35).astype(np.uint8), np.ones((3, 3), np.uint8))
    x0, y0 = min(b['x'] for b in boxes), min(b['y'] for b in boxes)
    x1, y1 = max(b['x'] + b['w'] for b in boxes), max(b['y'] + b['h'] for b in boxes)
    T = 6
    for y in range(y0, y1, T):
        for x in range(x0, x1, T):
            s = np.s_[y * S:(y + T) * S, x * S:(x + T) * S]
            m = dark[s] > 0
            if m.sum() < 150: continue
            paper = np.percentile(g[s], 80); depth = max(20, paper - np.percentile(g[s][m], 10))
            sharp = float(np.percentile(edge[s][m], 90) / depth)
            if sharp < BLUR: out.append(dict(x=x, y=y, w=min(T, x1 - x), h=min(T, y1 - y)))
    # Areas that touch become one, so the player takes one close-up instead of several.
    done = []
    for a in out:
        for d in [d for d in done if a['x'] <= d['x'] + d['w'] and d['x'] <= a['x'] + a['w'] and a['y'] <= d['y'] + d['h'] and d['y'] <= a['y'] + a['h']]:
            done.remove(d)
            x, y = min(a['x'], d['x']), min(a['y'], d['y'])
            a = dict(x=x, y=y, w=max(a['x'] + a['w'], d['x'] + d['w']) - x, h=max(a['y'] + a['h'], d['y'] + d['h']) - y)
        done.append(a)
    return done


BLUR = 0.25          # sharp photos measure 0.33 and up here, blurred ones 0.22 and down


def turned(page, quarter):
    """The straightened page turned by quarter turns, counterclockwise."""
    return {**page, **{k: np.ascontiguousarray(np.rot90(page[k], quarter)) for k in ('flat', 'ink', 'inside')}} if quarter % 4 else page


KEEP = 1.12          # how much better another turn must read before the photo is turned


def upright(page):
    """Phones held flat over a page often save photos sideways. Picks the turn whose symbols read best."""
    best = None
    for q in range(4):
        p = turned(page, q)
        found = find_boxes(p['ink'], reader())
        score = sum(b['w'] * b['h'] * b['sure'] for b in found) * (KEEP if q == 0 else 1)
        if best is None or score > best[0]: best = (score, p, found)
    return best[1], best[2]


def read_page(page, found=None):
    """Straightened page -> {blocks, hull, blurry}, all in page squares."""
    if found is None: found = find_boxes(page['ink'], reader())
    if not found: raise ScanError('No blocks found. Get the whole ship in the picture, from straight above, with the nose at the top.')
    hull = find_hull(page['ink'], found)
    return {'blocks': assemble(found, page['ink']), 'hull': hull, 'blurry': blurry_areas(page['flat'], page['ink'], found),
            'unread': unread_boxes(page['ink'], found, hull)}


def add_closeup(page, img):
    """Pastes a close-up over the page: it is sharper than the first photo everywhere. The printed grid gives scale and angle; the drawing gives the place."""
    close = straighten(img, 16)
    q = 8                                                             # pixels per square while searching
    small = lambda ink: cv2.GaussianBlur(cv2.resize(ink, (ink.shape[1] * q // S, ink.shape[0] * q // S), interpolation=cv2.INTER_AREA), (0, 0), 1.2)
    H, W = page['ink'].shape
    best = None
    for turn in range(4):
        c = turned(close, turn)
        t = small(c['ink']); ph, pw = t.shape
        big = cv2.copyMakeBorder(small(page['ink']), ph, ph, pw, pw, cv2.BORDER_CONSTANT)
        m = cv2.matchTemplate(big, t, cv2.TM_CCORR_NORMED)[::q, ::q]   # whole squares only
        _, v, _, (x, y) = cv2.minMaxLoc(np.nan_to_num(m, posinf=0, neginf=0))
        if best is None or v > best[0]: best = (v, c, x - pw // q, y - ph // q)
    match, c, dx, dy = best
    if match < 0.55: raise ScanError('That close-up does not match the ship. Include some of the blocks around the blurry part.')
    use = cv2.erode(c['inside'], np.ones((S // 2,) * 2, np.uint8), borderValue=0)
    h, w = use.shape
    # A blurry edge may have been cut off the page, so let the page grow to hold the close-up.
    left, up = max(0, -dx) * S, max(0, -dy) * S
    right, down = max(0, dx * S + w - W), max(0, dy * S + h - H)
    page = {**page, **{k: cv2.copyMakeBorder(page[k], up, down, left, right, cv2.BORDER_CONSTANT) for k in ('flat', 'ink', 'inside')}}
    to = np.s_[dy * S + up:dy * S + up + h, dx * S + left:dx * S + left + w]
    on = use > 0
    for k in ('flat', 'ink', 'inside'): page[k][to][on] = c[k][on]
    return page


def scan_image(img):
    page, found = upright(straighten(img))
    result = read_page(page, found)
    if len(result['blocks']) < 5 and len(result['unread']) > len(result['blocks']): raise ScanError(NO_GRID)
    return page, result


def to_ship(blocks, hull, ship_id='scan', name='My ship'):
    x0, y0 = min(b['x'] for b in blocks), min(b['y'] for b in blocks)
    keep = ('type', 'mark', 'angle', 'blocked')
    return {'id': ship_id, 'name': name, 'role': 'Scanned from paper',
            'hull': [[[x - x0, y - y0] for x, y in o] for o in hull],
            'blocks': [{**{k: b[k] for k in keep if b.get(k)}, 'x': b['x'] - x0, 'y': b['y'] - y0, 'w': b['w'], 'h': b['h']} for b in blocks]}


SYMBOL = {'speedEngine': 'arch', 'turnEngine': 'arch', 'titanEngine': 'arch', 'neutron': 'C', 'shotgun': 'C'}


def compare(blocks, key):
    """Lines the two ships up, then lists what is right, wrong, missing and extra."""
    shift = Counter((k['x'] - b['x'], k['y'] - b['y']) for b in blocks for k in key if (b['w'], b['h']) == (k['w'], k['h']))
    if not shift: return dict(right=0, symbol=0, total=len(key), missing=key, extra=blocks, wrong=[])
    (dx, dy), _ = max(shift.items(), key=lambda s: s[1])
    mine = {(b['x'] + dx, b['y'] + dy, b['w'], b['h']): b for b in blocks}
    right, symbol, wrong, missing = 0, 0, [], []
    for k in key:
        b = mine.pop((k['x'], k['y'], k['w'], k['h']), None)
        if b is None: missing.append(k); continue
        same = b['type'] == k['type'] and b.get('mark', 1) == k.get('mark', 1) and abs(b.get('angle', 0) - k.get('angle', 0)) < 1
        symbol += SYMBOL.get(b['type'], b['type']) == SYMBOL.get(k['type'], k['type'])
        if same: right += 1
        else: wrong.append((k, b))
    extra = [{**b, 'x': x, 'y': y} for (x, y, w, h), b in mine.items()]
    return dict(right=right, symbol=symbol, total=len(key), missing=missing, extra=extra, wrong=wrong)


def report(name, blocks, key):
    c = compare(blocks, key)
    at = lambda b: f"{b['type']} {b['w']}x{b['h']} at {b['x']:g},{b['y']:g}"
    print(f"{name}: {c['right']}/{c['total']} blocks right ({c['right'] / c['total']:.0%}); symbol and box right {c['symbol']}/{c['total']}; "
          f"{len(c['missing'])} missing, {len(c['extra'])} extra, {len(c['wrong'])} wrong type")
    for k in c['missing']: print('  missing', at(k))
    for b in c['extra']: print('  extra  ', at(b), f"(sure {b['sure']})")
    for k, b in c['wrong']: print('  wrong  ', at(k), f"read as {b['type']} {b.get('angle', '')} (sure {b['sure']})")
    return c


def scan_file(path):
    img = cv2.imread(path)
    if img is None: raise ScanError(f'Cannot open {path} as a picture.')
    return scan_image(img)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('photo', nargs='?'); a.add_argument('--key'); a.add_argument('--test', nargs='*', metavar='SHIP')
    o = a.parse_args()
    if o.test is not None:
        for n in o.test or ['ship1', 'ship2', 'ship3']:
            _, r = scan_file(os.path.join(HERE, 'photos', n + '.jpg'))
            report(n, r['blocks'], json.load(open(os.path.join(HERE, '..', 'src', 'ships', n + '.json')))['blocks'])
            unsure = [b for b in r['blocks'] if b['sure'] < SURE]
            print(f"  would ask about {len(unsure)}; blurry areas {len(r['blurry'])}; unread {len(r['unread'])}; hull outlines {len(r['hull'])}")
        return
    if not o.photo: a.error('give a photo, or --test')
    try: _, r = scan_file(o.photo)
    except ScanError as e: raise SystemExit(str(e))
    if o.key: report(o.photo, r['blocks'], json.load(open(o.key))['blocks'])
    else: print(json.dumps(to_ship(r['blocks'], r['hull']), indent=1))


if __name__ == '__main__':
    main()
