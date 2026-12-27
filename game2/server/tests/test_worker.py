import os
import threading
import time
import unittest

from scanner.errors import ScanError
from worker import Busy, Failed, Worker


def slow(seconds): time.sleep(seconds); return seconds
def wrong(text): raise ScanError(text)
def crash(): os._exit(3)
def broken(): raise MemoryError


class WorkerTest(unittest.TestCase):
    def setUp(self): self.w = Worker(2, 3); self.addCleanup(self.w.close)

    def test_goes_on_after_anything(self):
        self.assertEqual(self.w.run(slow, 0), 0)
        with self.assertRaises(ScanError) as e: self.w.run(wrong, 'No ship here.')
        self.assertEqual(str(e.exception), 'No ship here.')
        for bad, args in ((crash, ()), (slow, (60,)), (broken, ())):
            start = time.time()
            with self.assertRaises(Failed): self.w.run(bad, *args)
            self.assertLess(time.time() - start, 6); self.assertEqual(self.w.run(slow, 0), 0)

    def test_first_come_first_served(self):
        done, late = [], []
        def go(i):
            try: self.w.run(slow, .4); done.append(i)
            except Busy: late.append(i)
        self.w.run(slow, 0); threads = [threading.Thread(target=go, args=(i,)) for i in range(5)]
        for t in threads: t.start(); time.sleep(.05)
        for t in threads: t.join()
        self.assertEqual((done, late), ([0, 1, 2], [3, 4]))

    def test_closing(self):
        self.w.run(slow, 0); out = []; process = self.w.process
        def go():
            try: self.w.run(slow, 60)
            except Busy: out.append(1)
        threads = [threading.Thread(target=go) for _ in range(3)]
        for t in threads: t.start()
        time.sleep(.3); start = time.time(); self.w.close()
        for t in threads: t.join()
        process.join(2)
        self.assertLess(time.time() - start, 2); self.assertEqual(len(out), 3); self.assertFalse(process.is_alive())
        with self.assertRaises(Busy): self.w.run(slow, 0)


if __name__ == '__main__': unittest.main()
