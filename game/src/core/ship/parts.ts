/**
 * The catalogue: every part a ship can have. To add one, add an entry here, a rule in `partOf`, and what docs/architecture.md lists.
 * Nothing outside this file may ask "is it a shotgun?" to decide a rule; ask the catalogue for a property instead.
 */
import { cellsOf, type Block, type SymbolId } from './design.ts';
import { WEAPONS, type Material, type WeaponSpec } from './weapons.ts';

/** What a part is for. It also decides the hull surface above it. */
export type Group = 'power' | 'storage' | 'armour' | 'shield' | 'engines' | 'boosters' | 'weapons';
/** Symbols that are learned together in the campaign. Parts without one work from the start. */
export type FamilyId = 'waves' | 'shields' | 'light' | 'boosters';

/** What one block adds to its ship. Rates are per second, mass in tonnes. Boosts are shares: 0.5 is half as much again. */
export type PartStats = {
  mass: number; energy: number; recharge: number; drain: number; armour: number; shield: number; shieldGrowth: number; power: number; turn: number;
  rateBoost: number; damageBoost: number; rangeBoost: number; costBoost: number;
};
/** `n` is squares covered. `k` grows with size, so one big block beats several small ones: 0 for one square, 1 for four, 2 for nine. */
type Sized = (n: number, k: number) => Partial<PartStats>;

export type Part = {
  name: string;
  /** One short sentence for the player. */
  about: string;
  symbol: SymbolId;
  group: Group;
  family?: FamilyId;
  /** Sizes offered in the editor, usual one first. Paper may hold any size. */
  sizes: readonly (readonly [w: number, h: number])[];
  stats: Sized;
  weapon?: { spec: WeaponSpec; material: Material; /** Can be given a notch, to fire sideways by itself. */ sideways: boolean; /** Sideways ones on the same side spread out in a fan. */ fan?: true };
  /** Not offered to players. */
  enemyOnly?: true;
};

const weapon = (name: string, about: string, symbol: SymbolId, sizes: Part['sizes'], spec: WeaponSpec, material: Material, more: Partial<Part> & { fan?: true } = {}): Part => {
  const { fan, ...rest } = more;
  return { name, about, symbol, group: 'weapons', sizes, stats: (n) => ({ mass: n * 0.05 }), weapon: { spec, material, sideways: spec.kind !== 'field', ...(fan && { fan }) }, ...rest };
};
const SQUARES = [[2, 2], [1, 1], [3, 3], [4, 4], [1, 2], [2, 1], [2, 3], [3, 2]] as const;

