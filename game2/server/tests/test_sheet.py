"""The printed sheet has small grey symbols along its edge. They must never be read as blocks."""
import os
import unittest

import cv2
import numpy as np

from scanner.errors import ScanError
from scanner.scan import scan_photo
from tests import made
from tests.score import compare

# src/app/screens/draw/sheet.ts at 6 pixels per millimetre, shown twice as large: squares of 8 mm, the first one at 13, 17.
# One has all symbols along its edge, the other the boxes of one ship.
SHEETS = ('sheet.png', 'sheet-list.png')
SQUARE, LEFT, TOP, COLUMNS, ROWS = 96, 156, 204, 23, 30
# The ship to copy in the first lesson, src/core/content/first-ships.ts. Small, on a page that is shown whole.
FIRST = dict(hull=[[(1.5, -.5), (2.2, 0), (2.4, 1.5), (3.3, 1.8), (3.4, 6.2), (-.4, 6.2), (-.3, 1.8), (.6, 1.5), (.8, 0)]],
             blocks=[made.block(*b) for b in (('cannon', 1, 0, 1, 2), ('reactor', 0, 2, 1, 2), ('reactor', 2, 2, 1, 2), ('tank', 1, 2, 1, 2), ('engine', 0, 4, 1, 2), ('engine', 2, 4, 1, 2), ('armour', 1, 4, 1, 1), ('armour', 1, 5, 1, 1))])


def drawn_on_sheet(ship, column, row, seed, sheet=SHEETS[0]):
    img = cv2.resize(cv2.imread(os.path.join(made.HERE, 'drawings', sheet)), None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    if ship:
        ink = made.draw(ship, seed, square=SQUARE, grid=0, width=7, pen='blue', margin=0)
        y, x = TOP + row * SQUARE, LEFT + column * SQUARE
        img[y:y + ink.shape[0], x:x + ink.shape[1]] = np.minimum(img[y:y + ink.shape[0], x:x + ink.shape[1]], ink)
    return made.on_paper(img, seed)


class SheetTest(unittest.TestCase):
    def test_key_is_not_read(self):
        ship = made.made_up_ship(2)
        xs, ys = zip(*[(p[0], p[1]) for o in ship['hull'] for p in o])
        w, h = int(np.ceil(max(xs)) - np.floor(min(xs))), int(np.ceil(max(ys)) - np.floor(min(ys)))
        # Right above the key, where it could do most harm, and in both ways of holding the phone.
        for turn, row, sheet in ((0, ROWS - h - 1, SHEETS[0]), (1, ROWS - h - 1, SHEETS[0]), (2, 3, SHEETS[0]), (0, ROWS - h - 1, SHEETS[1])):
            img = np.rot90(drawn_on_sheet(ship, (COLUMNS - w) // 2, row, 5, sheet), turn).copy()
            page, result = scan_photo(img)
            c = compare(result['blocks'], ship['blocks'])
            self.assertEqual(c['extra'], 0, c)
            # The player may be asked about a gap in the ship, but never about anything below it.
            left, top, right, low = (f(b[k] + b.get(s, 0) for b in result['blocks']) for f, k, s in ((min, 'x', ''), (min, 'y', ''), (max, 'x', 'w'), (max, 'y', 'h')))
            for b in result['unread']: self.assertTrue(left <= b['x'] and b['x'] + b['w'] <= right and top <= b['y'] and b['y'] + b['h'] <= low, (b, turn))
            self.assertGreaterEqual(c['right'], c['total'] - 2, c)
            self.assertLessEqual(page.rows, ROWS + 4); self.assertLessEqual(page.columns, COLUMNS + 4)

    def test_a_small_first_ship_on_a_whole_page(self):
        for sheet, seed in zip(SHEETS, (1, 2)):
            c = compare(scan_photo(drawn_on_sheet(FIRST, 4, 5, seed, sheet))[1]['blocks'], FIRST['blocks'])
            self.assertEqual((c['right'], c['extra']), (8, 0), c)

    def test_empty_sheet_has_no_ship(self):
        with self.assertRaises(ScanError): print(scan_photo(drawn_on_sheet(None, 0, 0, 3))[1])


if __name__ == '__main__': unittest.main()
