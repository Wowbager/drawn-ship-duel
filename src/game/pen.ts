import { cellsOf, hasBarrel, SHAPES, type Block, type ShipDesign } from '../sim/design.ts';
import { seededRandom } from '../sim/geometry.ts';

export type Stroke = { points: number[][]; width: number; /** Part of a block that does nothing yet. */ faint?: boolean; /** The block whose symbol this is part of. */ symbolOf?: Block };

/** Turns a ship design back into wobbly pen strokes, in paper squares. Each seed wobbles differently. */
export function penStrokes(design: ShipDesign, seed: number): Stroke[] {
  const rnd = seededRandom(seed);
  const shake = (n: number) => (rnd() - 0.5) * n;
  const out: Stroke[] = [];
  let faint = false, symbolOf: Block | undefined;
  const line = (pts: number[][], width: number, wobble = 0.07) => {
    const points: number[][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1));
      for (let k = i ? 1 : 0; k <= n; k++)
        points.push([a[0] + ((b[0] - a[0]) * k) / n + shake(wobble), a[1] + ((b[1] - a[1]) * k) / n + shake(wobble)]);
    }
    out.push({ points, width, ...(faint && { faint }), ...(symbolOf && { symbolOf }) });
  };
  for (const b of design.blocks) {
    const { x, y, w, h } = b;
    faint = !!b.asleep;
    for (const side of outline(b)) line(side, 0.09);
    // The notch of a side gun.
    if (hasBarrel(b.type) && Math.abs(b.angle ?? 0) > 30) {
      const right = b.angle! > 0, e = right ? x + w : x, d = right ? 0.3 : -0.3, m = y + h / 2;
      line([[e, m - 0.35], [e + d, m - 0.35], [e + d, m + 0.35], [e, m + 0.35]], 0.09, 0.03);
    }
    symbolOf = b;
    symbol(b, (pts) => line(pts, 0.1, 0.05));
    symbolOf = undefined;
  }
  faint = false;
  for (const p of design.hull) line([...p, p[0]], 0.15);
  return out;
}

/** The border of a block. Blocks that aren't plain boxes follow their squares. */
function outline(b: Block): number[][][] {
  const { x, y, w, h } = b;
  if (!SHAPES[b.type]) return [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
  const has = new Set(cellsOf(b).map((c) => c.join())), out: number[][][] = [];
  for (const [i, j] of cellsOf(b)) for (const [di, dj, x0, y0, x1, y1] of [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1], [0, 1, 1, 1, 0, 1], [-1, 0, 0, 1, 0, 0]])
    if (!has.has([i + di, j + dj].join())) out.push([[i + x0, j + y0], [i + x1, j + y1]]);
  return out;
}

const C = [[0.68, 0.36], [0.5, 0.3], [0.34, 0.42], [0.33, 0.6], [0.48, 0.7], [0.68, 0.65]], L = [[0.35, 0.25], [0.36, 0.72], [0.7, 0.7]];
const S = [[0.72, 0.2], [0.4, 0.17], [0.3, 0.34], [0.5, 0.5], [0.7, 0.64], [0.58, 0.83], [0.26, 0.8]];
const ARROW = [[[0.5, 0.8], [0.5, 0.2]], [[0.28, 0.45], [0.5, 0.2], [0.72, 0.45]]];

