"""Whole pages: the real photos, real stylus drawings, and made-up pages with the new symbols. `run.py --full` measures many more."""
import unittest

import numpy as np

from scanner.scan import add_closeup, read_page, scan_photo, tapped
from tests import made
from tests.score import score


class ScanTest(unittest.TestCase):
    def check(self, img, ship, wrong, asks=99, silent=0):
        r = score(img, ship['blocks'])
        self.assertGreaterEqual(r['right'], r['total'] - wrong, r); self.assertLessEqual(r['silent'], silent, r); self.assertLessEqual(r['asks'] + r['unread'], asks, r)

    def test_ship1(self): self.check(made.photo('ship1'), made.answer('ship1'), 4, 9, 1)
    def test_ship2_sideways(self): self.check(np.rot90(made.photo('ship2')).copy(), made.answer('ship2'), 4)
    def test_ship3(self): self.check(made.photo('ship3'), made.answer('ship3'), 2, 10)

    def test_stylus(self):
        img, key = made.stylus_sheet(1); self.check(img, dict(blocks=key['blocks']), 0)
        img, key = made.stylus_sheet(3); self.check(made.photograph(img), dict(blocks=key['blocks']), 0)

    def test_new_symbols_on_a_screen(self): self.check(made.photograph(made.draw(made.every_block(), 3)), made.every_block(), 1)

    def test_new_symbols_on_paper_any_way_up(self):
        ship = made.made_up_ship(4); img = made.on_paper(made.draw(ship, 4, square=70, width=4, pen='blue'), 4)
        for turn in range(4): self.check(np.rot90(img, turn).copy(), ship, 3, silent=2)

    def test_torpedoes_shotguns_and_aiming_units(self):
        for seed in (44, 67, 85):
            ship = made.made_up_ship(seed, True); self.check(made.on_paper(made.draw(ship, seed, square=70, width=4, pen='blue'), seed), ship, 3, silent=2)

    def test_one_box_cut_in_two(self):
        ship = dict(hull=[], blocks=[made.block('tank', 2, 2, 2, 2), made.block('reactor', 2, 4, 2, 2)]); ink = 1 - made.draw(ship, 1, grid=0, square=32, margin=2)[..., 2].astype(np.float32) / 255
        from scanner import boxes, scan
        two = boxes.read_boxes(ink, scan.reader(), [(2, 2, 2, 2), (2, 4, 2, 2)]); self.assertEqual([b['symbol'] for b in two], ['tank', 'reactor'])

    def test_tapping_finds_a_block(self):
        page, result = scan_photo(made.photo('ship2'))
        for b in result['blocks'][:4]:
            others = [o for o in result['blocks'] if o is not b]
            found = tapped(page, b['x'] + b['w'] / 2, b['y'] + b['h'] / 2, others)
            self.assertEqual([found[k] for k in 'xywh'], [b[k] for k in 'xywh'])

    def test_closeup_repairs_a_blurry_corner(self):
        img = made.photo('ship3'); h, w = img.shape[:2]; bad = made.blur_corner(img)
        page, before = scan_photo(bad)
        whole, _ = add_closeup(page, img[h // 2 - 100:, w // 2 - 200:])
        after = score(None, made.answer('ship3')['blocks'], lambda _: read_page(whole))
        self.assertTrue(before['blurry']); self.assertGreaterEqual(after['right'], after['total'] - 3, after)


if __name__ == '__main__': unittest.main()
