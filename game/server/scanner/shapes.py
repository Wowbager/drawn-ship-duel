"""Symbols, and the blocks that aren't plain boxes. A box is (x, y, w, h), or (x, y, w, h, shape) for one of those."""

S = 32  # pixels per paper square on a straightened page

# The same names, in the same order, as SYMBOLS in src/core/ship/design.ts.
SYMBOLS = ['reactor', 'antimatter', 'tank', 'armouredTank', 'armour', 'reactiveArmour', 'energyShield', 'shieldGenerator', 'engine',
           'reloader', 'amplifier', 'rangeExtender', 'cannon', 'laser', 'rocket', 'missile', 'area']
# The only ones drawn with a notch when they point sideways.
NOTCHED = {'cannon', 'laser', 'rocket', 'missile', 'area'}

SHAPES = {'plus': ('010', '111', '010'), 'step': ('01', '11', '11')}
# The only symbol each shape can hold.
HOLDS = {'plus': 'antimatter', 'step': 'rangeExtender'}
SHAPE_OF = {symbol: shape for shape, symbol in HOLDS.items()}


def cells(r):
    """The paper squares a box covers."""
    x, y, w, h = r[:4]
    rows = SHAPES[r[4]] if len(r) > 4 and r[4] else None
    return {(x + i, y + j) for j in range(h) for i in range(w) if rows is None or rows[j][i] == '1'}


def as_box(b):
    """A block as a tuple, with its shape when it has that shape's own size."""
    r = (b['x'], b['y'], b['w'], b['h'])
    shape = SHAPE_OF.get(b.get('symbol'))
    return (*r, shape) if shape and (len(SHAPES[shape][0]), len(SHAPES[shape])) == (b['w'], b['h']) else r


def overlap(a, b):
    if not (a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]): return False
    return (len(a) < 5 and len(b) < 5) or bool(cells(a) & cells(b))


def border(shape):
    """The straight runs of a shape's outline, each a list of (is horizontal, row, column) grid edges, and the edges inside it."""
    has = cells((0, 0, len(SHAPES[shape][0]), len(SHAPES[shape]), shape))
    faces = {}
    for i, j in has:
        for edge, face in (((1, j, i), 'top'), ((1, j + 1, i), 'low'), ((0, j, i), 'left'), ((0, j, i + 1), 'right')): faces.setdefault(edge, []).append(face)
    inner = [e for e, f in faces.items() if len(f) == 2]
    follows = lambda e, last: faces[last] == faces[e] and e == ((1, last[1], last[2] + 1) if last[0] else (0, last[1] + 1, last[2]))
    runs = []
    for e in sorted(e for e, f in faces.items() if len(f) == 1):
        run = next((r for r in runs if follows(e, r[-1])), None)
        if run: run.append(e)
        else: runs.append([e])
    return runs, inner
