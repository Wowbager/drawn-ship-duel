/** Step 2: every component spreads into its surroundings, by family. */
import { cellsOf, type ShipDesign } from '../../core/ship/design.ts';
import { partInfo, partOf, type Group } from '../../core/ship/parts.ts';
import { MARGIN, type Bounds } from './outline.ts';
import { blur } from './raster.ts';

/** Hull surfaces. Weapons are missing on purpose: they must not show, so the hull above them is plain. */
export const FAMILIES = ['plain', 'power', 'storage', 'armour', 'shield', 'engines', 'boosters'] as const;
export type Family = (typeof FAMILIES)[number];
export const familyOf = (g: Group): Family => (g === 'weapons' ? 'plain' : g);

/** Samples per paper square. */
const FINE = 5;
/** How strongly bare hull holds its ground against the families around it. */
const PLAIN = 0.17;

/** How strongly a family is felt at a paper position. */
export type Heat = (family: number, x: number, y: number) => number;

export function heatOf(d: ShipDesign, b: Bounds, cells: number): Heat {
  const x0 = b.left - MARGIN, y0 = b.top - MARGIN, W = Math.ceil((b.w + 2 * MARGIN) * FINE), H = Math.ceil((b.h + 2 * MARGIN) * FINE);
  const reach = Math.max(1, Math.round(Math.min(1.9, Math.max(0.75, 0.085 * Math.sqrt(cells))) * FINE)), axis = (b.mid - x0) * FINE;
  const maps = FAMILIES.map((_, k): Float32Array | null => {
    if (!k) return null;
    const m = new Float32Array(W * H);
    let any = false;
    for (const block of d.blocks) {
      if (FAMILIES.indexOf(familyOf(partInfo(partOf(block)).group)) !== k) continue;
      any = true;
      for (const [i, j] of cellsOf(block)) for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) {
        const u = Math.round((i - x0) * FINE + x), v = Math.round((j - y0) * FINE + y);
        // A block can lie outside a badly drawn outline.
        if (u >= 0 && u < W && v >= 0 && v < H) m[v * W + u] = 1;
      }
    }
    if (!any) return null;
    const soft = blur(m, W, H, reach), even = new Float32Array(soft.length);
    // Left and right are averaged, so that the hull comes out symmetrical.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) even[y * W + x] = (soft[y * W + x] + soft[y * W + Math.min(W - 1, Math.max(0, Math.round(2 * axis - x - 1)))]) / 2;
    return even;
  });
  return (k, x, y) => {
    if (!k) return PLAIN;
    const m = maps[k];
    if (!m) return 0;
    const u = Math.min(W - 1.001, Math.max(0, (x - x0) * FINE - 0.5)), v = Math.min(H - 1.001, Math.max(0, (y - y0) * FINE - 0.5));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, o = j * W + i;
    return (m[o] * (1 - a) + m[o + 1] * a) * (1 - c) + (m[o + W] * (1 - a) + m[o + W + 1] * a) * c;
  };
}
