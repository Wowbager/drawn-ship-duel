/** Every change a player can make to the outlines of the hull. Pure, like blocks.ts. A change that would make an outline cross itself is refused. */
import { polyArea, type Vec } from '../../../core/geometry.ts';
import { cellsOf, LIMITS, type Point, type ShipDesign } from '../../../core/ship/design.ts';
import { outside } from '../../../core/ship/problems.ts';
import { mirrorX, twinPoint, type Fold, type Spot } from '../../../core/ship/mirror.ts';

export type { Spot } from '../../../core/ship/mirror.ts';
export type HullResult = { design: ShipDesign; at: Spot | null } | { why: string };

/** Points snap to half squares. */
export const SNAP = 0.5;
export const snap = (v: number) => Math.round(v / SNAP) * SNAP;
/** Two points closer than this would be impossible to pick apart. */
const CLOSE = 0.2;
const CROSSES = 'The outline would cross itself there.';

const turn = (a: Point, b: Point, c: Point) => { const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return Math.abs(v) < 1e-9 ? 0 : Math.sign(v); };
const within = (a: Point, b: Point, p: Point) => p[0] >= Math.min(a[0], b[0]) - 1e-9 && p[0] <= Math.max(a[0], b[0]) + 1e-9 && p[1] >= Math.min(a[1], b[1]) - 1e-9 && p[1] <= Math.max(a[1], b[1]) + 1e-9;
/** Touching counts. */
function meet(a: Point, b: Point, c: Point, d: Point): boolean {
  const s = [turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)];
  if (s[0] !== s[1] && s[2] !== s[3]) return true;
  return (s[0] === 0 && within(a, b, c)) || (s[1] === 0 && within(a, b, d)) || (s[2] === 0 && within(c, d, a)) || (s[3] === 0 && within(c, d, b));
}
/** How often an outline crosses or touches itself. */
export function crossings(o: readonly Point[]): number {
  const n = o.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = o[i], b = o[(i + 1) % n], c = o[(i + 2) % n];
    // The next line runs straight back over this one.
    if (turn(a, b, c) === 0 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) <= 0) sum++;
    for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && meet(a, b, o[j], o[(j + 1) % n])) sum++;
  }
  return sum;
}
const areaOf = (o: readonly Point[]) => polyArea(o.map(([x, y]) => ({ x, y })));

/** Drawn outlines may already cross somewhere; editing must only never make that worse. */
function check(d: ShipDesign, hull: Point[][], at: Spot | null, changed: Iterable<number>): HullResult {
  if (hull.flat().length > LIMITS.points) return { why: 'This hull has as many points as it can have.' };
  for (const k of new Set(changed)) {
    const o = hull[k], old = d.hull[k];
    if (o.some((p) => Math.abs(p[0]) > LIMITS.size || Math.abs(p[1]) > LIMITS.size)) return { why: 'That is too far away.' };
    if (areaOf(o) < Math.min(1, areaOf(old))) return { why: 'The hull would be too small.' };
    if (crossings(o) > crossings(old)) return { why: CROSSES };
  }
  for (const k of [0, 1] as const) { const v = hull.flat().map((p) => p[k]); if (Math.max(...v) - Math.min(...v) > LIMITS.size) return { why: `A ship can be ${LIMITS.size} squares long at most.` }; }
  return { design: { ...d, hull }, at };
}
const copy = (d: ShipDesign): Point[][] => d.hull.map((o) => o.map((p): Point => [p[0], p[1]]));
const crowded = (o: Point[], i: number) => o.some((p, k) => k !== i && Math.hypot(p[0] - o[i][0], p[1] - o[i][1]) < CLOSE);

export function movePoint(d: ShipDesign, s: Spot, x: number, y: number, fold: Fold = null): HullResult {
  const hull = copy(d), twin = twinPoint(d, s, fold), onLine = twin !== null && twin.outline === s.outline && twin.point === s.point;
  const at: Point = [onLine && fold !== null ? fold / 2 : x, y];
  hull[s.outline][s.point] = at;
  if (twin && !onLine && fold !== null) hull[twin.outline][twin.point] = [mirrorX(at[0], fold), y];
  if (crowded(hull[s.outline], s.point)) return { why: 'There is already a point there.' };
  return check(d, hull, s, twin ? [s.outline, twin.outline] : [s.outline]);
}

