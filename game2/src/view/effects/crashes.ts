/** Two enemies running into each other: sparks along the seam, and dents where it hurt. The hulls' own marks come from the damage. */
import type { BattleEvent } from '../../core/battle/types.ts';
import { MATERIALS, SMOKE } from '../palette.ts';
import type { Effect, Stage } from './stage.ts';

export class Crashes implements Effect {
  on(e: BattleEvent, stage: Stage) {
    if (e.kind !== 'crash' || e.speed < 1.5) return;
    const { sparks, ships } = stage, [a, b] = e.ships.map((i) => ships[i]), { glow, hot, sparks: bits } = MATERIALS.fire, hard = Math.min(1, e.speed / 14);
    // Sparks fly out sideways, between the two hulls.
    const along = Math.atan2(b.ship.x - a.ship.x, a.ship.y - b.ship.y) + Math.PI / 2, n = Math.round(4 + 12 * hard);
    sparks.spray(e.x, e.y, along, 0.7, n, bits, 0.6 + hard); sparks.spray(e.x, e.y, along + Math.PI, 0.7, n, bits, 0.6 + hard);
    sparks.glow(e.x, e.y, 0.4 + 0.5 * hard, 0.2, hot, 0.9, 0.15);
    if (!e.damage) return;
    for (const s of [a, b]) { const p = s.ship.toLocal(e.x, e.y); s.flash(p.x, p.y, 2 + 2 * hard, glow, 0.7, 0.3); }
    sparks.smoke(e.x, e.y, 0.3, 1.1, SMOKE.dark, 0.4, 0.9);
    stage.shake(0.06 + 0.14 * hard);
  }
  draw() {}
  clear() {}
}
