"""Scores the hand-drawn stylus sheets in drawings/: the file itself, and simulated phone photos of it on a screen."""
import os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
from page import ScanError
from scan import HERE, scan_image
from screen import CASES, photograph

# type, x, y, w, h from the first block's corner, and which way it fires.
KEY = {1: [('missile', 5, 0, 1, 2), ('rocket', 9, 1, 1, 3), ('beam', 12, 2, 2, 2), ('neutron', 3, 3, 1, 4), ('missiles', 6, 3, 2, 1), ('pulse', 1, 5, 1, 2),
           ('reactiveArmour', 6, 5, 2, 2), ('energyShield', 9, 6, 2, 2), ('shotgun', 2, 8, 2, 3, -1), ('neutron', 5, 8, 2, 3), ('amplifier', 12, 8, 2, 2),
           ('rangeExtender', 9, 10, 2, 3), ('reloader', 12, 11, 2, 2), ('acid', 0, 12, 3, 2), ('antimatter', 5, 12, 3, 3), ('plasmaWeb', 9, 14, 1, 4),
           ('pulsar', 2, 15, 2, 2), ('laser', 12, 15, 1, 3)],
       3: [('shotgun', 0, 0, 2, 3, 'blocked'), ('shotgun', 8, 0, 2, 3, 1), ('shotgun', 0, 6, 2, 3, 1), ('shotgun', 8, 6, 2, 3, 1), ('missile', 12, 6, 1, 2)]}


def load(n):
    img = cv2.imread(os.path.join(HERE, 'drawings', f'user{n}.png'))
    if n == 1: cv2.rectangle(img, (780, 335), (1010, 490), (255, 255, 255), -1); [cv2.line(img, a, b, (30, 26, 24), 5) for a, b in  # the T-shaped laser was dropped
        [((780, 350), (1021, 350)), ((780, 414), (1021, 414)), ((780, 477), (1021, 477)), *[((x, 330), (x, 495)) for x in (798, 861, 925, 988)]]]
    return img


def one(job):
    n, case = job
    cv2.setNumThreads(1)
    img = load(n)
    if case: img = photograph(img, **CASES[case])
    try: _, r = scan_image(img)
    except ScanError as e: return n, case, 0, len(KEY[n]), [str(e)]
    row = lambda b: (b['type'], b['w'], b['h'], 'blocked' if b.get('blocked') else b.get('notch') or 0)
    best = (-1, [])
    for k in KEY[n]:                        # line the sheet up on whichever block fits best
        for b in r['blocks']:
            dx, dy = b['x'] - k[1], b['y'] - k[2]
            got = {(o['x'] - dx, o['y'] - dy): row(o) for o in r['blocks']}
            want = {(q[1], q[2]): (q[0], q[3], q[4], q[5] if len(q) > 5 else 0) for q in KEY[n]}
            right = sum(got.get(p) == v for p, v in want.items())
            if right > best[0]: best = right, [f'{v} -> {got.get(p)}' for p, v in want.items() if got.get(p) != v] + [f'extra {v}' for p, v in got.items() if p not in want]
    return n, case, best[0], len(KEY[n]), best[1]


if __name__ == '__main__':
    jobs = [(n, c) for n in KEY for c in [None, *CASES]]
    with ProcessPoolExecutor(6) as pool:
        for n, case, a, b, bad in pool.map(one, jobs): print(n, f'{case or "file itself":18}', f'{a}/{b}', *bad[:4], sep='  ')