export const PARTS = {
  reactor: { name: 'Reactor', about: 'Makes energy.', symbol: 'reactor', group: 'power', sizes: SQUARES, stats: (n, k) => ({ recharge: n * (2 + 0.5 * k), mass: n * 0.05 }) },
  antimatter: { name: 'Antimatter reactor', about: 'Makes a lot of energy, but is heavy.', symbol: 'antimatter', group: 'power', family: 'boosters', sizes: [[3, 3]], stats: (n) => ({ recharge: n * 6, mass: n * 0.1 }) },
  tank: { name: 'Tank', about: 'Stores energy for firing.', symbol: 'tank', group: 'storage', sizes: SQUARES, stats: (n, k) => ({ energy: n * (5 + k), mass: n * 0.02 }) },
  armouredTank: { name: 'Armoured tank', about: 'Stores energy and takes hits.', symbol: 'armouredTank', group: 'storage', sizes: SQUARES, stats: (n, k) => ({ energy: n * (5 + k), armour: n * (4 + k), mass: n * 0.08 }) },
  armour: { name: 'Armour', about: 'Takes hits. Heavy.', symbol: 'armour', group: 'armour', sizes: SQUARES, stats: (n, k) => ({ armour: n * (8 + 2 * k), mass: n * 0.1 }) },
  reactiveArmour: { name: 'Reactive armour', about: 'Very strong, but needs energy all the time.', symbol: 'reactiveArmour', group: 'armour', family: 'shields', sizes: SQUARES, stats: (n, k) => ({ armour: n * (20 + 5 * k), drain: n * 5, mass: n * 0.1 }) },
  energyShield: { name: 'Energy shield', about: 'Takes damage before the armour does. Barely repairs itself.', symbol: 'energyShield', group: 'shield', family: 'shields', sizes: SQUARES, stats: (n, k) => ({ shield: n * (8 + 2 * k), shieldGrowth: n * 0.03, drain: n * 0.5, mass: n * 0.04 }) },
  shieldGenerator: { name: 'Shield generator', about: 'Repairs energy shields. Useless without one.', symbol: 'shieldGenerator', group: 'shield', family: 'shields', sizes: SQUARES, stats: (n, k) => ({ shieldGrowth: n * (2 + k), drain: n * 0.5, mass: n * 0.05 }) },
  speedEngine: { name: 'Speed engine', about: 'Pushes hard, turns a little.', symbol: 'engine', group: 'engines', sizes: [[2, 2], [1, 1], [1, 2]], stats: (n) => ({ power: n * (n < 2 ? 1 : 1.5), turn: n * (n < 2 ? 1 : n < 4 ? 0.5 : 0.75), drain: n * (n < 2 ? 1 : 1.5), mass: n * 0.025 }) },
  turnEngine: { name: 'Turning engine', about: 'Turns the ship. Works best far from the middle.', symbol: 'engine', group: 'engines', sizes: [[2, 1], [3, 1], [3, 2], [4, 2]], stats: (n) => ({ power: n * 0.5, turn: n * 2, drain: n, mass: n * 0.02 }) },
  titanEngine: { name: 'Titan engine', about: 'Pushes and turns big ships.', symbol: 'engine', group: 'engines', sizes: [[3, 3], [4, 4]], stats: (n) => ({ power: (n * 20) / 9, turn: (n * 20) / 9, drain: (n * 10) / 9, mass: (n * 0.6) / 9 }) },
  reloader: { name: 'Reloader', about: 'All weapons fire faster.', symbol: 'reloader', group: 'boosters', family: 'boosters', sizes: [[2, 2], [1, 1]], stats: (n) => (n < 4 ? { rateBoost: 0.1, drain: 0.5, mass: 0.01 } : { rateBoost: 0.5, drain: 1, mass: 0.04 }) },
  amplifier: { name: 'More damage', about: 'All weapons hit harder and cost more energy.', symbol: 'amplifier', group: 'boosters', family: 'boosters', sizes: [[2, 2], [1, 1]], stats: (n) => (n < 4 ? { damageBoost: 0.1, costBoost: 0.1, drain: 0.5, mass: 0.01 } : { damageBoost: 0.5, costBoost: 0.5, drain: 1, mass: 0.04 }) },
  rangeExtender: { name: 'Range extender', about: 'All weapons reach further and cost a little more.', symbol: 'rangeExtender', group: 'boosters', family: 'boosters', sizes: [[2, 3]], stats: () => ({ rangeBoost: 0.2, costBoost: 0.2, drain: 1.25, mass: 0.05 }) },

  pulseSmall: weapon('Small pulse cannon', 'Light shots at short range.', 'cannon', [[1, 1]], WEAPONS.pulseSmall, 'fire'),
  pulseCannon: weapon('Pulse cannon', 'Quick, light shots that cost little energy.', 'cannon', [[1, 2]], WEAPONS.pulseCannon, 'fire'),
  neutronShort: weapon('Neutron cannon', 'Solid shots at medium range.', 'cannon', [[1, 3]], WEAPONS.neutronShort, 'fire'),
  neutronLong: weapon('Long neutron cannon', 'Hits harder and reaches further.', 'cannon', [[1, 4]], WEAPONS.neutronLong, 'fire'),
  neutronLarge: weapon('Large neutron cannon', 'The strongest cannon that fires forward.', 'cannon', [[2, 3]], WEAPONS.neutronLarge, 'fire'),
  shotgun: weapon('Shotgun', 'Fires a wide burst to the side by itself.', 'cannon', [[2, 3]], WEAPONS.shotgun, 'fire', { fan: true }),
  lightning: weapon('Lightning', 'Short, wild bolts. Costs almost nothing.', 'laser', [[1, 1]], WEAPONS.lightning, 'electricity', { family: 'light' }),
  laserCannon: weapon('Laser cannon', 'Never misses what it points at.', 'laser', [[1, 3]], WEAPONS.laserCannon, 'electricity', { family: 'light' }),
  laserBeam: weapon('Laser beam', 'A steady, strong beam at short range.', 'laser', [[2, 2]], WEAPONS.laserBeam, 'electricity', { family: 'light' }),
  lightRocket: weapon('Light rocket', 'Fast and straight. Aim with the whole ship.', 'rocket', [[1, 2]], WEAPONS.lightRocket, 'fire'),
  heavyRocket: weapon('Heavy rocket', 'A big explosion that flies straight.', 'rocket', [[1, 3]], WEAPONS.heavyRocket, 'fire'),
  missile: weapon('Homing missile', 'Follows the nearest enemy.', 'missile', [[1, 2]], WEAPONS.missile, 'fire'),
  missileVolley: weapon('Missile volley', 'Four small missiles that follow enemies.', 'missile', [[2, 1]], WEAPONS.missileVolley, 'fire'),
  acidRocket: weapon('Acid rocket', 'Leaves a cloud that eats armour. Shields stop it.', 'area', [[3, 2]], WEAPONS.acidRocket, 'acid', { family: 'waves' }),
  smallWeb: weapon('Small plasma web', 'Release fire to open a small web that hurts and slows.', 'area', [[1, 3]], WEAPONS.smallWeb, 'electricity', { family: 'waves' }),
  plasmaWeb: weapon('Large plasma web', 'Release fire to open a wide web that hurts and slows.', 'area', [[1, 4]], WEAPONS.plasmaWeb, 'electricity', { family: 'waves' }),
  pulsar: weapon('Pulsar', 'A bubble that hurts ships and sets rockets off early.', 'area', [[2, 2]], WEAPONS.pulsar, 'field', { family: 'waves' }),
  weakPulsar: weapon('Small pulsar', 'A smaller, weaker bubble.', 'area', [[2, 2]], WEAPONS.weakPulsar, 'field', { family: 'waves', enemyOnly: true }),
} satisfies Record<string, Part>;
export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const partInfo = (id: PartId): Part => PARTS[id];

