import type { Block, BlockType, ShipDesign } from '../sim/design.ts';
import { polyArea } from '../sim/geometry.ts';
import { ENEMIES, type EnemyId } from './enemies.ts';

/** Symbols are learned in families. Anything that isn't in a family is known from the start. */
export type FamilyId = 'waves' | 'shields' | 'light' | 'boosters';
export const FAMILIES: Record<FamilyId, { name: string; about: string; types: BlockType[]; /** Drawn as the family's icon. */ icon: [BlockType, number, number] }> = {
  waves: { name: 'S', about: 'pulsars, acid rockets and plasma webs', types: ['pulsar', 'acid', 'plasmaWeb'], icon: ['pulsar', 2, 2] },
  shields: { name: 'Shields', about: 'energy shields, reactive armour and shield generators', types: ['energyShield', 'reactiveArmour', 'shieldGenerator'], icon: ['energyShield', 2, 2] },
  light: { name: 'L', about: 'lasers and lightning', types: ['laser', 'beam', 'lightning'], icon: ['beam', 2, 2] },
  boosters: { name: 'Boosters', about: 'reloaders, more damage, more range and antimatter reactors', types: ['reloader', 'amplifier', 'rangeExtender', 'antimatter'], icon: ['amplifier', 2, 2] },
};
const FAMILY_OF = new Map(Object.entries(FAMILIES).flatMap(([id, f]) => f.types.map((t) => [t, id as FamilyId] as const)));

export type StarId = 'dot' | 'arc' | 'edge' | 'crossing' | 'ruler';
export type Star = {
  id: StarId; name: string; faction: string; about: string;
  /** Any one of these must be won first. */
  after: StarId[];
  enemies: EnemyId[];
  /** Fleet points gained by winning. */
  points: number;
  teaches?: FamilyId;
  /** Place on the map, in percent. */
  x: number; y: number;
};
export const START_POINTS = 12;
export const STARS: Star[] = [
  { id: 'dot', name: 'First Dot', faction: 'Compass Order', about: 'Three small pulsar ships. Stay outside their bubbles and shoot when the bubbles are down.', after: [], enemies: ['dot', 'dot', 'dot'], points: 8, teaches: 'waves', x: 11, y: 56 },
  { id: 'arc', name: 'Arc Station', faction: 'Compass Order', about: 'A shielded ship that throws plasma webs, and a round one that throws acid. A web slows you down, so keep out of it.', after: ['dot'], enemies: ['protractor', 'compass', 'dot'], points: 11, teaches: 'shields', x: 37, y: 24 },
  { id: 'edge', name: 'Straightedge', faction: 'Ruler Guard', about: 'Thin rocket ships with laser ships beside them. Their rockets follow you.', after: ['dot'], enemies: ['setSquare', 'setSquare', 'pencil', 'pencil'], points: 11, teaches: 'light', x: 40, y: 77 },
  { id: 'crossing', name: 'The Crossing', faction: 'Both factions', about: 'The Order and the Guard hold this one together.', after: ['arc', 'edge'], enemies: ['protractor', 'compass', 'setSquare', 'setSquare', 'setSquare', 'pencil', 'pencil'], points: 20, teaches: 'boosters', x: 65, y: 46 },
  { id: 'ruler', name: 'Long Ruler', faction: 'Both factions', about: 'The largest ships on the sheet, two of each, with an escort.', after: ['crossing'], enemies: ['longRuler', 'longRuler', 'protractor', 'protractor', 'setSquare', 'pencil', 'pencil'], points: 0, x: 89, y: 60 },
];

/** Everything else follows from the list of stars that have been won. */
export const isOpen = (star: Star, won: StarId[]) => !star.after.length || star.after.some((id) => won.includes(id));
export const fleetPoints = (won: StarId[]) => STARS.reduce((n, s) => n + (won.includes(s.id) ? s.points : 0), START_POINTS);
export const learned = (won: StarId[]) => new Set(STARS.flatMap((s) => (s.teaches && won.includes(s.id) ? [s.teaches] : [])));

/** What a ship costs to bring. It rises faster than size, because in test fights one big ship beat small ones of the same total size. Ship 1 costs 10. */
export const COST = { squares: 147, points: 10, power: 1.23 };
export function cost(d: ShipDesign): number {
  const squares = d.hull.reduce((n, p) => n + polyArea(p.map(([x, y]) => ({ x, y }))), 0);
  return Math.max(1, Math.round(COST.points * (squares / COST.squares) ** COST.power));
}

export const familyOf = (b: Block) => FAMILY_OF.get(b.type);
/** The ship as it flies now: blocks with symbols that aren't learned yet are dead weight. */
export function asKnown(d: ShipDesign, known: Set<FamilyId>): ShipDesign {
  return { ...d, blocks: d.blocks.map(({ asleep: _, ...b }) => { const f = familyOf(b); return f && !known.has(f) ? { ...b, asleep: true } : b; }) };
}
/** How many blocks of this ship a family would wake. */
export const wakes = (d: ShipDesign, family: FamilyId) => d.blocks.filter((b) => familyOf(b) === family).length;

export const enemyFleet = (star: Star): ShipDesign[] => star.enemies.map((id) => ENEMIES[id]);
