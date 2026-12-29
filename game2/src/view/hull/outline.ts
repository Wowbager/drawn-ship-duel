/** Step 1: the drawn outline, slightly rounded, without the notches of side guns and without outliers. */
import { cellsOf, type Block, type ShipDesign } from '../../core/ship/design.ts';
import { bareSides, freedom, type BareSide } from './bare.ts';
import { splitShip, takeOff } from './outliers.ts';
import { bodyShape } from './shape.ts';
import { areas, blur, depth, FAR, fillOutlines, MARGIN, spread, type Grid } from './raster.ts';

const ROUND = 0.62;
/** Thin parts of the ship would vanish with full rounding, so they get this instead. */
const ROUND_THIN = 0.3;
/** Only parts of at least this many squares come back. Shorter ones are the tips of weapons, which must not show. */
const KEEP = 2.5;
/** A notch sticks out less far than this. More is a real part of the ship. */
const NOTCH = 0.95;
/** From this share of bare sides on, an outline only goes around the components. Drawn ships reach three quarters. */
const UNDRAWN = 0.9;

export type Outline = Grid & {
  /** Distance to the edge in paper squares, more than 0 inside the ship. */
  edge: Float32Array;
};
export type Bounds = { left: number; top: number; w: number; h: number; mid: number };

export function boundsOf(d: ShipDesign): Bounds {
  const all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left;
  return { left, top, w, h: Math.max(...ys) - top, mid: left + w / 2 };
}
/** The middle of the ship is always the middle of the grid, so that every pixel has its twin on the other side. */
export const gridFor = (b: Bounds, scale: number, margin = MARGIN): Grid => { const half = Math.ceil((b.w / 2 + margin) * scale - 1e-6); return { scale, x: b.mid - half / scale, y: b.top - margin, W: 2 * half, H: Math.ceil((b.h + 2 * margin) * scale) }; };

function cutNotches(g: Grid, mask: Uint8Array, d: ShipDesign) {
  for (const b of d.blocks) {
    if (!b.side) continue;
    const dir = b.side === 'right' ? 1 : -1, start = Math.round(((b.side === 'right' ? b.x + b.w : b.x) - g.x) * g.scale) + (dir < 0 ? -1 : 0);
    const from = Math.max(0, Math.round((b.y - 0.2 - g.y) * g.scale)), to = Math.min(g.H, Math.round((b.y + b.h + 0.2 - g.y) * g.scale));
    for (let y = from; y < to; y++) {
      let n = 0;
      while (start + dir * n >= 0 && start + dir * n < g.W && mask[y * g.W + start + dir * n]) n++;
      if (n <= NOTCH * g.scale) for (let k = 0; k < n; k++) mask[y * g.W + start + dir * k] = 0;
    }
  }
}

/** Shrinks each area and grows it again, which rounds corners and drops anything thinner than twice the radius. Below 0 is inside. */
function rounded(W: number, H: number, inner: Float32Array, label: Uint16Array, deepest: Float32Array, radius: number): Float32Array {
  const f = new Float32Array(W * H).fill(FAR);
  // Small side pods get less rounding than the main hull, or they would disappear.
  for (let i = 0; i < f.length; i++) if (label[i]) { const r = Math.min(radius, deepest[label[i]] * 0.45); if (inner[i] > r) f[i] = -r; }
  return spread(f, W, H);
}

/** Hull that was really drawn beside the components, such as a spike in front of them, and not only a line that runs along one. */
function besides(d: ShipDesign, g: Grid, mask: Uint8Array, by: number): Uint8Array {
  const { W, H, scale } = g, taken = new Set(d.blocks.flatMap((b) => cellsOf(b)).map(String));
  const hull = mask.map((m, i) => (m && !taken.has(`${Math.floor((((i % W) + 0.5) / scale + g.x) / by)},${Math.floor(((Math.floor(i / W) + 0.5) / scale + g.y) / by)}`) ? 1 : 0));
  const deep = depth(hull, W, H), away = spread(deep.map((v) => (v > 0.3 * scale * by ? 0 : FAR)), W, H);
  return hull.map((m, i) => (m && away[i] < 2.5 * scale * by ? 1 : 0));
}
/** Takes the barrels of weapons off the line: small parts that rounding removes and that are as wide at their end as at the hull. What gets narrower is a point. */
function withoutBarrels(mask: Uint8Array, full: Float32Array, lost: Uint8Array, label: Uint16Array, size: number[], W: number, H: number, scale: number): Uint8Array {
  const inside = depth(lost, W, H), away = spread(Float32Array.from(full, (v) => (v < 0 ? 0 : FAR)), W, H), wide = new Float32Array(size.length), end = new Float32Array(size.length), long = new Float32Array(size.length), least = 0.3 * scale * scale;
  for (let i = 0; i < lost.length; i++) if (lost[i]) { const k = label[i]; wide[k] = Math.max(wide[k], inside[i]); long[k] = Math.max(long[k], away[i]); }
  for (let i = 0; i < lost.length; i++) if (lost[i] && away[i] > 0.65 * long[label[i]]) end[label[i]] = Math.max(end[label[i]], inside[i]);
  return mask.map((m, i) => { const k = label[i]; return lost[i] && size[k] > least && size[k] <= KEEP * scale * scale && end[k] > 0.75 * wide[k] ? 0 : m; });
}
/** Only what hangs together with the hull, and small pods beside the ship as they are on any other hull. */
function attached(drawn: Float32Array, full: Float32Array, W: number, H: number, scale: number) {
  const { label, size } = areas(Uint8Array.from(drawn, (v) => (v < 0 ? 1 : 0)), W, H), held = new Uint8Array(size.length), small = Math.min(8 * scale * scale, 0.3 * Math.max(...size));
  for (let i = 0; i < full.length; i++) if (full[i] < 0) held[label[i]] = 1;
  for (let i = 0; i < full.length; i++) if (drawn[i] < 0) { if (!held[label[i]]) drawn[i] = 1; else if (size[label[i]] < small) drawn[i] = full[i]; }
}

