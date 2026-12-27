/**
 * Arms with tanks at their ends, which is what deep tanks are earned with. Everything is measured from the middle of all reactors:
 * - An arm is a group of tanks that touch each other, far enough from that middle. How far follows the hull, so bent arms count in full.
 * - Its direction is the straight line from the middle, and any two arms are at least 45 degrees apart.
 * - Open space lies between neighbouring arms, or any large plate with tanks in its corners would do. Arms on opposite sides have the ship between them.
 * - Each holds a fair share of the tanks, so that one crumb per arm isn't enough.
 */
import { CLASSES, classOf, type ClassId } from './classes.ts';
import { cellsOf, remembered, type Block, type Point, type ShipDesign } from './design.ts';

export const ARMS = {
  /** Squares from the middle of the reactors, along the hull. A compact ship of the class doesn't reach that far. */
  far: { scout: 4, frigate: 6, cruiser: 9 } as Record<ClassId, number>,
  /** Degrees between two arms, and from how many on they count as opposite. */
  apart: 45, opposite: 135,
  /** Share of the straight line between two neighbours that is outside the hull. */
  open: 0.3,
  /** Of what each arm would hold if all tanks were dealt out evenly. */
  share: 0.5,
};
/** Why tanks are not the end of an arm: too close to the reactors, too close to another arm, hull all the way to the next one, or too few of them. */
export type Missing = 'near' | 'beside' | 'closed' | 'few';
export type TankGroup = {
  /** Middle of the group. */
  x: number; y: number;
  /** Squares it covers. */
  size: number;
  /** Squares to the middle of the reactors, along the hull. Infinity when no hull leads there. */
  far: number;
  /** From the group to the middle of the reactors, along the hull. */
  way: Point[];
  counts: boolean; missing?: Missing;
};
export type Arms = { count: number; /** What the class asks for. */ far: number; /** Of the reactors, or null without any. */ middle: Point | null; groups: TankGroup[] };

const TANKS: ReadonlySet<Block['symbol']> = new Set(['tank', 'armouredTank']), REACTORS: ReadonlySet<Block['symbol']> = new Set(['reactor', 'antimatter']);
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const, EPS = 1e-6;
/** With more groups than this only the largest are tried. */
const MOST = 12;

/** The squares of the ship: hull whose middle is inside a line, and everything a block stands on. */
function squaresOf(d: ShipDesign) {
  const xs = [...d.hull.flat().map((p) => p[0]), ...d.blocks.flatMap((b) => [b.x, b.x + b.w])], ys = [...d.hull.flat().map((p) => p[1]), ...d.blocks.flatMap((b) => [b.y, b.y + b.h])];
  const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), W = Math.ceil(Math.max(...xs)) - x0, H = Math.ceil(Math.max(...ys)) - y0, on = new Uint8Array(W * H);
  for (const o of d.hull) for (let j = 0; j < H; j++) {
    const y = y0 + j + 0.5, cuts: number[] = [];
    o.forEach((a, i) => { const b = o[(i + 1) % o.length]; if (a[1] > y !== b[1] > y) cuts.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); });
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let i = Math.max(0, Math.ceil(cuts[k] - x0 - 0.5)); i < W && x0 + i + 0.5 < cuts[k + 1]; i++) on[j * W + i] = 1;
  }
  for (const b of d.blocks) for (const [x, y] of cellsOf(b)) on[(y - y0) * W + x - x0] = 1;
  const at = (x: number, y: number) => (x < x0 || y < y0 || x >= x0 + W || y >= y0 + H ? -1 : (y - y0) * W + x - x0);
  return { W, H, x0, y0, on, at, has: (x: number, y: number) => { const n = at(x, y); return n >= 0 && on[n] === 1; } };
}
type Squares = ReturnType<typeof squaresOf>;

/** How far every square is from a place, and which square comes before it. No step cuts a corner of the hull. */
function waysFrom(q: Squares, cx: number, cy: number) {
  const far = new Float64Array(q.W * q.H).fill(Infinity), before = new Int32Array(q.W * q.H).fill(-1);
  let near = Infinity;
  const off = (n: number) => Math.hypot(q.x0 + (n % q.W) + 0.5 - cx, q.y0 + Math.floor(n / q.W) + 0.5 - cy);
  for (let n = 0; n < q.on.length; n++) if (q.on[n]) near = Math.min(near, off(n));
  // All squares that are as close start together, so both sides of a ship get the same. Steps are 1 or 1.41 long, so rings of half a step keep the order.
  const rings: number[][] = [[]];
  for (let n = 0; n < q.on.length; n++) if (q.on[n] && off(n) <= near + EPS) { far[n] = near; rings[0].push(n); }
  for (let r = 0; r < rings.length; r++) for (const n of rings[r] ?? []) {
    if (Math.floor((far[n] - near + EPS) * 2) !== r) continue;
    const x = q.x0 + (n % q.W), y = q.y0 + Math.floor(n / q.W);
    for (const [dx, dy] of STEPS) {
      if (!q.has(x + dx, y + dy) || (dx && dy && !(q.has(x + dx, y) && q.has(x, y + dy)))) continue;
      const m = q.at(x + dx, y + dy), v = far[n] + (dx && dy ? Math.SQRT2 : 1);
      if (v < far[m] - EPS) { far[m] = v; before[m] = n; (rings[Math.floor((v - near + EPS) * 2)] ??= []).push(m); }
    }
  }
  return { far, before };
}

