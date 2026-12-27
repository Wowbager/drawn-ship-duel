"""Recognises the symbol in a box. Learns only from made-up pen drawings, never from the test photos.

Run `python symbols.py` to train again after changing a symbol; it writes symbols.npz.
"""
import os
import cv2
import numpy as np

from page import S
from shapes import HOLDS, SHAPES, cells

HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ['none', 'reactor', 'tank', 'armour', 'armouredTank', 'energyShield', 'reactiveArmour', 'shieldGenerator', 'antimatter',
         'reloader', 'amplifier', 'rangeExtender', 'arch', 'M', 'arrow', 'C', 'L', 'S']
N, MARGIN = 40, 0.25  # every box is looked at as N x N pixels, with a quarter square around it

SQUARE = [[(.22, .22), (.78, .22), (.78, .78), (.22, .78), (.22, .22)]]
DIAMOND = [[(.5, .18), (.82, .5), (.5, .82), (.18, .5), (.5, .18)]]
S_SHAPE = [(.72, .16), (.45, .14), (.28, .3), (.5, .48), (.7, .66), (.55, .86), (.25, .84)]


def strokes(kind, rnd):
    """One hand-drawn version of a symbol, as polylines from 0 to 1 across its box."""
    j = lambda pts, a=.04: [(x + rnd.normal(0, a), y + rnd.normal(0, a)) for x, y in pts]
    grow = lambda pts, k: [(.5 + (x - .5) * k, .5 + (y - .5) * k) for x, y in pts]
    up = lambda x, a, b: j([(x, a), (x + rnd.normal(0, .02), (a + b) / 2), (x, b)], .02)
    if kind == 'reactor': return [j(grow(p, rnd.uniform(.75, 1.15))) for p in SQUARE]
    if kind == 'armour': return [j(grow(p, rnd.uniform(.7, 1.15))) for p in DIAMOND]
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
    if kind == 'arch':
        t, w, b = rnd.uniform(.2, .42), rnd.uniform(.2, .36), rnd.uniform(.6, .88)
        if rnd.random() < .5: return [j([(.5 - w, b), (.5 - w * rnd.uniform(.7, 1), t), (.5 + w * rnd.uniform(.7, 1), t), (.5 + w, b)])]
        a = np.linspace(np.pi, 0, 9)
        return [j([(.5 + w * np.cos(q), b - (b - t) * np.sin(q)) for q in a], .012)]
    if kind == 'M':
        t, b, w = rnd.uniform(.22, .4), rnd.uniform(.6, .8), rnd.uniform(.18, .32)
        return [j([(.5 - w, b), (.5 - w * rnd.uniform(.6, 1), t), (.5, t + (b - t) * rnd.uniform(.2, .7)), (.5 + w * rnd.uniform(.6, 1), t), (.5 + w, b)], .025)]
    if kind == 'C':
        r, h, o = rnd.uniform(.1, .24), rnd.uniform(.13, .27), rnd.uniform(.5, 1.0)
        a = np.linspace(-o, -2 * np.pi + o, 9)
        return [j([(.52 + r * np.cos(q), .5 + h * np.sin(q)) for q in a], .012)]
    if kind == 'L':
        h, w = rnd.uniform(.14, .27), rnd.uniform(.1, .25)
        return [j([(.5 - w * .6, .5 - h), (.5 - w * .7, .5 + h), (.5 + w, .5 + h)], .025)]
    if kind == 'S': return [j(grow(S_SHAPE, rnd.uniform(.6, 1)), .02)]
    if kind == 'reactiveArmour':
        k = rnd.uniform(.95, 1.25)
        return [j(grow(DIAMOND[0], k), .02), j(grow(SQUARE[0], k * rnd.uniform(.5, .72)), .02)]
    ring = lambda x, y, r: j([(x + r * np.cos(q), y + r * np.sin(q) * rnd.uniform(.8, 1.2)) for q in np.linspace(0, 6.4, 9) + rnd.uniform(0, 6)], .008)
    if kind == 'shieldGenerator':
        g, k = rnd.uniform(.2, .27), rnd.uniform(.09, .18)
        return [ring(.5 + a * g + rnd.normal(0, .02), .5 + b * g + rnd.normal(0, .02), k * rnd.uniform(.8, 1.15)) for a in (-1, 1) for b in (-1, 1)]
    if kind == 'antimatter':
        k = rnd.uniform(.03, .08); out = [ring(.5, .5, k)]
        for a, b in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            g = rnd.uniform(.29, .35); out.append(ring(.5 + a * g, .5 + b * g, k * rnd.uniform(.8, 1.2)))
            out.append(j([(.5 + a * k, .5 + b * k), (.5 + a * (g - k), .5 + b * (g - k))], .01))
        return out
    if kind == 'amplifier':
        n = 4 if rnd.random() < .75 else 3; t0 = rnd.uniform(-.2, .2); k = rnd.uniform(.17, .34); out = []
        for i in range(n):
            t = t0 + i * np.pi / n + rnd.normal(0, .08); a, b = k * rnd.uniform(.6, 1.15, 2)
            out.append(j([(.5 - a * np.cos(t), .5 - a * np.sin(t)), (.5 + b * np.cos(t), .5 + b * np.sin(t))], .012))
        return out
    def head(x, y, t, k):
        """An arrow head at (x, y) pointing towards t, open or filled."""
        a, b = [(x - k * np.cos(t + d), y - k * np.sin(t + d)) for d in (rnd.uniform(.55, .95), -rnd.uniform(.55, .95))]
        out = [j([a, (x, y), b], .012)]
        if rnd.random() < .4: m = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); out.append([a, b, m(a, (x, y)), m(b, (x, y))])
        return out
    if kind == 'arrow':
        t, b, k = rnd.uniform(.14, .28), rnd.uniform(.72, .88), rnd.uniform(.18, .34)
        return [j([(.5, b), (.5, t)], .025), *head(.5, t, -np.pi / 2, k)]
    if kind == 'reloader':
        k, a, long, s = rnd.uniform(.2, .32), rnd.uniform(-2.2, -.7), rnd.uniform(4.2, 5.5), 1 if rnd.random() < .5 else -1
        q = a - s * np.linspace(long, 0, 12); p = [(.5 + k * np.cos(v), .5 + k * rnd.uniform(.95, 1.05) * np.sin(v)) for v in q]
        return [j(p, .008), *head(*p[-1], q[-1] + s * np.pi / 2, k * rnd.uniform(.45, .8))]
    if kind == 'rangeExtender':
        l, r2, t, b = rnd.uniform(.2, .32), rnd.uniform(.7, .82), rnd.uniform(.12, .25), rnd.uniform(.76, .87)
        m = (l + r2) / 2; a = np.linspace(np.pi, 0, 7); up2 = rnd.uniform(.5, .64)
        p = [(l, up2), *[(m + (r2 - l) / 2 * np.cos(q), b - .15 + .15 * np.sin(q)) for q in a], (r2, t)]
        return [j(p, .012), *head(r2, t, -np.pi / 2, rnd.uniform(.12, .24))]
    return []


