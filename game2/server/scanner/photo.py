"""Opens photos from strangers, and packs pages small enough to keep many in memory."""
import cv2
import numpy as np

from . import MAX_PIXELS
from .errors import NOT_A_PHOTO, TOO_LARGE, ScanError
from .page import Page

MIN_SIDE = 100


def size_of(data):
    """(width, height) from the file's own header, before anything is decoded. None when it isn't a JPEG, PNG or WebP."""
    big = lambda a, n=2: int.from_bytes(data[a:a + n], 'big')
    little = lambda a, n=2: int.from_bytes(data[a:a + n], 'little')
    if data[:8] == b'\x89PNG\r\n\x1a\n' and data[12:16] == b'IHDR': return big(16, 4), big(20, 4)
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        kind = data[12:16]
        if kind == b'VP8 ': return little(26) & 0x3fff, little(28) & 0x3fff
        if kind == b'VP8L': bits = little(21, 4); return (bits & 0x3fff) + 1, (bits >> 14 & 0x3fff) + 1
        if kind == b'VP8X': return little(24, 3) + 1, little(27, 3) + 1
        return None
    if data[:2] != b'\xff\xd8': return None
    at = 2
    while at + 9 < len(data):
        if data[at] != 0xff: return None
        mark = data[at + 1]
        if mark == 0xff: at += 1
        elif 0xc0 <= mark <= 0xcf and mark not in (0xc4, 0xc8, 0xcc): return big(at + 7), big(at + 5)
        elif mark == 0x01 or 0xd0 <= mark <= 0xd7: at += 2
        # Anything else that can't stand here is read differently by every decoder, so a false size could hide behind it.
        elif mark < 0xc0 or mark in (0xc8, 0xd8, 0xd9, 0xda) or big(at + 2) < 2: return None
        else: at += 2 + big(at + 2)
    return None


def open_photo(data):
    """The photo the right way up, or a ScanError."""
    size = size_of(data)
    if not size or min(size) < MIN_SIDE: raise ScanError(NOT_A_PHOTO)
    if size[0] * size[1] > MAX_PIXELS: raise ScanError(TOO_LARGE)
    try: img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error: img = None
    if img is None or img.shape[0] * img.shape[1] > MAX_PIXELS: raise ScanError(NOT_A_PHOTO)
    return img


def clean(data):
    """The same photo without anything else in the file, such as where it was taken."""
    return cv2.imencode('.jpg', open_photo(data), [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes()


def small(data, most=1600):
    """A picture for a bug report: decoded and written anew, so that nothing but the picture is left of the file, and no larger than needed."""
    img = open_photo(data)
    k = most / max(img.shape[:2])
    if k < 1: img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    return cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()


def pack(page):
    """A page as plain data of about a megabyte. The picture is ready to be sent as it is."""
    save = lambda kind, a, *how: cv2.imencode(kind, a, list(how))[1].tobytes()
    return {'picture': save('.jpg', page.flat, cv2.IMWRITE_JPEG_QUALITY, 90), 'ink': save('.png', np.round(page.ink * 255).astype(np.uint8), cv2.IMWRITE_PNG_COMPRESSION, 1),
            'inside': save('.png', page.inside, cv2.IMWRITE_PNG_COMPRESSION, 1), 'step': page.step, 'scale': page.scale}


def unpack(p):
    load = lambda data, how: cv2.imdecode(np.frombuffer(data, np.uint8), how)
    return Page(load(p['picture'], cv2.IMREAD_COLOR), load(p['ink'], cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255, load(p['inside'], cv2.IMREAD_GRAYSCALE), p['step'], p['scale'])
