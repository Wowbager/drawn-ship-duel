"""The second look at boxes, and the rules around it."""
import unittest
from unittest import mock

import cv2
import numpy as np

from scanner import scan
from scanner.boxes import _divided
from scanner.hull import notch, thicken
from scanner.reader import Reader
from scanner.shapes import S
from tests import made, outlines
from tests.score import score

NAMES = Reader.names


def ink(*lines, size=(8, 8), wide=3):
    """A page with these lines, in squares."""
    img = np.zeros((size[1] * S, size[0] * S), np.uint8)
    for l in lines: cv2.polylines(img, [(np.array(l) * S).astype(np.int32)], False, 255, wide)
    return img.astype(np.float32) / 255


box = lambda x, y, w, h: [(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)]


class NetworkTest(unittest.TestCase):
    def test_it_is_there_and_knows_the_same_names(self):
        self.assertIsNotNone(scan._network())
        page, result = scan.scan_photo(made.photo('ship2')); blocks = result['blocks']; p = scan._network()(page, [(b['x'], b['y'], b['w'], b['h']) for b in blocks])
        self.assertEqual(p.shape, (len(blocks), len(NAMES))); np.testing.assert_allclose(p.sum(1), 1, atol=1e-6)
        self.assertGreater(np.mean([NAMES[q.argmax()] == b['symbol'] for q, b in zip(p, blocks)]), .85); self.assertEqual(scan._network()(page, []).shape, (0, len(NAMES)))

    def test_everything_works_without_it(self):
        ship = outlines.SHIPS['tower']; img = made.on_paper(outlines.sketch(ship, 1)[0], 1)
        with mock.patch.object(scan, '_network', lambda: None): r = score(img, ship['blocks'])
        self.assertGreaterEqual(r['right'], .8 * r['total'])

    def test_it_settles_close_cases(self):
        """A small ship of even boxes that could have double squares, and one that reads nearly as well upside down."""
        ship = outlines.SHIPS['room']; r = score(made.on_paper(outlines.sketch(ship, 2)[0], 2), ship['blocks']); self.assertEqual(r['right'], r['total'])
        key = made.made_up_ship(39, True); r = score(np.rot90(made.on_paper(made.draw(key, 46, square=80, width=3, pen='red'), 39), 2).copy(), key['blocks']); self.assertGreaterEqual(r['right'], .95 * r['total'])


class ReaderTest(unittest.TestCase):
    page = ink(box(2, 1, 1, 3), [(2.3, 2), (2.7, 3)], box(3, 1, 2, 2), [(3.5, 1.5), (4.5, 2.5)])

    def test_an_answer_that_is_kept_stays_as_it_was(self):
        """The same page is only read once, and `find_boxes` changes what it gets."""
        read, rects = Reader(), [(2, 1, 1, 3), (3, 1, 2, 2)]; first = read(self.page, rects); before = first.copy(); first[:] = 0
        with mock.patch.object(read, '_forms', side_effect=AssertionError('read again')): np.testing.assert_array_equal(read(self.page, rects), before)
        other = self.page.copy(); other[40:60, 70:90] = 1; self.assertGreater(np.abs(read(other, rects) - before).max(), 0); self.assertFalse(np.array_equal(read(self.page, rects[::-1]), before))

    def test_boxes_do_not_disturb_each_other(self):
        """They are read many at a time, sorted by size."""
        rects = [(x, y, w, h) for x in range(4) for y in range(4) for w in (1, 2) for h in (1, 2, 3)] * 4; read = Reader(); all = read(self.page, rects)
        for i in (0, 7, 40, 300): np.testing.assert_allclose(read(self.page, [rects[i]])[0], all[i], atol=1e-5)

    def test_a_box_over_the_edge(self):
        p = Reader()(self.page, [(7, 7, 2, 2), (-1, 0, 2, 3), (20, 20, 1, 1)]); self.assertTrue(np.isfinite(p).all()); np.testing.assert_allclose(p.sum(1), 1, atol=1e-6)


class RulesTest(unittest.TestCase):
    def divided(self, picture, r, name='engine'):
        p = np.zeros((1, len(NAMES))); p[0, NAMES.index(name)] = .8; p[0, 0] = .2; _divided(picture, [(r, 1.)], p, NAMES); self.assertAlmostEqual(p.sum(), 1); return p[0, 0] > .3

    def test_a_line_from_side_to_side_makes_two_boxes(self):
        whole = box(2, 1, 1, 3); self.assertTrue(self.divided(ink(whole, [(2, 2), (3, 2)]), (2, 1, 1, 3))); self.assertTrue(self.divided(ink(box(1, 2, 3, 1), [(3, 2), (3, 3)]), (1, 2, 3, 1)))
        self.assertFalse(self.divided(ink(whole), (2, 1, 1, 3))); self.assertFalse(self.divided(ink(whole, [(2.25, 3.8), (2.25, 2), (2.75, 2), (2.75, 3.8)]), (2, 1, 1, 3)), 'the top of an engine is no border')
        self.assertFalse(self.divided(ink(whole, [(2, 2), (3, 2)]), (2, 1, 1, 3), 'aimingUnit'))

    def test_only_a_barrel_points_sideways(self):
        b = dict(symbol='torpedo', x=3, y=1, w=1, h=4); side = lambda *l: notch(thicken(ink(box(3, 1, 1, 4), *l)), b)
        barrel = [(4, 2.4), (4.4, 2.4), (4.4, 3.4), (4, 3.4)]; self.assertEqual(side(barrel), 'right'); self.assertEqual(side([(7 - x, y) for x, y in barrel]), 'left'); self.assertIsNone(side())
        self.assertIsNone(side([(4, 2.4), (6, 2.4)], [(4.4, 2.4), (4.4, 2.9)], [(4, 2.9), (6, 2.9)]), 'lines go on behind it'); self.assertEqual(side([(4, 2.4), (4.4, 2.4), (4.4, 2.9), (4, 2.9)]), 'right')


if __name__ == '__main__': unittest.main()
