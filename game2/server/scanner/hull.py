"""Finds the outline of the ship, and the notches of weapons that fire sideways."""
import itertools

import cv2
import numpy as np

from .shapes import S, as_box, cells

ROUND = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(S * .3) | 1,) * 2)


def thicken(ink):
    """Pen lines a little wider than drawn, for `notch`."""
    return cv2.dilate((ink > .4).astype(np.uint8), np.ones((3, 3), np.uint8))


def notch(on, b, boxes=()):
    """The side with a little box sticking out of a weapon: 'left', 'right' or None. `on` comes from `thicken`."""
    W = on.shape[1]
    taken = set().union(*[cells(as_box(o)) for o in boxes]) if len(boxes) else set()       # no notch where another block touches
    best = (0, 0.0, 0.0)
    for side in (-1, 1):
        edge = (b['x'] + (b['w'] if side > 0 else 0)) * S
        top, low = b['y'] * S, (b['y'] + b['h']) * S
        reach = int(.85 * S)
        out = b['x'] + (b['w'] if side > 0 else -1)
        if edge + side * reach < 0 or edge + side * reach >= W: continue
        strip = on[top:low, edge:edge + reach] if side > 0 else on[top:low, edge - reach:edge][:, ::-1]
        for d in range(int(.18 * S), int(.68 * S)):
            line = cv2.morphologyEx(strip[:, d:d + 3].max(1)[:, None], cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8))[:, 0]
            cuts = np.flatnonzero(np.diff(np.r_[0, line, 0])).reshape(-1, 2)
            for a, z in cuts:
                long, mid = (z - a) / S, (a + z) / 2 / (low - top)
                if not (.35 < long < 1.4 and long < .85 * b['h'] and .2 < mid < .8): continue
                # A little slack: a notch may be drawn slightly over the line of the next square.
                if any((out, b['y'] + k) in taken for k in range(int((a + 4) / S), int((z - 5) / S) + 1)): continue
                # Both ends must lead straight back to the block, with nothing drawn above or below: a border that only bulges slopes back.
                half = np.s_[int(d * .55):d]
                ends = min(strip[max(0, e - 5):e + 6, half].max(0).mean() for e in (a, z))
                free = max(strip[max(0, a - 9):max(1, a - 4), half].mean(), strip[z + 4:z + 9, half].mean() if z + 5 < len(strip) else 1)
                # No barrel is longer than .68. Where lines go on beyond that at both ends of a short one, it is a shoulder of the hull or a line drawn twice.
                if long < .8 and min(strip[max(0, e - 6):e + 7, max(d + 5, int(.7 * S)):].max(0).mean() for e in (a, z)) > .5: continue
                score = ends * (1 - free) * (1 - abs(mid - .5)) + d * 1e-4
                if ends > .75 and free < .35 and score > best[2]: best = (side, d / S, score)
    return {-1: 'left', 1: 'right'}.get(best[0])


def filled(ink, boxes):
    """Everything the drawn lines enclose, with a blank square added around the page."""
    on = (ink > 0.35).astype(np.uint8)
    for b in boxes:
        for x, y in cells(as_box(b)): on[y * S:(y + 1) * S, x * S:(x + 1) * S] = 1
    fill = np.zeros((on.shape[0] + 2 * S, on.shape[1] + 2 * S), np.uint8)
    on = cv2.morphologyEx(cv2.copyMakeBorder(on, S, S, S, S, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, ROUND)
    cs, _ = cv2.findContours(on, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(fill, cs, -1, 1, -1)
    return cv2.morphologyEx(fill, cv2.MORPH_OPEN, ROUND)       # stray pen tails


# ---- the outline ----
# Where a box is at the edge of the ship, its side is the hull, and that lies exactly on the squares, however crooked it was drawn. Only the lines that
# leave the boxes are followed as they were drawn. All lengths are in squares.

BESIDE = .24         # pen this near to a side of a box is that side
FAR_OFF = .42        # and so is pen up to here, unless another line runs between the two
APART = .08          # paper between two lines
LOOSE = .11          # how far a drawn line may stray from a straight one
CORNER = .34         # a line that ends this near to the corner of a box starts there
LEVEL = .11          # a line that climbs less than this per square was meant to be level
HALF = .13           # a level line this near to a half square was meant to be on it
TIP = 1.4            # how far a tip may reach beyond the paper it encloses: between two lines that meet at a small angle there is only pen
SHORT = .36          # a corner is rounded by less than this
SPECK = .015         # paper between two strokes of one line
DENT = .6            # a slanted dent with a narrower mouth is the gap between two strokes of one line
SLIVER = .13         # thinner than this is no part of the ship
GAP = .8             # how wide a gap in the drawn hull may be
LOST = .4           # so much of a line has to go around nothing before gaps are looked for
MANY = 40            # gaps to try at most

CROSS = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
disc = lambda d: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(S * d) | 1,) * 2)


