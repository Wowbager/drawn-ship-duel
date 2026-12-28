/** Energy torpedoes: a bright core held in a turning cage of plasma, with two threads winding round its way. Where one goes off, a shockwave runs out to the edge of its blast. */
import type { BattleEvent, RocketState } from '../../core/battle/types.ts';
import { seededRandom } from '../../core/geometry.ts';
import { light, solid } from '../gpu/painter.ts';
import { MATERIALS, SIDES } from '../palette.ts';
import { jagged } from './places.ts';
import type { Effect, Stage } from './stage.ts';

/** Seconds that the threads behind a torpedo last. */
const THREAD = 0.42;
/** How often they wind round in a second. */
const TURNS = 15;
/** How long a shockwave takes to reach its edge, and then to fade, for a blast of radius 1. Larger ones take a little longer. */
const RUN = 0.22, FADE = 0.2;
/** Where the line of the ring picture lies, as a share of its radius. */
const RIM = 0.93;
/** The size of the core. Slow, strong ones are larger. */
export const sizeOf = (r: Pick<RocketState, 'spec'>) => 0.24 + Math.min(0.3, 0.05 * Math.sqrt(r.spec.damage));

/** `path` holds x, y and the time for each step, oldest first. */
type Threads = { path: number[]; size: number; flying: boolean };
type Wave = { x: number; y: number; r: number; team: 0 | 1; age: number; run: number; seed: number };

export class Torpedoes implements Effect {
  private threads = new Map<number, Threads>();
  private waves: Wave[] = [];

  step({ state }: Stage) {
    for (const t of this.threads.values()) t.flying = false;
    for (const r of state.rockets) {
      if (r.body !== 'energy') continue;
      let t = this.threads.get(r.id);
      if (!t) this.threads.set(r.id, (t = { path: [], size: sizeOf(r), flying: true }));
      t.flying = true;
      t.path.push(r.x, r.y, state.time);
    }
    for (const [id, t] of this.threads) {
      let old = 0;
      while (old < t.path.length && state.time - t.path[old + 2] > THREAD) old += 3;
      if (old) t.path.splice(0, old);
      if (!t.flying && t.path.length < 6) this.threads.delete(id);
    }
  }
  draw(stage: Stage, dt: number) {
    for (const t of this.threads.values()) this.wind(t, stage);
    for (const r of stage.state.rockets) if (r.body === 'energy') this.body(r, stage);
    this.waves = this.waves.filter((w) => (w.age += dt) < w.run + FADE);
    for (const w of this.waves) this.wave(w, stage);
  }

