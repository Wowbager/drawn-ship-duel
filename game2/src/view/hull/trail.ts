/** How a trail fades, the same in battle and on every other screen. */

/** Seconds until nothing is left of it. */
export const LIFE = 1.4;
/** From the outside in: how wide it is beside the engine, and how bright. */
export const LAYERS: readonly (readonly [size: number, strength: number])[] = [[1.5, 0.13], [0.75, 0.24], [0.28, 0.5]];
/** Trails get thinner as they fade. */
export const widthAt = (size: number, age: number) => size * (0.35 + 0.65 * Math.max(0, 1 - age / LIFE));
/** Stronger engines burn wider and brighter. `power` is their level, 0 to 3. */
export const wider = (power: number) => 1 + 0.16 * power;
