/** Small picture maths on plain arrays, so that hulls can be worked out and tested without a browser. */
import type { Point } from '../../core/ship/design.ts';

/** A picture `W` by `H` pixels, `scale` pixels per paper square, whose top-left corner lies at paper position x, y. */
export type Grid = { W: number; H: number; scale: number; x: number; y: number };
export const FAR = 1e4;
/** Empty squares around the ship, for engine nozzles and the glow of shields. */
export const MARGIN = 4;

export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const fraction = (v: number) => v - Math.floor(v);
/** A repeatable random number from 0 to 1 for a place in a pattern. */
export const hash = (x: number, y: number, k: number) => {
  let h = Math.imul((x * 374761393 + y * 668265263) ^ (k * 1274126177), 1103515245);
  h ^= h >>> 13; h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Rounds a position across the picture to a whole pixel. One right between two pixels goes to the inner one, so that both sides of a ship get the same. */
const inward = (u: number, W: number) => (u < W / 2 ? Math.floor(u + 0.5 + 1e-6) : Math.ceil(u - 0.5 - 1e-6));
/** The pixel nearest to a paper position. */
export const pixelAt = (g: Grid, x: number, y: number) =>
  Math.min(g.H - 1, Math.max(0, Math.round((y - g.y) * g.scale))) * g.W + Math.min(g.W - 1, Math.max(0, inward((x - g.x) * g.scale, g.W)));
/** The column of a drawn mask (see `fillOutlines`) that covers a paper position. */
export const columnAt = (g: Grid, x: number) => inward((x - g.x) * g.scale - 0.5, g.W - 1);

/** Fills outlines. A pixel is set when its middle, half a pixel from its corner, lies inside or right on the line. Lines that cross themselves, as scanned ones may, leave no holes. */
export function fillOutlines(g: Grid, outlines: Point[][]): Uint8Array {
  const mask = new Uint8Array(g.W * g.H);
  for (const o of outlines) {
    for (let j = 0; j < g.H; j++) {
      const y = (j + 0.5) / g.scale + g.y, hits: { x: number; way: number }[] = [];
      for (let i = 0; i < o.length; i++) {
        const [ax, ay] = o[i], [bx, by] = o[(i + 1) % o.length];
        if (ay > y !== by > y) hits.push({ x: (((bx - ax) * (y - ay)) / (by - ay) + ax - g.x) * g.scale, way: by > ay ? 1 : -1 });
      }
      hits.sort((p, q) => p.x - q.x);
      for (let k = 0, inside = 0; k < hits.length - 1; k++) {
        inside += hits[k].way;
        if (inside) mask.fill(1, j * g.W + Math.max(0, Math.ceil(hits[k].x - 0.5 - 1e-6)), j * g.W + Math.max(0, Math.min(g.W, Math.floor(hits[k + 1].x + 0.5 + 1e-6))));
      }
    }
  }
  return mask;
}

/** Spreads values outwards, one more for every pixel of distance: with 0 at the sources this becomes the distance to the nearest one. */
export function spread(d: Float32Array, W: number, H: number): Float32Array {
  const r = Math.SQRT2;
  for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, end = i + W - 2; i < end; i++) {
    let v = d[i];
    if (d[i - 1] + 1 < v) v = d[i - 1] + 1;
    if (d[i - W] + 1 < v) v = d[i - W] + 1;
    if (d[i - W - 1] + r < v) v = d[i - W - 1] + r;
    if (d[i - W + 1] + r < v) v = d[i - W + 1] + r;
    d[i] = v;
  }
  for (let y = H - 2; y > 0; y--) for (let i = y * W + W - 2, end = i - W + 2; i > end; i--) {
    let v = d[i];
    if (d[i + 1] + 1 < v) v = d[i + 1] + 1;
    if (d[i + W] + 1 < v) v = d[i + W] + 1;
    if (d[i + W + 1] + r < v) v = d[i + W + 1] + r;
    if (d[i + W - 1] + r < v) v = d[i + W - 1] + r;
    d[i] = v;
  }
  return d;
}

/** How deep each set pixel lies inside its area, in pixels. */
export function depth(mask: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) if (mask[i]) d[i] = FAR;
  return spread(d, W, H);
}

/** Three box blurs, which together look like a proper soft one. */
export function blur(source: Float32Array, W: number, H: number, radius: number): Float32Array {
  let from = source;
  for (let round = 0; round < 3; round++) for (const [lines, length, step, next] of [[H, W, 1, W], [W, H, W, 1]]) {
    const to = new Float32Array(from.length), k = 1 / (2 * radius + 1);
    for (let j = 0; j < lines; j++) {
      const start = j * next;
      let sum = 0;
      for (let i = -radius; i < length; i++) {
        if (i + radius < length) sum += from[start + (i + radius) * step];
        if (i - radius - 1 >= 0) sum -= from[start + (i - radius - 1) * step];
        if (i >= 0) to[start + i * step] = sum * k;
      }
    }
    from = to;
  }
  return from;
}

