"""Runs every test file side by side, some four minutes in all.

    .venv/bin/python tests/run.py                everything, from the server folder
    .venv/bin/python tests/run.py api memory     only these
    .venv/bin/python tests/run.py --full         measures the reader on every photo, sheet and made-up drawing; takes many minutes
"""
import glob
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))


def one(name):
    start = time.time()
    # One thread each: the tests are the parallel part.
    r = subprocess.run([sys.executable, '-m', 'unittest', f'tests.{name}'], cwd=os.path.dirname(HERE), capture_output=True, text=True, env={**os.environ, 'OPENBLAS_NUM_THREADS': '1', 'OPENCV_FOR_THREADS_NUM': '1', 'PYTHONDONTWRITEBYTECODE': '1'})
    return name, r.returncode, time.time() - start, r.stderr + r.stdout


def main():
    if '--full' in sys.argv:
        raise SystemExit(subprocess.run([sys.executable, '-m', 'tests.measure', *[a for a in sys.argv[1:] if a != '--full']], cwd=os.path.dirname(HERE)).returncode)
    names = sorted(os.path.basename(f)[:-3] for f in glob.glob(os.path.join(HERE, 'test_*.py')))
    names = [n for n in names if len(sys.argv) < 2 or any(a in n for a in sys.argv[1:])]
    failed = 0
    with ThreadPoolExecutor(min(10, os.cpu_count() or 2)) as pool:
        for name, code, seconds, text in pool.map(one, names):
            print(f"{'ok    ' if code == 0 else 'FAILED'} {name} ({seconds:.0f} s)")
            if code: failed += 1; print(text)
    raise SystemExit(1 if failed else 0)


if __name__ == '__main__': main()
