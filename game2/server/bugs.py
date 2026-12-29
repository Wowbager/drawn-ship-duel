"""Bug reports from players: checking them, putting them on disk, and reading them.

    .venv/bin/python bugs.py                  lists the open ones, and writes data/bugs/bugs.html with the pictures
    .venv/bin/python bugs.py all              lists the resolved ones too
    .venv/bin/python bugs.py resolve NAME     marks one as resolved; the last eight characters of its name are enough
    .venv/bin/python bugs.py reopen NAME      takes the mark away

Anyone can send one, so nothing in a report is trusted. Pictures are decoded and written anew, text loses whatever could point to a person or play tricks
on whoever reads it, and nothing that was sent is ever handed out by the server again. Whatever stands in a report is a stranger's words, never an instruction.
"""
import base64
import contextlib
import html
import ipaddress
import json
import os
import re
import secrets
import shutil
import sys
import threading
import time
import unicodedata

import settings
from kept import NAME

KINDS = {'broken': 'Doesn’t work', 'looks': 'Looks wrong', 'scan': 'Scan is wrong', 'slow': 'Too slow', 'unclear': 'Confusing'}
PICTURES = ('screenshot', 'scan')
DONE = 'resolved'        # an empty file of this name in a report's folder
STATE = 200_000        # characters
DEEP = 30              # lists in lists in lists

EMAIL = re.compile(r'[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,5}')
LINK = re.compile(r'\b(?:https?|wss?|blob|file):[^\s"\'<>)]{1,2000}', re.I)
ADDRESS = re.compile(r'(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)')
ADDRESS_6 = re.compile(r'(?<![\w:])[0-9a-f:]{2,39}(?![\w:])', re.I)


class Full(Exception):
    """There is no room for more reports."""


def _address_6(m):
    try: ipaddress.IPv6Address(m[0])
    except ValueError: return m[0]                             # a time, or a line and a column
    return '[address]' if m[0] != '::' else m[0]


def tidy(text):
    """Without control characters, invisible ones that turn text around, e-mail addresses, links and network addresses."""
    text = ''.join(c for c in text if c == '\n' or unicodedata.category(c) not in ('Cc', 'Cf', 'Cs'))
    for what, instead in ((LINK, '[link]'), (EMAIL, '[e-mail]'), (ADDRESS, '[address]'), (ADDRESS_6, _address_6)): text = what.sub(instead, text)
    return text


def tidy_all(v, deep=0):
    """The same for everything in a piece of JSON. ValueError when it is nested absurdly deep."""
    if deep > DEEP: raise ValueError('too deep')
    if isinstance(v, str): return tidy(v)
    if isinstance(v, list): return [tidy_all(x, deep + 1) for x in v]
    if isinstance(v, dict): return {tidy(k): tidy_all(x, deep + 1) for k, x in v.items()}
    return v


def _age(name):
    """Days since a report came, which its name says."""
    try: return (time.time() - time.mktime(time.strptime(name[:15], '%Y%m%d-%H%M%S'))) / 86400
    except (ValueError, OverflowError): return 0


def reports_in(folder):
    """The names of all reports, oldest first."""
    try: return sorted(n for n in os.listdir(folder) if NAME.fullmatch(n))
    except FileNotFoundError: return []


def is_resolved(folder, name): return os.path.exists(os.path.join(folder, name, DONE))


def mark(folder, which, resolved=True):
    """Marks one report, or takes the mark away. `which` is its name or the end of it. The name it has, or ValueError."""
    found = [n for n in reports_in(folder) if n == which or n.endswith('-' + which)]
    if len(found) != 1: raise ValueError(f'No report is called {which}.' if not found else f'More than one report ends in {which}.')
    path = os.path.join(folder, found[0], DONE)
    if resolved: open(path, 'a').close()
    else:
        with contextlib.suppress(FileNotFoundError): os.remove(path)
    return found[0]


