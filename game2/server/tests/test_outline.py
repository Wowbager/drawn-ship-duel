"""The outline: where boxes are the edge of the ship it lies exactly on their sides, and elsewhere it goes where the pen went."""
import unittest
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from scanner import scan
from scanner.hull import _undented
from tests import outlines, test_shifted
from tests.outlines import SHIPS, away, along, crossings, drawn_and_followed, judge, sides


EXACT, SHARP = ('tower', 'stairs', 'arms'), dict(spikes=(.7, .2), wings=(.35, .1), castle=(.25, .01), steps=(.25, .03), room=(.2, 0))
JOBS = [(name, seed, 1) for name in SHIPS for seed in range(6)] + [(name, seed, 2) for name in SHIPS for seed in range(3)]


def job(j): return drawn_and_followed(*j)


class OutlineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Straightening a page takes a second or two, and there are many.
        with ProcessPoolExecutor(4) as pool: cls.done = dict(zip(JOBS, pool.map(job, JOBS)))

    def test_a_hull_of_boxes_is_exact(self):
        for name in EXACT:
            for seed in range(6):
                with self.subTest(name, seed=seed): self.assertLess(self.done[name, seed, 1]['far'], .01)

    def test_sharp_lines_from_box_to_box(self):
        for name, (far, crooked) in SHARP.items():
            all = [self.done[name, seed, 1] for seed in range(6)]
            with self.subTest(name):
                self.assertLess(max(r['far'] for r in all), far, all); self.assertLessEqual(max(r['crooked'] for r in all), crooked, all)
                self.assertLess(np.mean([r['mean'] for r in all]), .06, all); self.assertLess(np.mean([r['extra'] for r in all]), 3, all)

    def test_on_double_squares(self):
        for name in SHIPS:
            all = [self.done[name, seed, 2] for seed in range(3)]
            with self.subTest(name): self.assertLess(max(r['far'] for r in all), .75, all); self.assertLess(np.mean([r['mean'] for r in all]), .06, all); self.assertLess(np.mean([r['crooked'] for r in all]), .1, all)

    def test_boxes_beside_the_double_squares_take_their_hull_along(self):
        S = test_shifted
        for name, blocks in (('gun', S.shifted(lambda b: b['y'] == 0, 1, 0)), ('column', S.shifted(lambda b: b['x'] == 0, 0, 1)), ('centred', S.CENTRED), ('straight', S.SHIP)):
            with self.subTest(name):
                page, result, _ = S.read(blocks); hull = scan.hull_around(page, result['blocks'])
                self.assertEqual(len(hull), 1); self.assertLess(away(sides(result['blocks']), hull).max(), .02, hull); self.assertLess(away(along(hull), hull).max(), .02)
                self.assertTrue(all(float(v).is_integer() for o in hull for p in o for v in p), hull)

    def test_lines_never_cross(self):
        for name in SHIPS:
            ship = SHIPS[name]; page = outlines.straighten(outlines.sketch(ship, 11, off=.1)[0]); blocks, _ = outlines.placed(page, ship); hull = scan.hull_around(page, blocks)
            with self.subTest(name): self.assertEqual(crossings(hull), 0); self.assertLess(sum(map(len, hull)), 60)

    def test_the_measure_itself(self):
        ship = SHIPS['stairs']; r = judge(ship['hull'], ship['hull'], ship['blocks']); self.assertLess(r['far'], 1e-6); self.assertEqual((r['crooked'], r['extra']), (0, 0))
        moved = [[(x + .25, y) for x, y in o] for o in ship['hull']]; r = judge(moved, ship['hull'], ship['blocks']); self.assertGreater(r['far'], .2); self.assertGreater(r['crooked'], .3)


class DentTest(unittest.TestCase):
    def test_only_the_gap_of_a_line_drawn_twice_is_closed(self):
        gap = [(0, 0), (4, 0), (5, 2), (4.6, 2.3), (5.2, 2.5), (4, 5), (0, 5)]
        self.assertEqual(_undented(list(gap)), [q for q in gap if q != (4.6, 2.3)]); self.assertEqual(_undented(gap[::-1]), [q for q in gap[::-1] if q != (4.6, 2.3)])
        for meant in ([(0, 0), (4, 0), (4, 2), (3.5, 2), (3.5, 2.5), (4, 2.5), (4, 5), (0, 5)], [(0, 0), (4, 0), (5, 1), (4, 2), (5, 3), (4, 5), (0, 5)]): self.assertEqual(_undented(list(meant)), meant)


if __name__ == '__main__': unittest.main()
