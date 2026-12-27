"""Straightens a photo of squared paper, using the printed grid as the ruler."""
import cv2
import numpy as np

S = 32  # pixels per paper square in the straightened page


class ScanError(Exception):
    """Something the player can fix by taking another photo. The message is shown to them."""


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
    if not found: raise ScanError('No squared paper found. Fill the frame with the page and keep it sharp.')
    out = []
    for _, u, v in sorted(found, reverse=True):
        a = np.array([np.hypot(*u), np.hypot(*v)])
        if all(np.abs(a / np.array([np.hypot(*p), np.hypot(*q)]) - 1).max() > .12 for p, q in out): out.append((u, v))
        if len(out) == 5: break
    return [(np.array(u, np.float32), np.array(v, np.float32)) for u, v in out]


def _refine(grid, near, p, u, v, reach, _fine=0):
    """Moves p to the best grid crossing nearby. Returns (point, how sure)."""
    if not 6 < np.hypot(*u) < min(grid.shape) / 3: return np.asarray(p, np.float32), 0.0
    n = max(3, int(reach * np.hypot(*u)))
    hop = n // 7 + 1                                    # wide searches look coarsely first, then closely
    if hop > 1 and not _fine:
        p, _ = _refine(grid, near, p, u, v, reach, hop)
        n, hop = hop + 1, 1
    elif _fine: hop = _fine
    o = np.arange(-(n // hop) * hop, n + 1, hop, dtype=np.float32)
    ox, oy = np.meshgrid(o, o)
    t = np.concatenate([np.linspace(-0.45, -0.08, 12), np.linspace(0.08, 0.45, 12)]).astype(np.float32)
    px, py = p[0] + ox.ravel(), p[1] + oy.ravel()
    arms = []
    for d in (u, v):
        mx, my = px[:, None] + t * d[0], py[:, None] + t * d[1]
        val = cv2.remap(grid, mx, my, cv2.INTER_LINEAR, borderValue=0)
        hid = cv2.remap(near, mx, my, cv2.INTER_NEAREST, borderValue=1)
        seen = 24.0 - hid.sum(1, dtype=np.float32)
        arms.append(np.where(seen > 6, val.sum(1) / np.maximum(seen, 1), 0))
    s = np.minimum(*arms) + 0.2 * (arms[0] + arms[1])
    s = s - 0.0015 * (ox.ravel() ** 2 + oy.ravel() ** 2) / n
    i = int(np.argmax(s))
    return np.array([px[i], py[i]], np.float32), float(min(arms[0][i], arms[1][i]))


def _smooth(keys, pts, deg):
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


def find_lattice(grid, near, steps, least=40):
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
    depth = {q: _depth(raw, near, p, u, v) for q, p in nodes.items()}
    tried = {}
    for _ in range(60):
        n = len(nodes)
        ks = list(nodes)
        far = _smooth(ks, [nodes[q] for q in ks], 1 if n < 12 else 2 if n < 60 else 3)[0]
        # Look one step around what is known, or a few steps when drawn lines cover the grid.
        added = 0
        for hop in (1, 2, 4):
            todo = {(a + i, b + j) for a, b in nodes for i in range(-hop, hop + 1) for j in range(-hop, hop + 1)} - set(nodes)
            todo = [q for q in todo if tried.get(q, 0) < 4]
            if not todo: continue
            known = np.array(list(nodes)); off = dict(zip(map(tuple, known.tolist()), np.array([nodes[tuple(q)] for q in known.tolist()]) - far(known[:, 0], known[:, 1])))
            for q, f0, lu, lv in zip(todo, *_steps(far, todo)):
                # The closest known neighbours know best how the page curves here.
                close = sorted(((abs(a - q[0]) + abs(b - q[1]), (a, b)) for a in range(q[0] - 4, q[0] + 5) for b in range(q[1] - 4, q[1] + 5) if (a, b) in nodes))[:4]
                if not close: continue
                guess = f0 + np.mean([off[c] for _, c in close if c in off] or [np.zeros(2)], 0)
                if not (4 < guess[0] < w - 4 and 4 < guess[1] < h - 4): tried[q] = 9; continue
                p, s = _refine(grid, near, guess.astype(np.float32), lu, lv, 0.16)
                tried[q] = tried.get(q, 0) + 1
                if s > 1.8:
                    d = _depth(raw, near, p, lu, lv)
                    if d < .3 * np.median(list(depth.values())): continue
                    nodes[q] = p; depth[q] = d; added += 1
            if added: break
        if not added: break
    nodes = _trust(nodes, near)
    # Now the whole grid is roughly known, look again for the faint crossings that were missed, mostly near the edges.
    for _ in range(3):
        if len(nodes) < 12: break
        ks = list(nodes); at = _smooth(ks, [nodes[q] for q in ks], 3)[0]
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
    t = np.r_[np.linspace(-.45, -.08, 12), np.linspace(.08, .45, 12)]
    out = []
    for d in (u, v):
        x, y = (p[0] + t * d[0]).astype(np.float32)[None], (p[1] + t * d[1]).astype(np.float32)[None]
        ok = cv2.remap(near, x, y, cv2.INTER_NEAREST, borderValue=1)[0] == 0
        if ok.sum() > 6: out.append(float(cv2.remap(raw, x, y, cv2.INTER_LINEAR, borderValue=0)[0][ok].mean()))
    return min(out) if out else 0.0


def _trust(nodes, near):
    """Keeps the one connected patch of crossings that agree with their neighbours."""
    good = {}
    for (a, b), p in nodes.items():
        pairs = [(nodes[l], nodes[r]) for l, r in (((a - 1, b), (a + 1, b)), ((a, b - 1), (a, b + 1))) if l in nodes and r in nodes]
        if any(np.hypot(*(p - (l + r) / 2)) > .13 * np.hypot(*(r - l)) / 2 for l, r in pairs): continue
        good[(a, b)] = p
    left, best = set(good), []
    while left:
        group, todo = [], [left.pop()]
        while todo:
            a, b = todo.pop(); group.append((a, b))
            for i in range(-6, 7):
                for j in range(-6, 7):
                    q = (a + i, b + j)
                    if q not in left: continue
                    far = max(abs(i), abs(j))
                    if far > 1:                           # only drawn lines may hide the crossings in between
                        r = max(3, int(np.hypot(*(good[q] - good[(a, b)])) / far * .4))
                        way = [(good[(a, b)] + (good[q] - good[(a, b)]) * k / far).astype(int) for k in range(1, far)]
                        if min(near[max(0, y - r):y + r, max(0, x - r):x + r].mean() for x, y in way) < .15: continue
                    left.discard(q); todo.append(q)
        if len(group) > len(best): best = group
    return {q: good[q] for q in best}


NO_GRID = 'The squares are hard to see. Hold the phone closer, so the ship fills the picture, and keep it steady.'


def _terms(i, j, deg):
    return np.stack([i ** a * j ** b for a in range(deg + 1) for b in range(deg + 1 - a)], -1)


def _pen(flat, inside):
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


def _follow(img, least):
    """Finds the grid. Tries softer versions of the photo when screen pixels hide it, and several spacings when unsure."""
    best = None
    for soft, swap in ((0, False), (0, True), (1.6, False), (3, False)):
        _, grid, near = split_ink(cv2.GaussianBlur(img, (0, 0), soft) if soft else img, swap)
        try: options = _period(grid)
        except ScanError: continue
        for steps in options[:4 if soft < 2 else 2]:
            try: lat = find_lattice(grid, near, steps, least)
            except ScanError: continue
            # A real grid covers much of the photo, and all its crossings line up.
            ks, step = list(lat), _step(lat)
            if not .6 < step / np.hypot(*steps[0]) < 1.7 or step < 12: continue
            bend = float(np.median(_smooth(ks, [lat[q] for q in ks], 3)[1])) / step
            size = len(lat) * step ** 2 / (img.shape[0] * img.shape[1])
            fit = size * min(1, .03 / max(bend, 1e-6)) * min(1, len(lat) / 150)
            if best is None or fit > best[0]: best = (fit, lat)
            if fit > .2: return lat
    if best is None or best[0] < (.04 if least >= 40 else .01): raise ScanError(NO_GRID)
    return best[1]


def _step(lat):
    d = [np.hypot(*(lat[(a + 1, b)] - p)) for (a, b), p in lat.items() if (a + 1, b) in lat]
    return float(np.median(d)) if d else 1.0


def straighten(img, least=40):
    """Straightens a photo or a screenshot. Small, crisp pictures have hair-thin squares that are easier to follow enlarged."""
    if max(img.shape[:2]) < 1500:
        try: return _straighten(img, least, 1800)
        except ScanError: pass
    return _straighten(img, least)


def _straighten(img, least, size=None):
    """Returns a dict with the flat page image, its ink, and the maps back to the photo."""
    long = max(img.shape[:2])
    scale = min(4, 1800 / long) if long > 1800 or size else 1.0
    if scale != 1: img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
    lat = _follow(img, least)
    ij = np.array(list(lat), np.float64)
    at, err, keep = _smooth(list(lat), list(lat.values()), 5 if len(lat) > 250 else 3 if len(lat) >= 40 else 2)
    ij = ij[keep]
    c = ij.mean(0)
    step = float(np.sqrt(abs(np.linalg.det(np.stack([at(c[0] + .5, c[1]) - at(c[0] - .5, c[1]), at(c[0], c[1] + .5) - at(c[0], c[1] - .5)])))))
    if not step > 11: raise ScanError(NO_GRID)
    i0, j0 = np.floor(ij.min(0)).astype(int) - 1
    i1, j1 = np.ceil(ij.max(0)).astype(int) + 1
    W, H = (i1 - i0) * S, (j1 - j0) * S
    gx, gy = np.meshgrid((np.arange(W) + 0.5) / S + i0, (np.arange(H) + 0.5) / S + j0)
    m = at(gx, gy)
    mx, my = m[..., 0].astype(np.float32), m[..., 1].astype(np.float32)
    # The smooth fit is within a fraction of a square; local leftovers are paper wrinkles.
    flat = cv2.remap(img, mx, my, cv2.INTER_AREA if step > S * 1.5 else cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    inside = ((mx > 1) & (my > 1) & (mx < img.shape[1] - 2) & (my < img.shape[0] - 2)).astype(np.uint8)
    # Only trust the part of the picture that really is squared paper: a screen or a desk around it is not the page.
    # Paper has a simple outline, and drawn lines may hide the print inside it.
    outline = cv2.convexHull(((ij - [i0, j0]) * S).astype(np.int32))
    paper = np.zeros((H, W), np.uint8)
    cv2.fillPoly(paper, [outline], 1)
    paper = cv2.dilate(paper, np.ones((S + 1,) * 2, np.uint8))              # the last crossing is up to a square from the edge
    inside = inside & paper
    flat_ink = _pen(flat, inside)
    if (flat_ink > 0.5).sum() < 600:
        raise ScanError('No drawing found on the page. Use a pen that is clearly darker than the printed squares.')
    return {'flat': flat, 'ink': flat_ink, 'inside': inside, 'step': float(step), 'fit': float(np.median(err) / step),
            'nodes': len(lat), 'kept': float(keep.mean())}
