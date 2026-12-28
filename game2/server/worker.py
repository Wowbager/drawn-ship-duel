"""Runs the scanner in processes of its own, so that a slow or broken photo can't hold up or stop the server."""
import signal
import threading
import time
import traceback
from collections import deque
from multiprocessing import get_context

from scanner import tasks
from scanner.errors import ScanError


class Busy(Exception):
    """Too many are waiting already."""


class Failed(Exception):
    """The scanner crashed or took too long."""


def _work(pipe):
    """The other process: takes a task, sends back what came of it, until the server hangs up."""
    signal.signal(signal.SIGINT, signal.SIG_IGN)            # Ctrl+C is for the server, which then stops this one
    while True:
        try: task, args = pipe.recv()
        except (EOFError, OSError): return
        try: answer = True, task(*args)
        except ScanError as e: answer = False, str(e)
        except Exception: traceback.print_exc(); answer = False, None
        try: pipe.send(answer)
        except OSError: return
        del task, args, answer                              # or the last photo would stay here until the next one comes


class Worker:
    """One job at a time, first come, first served; `queue` more may wait. A job may take `seconds` once it is its turn."""

    def __init__(self, queue, seconds):
        self.most, self.seconds, self.line, self.change = queue + 1, seconds, deque(), threading.Condition()
        self.process = self.pipe = None
        self.closed = False

    def run(self, task, *args):
        me = object()
        with self.change:
            if self.closed or len(self.line) >= self.most: raise Busy
            self.line.append(me)
            while self.line[0] is not me and not self.closed: self.change.wait()
        try: return self._do(task, args)
        finally:
            with self.change: self.line.remove(me); self.change.notify_all()

    def _do(self, task, args):
        try:
            with self.change:
                if self.closed: raise Busy
                if not self.process or not self.process.is_alive(): self._start()
                pipe = self.pipe
            pipe.send((task, args))
            # In short steps, because a process that is stopped from here doesn't always wake the one who waits.
            end = time.monotonic() + self.seconds
            while not pipe.poll(.5):
                if self.closed or time.monotonic() > end: raise TimeoutError
            good, value = pipe.recv()
        except (EOFError, OSError) as e:                     # TimeoutError is one of these
            with self.change: self._stop()
            raise (Busy if self.closed else Failed) from e
        if good: return value
        raise ScanError(value) if value else Failed

    def _start(self):
        self._stop()
        c = get_context('spawn')
        self.pipe, other = c.Pipe()
        self.process = c.Process(target=_work, args=(other,), daemon=True); self.process.start()
        other.close()

    def _stop(self):
        process, pipe, self.process, self.pipe = self.process, self.pipe, None, None
        if process: process.kill(); process.join(3)
        if pipe: pipe.close()

    def warm_up(self):
        def go():
            try: self.run(tasks.warm_up)
            except (Busy, Failed): pass
        threading.Thread(target=go, daemon=True).start()

    def close(self):
        """Whoever still waits is told that the server is busy."""
        with self.change:
            self.closed = True
            if self.process: self.process.kill()
            self.change.notify_all()
