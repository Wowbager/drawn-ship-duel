"""What every request passes before anything else looks at it: who it is, how often they came, and how much they send."""
import asyncio
import contextlib
import ipaddress
from collections import Counter

from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse

from memory import Pace

PHOTO, HANDOFF, BUG, OTHER = 15_000_000, 4_000_000, 3_000_000, 300_000        # bytes
SECONDS = 60                                                   # for a whole request to arrive
UPLOADS = 3                                                    # large ones on their way at once, per caller. More than one, because a phone tries again when the connection drops
SMALL = 12                                                     # the same for small ones
DRAINED = 5                                                    # refused requests whose rest is still read, per caller. The others are cut off, or slow ones would use up all connections
ROOM = 100_000_000                                             # bytes of all requests that are being received or worked on

# What a page of the game may do. It needs nothing from anywhere else, so a name or a ship that somehow smuggled in a script could neither run it nor send
# anything away, and no other website can show the game inside itself. Styles are set in many places, and pictures and photos are made in the page.
CSP = ("default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
       "connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")

SLOW_DOWN = 'That was a lot at once. Please wait a minute.'
ENOUGH = 'You have sent several reports already. Please wait ten minutes.'
FULL = 'Many ships are being read right now. Please try again in a minute.'


BUGS = '/api/bugs'


def _photo(path): return path == '/api/scans' or path.endswith('/closeup')


def limit(path):
    if _photo(path): return PHOTO
    if path == BUGS: return BUG
    return HANDOFF if path.startswith('/api/handoffs/') else OTHER


def caller(scope):
    """Whose limits a request counts for."""
    who = scope['client'][0] if scope.get('client') else ''
    with contextlib.suppress(ValueError):
        ip = ipaddress.ip_address(who)
        if ip.version == 6: who = str(ip.ipv4_mapped or ipaddress.ip_network((ip, 64), strict=False))       # one home has many of these
    return who


class Guard:
    """Refuses requests that come too often, or are too large or too slow, before they fill the memory, and sets a few safe headers."""

    def __init__(self, app, scans_per_minute, room=ROOM, chores=None):
        """`chores` is a list of what has to be done once in a while; forgetting callers is added to it."""
        self.app, self.room, self.used, self.now, self.draining = app, room, 0, Counter(), Counter()
        self.photos, self.taps, self.codes, self.bugs = Pace(scans_per_minute, 12), Pace(120, 60), Pace(20, 20), Pace(.1, 5)
        if chores is not None: chores += [p.tidy for p in (self.photos, self.taps, self.codes, self.bugs)]

    def _allows(self, path, who):
        return (self.photos if _photo(path) else self.bugs if path == BUGS else self.codes if path == '/api/handoffs' else self.taps).allows(who)

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http': return await self.app(scope, receive, send)
        async def answer(message):
            if message['type'] == 'http.response.start':
                h = MutableHeaders(scope=message)
                h['X-Content-Type-Options'] = 'nosniff'; h['Referrer-Policy'] = 'no-referrer'; h['Content-Security-Policy'] = CSP
                h['Permissions-Policy'] = 'camera=(self), microphone=(), geolocation=()'
                if scope['path'].startswith('/api/'): h.setdefault('Cache-Control', 'no-store')
            await send(message)
        if scope['method'] in ('GET', 'HEAD'): return await self.app(scope, receive, answer)

        path, who = scope['path'], caller(scope)
        most = limit(path); large = most > OTHER; kind = who, large
        size = dict(scope['headers']).get(b'content-length', b'0')
        async def refuse(text, code, after=None, unread=True):
            # Browsers only see the answer when they got rid of the body first. It is thrown away, so it costs nothing.
            if unread and self.draining[who] < DRAINED:
                self.draining[who] += 1
                try:
                    async with asyncio.timeout(20):
                        got = 0
                        while got <= most:
                            m = await receive()
                            if m['type'] == 'http.disconnect': return
                            got += len(m.get('body', b''))
                            if not m.get('more_body'): break
                except TimeoutError: pass
                finally:
                    self.draining[who] -= 1
                    if not self.draining[who]: del self.draining[who]
            await JSONResponse({'detail': text}, code, {'Connection': 'close', **({'Retry-After': str(after)} if after else {})})(scope, receive, answer)
        if not size.isdigit() or int(size) > most: return await refuse('That is too large to send.', 413, unread=False)
        if self.now[kind] >= (UPLOADS if large else SMALL): return await refuse(SLOW_DOWN, 429, 5)
        if not self._allows(path, who): return await (refuse(ENOUGH, 429, 600) if path == BUGS else refuse(SLOW_DOWN, 429, 30))

        body = bytearray()
        self.now[kind] += 1
        try:
            try:
                async with asyncio.timeout(SECONDS):
                    while True:
                        m = await receive()
                        if m['type'] == 'http.disconnect': return
                        part = m.get('body', b''); body += part; self.used += len(part)
                        if len(body) > most: return await refuse('That is too large to send.', 413, unread=False)
                        if self.used > self.room:
                            self.used -= len(body); body.clear()
                            return await refuse(FULL, 503, 5, unread=m.get('more_body', False))
                        if not m.get('more_body'): break
            except TimeoutError: return await refuse('That took too long to arrive. Is the connection slow?', 408, unread=False)
            finally:
                self.now[kind] -= 1
                if not self.now[kind]: del self.now[kind]
            given = False
            async def again():
                nonlocal given
                if given: return await receive()
                given = True
                return {'type': 'http.request', 'body': bytes(body), 'more_body': False}
            await self.app(scope, again, answer)
        finally: self.used -= len(body)
