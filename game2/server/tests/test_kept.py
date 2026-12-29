"""Kept scans, and the report that finds the scanner's mistakes in them."""
import json
import os
import tempfile
import unittest

import numpy as np

import report
import settings
from kept import Kept, scans_in
from scanner.photo import pack
from scanner.scan import SURE, scan_photo
from tests import made

box = lambda symbol, x, y, w, h, sure=.95, **more: dict(symbol=symbol, x=x, y=y, w=w, h=h, sure=sure, guesses=[symbol], **more)
reading = lambda *blocks, **more: {'blocks': list(blocks), 'unread': [], 'blank': [], 'sureLimit': .8, **more}


class KeptTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup); self.folder = os.path.join(folder.name, 'scans')

    def test_every_kind_of_difference(self):
        read = reading(box('tank', 0, 0, 2, 2), box('armour', 4, 0, 1, 1, .5), box('cannon', 6, 0, 1, 2), box('tank', 0, 4, 1, 1), box('tank', 1, 4, 1, 1), box('reactor', 4, 4, 2, 1), box('engine', 8, 8, 1, 1), box('laser', 0, 8, 1, 3), box('reactor', 12, 0, 1, 1), unread=[dict(x=10, y=10, w=1, h=1)])
        read['blocks'].append(box('tank', 14, 0, 2, 2))
        real = [box('reactor', 0, 0, 2, 2), box('area', 4, 0, 1, 1), box('cannon', 6, 0, 1, 2, side='left'), box('engine', 0, 4, 2, 1), box('tank', 4, 4, 1, 1), box('tank', 5, 4, 1, 1), box('laser', 0, 8, 1, 4), box('armour', 10, 10, 1, 1), box('reactor', 12, 0, 1, 1), box('tank', 14, 0, 2, 2)]
        got = {(d['kind'], d['read'][0]['symbol'] if d['read'] else None): d['asked'] for d in report.differences(read, real)}
        self.assertEqual(got, {('symbol', 'tank'): False, ('symbol', 'armour'): True, ('direction', 'cannon'): False, ('two for one', 'tank'): False, ('one for two', 'reactor'): False, ('nothing', 'engine'): False, ('size', 'laser'): False, ('missed', None): True})
        self.assertEqual(report.differences(read, read['blocks']), [])
        self.assertEqual(report.differences(reading(box('cannon', 0, 0, 1, 2)), [box('cannon', 0, 0, 1, 2, side='left', slant=True)]), [], 'half to a side can only be set on the screen')

    def test_a_doubt_counts_as_asked(self):
        read = reading(box('tank', 0, 0, 2, 1), doubts=[{'now': [dict(x=0, y=0, w=2, h=1)], 'or': []}])
        self.assertEqual([d['asked'] for d in report.differences(read, [box('engine', 0, 0, 1, 1), box('engine', 1, 0, 1, 1)])], [True])

    def test_a_kept_page_is_read_the_same_again(self):
        page, result = scan_photo(made.photo('ship2')); kept = Kept(self.folder, 100); name = kept.new()
        kept.reading(name, 'abcd', pack(page), {**result, 'sureLimit': SURE})
        self.assertIsNone(report.load(self.folder, name), 'the player has not finished it')
        blocks = [dict(b) for b in result['blocks']]; blocks[0]['symbol'] = 'reloader' if blocks[0]['symbol'] != 'reloader' else 'tank'
        kept.result(name, 'abcd', blocks, [])
        r = report.collect(self.folder, True)
        self.assertEqual([d['kind'] for d in r['wrong']], ['symbol']); self.assertLessEqual(len(r['now']), 3)
        # What someone checked later counts more than what the player made, and what nobody could read counts for nothing.
        now = [dict(b) for b in result['blocks']]; now[1]['unclear'] = True; now[1]['symbol'] = 'reloader' if now[1]['symbol'] != 'reloader' else 'tank'
        with open(os.path.join(self.folder, name, report.CHECKED), 'w') as f: json.dump(dict(version='abcd', blocks=now), f)
        self.assertEqual(report.collect(self.folder)['wrong'], []); os.remove(os.path.join(self.folder, name, report.CHECKED))
        self.assertIn('data:image/jpeg', report.page(self.folder, r)); self.assertIn('was really', '\n'.join(report.summary(r)))

    def test_the_oldest_go_when_the_room_is_used_up(self):
        kept = Kept(self.folder, 1); names = [f'20260101-00000{i}-0000000{i}' for i in range(4)]
        os.makedirs(os.path.join(self.folder, 'mine')); open(os.path.join(self.folder, 'report.html'), 'w').close()
        for n in names: kept.photo(n, b'x' * 400_000)
        self.assertEqual(scans_in(self.folder), names[2:]); self.assertTrue(os.path.isdir(os.path.join(self.folder, 'mine')), 'only scans are ever deleted')
        kept.photo('20260102-000000-00000000', b'x' * 3_000_000); self.assertEqual(scans_in(self.folder), ['20260102-000000-00000000'], 'the newest always stays')

    def test_without_a_limit_nothing_ever_goes(self):
        kept = Kept(self.folder, 0); names = [f'20260101-00000{i}-0000000{i}' for i in range(4)]
        for n in names: kept.photo(n, b'x' * 400_000)
        self.assertEqual(scans_in(self.folder), names)

    def test_only_a_computer_that_says_so_keeps_scans(self):
        self.assertFalse(settings.read([], {}).keep_scans)
        path = self.folder + '.env'; self.assertEqual(settings.local(path), {})
        with open(path, 'w') as f: f.write('# this one\n\nSHIPS_KEEP_SCANS=1\nSHIPS_KEPT_MB = 0\n')
        here = settings.read([], settings.local(path)); self.assertTrue(here.keep_scans); self.assertEqual(here.kept_mb, 0)

    def test_nothing_is_kept_when_it_is_off_and_a_full_disk_stops_nobody(self):
        off = Kept(self.folder, 1, False); self.assertIsNone(off.new()); off.photo(off.new(), b'x'); self.assertFalse(os.path.exists(self.folder))
        with open(self.folder, 'w') as f: f.write('in the way')
        import contextlib, io
        with contextlib.redirect_stderr(io.StringIO()) as said: Kept(self.folder, 1).photo('20260101-000000-00000000', b'x')
        self.assertIn('could not be kept', said.getvalue())


if __name__ == '__main__': unittest.main()
