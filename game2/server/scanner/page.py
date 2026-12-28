"""Straightens a photo of squared paper, using the printed squares as the ruler."""
from dataclasses import dataclass, replace

import cv2
import numpy as np

from .boxes import edges
from .errors import NO_DRAWING, NO_GRID, ScanError
from .grid import follow_grid, smooth_map
from .ink import find_pen
from .shapes import S

FROM_FAR = (800, 1100)   # pixels along the long side, for photos taken from very near
FEW = 16                # crossings that are enough then. The smallest ship with half a square around it has some 20
NEAR = 20               # a photo with fewer squares than this along its long side was taken from very near
THINNER = 1.3           # how much stronger pen counts once a page was made half as large
FINE = 8                # every so many pixels the exact place in the photo is worked out; it hardly bends in between


@dataclass(frozen=True)
class Page:
    """A straightened page, S pixels per printed square. Symbols are easier to draw on 2 by 2 printed squares, so a square of the ship may be
    larger than a printed one. The page always keeps every detail; `ship` is the same page as the reader wants it."""
    flat: np.ndarray    # the picture
    ink: np.ndarray     # how surely each pixel is pen, 0 to 1
    inside: np.ndarray  # 1 where there is squared paper
    step: float         # pixels per printed square in the photo
    scale: int = 1      # printed squares along one square of the ship, 1 or 2. With 2 the ship's lines are the even ones

    @property
    def columns(self): return self.ink.shape[1] // (S * self.scale)

    @property
    def rows(self): return self.ink.shape[0] // (S * self.scale)

    @property
    def ship(self):
        """The page with S pixels per square of the ship."""
        if self.scale == 1: return self
        half = lambda a, how: cv2.resize(a, (a.shape[1] // 2, a.shape[0] // 2), interpolation=how)
        # A pen line is only half as wide now, so it needs to be a little stronger to count as much.
        ink = np.clip(half(self.ink, cv2.INTER_AREA) * THINNER, 0, 1)
        return Page(half(self.flat, cv2.INTER_AREA), ink, half(self.inside, cv2.INTER_NEAREST), self.step * 2)

    def scaled(self, to):
        """The same page for a ship drawn with this many printed squares per square. For 2, empty rows and columns are added so that its lines are the even ones."""
        if to == self.scale: return self
        if to == 1: return replace(self, scale=1)
        hor, ver = edges(self.ink)
        full = lambda e: float(np.clip(e - .6, 0, 1).sum())
        left, up = int(full(ver[:, 1::2]) > full(ver[:, ::2])), int(full(hor[1::2]) > full(hor[::2]))
        return replace(self, scale=2).grown(left, up, (self.ink.shape[1] // S + left) % 2, (self.ink.shape[0] // S + up) % 2)

    def grown(self, left, up, right, down):
        """With this many empty printed squares more at the sides."""
        if not (left or up or right or down): return self
        paper = [float(v) for v in np.median(self.flat[::7, ::7].reshape(-1, 3), 0)]
        more = lambda a, value=0: cv2.copyMakeBorder(a, up * S, down * S, left * S, right * S, cv2.BORDER_CONSTANT, value=value)
        return replace(self, flat=more(self.flat, paper), ink=more(self.ink), inside=more(self.inside))

    def turned(self, quarters):
        """Turned by quarter turns, counterclockwise."""
        if quarters % 4 == 0: return self
        turn = lambda a: np.ascontiguousarray(np.rot90(a, quarters))
        return replace(self, flat=turn(self.flat), ink=turn(self.ink), inside=turn(self.inside))


def straighten(img, least=40):
    """Straightens a photo or a screenshot. Small, crisp pictures have hair-thin squares that are easier to follow enlarged."""
    if max(img.shape[:2]) < 1500:
        try: return _straighten(img, least, enlarge=True)
        except ScanError: pass
    return _straighten(img, least)


def ways_to_see(img):
    """Straightens a photo in different ways, the likeliest first. The caller reads each page and stops at the first that makes sense.

    A small ship that fills the picture leaves only a few, very large squares. In a smaller copy they are as easy to follow as those of a
    whole page. Going through everything at full size takes long, so that comes last, and only when nothing was found at full size before."""
    clear = False
    try: yield _straighten(img, 40, enlarge=max(img.shape[:2]) < 1500, quick=True); clear = True
    except ScanError: pass
    for look in FROM_FAR:
        try: page = _straighten(img, FEW, look=look)
        except ScanError as e:
            # Either there is no drawing, or these were not the real squares. Only the full search can tell.
            if str(e) == NO_DRAWING: break
            continue
        # Squares of a usual size that were hard to follow come out better at full size.
        if page.step * NEAR > min(1800, max(img.shape[:2])): yield page
    if not clear: yield straighten(img)


def _straighten(img, least, enlarge=False, look=None, quick=False):
    """`look`: the squares are searched in a copy whose long side is this many pixels. `quick`: only a grid that is plain to see counts."""
    long = max(img.shape[:2])
    scale = min(4, 1800 / long) if long > 1800 or enlarge else 1.0
    if scale != 1: img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    if look and look < max(img.shape[:2]):
        k = look / max(img.shape[:2])
        lat = {q: (p + .5) / k - .5 for q, p in follow_grid(cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), least, most=2 * NEAR ** 2).items()}
    else: lat = follow_grid(img, least, quick)
    ij = np.array(list(lat), np.float64)
    at, _, keep = smooth_map(list(lat), list(lat.values()), 5 if len(lat) > 250 else 3 if len(lat) >= 40 else 2)
    ij = ij[keep]
    c = ij.mean(0)
    step = float(np.sqrt(abs(np.linalg.det(np.stack([at(c[0] + .5, c[1]) - at(c[0] - .5, c[1]), at(c[0], c[1] + .5) - at(c[0], c[1] - .5)])))))
    if not step > 11: raise ScanError(NO_GRID)
    i0, j0 = np.floor(ij.min(0)).astype(int) - 1
    i1, j1 = np.ceil(ij.max(0)).astype(int) + 1
    mx, my = _places(at, i0, j0, (i1 - i0) * S, (j1 - j0) * S)
    # The smooth fit is within a fraction of a square; local leftovers are paper wrinkles.
    flat = cv2.remap(img, mx, my, cv2.INTER_AREA if step > S * 1.5 else cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    inside = ((mx > 1) & (my > 1) & (mx < img.shape[1] - 2) & (my < img.shape[0] - 2)).astype(np.uint8)
    beyond = inside == 0
    # Only trust the part of the picture that really is squared paper: a screen or a desk around it is not the page.
    # Paper has a simple outline, and drawn lines may hide the print inside it.
    paper = np.zeros_like(inside)
    cv2.fillPoly(paper, [cv2.convexHull(((ij - [i0, j0]) * S).astype(np.int32))], 1)
    inside &= cv2.dilate(paper, np.ones((S + 1,) * 2, np.uint8))              # the last crossing is up to a square from the edge
    ink = find_pen(flat, inside)
    # The player gets to see this picture, so what the photo doesn't show looks like empty paper, not like a black hole.
    if inside.any(): flat[beyond] = np.median(flat[::7, ::7][inside[::7, ::7] > 0], 0)
    if (ink > 0.5).sum() < 600: raise ScanError(NO_DRAWING)
    return Page(flat, ink, inside, step)


def _places(at, i0, j0, W, H):
    """Where in the photo each pixel of the straightened page comes from."""
    coarse = lambda n: np.arange(0, n + FINE, FINE)
    gx, gy = np.meshgrid(coarse(W) / S + i0, coarse(H) / S + j0)
    m = at(gx, gy).astype(np.float32)
    x, y = np.meshgrid((np.arange(W, dtype=np.float32) + .5) / FINE, (np.arange(H, dtype=np.float32) + .5) / FINE)
    return cv2.remap(m[..., 0], x, y, cv2.INTER_LINEAR), cv2.remap(m[..., 1], x, y, cv2.INTER_LINEAR)
