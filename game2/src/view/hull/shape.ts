/** The shape of the body where nothing is drawn around it. A component fills its field on paper, but not on the ship: steps become long flowing lines. */
import type { Point } from '../../core/ship/design.ts';
import { WAYS } from './bare.ts';
import { blur, fillOutlines, type Grid } from './raster.ts';

/** How much of a corner is cut off at most, and how soft the rest gets, in paper squares. */
const CUT = 1.6, SOFT = 0.42;

/** The outlines of these squares, without points along straight lines. Holes run the other way round. */
export function around(cells: Set<string>): Point[][] {
  const from = new Map<string, Point[]>(), out: Point[][] = [];
  for (const k of cells) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of WAYS) if (!cells.has(`${x + dx},${y + dy}`)) {
      const cx = x + 0.5 + dx / 2, cy = y + 0.5 + dy / 2, a: Point = [cx + dy / 2, cy - dx / 2], b: Point = [cx - dy / 2, cy + dx / 2];
      from.set(String(a), [...(from.get(String(a)) ?? []), b]);
    }
  }
  // Where two squares only touch at a corner, two lines leave from it. The one that turns left keeps the squares together, on both sides of a ship.
  const turn = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  for (const [start, ends] of from) while (ends.length) {
    const line: Point[] = [], first = ends[0]; let a = start.split(',').map(Number) as Point, b = first;
    for (;;) {
      line.push(b);
      const ways = from.get(String(b))!, here = a, corner = b, next = ways.reduce((m, w) => (turn(here, corner, w) < turn(here, corner, m) ? w : m));
      if (next === first) break;
      ways.splice(ways.indexOf(next), 1); a = b; b = next;
    }
    ends.splice(ends.indexOf(first), 1);
    out.push(line.filter((q, i) => { const a = line[(i + line.length - 1) % line.length], b = line[(i + 1) % line.length]; return !((a[0] === q[0] && q[0] === b[0]) || (a[1] === q[1] && q[1] === b[1])); }));
  }
  return out;
}
/** Cuts every corner halfway along its lines, which turns stairs into slopes. */
const slanted = (o: Point[]): Point[] => o.flatMap((p, i): Point[] => [o[(i + o.length - 1) % o.length], o[(i + 1) % o.length]].map((q): Point => { const k = Math.min(0.5, CUT / Math.hypot(q[0] - p[0], q[1] - p[1])); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }));

/** Distance to that shape in pixels, less than 0 inside. Only means something near its edge. */
export function bodyShape(g: Grid, body: Set<string>, by: number): Float32Array {
  const { W, H } = g, solid = fillOutlines(g, around(body).map((o) => slanted(o).map(([x, y]): Point => [x * by, y * by])));
  // How grey a place is in a blurred picture says how far the edge is.
  const radius = Math.max(1, Math.round(g.scale * by * SOFT)), sigma = Math.sqrt(((2 * radius + 1) ** 2 - 1) / 4), grey = blur(Float32Array.from(solid), W, H, radius);
  return grey.map((v) => (0.5 - v) * 2.5 * sigma);
}
