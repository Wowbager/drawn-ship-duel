/** Plasma webs, as a pilot sees them: places to fly around, and walls for rockets. */
import type { Vec } from '../../geometry.ts';
import type { RocketSpec } from '../../ship/weapons.ts';
import { QUIET_LIMIT, secondsToDraw } from '../goals.ts';
import type { BattleState, Controls, TeamId } from '../types.ts';
import { crowding, tracks } from './friends.ts';
import { body, fly, type Body } from './glide.ts';
import { facing, type Mind } from './senses.ts';

/** `opens` and `ends` are seconds from now. A web that is still closed keeps flying until it opens. */
export type Web = Vec & { vx: number; vy: number; opens: number; ends: number; radius: number; slow: number };

/** Every web the other side has out, open or on its way. */
export function websAgainst(state: BattleState, team: TeamId): Web[] {
  const out: Web[] = [];
  for (const c of state.clouds) if (c.team !== team && !c.acid) out.push({ x: c.x, y: c.y, vx: 0, vy: 0, opens: 0, ends: c.left, radius: c.radius, slow: c.slow });
  for (const s of state.shells) {
    if (!s.web || s.team === team) continue;
    const { cloud } = s;
    if (cloud) out.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, opens: s.life, ends: s.life + cloud.seconds, radius: cloud.radius, slow: cloud.slow });
  }
  return out;
}

/** How deep a ship at `at` would be in a web after `t` seconds: 0 outside, 1 in the middle. */
export function depth(w: Web, at: Vec, size: number, t: number): number {
  if (t > w.ends) return 0;
  // Ships are rarely round, so a little less than their radius counts.
  const flown = Math.min(t, w.opens), near = w.radius + size * 0.85, d = Math.hypot(at.x - w.x - w.vx * flown, at.y - w.y - w.vy * flown);
  return d < near ? 1 - d / near : 0;
}

/** Whether an open web sets off a rocket on its way, too far from the target to still hurt it. */
export function stopsRockets(webs: Web[], from: Vec, to: Vec, size: number, blast: number): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, far = Math.hypot(dx, dy) || 1e-6;
  return webs.some((w) => {
    if (w.opens > 0) return false;
    const fx = w.x - from.x, fy = w.y - from.y, along = (fx * dx + fy * dy) / far, aside = Math.abs(fx * dy - fy * dx) / far;
    if (aside >= w.radius) return false;
    const half = Math.sqrt(w.radius ** 2 - aside ** 2), enters = Math.max(0, along - half);
    return along + half > 0 && far - enters > size + blast * 0.6;
  });
}
export const blastOf = (s: RocketSpec) => s.cloud?.radius ?? s.blast;

/** Seconds looked ahead for webs and friends, in how many steps. */
const AHEAD = 2, STEPS = 16;

/** For ways of flying that don't plan ahead: keeps the course unless it leads into a web or a friend, and then takes the smallest turn that leads past it. */
export function detour(mind: Mind, usual: Controls): Controls {
  const { me, state } = mind, st = me.stats, dt = AHEAD / STEPS;
  if (usual.course === null) return usual;
  // When nothing has happened for long, someone has to go through a web.
  const webs = secondsToDraw(state) < QUIET_LIMIT / 3 ? [] : websAgainst(state, me.team), friends = tracks(mind, STEPS, dt);
  if (!webs.length && !friends.length) return usual;
  const inside = (course: number, thrust: number) => {
    const s: Body = body(me);
    let sum = 0;
    for (let i = 1; i <= STEPS; i++) { fly(s, st, course, thrust, dt); for (const w of webs) { const d = depth(w, s, st.radius, i * dt); if (d) sum += 0.3 + d; } sum += 2 * crowding(friends, s, i - 1); }
    return sum;
  };
  let least = inside(usual.course, usual.thrust);
  if (!least) return usual;
  let course = usual.course, thrust = usual.thrust;
  for (let i = 1; i <= 6; i++) for (const side of [mind.orbit, -mind.orbit]) {
    const way = usual.course + (side * i * Math.PI) / 6, sum = inside(way, 1);
    // Small turns come first; a larger one has to be clearly better.
    if (sum < least - 0.3 || (!sum && least)) { least = sum; course = way; thrust = 1; }
  }
  return { ...usual, course, thrust: course === usual.course || facing(me, course, 0.8) ? thrust : 0 };
}
