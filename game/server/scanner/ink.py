"""Tells pen from printed squares and paper."""
import cv2
import numpy as np

from .shapes import S


def flatten(img):
    """Divides out uneven light, so paper is about 1.0 everywhere in every channel."""
    k = max(31, min(img.shape[:2]) // 12) | 1
    small = cv2.resize(img, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    ks = max(9, k // 4) | 1
    bg = cv2.morphologyEx(small, cv2.MORPH_CLOSE, np.ones((ks // 2 | 1,) * 2, np.uint8))
    bg = cv2.GaussianBlur(bg, (ks, ks), 0)
    bg = cv2.resize(bg, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR)
    return np.clip(img.astype(np.float32) / np.maximum(bg.astype(np.float32), 8), 0, 1.2)


def split_ink(img, swap=False):
    """Returns (ink, grid): how much each pixel looks like blue pen, and like a grey printed line. Both 0 to 1."""
    f = flatten(cv2.GaussianBlur(img, (3, 3), 0))
    b, g, r = cv2.split(f)
    blue = np.clip(b - r, 0, 1)                       # pen absorbs red much more than blue; grey print does not
    noise = float(np.median(np.abs(b - r))) * 1.5
    # Pens and lamps differ, so measure how strong this pen is here instead of using one fixed limit.
    pen = blue[blue > max(0.09, 3 * noise)]
    if pen.size < 500: pen = np.ones(1)                 # not a blue pen; the grid is followed first and the pen found later
    full = float(np.percentile(pen, 80))
    k = max(31, min(img.shape[:2]) // 14) | 1
    local = cv2.dilate(cv2.resize(blue, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), np.ones((k // 4 | 1,) * 2, np.uint8))
    local = cv2.resize(cv2.blur(local, (k // 4 | 1,) * 2), (img.shape[1], img.shape[0]))
    strength = np.clip(local, 0.55 * full, full)
    floor = np.maximum(0.28 * strength, 2.5 * noise)
    ink = np.clip((blue - floor) / (0.3 * strength), 0, 1)
    # A stroke that fades is still a stroke: keep faint pen where it touches clear pen.
    faint = np.maximum(0.13 * strength, 2 * noise)
    _, label = cv2.connectedComponents((blue > faint).astype(np.uint8), connectivity=8)
    sure = np.bincount(label.ravel(), (ink > 0.8).ravel()) > 6
    sure[0] = False
    ink = np.maximum(ink, sure[label] * np.clip((blue - faint) / (0.2 * strength), 0, 1))
    # Any other pen: clearly darker than print. A blue pen does not need this, and dark print would be taken for pen.
    dark = np.clip(((1 - (r + g + b) / 3) - .36) / .1, 0, 1)
    drawn = ink[dark > .5]
    other = drawn.size > 0 and float((drawn > .3).mean()) < .5
    if other != swap: ink = np.maximum(ink, dark)
    near = cv2.dilate((ink > 0.1).astype(np.uint8), np.ones((5, 5), np.uint8))
    grey = np.clip(1 - (r + g + b) / 3, 0, 0.35) / 0.35
    # Local contrast only: wide shadows are not grid lines.
    grey = np.clip(grey - cv2.blur(grey, (31, 31)), 0, 1)
    return ink, grey * (near == 0), near


def find_pen(flat, inside):
    """Finds the pen on a straightened page, whatever its colour.

    The printed lines are now in known places, so anything dark between them must be pen. That shows what this pen looks
    like in this photo, and what the print looks like, and so how to tell them apart where they cross.
    """
    soft = cv2.GaussianBlur(flat, (0, 0), S * 0.035)
    small = cv2.resize(soft, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    ok = cv2.resize(inside, small.shape[1::-1], interpolation=cv2.INTER_NEAREST)
    # Paper is the most common thing within a square or two, so the local median is paper. It also keeps sharp page edges sharp.
    n = S // 4 * 2 - 1
    small[ok == 0] = np.median(small[ok > 0], 0) if ok.any() else 0
    bg = cv2.medianBlur(cv2.dilate(small, np.ones((5, 5), np.uint8)), n)
    bg = cv2.resize(bg, flat.shape[1::-1]).astype(np.float32)
    c = np.clip(1 - soft.astype(np.float32) / np.maximum(bg, 6), -.2, 1)      # how much of each colour is missing
    H, W = inside.shape
    i, j = np.arange(W) % S, np.arange(H) % S
    away = np.minimum(np.minimum(i, S - i)[None, :], np.minimum(j, S - j)[:, None])
    use = cv2.erode(inside, np.ones((S // 2 + 1,) * 2, np.uint8), borderValue=0) > 0
    between, line = use & (away > S * .17), use & (away <= 1)
    dark = c.mean(2)
    paper = between & (dark <= np.percentile(dark[between], 70)) if between.any() else between
    if paper.sum() < 2000: return np.zeros((H, W), np.float32)
    base = np.median(c[paper], 0)
    c -= base; dark = c.mean(2)
    noise = np.cov(c[paper].T) + np.eye(3) * 2e-5
    spread = float(np.sqrt(np.trace(noise) / 3))
    mark = (dark > max(.07, 5 * spread)) & (inside > 0)
    # No pen stroke is a third of a square thick: that is a shadow, a screen edge or the desk.
    disc = lambda d: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(S * d) | 1,) * 2)
    thick = cv2.dilate(cv2.morphologyEx(mark.astype(np.uint8), cv2.MORPH_OPEN, disc(.4)), disc(.5)) > 0
    pen = between & mark & ~thick
    if pen.sum() < 400: return np.zeros((H, W), np.float32)
    strong = pen & (dark > np.percentile(dark[pen], 50))
    ink = np.median(c[strong], 0)
    near = cv2.dilate(pen.astype(np.uint8), np.ones((S // 3,) * 2, np.uint8)) > 0
    clean = line & ~near
    grid = np.median(c[clean], 0) if clean.sum() > 500 else np.zeros(3)
    # The mix of red, green and blue that answers 1 on pen, close to 0 on print, and stays quiet on paper.
    cost = noise + 12 * spread ** 2 * np.eye(3) * .05 + np.outer(grid, grid) * .25
    w = np.linalg.solve(cost, ink); w /= w @ ink
    v = c @ w.astype(np.float32)
    hush = float(np.std(v[paper])); print_level = float(np.percentile(v[clean], 85)) if clean.any() else 0
    # Thin or faint strokes answer less than 1, so compare with the pen nearby.
    r = S // 4 * 2 + 1
    local = cv2.dilate(cv2.resize(v, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), np.ones((r, r), np.uint8))
    strength = np.clip(cv2.resize(cv2.blur(local, (r, r)), (W, H)), .55, 1.1)
    floor = np.maximum(.3 * strength, max(3 * hush, min(print_level * 1.15, .6)))
    out = np.clip((v - floor) / (.28 * strength), 0, 1)
    blob = cv2.morphologyEx((out > .5).astype(np.uint8), cv2.MORPH_OPEN, disc(.6))
    v = np.where(cv2.dilate(blob, disc(.3)) > 0, 0, v); out = np.where(v > 0, out, 0)
    # A stroke that fades is still a stroke: keep faint pen where it touches clear pen.
    faint = np.maximum(.17 * strength, max(2.5 * hush, min(print_level, .5)))
    _, label = cv2.connectedComponents((v > faint).astype(np.uint8), connectivity=8)
    sure = np.bincount(label.ravel(), (out > .8).ravel()) > 6
    sure[0] = False
    return (np.maximum(out, sure[label] * np.clip((v - faint) / (.2 * strength), 0, 1)) * inside).astype(np.float32)
