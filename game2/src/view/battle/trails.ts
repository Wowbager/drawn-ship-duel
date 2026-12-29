/** The light an engine leaves behind. It hangs where the ship was and fades, in the colour of the ship's side. */
import type { Vec } from '../../core/geometry.ts';
import type { Atlas } from '../gpu/atlas.ts';
import { light, type Painter } from '../gpu/painter.ts';
import { brightness, LAYERS, LIFE, widthAt } from '../hull/trail.ts';

/** Seconds between two points of a trail, and world units further than which it is cut. */
const EVERY = 1 / 20, JUMP = 6;
/** The soft line of the atlas is weaker than a plain one, so its light counts for more. */
const SHARP = 1.8;
type Dot = Vec & { age: number; push: number };
/** Shared by all trails: a big fight has dozens, and lists made anew for every picture would have to be cleared away. */
const MOST = Math.ceil(LIFE / EVERY) + 4, points = new Float64Array(MOST * 2), widths = new Float64Array(MOST), colours = new Uint32Array(MOST);

export class Trail {
  private dots: Dot[] = [];
  private wait = 0;

  /** `push` is how hard the engine burns, from 0 to 1, or null once there is no engine any more. */
  step(at: Vec, push: number | null, dt: number) {
    for (const d of this.dots) d.age += dt;
    while (this.dots.length && this.dots[this.dots.length - 1].age > LIFE) this.dots.pop();
    if (push === null || dt <= 0) return;
    const [now, last] = this.dots;
    if (last && now && Math.hypot(at.x - now.x, at.y - now.y) > JUMP) { this.dots = []; }
    // The front follows the engine every frame; behind it a point stays now and then.
    if ((this.wait -= dt) <= 0 || !this.dots.length) { this.wait = EVERY; this.dots.unshift({ ...at, age: 0, push }); } else Object.assign(this.dots[0], at, { age: 0, push });
  }
  draw(paint: Painter, atlas: Atlas, width: number, colour: number, covered = false) {
    const { dots } = this, n = Math.min(MOST, dots.length);
    if (n < 2 || (covered && dots.every((d) => d.push < 0.03))) return;
    for (let i = 0; i < n; i++) { points[i * 2] = dots[i].x; points[i * 2 + 1] = dots[i].y; }
    for (const [size, strength] of LAYERS) {
      for (let i = 0; i < n; i++) { const d = dots[i], left = 1 - d.age / LIFE; widths[i] = width * widthAt(size, d.age); colours[i] = light(colour, SHARP * strength * left * left * brightness(d.push, 0.25, covered)); }
      paint.ribbon(atlas.soft, points, n, widths, colours);
    }
  }
}
