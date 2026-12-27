import { angleDiff, clamp } from './geometry.ts';
import { idle, type Controls, type Ship, type World } from './world.ts';

const bubbleRadius = (s: Ship) => Math.max(0, ...s.stats.pulsars.map((p) => p.spec.radius));
const heading = (dx: number, dy: number) => Math.atan2(dx, -dy);
/** The longest shot a pilot takes with a rocket. */
const FAR = 21;
/** How much a loaded raider flinches when a gunship charges it, from 0 to 1. Lower makes groups of raiders much deadlier. */
const FLINCH = 0.65;
const distance = (a: Ship, b: Ship) => Math.hypot(a.x - b.x, a.y - b.y);
const share = (s: Ship) => s.energy / s.stats.energy;
const barrels = (s: Ship) => [...s.stats.rockets, ...s.stats.guns];
/** Energy per second a barrel spends, which is close enough to how much it matters. */
const weight = (g: ReturnType<typeof barrels>[number]) => g.spec.rate * g.spec.cost * (('volley' in g.spec && g.spec.volley) || 1);

/** How far `foe`'s bubbles reach, centre to centre, or 0. */
const bubble = (me: Ship, foe: Ship) => (foe.stats.pulsars.length ? foe.stats.radius + bubbleRadius(foe) + me.stats.radius : 0);

/** How far the guns reach that `foe` can point at `me` where it is now. Behind most ships there are none. */
function gunsOn(me: Ship, foe: Ship): number {
  const at = angleDiff(foe.heading, heading(me.x - foe.x, me.y - foe.y));
  return Math.max(0, ...foe.stats.guns.filter((g) => Math.abs(angleDiff(g.angle, at)) < g.swing + 0.4)
    .map((g) => g.spec.range + Math.hypot(g.x, g.y) + me.stats.radius));
}

/** Picks a way of flying from the ship's weapons and speed, and thinks a few times a second, like a person would. */
export class Pilot {
  private wait = 0;
  private refilling = false;
  private hold = 0;
  private orbit = 1;
  private last = idle();
  private world: World;
  private me: Ship;
  constructor(world: World, ship: number) { this.world = world; this.me = world.ships[ship]; }

  think(dt: number): Controls {
    this.wait -= dt; this.hold -= dt;
    if (this.wait <= 0 && this.me.alive) {
      this.wait = 0.12 + this.world.random() * 0.08;
      const foes = this.world.foes(this.me).sort((a, b) => distance(this.me, a) - distance(this.me, b));
      this.last = foes.length ? this.fight(foes) : idle();
    }
    return this.last;
  }

  private fight(foes: Ship[]): Controls {
    const me = this.me, st = me.stats;
    // Wait for a useful amount of energy, but never for long: a ship with weak reactors would sit out the fight.
    // Too little for the dearest shot counts as empty, or cheap shots would keep the tanks from ever filling up.
    const dearest = Math.max(0, ...barrels(me).map((g) => g.spec.cost * (('volley' in g.spec && g.spec.volley) || 1)));
    const empty = clamp(dearest / st.energy, 0.04, 0.3), enough = clamp((6 * Math.max(0, st.recharge)) / st.energy, empty + 0.1, 0.5);
    if (share(me) < empty) this.refilling = true;
    else if (share(me) > enough) this.refilling = false;

    const front = barrels(me).filter((g) => !g.side);
    if (!barrels(me).length) return this.fortress(foes);
    // Hit and run needs speed. Slow ships with rockets fight like gunships.
    const quick = st.topSpeed > 5 && st.topSpeed > foes[0].stats.topSpeed * 0.6;
    const c = quick && front.some((g) => 'blast' in g.spec) ? this.raid(foes) : this.charge(foes);
    return { ...c, fire: this.shoot(foes), broadside: !this.refilling };
  }

