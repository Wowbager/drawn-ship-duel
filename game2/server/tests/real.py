"""The scans kept on this computer whose contents were checked by eye: `checked.json` beside each says what is really on the paper. They hold photos of
people's homes, so they never leave this computer, and every test with them is left out where there are none."""
import glob
import json
import os

import cv2

from scanner.photo import unpack

FOLDER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'scans')


def checked():
    """{name: {version, blocks, hull, notes}}"""
    out = {}
    for f in sorted(glob.glob(os.path.join(FOLDER, '*', 'checked.json'))):
        with open(f) as o: out[os.path.basename(os.path.dirname(f))] = json.load(o)
    return out


def photo(name): return cv2.imread(os.path.join(FOLDER, name, 'photo.jpg'))


def page(name, version):
    """The straightened page as it was when the player saw it, or None for a photo that could not be read."""
    if not version: return None
    def part(end):
        with open(os.path.join(FOLDER, name, version + end), 'rb') as f: return f.read()
    read = json.loads(part('.read.json'))
    return unpack({'picture': part('.jpg'), 'ink': part('.ink.png'), 'inside': part('.inside.png'), 'step': read['step'], 'scale': read.get('scale', 1)})


def key(entry):
    """What `score` compares with. A box that nobody could tell apart is left out."""
    return [b for b in entry['blocks'] if 'unclear' not in b]
