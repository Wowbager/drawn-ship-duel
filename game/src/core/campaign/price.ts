/**
 * What a ship costs to bring. For players: "Price goes by firepower and toughness together."
 * The weights below come from thousands of fights between random fleets, flown by the computer: fleets of the same price then win about equally often.
 * Adding a part never makes a ship cheaper.
 * Parts with symbols that aren't learned yet count too: a ship then keeps one price everywhere, and learning something never makes a fleet too dear.
 */
import { TUNING } from '../tuning.ts';
import { remembered, type ShipDesign } from '../ship/design.ts';
import { blockStats } from '../ship/parts.ts';
import { costPerSecond, shipStats, type Mount } from '../ship/stats.ts';
import { damagePerSecond } from '../ship/weapons.ts';

export const PRICE = {
  /** Every ship costs this much before anything else: many small ones are hard to hit all at once. */
  ship: 1,
  /** This much strength costs one point. Small enough that rounding is no bargain. */
  point: 10.5,
  /** Seconds of fighting that count: the first few, which often decide a fight, and a longer one. Energy for these is what is in the tanks and what the reactors make meanwhile. */
  seconds: [4, 14],
  /** A weapon that reaches this far counts fully, one that reaches half as far counts half: it fires later, and gets shot at first. */
  reach: 15,
  /** Weapons that hardly ever miss count for more, and acid, which is easy to fly away from, for less. Webs hold ships in place for each other, so many of them are worth a lot. */
  homing: 1.8, beam: 1.4, field: 2.4, acid: 0.5, web: 1.2,
  /** Side weapons need the ship to turn its side to the enemy, and only one side at a time can. */
  side: 0.42,
  /** Wide spread wastes shots: at 35 degrees a third of them. */
  spread: 80,
  /** Shields count for more than armour, because they come back. Growth counts for this many seconds. */
  shield: 1.2, repairSeconds: 8,
  /** How much toughness matters compared with firepower: half would be equally much. */
  walls: 0.55,
  /** A ship is worth at least this share of its stronger half: walls without guns and guns without walls work well next to each other. */
  leastFire: 0.08, leastTough: 0.56,
};

/** The part of that which can be expected to land, from the way the weapon works. */
function counts({ spec: s, side }: Mount): number {
  const homing = s.kind === 'rocket' && s.turn, cloud = s.kind !== 'beam' && s.kind !== 'field' && s.cloud;
  const kind = s.kind === 'field' ? PRICE.field : s.kind === 'beam' ? PRICE.beam : cloud ? (cloud.acid ? PRICE.acid : PRICE.web) : 1;
  return kind * (homing ? PRICE.homing : s.kind === 'field' ? 1 : Math.exp(-s.spread / PRICE.spread)) * ((s.kind === 'field' ? s.radius : s.range) / PRICE.reach) * (side ? PRICE.side : 1);
}

/** Damage per second that lands, for as long as the energy lasts. The energy goes to the thriftiest weapons first, so one more weapon never lowers it. */
export function firepower(d: ShipDesign): number {
  const st = shipStats(d);
  // What the reactors make, before engines and shields take their share: otherwise an engine would be a discount.
  const made = TUNING.baseRecharge + d.blocks.reduce((n, b) => n + blockStats(b).recharge, 0);
  const weapons = st.mounts.map((m) => ({ damage: damagePerSecond(m.spec) * counts(m), energy: costPerSecond(m.spec) * (m.side ? 0.5 : 1) })).sort((a, b) => b.damage / b.energy - a.damage / a.energy);
  const during = (seconds: number) => {
    // Nobody fires all the time, and nothing refills while firing.
    let energy = st.energy / seconds + 0.7 * made, sum = 0;
    for (const w of weapons) { const used = Math.min(w.energy, energy); energy -= used; sum += (w.damage * used) / w.energy; }
    return sum;
  };
  return PRICE.seconds.reduce((n, s) => n + during(s), 0) / PRICE.seconds.length;
}
export function toughness(d: ShipDesign): number {
  const s = shipStats(d);
  return s.armour + (s.shield ? s.shield * PRICE.shield + s.shieldGrowth * PRICE.repairSeconds : 0);
}
/** Twice the firepower and twice the toughness is worth twice as much: that is how fights between groups turn out. */
export function strength(d: ShipDesign): number {
  const fire = firepower(d), tough = toughness(d);
  return Math.max(fire, tough * PRICE.leastFire) ** (1 - PRICE.walls) * Math.max(tough, fire * PRICE.leastTough) ** PRICE.walls;
}

export const cost = remembered((d): number => PRICE.ship + Math.round(strength(d) / PRICE.point));
