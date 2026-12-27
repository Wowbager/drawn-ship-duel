/** Step 6: the bridge, and at most one large machine each for power, shields and boosters. */
import { FAMILIES, type Family, type Heat } from './heat.ts';
import type { Bounds, Outline } from './outline.ts';
import { pixelAt } from './raster.ts';

/** `wide` and `long` are half sizes in paper squares. */
export type Bridge = { kind: 'canopy' | 'dome' | 'tower'; x: number; y: number; wide: number; long: number };
export type Machine = { family: Family; x: number; y: number; r: number };

/** `k` is how many times larger than on paper everything is, see plan.ts. */
export function bridgeOf(b: Bounds, hull: Outline, deepest: number, k = 1): Bridge | null {
  if (deepest <= 1.2) return null;
  const edge = (x: number, y: number) => (y < b.top || y > b.top + b.h ? 0 : hull.edge[pixelAt(hull, x, y)]);
  let half = 0;
  while (half < b.w / 2 && edge(b.mid + half + 0.1, b.top + b.h * 0.5) > 0) half += 0.1;
  const kind = deepest / k > 4.5 ? 'tower' : 2 * half > b.h * 0.85 && deepest / k < 3 && b.w / k > 7 ? 'dome' : 'canopy';
  const stretch = kind === 'dome' ? 1 : kind === 'tower' ? 0.8 : 1.9;
  // Smaller ones are tried when the nose is too narrow.
  for (let wide = Math.min(1.1, Math.max(0.45, deepest * (kind === 'dome' ? 0.24 : 0.21))); wide > 0.3; wide *= 0.8) {
    let y = b.top + b.h * 0.1;
    while (y < b.top + b.h * 0.6 && edge(b.mid, y) < wide + 0.95) y += 0.1;
    if (edge(b.mid, y) < wide * 0.9 + 0.7) continue;
    y += wide * stretch * 0.55;
    return { kind, x: b.mid, y: kind === 'dome' ? Math.max(y, b.top + b.h * 0.3) : y, wide, long: wide * stretch };
  }
  return null;
}

const SIZE: Partial<Record<Family, { share: number; most: number }>> = { power: { share: 0.21, most: 2.7 }, shield: { share: 0.13, most: 1.4 }, boosters: { share: 0.13, most: 1.4 } };

/** `room` is the distance to the border of a zone, `zoneAt` the family index there. */
export function machinesOf(b: Bounds, hull: Outline, zoneAt: Uint8Array, room: Float32Array, heat: Heat, areaOf: (family: number) => number, bridge: Bridge | null): Machine[] {
  const out: Machine[] = [];
  for (const [family, size] of Object.entries(SIZE) as [Family, { share: number; most: number }][]) {
    const k = FAMILIES.indexOf(family), area = areaOf(k);
    if (!area) continue;
    const r = Math.min(size.most, Math.max(0.6, Math.sqrt(area) * size.share));
    let best = 0, at = { x: 0, y: 0 };
    for (let y = b.top; y < b.top + b.h; y += 0.2) for (let dx = 0; dx < b.w / 2; dx += 0.2) {
      // Close to the middle it sits exactly on it; anywhere else it becomes a pair.
      const x = dx < r * 1.15 ? b.mid : b.mid + dx, middle = x === b.mid, i = pixelAt(hull, x, y);
      if (zoneAt[i] !== k || (room[i] < r * 0.92 && !(middle && room[pixelAt(hull, b.mid + 0.2, y)] > r * 0.9))) continue;
      if (bridge && Math.hypot(Math.max(0, Math.abs(x - bridge.x) - (bridge.kind === 'tower' ? bridge.wide * 0.9 : 0)), ((y - bridge.y) * bridge.wide) / bridge.long) < bridge.wide + r + 0.35) continue;
      if (out.some((m) => Math.hypot(m.x - x, m.y - y) < (m.r + r) * 1.25)) continue;
      const v = heat(k, x, y) * (middle ? 1.3 : 1);
      if (v > best) { best = v; at = { x, y }; }
    }
    if (!best) continue;
    out.push({ family, ...at, r });
    if (at.x !== b.mid) out.push({ family, x: 2 * b.mid - at.x, y: at.y, r });
  }
  return out;
}
