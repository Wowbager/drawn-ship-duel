"""Photo in, blocks out. This is the package's front door."""
import functools

import cv2
import numpy as np

from .boxes import box_at, find_boxes, read_boxes, unread_boxes
from .errors import NO_BLOCKS, NO_GRID, NO_MATCH, ScanError
from .hull import find_hull, notch, thicken
from .page import straighten
from .reader import Reader
from .shapes import NOTCHED, S, as_box

SURE = 0.8           # below this, the player is asked to check the block
KEEP = 1.12          # how much better another turn must read before the photo is turned
BLUR = 0.25          # sharp photos measure 0.33 and up, blurred ones 0.22 and down
SMALL = 30           # with fewer pixels per square in the photo, blocks may be missed


@functools.cache
def reader(): return Reader()


def scan_photo(img):
    """Returns (page, result), with everything in squares of the page."""
    page, found = _upright(straighten(img))
    result = read_page(page, found)
    if len(result['blocks']) < 5 and len(result['unread']) > len(result['blocks']): raise ScanError(NO_GRID)
    return page, result


def read_page(page, found=None):
    if found is None: found = find_boxes(page.ink, reader())
    if not found: raise ScanError(NO_BLOCKS)
    dark = thicken(page.ink)
    say = lambda b: {**{k: b[k] for k in ('x', 'y', 'w', 'h', 'symbol', 'sure', 'guesses')}, **_side(dark, b, found)}
    blocks = [say(b) for b in found]
    doubts = [{'now': [{k: b[k] for k in 'xywh'} for b in f['rival'][0]], 'or': [say(b) for b in f['rival'][1]]} for f in found if 'rival' in f]
    unread, blank = unread_boxes(page.ink, found, find_hull(page.ink, found))
    return {'blocks': blocks, 'doubts': doubts, 'blurry': _blurry_areas(page, found), 'unread': unread, 'blank': blank, 'small': page.step < SMALL}


def _side(dark, b, boxes):
    """Which way a weapon's notch points, if it has one."""
    side = notch(dark, b, boxes) if b['symbol'] in NOTCHED else None
    return {'side': side} if side else {}


def tapped(page, x, y, blocks):
    """The box around a point the player says holds a block."""
    b = box_at(page.ink, reader(), x, y, [as_box(o) for o in blocks])
    symbol = b['guesses'][0] if b['guesses'] else None
    side = notch(thicken(page.ink), b, blocks) if NOTCHED & set(b['guesses']) else None
    return {**b, 'symbol': symbol, 'sure': 0, **({'side': side} if side else {})}


def reread(page, boxes, blocks):
    """What is in boxes whose place the player has given, after cutting one in two or making two into one."""
    dark, all = thicken(page.ink), [*boxes, *blocks]
    return [{**b, **_side(dark, b, all)} for b in read_boxes(page.ink, reader(), [(b['x'], b['y'], b['w'], b['h']) for b in boxes])]


def hull_around(page, blocks): return find_hull(page.ink, blocks)


def _upright(page):
    """Phones held flat over a page often save photos sideways. Picks the turn whose symbols read best."""
    best = None
    for quarters in range(4):
        p = page.turned(quarters)
        found = find_boxes(p.ink, reader())
        score = sum(b['w'] * b['h'] * b['sure'] for b in found) * (KEEP if quarters == 0 else 1)
        if best is None or score > best[0]: best = (score, p, found)
    return best[1], best[2]


def _blurry_areas(page, boxes):
    """Parts of the drawing that are clearly softer than a sharp photo would be, as page squares."""
    if not boxes: return []
    out = []
    g = cv2.cvtColor(page.flat, cv2.COLOR_BGR2GRAY).astype(np.float32)
    edge = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(g, cv2.CV_32F, 0, 1) / 8)
    dark = cv2.dilate((page.ink > .35).astype(np.uint8), np.ones((3, 3), np.uint8))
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


def add_closeup(page, img):
    """Pastes a close-up over the page: it is sharper than the first photo everywhere. The printed squares give scale and angle; the drawing gives the place.

    Returns (page, how many columns and rows were added at the left and the top)."""
    close = straighten(img, 16)
    q = 8                                                             # pixels per square while searching
    small = lambda ink: cv2.GaussianBlur(cv2.resize(ink, (ink.shape[1] * q // S, ink.shape[0] * q // S), interpolation=cv2.INTER_AREA), (0, 0), 1.2)
    H, W = page.ink.shape
    best = None
    for turn in range(4):
        c = close.turned(turn)
        t = small(c.ink); ph, pw = t.shape
        big = cv2.copyMakeBorder(small(page.ink), ph, ph, pw, pw, cv2.BORDER_CONSTANT)
        m = cv2.matchTemplate(big, t, cv2.TM_CCORR_NORMED)[::q, ::q]   # whole squares only
        _, v, _, (x, y) = cv2.minMaxLoc(np.nan_to_num(m, posinf=0, neginf=0))
        if best is None or v > best[0]: best = (v, c, x - pw // q, y - ph // q)
    match, c, dx, dy = best
    if match < 0.55: raise ScanError(NO_MATCH)
    on = cv2.erode(c.inside, np.ones((S // 2,) * 2, np.uint8), borderValue=0) > 0
    h, w = on.shape
    # A blurry edge may have been cut off the page, so let the page grow to hold the close-up.
    left, up = max(0, -dx) * S, max(0, -dy) * S
    right, down = max(0, dx * S + w - W), max(0, dy * S + h - H)
    to = np.s_[dy * S + up:dy * S + up + h, dx * S + left:dx * S + left + w]
    def merge(old, new):
        out = cv2.copyMakeBorder(old, up, down, left, right, cv2.BORDER_CONSTANT)
        out[to][on] = new[on]
        return out
    return type(page)(merge(page.flat, c.flat), merge(page.ink, c.ink), merge(page.inside, c.inside), page.step), (left // S, up // S)
