/**
 * What modifiers hold on to. A mark at a fixed place on the hull falls into the gap of a ship with arms, so everything here is worked out from the
 * ship's own shape and parts: a spine through its longest way, cables from its guns and engines, and maps of what lies where. Each is only made
 * when a modifier asks for it. All measures are in squares of the plan.
 */
import { armsOf } from '../../core/ship/arms.ts';
import { cellsOf, isEmpty, type Point, type ShipDesign } from '../../core/ship/design.ts';
import { fieldType } from '../../core/ship/classes.ts';
import { partInfo, partOf } from '../../core/ship/parts.ts';
import type { Exhaust } from './exhausts.ts';
import type { Mount } from './mounts.ts';
import type { Bounds, Outline } from './outline.ts';
import { pointed, spikesOf, type Pointed, type Spike } from './points.ts';
import { blur, pixelAt } from './raster.ts';
import { tilesOf, type Tiles } from './tiles.ts';

/** `size` says something about each point: how far a pair of tubes stands apart, or how many ends a cable leads to. */
type Line = { points: Point[]; size: number[]; /** Ends in the middle of the ship, where its mirror picture goes on. */ half?: boolean };
/** For every pixel of the plan: the distance to the nearest line, how far along that line it is, the line's size there, and from 0 at its ends to 1 in its middle. */
export type Track = { off: Float32Array; run: Float32Array; size: Float32Array; inner: Float32Array };
export type Limb = { x: number; y: number; angle: number; bend: number; long: number; thick: number };
export type Guides = {
  /** Both sides have the same hull. */
  even: boolean;
  /** Through the longest way inside the hull, from tip to tip. */
  spine(): Track;
  /** From the tanks at the end of every arm to the reactors; the spine for a ship without arms. */
  pipes(): Track;
  /** From every gun and engine to the middle of the ship. `end` is the distance to the nearest of those ends. */
  cables(): Track & { end: Float32Array };
  /** Share of the hull that lies nearer to a gun than this place, 0 to 1. Without guns, nearer to the nose. */
  guns(): Float32Array;
  /** Share of the hull where the fields are more mixed up than here, 0 to 1. */
  mixed(): Float32Array;
  /** For each plate, the share of the hull with less standing on it, 0 to 1. Unused hull comes first. */
  unused(): { order: Float32Array; /** How much of each plate has nothing under it. */ bare: Float32Array };
  /** Cooling plates laid over this hull. */
  tiles(): Tiles;
  /** Where strong engines pull the hull into points, and its shape at each level. */
  spikes(): Spike[]; pointed(level: number): Pointed;
  /** Where limbs have room to grow. For an even ship only those of the right side. */
  limbs(): Limb[];
};
type Base = { design: ShipDesign; by: number; bounds: Bounds; hull: Outline; /** See `outlineOf`. */ drawn: Float32Array; mounts: Mount[]; exhausts: Exhaust[]; plates: number; plateAt: (x: number, y: number) => number; plateArea: Float32Array };

/** Squares between the places a line can go through. */
const STEP = 0.4;
const NEXT = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
const once = <T>(make: () => T) => { let v: { it: T } | null = null; return () => (v ??= { it: make() }).it; };

/** The cheapest first. */
class Heap {
  private at: number[] = []; private cost: number[] = [];
  get size() { return this.at.length; }
  push(v: number, c: number) {
    let i = this.at.length;
    while (i > 0) { const p = (i - 1) >> 1; if (this.cost[p] <= c) break; this.at[i] = this.at[p]; this.cost[i] = this.cost[p]; i = p; }
    this.at[i] = v; this.cost[i] = c;
  }
  pop(): [number, number] {
    const v = this.at[0], c = this.cost[0], lv = this.at.pop()!, lc = this.cost.pop()!, n = this.at.length;
    if (n) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && this.cost[k + 1] < this.cost[k]) k++; if (this.cost[k] >= lc) break; this.at[i] = this.at[k]; this.cost[i] = this.cost[k]; i = k; } this.at[i] = lv; this.cost[i] = lc; }
    return [v, c];
  }
}

