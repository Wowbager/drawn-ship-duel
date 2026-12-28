/** What each weapon does. The numbers are Event Horizon's own (tests/core/original.test.ts); change one only on purpose, and list it in docs/differences.md.
 *  Cost is energy per shot, damage is per pellet or slice; fields count both per second. Angles are in degrees. */

/** What a projectile is made of. Two enemy projectiles collide unless both are energy, and only physical ones take damage from everything else.
 *  Rockets and missiles are physical; shells, webs on their way and torpedoes are energy. The rule itself is in battle/weapons/projectiles.ts. */
export type ProjectileBody = 'physical' | 'energy';

/** Acid or a plasma web: hurts and slows every enemy that touches it. */
export type CloudSpec = { radius: number; seconds: number; damage: number; slow: number; acid: boolean };
/** Accelerates, explodes. With `turn` it follows enemies. Most torpedoes have an endless `accel`: they leave at full speed. Damage can't set off energy ones, so their `hp` is endless. */
export type RocketSpec = { kind: 'rocket'; body: ProjectileBody; rate: number; spread: number; speed: number; accel: number; range: number; hp: number; cost: number; damage: number; blast: number; turn?: number; volley?: number; cloud?: CloudSpec };
/** Flies straight at a constant speed. `uneven` varies pellet speed. With `cloud` only one is in the air per launcher, and it opens when fire is released. */
export type ShellSpec = { kind: 'shell'; body: ProjectileBody; rate: number; pellets: number; spread: number; speed: number; range: number; damage: number; cost: number; uneven: number; cloud?: CloudSpec };
/** Hits at once. A steady beam is dealt in slices and has no firing rate to improve. */
export type BeamSpec = { kind: 'beam'; rate: number; spread: number; range: number; damage: number; cost: number; steady?: true; jagged?: true; width?: number };
/** A bubble around its own block that grows while fire is held. Starting one costs `cost` at once, then `cost` a second. When fire is released it lives on for `lasts`
 * seconds, and in its last second it shrinks away: its size, from 0 to 1, is never more than the seconds it has left. */
export type FieldSpec = { kind: 'field'; radius: number; damage: number; cost: number; growSeconds: number; lasts: number };
export type WeaponSpec = RocketSpec | ShellSpec | BeamSpec | FieldSpec;

/** Decides colour and traces in battle; see the visual design guide. */
export type Material = 'fire' | 'electricity' | 'acid' | 'field' | 'plasma';

