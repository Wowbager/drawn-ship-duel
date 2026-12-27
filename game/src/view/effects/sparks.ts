/** Everything small that flies off and fades: sparks, flashes and smoke. All of it shares one limit, so that a big fight stays readable. */
import { light, solid } from '../gpu/painter.ts';
import type { Region } from '../gpu/atlas.ts';
import type { Effect, Stage } from './stage.ts';

export const MOST_SPARKS = 420;
type Kind = 'spark' | 'glow' | 'smoke' | 'ring';
type Bit = { kind: Kind; x: number; y: number; vx: number; vy: number; age: number; life: number; colour: number; alpha: number; /** Size at the start and the end. Of a spark: its length and width. */ from: number; to: number };

export class Sparks implements Effect {
  private bits: Bit[] = [];
  private spare: Bit[] = [];
  calm = false;
  random: () => number = Math.random;

  get count() { return this.bits.length; }
  private add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, colour: number, alpha: number, from: number, to: number) {
    // Smoke gives way first, then sparks; flashes nearly always fit.
    if (this.bits.length >= (kind === 'smoke' ? 0.7 : kind === 'spark' ? 0.9 : 1) * MOST_SPARKS) return;
    const b = this.spare.pop() ?? ({} as Bit);
    if (this.calm) { x += vx * 0.08; y += vy * 0.08; if (kind !== 'spark') vx = vy = 0; }
    this.bits.push(Object.assign(b, { kind, x, y, vx, vy, age: 0, life, colour, alpha, from, to }));
  }
  /** Sparks thrown out around a direction (radians, 0 up, clockwise). `reach` is about how far they get. */
  spray(x: number, y: number, towards: number, spread: number, n: number, colour: number, reach: number) {
    const r = this.random;
    for (let i = 0; i < n; i++) {
      const a = towards + (r() * 2 - 1) * spread, v = reach * (3 + 7 * r());
      this.add('spark', x + Math.sin(a) * 0.1, y - Math.cos(a) * 0.1, Math.sin(a) * v, -Math.cos(a) * v, 0.16 + 0.26 * r(), colour, 0.5 + 0.45 * r(), 0.05, 0.03 + 0.03 * r());
    }
  }
  glow(x: number, y: number, from: number, to: number, colour: number, alpha: number, life: number, vx = 0, vy = 0) { this.add('glow', x, y, vx, vy, life, colour, alpha, from, to); }
  ring(x: number, y: number, from: number, to: number, colour: number, alpha: number, life: number) { if (!this.calm) this.add('ring', x, y, 0, 0, life, colour, alpha, from, to); }
  smoke(x: number, y: number, from: number, to: number, colour: number, alpha: number, life: number, vx = 0, vy = 0) { this.add('smoke', x, y, vx, vy, life, colour, alpha, from, to); }

  draw({ over, atlas }: Pick<Stage, 'over' | 'atlas'>, dt: number) {
    let n = 0;
    const round: Record<Exclude<Kind, 'spark'>, Region> = { glow: atlas.glow, ring: atlas.ring, smoke: atlas.puff };
    for (const b of this.bits) {
      if ((b.age += dt) >= b.life) { this.spare.push(b); continue; }
      this.bits[n++] = b;
      const t = b.age / b.life, slow = Math.exp((b.kind === 'spark' ? -5 : -1.6) * dt);
      if (!this.calm) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= slow; b.vy *= slow; }
      if (b.kind === 'spark') {
        // A streak as long as the way it covers in a moment.
        const v = Math.hypot(b.vx, b.vy) || 1, l = Math.min(0.7, b.from + v * 0.045);
        over.line(atlas.core, b.x - (b.vx / v) * l, b.y - (b.vy / v) * l, b.x, b.y, b.to, light(b.colour, b.alpha * (1 - t * t)));
        continue;
      }
      const size = b.from + (b.to - b.from) * (1 - (1 - t) * (1 - t));
      if (b.kind === 'smoke') over.spot(round.smoke, b.x, b.y, size, solid(b.colour, b.alpha * Math.min(1, t * 8) * (1 - t)));
      else over.spot(round[b.kind], b.x, b.y, size, light(b.colour, b.alpha * (1 - t) * (1 - t * 0.5)));
    }
    this.bits.length = n;
  }
  clear() { this.bits = []; }
}
