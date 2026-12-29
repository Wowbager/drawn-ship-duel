"""Real drawings kept on this computer. Left out where there are none."""
import unittest

from scanner.scan import hull_around, read_page
from tests import real
from tests.outlines import crossings, judge
from tests.score import score

ALL = real.checked()


@unittest.skipUnless(ALL, 'no checked scans on this computer')
class RealTest(unittest.TestCase):
    def test_outlines(self):
        for name, c in ALL.items():
            page = real.page(name, c['version'])
            if page is None or 'hull' not in c: continue
            hull = hull_around(page, c['blocks']); r = judge(hull, c['hull'], c['blocks'])
            with self.subTest(name): self.assertLess(r['far'], .4, r); self.assertLess(r['mean'], .05, r); self.assertLess(r['crooked'], .05, r); self.assertEqual(crossings(hull), 0)

    def test_blocks(self):
        right = total = silent = 0
        for name, c in ALL.items():
            page = real.page(name, c['version'])
            if page is None: continue
            r = score(None, real.key(c), lambda _: read_page(page)); right += r['right']; total += r['total']; silent += r['silent']
        self.assertGreaterEqual(right / total, .95, (right, total)); self.assertLessEqual(silent / total, .015, (silent, total))


if __name__ == '__main__': unittest.main()
