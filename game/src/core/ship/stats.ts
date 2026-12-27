/** Turns a design into a ship that can fly: mass, engines, tanks and weapons, all around its centre of mass. */
import { insidePoly, polyArea, type Poly, type Vec } from '../geometry.ts';
import { TUNING } from '../tuning.ts';
import { remembered, cellsOf, type Block, type ShipDesign } from './design.ts';
import { blockStats, partInfo, partOf, type PartId, type PartStats } from './parts.ts';
import type { FieldSpec, Material, WeaponSpec } from './weapons.ts';

/** A weapon in its place on the ship. */
export type Mount<S extends WeaponSpec = WeaponSpec> = Vec & {
  block: Block; part: PartId; material: Material;
  /** With every booster on the ship already counted in. */
  spec: S;
  /** Direction from the nose, and how far it can swing to either side of that. */
  angle: number; swing: number;
  /** Fires by itself at whatever is in front of it. */
  side: boolean;
};

export type ShipStats = {
  /** Hull area in paper squares. */
  cells: number;
  mass: number; inertia: number;
  /** Distance from the centre of mass to the furthest point of the hull. */
  radius: number;
  /** Centre of mass, in paper squares. */
  centre: Vec;
  /** Outlines around the centre of mass, in world units. */
  hull: Poly[];
  armour: number; energy: number; shield: number; shieldGrowth: number;
  /** Energy gained per second after engines and shields took their share. Can be negative. */
  recharge: number; drain: number;
  accel: number; topSpeed: number; turnAccel: number; topTurn: number;
  mounts: Mount[];
  /** Energy per second in a normal fight: everything that points forward, plus the weapons of one side. */
  fireCost: number;
  /** How long full tanks last, and how long empty ones take to fill. Infinity when never. */
  fireSeconds: number; refillSeconds: number;
};

export const isField = (m: Mount): m is Mount<FieldSpec> => m.spec.kind === 'field';
/** Paper squares to world units around the centre of mass. */
export const toLocal = (s: Pick<ShipStats, 'centre'>, x: number, y: number): Vec => ({ x: (x - s.centre.x) * TUNING.cell, y: (y - s.centre.y) * TUNING.cell });
export const outlines = (d: ShipDesign): Poly[] => d.hull.map((o) => o.map(([x, y]) => ({ x, y })));

/** How many squares of ship may lie in front of a notch before the weapon behind it can't fire. */
const COVER = 1.5;
/** True when a sideways weapon has too much of its own ship in front of it. */
export function isCovered(d: ShipDesign, b: Block): boolean {
  if (!b.side || !partInfo(partOf(b)).weapon?.sideways) return false;
  const dir = b.side === 'right' ? 1 : -1, edge = b.side === 'right' ? b.x + b.w : b.x, y = b.y + b.h / 2, polys = outlines(d);
  const other = (x: number) => d.blocks.some((o) => o !== b && cellsOf(o).some(([i, j]) => x >= i && x < i + 1 && y >= j && y < j + 1));
  let inside = 0;
  for (let k = 0.125; k < 40; k += 0.25) {
    const x = edge + dir * k;
    if (other(x)) return true;
    // Only what touches the notch counts: shooting past a separate side pod is fine.
    if (!polys.some((p) => insidePoly(p, x, y))) break;
    if ((inside += 0.25) > COVER) return true;
  }
  return false;
}

/** Fans on one side spread in steps of 10 degrees, front to back. Everything else points straight. In degrees from the nose. */
function angleOf(d: ShipDesign, b: Block): number {
  const sign = b.side === 'left' ? -1 : 1, info = partInfo(partOf(b)).weapon;
  if (!b.side || !info?.sideways) return 0;
  if (!info.fan) return sign * 90;
  const row = d.blocks.filter((o) => o.side === b.side && partInfo(partOf(o)).weapon?.fan).sort((p, q) => p.y - q.y);
  return sign * Math.max(45, Math.min(135, 90 + 10 * (row.indexOf(b) - (row.length - 1) / 2)));
}

