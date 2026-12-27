/** Plasma webs: a ball of arcs while closed, then an uneven net between glowing knots. */
import type { CloudState, ShellState } from '../../core/battle/types.ts';
import { partInfo } from '../../core/ship/parts.ts';
import type { ShellSpec } from '../../core/ship/weapons.ts';
import { seededRandom } from '../../core/geometry.ts';
import { light } from '../gpu/painter.ts';
import { MATERIALS, SIDES } from '../palette.ts';
import { arc, crawl } from './beams.ts';
import type { ShipLook } from '../battle/ship.ts';
import { jagged } from './places.ts';
import type { Effect, Stage } from './stage.ts';

/** Knots and threads of one net, for radius 1. Each thread has two shapes and drifts slowly from one to the other. */
type Net = { knots: number[][]; threads: { a: number[]; b: number[] }[] };
type Touch = { on: ShipLook; line: number[]; from: number[]; age: number };

export function weave(seed: number): Net {
  const random = seededRandom(seed * 7919 + 13), knots = [[0, 0]], pairs: [number, number][] = [], ring = (n: number, r: number, loose: number) => {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + (random() * 2 - 1) * loose; knots.push([Math.cos(a) * r, Math.sin(a) * r]); }
  };
  ring(5, 0.5, 0.2); ring(10, 0.96, 0.1);
  for (let i = 0; i < 5; i++) pairs.push([0, 1 + i], [1 + i, 1 + ((i + 1) % 5)], [1 + i, 6 + i * 2], [1 + i, 6 + ((i * 2 + 1) % 10)]);
  const thread = ([p, q]: [number, number]) => jagged(knots[p][0], knots[p][1], knots[q][0], knots[q][1], 0.3, 4, random);
  return { knots, threads: pairs.map((p) => ({ a: thread(p), b: thread(p) })) };
}

export class Webs implements Effect {
  private nets = new Map<number, Net>();
  private touches: Touch[] = [];
  private wait = 0;

  draw(stage: Stage, dt: number) {
    const webs = stage.state.clouds.filter((c) => !c.acid);
    for (const id of this.nets.keys()) if (!webs.some((c) => c.id === id)) this.nets.delete(id);
    for (const c of webs) this.net(c, stage);
    for (const s of stage.state.shells) if (s.web) this.ball(s, stage);
    this.arcs(webs, stage, dt);
  }

  private net(c: CloudState, stage: Stage) {
    const { under, atlas, calm, state } = stage, at = stage.moved(c), age = c.seconds - c.left, open = calm ? 1 : 1 - (1 - Math.min(1, age * 4)) ** 3, R = c.radius * open, fade = Math.min(1, c.left * 1.5, calm ? age * 4 : 1);
    let net = this.nets.get(c.id);
    if (!net) this.nets.set(c.id, (net = weave(c.id)));
    const { glow } = MATERIALS[c.acid ? 'acid' : 'electricity'];
    under.spot(atlas.disc, at.x, at.y, R * 1.04, light(glow, 0.1 * fade));
    under.spot(atlas.ring, at.x, at.y, R * 1.06, light(SIDES[c.team].field, 0.24 * fade));
    net.threads.forEach(({ a, b }, i) => {
      const t = calm ? 0.5 : 0.5 + 0.5 * Math.sin(state.time * 1.3 + i * 1.7 + c.id), path = new Array<number>(a.length);
      for (let k = 0; k < a.length; k += 2) { path[k] = at.x + (a[k] + (b[k] - a[k]) * t) * R; path[k + 1] = at.y + (a[k + 1] + (b[k + 1] - a[k + 1]) * t) * R; }
      arc(stage, path, 0.035, 0.34 * fade, under);
    });
    for (const [x, y] of net.knots) under.spot(atlas.glow, at.x + x * R, at.y + y * R, 0.32, light(glow, 0.6 * fade));
  }

  private ball(s: ShellState, stage: Stage) {
    const { over, atlas, calm, state } = stage, p = stage.moved(s), r = (partInfo(s.part).weapon!.spec as ShellSpec).cloud!.radius * 0.2, { glow, hot } = MATERIALS.electricity, seed = seededRandom(s.id * 31 + (calm ? 0 : Math.floor(state.time * 9)));
    over.spot(atlas.ring, p.x, p.y, r * 1.25, light(SIDES[s.team].field, 0.55));
    over.spot(atlas.glow, p.x, p.y, r * 1.7, light(glow, 0.4));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + seed() * 1.2, b = a + 1.6 + seed();
      arc(stage, jagged(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.x + Math.cos(b) * r, p.y + Math.sin(b) * r, 0.5, 3, seed), 0.035, 0.7);
    }
    over.spot(atlas.glow, p.x, p.y, r * 0.7, light(hot, 0.9));
  }

  /** Arcs jump from the nearest knots to a ship that touches the net. */
  private arcs(webs: CloudState[], stage: Stage, dt: number) {
    const { random, calm } = stage;
    if ((this.wait -= dt) <= 0) {
      this.wait = calm ? 0.5 : 0.11;
      for (const c of webs) for (const on of stage.ships) {
        const { ship } = on, dx = ship.x - c.x, dy = ship.y - c.y, d = Math.hypot(dx, dy);
        if (!ship.alive || ship.team === c.team || d > c.radius + ship.stats.radius) continue;
        const near = ship.toLocal(c.x, c.y);
        // A random corner of the hull that the net reaches.
        const corners = ship.stats.hull.flat().filter((p) => Math.hypot(p.x - near.x, p.y - near.y) < c.radius), p = corners.length ? corners[Math.floor(random() * corners.length)] : { x: near.x * 0.2, y: near.y * 0.2 };
        const w = ship.toWorld(p), knots = (this.nets.get(c.id)?.knots ?? []).map(([x, y]) => [c.x + x * c.radius, c.y + y * c.radius]).sort((a, b) => Math.hypot(a[0] - w.x, a[1] - w.y) - Math.hypot(b[0] - w.x, b[1] - w.y));
        if (!knots.length) continue;
        this.touches.push({ on, line: crawl(on, p.x * 0.97, p.y * 0.97, random), from: knots[Math.floor(random() * 2)], age: 0 });
        on.flash(p.x * 0.8, p.y * 0.8, 2.4, MATERIALS.electricity.glow, 0.75, 0.3);
      }
    }
    const life = calm ? 0.55 : 0.2;
    this.touches = this.touches.filter((t) => (t.age += dt) < life && t.on.ship.alive);
    for (const t of this.touches) {
      const path: number[] = [], fade = 1 - t.age / life;
      for (let k = 0; k < t.line.length; k += 2) { const p = t.on.toWorld(t.line[k], t.line[k + 1]); path.push(p.x, p.y); }
      const still = seededRandom(Math.round(t.from[0] * 97 + t.line[0] * 1013));
      arc(stage, jagged(t.from[0], t.from[1], path[0], path[1], 0.35, 4, still), 0.04, 0.7 * fade);
      arc(stage, path, 0.05, 0.9 * fade);
    }
  }
  clear() { this.nets.clear(); this.touches = []; this.wait = 0; }
}