  /** Whatever the ship is busy with, it fires as soon as enough of its front weapons would hit something. */
  private shoot(foes: Ship[]): boolean {
    const me = this.me, front = barrels(me).filter((g) => !g.side);
    if (this.bubbles(foes)) return true;
    let all = 0, hits = 0;
    for (const g of front) {
      const p = me.toWorld(g);
      all += weight(g);
      if (foes.some((f) => {
        let dx = f.x - p.x, dy = f.y - p.y;
        const d = Math.hypot(dx, dy), rocket = 'blast' in g.spec, guided = rocket && !!(g.spec as { turn?: number }).turn;
        // Rockets from right across the page are easy to dodge, and no fun to be hit by.
        if (d > (rocket ? Math.min(g.spec.range, FAR) : g.spec.range) + f.stats.radius * 0.7) return false;
        // Strong bubbles set rockets off early, unless the ship inside is about to run dry.
        if (rocket && f.bubblePower > 0.6 && share(f) > 0.1) return false;
        if (g.spec.speed) { const t = d / g.spec.speed; dx += (f.vx - me.vx) * t; dy += (f.vy - me.vy) * t; }
        const off = Math.abs(angleDiff(me.heading + g.angle, heading(dx, dy)));
        return off < (guided ? 0.8 : g.swing + Math.atan2(f.stats.radius * 0.8, d));
      })) hits += weight(g);
    }
    // While refilling, only a shot that nearly everything on board can join is worth it.
    return hits > 0 && (this.refilling ? hits > all * 0.8 && share(me) > 0.1 : hits >= all * 0.3);
  }

  /** Pulses when something is about to hit it or be hit. */
  private bubbles(foes: Ship[]): boolean {
    const me = this.me;
    if (!me.stats.pulsars.length || this.refilling) return false;
    const inReach = distance(me, foes[0]) < me.stats.radius + bubbleRadius(me) + foes[0].stats.radius + 1;
    if (barrels(me).length) return inReach;
    const aimedAt = foes.some((f) => f.stats.rockets.length > 0 && distance(me, f) < 27 && share(f) > 0.15
      && Math.abs(angleDiff(f.heading, heading(me.x - f.x, me.y - f.y))) < 0.25);
    const incoming = this.world.rockets.some((r) => r.team !== me.team && Math.hypot(r.x - me.x, r.y - me.y) < 20);
    if (inReach || aimedAt || incoming) this.hold = 0.7;
    return this.hold > 0;
  }

  /** Dives in firing, slips past the bubbles, and backs off only to recharge. */
  private raid(foes: Ship[]): Controls {
    const me = this.me, foe = foes[0];
    const reach = Math.max(...barrels(me).filter((g) => !g.side).map((g) => g.spec.range));
    for (const f of foes) {
      const dx = f.x - me.x, dy = f.y - me.y, dist = Math.hypot(dx, dy);
      // Bubbles always hurt, so stay out of them. Guns only count while there is nothing to answer them with.
      const near = Math.max(bubble(me, f) && bubble(me, f) + 1.5, me.stats.radius + f.stats.radius + (this.refilling ? 4 : 2), this.refilling ? gunsOn(me, f) + 1 : 0);
      // Momentum: count the ground lost while turning round and braking.
      // A loaded raider mostly stands its ground when a gunship charges.
      const wary = this.refilling || bubble(me, f) > 0 ? 1 : FLINCH;
      const closing = ((me.vx - wary * f.vx) * dx + (me.vy - wary * f.vy) * dy) / dist;
      const overrun = closing > 0 ? closing * 1.2 + closing ** 2 / (2 * me.stats.accel) : 0;
      if (dist - overrun < near) return this.retreat(dx, dy, dist);
    }

    const dx = foe.x - me.x, dy = foe.y - me.y, dist = Math.hypot(dx, dy);
    const closing = ((me.vx - foe.vx) * dx + (me.vy - foe.vy) * dy) / dist, flight = dist / 27;
    const aim = heading(dx + (foe.vx - me.vx) * flight, dy + (foe.vy - me.vy) * flight);
    const off = Math.abs(angleDiff(me.heading, aim));
    const comfortable = Math.min(Math.max(bubble(me, foe) + 5, reach * 0.55), reach * 0.9);
    return { ...idle(), course: aim, thrust: !this.refilling && dist > comfortable && closing < 5 && off < 0.5 ? 1 : 0 };
  }

  private retreat(dx: number, dy: number, dist: number): Controls {
    const me = this.me;
    if (this.world.random() < 0.02) this.orbit *= -1;
    // Away from the enemy and a little sideways.
    const course = this.offEdges(-dx / dist - (this.orbit * dy * 0.6) / dist, -dy / dist + (this.orbit * dx * 0.6) / dist);
    return { ...idle(), course, thrust: Math.abs(angleDiff(me.heading, course)) < 1.1 ? 1 : 0 };
  }

