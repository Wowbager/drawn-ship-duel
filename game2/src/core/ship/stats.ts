/** Turns a design into a ship that can fly: mass, engines, tanks and weapons, all around its centre of mass. */
import { insidePoly, polyArea, type Poly, type Vec } from '../geometry.ts';
import { TUNING } from '../tuning.ts';
import { aimingOf, turnOf } from './aiming.ts';
import { remembered, cellsOf, isEmpty, type Block, type ShipDesign } from './design.ts';
import { effectsOf, type Mods } from './modifiers.ts';
import { blockStats, partInfo, partOf, weaponOf, type PartId, type PartStats } from './parts.ts';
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
  /** Armour that grows back per second, on a ship with a living hull. */
  regrow: number;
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

/** How many squares of ship may lie in front of a turned weapon before it can't fire. */
const COVER = 1.5;
/** True when a turned weapon has too much of its own ship in front of it. */
export function isCovered(d: ShipDesign, b: Block): boolean {
  if (!b.side || !partInfo(partOf(b)).weapon?.sideways) return false;
  const turn = (turnOf(b) * Math.PI) / 180, dx = Math.sin(turn), dy = b.slant ? -Math.cos(turn) : 0, polys = outlines(d);
  // From where the line out of its middle leaves the block.
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, start = Math.min(b.w / 2 / Math.abs(dx), dy ? b.h / 2 / Math.abs(dy) : Infinity);
  const other = (x: number, y: number) => d.blocks.some((o) => o !== b && !isEmpty(o) && cellsOf(o).some(([i, j]) => x >= i && x < i + 1 && y >= j && y < j + 1));
  let inside = 0;
  for (let k = 0.125; k < 40; k += 0.25) {
    const x = cx + dx * (start + k), y = cy + dy * (start + k);
    if (other(x, y)) return true;
    // Only what touches the weapon counts: shooting past a separate side pod is fine.
    if (!polys.some((p) => insidePoly(p, x, y))) break;
    if ((inside += 0.25) > COVER) return true;
  }
  return false;
}

/** Fans that point the same way spread in steps of 10 degrees, front to back. Everything else points straight. In degrees from the nose. */
function angleOf(d: ShipDesign, b: Block): number {
  const { turned } = aimingOf(d), turn = turnOf(b);
  if (!turned.has(b)) return 0;
  if (!partInfo(partOf(b)).weapon?.fan) return turn;
  const row = [...turned].filter((o) => o.side === b.side && !!o.slant === !!b.slant && partInfo(partOf(o)).weapon?.fan).sort((p, q) => p.y - q.y);
  return Math.sign(turn) * Math.max(Math.abs(turn) - 45, Math.min(Math.abs(turn) + 45, Math.abs(turn) + 10 * (row.indexOf(b) - (row.length - 1) / 2)));
}

