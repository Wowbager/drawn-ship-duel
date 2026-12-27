"""Scans on disk: the photo, the page made from it, what was read, and what the player made of that. report.py finds the scanner's mistakes in them.

One folder per scan, named after the time. Nothing in it says who sent it, and the id that players know is not in it either.
"""
import json
import os
import re
import secrets
import shutil
import sys
import threading
import time

NAME = re.compile(r'\d{8}-\d{6}-[0-9a-f]{8}')
FAILED = 'failed.json'


class Kept:
    def __init__(self, folder, megabytes, on=True):
        self.folder, self.room, self.on, self.lock = folder, megabytes * 1_000_000, on, threading.Lock()

    def new(self):
        """A name for the next scan, or None when nothing is kept."""
        return time.strftime('%Y%m%d-%H%M%S-') + secrets.token_hex(4) if self.on else None

    def _write(self, name, files):
        """Keeping is a favour to the scanner. When the disk is full, players must not notice."""
        if not name: return
        try:
            with self.lock:
                to = os.path.join(self.folder, name)
                os.makedirs(to, exist_ok=True)
                for file, data in files.items():
                    part = os.path.join(to, file + '.part')
                    with open(part, 'wb') as f: f.write(data if isinstance(data, bytes) else json.dumps(data).encode())
                    os.replace(part, os.path.join(to, file))
                self._make_room(name)
        except OSError as e: print(f'A scan could not be kept: {e}', file=sys.stderr, flush=True)

    def _make_room(self, newest):
        if not self.room: return                                # no limit
        size = lambda n: sum(f.stat().st_size for f in os.scandir(os.path.join(self.folder, n)))
        sizes = {n: size(n) for n in scans_in(self.folder)}
        used = sum(sizes.values())
        for n in sizes:
            if used <= self.room or n == newest: break
            shutil.rmtree(os.path.join(self.folder, n)); used -= sizes[n]

    def photo(self, name, jpeg): self._write(name, {'photo.jpg': jpeg})

    def reading(self, name, version, page, result):
        """The page exactly as the reader saw it, so that a later scanner can be tried on it."""
        self._write(name, {f'{version}.jpg': page['picture'], f'{version}.ink.png': page['ink'], f'{version}.inside.png': page['inside'], f'{version}.read.json': {**result, 'step': page['step']}})

    def result(self, name, version, blocks, hull): self._write(name, {'result.json': {'version': version, 'blocks': blocks, 'hull': hull}})
    def failed(self, name, why): self._write(name, {FAILED: {'why': why}})


def scans_in(folder):
    """The names of all kept scans, oldest first."""
    try: return sorted(n for n in os.listdir(folder) if NAME.fullmatch(n))
    except FileNotFoundError: return []