def _solid(boxes, shape):
    out = np.zeros(shape, np.uint8)
    for b in boxes:
        for x, y in cells(as_box(b)): out[(y + 1) * S:(y + 2) * S, (x + 1) * S:(x + 2) * S] = 1
    return out


def _pen_width(on):
    """How wide a usual line is, in pixels."""
    d = cv2.distanceTransform(on, cv2.DIST_L2, 5); ridge = d[(d > 0) & (d >= cv2.dilate(d, np.ones((3, 3), np.uint8)))]
    return 2 * float(np.median(ridge)) if len(ridge) else 3.


def _filled_in(on):
    """Lines with everything they go around."""
    cs, _ = cv2.findContours(on, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); out = np.zeros_like(on); cv2.drawContours(out, cs, -1, 1, -1)
    return out


def _thinned(on):
    """Lines one pixel wide (Zhang and Suen)."""
    a = np.pad(on, 1)
    while True:
        gone = 0
        for first in (True, False):
            n = [np.roll(a, s, (0, 1)) for s in ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))]     # from the top, clockwise
            count = sum(n); turns = sum((n[i] == 0) & (n[(i + 1) % 8] == 1) for i in range(8)); u, r, d, l = n[::2]
            free = (u & r & d) | (r & d & l) if first else (u & r & l) | (u & d & l)
            drop = (a == 1) & (count >= 2) & (count <= 6) & (turns == 1) & (free == 0); a[drop] = 0; gone += int(drop.sum())
        if not gone: return a[1:-1, 1:-1]


