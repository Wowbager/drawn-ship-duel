"""Scans harder versions of the reference photos: tilted, dim, blurred, small, sideways. `python stress.py`"""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from page import ScanError
from scan import HERE, compare, scan_image


def warp(img, k, turn):
    h, w = img.shape[:2]
    a = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    b = np.float32([[w * k, h * k * .6], [w * (1 - k), 0], [w, h], [0, h * (1 - k * .3)]])
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    b = (b - [w / 2, h / 2]) @ np.float32([[c, s], [-s, c]]) + [w / 2, h / 2]
    b -= b.min(0); W, H = np.ceil(b.max(0)).astype(int)
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(a, b.astype(np.float32)), (int(W), int(H)), borderValue=(70, 85, 95))


def shade(img):
    h, w = img.shape[:2]
    ramp = np.linspace(.35, 1, w)[None, :, None] * np.linspace(1, .75, h)[:, None, None]
    return np.clip(img * ramp + np.random.default_rng(1).normal(0, 4, img.shape), 0, 255).astype(np.uint8)


CASES = {
    'as taken': lambda i: i, 'tilted page': lambda i: warp(i, .07, 0), 'turned 8 degrees': lambda i: warp(i, .02, 8),
    'sideways': lambda i: np.rot90(i).copy(), 'upside down': lambda i: np.rot90(i, 2).copy(), 'uneven dim light': shade,
    'slight blur': lambda i: cv2.GaussianBlur(i, (0, 0), 1.6), 'warm lamp': lambda i: np.clip(i * [.72, .9, 1.08], 0, 255).astype(np.uint8),
    '70% size': lambda i: cv2.resize(i, None, fx=.7, fy=.7, interpolation=cv2.INTER_AREA),
    'strong JPEG': lambda i: cv2.imdecode(cv2.imencode('.jpg', i, [cv2.IMWRITE_JPEG_QUALITY, 35])[1], 1),
    'one corner blurry': lambda i: blur_corner(i),
}


def blur_corner(img):
    h, w = img.shape[:2]
    m = np.zeros((h, w, 1), np.float32); m[h // 2:, w // 2:] = 1
    m = cv2.GaussianBlur(m, (0, 0), 25)[..., None]
    return (img * (1 - m) + cv2.GaussianBlur(img, (0, 0), w / 200) * m).astype(np.uint8)


def one(job):
    ship, case = job
    cv2.setNumThreads(1)
    img = cv2.imread(os.path.join(HERE, 'photos', ship + '.jpg'))
    key = json.load(open(os.path.join(HERE, '..', 'src', 'ships', ship + '.json')))['blocks']
    t = time.time()
    try: _, r = scan_image(CASES[case](img))
    except ScanError as e: return ship, case, None, str(e)
    c = compare(r['blocks'], key)
    unsure = sum(b['sure'] < .8 for b in r['blocks'])
    return ship, case, c['right'] / c['total'], f"{c['right']}/{c['total']}, {len(c['extra'])} extra, asks {unsure}, unread {len(r['unread'])}, blurry {len(r['blurry'])}, {time.time() - t:.1f}s"


def closeup(ship):
    """Blurs a corner, scans, then adds a sharp close-up of the blurry area, as the phone would."""
    from scan import add_closeup, read_page
    cv2.setNumThreads(1)
    img = cv2.imread(os.path.join(HERE, 'photos', ship + '.jpg'))
    key = json.load(open(os.path.join(HERE, '..', 'src', 'ships', ship + '.json')))['blocks']
    page, r = scan_image(blur_corner(img))
    before = compare(r['blocks'], key)['right']
    h, w = img.shape[:2]
    part = warp(cv2.resize(img[int(h * .42):, int(w * .42):], None, fx=1.7, fy=1.7, interpolation=cv2.INTER_CUBIC), .03, 4)
    ph, pw = part.shape[:2]
    part = part[ph // 14:-(ph // 14), pw // 14:-(pw // 14)]              # no blank corners: a real photo has paper there
    try: r2 = read_page(add_closeup(page, part))
    except ScanError as e: return f'{ship}  {e}'
    return f"{ship}  {before} right, then {compare(r2['blocks'], key)['right']}/{len(key)}; blurry areas {len(r['blurry'])}, then {len(r2['blurry'])}"


if __name__ == '__main__':
    only = sys.argv[1:]
    jobs = [(s, c) for c in CASES if not only or c in only for s in ('ship1', 'ship2', 'ship3')]
    with ProcessPoolExecutor(6) as pool:
        for ship, case, score, text in pool.map(one, jobs): print(f'{case:18} {ship}  {text}')
        for text in pool.map(closeup, ('ship1', 'ship2', 'ship3')): print('close-up added    ', text)
