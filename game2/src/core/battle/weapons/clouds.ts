/** What rockets and shells with a `cloud` leave behind. */
import { clamp } from '../../geometry.ts';
import type { CloudSpec, Material } from '../../ship/weapons.ts';
import { hurt } from '../damage.ts';
import type { CloudState, TeamId } from '../types.ts';
import type { World } from '../world.ts';

export type Cloud = CloudState & { material: Material };

export function openCloud(w: World, spec: CloudSpec, team: TeamId, material: Material, x: number, y: number) {
  const id = w.newId();
  w.clouds.push({ ...spec, id, team, material, x, y, vx: 0, vy: 0, left: spec.seconds });
  w.events.push({ kind: 'opened', cloud: id, x, y });
}

/** Clouds work on every enemy they touch, for as long as they last. Webs also set off every enemy rocket that flies into them. */
export function smother(w: World, dt: number) {
  w.clouds = w.clouds.filter((c) => {
    for (const s of w.ships) {
      if (!s.alive || s.team === c.team || s.hullDistance(c.x, c.y) > c.radius) continue;
      // Heavy ships push through a web more easily.
      const keep = 1 - clamp((c.slow * dt) / Math.sqrt(s.stats.mass), 0, 1);
      s.vx *= keep; s.vy *= keep;
      hurt(w, s, c.damage * dt, c.x, c.y, c.material);
    }
    if (!c.acid) for (const r of w.rockets) if (r.team !== c.team && Math.hypot(r.x - c.x, r.y - c.y) < c.radius) r.hp = 0;
    return (c.left -= dt) > 0;
  });
}
