"""Makes up pen drawings of blocks. The symbol reader learns from these only, never from real photos.

The shapes follow docs/design/images/symbols.svg and src/paper. The first players wrote letters for weapons, and those still count.
"""
import cv2
import numpy as np

from .shapes import S, SHAPES, SYMBOLS, cells, fits

# What the old letters mean now.
LETTERS = {'M': 'rocket', 'C': 'cannon', 'L': 'laser', 'S': 'area'}
# Every form the reader learns separately. 'none' is no block at all; 'turned' is a symbol seen from another side of the page.
FORMS = ['none', *SYMBOLS, *LETTERS, 'turned']
# Forms that may be written once in every square of a box.
REPEATED = ['missile', 'C', 'L', 'S', 'cannon', 'laser', 'rocket', 'area', 'torpedo']

SQUARE = [[(.22, .22), (.78, .22), (.78, .78), (.22, .78), (.22, .22)]]
DIAMOND = [[(.5, .18), (.82, .5), (.5, .82), (.18, .5), (.5, .18)]]
S_SHAPE = [(.72, .16), (.45, .14), (.28, .3), (.5, .48), (.7, .66), (.55, .86), (.25, .84)]
# Quarter turns (clockwise) that make a symbol look like no other. An engine on its side could be a C, for example.
TURNS = {'engine': (2, 2, 2, 1), 'cannon': (1, 2, 3), 'laser': (1, 2, 3), 'rocket': (1, 2, 3), 'missile': (1, 2, 3), 'shotgun': (1, 2, 3), 'torpedo': (1, 2, 3), 'tank': (1,), 'armouredTank': (1,), 'M': (1, 2, 3)}


