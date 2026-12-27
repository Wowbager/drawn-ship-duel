import struct
import time
import unittest
import zlib

import cv2
import numpy as np

from scanner import photo, tasks
from scanner.errors import ScanError
from scanner.page import Page
from tests import made


def png(w, h):
    """A valid, tiny file that claims to be huge."""
    chunk = lambda kind, data: struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b'\0' * 1000)) + chunk(b'IEND', b'')


def dense(square, n):
    """Pen along most of the lines of a fine grid, so that nearly everything could be a box."""
    rnd = np.random.default_rng(1); img = np.full((square * n, square * n, 3), 255, np.uint8); img[::square] = 170; img[:, ::square] = 170
    at = lambda i, j: (i * square, j * square)
    for i in range(6, n - 6):
        for j in range(6, n - 6):
            for to in ((i + 1, j), (i, j + 1)):
                if rnd.random() < .8: cv2.line(img, at(i, j), at(*to), (200, 40, 10), 2)
            x, y = i * square + square // 2, j * square + square // 2; cv2.line(img, (x, y - 3), (x, y + 3), (200, 40, 10), 2)
    return img


class PhotoTest(unittest.TestCase):
    def test_size_without_decoding(self):
        img = np.full((300, 421, 3), 200, np.uint8)
        for kind, how in (('.jpg', []), ('.jpg', [cv2.IMWRITE_JPEG_PROGRESSIVE, 1]), ('.png', []), ('.webp', [cv2.IMWRITE_WEBP_QUALITY, 80]), ('.webp', [cv2.IMWRITE_WEBP_QUALITY, 101])):
            data = cv2.imencode(kind, img, how)[1].tobytes()
            self.assertEqual(photo.size_of(data), (421, 300), kind)
            self.assertEqual(photo.open_photo(data).shape, (300, 421, 3))

    def test_hostile_files(self):
        real = cv2.imencode('.jpg', made.photo('ship2'))[1].tobytes()
        tiff = cv2.imencode('.tiff', np.zeros((200, 200, 3), np.uint8))[1].tobytes()
        for bad in (b'', b'x', b'\xff\xd8', b'\xff\xd8\xff' * 50, b'\xff\xd8' + b'\xff' * 5000, real[:40], b'RIFF', b'RIFF0000WEBPVP8X', b'RIFF0000WEBPVP8 ', b'<svg xmlns="http://www.w3.org/2000/svg"/>', b'GIF89a' + b'\0' * 99, tiff,
                    png(60000, 60000), png(0, 0), png(200, 200), png(20, 20), png(2**31 - 1, 2**31 - 1), np.random.default_rng(1).bytes(5000)):
            with self.assertRaises(ScanError): photo.open_photo(bad)

    def test_a_false_size(self):
        """Decoders skip what can't be a marker. If we read it as one, a small size could hide in front of the real one."""
        real = cv2.imencode('.jpg', np.full((300, 421, 3), 200, np.uint8))[1].tobytes()
        small = b'\xff\xc0\x00\x11\x08\x00\xc8\x00\xc8\x03' + b'\x01\x11\x00' * 3
        for mark in (0x00, 0x02, 0x4f, 0xbf, 0xc8, 0xd8, 0xd9, 0xda):
            for hide in (b'\xff' + bytes([mark]) + b'\x00\x04\x00\x00' + small, b'\xff' + bytes([mark]) + small): self.assertIsNone(photo.size_of(real[:2] + hide + real[2:]), hex(mark))
        self.assertIsNone(photo.size_of(real[:2] + b'\xff\xe5\x00\x01' + small + real[2:]))
        self.assertEqual(photo.size_of(real[:2] + b'\xff\xff\xff\xe5\x00\x04ab' + real[2:]), (421, 300))

    def test_the_decoder_has_a_limit_of_its_own(self):
        big = cv2.imencode('.png', np.zeros((8000, 8000, 3), np.uint8))[1]
        try: img = cv2.imdecode(big, cv2.IMREAD_COLOR)
        except cv2.error: img = None
        self.assertIsNone(img)

    def test_a_picture_full_of_squares_ends_early(self):
        for dots, side in ((14, 128), (20, 85), (28, 60)):
            start = time.time()
            with self.assertRaises(ScanError): tasks.new_scan(cv2.imencode('.png', dense(dots, side))[1].tobytes())
            self.assertLess(time.time() - start, 20)

    def test_a_cut_off_photo_does_no_harm(self):
        data = cv2.imencode('.jpg', made.photo('ship2'))[1].tobytes()
        try: tasks.new_scan(data[:len(data) // 3])
        except ScanError: pass

    def test_photos_without_a_ship(self):
        rnd = np.random.default_rng(2)
        for img in (np.full((900, 700, 3), 255, np.uint8), np.zeros((900, 700, 3), np.uint8), rnd.integers(0, 255, (900, 700, 3), np.uint8), cv2.resize(rnd.integers(0, 255, (9, 7, 3), np.uint8), (700, 900)), np.full((101, 3000, 3), 90, np.uint8)):
            with self.assertRaises(ScanError) as e: tasks.new_scan(cv2.imencode('.jpg', img)[1].tobytes())
            self.assertGreater(len(str(e.exception)), 20)

    def test_empty_squared_paper(self):
        paper = made.draw(dict(hull=[], blocks=[made.block('tank', 0, 0, 20, 25)]), 1)
        paper[:] = 255; paper[::36] = 200; paper[:, ::36] = 200
        with self.assertRaises(ScanError): tasks.new_scan(cv2.imencode('.png', paper)[1].tobytes())

    def test_pages_survive_packing(self):
        rnd = np.random.default_rng(3)
        page = Page(cv2.GaussianBlur(rnd.integers(0, 255, (320, 640, 3), np.uint8), (0, 0), 9), rnd.random((320, 640)).astype(np.float32), np.ones((320, 640), np.uint8), 44.5)
        back = photo.unpack(photo.pack(page))
        self.assertLess(np.abs(back.ink - page.ink).max(), .003)
        self.assertLess(np.abs(back.flat.astype(int) - page.flat).mean(), 3)
        self.assertTrue((back.inside == page.inside).all())
        self.assertEqual((back.step, back.columns, back.rows), (44.5, 20, 10))


if __name__ == '__main__': unittest.main()
