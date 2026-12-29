/**
 * The cooling plates of quick loaders. They are laid for each ship: a row down its middle, the rest evenly over what is left, and smaller ones
 * where the fields are most mixed up. So they bend around rings and arms, and none is cut to a splinter.
 */
import type { Bounds, Outline } from './outline.ts';
import { hash, pixelAt } from './raster.ts';

export type Tile = { x: number; y: number; /** A random number of its own. */ id: number; /** Where it lies on the map of distances to the guns, 0 to 1. */ rank: number; /** At the edge of the hull, and which way the edge runs there. */ outer: boolean; along: readonly [number, number] };
/** One place on the plates: how far it is from the nearest gap, and where it lies as seen from the middle of its plate. */
export type OnTile = { tile: Tile; gap: number; dx: number; dy: number };
export type Tiles = { all: Tile[]; at(x: number, y: number): OnTile };

/** Squares between the middles of two plates on a ship of `cells` squares. */
const apartOn = (cells: number) => 2.05 * Math.max(1, cells / 150) ** 0.25;
const ROUNDS = 5;

export function tilesOf(hull: Outline, b: Bounds, even: boolean, mixed: Float32Array, guns: Float32Array): Tiles {
  const { W, H, edge, scale } = hull, places: { x: number; y: number; w: number; r: number }[] = []; let cells = 0;
  for (const e of edge) if (e > 0) cells += 1 / scale / scale;
  const apart = apartOn(cells), step = cells > 500 ? 4 : 2;
  for (let j = 0; j < H; j += step) for (let i = 0; i < W; i += step) {
    const k = j * W + i, x = i / scale + hull.x; if (edge[k] <= 0 || (even && x < b.mid)) continue;
    places.push({ x, y: j / scale + hull.y, w: 2 - mixed[k], r: apart * (0.72 + 0.4 * mixed[k]) });
  }
  // The middle first: plates that lie across it look the same on both sides, and no gap runs down the ship.
  let seeds: { x: number; y: number; middle: boolean }[] = [];
  const free = (x: number, y: number, r: number) => seeds.every((s) => Math.hypot(s.x - x, s.y - y) >= r);
  if (even) for (const p of places) if (p.x < b.mid + step / scale && edge[pixelAt(hull, b.mid, p.y)] > 0.3 && free(b.mid, p.y, p.r)) seeds.push({ x: b.mid, y: p.y, middle: true });
  const mixedUp = places.map((p, n) => ({ p, k: hash(n, 17, 5) })).sort((p, q) => p.k - q.k);
  for (const { p } of mixedUp) if ((!even || p.x > b.mid + 0.55 * apart) && free(p.x, p.y, p.r)) seeds.push({ x: p.x, y: p.y, middle: false });
  if (!seeds.length) seeds = [{ x: b.mid, y: b.top + b.h / 2, middle: true }];
  // Each moves to the middle of its plate a few times, which evens them out.
  for (let round = 0; round < ROUNDS; round++) {
    const sum = seeds.map(() => [0, 0, 0]);
    for (const p of places) { let n = 0, least = Infinity; for (let k = 0; k < seeds.length; k++) { const d = (seeds[k].x - p.x) ** 2 + (seeds[k].y - p.y) ** 2; if (d < least) { least = d; n = k; } } const s = sum[n]; s[0] += p.x * p.w; s[1] += p.y * p.w; s[2] += p.w; }
    seeds = seeds.map((s, n) => (sum[n][2] ? { ...s, x: s.middle && even ? b.mid : sum[n][0] / sum[n][2], y: sum[n][1] / sum[n][2] } : s));
  }
  const all = seeds.map((s, n): Tile => {
    const i = pixelAt(hull, s.x, s.y), g = Math.round(scale * 0.4), dx = (edge[i + g] ?? 0) - (edge[i - g] ?? 0), dy = (edge[i + g * W] ?? 0) - (edge[i - g * W] ?? 0), long = Math.hypot(dx, dy);
    return { x: s.x, y: s.y, id: hash(n, 3, 29), rank: guns[i], outer: edge[i] < apart * 0.75, along: s.middle && even ? [1, 0] : long > 1e-3 ? [-dy / long, dx / long] : [1, 0] };
  });

  // Only a few plates are near any place, and each small square remembers which.
  const SQUARE = 0.5, WIDE = 4096, known = new Map<number, Tile[]>();
  const nearby = (x: number, y: number) => {
    const i = Math.floor(x / SQUARE), j = Math.floor(y / SQUARE), key = (j + 512) * WIDE + i + 512; let list = known.get(key);
    if (!list) { const u = (i + 0.5) * SQUARE, v = (j + 0.5) * SQUARE, far = all.map((t) => Math.hypot(t.x - u, t.y - v)), least = Math.min(...far); known.set(key, (list = all.filter((_, n) => far[n] <= least + 1 + 2 * SQUARE))); }
    return list;
  };
  const at = (x: number, y: number): OnTile => {
    const u = even ? b.mid + Math.abs(x - b.mid) : x, list = nearby(u, y); let tile = list[0], least = Infinity;
    for (const t of list) { const d = (t.x - u) ** 2 + (t.y - y) ** 2; if (d < least) { least = d; tile = t; } }
    // Its own mirror picture is a neighbour as well.
    let gap = even && tile.x > b.mid + 1e-6 ? u - b.mid : 9;
    for (const t of list) if (t !== tile) gap = Math.min(gap, ((t.x - u) ** 2 + (t.y - y) ** 2 - least) / (2 * Math.hypot(t.x - tile.x, t.y - tile.y) || 1));
    return { tile, gap, dx: u - tile.x, dy: y - tile.y };
  };
  return { all, at };
}
