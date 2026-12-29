"""The outline: where boxes are the edge of the ship it lies exactly on their sides, and elsewhere it goes where the pen went."""
import unittest
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace

import numpy as np

from scanner import scan
from scanner.hull import _undented
from scanner.shapes import S
from tests import made, outlines, test_shifted
from tests.outlines import SHIPS, away, along, crossings, drawn_and_followed, judge, sides

B = made.block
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


def wide_ship():
    """A hull far around its boxes, with four of them between the double squares. In printed squares."""
    blocks = [B('armour', 2, 0, 2, 2), B('cannon', 4, 0, 2, 4), B('armour', 6, 0, 2, 2), B('reactor', 1, 3, 2, 4), B('reactor', 7, 3, 2, 4), B('tank', 4, 6, 2, 4), B('engine', 1, 8, 2, 4), B('engine', 7, 8, 2, 4)]
    return dict(blocks=blocks, hull=[[(2, 0), (8, 0), (10, 2), (10, 10), (9, 12), (7, 12), (6, 10), (4, 10), (3, 12), (1, 12), (0, 10), (0, 2)]])


class WideHullTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.page, result = scan.scan_photo(made.on_paper(made.on_small_squares(wide_ship(), 3, 1, pen='blue', margin=4), 3))
        if result['scale'] == 1: cls.page, result = scan.rescaled(cls.page, 2)
        cls.blocks = result['blocks']; armour = min((b for b in cls.blocks if b['symbol'] == 'armour'), key=lambda b: b['x']); cls.at = armour['x'] - 1, armour['y']

    def hull(self, gaps=(), wide=.25):
        """The outline, counted from the left end and the top of the ship, with pen taken away around some places."""
        ink = self.page.ink.copy(); yy, xx = np.mgrid[:ink.shape[0], :ink.shape[1]] / (2 * S)
        for x, y in gaps: ink[np.hypot(xx - x - self.at[0], yy - y - self.at[1]) < wide / 2] = 0
        return [[(x - self.at[0], y - self.at[1]) for x, y in o] for o in scan.hull_around(replace(self.page, ink=ink), self.blocks)]

    def is_whole(self, hull):
        self.assertEqual(len(hull), 1, hull); self.assertEqual(crossings(hull), 0)
        # Under the engines too, where their old places were. The slanted lines between them end where they were drawn, so those are left out.
        outer = [(1, 0), (4, 0), (5, 1), (5, 5), (4.5, 6), (4, 6)], [(1, 0), (0, 1), (0, 5), (.5, 6), (1, 6)]
        for line in outer:
            points = np.array([np.add(a, np.subtract(b, a) * t) for a, b in zip(line, line[1:]) for t in np.linspace(0, 1, 9)]); self.assertLess(away(points, hull).max(), .2, hull)

    def test_moved_boxes_leave_no_holes(self):
        self.assertEqual(sum('drawn' in b for b in self.blocks), 4); self.is_whole(self.hull())

    def test_small_gaps_lose_nothing(self):
        for gaps in ([(0, 1)], [(0, 3)], [(5, 5)], [(.5, .5), (5, 3)], [(0, 1), (0, 2.5), (5, 1), (5, 4.5)]):
            for wide in (.2, .35, .5):
                with self.subTest(gaps, wide=wide): self.is_whole(self.hull(gaps, wide))

    def test_a_hull_that_is_open_stays_open(self):
        self.assertGreater(away(np.array([(0, 3)]), self.hull([(0, 3)], 3)).max(), .3)


class DentTest(unittest.TestCase):
    def test_only_the_gap_of_a_line_drawn_twice_is_closed(self):
        gap = [(0, 0), (4, 0), (5, 2), (4.6, 2.3), (5.2, 2.5), (4, 5), (0, 5)]
        self.assertEqual(_undented(list(gap)), [q for q in gap if q != (4.6, 2.3)]); self.assertEqual(_undented(gap[::-1]), [q for q in gap[::-1] if q != (4.6, 2.3)])
        for meant in ([(0, 0), (4, 0), (4, 2), (3.5, 2), (3.5, 2.5), (4, 2.5), (4, 5), (0, 5)], [(0, 0), (4, 0), (5, 1), (4, 2), (5, 3), (4, 5), (0, 5)]): self.assertEqual(_undented(list(meant)), meant)


if __name__ == '__main__': unittest.main()
