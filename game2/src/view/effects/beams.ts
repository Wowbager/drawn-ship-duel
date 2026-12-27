/** Lasers and lightning. They hit at once, so the picture lasts a little longer than the moment itself. */
import type { BattleEvent } from '../../core/battle/types.ts';
import type { BeamSpec } from '../../core/ship/weapons.ts';
import { light } from '../gpu/painter.ts';
import { ARC, MATERIALS } from '../palette.ts';
import type { ShipLook } from '../battle/ship.ts';
import { lookOf } from './looks.ts';
import { jagged, outsideOf } from './places.ts';
import type { Effect, Stage } from './stage.ts';

/** Seconds to fade out. */
const FADE = 0.09;
type Beam = {
  from: ShipLook; mount: number; age: number; hold: number;
  /** The end, on the ship it stopped at (around its centre), or else around the ship it came from. */
  on: ShipLook; x: number; y: number; hit: boolean;
  /** Lightning keeps the shape of its bolt between its ends, 0 to 1 along and aside. */
  bolt: number[][] | null; crawl: number[][];
};
/** A soft line with a bright core. */
export function arc(stage: Stage, path: ArrayLike<number>, width: number, alpha: number, over = stage.over) {
  over.path(stage.atlas.soft, path, width * 7, light(ARC.soft, alpha * 0.3));
  over.path(stage.atlas.core, path, width * 1.2, light(ARC.core, alpha));
}

export class Beams implements Effect {
  private beams = new Map<number, Beam>();

  on(e: BattleEvent, stage: Stage) {
    if (e.kind !== 'beam') return;
    const { random, ships, sparks } = stage, from = ships[e.ship], m = from.ship.stats.mounts[e.mount], spec = m.spec as BeamSpec, look = lookOf(m.part), on = e.target === null ? from : ships[e.target], p = on.ship.toLocal(e.to.x, e.to.y);
    const b: Beam = { from, mount: e.mount, age: 0, hold: spec.jagged && !stage.calm ? 0.06 : 1 / spec.rate + 0.02, on, ...p, hit: e.hit, bolt: null, crawl: [] };
    if (spec.jagged) {
      // The bolt itself, then two side branches.
      const main = jagged(0, 0, 1, 0, 0.38, 5, random);
      b.bolt = [main];
      for (const at of [9, 20]) { const x = main[at * 2], y = main[at * 2 + 1], a = (random() < 0.5 ? -1 : 1) * (0.5 + 0.4 * random()), l = 0.14 + 0.1 * random(); b.bolt.push(jagged(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.5, 3, random)); }
    }
    from.muzzle(m.x, m.y, look);
    if (e.target !== null) {
      const { ship } = on, back = Math.atan2(e.from.x - e.to.x, e.to.y - e.from.y);
      if (ship.shield > 0) on.shieldHit(p.x, p.y, 0.8);
      else if (spec.jagged) {
        // It lasts into the next bolt, so that the ship doesn't blink.
        on.flash(p.x, p.y, 3.4, look.glow, 0.95, 0.45);
        for (let i = 0; i < 3; i++) b.crawl.push(crawl(on, p.x, p.y, random));
        if (random() < 0.3) on.damage.soot(p.x, p.y, 0.6, 0.12);
      } else {
        // The metal glows, whatever the colour of the beam.
        on.flash(p.x, p.y, 1.7, MATERIALS.fire.glow, 0.9, 0.3);
        on.damage.soot(p.x, p.y, 0.45, 0.07);
        if (random() < look.sparkle) sparks.spray(e.to.x, e.to.y, back, 0.9, look.sparks, look.sparkColour, 0.7);
      }
    }
    this.beams.set(e.ship * 4096 + e.mount, b);
  }

  draw(stage: Stage, dt: number) {
    const { over, atlas } = stage;
    for (const [key, b] of this.beams) {
      b.age += dt;
      const fade = (1 - Math.max(0, b.age - b.hold) / FADE) * (b.bolt && stage.calm ? 0.6 : 1);
      if (fade <= 0 || !b.from.ship.alive) { this.beams.delete(key); continue; }
      const m = b.from.ship.stats.mounts[b.mount], look = lookOf(m.part), thick = 1 + 2 * ((m.spec as BeamSpec).width ?? 0), p = b.from.toWorld(m.x, m.y), q = b.on.toWorld(b.x, b.y);
      if (b.bolt) {
        const dx = q.x - p.x, dy = q.y - p.y;
        b.bolt.forEach((line, i) => {
          const path = new Array<number>(line.length);
          for (let k = 0; k < line.length; k += 2) { path[k] = p.x + dx * line[k] - dy * line[k + 1]; path[k + 1] = p.y + dy * line[k] + dx * line[k + 1]; }
          arc(stage, path, i ? look.width * 0.4 : look.width, (i ? 0.5 : 0.95) * fade);
        });
        for (const line of b.crawl) {
          const path = new Array<number>(line.length);
          for (let k = 0; k < line.length; k += 2) { const w = b.on.toWorld(line[k], line[k + 1]); path[k] = w.x; path[k + 1] = w.y; }
          arc(stage, path, 0.05, 0.9 * fade);
        }
      } else {
        for (const [region, w, colour, a] of [[atlas.soft, 9, look.glow, 0.3], [atlas.core, 2.6, look.glow, 0.36], [atlas.core, 1.15, look.hot, 0.95]] as const) over.line(region, p.x, p.y, q.x, q.y, look.width * w * thick, light(colour, a * fade));
      }
      if (b.hit) over.spot(atlas.glow, q.x, q.y, 0.34, light(b.bolt ? 0xffffff : 0xfff2dc, 0.95 * fade));
    }
  }
  clear() { this.beams.clear(); }
}

/** An arc that crawls over the plates from a point at the edge, towards the middle, and stops where the hull ends. */
export function crawl(on: ShipLook, x: number, y: number, random: () => number): number[] {
  const a = Math.atan2(-y, -x) + (random() * 2 - 1) * 1.1, l = Math.min(on.ship.stats.radius * 1.2, 1 + 1.2 * random()), path = jagged(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.7, 4, random);
  let n = 2;
  while (n * 2 < path.length && !outsideOf(on.ship.stats.hull, path[n * 2], path[n * 2 + 1])) n++;
  return path.slice(0, n * 2);
}
