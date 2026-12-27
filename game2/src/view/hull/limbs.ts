/** The strongest living hull: a body with limbs instead of the drawn line. */
import { cell, lumps } from './marks.ts';
import type { Outline } from './outline.ts';
import type { HullPlan } from './plan.ts';
import { blur, smooth } from './raster.ts';

/** The spikes of a hull that is only half grown over stick out past its line. */
export function bud(hull: Outline, mid: number) {
  const { W, edge, scale } = hull;
  for (let i = 0; i < edge.length; i++) if (edge[i] > -1 && edge[i] < 1.5) {
    const c = cell(Math.abs((i % W) / scale + hull.x - mid) * 1.15, (Math.floor(i / W) / scale + hull.y) * 1.15, 131);
    edge[i] += 0.55 * Math.max(0, 1 - c.near / (0.3 + 0.3 * c.id)) - 0.06;
  }
}
/** Shards of glass stand out from the line, or break off a little inside it. */
export function chip(hull: Outline, mid: number) {
  const { W, edge, scale } = hull;
  for (let i = 0; i < edge.length; i++) if (edge[i] > -1 && edge[i] < 1.5) {
    // Nothing changes right between two shards, so that the edge has notches there and no steps.
    const c = cell(Math.abs((i % W) / scale + hull.x - mid) * 0.7, (Math.floor(i / W) / scale + hull.y) * 0.6, 51);
    edge[i] += 0.3 * (c.id - 0.45) * smooth(0, 0.3, c.rim) - 0.05;
  }
}
/** Rounds the hull into a body and lets limbs grow from it where they have room. `limb` gets how far out each place is. */
export function grow(hull: Outline, plan: HullPlan, limb: Float32Array) {
  const { W, H, edge, scale } = hull, { bounds: b } = plan, soft = blur(edge.map((v) => Math.max(-2, v)), W, H, Math.max(1, Math.round(scale * 0.42)));
  const limbs = plan.guides.limbs().map(({ x, y, angle, bend, long, thick }) => {
    let a = angle, px = x - Math.cos(a) * 0.9, py = y - Math.sin(a) * 0.9;
    return Array.from({ length: 23 }, (_, k) => { const u = k / 22, p = { x: px, y: py, r: thick * (1 - 0.72 * u * u - 0.1 * u) * (1 + 0.08 * Math.sin(u * 7 * 6.283)), u }; a += bend / 22; px += Math.cos(a) * (long + 0.9) / 22; py += Math.sin(a) * (long + 0.9) / 22; return p; });
  });
  // Each piece of a limb only looks at the pixels around it.
  const reach = new Float32Array(W * H).fill(-9), out = new Float32Array(W * H);
  for (const l of limbs) for (const p of l) for (const mirror of plan.guides.even ? [1, -1] : [1]) {
    const cx = ((mirror > 0 ? p.x : 2 * b.mid - p.x) - hull.x) * scale, cy = (p.y - hull.y) * scale, far = (p.r + 0.7) * scale;
    for (let j = Math.max(0, Math.ceil(cy - far)); j <= Math.min(H - 1, cy + far); j++) for (let k = Math.max(0, Math.ceil(cx - far)); k <= Math.min(W - 1, cx + far); k++) { const v = p.r - Math.hypot(k - cx, j - cy) / scale, i = j * W + k; if (v > reach[i]) { reach[i] = v; out[i] = p.u; } }
  }
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    if (soft[i] < -1.5 && reach[i] < -1) { edge[i] = soft[i]; continue; }
    const side = Math.abs(k / scale + hull.x - b.mid), y = j / scale + hull.y, best = reach[i], u = out[i]; let e = soft[i] - 0.05;
    if (best > e) limb[i] = u;
    // A soft join, so that limbs grow out of the body.
    const near = Math.max(0, 0.5 - Math.abs(best - e)) / 0.5; e = Math.max(e, best) + near * near * 0.12;
    edge[i] = e + (e > -0.6 && e < 1 ? 0.16 * (lumps(side * 1.6, y * 1.6, 171) - 0.5) : 0);
  }
}
