/** Staying out of each other's way. Pilots of one side see what the others are steering, so they can tell early when two of them would meet. */
import type { Vec } from '../../geometry.ts';
import { body, fly } from './glide.ts';
import { distance, type Mind } from './senses.ts';

/** Where one friend is going to be, step by step, and how much room the two need. */
export type Track = { near: number; path: Vec[] };
/** Free space between two friends, and how many are watched at a time: the closest. */
const ROOM = 1.2, WATCHED = 3;

/** The friends that could come close within `steps` times `dt` seconds. */
export function tracks({ me, state }: Mind, steps: number, dt: number): Track[] {
  const time = steps * dt, out: (Track & { far: number })[] = [];
  for (const o of state.ships) {
    if (o === me || !o.alive || o.team !== me.team) continue;
    // Ships are rarely round, so a little less than their radius counts.
    const far = distance(me, o), near = (me.stats.radius + o.stats.radius) * 0.9 + ROOM, fastest = (s: typeof o) => Math.max(Math.hypot(s.vx, s.vy), s.stats.topSpeed);
    if (far - near < (fastest(me) + fastest(o)) * time) out.push({ near, far, path: [] });
    else continue;
    const at = body(o), { course, thrust } = o.controls, path = out[out.length - 1].path;
    for (let i = 0; i < steps; i++) { fly(at, o.stats, course ?? at.heading, thrust, dt); path.push({ x: at.x, y: at.y }); }
  }
  return out.length > WATCHED ? out.sort((a, b) => a.far - b.far).slice(0, WATCHED) : out;
}

/** How badly a ship at `at` would crowd its friends in step `i`: 0 with room to spare, 1 for each one it would be right on top of. */
export function crowding(all: Track[], at: Vec, i: number): number {
  let sum = 0;
  for (const t of all) { const p = t.path[i], dx = p.x - at.x, dy = p.y - at.y, d2 = dx * dx + dy * dy; if (d2 < t.near * t.near) sum += 1 - Math.sqrt(d2) / t.near; }
  return sum;
}
