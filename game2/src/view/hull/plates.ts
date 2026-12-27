/** Steps 3 and 4: irregular mirrored plates, joined into a few large zones. */
import type { Bounds, Outline } from './outline.ts';
import { FAMILIES, type Heat } from './heat.ts';

/** `x` counts from the middle line outwards, `y` from a little above the ship. In paper squares. */
export type Plate = { x0: number; y0: number; x1: number; y1: number };
/** Plates start this far above the ship. */
export const LEAD = 0.6;
/** Zones smaller than this many squares, or this share of the hull, join a neighbour. */
export const LEAST = { squares: 5, share: 0.055 };

export function platesOf(b: Bounds, cells: number, blocks: number): Plate[] {
  const out: Plate[] = [], size = Math.min(9, Math.max(1.6, cells / 52));
  let seed = Math.round(b.w * 31 + b.h * 17 + blocks);
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const cut = (x0: number, y0: number, x1: number, y1: number) => {
    const w = x1 - x0, h = y1 - y0;
    if (!((w * h > size * (0.7 + 0.8 * random()) || Math.max(w, h) > 3 * Math.min(w, h)) && Math.max(w, h) > 1)) { out.push({ x0, y0, x1, y1 }); return; }
    const k = 0.35 + 0.3 * random();
    if (w > h * (0.7 + 0.6 * random())) { cut(x0, y0, x0 + w * k, y1); cut(x0 + w * k, y0, x1, y1); }
    else { cut(x0, y0, x1, y0 + h * k); cut(x0, y0 + h * k, x1, y1); }
  };
  cut(0, 0, b.w / 2 + 0.7, b.h + 2 * LEAD);
  return out;
}

/** Looks up the plate at a paper position; both sides of the ship share their plates. */
export function plateMap(plates: Plate[], b: Bounds, scale: number): (x: number, y: number) => number {
  const W = Math.ceil((b.w / 2 + 0.7) * scale) + 1, H = Math.ceil((b.h + 2 * LEAD) * scale) + 1, map = new Uint16Array(W * H);
  plates.forEach((p, id) => {
    const x0 = Math.floor(p.x0 * scale), x1 = Math.min(W, Math.ceil(p.x1 * scale) + 1);
    for (let y = Math.floor(p.y0 * scale), end = Math.min(H, Math.ceil(p.y1 * scale) + 1); y < end; y++) map.fill(id, y * W + x0, y * W + x1);
  });
  return (x, y) => map[Math.min(H - 1, Math.max(0, Math.round((y - b.top + LEAD) * scale))) * W + Math.min(W - 1, Math.round(Math.abs(x - b.mid) * scale + 1e-6))];
}

/** The family of every plate, as an index into FAMILIES. */
export function zonesOf(count: number, plateAt: (x: number, y: number) => number, hull: Outline, heat: Heat, cells: number): { zone: number[]; area: Float32Array } {
  const { W, H, edge, scale } = hull, K = FAMILIES.length, step = Math.max(1, Math.round(scale / 5)), pixel = (step / scale) ** 2;
  const felt = Array.from({ length: count }, () => new Float32Array(K)), area = new Float32Array(count), near = Array.from({ length: count }, () => new Map<number, number>());
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
    if (edge[y * W + x] <= 0) continue;
    const px = x / scale + hull.x, py = y / scale + hull.y, p = plateAt(px, py);
    area[p] += pixel;
    for (let k = 0; k < K; k++) felt[p][k] += heat(k, px, py);
    for (const o of [x + step < W && edge[y * W + x + step] > 0 ? plateAt(px + step / scale, py) : p, y + step < H && edge[(y + step) * W + x] > 0 ? plateAt(px, py + step / scale) : p])
      if (o !== p) { near[p].set(o, (near[p].get(o) ?? 0) + 1); near[o].set(p, (near[o].get(p) ?? 0) + 1); }
  }
  const zone = felt.map((f) => f.indexOf(Math.max(...f))), least = Math.max(LEAST.squares, cells * LEAST.share);
  // The smallest zone joins the neighbour it touches most, until all are large enough.
  for (let round = 0; round < count; round++) {
    const seen = new Set<number>();
    let small: number[] | null = null, smallest = least;
    for (let p = 0; p < count; p++) {
      if (!area[p] || seen.has(p)) continue;
      const group = [p];
      let size = 0;
      seen.add(p);
      for (let i = 0; i < group.length; i++) { size += area[group[i]]; for (const o of near[group[i]].keys()) if (!seen.has(o) && zone[o] === zone[p]) { seen.add(o); group.push(o); } }
      if (size < smallest && group.some((m) => [...near[m].keys()].some((o) => zone[o] !== zone[p]))) { small = group; smallest = size; }
    }
    if (!small) break;
    const vote = new Float32Array(K);
    for (const p of small) for (const [o, n] of near[p]) if (zone[o] !== zone[p]) vote[zone[o]] += n;
    const to = vote.indexOf(Math.max(...vote));
    for (const p of small) zone[p] = to;
  }
  return { zone, area };
}
