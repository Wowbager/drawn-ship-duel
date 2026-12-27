/** Step 1: the drawn outline, slightly rounded and without the notches of side guns. */
import type { ShipDesign } from '../../core/ship/design.ts';
import { areas, depth, FAR, fillOutlines, spread, type Grid } from './raster.ts';

/** Empty squares around the ship, for engine nozzles and the glow of shields. */
export const MARGIN = 3;
const ROUND = 0.62;
/** Thin parts of the ship would vanish with full rounding, so they get this instead. */
const ROUND_THIN = 0.3;
/** Only parts of at least this many squares come back. Shorter ones are the tips of weapons, which must not show. */
const KEEP = 2.5;
/** A notch sticks out less far than this. More is a real part of the ship. */
const NOTCH = 0.95;

export type Outline = Grid & {
  /** Distance to the edge in paper squares, more than 0 inside the ship. */
  edge: Float32Array;
};
export type Bounds = { left: number; top: number; w: number; h: number; mid: number };

export function boundsOf(d: ShipDesign): Bounds {
  const all = d.hull.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left;
  return { left, top, w, h: Math.max(...ys) - top, mid: left + w / 2 };
}
export const gridFor = (b: Bounds, scale: number): Grid => ({ scale, x: b.left - MARGIN, y: b.top - MARGIN, W: Math.ceil((b.w + 2 * MARGIN) * scale), H: Math.ceil((b.h + 2 * MARGIN) * scale) });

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

export function outlineOf(d: ShipDesign, g: Grid): Outline {
  const { W, H, scale } = g, mask = fillOutlines(g, d.hull);
  cutNotches(g, mask, d);
  const inner = depth(mask, W, H), parts = areas(mask, W, H), deepest = new Float32Array(parts.size.length);
  for (let i = 0; i < inner.length; i++) if (inner[i] > deepest[parts.label[i]]) deepest[parts.label[i]] = inner[i];
  const full = rounded(W, H, inner, parts.label, deepest, ROUND * scale), thin = rounded(W, H, inner, parts.label, deepest, ROUND_THIN * scale);
  // Bring back whole wings and spikes that the full rounding took away, but not its rounded corners.
  const lost = new Uint8Array(W * H);
  for (let i = 0; i < lost.length; i++) if (thin[i] < 0 && full[i] >= 0) lost[i] = 1;
  const { label, size } = areas(lost, W, H);
  let any = false;
  for (let i = 0; i < full.length; i++) { if (lost[i] && size[label[i]] > KEEP * scale * scale) full[i] = Math.min(full[i], thin[i]); if (full[i] < 0) any = true; }
  // Nothing left would mean an invisible ship. That can only happen to a sliver, which then keeps its shape as drawn.
  if (!any) for (let i = 0; i < full.length; i++) full[i] = mask[i] ? -0.5 : 0.5;
  // Now the real distances, starting from the pixels at the border, which know theirs to a fraction of a pixel.
  const inside = new Float32Array(W * H), outside = new Float32Array(W * H).fill(FAR);
  for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
    const v = full[i], border = v < 0 ? full[i - 1] >= 0 || full[i + 1] >= 0 || full[i - W] >= 0 || full[i + W] >= 0 : full[i - 1] < 0 || full[i + 1] < 0 || full[i - W] < 0 || full[i + W] < 0;
    if (v < 0) inside[i] = border ? -v : FAR; else outside[i] = border ? v : FAR;
  }
  spread(inside, W, H); spread(outside, W, H);
  for (let i = 0; i < inside.length; i++) inside[i] = (full[i] < 0 ? inside[i] : -outside[i]) / scale;
  return { ...g, edge: inside };
}
