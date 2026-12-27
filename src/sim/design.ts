import { TUNING, type GunSpec, type PulsarSpec, type RocketSpec } from './tuning.ts';
import { insidePoly, polyArea, type Poly, type Vec } from './geometry.ts';

export type BlockType =
  | 'reactor' | 'tank' | 'armour' | 'armouredTank'
  | 'energyShield' | 'speedEngine' | 'turnEngine' | 'titanEngine'
  | 'reactiveArmour' | 'shieldGenerator' | 'antimatter' | 'reloader' | 'amplifier' | 'rangeExtender'
  | 'rocket' | 'missile' | 'missiles' | 'acid' | 'pulsar' | 'plasmaWeb'
  | 'pulse' | 'neutron' | 'shotgun' | 'laser' | 'beam' | 'lightning';

const ROCKETS: BlockType[] = ['rocket', 'missile', 'missiles', 'acid'];
const GUNS: BlockType[] = ['neutron', 'laser', 'shotgun', 'pulse', 'beam', 'lightning', 'plasmaWeb'];
/** Weapons with a barrel: they point somewhere, and fire to the side when drawn with a notch. */
export const hasBarrel = (t: BlockType | null) => !!t && (ROCKETS.includes(t) || GUNS.includes(t));

/** Blocks that aren't plain boxes, row by row. Everything else fills its box. */
export const SHAPES: Partial<Record<BlockType, string[]>> = {
  antimatter: ['010', '111', '010'], rangeExtender: ['01', '11', '11'],
};
/** The paper squares a block covers. */
export function cellsOf(b: { type?: BlockType | null; x: number; y: number; w: number; h: number }): number[][] {
  const shape = b.type ? SHAPES[b.type] : undefined, fits = shape && shape.length === b.h && shape[0].length === b.w, out: number[][] = [];
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (!fits || shape[j][i] === '1') out.push([b.x + i, b.y + j]);
  return out;
}

/** A drawn box. x and y are its top-left corner in paper squares; the nose points up the page. */
export type Block = { type: BlockType; x: number; y: number; w: number; h: number; /** Weapon version; 1 if left out. */ mark?: 1 | 2; /** Where a gun points, in degrees clockwise from the nose; 0 if left out. */ angle?: number; /** The hull is in front of the barrel, so it can't fire. */ blocked?: boolean; /** The pilot hasn't learned this symbol yet: the block weighs as much, but does nothing. */ asleep?: boolean };

export type ShipDesign = {
  id: string; name: string; role: string;
  /** One or more outlines. Separate outlines (side pods) still fly as one rigid ship. */
  hull: number[][][];
  blocks: Block[];
  /** Pen colour, if not the usual one for its side. */
  ink?: number;
};

type BlockStats = { mass: number; energy: number; recharge: number; armour: number; drain: number; shield: number; shieldGrowth: number; power: number; turn: number; rate: number; damage: number; range: number; cost: number };

const nothing = (): BlockStats => ({ mass: 0, energy: 0, recharge: 0, armour: 0, drain: 0, shield: 0, shieldGrowth: 0, power: 0, turn: 0, rate: 0, damage: 0, range: 0, cost: 0 });

