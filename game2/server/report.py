"""What the scanner got wrong, found in the kept scans: what it read against what the player made of it.

    .venv/bin/python report.py              prints the numbers and writes data/scans/report.html, with a picture of every mistake
    .venv/bin/python report.py --again      also reads every kept page once more, to see whether a changed scanner does better

Someone may have looked at a scan again and written what is really on the paper into `checked.json` beside it. That counts more than what the player made,
who may have given up on a scan that was too far off.

A player may also have changed their mind, so not every difference is a mistake. The pictures show which it is.
"""
import base64
import html
import json
import os
import sys
from collections import Counter

import cv2

import settings
from kept import FAILED, scans_in
from scanner.shapes import S

KINDS = {'symbol': 'Wrong symbol', 'two for one': 'One box read as two', 'one for two': 'Two boxes read as one', 'size': 'Wrong size or place', 'missed': 'Not seen', 'nothing': 'Nothing there', 'direction': 'Wrong direction'}
CHECKED = 'checked.json'
SHOWN = 300           # pictures in the report. The newest mistakes come first

rect = lambda b: (b['x'], b['y'], b['w'], b['h'])
way = lambda b: (b.get('side'), bool(b.get('slant')))
shared = lambda a, b: max(0, min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])) * max(0, min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y']))
area = lambda bs: sum(b['w'] * b['h'] for b in bs)


def differences(read, real):
    """Every place where the reading isn't what the player made of it: [{kind, read: [...], real: [...], asked}]. `asked` is whether the scanner had doubts itself."""
    limit, out = read['sureLimit'], []
    doubted = lambda bs: any(b['sure'] < limit for b in bs) or any(shared(b, n) for d in read.get('doubts', []) for n in d['now'] for b in bs)
    blind = [*read.get('unread', []), *read.get('blank', [])]
    note = lambda kind, a, b, asked: out.append(dict(kind=kind, read=a, real=b, asked=asked))
    left, same = list(read['blocks']), {rect(b): b for b in read['blocks']}
    todo = []
    for r in real:
        b = same.get(rect(r))
        if not b: todo.append(r); continue
        left.remove(b)
        if b['symbol'] != r['symbol']: note('symbol', [b], [r], doubted([b]))
        # Half to a side can't be drawn, only set on the screen, so nothing was misread.
        elif way(b) != way(r) and not r.get('slant'): note('direction', [b], [r], doubted([b]))
    # Boxes that were drawn differently: everything that overlaps belongs together.
    while todo or left:
        a, b = [], [todo.pop()] if todo else []
        if not b: a = [left.pop()]
        while True:
            more_a, more_b = [x for x in left if any(shared(x, y) for y in b)], [y for y in todo if any(shared(x, y) for x in a)]
            if not more_a and not more_b: break
            a += more_a; b += more_b
            left = [x for x in left if x not in more_a]; todo = [y for y in todo if y not in more_b]
        if not a: note('missed', a, b, any(shared(n, y) for n in blind for y in b))
        elif not b: note('nothing', a, b, doubted(a))
        else: note('two for one' if len(a) == 2 and len(b) == 1 and area(a) == area(b) else 'one for two' if len(a) == 1 and len(b) == 2 and area(a) == area(b) else 'size', a, b, doubted(a))
    return out


def load(folder, name):
    """(reading, result, version) of a kept scan, or None while the player hasn't finished it."""
    try:
        checked = os.path.join(folder, name, CHECKED)
        with open(checked if os.path.exists(checked) else os.path.join(folder, name, 'result.json')) as f: result = json.load(f)
        with open(os.path.join(folder, name, f"{result['version']}.read.json")) as f: read = json.load(f)
        # Where even a second look didn't settle what was drawn, nothing can be wrong.
        unclear = [b for b in result['blocks'] if 'unclear' in b]
        if unclear: result['blocks'] = [b for b in result['blocks'] if b not in unclear]; read['blocks'] = [b for b in read['blocks'] if not any(shared(b, u) for u in unclear)]
        return read, result, result['version']
    except (OSError, ValueError, KeyError): return None


def again(folder, name, version, read):
    """The same page, read by the scanner as it is now."""
    from scanner.photo import unpack
    from scanner.scan import SURE, read_page
    part = lambda end: open(os.path.join(folder, name, version + end), 'rb').read()
    return {**read_page(unpack({'picture': part('.jpg'), 'ink': part('.ink.png'), 'inside': part('.inside.png'), 'step': read['step'], 'scale': read.get('scale', 1)})), 'sureLimit': SURE}


def picture(folder, name, version, boxes, scale):
    """The place of a mistake with a square around it, as a data address."""
    page = cv2.imread(os.path.join(folder, name, version + '.jpg'))
    if page is None: return ''
    side = S * scale                                         # the picture has every printed square
    x0, y0 = min(b['x'] for b in boxes), min(b['y'] for b in boxes); x1, y1 = max(b['x'] + b['w'] for b in boxes), max(b['y'] + b['h'] for b in boxes)
    cut = page[max(0, y0 - 1) * side:(y1 + 1) * side, max(0, x0 - 1) * side:(x1 + 1) * side]
    if not cut.size: return ''
    return 'data:image/jpeg;base64,' + base64.b64encode(cv2.imencode('.jpg', cut, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()).decode()


def told(bs):
    said = lambda b: f"{b['symbol']} {b['w']}x{b['h']}" + (f", {'half ' if b.get('slant') else ''}{b['side']}" if b.get('side') else '') + (f" ({b['sure']:.0%} sure)" if 'sure' in b else '')
    return ' + '.join(said(b) for b in bs) or 'nothing'


def collect(folder, anew=False):
    """Everything the report says, as plain data."""
    names, scans, wrong, now = scans_in(folder), [], [], []
    for name in names:
        got = load(folder, name)
        if not got: continue
        read, result, version = got
        found = differences(read, result['blocks'])
        scans.append(dict(name=name, boxes=len(result['blocks']), wrong=len(found)))
        wrong += [dict(d, scan=name, version=version, scale=read.get('scale', 1)) for d in found]
        if anew: now += differences(again(folder, name, version, read), result['blocks'])
    failed = []
    for name in names:
        try:
            with open(os.path.join(folder, name, FAILED)) as f: failed.append((name, json.load(f)['why']))
        except (OSError, ValueError, KeyError): pass
    return dict(kept=len(names), scans=scans, wrong=wrong, now=now if anew else None, failed=failed)


def summary(r):
    boxes, n = sum(s['boxes'] for s in r['scans']), len(r['wrong'])
    lines = [f"{r['kept']} scans kept, {len(r['scans'])} of them finished by the player, {len(r['failed'])} could not be read at all."]
    if not r['scans']: return [*lines, 'Nothing to compare yet. A scan counts once its ship has been made.']
    silent = [d for d in r['wrong'] if not d['asked']]
    lines += [f"{boxes} boxes, {n} corrected by players. {len(silent)} of those the scanner was sure about, which is what hurts: nobody was asked."]
    if r['now'] is not None: lines.append(f"The scanner as it is now: {len(r['now'])} differences, {sum(not d['asked'] for d in r['now'])} of them without asking.")
    lines += [f"  {KINDS[k]}: {c}, {sum(d['kind'] == k for d in silent)} without asking" for k, c in Counter(d['kind'] for d in r['wrong']).most_common()]
    mixed = Counter((d['read'][0]['symbol'], d['real'][0]['symbol']) for d in r['wrong'] if d['kind'] == 'symbol')
    lines += [f'  {a} was really {b}: {c}' for (a, b), c in mixed.most_common(12)]
    return lines


def page(folder, r):
    card = lambda d: f"<li class=\"{'' if d['asked'] else 'silent'}\"><img alt=\"\" src=\"{picture(folder, d['scan'], d['version'], [*d['read'], *d['real']], d['scale'])}\"><div><b>{KINDS[d['kind']]}</b><p>Read: {html.escape(told(d['read']))}</p><p>Player: {html.escape(told(d['real']))}</p><small>{d['scan']}{'' if d['asked'] else ', nobody was asked'}</small></div></li>"
    # What nobody was asked about comes first, then the newest.
    worst = sorted(sorted(r['wrong'], key=lambda d: d['scan'], reverse=True), key=lambda d: d['asked'])
    more = f'<p>{len(worst) - SHOWN} more are not shown.</p>' if len(worst) > SHOWN else ''
    failed = ''.join(f'<li>{n}: {html.escape(why)}</li>' for n, why in reversed(r['failed'][-50:]))
    return f"""<!DOCTYPE html><meta charset="utf-8"><title>What the scanner got wrong</title><style>
body {{ font: 16px/1.4 system-ui, sans-serif; margin: 24px auto; max-width: 1100px; padding: 0 16px; background: #f4f4f1; color: #222 }} pre {{ white-space: pre-wrap; background: #fff; padding: 14px }}
ul.cards {{ list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px }} .cards li {{ display: flex; gap: 12px; background: #fff; padding: 10px; border-left: 5px solid #bbb }} .cards .silent {{ border-color: #c4461a }}
img {{ width: 130px; height: 130px; object-fit: contain; background: #ddd; flex: none }} p {{ margin: 4px 0 }} small {{ color: #666 }}</style>
<h1>What the scanner got wrong</h1><pre>{html.escape(chr(10).join(summary(r)))}</pre><p>A red edge means that the scanner was sure, so the player had to notice by themself.</p><ul class="cards">{''.join(map(card, worst[:SHOWN]))}</ul>{more}{f'<h2>Photos that could not be read</h2><ul>{failed}</ul>' if failed else ''}"""


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    folder = os.path.join(settings.read([a for a in argv if a != '--again']).data, 'scans')
    r = collect(folder, '--again' in argv)
    print('\n'.join(summary(r)))
    if r['kept']:
        out = os.path.join(folder, 'report.html')
        with open(out, 'w') as f: f.write(page(folder, r))
        print(f'\nPictures of every mistake: {out}')


if __name__ == '__main__': main()
