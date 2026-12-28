import { isField } from '../../ship/stats.ts';
import type { FieldSpec } from '../../ship/weapons.ts';
import { hurt } from '../damage.ts';
import type { Behaviour } from './index.ts';
import { vulnerable } from './projectiles.ts';

/** A bubble that grows while fire is held and lives on for a while after. It hurts enemy ships and their physical projectiles. */
export const field: Behaviour<FieldSpec> = {
  use(_, s, m, i, dt) {
    const { cost, growSeconds, lasts } = m.spec;
    if (s.controls.fire && s.spend(cost * (s.bubble[i] > 0 ? dt : 1))) s.lasting[i] = lasts; // starting one costs a whole second
    else s.lasting[i] = Math.max(0, s.lasting[i] - dt);
    // It shrinks away in its last second.
    s.bubble[i] = s.lasting[i] > 0 ? Math.min(1, s.bubble[i] + dt / growSeconds, s.lasting[i]) : 0;
  },
  step(w, dt) {
    for (const s of w.ships) if (s.alive) s.stats.mounts.forEach((m, i) => {
      if (!isField(m) || s.bubble[i] <= 0) return;
      const p = s.toWorld(m), r = s.bubble[i] * m.spec.radius;
      for (const k of w.rockets) if (vulnerable(k, s.team) && Math.hypot(k.x - p.x, k.y - p.y) < r) k.hp -= m.spec.damage * dt;
      for (const foe of w.ships) if (foe.alive && foe.team !== s.team && foe.hullDistance(p.x, p.y) < r) hurt(w, foe, m.spec.damage * dt, p.x, p.y, m.material);
    });
  },
};
