"""Reads photos of ships drawn on squared paper. It knows symbols and squares, and nothing about the game's rules."""
import os

MAX_PIXELS = 50_000_000          # more than any phone takes by default; decoded, this is 150 MB
# The decoder's own limit, should a file ever fool our check. It is read once, when cv2 loads, and Python runs this file before any other of the package.
os.environ['OPENCV_IO_MAX_IMAGE_PIXELS'] = str(MAX_PIXELS)
# numpy would start one thread for each core, and they mostly wait for each other: ten times the work, and slower. Read once too, when numpy loads.
os.environ.setdefault('OPENBLAS_NUM_THREADS', '2')
