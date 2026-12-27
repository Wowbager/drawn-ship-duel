"""Connections that say nothing. A few hundred of them would otherwise lock everybody out."""
import asyncio
from collections import Counter

import uvicorn
from uvicorn.protocols.http.h11_impl import H11Protocol

from guard import caller

SECONDS = 10         # for the first line and headers of a request, on a new connection or after the last answer
EACH = 40            # connections at once from one address. A browser uses about six


def protocol(each):
    """The class uvicorn makes for every connection. `each` is None behind a proxy, where all come from one address."""
    open_now = Counter()

    class Connection(H11Protocol):
        alarm = who = None

        def connection_made(self, transport):
            super().connection_made(transport)
            who = caller({'client': self.client})
            if each and open_now[who] >= each: transport.abort(); return
            self.who = who; open_now[who] += 1
            self._wait()

        def connection_lost(self, exc):
            super().connection_lost(exc)
            self._calm()
            if self.who is not None:
                open_now[self.who] -= 1
                if not open_now[self.who]: del open_now[self.who]
                self.who = None

        def data_received(self, data):
            super().data_received(data)
            # A cycle is a request whose headers are complete.
            if self.cycle is not None and not self.cycle.response_complete: self._calm()

        def on_response_complete(self):
            super().on_response_complete()
            if self.cycle is None or self.cycle.response_complete: self._wait()

        def _wait(self):
            self._calm()
            if not self.transport.is_closing(): self.alarm = self.loop.call_later(SECONDS, self.transport.abort)

        def _calm(self):
            if self.alarm: self.alarm.cancel(); self.alarm = None

    return Connection


class Server(uvicorn.Server):
    """Also gives up early on those who never finish the greeting of https; asyncio would give them a minute."""

    async def startup(self, sockets=None):
        loop = asyncio.get_running_loop(); make = loop.create_server
        loop.create_server = lambda *a, **k: make(*a, **k, **({'ssl_handshake_timeout': SECONDS} if k.get('ssl') else {}))
        try: await super().startup(sockets=sockets)
        finally: del loop.create_server