/** Works for any box size: big boxes are slightly better per square than small ones. */
export function blockStats(b: Block): BlockStats {
  const area = cellsOf(b).length, B = TUNING.boosters;
  const bonus = Math.sqrt(area) - 1;
  const s = nothing();
  switch (b.type) {
    case 'reactor': s.recharge = area * (2 + 0.5 * bonus); s.mass = area * 50; break;
    case 'tank': s.energy = area * (5 + bonus); s.mass = area * 20; break;
    case 'armour': s.armour = area * (8 + 2 * bonus); s.mass = area * 100; break;
    case 'armouredTank': s.energy = area * (5 + bonus); s.armour = area * (4 + bonus); s.mass = area * 80; break;
    // Reactor + armour. Stores a shield and costs energy all the time. It only trickles back: fast repair needs a shield generator, which is a separate block.
    case 'energyShield': s.shield = area * (8 + 2 * bonus); s.shieldGrowth = area * TUNING.shieldTrickle; s.drain = area * 0.5; s.mass = area * 40; break;
    case 'speedEngine': s.power = area * 1.5; s.turn = area * 0.75; s.drain = area * 1.5; s.mass = area * 25; break;
    case 'turnEngine': s.power = area * 0.5; s.turn = area * 2; s.drain = area; s.mass = area * 20; break;
    case 'titanEngine': s.power = area * 2.2; s.turn = area * 2.2; s.drain = area * 1.1; s.mass = area * 67; break;
    // Strong, but its constant drain needs reactors of its own.
    case 'reactiveArmour': s.armour = area * (20 + 5 * bonus); s.drain = area * 5; s.mass = area * 100; break;
    // Refills the energy shield; it stores nothing itself.
    case 'shieldGenerator': s.shieldGrowth = area * (2 + bonus); s.drain = area * 0.5; s.mass = area * 50; break;
    case 'antimatter': s.recharge = area * 6; s.mass = area * 100; break;
    case 'reloader': { const k = area < 4 ? B.reloader.small : B.reloader.large; s.rate = k.rate; s.drain = k.drain; s.mass = k.mass; break; }
    case 'amplifier': { const k = area < 4 ? B.amplifier.small : B.amplifier.large; s.damage = k.damage; s.cost = k.cost; s.drain = k.drain; s.mass = k.mass; break; }
    case 'rangeExtender': s.range = B.rangeExtender.range; s.cost = B.rangeExtender.cost; s.drain = B.rangeExtender.drain; s.mass = B.rangeExtender.mass; break;
    default: s.mass = area * 50; // every weapon
  }
  s.mass /= 1000;
  return b.asleep ? { ...nothing(), mass: s.mass } : s;
}

export function rocketSpec(b: Block): RocketSpec {
  if (b.type === 'missiles') return TUNING.volleyMissile;
  if (b.type === 'missile') return TUNING.missile;
  if (b.type === 'acid') return TUNING.acidMissile;
  return b.w * b.h >= 3 ? TUNING.heavyRocket : TUNING.lightRocket;
}
export function gunSpec(b: Block): GunSpec {
  switch (b.type) {
    case 'pulse': return TUNING.pulseCannon;
    case 'neutron': return b.w > 1 ? TUNING.neutron : b.h > 3 ? TUNING.neutronLong : TUNING.neutronMedium;
    case 'beam': return TUNING.laserBeam;
    case 'shotgun': return TUNING.shotgun;
    case 'lightning': return TUNING.lightning;
    case 'plasmaWeb': return TUNING.plasmaWeb;
    default: return TUNING.laser;
  }
}

export type Mount = Vec & { block: Block };

/** Side weapons have `side` set: they fire by themselves, at something in front of the barrel. `swing` is how far they can turn, in radians. */
export type Barrel<S> = Mount & { spec: S; angle: number; side: boolean; swing: number };

export type ShipStats = {
  cells: number; mass: number; inertia: number; radius: number;
  armour: number; energy: number;
  shield: number; shieldGrowth: number;
  /** Energy gained per second after engines and shields have taken their share. */
  recharge: number; drain: number;
  accel: number; topSpeed: number; turnAccel: number; topTurn: number;
  /** Centre of mass, in paper squares. */
  centre: Vec;
  /** Hull outlines around the centre of mass, in world units. */
  hull: Poly[];
  rockets: Barrel<RocketSpec>[];
  pulsars: (Mount & { spec: PulsarSpec })[];
  guns: Barrel<GunSpec>[];
  /** Energy per second in a normal fight: everything that points forward, plus the guns of one side. */
  fireCost: number; fireSeconds: number; refillSeconds: number;
};

