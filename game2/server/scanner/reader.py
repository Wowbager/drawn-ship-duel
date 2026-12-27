"""Recognises the symbol in a box. The weights in symbols.npz come from train.py."""
import os

import cv2
import numpy as np

from .pens import FORMS, LETTERS, REPEATED
from .shapes import HOLDS, S, SHAPE_OF, SYMBOLS, cells, fits

WEIGHTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'symbols.npz')
N, MARGIN = 40, 0.25             # every box is looked at as N x N pixels, with a quarter square around it
UNFIT = .25                      # what is left of a guess that has no part of this size
VOTES = 5                        # this many readers, trained on different drawings, vote on every box
LAYERS = ('w1', 'b1', 'w2', 'b2', 'w3', 'b3')
COARSE = 8                       # pixels per square of the small copy that shows where in its box a symbol sits
SQUARES = ['other', *REPEATED]   # what the reader of single squares answers


class Eye:
    """Looks at boxes on one page."""

    def __init__(self, ink):
        self.ink, self.soft = ink, {}
        self.small = cv2.resize(ink, (ink.shape[1] * COARSE // S, ink.shape[0] * COARSE // S), interpolation=cv2.INTER_AREA)

    def _blurred(self, k):
        k = round(k)
        if k not in self.soft: self.soft[k] = np.clip(cv2.GaussianBlur(self.ink, (0, 0), k * .4) * 1.5, 0, 1)
        return self.soft[k]

    def whole(self, x, y, w, h, shape=None):
        """The box, stretched to a square picture."""
        ink = self.ink
        k = (max(w, h) + 2 * MARGIN) * S / N
        if shape:                                   # squares inside the box that belong to other blocks are left out
            ink = ink[max(0, y - 1) * S:(y + h + 1) * S, max(0, x - 1) * S:(x + w + 1) * S].copy()
            dx, dy = min(1, x), min(1, y); g = int(.3 * S)
            for a, b in cells((0, 0, w, h)) - cells((0, 0, w, h, shape)):
                left, right = (0 if a == 0 else (a + dx) * S + g), ((a + 1 + dx) * S - g if a + 1 < w else ink.shape[1])
                top, low = (0 if b == 0 else (b + dy) * S + g), ((b + 1 + dy) * S - g if b + 1 < h else ink.shape[0])
                ink[top:low, left:right] = 0
            x, y = dx, dy
            if k >= 1.6: ink = np.clip(cv2.GaussianBlur(ink, (0, 0), round(k) * .4) * 1.5, 0, 1)
        elif k >= 1.6: ink = self._blurred(k)
        return _view(ink, x - MARGIN, y - MARGIN, w + 2 * MARGIN, h + 2 * MARGIN)

    def close(self, x, y, w, h, shape=None):
        """Only the symbol, in its own proportions: people draw small in large boxes."""
        c, m = COARSE, 2
        part = self.small[y * c + m:(y + h) * c - m, x * c + m:(x + w) * c - m]
        total = float(part.sum())
        if total < .5: cx, cy, side = x + w / 2, y + h / 2, float(min(w, h))
        else:
            px, py = part.sum(0) / total, part.sum(1) / total
            u, v = np.arange(len(px)), np.arange(len(py))
            mx, my = float(px @ u), float(py @ v)
            spread = max(float(px @ (u - mx) ** 2), float(py @ (v - my) ** 2)) ** .5 / c
            cx, cy = x + (mx + m + .5) / c, y + (my + m + .5) / c
            side = min(max(spread * 4.2 + .1, .5), max(w, h) + .2)
        k = side * S / N
        return _view(self.ink if k < 1.6 else self._blurred(k), cx - side / 2, cy - side / 2, side, side)


def _view(ink, x, y, w, h):
    M = np.array([[w * S / N, 0, x * S], [0, h * S / N, y * S]], np.float32)
    return cv2.warpAffine(ink, M, (N, N), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=0)


def _directions(v):
    """How much edge there is in each of 8 directions, in 8 x 8 parts of every view."""
    gx = np.zeros_like(v); gy = np.zeros_like(v)
    gx[:, :, 1:-1] = v[:, :, 2:] - v[:, :, :-2]; gy[:, 1:-1] = v[:, 2:] - v[:, :-2]
    mag, ang = np.hypot(gx, gy), (np.arctan2(gy, gx) % np.pi) / np.pi * 8
    out = []
    for b in range(8):
        d = np.abs(ang - b); d = np.minimum(d, 8 - d)
        out.append((mag * np.clip(1 - d, 0, 1)).reshape(len(v), 8, 5, 8, 5).sum((2, 4)))
    hog = np.stack(out, -1).reshape(len(v), -1)
    return hog / (np.sqrt((hog ** 2).mean(1, keepdims=True)) + .05)


def features(eye, rects):
    """What the readers see of each box: edges and a small picture of the whole box, the same of its symbol alone, and its size."""
    whole = np.stack([cv2.GaussianBlur(eye.whole(*r), (0, 0), 1) for r in rects])
    close = np.stack([cv2.GaussianBlur(eye.close(*r), (0, 0), 1) for r in rects])
    small = lambda v, n: v.reshape(len(v), n, N // n, n, N // n).mean((2, 4)).reshape(len(v), -1) * 2
    size = np.array([r[2:4] for r in rects], np.float32)
    extra = np.c_[size / 2, size[:, :1] / size[:, 1:], size[:, :1] == size[:, 1:]]
    return np.concatenate([_directions(whole), small(whole, 20), _directions(close), small(close, 10), extra], 1).astype(np.float32)


def answer(net, f):
    w1, b1, w2, b2, w3, b3 = [net[k] for k in LAYERS]
    a = np.maximum((f - net['mean']) / net['std'] @ w1 + b1, 0)
    a = np.maximum(a @ w2 + b2, 0)
    z = a @ w3 + b3
    z = np.exp(z - z.max(1, keepdims=True))
    return z / z.sum(1, keepdims=True)


def squares(r):
    return [(r[0] + i, r[1] + j, 1, 1) for j in range(r[3]) for i in range(r[2])]


AT = {form: i for i, form in enumerate(FORMS)}
_columns = lambda forms: [AT[f] for f in forms]


class Reader:
    """Call it with a page and boxes to get, per box, how likely each of `names` is."""
    names = ['none', *SYMBOLS, 'turned']

    def __init__(self, path=WEIGHTS):
        with np.load(path) as d:
            net = lambda p: {k: d[f'{p}_{k}'].astype(np.float32) for k in (*LAYERS, 'mean', 'std')}
            self.votes, self.square = [net(f'v{i}') for i in range(VOTES)], net('square')

    def __call__(self, ink, rects):
        if not len(rects): return np.zeros((0, len(self.names)))
        z = self._forms(Eye(ink), rects)
        out = np.concatenate([z[:, :1 + len(SYMBOLS)], z[:, -1:]], 1)
        for letter, symbol in LETTERS.items(): out[:, AT[symbol]] += z[:, AT[letter]]
        return out

    def _forms(self, eye, rects):
        f = features(eye, rects)
        z = np.mean([answer(net, f) for net in self.votes], 0).astype(np.float64)
        z[:, 0] *= .5; z /= z.sum(1, keepdims=True)         # training shows far more wrong boxes than a page has
        self._read_squares(eye, rects, z)
        # A tall wide box is a C weapon's and a big square is never one, which settles narrow letters that could be either.
        for i, r in enumerate(rects):
            w, h = r[2:4]
            if min(w, h) > 1: z[i, _columns(('C',) if w == h else ('L', 'missile', 'S') if h > w else ('L', 'missile', 'C'))] *= .1
        z[:, 1:] *= ((1 - z[:, 0]) / np.maximum(z[:, 1:].sum(1), 1e-9))[:, None]      # how sure it is that there is a block stays the same
        # A symbol the game doesn't have in this size is probably another one.
        for i, r in enumerate(rects):
            z[i, [k for k, n in enumerate(FORMS) if n in SYMBOLS or n in LETTERS if not fits(LETTERS.get(n, n), *r[2:4]) and not (len(r) > 4 and r[4])]] *= UNFIT
        z[:, 1:] *= ((1 - z[:, 0]) / np.maximum(z[:, 1:].sum(1), 1e-9))[:, None]
        # Each odd shape holds one symbol, and antimatter needs its shape.
        for i, r in enumerate(rects):
            only = HOLDS.get(r[4]) if len(r) > 4 else None
            bad = [k for k, n in enumerate(FORMS) if k and (n != only if only else n in SHAPE_OF)]
            z[i, 0] += z[i, bad].sum(); z[i, bad] = 0
        return z

    def _read_squares(self, eye, rects, z):
        """In a long box, repeated symbols are too small to tell apart, so read them square by square."""
        long = [i for i, r in enumerate(rects) if min(r[2:4]) == 1 and max(r[2:4]) > 1 and z[i, 0] < .9]
        if not long: return
        p = answer(self.square, features(eye, [c for i in long for c in squares(rects[i])]))
        at, group = 0, _columns(REPEATED)
        for i in long:
            n = max(rects[i][2:4]); q = np.exp(np.log(p[at:at + n] + .02).mean(0)); at += n
            q /= q.sum()
            if q[0] < .5: z[i, 1:] *= .15; z[i, group] += (1 - z[i, 0] - z[i, 1:].sum()) * q[1:] / q[1:].sum()
