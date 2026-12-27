/** Lays the blocks of a ship out anew: a small body with arms, and tanks at the ends of them. For the balance of deep tanks. */
import { classOf, fieldType } from '../src/core/ship/classes.ts';
import { ARMS } from '../src/core/ship/arms.ts';
import { parseDesign, type Block, type Point, type ShipDesign } from '../src/core/ship/design.ts';
import { levels } from '../src/core/ship/modifiers.ts';

/** Directions of the arms on the right side for each level, in degrees: 0 is to the right, 90 the tail. The left side mirrors them; nose and tail are on the middle line. */
export const FORMS: Record<1 | 2 | 3, number[][]> = { 1: [[0], [45]], 2: [[-35, 90], [30, 90]], 3: [[-45, 45], [-90, 0, 90]] };
const isTank = (b: Block) => b.symbol === 'tank' || b.symbol === 'armouredTank', isReactor = (b: Block) => b.symbol === 'reactor' || b.symbol === 'antimatter', size = (b: Block) => b.w * b.h;

/** The line around connected squares, clockwise. Holes are left out. */
function lineAround(cells: Set<string>): Point[] {
  const next = new Map<string, Point[]>(), add = (a: Point, b: Point) => { next.set(String(a), [...(next.get(String(a)) ?? []), b]); }, has = (x: number, y: number) => cells.has(`${x},${y}`);
  for (const key of cells) {
    const [x, y] = key.split(',').map(Number);
    if (!has(x, y - 1)) add([x, y], [x + 1, y]); if (!has(x + 1, y)) add([x + 1, y], [x + 1, y + 1]); if (!has(x, y + 1)) add([x + 1, y + 1], [x, y + 1]); if (!has(x - 1, y)) add([x, y + 1], [x, y]);
  }
  const first = [...next.keys()].map((k) => k.split(',').map(Number) as Point).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0], out: Point[] = [];
  let at = first, before: Point | null = null;
  // Where two corners touch, the line stays on its own side.
  do { const [cx, cy] = at, ways: Point[] = next.get(String(at))!, from: Point | null = before; out.push(at); before = at; at = (from && ways.length > 1 && ways.find(([x, y]) => (cx - from[0]) * (y - cy) - (cy - from[1]) * (x - cx) > 0)) || ways[0]; } while (String(at) !== String(first) && out.length < 2000);
  return out.filter((q, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length]; return !((q[0] === a[0] && q[0] === b[0]) || (q[1] === a[1] && q[1] === b[1])); });
}

/** One layout: a body of `bw` by `bh` on the right side, arms `long` and `wide`. Null when the blocks don't fit. */
function layout(d: ShipDesign, dirs: number[], long: number, wide: number, bw: number, bh: number): ShipDesign | null {
  const right = d.blocks.filter((b) => b.x >= 0), mid = bh / 2, rad = dirs.map((a) => (a * Math.PI) / 180), middle = (i: number) => Math.abs(dirs[i]) === 90, cells: Point[] = [];
  if (right.length * 2 !== d.blocks.length) return null;
  for (let y = Math.floor(mid - long - 2); y <= mid + long + 2; y++) for (let x = 0; x <= Math.max(bw, long + 1); x++) {
    const inArm = rad.some((a, i) => { const px = x + 0.5, py = y + 0.5 - mid, t = px * Math.cos(a) + py * Math.sin(a), s = Math.abs(py * Math.cos(a) - px * Math.sin(a)); return t > 0 && t <= long && (middle(i) ? x < Math.ceil(wide / 2) : s <= wide / 2 + 0.01); });
    if (inArm || (x < bw && y >= 0 && y < bh)) cells.push([x, y]);
  }
  const free = new Set(cells.map(String)), put: Block[] = [];
  /** Where `worth` is lowest. It gets the middle of the block. */
  const place = (b: Block, worth: (x: number, y: number) => number): boolean => {
    const under = (x: number, y: number) => Array.from({ length: size(b) }, (_, i) => `${x + (i % b.w)},${y + Math.floor(i / b.w)}`);
    let found: Point | null = null, least = Infinity;
    for (const [x, y] of cells) { const v = worth(x + b.w / 2, y + b.h / 2 - mid); if (v < least && under(x, y).every((q) => free.has(q))) { least = v; found = [x, y]; } }
    if (!found) return false;
    for (const q of under(...found)) free.delete(q);
    put.push({ ...b, x: found[0], y: found[1] });
    return true;
  };
  const load = dirs.map(() => 0), group = (ok: (b: Block) => boolean) => right.filter(ok).sort((a, b) => size(b) - size(a)), gun = (b: Block) => fieldType(b) === 'weapon', engine = (b: Block) => fieldType(b) === 'engine';
  for (const b of group(isTank)) {
    // An arm on the middle line gets its other half from the left side.
    const now = load.map((v, i) => v * (middle(i) ? 2 : 1)), i = now.indexOf(Math.min(...now)), a = rad[i]; load[i] += size(b);
    if (!place(b, (x, y) => 0.3 * Math.abs(y * Math.cos(a) - x * Math.sin(a)) - x * Math.cos(a) - y * Math.sin(a))) return null;
  }
  const near = (x: number, y: number) => Math.hypot(x, y);
  if (!group(isReactor).every((b) => place(b, near)) || !group(gun).every((b) => place(b, (x, y) => y + x * 0.1)) || !group(engine).every((b) => place(b, (x, y) => x * 0.1 - y)) || !group((b) => !isTank(b) && !isReactor(b) && !gun(b) && !engine(b)).every((b) => place(b, near))) return null;
  const other = { left: 'right', right: 'left' } as const;
  return parseDesign({ ...d, hull: [lineAround(new Set(cells.flatMap(([x, y]) => [`${x},${y}`, `${-x - 1},${y}`])))], blocks: put.flatMap((b) => [b, { ...b, x: -b.x - b.w, ...(b.side && { side: other[b.side] }) }]) });
}

/** The layout with the least hull that earns exactly this level, if one was found. */
export function onArms(d: ShipDesign, dirs: number[], level: number): ShipDesign | null {
  const c = classOf(d); if (!c) return null;
  const far = ARMS.far[c.id], area = d.blocks.reduce((n, b) => n + size(b), 0) / 2, wide = Math.max(2, ...d.blocks.filter(isTank).map((b) => b.w)), tries: { hull: number; of: [number, number, number, number] }[] = [];
  for (const w of [wide, wide + 1]) for (const long of [far + 1, far + 2, far + 3]) for (let bw = 1; bw <= 7; bw++) for (let bh = 2; bh <= 14; bh++) if (bw * bh < area * 1.1 && bw * bh > area * 0.3 && bh < bw * 4.4 && bw < bh * 1.1) tries.push({ hull: bw * bh + w * long, of: [long, w, bw, bh] });
  for (const t of tries.sort((a, b) => a.hull - b.hull).slice(0, 160)) { const made = layout(d, dirs, ...t.of); if (made && classOf(made)?.id === c.id && levels(made).arms === level) return made; }
  return null;
}
