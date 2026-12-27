"""Pretends to photograph a drawing on a computer screen: `python screen.py` scores the results."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from page import ScanError
from scan import HERE, compare, scan_image


def photograph(img, seed=0, shown=850, around=True, phone=1600, tint=(1.12, 1.0, .86), tilt=.05, turn=2, blur=.8, light=.9, glare=0, fill=1.12, moire=1):
    """The picture on a 1600x1000 screen, seen by a phone that is a little tilted."""
    rnd = np.random.default_rng(seed)
    scr = np.full((1000, 1600, 3), 250, np.uint8)
    k = min(shown / img.shape[0], 1300 / img.shape[1]); pic = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    h, w = pic.shape[:2]; x, y = 800 - w // 2, 500 - h // 2
    if around:
        cv2.rectangle(scr, (0, 0), (1600, 46), (60, 50, 45), -1)
        for r in range(90, 960, 34):
            cv2.putText(scr, 'ship drawing hull and blocks text', (30, r), 0, .6, (60, 60, 60) if r % 3 else (200, 90, 20), 1, cv2.LINE_AA)
            cv2.putText(scr, 'open link about ships', (1240, r), 0, .6, (200, 90, 20) if r % 2 else (60, 60, 60), 1, cv2.LINE_AA)
    scr[y:y + h, x:x + w] = pic
    big = cv2.resize(scr, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST).astype(np.float32)
    # Red, green and blue stripes with a dark line between pixels: this is what causes moire.
    m = np.full((3, 3, 3), .55, np.float32)
    for c in range(3): m[:, 2 - c, c] = 1.35
    m[2] *= .7
    big *= np.tile(m, (1000, 1600, 1))
    vh, vw = phone, int(phone * .75)
    f = max(h * 3 * fill / vh, w * 3 * fill / vw)
    cx, cy = (x + w / 2) * 3, (y + h / 2) * 3
    q = np.float32([[-vw / 2, -vh / 2], [vw / 2, -vh / 2], [vw / 2, vh / 2], [-vw / 2, vh / 2]]) * f
    q *= 1 + tilt * np.float32([[1, 1], [1, 1], [-1, -1], [-1, -1]]) * .6
    a = np.radians(turn); q = q @ np.float32([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + [cx, cy]
    M = cv2.getPerspectiveTransform(q.astype(np.float32), np.float32([[0, 0], [vw, 0], [vw, vh], [0, vh]]))
    big = cv2.GaussianBlur(big, (0, 0), max(.3, f * .35 / moire))
    o = cv2.warpPerspective(big, M, (vw, vh), flags=cv2.INTER_LINEAR, borderValue=(20, 20, 20))
    o = cv2.GaussianBlur(o, (0, 0), blur) * np.array(tint, np.float32) * light
    yy, xx = np.mgrid[0:vh, 0:vw]
    o *= (1 - .25 * np.hypot((xx - vw / 2) / vw, (yy - vh / 2) / vh))[..., None]
    if glare:                                                 # a window or lamp reflected in the screen
        o += glare * 255 * np.exp(-(((xx - vw * .25) / (vw * .3)) ** 2 + ((yy - vh * .3) / (vh * .22)) ** 2))[..., None]
    o = np.clip(o + rnd.normal(0, 3, o.shape), 0, 255).astype(np.uint8)
    return cv2.imdecode(cv2.imencode('.jpg', o, [cv2.IMWRITE_JPEG_QUALITY, 90])[1], 1)


CASES = {'good': {}, 'far away': dict(phone=1080), 'small on screen': dict(shown=520), 'tilted': dict(tilt=.16, turn=5), 'blurry': dict(blur=1.8),
         'bluer screen': dict(tint=(1.25, 1, .75)), 'dim': dict(light=.5), 'only the picture': dict(around=False),
         'glare': dict(glare=.35), 'strong glare': dict(glare=.6), 'small in frame': dict(fill=2, shown=600), 'moire': dict(moire=2.2, blur=.5)}


def one(job):
    ship, case = job
    cv2.setNumThreads(1)
    img = photograph(cv2.imread(os.path.join(HERE, 'photos', ship + '.jpg')), **CASES[case])
    key = json.load(open(os.path.join(HERE, '..', 'src', 'ships', ship + '.json')))['blocks']
    try: page, r = scan_image(img)
    except ScanError as e: return f'{case:17} {ship}  {e}'
    c = compare(r['blocks'], key)
    lost = ' '.join(f"{b['type']}@{b['x']:g},{b['y']:g}" for b in c['missing']) if len(sys.argv) > 1 else ''
    return f"{case:17} {ship}  {c['right']}/{c['total']}, {len(c['extra'])} extra, unread {len(r['unread'])}, square {page['step']:.0f}px {lost}"


if __name__ == '__main__':
    with ProcessPoolExecutor(6) as pool:
        for t in pool.map(one, [(s, c) for s in ('ship1', 'ship2', 'ship3') for c in CASES]): print(t)
