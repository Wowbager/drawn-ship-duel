/**
 * Splits a ship into its body and its outliers: components without hull around them that stick out of everything else. The body is drawn as if they
 * weren't there, so that it keeps a good outline, and each outlier is mounted on it as a piece of its own (mounts.ts).
 */
import { cellsOf, type Block, type Point, type ShipDesign } from '../../core/ship/design.ts';
import { partInfo, partOf } from '../../core/ship/parts.ts';
import { hullAt, WAYS, type BareSide } from './bare.ts';
import type { Grid } from './raster.ts';

export type Split = {
  /** Paper squares of the body, as "x,y". */
  body: Set<string>;
  outliers: Block[];
  /** Sides where the body may leave the drawn line: bare ones, and those where an outlier was taken off. */
  free: { x: number; y: number; out: Point }[];
};
/** At least this much of the ship stays body, however many parts stick out. */
const BODY = 0.5;
const at = (x: number, y: number) => `${x},${y}`;
const place = (k: string) => k.split(',').map(Number) as Point;

/** Connected groups of squares. */
function groups(cells: Set<string>): string[][] {
  const left = new Set(cells), out: string[][] = [];
  for (const start of cells) {
    if (!left.delete(start)) continue;
    const all = [start];
    for (const k of all) { const [x, y] = place(k); for (const [dx, dy] of WAYS) { const n = at(x + dx, y + dy); if (left.delete(n)) all.push(n); } }
    out.push(all);
  }
  return out;
}
/** Squares that belong to a full square of `k` by `k`. */
function solid(cells: Set<string>, k: number): Set<string> {
  const out = new Set<string>();
  for (const c of cells) { const [x, y] = place(c), all = Array.from({ length: k * k }, (_, i) => at(x + (i % k), y + Math.floor(i / k))); if (all.every((q) => cells.has(q))) for (const q of all) out.add(q); }
  return out;
}
/** The side of its field a weapon fires over. One that is half turned also needs the front free. */
export const fires = (b: Block): Point => (b.side && !b.slant ? [b.side === 'right' ? 1 : -1, 0] : [0, -1]);
export const isWeapon = (b: Block) => partInfo(partOf(b)).group === 'weapons';

export function splitShip(d: ShipDesign, sides: BareSide[], g: Grid, mask: Uint8Array, by: number): Split {
  const inside = hullAt(g, mask, by), cells = new Set<string>(), all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) {
    let n = 0;
    for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const v of [0.1, 0.3, 0.5, 0.7, 0.9]) if (inside(x + u, y + v)) n++;
    if (n > 12) cells.add(at(x, y));
  }
  // A ship that is thin all over has no body to mount anything on, and keeps its shape.
  if (!solid(cells, 2).size) return { body: cells, outliers: [], free: [] };
  // A large ship can have outliers two squares wide.
  const core = solid(cells, solid(cells, 8).size ? 3 : 2), own = new Map<Block, BareSide[]>();
  for (const s of sides) own.set(s.block, [...(own.get(s.block) ?? []), s]);
  /** The share of one side of a block that is bare. */
  const bare = (b: Block, out: Point) => (own.get(b) ?? []).filter((s) => s.out[0] === out[0] && s.out[1] === out[1]).length / (out[0] ? b.h : b.w);

  const thin = new Set<string>(), owner = new Map<string, Block>(), groupsOut: { blocks: Block[]; first: number }[] = [];
  for (const b of own.keys()) {
    const c = cellsOf(b).map(([x, y]) => at(x, y)).filter((k) => cells.has(k));
    if (!c.length) continue;
    if (c.filter((k) => core.has(k)).length * 2 < c.length && WAYS.filter((w) => bare(b, w) >= 0.5).length > 1) for (const k of c) { thin.add(k); owner.set(k, b); }
    else {
      const free = WAYS.filter((w) => bare(b, w) === 1).length, [fx, fy] = fires(b), beside = bare(b, [fy, fx]) === 1 || bare(b, [-fy, -fx]) === 1;
      if (free > 2) groupsOut.push({ blocks: [b], first: 1 }); else if (isWeapon(b) && beside && bare(b, [fx, fy]) === 1) groupsOut.push({ blocks: [b], first: 2 });
    }
  }
  for (const list of groups(thin)) groupsOut.push({ blocks: [...new Set(list.map((k) => owner.get(k)!))], first: 0 });
  // Both sides of a ship lose the same parts or none.
  const pairs = new Map<string, { blocks: Block[]; first: number }>();
  for (const { blocks, first } of groupsOut) {
    const key = String([first, ...blocks.map((b) => [Math.round(Math.abs(b.x + b.w / 2 - mid) * 2), b.y, b.w, b.h].join(' ')).sort()]), was = pairs.get(key);
    if (was) was.blocks.push(...blocks); else pairs.set(key, { blocks: [...blocks], first });
  }
  let body = cells, parts = groups(cells).length; const outliers: Block[] = [];
  for (const { blocks } of [...pairs.values()].sort((a, b) => a.first - b.first)) {
    const gone = new Set(blocks.flatMap((b) => cellsOf(b)).map(([x, y]) => at(x, y))), rest = new Set([...body].filter((k) => !gone.has(k))), now = groups(rest).length;
    // What holds the ship together is no outlier.
    if (rest.size < BODY * cells.size || now > parts || !solid(rest, 2).size) continue;
    body = rest; parts = now; outliers.push(...blocks);
  }
  const free: Split['free'] = sides.filter((s) => !outliers.includes(s.block));
  for (const b of outliers) for (const [x, y] of cellsOf(b)) for (const [dx, dy] of WAYS) if (body.has(at(x + dx, y + dy))) free.push({ x: x + 0.5 + dx / 2, y: y + 0.5 + dy / 2, out: [-dx, -dy] });
  return { body, outliers, free };
}
/** Takes the outliers out of the drawn hull. */
export function takeOff(g: Grid, mask: Uint8Array, { body, outliers }: Split, by: number) {
  const ROUND = 0.32;
  for (const b of outliers) for (let j = Math.max(0, Math.floor(((b.y - ROUND) * by - g.y) * g.scale)); j < Math.min(g.H, ((b.y + b.h + ROUND) * by - g.y) * g.scale); j++)
    for (let i = Math.max(0, Math.floor(((b.x - ROUND) * by - g.x) * g.scale)); i < Math.min(g.W, ((b.x + b.w + ROUND) * by - g.x) * g.scale); i++)
      if (!body.has(at(Math.floor(((i + 0.5) / g.scale + g.x) / by), Math.floor(((j + 0.5) / g.scale + g.y) / by)))) mask[j * g.W + i] = 0;
}
