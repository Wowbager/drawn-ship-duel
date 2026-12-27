"""Finds the drawn boxes, their symbols and the hull on a straightened page."""
import cv2
import numpy as np

from page import S
from shapes import SHAPES, block_box, border, cells, overlap as _overlap

REACH = 0.3        # how far, in squares, a drawn border may stray from its grid line
MAX_SIDE = 5
CLEAR = .75             # a symbol read this surely needs no help from the other side of the ship
ROUND = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(S * .3) | 1,) * 2)


def edges(ink):
    """How much of each grid edge has pen near it. Returns (horizontal[j][i], vertical[j][i]), 0 to 1."""
    H, W = ink.shape[0] // S, ink.shape[1] // S
    on = (ink > 0.35).astype(np.uint8)
    r = int(REACH * S)
    thick_v = cv2.dilate(on, np.ones((2 * r + 1, 1), np.uint8))
    thick_h = cv2.dilate(on, np.ones((1, 2 * r + 1), np.uint8))
    hor = np.zeros((H + 1, W), np.float32); ver = np.zeros((H, W + 1), np.float32)
    for j in range(H + 1):
        hor[j] = thick_v[min(j * S, H * S - 1)].reshape(W, S).mean(1)
    for i in range(W + 1):
        ver[:, i] = thick_h[:, min(i * S, W * S - 1)].reshape(H, S).mean(1)
    return hor, ver


def border_scores(ink, low=0.45, mean=0.66):
    """All boxes on the grid that have pen along most of every side: [((x, y, w, h), score)]."""
    hor, ver = edges(ink)
    H, W = ver.shape[0], hor.shape[1]
    ch = np.pad(np.cumsum(hor, 1), ((0, 0), (1, 0))); cv = np.pad(np.cumsum(ver, 0), ((1, 0), (0, 0)))
    out = []
    for w in range(1, MAX_SIDE + 1):
        for h in range(1, MAX_SIDE + 1):
            if W < w or H < h or max(w, h) > 4 * min(w, h): continue
            hs = (ch[:, w:] - ch[:, :-w]) / w           # [j][x]
            vs = (cv[h:] - cv[:-h]) / h                 # [y][i]
            four = np.stack([hs[:H - h + 1, :], hs[h:, :], vs[:, :W - w + 1], vs[:, w:]])
            m, lo = four.mean(0), four.min(0)
            for y, x in zip(*np.nonzero((m > mean) & (lo > low))):
                out.append(((int(x), int(y), w, h), float(m[y, x])))
    for name, rows in SHAPES.items():
        w, h = len(rows[0]), len(rows)
        if W < w or H < h: continue
        part = lambda e: (hor if e[0] else ver)[e[1]:e[1] + H - h + 1, e[2]:e[2] + W - w + 1]
        runs, inner = border(name)
        sides = np.stack([np.mean([part(e) for e in r], 0) for r in runs]); n = np.array([len(r) for r in runs])[:, None, None]
        m, lo = (sides * n).sum(0) / n.sum(), sides.min(0)
        # Lines inside mean it is several blocks. A symbol's own dots and strokes also touch those lines, so only full ones count.
        cut = np.mean([part(e) for e in inner], 0)
        for y, x in zip(*np.nonzero((m > mean + .06) & (lo > low) & (cut < .92))):
            out.append(((int(x), int(y), w, h, name), float(m[y, x])))
    return out


def pack(rects, weights, budget=20000):
    """The set of boxes that do not overlap and together have the most weight."""
    n = len(rects)
    clash = [{j for j in range(n) if j != i and _overlap(rects[i], rects[j])} for i in range(n)]
    left, chosen = set(range(n)), []
    while left:                                      # one connected group at a time
        group, todo = set(), [left.pop()]
        while todo:
            i = todo.pop(); group.add(i)
            for j in clash[i] & left: left.discard(j); todo.append(j)
        best = [[], 0.0]; steps = [0]
        def go(rest, picked, got):
            steps[0] += 1
            if got > best[1]: best[0], best[1] = picked, got
            if not rest or steps[0] > budget: return
            # Bound: each square can only be paid for once.
            pay = {}
            for i in rest:
                squares = cells(rects[i]); v = weights[i] / len(squares)
                for c in squares: pay[c] = max(pay.get(c, 0), v)
            if got + sum(pay.values()) <= best[1] + 1e-9: return
            i = max(rest, key=lambda k: weights[k] - 0.3 * sum(weights[c] for c in clash[k] & rest))
            go(rest - clash[i] - {i}, picked + [i], got + weights[i])
            if clash[i] & rest: go(rest - {i}, picked, got)
        go(frozenset(group), [], 0.0)
        chosen += best[0]
    return chosen