CORNERS = {'step': [(1, 0), (2, 0), (2, 3), (0, 3), (0, 1), (1, 1)],
           'plus': [(1, 0), (2, 0), (2, 1), (3, 1), (3, 2), (2, 2), (2, 3), (1, 3), (1, 2), (0, 2), (0, 1), (1, 1)]}
SIZES = {
    'reactor': [(3, 3), (4, 4), (2, 2), (1, 1), (2, 3), (3, 2), (4, 3)], 'tank': [(3, 3), (2, 2), (1, 2), (2, 1), (1, 1), (2, 3), (4, 4), (4, 3)],
    'armour': [(3, 3), (2, 2), (1, 1), (2, 3), (4, 4), (1, 2), (2, 1)], 'armouredTank': [(2, 2), (3, 3), (2, 3), (3, 2), (1, 1), (4, 4)],
    'energyShield': [(3, 3), (2, 2), (4, 4), (1, 1), (3, 2), (2, 3)], 'arch': [(2, 1), (3, 1), (2, 2), (3, 3), (1, 1), (1, 2), (4, 4), (3, 2), (4, 2), (1, 3), (2, 3)],
    'M': [(1, 2), (1, 3), (1, 1), (2, 2), (2, 3), (2, 1)], 'C': [(2, 3), (1, 2), (1, 4), (1, 3), (2, 2), (1, 1), (3, 2), (3, 3)],
    'arrow': [(1, 2), (2, 1), (1, 3), (1, 1), (2, 2), (2, 3)],
    'L': [(1, 3), (2, 2), (1, 1), (1, 1), (1, 2), (2, 3), (1, 4), (3, 3)], 'S': [(2, 2), (3, 2), (1, 4), (1, 3), (1, 1), (3, 3), (1, 2)],
    'reactiveArmour': [(2, 2), (3, 3), (1, 1), (4, 4), (2, 3)], 'shieldGenerator': [(2, 2), (3, 3), (1, 1), (2, 3), (3, 2)],
    'antimatter': [(3, 3, 'plus')], 'rangeExtender': [(2, 3, 'step')], 'reloader': [(2, 2), (1, 1), (3, 3)], 'amplifier': [(2, 2), (1, 1), (3, 3)],
}


