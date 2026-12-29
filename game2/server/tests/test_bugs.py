"""Bug reports: what is kept of them, and that nobody can do harm with them."""
import base64
import http.client
import json
import os
import tempfile
import time
import unittest

import cv2
import numpy as np

import bugs
import guard
from bugs import Bugs, Full, reports_in
from tests.test_api import Caller, jpeg, serve

PATH = guard.BUGS
b64 = lambda data: base64.b64encode(data).decode()
picture = lambda w=400, h=300: jpeg(np.full((h, w, 3), 90, np.uint8))


class BugsTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(); self.addCleanup(folder.cleanup); self.data = folder.name; self.folder = os.path.join(folder.name, 'bugs')
        self.start()

    def start(self, **how):
        port, stop = serve(proxy='127.0.0.1', data=self.data, **how); self.addCleanup(stop); self.call = Caller(port); self.port = port

    def send(self, who='1.1.1.1', headers=None, **body):
        self.call.who = who
        return self.call('POST', PATH, body, headers)

    def last(self, file='report.json'):
        with open(os.path.join(self.folder, reports_in(self.folder)[-1], file), 'rb') as f: data = f.read()
        return json.loads(data) if file.endswith('.json') else data

    def test_words_alone_are_enough(self):
        self.assertEqual(self.send(text='The button does nothing'), (200, {}))
        self.assertEqual(self.last(), {'text': 'The button does nothing', 'kind': None, 'state': None})
        name = reports_in(self.folder)[0]
        self.assertEqual(os.listdir(os.path.join(self.folder, name)), ['report.json'])

    def test_everything_at_once(self):
        big = cv2.imencode('.jpg', np.full((2000, 3000, 3), 90, np.uint8))[1].tobytes()
        tagged = big[:2] + b'\xff\xfe\x00\x0cGPS-SECRET' + big[2:]
        self.assertEqual(self.send(text='Look', kind='looks', state={'screen': 'home'}, screenshot=b64(tagged), scan=b64(picture()))[0], 200)
        self.assertEqual(self.last()['state'], {'screen': 'home'})
        shot = self.last('screenshot.jpg'); self.assertNotIn(b'SECRET', shot)
        self.assertEqual(cv2.imdecode(np.frombuffer(shot, np.uint8), 1).shape, (1067, 1600, 3)); self.assertTrue(self.last('scan.jpg'))

    def test_nothing_points_to_a_person(self):
        self.send(who='9.8.7.6', headers={'user-agent': 'My-Own-Browser'}, text='Write to ben@example.org\nor https://20.0.0.5:8600/scan.html#key or 20.0.0.5, version 0.4.0', state={'errors': ['at http://192.168.1.4:8600/assets/a.js:1:2', 'fe80::5 at 12:30:45', 'x ::before'], 'n': 1.5})
        name = reports_in(self.folder)[0]; r = self.last()
        self.assertEqual(r['text'], 'Write to [e-mail]\nor [link] or [address], version 0.4.0')
        self.assertEqual(r['state'], {'errors': ['at [link]', '[address] at 12:30:45', 'x ::before'], 'n': 1.5})
        raw = name + json.dumps(r)
        for secret in ('9.8.7.6', 'My-Own', 'example.org', '192.168', '20.0.0.5', 'fe80'): self.assertNotIn(secret, raw)

    def test_text_can_play_no_tricks(self):
        self.send(text='a\x1b[2J\x00b\u202ecd', state={'x\x1b': '<script>alert(1)</script>', 'y': '\ud800'})
        self.assertEqual(self.last()['text'], 'a[2Jbcd')
        self.send(text='</p><img src=x onerror=alert(1)>', kind='slow')
        shown = bugs.page(self.folder)
        self.assertNotIn('<script', shown); self.assertNotIn('<img src=x', shown); self.assertIn('&lt;img src=x', shown); self.assertIn("default-src 'none'", shown)

    def test_what_is_no_report(self):
        deep = {}
        for _ in range(60): deep = {'a': deep}
        bad = [{}, {'text': ''}, {'text': '  \n'}, {'text': 'x' * 2001}, {'text': 'x', 'kind': 'evil'}, {'text': 'x', 'name': 'Ben'}, {'text': 'x', 'state': [1]}, {'text': 'x', 'state': {'a': 'x' * 200_001}}, {'text': 'x', 'state': deep},
               {'text': 'x', 'scan': '../../etc'}, {'text': 'x', 'scan': b64(b'<svg/>')}, {'text': 'x', 'screenshot': b64(b'\x89PNG\r\n\x1a\n' + b'\0\0\0\rIHDR' + b'\0\xff\xff\xff' * 2)}]
        for i, body in enumerate(bad): self.assertIn(self.send(who=f'2.2.2.{i}', **body)[0], (400, 422), str(body)[:80])
        for i, raw in enumerate(('[' * 100_000, '{"text":"x","state":{"a":NaN}}', '{"text":"x","state":' + '{"a":' * 5000 + '1' + '}' * 5001)):
            self.call.who = f'2.2.3.{i}'; self.assertEqual(self.call('POST', PATH, raw, {'content-type': 'application/json'})[0], 400, raw[:40])
        c = http.client.HTTPConnection('127.0.0.1', self.port); c.putrequest('POST', PATH); c.putheader('content-type', 'application/json'); c.putheader('content-length', str(guard.BUG + 1)); c.endheaders(); self.assertEqual(c.getresponse().status, 413); c.close()
        self.assertEqual(reports_in(self.folder), [])

    def test_other_websites_can_not_send_any(self):
        body = json.dumps({'text': 'x'})
        for i, headers in enumerate(({'content-type': 'text/plain'}, {}, {'content-type': 'application/json', 'sec-fetch-site': 'cross-site'}, {'content-type': 'application/json', 'sec-fetch-site': 'same-site'})):
            self.call.who = f'3.3.3.{i}'; self.assertIn(self.call('POST', PATH, body, headers)[0], (400, 403), headers)
        c = http.client.HTTPConnection('127.0.0.1', self.port); c.request('OPTIONS', PATH, headers={'origin': 'https://evil.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type'}); r = c.getresponse(); r.read()
        self.assertIsNone(r.getheader('access-control-allow-origin')); c.close()
        self.assertEqual(reports_in(self.folder), [])

    def test_nobody_can_read_them(self):
        self.send(text='secret'); name = reports_in(self.folder)[0]
        for p in (PATH, f'{PATH}/{name}', f'/data/bugs/{name}/report.json', f'/..%2fdata/bugs/{name}/report.json'): self.assertIn(self.call('GET', p)[0], (404, 405), p)

    def test_one_sender_and_all_together_have_limits(self):
        self.assertEqual([self.send(text='again')[0] for _ in range(6)], [200] * 5 + [429]); self.assertEqual(self.call.headers['retry-after'], '600')
        self.assertEqual(self.send(who='4.4.4.4', text='someone else')[0], 200)
        codes = [self.send(who=f'5.5.{i}.5', text='flood')[0] for i in range(100)]
        self.assertEqual((codes.count(200), codes[-1]), (94, 503))

    def test_a_full_box_refuses_and_loses_nothing(self):
        box = Bugs(self.folder, 1); box.add('first', pictures={'scan': b'x' * 600_000})
        with self.assertRaises(Full): box.add('second', pictures={'scan': b'x' * 600_000})
        box.add('only words'); self.assertEqual(len(reports_in(self.folder)), 2)
        self.start(bugs_mb=0); self.assertEqual(self.send(text='x')[0], 503)

    def test_marking_as_resolved(self):
        self.send(text='first'); self.send(text='second'); names = reports_in(self.folder); old, new = names
        self.assertEqual(bugs.mark(self.folder, old[-8:]), old); bugs.mark(self.folder, old)
        self.assertEqual([bugs.is_resolved(self.folder, n) for n in names], [True, False])
        shown = bugs.page(self.folder); self.assertLess(shown.index(new), shown.index(old)); self.assertEqual(shown.count('· Resolved'), 1)
        for wrong in ('', 'nothing', '..', old[-4:]): self.assertRaises(ValueError, bugs.mark, self.folder, wrong)
        bugs.mark(self.folder, old, False); self.assertFalse(bugs.is_resolved(self.folder, old))

    def test_old_ones_are_forgotten(self):
        name = lambda days: time.strftime('%Y%m%d-%H%M%S-', time.localtime(time.time() - days * 86400)) + '0' * 8
        for d in (181, 179): os.makedirs(os.path.join(self.folder, name(d)))
        old, new = reports_in(self.folder)
        open(os.path.join(self.folder, 'bugs.html'), 'w').close(); os.mkdir(os.path.join(self.folder, 'notes'))
        Bugs(self.folder, 1).forget_old(); self.assertEqual(reports_in(self.folder), [old, new])
        Bugs(self.folder, 1, 180).forget_old(); self.assertEqual(sorted(os.listdir(self.folder)), [new, 'notes'])
        self.assertEqual(self.call('GET', '/api/info')[1]['bugDays'], 180)


if __name__ == '__main__': unittest.main()