/** `mods` are the modifiers the player chose for this ship. Ones it hasn't earned do nothing. */
export const shipStats = (d: ShipDesign, mods?: Mods): ShipStats => (mods?.id ? work(d, mods) : plain(d));
const plain = remembered((d) => work(d));
function work(d: ShipDesign, mods?: Mods): ShipStats {
  const T = TUNING, fx = effectsOf(d, mods), polys = outlines(d), cells = polys.reduce((n, p) => n + polyArea(p), 0);
  // Empty hull weighs a little everywhere, so spread it over sample points.
  const step = 0.25, points: Vec[] = [];
  for (const p of polys) {
    const xs = p.map((v) => v.x), ys = p.map((v) => v.y), x1 = Math.max(...xs), y1 = Math.max(...ys);
    for (let x = Math.min(...xs) + step / 2; x < x1; x += step) for (let y = Math.min(...ys) + step / 2; y < y1; y += step) if (insidePoly(p, x, y)) points.push({ x, y });
  }
  const hullMass = T.hullMassPerCell * cells, pointMass = points.length ? hullMass / points.length : 0;
  const parts = d.blocks.map((b) => { const part = partOf(b); return { b, part, s: blockStats(b), x: b.x + b.w / 2, y: b.y + b.h / 2 }; });
  const sum = (k: keyof PartStats) => parts.reduce((n, p) => n + p.s[k], 0);

  const mass = Math.max(1e-3, hullMass + sum('mass'));
  const middle = (k: 'x' | 'y') => (points.reduce((n, p) => n + p[k] * pointMass, 0) + parts.reduce((n, p) => n + p[k] * p.s.mass, 0)) / mass;
  const centre = { x: middle('x'), y: middle('y') }, local = (x: number, y: number) => toLocal({ centre }, x, y);
  const far = (p: Vec) => Math.hypot(p.x - centre.x, p.y - centre.y) * T.cell;
  const inertia = Math.max(1e-6, points.reduce((n, p) => n + pointMass * far(p) ** 2, 0) + parts.reduce((n, p) => n + p.s.mass * (far(p) ** 2 + ((p.b.w ** 2 + p.b.h ** 2) * T.cell ** 2) / 12), 0));
  const torque = parts.reduce((n, p) => n + p.s.turn * far(p), 0);

  const more = { rate: (1 + sum('rateBoost')) * fx.rate, damage: 1 + sum('damageBoost'), range: 1 + sum('rangeBoost'), cost: (1 + sum('costBoost')) * fx.shotCost };
  const boost = (s: WeaponSpec): WeaponSpec => {
    const all = { ...s, damage: s.damage * more.damage, cost: s.cost * more.cost };
    // Fields and steady beams have no firing rate to improve, and a field has no range.
    if (all.kind === 'field') return all;
    all.range *= more.range;
    if (!(all.kind === 'beam' && all.steady)) all.rate *= more.rate;
    if (all.kind !== 'beam' && all.cloud) all.cloud = { ...all.cloud, damage: all.cloud.damage * more.damage };
    return all;
  };
  const rad = Math.PI / 180, { turned, more: wider } = aimingOf(d);
  const mounts = parts.flatMap(({ b, part, x, y }): Mount[] => {
    const w = weaponOf(b), side = turned.has(b);
    // One that points forward for lack of aiming power has nothing in its way there.
    if (!w || (side && isCovered(d, b))) return [];
    const angle = angleOf(d, b) * rad;
    // Shots leave from the end of the barrel; forward rockets and fields from the middle of the block.
    const reach = w.spec.kind === 'field' ? 0 : w.spec.kind === 'rocket' ? (side ? b.w / 2 : 0) : Math.max(b.w, b.h) / 2, at = local(x, y);
    return [{ x: at.x + Math.sin(angle) * reach * T.cell, y: at.y - Math.cos(angle) * reach * T.cell, block: b, part, material: w.material, spec: boost(w.spec), angle, side, swing: ((side ? T.aim.side : T.aim.forward) + wider) * rad }];
  });

  const hull = polys.map((p) => p.map((v) => local(v.x, v.y)));
  const accel = (fx.push * T.thrust * sum('power')) / mass, turnAccel = (fx.turn * T.torque * torque) / inertia;
  const energy = (1 + sum('energy')) * fx.energy, recharge = T.baseRecharge + sum('recharge') - sum('drain');
  const fireCost = mounts.reduce((n, m) => n + costPerSecond(m.spec) * (m.side ? 0.5 : 1), 0);
  // An outline that crosses itself can have no area, but a ship is never dead before it starts.
  const armour = Math.max(1, T.armour * (T.baseArmourPerCell * cells + sum('armour')));
  return {
    armour, regrow: armour * fx.regrow, cells, mass, inertia, centre, hull, mounts, energy, recharge, accel, turnAccel, fireCost,
    radius: Math.max(...hull.flat().map((v) => Math.hypot(v.x, v.y))),
    drain: sum('drain'), shield: sum('shield'), shieldGrowth: sum('shieldGrowth'),
    topSpeed: accel * T.topSpeedSeconds, topTurn: turnAccel * T.topTurnSeconds,
    fireSeconds: fireCost > 0 ? energy / fireCost : Infinity,
    refillSeconds: recharge > 0 ? T.rechargePause + energy / recharge : Infinity,
  };
}

/** Energy a weapon uses per second of steady fire. */
export const costPerSecond = (s: WeaponSpec): number => (s.kind === 'field' ? s.cost : s.rate * s.cost * ((s.kind === 'rocket' && s.volley) || 1));
