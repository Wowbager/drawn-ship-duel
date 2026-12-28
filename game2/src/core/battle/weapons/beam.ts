import { rayHit } from '../../geometry.ts';
import type { BeamSpec } from '../../ship/weapons.ts';
import { hurt } from '../damage.ts';
import type { Ship } from '../ship.ts';
import type { RocketState } from '../types.ts';
import { aim, pointing, scatter } from './barrel.ts';
import type { Behaviour } from './index.ts';
import { vulnerable } from './projectiles.ts';

/** Hits at once, and stops at the first enemy ship or physical projectile. */
export const beam: Behaviour<BeamSpec> = {
  use(w, s, m, i, dt) {
    s.cooldown[i] -= dt;
    const on = aim(w, s, m, i, dt), spec = m.spec;
    if (s.cooldown[i] > 0 || !on || !s.spend(spec.cost)) return;
    // A steady beam keeps exact time between its slices.
    s.cooldown[i] = (spec.steady ? Math.max(s.cooldown[i], -dt) : 0) + 1 / spec.rate;

    const from = s.toWorld(m), heading = pointing(s, m, i) + scatter(w, spec.spread), dx = Math.sin(heading), dy = -Math.cos(heading);
    const end = { x: from.x + dx * spec.range, y: from.y + dy * spec.range };
    let reach = 1, ship: Ship | null = null, rocket: RocketState | null = null;
    // A thick beam touches with its two edges as well as its middle.
    const half = (spec.width ?? 0) / 2, edges = half ? [0, -half, half] : [0];
    for (const o of w.ships) {
      if (!o.alive || o.team === s.team || Math.hypot(o.x - from.x, o.y - from.y) > spec.range + o.stats.radius) continue;
      for (const e of edges) {
        const a = o.toLocal(from.x - dy * e, from.y + dx * e), b = o.toLocal(end.x - dy * e, end.y + dx * e);
        for (const h of o.stats.hull) { const t = rayHit(h, a, b); if (t !== null && t < reach) { reach = t; ship = o; } }
      }
    }
    for (const r of w.rockets) {
      if (!vulnerable(r, s.team)) continue;
      const along = (r.x - from.x) * dx + (r.y - from.y) * dy, aside = Math.abs((r.x - from.x) * dy - (r.y - from.y) * dx);
      if (along > 0 && along < reach * spec.range && aside < 0.4 + half) { reach = along / spec.range; rocket = r; ship = null; }
    }
    const to = { x: from.x + dx * spec.range * reach, y: from.y + dy * spec.range * reach };
    w.events.push({ kind: 'beam', ship: s.index, mount: i, from, to, target: ship?.index ?? null, hit: !!(ship || rocket) });
    if (rocket) rocket.hp -= spec.damage; else if (ship) hurt(w, ship, spec.damage, to.x, to.y, m.material);
  },
};
