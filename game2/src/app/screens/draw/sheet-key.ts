/** What the printed sheet says below its squares, from what the player owns at this moment. */
import { bestIdeas, listsFor, type Drawable, type Idea, type Piece } from '../../../core/economy/ideas.ts';
import type { Means } from '../../../core/economy/yard.ts';
import { CLASSES, FIELD_POINTS, type ShipClass } from '../../../core/ship/classes.ts';
import { APART, LEVELS, MODIFIERS, modsFor, type Source } from '../../../core/ship/modifiers.ts';
import { inWords } from '../../materials.ts';

export type SheetShip = { name: string; note: string; pieces: readonly Piece[] };
export type SheetMod = { source: Source; how: string; gives: string };
export type SheetClass = { name: string; open: boolean; lines: readonly string[] };
export type Key = { parts: readonly Pick<Drawable, 'symbol' | 'sizes' | 'most'>[]; title: string; ships: readonly SheetShip[]; mods: readonly SheetMod[]; classes: readonly SheetClass[]; /** The small print. */ foot: string };

const SHIPS = 3;
/** Level 1 of each. The numbers come from the rules, so they can't go stale. */
const HOW: Record<Source, string> = {
  apart: `${APART} or more guns and engines, ${LEVELS.apart[0]} square apart`, arms: `Tanks at the ends of ${LEVELS.arms[0]} or more arms`,
  space: `${Math.round(LEVELS.space[0] * 100)}% more hull than the boxes need`, mixed: 'Many small boxes, all kinds mixed',
};
/** The biggest box of a scout is a strip, so nothing in it can be mixed up. */
const canMix = (c: ShipClass) => Math.max(c.largest.engine, c.largest.energy, c.largest.defence) >= 4;

/** `list`: the boxes the player chose to draw; then only these are shown. `m` is null where everything is free. */
export function sheetKey(parts: Key['parts'], m: Means | null, list?: { name: string; pieces: readonly Piece[] }): Key {
  const open = CLASSES.filter((c) => !m || m.classes.includes(c.id)), best = m && bestIdeas(m);
  const ship = (i: Idea, c: ShipClass): SheetShip => ({ name: `${i.sheet.name}, ${c.name.toLowerCase()}`, note: m ? inWords(i.price) : `${i.points} points`, pieces: i.pieces });
  const later = open[open.length - 1];
  const ships = list ? [{ name: list.name, note: '', pieces: list.pieces }]
    : !m ? CLASSES.map((c) => ship(listsFor(c.id, null)[0], c))
    : best ? best.list.slice(0, SHIPS).map((i) => ship(i, CLASSES.find((c) => c.id === best.classId)!))
    : listsFor(later.id, m).slice(0, SHIPS).map((i) => ship(i, later));
  return {
    parts, ships, title: list ? 'Your list' : !m ? 'Ships to try' : best ? 'Ships you can build now' : 'Ships to save up for',
    mods: (['apart', 'arms', 'space', 'mixed'] as const).filter((s) => s !== 'mixed' || open.some(canMix)).map((source) => ({ source, how: HOW[source], gives: modsFor(source).map((id) => MODIFIERS[id].name).join(' or ') })),
    classes: CLASSES.map((c) => { const { weapon, engine, energy, defence } = c.largest, power = Math.max(engine, energy); return { name: c.name, open: open.includes(c), lines: open.includes(c) ? [`${c.points} points`, 'Largest boxes, in squares:', `gun ${weapon}, energy ${power}, armour ${defence}`] : ['Later in the campaign'] }; }),
    foot: `Sizes are wide × high, in squares. A square of gun or armour is ${FIELD_POINTS.weapon} points, of engine or energy ${FIELD_POINTS.engine}.${m && !list ? ` Printed when you had ${inWords(m.bank)}.` : ''}`,
  };
}
