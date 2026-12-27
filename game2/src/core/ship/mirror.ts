/** Mirroring left and right. A fold is twice the x of the middle line, so it is always a whole number and mirrored blocks land on whole squares. */
import type { Block, Point, ShipDesign } from './design.ts';

export type Fold = number | null;

export const mirrorX = (x: number, fold: number) => fold - x;
export function mirrorBlock(b: Block, fold: number): Block {
  const { side, ...rest } = b;
  return { ...rest, x: fold - b.x - b.w, ...(side && { side: side === 'left' ? 'right' : 'left' }) };
}
const same = (a: Block, b: Block) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.symbol === b.symbol && a.side === b.side && a.slant === b.slant;

/** Its own number for a block across the middle line, null when nothing mirrors it. */
export function twinBlock(d: ShipDesign, i: number, fold: Fold): number | null {
  if (fold === null) return null;
  const m = mirrorBlock(d.blocks[i], fold);
  if (same(m, d.blocks[i])) return i;
  const k = d.blocks.findIndex((b) => same(b, m));
  return k < 0 ? null : k;
}

/** Hand-drawn outlines are never quite even. */
const NEAR = 0.4;
export type Spot = { outline: number; point: number };
/** The point that mirrors this one, its own place if it lies on the middle line, or null. */
export function twinPoint(d: ShipDesign, s: Spot, fold: Fold): Spot | null {
  if (fold === null) return null;
  const [x, y] = d.hull[s.outline][s.point], mx = mirrorX(x, fold);
  if (Math.abs(mx - x) < NEAR) return s;
  let best: Spot | null = null, least = NEAR;
  d.hull.forEach((o, outline) => o.forEach((p: Point, point) => { const far = Math.hypot(p[0] - mx, p[1] - y); if (far < least) { least = far; best = { outline, point }; } }));
  return best;
}

/** The middle line that fits the ship best: most squares mirrored, then closest to the middle of the hull. */
export function findFold(d: ShipDesign): number {
  const xs = d.hull.flat().map((p) => p[0]), sum = Math.min(...xs) + Math.max(...xs), half = (Math.max(...xs) - Math.min(...xs)) / 2;
  let best = Math.round(sum), most = -1;
  // From the middle of the hull outwards, so the closest wins when several fit equally well.
  for (let k = 0; k <= half; k++) for (const fold of k ? [Math.round(sum) + k, Math.round(sum) - k] : [Math.round(sum)]) {
    const n = d.blocks.reduce((v, b, i) => v + (twinBlock(d, i, fold) === null ? 0 : b.w * b.h), 0);
    if (n > most) { most = n; best = fold; }
  }
  return best;
}
