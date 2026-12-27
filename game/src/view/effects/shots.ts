/** Shots that fly straight. Also the flash where anything leaves the hull, which is the only sign of where a weapon is. */
import type { BattleEvent } from '../../core/battle/types.ts';
import { light } from '../gpu/painter.ts';
import { lookOf } from './looks.ts';
import type { Effect, Stage } from './stage.ts';

export class Shots implements Effect {
  on(e: BattleEvent, stage: Stage) {
    if (e.kind === 'fired') {
      const ship = stage.ships[e.ship], m = ship.ship.stats.mounts[e.mount], look = lookOf(m.part);
      ship.muzzle(m.x, m.y, look);
    } else if (e.kind === 'impact') {
      const look = lookOf(e.part), { random, sparks } = stage, ship = e.ship === null ? null : stage.ships[e.ship];
      if (!ship) { sparks.glow(e.x, e.y, 0.3, 0.12, look.hot, 0.8, 0.12); sparks.spray(e.x, e.y, 0, Math.PI, 3, look.sparkColour, 0.5); return; }
      const p = ship.ship.toLocal(e.x, e.y), out = Math.atan2(e.x - ship.ship.x, ship.ship.y - e.y), shielded = ship.ship.shield > 0;
      if (shielded) { ship.shieldHit(p.x, p.y, 0.7); if (random() < 0.5) sparks.glow(e.x, e.y, 0.25, 0.1, look.hot, 0.8, 0.1); return; }
      ship.flash(p.x, p.y, 1.6 + look.width * 4, look.glow, look.light, 0.22);
      sparks.glow(e.x, e.y, 0.34, 0.14, look.hot, 0.95, 0.12);
      if (random() < look.sparkle) sparks.spray(e.x, e.y, out, 1, look.sparks, look.sparkColour, 0.75);
      if (look.material === 'fire') ship.damage.soot(p.x, p.y, 0.5 + look.width * 2, 0.16);
    }
  }
  draw({ state, over, atlas, moved }: Stage) {
    for (const s of state.shells) {
      if (s.web) continue;
      const { width, length, glow, hot } = lookOf(s.part), p = moved(s), a = Math.atan2(s.vy, s.vx), c = Math.cos(a), d = Math.sin(a);
      over.picture(atlas.tail, p.x, p.y, length + width, Math.max(width * 1.7, over.pixel * 2), a, light(glow, 0.95), 1);
      over.spot(atlas.glow, p.x, p.y, width * 3, light(glow, 0.45));
      over.picture(atlas.head, p.x + width / 2 * c, p.y + width / 2 * d, Math.max(length * 0.32, width * 1.5) + width, Math.max(width, over.pixel * 1.5), a, light(hot, 0.95), 1);
    }
  }
  clear() {}
}
