/**
 * The catalogue: every part a ship can have. The player draws a field of any size and says what stands on it; the size decides how strong it is and what it is
 * good at. Sizes that Event Horizon has keep its exact numbers (tests/core/original.test.ts), the rules here fill the gaps between them.
 * To add a part, add an entry here, a rule in `partOf`, and what docs/architecture.md lists.
 * Nothing outside this file may ask "is it a shotgun?" to decide a rule; ask the catalogue for a property instead.
 */
import { cellsOf, type Block, type SymbolId } from './design.ts';
import { grown, WEAPONS, type Growth, type Material, type WeaponSpec } from './weapons.ts';

/** What a part is for. It also decides the hull surface above it. */
export type Group = 'power' | 'storage' | 'armour' | 'shield' | 'engines' | 'boosters' | 'weapons' | 'empty';

/** What one block adds to its ship. Rates are per second, mass in tonnes. Boosts are shares: 0.5 is half as much again. */
export type PartStats = {
  mass: number; energy: number; recharge: number; drain: number; armour: number; shield: number; shieldGrowth: number; power: number; turn: number;
  rateBoost: number; damageBoost: number; rangeBoost: number; costBoost: number;
  /** Squares of turned weapon it can hold (aiming.ts). */
  aiming: number;
};
type Size = readonly [w: number, h: number];
/** `n` is squares covered. `k` is one less than the shorter side, so a square block beats a strip: 0 for 1x1 and 1x9, 1 for 2x2, 2 for 3x3. */
type Sized = (n: number, k: number, w: number, h: number) => Partial<PartStats>;

export type Part = {
  name: string;
  /** One short sentence for the player. */
  about: string;
  symbol: SymbolId;
  group: Group;
  /** Good sizes, usual one first. Any other that is allowed works too. */
  sizes: readonly Size[];
  /** The smallest and largest field it works on. Left out, one square is enough and nothing is too much. */
  least?: Size; most?: Size;
  stats: Sized;
  weapon?: { /** For the first of `sizes`. `weaponOf` has the numbers of a block. */ spec: WeaponSpec; grows: Growth; material: Material; /** Can be turned to the side. */ sideways: boolean; /** Several on the same side spread out in a fan. */ fan?: true };
  /** Not offered to players. */
  enemyOnly?: true;
};

const weapon = (name: string, about: string, symbol: SymbolId, size: Size, spec: WeaponSpec, grows: Growth, material: Material, more: Partial<Part> & { fan?: true } = {}): Part => {
  const { fan, ...rest } = more;
  return { name, about, symbol, group: 'weapons', sizes: [size], stats: (n) => ({ mass: n * 0.05 }), weapon: { spec, grows, material, sideways: spec.kind !== 'field', ...(fan && { fan }) }, ...rest };
};
const SQUARES = [[2, 2], [1, 1], [3, 3], [4, 4], [1, 2], [2, 1], [2, 3], [3, 2]] as const;

/** Per square: push, turning, energy and mass of an engine, by its shorter side (1, 2, or 3 and more). Tall ones push, wide ones turn, square ones do both. */
const ENGINES = {
  square: [[1, 1, 1, 0.025], [1.5, 0.75, 1.5, 0.025], [20 / 9, 20 / 9, 10 / 9, 0.6 / 9]],
  tall: [[1.5, 0.5, 1.5, 0.025], [1.65, 0.5, 1.5, 0.025], [2.6, 1.5, 10 / 9, 0.6 / 9]],
  wide: [[0.5, 2, 1, 0.02], [0.55, 2.2, 1.05, 0.02], [1.5, 2.9, 10 / 9, 0.6 / 9]],
} as const;
const engine: Sized = (n, k, w, h) => {
  const [power, turn, drain, mass] = ENGINES[w === h ? 'square' : h > w ? 'tall' : 'wide'][Math.min(2, k)];
  return { power: n * power, turn: n * turn, drain: n * drain, mass: n * mass };
};
/** Boosters: 10 percent for one square and 50 for four. */
const boost = (n: number) => (n === 4 ? 0.5 : 0.1 * n ** 1.161);

