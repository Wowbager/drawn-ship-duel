/**
 * Ship classes. A class is a limit on points and on the size of single blocks, and every ship of a class costs the same fleet points.
 * Points come from the fields alone: how many squares each field type covers. Which weapon stands on a weapon field doesn't matter,
 * so that a better weapon of the same size never changes a fleet.
 */
import { isEmpty, remembered, type Block, type ShipDesign } from './design.ts';
import { fieldsOf, partInfo, partOf, type PartId } from './parts.ts';

export const FIELD_TYPES = ['weapon', 'engine', 'energy', 'defence'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export type Fields = Record<FieldType, number>;

/** As in Event Horizon: boosters and shield generators stand on energy fields, armoured tanks and energy shields on defence fields. A plain tank fits anywhere there; here it counts as energy. Aiming units stand on weapon fields. */
const ENERGY: ReadonlySet<PartId> = new Set(['shieldGenerator']), DEFENCE: ReadonlySet<PartId> = new Set(['armouredTank']), WEAPON: ReadonlySet<PartId> = new Set(['aimingUnit']);
export function fieldType(b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): FieldType {
  const id = partOf(b);
  if (ENERGY.has(id)) return 'energy';
  if (DEFENCE.has(id)) return 'defence';
  if (WEAPON.has(id)) return 'weapon';
  switch (partInfo(id).group) {
    case 'weapons': return 'weapon';
    case 'engines': return 'engine';
    case 'armour': case 'shield': return 'defence';
    default: return 'energy';
  }
}
export const countFields = remembered((d: ShipDesign): Fields => {
  const out: Fields = { weapon: 0, engine: 0, energy: 0, defence: 0 };
  for (const b of d.blocks) if (!isEmpty(b)) out[fieldType(b)] += fieldsOf(b);
  return out;
});

/**
 * Points per field. Found with about 350,000 computer fights and repeatable with `npm run balance:classes`. With these, very different mixes that use up
 * a class limit are about equally strong. With every field at 1, or weapons 2 and engines 1.5, well armoured ships win far too often.
 */
export const FIELD_POINTS: Fields = { weapon: 3, engine: 1, energy: 1, defence: 3 };
export const pointsOf = (f: Fields): number => FIELD_TYPES.reduce((n, t) => n + f[t] * FIELD_POINTS[t], 0);
/** What one box takes of the points. */
export const pointsOfBox = (b: Pick<Block, 'symbol' | 'w' | 'h' | 'weak'>): number => (isEmpty(b) ? 0 : fieldsOf(b) * FIELD_POINTS[fieldType(b)]);
export const classPoints = (d: ShipDesign): number => pointsOf(countFields(d));

export type ClassId = 'scout' | 'frigate' | 'cruiser';
export type ShipClass = {
  id: ClassId; name: string;
  /** Most points a ship of this class can have. */
  points: number;
  /** Largest single block of each field type, in fields. */
  largest: Fields;
  /** What any ship of this class costs in a fleet. Three scouts are about as strong as one frigate, and a little over three frigates as one cruiser. */
  fleet: number;
};
/** Smallest first. Larger classes come once these three feel right. */
export const CLASSES: readonly ShipClass[] = [
  { id: 'scout', name: 'Scout', points: 28, largest: { weapon: 2, engine: 2, energy: 2, defence: 1 }, fleet: 1 },
  { id: 'frigate', name: 'Frigate', points: 70, largest: { weapon: 4, engine: 4, energy: 4, defence: 4 }, fleet: 3 },
  { id: 'cruiser', name: 'Cruiser', points: 190, largest: { weapon: 8, engine: 9, energy: 9, defence: 9 }, fleet: 10 },
];

/** What keeps a ship out of a class: points over the limit, and blocks that are too large. */
export function classFit(d: ShipDesign, c: ShipClass): { fits: boolean; over: number; tooLarge: Block[] } {
  const over = Math.max(0, classPoints(d) - c.points), tooLarge = d.blocks.filter((b) => !isEmpty(b) && fieldsOf(b) > c.largest[fieldType(b)]);
  return { fits: !over && !tooLarge.length, over, tooLarge };
}
export const classRank = (id: ClassId) => CLASSES.findIndex((c) => c.id === id);
export const shipClass = (id: ClassId) => CLASSES[classRank(id)];
/** The smallest class a ship fits, or null when it is too much for all of them. */
export const classOf = (d: ShipDesign): ShipClass | null => CLASSES.find((c) => classFit(d, c).fits) ?? null;
