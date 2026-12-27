/** How ships move, bump into each other and stay on the page. */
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

/** Ships push each other apart where their blocks overlap. */
export function collide(a: Ship, b: Ship) {
  if (!a.alive || !b.alive || Math.hypot(a.x - b.x, a.y - b.y) > a.stats.radius + b.stats.radius) return;
  const near = (s: Ship, o: Ship) => s.circles.flatMap((c) => {
    const p = s.toWorld(c);
    return Math.hypot(p.x - o.x, p.y - o.y) > o.stats.radius + c.r ? [] : [{ ...p, r: c.r }];
  });
  const mine = near(a, b), others = mine.length ? near(b, a) : [];
  let deepest = 0, nx = 0, ny = 0;
  for (const p of mine) for (const q of others) {
    const dx = q.x - p.x, dy = q.y - p.y, r = p.r + q.r - deepest;
    if (dx * dx + dy * dy >= r * r) continue;
    const d = Math.hypot(dx, dy);
    deepest = p.r + q.r - d;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { nx = 0; ny = 1; }
  }
  if (deepest <= 0) return;
  const total = a.stats.mass + b.stats.mass, fa = b.stats.mass / total, fb = a.stats.mass / total;
  a.x -= nx * deepest * fa; a.y -= ny * deepest * fa;
  b.x += nx * deepest * fb; b.y += ny * deepest * fb;
  const closing = ((a.vx - b.vx) * nx + (a.vy - b.vy) * ny) * 1.3;
  if (closing <= 0) return;
  a.vx -= nx * closing * fa; a.vy -= ny * closing * fa;
  b.vx += nx * closing * fb; b.vy += ny * closing * fb;
}

export function stayOnPage(s: Ship, { w, h }: { w: number; h: number }) {
  const edge = (size: number) => Math.min(s.stats.radius, size / 2), mx = edge(w), my = edge(h);
  if (s.x < mx || s.x > w - mx) { s.x = clamp(s.x, mx, w - mx); s.vx *= -0.4; }
  if (s.y < my || s.y > h - my) { s.y = clamp(s.y, my, h - my); s.vy *= -0.4; }
}
