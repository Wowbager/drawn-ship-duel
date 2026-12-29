/**
 * The pointed hull of strong engines. Every other hull has rounded corners; this one keeps those of the drawing. Straight blades are mounted on them,
 * which grow with every level. From the second level on, a ship without corners gets a nose and two tail fins.
 */
import type { Point } from '../../core/ship/design.ts';
import type { Exhaust } from './exhausts.ts';
import type { Mount } from './mounts.ts';
import { distances, type Bounds, type Outline } from './outline.ts';
import { areas, blur, pixelAt, smooth } from './raster.ts';

/** `x`, `y` is the corner, `out` where it points, `way` where the new point goes, `half` about half the angle of the corner. */
export type Spike = { x: number; y: number; out: Point; way: Point; half: number; /** Not in the drawing. */ added: boolean };
/** `edge` replaces that of the hull. The rest says where a place lies on the nearest blade, in squares: how far past its collar, how far from its spine, and half its width there. */
export type Pointed = { edge: Float32Array; past: Float32Array; off: Float32Array; wide: Float32Array };

/** How far points reach past the drawn corner at each level, and how far back along its sides they begin, in squares of the plan. */
const OUT = [0, 0.2, 0.85, 1.9], BACK = [0, 0.8, 1.7, 2.9];
/** A corner is a point when less than this share of its surroundings is hull: 0.25 is a right angle. */
const CORNER = 0.33;
/** Half the least distance between two added noses, in squares of the plan. */
const APART = 3;

export function spikesOf(hull: Outline, drawn: Float32Array, b: Bounds, even: boolean, exhausts: readonly Exhaust[], mounts: readonly Mount[]): Spike[] {
  const { W, H, scale } = hull, grey = blur(drawn.map((v) => (v < 0 ? 1 : 0)), W, H, Math.round(scale * 0.5)), g = Math.round(scale * 0.4), found: (Spike & { share: number })[] = [];
  // Small pods beside the ship stay as they are.
  const { label, size } = areas(Uint8Array.from(drawn, (v) => (v < 0 ? 1 : 0)), W, H), large = (i: number) => size[label[i]] > Math.min(8 * scale * scale, 0.3 * Math.max(...size));
  const onEdge: number[] = []; for (let i = W * (g + 1); i < drawn.length - W * (g + 1); i++) if (drawn[i] < 0 && drawn[i] > -1.5 && large(i) && (!even || (i % W) / scale + hull.x >= b.mid - 0.5 / scale)) onEdge.push(i);
  const clear = ({ x, y, way }: Spike) => {
    // Never behind an engine, never into something mounted, never back into the ship.
    if (way[1] > 0.2 && exhausts.some((e) => !e.way && Math.abs(e.x - x) < e.width / 2 + 0.2 && Math.abs(e.y - y) < 2)) return false;
    if (exhausts.some((e) => e.way && Math.hypot(e.x - x, e.y - y) < e.width / 2 + 0.8)) return false;
    if (mounts.some((m) => Math.hypot(m.x - x - way[0], m.y - y - way[1]) < Math.max(m.long, m.wide) + 0.4)) return false;
    for (let k = 0.8; k < 3; k += 0.3) if (drawn[pixelAt(hull, x + way[0] * k, y + way[1] * k)] < 0) return false;
    return true;
  };
  const spike = (i: number, way?: Point): Spike & { share: number } => {
    const share = grey[i], gx = grey[i - g] - grey[i + g], gy = grey[i - g * W] - grey[i + g * W], long = Math.hypot(gx, gy) || 1, x = (i % W) / scale + hull.x, y = Math.floor(i / W) / scale + hull.y, middle = even && x - b.mid < 0.35;
    // Sharp corners go on the way they point. Blunt ones turn along the ship, or it would look like a burr.
    let dx = middle ? 0 : gx / long, dy = middle ? Math.sign(gy) || -1 : gy / long; const out: Point = [dx, dy], blunt = smooth(0.12, 0.25, share); dy += 0.75 * blunt * (dy < -0.3 ? -1 : 1);
    if (way) [dx, dy] = way;
    const l = Math.hypot(dx, dy) || 1; return { x: middle ? b.mid : x, y, out, way: [dx / l, dy / l], added: !!way, half: Math.min(1.35, Math.max(0.1, share * Math.PI)), share };
  };
  const add = (s: Spike & { share: number }) => { if (found.every((o) => Math.hypot(o.x - s.x, o.y - s.y) >= 1.3) && clear(s)) { found.push(s); return true; } return false; };
  for (const i of onEdge.filter((i) => grey[i] < CORNER).sort((p, q) => grey[p] - grey[q])) add(spike(i));
  // Round ships have no corners, but they can still have a nose and fins.
  const best = (value: (x: number, y: number) => number, way: Point) => { for (const { i } of onEdge.map((i) => ({ i, v: value((i % W) / scale + hull.x, Math.floor(i / W) / scale + hull.y) })).filter((o) => o.v > -Infinity).sort((p, q) => q.v - p.v)) if (add(spike(i, way))) return; };
  // With a gun in the middle it becomes two, far enough apart that they don't cover the gun.
  if (!found.some((s) => s.y < b.top + b.h * 0.35)) best((x, y) => (y < b.top + b.h * 0.3 && (!even || x - b.mid < 0.35 || x - b.mid > APART) && grey[pixelAt(hull, x, y)] < 0.55 ? -y - Math.abs(x - b.mid) * 0.3 : -Infinity), [0, -1]);
  if (!found.some((s) => s.y > b.top + b.h * 0.6)) for (const side of even ? [1] : [1, -1]) best((x, y) => (y > b.top + b.h * 0.45 && (x - b.mid) * side > 0.25 * b.w && grey[pixelAt(hull, x, y)] < 0.52 && exhausts.every((e) => e.way || Math.abs(e.x - x) > e.width / 2 + 0.9 || Math.abs(e.y - y) > 2) ? (x - b.mid) * side + 0.6 * y : -Infinity), [0.62 * side, 0.78]);
  return found.map(({ share: _, ...s }) => s);
}