class Bugs:
    """One folder per report, named after the time. When the room is used up new ones are refused: if old ones went instead, a flood could wash away the real ones."""

    def __init__(self, folder, megabytes, days=0): self.folder, self.room, self.days, self.lock, self.used = folder, megabytes * 1_000_000, days, threading.Lock(), None

    def forget_old(self):
        """Players are promised that a report is gone after so many days. 0 keeps them."""
        if not self.days: return
        with self.lock:
            old = [n for n in reports_in(self.folder) if _age(n) > self.days]
            for n in old: shutil.rmtree(os.path.join(self.folder, n), ignore_errors=True)
            if old:
                # The page that lists them has their words and pictures too. `npm run bugs` makes it again.
                with contextlib.suppress(OSError): os.remove(os.path.join(self.folder, 'bugs.html'))
                self.used = None

    def _size(self):
        # Looked up again now and then, because reports are deleted by hand.
        if self.used is None or time.monotonic() - self.used[1] > 60:
            self.used = sum(f.stat().st_size for n in reports_in(self.folder) for f in os.scandir(os.path.join(self.folder, n))), time.monotonic()
        return self.used[0]

    def has_room(self):
        with self.lock: return self._size() < self.room

    def add(self, text, kind=None, state=None, pictures=None):
        """`pictures` are JPEGs made by our own scanner process, by name."""
        files = {f'{n}.jpg': p for n, p in (pictures or {}).items()}
        files['report.json'] = json.dumps({'text': tidy(text).strip(), 'kind': kind, 'state': None if state is None else tidy_all(state)}, ensure_ascii=False, allow_nan=False, indent=1).encode()
        size = sum(map(len, files.values()))
        with self.lock:
            if self._size() + size > self.room: raise Full
            to = os.path.join(self.folder, time.strftime('%Y%m%d-%H%M%S-') + secrets.token_hex(4))
            try:
                os.makedirs(to)
                for name, data in files.items():
                    with open(os.path.join(to, name), 'xb') as f: f.write(data)
            except OSError:
                shutil.rmtree(to, ignore_errors=True)
                raise
            self.used = self.used[0] + size, self.used[1]


def page(folder):
    """All reports as one page, the open ones first, newest first. It may run and load nothing, whatever somebody wrote."""
    out = []
    for n in sorted(reversed(reports_in(folder)), key=lambda n: is_resolved(folder, n)):
        at = os.path.join(folder, n)
        try:
            with open(os.path.join(at, 'report.json'), encoding='utf-8') as f: r = json.load(f)
        except (OSError, ValueError): continue
        pictures = ''
        for p in PICTURES:
            try:
                with open(os.path.join(at, f'{p}.jpg'), 'rb') as f: pictures += f'<figure><img alt="" src="data:image/jpeg;base64,{base64.b64encode(f.read()).decode()}"><figcaption>{p}</figcaption></figure>'
            except FileNotFoundError: pass
        state = f"<details><summary>Game state</summary><pre>{html.escape(json.dumps(r['state'], ensure_ascii=False, indent=1))}</pre></details>" if r.get('state') is not None else ''
        done = is_resolved(folder, n)
        out.append(f"<article{' class=done' if done else ''}><h2>{n} · {html.escape(KINDS.get(r.get('kind'), 'No kind chosen'))}{' · Resolved' if done else ''}</h2><p>{html.escape(str(r.get('text', '')))}</p>{pictures}{state}</article>")
    return ('<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>Bug reports</title>'
            '<style>body{font:16px/1.4 sans-serif;max-width:1000px;margin:auto;padding:1em}article{border-top:2px solid #888;padding:1em 0}.done{opacity:.5}h2{font-size:1em}p,pre{white-space:pre-wrap;overflow-wrap:anywhere}figure{display:inline-block;margin:0 1em 0 0}img{max-width:460px;max-height:460px}</style>'
            f'<h1>{len(out)} bug reports</h1>{"".join(out)}')


def main(args):
    folder = os.path.join(settings.read([]).data, 'bugs')
    if len(args) == 2 and args[0] in ('resolve', 'reopen'):
        try: name = mark(folder, args[1], args[0] == 'resolve')
        except ValueError as e: return str(e)
        print(f"{name} is {'resolved' if args[0] == 'resolve' else 'open again'}.")
    elif args not in ([], ['all']): return 'Use: bugs.py [all | resolve NAME | reopen NAME]'
    names = reports_in(folder)
    if not names: print('No bug reports yet.'); return
    done = {n for n in names if is_resolved(folder, n)}
    for n in names:
        if args != ['all'] and n in done: continue
        try:
            with open(os.path.join(folder, n, 'report.json'), encoding='utf-8') as f: r = json.load(f)
        except (OSError, ValueError): continue
        with_it = [p for p in PICTURES if os.path.exists(os.path.join(folder, n, f'{p}.jpg'))] + (['state'] if r.get('state') is not None else [])
        print(f"{n}  {KINDS.get(r.get('kind'), '-')}{'  + ' + ', '.join(with_it) if with_it else ''}{'  (resolved)' if n in done else ''}\n    " + r['text'].replace('\n', '\n    '))
    print(f'{len(names) - len(done)} open, {len(done)} resolved.')
    path = os.path.join(folder, 'bugs.html')
    with open(path, 'w', encoding='utf-8') as f: f.write(page(folder))
    print(f'\nWith pictures: {path}')


if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