export function shipStats(d: ShipDesign): ShipStats {
  const T = TUNING;
  const outlines = d.hull.map((p) => p.map(([x, y]) => ({ x, y })));
  const cells = outlines.reduce((n, p) => n + polyArea(p), 0);

  // Empty hull weighs a little everywhere, so spread it over sample points.
  const step = 0.25, points: Vec[] = [];
  for (const p of outlines) {
    const xs = p.map((v) => v.x), ys = p.map((v) => v.y);
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step)
      for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) if (insidePoly(p, x, y)) points.push({ x, y });
  }
  const pointMass = (0.02 * cells) / points.length;

  const parts = d.blocks.map((b) => ({ b, s: blockStats(b), x: b.x + b.w / 2, y: b.y + b.h / 2 }));
  const sum = (k: keyof BlockStats) => parts.reduce((n, p) => n + p.s[k], 0);
  const mass = 0.02 * cells + sum('mass');
  const centre = {
    x: (points.reduce((n, p) => n + p.x * pointMass, 0) + parts.reduce((n, p) => n + p.x * p.s.mass, 0)) / mass,
    y: (points.reduce((n, p) => n + p.y * pointMass, 0) + parts.reduce((n, p) => n + p.y * p.s.mass, 0)) / mass,
  };
  const local = (x: number, y: number): Vec => ({ x: (x - centre.x) * T.cell, y: (y - centre.y) * T.cell });
  const dist = (x: number, y: number) => Math.hypot(x - centre.x, y - centre.y) * T.cell;

  let inertia = points.reduce((n, p) => n + pointMass * dist(p.x, p.y) ** 2, 0);
  let torque = 0;
  for (const p of parts) {
    inertia += p.s.mass * (dist(p.x, p.y) ** 2 + ((p.b.w ** 2 + p.b.h ** 2) * T.cell ** 2) / 12);
    torque += p.s.turn * dist(p.x, p.y);
  }

  const hull = outlines.map((p) => p.map((v) => local(v.x, v.y)));
  const mounts = (t: BlockType) => parts.filter((p) => p.b.type === t && !p.b.asleep).map((p) => ({ ...local(p.x, p.y), block: p.b }));
  // Boosters add up over the ship, then change every weapon. Steady beams and pulsars have no firing rate or reach to improve.
  const more = { rate: 1 + sum('rate'), damage: 1 + sum('damage'), range: 1 + sum('range'), cost: 1 + sum('cost') };
  const boost = <S extends RocketSpec | GunSpec>(s: S): S => ({
    ...s, rate: s.rate * ('steady' in s && s.steady ? 1 : more.rate), damage: s.damage * more.damage, range: s.range * more.range, cost: s.cost * more.cost,
    ...(s.cloud && { cloud: { ...s.cloud, damage: s.cloud.damage * more.damage } }),
  });
  const pulsars = mounts('pulsar').map((m) => { const s = T.pulsars[m.block.mark ?? 1]; return { ...m, spec: { ...s, damage: s.damage * more.damage, cost: s.cost * more.cost } }; });
  const barrels = <S extends RocketSpec | GunSpec>(types: BlockType[], spec: (b: Block) => S, fromEnd: boolean): Barrel<S>[] =>
    types.flatMap(mounts).filter((m) => !m.block.blocked).map((m) => {
      const angle = ((m.block.angle ?? 0) * Math.PI) / 180, side = Math.abs(angle) > 0.5;
      const across = Math.abs(Math.sin(angle)) > 0.7 && !fromEnd;
      const reach = fromEnd || side ? ((across ? m.block.w : Math.max(m.block.w, m.block.h)) / 2) * T.cell : 0;
      return { ...m, x: m.x + Math.sin(angle) * reach, y: m.y - Math.cos(angle) * reach, spec: boost(spec(m.block)), angle, side, swing: ((side ? T.aim.side : T.aim.forward) * Math.PI) / 180 };
    });
  const rockets = barrels(ROCKETS, rocketSpec, false);
  // Shots leave from the end of the barrel, not the middle of the block.
  const guns = barrels(GUNS, gunSpec, true);
  const accel = (T.thrust * sum('power')) / mass;
  const turnAccel = (T.torque * torque) / inertia;
  const energy = 1 + sum('energy');
  const recharge = sum('recharge') - sum('drain');
  const fireCost = rockets.reduce((n, r) => n + r.spec.rate * r.spec.cost * (r.spec.volley ?? 1) * (r.side ? 0.5 : 1), 0) + pulsars.reduce((n, p) => n + p.spec.cost, 0)
    + guns.reduce((n, g) => n + g.spec.rate * g.spec.cost * (g.side ? 0.5 : 1), 0);
  return {
    cells, mass, inertia, centre, hull, rockets, pulsars, guns, energy, recharge, accel, turnAccel, fireCost,
    drain: sum('drain'), shield: sum('shield'), shieldGrowth: sum('shieldGrowth'),
    radius: Math.max(...hull.flat().map((v) => Math.hypot(v.x, v.y))),
    armour: T.armour * (T.baseArmourPerCell * cells + sum('armour')),
    topSpeed: accel * T.topSpeedSeconds,
    topTurn: turnAccel * T.topTurnSeconds,
    fireSeconds: fireCost > 0 ? energy / fireCost : Infinity,
    refillSeconds: recharge > 0 ? T.rechargePause + energy / recharge : Infinity,
  };
}
