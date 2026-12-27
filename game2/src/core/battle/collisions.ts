/** Ships that touch. Every pair pushes apart; enemies also bounce, start to spin and get hurt. Friends never hurt each other. */
import { clamp, type Vec } from '../geometry.ts';
import { TUNING } from '../tuning.ts';
import { hurt } from './damage.ts';
import type { Ship } from './ship.ts';
import type { World } from './world.ts';

/** Where two ships overlap: a place in the world, how deep, and the direction from the first ship to the second. */
type Contact = { at: Vec; depth: number; x: number; y: number };

export function touching(a: Ship, b: Ship): Contact | null {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  if (far >= a.stats.radius + b.stats.radius) return null;
  // From centre to centre, or any direction for two ships in the same place.
  const cx = far > 1e-6 ? (b.x - a.x) / far : 0, cy = far > 1e-6 ? (b.y - a.y) / far : 1;
  // The deepest point says which way they part; the middle of the whole overlap is where they push. A corner alone would spin ships that meet squarely.
  let best: Contact | null = null, sum = 0, mx = 0, my = 0;
  const look = (rim: Ship, hull: Ship, sign: 1 | -1) => {
    for (const p of rim.rim) {
      const at = rim.toWorld(p);
      if (Math.hypot(at.x - hull.x, at.y - hull.y) > hull.stats.radius) continue;
      const found = hull.depth(hull.toLocal(at.x, at.y));
      if (!found) continue;
      sum += found.depth; mx += at.x * found.depth; my += at.y * found.depth;
      if (best && found.depth <= best.depth) continue;
      // The way out of the hull, turned into the world. It always leads the ships apart.
      const o = hull.toWorld(found.out), x = (o.x - hull.x) * sign, y = (o.y - hull.y) * sign;
      best = x * cx + y * cy > 0.1 ? { at, depth: found.depth, x, y } : { at, depth: found.depth, x: cx, y: cy };
    }
  };
  look(b, a, 1); look(a, b, -1);
  if (best && sum > 0) return { ...(best as Contact), at: { x: mx / sum, y: my / sum } };
  // Two equal ships in exactly the same place only touch along their outlines.
  return best ?? (far < 0.1 ? { at: { x: a.x, y: a.y }, depth: 0.1, x: cx, y: cy } : null);
}

/** Pushes both apart and changes their speed. Friends neither bounce nor start to turn. */
function part(a: Ship, b: Ship, c: Contact, friends: boolean) {
  const R = TUNING.ram, ma = 1 / a.stats.mass, mb = 1 / b.stats.mass, share = ma / (ma + mb);
  a.x -= c.x * c.depth * share; a.y -= c.y * c.depth * share;
  b.x += c.x * c.depth * (1 - share); b.y += c.y * c.depth * (1 - share);
  if (friends) {
    const closing = (a.vx - b.vx) * c.x + (a.vy - b.vy) * c.y;
    if (closing <= 0) return;
    a.vx -= c.x * closing * share; a.vy -= c.y * closing * share;
    b.vx += c.x * closing * (1 - share); b.vy += c.y * closing * (1 - share);
    return;
  }
  // Speed where they touch, which includes how fast each one turns.
  const ax = c.at.x - a.x, ay = c.at.y - a.y, bx = c.at.x - b.x, by = c.at.y - b.y;
  const closing = (a.vx - a.spin * ay - b.vx + b.spin * by) * c.x + (a.vy + a.spin * ax - b.vy - b.spin * bx) * c.y;
  if (closing <= 0) return;
  const la = ax * c.y - ay * c.x, lb = bx * c.y - by * c.x;
  const push = ((1 + R.bounce) * closing) / (ma + mb + la ** 2 / a.stats.inertia + lb ** 2 / b.stats.inertia);
  a.vx -= c.x * push * ma; a.vy -= c.y * push * ma; b.vx += c.x * push * mb; b.vy += c.y * push * mb;
  a.spin -= clamp((la * push) / a.stats.inertia, -R.spin, R.spin); b.spin += clamp((lb * push) / b.stats.inertia, -R.spin, R.spin);
}

export class Collisions {
  /** When each pair last touched, by both indexes. */
  private last = new Map<number, number>();

  step(w: World) {
    const { ships } = w, R = TUNING.ram;
    for (let i = 0; i < ships.length; i++) for (let k = i + 1; k < ships.length; k++) {
      const a = ships[i], b = ships[k];
      if (!a.alive || !b.alive) continue;
      const c = touching(a, b);
      if (!c) continue;
      const friends = a.team === b.team, pair = i * ships.length + k, fresh = w.time - (this.last.get(pair) ?? -Infinity) > R.apart, speed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
      this.last.set(pair, w.time);
      part(a, b, c, friends);
      if (friends || !fresh) continue;
      const full = R.damage * speed * Math.min(a.stats.mass, b.stats.mass), damage = full > R.least ? full : 0;
      w.events.push({ kind: 'crash', ships: [i, k], ...c.at, speed, damage });
      hurt(w, a, damage, c.at.x, c.at.y, 'impact'); hurt(w, b, damage, c.at.x, c.at.y, 'impact');
    }
  }
}
