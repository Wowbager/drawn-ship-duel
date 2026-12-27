/** One behaviour per kind of weapon spec. A new kind is a file beside this one and a line in BEHAVIOURS. */
import type { Mount } from '../../ship/stats.ts';
import type { WeaponSpec } from '../../ship/weapons.ts';
import type { Ship } from '../ship.ts';
import type { World } from '../world.ts';
import { beam } from './beam.ts';
import { field } from './field.ts';
import { rocket } from './rocket.ts';
import { shell } from './shell.ts';

export type Behaviour<S extends WeaponSpec = WeaponSpec> = {
  /** Every step for each mount of a living ship. `i` is its place in stats.mounts. */
  use(w: World, s: Ship, m: Mount<S>, i: number, dt: number): void;
  /** Every step once all ships have moved, for whatever these weapons have in the air. */
  step?(w: World, dt: number): void;
};

/** Steps run in this order: bubbles and shells can still set off a rocket before it moves. */
export const BEHAVIOURS: { [K in WeaponSpec['kind']]: Behaviour<Extract<WeaponSpec, { kind: K }>> } = { field, shell, beam, rocket };

export function useWeapon(w: World, s: Ship, i: number, dt: number) {
  const m = s.stats.mounts[i];
  (BEHAVIOURS[m.spec.kind] as Behaviour).use(w, s, m, i, dt);
}
