"""Finds the drawn boxes on a straightened page, with the symbol in each."""
import cv2
import numpy as np

from .errors import TOO_DENSE, ScanError
from .shapes import S, SHAPES, as_box, border, cells, fits, overlap

REACH = 0.3        # how far, in squares, a drawn border may stray from its grid line
MAX_SIDE = 5
MOST = 5000        # possible boxes on a page. The fullest real ship has 1200; judging more than this takes too long
CLEAR = .75        # a symbol read this surely needs no help from the other side of the ship
CLOSE = .8         # when one box and two in its place explain the drawing this equally, the player decides
# Pairs that look alike when drawn in a hurry: ask the player unless there is no doubt.
ALIKE = [{'rocket', 'engine'}, {'cannon', 'engine'}, {'reactor', 'engine'}, {'armour', 'reactiveArmour'}]
ACROSS = .93       # how much of a line inside a box has to be there to cut it in two
NEAR = .16         # and how near to the squares, in squares
DIVIDED = .6        # what is left of the chance that it is one box
PLAIN = .93         # no doubt. Of 213 blocks that were asked about because they were less than .97 but more than this, one was wrong
STOCKY = {'reactor', 'engine', 'tank', 'armour'}     # hardly ever drawn four times as long as wide: that is mostly two boxes with a faint line between them


def edges(ink):
    """How much of each grid edge has pen near it. Returns (horizontal[j][i], vertical[j][i]), 0 to 1."""
    H, W = ink.shape[0] // S, ink.shape[1] // S
    on = (ink > 0.35).astype(np.uint8)
    r = int(REACH * S)
    thick_v = cv2.dilate(on, np.ones((2 * r + 1, 1), np.uint8))
    thick_h = cv2.dilate(on, np.ones((1, 2 * r + 1), np.uint8))
    hor = np.stack([thick_v[min(j * S, H * S - 1)].reshape(W, S).mean(1) for j in range(H + 1)]).astype(np.float32)
    ver = np.stack([thick_h[:, min(i * S, W * S - 1)].reshape(H, S).mean(1) for i in range(W + 1)], 1).astype(np.float32)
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
            out += [((int(x), int(y), w, h), float(m[y, x])) for y, x in zip(*np.nonzero((m > mean) & (lo > low)))]
    for name, rows in SHAPES.items():
        w, h = len(rows[0]), len(rows)
        if W < w or H < h: continue
        part = lambda e: (hor if e[0] else ver)[e[1]:e[1] + H - h + 1, e[2]:e[2] + W - w + 1]
        runs, inner = border(name)
        sides = np.stack([np.mean([part(e) for e in r], 0) for r in runs]); n = np.array([len(r) for r in runs])[:, None, None]
        m, lo = (sides * n).sum(0) / n.sum(), sides.min(0)
        # Lines inside mean it is several blocks. A symbol's own dots and strokes also touch those lines, so only full ones count.
        cut = np.mean([part(e) for e in inner], 0)
        out += [((int(x), int(y), w, h, name), float(m[y, x])) for y, x in zip(*np.nonzero((m > mean + .06) & (lo > low) & (cut < .92)))]
    return out


def pack(rects, weights, budget=20000):
    """The set of boxes that do not overlap and together have the most weight."""
    n = len(rects)
    clash = [{j for j in range(n) if j != i and overlap(rects[i], rects[j])} for i in range(n)]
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
    """Returns [{x, y, w, h, symbol, sure, guesses}] in page squares. The first of the boxes that could be cut differently also has `rival`: (these boxes, what could be there instead)."""
    found = border_scores(ink)
    if len(found) > MOST: raise ScanError(TOO_DENSE)
    p = reader(ink, [r for r, _ in found]); _divided(ink, found, p, reader.names)
    boxes = _choose(found, p, reader.names)
    axis = mirror_axis(boxes)
    if axis is None: return boxes
    # Most ships are mirrored. A box that is hard to read may have a clear twin on the other side.
    place = {r: i for i, (r, _) in enumerate(found)}
    q = p.copy()
    for i, (r, _) in enumerate(found):
        # The twin only helps with doubts: ships need not be mirrored block for block, and a step shape has no mirrored twin.
        if p[i][1:].max() > CLEAR or (len(r) > 4 and r[4] == 'step'): continue
        j = place.get((axis - r[0] - r[2], *r[1:]))
        if j is not None and j != i and p[j].max() > CLEAR:         # two doubtful ones prove nothing
            q[i] = p[i] * p[j] ** 0.7
            q[i] /= q[i].sum()
    return _choose(found, q, reader.names)


def _divided(ink, found, p, names):
    """A line on the squares that touches both sides of a box means that it is two boxes. A symbol's own strokes hardly ever reach that far; crosshairs do."""
    on = (ink > .35).astype(np.uint8); r = int(NEAR * S); H, W = on.shape
    tall, wide = cv2.dilate(on, np.ones((2 * r + 1, 1), np.uint8)), cv2.dilate(on, np.ones((1, 2 * r + 1), np.uint8))
    def across(line):
        """`line` runs from border to border. The borders themselves are left out."""
        a = line[int(.12 * S):-int(.12 * S)]; e = int(.16 * S); return a.mean() > ACROSS and min(a[:e].mean(), a[-e:].mean()) > .8
    for i, (r, _) in enumerate(found):
        if len(r) > 4 or p[i][0] > .9 or names[int(p[i].argmax())] == 'aimingUnit': continue
        x, y, w, h = (v * S for v in r)
        if any(across(tall[j, x:x + w]) for j in range(y + S, y + h, S)) or any(across(wide[y:y + h, k]) for k in range(x + S, x + w, S)):
            p[i][1:] *= DIVIDED; p[i][0] = 1 - p[i][1:].sum()


