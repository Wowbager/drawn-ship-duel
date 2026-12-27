/** Rockets and missiles with their smoke, and explosions. */
import type { BattleEvent, RocketState } from '../../core/battle/types.ts';
import { ROCKET } from '../gpu/atlas.ts';
import { light, solid } from '../gpu/painter.ts';
import { MATERIALS, SIDES, SMOKE } from '../palette.ts';
import { lookOf } from './looks.ts';
import { partInfo } from '../../core/ship/parts.ts';
import type { Effect, Stage } from './stage.ts';

/** Seconds that smoke lasts. */
const SMOKY = 0.34;
/** Torpedoes are balls of light, not metal. */
const isTorpedo = (r: RocketState) => partInfo(r.part).symbol === 'torpedo';
/** `path` holds x, y and the time for each step, oldest first. */
type Trail = { path: number[]; length: number; colour: number; flying: boolean };

export class Rockets implements Effect {
  private trails = new Map<number, Trail>();

  step({ state }: Stage) {
    for (const t of this.trails.values()) t.flying = false;
    for (const r of state.rockets) {
      const look = lookOf(r.part);
      let t = this.trails.get(r.id);
      if (!t) this.trails.set(r.id, (t = { path: [], length: look.length, colour: isTorpedo(r) ? (look.material === 'field' ? SIDES[r.team].field : look.glow) : look.material === 'acid' ? SMOKE.acid : SMOKE.dull, flying: true }));
      t.flying = true;
      t.path.push(r.x - Math.sin(r.heading) * look.length, r.y + Math.cos(r.heading) * look.length, state.time);
    }
    for (const [id, t] of this.trails) {
      let old = 0;
      while (old < t.path.length && state.time - t.path[old + 2] > SMOKY) old += 3;
      if (old) t.path.splice(0, old);
      if (!t.flying && t.path.length < 6) this.trails.delete(id);
    }
  }
  draw(stage: Stage) {
    const { over, atlas, state } = stage;
    for (const t of this.trails.values()) {
      const n = t.path.length / 3;
      if (n < 2) continue;
      const line: number[] = [], age: number[] = [];
      for (let i = n - 1; i >= 0; i--) { line.push(t.path[i * 3], t.path[i * 3 + 1]); age.push((state.time - t.path[i * 3 + 2]) / SMOKY); }
      const at = (k: number) => Math.min(1, age[Math.round(k * (age.length - 1))]), size = t.length / 0.5;
      over.path(atlas.soft, line, (k) => (0.34 + 1.15 * at(k)) * size, (k) => solid(t.colour, 0.58 * (1 - at(k)) ** 1.4));
    }
    for (const r of state.rockets) this.body(r, stage);
  }
  private body(r: RocketState, { over, atlas, moved, calm, state }: Stage) {
    const look = lookOf(r.part), p = moved(r), s = Math.sin(r.heading), c = -Math.cos(r.heading), l = look.length, x = p.x - s * l, y = p.y - c * l, waver = calm ? 1 : 0.92 + 0.08 * Math.sin(state.time * 50 + r.id);
    if (isTorpedo(r)) {
      const glow = look.material === 'field' ? SIDES[r.team].field : look.glow, size = l * (0.55 + Math.min(0.5, r.spec.damage / 200));
      over.spot(atlas.ring, p.x, p.y, size * 1.15, light(SIDES[r.team].field, 0.6));
      over.spot(atlas.glow, p.x, p.y, size * 2.3 * waver, light(glow, 0.75));
      over.spot(atlas.glow, p.x, p.y, size * 0.95, light(look.hot, 1));
      return;
    }
    over.spot(atlas.glow, x, y, l * 0.95 * waver, light(look.glow, 0.7));
    over.spot(atlas.glow, x - s * l * 0.2, y - c * l * 0.2, l * 0.4, light(look.hot, 0.95));
    over.picture(atlas.rocket[r.team][look.material], x, y, ROCKET.w * l, ROCKET.h * l, r.heading - Math.PI / 2, solid(0xffffff, 1), ROCKET.tail);
  }

  on(e: BattleEvent, stage: Stage) {
    if (e.kind !== 'blast') return;
    const { sparks, random, ships } = stage, { glow, hot, sparks: bits } = MATERIALS.fire, r = e.radius;
    let away = 0, near = Infinity;
    for (const s of ships) {
      if (!s.ship.alive) continue;
      const p = s.ship.toLocal(e.x, e.y), d = Math.hypot(p.x, p.y);
      if (d > r * 1.7 + s.ship.stats.radius) continue;
      if (s.ship.team !== e.team && d < near) { near = d; away = Math.atan2(e.x - s.ship.x, s.ship.y - e.y); }
      s.flash(p.x, p.y, Math.min(5, r * 1.7), glow, 1, 0.3);
      if (s.ship.team !== e.team && s.ship.shield <= 0) s.damage.soot(p.x, p.y, r * 0.55, 0.3);
    }
    for (let i = 0, n = r > 1.5 ? 6 : 2; i < n; i++) {
      const a = random() * 6.283, d = r * (0.12 + 0.35 * random());
      sparks.smoke(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, r * 0.18, r * (0.34 + 0.14 * random()), SMOKE.dark, 0.42, 0.55 + 0.5 * random(), Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
    }
    sparks.glow(e.x, e.y, r * 0.5, r * 0.72, glow, 0.85, 0.32);
    sparks.glow(e.x, e.y, r * 0.3, r * 0.16, hot, 0.95, 0.16);
    sparks.spray(e.x, e.y, away, near < Infinity ? 1.1 : Math.PI, Math.round(4 + 3 * r), bits, r * 0.6);
    if (r > 2) stage.shake(0.03 * r);
  }
  clear() { this.trails.clear(); }
}
