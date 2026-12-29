/** Which squared paper the player draws on. On small squares a square of the ship is 2 by 2 printed ones, and every size in the help is given in squares of the paper, so that nobody has to work anything out. */
import type { Store } from '../../store/types.ts';
import { h } from '../../ui.ts';

export const PAPERS = ['small', 'large'] as const;
export type Paper = (typeof PAPERS)[number];
type Memory = Pick<Store, 'recall' | 'remember'>;
const KEY = 'draw:paper';

/** Null until the player has said. */
export const paperOf = (s: Pick<Store, 'recall'>): Paper | null => PAPERS.find((p) => p === s.recall(KEY)) ?? null;
export const keepPaper = (s: Memory, p: Paper) => s.remember(KEY, p);
/** Printed squares along one square of the ship. */
export type Per = 1 | 2;
export const per = (p: Paper | null): Per => (p === 'small' ? 2 : 1);
export const perSquare = (s: Pick<Store, 'recall'>): Per => per(paperOf(s));

/** What to do about the size of the squares after a scan: nothing, read it again in the other size, or ask. */
export function sizeAfter(paper: Paper | null, read: { scale?: Per; maybe?: boolean }): 'fine' | 'reread' | 'ask' {
  const want = per(paper), is = read.scale ?? 1;
  if (!paper) return read.maybe ? 'ask' : 'fine';
  if (want === is) return 'fine';
  // Where both sizes make sense, the player's word decides. Where the scanner is sure of the other one, something is odd, for example one box beside the double squares.
  return read.maybe ? 'reread' : 'ask';
}

/** "2 × 4", always wide × high. */
export const across = (w: number, tall: number, n: Per) => `${w * n}\u00a0×\u00a0${tall * n}`;
export const wideHigh = (w: number, tall: number, n: Per) => `${w * n} wide, ${tall * n} high`;

/** Small switch for the pages that give sizes. */
export const paperSwitch = (s: Memory, changed: () => void) => {
  const now = paperOf(s) ?? 'large';
  return h('div', { class: 'tabs', role: 'group', 'aria-label': 'Your paper' }, ([['small', 'Normal paper'], ['large', 'Printed paper']] as const).map(([p, label]) =>
    h('button', { type: 'button', 'data-k': `paper-${p}`, 'aria-pressed': p === now, onclick: () => { keepPaper(s, p); changed(); } }, label)));
};