  private wind({ path, size }: Threads, { over, atlas, state }: Stage) {
    const n = path.length / 3, { glow, hot } = MATERIALS.plasma;
    if (n < 3) return;
    const age = (i: number) => Math.min(1, (state.time - path[i * 3 + 2]) / THREAD);
    for (const side of [1, -1]) {
      const line: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, dx = path[b] - path[a], dy = path[b + 1] - path[a + 1], l = Math.hypot(dx, dy) || 1;
        // Where a thread stands depends on when it was laid, so it stays in space while the torpedo flies on.
        const out = side * size * 0.75 * Math.sin(path[i * 3 + 2] * TURNS) * (1 - 0.5 * age(i));
        line.push(path[i * 3] - (dy / l) * out, path[i * 3 + 1] + (dx / l) * out);
      }
      const fade = (t: number) => (1 - age(Math.round(t * (n - 1)))) ** 1.3;
      over.path(atlas.soft, line, size * 0.9, (t) => light(glow, 0.4 * fade(t)));
      over.path(atlas.core, line, size * 0.16, (t) => light(hot, 0.7 * fade(t)));
    }
  }

  private body(r: RocketState, stage: Stage) {
    const { over, atlas, calm, state } = stage, p = stage.moved(r), size = sizeOf(r), { glow, hot } = MATERIALS.plasma, time = calm ? 0 : state.time, beat = calm ? 1 : 1 + 0.07 * Math.sin(time * 19 + r.id);
    over.spot(atlas.glow, p.x, p.y, size * 2.5 * beat, light(glow, 0.42));
    over.spot(atlas.disc, p.x, p.y, size * 1.12, light(glow, 0.5));
    over.spot(atlas.ring, p.x, p.y, size * 1.45, light(SIDES[r.team].field, 0.75));
    // The cage: two thin hoops around the core that tumble, seen as ovals that open and close.
    for (let k = 0; k < 2; k++) {
      const lean = r.heading + (k ? 1 : -1) * (0.75 + time * 2.2) + r.id, flat = calm ? 0.45 : 0.25 + 0.6 * Math.abs(Math.sin(time * 4.3 + k * 1.4 + r.id)), hoop: number[] = [], c = Math.cos(lean), s = Math.sin(lean);
      for (let i = 0; i <= 18; i++) { const a = (i / 18) * 2 * Math.PI, u = Math.cos(a) * size * 1.2, v = Math.sin(a) * size * 1.2 * flat; hoop.push(p.x + u * c - v * s, p.y + u * s + v * c); }
      over.path(atlas.core, hoop, size * 0.13, light(hot, 0.72));
    }
    over.spot(atlas.glow, p.x, p.y, size * 0.85 * beat, light(hot, 1));
    over.spot(atlas.glow, p.x, p.y, size * 0.5, light(0xffffff, 1));
  }

  /** A thin bright front with darker air behind it, and short arcs that ride along on it. It stops exactly where the damage does. */
  private wave(w: Wave, { over, under, atlas, calm }: Stage) {
    const { glow, hot } = MATERIALS.plasma, k = calm ? 1 : Math.min(1, w.age / w.run), R = w.r * (1 - (1 - k) ** 2.2), fade = calm ? 1 - w.age / (w.run + FADE) : w.age < w.run ? 1 - 0.35 * k : 0.65 * (1 - (w.age - w.run) / FADE);
    under.spot(atlas.disc, w.x, w.y, R, light(glow, 0.3 * fade));
    over.spot(atlas.ring, w.x, w.y, (R * 0.88) / RIM, solid(0x160c26, 0.4 * fade));
    over.spot(atlas.ring, w.x, w.y, R / RIM, light(glow, fade));
    over.spot(atlas.ring, w.x, w.y, (R * 0.985) / RIM, light(hot, 0.7 * fade * fade));
    if (calm) return;
    // A second, weaker front follows.
    const late = Math.max(0, (w.age - 0.07) / (w.run + 0.07));
    if (late > 0 && late < 1) over.spot(atlas.ring, w.x, w.y, (w.r * 0.72 * (1 - (1 - late) ** 2)) / RIM, light(glow, 0.5 * (1 - late)));
    const random = seededRandom(w.seed + Math.floor(w.age * 24)), n = Math.min(9, 4 + Math.round(w.r));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI + random() * 0.7, b = a + (0.25 + 0.3 * random()), q = R * (0.82 + 0.14 * random());
      const line = jagged(w.x + Math.cos(a) * q, w.y + Math.sin(a) * q, w.x + Math.cos(b) * R * 0.97, w.y + Math.sin(b) * R * 0.97, 0.5, 3, random);
      over.path(atlas.soft, line, 0.24, light(glow, 0.45 * fade)); over.path(atlas.core, line, 0.05, light(hot, 0.85 * fade));
    }
  }

  on(e: BattleEvent, stage: Stage) {
    if (e.kind !== 'blast' || e.body !== 'energy') return;
    const { sparks, random, ships } = stage, { glow, hot, sparks: bits } = MATERIALS.plasma, r = e.radius;
    this.waves.push({ x: e.x, y: e.y, r, team: e.team, age: 0, run: RUN * Math.sqrt(Math.max(1, r)), seed: Math.floor(random() * 1e6) });
    for (const s of ships) {
      if (!s.ship.alive) continue;
      const p = s.ship.toLocal(e.x, e.y);
      if (Math.hypot(p.x, p.y) < r * 1.4 + s.ship.stats.radius) s.flash(p.x, p.y, Math.min(5, r * 1.5), glow, 1, 0.35);
    }
    // No smoke and no soot: nothing burns.
    sparks.glow(e.x, e.y, r * 0.55, r * 0.2, glow, 0.9, 0.26);
    sparks.glow(e.x, e.y, r * 0.34, r * 0.08, hot, 1, 0.16);
    sparks.spray(e.x, e.y, 0, Math.PI, Math.round(4 + 2 * r), bits, r * 0.5);
    if (r > 2) stage.shake(0.035 * r);
  }
  clear() { this.threads.clear(); this.waves = []; }
}