def mirror_axis(boxes):
    """Twice the x of the line the ship is mirrored in, or None when it is not clearly mirrored."""
    have = {(b['x'], b['y'], b['w'], b['h']) for b in boxes}
    votes = {}
    for x, y, w, h in have:
        for x2, y2, w2, h2 in have:
            if (y, w, h) == (y2, w2, h2): votes[x + x2 + w] = votes.get(x + x2 + w, 0) + 1
    if not votes: return None
    axis = max(votes, key=votes.get)
    return axis if votes[axis] >= max(6, 0.6 * len(have)) else None


def find_boxes(ink, reader):
    """Returns [{x, y, w, h, kind, sure, other}] in page squares."""
    found = border_scores(ink)
    p = reader(ink, [r for r, _ in found])
    boxes = _choose(found, p)
    axis = mirror_axis(boxes)
    if axis is not None:
        # Most ships are mirrored. A box that is hard to read may have a clear twin on the other side.
        place = {r: i for i, (r, _) in enumerate(found)}
        q = p.copy()
        for i, (r, _) in enumerate(found):
            # The twin only helps with doubts: ships need not be mirrored block for block, and a step shape has no mirrored twin.
            if p[i][1:].max() > CLEAR or (len(r) > 4 and r[4] == 'step'): continue
            j = place.get((axis - r[0] - r[2], *r[1:]))
            if j is not None and j != i:
                q[i] = p[i] * p[j] ** 0.7
                q[i] /= q[i].sum()
        boxes = _choose(found, q)
    return boxes


def _choose(found, p):
    from symbols import KINDS
    rects, weights, info = [], [], []
    for (r, border), q in zip(found, p):
        k = int(q[1:].argmax()) + 1
        good = (1 - q[0]) * min(1, (border - 0.4) / 0.5)
        if good < 0.45 or q[k] < 0.3: continue
        rects.append(r); weights.append(len(cells(r)) * (good - 0.4))
        second = int(np.argsort(q)[-2])
        # Rockets (M) and engines look alike when drawn in a hurry, so ask the player unless there is no doubt.
        doubt = .8 if {KINDS[k], KINDS[second]} == {'M', 'arch'} and q[k] < .97 else 1
        info.append(dict(x=r[0], y=r[1], w=r[2], h=r[3], shape=r[4] if len(r) > 4 else None, kind=KINDS[k], sure=round(float(q[k] * min(1, border / 0.85) * doubt), 3), other=KINDS[second]))
    out = [info[i] for i in pack(rects, weights)]
    return sorted(out, key=lambda b: (b['y'], b['x']))


def _box(b):
    """A found box or a finished block as a tuple."""
    return (b['x'], b['y'], b['w'], b['h'], b['shape']) if b.get('shape') else block_box(b)


def notch(ink, b, boxes=()):
    """Looks for the little box on the left or right side of a gun. Returns (-1 left, 1 right or 0 none, how far it sticks out)."""
    W = ink.shape[1]
    on = cv2.dilate((ink > .4).astype(np.uint8), np.ones((3, 3), np.uint8))
    taken = set().union(*[cells(_box(o)) for o in boxes]) if len(boxes) else set()       # no notch where another block touches
    best = (0, 0.0, 0.0)
    for side in (-1, 1):
        edge = (b['x'] + (b['w'] if side > 0 else 0)) * S
        top, low = b['y'] * S, (b['y'] + b['h']) * S
        reach = int(.85 * S)
        out, mid = b['x'] + (b['w'] if side > 0 else -1), b['y'] + b['h'] / 2
        if {(out, int(mid)), (out, int(mid - .01))} & taken: continue
        if edge + side * reach < 0 or edge + side * reach >= W: continue
        strip = on[top:low, edge:edge + reach] if side > 0 else on[top:low, edge - reach:edge][:, ::-1]
        for d in range(int(.18 * S), int(.68 * S)):
            line = cv2.morphologyEx(strip[:, d:d + 3].max(1)[:, None], cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8))[:, 0]
            cuts = np.flatnonzero(np.diff(np.r_[0, line, 0])).reshape(-1, 2)
            for a, z in cuts:
                long, mid = (z - a) / S, (a + z) / 2 / (low - top)
                if not (.35 < long < 1.4 and long < .85 * b['h'] and .2 < mid < .8): continue
                # Both ends must lead straight back to the block, with nothing drawn above or below: a border that only bulges slopes back.
                half = np.s_[int(d * .55):d]
                ends = min(strip[max(0, e - 5):e + 6, half].max(0).mean() for e in (a, z))
                free = max(strip[max(0, a - 9):max(1, a - 4), half].mean(), strip[z + 4:z + 9, half].mean() if z + 5 < len(strip) else 1)
                score = ends * (1 - free) * (1 - abs(mid - .5)) + d * 1e-4
                if ends > .75 and free < .35 and score > best[2]: best = (side, d / S, score)
        if best[0] == side:                      # the outside of the stroke
            m = strip[int((low - top) * .2):int((low - top) * .8)]; d = int(best[1] * S)
            while d + 1 < reach and m[:, d + 1].sum() > .25 * S: d += 1
            best = (side, d / S, best[2])
    return best[:2]


