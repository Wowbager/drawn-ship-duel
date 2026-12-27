/** Every number worth changing while balancing lives here. Lengths are in world units. */
export const TUNING = {
  /** World size of one paper square. */
  cell: 0.3,
  /** The battlefield is one sheet of paper; ships bounce off its edges. Bigger pages favour fast ships. */
  page: { w: 90, h: 62 },
  /** Used as soon as a fight has more than two ships, or a very large one. */
  bigPage: { w: 150, h: 104 },

  /** Multiplies armour on both ships: higher means longer fights. */
  armour: 1,
  baseArmourPerCell: 0.5,

  /** Seconds without energy use before recharging starts again. */
  rechargePause: 1,

  /** Acceleration = thrust × engine power / mass. */
  thrust: 1.5,
  /** Seconds of full thrust worth of speed at which a ship tops out. */
  topSpeedSeconds: 1.35,
  /** Turning force; each engine also counts its distance from the centre of mass. */
  torque: 0.5,
  topTurnSeconds: 1.6,

  /** Seconds without shield damage before shields start to grow back. */
  shieldPause: 4,
  /** Shield repaired per second by each square of energy shield, without any shield generator. */
  shieldTrickle: 0.03,

  /** Damage and cost are per second. */
  pulsars: {
    1: { radius: 5, damage: 15, cost: 4, growSeconds: 2 },
    2: { radius: 7, damage: 25, cost: 8, growSeconds: 2 },
  },
  lightRocket: { rate: 2, spread: 15, speed: 30, accel: 200, range: 30, hp: 2, cost: 2, damage: 6, blast: 3 },
  // Spread is the full fan in degrees. Cost is per shot, damage per pellet. Uneven varies pellet speed.
  neutron: { rate: 5, pellets: 1, spread: 5, speed: 18, range: 18, damage: 6, cost: 3, uneven: 0 },
  shotgun: { rate: 3, pellets: 8, spread: 35, speed: 30, range: 18, damage: 3.5, cost: 12, uneven: 0.3 },
  /** An instant beam: speed 0. */
  laser: { rate: 8, pellets: 1, spread: 0, speed: 0, range: 10, damage: 2, cost: 1, uneven: 0 },
  heavyRocket: { rate: 1.5, spread: 15, speed: 30, accel: 150, range: 40, hp: 3, cost: 4, damage: 16, blast: 4.5 },

  // From here on the numbers are Event Horizon's own.
  /** Guided: turn is in degrees per second. A volley leaves all at once; cost is per missile. */
  volleyMissile: { rate: 1, spread: 120, speed: 15, accel: 31, range: 15, hp: 1, cost: 2, damage: 3, blast: 1, turn: 500, volley: 4 },
  missile: { rate: 1, spread: 10, speed: 20, accel: 33, range: 20, hp: 2, cost: 2, damage: 10, blast: 2, turn: 400 },
  /** Its damage is all in the cloud it leaves. */
  acidMissile: { rate: 1, spread: 20, speed: 15, accel: 25, range: 30, hp: 2, cost: 2, damage: 0, blast: 3, turn: 400, cloud: { radius: 3, seconds: 2, damage: 7, slow: 0, acid: true } },
  pulseCannon: { rate: 5, pellets: 1, spread: 2, speed: 20, range: 16, damage: 2, cost: 0.5, uneven: 0 },
  neutronMedium: { rate: 4, pellets: 1, spread: 5, speed: 15, range: 15, damage: 3, cost: 1, uneven: 0 },
  neutronLong: { rate: 4, pellets: 1, spread: 5, speed: 15, range: 18, damage: 5, cost: 3, uneven: 0 },
  /** A steady beam of 30 damage and 6 energy a second, in slices. */
  laserBeam: { rate: 10, pellets: 1, spread: 0, speed: 0, range: 7, damage: 3, cost: 0.6, uneven: 0, steady: true },
  lightning: { rate: 5, pellets: 1, spread: 60, speed: 0, range: 5, damage: 5, cost: 0.2, uneven: 0, bolt: true },
  /** Opens where it hits, where its range ends, or where it is when fire is released. Only one is in the air per launcher. */
  plasmaWeb: { rate: 0.25, pellets: 1, spread: 2, speed: 10, range: 25, damage: 8, cost: 15, uneven: 0, cloud: { radius: 4, seconds: 10, damage: 8, slow: 4, acid: false } },
  /** The share of acid damage that energy shields still feel. */
  acidOnShield: 0.1,
  /** Once per block, added together: two reloaders fire twice as fast. The small ones are 1x1. */
  boosters: {
    reloader: { small: { rate: 0.1, drain: 0.5, mass: 10 }, large: { rate: 0.5, drain: 1, mass: 40 } },
    amplifier: { small: { damage: 0.1, cost: 0.1, drain: 0.5, mass: 10 }, large: { damage: 0.5, cost: 0.5, drain: 1, mass: 40 } },
    rangeExtender: { range: 0.2, cost: 0.2, drain: 1.25, mass: 50 },
  },

  /** How far weapons swing towards an enemy by themselves, in degrees to either side. */
  aim: { forward: 10, side: 20, turn: 360 },
};
export type CloudSpec = { radius: number; seconds: number; damage: number; slow: number; acid: boolean };
export type RocketSpec = typeof TUNING.lightRocket & { turn?: number; volley?: number; cloud?: CloudSpec };
export type GunSpec = typeof TUNING.neutron & { steady?: boolean; bolt?: boolean; cloud?: CloudSpec };
export type PulsarSpec = (typeof TUNING.pulsars)[1];
