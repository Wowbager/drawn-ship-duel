/** What everything with a barrel has in common: swinging towards an enemy, and firing when told to. */
import { angleDiff, clamp } from '../../geometry.ts';
import type { Mount } from '../../ship/stats.ts';
import type { FieldSpec, WeaponSpec } from '../../ship/weapons.ts';
import { TUNING } from '../../tuning.ts';
import type { Ship } from '../ship.ts';
import type { World } from '../world.ts';

export type BarrelSpec = Exclude<WeaponSpec, FieldSpec>;

/** How much of the ship's own speed a shot keeps. A rocket's engine soon turns all of it towards where it points. */
export const carried = (s: BarrelSpec) => (s.kind === 'rocket' ? 0 : 1);

/** Swings towards the closest enemy within reach, leading moving ones. True when the barrel wants to fire. */
export function aim(w: World, s: Ship, m: Mount<BarrelSpec>, i: number, dt: number): boolean {
  const p = s.toWorld(m), speed = m.spec.kind === 'beam' ? 0 : m.spec.speed, keeps = carried(m.spec);
  let best = Infinity, wanted = 0;
  for (const o of w.ships) {
    if (!o.alive || o.team === s.team) continue;
    let dx = o.x - p.x, dy = o.y - p.y;
    const d = Math.hypot(dx, dy), r = o.stats.radius * 0.7;
    if (d > m.spec.range + r || d > best) continue;
    if (speed) { const t = d / speed; dx += (o.vx - s.vx * keeps) * t; dy += (o.vy - s.vy * keeps) * t; }
    const off = angleDiff(s.heading + m.angle, Math.atan2(dx, -dy));
    if (Math.abs(off) > m.swing + Math.atan2(r, d)) continue;
    best = d; wanted = clamp(off, -m.swing, m.swing);
  }
  const most = ((TUNING.aim.turn * Math.PI) / 180) * dt;
  s.swung[i] += clamp(wanted - s.swung[i], -most, most);
  return m.side ? s.controls.broadside && !s.sideRest && best < Infinity : s.controls.fire;
}

/** Where a barrel points now. */
export const pointing = (s: Ship, m: Mount, i: number) => s.heading + m.angle + s.swung[i];
/** A little off to either side, within the full fan of `spread` degrees. */
export const scatter = (w: World, spread: number) => ((w.random() - 0.5) * spread * Math.PI) / 180;