export const PARTS = {
  empty: { name: 'Empty field', about: 'Room for a part of your choice.', symbol: 'empty', group: 'empty', sizes: SQUARES, stats: () => ({}) },
  reactor: { name: 'Reactor', about: 'Makes energy.', symbol: 'reactor', group: 'power', sizes: SQUARES, stats: (n, k) => ({ recharge: n * (2 + 0.5 * k), mass: n * 0.05 }) },
  antimatter: { name: 'Antimatter reactor', about: 'Makes a lot of energy, but is heavy.', symbol: 'antimatter', group: 'power', sizes: [[3, 3]], least: [3, 3], most: [3, 3], stats: () => ({ recharge: 30, mass: 0.5 }) },
  tank: { name: 'Tank', about: 'Stores energy for firing.', symbol: 'tank', group: 'storage', sizes: SQUARES, stats: (n, k) => ({ energy: n * (5 + k), mass: n * 0.02 }) },
  armouredTank: { name: 'Armoured tank', about: 'Stores energy and takes hits.', symbol: 'armouredTank', group: 'storage', sizes: SQUARES, stats: (n, k) => ({ energy: n * (5 + k), armour: n * (4 + k), mass: n * 0.08 }) },
  armour: { name: 'Armour', about: 'Takes hits. Heavy.', symbol: 'armour', group: 'armour', sizes: SQUARES, stats: (n, k) => ({ armour: n * (8 + 2 * k), mass: n * 0.1 }) },
  reactiveArmour: { name: 'Reactive armour', about: 'Very strong, but needs energy all the time.', symbol: 'reactiveArmour', group: 'armour', sizes: SQUARES, stats: (n, k) => ({ armour: n * (20 + 5 * k), drain: n * 5, mass: n * 0.1 }) },
  energyShield: { name: 'Energy shield', about: 'Takes damage before the armour does. Barely repairs itself.', symbol: 'energyShield', group: 'shield', sizes: SQUARES, stats: (n, k) => ({ shield: n * (8 + 2 * k), shieldGrowth: n * 0.03, drain: n * 0.5, mass: n * 0.04 }) },
  shieldGenerator: { name: 'Shield generator', about: 'Repairs energy shields. Useless without one.', symbol: 'shieldGenerator', group: 'shield', sizes: SQUARES, stats: (n, k) => ({ shieldGrowth: n * (2 + k), drain: n * 0.5, mass: n * 0.05 }) },
  speedEngine: { name: 'Speed engine', about: 'Pushes hard, turns a little.', symbol: 'engine', group: 'engines', sizes: [[1, 2], [1, 1], [2, 2], [2, 3]], stats: engine },
  turnEngine: { name: 'Turning engine', about: 'Turns the ship. Works best far from the middle.', symbol: 'engine', group: 'engines', sizes: [[2, 1], [3, 1], [3, 2], [4, 2]], stats: engine },
  titanEngine: { name: 'Titan engine', about: 'Pushes and turns big ships.', symbol: 'engine', group: 'engines', sizes: [[3, 3], [4, 4]], stats: engine },
  reloader: { name: 'Reloader', about: 'All weapons fire faster.', symbol: 'reloader', group: 'boosters', sizes: [[2, 2], [1, 1]], most: [2, 2], stats: (n) => ({ rateBoost: boost(n), drain: 0.5 * Math.sqrt(n), mass: n * 0.01 }) },
  amplifier: { name: 'More damage', about: 'All weapons hit harder and cost more energy.', symbol: 'amplifier', group: 'boosters', sizes: [[2, 2], [1, 1]], most: [2, 2], stats: (n) => ({ damageBoost: boost(n), costBoost: boost(n), drain: 0.5 * Math.sqrt(n), mass: n * 0.01 }) },
  rangeExtender: { name: 'Range extender', about: 'All weapons reach further and cost a little more.', symbol: 'rangeExtender', group: 'boosters', sizes: [[2, 2], [2, 3], [3, 3]], least: [2, 2], stats: (n) => ({ rangeBoost: n * 0.04, costBoost: n * 0.04, drain: n * 0.25, mass: n * 0.01 }) },
  aimingUnit: { name: 'Aiming unit', about: 'Lets weapons fire to the side. What is left over helps all of them aim.', symbol: 'aimingUnit', group: 'boosters', sizes: [[1, 1], [2, 2], [1, 2]], stats: (n, k) => ({ aiming: n * (4 + k), drain: n, mass: n * 0.01 }) },

  pulseSmall: weapon('Small pulse cannon', 'Light shots at short range.', 'cannon', [1, 1], WEAPONS.pulseSmall, 'cannon', 'fire'),
  pulseCannon: weapon('Pulse cannon', 'Quick, light shots that cost little energy.', 'cannon', [1, 2], WEAPONS.pulseCannon, 'cannon', 'fire'),
  neutronShort: weapon('Neutron cannon', 'Solid shots at medium range.', 'cannon', [1, 3], WEAPONS.neutronShort, 'cannon', 'fire'),
  neutronLong: weapon('Long neutron cannon', 'Hits harder and reaches further.', 'cannon', [1, 4], WEAPONS.neutronLong, 'cannon', 'fire'),
  neutronLarge: weapon('Large neutron cannon', 'The strongest cannon.', 'cannon', [2, 3], WEAPONS.neutronLarge, 'cannon', 'fire'),
  shotgun: weapon('Shotgun', 'Fires a wide burst of shots. Strong up close.', 'shotgun', [2, 3], WEAPONS.shotgun, 'shotgun', 'fire', { fan: true, least: [2, 3] }),
  lightning: weapon('Lightning', 'Short, wild bolts. Costs almost nothing.', 'laser', [1, 1], WEAPONS.lightning, 'beam', 'electricity'),
  laserCannon: weapon('Laser cannon', 'Never misses what it points at.', 'laser', [1, 3], WEAPONS.laserCannon, 'beam', 'electricity', { least: [1, 2] }),
  laserBeam: weapon('Laser beam', 'A steady, strong beam at short range.', 'laser', [2, 2], WEAPONS.laserBeam, 'beam', 'electricity'),
  lightRocket: weapon('Light rocket', 'Fast and straight. Aim with the whole ship.', 'rocket', [1, 2], WEAPONS.lightRocket, 'rocket', 'fire', { least: [1, 2] }),
  heavyRocket: weapon('Heavy rocket', 'A big explosion that flies straight.', 'rocket', [1, 3], WEAPONS.heavyRocket, 'rocket', 'fire', { least: [1, 3] }),
  missile: weapon('Homing missile', 'Follows the nearest enemy.', 'missile', [1, 2], WEAPONS.missile, 'homing', 'fire', { least: [1, 2] }),
  missileVolley: weapon('Missile volley', 'Four small missiles that follow enemies.', 'missile', [2, 1], WEAPONS.missileVolley, 'volley', 'fire', { least: [2, 1] }),
  acidRocket: weapon('Acid rocket', 'Leaves a cloud that eats armour. Shields stop it.', 'area', [3, 2], WEAPONS.acidRocket, 'cloud', 'acid', { least: [3, 2] }),
  smallWeb: weapon('Small plasma web', 'Release fire to open a small web that hurts, slows and stops rockets.', 'area', [1, 3], WEAPONS.smallWeb, 'cloud', 'electricity', { least: [1, 3] }),
  plasmaWeb: weapon('Large plasma web', 'Release fire to open a wide web that hurts, slows and stops rockets.', 'area', [1, 4], WEAPONS.plasmaWeb, 'cloud', 'electricity', { least: [1, 4] }),
  pulsar: weapon('Pulsar', 'A bubble that hurts ships and sets rockets off early.', 'area', [2, 2], WEAPONS.pulsar, 'bubble', 'field', { least: [2, 2] }),
  weakPulsar: weapon('Small pulsar', 'A smaller, weaker bubble.', 'area', [2, 2], WEAPONS.weakPulsar, 'bubble', 'field', { enemyOnly: true, least: [2, 2] }),
  protonSmall: weapon('Small torpedo', 'Slow and steady, with a small explosion.', 'torpedo', [1, 2], WEAPONS.protonSmall, 'torpedo', 'fire', { least: [1, 2] }),
  protonTwin: weapon('Quick torpedo', 'Two torpedoes a second. Needs a lot of energy.', 'torpedo', [1, 3], WEAPONS.protonTwin, 'torpedo', 'fire', { least: [1, 3] }),
  protonLong: weapon('Long torpedo', 'Reaches far, with a big explosion.', 'torpedo', [1, 4], WEAPONS.protonLong, 'torpedo', 'fire', { least: [1, 4] }),
  quantum: weapon('Quantum torpedo', 'Very slow, but it follows enemies and hits hard.', 'torpedo', [2, 3], WEAPONS.quantum, 'torpedo', 'electricity', { least: [2, 3] }),
  antimatterTorpedo: weapon('Antimatter torpedo', 'One huge explosion. Nothing can shoot it down.', 'torpedo', [2, 4], WEAPONS.antimatterTorpedo, 'torpedo', 'field', { least: [2, 4] }),
} satisfies Record<string, Part>;
export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const partInfo = (id: PartId): Part => PARTS[id];