/** Adds a point on the line that starts at `s`. */
export function insertPoint(d: ShipDesign, s: Spot, x: number, y: number, fold: Fold = null): HullResult {
  const o = d.hull[s.outline], next = (s.point + 1) % o.length, hull = copy(d);
  const at: Spot = { outline: s.outline, point: s.point + 1 };
  const a = twinPoint(d, s, fold), b = twinPoint(d, { outline: s.outline, point: next }, fold);
  // The line that mirrors this one runs from the twin of its end to the twin of its start.
  const twinLine = fold !== null && a && b && a.outline === b.outline && (b.point + 1) % d.hull[a.outline].length === a.point ? b : null;
  const p: Point = [x, y], m: Point = [fold === null ? 0 : mirrorX(x, fold), y];
  if (!twinLine || Math.abs(m[0] - x) < 2 * CLOSE) {
    if (twinLine) p[0] = fold! / 2;
    hull[s.outline].splice(at.point, 0, p);
  } else if (twinLine.outline === s.outline && twinLine.point === s.point) {
    // One line across the middle gets both points, in the order in which they lie on it.
    const forward = Math.abs(o[s.point][0] - x) < Math.abs(o[s.point][0] - m[0]);
    hull[s.outline].splice(at.point, 0, ...(forward ? [p, m] : [m, p]));
    if (!forward) at.point++;
  } else {
    // From the back, so the first insertion doesn't shift the second.
    const jobs = [{ ...s, p }, { ...twinLine, p: m }].sort((q, r) => r.point - q.point);
    for (const j of jobs) hull[j.outline].splice(j.point + 1, 0, j.p);
    if (twinLine.outline === s.outline && twinLine.point < s.point) at.point++;
  }
  if (crowded(hull[at.outline], at.point)) return { why: 'There is already a point there.' };
  return check(d, hull, at, [s.outline, twinLine?.outline ?? s.outline]);
}

export function removePoint(d: ShipDesign, s: Spot, fold: Fold = null): HullResult {
  const twin = twinPoint(d, s, fold), gone = twin && (twin.outline !== s.outline || twin.point !== s.point) ? [s, twin] : [s];
  const hull = d.hull.map((o, k) => o.filter((_, i) => !gone.some((g) => g.outline === k && g.point === i)).map((p): Point => [p[0], p[1]]));
  if (hull.some((o) => o.length < 3)) return { why: 'An outline needs at least three points.' };
  return check(d, hull, null, gone.map((g) => g.outline));
}

/** Takes away a whole side pod. The blocks in it stay. */
export function removeOutline(d: ShipDesign, k: number): HullResult {
  if (d.hull.length < 2) return { why: 'A ship needs a hull.' };
  return { design: { ...d, hull: d.hull.filter((_, i) => i !== k) }, at: null };
}

/** A pod of its own around a block that lies completely outside the hull. */
export const canWrap = (d: ShipDesign, i: number) => outside(d, d.blocks[i]).length === cellsOf(d.blocks[i]).length;
export function wrapBlocks(d: ShipDesign, which: number[]): HullResult {
  const todo = which.filter((i) => canWrap(d, i));
  if (!todo.length) return { why: 'This field already touches the hull. Pull the points around it instead.' };
  if (d.hull.length + todo.length > LIMITS.outlines) return { why: `A ship can have ${LIMITS.outlines} separate parts at most.` };
  const boxes = todo.map((i): Point[] => { const { x, y, w, h } = d.blocks[i]; return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; });
  return check(d, [...copy(d), ...boxes], null, []);
}

/** The point closest to a place, within `reach` squares. */
export function pointAt(d: ShipDesign, x: number, y: number, reach: number, first: Spot | null = null): Spot | null {
  let best: Spot | null = null, least = reach;
  d.hull.forEach((o, outline) => o.forEach((p, point) => {
    let far = Math.hypot(p[0] - x, p[1] - y);
    // A chosen point is easier to grab than its neighbours.
    if (first && first.outline === outline && first.point === point) far *= 0.6;
    if (far < least) { least = far; best = { outline, point }; }
  }));
  return best;
}
/** The line closest to a place, as the point it starts at, and where on it. */
export function lineAt(d: ShipDesign, x: number, y: number, reach: number): (Spot & { on: Vec }) | null {
  let best: (Spot & { on: Vec }) | null = null, least = reach;
  d.hull.forEach((o, outline) => o.forEach((a, point) => {
    const b = o[(point + 1) % o.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const on = { x: a[0] + t * dx, y: a[1] + t * dy }, far = Math.hypot(on.x - x, on.y - y);
    if (far < least) { least = far; best = { outline, point, on }; }
  }));
  return best;
}
