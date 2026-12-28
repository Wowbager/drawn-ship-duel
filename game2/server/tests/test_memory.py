import unittest

import settings
from memory import Gone, Memory, Pace


class Clock:
    now = 0.0
    def __call__(self): return self.now


class MemoryTest(unittest.TestCase):
    def setUp(self): self.clock = Clock()

    def test_forgets_after_a_while_but_not_what_is_used(self):
        m = Memory(10, 5, 1000, self.clock)
        a, b = m.add('a', 1, 'me'), m.add('b', 1, 'me')
        self.clock.now = 8; self.assertEqual(m.get(a), 'a')
        self.clock.now = 12
        self.assertEqual(m.get(a), 'a')
        with self.assertRaises(Gone): m.get(b)
        self.assertEqual(m.used, 1)

    def test_nothing_outlives_the_longest_time(self):
        m = Memory(10, 5, 1000, self.clock, longest=25)
        a = m.add('a', 1, 'me')
        for t in (8, 16, 24): self.clock.now = t; self.assertEqual(m.get(a), 'a')
        m.replace(a, 'newer', 2)
        self.clock.now = 26
        with self.assertRaises(Gone): m.get(a)
        self.assertEqual(m.used, 0)

    def test_forgets_without_being_used(self):
        m, p = Memory(10, 5, 1000, self.clock, longest=15), Pace(6, 3, self.clock)
        a, b = m.add('a', 1, 'me'), m.add('b', 1, 'me'); p.allows('me')
        self.clock.now = 9; m.get(a); m.get(b); m.tidy(); p.tidy()
        self.assertEqual((len(m.items), len(p.seen)), (2, 1))
        self.clock.now = 31; m.tidy(); p.tidy()
        self.assertEqual((len(m.items), m.used, len(p.seen)), (0, 0, 0))

    def test_one_player_cannot_push_out_another(self):
        m = Memory(100, 3, 1000, self.clock)
        yours = m.add('yours', 1, 'you')
        mine = [m.add(i, 1, 'me') for i in range(10)]
        self.assertEqual(m.get(yours), 'yours')
        self.assertEqual([k in m.items for k in mine], [False] * 7 + [True] * 3)

    def test_never_uses_more_room_than_given(self):
        m = Memory(100, 100, 50, self.clock)
        keys = [m.add(i, 20, str(i)) for i in range(6)]
        self.assertLessEqual(m.used, 50)
        self.assertEqual(m.get(keys[-1]), 5)
        m.replace(keys[-1], 'more', 45); self.assertEqual((m.get(keys[-1]), m.used), ('more', 45))

    def test_ids_cannot_be_guessed(self):
        m = Memory(100, 1000, 10**6, self.clock)
        keys = {m.add(0, 1, 'me') for _ in range(500)}
        self.assertEqual(len(keys), 500)
        self.assertTrue(all(len(k) >= 22 for k in keys))
        for bad in ('', 'x', '../../etc/passwd'):
            with self.assertRaises(Gone): m.get(bad)
            with self.assertRaises(Gone): m.replace(bad, 1, 1)

    def test_pace(self):
        p = Pace(6, 3, self.clock)
        self.assertEqual([p.allows('me') for _ in range(5)], [True] * 3 + [False] * 2)
        self.assertTrue(p.allows('you'))
        self.clock.now = 11; self.assertEqual([p.allows('me'), p.allows('me')], [True, False])
        self.clock.now = 1000; self.assertEqual(sum(p.allows('me') for _ in range(9)), 3)


class SettingsTest(unittest.TestCase):
    def test_flags_win_over_the_environment(self):
        env = {'SHIPS_PORT': '9000', 'SHIPS_PLAIN': '1', 'SHIPS_PUBLIC_URL': 'https://ships.example.org/'}
        s = settings.read(['--port', '9100'], env)
        self.assertEqual((s.port, s.plain, s.public_url, s.self_signed), (9100, True, 'https://ships.example.org', False))
        self.assertEqual(settings.read([], {}).port, 8600)
        self.assertFalse(settings.read(['--no-plain'], env).plain)


if __name__ == '__main__': unittest.main()
