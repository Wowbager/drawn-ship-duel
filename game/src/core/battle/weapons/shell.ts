import type { Material, ShellSpec } from '../../ship/weapons.ts';
import { hurt } from '../damage.ts';
import type { Ship } from '../ship.ts';
import type { ShellState } from '../types.ts';
import { aim, pointing, scatter } from './barrel.ts';
import { openCloud } from './clouds.ts';
import type { Behaviour } from './index.ts';

export type Shell = ShellState & { material: Material; cloud?: ShellSpec['cloud']; from: { ship: Ship; mount: number } };

/** How close a shell must come to a hull or a rocket. */
const TOUCH = 0.15, ROCKET = 0.45;

/** Flies straight until it hits something. One with a cloud is a web: it stays closed while fire is held. */
export const shell: Behaviour<ShellSpec> = {
  use(w, s, m, i, dt) {
    s.cooldown[i] -= dt;
    const on = aim(w, s, m, i, dt), spec = m.spec, web = s.webs[i];
    // Letting go opens a web early. A side launcher lets its web fly.
    if (web) { if (!on && !m.side) web.life = 0; s.cooldown[i] = 1 / spec.rate; return; }
    if (s.cooldown[i] > 0 || !on || !s.spend(spec.cost)) return;
    s.cooldown[i] = 1 / spec.rate;
    const p = s.toWorld(m), towards = pointing(s, m, i);
    for (let k = 0; k < spec.pellets; k++) {
      const heading = towards + scatter(w, spec.spread), v = spec.speed * (1 + (w.random() - 0.5) * spec.uneven);
      const b: Shell = {
        id: w.newId(), team: s.team, part: m.part, ...p, vx: s.vx + Math.sin(heading) * v, vy: s.vy - Math.cos(heading) * v,
        life: spec.range / spec.speed, damage: spec.damage, web: !!spec.cloud, material: m.material, cloud: spec.cloud, from: { ship: s, mount: i },
      };
      if (b.web) s.webs[i] = b;
      w.shells.push(b);
    }
    w.events.push({ kind: 'fired', ship: s.index, mount: i, ...p, heading: towards });
  },
  step(w, dt) {
    w.shells = w.shells.filter((b) => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      const gone = b.x < 0 || b.y < 0 || b.x > w.page.w || b.y > w.page.h, flying = !gone && b.life > 0;
      const rocket = flying && w.rockets.find((r) => r.team !== b.team && Math.abs(r.x - b.x) < ROCKET && Math.abs(r.y - b.y) < ROCKET);
      const ship = flying && !rocket && w.ships.find((s) => s.alive && s.team !== b.team && s.hullDistance(b.x, b.y, TOUCH) <= TOUCH);
      if (flying && !rocket && !ship) return true;
      if (b.web) b.from.ship.webs[b.from.mount] = null;
      if (b.cloud && !gone) openCloud(w, b.cloud, b.team, b.material, b.x, b.y);
      if (rocket || ship) w.events.push({ kind: 'impact', x: b.x, y: b.y, ship: ship ? ship.index : null, part: b.part });
      if (rocket) rocket.hp -= b.damage; else if (ship) hurt(w, ship, b.damage, b.x, b.y, b.material);
      return false;
    });
  },
};