export function guidesOf(o: Base): Guides {
  const { design, by, bounds: b, hull, mounts, exhausts } = o, { W, H, edge, scale } = hull, xOf = (i: number) => (i % W) / scale + hull.x, yOf = (i: number) => Math.floor(i / W) / scale + hull.y;
  const even = isEven(hull, b.mid);
  // A net of places in the hull, with one column exactly on the middle line. Even ships only need the right half.
  const half = Math.ceil(b.w / 2 / STEP) + 1, left = even ? 0 : half, C = left + half + 1, R = Math.ceil(b.h / STEP) + 2;
  const at = (n: number): Point => [b.mid + ((n % C) - left) * STEP, b.top + Math.floor(n / C) * STEP];
  const deep = Float32Array.from({ length: C * R }, (_, n) => { const [x, y] = at(n); return edge[pixelAt(hull, x, y)]; }), open = (n: number) => deep[n] > 0.25;
  const step = (n: number, k: number) => { const x = (n % C) + NEXT[k][0], y = Math.floor(n / C) + NEXT[k][1]; return x < 0 || y < 0 || x >= C || y >= R ? -1 : y * C + x; };
  const long = (k: number) => (k & 1 ? Math.SQRT2 : 1) * STEP;

  /** The way to every place from one of them, keeping to where the hull is deep. */
  function ways(from: number) {
    const cost = new Float64Array(C * R).fill(Infinity), before = new Int32Array(C * R).fill(-1), heap = new Heap();
    cost[from] = 0; heap.push(from, 0);
    while (heap.size) {
      const [n, c] = heap.pop(); if (c > cost[n]) continue;
      for (let k = 0; k < 8; k++) { const m = step(n, k); if (m < 0 || !open(m)) continue; const v = c + long(k) * (0.25 + 1 / (deep[m] + 0.1) ** 2); if (v < cost[m]) { cost[m] = v; before[m] = n; heap.push(m, v); } }
    }
    return { cost, to: (n: number) => { const all = [n]; while (before[n] >= 0) all.push((n = before[n])); return all; } };
  }
  const best = (list: Iterable<number>, value: (n: number) => number) => { let top = -Infinity, found = -1; for (const n of list) { const v = value(n); if (v > top) { top = v; found = n; } } return found; };
  const all = Array.from(deep.keys()).filter(open), onMiddle = (n: number) => even && n % C === 0;

  /** Every pixel near the hull looks for its nearest line. */
  function track(lines: Line[]): Track {
    const N = W * H, t: Track = { off: new Float32Array(N).fill(99), run: new Float32Array(N), size: new Float32Array(N), inner: new Float32Array(N) };
    const parts = lines.flatMap(({ points, size, half: open }) => {
      const runs = [0]; for (let i = 1; i < points.length; i++) runs.push(runs[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      const total = runs[runs.length - 1] || 1;
      return points.slice(1).map((p, i) => ({ a: points[i], dx: p[0] - points[i][0], dy: p[1] - points[i][1], from: runs[i], long: runs[i + 1] - runs[i] || 1e-6, s0: size[i], s1: size[i + 1], total, open }));
    });
    for (let i = 0; i < N; i++) {
      if (edge[i] < -0.3) continue;
      const x = even ? b.mid + Math.abs(xOf(i) - b.mid) : xOf(i), y = yOf(i); let least = 99 ** 2;
      for (const p of parts) {
        const u = x - p.a[0], v = y - p.a[1], k = Math.min(1, Math.max(0, (u * p.dx + v * p.dy) / (p.long * p.long))), d = (u - k * p.dx) ** 2 + (v - k * p.dy) ** 2;
        if (d < least) { least = d; const run = p.from + k * p.long; t.run[i] = run; t.size[i] = p.s0 + (p.s1 - p.s0) * k; t.inner[i] = p.open ? run / p.total : (2 * Math.min(run, p.total - run)) / p.total; }
      }
      t.off[i] = Math.sqrt(least);
    }
    return t;
  }

  /** Turns any map into shares of the hull: 0.3 at the edge of the first 30 percent. So a level covers as much of a thin ship as of a round one. */
  function shares(map: Float32Array): Float32Array {
    const sorted = map.filter((_, i) => edge[i] > 0).sort(), n = sorted.length || 1;
    return map.map((v, i) => { if (edge[i] < -2) return 1; let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo / n; });
  }

  /** A line through places, without the corners of the net. */
  function smoothed(way: number[]): { points: Point[]; size: number[] } {
    let points = way.map(at), room = way.map((n) => deep[n]);
    for (let round = 0; round < 5; round++) { const p = points, r = room, near = (i: number) => [p[Math.max(0, i - 1)], p[i], p[Math.min(p.length - 1, i + 1)]]; points = p.map((q, i): Point => (i && i < p.length - 1 ? [near(i).reduce((s, v) => s + v[0], 0) / 3, near(i).reduce((s, v) => s + v[1], 0) / 3] : q)); room = r.map((_, i) => (r[Math.max(0, i - 1)] + r[i] + r[Math.min(r.length - 1, i + 1)]) / 3); }
    return { points, size: room };
  }

  const spine = once((): Track => {
    const lines: Line[] = [], rest = new Set(all), size = all.length;
    while (rest.size > Math.max(8, size * 0.12)) {
      const core = best(rest, (n) => deep[n] + (onMiddle(n) ? 0.6 : 0)), first = ways(core), group = [...rest].filter((n) => first.cost[n] < Infinity);
      for (const n of group) rest.delete(n);
      if (group.length < size * 0.12) continue;
      const roomy = group.filter((n) => deep[n] > 1), a = best(roomy.length ? roomy : group, (n) => first.cost[n]), side = first.to(a); let way: number[], ends = false;
      const middle = group.filter(onMiddle), down = middle.length ? ways(middle[0]).to(middle[middle.length - 1]) : [], far = (w: number[]) => w.slice(1).reduce((n, v, i) => { const [x, y] = at(v), [u, t] = at(w[i]); return n + Math.hypot(x - u, y - t); }, 0);
      // How far that end lies off the line down the middle: only a little in the corner of a long ship, a lot at the tip of an arm.
      const [ax, ay] = at(a), apart = Math.min(...down.map((n) => { const [x, y] = at(n); return Math.hypot(x - ax, y - ay); }));
      // From nose to tail, or from wing tip to wing tip, whichever is longer.
      if (middle.length && (2 * far(side) < 1.5 * far(down) || apart < 0.3 * far(side))) way = down;
      else if (middle.length) { way = side; ends = onMiddle(core); }
      else { const second = ways(a); way = second.to(best(group, (n) => second.cost[n])); }
      // Close to the edge there is no room for anything.
      while (way.length > 4 && deep[way[0]] < 1.15) way.shift();
      while (!ends && way.length > 4 && deep[way[way.length - 1]] < 1.15) way.pop();
      const { points, size: room } = smoothed(way);
      if (points.length > 1) lines.push({ points, size: room, half: ends });
    }
    return track(lines);
  });

  const pipes = once((): Track => {
    const { middle, groups } = armsOf(design), arms = groups.filter((g) => g.counts && (!even || g.x * by > b.mid - 0.3 * by));
    if (!middle || !arms.length) return spine();
    const place = (x: number, y: number, list: number[]) => best(list, (n) => { const [u, v] = at(n); return Math.min(deep[n], 1.3) * 1.2 - Math.hypot(u - x * by, v - y * by); }), inMiddle = all.filter(onMiddle), routes = ways(place(even ? b.mid / by : middle[0], middle[1], inMiddle.length ? inMiddle : all));
    // From the end of each arm to the reactors. An arm on the middle line stays on it.
    const lines = arms.map((g): Line => ({ ...smoothed(routes.to(place(g.x, g.y, even && Math.abs(g.x * by - b.mid) < 0.3 * by && inMiddle.length ? inMiddle : all))), half: true })).filter((l) => l.points.length > 1);
    return lines.length ? track(lines) : spine();
  });

  /** Guns and engines, where they reach the body. */
  const ends = once((): Point[] => {
    const foot = new Map(mounts.filter((m) => m.foot).map((m) => [m.block, m.foot!]));
    return design.blocks.filter((k) => !isEmpty(k) && ['weapon', 'engine'].includes(fieldType(k))).map((k): Point => foot.get(k) ?? [(k.x + k.w / 2) * by, (k.y + k.h / 2) * by]);
  });
  const cables = once(() => {
    const lines: Line[] = [], points: Point[] = [], near = (p: Point) => best(all, (n) => { const [x, y] = at(n); return Math.min(deep[n], 1.3) * 1.6 - Math.hypot(x - p[0], y - p[1]); });
    const starts = [...new Set(ends().filter(([x]) => !even || x > b.mid - 0.3 * by).map(near).filter((n) => n >= 0))];
    if (starts.length) {
      const energy = design.blocks.filter((k) => partInfo(partOf(k)).group === 'power'), hearts = energy.length ? energy : design.blocks, cy = hearts.reduce((s, k) => s + (k.y + k.h / 2) * by, 0) / hearts.length, cx = even ? b.mid : hearts.reduce((s, k) => s + (k.x + k.w / 2) * by, 0) / hearts.length;
      const inMiddle = all.filter(onMiddle), core = best(inMiddle.length ? inMiddle : all, (n) => { const [x, y] = at(n); return Math.min(deep[n], 2.2) * 1.5 - Math.hypot(x - cx, y - cy); });
      // Which place each cable goes on to, and how many ends it leads to.
      const parent = new Map<number, number>([[core, -1]]), load = new Map<number, number>(), far = ways(core).cost, turned = [0, 0.7, 2.2, 9, 30];
      for (const start of starts.sort((p, q) => far[q] - far[p])) {
        if (parent.has(start)) continue;
        // Cables run straight and turn seldom, so every place is looked at once for each direction one can come from.
        const cost = new Float64Array(C * R * 8).fill(Infinity), before = new Int32Array(C * R * 8).fill(-1), heap = new Heap(); let end = -1;
        for (let k = 0; k < 8; k++) { cost[start * 8 + k] = 0; heap.push(start * 8 + k, 0); }
        while (heap.size) {
          const [s, c] = heap.pop(); if (c > cost[s]) continue;
          const n = s >> 3; if (parent.has(n)) { end = s; break; }
          for (let k = 0; k < 8; k++) { const m = step(n, k), turn = Math.abs(((k - (s & 7) + 12) % 8) - 4); if (m < 0 || !open(m)) continue; const v = c + long(k) * (1 + 1.5 / (deep[m] + 0.1) ** 2) + turned[turn]; if (v < cost[m * 8 + k]) { cost[m * 8 + k] = v; before[m * 8 + k] = s; heap.push(m * 8 + k, v); } }
        }
        if (end < 0) continue;
        for (let s = end; before[s] >= 0; s = before[s]) if ((before[s] >> 3) !== s >> 3) parent.set(before[s] >> 3, s >> 3);
      }
      for (const s of starts) { points.push(at(s)); for (let n = s; parent.has(n); n = parent.get(n)!) load.set(n, (load.get(n) ?? 0) + 1); }
      const drawn = new Set<number>();
      for (const s of starts) { const way: number[] = []; for (let n = s; parent.has(n); n = parent.get(n)!) { way.push(n); if (drawn.has(n)) break; drawn.add(n); } if (way.length > 1) lines.push({ points: way.map(at), size: way.map((n) => load.get(n)!) }); }
    }
    const end = new Float32Array(W * H).fill(99);
    for (let i = 0; i < end.length; i++) if (edge[i] > -0.3) { const x = even ? b.mid + Math.abs(xOf(i) - b.mid) : xOf(i), y = yOf(i); for (const p of points) end[i] = Math.min(end[i], Math.hypot(p[0] - x, p[1] - y)); }
    return { ...track(lines), end };
  });

  const guns = once(() => {
    const from = design.blocks.filter((k) => partInfo(partOf(k)).weapon).map((k): Point => [(k.x + k.w / 2) * by, (k.y + k.h / 2) * by]), map = new Float32Array(W * H);
    for (let i = 0; i < map.length; i++) if (edge[i] > -2) { const x = xOf(i), y = yOf(i); map[i] = from.length ? Math.min(...from.map((p) => Math.hypot(p[0] - x, p[1] - y))) : y; }
    return shares(evened(map));
  });

  const mixed = once(() => {
    // Every line between two different kinds of field counts, and so does every small block.
    const kind = new Map<string, string>(), map = new Float32Array(W * H);
    for (const k of design.blocks) if (!isEmpty(k)) for (const c of cellsOf(k)) kind.set(String(c), fieldType(k));
    for (const [key, t] of kind) { const [x, y] = key.split(',').map(Number); for (const [dx, dy] of [[1, 0], [0, 1]]) { const n = kind.get(String([x + dx, y + dy])); if (n && n !== t) map[pixelAt(hull, (x + 0.5 + dx / 2) * by, (y + 0.5 + dy / 2) * by)] -= 1; } }
    const soft = blur(map, W, H, Math.round(scale * by * 0.55)), most = Math.min(-1e-9, soft.reduce((n, v) => Math.min(n, v), 0)), deepest = edge.reduce((n, e) => Math.max(n, e), 0.1);
    // Growth starts at the edges as well, so that a hull without mixed fields still has a pattern.
    return shares(evened(soft.map((v, i) => v / -most + 0.5 * Math.min(1, Math.max(0, edge[i]) / deepest))));
  });
  /** Both sides of an even ship get the same, down to the last pixel. */
  function evened(map: Float32Array): Float32Array {
    if (!even) return map;
    const fold = 2 * (b.mid - hull.x) * scale;
    return map.map((v, i) => { const x = i % W, m = Math.min(W - 1, Math.max(0, Math.round(fold - x))); return (v + map[i - x + m]) / 2; });
  }

  const unused = once(() => {
    const cells = new Float32Array(o.plates), full = new Float32Array(o.plates), used = new Set(design.blocks.filter((k) => !isEmpty(k)).flatMap((k) => cellsOf(k)).map(String));
    for (let i = 0; i < edge.length; i += 3) if (edge[i] > 0) { const x = xOf(i), y = yOf(i), p = o.plateAt(x, y); cells[p]++; if (used.has(`${Math.floor(x / by)},${Math.floor(y / by)}`)) full[p]++; }
    // Plates that are as full as each other come in a mixed order.
    const order = Array.from(cells.keys()).map((p) => ({ p, v: (cells[p] ? full[p] / cells[p] : 1) + ((p * 0.618034) % 1) * 0.45 })).sort((x, y) => x.v - y.v), total = o.plateArea.reduce((n, v) => n + v, 0) || 1, out = new Float32Array(o.plates); let sum = 0;
    for (const { p } of order) { out[p] = (sum + o.plateArea[p] / 2) / total; sum += o.plateArea[p]; }
    return { order: out, bare: full.map((v, p) => (cells[p] ? 1 - v / cells[p] : 0)) };
  });

  const limbs = once((): Limb[] => {
    // Outliers on their struts are limbs enough.
    if (mounts.filter((m) => m.foot).length > 1) return [];
    const soft = blur(edge.map((v) => Math.max(-3, Math.min(3, v))), W, H, Math.round(scale * 0.5)), out: (Limb & { v: number })[] = [], shots = design.blocks.filter((k) => partInfo(partOf(k)).weapon).map((k) => ({ x: (k.x + k.w / 2) * by, y: (k.y + k.h / 2) * by, side: k.side }));
    const free = (x: number, y: number, a: number, far: number) => { for (let k = 0.7; k <= far; k += 0.3) if (edge[pixelAt(hull, x + Math.cos(a) * k, y + Math.sin(a) * k)] > -Math.min(0.9, k * 0.55)) return false; return true; };
    for (let i = W * 2; i < edge.length - W * 2; i++) {
      if (soft[i] < 0 || soft[i] > 0.12) continue;
      const x = xOf(i), y = yOf(i); if (even && x < b.mid + 0.8) continue;
      const gx = soft[i - 2] - soft[i + 2], gy = soft[i - 2 * W] - soft[i + 2 * W], angle = Math.atan2(gy, gx), up = Math.sin(angle), out2 = x < b.mid ? -1 : 1;
      if (Math.abs(up) > 0.93 || Math.cos(angle) * out2 < 0.2) continue;
      if (exhausts.some((e) => Math.hypot(e.x - x, e.y - y) < 1.1 + e.width / 2)) continue;
      // Never in front of a gun.
      if (shots.some((s) => (s.side ? Math.abs(s.y - y) < 1.5 && (x - s.x) * (s.side === 'right' ? 1 : -1) > 0 : Math.abs(s.x - x) < 1.3 && s.y - y > -1))) continue;
      const far = [3.2, 2.5, 1.8].find((n) => free(x, y, angle, n) && free(x, y, angle + 0.5, n) && free(x, y, angle - 0.5, n)); if (!far) continue;
      // Tips and corners are better places than flat sides.
      const bump = Math.max(0, -edge[pixelAt(hull, x - Math.sin(angle) * 1.6, y + Math.cos(angle) * 1.6)]) + Math.max(0, -edge[pixelAt(hull, x + Math.sin(angle) * 1.6, y - Math.cos(angle) * 1.6)]);
      out.push({ x, y, angle, bend: (up < -0.35 ? -0.55 : 0.5) * out2, long: far, thick: 0.62 + 0.13 * far, v: far + 0.8 * Math.min(1.5, bump) });
    }
    const chosen: Limb[] = [], most = (even ? 1 : 2) * Math.min(5, Math.max(2, Math.round(b.h / 4.5)));
    while (chosen.length < most) {
      let top = 0, found: (typeof out)[number] | null = null;
      for (const l of out) { const gap = Math.min(6, ...chosen.map((c) => Math.hypot(c.x - l.x, c.y - l.y))); if (gap < 2.4) continue; const v = l.v + 0.5 * gap; if (v > top) { top = v; found = l; } }
      if (!found) break;
      chosen.push(found);
    }
    return chosen;
  });
  const tiles = once(() => tilesOf(hull, b, even, mixed(), guns())), spikes = once(() => spikesOf(hull, o.drawn, b, even, exhausts, mounts)), shapes = new Map<number, Pointed>();
  const pointedAt = (level: number) => { const v = shapes.get(level) ?? pointed(hull, o.drawn, spikes(), b, even, level); shapes.set(level, v); return v; };
  return { even, tiles, spikes, pointed: pointedAt, spine, pipes, cables, guns, mixed, unused, limbs };
}
/** Whether both sides of a hull are the same, but for a few pixels. */
function isEven({ W, H, edge, scale, x }: Outline, mid: number): boolean {
  const fold = 2 * (mid - x) * scale; let n = 0, off = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (edge[j * W + i] > 0.3) { n++; const m = Math.round(fold - i); if (m < 0 || m >= W || edge[j * W + m] <= 0) off++; }
  return off < 0.02 * n;
}
