/** Turns blocks and outlines into the slightly unsteady lines of a ballpoint pen. The same seed always gives the same lines. */
import { cellsOf, type Block, type Point } from '../core/ship/design.ts';
import { partInfo, partOf } from '../core/ship/parts.ts';
import { seededRandom } from '../core/geometry.ts';
import { isShaped, symbolIn, type Line } from './symbols.ts';

export type Drawn = Pick<Block, 'symbol' | 'w' | 'h' | 'side'>;
/** SVG path data for one block, from its top-left corner. */
export type BlockPaths = { box: string; symbol: string; /** Thicker than the rest. */ dots: string };

const n = (v: number) => String(Math.round(v * 100) / 100);
const seedOf = (text: string) => { let s = 2166136261; for (let i = 0; i < text.length; i++) s = Math.imul(s ^ text.charCodeAt(i), 16777619); return s >>> 0; };

function pen(seed: number) {
  const rnd = seededRandom(seed), shake = (by: number) => (rnd() - 0.5) * by;
  /** Straight lines bow a little; long ones are drawn in several goes. */
  const straight = (pts: readonly (readonly number[])[], by: number): string => {
    let [x, y] = [pts[0][0] + shake(by), pts[0][1] + shake(by)], d = `M${n(x)} ${n(y)}`;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by_] = pts[i], long = Math.hypot(bx - ax, by_ - ay), steps = Math.max(1, Math.round(long / 2.5));
      for (let k = 1; k <= steps; k++) {
        const ex = ax + ((bx - ax) * k) / steps + shake(by), ey = ay + ((by_ - ay) * k) / steps + shake(by), bow = shake(by * Math.min(1.6, long / steps));
        d += `Q${n((x + ex) / 2 - ((by_ - ay) / (long || 1)) * bow)} ${n((y + ey) / 2 + ((bx - ax) / (long || 1)) * bow)} ${n(ex)} ${n(ey)}`;
        [x, y] = [ex, ey];
      }
    }
    return d;
  };
  /** Rounded through the middles of the points, so rings stay round. */
  const curve = (pts: readonly (readonly number[])[], by: number): string => {
    const p = pts.map(([x, y]) => [x + shake(by), y + shake(by)]), last = p.length - 1;
    let d = `M${n(p[0][0])} ${n(p[0][1])}`;
    for (let i = 1; i < last; i++) d += `Q${n(p[i][0])} ${n(p[i][1])} ${n(i === last - 1 ? p[last][0] : (p[i][0] + p[i + 1][0]) / 2)} ${n(i === last - 1 ? p[last][1] : (p[i][1] + p[i + 1][1]) / 2)}`;
    return d;
  };
  return { straight, line: (l: Line, by: number) => (l.curve ? curve(l.points, l.dot ? 0 : by * 0.5) : straight(l.points, by)) };
}

const hasNotch = (b: Drawn) => !!b.side && !!partInfo(partOf(b)).weapon?.sideways;

/** `salt` makes equal blocks on one ship wobble differently. */
export function blockPaths(b: Drawn, salt = ''): BlockPaths {
  const { w, h } = b, p = pen(seedOf(`${b.symbol} ${w} ${h} ${b.side ?? ''} ${salt}`)), small = Math.min(w, h);
  let box = '';
  if (isShaped(b)) for (const side of border(b)) box += p.straight(side, 0.06);
  else box = p.straight([[0, 0], [w, 0], [w, h], [0, h], [0, 0]], 0.07);
  if (hasNotch(b)) {
    const e = b.side === 'right' ? w : 0, d = b.side === 'right' ? 0.32 : -0.32, m = h / 2, half = Math.min(0.35, h * 0.32);
    box += p.straight([[e, m - half], [e + d, m - half], [e + d, m + half], [e, m + half]], 0.03);
  }
  const lines = symbolIn(b.symbol, w, h), draw = (dots: boolean) => lines.filter((l) => !!l.dot === dots).map((l) => p.line(l, 0.045 * Math.min(1.6, small))).join('');
  return { box, symbol: draw(false), dots: draw(true) };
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

export const hullPath = (outline: readonly Point[], salt = ''): string => pen(seedOf(`hull ${outline.length} ${salt}`)).straight([...outline, outline[0]], 0.08);
export const notchRoom = (b: Drawn): { left: number; right: number } => ({ left: hasNotch(b) && b.side === 'left' ? 0.32 : 0, right: hasNotch(b) && b.side === 'right' ? 0.32 : 0 });
