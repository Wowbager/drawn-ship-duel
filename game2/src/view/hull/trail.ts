/** How a trail fades, the same in battle and on every other screen. */

/** Seconds until nothing is left of it. */
export const LIFE = 1.4;
/** From the outside in: how wide it is beside the engine, and how bright. */
export const LAYERS: readonly (readonly [size: number, strength: number])[] = [[1.5, 0.13], [0.75, 0.24], [0.28, 0.5]];
/** Trails get thinner as they fade. */
export const widthAt = (size: number, age: number) => size * (0.35 + 0.65 * Math.max(0, 1 - age / LIFE));
/** How bright a trail is for how hard the engine burns. An open engine always glows a little, `least`; a covered one is faint and leaves nothing while it rests. */
export const brightness = (push: number, least: number, covered = false) => (covered ? FAINT * push : least + (1 - least) * push);
/** Covered engines against open ones. */
export const FAINT = 0.4;
/** Stronger engines burn wider and brighter. `power` is their level, 0 to 3. */
export const wider = (power: number) => 1 + 0.16 * power;
