/** Everything worth telling the player about the ship, worst first. Only an error keeps a ship from flying. */
import { locked, type Unlocks } from '../../../core/economy/yard.ts';
import { MATERIAL_INFO } from '../../../core/economy/materials.ts';
import { CLASSES, classFit, classOf, type ShipClass } from '../../../core/ship/classes.ts';
import type { Block, ShipDesign } from '../../../core/ship/design.ts';
import { levels, modOf, type Mods } from '../../../core/ship/modifiers.ts';
import { problems } from '../../../core/ship/problems.ts';
import { howToUnlock, teacherOf } from '../../campaign/yard.ts';
import { plural } from '../../ui.ts';
import { culprits } from './class.ts';

const ORDER = ['error', 'locked', 'warning', 'hint'] as const;
export type Level = (typeof ORDER)[number];
export type Issue = { level: Level; text: string; /** The fields it is about, marked on the ship. */ blocks: Block[]; /** The tab that helps. */ tab?: 'mods' };
/** What the player has unlocked, or null where parts cost nothing. */
export type Unlocked = Unlocks | null;

const list = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
/** A ship that is only just too much for a class can go back into it, which is quicker than learning the next one. */
function tooMuch(d: ShipDesign, c: ShipClass): string | null {
  const { over, tooLarge } = classFit(d, c), teacher = teacherOf(CLASSES[CLASSES.indexOf(c) + 1]?.id ?? c.id), name = c.name.toLowerCase();
  if (tooLarge.length || !over || over > c.points / 2) return null;
  return `${plural(over, 'point')} too many for a ${name}. Take something out${teacher ? `, or win ${teacher.name} to build larger ships` : ''}.`;
}
export function issuesOf(d: ShipDesign, o: { unlocked: Unlocked; mods: Mods }): Issue[] {
  const out: Issue[] = [...problems(d)], say = (level: Level, text: string, blocks: Block[] = [], tab?: 'mods') => out.push({ level, text, blocks, ...(tab && { tab }) });
  if (o.unlocked) {
    const { found, classes } = o.unlocked, c = classOf(d), most = CLASSES.filter((k) => classes.includes(k.id)).at(-1) ?? CLASSES[0];
    // Far over the limit the marks would cover half the ship and say nothing.
    const few = (b: Block[]) => (b.length <= 4 ? b : []);
    if (!c) say('locked', 'It is too big for every class, so it can’t be built.', few(culprits(d, CLASSES[CLASSES.length - 1])));
    else { const how = howToUnlock(c.id, classes); if (how) say('locked', tooMuch(d, most) ?? `This is a ${c.name.toLowerCase()}. ${how}`, few(culprits(d, most))); }
    const no = locked(d, found);
    if (no.blocks.length) say('locked', `It needs ${list(no.needs.map((m) => MATERIAL_INFO[m].name.toLowerCase()))}, which you haven’t found yet.`, no.blocks);
  }
  if (!modOf(d, o.mods) && Object.values(levels(d)).some(Boolean)) say('hint', 'You can choose a modifier.', [], 'mods');
  return out.sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
}
