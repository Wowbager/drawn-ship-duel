/** How ships move and stay on the page. Bumping into each other is in collisions.ts. */
import { angleDiff, clamp } from '../geometry.ts';
import type { Ship } from './ship.ts';

export function fly(s: Ship, dt: number) {
  const c = s.controls, st = s.stats, powered = s.energy > 0;
  let wanted = clamp(c.turn, -1, 1) * st.topTurn;
  if (c.course !== null) {
    // Turn as fast as possible while still being able to stop on the heading.
    const off = angleDiff(s.heading, c.course);
    wanted = Math.sign(off) * Math.min(st.topTurn, Math.sqrt(1.6 * st.turnAccel * Math.abs(off)));
  }
  if (powered) s.spin += clamp(wanted - s.spin, -st.turnAccel * dt, st.turnAccel * dt);
  s.heading += s.spin * dt;

  // Ships coast freely; engines give less the closer the ship is to its top speed.
  const push = powered ? clamp(c.thrust, 0, 1) * st.accel * dt : 0;
  // A weak ship thrown about at many times its top speed must slow down, not start to swing back and forth.
  const drag = Math.min(1, (push * Math.hypot(s.vx, s.vy)) / Math.max(st.topSpeed, 0.1) ** 2);
  s.vx += push * Math.sin(s.heading) - s.vx * drag;
  s.vy += -push * Math.cos(s.heading) - s.vy * drag;
  s.x += s.vx * dt; s.y += s.vy * dt;
}

export function stayOnPage(s: Ship, { w, h }: { w: number; h: number }) {
  const edge = (size: number) => Math.min(s.stats.radius, size / 2), mx = edge(w), my = edge(h);
  if (s.x < mx || s.x > w - mx) { s.x = clamp(s.x, mx, w - mx); s.vx *= -0.4; }
  if (s.y < my || s.y > h - my) { s.y = clamp(s.y, my, h - my); s.vy *= -0.4; }
}
