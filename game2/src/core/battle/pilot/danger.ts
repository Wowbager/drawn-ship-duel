/** What to stay away from. Everything here is a velocity to add to where the ship wants to go. */
import { clamp, type Vec } from '../../geometry.ts';
import { TUNING } from '../../tuning.ts';
import type { ShellState, ShipState } from '../types.ts';
import { bubbleReach, look, share, type Mind } from './senses.ts';

/** Seconds a pilot looks ahead for shots. */
const AHEAD = 1.2;

/** How wide a closed web will be. */
const opened = (s: ShellState) => s.cloud?.radius ?? 0;

/** Sideways out of the way of shots, and out of clouds. Damage that hardly matters to this ship is not worth moving for. */
export function dodge({ me, state }: Mind): Vec {
  const top = me.stats.topSpeed, tough = me.armour + me.shield;
  let x = 0, y = 0;
  const shot = (s: Vec & { vx: number; vy: number }, damage: number, blast: number, life: number) => {
    const dx = s.x - me.x, dy = s.y - me.y, vx = s.vx - me.vx, vy = s.vy - me.vy, v2 = vx * vx + vy * vy;
    const t = -(dx * vx + dy * vy) / (v2 || 1);
    if (t <= 0 || t > Math.min(AHEAD, life)) return;
    // How far from the centre it passes, and to which side.
    const px = dx + vx * t, py = dy + vy * t, miss = Math.hypot(px, py), near = me.stats.radius + blast;
    if (miss > near) return;
    const v = Math.sqrt(v2), side = Math.sign(px * vy - py * vx) || 1, force = clamp((damage * 6) / tough, 0, 1) * (1 - miss / near / 2);
    x -= (side * vy * force) / v; y += (side * vx * force) / v;
  };
  for (const r of state.rockets) if (r.team !== me.team) shot(r, r.spec.damage * r.spec.blast * 0.3 + (r.spec.cloud?.damage ?? 0), r.spec.cloud?.radius ?? r.spec.blast * 0.6, r.life);
  for (const s of state.shells) if (s.team !== me.team) shot(s, s.damage, s.web ? opened(s) : 0, s.life);
  const size = Math.hypot(x, y);
  if (size > 1) { x /= size; y /= size; }
  for (const c of state.clouds) {
    if (c.team === me.team) continue;
    const dx = me.x + me.vx * 0.6 - c.x, dy = me.y + me.vy * 0.6 - c.y, d = Math.hypot(dx, dy) || 1, near = c.radius + me.stats.radius + 1;
    if (d < near) { const force = clamp((c.damage * 12) / tough, 0.2, 1); x += (dx / d) * force; y += (dy / d) * force; }
  }
  return { x: x * top, y: y * top };
}

/** Clear of enemy bubbles, a little apart from friends, so that one explosion doesn't catch them all, and with `shy` from bumping into enemies.
 *  A loaded ship isn't shy: turning away just as the enemy comes into range would waste the best shots. */
export function keepClear({ me, state }: Mind, intoBubbles: boolean, shy: boolean): Vec {
  const st = me.stats;
  let x = 0, y = 0;
  for (const o of state.ships) {
    if (o === me || !o.alive) continue;
    const { dx, dy, dist, closing } = look(me, o), friend = o.team === me.team, touch = st.radius + o.stats.radius;
    const reach = friend || intoBubbles ? 0 : bubbleReach(me, o), bubble = reach && (share(o) > 0.12 || o.bubble.some((b) => b > 0)) ? reach + 1.5 : 0;
    if (!friend && !bubble && !shy) continue;
    const near = Math.max(friend ? touch + 3 : touch + 1.5, bubble);
    // Momentum: count the ground lost while turning round and braking.
    const lost = closing > 0 ? closing * Math.min(1.2, 1.2 / Math.max(0.5, st.topTurn) + 0.2) + closing ** 2 / Math.max(0.1, 2 * st.accel) : 0, gap = dist - (friend ? lost * 0.4 : lost) - near;
    if (gap >= 0) continue;
    const force = clamp(-gap / 5, 0, friend ? 0.6 : 1.6) * st.topSpeed;
    // Past the enemy rather than straight back, which would only end in the same place again.
    const side = Math.sign((me.vx - o.vx) * dy - (me.vy - o.vy) * dx) || 1;
    x += (-dx + side * dy * 0.5) / dist * force; y += (-dy - side * dx * 0.5) / dist * force;
  }
  return { x, y };
}

/** Away from the edges the ship is heading for, early enough to turn at speed. */
export function offEdges({ me, state }: Mind): Vec {
  const edge = Math.min(12, state.page.h / 5), top = me.stats.topSpeed;
  const push = (v: number, size: number) => (clamp(1 - v / edge, 0, 1.2) - clamp(1 - (size - v) / edge, 0, 1.2)) * 1.3 * top;
  return { x: push(me.x + me.vx * 0.9, state.page.w), y: push(me.y + me.vy * 0.9, state.page.h) };
}

/** Which way round leaves more room, for a ship circling at this distance. */
export function roomier({ me, state }: Mind, foe: ShipState, far: number): number {
  const at = Math.atan2(me.y - foe.y, me.x - foe.x), room = (turn: number) => {
    const x = foe.x + Math.cos(at + turn) * far, y = foe.y + Math.sin(at + turn) * far;
    return Math.min(x, y, state.page.w - x, state.page.h - y, TUNING.page.h / 4);
  };
  return room(0.9) - room(-0.9);
}
