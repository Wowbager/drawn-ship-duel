/** The end of a ship: one bright moment, then smoke and embers. The hull breaks up in battle/ship.ts. */
import type { BattleEvent } from '../../core/battle/types.ts';
import { MATERIALS, SMOKE } from '../palette.ts';
import type { Effect, Stage } from './stage.ts';

export class Wrecks implements Effect {
  on(e: BattleEvent, stage: Stage) {
    if (e.kind !== 'destroyed') return;
    const { sparks, random, ships } = stage, look = ships[e.ship], { x, y } = look.ship, r = look.ship.stats.radius, { glow, hot, sparks: bits } = MATERIALS.fire;
    for (const other of ships) if (other !== look && other.ship.alive && Math.hypot(other.ship.x - x, other.ship.y - y) < r * 3 + other.ship.stats.radius) { const p = other.ship.toLocal(x, y); other.flash(p.x, p.y, r * 3, glow, 0.9, 0.6); }
    sparks.glow(x, y, r * 1.2, r * 1.9, glow, 0.9, 0.6);
    sparks.glow(x, y, r * 0.9, r * 0.5, hot, 1, 0.3);
    sparks.ring(x, y, r * 0.6, r * 1.9, hot, 0.28, 0.45);
    for (let i = 0; i < 9; i++) {
      const a = random() * 6.283, d = r * Math.sqrt(random()) * 0.8, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      sparks.smoke(px, py, r * 0.3, r * (0.6 + 0.4 * random()), SMOKE.dark, 0.5, 1.2 + random(), Math.cos(a) * 1.4, Math.sin(a) * 1.4);
      if (i < 5) sparks.glow(px, py, r * 0.4, r * 0.15, glow, 0.7, 0.4 + 0.5 * random(), Math.cos(a), Math.sin(a));
    }
    sparks.spray(x, y, 0, Math.PI, 34, bits, r * 0.8);
    stage.shake(0.3);
  }
  draw() {}
  clear() {}
}
