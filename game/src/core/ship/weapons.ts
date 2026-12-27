/** What each weapon does. The numbers are Event Horizon's own (tests/core/original.test.ts); change one only on purpose, and list it in docs/differences.md.
 *  Cost is energy per shot, damage is per pellet or slice; fields count both per second. Angles are in degrees. */

/** Acid or a plasma web: hurts and slows every enemy that touches it. */
export type CloudSpec = { radius: number; seconds: number; damage: number; slow: number; acid: boolean };
/** Accelerates, explodes. With `turn` it follows enemies. */
export type RocketSpec = { kind: 'rocket'; rate: number; spread: number; speed: number; accel: number; range: number; hp: number; cost: number; damage: number; blast: number; turn?: number; volley?: number; cloud?: CloudSpec };
/** Flies straight at a constant speed. `uneven` varies pellet speed. With `cloud` only one is in the air per launcher, and it opens when fire is released. */
export type ShellSpec = { kind: 'shell'; rate: number; pellets: number; spread: number; speed: number; range: number; damage: number; cost: number; uneven: number; cloud?: CloudSpec };
/** Hits at once. A steady beam is dealt in slices and has no firing rate to improve. */
export type BeamSpec = { kind: 'beam'; rate: number; spread: number; range: number; damage: number; cost: number; steady?: true; jagged?: true };
/** A bubble around its own block that grows while fire is held. Starting one costs `cost` at once, then `cost` a second. When fire is released it lives on for `lasts`
 * seconds, and in its last second it shrinks away: its size, from 0 to 1, is never more than the seconds it has left. */
export type FieldSpec = { kind: 'field'; radius: number; damage: number; cost: number; growSeconds: number; lasts: number };
export type WeaponSpec = RocketSpec | ShellSpec | BeamSpec | FieldSpec;

/** Decides colour and traces in battle; see the visual design guide. */
export type Material = 'fire' | 'electricity' | 'acid' | 'field';

export const WEAPONS = {
  lightRocket: { kind: 'rocket', rate: 2, spread: 15, speed: 30, accel: 200, range: 30, hp: 2, cost: 2, damage: 6, blast: 3 },
  heavyRocket: { kind: 'rocket', rate: 1.5, spread: 15, speed: 30, accel: 150, range: 40, hp: 3, cost: 4, damage: 16, blast: 4.5 },
  missile: { kind: 'rocket', rate: 1, spread: 10, speed: 20, accel: 100 / 3, range: 20, hp: 2, cost: 2, damage: 10, blast: 2, turn: 400 },
  missileVolley: { kind: 'rocket', rate: 1, spread: 120, speed: 15, accel: 31.25, range: 15, hp: 1, cost: 2, damage: 3, blast: 1, turn: 500, volley: 4 },
  acidRocket: { kind: 'rocket', rate: 1, spread: 20, speed: 15, accel: 25, range: 30, hp: 2, cost: 2, damage: 0, blast: 3, turn: 400, cloud: { radius: 3, seconds: 2, damage: 7, slow: 0, acid: true } },
  /** The smallest cannon, 1x1. */
  pulseSmall: { kind: 'shell', rate: 2, pellets: 1, spread: 1, speed: 20, range: 8, damage: 2, cost: 0.5, uneven: 0 },
  pulseCannon: { kind: 'shell', rate: 5, pellets: 1, spread: 2, speed: 20, range: 16, damage: 2, cost: 0.5, uneven: 0 },
  neutronShort: { kind: 'shell', rate: 4, pellets: 1, spread: 5, speed: 15, range: 15, damage: 3, cost: 1, uneven: 0 },
  neutronLong: { kind: 'shell', rate: 4, pellets: 1, spread: 5, speed: 15, range: 18, damage: 5, cost: 3, uneven: 0 },
  neutronLarge: { kind: 'shell', rate: 5, pellets: 1, spread: 5, speed: 18, range: 18, damage: 6, cost: 3, uneven: 0 },
  shotgun: { kind: 'shell', rate: 3, pellets: 8, spread: 35, speed: 30, range: 18, damage: 3.5, cost: 12, uneven: 0.3 },
  /** The 1x3 one. */
  smallWeb: { kind: 'shell', rate: 0.25, pellets: 1, spread: 2, speed: 15, range: 15, damage: 6, cost: 5, uneven: 0, cloud: { radius: 3, seconds: 6, damage: 6, slow: 2.5, acid: false } },
  plasmaWeb: { kind: 'shell', rate: 0.25, pellets: 1, spread: 2, speed: 10, range: 25, damage: 8, cost: 15, uneven: 0, cloud: { radius: 4, seconds: 10, damage: 8, slow: 4, acid: false } },
  laserCannon: { kind: 'beam', rate: 8, spread: 0, range: 10, damage: 2, cost: 1 },
  laserBeam: { kind: 'beam', rate: 10, spread: 0, range: 7, damage: 3, cost: 0.6, steady: true },
  lightning: { kind: 'beam', rate: 5, spread: 60, range: 5, damage: 5, cost: 0.2, jagged: true },
  weakPulsar: { kind: 'field', radius: 5, damage: 15, cost: 4, growSeconds: 2, lasts: 2 },
  pulsar: { kind: 'field', radius: 7, damage: 25, cost: 8, growSeconds: 2, lasts: 2 },
} as const satisfies Record<string, WeaponSpec>;

/** Damage per second if everything hits. */
export function damagePerSecond(s: WeaponSpec): number {
  if (s.kind === 'field') return s.damage;
  const cloud = s.kind !== 'beam' && s.cloud ? s.cloud.damage * s.cloud.seconds : 0;
  return s.rate * (s.damage * (s.kind === 'shell' ? s.pellets : 1) + cloud) * ((s.kind === 'rocket' && s.volley) || 1);
}
