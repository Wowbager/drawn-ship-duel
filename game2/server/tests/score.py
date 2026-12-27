"""Compares what was read with what was drawn."""
from collections import Counter

from scanner.errors import ScanError
from scanner.scan import SURE, scan_photo


def compare(blocks, key):
    """Lines the two ships up, then counts. `right` is symbol, size, place and side; `mixed` says what was taken for what."""
    shift = Counter((k['x'] - b['x'], k['y'] - b['y']) for b in blocks for k in key if (b['w'], b['h']) == (k['w'], k['h']))
    # Where several fit equally well, the symbols decide.
    same = lambda d: sum(any((k['x'], k['y'], k['w'], k['h'], k['symbol']) == (b['x'] + d[0], b['y'] + d[1], b['w'], b['h'], b['symbol']) for b in blocks) for k in key)
    dx, dy = max(shift, key=lambda d: (shift[d], same(d)), default=(0, 0))
    mine = {(b['x'] + dx, b['y'] + dy, b['w'], b['h']): b for b in blocks}
    right, silent, mixed = 0, 0, Counter()
    for k in key:
        b = mine.pop((k['x'], k['y'], k['w'], k['h']), None)
        if b is None: mixed[k['symbol'], 'missed'] += 1
        elif b['symbol'] != k['symbol']: mixed[k['symbol'], b['symbol']] += 1; silent += b['sure'] >= SURE
        elif b.get('side') != k.get('side'): mixed[k['symbol'], f"side {b.get('side')}"] += 1; silent += 1
        else: right += 1
    # Wrong without asking is what hurts: the player may not notice.
    return dict(right=right, total=len(key), extra=len(mine), silent=silent, mixed=mixed)


def score(img, key, read=None):
    """Reads a picture and compares. A photo that can't be read at all scores nothing, but the player is told why."""
    try: result = (read or (lambda i: scan_photo(i)[1]))(img)
    except ScanError as e: return dict(right=0, total=len(key), extra=0, silent=0, asks=0, unread=0, mixed=Counter({('page', str(e)[:36]): 1}))
    c = compare(result['blocks'], key)
    return {**c, 'asks': sum(b['sure'] < SURE for b in result['blocks']), 'unread': len(result['unread'])}
