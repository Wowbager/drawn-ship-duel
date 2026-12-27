/** What a pilot remembers, and the measurements all ways of flying share. */
import { angleDiff, type Vec } from '../../geometry.ts';
import { costPerSecond, isField, type Mount } from '../../ship/stats.ts';
import type { RocketSpec } from '../../ship/weapons.ts';
import type { BattleState, ShipState } from '../types.ts';
import type { Tactic } from './tactics.ts';
import { carried, type BarrelSpec } from '../weapons/barrel.ts';

export type Mind = {
  readonly state: BattleState; readonly me: ShipState; readonly random: () => number;
  /** Holding back until the tanks have something in them again. */
  refilling: boolean;
  /** Seconds a bubble stays wanted once something came near. */
  hold: number;
  /** Which way round to circle, 1 or -1, and seconds until that may change. */
  orbit: number; keep: number;
  /** The enemy it is after, by index, or -1. */
  target: number;
  /** How it works together with others. */
  readonly tactic: Tactic;
};
export type Barrel = Mount<BarrelSpec>;

/** The longest shot a pilot takes with a rocket that flies straight: ones from right across the page are easy to dodge, and no fun to be hit by. */
const FAR = 16;

export const isRocket = (m: Mount): m is Mount<RocketSpec> => m.spec.kind === 'rocket';
export const barrels = (s: ShipState) => s.stats.mounts.filter((m): m is Barrel => !isField(m));
export const shotCost = (m: Barrel) => m.spec.cost * ((m.spec.kind === 'rocket' && m.spec.volley) || 1);
/** Energy per second a barrel spends, which is close enough to how much it matters. */
export const weight = (m: Barrel) => costPerSecond(m.spec);
export const shotSpeed = (m: Barrel) => (m.spec.kind === 'beam' ? 0 : m.spec.speed);
/** How far a pilot reckons with a barrel. */
export const reachOf = (m: Barrel) => (isRocket(m) && !m.spec.turn ? Math.min(m.spec.range, FAR) : m.spec.range);

export const headingOf = (dx: number, dy: number) => Math.atan2(dx, -dy);
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/** How full the tanks are. */
export const share = (s: ShipState) => s.energy / s.stats.energy;

export const hasFields = (s: ShipState) => s.stats.mounts.some(isField);
export const bubbleRadius = (s: ShipState) => Math.max(0, ...s.stats.mounts.map((m) => (isField(m) ? m.spec.radius : 0)));
/** How far the bubbles of `foe` reach, centre to centre, or 0 without any. */
export const bubbleReach = (me: ShipState, foe: ShipState) => (hasFields(foe) ? foe.stats.radius + bubbleRadius(foe) + me.stats.radius : 0);
/** How far the barrels of `foe` reach, centre to centre, whichever way it is facing. 0 without any. */
export const barrelReach = (me: ShipState, foe: ShipState) => Math.max(0, ...barrels(foe).map((m) => reachOf(m) + Math.hypot(m.x, m.y) + me.stats.radius * 0.7));

/** The middle one of some distances, by how much the barrel each belongs to matters. */
function middle(all: Barrel[], of: (m: Barrel) => number): number {
  const sorted = all.map((m) => [of(m), weight(m)] as const).sort((a, b) => b[0] - a[0]), half = sorted.reduce((n, m) => n + m[1], 0) / 2;
  let sum = 0;
  for (const [far, w] of sorted) if ((sum += w) >= half) return far;
  return 0;
}
/** The range from which at least half of the firepower reaches. */
export const usefulReach = (all: Barrel[]) => middle(all, reachOf);
/** The best distance to fire from: well within reach, and close enough that a wide spread still lands. */
export const goodRange = (all: Barrel[], foe: ShipState) => middle(all, (m) => {
  const size = foe.stats.radius + (m.spec.kind === 'rocket' ? m.spec.blast * 0.6 : 0);
  return Math.min(reachOf(m) * 0.62 + foe.stats.radius * 0.7, (isRocket(m) && m.spec.turn) || !m.spec.spread ? Infinity : Math.max(foe.stats.radius + 3, (size * 1.7 * 57.3) / m.spec.spread));
});

/** Where a foe is from here, and how fast the two approach each other. */
export function look(me: ShipState, foe: ShipState) {
  const dx = foe.x - me.x, dy = foe.y - me.y, dist = Math.hypot(dx, dy) || 1e-6;
  return { dx, dy, dist, closing: ((me.vx - foe.vx) * dx + (me.vy - foe.vy) * dy) / dist };
}

/** Where a foe will be, seen from `p`, when a shot fired now gets there. */
export function meet(me: ShipState, m: Barrel, foe: ShipState, p: Vec = me): Vec {
  const dx = foe.x - p.x, dy = foe.y - p.y, speed = shotSpeed(m), t = speed ? Math.min(1.5, Math.hypot(dx, dy) / speed) : 0, keeps = carried(m.spec);
  return { x: dx + (foe.vx - me.vx * keeps) * t, y: dy + (foe.vy - me.vy * keeps) * t };
}
/** Whether the nose is within `by` radians of a heading. */
export const facing = (me: ShipState, heading: number, by: number) => Math.abs(angleDiff(me.heading, heading)) < by;
