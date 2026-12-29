"""Boxes drawn one printed square beside the double squares of the ship."""
import random
import unittest

import numpy as np

from scanner import scan
from scanner.scan import scan_photo
from scanner.shapes import S, as_box, overlap
from scanner.shifted import straightened
from tests import made

B = made.block
# Everything in printed squares.
SHIP = [B('cannon', 2, 0, 2, 4), B('reactor', 0, 4, 2, 4), B('tank', 2, 4, 2, 4), B('reactor', 4, 4, 2, 4), B('engine', 0, 8, 2, 4), B('armour', 2, 8, 2, 2), B('armour', 2, 10, 2, 2), B('engine', 4, 8, 2, 4)]
CENTRED = [B('cannon', 1, 0, 2, 4), B('tank', 0, 4, 4, 2), B('reactor', 0, 6, 2, 4), B('reactor', 2, 6, 2, 4), B('armour', 0, 10, 2, 2), B('armour', 2, 10, 2, 2), B('engine', 1, 12, 2, 4)]


def shifted(which, dx, dy): return [{**b, 'x': b['x'] + dx * which(b), 'y': b['y'] + dy * which(b)} for b in SHIP]


def read(blocks, seed=3):
    page, result = scan_photo(made.on_paper(made.on_small_squares(made.with_hull(blocks), seed, 1, pen='blue', margin=4), seed))
    maybe = result['maybe']
    if result['scale'] == 1: page, result = scan.rescaled(page, 2)
    return page, result, maybe


kinds = lambda blocks, k=1: sorted((b['symbol'], b['w'] / k, b['h'] / k) for b in blocks)


class ShiftedTest(unittest.TestCase):
    def whole(self, blocks):
        for i, a in enumerate(blocks):
            self.assertTrue(all(isinstance(v, int) for v in as_box(a)), a)
            for b in blocks[i + 1:]: self.assertFalse(overlap(as_box(a), as_box(b)), (a, b))

    def test_no_box_is_lost(self):
        for name, blocks, moved in (('gun', shifted(lambda b: b['y'] == 0, 1, 0), 1), ('column', shifted(lambda b: b['x'] == 0, 0, 1), 2), ('centred', CENTRED, 2)):
            with self.subTest(name):
                _, result, maybe = read(blocks)
                self.assertTrue(maybe); self.assertEqual(kinds(result['blocks']), kinds(blocks, 2)); self.whole(result['blocks'])
                self.assertEqual(sum('drawn' in b for b in result['blocks']), moved); self.assertEqual(result['unread'], [])

    def test_everything_after_that_works(self):
        page, result, _ = read(CENTRED)
        hull = scan.hull_around(page, result['blocks']); self.assertEqual(len(hull), 1)
        xs = [p[0] for p in hull[0]]
        for b in result['blocks']: self.assertTrue(min(xs) <= b['x'] and b['x'] + b['w'] <= max(xs))
        turned = scan.read_page(page.turned(2))['blocks']; self.assertGreaterEqual(len(turned), 6); self.whole(turned)

    def test_a_size_that_is_not_whole_is_asked_about(self):
        _, result, _ = read([*SHIP[:-1], B('engine', 4, 8, 2, 3)])
        odd = [b for b in result['blocks'] if 'drawn' in b]
        self.assertEqual([(b['symbol'], b['sure'], b['drawn']['h']) for b in odd], [('engine', 0, 1.5)]); self.whole(result['blocks'])

    def test_a_ship_on_the_double_squares_is_left_alone(self):
        _, result, _ = read(SHIP)
        self.assertEqual(kinds(result['blocks']), kinds(SHIP, 2)); self.assertFalse([b for b in result['blocks'] if 'drawn' in b])

    def test_there_is_always_room(self):
        """Any boxes at all, as long as they didn't overlap when they were drawn."""
        for seed in range(60):
            rnd, boxes = random.Random(seed), []
            for _ in range(60):
                b = dict(symbol='tank', x=rnd.randrange(0, 16) / 2, y=rnd.randrange(0, 16) / 2, w=rnd.choice((1, 1, 2, 1.5)), h=rnd.choice((1, 2, 1.5)))
                if not any(overlap(as_box(b), as_box(o)) for o in boxes): boxes.append(b)
            boxes = boxes[:12]; done = straightened(np.zeros((11 * S, 11 * S), np.float32), boxes, 11, 11)
            self.whole(done)
            for a, b in zip(boxes, done):
                self.assertGreaterEqual(min(b['w'], b['h']), 1); self.assertLessEqual(max(abs(a['x'] - b['x']), abs(a['y'] - b['y'])), .5)
                self.assertTrue(b['x'] + b['w'] <= 11 and b['y'] + b['h'] <= 11)


if __name__ == '__main__': unittest.main()