def strokes(kind, rnd, tall=1):
    """One hand-drawn version of a symbol, as polylines from 0 to 1 across its box. `tall` is how much higher than wide that box is."""
    j = lambda pts, a=.04: [(x + rnd.normal(0, a), y + rnd.normal(0, a)) for x, y in pts]
    grow = lambda pts, k: [(.5 + (x - .5) * k, .5 + (y - .5) * k) for x, y in pts]
    up = lambda x, a, b: j([(x, a), (x + rnd.normal(0, .02), (a + b) / 2), (x, b)], .02)
    if kind == 'reactor': return [j(grow(p, rnd.uniform(.75, 1.15))) for p in SQUARE]
    if kind == 'armour':
        # Many let the corners touch the box.
        if rnd.random() < .22: return [j(grow(p, rnd.uniform(1.15, 1.5)), .03) for p in DIAMOND]
        return [j(grow(p, rnd.uniform(.7, 1.15))) for p in DIAMOND]
    if kind == 'tank':
        g, a, b = rnd.uniform(.13, .27), rnd.uniform(.12, .32), rnd.uniform(.65, .88)
        return [up(.5 - g, a, b), up(.5 + g, a, b)]
    if kind == 'armouredTank':
        g, k = rnd.uniform(.2, .34), rnd.uniform(.55, .85)
        a, b = rnd.uniform(.15, .28), rnd.uniform(.72, .85)
        return [up(.5 - g, a, b), up(.5 + g, a, b), *[j(grow(p, k), .025) for p in DIAMOND]]
    if kind == 'energyShield':
        k = rnd.uniform(.95, 1.2)
        return [j(grow(SQUARE[0], k), .02), j(grow(DIAMOND[0], k * rnd.uniform(.72, .9)), .025)]
    if kind == 'engine':
        t, w, b = rnd.uniform(.2, .42), rnd.uniform(.2, .36), rnd.uniform(.6, .88)
        # Many draw it nearly as large as the box, with long straight legs. Seen too rarely, that was read as a reactor.
        if rnd.random() < .45: t, w, b = rnd.uniform(.1, .26), rnd.uniform(.3, .4), rnd.uniform(.76, .92)
        if rnd.random() < .6: return [j([(.5 - w, b), (.5 - w * rnd.uniform(.7, 1), t), (.5 + w * rnd.uniform(.7, 1), t), (.5 + w, b)])]
        a = np.linspace(np.pi, 0, 9)
        return [j([(.5 + w * np.cos(q), b - (b - t) * np.sin(q)) for q in a], .012)]
    if kind == 'M':
        t, b, w = rnd.uniform(.22, .4), rnd.uniform(.6, .8), rnd.uniform(.18, .32)
        # With a shallower dip it looks like an engine whose top sags a little, and engines are far more common.
        return [j([(.5 - w, b), (.5 - w * rnd.uniform(.6, 1), t), (.5, t + (b - t) * rnd.uniform(.4, .8)), (.5 + w * rnd.uniform(.6, 1), t), (.5 + w, b)], .025)]
    if kind == 'C':
        r, h, o = rnd.uniform(.1, .24), rnd.uniform(.13, .27), rnd.uniform(.5, 1.0)
        a = np.linspace(-o, -2 * np.pi + o, 9)
        return [j([(.52 + r * np.cos(q), .5 + h * np.sin(q)) for q in a], .012)]
    if kind == 'L':
        h, w = rnd.uniform(.14, .27), rnd.uniform(.1, .25)
        return [j([(.5 - w * .6, .5 - h), (.5 - w * .7, .5 + h), (.5 + w, .5 + h)], .025)]
    if kind == 'S': return [j(grow(S_SHAPE, rnd.uniform(.6, 1)), .02)]
    dot = lambda x, y: _dot(x + rnd.normal(0, .025), y + rnd.normal(0, .025) / tall, rnd, tall)
    if kind == 'cannon':
        w, t, b = rnd.uniform(.17, .33), rnd.uniform(.16, .36), rnd.uniform(.64, .86)
        if rnd.random() < .7: box = j([(.5 - w * rnd.uniform(.85, 1.1), t), (.5 - w, b), (.5 + w, b), (.5 + w * rnd.uniform(.85, 1.1), t)], .025)
        else: box = j([(.5 - w, t), *[(.5 - w * np.cos(q), b - .3 * (b - t) * (1 - np.sin(q))) for q in np.linspace(0, np.pi, 9)], (.5 + w, t)], .012)
        return [box, *dot(.5, t + (b - t) * rnd.uniform(.3, .65))]
    if kind == 'laser':
        w, t, b = rnd.uniform(.14, .34), rnd.uniform(.12, .34), rnd.uniform(.66, .86)
        side = rnd.normal(0, .06) * w / .25                  # the upright rarely stands exactly in the middle
        return [up(.5 + side, t, b + rnd.uniform(-.05, .03)), j([(.5 - w, b), (.5 + w, b)], .02)]
    if kind == 'area':
        r, a, s = rnd.uniform(.17, .36), rnd.uniform(0, 6.3), 1 if rnd.random() < .5 else -1
        q = a + s * np.linspace(0, rnd.uniform(5.9, 6.9), 14); sx, sy = rnd.uniform(.85, 1.12, 2)
        return [j([(.5 + r * sx * np.cos(v), .5 + r * sy * np.sin(v)) for v in q], .01), *dot(.5, .5)]
    if kind == 'reactiveArmour':
        k = rnd.uniform(.95, 1.25)
        return [j(grow(DIAMOND[0], k), .02), j(grow(SQUARE[0], k * rnd.uniform(.5, .72)), .02)]
    ring = lambda x, y, r: j([(x + r * np.cos(q), y + r * np.sin(q) * rnd.uniform(.8, 1.2)) for q in np.linspace(0, 6.4, 9) + rnd.uniform(0, 6)], .008)
    if kind == 'shieldGenerator':
        g, k = rnd.uniform(.2, .27), rnd.uniform(.09, .18)
        return [ring(.5 + a * g + rnd.normal(0, .02), .5 + b * g + rnd.normal(0, .02), k * rnd.uniform(.8, 1.15)) for a in (-1, 1) for b in (-1, 1)]
    if kind == 'shotgun':
        # A Y with a dot in its fork.
        m, t, w, b = rnd.uniform(.42, .62), rnd.uniform(.1, .26), rnd.uniform(.2, .36), rnd.uniform(.74, .9)
        fork = [up(.5, m, b), j([(.5 - w, t), (.5, m), (.5 + w, t)], .025)] if rnd.random() < .6 else [j([(.5 - w, t), (.5, m), (.5 + rnd.normal(0, .02), b)], .025), j([(.5 + w, t), (.5, m)], .025)]
        return [*fork, *dot(.5, t + (m - t) * rnd.uniform(.05, .5))]
    if kind == 'torpedo':
        # A ring on a stick.
        r, t, b = rnd.uniform(.13, .29), rnd.uniform(.08, .2), rnd.uniform(.76, .92); ry = r / max(1, tall * rnd.uniform(.8, 1.1))
        q = np.linspace(0, rnd.uniform(5.9, 6.8), 12) + rnd.uniform(0, 6.3)
        return [j([(.5 + r * np.cos(v), t + ry + ry * np.sin(v)) for v in q], .01), up(.5 + rnd.normal(0, .025), t + 2 * ry + rnd.uniform(-.06, .02), b)]
    if kind == 'aimingUnit':
        # Crosshairs: the lines always reach out of the ring. Some draw them through it, some only outside.
        r, q = rnd.uniform(.15, .27), np.linspace(0, rnd.uniform(5.9, 6.8), 12) + rnd.uniform(0, 6.3)
        out, long = [j([(.5 + r * np.cos(v), .5 + r * np.sin(v)) for v in q], .01)], r + rnd.uniform(.1, .2)
        for a, c in ((0, 1), (1, 0)):
            if rnd.random() < .75: out.append(j([(.5 - a * long, .5 - c * long), (.5 + a * long, .5 + c * long)], .015))
            else: out += [j([(.5 + s * a * long, .5 + s * c * long), (.5 + s * a * r * k, .5 + s * c * r * k)], .012) for s, k in ((-1, rnd.uniform(.5, 1)), (1, rnd.uniform(.5, 1)))]
        return [*out, *(dot(.5, .5) if rnd.random() < .12 else [])]
    if kind == 'amplifier':
        n = 4 if rnd.random() < .75 else 3; t0 = rnd.uniform(-.2, .2); k = rnd.uniform(.17, .34); out = []
        for i in range(n):
            t = t0 + i * np.pi / n + rnd.normal(0, .08); a, b = k * rnd.uniform(.6, 1.15, 2)
            out.append(j([(.5 - a * np.cos(t), .5 - a * np.sin(t)), (.5 + b * np.cos(t), .5 + b * np.sin(t))], .012))
        return out
    def head(x, y, t, k, flat=1):
        """An arrow head at (x, y) pointing towards t, open or filled."""
        a, b = [(x - k * np.cos(t + d), y - k * np.sin(t + d) / flat) for d in (rnd.uniform(.55, .95), -rnd.uniform(.55, .95))]
        out = [j([a, (x, y), b], .012)]
        if rnd.random() < .4: m = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); out.append([a, b, m(a, (x, y)), m(b, (x, y))])
        return out
    flat = tall if tall > 1 and rnd.random() < .6 else 1     # a long arrow is usually a longer line, not a sharper point
    if kind == 'missile':
        t, b, k = rnd.uniform(.14, .28), rnd.uniform(.72, .88), rnd.uniform(.18, .34)
        return [j([(.5, b), (.5, t)], .025), *head(.5, t, -np.pi / 2, k, flat)]
    if kind == 'rocket':
        t, b, k = rnd.uniform(.12, .26), rnd.uniform(.74, .9), rnd.uniform(.16, .32)
        return [j([(.5, b), (.5, t)], .02), *head(.5, t, -np.pi / 2, k, flat), *head(.5, t + (b - t) * rnd.uniform(.24, .5) / flat, -np.pi / 2, k * rnd.uniform(.8, 1.15), flat)]
    if kind == 'reloader':
        k, a, long, s = rnd.uniform(.2, .32), rnd.uniform(-2.2, -.7), rnd.uniform(4.2, 5.5), 1 if rnd.random() < .5 else -1
        q = a - s * np.linspace(long, 0, 12); p = [(.5 + k * np.cos(v), .5 + k * rnd.uniform(.95, 1.05) * np.sin(v)) for v in q]
        return [j(p, .008), *head(*p[-1], q[-1] + s * np.pi / 2, k * rnd.uniform(.45, .8))]
    if kind == 'rangeExtender':
        l, r2, t, b = rnd.uniform(.2, .32), rnd.uniform(.7, .82), rnd.uniform(.12, .25), rnd.uniform(.76, .87)
        m = (l + r2) / 2; a = np.linspace(np.pi, 0, 7); up2 = rnd.uniform(.5, .64)
        p = [(l, up2), *[(m + (r2 - l) / 2 * np.cos(q), b - .15 + .15 * np.sin(q)) for q in a], (r2, t)]
        return [j(p, .012), *head(r2, t, -np.pi / 2, rnd.uniform(.12, .24))]
    raise ValueError(kind)