/** Tanks that touch side by side belong together. */
function tankGroups(d: ShipDesign): Point[][] {
  const left = new Map(d.blocks.filter((b) => TANKS.has(b.symbol)).flatMap((b) => cellsOf(b)).map((c) => [String(c), c])), out: Point[][] = [];
  for (const [key, first] of left) {
    left.delete(key);
    const group = [first];
    for (const [x, y] of group) for (const [dx, dy] of STEPS.slice(0, 4)) { const k = `${x + dx},${y + dy}`, c = left.get(k); if (c) { left.delete(k); group.push(c); } }
    out.push(group);
  }
  return out;
}

/** Share of the straight line between two places that lies outside the ship. On the border between two squares both count half. */
function openBetween(q: Squares, a: TankGroup, b: TankGroup): number {
  const N = 60;
  let out = 0;
  for (let i = 0; i <= N; i++) { const x = a.x + ((b.x - a.x) * i) / N, y = a.y + ((b.y - a.y) * i) / N; for (const e of [-EPS, EPS]) if (!q.has(Math.floor(x + e), Math.floor(y + EPS))) out += 0.5; }
  return out / (N + 1);
}

export const armsOf = remembered((d): Arms => {
  const far = ARMS.far[(classOf(d) ?? CLASSES[CLASSES.length - 1]).id], hearts = d.blocks.filter((b) => REACTORS.has(b.symbol)).flatMap((b) => cellsOf(b)), found = tankGroups(d);
  if (!hearts.length || !found.length) return { count: 0, far, middle: null, groups: [] };
  const mean = (of: readonly Point[], k: 0 | 1) => of.reduce((n, c) => n + c[k], 0) / of.length + 0.5, cx = mean(hearts, 0), cy = mean(hearts, 1), q = squaresOf(d), ways = waysFrom(q, cx, cy);
  const groups = found.map((cells): TankGroup => {
    const x = mean(cells, 0), y = mean(cells, 1), off = (c: Point) => Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y), start = cells.reduce((a, b) => (off(b) < off(a) - EPS ? b : a)), way: Point[] = [[x, y]];
    for (let n = q.at(...start); n >= 0; n = ways.before[n]) way.push([q.x0 + (n % q.W) + 0.5, q.y0 + Math.floor(n / q.W) + 0.5]);
    return { x, y, size: cells.length, far: cells.reduce((n, c) => n + ways.far[q.at(...c)], 0) / cells.length, way: [...way.filter(([u, v], i) => !i || (Math.hypot(u - x, v - y) > 1.2 && Math.hypot(u - cx, v - cy) > 1.2)), [cx, cy]], counts: false };
  });
  const total = groups.reduce((n, g) => n + g.size, 0), angle = new Map(groups.map((g) => [g, (Math.atan2(g.y - cy, g.x - cx) * 180) / Math.PI])), between = (a: TankGroup, b: TankGroup) => { const v = Math.abs(angle.get(a)! - angle.get(b)!); return Math.min(v, 360 - v); };
  // Ordered by what can be measured, so that the order in which blocks were drawn doesn't matter.
  const able = groups.filter((g) => Number.isFinite(g.far) && g.far >= far - EPS).sort((a, b) => b.size - a.size || b.far - a.far || a.y - b.y || a.x - b.x).slice(0, MOST).sort((a, b) => angle.get(a)! - angle.get(b)!);
  const beside = able.map((a) => able.map((b) => a !== b && between(a, b) < ARMS.apart - EPS)), closed = able.map((a) => able.map((b) => a !== b && between(a, b) < ARMS.opposite - EPS && openBetween(q, a, b) < ARMS.open));
  let best: number[] = [];
  for (let m = 1; m < 1 << able.length; m++) {
    const some = able.flatMap((_, i) => ((m >> i) & 1 ? [i] : []));
    if (some.length <= best.length || some.some((i) => able[i].size < (ARMS.share * total) / some.length)) continue;
    if (some.length > 1 && some.some((i, k) => closed[i][some[(k + 1) % some.length]] || some.some((j) => beside[i][j]))) continue;
    best = some;
  }
  for (const i of best) able[i].counts = true;
  for (const g of groups) {
    if (g.counts) continue;
    const i = able.indexOf(g);
    g.missing = i < 0 ? (g.far >= far ? 'few' : 'near') : best.some((j) => beside[i][j]) ? 'beside' : best.some((j) => closed[i][j]) || (!best.length && closed[i].some(Boolean)) ? 'closed' : 'few';
  }
  return { count: best.length, far, middle: [cx, cy], groups };
});