export const WEAPONS = {
  lightRocket: { kind: 'rocket', body: 'physical', rate: 2, spread: 15, speed: 30, accel: 200, range: 30, hp: 2, cost: 2, damage: 6, blast: 3 },
  heavyRocket: { kind: 'rocket', body: 'physical', rate: 1.5, spread: 15, speed: 30, accel: 150, range: 40, hp: 3, cost: 4, damage: 16, blast: 4.5 },
  missile: { kind: 'rocket', body: 'physical', rate: 1, spread: 10, speed: 20, accel: 100 / 3, range: 20, hp: 2, cost: 2, damage: 10, blast: 2, turn: 400 },
  missileVolley: { kind: 'rocket', body: 'physical', rate: 1, spread: 120, speed: 15, accel: 31.25, range: 15, hp: 1, cost: 2, damage: 3, blast: 1, turn: 500, volley: 4 },
  acidRocket: { kind: 'rocket', body: 'physical', rate: 1, spread: 20, speed: 15, accel: 25, range: 30, hp: 2, cost: 2, damage: 0, blast: 3, turn: 400, cloud: { radius: 3, seconds: 2, damage: 7, slow: 0, acid: true } },
  protonSmall: { kind: 'rocket', body: 'energy', rate: 1, spread: 1, speed: 10, accel: Infinity, range: 15, hp: Infinity, cost: 3, damage: 6, blast: 1.5 },
  protonTwin: { kind: 'rocket', body: 'energy', rate: 2, spread: 2, speed: 12, accel: Infinity, range: 20, hp: Infinity, cost: 7, damage: 10, blast: 3 },
  protonLong: { kind: 'rocket', body: 'energy', rate: 1, spread: 2, speed: 15, accel: Infinity, range: 30, hp: Infinity, cost: 5, damage: 15, blast: 5 },
  quantum: { kind: 'rocket', body: 'energy', rate: 0.5, spread: 0, speed: 5, accel: 2.5 / 0.6, range: 30, hp: Infinity, cost: 10, damage: 40, blast: 5, turn: 200 },
  /** The smallest cannon, 1x1. */
  pulseSmall: { kind: 'shell', body: 'energy', rate: 2, pellets: 1, spread: 1, speed: 20, range: 8, damage: 2, cost: 0.5, uneven: 0 },
  pulseCannon: { kind: 'shell', body: 'energy', rate: 5, pellets: 1, spread: 2, speed: 20, range: 16, damage: 2, cost: 0.5, uneven: 0 },
  neutronShort: { kind: 'shell', body: 'energy', rate: 4, pellets: 1, spread: 5, speed: 15, range: 15, damage: 3, cost: 1, uneven: 0 },
  neutronLong: { kind: 'shell', body: 'energy', rate: 4, pellets: 1, spread: 5, speed: 15, range: 18, damage: 5, cost: 3, uneven: 0 },
  neutronLarge: { kind: 'shell', body: 'energy', rate: 5, pellets: 1, spread: 5, speed: 18, range: 18, damage: 6, cost: 3, uneven: 0 },
  shotgun: { kind: 'shell', body: 'energy', rate: 3, pellets: 8, spread: 35, speed: 30, range: 18, damage: 3.5, cost: 12, uneven: 0.3 },
  /** The 1x3 one. */
  smallWeb: { kind: 'shell', body: 'energy', rate: 0.25, pellets: 1, spread: 2, speed: 15, range: 15, damage: 6, cost: 5, uneven: 0, cloud: { radius: 3, seconds: 6, damage: 6, slow: 2.5, acid: false } },
  plasmaWeb: { kind: 'shell', body: 'energy', rate: 0.25, pellets: 1, spread: 2, speed: 10, range: 25, damage: 8, cost: 15, uneven: 0, cloud: { radius: 4, seconds: 10, damage: 8, slow: 4, acid: false } },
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

/** What another shape does to a weapon. `wide` and `long` say how many times wider and longer its box is than the size the numbers above are for.
 * Length means reach and accuracy, width means amount. */
export type Growth = 'cannon' | 'shotgun' | 'beam' | 'rocket' | 'homing' | 'torpedo' | 'volley' | 'cloud' | 'bubble';
/** Extra length makes shots faster only up to this, so that few of them jump over a thin hull between two steps. */
const FASTEST = 1.5;
/** How much thicker a beam gets, in world units, for each time wider than usual. */
const THICK = 0.5;
/** Damage and energy per square stay about the same, so that no size is simply the best one. A pulsar is always square and only grows. */
export function grown<S extends WeaponSpec>(s: S, how: Growth, wide: number, long: number): S {
  if (wide === 1 && long === 1) return s;
  const far = Math.sqrt(long), all = wide * long, out = { ...s } as WeaponSpec;
  // A box wider for its length than usual sprays, a longer one groups its shots.
  const sprays = Math.sqrt(wide / long), faster = Math.min(FASTEST, far);
  switch (out.kind) {
    case 'shell':
      out.range *= far;
      if (how === 'cloud') { out.speed *= faster; break; }
      out.spread *= sprays;
      if (how === 'shotgun') { out.pellets = Math.round(out.pellets * wide); out.damage *= far; out.cost *= far * wide; break; }
      // A wider cannon fires more often rather than much harder.
      out.speed *= faster; out.rate *= Math.sqrt(wide); out.damage *= far * Math.sqrt(wide); out.cost *= far * Math.sqrt(wide);
      break;
    case 'beam':
      out.range *= far; out.damage *= far * wide; out.cost *= far * wide;
      // Lightning forks over a wider arc; a laser becomes a thicker beam that is easier to hit with.
      if (out.jagged) out.spread = Math.min(120, out.spread * sprays);
      else if (wide > 1) out.width = THICK * (wide - 1);
      break;
    case 'rocket': {
      out.range *= far;
      if (how === 'cloud') break;
      out.damage *= far * (how === 'volley' ? 1 : wide);
      // A volley pays for each of its missiles.
      out.cost *= far * (how === 'volley' ? 1 : wide);
      if (how === 'volley') { out.volley = Math.round((out.volley ?? 1) * wide); out.blast *= far; }
      else if (how === 'homing') out.blast *= far;
      else {
        out.blast *= Math.sqrt(wide);
        // A longer launcher throws faster. A wider one holds a heavier rocket, which is slower.
        const fly = faster / (how === 'rocket' ? wide ** 0.25 : 1);
        out.speed *= fly; out.accel *= fly;
        if (how !== 'torpedo') out.spread *= sprays;
      }
      break;
    }
  }
  // Webs and acid: width makes the cloud wider, length throws it further.
  if (how === 'cloud' && (out.kind === 'shell' || out.kind === 'rocket') && out.cloud) { out.cloud = { ...out.cloud, radius: out.cloud.radius * Math.sqrt(wide) * long ** 0.2 }; out.cost *= wide * far; }
  if (how === 'bubble' && out.kind === 'field') { out.radius *= all ** 0.4; out.damage *= all ** 0.4; out.cost *= all; }
  return out as S;
}
