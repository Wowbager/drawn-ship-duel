"""Photo in, blocks out. This is the package's front door."""
import functools
import os

import cv2
import numpy as np

from .boxes import box_at, find_boxes, read_boxes, unread_boxes
from .errors import NO_BLOCKS, NO_GRID, NO_MATCH, NOT_THIS_SIZE, TOO_WIDE, ScanError
from .hull import filled, find_hull, notch, thicken
from .network import FILE, Closer, Network
from .page import straighten, ways_to_see
from .reader import Reader
from .shapes import NOTCHED, S, as_box
from .shifted import beside, between, drawn_at, straightened, unread_between, with_shifted

EXPLAINS = .4        # when the boxes explain less of the drawing than this, the squares are looked for once more
DOUBLE = .77         # the ship has squares of 2 by 2 when they explain at least this much of what single ones do. Ordinary ships stay below .7, double ones above .8
PLAIN = 1.1          # from here on there is no need to look any closer
UNSURE = .6, 1.5     # between these, the player can tell better
ODD = .05            # so little of the ship may be a wrongly read size when all others are even
MANY = 400           # printed squares
SURE = 0.8           # below this, the player is asked to check the block
KEEP = 1.12          # how much better another turn must read before the photo is turned
TIE = 1.2            # when upside down reads this nearly as well, the network says which it is
CLEARLY = 1.03
BLUR = 0.25          # sharp photos measure 0.33 and up, blurred ones 0.22 and down
SMALL = 30           # with fewer pixels per square in the photo, blocks may be missed


@functools.cache
def reader(): return Reader()


@functools.cache
def _network(): return Network() if os.path.exists(FILE) else None


def closer(page):
    """The reader for the last look at a page. It takes longer, so finding the right squares and turn is left to the other one."""
    return Closer(reader(), _network(), page) if _network() else reader()


def scan_photo(img):
    """Returns (page, result), with everything in squares of the ship."""
    page, found, maybe = _best_page(img)
    page, found = _closer_look(page, found, maybe)
    result = {**read_page(page, found), 'maybe': maybe}
    if len(result['blocks']) < 5 and len(result['unread']) > len(result['blocks']): raise ScanError(NO_GRID)
    return page, result


def _closer_look(page, found, maybe):
    """The page read once more by the better reader. When its squares may have the other size, or it reads nearly as well upside down, that is tried too."""
    if not _network(): return page, found
    amount = lambda boxes: sum(b['w'] * b['h'] * b['sure'] for b in boxes)
    look = lambda p: find_boxes(p.ship.ink, closer(p))
    now = look(page)
    if maybe:
        other = page.scaled(3 - page.scale); seen = look(other)
        one, two = (now, seen) if page.scale == 1 else (seen, now)
        if (4 * amount(two) >= DOUBLE * amount(one)) != (page.scale == 2): page, now, found = other, seen, seen
    over = page.turned(2)
    if amount(find_boxes(over.ship.ink, reader())) * TIE < amount(found): return page, now
    seen = look(over)
    return (over, seen) if amount(seen) > amount(now) * CLEARLY else (page, now)


def _best_page(img):
    """The straightened page, the right way up, its boxes, and whether the squares may have another size. When they explain little of the drawing, the squares may have been followed wrongly, so other ways are tried."""
    best, clear, trouble = None, 0, ScanError(NO_GRID)
    ways = ways_to_see(img)
    # Where a fine grid was followed over the whole picture, it is not a ship seen from too near.
    while clear < (EXPLAINS / 2 if best and best[0].ink.size > MANY * S * S else EXPLAINS):
        try: page = next(ways, None)
        except ScanError as e: trouble = e; break
        if page is None: break
        # Another look at the same squares: they were right, and there is just little to read.
        if best and abs(page.step / best[0].step - 1) < .05: break
        seen = _upright(page); now = _explained(*seen[:2])
        # The first way is the most exact one, so the others have to be clearly better.
        if best is None or now > clear * 1.25: best, clear = seen, now
    if best is None: raise trouble
    return best


def _explained(page, found):
    """How much of what the drawn lines enclose are boxes that were read, 0 to 1. Real ships have .4 and more, unless their hull is very wide."""
    return sum(b['w'] * b['h'] * b['sure'] for b in found) * S * S / max(1, int(filled(page.ship.ink, found).sum())) if found else 0


def read_page(page, found=None):
    if found is None: found = find_boxes(page.ship.ink, closer(page))
    if page.scale == 2: found = with_shifted(page, found, closer(page))
    if not found: raise ScanError(NO_BLOCKS)
    scale, page = page.scale, page.ship
    dark = thicken(page.ink)
    # First everything as it was drawn, then on whole squares. A page without boxes between the squares isn't touched by that.
    say = lambda b: {**{k: b[k] for k in ('x', 'y', 'w', 'h', 'symbol', 'sure', 'guesses')}, **_side(dark, b, found)}
    blocks = [say(b) for b in found]
    doubts = [{'now': [{k: b[k] for k in 'xywh'} for b in f['rival'][0]], 'or': [say(b) for b in f['rival'][1]]} for f in found if 'rival' in f]
    hull = find_hull(page.ink, [b for b in found if not between(b)] or straightened(page.ink, found, page.columns, page.rows))
    unread, blank = unread_boxes(page.ink, found, hull)
    if scale == 2: unread += unread_between(page.ink, [*found, *unread, *blank], hull)
    if any(between(b) for b in [*blocks, *unread]):
        all = straightened(page.ink, [*blocks, *unread, *blank], page.columns, page.rows); n, m = len(blocks), len(blocks) + len(unread)
        blocks, unread, blank = all[:n], all[n:m], all[m:]
    return {'blocks': blocks, 'doubts': doubts, 'blurry': _blurry_areas(page, blocks), 'unread': unread, 'blank': blank, 'scale': scale, 'small': page.step < SMALL}