/** `asleep` are parts the pilot hasn't learned: they weigh as much, but do nothing. */
export const shipStats = (d: ShipDesign, asleep?: ReadonlySet<PartId>): ShipStats => (asleep?.size ? work(d, asleep) : awake(d));
const awake = remembered((d) => work(d));
function work(d: ShipDesign, asleep?: ReadonlySet<PartId>): ShipStats {
  const T = TUNING, polys = outlines(d), cells = polys.reduce((n, p) => n + polyArea(p), 0);
  // Empty hull weighs a little everywhere, so spread it over sample points.
  const step = 0.25, points: Vec[] = [];
  for (const p of polys) {
    const xs = p.map((v) => v.x), ys = p.map((v) => v.y), x1 = Math.max(...xs), y1 = Math.max(...ys);
    for (let x = Math.min(...xs) + step / 2; x < x1; x += step) for (let y = Math.min(...ys) + step / 2; y < y1; y += step) if (insidePoly(p, x, y)) points.push({ x, y });
  }
  const hullMass = T.hullMassPerCell * cells, pointMass = points.length ? hullMass / points.length : 0;
  const parts = d.blocks.map((b) => { const part = partOf(b), off = !!asleep?.has(part); return { b, part, off, s: blockStats(b, off), x: b.x + b.w / 2, y: b.y + b.h / 2 }; });
  const sum = (k: keyof PartStats) => parts.reduce((n, p) => n + p.s[k], 0);

  const mass = Math.max(1e-3, hullMass + sum('mass'));
  const middle = (k: 'x' | 'y') => (points.reduce((n, p) => n + p[k] * pointMass, 0) + parts.reduce((n, p) => n + p[k] * p.s.mass, 0)) / mass;
  const centre = { x: middle('x'), y: middle('y') }, local = (x: number, y: number) => toLocal({ centre }, x, y);
  const far = (p: Vec) => Math.hypot(p.x - centre.x, p.y - centre.y) * T.cell;
  const inertia = Math.max(1e-6, points.reduce((n, p) => n + pointMass * far(p) ** 2, 0) + parts.reduce((n, p) => n + p.s.mass * (far(p) ** 2 + ((p.b.w ** 2 + p.b.h ** 2) * T.cell ** 2) / 12), 0));
  const torque = parts.reduce((n, p) => n + p.s.turn * far(p), 0);

  const more = { rate: 1 + sum('rateBoost'), damage: 1 + sum('damageBoost'), range: 1 + sum('rangeBoost'), cost: 1 + sum('costBoost') };
  const boost = (s: WeaponSpec): WeaponSpec => {
    const all = { ...s, damage: s.damage * more.damage, cost: s.cost * more.cost };
    // Fields and steady beams have no firing rate to improve, and a field has no range.
    if (all.kind === 'field') return all;
    all.range *= more.range;
    if (!(all.kind === 'beam' && all.steady)) all.rate *= more.rate;
    if (all.kind !== 'beam' && all.cloud) all.cloud = { ...all.cloud, damage: all.cloud.damage * more.damage };
    return all;
  };
  const rad = Math.PI / 180;
  const mounts = parts.flatMap(({ b, part, off, x, y }): Mount[] => {
    const w = partInfo(part).weapon;
    if (!w || off || isCovered(d, b)) return [];
    const angle = angleOf(d, b) * rad, side = angle !== 0;
    // Shots leave from the end of the barrel; forward rockets and fields from the middle of the block.
    const reach = w.spec.kind === 'field' ? 0 : w.spec.kind === 'rocket' ? (side ? b.w / 2 : 0) : Math.max(b.w, b.h) / 2, at = local(x, y);
    return [{ x: at.x + Math.sin(angle) * reach * T.cell, y: at.y - Math.cos(angle) * reach * T.cell, block: b, part, material: w.material, spec: boost(w.spec), angle, side, swing: (side ? T.aim.side : T.aim.forward) * rad }];
  });

  const hull = polys.map((p) => p.map((v) => local(v.x, v.y)));
  const accel = (T.thrust * sum('power')) / mass, turnAccel = (T.torque * torque) / inertia;
  const energy = 1 + sum('energy'), recharge = T.baseRecharge + sum('recharge') - sum('drain');
  const fireCost = mounts.reduce((n, m) => n + costPerSecond(m.spec) * (m.side ? 0.5 : 1), 0);
  return {
    cells, mass, inertia, centre, hull, mounts, energy, recharge, accel, turnAccel, fireCost,
    radius: Math.max(...hull.flat().map((v) => Math.hypot(v.x, v.y))),
    drain: sum('drain'), shield: sum('shield'), shieldGrowth: sum('shieldGrowth'),
    // An outline that crosses itself can have no area, but a ship is never dead before it starts.
    armour: Math.max(1, T.armour * (T.baseArmourPerCell * cells + sum('armour'))),
    topSpeed: accel * T.topSpeedSeconds, topTurn: turnAccel * T.topTurnSeconds,
    fireSeconds: fireCost > 0 ? energy / fireCost : Infinity,
    refillSeconds: recharge > 0 ? T.rechargePause + energy / recharge : Infinity,
  };
}

/** Energy a weapon uses per second of steady fire. */
export const costPerSecond = (s: WeaponSpec): number => (s.kind === 'field' ? s.cost : s.rate * s.cost * ((s.kind === 'rocket' && s.volley) || 1));
