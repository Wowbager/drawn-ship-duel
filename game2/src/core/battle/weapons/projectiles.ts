/**
 * What projectiles do to each other. There is one rule for all of them:
 *
 * - Two enemy projectiles collide, unless both are energy.
 * - Everything else that hurts enemies (beams, bubbles, clouds, explosions) also hurts their physical projectiles, and passes through energy ones.
 *
 * A new weapon only has to say what its projectile is made of (`body` in its spec).
 */
import { clamp } from '../../geometry.ts';
import type { ProjectileState, RocketState, TeamId } from '../types.ts';
import type { World } from '../world.ts';
import type { Shell } from './shell.ts';

/** How close two projectiles must come. */
const MEET = 0.45;

export const collide = (a: Pick<ProjectileState, 'team' | 'body'>, b: Pick<ProjectileState, 'team' | 'body'>) => a.team !== b.team && (a.body === 'physical' || b.body === 'physical');
/** Whether beams, bubbles, clouds and explosions of `team` hurt this projectile. */
export const vulnerable = (p: Pick<ProjectileState, 'team' | 'body'>, team: TeamId) => p.team !== team && p.body === 'physical';

/** Fast ones could jump over each other between two steps, so what counts is the closest they come during this one. */
function touch(a: ProjectileState, b: ProjectileState, dt: number) {
  const dx = a.x - b.x, dy = a.y - b.y, vx = a.vx - b.vx, vy = a.vy - b.vy, when = clamp(-(dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, dt);
  return Math.hypot(dx + vx * when, dy + vy * when) < MEET;
}

/** Runs before anything in the air moves. Rockets, missiles and torpedoes set each other off; a shell is used up and does its damage. */
export function meet(w: World, dt: number) {
  const { rockets } = w;
  for (let i = 0; i < rockets.length; i++) for (let k = i + 1; k < rockets.length; k++) {
    const a = rockets[i], b = rockets[k];
    if (collide(a, b) && touch(a, b, dt)) a.hp = b.hp = 0;
  }
  for (const s of w.shells) for (const r of rockets) {
    if (r.hp <= 0 || !collide(s, r) || !touch(s, r, dt)) continue;
    strike(s, r);
    break;
  }
}
function strike(s: Shell, r: RocketState) { s.spent = true; r.hp -= s.damage; }
