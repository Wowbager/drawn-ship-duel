"""How well the reader does on everything there is. Takes about fifteen minutes. Run it before and after changing the reader:

    .venv/bin/python tests/run.py --full                 or only some groups: --full photos stress

`outlines` says how far the hull is from the right one, in squares, and how much of it is crooked where it should lie on the squares. `real scans` are the kept
ones that were checked by eye, where there are any.

`right` is symbol, size, place and direction. `silently wrong` is what hurts: the player isn't asked, and may not notice.
"""
import os
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import cv2
import numpy as np

from scanner import scan
from scanner.shapes import as_box, overlap
from tests import made, outlines, real
from tests.score import score

PENS = list(made.PENS)


def groups():
    seeds = [(s, i * 7 + j, pen, 205) for s in ('all', *made.SHIPS) for i, pen in enumerate(PENS) for j in range(3)] + [('all', 50 + j, 'sky', 30) for j in range(6)]
    return {'photos': [(s, 'as taken') for s in made.SHIPS],                                 # the only real handwriting on paper, with the old letters
            'stress': [(s, c) for s in made.SHIPS for c in made.STRESS], 'screen': [(s, c) for s in made.SHIPS for c in made.SCREEN],
            'sheets': [(n, c) for n in made.SHEETS for c in (None, *made.SCREEN)],           # real stylus, old letters
            'letters on screen': seeds, 'symbols on screen': seeds,
            'letters on paper': [(i, q) for i in range(16) for q in range(4)], 'symbols on paper': [(i, q) for i in range(16) for q in range(4)],
            'copied symbols': [(i, q) for i in range(16, 32) for q in range(4)], 'newest symbols': [(i, q) for i in range(32, 48) for q in range(4)],              # shapes the reader was not trained on
            'double squares': [(i, 0) for i in range(48, 64)], 'beside double squares': [(i, 1) for i in range(48, 64)], 'crooked boxes': [(n, s) for n in outlines.SHIPS for s in range(6)],
            'real scans': [(n, 0) for n in real.checked()], 'outlines': [(n, s, per) for n in outlines.SHIPS for s in range(4) for per in (1, 2)]}


def beside(key, i):
    """The ship in printed squares, two for each of its own, with up to two boxes moved by one: people centre a gun like that."""
    rnd, two, moved = np.random.default_rng(i), doubled(key['blocks']), 0
    for k in rnd.permutation(len(two)):
        dx, dy = ((1, 0), (-1, 0), (0, 1), (0, -1))[rnd.integers(4)]; b = {**two[k], 'x': two[k]['x'] + dx, 'y': two[k]['y'] + dy}
        if any(overlap(as_box(b), as_box(o)) for j, o in enumerate(two) if j != k): continue
        two[k] = b; moved += 1
        if moved == 2: break
    return two


doubled = lambda blocks: [{**b, **{k: 2 * b[k] for k in 'xywh'}} for b in blocks]


def alike(blocks, key):
    """Moved boxes may be put on either side, so only what they are and how large they are counts."""
    kinds = lambda bs: Counter((b['symbol'], b['w'], b['h']) for b in bs); a, b = kinds(blocks), kinds(key); right = (a & b).total()
    return dict(right=right, total=len(key), extra=(a - b).total(), silent=(kinds([x for x in blocks if x['sure'] >= scan.SURE]) - b).total(), mixed=Counter({('box', 'wrong'): len(key) - right}))


def on_double(i, moved):
    key = made.made_up_ship(i, True)['blocks']; two = beside(dict(blocks=key), i) if moved else doubled(key)
    try:
        page, result = scan.scan_photo(made.on_paper(made.on_small_squares(made.with_hull(two), i, 1, pen=PENS[1:][i % 3], margin=4), i))
        if result['scale'] == 1: page, result = scan.rescaled(page, 2)              # the player is asked, and says so
    except scan.ScanError as e: return dict(right=0, total=len(key), extra=0, silent=0, asks=0, unread=0, mixed=Counter({('page', str(e)[:36]): 1}))
    return {**alike(result['blocks'], key), 'asks': sum(b['sure'] < scan.SURE for b in result['blocks']), 'unread': len(result['unread'])}


def one(job):
    group, j = job; cv2.setNumThreads(1); start = time.time()
    if group == 'outlines': return group, j, outlines.drawn_and_followed(*j), time.time() - start
    if group.endswith('double squares'): return group, j, on_double(*j), time.time() - start
    if group == 'real scans':
        c = real.checked()[j[0]]; page = real.page(j[0], c['version'])
        r = score(None, real.key(c), lambda _: scan.read_page(page) if page else scan.scan_photo(real.photo(j[0]))[1]); return group, j, r, time.time() - start
    if group == 'crooked boxes': ship = outlines.SHIPS[j[0]]; img, key = made.on_paper(outlines.sketch(ship, j[1])[0], j[1]), ship
    elif group in ('photos', 'stress'): img, key = made.STRESS[j[1]](made.photo(j[0])), made.answer(j[0])
    elif group == 'screen': img, key = made.photograph(made.photo(j[0]), **made.SCREEN[j[1]]), made.answer(j[0])
    elif group == 'sheets':
        img, key = made.stylus_sheet(j[0])
        if j[1]: img = made.photograph(img, **made.SCREEN[j[1]])
    elif group.endswith('screen'):
        s, seed, pen, grid = j; key = made.every_block() if s == 'all' else made.answer(s); r = np.random.default_rng(seed + 99)
        img = made.photograph(made.draw(key, seed, group.startswith('letters'), pen, grid=grid), seed, tilt=r.uniform(0, .12), turn=r.uniform(-5, 5), blur=r.uniform(.6, 1.3), light=r.uniform(.6, 1), glare=r.uniform(0, .3))
    else:
        i, turn = j; key = made.made_up_ship(i, group.startswith('newest'))
        page = made.draw(key, i + 7, group.startswith('letters'), ('blue', 'black', 'blue', 'red')[i % 4], square=80, width=(3, 5, 6)[i % 3], copy=group.startswith('copied'))
        img = np.rot90(made.on_paper(page, i), turn).copy()
    return group, j, score(img, key['blocks']), time.time() - start


def main():
    every = groups(); jobs = [(g, j) for g in sys.argv[1:] or every for j in every[g]]; sums, mixed, lines = {}, {}, []
    with ProcessPoolExecutor(min(12, os.cpu_count() or 2)) as pool:
        for g, j, r, seconds in pool.map(one, jobs):
            if g == 'outlines': lines.append(r); continue
            total = sums.setdefault(g, Counter()); mixed.setdefault(g, Counter()).update(r.pop('mixed')); total.update(r); total['pages'] += 1; total['seconds'] += seconds
            if r['right'] < .8 * r['total']: print(f"  {g} {j}: {r['right']}/{r['total']}", flush=True)
    for g, t in sums.items(): print(f"{g:18} {t['right']}/{t['total']} = {t['right'] / t['total']:.1%}, silently wrong {t['silent']}, asked about {t['asks'] + t['unread']}, {t['seconds'] / t['pages']:.1f} s a page; mostly {mixed[g].most_common(4)}")

    if lines: print(f"outlines           off by {np.mean([r['mean'] for r in lines]):.3f} squares, at worst {max(r['far'] for r in lines):.2f}; crooked {np.mean([r['crooked'] for r in lines]):.1%}")


if __name__ == '__main__': main()