def _dot(x, y, rnd, tall):
    """A point, a blob or a tiny ring, as people make dots."""
    k, how = rnd.uniform(.02, .075), rnd.random()
    if how < .35: return [[(x, y), (x + rnd.normal(0, .02), y + .02 / tall)]]
    q = np.linspace(0, 6.4 if how < .7 else 12, 8 if how < .7 else 14) + rnd.uniform(0, 6)
    r = k if how < .7 else np.linspace(k * .8, .01, 14)       # scribbled full from the outside in
    return [list(zip(x + r * np.cos(q), y + r * np.sin(q) / tall))]


CORNERS = {'step': [(1, 0), (2, 0), (2, 3), (0, 3), (0, 1), (1, 1)]}
# Usual size first; the further back, the rarer it is in the made-up drawings.
SIZES = {
    'reactor': [(3, 3), (4, 4), (2, 2), (1, 1), (2, 3), (3, 2), (4, 3)], 'tank': [(3, 3), (2, 2), (1, 2), (2, 1), (1, 1), (2, 3), (4, 4), (4, 3)],
    'armour': [(3, 3), (2, 2), (1, 1), (2, 3), (4, 4), (1, 2), (2, 1)], 'armouredTank': [(2, 2), (3, 3), (2, 3), (3, 2), (1, 1), (4, 4)],
    'energyShield': [(3, 3), (2, 2), (4, 4), (1, 1), (3, 2), (2, 3)],
    'engine': [(2, 1), (3, 3), (2, 2), (3, 1), (1, 1), (1, 2), (4, 4), (3, 2), (4, 2), (1, 3), (2, 3)],
    'M': [(1, 2), (1, 3), (1, 1), (2, 2), (2, 3), (2, 1)], 'C': [(2, 3), (1, 2), (1, 4), (1, 3), (2, 2), (1, 1), (3, 2), (3, 3)],
    'L': [(1, 3), (2, 2), (1, 1), (1, 1), (1, 2), (2, 3), (1, 4), (3, 3)], 'S': [(2, 2), (3, 2), (1, 4), (1, 3), (1, 1), (3, 3), (1, 2)],
    'missile': [(1, 2), (2, 1), (1, 3), (1, 1), (2, 2), (2, 3)], 'rocket': [(1, 2), (1, 3), (1, 1), (2, 2), (2, 3), (2, 1)],
    'cannon': [(2, 3), (1, 2), (1, 4), (1, 3), (2, 2), (1, 1), (3, 2), (3, 3)], 'laser': [(1, 3), (2, 2), (1, 1), (1, 1), (1, 2), (2, 3), (1, 4), (3, 3)],
    'area': [(2, 2), (3, 2), (1, 4), (1, 3), (1, 1), (3, 3), (1, 2)],
    'reactiveArmour': [(2, 2), (3, 3), (1, 1), (4, 4), (2, 3)], 'shieldGenerator': [(2, 2), (3, 3), (1, 1), (2, 3), (3, 2)],
    'rangeExtender': [(2, 2), (3, 3), (2, 3), (2, 3, 'step'), (3, 2), (2, 4)],
    'shotgun': [(1, 3), (2, 3), (3, 3), (1, 4), (2, 4), (3, 4), (2, 5), (4, 4)], 'torpedo': [(1, 2), (2, 4), (1, 3), (2, 3), (1, 4), (2, 2), (3, 4)],
    'aimingUnit': [(1, 1), (2, 2), (1, 2), (3, 3), (2, 1), (2, 3), (3, 2), (3, 1)], 'reloader': [(2, 2), (1, 1), (3, 3)], 'amplifier': [(2, 2), (1, 1), (3, 3)],
}
# A part may have any size, so every symbol is also shown in every box the game has for it, small ones most: a first ship has no others.
# Reactors in narrow boxes were missing once, and nearly every first drawing was misread.
ANY = {k: [(w, h) for w in range(1, 6) for h in range(1, 6) if max(w, h) <= 4 * min(w, h) and fits(k, w, h)] for k in SYMBOLS}
OFTEN = {k: np.array([1 / (w * h) for w, h in v]) / sum(1 / (w * h) for w, h in v) for k, v in ANY.items()}
# In a wide box these are often drawn lying, along the box.
LYING = ('tank', 'armouredTank')
SLIM = ('reactor', 'tank', 'engine', 'armouredTank', 'armour', 'cannon')
# What every ship is made of. Shown more often, because a doubtful symbol is far more likely to be one of these.
COMMON = ('reactor', 'tank', 'engine', 'armour', 'cannon', 'rocket')