/** Which part of a blade is the collar that holds it, seen from its feet. Everything before that is hull. */
const COLLAR = 0.3, TIP = 0.13;
export function pointed(hull: Outline, drawn: Float32Array, spikes: readonly Spike[], b: Bounds, even: boolean, level: number): Pointed {
  const { W, H, scale } = hull, N = W * H, past = new Float32Array(N).fill(-9), off = new Float32Array(N).fill(9), wide = new Float32Array(N), closest = new Float32Array(N).fill(99), full = Float32Array.from(drawn), px = (v: number, from: number) => Math.round((v - from) * scale);
  const mirrored = ([u, v]: Point): Point => [2 * b.mid - u, v];
  for (const { x, y, out: axis, way, half, added } of spikes) {
    // What the drawing doesn't have only comes with the second level.
    if (added && level < 2) continue;
    const angle = Math.atan2(axis[1], axis[0]), foot = (turn: number, far: number): Point => [x - Math.cos(angle + turn) * far, y - Math.sin(angle + turn) * far];
    // Never across a gap to another part of the ship.
    const joined = (u: number, v: number) => { for (let t = 0; t < 0.75; t += 0.12) if (drawn[pixelAt(hull, u + (x - axis[0] * 0.35 - u) * t, v + (y - axis[1] * 0.35 - v) * t)] > 0.4) return false; return true; };
    // Its feet stand just inside the hull, also on a round side, and closer together where a side is short.
    const stand = (way: number, far: number) => { for (let turn = Math.min(1.5, half * 1.3 + 0.2); turn > -0.4; turn -= 0.02) { const [u, v] = foot(turn * way, far); if (drawn[pixelAt(hull, u, v)] < -0.6 && joined(u, v)) return foot(turn * way, far); } return null; };
    let back = BACK[level]; while (back > 0.4 && !(stand(1, back) && stand(-1, back))) back -= 0.1;
    const out = OUT[level] * (0.75 + 0.25 * Math.min(1, back / BACK[level])), f = stand(1, back) ?? foot(half, back), g = stand(-1, back) ?? foot(-half, back);
    for (const m of even && x > b.mid ? [(p: Point) => p, mirrored] : [(p: Point) => p]) {
      const [f0, f1] = m(f), [g0, g1] = m(g), [t0, t1] = m([x + way[0] * out, y + way[1] * out]), m0 = (f0 + g0) / 2, m1 = (f1 + g1) / 2, long = Math.hypot(t0 - m0, t1 - m1) || 1, d0 = (t0 - m0) / long, d1 = (t1 - m1) / long;
      const blade: Point[] = [[f0, f1], [t0 + d1 * TIP * Math.sign((f0 - m0) * d1 - (f1 - m1) * d0), t1 - d0 * TIP * Math.sign((f0 - m0) * d1 - (f1 - m1) * d0)], [t0 + d1 * TIP * Math.sign((g0 - m0) * d1 - (g1 - m1) * d0), t1 - d0 * TIP * Math.sign((g0 - m0) * d1 - (g1 - m1) * d0)], [g0, g1]];
      const base = Math.abs((f0 - m0) * d1 - (f1 - m1) * d0), xs = blade.map((p) => p[0]), ys = blade.map((p) => p[1]), more = Math.ceil(0.6 * scale);
      for (let j = Math.max(0, px(Math.min(...ys), hull.y) - more); j <= Math.min(H - 1, px(Math.max(...ys), hull.y) + more); j++) for (let i = Math.max(0, px(Math.min(...xs), hull.x) - more); i <= Math.min(W - 1, px(Math.max(...xs), hull.x) + more); i++) {
        const u = i / scale + hull.x, v = j / scale + hull.y, o = j * W + i; let least = Infinity, inside = false;
        // Exact distances, because the ends are hardly wider than a pixel of the plan.
        blade.forEach(([ax, ay], n) => {
          const [bx, by] = blade[(n + 1) % blade.length], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1)));
          least = Math.min(least, Math.hypot(u - ax - t * dx, v - ay - t * dy)); if (ay > v !== by > v && u < ax + ((v - ay) / (by - ay)) * dx) inside = !inside;
        });
        const far = inside ? -least : least; full[o] = Math.min(full[o], far * scale - 0.3);
        if (far < closest[o]) { closest[o] = far; const k = (u - m0) * d0 + (v - m1) * d1; past[o] = k - COLLAR * long; off[o] = Math.abs((u - m0) * d1 - (v - m1) * d0); wide[o] = base + (TIP - base) * Math.min(1, Math.max(0, k / long)); }
      }
    }
  }
  return { edge: distances(full, W, H, scale), past, off, wide };
}