def _choose(found, p, names):
    """Picks the boxes that together explain the drawing best. `names` are the columns of p: none, the symbols, turned."""
    rects, weights, info = [], [], []
    for (r, edge), q in zip(found, p):
        good = (1 - q[0]) * min(1, (edge - 0.4) / 0.5)
        if good < 0.45 or q[1:].max() < 0.3: continue
        rects.append(r); weights.append(len(cells(r)) * (good - 0.4))
        info.append(_said(r, q, edge, names))
    chosen = pack(rects, weights)
    _doubts(rects, weights, info, chosen)
    return sorted((info[i] for i in chosen), key=lambda b: (b['y'], b['x']))


def _said(r, q, edge, names):
    """What the reader makes of a box, as the game wants it."""
    order = np.argsort(q)[::-1]
    likely = [names[k] for k in order if 0 < k < len(names) - 1][:3]
    x, y, w, h = r[:4]
    if len(r) > 4 and r[4] == 'step': y, h = y + 1, 2           # the way range extenders used to be drawn
    doubt = .8 if {names[order[0]], names[order[1]]} in ALIKE and q[order[0]] < PLAIN else 1
    if likely[0] in STOCKY and max(w, h) >= 4 * min(w, h): doubt *= .8
    if not fits(likely[0], w, h): doubt *= .6                   # there is no such part, so something was read wrong
    return dict(x=x, y=y, w=w, h=h, symbol=likely[0], sure=round(float(q[names.index(likely[0])] * min(1, edge / .85) * doubt), 3), guesses=likely)


def _halves(r):
    """Every way to cut a plain box in two along the grid."""
    x, y, w, h = r
    return [((x, y, k, h), (x + k, y, w - k, h)) for k in range(1, w)] + [((x, y, w, k), (x, y + k, w, h - k)) for k in range(1, h)]


def _doubts(rects, weights, info, chosen):
    """Notes where one box and two boxes fit almost equally well. A stroke of a symbol can pass for a border, and a faint border for nothing."""
    at, pairs = {r: i for i, r in enumerate(rects)}, []
    for i, r in enumerate(rects):
        if len(r) > 4 or r[2] * r[3] < 2: continue
        for two in _halves(r):
            a, b = (at.get(t) for t in two)
            if a is None or b is None: continue
            one, both = weights[i], weights[a] + weights[b]
            if i in chosen and both >= CLOSE * one: pairs.append((both / one, [i], [a, b]))
            elif a in chosen and b in chosen and one >= CLOSE * both: pairs.append((one / both, [a, b], [i]))
    used = set()
    for _, now, other in sorted(pairs, reverse=True):
        if used & set(now): continue
        used |= set(now)
        info[now[0]]['rival'] = [dict(info[k]) for k in now], [dict(info[k]) for k in other]


def read_boxes(ink, reader, rects):
    """What is in these boxes, whose place the player has given."""
    return [_said(r, np.r_[0, q[1:]] / max(q[1:].sum(), 1e-9), 1, reader.names) for r, q in zip(rects, reader(ink, rects))]


def unread_boxes(ink, boxes, hull):
    """Closed boxes on the ship that no symbol was read in, as (unread, blank): those with something drawn inside, and those with
    nothing, which may be room the player has kept on purpose. The player is asked about both, because a gap that blocks happen
    to enclose looks just like an empty box."""
    on = (ink > 0.5).astype(np.uint8)
    outline = [np.array(p, np.float32) for p in hull]
    closed = []
    for r, _ in sorted(border_scores(ink, 0.7, 0.88), key=lambda f: (f[0][2] * f[0][3], -f[1])):
        if len(r) > 4: continue
        x, y, w, h = r
        if not any(cv2.pointPolygonTest(p, (x + w / 2, y + h / 2), False) >= 0 for p in outline): continue
        m = int(.33 * S)
        closed.append((r, on[y * S + m:(y + h) * S - m, x * S + m:(x + w) * S - m].mean() < 0.03))
    taken = [as_box(b) for b in boxes]
    unread, blank = [], []
    # Empty ones first: two of them side by side would otherwise pass for one box with a stroke down the middle.
    for empty, out in ((True, blank), (False, unread)):
        for r, nothing in closed:
            if nothing != empty or any(overlap(r, t) for t in taken): continue
            taken.append(r); out.append(dict(zip('xywh', r)))
    return unread, blank


def box_at(ink, reader, x, y, taken):
    """The drawn box around a tapped point, with guesses at its symbol. The player says a block is here, so weak borders count too."""
    free = lambda r: r[0] >= 0 and r[1] >= 0 and not any(overlap(r, t) for t in taken)
    near = [(r, b) for r, b in border_scores(ink, .12, .5) if (int(x), int(y)) in cells(r) and free(r)]
    if not near: return dict(x=int(x), y=int(y), w=1, h=1, guesses=[])
    p = reader(ink, [r for r, _ in near])
    i = max(range(len(near)), key=lambda i: near[i][1] ** 3 * (.15 + 1 - p[i][0]))
    x, y, w, h = near[i][0][:4]
    return dict(x=x, y=y, w=w, h=h, guesses=[reader.names[k + 1] for k in np.argsort(p[i][1:-1])[::-1][:3]])
