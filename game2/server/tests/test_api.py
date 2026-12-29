"""Talks to a real server over the network, also like someone who means harm."""
import http.client
import json
import os
import socket
import tempfile
import threading
import time
import unittest
from types import SimpleNamespace
from unittest import mock

import cv2
import numpy as np
import uvicorn

import network
from app import create_app
from connection import Server, protocol
from settings import Settings
from tests import made


def serve(**how):
    folder = tempfile.TemporaryDirectory()
    with open(os.path.join(folder.name, 'index.html'), 'w') as f: f.write('<!DOCTYPE html>the game')
    os.mkdir(os.path.join(folder.name, 'assets'))
    with open(os.path.join(folder.name, 'assets', 'a.js'), 'w') as f: f.write('1')
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proxy, nets = how.pop('proxy', ''), how.pop('addresses', None)
    connections = protocol(how.pop('each', None))
    server = Server(uvicorn.Config(create_app(Settings(**{'dist': folder.name, 'data': os.path.join(folder.name, 'data'), 'plain': True, **how}), 'https://ships.example.org', nets), host='127.0.0.1', port=port, log_level='warning', access_log=False, proxy_headers=bool(proxy), forwarded_allow_ips=proxy or None, http=connections, timeout_graceful_shutdown=2))
    thread = threading.Thread(target=server.run, daemon=True); thread.start()
    while not server.started: time.sleep(.02)
    def stop(): server.should_exit = True; thread.join(10); folder.cleanup()
    return port, stop


def until(true, seconds=20):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        try:
            if true(): return
        except OSError: pass
        time.sleep(.1)
    raise AssertionError('it never happened')


class Caller:
    def __init__(self, port): self.port, self.who = port, None

    def __call__(self, method, path, body=None, headers=None):
        """(status, answer). JSON is unpacked."""
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=100)
        if isinstance(body, (dict, list)): body = json.dumps(body); headers = {'content-type': 'application/json', **(headers or {})}
        c.request(method, path, body, {**({'x-forwarded-for': self.who} if self.who else {}), **(headers or {})})
        r = c.getresponse(); data = r.read(); self.headers = {k.lower(): v for k, v in r.getheaders()}
        c.close()
        return r.status, json.loads(data) if 'json' in self.headers.get('content-type', '') else data

    def photo(self, path, data, headers=None, field='photo'):
        edge = 'xxedgexx'
        body = f'--{edge}\r\nContent-Disposition: form-data; name="{field}"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'.encode() + data + f'\r\n--{edge}--\r\n'.encode()
        return self('POST', path, body, {'content-type': f'multipart/form-data; boundary={edge}', **(headers or {})})


class NetworksTest(unittest.TestCase):
    def test_each_caller_gets_the_address_they_came_by(self):
        nets = {'local': 'https://20.0.0.5:8600', 'tailscale': 'https://100.88.1.2:8600'}
        port, stop = serve(addresses=nets); self.addCleanup(stop); call = Caller(port)
        for host, url in (('100.88.1.2:8600', nets['tailscale']), ('20.0.0.5:8600', nets['local']), ('localhost:8601', 'https://ships.example.org'), ('evil.example', 'https://ships.example.org')):
            info = call('GET', '/api/info', headers={'host': host})[1]
            self.assertEqual((info['publicUrl'], info['addresses']), (url, nets), host)
            self.assertTrue(call('POST', '/api/handoffs', headers={'host': host})[1]['url'].startswith(url + '/scan.html#'), host)

    def test_local_comes_before_tailscale(self):
        both = SimpleNamespace(stdout='100.88.1.2 172.17.0.1 20.0.0.5 fd00::1')
        with mock.patch('network.subprocess.run', return_value=both), mock.patch('network.socket.socket') as s:
            s.return_value.__enter__.return_value.getsockname.return_value = ('20.0.0.5', 1)
            own = network.own_addresses()
        self.assertEqual(own, ['20.0.0.5', '172.17.0.1', '100.88.1.2'])
        self.assertEqual(network.addresses(own, '0.0.0.0', 8600), {'local': 'https://20.0.0.5:8600', 'tailscale': 'https://100.88.1.2:8600'})
        self.assertEqual(network.addresses(own, '100.88.1.2', 8600), {'tailscale': 'https://100.88.1.2:8600'})


