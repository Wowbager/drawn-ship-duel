/** The usual ways of flying, which plan.ts starts from. Ships glide, so a good pilot gets some speed sideways, then turns the nose to the enemy and fires while drifting past. */
import { clamp, type Vec } from '../../geometry.ts';
import { secondsToDraw } from '../goals.ts';
import { idle, type Controls, type ShipState } from '../types.ts';
import { dodge, keepClear, offEdges, roomier } from './danger.ts';
import { barrelReach, barrels, bubbleReach, facing, goodRange, headingOf, look, meet, share, usefulReach, weight, type Barrel, type Mind } from './senses.ts';

/** How far to the side of the enemy ships come in, in radians. */
const ANGLE = 0.5;
/** More than this share of top speed sideways, and a ship would be carried off instead of circling. */
const TOO_FAST = 1.1;

const add = (...all: Vec[]): Vec => ({ x: all.reduce((n, v) => n + v.x, 0), y: all.reduce((n, v) => n + v.y, 0) });
const limit = (v: Vec, most: number): Vec => { const k = Math.min(1, most / (Math.hypot(v.x, v.y) || 1)); return { x: v.x * k, y: v.y * k }; };

/** Speed sideways, seen from the enemy. Positive is the way round that `orbit` 1 goes. */
function crossing(me: ShipState, foe: ShipState): number {
  const { dx, dy, dist } = look(me, foe);
  return ((me.vy - foe.vy) * dx - (me.vx - foe.vx) * dy) / dist;
}
/** While circling, the enemy's direction keeps turning, and a nose that only follows it stays behind. This much further ahead it is just right. */
function ahead(me: ShipState, across: number, dist: number): number {
  const rate = -across / Math.max(dist, 3);
  return clamp(rate * 0.1 + (Math.sign(rate) * rate ** 2) / Math.max(0.05, 1.6 * me.stats.turnAccel), -0.6, 0.6);
}

/** Sometimes changes the way round, so that a circling ship is hard to lead. */
function chooseSide(mind: Mind, foe: ShipState, far: number) {
  const { me } = mind, { dist } = look(me, foe), across = crossing(me, foe), room = roomier(mind, foe, far);
  // Two ships that pass on the same hand miss each other. Against the way they already turn around each other they would bump.
  if (Math.abs(across) > me.stats.topSpeed * 0.25) mind.orbit = Math.sign(across);
  if (mind.keep > 0) return;
  if (Math.abs(room) > 4) mind.orbit = Math.sign(room);
  else if (dist < far + 6 && mind.random() < 0.2) mind.orbit *= -1;
  mind.keep = 1.5 + mind.random() * 3;
}

/** How far away to fight. */
export function rangeFor(mind: Mind, foe: ShipState, all: Barrel[]): number {
  const { me, state, refilling } = mind, st = me.stats, reach = usefulReach(all), size = foe.stats.radius * 0.7, theirs = barrelReach(me, foe), bubble = bubbleReach(me, foe);
  const quicker = st.topSpeed > foe.stats.topSpeed * 0.9, dry = share(foe) < 0.12, late = secondsToDraw(state) < 40;
  // Refilling is the time to be somewhere else, unless the enemy has nothing to fire either.
  if (refilling && !late && !dry) return Math.min(Math.max(theirs + 3, bubble + 4, 16), state.page.h * 0.42);
  let want = goodRange(all, foe);
  // Out of their reach but not out of ours is the best place there is, for a ship quick enough to stay there.
  if (quicker && theirs + 1.5 < reach * 0.92 + size) want = Math.max(want, theirs + 1.5);
  if (dry || late) want *= 0.65;
  return Math.max(want, bubble && bubble + 2 < reach + size ? bubble + 2 : 0, st.radius + foe.stats.radius + 2);
}

