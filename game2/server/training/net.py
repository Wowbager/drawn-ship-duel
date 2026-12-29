"""The network that reads what is in a box, and its training on one graphics card.

    python3 net.py train PAGES OUT HOURS     PAGES from photos.py; writes OUT/net.pt after every round, and goes on from there when it is started again
    python3 net.py train PAGES OUT HOURS OLD/net.pt     goes on from an older network, after a small change to the drawings
    python3 net.py export OUT                writes OUT/symbols.onnx

It sees 128 x 128 pixels around a box: three colours, the pen mask, and where the box is. A server without a graphics card runs it through OpenCV.
"""
import glob
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

N, ROOM, PX = 128, .35, 64       # the same as in scanner/network.py
CLASSES, BATCH, PAGES = 21, 256, 32          # as many as `Reader.names`
WIDTHS = (32, 64, 128, 256)


class Block(nn.Module):
    def __init__(self, a, b, stride):
        super().__init__()
        self.body = nn.Sequential(nn.Conv2d(a, b, 3, stride, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU(True), nn.Conv2d(b, b, 3, 1, 1, bias=False), nn.BatchNorm2d(b))
        self.skip = nn.Identity() if a == b and stride == 1 else nn.Sequential(nn.Conv2d(a, b, 1, stride, bias=False), nn.BatchNorm2d(b))

    def forward(self, x): return F.relu(self.body(x) + self.skip(x))


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        layers, a = [nn.Conv2d(5, 32, 3, 2, 1, bias=False), nn.BatchNorm2d(32), nn.ReLU(True)], 32
        for stage, b in enumerate(WIDTHS): layers += [Block(a, b, 2 if stage else 1), Block(b, b, 1)]; a = b
        self.body = nn.Sequential(*layers)
        self.head = nn.Sequential(nn.Linear(256 * 4 + 4, 256), nn.ReLU(True), nn.Dropout(.3), nn.Linear(256, CLASSES))

    def forward(self, v, s):
        z = F.avg_pool2d(self.body(v), 4).flatten(1)
        return self.head(torch.cat([z, s], 1))


def sizes(b):
    """What the network is told about a box, for boxes of (x, y, w, h)."""
    w, h = b[:, 2:3], b[:, 3:4]
    return torch.cat([w / 2, h / 2, w / h, (w == h).float()], 1)


def views(img, ink, page, b, jitter):
    """Cuts the boxes out of pages that are on the card already. With `jitter` every box is moved, turned and stretched a little, a new way each time."""
    n = len(b); r = lambda k: (torch.rand(n, device=b.device) * 2 - 1) * k if jitter else torch.zeros(n, device=b.device)
    side = b[:, 2:].max(1).values + 2 * ROOM; mx, my = b[:, 0] + b[:, 2] / 2 + r(.07), b[:, 1] + b[:, 3] / 2 + r(.07)
    a, sx, sy, k = r(.05), 1 + r(.07), 1 + r(.07), r(.04)
    size = img.shape[-1] / PX; half = side / 2
    u = torch.linspace(-1 + 1 / N, 1 - 1 / N, N, device=b.device); v, u = torch.meshgrid(u, u, indexing='ij')
    X = half[:, None, None] * ((a.cos() * sx)[:, None, None] * u - (a.sin() + k)[:, None, None] * v); Y = half[:, None, None] * (a.sin()[:, None, None] * u + (a.cos() * sy)[:, None, None] * v)
    gx, gy = X + mx[:, None, None], Y + my[:, None, None]
    def cut(pages, some):
        """All pages lie below each other as one tall picture, so that one call cuts out every box."""
        m, c, h, w = pages.shape; tall = pages.transpose(0, 1).reshape(1, c, m * h, w); k = w / size
        px, py = (gx[some] * k).clamp(.5, w - .5), (gy[some] * k).clamp(.5, h - .5) + (page[some] * h)[:, None, None]
        g = torch.stack([px / w * 2 - 1, py / (m * h) * 2 - 1], -1).view(1, -1, N, 2)
        return F.grid_sample(tall, g, align_corners=False).view(c, -1, N, N).transpose(0, 1)
    out = torch.zeros(n, 5, N, N, device=b.device)
    # The number of page pixels behind each one here differs, so small pictures of the page are used for large boxes.
    soft = [img, F.avg_pool2d(img, 2), F.avg_pool2d(img, 4)]; level = (side * PX / N).log2().round().clamp(0, 2).long()
    for l in range(3):
        i = (level == l).nonzero()[:, 0]
        if len(i): out[i, :3] = cut(soft[l], i)
    out[:, 3:4] = cut(ink, torch.arange(n, device=b.device))
    c = out[:, :3]; paper = c.flatten(2)[:, :, ::7].quantile(.8, 2)[..., None, None].clamp(.05); out[:, :3] = (c / paper).clamp(0, 1.2)
    x, y, w, h = (b[:, i, None, None] for i in range(4)); out[:, 4] = ((gx > x) & (gx < x + w) & (gy > y) & (gy < y + h)).float()
    return out


class Pages:
    """Made-up photos from the disk, opened by several threads while the card works."""
    def __init__(self, folder, files):
        self.at = []; self.files = {}
        for f in files:
            d = np.load(f); self.files[f] = {k: d[k] for k in d.files}; n = len(d['jpeg_at']) - 1; self.at += [(f, i) for i in range(n)]
        self.pool = ThreadPoolExecutor(7)

    def one(self, k):
        f, i = self.at[k]; d = self.files[f]; cut = lambda n: d[n][d[n + '_at'][i]:d[n + '_at'][i + 1]]
        return cv2.imdecode(cut('jpeg'), 1), cv2.imdecode(cut('mask'), 0), *[d[n][d['page'] == i] for n in ('boxes', 'kinds')]

    def batches(self, rnd, steps):
        def make(seed):
            r = np.random.default_rng(seed); got = [self.one(k) for k in r.integers(0, len(self.at), PAGES)]; page, box, kind = [], [], []
            for i, (_, _, b, k) in enumerate(got):
                good, bad = np.flatnonzero(k), np.flatnonzero(k == 0); some = [*r.choice(good, 5, replace=len(good) < 5), *r.choice(bad, 3, replace=len(bad) < 3)]
                page += [i] * 8; box.append(b[some]); kind.append(k[some])
            return np.stack([g[0] for g in got]), np.stack([g[1] for g in got]), np.array(page), np.concatenate(box), np.concatenate(kind)
        with ThreadPoolExecutor(6) as outer:
            waiting = [outer.submit(make, int(rnd.integers(1 << 60))) for _ in range(10)]
            for i in range(steps):
                yield waiting.pop(0).result(); waiting.append(outer.submit(make, int(rnd.integers(1 << 60))))


def to_card(b):
    img, ink, page, box, kind = b
    img = torch.from_numpy(img).cuda(non_blocking=True).permute(0, 3, 1, 2).float() / 255; ink = torch.from_numpy(ink).cuda(non_blocking=True)[:, None].float() / 255
    # Kept scans have only half as many pixels, so the network has to know pictures like that too.
    if torch.rand(1) < .4: img = F.interpolate(F.avg_pool2d(img, 2), scale_factor=2, mode='bilinear', align_corners=False)
    return img, ink, torch.from_numpy(page).cuda(), torch.from_numpy(box).cuda().float(), torch.from_numpy(kind).cuda().long()


def train(folder, out, hours, start_with=None, rate=600):
    """`hours` decides how much is learned, at about `rate` boxes a second."""
    # channels_last is seven times slower on a card of 2016.
    os.makedirs(out, exist_ok=True); torch.manual_seed(0); torch.backends.cudnn.benchmark = True; files = sorted(glob.glob(f'{folder}/p*.npz'))
    data, check = Pages(folder, files[2:]), Pages(folder, files[:2]); net = Net().cuda()
    ROUND = 1000; rounds = max(2, int(hours * 3600 * rate / BATCH / ROUND)); opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=.05); plan = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-4 if start_with else 2.5e-3, total_steps=rounds * ROUND, pct_start=.12)
    if start_with:
        before = torch.load(start_with)['net']; net.load_state_dict({k: v[:CLASSES] if k.startswith('head.3') else v for k, v in before.items()})
    slow = {k: v.detach().clone() for k, v in net.state_dict().items()}; first = 0; save = f'{out}/net.pt'       # the average of late steps reads better than the last one
    if os.path.exists(save):
        d = torch.load(save); net.load_state_dict(d['now']); opt.load_state_dict(d['opt']); plan.load_state_dict(d['plan']); slow = d['net']; first = d['round']
    rnd = np.random.default_rng(first); tests = [to_card(b) for b in check.batches(np.random.default_rng(5), 24)]; start = time.time(); print(f'{len(data.at)} pages, {rounds} rounds', flush=True)
    for e in range(first, rounds):
        net.train(); total = 0
        for b in data.batches(rnd, ROUND):
            img, ink, page, box, kind = to_card(b)
            with torch.no_grad(): v = views(img, ink, page, box, True); dim = torch.rand(len(v), 1, 1, 1, device='cuda'); v[:, :3] = torch.where(dim < .1, v[:, 3:4].mul(-.8).add(1).expand(-1, 3, -1, -1), v[:, :3])     # sometimes only the mask
            loss = F.cross_entropy(net(v, sizes(box)), kind, label_smoothing=.05)
            opt.zero_grad(set_to_none=True); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(), 5); opt.step(); plan.step(); total += loss.detach()
            with torch.no_grad():
                for k, x in net.state_dict().items(): slow[k].lerp_(x, .002) if x.is_floating_point() else slow[k].copy_(x)
        right = boxes = seen = there = 0; judge = Net().cuda(); judge.load_state_dict(slow); judge.eval()
        with torch.no_grad():
            for img, ink, page, box, kind in tests: p = judge(views(img, ink, page, box, False), sizes(box)).argmax(1); right += (p == kind).sum().item(); boxes += len(kind); there += ((p == kind) & (kind > 0)).sum().item(); seen += (kind > 0).sum().item()
        torch.save(dict(net=slow, now=net.state_dict(), opt=opt.state_dict(), plan=plan.state_dict(), round=e + 1), save + '.part'); os.replace(save + '.part', save)
        print(f'round {e + 1}/{rounds}: loss {total.item() / ROUND:.3f}, unseen right {right / boxes:.2%}, symbols {there / seen:.2%}, {time.time() - start:.0f} s', flush=True)


def export(out):
    state = torch.load(f'{out}/net.pt', map_location='cpu')['net']
    for k in ('head.3.weight', 'head.3.bias'): state[k] = state[k][:CLASSES]        # the first training had room for four more, which it never used
    net = Net(); net.load_state_dict(state); net.eval()
    torch.onnx.export(net, (torch.zeros(2, 5, N, N), torch.zeros(2, 4)), f'{out}/symbols.onnx', input_names=['view', 'size'], output_names=['out'], dynamic_axes={k: {0: 'n'} for k in ('view', 'size', 'out')}, opset_version=13, dynamo=False)
    v, s = torch.rand(3, 5, N, N), torch.rand(3, 4); np.savez(f'{out}/example.npz', view=v.numpy(), size=s.numpy(), out=net(v, s).detach().numpy())


if __name__ == '__main__': train(sys.argv[2], sys.argv[3], float(sys.argv[4]), *sys.argv[5:]) if sys.argv[1] == 'train' else export(sys.argv[2])