/** The same picture on another grid, in between the old pixels. The grids may start at different places. */
export function resample(from: Float32Array, a: Grid, b: Grid): Float32Array {
  const out = new Float32Array(b.W * b.H), k = a.scale / b.scale, left = (b.x - a.x) * a.scale, top0 = (b.y - a.y) * a.scale, cols = new Uint16Array(b.W), part = new Float32Array(b.W);
  for (let x = 0; x < b.W; x++) { const u = Math.min(a.W - 1.001, Math.max(0, x * k + left)); cols[x] = u; part[x] = u - cols[x]; }
  for (let y = 0; y < b.H; y++) {
    const v = Math.min(a.H - 1.001, Math.max(0, y * k + top0)), j = Math.floor(v), t = v - j, row = j * a.W;
    for (let x = 0, o = y * b.W; x < b.W; x++) {
      const i = row + cols[x], f = part[x], top = from[i] + (from[i + 1] - from[i]) * f, low = from[i + a.W] + (from[i + a.W + 1] - from[i + a.W]) * f;
      out[o + x] = top + (low - top) * t;
    }
  }
  return out;
}

/** Labels connected areas from 1 upwards and returns how many pixels each has (index 0 is unused). */
export function areas(mask: Uint8Array, W: number, H: number): { label: Uint16Array; size: number[] } {
  const label = new Uint16Array(W * H), size = [0], queue = new Uint32Array(W * H);
  // The border of the picture is always empty, so neighbours never fall outside it.
  for (let s = W; s < label.length - W; s++) {
    if (!mask[s] || label[s] || size.length > 65000) continue;
    const id = size.length;
    let end = 1;
    label[s] = id; queue[0] = s;
    for (let q = 0; q < end; q++) {
      const i = queue[q];
      if (mask[i - 1] && !label[i - 1]) { label[i - 1] = id; queue[end++] = i - 1; }
      if (mask[i + 1] && !label[i + 1]) { label[i + 1] = id; queue[end++] = i + 1; }
      if (mask[i - W] && !label[i - W]) { label[i - W] = id; queue[end++] = i - W; }
      if (mask[i + W] && !label[i + W]) { label[i + W] = id; queue[end++] = i + W; }
    }
    size.push(end);
  }
  return { label, size };
}

/** Pixels per square and squares per repeat of the worn-metal patterns. */
const GRAIN = 16, REPEAT = 32, SIZE = GRAIN * REPEAT;
/** Soft random blotches from 0 to 1 that repeat without a seam, with `nx` by `ny` of them per repeat. */
function blotches(nx: number, ny: number, k: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE), row = (j: number) => {
    const r = new Float32Array(SIZE);
    for (let x = 0; x < SIZE; x++) { const u = (x / SIZE) * nx, i = Math.floor(u), f = u - i, t = f * f * (3 - 2 * f); r[x] = hash(i, j % ny, k) * (1 - t) + hash((i + 1) % nx, j % ny, k) * t; }
    return r;
  };
  let at = -1, a = row(0), b = a;
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * ny, j = Math.floor(v), f = v - j, t = f * f * (3 - 2 * f);
    if (j !== at) { a = j === at + 1 && at >= 0 ? b : row(j); b = row(j + 1); at = j; }
    for (let x = 0; x < SIZE; x++) out[y * SIZE + x] = a[x] * (1 - t) + b[x] * t;
  }
  return out;
}
let worn: { wear: Float32Array; scratch: Uint8Array } | undefined;
/** How worn the metal is at a place, and whether it is scratched there. Made once and used for every hull. */
export function metalWear() {
  if (worn) return worn;
  const wide = blotches(13, 13, 3), mid = blotches(64, 38, 4), fine = blotches(208, 208, 5), long = blotches(45, 14, 9);
  const wear = new Float32Array(SIZE * SIZE), scratch = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < wear.length; i++) {
    wear[i] = 1 - 0.55 * wide[i] - 0.28 * mid[i] - 0.17 * fine[i];
    if (long[i] * 0.65 + fine[i] * 0.35 > 0.68) scratch[i] = 1;
  }
  return (worn = { wear, scratch });
}
/** Where in those patterns a place on the ship is. */
export const wearAt = (x: number, y: number) => ((y * GRAIN) & (SIZE - 1)) * SIZE + ((x * GRAIN) & (SIZE - 1));
