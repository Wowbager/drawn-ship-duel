/** The campaign: five stars, what winning them brings, and what a fleet may cost. Everything follows from the list of stars won. */
import type { Entrant, MetalId } from '../battle/types.ts';
import { ENEMIES, type EnemyId } from '../content/index.ts';
import { PART_IDS, partInfo, type FamilyId, type PartId } from '../ship/parts.ts';

export { cost } from './price.ts';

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
export const START_POINTS = 22;
export const STARS: Star[] = [
  { id: 'dot', name: 'First Dot', faction: 'Compass Order', about: 'Three small pulsar ships. Stay outside their bubbles and shoot when the bubbles are down.', after: [], enemies: ['dot', 'dot', 'dot'], points: 22, teaches: 'waves', x: 11, y: 56 },
  { id: 'arc', name: 'Arc Station', faction: 'Compass Order', about: 'Two round ships that throw acid, and a small one with a pulsar. Acid eats armour, so keep moving out of the clouds.', after: ['dot'], enemies: ['compass', 'compass', 'dot'], points: 18, teaches: 'shields', x: 37, y: 24 },
  { id: 'edge', name: 'Straightedge', faction: 'Ruler Guard', about: 'Thin rocket ships with laser ships beside them. Their rockets follow you.', after: ['dot'], enemies: ['setSquare', 'setSquare', 'pencil', 'pencil', 'pencil'], points: 18, teaches: 'light', x: 40, y: 77 },
  { id: 'crossing', name: 'The Crossing', faction: 'Both factions', about: 'The Order and the Guard hold this one together. A shielded ship throws plasma webs. They slow you down, so keep out of them.', after: ['arc', 'edge'], enemies: ['protractor', 'compass', 'setSquare', 'setSquare', 'pencil', 'pencil'], points: 46, teaches: 'boosters', x: 65, y: 46 },
  { id: 'ruler', name: 'Long Ruler', faction: 'Both factions', about: 'The largest ships on the sheet, two of each, with an escort.', after: ['crossing'], enemies: ['longRuler', 'longRuler', 'protractor', 'protractor', 'setSquare', 'pencil', 'pencil'], points: 0, x: 89, y: 60 },
];

/** `won` comes from storage, so it may hold anything; unknown ids count for nothing. */
type Won = readonly string[];
export const isOpen = (star: Star, won: Won) => !star.after.length || star.after.some((id) => won.includes(id));
export const fleetPoints = (won: Won) => STARS.reduce((n, s) => n + (won.includes(s.id) ? s.points : 0), START_POINTS);
export const learned = (won: Won): Set<FamilyId> => new Set(STARS.flatMap((s) => (s.teaches && won.includes(s.id) ? [s.teaches] : [])));
/** Parts that are only dead weight until their family is learned. */
export const asleepParts = (known: ReadonlySet<FamilyId>): Set<PartId> => new Set(PART_IDS.filter((id) => { const f = partInfo(id).family; return f && !known.has(f); }));

/** The Compass Order builds in violet, the Ruler Guard in rust. The player's ships are blue. */
export const METALS: Record<EnemyId, MetalId> = { dot: 'violet', compass: 'violet', protractor: 'violet', pencil: 'rust', setSquare: 'rust', longRuler: 'rust' };
export const enemyFleet = (star: Star): Entrant[] => star.enemies.map((id) => ({ design: ENEMIES[id], metal: METALS[id] }));