/** The symbol and the size of its box together say which part a block is. One on too small a field is still that part, but `sizeProblem` says why it does nothing. */
export function partOf(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): PartId {
  const { w, h } = b;
  switch (b.symbol) {
    case 'engine': return w > h ? 'turnEngine' : w === h && w >= 3 ? 'titanEngine' : 'speedEngine';
    case 'missile': return w > h ? 'missileVolley' : 'missile';
    case 'rocket': return h > 2 ? 'heavyRocket' : 'lightRocket';
    case 'cannon': return h > 2 && w > 1 ? 'neutronLarge' : h > 3 ? 'neutronLong' : h > 2 ? 'neutronShort' : h > 1 ? 'pulseCannon' : 'pulseSmall';
    case 'laser': return w === 1 && h === 1 ? 'lightning' : h > w ? 'laserCannon' : 'laserBeam';
    case 'area': return w > h ? 'acidRocket' : h > w ? (h > 3 ? 'plasmaWeb' : 'smallWeb') : b.weak ? 'weakPulsar' : 'pulsar';
    case 'torpedo': return w > 1 && h > 3 ? 'antimatterTorpedo' : w > 1 && h > 2 ? 'quantum' : h > 3 ? 'protonLong' : h > 2 ? 'protonTwin' : 'protonSmall';
    default: return b.symbol;
  }
}