def _side(dark, b, boxes):
    """Which way a weapon's notch points, if it has one."""
    if b['symbol'] not in NOTCHED: return {}
    side = notch(*beside(dark, b, boxes)) if any(between(o) for o in [b, *boxes]) and not any(v != int(v) for v in (b['w'], b['h'])) else notch(dark, b, boxes) if not between(b) else None
    return {'side': side} if side else {}


def tapped(page, x, y, blocks):
    """The box around a point the player says holds a block."""
    look, page = closer(page), page.ship
    b = box_at(page.ink, look, x, y, [as_box(o) for o in blocks])
    symbol = b['guesses'][0] if b['guesses'] else None
    side = notch(thicken(page.ink), b, blocks) if NOTCHED & set(b['guesses']) else None
    return {**b, 'symbol': symbol, 'sure': 0, **({'side': side} if side else {})}


def reread(page, boxes, blocks):
    """What is in boxes whose place the player has given, after cutting one in two or making two into one."""
    look, page = closer(page), page.ship
    dark, all = thicken(page.ink), [*boxes, *blocks]
    return [{**b, **_side(dark, b, all)} for b in read_boxes(page.ink, look, [(b['x'], b['y'], b['w'], b['h']) for b in boxes])]


def hull_around(page, blocks): return find_hull(page.ship.ink, blocks, drawn_at(page, blocks))


def rescaled(page, scale):
    """The player says how many printed squares make one of the ship."""
    page = page.scaled(scale)
    try: return page, read_page(page)
    except ScanError: raise ScanError(NOT_THIS_SIZE) from None


def _upright(page):
    """Phones held flat over a page often save photos sideways. Picks the turn whose symbols read best, and whether one square of the ship is one
    printed square or 2 by 2. Returns (page, boxes, whether that size is doubtful)."""
    two, _ = _best_turn(page.scaled(2))
    share = lambda one: 4 * two[0] / one[0] if one and two else 9 if two else 0
    # Double squares are quick to read, but single ones on such a page are not. When the first look is clear enough, the other turns are left out.
    one, dense = _best_turn(page, (two[3],)) if two else (None, None)
    if share(one) < PLAIN: one, dense = _best_turn(page)
    if not one and not two:
        if dense: raise dense
        return page, [], False
    # A ship whose boxes all have even sizes and places looks the same either way. Hardly any ship is like that by chance.
    _, p, found, _ = two if share(one) >= DOUBLE else one
    # The same goes for one with all sizes even and only some places not: that may be a ship of double squares with boxes between them.
    even = one and p.scale == 1 and sum(b['w'] * b['h'] for b in found if b['w'] % 2 or b['h'] % 2) <= ODD * sum(b['w'] * b['h'] for b in found)
    return p, found, bool(UNSURE[0] < share(one) < UNSURE[1] or even)


def _best_turn(page, turns=range(4)):
    """((score, page, boxes, quarter turns) or None, why there is none)."""
    best = why = None
    for quarters in turns:
        p = page.turned(quarters)
        try: found = find_boxes(p.ship.ink, reader())
        except ScanError as e: why = e; continue
        score = sum(b['w'] * b['h'] * b['sure'] for b in found) * (KEEP if quarters == 0 else 1)
        if found and (best is None or score > best[0]): best = (score, p, found, quarters)
    return best, why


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


LARGEST = 6000        # squares of a page with all its close-ups. One photo has at most 4000


def add_closeup(page, img):
    """Pastes a close-up over the page: it is sharper than the first photo everywhere. The printed squares give scale and angle; the drawing gives the place.

    Returns (page, how many squares of the ship were added at the left and the top)."""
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
    # Always by whole squares of the ship, so that its lines stay where they are.
    unit = S * page.scale
    whole = lambda n: -(-n // unit) * unit
    left, up = whole(max(0, -dx) * S), whole(max(0, -dy) * S)
    right, down = whole(max(0, dx * S + w - W)), whole(max(0, dy * S + h - H))
    if (W + left + right) * (H + up + down) > LARGEST * S * S: raise ScanError(TOO_WIDE)
    to = np.s_[dy * S + up:dy * S + up + h, dx * S + left:dx * S + left + w]
    def merge(old, new):
        out = cv2.copyMakeBorder(old, up, down, left, right, cv2.BORDER_CONSTANT)
        out[to][on] = new[on]
        return out
    return type(page)(merge(page.flat, c.flat), merge(page.ink, c.ink), merge(page.inside, c.inside), page.step, page.scale), (left // unit, up // unit)