jpeg = lambda img: cv2.imencode('.jpg', img)[1].tobytes()


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        port, stop = serve(proxy='127.0.0.1'); cls.addClassCleanup(stop); cls.call = Caller(port); cls.port = port
        cls.status, cls.scan = cls.call.photo('/api/scans', jpeg(made.photo('ship2')))
        cls.assertEqual(cls(), cls.status, 200, cls.scan)

    def runTest(self): pass
    def setUp(self): self.call.who = f'7.7.7.{sum(self.id().encode()) % 250}'      # each test has limits of its own

    def path(self, rest='', version=None): return f"/api/scans/{self.scan['id']}{rest}?v={version or self.scan['version']}"

    def test_info_and_game(self):
        self.assertEqual(self.call('GET', '/api/info'), (200, {'scanner': True, 'publicUrl': 'https://ships.example.org', 'selfSigned': False, 'keeps': False, 'bugDays': 180, 'addresses': {}}))
        self.assertEqual(self.call('GET', '/'), (200, b'<!DOCTYPE html>the game')); self.assertEqual(self.call.headers['cache-control'], 'no-cache')
        self.assertEqual(self.call('GET', '/assets/a.js')[0], 200); self.assertIn('immutable', self.call.headers['cache-control'])
        for p in ('/api/nothing', '/api/', '/docs', '/openapi.json', '/../settings.py', '/%2e%2e/%2e%2e/etc/passwd', '/assets/..%2f..%2fapp.py'): self.assertEqual(self.call('GET', p)[0], 404, p)

    def test_pages_may_only_use_what_is_ours(self):
        for path in ('/', '/api/info', '/assets/a.js', '/nothing'):
            self.call('GET', path); rules = self.call.headers['content-security-policy']
            for rule in ("default-src 'self'", "script-src 'self';", "frame-ancestors 'none'", "object-src 'none'"): self.assertIn(rule, rules, path)

    def test_scan(self):
        s = self.scan
        self.assertEqual(set(s), {'id', 'version', 'columns', 'rows', 'blocks', 'doubts', 'unread', 'blank', 'blurry', 'small', 'sureLimit', 'scale', 'maybe'})
        self.assertGreater(len(s['blocks']), 15)
        for b in s['blocks']:
            self.assertLessEqual(set(b), {'x', 'y', 'w', 'h', 'symbol', 'side', 'sure', 'guesses'})
            self.assertTrue(b['x'] + b['w'] <= s['columns'] and b['y'] + b['h'] <= s['rows'] and b['guesses'][0] == b['symbol'])
        status, picture = self.call('GET', self.path('/page.jpg'))
        self.assertEqual(status, 200); self.assertEqual(self.call.headers['cache-control'], 'no-store')
        self.assertEqual(cv2.imdecode(np.frombuffer(picture, np.uint8), 1).shape[:2], (s['rows'] * 32, s['columns'] * 32))

    def test_the_size_of_the_squares(self):
        for bad in ({}, {'scale': 3}, {'scale': '2'}, {'scale': 0}, []): self.assertEqual(self.call('POST', self.path('/squares'), bad)[0], 400, bad)
        status, same = self.call('POST', self.path('/squares'), {'scale': 1})
        self.assertEqual((status, same['scale'], same['columns']), (200, 1, self.scan['columns'])); self.assertNotEqual(same['version'], self.scan['version'])
        self.assertEqual(self.call('POST', self.path('/squares', 'old'), {'scale': 1})[0], 409)

    def test_hull(self):
        blocks = [{k: b[k] for k in ('x', 'y', 'w', 'h', 'symbol')} for b in self.scan['blocks']]
        status, answer = self.call('POST', self.path('/hull'), {'blocks': blocks})
        self.assertEqual(status, 200); self.assertEqual(len(answer['hull']), 1); self.assertGreater(len(answer['hull'][0]), 8)
        b = blocks[0]
        for bad in ([], [{**b, 'symbol': 'bomb'}], [b, b], [{**b, 'x': -1}], [{**b, 'x': 399}], [{**b, 'w': 0}], [{**b, 'w': 1.5}], [{**b, 'w': '2'}], [{**b, 'w': 10**30}], [{**b, 'x': True}], [None], 'x', [b] * 501, {'x': 1}):
            self.assertEqual(self.call('POST', self.path('/hull'), {'blocks': bad})[0], 400, str(bad)[:80])

    def test_tap(self):
        b = self.scan['blocks'][5]; others = [{k: o[k] for k in ('x', 'y', 'w', 'h', 'symbol')} for o in self.scan['blocks'] if o is not b]
        status, found = self.call('POST', self.path('/box'), {'x': b['x'] + .5, 'y': b['y'] + .5, 'taken': others})
        self.assertEqual(status, 200)
        self.assertEqual([found[k] for k in 'xywh'], [b[k] for k in 'xywh']); self.assertIn(b['symbol'], found['guesses'])
        for bad in ({'x': 1}, {'x': -1, 'y': 1}, {'x': 1e9, 'y': 1}, {'x': None, 'y': 1}, {'x': 1, 'y': 1, 'taken': [{}]}, {'x': 1, 'y': 1, 'taken': 3}, [], {}): self.assertEqual(self.call('POST', self.path('/box'), bad)[0], 400, bad)
        for raw in (b'{"x": NaN, "y": 1}', b'{"x": Infinity, "y": 1}', b'{', b'', b'[' * 100_000, b'\xff\xfe'): self.assertEqual(self.call('POST', self.path('/box'), raw, {'content-type': 'application/json'})[0], 400, raw[:20])

    def test_boxes_are_read_again(self):
        b = next(b for b in self.scan['blocks'] if b['w'] * b['h'] > 1); others = [{k: o[k] for k in ('x', 'y', 'w', 'h', 'symbol')} for o in self.scan['blocks'] if o is not b]
        whole = {k: b[k] for k in 'xywh'}; status, answer = self.call('POST', self.path('/boxes'), {'boxes': [whole], 'taken': others})
        self.assertEqual(status, 200); self.assertEqual({k: answer['boxes'][0][k] for k in ('x', 'y', 'w', 'h', 'symbol')}, {**whole, 'symbol': b['symbol']})
        halves = [{**whole, 'w': 1}, {**whole, 'x': b['x'] + 1, 'w': b['w'] - 1}] if b['w'] > 1 else [{**whole, 'h': 1}, {**whole, 'y': b['y'] + 1, 'h': b['h'] - 1}]
        status, answer = self.call('POST', self.path('/boxes'), {'boxes': halves, 'taken': others})
        self.assertEqual(status, 200); self.assertEqual([{k: o[k] for k in 'xywh'} for o in answer['boxes']], halves); self.assertTrue(all(o['guesses'][0] == o['symbol'] for o in answer['boxes']))
        for bad in ({'boxes': []}, {'boxes': [whole, whole]}, {'boxes': [whole], 'taken': [whole]}, {'boxes': [{**whole, 'x': 399}]}, {}): self.assertEqual(self.call('POST', self.path('/boxes'), bad)[0], 400, bad)

    def test_bad_results(self):
        b = {k: self.scan['blocks'][0][k] for k in ('x', 'y', 'w', 'h', 'symbol')}
        for bad in ({}, {'blocks': []}, {'blocks': [b, b]}, {'blocks': [{**b, 'side': 'up'}]}, {'blocks': [b], 'hull': [[[1, 2, 3]]]}, {'blocks': [b], 'hull': 'x'}): self.assertEqual(self.call('PUT', self.path('/result'), bad)[0], 400, bad)

    def test_turn_four_times(self):
        _, s = self.call.photo('/api/scans', jpeg(made.photo('ship2')), {'x-forwarded-for': '8.8.8.8'})
        first = s
        for _ in range(4):
            status, after = self.call('POST', f"/api/scans/{s['id']}/turn?v={s['version']}"); self.assertIn(status, (200, 422))
            if status == 422: return                      # an unreadable turn leaves the scan as it was
            self.assertEqual((after['columns'], after['rows'], after['id']), (s['rows'], s['columns'], s['id'])); self.assertNotEqual(after['version'], s['version'])
            s = after
        same = sum(any(all(a[k] == b[k] for k in ('x', 'y', 'w', 'h', 'symbol')) for b in s['blocks']) for a in first['blocks'])
        self.assertGreaterEqual(same, len(first['blocks']) - 1)

    def test_strangers_see_nothing(self):
        for key in ('x', 'A' * 22, '..', '%00', self.scan['id'][:-1], self.scan['id'] + 'a', self.scan['id'].swapcase()):
            for method, rest, body in (('GET', '/page.jpg', None), ('POST', '/turn', None), ('POST', '/hull', {'blocks': [dict(x=1, y=1, w=1, h=1)]}), ('POST', '/box', {'x': 1, 'y': 1})):
                status, answer = self.call(method, f"/api/scans/{key}{rest}?v={self.scan['version']}", body); self.assertIn(status, (404, 405)); self.assertNotIn(self.scan['id'], str(answer))
            self.assertEqual(self.call('GET', f'/api/handoffs/{key}')[0], 404); self.assertEqual(self.call('PUT', f'/api/handoffs/{key}', {'ship': {}})[0], 404)
        for p in ('/api/scans', '/api/scans/', '/api/handoffs', f"/api/scans/{self.scan['id']}"): self.assertIn(self.call('GET', p)[0], (404, 405))

    def test_bad_uploads(self):
        for data in (b'', b'nonsense', b'\xff\xd8' + b'\0' * 1000):
            status, answer = self.call.photo('/api/scans', data); self.assertIn(status, (400, 422)); self.assertIsInstance(answer['detail'], str)
        self.assertEqual(self.call.photo('/api/scans', b'x', field='other')[0], 400)
        self.assertEqual(self.call('POST', '/api/scans', b'x', {'content-type': 'multipart/form-data'})[0], 400)
        self.assertEqual(self.call('POST', '/api/scans', {'photo': 'x'})[0], 400)

    def test_too_large(self):
        # Nothing is really sent: a byte the server hangs up on can take the answer with it.
        self.assertEqual(self.call('POST', self.path('/hull'), None, {'content-length': '999999999'})[0], 413)
        self.assertEqual(self.call('POST', self.path('/hull'), b'x', {'content-length': '-5'})[0] // 100, 4)
        # Without saying how much is coming, and then never ending.
        with socket.create_connection(('127.0.0.1', self.port), timeout=20) as s:
            s.sendall(f"POST {self.path('/hull')} HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n".encode())
            try:
                for _ in range(200): s.sendall(b'10000\r\n' + b'x' * 65536 + b'\r\n')
                answer = s.recv(200)
            except OSError: answer = b'HTTP/1.1 413'          # hung up on us, which is as good
            self.assertIn(b'413', answer)

    def test_handoff(self):
        status, h = self.call('POST', '/api/handoffs')
        self.assertEqual(status, 200); self.assertEqual(h['url'], f"https://ships.example.org/scan.html#{h['id']}"); self.assertTrue(h['qr'].startswith('<svg'))
        path = f"/api/handoffs/{h['id']}"
        self.assertEqual(self.call('GET', path), (200, {'ship': None, 'arrived': 0}))
        for bad in ({}, {'ship': 1}, {'ship': None}, {'ship': []}, [], 'x', {'ship': {}, 'more': 1}): self.assertEqual(self.call('PUT', path, bad)[0], 400, bad)
        for raw in (b'{"ship": {"a": NaN}}', b'{"ship": ' + b'{"a":' * 100_000, b'', b'\xff'): self.assertEqual(self.call('PUT', path, raw)[0], 400, raw[:20])
        ship = {'version': 1, 'name': 'Ünï <b>', 'hull': [], 'blocks': []}
        self.assertEqual(self.call('PUT', path, {'ship': ship, 'picture': {'jpeg': 'abc', 'at': {}}})[0], 200)
        self.assertEqual(self.call('GET', path)[1], {'ship': ship, 'picture': {'jpeg': 'abc', 'at': {}}}); self.assertEqual(self.call.headers['x-arrived'], '1'); self.assertIn('json', self.call.headers['content-type'])
        self.assertEqual(self.call('GET', path + '?seen=1')[1], {'ship': None, 'arrived': 1})
        self.call('PUT', path, {'ship': {'name': 'second'}})
        self.assertEqual(self.call('GET', path + '?seen=1')[1], {'ship': {'name': 'second'}})
        # The same ship with its other outline comes along (Parcel in work.ts).
        self.assertEqual(self.call('PUT', f"/api/handoffs/{self.call('POST', '/api/handoffs')[1]['id']}", {'ship': ship, 'other': {'ship': ship, 'even': False}})[0], 200)
        # Several at once arrive one by one, and none is lost.
        for n in range(3, 11): self.call('PUT', path, {'ship': {'name': str(n)}})
        # Whoever was away too long goes on with the oldest that is left.
        self.assertEqual(self.call('GET', path)[1], {'ship': {'name': '3'}}); self.assertEqual(self.call.headers['x-arrived'], '3')
        self.assertEqual(self.call('GET', path + '?seen=2')[1], {'ship': {'name': '3'}}); self.assertEqual(self.call.headers['x-arrived'], '3')
        self.assertEqual(self.call('GET', path + '?seen=9')[1], {'ship': {'name': '10'}}); self.assertEqual(self.call('GET', path + '?seen=10')[1]['ship'], None)
        # What the computer has is not kept any longer, whoever asks.
        self.assertEqual(self.call('GET', path), (200, {'ship': None, 'arrived': 10}))

    def test_photos_never_touch_the_disk(self):
        rolled = []; was = tempfile.SpooledTemporaryFile.rollover
        tempfile.SpooledTemporaryFile.rollover = lambda f: (rolled.append(1), was(f)); self.addCleanup(setattr, tempfile.SpooledTemporaryFile, 'rollover', was)
        self.assertEqual(self.call.photo('/api/scans', b'x' * 9_000_000)[0], 422)
        self.assertEqual(rolled, [])


class KeepingTest(unittest.TestCase):
    def test_scans_and_corrections_end_up_on_disk(self):
        with tempfile.TemporaryDirectory() as data:
            port, stop = serve(data=data, keep_scans=True); self.addCleanup(stop); call = Caller(port); scans = os.path.join(data, 'scans')
            s = call.photo('/api/scans', jpeg(made.photo('ship2')))[1]
            blocks = [{k: b[k] for k in ('x', 'y', 'w', 'h', 'symbol')} for b in s['blocks']]; blocks[0]['symbol'] = 'reactor'; blocks[1] = {**blocks[1], 'side': 'left', 'slant': True}
            self.assertEqual(call('PUT', f"/api/scans/{s['id']}/result?v={s['version']}", {'blocks': blocks, 'hull': [[[0, 0], [1.5, 0], [1, 1]]]})[0], 200)
            call.photo('/api/scans', jpeg(np.full((800, 600, 3), 200, np.uint8))); call.photo('/api/scans', b'no photo')
            until(lambda: len(os.listdir(scans)) == 2 and all('photo.jpg' in os.listdir(os.path.join(scans, n)) for n in os.listdir(scans)))
            kept = {n: set(os.listdir(os.path.join(scans, n))) for n in os.listdir(scans)}; v = s['version']
            self.assertIn({'photo.jpg', 'result.json', f'{v}.jpg', f'{v}.ink.png', f'{v}.inside.png', f'{v}.read.json'}, kept.values()); self.assertIn({'photo.jpg', 'failed.json'}, kept.values(), 'a file that is no photo is not kept')
            for n in kept: self.assertNotIn(s['id'], n)

    def test_keeping_can_be_switched_off(self):
        with tempfile.TemporaryDirectory() as data:
            port, stop = serve(data=data, keep_scans=False); self.addCleanup(stop); call = Caller(port)
            self.assertFalse(call('GET', '/api/info')[1]['keeps']); s = call.photo('/api/scans', jpeg(made.photo('ship2')))[1]
            self.assertEqual(call('PUT', f"/api/scans/{s['id']}/result?v={s['version']}", {'blocks': [{'x': 1, 'y': 1, 'w': 1, 'h': 1, 'symbol': 'tank'}]})[0], 200); time.sleep(.5)
            self.assertEqual(os.listdir(data), [])


class PagesTest(unittest.TestCase):
    """What the browser shows and what the server answers about must be the same page, whatever was cancelled."""

    def test_a_cancelled_turn_changes_nothing(self):
        port, stop = serve(); self.addCleanup(stop); call = Caller(port)
        first = call.photo('/api/scans', jpeg(made.photo('ship2')))[1]; key = f"/api/scans/{first['id']}"
        blocks = [{k: b[k] for k in ('x', 'y', 'w', 'h', 'symbol')} for b in first['blocks']]
        hull = lambda v: call('POST', f'{key}/hull?v={v}', {'blocks': blocks})
        before, picture = hull(first['version']), call('GET', f"{key}/page.jpg?v={first['version']}")
        # Turned again and again, and every time the player went on with the page as it was.
        for _ in range(5): self.assertEqual(call('POST', f"{key}/turn?v={first['version']}")[0], 200)
        self.assertEqual(hull(first['version']), before); self.assertEqual(call('GET', f"{key}/page.jpg?v={first['version']}"), picture)
        for v in ('nonsense', ''): self.assertEqual(hull(v)[0], 409); self.assertEqual(call('GET', f'{key}/page.jpg?v={v}')[0], 409)
        self.assertEqual(call('POST', f'{key}/hull', {'blocks': blocks})[0], 400); self.assertEqual(call('POST', f'{key}/turn')[0], 400)

    def test_a_closeup_says_how_far_blocks_moved(self):
        port, stop = serve(); self.addCleanup(stop); call = Caller(port)
        img = made.photo('ship3'); h, w = img.shape[:2]
        first = call.photo('/api/scans', jpeg(img[h // 6:, w // 6:]))
        self.assertEqual(first[0], 200, first[1]); first = first[1]
        status, after = call.photo(f"/api/scans/{first['id']}/closeup?v={first['version']}", jpeg(img[:h * 2 // 3, :w * 2 // 3]))
        self.assertEqual(status, 200, after); dx, dy = after['shift']['x'], after['shift']['y']
        self.assertGreater(dx + dy, 0)
        same = sum(any((a['x'] + dx, a['y'] + dy, a['w'], a['h']) == (b['x'], b['y'], b['w'], b['h']) for b in after['blocks']) for a in first['blocks'])
        self.assertGreater(same, .7 * len(first['blocks']))


if __name__ == '__main__': unittest.main()
