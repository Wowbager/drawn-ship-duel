/** Words of advice: how a ship earns the next level, what to aim for, what building it costs. No DOM, so it can be tested. */
import { CHEAT_SHEETS, compareSheet, type CheatSheet } from '../../../core/ship/cheatsheets.ts';
import { armsOf, type Missing } from '../../../core/ship/arms.ts';
import { classOf, type ClassId } from '../../../core/ship/classes.ts';
import { cellsOf, type ShipDesign } from '../../../core/ship/design.ts';
import { APART, apart, LEVELS, levels, SOURCES as IDS, unusedHull, type Source } from '../../../core/ship/modifiers.ts';
import { SOURCE_NAMES } from '../../ships/words.ts';
import { plural } from '../../ui.ts';

export const SOURCES: readonly { id: Source; name: string }[] = IDS.map((id) => ({ id, name: SOURCE_NAMES[id] }));

/** Squares of unused hull still missing for the next level, or null at the top. */
export function hullToGo(d: ShipDesign): number | null {
  const used = d.blocks.reduce((n, b) => n + cellsOf(b).length, 0), next = LEVELS.space[levels(d).space];
  return next === undefined ? null : Math.max(1, Math.ceil(next * used - unusedHull(d)));
}
/** What keeps the ship from having more arms. The tanks that come closest to being one are worth a word. */
function armsToGo(d: ShipDesign, want: number, level: number): string {
  const { count, far, middle, groups } = armsOf(d), first = (m: Missing) => groups.filter((g) => g.missing === m).sort((a, b) => b.far - a.far)[0], near = first('near');
  if (!middle) return 'It takes at least one reactor, and tanks.';
  const why = first('closed') ? 'Two of them need open space in between.' : first('beside') ? 'Two of them point almost the same way.' : first('few') ? 'One of them has too few tanks.'
    : near && Number.isFinite(near.far) ? `Tanks count from ${far} squares away, along the hull. The next ones are at ${Math.floor(near.far * 10) / 10}.` : `Tanks count from ${far} squares away, along the hull.`;
  return `${count ? `${plural(count, 'arm')} so far, ` : ''}${count ? want : `${want} arms`} for level ${level}. ${why}`;
}
export function howToEarn(d: ShipDesign, source: Source): string {
  const now = levels(d)[source], top = now >= LEVELS.most, end = 'This is as far as it goes.';
  if (source === 'space') return `Hull without fields. ${top ? end : `${plural(hullToGo(d)!, 'more square')} for level ${now + 1}.`}`;
  if (source === 'apart') {
    const gap = apart(d), next = `at least ${plural(LEVELS.apart[now] ?? 0, 'free square')} between them`;
    return `Weapons and engines far from each other. ${gap === null ? `It takes ${APART} of them or more.` : top ? end : `Leave ${next} for level ${now + 1}.`}`;
  }
  if (source === 'arms') return `Tanks at the ends of separate arms, far from the reactors. ${top ? end : armsToGo(d, LEVELS.arms[now], now + 1)}`;
  if (classOf(d)?.id === 'scout') return 'Scouts only use small parts, so they can’t earn this.';
  return `Earned by mixing small energy, engine and armour fields. ${top ? end : `Mix them ${now ? 'even more' : 'more'} for level ${now + 1}.`}`;
}

/** The sheet the ship is closest to, until the player picks one. */
export function nearestSheet(d: ShipDesign, c: ClassId): CheatSheet {
  const far = (s: CheatSheet) => compareSheet(d, s).reduce((n, r) => n + Math.abs(r.more) / Math.max(1, r.want), 0);
  return CHEAT_SHEETS[c].reduce((best, s) => (far(s) < far(best) ? s : best));
}

/** What the button that builds says. `cost` and `back` are in words, or empty for nothing; `copies` is how many ships change together. */
export function buildWords(cost: string, back: string, copies: number): string {
  const what = copies > 1 ? `Rebuild all ${copies}` : 'Build';
  return cost ? `${what} for ${cost}` : back ? `${what}, ${back} back` : `${what}, costs nothing`;
}