def _joined(on, solid):
    """The pen lines with the gaps closed that make a hull go around nothing. Ends that lie near each other are joined, or else an end and the line it leads to.
    Only where a lost line needs it: a gap between two parts of a ship is meant."""
    wide = _pen_width(on)
    def lost(on):
        """How long the lines are that go around nothing."""
        shut = cv2.morphologyEx(on | solid, cv2.MORPH_CLOSE, ROUND); cs, _ = cv2.findContours(shut, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        whole = np.zeros_like(on); cv2.drawContours(whole, cs, -1, 1, -1); whole = cv2.morphologyEx(whole, cv2.MORPH_OPEN, disc(.35))
        return int((on & (1 - cv2.dilate(whole, disc(.3)))).sum()) / wide / S
    now = lost(on)
    if now < LOST: return on
    thin = _thinned(on); near = cv2.filter2D(thin, cv2.CV_8U, np.ones((3, 3), np.uint8), borderType=cv2.BORDER_CONSTANT)
    ends = np.argwhere((thin == 1) & (near == 2) & (cv2.erode(solid, disc(.4)) == 0)).astype(float); pen = np.argwhere(thin == 1).astype(float); far = lambda a, b: np.hypot(*(a - b).T)
    def ahead(e):
        """Where a line would meet other pen if it went on."""
        own = pen[far(pen, e) < .35 * S]; way = e - own.mean(0); to = pen - e; d = far(pen, e)
        fine = (d > .1 * S) & (d < GAP * S) & (to @ way > .8 * d * np.hypot(*way))
        return pen[fine][d[fine].argmin()] if fine.any() else None
    def bridged(on, pairs):
        out = on.copy()
        for a, b in pairs: cv2.line(out, (int(a[1]), int(a[0])), (int(b[1]), int(b[0])), 1, max(2, round(wide)))
        return out
    pairs = [(a, b) for a, b in itertools.combinations(ends, 2) if far(a, b) < GAP * S]
    for some in (pairs, [(e, x) for e in ends for x in [ahead(e)] if x is not None]):
        if now < LOST or not some: continue
        some = sorted(some, key=lambda p: -far(*p))[-MANY:]; least = lost(bridged(on, some))
        if now - least < LOST: continue
        # The longest go first, as long as no line is lost by that.
        for p in list(some):
            rest = [o for o in some if o is not p]
            if lost(bridged(on, rest)) < least + LOST / 2: some = rest
        on = bridged(on, some); now = lost(on)
    return on


def _left_behind(ship, was, solid):
    """The hull after boxes went to their new places. Where a box was the edge, the edge goes along; a place it left inside the ship is hull."""
    out, empty = ship & (1 - was) | solid, was & (1 - solid)
    def between(a, e):
        """Where a row of empty places has ship at both ends."""
        at = np.arange(a.shape[1])[None]; end = a.shape[1] - 1; rows = np.arange(a.shape[0])[:, None]
        before = np.maximum.accumulate(np.where(e > 0, 0, at), 1); after = end - np.maximum.accumulate(np.where(e > 0, 0, at[:, ::-1])[:, ::-1], 1)[:, ::-1]
        return e & a[rows, before] & a[rows, after]
    while True:
        more = between(out, empty) | between(out.T, empty.T).T
        if not more.any(): return out
        out, empty = out | more, empty & (1 - more)


def _enclosed(on, solid):
    """The ship as it was drawn: the paper that lines enclose, and as much of the lines as goes around it. The tails of lines enclose nothing."""
    shut = cv2.morphologyEx(on | solid, cv2.MORPH_CLOSE, ROUND)              # lines that nearly meet
    cs, _ = cv2.findContours(shut, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    inside = np.zeros_like(on); cv2.drawContours(inside, cs, -1, 1, -1)
    # Closing the gaps also filled every corner a little. Take back what can be reached from outside without crossing a line.
    free, out = ((shut > 0) & ((on | solid) == 0)).astype(np.uint8), 1 - inside
    for _ in range(int(.6 * S)): out |= cv2.dilate(out, CROSS) & free
    # A narrow gap, beside the start of a line or between two strokes of one, is no way in.
    inside &= 1 - cv2.morphologyEx(out, cv2.MORPH_OPEN, disc(.16))
    paper = ((inside > 0) & (on == 0)).astype(np.uint8); _, label, stats, _ = cv2.connectedComponentsWithStats(paper, connectivity=4)
    paper[stats[:, 4][label] < SPECK * S * S] = 0; paper |= solid
    # Where two lines come together there is no paper left between them, but more pen than one line has.
    thick = cv2.morphologyEx(inside & on, cv2.MORPH_OPEN, disc(1.4 * _pen_width(on) / S))
    ship = (cv2.dilate(paper, disc(.26)) | thick) & inside
    # Down to the middle of the pen line.
    return cv2.erode(ship, disc(.09)) | solid


def _without_sides(ship, on, solid):
    """Takes away what sticks out of a box only because its side was drawn beside the squares."""
    out, near, far, gap, pad = ship.copy(), int(BESIDE * S), int(FAR_OFF * S), max(2, int(APART * S)), int(.3 * S)
    for turn in range(4):
        # Always the right sides; the page turns instead.
        o, s, b, p = (np.rot90(a, turn) for a in (out, ship, solid, on))
        ys, xs = np.nonzero((b[:, :-1] > 0) & (b[:, 1:] == 0))
        keep = (xs + far + 2 < b.shape[1]) & (xs >= pad); ys, xs = ys[keep], xs[keep]
        if not len(ys): continue
        ahead = xs[:, None] + 1 + np.arange(far + 1)
        run = s[ys[:, None], ahead] == 0; reach = np.where(run.any(1), run.argmax(1), far + 1)
        # A second line further out, with paper between, is the hull going past the box.
        band = p[ys[:, None], xs[:, None] - pad // 2 + np.arange(pad // 2 + far + 1)] > 0
        two = np.zeros(len(ys), bool)
        for i in range(len(ys)):
            line = band[i, :pad // 2 + reach[i]]; at = np.flatnonzero(line)
            two[i] = len(at) > 1 and np.diff(at).max() > gap
        stays = ~((reach <= near) | ((reach <= far) & ~two))
        # A slanted line comes nearer and nearer to the box. All of that wedge is hull, up to the corner where they meet.
        order = np.lexsort((ys, xs)); ys, xs, reach, stays = ys[order], xs[order], reach[order], stays[order]
        for step in (1, -1):
            low = {}                                     # the nearest the line has come, and how many pixels ago
            for i in range(len(ys))[::step]:
                j = i - step
                if not 0 <= j < len(ys) or xs[i] != xs[j] or abs(ys[i] - ys[j]) != 1 or not stays[j] or stays[i]: continue
                nearest, since = low.get(j, (reach[j], 0)); now = (reach[i], 0) if reach[i] < nearest else (nearest, since + 1)
                if 1 < reach[i] and reach[j] - 5 <= reach[i] <= nearest + 1 and now[1] < 12: stays[i], low[i] = True, now
        # A line that comes very near and leaves again was one line all the way.
        ends = np.flatnonzero(np.r_[True, (np.diff(xs) != 0) | (np.diff(ys) != 1) | (np.diff(stays.astype(int)) != 0), True])
        for a, z in zip(ends, ends[1:]):
            if not stays[a] and 0 < a and z < len(ys) and xs[a - 1] == xs[z] and ys[z] - ys[a - 1] == z - a + 1 and stays[a - 1] and stays[z] and z - a < S and reach[a:z].min() > near: stays[a:z] = True
        for y, x, r, t in zip(ys, xs, reach, stays):
            if not t: o[y, x + 1:x + 1 + r] = 0
    # What is left at the corners of boxes is too small to be anything.
    rest = (out & (1 - solid)).astype(np.uint8); n, label, stats, _ = cv2.connectedComponentsWithStats(rest, connectivity=4)
    if n > 1:
        depth = cv2.distanceTransform(cv2.copyMakeBorder(rest, 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[1:-1, 1:-1]
        deep = np.zeros(n); np.maximum.at(deep, label.ravel(), depth.ravel())
        # So near to a box, and so small, it can only be the end of a side.
        away = cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5); reach = np.zeros(n); np.maximum.at(reach, label.ravel(), away.ravel())
        drop = (deep < SLIVER * S) | (stats[:, 4] < .05 * S * S) | (reach < FAR_OFF * S) & (stats[:, 4] < .12 * S * S); drop[0] = False; rest[drop[label]] = 0
    # Slits between two strokes of one line.
    return cv2.morphologyEx(rest | solid, cv2.MORPH_CLOSE, disc(.22))


def _fit(p):
    """The straight line through points: (a point on it, its direction)."""
    m = p.mean(0); d = np.linalg.svd(p - m, full_matrices=False)[2][0]
    return m, d if d @ (p[-1] - p[0]) >= 0 else -d


def _level(line):
    """A nearly level or upright line made exactly so, on a half square where it was near one."""
    m, d = line
    for k in (0, 1):
        if abs(d[1 - k]) < LEVEL * abs(d[k]):
            d = np.zeros(2); d[k] = 1.; v = round(m[1 - k] * 2) / 2; m = m.copy()
            if abs(v - m[1 - k]) < HALF: m[1 - k] = v
            return m, d
    return line


def _cross(a, b):
    (p, d), (q, e) = a, b; n = d[0] * e[1] - d[1] * e[0]
    return None if abs(n) < .1 else p + d * (((q - p)[0] * e[1] - (q - p)[1] * e[0]) / n)


def _straight(points, ends, pen):
    """A drawn line as few straight ones. `ends`: for its two ends, a function that puts a line's end on the box it comes from, or None for a line that goes around. `pen`: where there is any."""
    p = np.asarray(points, np.float64); closed = ends is None
    q = cv2.approxPolyDP((p * 256).astype(np.int32)[:, None], LOOSE * 256, closed)[:, 0] / 256
    if closed and len(q) < 3: return []
    at = [int(np.argmin(np.hypot(*(p - v).T))) for v in q]
    if not closed: at[0], at[-1] = 0, len(p) - 1
    pairs = list(zip(at, [*at[1:], at[0]] if closed else at[1:])); bits = []
    for a, b in pairs:
        part = p[a:b + 1] if b > a else np.vstack([p[a:], p[:b + 1]]); long = np.hypot(*(part[-1] - part[0]))
        cut = min(len(part) // 5, int(.2 * S)); mid = part[cut:len(part) - cut] if len(part) - 2 * cut > 3 else part
        bits.append((_level(_fit(mid)) if len(mid) > 2 and long > .2 else None, part[0], part[-1], long))
    # Pen rounds every corner, and most of all a sharp tip. Such short bits go when the lines around them meet where there is pen.
    again = True
    while again:
        again, n = False, len(bits); small = [b[3] <= SHORT for b in bits]
        for many, i in itertools.product((3, 2, 1), range(n)):
            if n - many < (3 if closed else 2) or not closed and (i == 0 or i + many >= n): continue
            mid = [(i + k) % n for k in range(many)]; a, b = bits[i - 1], bits[(i + many) % n]
            if not all(small[k] for k in mid) or a[0] is None or b[0] is None or min(a[3], b[3]) < max(bits[k][3] for k in mid) or np.hypot(*(a[2] - b[1])) > SHORT: continue
            x, middle = _cross(a[0], b[0]), (a[2] + b[1]) / 2
            if x is None or np.hypot(*(x - middle)) > (TIP if a[0][1] @ b[0][1] < -.3 else SHORT): continue
            x = _inked(middle, x, pen); bits[i - 1], bits[(i + many) % n] = (a[0], a[1], x, a[3]), (b[0], x, b[2], b[3])
            bits = [t for k, t in enumerate(bits) if k not in mid]; again = True; break
    if not closed:
        # The same at a box: when a line stops just before it, the outline slips through the gap a little.
        for first, k, m in ((0, 1, 0), (-1, -2, 1)):
            if len(bits) > 1 and bits[first][3] <= SHORT and bits[k][0] is not None and bits[k][3] > bits[first][3] and ends[m](bits[k][0], True) is not None: del bits[first]
    def meet(a, b):
        """Where two lines meet, if that is near the corner that was seen."""
        if a[0] is None or b[0] is None: return b[1]
        x = _cross(a[0], b[0])
        if x is None: return b[1]
        return _inked(b[1], x, pen) if np.hypot(*(x - b[1])) < (TIP if a[0][1] @ b[0][1] < -.3 else SHORT) else b[1]
    if closed: return [meet(bits[i - 1], bits[i]) for i in range(len(bits))]
    return [ends[0](bits[0][0]), *[meet(a, b) for a, b in zip(bits, bits[1:])], ends[1](bits[-1][0])]


def _inked(a, b, pen):
    """The place furthest from a on the way to b that still is near pen."""
    n = max(1, int(np.hypot(*(b - a)) * S)); H, W = pen.shape
    for k in range(n, 0, -1):
        x = a + (b - a) * k / n; i, j = int(x[0] * S), int(x[1] * S)
        if 0 <= i < W and 0 <= j < H and pen[j, i]: return x
    return a


def _outline(c, solid, pen):
    """The corners of one outline. `c`: its pixels one after another; `solid`: where the boxes are."""
    n, on = len(c), solid[c[:, 1], c[:, 0]] > 0
    xy = c / S
    def place(i):
        """A pixel at the side of a box, exactly on that side."""
        return np.array([round(v * 2) / 2 if abs(v * 2 - round(v * 2)) < 4 / S else v for v in ((c[i] + .5) / S)])
    # Short looks at a box in the middle of a drawn line, or the other way round, are only wobbles.
    def runs(on):
        start = np.flatnonzero(on != np.roll(on, 1))
        return [(int(a), int(b)) for a, b in zip(start, [*start[1:], start[0] + n])] if len(start) else []
    for value, least in ((False, .16), (True, .16)):
        for a, b in runs(on):
            if on[a] == value and b - a < least * S: on[np.arange(a, b) % n] = not value
    all = runs(on)
    if not all: return _boxes_only(c, solid) if on.all() else _straight(xy + .5 / S, None, pen)
    def end(i, line, only=False):
        """The end of a drawn line on the box it touches. `only`: None when the line doesn't lead there."""
        here = place(i); on_side = [k for k in (0, 1) if abs(here[k] - round(here[k])) < 1e-6]
        if line is not None and on_side:
            m, d = line; found = []
            for k in on_side:
                if abs(d[k]) > .17: x = m + d * ((here[k] - m[k]) / d[k]); found.append((float(np.hypot(*(x - here))), x))
            if found and min(f[0] for f in found) < .4: here = min(found, key=lambda f: f[0])[1]; only = False
        if only: return None
        return np.round(here) if np.hypot(*(here - np.round(here))) < CORNER else here
    out = []
    for a, b in all:
        take = np.arange(a, b) % n
        if on[a]: out += _sides(np.array([place(i) for i in take]))
        else:
            before, after = (a - 1) % n, b % n
            out += _straight((c[take] + .5) / S, (lambda l, only=False: end(before, l, only), lambda l, only=False: end(after, l, only)), pen)
    return out


def _sides(p):
    """The corners between the first and the last of points that go along boxes."""
    out = []
    for i in range(1, len(p) - 1):
        if all(abs(v - round(v)) < 1e-6 for v in p[i]) and (not out or (out[-1] != p[i]).any()): out.append(p[i])
    # Several squares of one side need no corner between them.
    return out


def _boxes_only(c, solid): return _sides(np.array([[round(v) if abs(v - round(v)) < 2.1 / S else v for v in ((q + .5) / S)] for q in np.vstack([c, c[:2]])]))


def _tidy(p):
    """Without corners that aren't any."""
    p = [tuple(round(float(v), 2) + 0. for v in q) for q in p]; again = True
    while again and len(p) > 3:
        again = False
        for i in range(len(p)):
            a, b, c = np.array(p[i - 1]), np.array(p[i]), np.array(p[(i + 1) % len(p)]); u, v = b - a, c - b; long = np.hypot(*(c - a))
            off = abs(u[0] * v[1] - u[1] * v[0]) / long if long > 1e-9 else 0 if min(np.hypot(*u), np.hypot(*v)) < .06 else 1
            if off < .03 and (u @ v >= 0 or min(np.hypot(*u), np.hypot(*v)) < .06) or np.hypot(*u) < .06: del p[i]; again = True; break
    return p


def _uncrossed(p):
    """Without the little loops that arise where lines nearly touch."""
    again = True
    while again and len(p) > 3:
        again, n = False, len(p)
        for i, j in itertools.combinations(range(n), 2):
            if j - i < 2 or (i == 0 and j == n - 1): continue
            a, b, c, d = (np.array(p[k % n]) for k in (i, i + 1, j, j + 1)); u, v = b - a, d - c; m = u[0] * v[1] - u[1] * v[0]
            if abs(m) < 1e-9: continue
            t, w = ((c - a)[0] * v[1] - (c - a)[1] * v[0]) / m, ((c - a)[0] * u[1] - (c - a)[1] * u[0]) / m
            if not (1e-6 < t < 1 - 1e-6 and 1e-6 < w < 1 - 1e-6): continue
            x = tuple(round(float(q), 2) for q in a + u * t); one, two = [*p[:i + 1], x, *p[j + 1:]], [x, *p[i + 1:j + 1]]
            size = lambda q: abs(cv2.contourArea(np.float32(q))) if len(q) > 2 else 0
            p = max(one, two, key=size); again = True; break
    return p


def _undented(p):
    """Without the dents between two strokes of a line that was drawn twice. Those that follow the squares were meant."""
    way = np.sign(cv2.contourArea(np.float32(p), oriented=True)); again = True
    while again and len(p) > 4:
        again = False
        for i in range(len(p)):
            a, b, c = np.array(p[i - 1]), np.array(p[i]), np.array(p[(i + 1) % len(p)]); u, v = b - a, c - b
            if (u[0] * v[1] - u[1] * v[0]) * way < 0 and np.hypot(*(c - a)) < DENT and min(*abs(u), *abs(v)) > .05: del p[i]; again = True; break
    return p


def find_hull(ink, boxes, drawn=None):
    """Outlines around everything drawn that holds a box, in page squares. Doodles beside the ship are dropped.
    `drawn`: where the boxes were drawn, (x, y) for each, when some were put on whole squares from half ones."""
    if not boxes: return []
    on = cv2.copyMakeBorder((ink > .35).astype(np.uint8), S, S, S, S, cv2.BORDER_CONSTANT); solid = _solid(boxes, on.shape)
    if drawn and any(d != (b['x'], b['y']) for d, b in zip(drawn, boxes)):
        # Followed where the boxes were drawn. What is hull and not box stays there, and the boxes go to their new places.
        was = np.zeros_like(solid)
        for (x, y), b in zip(drawn, boxes): was[int((y + 1) * S):int((y + 1 + b['h']) * S), int((x + 1) * S):int((x + 1 + b['w']) * S)] = 1
        on = _joined(on, was); ship = _left_behind(_without_sides(_enclosed(on, was), on, was), was, solid)
    else: on = _joined(on, solid); ship = _without_sides(_enclosed(on, solid), on, solid)
    pen = cv2.dilate(on | solid, disc(.2)); cs, _ = cv2.findContours(ship, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); out = []
    for c in cs:
        inside = [b for b in boxes for x, y in [max(cells(as_box(b)))] if cv2.pointPolygonTest(c, (float((x + 1.5) * S), float((y + 1.5) * S)), False) >= 0]
        if not inside: continue
        p = _tidy([q - 1 for q in _outline(c[:, 0], solid, pen)])
        p = _tidy(_undented(_uncrossed(p)))
        if len(p) >= 3: out.append([list(q) for q in p])
    return out
