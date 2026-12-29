"""Made-up photos of made-up pages, sent through the scanner's own pen finder, so that the network practises on what it will really get.

    .venv/bin/python -m training.photos FOLDER PAGES     from the server folder; about 25 pages a second on 12 cores
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import cv2
import numpy as np

from scanner.boxes import border_scores
from scanner.ink import find_pen
from scanner.pens import LETTERS, Sheet
from scanner.reader import Reader
from scanner.shapes import S

PX, SIZE = 2 * S, 14             # pixels per square of the picture, and squares along a page
PENS = [((150, 70, 35), 4), ((60, 45, 40), 3), ((110, 50, 60), 2), ((50, 50, 190), .5), ((70, 120, 40), .4), ((110, 110, 110), .8), ((200, 130, 60), .5)]     # blue, black, violet, red, green, pencil, light blue
PRINTS = [(150, 130, 150), (140, 140, 140), (170, 150, 130), (190, 170, 150), (120, 100, 130), (150, 170, 150)]
PART = 100
MOST = 110                       # wrong boxes per page. The box finder tries many more, but they are much alike


def look(sheet, rnd):
    """What a phone and the straightening make of the page: a picture with PX pixels per square."""
    n = SIZE * PX; ink = sheet.ink[..., None]
    paper = np.array([rnd.uniform(205, 250), rnd.uniform(225, 252), rnd.uniform(232, 255)], np.float32)
    weights = np.array([w for _, w in PENS]); pen = np.array(PENS[rnd.choice(len(PENS), p=weights / weights.sum())][0], np.float32) + rnd.normal(0, 12, 3)
    img = np.ones((n, n, 3), np.float32) * paper / 255
    # The printed squares. On small ones, a square of the ship has a line through its middle too.
    line, wide, every = np.array(PRINTS[rnd.integers(len(PRINTS))], np.float32) / 255, rnd.uniform(1, 3.6), PX // (2 if rnd.random() < .3 else 1)
    at = np.arange(n); near = np.minimum(at % every, every - at % every); across = np.clip(wide / 2 + .5 - near, 0, 1)
    dots = 1 - .5 * rnd.random() * (np.sin(at * rnd.uniform(.5, 1.2)) > .2) if rnd.random() < .3 else np.ones(n)
    grid = np.maximum(across[None, :] * dots[:, None], across[:, None] * dots[None, :])[..., None] * rnd.uniform(.25, 1)
    img *= 1 - grid * (1 - line)
    img *= 1 - ink * (1 - np.clip(pen, 10, 235) / 255) * rnd.uniform(.75, 1)
    # Straightening is never perfect: places are off by up to a tenth of a square, print and pen together.
    off = [cv2.resize(rnd.normal(0, rnd.uniform(.005, .04) * PX, (6, 6)).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC) for _ in 'xy']
    gx, gy = np.meshgrid(np.arange(n, dtype=np.float32), np.arange(n, dtype=np.float32))
    img = cv2.remap(img.astype(np.float32), gx + off[0], gy + off[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    # As many pixels as the phone had for a square, soft and noisy.
    k = float(np.clip(np.exp(rnd.normal(np.log(80), .35)), 38, 170)) / PX; img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    img = cv2.GaussianBlur(img, (0, 0), rnd.uniform(.35, 1.5) * max(1, k)); h, w = img.shape[:2]
    light = np.outer(np.linspace(rnd.uniform(.55, 1), rnd.uniform(.55, 1), h), np.linspace(rnd.uniform(.55, 1), rnd.uniform(.55, 1), w)).astype(np.float32) * rnd.uniform(.6, 1.05)
    if rnd.random() < .3:         # the shadow of a hand or of the phone
        a, q = rnd.uniform(0, 6.3), rnd.uniform(.2, .8); y, x = np.mgrid[0:h, 0:w]; edge = (x / w - q) * np.cos(a) + (y / h - q) * np.sin(a); light *= 1 - rnd.uniform(.1, .45) / (1 + np.exp(-edge / rnd.uniform(.01, .1))).astype(np.float32)
    img = img * light[..., None] * np.array([rnd.uniform(.72, 1.05), rnd.uniform(.9, 1.02), 1], np.float32) * 255
    grain = rnd.normal(0, rnd.uniform(.5, 6), (h, w, 1)) + rnd.normal(0, rnd.uniform(.2, 3), (h, w, 3))
    img = np.clip(img + grain, 0, 255).astype(np.uint8)
    img = cv2.imdecode(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, int(rnd.integers(55, 97))])[1], 1)
    return cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA if k > 1 else cv2.INTER_LINEAR)


def page(rnd):
    """(picture, pen mask with half as many pixels, boxes, what each holds) or None when the pen can't be told from the paper."""
    sheet = Sheet(rnd, SIZE, PX); img = look(sheet, rnd)
    small = cv2.resize(img, (SIZE * S, SIZE * S), interpolation=cv2.INTER_AREA); ink = find_pen(small, np.ones(small.shape[:2], np.uint8))
    if (ink > .5).sum() < 2000: return None
    real = {tuple(b[1:5]): LETTERS.get(b[0], b[0]) for b in sheet.boxes if len(b) == 5}; odd = [b[1:5] for b in sheet.boxes if len(b) > 5]
    wrong = [r for r, _ in border_scores(ink) if len(r) == 4 and r not in real and r not in odd]
    rnd.shuffle(wrong); wrong = [tuple(int(v) for v in r) for r in wrong[:MOST]]; boxes = [*real, *wrong]; names = Reader.names
    return img, ink, np.array(boxes, np.int16), np.array([names.index(real[b]) for b in real] + [0] * len(wrong), np.int16)


def part(job):
    folder, seed = job; cv2.setNumThreads(1); rnd = np.random.default_rng(1_000_000 + seed); jpeg, mask, boxes, kinds, of = [], [], [], [], []
    while len(jpeg) < PART:
        p = page(rnd)
        if p is None: continue
        img, ink, b, k = p; of.append(np.full(len(b), len(jpeg))); boxes.append(b); kinds.append(k)
        jpeg.append(cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 92])[1]); mask.append(cv2.imencode('.png', (ink * 255).astype(np.uint8))[1])
    ends = lambda l: np.cumsum([0, *map(len, l)])
    np.savez(os.path.join(folder, f'p{seed:04}.npz'), jpeg=np.concatenate(jpeg).ravel(), jpeg_at=ends(jpeg), mask=np.concatenate(mask).ravel(), mask_at=ends(mask), boxes=np.concatenate(boxes), kinds=np.concatenate(kinds), page=np.concatenate(of))


if __name__ == '__main__':
    folder, pages = sys.argv[1], int(sys.argv[2]); os.makedirs(folder, exist_ok=True)
    jobs = [(folder, s) for s in range(-(-pages // PART)) if not os.path.exists(os.path.join(folder, f'p{s:04}.npz'))]
    with ProcessPoolExecutor(min(12, max(1, (os.cpu_count() or 2) // 2))) as pool:
        for i, _ in enumerate(pool.map(part, jobs)): print(f'{(i + 1) * PART} of {len(jobs) * PART} pages', flush=True)
