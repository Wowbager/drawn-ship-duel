/** The light an engine leaves behind. It hangs where the ship was and fades, in the colour of the ship's side. */
import type { Vec } from '../../core/geometry.ts';
import type { Atlas } from '../gpu/atlas.ts';
import { light, type Painter } from '../gpu/painter.ts';
import { LAYERS, LIFE, widthAt } from '../hull/trail.ts';

/** Seconds between two points of a trail, and world units further than which it is cut. */
const EVERY = 1 / 30, JUMP = 6;
/** The soft line of the atlas is weaker than a plain one, so its light counts for more. */
const SHARP = 1.8;
type Dot = Vec & { age: number; push: number };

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
  draw(paint: Painter, atlas: Atlas, width: number, colour: number) {
    const { dots } = this, n = dots.length;
    if (n < 2) return;
    const points = dots.flatMap((d) => [d.x, d.y]), of = (t: number) => dots[Math.round(t * (n - 1))];
    for (const [size, strength] of LAYERS) paint.path(atlas.soft, points, (t) => width * widthAt(size, of(t).age), (t) => { const d = of(t), left = 1 - d.age / LIFE; return light(colour, SHARP * strength * left * left * (0.25 + 0.75 * d.push)); });
  }
}