  /** Bends a direction away from the edges the ship is heading for, early enough to turn at speed. */
  private offEdges(x: number, y: number): number {
    const me = this.me, { w, h } = this.world.page, edge = 13;
    const at = { x: me.x + me.vx * 1.2, y: me.y + me.vy * 1.2 };
    const push = (v: number, size: number) => clamp(1 - v / edge, 0, 1) * 2.5 - clamp(1 - (size - v) / edge, 0, 1) * 2.5;
    return heading(x + push(at.x, w), y + push(at.y, h));
  }

  /** Always closes in, and pulses when something is about to hit it or be hit. */
  private fortress(foes: Ship[]): Controls {
    const me = this.me, foe = foes[0];
    const course = heading(foe.x - me.x + foe.vx * 1.5, foe.y - me.y + foe.vy * 1.5);
    return { ...idle(), course, thrust: Math.abs(angleDiff(me.heading, course)) < 0.8 ? 1 : 0, fire: this.bubbles(foes) };
  }

  /** Charges with the front guns. A ship with a broadside then swings side-on and circles; one without keeps its nose on the enemy. */
  private charge(foes: Ship[]): Controls {
    const me = this.me, foe = foes[0], { w, h } = this.world.page, all = barrels(me);
    const dx = foe.x - me.x, dy = foe.y - me.y, dist = Math.hypot(dx, dy), bearing = heading(dx, dy);
    const power = (side: boolean) => all.filter((g) => g.side === side).reduce((n, g) => n + weight(g) * (side ? 0.5 : 1), 0);
    const circling = power(true) > power(false) * 0.6;
    // Come close enough for the weapons that matter: half of the firepower should reach.
    const ranges = all.filter((g) => g.side === circling).map((g) => g.spec.range).sort((a, b) => a - b), reach = ranges[ranges.length >> 1];
    // Staying out of the bubbles only makes sense for weapons that reach across them.
    const edge = bubble(me, foe) + 1, keepOff = edge > 1 && reach + foe.stats.radius * 0.7 > edge ? edge : 0;
    // Bubbles are worth avoiding, but guns are not: two gunships keeping their distance would circle forever.
    const want = me.stats.pulsars.length ? 0 : Math.max(keepOff, Math.min(11, reach * 0.7 + foe.stats.radius)), flight = dist / 20;
    const aim = heading(dx + (foe.vx - me.vx) * flight, dy + (foe.vy - me.vy) * flight);
    const closing = ((me.vx - foe.vx) * dx + (me.vy - foe.vy) * dy) / dist;
    if (!circling) {
      const stop = closing > 0 ? closing ** 2 / (2 * me.stats.accel || 1) : 0;
      if (keepOff && dist - closing * 0.8 - stop < keepOff) return this.retreat(dx, dy, dist);
      return { ...idle(), course: aim, thrust: dist - stop > want && Math.abs(angleDiff(me.heading, aim)) < 0.8 ? 1 : 0 };
    }
    // Two gunships arriving at full speed would race straight past each other, with hardly a shot fired.
    const easy = !foe.stats.guns.length || closing < 5 + Math.max(0, dist - want - 12) * 0.4;
    let course = aim;
    if (dist < want + 6) {
      // Circle whichever way needs less turning, unless that runs into the edge of the page.
      if (this.hold <= 0) {
        this.orbit = Math.sign(angleDiff(bearing, me.heading)) || 1;
        const ahead = bearing + (this.orbit * Math.PI) / 2, x = me.x + Math.sin(ahead) * 16, y = me.y - Math.cos(ahead) * 16;
        if (x < 6 || y < 6 || x > w - 6 || y > h - 6) this.orbit *= -1;
        this.hold = 1.5;
      }
      course = bearing + this.orbit * (Math.PI / 2 + clamp((want - dist) / 10, -0.9, 0.7));
    }
    return { ...idle(), course, thrust: (easy || dist < want) && Math.abs(angleDiff(me.heading, course)) < 1 ? 1 : 0 };
  }
}
