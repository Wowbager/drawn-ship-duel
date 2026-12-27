/** What players read for the four field types. */
import type { FieldType } from '../core/ship/classes.ts';

export const FIELD_NAMES: Record<FieldType, string> = { weapon: 'Weapons', engine: 'Engines', energy: 'Energy', defence: 'Armour' };
