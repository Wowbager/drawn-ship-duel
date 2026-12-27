"""Things the server remembers for a while: in memory only, for anyone who has the id, and gone after some time."""
import secrets
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass, field


class Gone(Exception):
    """There is nothing under this id, or not any more."""


@dataclass
class _Item:
    value: object
    size: int
    owner: str
    until: float


class Memory:
    """At most `each` things per owner and `room` bytes in all; the oldest go first. Using a thing keeps it alive for another `seconds`."""

    def __init__(self, seconds, each, room, clock=time.monotonic):
        self.seconds, self.each, self.room, self.clock = seconds, each, room, clock
        self.items, self.lock, self.used = OrderedDict(), threading.Lock(), 0

    def add(self, value, size, owner):
        key = secrets.token_urlsafe(16)
        self._put(key, value, size, owner)
        return key

    def get(self, key):
        with self.lock:
            self._sweep()
            item = self.items.get(key)
            if not item: raise Gone
            item.until = self.clock() + self.seconds
            self.items.move_to_end(key)
            return item.value

    def replace(self, key, value, size):
        with self.lock:
            self._sweep()
            if key not in self.items: raise Gone
            owner = self.items[key].owner
        self._put(key, value, size, owner)

    def _put(self, key, value, size, owner):
        with self.lock:
            self._drop(key)
            self.items[key] = _Item(value, size, owner, self.clock() + self.seconds); self.used += size
            self._sweep()
            mine = [k for k, i in self.items.items() if i.owner == owner]
            for k in mine[:max(0, len(mine) - self.each)]: self._drop(k)
            while self.used > self.room and len(self.items) > 1: self._drop(next(iter(self.items)))

    def _drop(self, key):
        item = self.items.pop(key, None)
        if item: self.used -= item.size

    def _sweep(self):
        """The least recently used are in front, and everything lives equally long, so only the front can be over time."""
        now = self.clock()
        while self.items and next(iter(self.items.values())).until < now: self._drop(next(iter(self.items)))


@dataclass
class Pace:
    """Lets each caller do something `per_minute` times on average, and `burst` times at once."""
    per_minute: float
    burst: int
    clock: object = time.monotonic
    seen: OrderedDict = field(default_factory=OrderedDict)
    lock: threading.Lock = field(default_factory=threading.Lock)

    def allows(self, who):
        with self.lock:
            now = self.clock()
            left, then = self.seen.pop(who, (self.burst, now))
            left = min(self.burst, left + (now - then) * self.per_minute / 60)
            self.seen[who] = (left - 1 if left >= 1 else left, now)
            while len(self.seen) > 10_000: self.seen.popitem(last=False)
            return left >= 1
