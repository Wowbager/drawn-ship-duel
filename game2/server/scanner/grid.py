"""Finds the printed squares in a photo and follows them across the page, even when it is bent or tilted."""
import bisect
import functools
import itertools
import math
from collections import Counter

import cv2
import numpy as np

from .errors import NO_GRID, NO_PAPER, TOO_DENSE, ScanError
from .ink import split_ink

MOST = 4000             # squares in a photo; a sheet of A4 has 2500. Following more would take too long
ALONG = np.r_[np.linspace(-.45, -.08, 12), np.linspace(.08, .45, 12)].astype(np.float32)      # where the two lines through a crossing are looked at, in squares
CLOSE = sorted(((a, b) for a in range(-4, 5) for b in range(-4, 5)), key=lambda q: (abs(q[0]) + abs(q[1]), q))     # steps to crossings nearby, the nearest first
FURTHER = [(i, j) for i in range(7) for j in range(-6, 7) if max(i, abs(j)) > 1]


def _period(grid):
    """Likely lattice steps (right, down) near the middle of the page, best first, from the autocorrelation of the printed lines."""
    h, w = grid.shape
    n = min(h, w, 1024) // 2 * 2
    y, x = (h - n) // 2, (w - n) // 2
    p = grid[y:y + n, x:x + n]
    p = (p - p.mean()) * np.outer(np.hanning(n), np.hanning(n))
    ac = np.fft.fftshift(np.fft.irfft2(np.abs(np.fft.rfft2(p, (2 * n, 2 * n))) ** 2))
    ac = cv2.GaussianBlur(ac.astype(np.float32), (0, 0), 1.5)
    c = n
    if ac[c, c] < 1e-9: raise ScanError(NO_GRID)
    ac /= ac[c, c]
    R = int(n / 5)
    win = ac[c - R:c + R + 1, c - R:c + R + 1]
    peak = (win == cv2.dilate(win, np.ones((9, 9), np.uint8))) & (win > 0.03)
    ys, xs = np.nonzero(peak)
    pts = [(dx - R, dy - R, win[dy, dx]) for dy, dx in zip(ys, xs) if np.hypot(dx - R, dy - R) > 12]
    at = lambda x, y: ac[int(round(c + y)), int(round(c + x))]
    pts = sorted(pts, key=lambda p: -p[2])[:120]
    found = []
    for ux, uy, us in pts:                     # u points right, v points down
        if ux <= 0 or abs(uy) > ux * 0.7: continue
        for vx, vy, vs in pts:
            if vy <= 0 or abs(vx) > vy * 0.7: continue
            lu, lv = np.hypot(ux, uy), np.hypot(vx, vy)
            if not 0.7 < lu / lv < 1.4: continue
            if abs(ux * vx + uy * vy) / (lu * lv) > 0.35: continue
            # A real lattice repeats in every direction, and has nothing halfway between its lines.
            on = [at(a * ux + b * vx, a * uy + b * vy) for a, b in ((1, 0), (0, 1), (1, 1), (1, -1), (2, 0), (0, 2))]
            off = [at(a * ux + b * vx, a * uy + b * vy) for a, b in ((.5, .5), (.5, -.5), (.5, 1), (1, .5), (1.5, .5), (.5, 1.5))]
            score = np.mean(on) - np.mean(off)
            if score > 0: found.append((score, (ux, uy), (vx, vy)))
    if not found: raise ScanError(NO_PAPER)
    out = []
    for _, u, v in sorted(found, reverse=True):
        a = np.array([np.hypot(*u), np.hypot(*v)])
        if all(np.abs(a / np.array([np.hypot(*p), np.hypot(*q)]) - 1).max() > .12 for p, q in out): out.append((u, v))
        if len(out) == 5: break
    return [(np.array(u, np.float32), np.array(v, np.float32)) for u, v in out]


