"""A drawn box without a symbol is room for later: the player is asked about it, and it must not vanish or become a part."""
import unittest

import cv2

from scanner.scan import scan_photo
from tests import made
from tests.score import compare

EMPTIED = 4


class BlankTest(unittest.TestCase):
    def test_empty_boxes_are_reported(self):
        total = found = wrong = 0
        for seed in (1, 2, 3, 4):
            ship = made.made_up_ship(seed)
            empties = [b for b in ship['blocks'] if b['symbol'] in ('tank', 'armour', 'reactor', 'armouredTank') and b['w'] * b['h'] <= 4][:EMPTIED]
            for b in empties: b['symbol'] = 'empty'
            page = made.on_paper(made.draw(ship, seed, square=44), seed)
            _, result = scan_photo(page)
            real = [b for b in ship['blocks'] if b['symbol'] != 'empty']
            c = compare(result['blocks'], real)
            total += len(empties); found += len(result['blank']); wrong += c['extra']
            self.assertGreaterEqual(c['right'], c['total'] - 3, c)
        self.assertGreaterEqual(found, total * .8, (found, total))
        self.assertLessEqual(found, total * 1.5, (found, total))


if __name__ == '__main__': unittest.main()
