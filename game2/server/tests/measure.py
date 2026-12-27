"""How well the reader does on everything there is. Takes about ten minutes. Run it before and after changing the reader:

    .venv/bin/python tests/run.py --full                 or only some groups: --full photos stress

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

from tests import made
from tests.score import score

PENS = list(made.PENS)


def groups():
    seeds = [(s, i * 7 + j, pen, 205) for s in ('all', *made.SHIPS) for i, pen in enumerate(PENS) for j in range(3)] + [('all', 50 + j, 'sky', 30) for j in range(6)]
    return {'photos': [(s, 'as taken') for s in made.SHIPS],                                 # the only real handwriting on paper, with the old letters
            'stress': [(s, c) for s in made.SHIPS for c in made.STRESS], 'screen': [(s, c) for s in made.SHIPS for c in made.SCREEN],
            'sheets': [(n, c) for n in made.SHEETS for c in (None, *made.SCREEN)],           # real stylus, old letters
            'letters on screen': seeds, 'symbols on screen': seeds,
            'letters on paper': [(i, q) for i in range(16) for q in range(4)], 'symbols on paper': [(i, q) for i in range(16) for q in range(4)],
            'copied symbols': [(i, q) for i in range(16, 32) for q in range(4)], 'newest symbols': [(i, q) for i in range(32, 48) for q in range(4)]}             # shapes the reader was not trained on


def one(job):
    group, j = job; cv2.setNumThreads(1); start = time.time()
    if group in ('photos', 'stress'): img, key = made.STRESS[j[1]](made.photo(j[0])), made.answer(j[0])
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
    every = groups(); jobs = [(g, j) for g in sys.argv[1:] or every for j in every[g]]; sums, mixed = {}, {}
    with ProcessPoolExecutor(min(12, os.cpu_count() or 2)) as pool:
        for g, j, r, seconds in pool.map(one, jobs):
            total = sums.setdefault(g, Counter()); mixed.setdefault(g, Counter()).update(r.pop('mixed')); total.update(r); total['pages'] += 1; total['seconds'] += seconds
            if r['right'] < .8 * r['total']: print(f"  {g} {j}: {r['right']}/{r['total']}", flush=True)
    for g, t in sums.items(): print(f"{g:18} {t['right']}/{t['total']} = {t['right'] / t['total']:.1%}, silently wrong {t['silent']}, asked about {t['asks'] + t['unread']}, {t['seconds'] / t['pages']:.1f} s a page; mostly {mixed[g].most_common(4)}")


if __name__ == '__main__': main()