@functools.lru_cache(256)
def _around(n, hop):
    """The places `_refine` tries, as steps from the first guess, and what each loses for being far from it."""
    o = np.arange(-(n // hop) * hop, n + 1, hop, dtype=np.float32); x, y = (a.ravel() for a in np.meshgrid(o, o))
    return x, y, 0.0015 * (x ** 2 + y ** 2) / n


def _refine(grid, near, p, u, v, reach, _fine=0):
    """Moves p to the best grid crossing nearby. Returns (point, how sure)."""
    if not 6 < np.hypot(*u) < min(grid.shape) / 3: return np.asarray(p, np.float32), 0.0
    n = max(3, int(reach * np.hypot(*u)))
    hop = n // 7 + 1                                    # wide searches look coarsely first, then closely
    if hop > 1 and not _fine:
        p, _ = _refine(grid, near, p, u, v, reach, hop)
        n, hop = hop + 1, 1
    elif _fine: hop = _fine
    ox, oy, far = _around(n, hop)
    px, py = p[0] + ox, p[1] + oy
    mx, my = ((q[:, None] + np.multiply.outer((u[k], v[k]), ALONG)[:, None]).astype(np.float32).reshape(-1, len(ALONG)) for k, q in enumerate((px, py)))
    seen = 24.0 - cv2.remap(near, mx, my, cv2.INTER_NEAREST, borderValue=1).sum(1, dtype=np.float32)
    arms = np.where(seen > 6, cv2.remap(grid, mx, my, cv2.INTER_LINEAR, borderValue=0).sum(1) / np.maximum(seen, 1), 0).reshape(2, -1)
    s = np.minimum(*arms) + 0.2 * (arms[0] + arms[1])
    s = s - far
    i = int(np.argmax(s))
    return np.array([px[i], py[i]], np.float32), float(min(arms[0][i], arms[1][i]))


def smooth_map(keys, pts, deg):
    """A smooth map from grid position to photo position. Returns (function, error per point, which points to keep).

    Camera perspective is exact for a flat page or screen, so that comes first. Bending of the paper is added gently on top.
    """
    ij = np.array(keys, np.float64); xy = np.array(pts, np.float64)
    mid, half = ij.mean(0), max(np.ptp(ij, axis=0).max() / 2, 1)
    n = (ij - mid) / half
    keep = np.ones(len(ij), bool)
    if len(ij) >= 12:
        size = np.hypot(*np.ptp(xy, axis=0)) / max(np.hypot(*np.ptp(ij, axis=0)), 1)
        M, _ = cv2.findHomography(n, xy, cv2.RANSAC, max(2.0, .2 * size))
    else: M = None
    if M is None:
        L = np.linalg.lstsq(np.c_[n, np.ones(len(n))], xy, rcond=None)[0]
        M = np.r_[L.T, [[0, 0, 1]]]
    def flat(q):
        p = np.c_[q, np.ones(len(q))] @ M.T
        return p[:, :2] / np.where(np.abs(p[:, 2:]) < .05, .05, p[:, 2:])
    rest = xy - flat(n)
    A = _terms(n[:, 0], n[:, 1], deg)
    size = np.array([a + b for a in range(deg + 1) for b in range(deg + 1 - a)], float)
    calm = np.diag(1e-3 + .02 * size ** 2)                                        # sharper bends need more evidence
    for _ in range(5):
        k = A[keep]
        coef = np.linalg.solve(k.T @ k + calm, k.T @ rest[keep])
        err = np.hypot(*(A @ coef - rest).T)
        keep = err <= max(1.5, 3 * np.median(err))
    def at(i, j):
        i, j = np.broadcast_arrays(np.asarray(i, float), np.asarray(j, float))
        q = np.stack([(i.ravel() - mid[0]) / half, (j.ravel() - mid[1]) / half], 1)
        # Beyond the known crossings the page is assumed to go on straight.
        c = np.clip(q, n.min(0) - .1, n.max(0) + .1)
        return (flat(q) + _terms(c[:, 0], c[:, 1], deg) @ coef).reshape(*i.shape, 2)
    return at, err, keep


def _find_lattice(grid, near, steps, least=40):
    """Follows the grid outwards from the middle. Returns {(column, row): (x, y)}."""
    h, w = grid.shape
    raw = grid
    u, v = steps
    # Compare each line with its own surroundings, so dim corners count as much as bright ones.
    k = int(2.2 * max(np.hypot(*u), np.hypot(*v))) | 1
    seen = cv2.blur(1.0 - (near > 0), (k, k))
    grid = np.minimum(raw / (cv2.blur(np.minimum(raw, .5), (k, k)) / np.maximum(seen, .05) + .012), 12).astype(np.float32)
    best = None
    for fx in np.linspace(0.2, 0.8, 7):
        for fy in np.linspace(0.2, 0.8, 7):
            p, s = _refine(grid, near, np.array([w * fx, h * fy], np.float32), u, v, 0.55)
            around = [_refine(grid, near, p + d, u, v, 0.12) for d in (u, -u, v, -v)]
            s = min(s, 5) + sum(min(a[1], 5) for a in around)
            if best is None or s > best[1]: best = (p, s, around)
    nodes = {(0, 0): best[0]}
    for d, (q, s) in zip(((1, 0), (-1, 0), (0, 1), (0, -1)), best[2]):
        if s > 1.5: nodes[d] = q
    if len(nodes) < 3 or len({k[0] for k in nodes}) < 2 or len({k[1] for k in nodes}) < 2: raise ScanError(NO_GRID)
    # Screen pixels and paper texture also make faint patterns, so a line must be about as dark as the ones found first.
    depth = sorted(_depth(raw, near, p, u, v) for p in nodes.values())
    tried = {}
    for _ in range(60):
        n = len(nodes)
        ks = list(nodes)
        far = smooth_map(ks, [nodes[q] for q in ks], 1 if n < 12 else 2 if n < 60 else 3)[0]
        # Look one step around what is known, or a few steps when drawn lines cover the grid.
        added = 0
        for hop in (1, 2, 4):
            todo = {(a + i, b + j) for a, b in nodes for i in range(-hop, hop + 1) for j in range(-hop, hop + 1)} - set(nodes)
            todo = [q for q in todo if tried.get(q, 0) < 4]
            if not todo: continue
            known = np.array(list(nodes)); off = dict(zip(nodes, (np.array(list(nodes.values())) - far(known[:, 0], known[:, 1])).tolist()))
            for q, f0, lu, lv in zip(todo, *_steps(far, todo)):
                # The closest known neighbours know best how the page curves here.
                close = list(itertools.islice((c for a, b in CLOSE if (c := (q[0] + a, q[1] + b)) in nodes), 4))
                if not close: continue
                moves = [off[c] for c in close if c in off]
                guess = f0 + np.array([sum(m[k] for m in moves) / len(moves) for k in (0, 1)] if moves else [0., 0.])
                if not (4 < guess[0] < w - 4 and 4 < guess[1] < h - 4): tried[q] = 9; continue
                p, s = _refine(grid, near, guess.astype(np.float32), lu, lv, 0.16)
                tried[q] = tried.get(q, 0) + 1
                if s > 1.8:
                    d = _depth(raw, near, p, lu, lv)
                    middle = (depth[(len(depth) - 1) // 2] + depth[len(depth) // 2]) / 2
                    if d < .3 * middle: continue
                    nodes[q] = p; bisect.insort(depth, d); added += 1
            if added: break
        if not added: break
    nodes = _trust(nodes, near)
    # Now the whole grid is roughly known, look again for the faint crossings that were missed, mostly near the edges.
    for _ in range(3):
        if len(nodes) < 12: break
        ks = list(nodes); at = smooth_map(ks, [nodes[q] for q in ks], 3)[0]
        a0, b0 = np.min(ks, 0) - 3; a1, b1 = np.max(ks, 0) + 3
        typical = np.median([_depth(raw, near, nodes[q], u, v) for q in ks[::5]])
        n = len(nodes)
        todo = [(a, b) for a in range(a0, a1 + 1) for b in range(b0, b1 + 1) if (a, b) not in nodes]
        if not todo: break
        for q, p, lu, lv in zip(todo, *_steps(at, todo)):
            if not (4 < p[0] < w - 4 and 4 < p[1] < h - 4): continue
            r, s = _refine(grid, near, p, lu, lv, .07)
            if s > 1.25 and _depth(raw, near, r, lu, lv) > .2 * typical: nodes[q] = r
        nodes = _trust(nodes, near)
        if len(nodes) <= n: break
    if len(nodes) < least: raise ScanError(NO_GRID)
    return nodes


def _steps(at, todo):
    """Where a smooth grid puts these crossings, and its steps right and down there."""
    q = np.array(todo, float); i, j = q[:, 0], q[:, 1]
    f = np.float32
    return at(i, j).astype(f), (at(i + .5, j) - at(i - .5, j)).astype(f), (at(i, j + .5) - at(i, j - .5)).astype(f)


def _depth(raw, near, p, u, v):
    """How dark the weaker of the two lines through this crossing is."""
    out = []
    for d in (u, v):
        x, y = (p[0] + ALONG * d[0]).astype(np.float32)[None], (p[1] + ALONG * d[1]).astype(np.float32)[None]
        ok = cv2.remap(near, x, y, cv2.INTER_NEAREST, borderValue=1)[0] == 0
        if ok.sum() > 6: out.append(float(cv2.remap(raw, x, y, cv2.INTER_LINEAR, borderValue=0)[0][ok].mean()))
    return min(out) if out else 0.0


def _trust(nodes, near):
    """Keeps the one connected patch of crossings that agree with their neighbours."""
    good, at = {}, {q: p.tolist() for q, p in nodes.items()}              # plain numbers are quicker one by one
    for (a, b), (x, y) in at.items():
        pairs = [(at[l], at[r]) for l, r in (((a - 1, b), (a + 1, b)), ((a, b - 1), (a, b + 1))) if l in at and r in at]
        if any(math.hypot(x - (l[0] + r[0]) / 2, y - (l[1] + r[1]) / 2) > .13 * math.hypot(r[0] - l[0], r[1] - l[1]) / 2 for l, r in pairs): continue
        good[(a, b)] = nodes[(a, b)]
    group = {q: q for q in good}
    def top(q):
        while group[q] != q: group[q] = q = group[group[q]]
        return q
    # Direct neighbours first. What they join needs no closer look, and that is nearly everything.
    for a, b in good:
        for q in ((a + 1, b - 1), (a + 1, b), (a + 1, b + 1), (a, b + 1)):
            if q in good: group[top(q)] = top((a, b))
    size = Counter(top(q) for q in good)
    if len(size) > 1:
        # Every two that are apart have at least one that is not in the largest group, so only the few of those are gone through.
        largest = size.most_common(1)[0][0]
        for a, b in [q for q in good if top(q) != largest]:
            for (i, j), way in itertools.product(FURTHER, (1, -1)):
                o = (a + way * i, b + way * j)
                if o not in good or top(o) == top((a, b)): continue
                p, q = ((a, b), o) if way == 1 else (o, (a, b)); far = max(i, abs(j))
                # Only drawn lines may hide the crossings in between.
                step = (good[q] - good[p]) / far
                r = max(3, int(np.hypot(*step) * .4))
                between = [(good[p] + step * k).astype(int) for k in range(1, far)]
                if min(near[max(0, y - r):y + r, max(0, x - r):x + r].mean() for x, y in between) >= .15: group[top(q)] = top(p)
    size = Counter(top(q) for q in good)
    if not good: return {}
    largest = size.most_common(1)[0][0]
    return {q: good[q] for q in good if top(q) == largest}


def _terms(i, j, deg):
    pi, pj = [np.ones_like(i)], [np.ones_like(j)]
    for _ in range(deg): pi.append(pi[-1] * i); pj.append(pj[-1] * j)
    return np.stack([pi[a] * pj[b] for a in range(deg + 1) for b in range(deg + 1 - a)], -1)


def follow_grid(img, least, quick=False, most=MOST):
    """Finds the grid, as {(column, row): (x, y)}. Tries softer versions of the photo when screen pixels hide it, and several spacings when unsure.
    With `quick`, it gives up when the first look shows no clear grid. Grids of more than `most` squares are not followed."""
    best, dense = None, False
    for soft, swap in ((0, False), (0, True), (1.6, False), (3, False))[:1 if quick else 4]:
        _, grid, near = split_ink(cv2.GaussianBlur(img, (0, 0), soft) if soft else img, swap)
        try: options = _period(grid)
        except ScanError: continue
        for steps in options[:4 if soft < 2 else 2]:
            if img.shape[0] * img.shape[1] / abs(steps[0][0] * steps[1][1] - steps[0][1] * steps[1][0]) > most: dense = True; continue
            try: lat = _find_lattice(grid, near, steps, least)
            except ScanError: continue
            # A real grid covers much of the photo, and all its crossings line up.
            ks, step = list(lat), _step(lat)
            if not .6 < step / np.hypot(*steps[0]) < 1.7 or step < 12: continue
            # Big boxes can look like a grid of twice the size. The print halfway between their lines gives that away.
            if _between(grid, near, lat) > .2:
                try: lat = _find_lattice(grid, near, [d / 2 for d in steps], least)
                except ScanError: continue
                ks, step = list(lat), _step(lat)
            bend = float(np.median(smooth_map(ks, [lat[q] for q in ks], 3)[1])) / step
            size = len(lat) * step ** 2 / (img.shape[0] * img.shape[1])
            fit = size * min(1, .03 / max(bend, 1e-6)) * min(1, len(lat) / 150)
            if best is None or fit > best[0]: best = (fit, lat)
            if fit > .2: return lat
    if best is None and dense: raise ScanError(TOO_DENSE)
    if quick: raise ScanError(NO_GRID)
    if best is None or best[0] < (.04 if least >= 40 else .01): raise ScanError(NO_GRID)
    return best[1]


def _between(raw, near, lat):
    """How dark the lines halfway between these crossings are, compared with the lines through them. Close to 0 for the real grid."""
    t = np.linspace(.1, .9, 17); on, off = [], []
    for (a, b), p in lat.items():
        for q, r in (((a + 1, b), (a, b + 1)), ((a, b + 1), (a + 1, b))):
            if q not in lat or r not in lat: continue
            along, across = lat[q] - p, lat[r] - p
            def seen(k):
                m = p + k * across + t[:, None] * along
                x, y = m[None, :, 0].astype(np.float32), m[None, :, 1].astype(np.float32)
                ok = cv2.remap(near, x, y, cv2.INTER_NEAREST, borderValue=1)[0] == 0
                return cv2.remap(raw, x, y, cv2.INTER_LINEAR, borderValue=0)[0][ok].mean() if ok.sum() > 8 else np.nan
            blank = (seen(.25) + seen(.75)) / 2
            on.append(seen(0) - blank); off.append(seen(.5) - blank)
    on, off = np.array(on), np.array(off)
    if np.isfinite(on).sum() < 5 or np.isfinite(off).sum() < 5: return 0.0
    return float(np.nanmedian(off) / max(np.nanmedian(on), 1e-6))


def _step(lat):
    d = [np.hypot(*(lat[(a + 1, b)] - p)) for (a, b), p in lat.items() if (a + 1, b) in lat]
    return float(np.median(d)) if d else 1.0