function symbol(b: Block, draw: (pts: number[][]) => void) {
  // u and v run from 0 to 1 across the box.
  const at = (pts: number[][], x = b.x, y = b.y, w = b.w, h = b.h) => draw(pts.map(([u, v]) => [x + u * w, y + v * h]));
  const diamond = (r: number) => at([[0.5, 0.5 - r], [0.5 + r, 0.5], [0.5, 0.5 + r], [0.5 - r, 0.5], [0.5, 0.5 - r]]);
  const ring = (cx: number, cy: number, r: number) => draw(Array.from({ length: 9 }, (_, i) => [cx + Math.cos(i * 0.785) * r, cy + Math.sin(i * 0.785) * r]));
  /** One symbol in every square the block covers. */
  const each = (lines: number[][][]) => { for (const [i, j] of cellsOf(b)) for (const l of lines) at(l, i, j, 1, 1); };
  switch (b.type) {
    case 'missile': case 'missiles': each(ARROW); break;
    case 'pulse': each([C]); break;
    case 'lightning': each([L]); break;
    case 'plasmaWeb': each([S]); break;
    case 'beam': at(L); break;
    case 'acid': at(S.map(([u, v]) => [0.5 + (u - 0.5) * 0.7, v])); break;
    case 'reactiveArmour': diamond(0.36); at([[0.36, 0.36], [0.64, 0.36], [0.64, 0.64], [0.36, 0.64], [0.36, 0.36]]); break;
    case 'shieldGenerator': for (const u of [0.27, 0.73]) for (const v of [0.27, 0.73]) ring(b.x + u * b.w, b.y + v * b.h, 0.15 * Math.min(b.w, b.h)); break;
    case 'antimatter': {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      ring(cx, cy, 0.18);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { ring(cx + dx, cy + dy, 0.18); draw([[cx + dx * 0.2, cy + dy * 0.2], [cx + dx * 0.8, cy + dy * 0.8]]); }
      break;
    }
    case 'reloader': at([[0.35, 0.28], [0.25, 0.45], [0.28, 0.66], [0.45, 0.78], [0.66, 0.72], [0.77, 0.52], [0.7, 0.32], [0.58, 0.26]]); at([[0.72, 0.14], [0.57, 0.26], [0.66, 0.42]]); break;
    case 'amplifier': for (const t of [0, 0.785, 1.571, 2.356]) at([[0.5 - Math.cos(t) * 0.26, 0.5 - Math.sin(t) * 0.26], [0.5 + Math.cos(t) * 0.26, 0.5 + Math.sin(t) * 0.26]]); break;
    case 'rangeExtender': at([[0.25, 0.55], [0.32, 0.78], [0.55, 0.84], [0.72, 0.7], [0.76, 0.16]]); at([[0.63, 0.3], [0.77, 0.14], [0.9, 0.3]]); break;
    case 'reactor': at([[0.22, 0.25], [0.8, 0.22], [0.77, 0.8], [0.2, 0.78], [0.22, 0.25]]); break;
    case 'tank': at([[0.32, 0.22], [0.27, 0.78]]); at([[0.7, 0.2], [0.68, 0.8]]); break;
    case 'armour': diamond(0.36); break;
    case 'armouredTank': at([[0.2, 0.2], [0.2, 0.8]]); at([[0.8, 0.2], [0.8, 0.8]]); diamond(0.27); break;
    case 'speedEngine': at([[0.24, 0.84], [0.26, 0.24], [0.76, 0.2], [0.76, 0.84]]); break;
    case 'turnEngine': at([[0.14, 0.75], [0.26, 0.4], [0.5, 0.27], [0.74, 0.4], [0.86, 0.75]]); break;
    case 'titanEngine': at([[0.22, 0.6], [0.34, 0.45], [0.5, 0.39], [0.66, 0.44], [0.78, 0.59]]); break;
    case 'energyShield': at([[0.2, 0.2], [0.8, 0.18], [0.82, 0.8], [0.19, 0.82], [0.2, 0.2]]); diamond(0.28); break;
    case 'neutron': if (b.w === 1) { each([C]); break; } at(C); break;
    case 'shotgun': at(C); break;
    case 'laser': at([[0.35, 0.33], [0.36, 0.66], [0.7, 0.64]]); break;
    case 'rocket': at([[0.22, 0.65], [0.3, 0.36], [0.5, 0.55], [0.72, 0.36], [0.78, 0.65]]); break;
    case 'pulsar': at(S.map(([u, v]) => [0.5 + (u - 0.5) * 0.7, v])); break;
  }
}

/** The same drawing as an SVG, for the ship cards. Every ship gets the same frame, so one square is the same size on each. */
export type Frame = { w: number; h: number };
const FRAME: Frame = { w: 23, h: 38.2 };
export function shipSvg(design: ShipDesign, frame: Frame = FRAME): string {
  const all = design.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x = (Math.min(...xs) + Math.max(...xs) - frame.w) / 2, y = (Math.min(...ys) + Math.max(...ys) - frame.h) / 2;
  const path = (s: Stroke) => `<path d="M${s.points.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L')}" stroke-width="${s.width * 1.2}"${s.faint ? ' class="faint"' : ''}/>`;
  return `<svg viewBox="${x} ${y} ${frame.w} ${frame.h}" aria-hidden="true">${penStrokes(design, 11).map(path).join('')}</svg>`;
}

/** The smallest frame that every one of these ships fits in, so that they are all drawn to one scale. */
export function frameFor(designs: ShipDesign[]): Frame {
  const size = (k: 0 | 1) => Math.max(...designs.map((d) => { const v = d.hull.flat().map((p) => p[k]); return Math.max(...v) - Math.min(...v); })) + 1.2;
  return { w: size(0), h: size(1) };
}

/** One block by itself, as an icon. */
export function blockSvg(type: Block['type'], w: number, h: number): string {
  const lines = penStrokes({ id: '', name: '', role: '', hull: [], blocks: [{ type, x: 0, y: 0, w, h }] }, 3);
  return `<svg viewBox="-0.15 -0.15 ${w + 0.3} ${h + 0.3}" aria-hidden="true">${lines.map((s) => `<path d="M${s.points.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L')}" stroke-width="${0.05 * Math.max(w, h)}"/>`).join('')}</svg>`;
}
