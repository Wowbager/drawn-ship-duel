/** The list of boxes the player is drawing from. It is remembered until its ship is finished, and the finished drawing is compared with it. */
import { basicMissing, lacking, listsFor, type Idea } from '../../../core/economy/ideas.ts';
import type { ClassId } from '../../../core/ship/classes.ts';
import type { Block } from '../../../core/ship/design.ts';
import type { Store } from '../../store/types.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';
import type { Given } from './means.ts';
import { keepPaper } from './paper-kind.ts';

/** `done` are the rows that were ticked off. */
export type Chosen = Pick<Idea, 'pieces' | 'price' | 'points'> & { classId: ClassId; sheetId: string; name: string; done: number[] };
type Memory = Pick<Store, 'recall' | 'remember'>;
const KEY = 'draw:list';

export const chosen = (s: Memory): Chosen | null => s.recall<Chosen | null>(KEY) ?? null;
export const keepList = (s: Memory, c: Chosen | null) => s.remember(KEY, c);
export const asChosen = (classId: ClassId, i: Idea): Chosen => ({ classId, sheetId: i.sheet.id, name: i.sheet.name, pieces: i.pieces, price: i.price, points: i.points, done: [] });
/** A phone goes on with the paper and the list from the computer, and keeps its ticks when the page is loaded again. */
export function takeOver(s: Memory, g: Given) {
  if (g.paper) keepPaper(s, g.paper);
  const { pick } = g, now = chosen(s);
  if (!pick || (now && now.classId === pick.classId && now.sheetId === pick.sheetId)) return;
  const i = listsFor(pick.classId, g.means).find((l) => l.sheet.id === pick.sheetId);
  if (i) keepList(s, asChosen(pick.classId, i));
}

const BASIC = {
  weapon: 'It has no weapon yet.', engine: 'It has no engine yet, so it can only drift.', reactor: 'It has no reactor yet, so its energy never comes back.', tank: 'It has no tank yet, so it can hardly fire.',
};
/** One thing to know about a drawing that has been read, or null. It only advises. */
export function advice(blocks: readonly Block[], list: Chosen | null): { text: string; list: boolean } | null {
  const basic = blocks.length ? basicMissing(blocks) : null;
  if (basic) return { text: `${BASIC[basic]} Draw one and take a new photo, or go on without it.`, list: false };
  const less = list && blocks.length ? lacking(blocks, list.pieces) : [];
  return less.length ? { text: `Still on your list for a ${list!.name}: ${less.map((l) => `${l.n} × ${SYMBOL_NAMES[l.symbol]}`).join(', ')}.`, list: true } : null;
}
