"""What someone who asks too much gets, and that others don't notice."""
import contextlib
import http.client
import socket
import threading
import time
import unittest

import connection
import guard
from tests import made
from tests.test_api import Caller, jpeg, serve


class LimitsTest(unittest.TestCase):
    def test_one_photo_at_a_time_for_each(self):
        port, stop = serve(proxy='127.0.0.1'); self.addCleanup(stop); photo = jpeg(made.photo('ship3')); codes, late = [], []
        threads = [threading.Thread(target=lambda: codes.append(Caller(port).photo('/api/scans', photo, {'x-forwarded-for': '1.1.1.1'}))) for _ in range(3)]
        for t in threads: t.start()
        time.sleep(.6)
        self.assertEqual(Caller(port).photo('/api/scans', photo, {'x-forwarded-for': '2.2.2.2'})[0], 200)
        for t in threads: t.join()
        self.assertEqual(sorted(c for c, _ in codes), [200, 429, 429])
        self.assertTrue(all('last photo' in a['detail'] for c, a in codes if c == 429))

    def test_held_uploads(self):
        port, stop = serve(proxy='127.0.0.1'); self.addCleanup(stop); held = []
        def hold(who):
            s = socket.create_connection(('127.0.0.1', port), timeout=20); held.append(s)
            s.sendall(f'POST /api/scans HTTP/1.1\r\nHost: x\r\nX-Forwarded-For: {who}\r\nContent-Length: 14000000\r\n\r\n'.encode())
            with contextlib.suppress(OSError):
                for _ in range(200): s.sendall(b'x' * 65536)
            return s
        try:
            for _ in range(3): hold('1.1.1.1')
            time.sleep(.3)
            # A fourth is told so before anything is kept.
            s = hold('1.1.1.1'); s.sendall(b'x' * (14000000 - 200 * 65536)); self.assertIn(b' 429 ', s.recv(200))
            self.assertEqual(Caller(port).photo('/api/scans', b'nonsense', {'x-forwarded-for': '2.2.2.2'})[0], 422)
            for i in range(3, 9): hold(f'1.1.1.{i}')
            time.sleep(.5)
            status, answer = Caller(port).photo('/api/scans', b'x' * 9_000_000, {'x-forwarded-for': '3.3.3.3'}); self.assertEqual(status, 503, answer)
            self.assertEqual(Caller(port)('GET', '/api/info')[0], 200)
        finally:
            for s in held: s.close()
        time.sleep(.5)
        self.assertEqual(Caller(port).photo('/api/scans', b'x' * 9_000_000, {'x-forwarded-for': '3.3.3.3'})[0], 422)

    def test_slow_refused_uploads_do_not_hold_connections(self):
        port, stop = serve(proxy='127.0.0.1'); self.addCleanup(stop); held = []
        try:
            for _ in range(40):
                s = socket.create_connection(('127.0.0.1', port), timeout=5); held.append(s)
                s.sendall(b'POST /api/scans HTTP/1.1\r\nHost: x\r\nX-Forwarded-For: 1.1.1.1\r\nContent-Length: 1000000\r\n\r\nx')
            time.sleep(1); cut = 0
            for s in held:
                s.settimeout(.02)
                with contextlib.suppress(TimeoutError): cut += b' 429 ' in s.recv(200)
            # Three are received, a few more read to the end, and all others are gone at once.
            self.assertEqual(cut, 40 - guard.UPLOADS - guard.DRAINED)
        finally:
            for s in held: s.close()

    def test_silent_connections(self):
        was, connection.SECONDS = connection.SECONDS, 1.5; self.addCleanup(setattr, connection, 'SECONDS', was)
        port, stop = serve(each=20); self.addCleanup(stop); quiet = []
        for i in range(60):
            s = socket.create_connection(('127.0.0.1', port), timeout=5); quiet.append(s)
            if i % 2:
                with contextlib.suppress(OSError): s.sendall(b'GET / HTTP/1.1\r\nX-A: ')
        time.sleep(2.2)
        # A few bytes now and then don't help, and neither does a first real request.
        s = socket.create_connection(('127.0.0.1', port), timeout=5); s.sendall(b'GET /api/info HTTP/1.1\r\nHost: x\r\n\r\nGET /'); self.assertIn(b'200 OK', s.recv(4000))
        with self.assertRaises(OSError):
            for _ in range(40): time.sleep(.1); s.sendall(b'a')
        self.assertEqual(Caller(port)('GET', '/api/info')[0], 200)
        for s in quiet: s.close()

    def test_stopping_with_photos_waiting(self):
        port, stop = serve(proxy='127.0.0.1'); photo = jpeg(made.photo('ship3')); codes = []
        def send(i):
            try: codes.append(Caller(port).photo('/api/scans', photo, {'x-forwarded-for': f'1.2.3.{i}'})[0])
            except (OSError, http.client.HTTPException): codes.append(0)
        threads = [threading.Thread(target=send, args=(i,)) for i in range(8)]
        for t in threads: t.start()
        time.sleep(1.5); start = time.time(); stop(); self.assertLess(time.time() - start, 6)
        for t in threads: t.join(5)
        self.assertEqual(len(codes), 8)

    def test_one_player_at_a_time_and_others_go_on(self):
        port, stop = serve(proxy='127.0.0.1'); self.addCleanup(stop)
        call = Caller(port); photo = jpeg(made.photo('ship2'))
        results = []
        def send(who): results.append((who, Caller(port).photo('/api/scans', photo, {'x-forwarded-for': who})[0]))
        threads = [threading.Thread(target=send, args=(f'1.2.3.{i}',)) for i in range(16)]
        for t in threads: t.start()
        time.sleep(.5)
        slowest = 0
        for _ in range(20):
            start = time.time(); self.assertEqual(call('GET', '/api/info')[0], 200); slowest = max(slowest, time.time() - start); time.sleep(.05)
        self.assertLess(slowest, 1)
        for t in threads: t.join()
        codes = [c for _, c in results]
        self.assertEqual(set(codes), {200, 503}); self.assertGreaterEqual(codes.count(503), 1)

    def test_too_many_photos(self):
        port, stop = serve(proxy='127.0.0.1', scans_per_minute=1); self.addCleanup(stop)
        call = Caller(port)
        # Someone can't get around the limit by claiming to be someone else: only the last address comes from the proxy.
        codes = [call.photo('/api/scans', b'nonsense', {'x-forwarded-for': f'9.9.9.{i}, 5.5.5.5'})[0] for i in range(14)]
        self.assertEqual(codes, [422] * 12 + [429] * 2)
        self.assertEqual(call.photo('/api/scans', b'nonsense', {'x-forwarded-for': '6.6.6.6'})[0], 422)
        codes = [call.photo('/api/scans', b'nonsense', {'x-forwarded-for': f'2001:db8::{i}'})[0] for i in range(14)]
        self.assertEqual(codes[-1], 429)


if __name__ == '__main__': unittest.main()
