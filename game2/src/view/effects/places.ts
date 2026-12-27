/** Small geometry for effects. */
import { insidePoly, type Poly } from '../../core/geometry.ts';

/** 0 inside any of the outlines, 1 outside all of them. Cheaper than a real distance, which effects don't need. */
export const outsideOf = (hull: readonly Poly[], x: number, y: number) => (hull.some((p) => insidePoly(p, x, y)) ? 0 : 1);

/** A jagged line from a to b, as x, y, x, y. Every halving moves the middle aside by up to `rough` of its length. */
export function jagged(ax: number, ay: number, bx: number, by: number, rough: number, halvings: number, random: () => number): number[] {
  let p = [ax, ay, bx, by];
  for (let i = 0; i < halvings; i++) {
    const q = [p[0], p[1]];
    for (let k = 2; k < p.length; k += 2) {
      const dx = p[k] - p[k - 2], dy = p[k + 1] - p[k - 1], o = (random() - 0.5) * rough;
      q.push((p[k - 2] + p[k]) / 2 - dy * o, (p[k - 1] + p[k + 1]) / 2 + dx * o, p[k], p[k + 1]);
    }
    p = q;
  }
  return p;
}
