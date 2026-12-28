import { angleDiff, clamp } from '../../geometry.ts';
import { partInfo } from '../../ship/parts.ts';
import type { RocketSpec } from '../../ship/weapons.ts';
import { hurt } from '../damage.ts';
import type { RocketState } from '../types.ts';
import type { World } from '../world.ts';
import { aim, pointing, scatter } from './barrel.ts';
import { openCloud } from './clouds.ts';
import type { Behaviour } from './index.ts';
import { vulnerable } from './projectiles.ts';

/** How close a rocket must come to a hull. */
const TOUCH = 0.15;

/** Speeds up after leaving, then explodes. Hitting something, running out of range and, if it is physical, damage all set it off. */
export const rocket: Behaviour<RocketSpec> = {
  use(w, s, m, i, dt) {
    s.cooldown[i] -= dt;
    const on = aim(w, s, m, i, dt), spec = m.spec, volley = spec.volley ?? 1;
    if (!on || s.cooldown[i] > 0 || !s.spend(spec.cost * volley)) return;
    s.cooldown[i] = 1 / spec.rate;
    const p = s.toWorld(m), v = spec.speed * 0.1, towards = pointing(s, m, i);
    for (let k = 0; k < volley; k++) {
      const heading = towards + scatter(w, spec.spread);
      w.rockets.push({
        id: w.newId(), team: s.team, part: m.part, body: spec.body, ...p, heading, vx: s.vx + Math.sin(heading) * v, vy: s.vy - Math.cos(heading) * v,
        hp: spec.hp, life: spec.range / spec.speed, spec,
      });
    }
    w.events.push({ kind: 'fired', ship: s.index, mount: i, ...p, heading: towards });
  },
  step(w, dt) {
    w.rockets = w.rockets.filter((r) => {
      if (r.spec.turn) steer(w, r, dt);
      const dx = Math.sin(r.heading) * r.spec.speed - r.vx, dy = -Math.cos(r.heading) * r.spec.speed - r.vy;
      const gain = Math.min(1, (r.spec.accel * dt) / (Math.hypot(dx, dy) || 1));
      r.vx += dx * gain; r.vy += dy * gain;
      r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt;
      if (r.x < 0 || r.y < 0 || r.x > w.page.w || r.y > w.page.h) return false;
      if (r.life > 0 && r.hp > 0 && !w.ships.some((s) => s.alive && s.team !== r.team && s.hullDistance(r.x, r.y, TOUCH) <= TOUCH)) return true;
      explode(w, r);
      return false;
    });
  },
};

function explode(w: World, r: RocketState) {
  const { spec } = r, material = partInfo(r.part).weapon!.material;
  if (spec.cloud) { openCloud(w, spec.cloud, r.team, material, r.x, r.y); return; }
  w.events.push({ kind: 'blast', x: r.x, y: r.y, radius: spec.blast, team: r.team, body: r.body });
  const strengthAt = (away: number) => 1 - Math.max(0, away - TOUCH) / spec.blast;
  // One that is set off here explodes in turn, now or in the next step.
  for (const o of w.rockets) if (vulnerable(o, r.team)) o.hp -= spec.damage * Math.max(0, strengthAt(Math.hypot(o.x - r.x, o.y - r.y)));
  for (const foe of w.ships) {
    if (!foe.alive || foe.team === r.team) continue;
    const strength = strengthAt(foe.hullDistance(r.x, r.y));
    if (strength <= 0) continue;
    hurt(w, foe, spec.damage * strength, r.x, r.y, material);
    const push = (0.12 * spec.damage * strength) / foe.stats.mass / (Math.hypot(r.vx, r.vy) || 1);
    foe.vx += r.vx * push; foe.vy += r.vy * push;
  }
}

/** Goes for the nearest enemy roughly ahead, or failing that the one it has to turn least for. */
function steer(w: World, r: RocketState, dt: number) {
  let best = Infinity, off = 0;
  for (const s of w.ships) {
    if (!s.alive || s.team === r.team) continue;
    const dx = s.x - r.x, dy = s.y - r.y, d = Math.hypot(dx, dy) - s.stats.radius, turn = angleDiff(r.heading, Math.atan2(dx, -dy));
    if (d > r.spec.range * 1.3) continue;
    const rank = Math.abs(turn) < Math.PI / 6 ? d : 1000 + Math.abs(turn);
    if (rank < best) { best = rank; off = turn; }
  }
  const most = ((r.spec.turn! * Math.PI) / 180) * dt;
  r.heading += clamp(off, -most, most);
}