def curve(pts, rnd, shake):
    """A polyline in paper squares with small pen wobbles."""
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(np.hypot(b[0] - a[0], b[1] - a[1]) / .5))
        for k in range(1, n + 1):
            out.append((a[0] + (b[0] - a[0]) * k / n + rnd.normal(0, shake), a[1] + (b[1] - a[1]) * k / n + rnd.normal(0, shake)))
    return out


LETTERS = ['other', 'arrow', 'C', 'L', 'S']


def scene(rnd, size=14, letters=None):
    """A made-up sheet full of boxes. Returns (ink image, [(kind, x, y, w, h)]). Boxes with a letter in every square are added to `letters`."""
    img = np.zeros((size * S, size * S), np.uint8)
    pen = max(2, int(round(S * rnd.uniform(.05, .17))))
    sloppy = rnd.uniform(.01, .1)
    def draw(pts, shake=.015):
        p = np.array(curve(pts, rnd, shake)) * S * 16
        cv2.polylines(img, [p.astype(np.int32)], False, 255, pen, cv2.LINE_AA, 4)
    used, boxes = np.zeros((size, size), bool), []
    for _ in range(160):
        kind = KINDS[rnd.integers(1, len(KINDS))] if rnd.random() < .93 else 'none'
        opts = SIZES.get(kind, [(1, 1), (2, 2), (3, 3), (1, 3), (2, 1)])
        w, h, *shape = opts[min(int(rnd.exponential(1.8)), len(opts) - 1)]
        if kind == 'none' and rnd.random() < .15: shape = [str(rnd.choice(list(SHAPES)))]; w, h = len(SHAPES[shape[0]][0]), len(SHAPES[shape[0]])
        x, y = rnd.integers(1, size - w), rnd.integers(1, size - h)
        mine = tuple(np.array([(b, a) for a, b in cells((x, y, w, h, *shape))]).T)
        if used[mine].any(): continue
        used[mine] = True
        boxes.append((kind, x, y, w, h, *shape))
        c = CORNERS[shape[0]] if shape else [(0, 0), (w, 0), (w, h), (0, h)]
        c = [(x + a, y + b) for a, b in c]; c.append(c[0])
        c = [(a + rnd.normal(0, sloppy), b + rnd.normal(0, sloppy)) for a, b in c]
        cut = [rnd.uniform(.3, .95) if rnd.random() < .06 and not shape else 0 for _ in c[1:]]     # rounded hull corners
        for n, (a, b) in enumerate(zip(c, c[1:])):
            a, b = np.array(a), np.array(b); long = np.hypot(*(b - a)); along = (b - a) / long; out = np.array([along[1], -along[0]])
            s, e = (rnd.uniform(-.06, .14), rnd.uniform(.86, 1.06)) if rnd.random() < .3 else (0, 1)
            s, e = max(s, cut[n] / long), min(e, 1 - cut[(n + 1) % len(cut)] / long)
            if long > 1.7 and rnd.random() < .1:                                        # the barrel of a side cannon
                m = rnd.uniform(.35, .65) * long; d = rnd.uniform(.2, .6); k = rnd.uniform(.28, .5)
                draw([a + along * s * long, a + along * (m - k), a + along * (m - k) + out * d, a + along * (m + k) + out * d, a + along * (m + k), a + along * e * long])
                if rnd.random() < .4: draw([a + along * (m - k), a + along * (m + k)])
            else:
                for _ in range(2 if rnd.random() < .15 else 1):                         # some lines are drawn twice
                    draw([a + along * s * long + rnd.normal(0, .03, 2), a + along * e * long + rnd.normal(0, .03, 2)])
            if cut[n]:
                before = np.array(c[n - 1]) if n else np.array(c[-2])
                back = (before - a) / np.hypot(*(before - a)); r = cut[n]
                bulge = a + (along + back) * r * .3 if rnd.random() < .7 else a + (along + back) * r * .5
                draw([a + back * r, bulge, a + along * r])
        # People keep a symbol's own proportions in a long box, more or less, and don't always centre it.
        side = min(w, h) * rnd.uniform(1, 1.5)
        k = rnd.uniform(0, 1) if rnd.random() < .8 else 0
        sw, sh = w + (min(side, w) - w) * k, h + (min(side, h) - h) * k
        free = .28
        px = x + w / 2 + rnd.normal(0, .055) * w + rnd.uniform(-free, free) * (w - sw)
        py = y + h / 2 + rnd.normal(0, .055) * h + rnd.uniform(-free, free) * (h - sh)
        if kind in ('antimatter', 'rangeExtender', 'shieldGenerator'): sw, sh = w, h; px, py = x + w / 2, y + h / 2
        else:
            k = rnd.uniform(.5, 1.08) if min(w, h) > 1 else rnd.uniform(.8, 1.08); sw *= k; sh *= k
        lean = rnd.normal(0, .1); turn = rnd.normal(0, .12) if kind not in ('antimatter', 'rangeExtender', 'tank') else rnd.normal(0, .04)
        if kind == 'none' and (w, h) == (2, 2) and rnd.random() < .5:       # four S were a pulsar once: now it is nothing, so the phone asks
            k = rnd.uniform(.6, 1.05)
            for a in (x, x + 1):
                for b in (y, y + 1):
                    mx, my = rnd.normal(.5, .07, 2)
                    for st in strokes('S', rnd): draw([(a + mx + (u - .5) * k, b + my + (v - .5) * k) for u, v in st], .008)
        # Weapon letters are often written once in every square instead of once in the box.
        often = {'arrow': .75, 'C': .6, 'L': .6, 'S': .6, 'M': .15}.get(kind, 0)
        if (min(w, h) == 1 and max(w, h) > 1 and rnd.random() < often):
            k = rnd.uniform(.55, 1.05) * (1.5 if kind in 'CL' and rnd.random() < .5 else 1)
            if letters is not None: letters.append((x, y, w, h))
            for a, b in sorted(cells((x, y, w, h, *shape))):
                mx, my = rnd.normal(.5, .06, 2)
                for st in strokes(kind, rnd): draw([(a + mx + (u - .5 - lean * (v - .5)) * k, b + my + (v - .5) * k) for u, v in st], .008)
        else:
          for st in strokes(kind, rnd):
            draw([(px + (u - .5 - (lean + turn) * (v - .5)) * sw, py + (v - .5 + turn * (u - .5)) * sh) for u, v in st], .01)
        if rnd.random() < .08:  # a stray mark
            a = np.array([x, y]) + rnd.uniform(0, 1, 2) * (w, h)
            draw([tuple(a), tuple(a + rnd.normal(0, .12, 2))], .01)
    for _ in range(3):  # hull lines
        a = rnd.uniform(0, size, 2); b = a + rnd.normal(0, 4, 2)
        draw([tuple(a), tuple(b)])
    img = cv2.GaussianBlur(img, (0, 0), rnd.uniform(.5, 1.6)).astype(np.float32) / 255
    if rnd.random() < .5:                                                               # pen that skips or fades
        fade = cv2.resize(rnd.random((size * 3, size * 3)).astype(np.float32), img.shape[::-1], interpolation=cv2.INTER_CUBIC)
        img = img * np.clip((fade - rnd.uniform(0, .12)) * 6, .15, 1)
    return np.clip(img * rnd.uniform(1, 1.6), 0, 1), boxes


