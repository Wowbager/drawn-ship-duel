"""Blocks that aren't plain boxes. A box is (x, y, w, h), or (x, y, w, h, shape) for one of these."""

SHAPES = {'plus': ('010', '111', '010'), 'step': ('01', '11', '11')}
# The only symbol each shape can hold; and the block it makes.
HOLDS = {'plus': 'antimatter', 'step': 'rangeExtender'}
BLOCK_SHAPE = {'antimatter': 'plus', 'rangeExtender': 'step'}


def cells(r):
    """The paper squares a box covers."""
    x, y, w, h = r[:4]
    rows = SHAPES[r[4]] if len(r) > 4 and r[4] else None
    return {(x + i, y + j) for j in range(h) for i in range(w) if rows is None or rows[j][i] == '1'}


def block_box(b):
    """The box of a finished block, with its shape when it has its original size."""
    s = BLOCK_SHAPE.get(b.get('type'))
    r = (b['x'], b['y'], b['w'], b['h'])
    return (*r, s) if s and (len(SHAPES[s][0]), len(SHAPES[s])) == (b['w'], b['h']) else r


def overlap(a, b):
    if not (a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]): return False
    return (len(a) < 5 and len(b) < 5) or bool(cells(a) & cells(b))


def border(shape):
    """The straight runs of a shape's outline, each a list of (is horizontal, row, column) grid edges, and the edges inside it."""
    has = cells((0, 0, len(SHAPES[shape][0]), len(SHAPES[shape]), shape))
    count = {}
    for i, j in has:
        for e, face in (((1, j, i), 'top'), ((1, j + 1, i), 'low'), ((0, j, i), 'left'), ((0, j, i + 1), 'right')): count.setdefault(e, []).append(face)
    runs, inner = [], [e for e, f in count.items() if len(f) == 2]
    for e in sorted(e for e, f in count.items() if len(f) == 1):
        for r in runs:
            l = r[-1]
            if l[0] == e[0] and count[l] == count[e] and (l[1], l[2] + 1) == e[1:] and e[0] or not e[0] and not l[0] and count[l] == count[e] and (l[1] + 1, l[2]) == e[1:]:
                r.append(e); break
        else: runs.append([e])
    return runs, inner
