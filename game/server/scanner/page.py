"""Straightens a photo of squared paper, using the printed squares as the ruler."""
from dataclasses import dataclass, replace

import cv2
import numpy as np

from .errors import NO_DRAWING, NO_GRID, ScanError
from .grid import follow_grid, smooth_map
from .ink import find_pen
from .shapes import S

FINE = 8                # every so many pixels the exact place in the photo is worked out; it hardly bends in between


@dataclass(frozen=True)
class Page:
    """A straightened page, S pixels per paper square."""
    flat: np.ndarray    # the picture
    ink: np.ndarray     # how surely each pixel is pen, 0 to 1
    inside: np.ndarray  # 1 where there is squared paper
    step: float         # pixels per square in the photo

    @property
    def columns(self): return self.ink.shape[1] // S

    @property
    def rows(self): return self.ink.shape[0] // S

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


def _straighten(img, least, enlarge=False):
    long = max(img.shape[:2])
    scale = min(4, 1800 / long) if long > 1800 or enlarge else 1.0
    if scale != 1: img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    lat = follow_grid(img, least)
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
