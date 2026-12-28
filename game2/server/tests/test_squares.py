"""Squares of the ship that are 2 by 2 printed ones, and squares that are very large in the photo."""
import unittest

import cv2
import numpy as np

from scanner import scan
from scanner.scan import add_closeup, read_page, scan_photo, tapped
from tests import made
from tests.score import compare


class SquaresTest(unittest.TestCase):
    def test_a_square_of_the_ship_is_2_by_2_printed_ones(self):
        for seed in (4, 13):
            ship = made.made_up_ship(seed, True)
            for scale in (1, 2):
                img = made.on_paper(made.on_small_squares(ship, seed, scale, pen='blue'), seed)
                page, result = scan_photo(img)
                self.assertEqual((result['scale'], page.scale), (scale, scale)); self.assertEqual((page.columns * 32 * scale, page.rows * 32 * scale), page.ink.shape[::-1])
                c = compare(result['blocks'], ship['blocks']); self.assertGreaterEqual(c['right'], c['total'] - 2, c)

    def test_the_player_says_how_large_a_square_is(self):
        # Only even sizes and places, so nobody can tell from the drawing alone.
        blocks = [made.block('cannon', 1, 0, 1, 2), made.block('reactor', 0, 2, 1, 1), made.block('tank', 1, 2, 1, 1), made.block('reactor', 2, 2, 1, 1), made.block('armour', 0, 3, 1, 1), made.block('engine', 1, 3, 1, 1), made.block('armour', 2, 3, 1, 1)]
        page, result = scan_photo(made.on_paper(made.on_small_squares(made.with_hull(blocks), 5, 2, pen='blue', margin=3), 5))
        self.assertEqual((result['scale'], result['maybe']), (2, True))
        other, single = scan.rescaled(page, 1)
        self.assertEqual((single['scale'], other.columns), (1, page.columns * 2))
        self.assertEqual({(b['x'] * 2, b['y'] * 2, b['w'] * 2, b['h'] * 2) for b in result['blocks']}, {tuple(b[k] for k in 'xywh') for b in single['blocks']})
        back, again = scan.rescaled(other, 2)
        self.assertEqual((back.columns, [b['symbol'] for b in again['blocks']]), (page.columns, [b['symbol'] for b in result['blocks']]))

    def test_everything_else_works_on_double_squares(self):
        ship = made.made_up_ship(4, True); img = made.on_paper(made.on_small_squares(ship, 4, 2, pen='blue'), 4); h, w = img.shape[:2]
        page, result = scan_photo(img)
        b = result['blocks'][3]; found = tapped(page, b['x'] + b['w'] / 2, b['y'] + b['h'] / 2, result['blocks'][:3] + result['blocks'][4:])
        self.assertEqual([found[k] for k in 'xywh'], [b[k] for k in 'xywh'])
        hull = scan.hull_around(page, result['blocks']); xs = [p[0] for o in hull for p in o]
        self.assertTrue(-1 <= min(xs) and max(xs) <= page.columns + 1)
        # A close-up may add to the page, but only by whole squares of the ship.
        part, _ = scan_photo(img[h // 3:, :]); self.assertEqual(part.scale, 2)
        whole, shift = add_closeup(part, img[:h * 2 // 3, :])
        self.assertEqual((whole.scale, whole.ink.shape[0] % 64, whole.ink.shape[1] % 64), (2, 0, 0)); self.assertGreater(shift[1], 0)
        c = compare(read_page(whole)['blocks'], ship['blocks']); self.assertGreaterEqual(c['right'], c['total'] - 4, c)

    def test_a_small_ship_that_fills_the_picture(self):
        """Hardly any print is left around it, and its squares are very large."""
        blocks = [made.block('cannon', 1, 0, 1, 2), made.block('cannon', 2, 0, 1, 2), made.block('armour', 0, 2, 1, 1), made.block('tank', 1, 2, 2, 1), made.block('armour', 3, 2, 1, 1), made.block('reactor', 0, 3, 2, 1), made.block('reactor', 2, 3, 2, 1), made.block('engine', 0, 4, 2, 1), made.block('engine', 2, 4, 2, 1)]
        img = made.draw(dict(hull=[], blocks=blocks), 3, pen='blue', square=300, width=16, grid=0, margin=1)
        for y in range(0, img.shape[0], 300): img[y:y + 6] = np.minimum(img[y:y + 6], 170)
        for x in range(0, img.shape[1], 300): img[:, x:x + 6] = np.minimum(img[:, x:x + 6], 170)
        c = compare(scan_photo(made.on_paper(img, 3))[1]['blocks'], blocks); self.assertGreaterEqual(c['right'], 8, c)


if __name__ == '__main__': unittest.main()
