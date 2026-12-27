/** Numbers about the world itself. A part's own numbers are in ship/parts.ts and ship/weapons.ts. Lengths are in world units, times in seconds. */
export const TUNING = {
  /** World size of one paper square. */
  cell: 0.3,
  /** Ships bounce off the edges of the battlefield. A duel between ordinary ships gets the small one. */
  page: { w: 90, h: 62 },
  bigPage: { w: 150, h: 104 },
  /** As many ships as one side can have. */
  fleet: 8,

  /** Multiplies all armour: higher means longer fights. */
  armour: 1,
  baseArmourPerCell: 0.5,
  hullMassPerCell: 0.02,
  /** Every ship makes this much energy a second without any reactor. */
  baseRecharge: 0.1,

  /** Pause after using energy before recharging starts again. */
  rechargePause: 1,
  /** Side guns fire by themselves, so they stop when the tanks are down to the first share, and wait for the second. Without that they would keep the tanks from ever refilling. */
  sideGuns: { rest: 0.25, resume: 0.6 },
  /** Pause after shield damage before shields grow back. */
  shieldPause: 4,
  /** The share of acid damage that energy shields still feel. */
  acidOnShield: 0.1,

  /** Acceleration = thrust x engine power / mass. */
  thrust: 1.5,
  topSpeedSeconds: 1.35,
  /** Turning force; each engine also counts its distance from the centre of mass. */
  torque: 0.5,
  topTurnSeconds: 1.6,

  /** Running into an enemy hurts both ships by `damage` x speed x mass of the lighter one, as in Event Horizon; less than `least` is only a bump.
   *  `bounce` is how much of their speed enemies keep. Friends only push each other aside. Ships count as apart again after `apart` seconds, so that scraping along hurts once. */
  ram: { damage: 0.1, least: 1, bounce: 0.3, apart: 0.5, spin: 3 },

  /** How far weapons swing towards an enemy by themselves, in degrees to either side, and how fast, in degrees a second. */
  aim: { forward: 10, side: 20, turn: 360 },
};