def curve(pts, rnd, shake):
    """A polyline in paper squares with small pen wobbles."""
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / .5))
        for k in range(1, n + 1):
            out.append((a[0] + (b[0] - a[0]) * k / n + rnd.normal(0, shake), a[1] + (b[1] - a[1]) * k / n + rnd.normal(0, shake)))
    return out


def spin(lines, quarters):
    """Strokes in a 0 to 1 box, turned clockwise."""
    for _ in range(quarters % 4): lines = [[(1 - y, x) for x, y in line] for line in lines]
    return lines


class Sheet:
    """A made-up page full of blocks. `ink` is the picture, `boxes` says what is where, `repeated` lists boxes with a symbol in every square."""

    def __init__(self, rnd, size=14, px=S):
        self.rnd, self.size, self.px = rnd, size, px
        self.img = np.zeros((size * px, size * px), np.uint8)
        self.pen = max(2, int(round(px * (rnd.uniform(.05, .17) if rnd.random() < .5 else rnd.uniform(.05, .09)))))     # most pens are thin on 8 mm squares
        self.boxes, self.repeated = [], []
        used, sloppy = np.zeros((size, size), bool), rnd.uniform(.01, .12)
        for _ in range(160): self._block(used, sloppy)
        for _ in range(3):  # hull lines
            a = rnd.uniform(0, size, 2); self._draw([tuple(a), tuple(a + rnd.normal(0, 4, 2))])
        # Most of them start at the corner of a box and run on slanted or along the squares, where they look like the border of a box that isn't there.
        for _ in range(int(rnd.integers(0, 9))):
            _, x, y, w, h, *_ = self.boxes[rnd.integers(len(self.boxes))]
            a = np.array([x + w * rnd.integers(0, 2), y + h * rnd.integers(0, 2)]) + rnd.normal(0, .06, 2); q = rnd.uniform(0, 6.3) if rnd.random() < .7 else rnd.integers(0, 4) * np.pi / 2
            b = a + rnd.uniform(1, 4) * np.array([np.cos(q), np.sin(q)])
            for _ in range(2 if rnd.random() < .3 else 1): self._draw([tuple(a + rnd.normal(0, .04, 2)), tuple(b + rnd.normal(0, .08, 2))])
        self.ink = self._pen_look()

    def _draw(self, pts, shake=.015):
        p = np.array(curve(pts, self.rnd, shake)) * self.px * 16
        cv2.polylines(self.img, [p.astype(np.int32)], False, 255, self.pen, cv2.LINE_AA, 4)

    def _pen_look(self):
        rnd = self.rnd
        img = cv2.GaussianBlur(self.img, (0, 0), rnd.uniform(.5, 1.6)).astype(np.float32) / 255
        if rnd.random() < .5:                                                               # pen that skips or fades
            fade = cv2.resize(rnd.random((self.size * 3, self.size * 3)).astype(np.float32), img.shape[::-1], interpolation=cv2.INTER_CUBIC)
            img = img * np.clip((fade - rnd.uniform(0, .12)) * 6, .15, 1)
        return np.clip(img * rnd.uniform(1, 1.6), 0, 1)

    def _block(self, used, sloppy):
        rnd = self.rnd
        kind, turn = FORMS[rnd.integers(1, len(FORMS) - 1)] if rnd.random() < .93 else 'none', 0
        if rnd.random() < .15: kind = str(rnd.choice(COMMON))
        if rnd.random() < .07: kind = str(rnd.choice(list(TURNS))); turn = int(rnd.choice(TURNS[kind]))
        opts = SIZES.get(kind, [(1, 1), (2, 2), (3, 3), (1, 3), (2, 1)])
        w, h, *shape = opts[min(int(rnd.exponential(1.8)), len(opts) - 1)]
        if kind in ANY and rnd.random() < .4: w, h = ANY[kind][rnd.choice(len(ANY[kind]), p=OFTEN[kind])]; shape = []
        if turn and kind in LYING and w < h: w, h = h, w                # turned the other way it would look like one that lies
        if turn % 2: w, h = h, w
        if kind == 'none' and rnd.random() < .15: shape = [str(rnd.choice(list(SHAPES)))]; w, h = len(SHAPES[shape[0]][0]), len(SHAPES[shape[0]])
        x, y = int(rnd.integers(1, self.size - w)), int(rnd.integers(1, self.size - h))
        mine = tuple(np.array([(b, a) for a, b in cells((x, y, w, h, *shape))]).T)
        if used[mine].any(): return
        used[mine] = True
        box = (x, y, w, h, *shape)
        self.boxes.append(('turned' if turn else kind, *box))
        self._border(box, sloppy)
        if kind != 'none': self._symbol(kind, turn, box)
        if rnd.random() < .08:  # a stray mark
            a = np.array([x, y]) + rnd.uniform(0, 1, 2) * (w, h)
            self._draw([tuple(a), tuple(a + rnd.normal(0, .12, 2))], .01)

    def _border(self, box, sloppy):
        rnd, (x, y, w, h, *shape) = self.rnd, box
        c = CORNERS[shape[0]] if shape else [(0, 0), (w, 0), (w, h), (0, h)]
        c = [(x + a, y + b) for a, b in c]; c.append(c[0])
        c = [(a + rnd.normal(0, sloppy), b + rnd.normal(0, sloppy)) for a, b in c]
        cut = [rnd.uniform(.3, .95) if rnd.random() < .06 and not shape else 0 for _ in c[1:]]     # rounded hull corners
        for n, (a, b) in enumerate(zip(c, c[1:])):
            a, b = np.array(a), np.array(b); long = np.hypot(*(b - a)); along = (b - a) / long; out = np.array([along[1], -along[0]])
            s, e = (rnd.uniform(-.06, .14), rnd.uniform(.86, 1.06)) if rnd.random() < .3 else (0, 1)
            s, e = max(s, cut[n] / long), min(e, 1 - cut[(n + 1) % len(cut)] / long)
            if long > 1.7 and rnd.random() < .1:                                        # the notch of a weapon that fires sideways
                m = rnd.uniform(.35, .65) * long; d = rnd.uniform(.2, .6); k = rnd.uniform(.28, .5)
                self._draw([a + along * s * long, a + along * (m - k), a + along * (m - k) + out * d, a + along * (m + k) + out * d, a + along * (m + k), a + along * e * long])
                if rnd.random() < .4: self._draw([a + along * (m - k), a + along * (m + k)])
            else:
                for _ in range(2 if rnd.random() < .15 else 1):                         # some lines are drawn twice
                    self._draw([a + along * s * long + rnd.normal(0, .03, 2), a + along * e * long + rnd.normal(0, .03, 2)])
            if cut[n]:
                before = np.array(c[n - 1]) if n else np.array(c[-2])
                back = (before - a) / np.hypot(*(before - a)); r = cut[n]
                bulge = a + (along + back) * r * .3 if rnd.random() < .7 else a + (along + back) * r * .5
                self._draw([a + back * r, bulge, a + along * r])

    def _symbol(self, kind, turn, box):
        rnd, (x, y, w, h, *shape) = self.rnd, box
        if kind in LYING and not turn and w > h and rnd.random() < .6: turn = 1
        lean = rnd.normal(0, .1)
        # Weapon symbols are often drawn once in every square instead of once in the box.
        often = {'missile': .75, 'C': .6, 'L': .6, 'S': .6, 'M': .15, 'cannon': .3, 'laser': .3, 'rocket': .4, 'area': .3, 'torpedo': .2}.get(kind, 0)
        long, small = min(w, h) == 1 and max(w, h) > 1, (w, h) == (2, 2)
        if rnd.random() < (often if long else often * .4 if small else 0):
            k = rnd.uniform(.55, 1.05) * (1.5 if long and kind in 'CL' and rnd.random() < .5 else 1)
            if long and not turn and kind in REPEATED: self.repeated.append(box)
            for a, b in sorted(cells(box)):
                mx, my = rnd.normal(.5, .06, 2)
                for st in spin(strokes(kind, rnd), turn): self._draw([(a + mx + (u - .5 - lean * (v - .5)) * k, b + my + (v - .5) * k) for u, v in st], .008)
            return
        # People keep a symbol's own proportions in a long box, more or less, and don't always centre it.
        side = min(w, h) * rnd.uniform(1, 1.5)
        k = rnd.uniform(0, 1) if rnd.random() < .8 else 0
        sw, sh = w + (min(side, w) - w) * k, h + (min(side, h) - h) * k
        free = .28
        px = x + w / 2 + rnd.normal(0, .055) * w + rnd.uniform(-free, free) * (w - sw)
        py = y + h / 2 + rnd.normal(0, .055) * h + rnd.uniform(-free, free) * (h - sh)
        if kind == 'shieldGenerator' or shape: sw, sh = w, h; px, py = x + w / 2, y + h / 2
        else:
            k = rnd.uniform(.5, 1.08) if min(w, h) > 1 else rnd.uniform(.65, 1.08); sw *= k; sh *= k
            # In a long box many draw it slim. Two long sides close together were read as a tank, whatever they belonged to.
            if kind in SLIM and max(w, h) >= 2 * min(w, h) and rnd.random() < .55:
                if h > w: sw *= rnd.uniform(.5, .95); sh = h * rnd.uniform(.75, 1.05)
                else: sh *= rnd.uniform(.5, .95); sw = w * rnd.uniform(.75, 1.05)
        tilt = rnd.normal(0, .12) if kind not in ('rangeExtender', 'tank') else rnd.normal(0, .04)
        for st in spin(strokes(kind, rnd, sw / sh if turn % 2 else sh / sw), turn):
            self._draw([(px + (u - .5 - (lean + tilt) * (v - .5)) * sw, py + (v - .5 + tilt * (u - .5)) * sh) for u, v in st], .01)
