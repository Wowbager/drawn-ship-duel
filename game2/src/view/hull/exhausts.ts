/** Where engine nozzles and flames come out of the hull. */
import { insidePoly, type Poly } from '../../core/geometry.ts';
import type { Block, ShipDesign } from '../../core/ship/design.ts';
import { partInfo, partOf } from '../../core/ship/parts.ts';
import { outlines } from '../../core/ship/stats.ts';

/** In paper squares. `way` is where the flame points: 0 back, -1 left, 1 right. */
export type Exhaust = { x: number; y: number; width: number; way: -1 | 0 | 1; /** The engine it belongs to is mounted outside the hull. */ mounted?: true; /** Only a little of it gets out from deep inside the hull: a faint trail, and none while the engine rests. */ covered?: true };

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
      // Those deeper inside the hull have no nozzle; see `seepsOf`.
      if (!covered(x, end + k)) out.push({ x, y: end + k, width: b.w, way: 0 });
    }
  }
  return out;
}

/**
 * Where a little exhaust gets out at the tail, so that every ship with an engine leaves a trail: behind engines deep inside the hull or in front of a hole in it,
 * and behind sideways ones if the ship has no others. Never where another exhaust already is. The hull shows nothing of it.
 */
export function seepsOf(d: ShipDesign, open: readonly Exhaust[]): Exhaust[] {
  const hull: Poly[] = outlines(d), out: Exhaust[] = [], low = Math.max(...hull.flat().map((p) => p.y));
  const engines = d.blocks.filter((b) => partInfo(partOf(b)).group === 'engines');
  const add = (b: Block) => {
    const x = b.x + b.w / 2, end = b.y + b.h, width = Math.min(b.w, b.h);
    let y = Math.max(end, low);
    while (y > end && !hull.some((p) => insidePoly(p, x, y - 0.05))) y -= 0.1;
    if ([...open, ...out].some((e) => !e.way && Math.abs(e.x - x) < (e.width + width) / 2 - 0.1 && e.y > y - 1)) return;
    out.push({ x, y: Math.max(y, end), width, way: 0, covered: true });
  };
  for (const b of engines) if (b.w <= b.h) add(b);
  if (!out.length && !open.some((e) => !e.way)) engines.forEach(add);
  return out;
}
