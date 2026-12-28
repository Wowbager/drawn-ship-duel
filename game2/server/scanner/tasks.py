"""What the server asks of the scanner. These run in a process of their own, so everything in and out is plain data."""
import cv2

from . import scan
from .photo import clean, open_photo, pack, unpack

cv2.setNumThreads(4)


def warm_up(): scan.reader()


def _answer(page, result):
    return pack(page), {'columns': page.columns, 'rows': page.rows, 'sureLimit': scan.SURE, **result}


def new_scan(photo): return _answer(*scan.scan_photo(open_photo(photo)))


def closeup(packed, photo):
    page, (x, y) = scan.add_closeup(unpack(packed), open_photo(photo))
    return _answer(page, {**scan.read_page(page), 'shift': {'x': x, 'y': y}})


def turn(packed):
    page = unpack(packed).turned(3)             # a quarter turn clockwise
    return _answer(page, scan.read_page(page))


def rescaled(packed, scale): return _answer(*scan.rescaled(unpack(packed), scale))


def tapped(packed, x, y, taken): return scan.tapped(unpack(packed), x, y, taken)


def reread(packed, boxes, taken): return scan.reread(unpack(packed), boxes, taken)


def cleaned(photo): return clean(photo)


def hull(packed, blocks): return scan.hull_around(unpack(packed), blocks)