/** The symbol, the size of its box and its notch together say which part a block is. */
export function partOf(b: Pick<Block, 'symbol' | 'w' | 'h' | 'side' | 'weak'>): PartId {
  const { w, h } = b;
  switch (b.symbol) {
    case 'engine': return w > h ? 'turnEngine' : w === h && w >= 3 ? 'titanEngine' : 'speedEngine';
    case 'missile': return w > h ? 'missileVolley' : h > 2 * w ? 'heavyRocket' : 'missile'; // a long arrow was the heavy rocket before it had its own symbol
    case 'rocket': return w * h >= 3 ? 'heavyRocket' : 'lightRocket';
    case 'cannon': return w > 1 ? (b.side ? 'shotgun' : 'neutronLarge') : h > 3 ? 'neutronLong' : h > 2 ? 'neutronShort' : h > 1 ? 'pulseCannon' : 'pulseSmall';
    case 'laser': return w === 1 && h === 1 ? 'lightning' : w !== h ? 'laserCannon' : 'laserBeam';
    case 'area': return w > h ? 'acidRocket' : h > 3 * w ? 'plasmaWeb' : h > 2 * w ? 'smallWeb' : b.weak ? 'weakPulsar' : 'pulsar';
    default: return b.symbol;
  }
}

const NONE: PartStats = { mass: 0, energy: 0, recharge: 0, drain: 0, armour: 0, shield: 0, shieldGrowth: 0, power: 0, turn: 0, rateBoost: 0, damageBoost: 0, rangeBoost: 0, costBoost: 0 };
/** What a block adds. A block whose symbol isn't learned yet only weighs. */
export function blockStats(b: Block, asleep = false): PartStats {
  const n = cellsOf(b).length, s = { ...NONE, ...partInfo(partOf(b)).stats(n, Math.sqrt(n) - 1) };
  return asleep ? { ...NONE, mass: s.mass } : s;
}

export const FAMILIES: Record<FamilyId, { name: string; about: string }> = {
  waves: { name: 'Area weapons', about: 'pulsars, acid rockets and plasma webs' },
  shields: { name: 'Shields', about: 'energy shields, reactive armour and shield generators' },
  light: { name: 'Lasers', about: 'lasers and lightning' },
  boosters: { name: 'Boosters', about: 'reloaders, more damage, more range and antimatter reactors' },
};
