/** Where engine nozzles and flames come out of the hull. */
import { insidePoly, type Poly } from '../../core/geometry.ts';
import type { Block, ShipDesign } from '../../core/ship/design.ts';
import { partInfo, partOf } from '../../core/ship/parts.ts';
import { outlines } from '../../core/ship/stats.ts';

/** In paper squares. `way` is where the flame points: 0 back, -1 left, 1 right. */
export type Exhaust = { x: number; y: number; width: number; way: -1 | 0 | 1; /** The engine it belongs to is mounted outside the hull. */ mounted?: true };

export function exhaustsOf(d: ShipDesign, axis: number, outliers: readonly Block[] = []): Exhaust[] {
  const hull: Poly[] = outlines(d), covered = (x: number, y: number) => hull.some((p) => insidePoly(p, x, y)), out: Exhaust[] = [];
  for (const b of d.blocks) {
    const part = partOf(b);
    if (partInfo(part).group !== 'engines') continue;
    if (outliers.includes(b)) {
      const way = b.w <= b.h ? 0 : b.x + b.w / 2 > axis ? 1 : -1;
      out.push({ x: way ? (way > 0 ? b.x + b.w : b.x) : b.x + b.w / 2, y: way ? b.y + b.h / 2 : b.y + b.h, width: way ? Math.min(1, b.h) * 0.7 : b.w * 0.8, way, mounted: true });
      continue;
    }
    // A wide engine turns the ship: its flame goes sideways, away from the middle.
    if (b.w > b.h) {
      const way = b.x + b.w / 2 > axis ? 1 : -1, y = b.y + b.h / 2, from = way > 0 ? b.x + b.w : b.x;
      let k = -0.4;
      while (covered(from + way * k, y) && k < 1.5) k += 0.1;
      if (!covered(from + way * k, y)) out.push({ x: from + way * k, y, width: Math.min(1, b.h) * 0.7, way });
    } else {
      const x = b.x + b.w / 2, end = b.y + b.h;
      let k = -0.5;
      while (covered(x, end + k) && k < 2.2) k += 0.1;
      // Engines buried deep inside the hull show nothing.
      if (!covered(x, end + k)) out.push({ x, y: end + k, width: b.w, way: 0 });
    }
  }
  return out;
}
