import { TUNING } from '../tuning.ts';
import type { Material } from '../ship/weapons.ts';
import type { Ship } from './ship.ts';
import type { World } from './world.ts';

/**
 * Energy shields take damage first; armour takes what is left. Shields stop acid almost for free.
 * x and y are where the damage comes from; it lands on the closest point of the hull.
 */
export function hurt(w: World, s: Ship, amount: number, x: number, y: number, material: Material) {
  if (!s.alive || !(amount > 0)) return;
  const local = s.nearest(s.toLocal(x, y)).at;
  if (s.stats.shield > 0) s.shieldPause = TUNING.shieldPause;
  if (s.shield > 0) {
    const share = material === 'acid' ? TUNING.acidOnShield : 1, soaked = Math.min(s.shield, amount * share);
    s.shield -= soaked; amount -= soaked / share;
    if (amount < 1e-9) amount = 0;
    w.events.push({ kind: 'shieldHit', ship: s.index, ...s.toWorld(local), damage: soaked });
  }
  if (amount <= 0) return;
  s.armour = Math.max(0, s.armour - amount);
  w.events.push({ kind: 'hurt', ship: s.index, local, damage: amount, material });
  if (s.alive) return;
  s.bubble.fill(0);
  w.events.push({ kind: 'destroyed', ship: s.index });
}
