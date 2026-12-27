/**
 * Which way weapons fire. Forward is free. Turning one to the side takes an aiming unit on the ship: every square of a turned weapon uses one aiming power.
 * What is left over lets all weapons swing further by themselves.
 */
import { remembered, type Block, type ShipDesign } from './design.ts';
import { blockStats, fieldsOf, partInfo, partOf, weaponOf } from './parts.ts';

/** Where a weapon can point, from left to right. `turn` is in degrees from the nose. */
export const DIRECTIONS = [
  { id: 'left', turn: -90, side: 'left' }, { id: 'half-left', turn: -45, side: 'left', slant: true }, { id: 'forward', turn: 0 },
  { id: 'half-right', turn: 45, side: 'right', slant: true }, { id: 'right', turn: 90, side: 'right' },
] as const satisfies readonly ({ id: string; turn: number } & Pick<Block, 'side' | 'slant'>)[];
export type Direction = (typeof DIRECTIONS)[number]['id'];

type Turned = Pick<Block, 'side' | 'slant'>;
export const directionOf = (b: Turned): Direction => (!b.side ? 'forward' : b.slant ? `half-${b.side}` : b.side);
/** The same block, pointing another way. */
export function pointed<B extends Turned>(b: B, to: Direction): B {
  const { side: _, slant: __, ...rest } = b, d = DIRECTIONS.find((v) => v.id === to) as Turned;
  return { ...rest, ...(d.side && { side: d.side }), ...(d.slant && { slant: true }) } as B;
}
/** Degrees from the nose that this block is meant to fire at. */
export const turnOf = (b: Turned): number => (b.side === 'left' ? -1 : b.side ? 1 : 0) * (b.slant ? 45 : 90);
/** Whether a block is a weapon that can point elsewhere. Bubbles have no direction. */
export const canTurn = (b: Pick<Block, 'symbol' | 'w' | 'h'>): boolean => !!partInfo(partOf(b)).weapon?.sideways;

export type Aiming = {
  /** Aiming power the ship has, and what its turned weapons ask for. */
  power: number; need: number;
  /** Turned weapons that get theirs, and the ones that go without and fire forward. */
  turned: ReadonlySet<Block>; without: Block[];
  /** Degrees every weapon can swing further. */
  more: number;
};
/** One power to spare for each weapon square gives this many degrees; there is no more than twice that to gain. */
const SPARE = 10;
export const aimingOf = remembered((d: ShipDesign): Aiming => {
  const power = d.blocks.reduce((n, b) => n + blockStats(b).aiming, 0), guns = d.blocks.filter((b) => canTurn(b) && weaponOf(b));
  const wanted = guns.filter((b) => b.side).sort((a, b) => a.y - b.y || a.x - b.x), turned = new Set<Block>(), without: Block[] = [];
  let left = power;
  for (const b of wanted) { const n = fieldsOf(b); if (n <= left) { turned.add(b); left -= n; } else without.push(b); }
  const squares = guns.reduce((n, b) => n + fieldsOf(b), 0), need = wanted.reduce((n, b) => n + fieldsOf(b), 0);
  return { power, need, turned, without, more: squares && !without.length ? Math.min(2 * SPARE, (SPARE * left) / squares) : 0 };
});