/** Whether the player drew a hull of their own. Without one, nearly all of the outline is the sides of components. */
export const hasLine = (d: ShipDesign, sides: readonly BareSide[]) => sides.length < UNDRAWN * d.hull.reduce((n, o) => o.reduce((m, [x, y], i) => { const [a, b] = o[(i + 1) % o.length]; return m + Math.hypot(a - x, b - y); }, n), 0);
/** `paper` is the same ship in squares of the drawing, `by` times smaller. `drawn` is the hull with its corners as they were drawn, for a hull that wants them: pixels to the edge, less than 0 inside, right only near it. */
export function outlineOf(d: ShipDesign, g: Grid, paper = d, by = 1): { hull: Outline; drawn: Float32Array; sides: BareSide[]; outliers: Block[] } {
  const { W, H, scale } = g, mask = fillOutlines(g, d.hull);
  cutNotches(g, mask, d);
  const sides = bareSides(paper, g, mask, by), split = sides.length ? splitShip(paper, sides, g, mask, by) : null;
  if (split) takeOff(g, mask, split, by);
  const inner = depth(mask, W, H), parts = areas(mask, W, H), deepest = new Float32Array(parts.size.length);
  for (let i = 0; i < inner.length; i++) if (inner[i] > deepest[parts.label[i]]) deepest[parts.label[i]] = inner[i];
  const full = rounded(W, H, inner, parts.label, deepest, ROUND * scale), thin = rounded(W, H, inner, parts.label, deepest, ROUND_THIN * scale);
  // Bring back whole wings and spikes that the full rounding took away, but not its rounded corners.
  const lost = new Uint8Array(W * H);
  for (let i = 0; i < lost.length; i++) if (thin[i] < 0 && full[i] >= 0) lost[i] = 1;
  const { label, size } = areas(lost, W, H);
  let any = false;
  for (let i = 0; i < full.length; i++) { if (lost[i] && size[label[i]] > KEEP * scale * scale) full[i] = Math.min(full[i], thin[i]); if (full[i] < 0) any = true; }
  const drawn = blur(Float32Array.from(withoutBarrels(mask, full, lost, label, size, W, H, scale)), W, H, 1).map((v) => (0.5 - v) * 3.5);
  // Nothing left would mean an invisible ship. That can only happen to a sliver, which then keeps its shape as drawn.
  if (!any) for (let i = 0; i < full.length; i++) full[i] = mask[i] ? -0.5 : 0.5;
  // A line that somebody drew is the shape of the ship. Only one that merely runs around the components leaves the shape to us.
  if (split && !hasLine(paper, sides)) {
    const free = freedom(split.free, g, by), own = besides(paper, g, mask, by), shape = bodyShape(g, split.body, by);
    for (let i = 0; i < full.length; i++) if (free[i] > 0) { full[i] += (shape[i] - full[i]) * free[i]; const v = drawn[i] + (shape[i] - drawn[i]) * free[i]; drawn[i] = own[i] ? Math.min(v, drawn[i]) : v; }
  }
  dropCrumbs(full, W, H, scale); attached(drawn, full, W, H, scale);
  // The mask knows the middles of its pixels. From here on a pixel stands for the place it starts at, so the grid moves instead.
  return { hull: { ...g, x: g.x + 0.5 / scale, y: g.y + 0.5 / scale, edge: distances(full, W, H, scale) }, drawn, sides, outliers: split?.outliers ?? [] };
}
/** Takes away splinters that are left floating beside the ship. */
export function dropCrumbs(full: Float32Array, W: number, H: number, scale: number) {
  const { label, size } = areas(Uint8Array.from(full, (v) => (v < 0 ? 1 : 0)), W, H), least = Math.min(1.2 * scale * scale, Math.max(...size));
  for (let i = 0; i < full.length; i++) if (full[i] < 0 && size[label[i]] < least) full[i] = 1;
}
/** Distance to the edge in squares, more than 0 inside, from any field that is right within a pixel of the edge and below 0 inside. */
export function distances(full: Float32Array, W: number, H: number, scale: number): Float32Array {
  // Starting from the pixels at the border, which know theirs to a fraction of a pixel.
  const inside = new Float32Array(W * H), outside = new Float32Array(W * H).fill(FAR);
  for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
    const v = full[i], border = v < 0 ? full[i - 1] >= 0 || full[i + 1] >= 0 || full[i - W] >= 0 || full[i + W] >= 0 : full[i - 1] < 0 || full[i + 1] < 0 || full[i - W] < 0 || full[i + W] < 0;
    if (v < 0) inside[i] = border ? -v : FAR; else outside[i] = border ? v : FAR;
  }
  spread(inside, W, H); spread(outside, W, H);
  for (let i = 0; i < inside.length; i++) inside[i] = (full[i] < 0 ? inside[i] : -outside[i]) / scale;
  return inside;
}
