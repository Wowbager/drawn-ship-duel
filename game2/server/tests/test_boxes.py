import json
import os
import re
import unittest

import numpy as np

from scanner import boxes, hull, shapes
from scanner.pens import FORMS, Sheet, spin, strokes
from tests import made

HERE = os.path.dirname(os.path.abspath(__file__))


def ink_of(ship, seed=1):
    img = made.draw(ship, seed, grid=0, square=shapes.S)
    return (1 - img[..., 2].astype(np.float32) / 255)


class BoxesTest(unittest.TestCase):
    def test_the_same_symbols_as_the_game(self):
        path = os.path.join(HERE, '..', '..', 'src', 'core', 'ship', 'design.ts')
        if not os.path.exists(path): self.skipTest('the game is not here')
        with open(path) as f: text = f.read()
        self.assertEqual(re.findall(r"'(\w+)'", re.search(r'SYMBOLS = \[(.*?)\]', text, re.S)[1]), [*shapes.SYMBOLS, 'empty'])      # 'empty' is a box with nothing to read
        mine = {symbol: list(shapes.SHAPES[shape]) for symbol, shape in shapes.SHAPE_OF.items()}
        theirs = {m[0]: re.findall(r"'([01]+)'", m[1]) for m in re.findall(r"(\w+): (\['[01', ]+\])", re.search(r'SHAPES[^=]*= \{(.*?)\};', text, re.S)[1])}
        self.assertEqual(mine, theirs)

    def test_pack_prefers_the_best_that_fits(self):
        rects = [(0, 0, 2, 2), (0, 0, 1, 2), (1, 0, 1, 2), (5, 5, 1, 1)]
        self.assertEqual(sorted(boxes.pack(rects, [3, 1, 1, .5])), [0, 3])
        self.assertEqual(sorted(boxes.pack(rects, [1.5, 1, 1, .5])), [1, 2, 3])

    def test_shapes_only_overlap_where_they_have_squares(self):
        plus = (0, 0, 3, 3, 'plus')
        self.assertFalse(shapes.overlap(plus, (0, 0, 1, 1)))
        self.assertTrue(shapes.overlap(plus, (1, 0, 1, 1)))
        self.assertEqual(shapes.as_box(made.block('antimatter', 1, 2, 3, 3)), (1, 2, 3, 3, 'plus'))
        self.assertEqual(len(shapes.as_box(made.block('antimatter', 1, 2, 2, 2))), 4)

    def test_notches(self):
        for side in ('left', 'right', None):
            for symbol, w, h in (('cannon', 2, 3), ('rocket', 1, 2), ('laser', 1, 3)):
                b = made.block(symbol, 0, 0, w, h, side)
                found = hull.notch(hull.thicken(ink_of(dict(hull=[], blocks=[b]))), {**b, 'x': 2, 'y': 2})
                self.assertEqual(found, side, (symbol, side))

    def test_a_neighbour_is_not_a_notch(self):
        long, short = made.block('rocket', 0, 0, 1, 3), made.block('rocket', 1, 2, 1, 2)
        places = [{**b, 'x': b['x'] + 2, 'y': b['y'] + 2} for b in (long, short)]
        for seed in range(6):
            dark = hull.thicken(ink_of(dict(hull=[], blocks=[long, short]), seed))
            self.assertEqual([hull.notch(dark, b, places) for b in places], [None, None])

    def test_hull_around_blocks_and_not_around_doodles(self):
        ship = dict(hull=[[[-1, -2], [3, -2], [4, 5], [-2, 5]], [[7, 0], [9, 0], [9, 2], [7, 2]]], blocks=[made.block('tank', 0, 0, 2, 2)])
        out = hull.find_hull(ink_of(ship), [made.block('tank', 4, 4, 2, 2)])
        self.assertEqual(len(out), 1)
        xs, ys = [p[0] for p in out[0]], [p[1] for p in out[0]]
        for got, want in zip((min(xs), max(xs), min(ys), max(ys)), (2, 8, 2, 9)): self.assertAlmostEqual(got, want, delta=.35)

    def test_made_up_drawings_cover_everything(self):
        rnd = np.random.default_rng(4)
        for form in FORMS[1:-1]:
            for tall in (.5, 1, 4):
                pts = np.array([p for line in strokes(form, rnd, tall) for p in line])
                self.assertTrue((pts > -.25).all() and (pts < 1.25).all(), form)
        self.assertEqual({b[0] for _ in range(12) for b in Sheet(rnd).boxes}, set(FORMS))
        up = [[(.5, .9), (.5, .1)]]
        self.assertTrue(np.allclose(spin(up, 1), [[(.1, .5), (.9, .5)]]))
        with open(os.path.join(HERE, 'answers', 'game-symbols.json')) as f: self.assertEqual({k.split()[0] for k in json.load(f)}, set(shapes.SYMBOLS))


class SizesTest(unittest.TestCase):
    def test_the_same_sizes_as_in_the_game(self):
        # tests/core/sizes.test.ts holds the game to the same file: every symbol in 1x1, 2x1 ... 9x9.
        with open(os.path.join(os.path.dirname(__file__), 'answers', 'fits.json')) as f: game = json.load(f)
        self.assertEqual(set(game), set(shapes.SYMBOLS)); self.assertEqual({s: "".join("1" if shapes.fits(s, i % 9 + 1, i // 9 + 1) else "0" for i in range(81)) for s in game}, game)


if __name__ == '__main__': unittest.main()
