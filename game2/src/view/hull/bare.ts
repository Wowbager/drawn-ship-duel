/**
 * Where a ship has no hull of its own around a component. The drawn line is a ship's outline only where it leaves some room; where it runs right
 * along a block, that block's own side is the outside of the ship. Such sides are bare, and the hull is free to leave the line there.
 */
import { cellsOf, type Block, type Point, type ShipDesign } from '../../core/ship/design.ts';
import { columnAt, smooth, type Grid } from './raster.ts';

/** One square's side of a bare block, in squares of the drawing. `out` points away from the block. */
export type BareSide = { x: number; y: number; out: Point; block: Block };
export const WAYS: readonly Point[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** A line this close to a block, in paper squares, is the block's own side. Lines drawn by hand are never exact. */
const CLOSE = 0.22;

/** Whether there is hull at a place of the drawing. `mask` is the drawn hull on the grid of the plan, `by` how many times larger than on paper that is. */
export const hullAt = (g: Grid, mask: Uint8Array, by: number) => (x: number, y: number) => { const i = columnAt(g, x * by), j = Math.floor((y * by - g.y) * g.scale); return i >= 0 && j >= 0 && i < g.W && j < g.H && mask[j * g.W + i] === 1; };

export function bareSides(d: ShipDesign, g: Grid, mask: Uint8Array, by: number): BareSide[] {
  const inside = hullAt(g, mask, by), taken = new Set(d.blocks.flatMap((b) => cellsOf(b)).map(String)), found = new Map<string, BareSide>();
  for (const block of d.blocks) for (const [x, y] of cellsOf(block)) for (const out of WAYS) {
    if (taken.has(String([x + out[0], y + out[1]]))) continue;
    // The hull must end here along the whole side, so a line that only cuts past a corner doesn't count.
    const ends = (t: number) => { const px = x + 0.5 + out[0] * 0.5 + out[1] * t, py = y + 0.5 + out[1] * 0.5 + out[0] * t; return inside(px - out[0] * CLOSE, py - out[1] * CLOSE) && !inside(px + out[0] * CLOSE, py + out[1] * CLOSE); };
    if ([-0.35, 0, 0.35].every(ends)) found.set(`${x},${y},${out}`, { x: x + 0.5 + out[0] * 0.5, y: y + 0.5 + out[1] * 0.5, out, block });
  }
  return [...found.values()];
}

/** From 0 to 1, how far the shape of the hull is free from the drawn line at each pixel: all the way within a square of these sides. */
export function freedom(sides: readonly { x: number; y: number; out: Point }[], g: Grid, by: number): Float32Array {
  const near = new Float32Array(g.W * g.H).fill(9), free = new Float32Array(g.W * g.H), reach = 1.4 * by;
  for (const s of sides) {
    const flat = s.out[1] !== 0, half = by / 2, w = (flat ? half : 0) + reach, h = (flat ? 0 : half) + reach, sx = s.x * by, sy = s.y * by;
    const x1 = Math.min(g.W, Math.ceil((sx + w - g.x) * g.scale)), y1 = Math.min(g.H, Math.ceil((sy + h - g.y) * g.scale));
    for (let j = Math.max(0, Math.floor((sy - h - g.y) * g.scale)); j < y1; j++) for (let i = Math.max(0, Math.floor((sx - w - g.x) * g.scale)); i < x1; i++) {
      const dx = Math.abs((i + 0.5) / g.scale + g.x - sx), dy = Math.abs((j + 0.5) / g.scale + g.y - sy), o = j * g.W + i;
      // Beside its ends the hull closes sooner than behind it.
      const away = Math.hypot(Math.max(0, (flat ? dx : dy) - half) * 2, flat ? dy : dx);
      if (away < near[o]) { near[o] = away; free[o] = 1 - smooth(by, reach, away); }
    }
  }
  return free;
}
