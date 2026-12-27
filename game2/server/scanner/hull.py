"""Finds the outline of the ship, and the notches of weapons that fire sideways."""
import cv2
import numpy as np

from .shapes import S, as_box, cells

ROUND = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(S * .3) | 1,) * 2)


def thicken(ink):
    """Pen lines a little wider than drawn, for `notch`."""
    return cv2.dilate((ink > .4).astype(np.uint8), np.ones((3, 3), np.uint8))


def notch(on, b, boxes=()):
    """The side with a little box sticking out of a weapon: 'left', 'right' or None. `on` comes from `thicken`."""
    W = on.shape[1]
    taken = set().union(*[cells(as_box(o)) for o in boxes]) if len(boxes) else set()       # no notch where another block touches
    best = (0, 0.0, 0.0)
    for side in (-1, 1):
        edge = (b['x'] + (b['w'] if side > 0 else 0)) * S
        top, low = b['y'] * S, (b['y'] + b['h']) * S
        reach = int(.85 * S)
        out = b['x'] + (b['w'] if side > 0 else -1)
        if edge + side * reach < 0 or edge + side * reach >= W: continue
        strip = on[top:low, edge:edge + reach] if side > 0 else on[top:low, edge - reach:edge][:, ::-1]
        for d in range(int(.18 * S), int(.68 * S)):
            line = cv2.morphologyEx(strip[:, d:d + 3].max(1)[:, None], cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8))[:, 0]
            cuts = np.flatnonzero(np.diff(np.r_[0, line, 0])).reshape(-1, 2)
            for a, z in cuts:
                long, mid = (z - a) / S, (a + z) / 2 / (low - top)
                if not (.35 < long < 1.4 and long < .85 * b['h'] and .2 < mid < .8): continue
                # A little slack: a notch may be drawn slightly over the line of the next square.
                if any((out, b['y'] + k) in taken for k in range(int((a + 4) / S), int((z - 5) / S) + 1)): continue
                # Both ends must lead straight back to the block, with nothing drawn above or below: a border that only bulges slopes back.
                half = np.s_[int(d * .55):d]
                ends = min(strip[max(0, e - 5):e + 6, half].max(0).mean() for e in (a, z))
                free = max(strip[max(0, a - 9):max(1, a - 4), half].mean(), strip[z + 4:z + 9, half].mean() if z + 5 < len(strip) else 1)
                score = ends * (1 - free) * (1 - abs(mid - .5)) + d * 1e-4
                if ends > .75 and free < .35 and score > best[2]: best = (side, d / S, score)
    return {-1: 'left', 1: 'right'}.get(best[0])


def _filled(ink, boxes):
    """Everything the drawn lines enclose, with a blank square added around the page."""
    on = (ink > 0.35).astype(np.uint8)
    for b in boxes:
        for x, y in cells(as_box(b)): on[y * S:(y + 1) * S, x * S:(x + 1) * S] = 1
    fill = np.zeros((on.shape[0] + 2 * S, on.shape[1] + 2 * S), np.uint8)
    on = cv2.morphologyEx(cv2.copyMakeBorder(on, S, S, S, S, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, ROUND)
    cs, _ = cv2.findContours(on, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(fill, cs, -1, 1, -1)
    return cv2.morphologyEx(fill, cv2.MORPH_OPEN, ROUND)       # stray pen tails


def find_hull(ink, boxes):
    """Outlines around everything drawn that holds a box, in page squares. Doodles beside the ship are dropped."""
    if not boxes: return []
    fill = _filled(ink, boxes)
    out = []
    cs, _ = cv2.findContours(fill, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    for c in cs:
        inside = [b for b in boxes for x, y in [max(cells(as_box(b)))] if cv2.pointPolygonTest(c, (float((x + 1.5) * S), float((y + 1.5) * S)), False) >= 0]
        if not inside: continue
        p = cv2.approxPolyDP(c, S * 0.16, True)[:, 0] / S - 1
        out.append([[round(float(x) * 4) / 4, round(float(y) * 4) / 4] for x, y in p])
    clean = []
    for p in out:
        q = [a for a, b in zip(p, p[1:] + p[:1]) if a != b]
        if len(q) >= 3: clean.append(q)
    return clean
