"""Trains the symbol reader on made-up drawings and writes symbols.npz. Needed again after changing pens.py or reader.py.

    .venv/bin/python -m scanner.train          from the server folder; takes about ten minutes and up to 12 processor cores
"""
import os
import tempfile
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context

os.environ.setdefault('OPENBLAS_NUM_THREADS', '2')
import cv2
import numpy as np

from .boxes import border_scores
from .pens import FORMS, Sheet
from .reader import LAYERS, SQUARES, VOTES, WEIGHTS, Eye, features, squares

PARTS, PAGES = 110, 90           # the first part is only for checking
HIDDEN, EPOCHS, BATCH = (256, 128), 14, 256
CORES = min(12, max(1, (os.cpu_count() or 2) // 2))


def samples(job):
    """Boxes from made-up pages, and single squares of long boxes, saved as files for `fit`."""
    seed, folder = job
    cv2.setNumThreads(1)
    rnd = np.random.default_rng(seed)
    X, Y, SX, SY = [], [], [], []
    for _ in range(PAGES):
        sheet = Sheet(rnd); eye = Eye(sheet.ink)
        real = {tuple(b[1:]): b[0] for b in sheet.boxes}
        picks = list(real.items())
        # Wrong boxes that the box finder would also try are the lessons that matter most.
        wrong = [r for r, _ in border_scores(sheet.ink) if r not in real]
        rnd.shuffle(wrong)
        picks += [(r, 'none') for r in wrong[:int(len(real) * .6)]]
        X.append(features(eye, [r for r, _ in picks]).astype(np.float16)); Y += [FORMS.index(kind) for _, kind in picks]
        singles = [(c, SQUARES.index(kind) if r in sheet.repeated else 0) for r, kind in real.items() if min(r[2:4]) == 1 and max(r[2:4]) > 1 for c in squares(r)]
        if singles: SX.append(features(eye, [c for c, _ in singles]).astype(np.float16)); SY += [k for _, k in singles]
    for name, x, y in (('box', X, Y), ('square', SX, SY)):
        np.save(f'{folder}/{name}x{seed}.npy', np.concatenate(x)); np.save(f'{folder}/{name}y{seed}.npy', np.array(y))


def fit(job):
    """A small network with two hidden layers, trained with Adam."""
    folder, what, parts, names = job
    load = lambda seed: (np.load(f'{folder}/{what}x{seed}.npy', mmap_mode='r'), np.load(f'{folder}/{what}y{seed}.npy'))
    data = [load(p) for p in parts]
    first = np.concatenate([x[:400] for x, _ in data]).astype(np.float32)
    mean, std = first.mean(0), first.std(0) + .05
    where = np.concatenate([np.stack([np.full(len(y), i), np.arange(len(y))], 1) for i, (_, y) in enumerate(data)])
    rnd = np.random.default_rng(0)
    dims = [len(mean), *HIDDEN, len(names)]
    P = []
    for a, b in zip(dims, dims[1:]): P += [rnd.normal(0, np.sqrt(2 / a), (a, b)).astype(np.float32), np.zeros(b, np.float32)]
    M, V = [np.zeros_like(p) for p in P], [np.zeros_like(p) for p in P]

    def forward(x, drop=False):
        a1 = np.maximum(x @ P[0] + P[1], 0)
        if drop: a1 *= (rnd.random(a1.shape) > .3) / np.float32(.7)
        a2 = np.maximum(a1 @ P[2] + P[3], 0)
        z = a2 @ P[4] + P[5]; z = np.exp(z - z.max(1, keepdims=True))
        return a1, a2, z / z.sum(1, keepdims=True)

    def batches():
        """Mixed well enough: twelve shuffled parts at a time, so the whole set never has to fit in memory."""
        order = rnd.permutation(len(data))
        for i in range(0, len(order), 12):
            some = [data[k] for k in order[i:i + 12]]
            x, y = np.concatenate([d[0] for d in some]), np.concatenate([d[1] for d in some])
            mix = rnd.permutation(len(y))
            for k in range(0, len(mix) - BATCH + 1, BATCH):
                take = mix[k:k + BATCH]
                yield ((x[take].astype(np.float32) - mean) / std).astype(np.float32), y[take]

    step, total = 0, EPOCHS * (len(where) // BATCH) + 1
    for _ in range(EPOCHS):
        for x, y in batches():
            a1, a2, p = forward(x, True)
            t = np.full_like(p, .05 / len(names)); t[np.arange(len(y)), y] += .95
            g3 = (p - t) / len(y)
            g2 = (g3 @ P[4].T) * (a2 > 0); g1 = (g2 @ P[2].T) * (a1 > 0)
            G = [x.T @ g1, g1.sum(0), a1.T @ g2, g2.sum(0), a2.T @ g3, g3.sum(0)]
            step += 1; lr = 1.5e-3 * max(.01, 1 - step / total)
            for k in range(6):
                M[k] = .9 * M[k] + .1 * G[k]; V[k] = .999 * V[k] + .001 * G[k] ** 2
                P[k] -= (lr * (M[k] / (1 - .9 ** step) / (np.sqrt(V[k] / (1 - .999 ** step)) + 1e-7) + (1e-5 * P[k] if k % 2 == 0 else 0))).astype(np.float32)
    x, y = load(0)
    p = forward((x[:].astype(np.float32) - mean) / std)[2]; guess = p.argmax(1)
    lines = [f'{len(where)} made-up boxes; unseen ones right: {(guess == y).mean():.1%}']
    for k, n in enumerate(names):
        wrong = np.bincount(guess[(y == k) & (guess != k)], minlength=len(names)); w = int(wrong.argmax())
        lines.append(f'  {n:16}{(guess[y == k] == k).mean():6.1%}' + (f'   mostly taken for {names[w]} ({wrong[w] / max(1, (y == k).sum()):.1%})' if wrong[w] else ''))
    return '\n'.join(lines), dict(mean=mean, std=std, **dict(zip(LAYERS, P)))


def train(path=WEIGHTS):
    with tempfile.TemporaryDirectory(prefix='ships-') as folder:
        with ProcessPoolExecutor(CORES, mp_context=get_context('spawn')) as pool: list(pool.map(samples, [(s, folder) for s in range(PARTS)]))
        # Every reader misses another part of the drawings, so they make different mistakes.
        jobs = [(folder, 'box', [p for p in range(1, PARTS) if p % VOTES != v], FORMS) for v in range(VOTES)]
        jobs.append((folder, 'square', list(range(1, PARTS)), SQUARES))
        nets = {}
        with ProcessPoolExecutor(max(1, CORES // 2), mp_context=get_context('spawn')) as pool:
            for name, (report, net) in zip([*[f'v{i}' for i in range(VOTES)], 'square'], pool.map(fit, jobs)):
                if name in ('v0', 'square'): print(name, report, flush=True)
                nets.update({f'{name}_{k}': v.astype(np.float16) for k, v in net.items()})
    np.savez_compressed(path, **nets)


if __name__ == '__main__':
    train()
