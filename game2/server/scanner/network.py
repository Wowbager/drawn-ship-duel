"""A second, better look at boxes: a network that sees the picture itself and not only the pen. It was trained by `training/net.py` on a graphics card and
runs here on the processor. That takes a few hundredths of a second for each box, so it only looks at boxes that `reader.py` thinks may hold something."""
import os

import cv2
import numpy as np

from .reader import UNFIT
from .shapes import S, fits

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'symbols.onnx')
N, ROOM = 128, .35               # pixels of a view, and squares around the box. The same as in training/net.py
SOME = 32                        # boxes at a time
MAYBE = .9                       # what the first reader is this sure is no block isn't looked at again
MOST = 130                       # nor are more boxes than this on one page: the fullest real ship needs some 100
SAY = .6                         # how much the second look counts


class Network:
    def __init__(self, file=FILE): self.net = cv2.dnn.readNetFromONNX(file)

    def __call__(self, page, rects):
        """How likely each of the reader's names is, for plain boxes in squares of the ship."""
        if not len(rects): return np.zeros((0, 21), np.float32)
        ship, out = page.ship, []
        # The finest picture there is, and smaller ones for larger boxes.
        pictures = {S: ship.flat, S // 2: cv2.resize(ship.flat, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)}
        if page.scale == 2: pictures[2 * S] = page.flat
        v = np.stack([view(pictures, ship.ink, r) for r in rects])
        w, h = (np.array([r[k] for r in rects], np.float32)[:, None] for k in (2, 3)); size = np.concatenate([w / 2, h / 2, w / h, (w == h).astype(np.float32)], 1)
        for i in range(0, len(v), SOME):
            self.net.setInput(v[i:i + SOME], 'view'); self.net.setInput(size[i:i + SOME], 'size'); out.append(self.net.forward().copy())
        z = np.concatenate(out).astype(np.float64); z = np.exp(z - z.max(1, keepdims=True)); return z / z.sum(1, keepdims=True)


class Closer:
    """Reads like `Reader`, and looks at everything on this page that may be a block a second time."""

    def __init__(self, reader, network, page, dx=0, dy=0):
        self.reader, self.network, self.page, self.move, self.names = reader, network, page, (dx / 2, dy / 2), reader.names

    def at(self, page, dx=0, dy=0): return Closer(self.reader, self.network, page, dx, dy)

    def __call__(self, ink, rects):
        p = self.reader(ink, rects)
        some = [i for i in np.argsort(p[:, 0]) if p[i, 0] < MAYBE and len(rects[i]) == 4][:MOST] if len(rects) else []
        if not some: return p
        q = self.network(self.page, [(rects[i][0] + self.move[0], rects[i][1] + self.move[1], *rects[i][2:]) for i in some])
        for i, z in zip(some, q):
            z = z * [1 if not 0 < k < len(self.names) - 1 or fits(n, *rects[i][2:4]) else UNFIT for k, n in enumerate(self.names)]
            both = np.exp(SAY * np.log(z / z.sum() + 1e-4) + (1 - SAY) * np.log(p[i] + 1e-4)); p[i] = both / both.sum()
        return p


def view(pictures, ink, r):
    """What the network sees of a box: three colours with the paper as white, the pen, and where the box is."""
    x, y, w, h = r[:4]; side = max(w, h) + 2 * ROOM; x0, y0 = x + w / 2 - side / 2, y + h / 2 - side / 2
    want = 2 * S / 2 ** float(np.clip(np.round(np.log2(side * 2 * S / N)), 0, 2)); p = min(pictures, key=lambda k: abs(k - want))
    def cut(a, p):
        k = side * p / N; return cv2.warpAffine(a, np.array([[k, 0, x0 * p + k / 2 - .5], [0, k, y0 * p + k / 2 - .5]]), (N, N), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    c = cut(pictures[p], p) / 255; paper = np.maximum(np.quantile(c.reshape(-1, 3)[::7], .8, axis=0), .05); out = np.zeros((5, N, N), np.float32)
    out[:3] = np.clip(c / paper, 0, 1.2).transpose(2, 0, 1); out[3] = cut(ink, S)
    at = (np.arange(N) + .5) * side / N; out[4] = np.outer((y0 + at > y) & (y0 + at < y + h), (x0 + at > x) & (x0 + at < x + w))
    return out