def look(ink, x, y, w, h, shape=None):
    """The N x N view of a box that starts at (x, y), in paper squares."""
    if shape:                                   # squares inside the box that belong to other blocks are left out
        ink = ink[max(0, y - 1) * S:(y + h + 1) * S, max(0, x - 1) * S:(x + w + 1) * S].copy()
        dx, dy = min(1, x), min(1, y); g = int(.3 * S)
        for a, b in cells((0, 0, w, h)) - cells((0, 0, w, h, shape)):
            left, right = (0 if a == 0 else (a + dx) * S + g), ((a + 1 + dx) * S - g if a + 1 < w else ink.shape[1])
            top, low = (0 if b == 0 else (b + dy) * S + g), ((b + 1 + dy) * S - g if b + 1 < h else ink.shape[0])
            ink[top:low, left:right] = 0
        x, y = dx, dy
    m = MARGIN
    M = np.array([[(w + 2 * m) * S / N, 0, (x - m) * S], [0, (h + 2 * m) * S / N, (y - m) * S]], np.float32)
    k = (max(w, h) + 2 * m) * S / N
    src = ink if k < 1.6 else np.clip(cv2.GaussianBlur(ink, (0, 0), round(k) * .4) * 1.5, 0, 1) if shape else blurred(ink, k)
    return cv2.warpAffine(src, M, (N, N), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=0)