/** With weapons in front: comes in at an angle, fires while gliding past, and makes its sharp turns while the tanks fill up. */
/** `post` is where the group wants this ship, until it comes into range. */
export function strafe(mind: Mind, foe: ShipState, post: Vec | null = null): Controls {
  const { me, refilling } = mind, st = me.stats, top = st.topSpeed, front = barrels(me).filter((m) => !m.side), reach = usefulReach(front), size = foe.stats.radius * 0.7;
  const { dx, dy, dist, closing } = look(me, foe), ux = dx / dist, uy = dy / dist, want = rangeFor(mind, foe, front), bubble = bubbleReach(me, foe);
  chooseSide(mind, foe, want);
  const across = crossing(me, foe), swing = ahead(me, across, dist);
  const duck = dodge(mind), clear = keepClear(mind, bubble > 0 && bubble + 2 >= reach + size, refilling), edge = offEdges(mind);
  const trouble = Math.hypot(clear.x, clear.y) > top * 0.35;

  if (refilling || trouble) {
    // Sideways when close, mostly straight in or out otherwise.
    const off = clamp((dist - want) / 9, -1, 1), radial = off * top * 0.85, sideways = mind.orbit * top * (0.62 - 0.27 * Math.abs(off));
    const go = limit(add({ x: ux * radial - uy * sideways + foe.vx * 0.35, y: uy * radial + ux * sideways + foe.vy * 0.35 }, duck, clear, edge), top * 0.95);
    const ex = go.x - me.vx, ey = go.y - me.vy, burn = headingOf(ex, ey);
    // Fast enough in the right direction: back to aiming.
    if (Math.hypot(ex, ey) > top * 0.25) return { ...idle(), course: burn, thrust: facing(me, burn, 0.8) ? 1 : 0 };
  }

  const heavy = front.reduce((a, b) => (weight(b) > weight(a) ? b : a)), at = meet(me, heavy, foe), aim = headingOf(at.x, at.y);
  const stop = closing > 0 ? closing ** 2 / Math.max(0.1, 2 * st.accel) : 0, left = dist - stop - want;
  // Never straight at the enemy from far away. The nose comes round to it in time for the first shot.
  const early = clamp((dist - reach - size - 5 - Math.max(0, closing) * (0.3 + 0.8 / Math.max(0.5, st.topTurn))) / 6, 0, 1);
  if (early > 0 && post) {
    const px = post.x - me.x, py = post.y - me.y, far = Math.hypot(px, py), speed = (me.vx * px + me.vy * py) / (far || 1);
    // In its place it turns to the enemy and waits for it to come.
    if (far < 2) return { ...idle(), course: aim + swing };
    const course = headingOf(...turned(px, py, 0, duck, edge, top));
    return { ...idle(), course, thrust: far > Math.max(0, speed) ** 2 / Math.max(0.1, 2 * st.accel) && facing(me, course, 0.8) ? 1 : 0 };
  }
  if (early > 0) {
    const course = headingOf(...turned(dx, dy, mind.orbit * ANGLE * early * (1 - Math.abs(across) / Math.max(0.1, top * TOO_FAST)) + swing, duck, edge, top));
    return { ...idle(), course, thrust: left > 0 && facing(me, course, 0.8) ? 1 : 0 };
  }
  // Pushing towards the enemy bends the way around it: with some speed sideways that gives a circle with the nose on the enemy.
  const inward = (across ** 2 / dist) * 0.5 + (dist - want) * 0.8 - closing * 1.5;
  // Too slow or too fast sideways: lean over as far as the shots still land.
  const most = Math.min(0.5, (heavy.spec.kind === 'rocket' ? 0.05 : heavy.swing * 0.7) + Math.atan2(foe.stats.radius * 0.4, dist));
  const lean = Math.abs(across) < top * 0.35 ? most * (Math.sign(across) || mind.orbit) : Math.abs(across) > top * TOO_FAST ? -most * Math.sign(across) : 0;
  const course = aim + swing + lean;
  return { ...idle(), course, thrust: facing(me, course, 0.6) ? clamp((inward + (lean ? 0.3 * st.accel : 0)) / Math.max(0.1, st.accel), 0, 1) : 0 };
}
/** A direction turned by an angle, and bent by what is in the way. */
function turned(dx: number, dy: number, by: number, duck: Vec, edge: Vec, top: number): [number, number] {
  const far = Math.hypot(dx, dy), h = headingOf(dx, dy) + by;
  return far ? [Math.sin(h) * top + duck.x * 0.6 + edge.x * 0.5, -Math.cos(h) * top + duck.y * 0.6 + edge.y * 0.5] : [0, -1];
}

/** For ships with only bubbles, or nothing at all: cuts the enemy off, and stands back while there is no energy for a bubble. */
export function press(mind: Mind, foe: ShipState, post: Vec | null = null): Controls {
  const { me, refilling } = mind, st = me.stats, { dx, dy, dist } = look(me, foe), t = clamp(dist / Math.max(2, st.topSpeed), 0, 2.5);
  const away = refilling && st.topSpeed > foe.stats.topSpeed * 0.6 && dist < barrelReach(me, foe) + 3;
  chooseSide(mind, foe, dist);
  const x = away ? -dx - mind.orbit * dy * 0.6 : post ? post.x - me.x : dx + foe.vx * t, y = away ? -dy + mind.orbit * dx * 0.6 : post ? post.y - me.y : dy + foe.vy * t, long = Math.hypot(x, y) || 1;
  // Weaving a little on the way in: straight rockets then need more luck.
  const weave = away || dist < 9 ? 0 : 0.35 * mind.orbit, go = add({ x: ((x - y * weave) / long) * st.topSpeed, y: ((y + x * weave) / long) * st.topSpeed }, limit(dodge(mind), st.topSpeed * 0.5), away ? offEdges(mind) : { x: 0, y: 0 });
  const course = headingOf(go.x, go.y);
  return { ...idle(), course, thrust: facing(me, course, 0.8) ? 1 : 0 };
}
