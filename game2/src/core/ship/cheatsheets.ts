/**
 * Cheat sheets: field counts that use up the points of a class well. They come from the same computer fights as the points
 * (`npm run balance:classes`): ships built this way won about equally often. A sheet says how many fields, never which parts.
 */
import { countFields, FIELD_TYPES, type ClassId, type Fields, type FieldType } from './classes.ts';
import type { ShipDesign } from './design.ts';

export type CheatSheet = { id: 'gunship' | 'raider' | 'tank' | 'runner' | 'all-round'; name: string; about: string; fields: Fields };
type Counts = [weapon: number, engine: number, energy: number, defence: number];
const sheet = (id: CheatSheet['id'], name: string, about: string, [weapon, engine, energy, defence]: Counts): CheatSheet => ({ id, name, about, fields: { weapon, engine, energy, defence } });
const gunship = (n: Counts) => sheet('gunship', 'Gunship', 'Many weapons and the energy to keep them firing.', n);
const raider = (n: Counts) => sheet('raider', 'Raider', 'Fast and well armed, but it can’t take many hits.', n);
const tank = (n: Counts) => sheet('tank', 'Heavy', 'Few weapons behind a lot of armour or shields.', n);
const allRound = (n: Counts) => sheet('all-round', 'All-round', 'Some of everything. Good when you don’t know what is coming.', n);

export const CHEAT_SHEETS: Record<ClassId, readonly CheatSheet[]> = {
  scout: [gunship([4, 2, 8, 2]), raider([4, 4, 6, 2]), tank([2, 2, 8, 4]), sheet('runner', 'Runner', 'One gun, and the engines to choose the distance.', [2, 4, 9, 3])],
  frigate: [gunship([10, 6, 16, 6]), raider([10, 12, 16, 4]), tank([6, 6, 10, 12]), allRound([8, 8, 14, 8])],
  cruiser: [gunship([28, 16, 48, 14]), raider([30, 32, 44, 8]), tank([16, 16, 36, 30]), allRound([22, 22, 42, 20])],
};

/** `more` is how many fields are missing; below zero there are too many. */
export type SheetRow = { type: FieldType; have: number; want: number; more: number };
export function compareSheet(d: ShipDesign, s: CheatSheet): SheetRow[] {
  const have = countFields(d);
  return FIELD_TYPES.map((type) => ({ type, have: have[type], want: s.fields[type], more: s.fields[type] - have[type] }));
}