_blur = {}
def blurred(ink, k):
    key = (id(ink), round(k))
    if key not in _blur:
        if len(_blur) > 8: _blur.clear()
        _blur[key] = (ink, np.clip(cv2.GaussianBlur(ink, (0, 0), round(k) * .4) * 1.5, 0, 1))
    return _blur[key][1]


def features(views, sizes):
    """views: n x N x N, sizes: n x 2. Edge directions, a small picture and the box size."""
    v = np.stack([cv2.GaussianBlur(a, (0, 0), 1) for a in views])
    gx = np.zeros_like(v); gy = np.zeros_like(v)
    gx[:, :, 1:-1] = v[:, :, 2:] - v[:, :, :-2]; gy[:, 1:-1] = v[:, 2:] - v[:, :-2]
    mag, ang = np.hypot(gx, gy), (np.arctan2(gy, gx) % np.pi) / np.pi * 8
    out = []
    for b in range(8):
        d = np.abs(ang - b); d = np.minimum(d, 8 - d)
        ch = mag * np.clip(1 - d, 0, 1)
        out.append(ch.reshape(len(v), 8, 5, 8, 5).sum((2, 4)))
    hog = np.stack(out, -1).reshape(len(v), -1)
    hog /= np.sqrt((hog ** 2).mean(1, keepdims=True)) + .05
    small = v.reshape(len(v), 20, 2, 20, 2).mean((2, 4)).reshape(len(v), -1)
    sz = np.asarray(sizes, np.float32)
    extra = np.c_[sz / 2, sz[:, :1] / sz[:, 1:], sz[:, :1] == sz[:, 1:]]
    return np.concatenate([hog, small * 2, extra], 1).astype(np.float32)


VOTES = ('a_', 'b_', 'c_', 'd_', 'e_')         # five readers trained on different drawings vote on every box
PARTS = ('w1', 'b1', 'w2', 'b2', 'w3', 'b3')


