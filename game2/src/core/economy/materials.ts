/**
 * Materials, and what every part costs. Fleet points only count fields, so this is what holds strong weapons back:
 * the more fights a part wins at equal points (`npm run balance:classes`), the rarer the material it needs.
 */
import { isEmpty, type Block, type ShipDesign } from '../ship/design.ts';
import { polyArea } from '../geometry.ts';
import { effectsOf, type Mods } from '../ship/modifiers.ts';
import { fieldsOf, partInfo, partOf, type PartId } from '../ship/parts.ts';

/** Most common first. */
export const MATERIALS = ['metal', 'crystal', 'isotopes', 'plasma', 'antimatter'] as const;
export type MaterialId = (typeof MATERIALS)[number];
export type Stock = Record<MaterialId, number>;
export const MATERIAL_INFO: Record<MaterialId, { name: string; about: string }> = {
  metal: { name: 'Metal', about: 'For every hull and every part.' },
  crystal: { name: 'Crystal', about: 'For lasers, shields, boosters and large reactors.' },
  isotopes: { name: 'Isotopes', about: 'For homing missiles, torpedoes and heavy cannons.' },
  plasma: { name: 'Plasma', about: 'For pulsars, webs, acid, lightning, shield generators and strong torpedoes.' },
  antimatter: { name: 'Antimatter', about: 'For heavy rockets, antimatter torpedoes and antimatter reactors.' },
};
export const NOTHING: Stock = Object.freeze({ metal: 0, crystal: 0, isotopes: 0, plasma: 0, antimatter: 0 });
export const stock = (s: Partial<Stock>): Stock => ({ ...NOTHING, ...s });
export const plus = (a: Stock, b: Partial<Stock>, times = 1): Stock => Object.fromEntries(MATERIALS.map((m) => [m, a[m] + (b[m] ?? 0) * times])) as Stock;
/** What is still missing to pay for something; all zero when there is enough. */
export const missing = (have: Stock, price: Stock): Stock => Object.fromEntries(MATERIALS.map((m) => [m, Math.max(0, price[m] - have[m])])) as Stock;
export const covers = (have: Stock, price: Stock) => MATERIALS.every((m) => have[m] >= price[m]);
export const isNothing = (s: Stock) => MATERIALS.every((m) => !s[m]);

/** For parts of any size: per square covered. `large` comes on top per square, for blocks of 2x2 and more. */
type PerSquare = { each: Partial<Stock>; large?: Partial<Stock> };
/** A weapon costs this in its usual size, and more or less by the square in any other. */
type Whole = Partial<Stock>;
export const PRICES: Record<PartId, PerSquare | Whole> = {
  empty: {},
  reactor: { each: { metal: 2 }, large: { crystal: 0.5 } },
  tank: { each: { metal: 1 } },
  armour: { each: { metal: 3 } },
  speedEngine: { each: { metal: 2 }, large: { crystal: 0.5 } },
  turnEngine: { each: { metal: 2 } },
  titanEngine: { each: { metal: 3, crystal: 0.5 } },
  armouredTank: { each: { metal: 3 }, large: { crystal: 0.25 } },
  energyShield: { each: { metal: 2, crystal: 1 } },
  shieldGenerator: { each: { metal: 2, crystal: 0.5, plasma: 0.5 } },
  reactiveArmour: { each: { metal: 4, plasma: 1 } },
  antimatter: { metal: 20, crystal: 6, antimatter: 3 },
  // One small booster is a bargain, so only the large ones are rare.
  reloader: { each: { metal: 3, crystal: 1 }, large: { plasma: 0.5 } },
  amplifier: { each: { metal: 3, crystal: 1 }, large: { plasma: 0.5 } },
  rangeExtender: { each: { metal: 2.4, crystal: 0.8 } },
  aimingUnit: { each: { metal: 5 } },

  pulseSmall: { metal: 4 },
  pulseCannon: { metal: 14 },
  neutronShort: { metal: 16 },
  lightRocket: { metal: 10, isotopes: 2 },
  neutronLong: { metal: 18, crystal: 2 },
  laserCannon: { metal: 14, crystal: 4 },
  laserBeam: { metal: 16, crystal: 6 },
  shotgun: { metal: 26, isotopes: 8 },
  neutronLarge: { metal: 28, isotopes: 5 },
  missileVolley: { metal: 12, isotopes: 4 },
  missile: { metal: 14, crystal: 1, isotopes: 6 },
  lightning: { metal: 5, crystal: 2, plasma: 1 },
  smallWeb: { metal: 14, plasma: 2 },
  plasmaWeb: { metal: 18, plasma: 3 },
  acidRocket: { metal: 22, plasma: 4 },
  pulsar: { metal: 18, crystal: 2, plasma: 4 },
  weakPulsar: { metal: 12, plasma: 2 },
  heavyRocket: { metal: 18, isotopes: 6, antimatter: 2 },
  protonSmall: { metal: 10, isotopes: 1 },
  protonTwin: { metal: 18, isotopes: 5 },
  protonLong: { metal: 20, isotopes: 6, plasma: 1 },
  quantum: { metal: 26, crystal: 4, plasma: 5 },
  antimatterTorpedo: { metal: 40, plasma: 8, antimatter: 10 },
};
/** Metal for every square of hull. */
export const HULL_METAL = 0.5;
const isPerSquare = (p: PerSquare | Whole): p is PerSquare => 'each' in p;
const LARGE = 4;

/** What one block costs, in whole numbers. */
export function blockPrice(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): Stock {
  if (isEmpty(b)) return NOTHING;
  const id = partOf(b), p = PRICES[id], n = fieldsOf(b), [w, h] = partInfo(id).sizes[0];
  const raw = isPerSquare(p) ? plus(stock({}), p.each, n) : plus(stock({}), p, partInfo(id).weapon ? n / (w * h) : 1), all = isPerSquare(p) && n >= LARGE && p.large ? plus(raw, p.large, n) : raw;
  return Object.fromEntries(MATERIALS.map((m) => [m, Math.ceil(all[m] - 1e-9)])) as Stock;
}
/** What one copy of a ship costs to build. */
export function buildPrice(d: ShipDesign, mods?: Mods): Stock {
  const parts = d.blocks.reduce((n, b) => plus(n, blockPrice(b)), stock({})), area = d.hull.reduce((n, o) => n + polyArea(o.map(([x, y]) => ({ x, y }))), 0);
  return { ...parts, metal: Math.round((parts.metal + area * HULL_METAL) * effectsOf(d, mods).metal) };
}
/** Materials a part needs, in its usual or the given size. */
export const needsOf = (b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): MaterialId[] => { const p = blockPrice(b); return MATERIALS.filter((m) => p[m] > 0); };
