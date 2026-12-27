/** Where a ship is going to be: the flight of flight.ts, in longer and cheaper steps. */
import { angleDiff, clamp } from '../../geometry.ts';
import type { ShipStats } from '../../ship/stats.ts';
import type { ShipState } from '../types.ts';

export type Body = { x: number; y: number; vx: number; vy: number; heading: number; spin: number };
export const fly = (s: Body, st: ShipStats, course: number, thrust: number, dt: number) => { move(s, st, course, thrust, dt / 2); move(s, st, course, thrust, dt / 2); };
const move = (s: Body, st: ShipStats, course: number, thrust: number, dt: number) => {
  const off = angleDiff(s.heading, course), wanted = Math.sign(off) * Math.min(st.topTurn, Math.sqrt(1.6 * st.turnAccel * Math.abs(off)));
  s.spin += clamp(wanted - s.spin, -st.turnAccel * dt, st.turnAccel * dt);
  // Never past the course: the steps here are longer than the real ones.
  s.heading += Math.abs(s.spin * dt) > Math.abs(off) && s.spin * off > 0 ? off : s.spin * dt;
  const push = Math.abs(off) < 0.8 ? thrust * st.accel * dt : 0, drag = Math.min(1, (push * Math.hypot(s.vx, s.vy)) / Math.max(st.topSpeed, 0.1) ** 2);
  s.vx += push * Math.sin(s.heading) - s.vx * drag; s.vy += -push * Math.cos(s.heading) - s.vy * drag;
  s.x += s.vx * dt; s.y += s.vy * dt;
};
export const body = (s: ShipState): Body => ({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, heading: s.heading, spin: s.spin });