def answer(net, f):
    w1, b1, w2, b2, w3, b3 = [net[k] for k in PARTS]
    a = np.maximum((f - net['mean']) / net['std'] @ w1 + b1, 0)
    a = np.maximum(a @ w2 + b2, 0)
    z = a @ w3 + b3
    z = np.exp(z - z.max(1, keepdims=True))
    return z / z.sum(1, keepdims=True)


def squares(r):
    return [(r[0] + i, r[1] + j, 1, 1) for j in range(r[3]) for i in range(r[2])]


class Reader:
    def __init__(self, path=os.path.join(HERE, 'symbols.npz')):
        d = np.load(path)
        *self.box, self.letter = [{k: d[p + k] for k in (*PARTS, 'mean', 'std')} for p in (*VOTES, 'l_')]

    def __call__(self, ink, rects):
        """Chances of each kind, one row per (x, y, w, h)."""
        if not len(rects): return np.zeros((0, len(KINDS)))
        f = features(np.stack([look(ink, *r) for r in rects]), [r[2:4] for r in rects])
        z = np.mean([answer(net, f) for net in self.box], 0)
        z[:, 0] *= .5; z /= z.sum(1, keepdims=True)         # training shows far more wrong boxes than a page has
        # In a long box the letters are too small to tell apart, so read them square by square.
        long = [i for i, r in enumerate(rects) if min(r[2:4]) == 1 and max(r[2:4]) > 1 and z[i, 0] < .9]
        if long:
            each = [c for i in long for c in squares(rects[i])]
            p = answer(self.letter, features(np.stack([look(ink, *c) for c in each]), [c[2:] for c in each]))
            at, group = 0, [KINDS.index(k) for k in LETTERS[1:]]
            for i in long:
                n = max(rects[i][2:4]); q = np.exp(np.log(p[at:at + n] + .02).mean(0)); at += n
                q /= q.sum()
                if q[0] < .5: z[i, 1:] *= .15; z[i, group] += (1 - z[i, 0] - z[i, 1:].sum()) * q[1:] / q[1:].sum()
        # A tall wide box is a C weapon's and a big square is never one, which settles narrow letters that could be either.
        for i, r in enumerate(rects):
            w, h = r[2:4]
            if min(w, h) > 1: z[i, [KINDS.index(k) for k in (('C',) if w == h else ('L', 'arrow', 'S') if h > w else ('L', 'arrow', 'C'))]] *= .1
        z[:, 1:] *= ((1 - z[:, 0]) / np.maximum(z[:, 1:].sum(1), 1e-9))[:, None]      # how sure it is that there is a block stays the same
        # Each odd shape holds one symbol, and two of those symbols need their shape.
        for i, r in enumerate(rects):
            only = HOLDS.get(r[4]) if len(r) > 4 else None
            bad = [k for k, n in enumerate(KINDS) if k and (n != only if only else n in ('antimatter', 'rangeExtender'))]
            z[i, 0] += z[i, bad].sum(); z[i, bad] = 0
        return z


def samples(seed, scenes):
    rnd = np.random.default_rng(seed)
    X, Z, Y, LX, LY = [], [], [], [], []
    from boxes import border_scores
    for _ in range(scenes):
        lettered = []
        ink, boxes = scene(rnd, letters=lettered)
        real = {b[1:]: b[0] for b in boxes}
        picks = list(real.items())
        # Wrong boxes that the box finder would also try are the lessons that matter most.
        wrong = [r for r, s in border_scores(ink) if r not in real]
        rnd.shuffle(wrong)
        picks += [(tuple(r), 'none') for r in wrong[:int(len(real) * .6)]]
        for r, kind in picks:
            X.append(look(ink, *r)); Z.append(r[2:4]); Y.append(KINDS.index(kind))
        for r, kind in real.items():
            if min(r[2:4]) > 1 or max(r[2:4]) < 2 or len(r) > 4: continue
            for c in squares(r): LX.append(look(ink, *c)); LY.append(LETTERS.index(kind) if r in lettered and kind in LETTERS else 0)
    return features(np.stack(X), Z), np.array(Y), features(np.stack(LX), [(1, 1)] * len(LX)), np.array(LY)


