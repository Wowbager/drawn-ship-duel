/** Turns blocks and outlines into exact lines. Only a player's own photo looks drawn by hand. */
import { cellsOf, type Block, type Point } from '../core/ship/design.ts';
import { partInfo, partOf } from '../core/ship/parts.ts';
import { isShaped, symbolIn, type Line } from './symbols.ts';

export type Drawn = Pick<Block, 'symbol' | 'w' | 'h' | 'side' | 'slant'>;
/** SVG path data for one block, from its top-left corner. */
export type BlockPaths = { box: string; symbol: string; /** Thicker than the rest. */ dots: string };

const n = (v: number) => String(Math.round(v * 1000) / 1000);
type Points = readonly (readonly number[])[];
const straight = (p: Points): string => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
/** Rounded through the middles of the points, so rings are round. */
function curve(p: Points): string {
  const last = p.length - 1;
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 1; i < last; i++) d += `Q${n(p[i][0])} ${n(p[i][1])} ${n(i === last - 1 ? p[last][0] : (p[i][0] + p[i + 1][0]) / 2)} ${n(i === last - 1 ? p[last][1] : (p[i][1] + p[i + 1][1]) / 2)}`;
  return d;
}
const line = (l: Line) => (l.curve ? curve(l.points) : straight(l.points));

/** How far a slanted notch sticks out. */
const SLANTED = 0.24;
const hasNotch = (b: Drawn) => !!b.side && !!partInfo(partOf(b)).weapon?.sideways;

export function blockPaths(b: Drawn): BlockPaths {
  const { w, h } = b;
  let box = '';
  if (b.symbol === 'empty') for (const dash of dashes(w, h)) box += straight(dash);
  else if (isShaped(b)) for (const side of border(b)) box += straight(side);
  else box = straight([[0, 0], [w, 0], [w, h], [0, h], [0, 0]]);
  if (hasNotch(b) && b.slant) {
    // Across the upper corner, for halfway between forward and the side.
    const e = b.side === 'right' ? w : 0, d = b.side === 'right' ? 1 : -1, c = Math.min(0.34, h * 0.32, w * 0.32), out = SLANTED;
    box += straight([[e - d * c, 0], [e - d * (c - out), -out], [e + d * out, c - out], [e, c]]);
  } else if (hasNotch(b)) {
    const e = b.side === 'right' ? w : 0, d = b.side === 'right' ? 0.32 : -0.32, m = h / 2, half = Math.min(0.35, h * 0.32);
    box += straight([[e, m - half], [e + d, m - half], [e + d, m + half], [e, m + half]]);
  }
  const lines = symbolIn(b.symbol, w, h), draw = (dots: boolean) => lines.filter((l) => !!l.dot === dots).map(line).join('');
  return { box, symbol: draw(false), dots: draw(true) };
}

/** The box of an empty field: short strokes, one at every corner. They are part of the path, so every picture shows them without knowing about dashes. */
function dashes(w: number, h: number): number[][][] {
  // A little inside, or the solid line of a neighbour would hide them.
  const e = 0.09, corners = [[e, e], [w - e, e], [w - e, h - e], [e, h - e], [e, e]];
  return corners.slice(1).flatMap(([bx, by], i) => {
    const [ax, ay] = corners[i], long = Math.abs(bx - ax) + Math.abs(by - ay), n = Math.max(3, 2 * Math.round(long) + 1), at = (t: number) => [ax + (bx - ax) * t, ay + (by - ay) * t];
    // Strokes and gaps take turns, starting and ending with a stroke.
    return Array.from({ length: (n + 1) / 2 }, (_, k) => [at((2 * k) / n), at((2 * k + 1) / n)]);
  });
}

/** The border of a shaped block as closed runs of corners. */
function border(b: Drawn): number[][][] {
  const cells = cellsOf({ ...b, x: 0, y: 0 }), has = new Set(cells.map((c) => c.join())), next = new Map<string, number[]>();
  // Clockwise edges chain into one loop, because these shapes have no holes.
  for (const [i, j] of cells) for (const [di, dj, x0, y0, x1, y1] of [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1], [0, 1, 1, 1, 0, 1], [-1, 0, 0, 1, 0, 0]])
    if (!has.has(`${i + di},${j + dj}`)) next.set(`${i + x0},${j + y0}`, [i + x1, j + y1]);
  const out: number[][][] = [];
  while (next.size) {
    const start = next.keys().next().value!, loop = [start.split(',').map(Number)];
    for (let key = start; next.has(key);) { const to = next.get(key)!; next.delete(key); loop.push(to); key = to.join(); }
    out.push(loop.filter((c, i) => !i || i === loop.length - 1 || (c[0] - loop[i - 1][0]) * (loop[i + 1][1] - c[1]) !== (c[1] - loop[i - 1][1]) * (loop[i + 1][0] - c[0])));
  }
  return out;
}

export const hullPath = (outline: readonly Point[]): string => straight([...outline, outline[0]]);
export const notchRoom = (b: Drawn): { left: number; right: number; top: number } => ({ left: hasNotch(b) && b.side === 'left' ? 0.32 : 0, right: hasNotch(b) && b.side === 'right' ? 0.32 : 0, top: hasNotch(b) && b.slant ? SLANTED : 0 });
