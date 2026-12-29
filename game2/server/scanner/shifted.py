"""Boxes that lie one printed square beside the double squares of the ship. On bought paper people start a box on any line, for example to centre a gun.

They are found by looking at the same page with its squares moved by half a square of the ship, and then put on the nearest whole ones."""
import itertools

import numpy as np

from .boxes import _said, border_scores, edges, pack, unread_boxes
from .hull import filled
from .shapes import S, as_box, overlap

HALF = S // 2
BESIDE = [(1, 0), (0, 1), (1, 1)]
LESS = .9            # a box between the squares has to be read a little better than one on them
CLOSED = .75         # and its borders have to be plain to see
READ = .6
ODD_READ = .8        # boxes of an odd size are rarer still


def moved_by(ink, dx, dy):
    """The page with its squares half a square further right or down."""
    ink = ink[dy * HALF:, dx * HALF:]
    return ink[:ink.shape[0] // S * S, :ink.shape[1] // S * S]


def between(b):
    """Whether a box, in squares of the ship, doesn't lie on whole ones."""
    return any(v != int(v) for v in as_box(b))


def _candidates(ink, reader, least):
    """Every box that is closed and holds a symbol: (box, how well it is read, what is in it)."""
    found = [(r, e) for r, e in border_scores(ink, .5, CLOSED) if len(r) == 4]
    for (r, edge), q in zip(found, reader(ink, [r for r, _ in found]) if found else []):
        good = (1 - q[0]) * min(1, (edge - .4) / .5)
        if good >= least and q[1:].max() >= .4: yield r, good, _said(r, q, edge, reader.names)


def with_shifted(page, found, reader):
    """`found` with the boxes beside the double squares, in squares of the ship, so with halves. Gives back `found` itself when there are none."""
    ink = page.ship.ink
    rects, weights, info = [], [], []
    for b in found:
        rects.append(tuple(2 * v for v in as_box(b))); weights.append(4 * b['w'] * b['h'] * max(.05, b['sure'] - .3)); info.append(b)
    for dx, dy in BESIDE:
        for (x, y, w, h), good, b in _candidates(moved_by(ink, dx, dy), reader.at(page, dx, dy), READ):
            rects.append((2 * x + dx, 2 * y + dy, 2 * w, 2 * h)); weights.append(4 * w * h * (good - .3) * LESS); info.append({**b, 'x': x + dx / 2, 'y': y + dy / 2})
    chosen = pack(rects, weights) if len(rects) > len(found) else range(len(found))
    all = [info[i] for i in chosen]
    # Three printed squares are no whole number of the ship's. Such a box is kept, and the player is asked about it.
    fine, taken = page.scaled(1), [tuple(2 * v for v in as_box(b)) for b in all]
    for (x, y, w, h), good, b in sorted(_candidates(fine.ink, reader.at(fine), ODD_READ), key=lambda c: -c[1] * c[0][2] * c[0][3]):
        r = (x, y, w, h)
        if min(w, h) < 2 or not (w % 2 or h % 2) or any(overlap(r, t) for t in taken): continue
        taken.append(r); all.append({**b, 'x': x / 2, 'y': y / 2, 'w': w / 2, 'h': h / 2, 'sure': 0})
    # The squares follow most of the ship, so a good part of it has to lie on them. Otherwise this is only stray print.
    size = lambda l: sum(b['w'] * b['h'] for b in l)
    on = [b for b in all if not between(b)]
    return sorted(all, key=lambda b: (b['y'], b['x'])) if len(on) < len(all) and len(on) > 1 and size(on) * 4 > size(all) else found


def unread_between(ink, found, hull):
    """Closed boxes beside the double squares with something in them that wasn't read. Empty ones are plain hull anyway."""
    out = []
    for dx, dy in BESIDE:
        here = lambda b, k: {**b, 'x': b['x'] + k * dx / 2, 'y': b['y'] + k * dy / 2}
        unread, _ = unread_boxes(moved_by(ink, dx, dy), [here(b, -1) for b in [*found, *out]], [[[x - dx / 2, y - dy / 2] for x, y in p] for p in hull])
        out += [here(b, 1) for b in unread]
    return out


def beside(ink, b, others):
    """What `notch` needs for a box between the squares: the page, the box and its neighbours, moved so that this box lies on whole squares."""
    dx, dy = (int(b[k] * 2) % 2 for k in 'xy')
    here = {**b, 'x': int(b['x'] - dx / 2), 'y': int(b['y'] - dy / 2)}
    def around(o):
        x, y = o['x'] - dx / 2, o['y'] - dy / 2
        x0, y0 = int(np.floor(x)), int(np.floor(y))
        return dict(x=x0, y=y0, w=int(np.ceil(x + o['w'])) - x0, h=int(np.ceil(y + o['h'])) - y0)
    return moved_by(ink, dx, dy), here, [around(o) for o in others if o is not b]


def drawn_at(page, blocks):
    """Where each block was drawn, (x, y). That is beside its place when it was put on whole squares from half ones."""
    at = [(b['x'], b['y']) for b in blocks]
    if page.scale != 2: return at
    hor, ver = edges(page.scaled(1).ink); H, W = ver.shape[0], hor.shape[1]
    def closed(x, y, w, h):
        """How much of the weakest side of a box is there, in printed squares."""
        if x < 0 or y < 0 or x + w > W or y + h > H: return 0
        return float(min(hor[y, x:x + w].mean(), hor[y + h, x:x + w].mean(), ver[y:y + h, x].mean(), ver[y:y + h, x + w].mean()))
    for i, b in enumerate(blocks):
        x, y, w, h = (2 * v for v in as_box(b)); here = closed(x, y, w, h)
        best = max(((closed(x + dx, y + dy, w, h), -abs(dx) - abs(dy), dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)))
        if best[0] > max(CLOSED, here + .2): at[i] = (b['x'] + best[2] / 2, b['y'] + best[3] / 2)
    return at


# ---- onto whole squares ----

def _touch(a, b):
    """Two boxes (x, y, right, low) that share part of a border."""
    wide, high = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    return (wide == 0 and high > 0) or (high == 0 and wide > 0)


def _twins(rects):
    """How many boxes have an equal one on the other side, for the line where most have."""
    have, votes = set(rects), {}
    for a in have:
        for b in have:
            if a[1] == b[1] and a[3] == b[3] and a[2] - a[0] == b[2] - b[0]: votes[a[0] + b[2]] = votes.get(a[0] + b[2], 0) + 1
    return max(votes.values(), default=0)


def straightened(ink, boxes, columns, rows):
    """Puts every box on whole squares. Each that moved also says where it was `drawn`.

    Going left (or up) with both ends of every box that lies between two squares can never make two overlap, and neither can going right with
    all. So there always is an answer, and from there on boxes that were drawn together may go the other way together when that looks better."""
    if not any(between(b) for b in boxes): return boxes
    drawn = [tuple(int(2 * v) for v in (b['x'], b['y'], b['x'] + b['w'], b['y'] + b['h'])) for b in boxes]
    odd = [(d[0] % 2 or d[2] % 2, d[1] % 2 or d[3] % 2) for d in drawn]
    pairs = [(i, j) for i, j in itertools.combinations(range(len(boxes)), 2) if _touch(drawn[i], drawn[j])]
    whole = lambda i: all((drawn[i][k + 2] - drawn[i][k]) % 2 == 0 for k in (0, 1))
    # What goes together, for each direction on its own.
    groups = []
    for axis in (0, 1):
        left = {i for i in range(len(boxes)) if odd[i][axis]}
        while left:
            group, todo = set(), [left.pop()]
            while todo:
                i = todo.pop(); group.add(i)
                for j in [k for p in pairs if i in p for k in p if k in left and whole(i) and whole(k)]: left.discard(j); todo.append(j)
            groups.append((axis, group))
    inside = filled(ink, [])[S:-S, S:-S]
    share = inside[:rows * S, :columns * S].reshape(rows, S, columns, S).mean((1, 3))
    before = _twins(drawn)

    def places(ways):
        go = [[0, 0] for _ in boxes]
        for (axis, group), way in zip(groups, ways):
            for i in group: go[i][axis] = way
        return [tuple((v + go[i][k % 2]) // 2 for k, v in enumerate(d)) for i, d in enumerate(drawn)]

    def cost(ways):
        at = places(ways)
        crossed = sum(min(a[2], b[2]) > max(a[0], b[0]) and min(a[3], b[3]) > max(a[1], b[1]) for a, b in itertools.combinations(at, 2))
        off = sum(a[2] > columns or a[3] > rows for a in at)
        apart = sum(not _touch(at[i], at[j]) for i, j in pairs)
        out = sum(float((1 - share[a[1]:a[3], a[0]:a[2]]).sum()) for a in at)
        return 1000 * (crossed + off) + 3 * apart + 2 * max(0, before - _twins(at)) + 2 * round(out, 1)

    best = min(([way[axis] for axis, _ in groups] for way in itertools.product((0, 1), repeat=2)), key=cost); least = cost(best)
    better = True
    while better:
        better = False
        # One group the other way, or two of them: the two sides of a ship only stay alike when both change.
        for some in itertools.chain(itertools.combinations(range(len(groups)), 1), itertools.combinations(range(len(groups)), 2) if len(groups) <= 16 else ()):
            ways = [1 - w if i in some else w for i, w in enumerate(best)]; now = cost(ways)
            if now < least - 1e-6: best, least, better = ways, now, True
    out = []
    for b, a, o in zip(boxes, places(best), odd):
        out.append({**b, 'x': a[0], 'y': a[1], 'w': a[2] - a[0], 'h': a[3] - a[1], **({'drawn': {k: b[k] for k in 'xywh'}} if any(o) else {})})
    return out