/** Why a part does nothing on a field of this size, such as "needs 2 by 2", or null when it works. */
export function sizeProblem(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): string | null {
  const { least: [lw, lh] = [1, 1], most: [mw, mh] = [Infinity, Infinity] } = partInfo(partOf(b));
  return b.w < lw || b.h < lh ? `needs ${lw} by ${lh}` : b.w > mw || b.h > mh ? `can be ${mw} by ${mh} at most` : null;
}

/** Fields a block counts as: the squares it covers. */
export const fieldsOf = (b: Pick<Block, 'symbol' | 'w' | 'h'>): number => cellsOf({ x: 0, y: 0, ...b }).length;

const NONE: PartStats = { mass: 0, energy: 0, recharge: 0, drain: 0, armour: 0, shield: 0, shieldGrowth: 0, power: 0, turn: 0, rateBoost: 0, damageBoost: 0, rangeBoost: 0, costBoost: 0, aiming: 0 };
/** What a block adds. On a field of the wrong size it only weighs something. */
export function blockStats(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): PartStats {
  const { w, h } = b;
  return { ...NONE, ...(sizeProblem(b) ? { mass: w * h * 0.05 } : partInfo(partOf(b)).stats(w * h, Math.min(w, h) - 1, w, h)) };
}
/** What the weapon on this block does, before any booster. Null for other parts, and on a field of the wrong size. */
export function weaponOf(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): { spec: WeaponSpec; material: Material } | null {
  const { weapon: gun, sizes: [[w, h]] } = partInfo(partOf(b));
  return gun && !sizeProblem(b) ? { spec: grown(gun.spec, gun.grows, b.w / w, b.h / h), material: gun.material } : null;
}
