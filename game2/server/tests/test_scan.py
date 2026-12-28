"""Whole pages: the real photos, real stylus drawings, and made-up pages with the new symbols. `run.py --full` measures many more."""
import unittest
from unittest.mock import patch

import cv2
import numpy as np

from scanner import scan
from scanner.errors import TOO_WIDE, ScanError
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

    def test_an_engine_as_large_as_its_box_is_no_reactor(self):
        from scanner import scan
        from scanner.shapes import S
        read = []
        for side in (2, 3):
            for wide in (.62, .7, .76):
                for low in (.78, .84, .88):
                    ink = np.zeros((8 * S, 8 * S), np.uint8); at = lambda x, y: (int((2 + side * x) * S), int((2 + side * y) * S)); l, r = .5 - wide / 2, .5 + wide / 2
                    for line in ([(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)], [(l, low), (l + .02, .2), (r, .19), (r - .01, low - .02)]): cv2.polylines(ink, [np.array([at(*p) for p in line])], False, 255, max(2, S // 9), cv2.LINE_AA)
                    reader = scan.reader(); p = reader(ink.astype(np.float32) / 255, [(2, 2, side, side)])[0]
                    read.append(reader.names[int(p.argmax())])
        # The very largest may be left to the player, who is then asked. A reactor would be built without a word.
        self.assertNotIn('reactor', read); self.assertGreaterEqual(read.count('engine'), 17, read)

    def test_common_parts_in_narrow_boxes(self):
        """What nearly every first ship is made of. The scanner had never seen these in boxes of one square by two, and read most of them wrong."""
        from scanner.shapes import S
        lines = dict(reactor=[[(.25, .25), (.75, .27), (.74, .75), (.26, .74), (.25, .25)]], engine=[[(.27, .76), (.28, .25), (.73, .26), (.72, .77)]], tank=[[(.36, .24), (.35, .76)], [(.65, .25), (.66, .75)]], armour=[[(.5, .2), (.82, .5), (.5, .8), (.18, .5), (.5, .2)]])
        reader, wrong = scan.reader(), []
        for name, strokes in lines.items():
            for w, h in ((1, 2), (2, 1)):
                for pen in (S // 14, S // 10):
                    ink = np.zeros((8 * S, 8 * S), np.uint8); at = lambda x, y: (int((3 + w * x) * S), int((3 + h * y) * S))
                    for line in ([(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)], *strokes): cv2.polylines(ink, [np.array([at(*p) for p in line])], False, 255, max(2, pen), cv2.LINE_AA)
                    read = reader.names[int(reader(ink.astype(np.float32) / 255, [(3, 3, w, h)])[0].argmax())]
                    if read != name: wrong.append((name, w, h, pen, read))
        self.assertLessEqual(len(wrong), 1, wrong)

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

    def test_closeups_cannot_grow_a_page_for_ever(self):
        img = made.photo('ship3'); page, _ = scan_photo(img); h, w = img.shape[:2]
        with patch.object(scan, 'LARGEST', page.columns * page.rows - 1), self.assertRaises(ScanError) as e: add_closeup(page, img[h // 2 - 100:, w // 2 - 200:])
        self.assertEqual(str(e.exception), TOO_WIDE)

    def test_closeup_repairs_a_blurry_corner(self):
        img = made.photo('ship3'); h, w = img.shape[:2]; bad = made.blur_corner(img)
        page, before = scan_photo(bad)
        whole, _ = add_closeup(page, img[h // 2 - 100:, w // 2 - 200:])
        after = score(None, made.answer('ship3')['blocks'], lambda _: read_page(whole))
        self.assertTrue(before['blurry']); self.assertGreaterEqual(after['right'], after['total'] - 3, after)


if __name__ == '__main__': unittest.main()