def covered(ink, b, boxes):
    """Is there hull in front of the notch? Then the gun would shoot its own ship."""
    side, depth = notch(ink, b, boxes)
    if not side: return False
    x, y = b['x'] + (b['w'] + depth + .16 if side > 0 else -depth - .16), b['y'] + b['h'] / 2
    return bool(_filled(ink, boxes)[int((y + 1) * S), int((x + 1) * S)])


def _filled(ink, boxes):
    """Everything the drawn lines enclose, with a blank square added around the page."""
    on = (ink > 0.35).astype(np.uint8)
    for b in boxes:
        for x, y in cells(_box(b)): on[y * S:(y + 1) * S, x * S:(x + 1) * S] = 1
    fill = np.zeros((on.shape[0] + 2 * S, on.shape[1] + 2 * S), np.uint8)
    on = cv2.morphologyEx(cv2.copyMakeBorder(on, S, S, S, S, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, ROUND)
    cs, _ = cv2.findContours(on, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(fill, cs, -1, 1, -1)
    return cv2.morphologyEx(fill, cv2.MORPH_OPEN, ROUND)       # stray pen tails


def find_hull(ink, boxes):
    """Outlines around everything drawn that holds a box, in page squares. Doodles beside the ship are dropped."""
    if not boxes: return []
    fill = _filled(ink, boxes)
    out = []
    cs, _ = cv2.findContours(fill, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for c in cs:
        inside = [b for b in boxes for x, y in [max(cells(_box(b)))] if cv2.pointPolygonTest(c, (float((x + 1.5) * S), float((y + 1.5) * S)), False) >= 0]
        if not inside: continue
        p = cv2.approxPolyDP(c, S * 0.16, True)[:, 0] / S - 1
        out.append([[round(float(x) * 4) / 4, round(float(y) * 4) / 4] for x, y in p])
    clean = []
    for p in out:
        q = [a for a, b in zip(p, p[1:] + p[:1]) if a != b]
        if len(q) >= 3: clean.append(q)
    return clean


def unread_boxes(ink, boxes, hull):
    """Closed boxes on the ship with something drawn inside that could not be read. The player is asked what they are."""
    on = (ink > 0.5).astype(np.uint8)
    taken = [_box(b) for b in boxes]
    outline = [np.array(p, np.float32) for p in hull]
    out = []
    for r, border in sorted(border_scores(ink, 0.7, 0.88), key=lambda f: (f[0][2] * f[0][3], -f[1])):
        if len(r) > 4: continue
        x, y, w, h = r
        if any(_overlap(r, t) for t in taken): continue
        if not any(cv2.pointPolygonTest(p, (x + w / 2, y + h / 2), False) >= 0 for p in outline): continue
        m = int(.33 * S)
        if on[y * S + m:(y + h) * S - m, x * S + m:(x + w) * S - m].mean() < 0.03: continue
        taken.append(r); out.append(dict(x=x, y=y, w=w, h=h))
    return out


def box_at(ink, reader, x, y, taken):
    """The drawn box around a tapped point, with a guess at its symbol. The player says a block is here, so weak borders count too."""
    from symbols import KINDS
    free = lambda r: r[0] >= 0 and r[1] >= 0 and not any(_overlap(r, t) for t in taken)
    near = [(r, b) for r, b in border_scores(ink, .12, .5) if (int(x), int(y)) in cells(r) and free(r)]
    if near:
        p = reader(ink, [r for r, _ in near])
        i = max(range(len(near)), key=lambda i: near[i][1] ** 3 * (.15 + 1 - p[i][0]))
        q = p[i][1:]; order = np.argsort(q)[::-1]
        x, y, w, h = near[i][0][:4]
        return dict(x=x, y=y, w=w, h=h, guesses=[KINDS[k + 1] for k in order[:3]])
    return dict(x=int(x), y=int(y), w=1, h=1, guesses=[])
