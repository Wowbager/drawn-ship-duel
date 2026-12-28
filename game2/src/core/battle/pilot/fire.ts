/** When to fire. Kept apart from flying: whatever a ship is busy with, it fires as soon as that makes sense. */
import { angleDiff } from '../../geometry.ts';
import type { ShipState } from '../types.ts';
import { vulnerable } from '../weapons/projectiles.ts';
import { barrels, bubbleRadius, distance, hasFields, headingOf, isRocket, meet, reachOf, share, shotSpeed, weight, type Barrel, type Mind } from './senses.ts';
import { blastOf, stopsRockets, websAgainst, type Web } from './webs.ts';

/** Fires when enough of the front weapons would hit something. */
export function wantsToFire(mind: Mind, foes: ShipState[]): boolean {
  if (opensWeb(mind, foes)) return false;
  if (pulse(mind, foes)) return true;
  const { me } = mind, webs = websAgainst(mind.state, me.team);
  let all = 0, hits = 0;
  for (const m of barrels(me)) {
    if (m.side) continue;
    all += weight(m);
    if (foes.some((f) => wouldHit(me, m, f, webs))) hits += weight(m);
  }
  if (hits > 0) return mind.refilling ? hits > all * 0.8 && share(me) > 0.1 : hits >= all * 0.3;
  return stopsRocket(mind);
}

/** Bubbles don't count: a rocket that goes off at their edge still hurts, and waiting for them to vanish costs more than it saves. */
function wouldHit(me: ShipState, m: Barrel, f: ShipState, webs: Web[]): boolean {
  const p = me.toWorld(m), now = distance(p, f), size = f.stats.radius * 0.7;
  if (now > reachOf(m) + size) return false;
  if (isRocket(m) && m.spec.body === 'physical' && stopsRockets(webs, p, f, f.stats.radius, blastOf(m.spec))) return false;
  const { x: dx, y: dy } = meet(me, m, f, p);
  // Something that is gone by the time the shot arrives is out of reach.
  if (Math.hypot(dx, dy) > m.spec.range + size) return false;
  const off = Math.abs(angleDiff(me.heading + m.angle, headingOf(dx, dy)));
  return off < (isRocket(m) && m.spec.turn ? 0.8 : m.swing + Math.atan2(f.stats.radius * 0.8, now));
}

/** Guns and lasers can shoot physical projectiles down, which is worth it as long as there is energy to spare. */
function stopsRocket({ me, state, refilling }: Mind): boolean {
  if (refilling || share(me) < 0.5) return false;
  const guns = barrels(me).filter((m) => !m.side && !isRocket(m) && !(m.spec.kind === 'shell' && m.spec.cloud));
  if (!guns.length) return false;
  const m = guns[0], p = me.toWorld(m);
  return state.rockets.some((r) => {
    if (!vulnerable(r, me.team)) return false;
    const d = distance(p, r), t = shotSpeed(m) ? d / (shotSpeed(m) + 15) : 0, dx = r.x + (r.vx - me.vx) * t - p.x, dy = r.y + (r.vy - me.vy) * t - p.y;
    return d < Math.min(9, m.spec.range) && Math.abs(angleDiff(me.heading, headingOf(dx, dy))) < 0.12;
  });
}

/** Letting go of fire opens a web. The time for that is when it is about to pass an enemy. */
function opensWeb({ me, state }: Mind, foes: ShipState[]): boolean {
  const mine = me.stats.mounts.find((m) => m.spec.kind === 'shell' && m.spec.cloud && !m.side);
  if (!mine) return false;
  return state.shells.some((s) => s.web && s.team === me.team && s.part === mine.part && foes.some((f) => {
    const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy);
    return d < f.stats.radius + 3 && (s.vx - f.vx) * dx + (s.vy - f.vy) * dy < d * 4;
  }));
}

/** Pulses when something is about to hit the ship or be hit. Bubbles only stop physical projectiles. */
export function pulse(mind: Mind, foes: ShipState[]): boolean {
  const { me, state } = mind;
  if (!hasFields(me) || mind.refilling) return false;
  const inReach = foes.some((f) => distance(me, f) < me.stats.radius + bubbleRadius(me) + f.stats.radius + 1);
  if (barrels(me).length) return inReach;
  const aimedAt = foes.some((f) => f.stats.mounts.some((m) => isRocket(m) && m.spec.body === 'physical') && distance(me, f) < 27 && share(f) > 0.15
    && Math.abs(angleDiff(f.heading, headingOf(me.x - f.x, me.y - f.y))) < 0.25);
  if (inReach || aimedAt || state.rockets.some((r) => vulnerable(r, me.team) && distance(r, me) < 20)) mind.hold = 0.7;
  return mind.hold > 0;
}