def train():
    from concurrent.futures import ProcessPoolExecutor
    jobs = min(12, max(1, (os.cpu_count() or 2) // 2))
    with ProcessPoolExecutor(jobs) as pool:
        parts = list(pool.map(samples, range(1, 74), [90] * 73))
    # Every reader misses another fifth of the drawings.
    nets, todo = {}, []
    for v, p in enumerate(VOTES): todo.append((p, [q for i, q in enumerate(parts[1:]) if i % 5 != v], 0, KINDS))
    todo.append(('l_', parts[1:], 2, LETTERS))
    with ProcessPoolExecutor(6) as pool:
        jobs = [(p, pool.submit(fit, *[np.concatenate([q[i] for q in some]) for i in (k, k + 1)], *parts[0][k:k + 2], names)) for p, some, k, names in todo]
        for p, job in jobs: nets.update({p + a: v for a, v in job.result().items()})
    np.savez_compressed(os.path.join(HERE, 'symbols.npz'), **nets)


def fit(X, Y, Xt, Yt, KINDS):
    mean, std = X.mean(0), X.std(0) + .05
    X, Xt = (X - mean) / std, (Xt - mean) / std
    print(len(X), 'made-up boxes')
    rnd = np.random.default_rng(0)
    dims = [X.shape[1], 224, 112, len(KINDS)]
    P = []
    for a, b in zip(dims, dims[1:]): P += [rnd.normal(0, np.sqrt(2 / a), (a, b)).astype(np.float32), np.zeros(b, np.float32)]
    M, V = [np.zeros_like(p) for p in P], [np.zeros_like(p) for p in P]
    step, epochs = 0, 14
    def forward(x, drop=False):
        a1 = np.maximum(x @ P[0] + P[1], 0)
        if drop: a1 *= (rnd.random(a1.shape) > .3) / .7
        a2 = np.maximum(a1 @ P[2] + P[3], 0)
        z = a2 @ P[4] + P[5]; z = np.exp(z - z.max(1, keepdims=True))
        return a1, a2, z / z.sum(1, keepdims=True)
    total = epochs * (len(X) // 256)
    for e in range(epochs):
        order = rnd.permutation(len(X))
        for i in range(0, len(X) - 255, 256):
            x, y = X[order[i:i + 256]], Y[order[i:i + 256]]
            a1, a2, p = forward(x, True)
            t = np.full_like(p, .05 / len(KINDS)); t[np.arange(len(y)), y] += .95
            g3 = (p - t) / len(y)
            g2 = (g3 @ P[4].T) * (a2 > 0); g1 = (g2 @ P[2].T) * (a1 > 0)
            G = [x.T @ g1, g1.sum(0), a1.T @ g2, g2.sum(0), a2.T @ g3, g3.sum(0)]
            step += 1; lr = 1.5e-3 * (1 - step / (total + 1))
            for k in range(6):
                M[k] = .9 * M[k] + .1 * G[k]; V[k] = .999 * V[k] + .001 * G[k] ** 2
                P[k] -= (lr * (M[k] / (1 - .9 ** step) / (np.sqrt(V[k] / (1 - .999 ** step)) + 1e-7) + (1e-5 * P[k] if k % 2 == 0 else 0))).astype(np.float32)
    guess = forward(Xt)[2].argmax(1)
    print('unseen made-up boxes right:', f'{(guess == Yt).mean():.1%}')
    for k, n in enumerate(KINDS): print(f'  {n:13}{(guess[Yt == k] == k).mean():.1%}')
    mean, std, P = mean.astype(np.float32), std.astype(np.float32), [p.astype(np.float32) for p in P]
    return dict(mean=mean, std=std, **dict(zip(PARTS, P)))


if __name__ == '__main__':
    train()
