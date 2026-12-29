/** The glass in front of the game remembers what hit the player: every half of the armour that is lost leaves a mark, and the older ones fade a little. */
import type { BattleState } from '../../core/battle/types.ts';
import type { Store } from '../store/types.ts';
import { h } from '../ui.ts';
import { drawMark } from './draw.ts';
import { add, FADE_WEAR, Hits, readMarks, type Mark } from './marks.ts';

/** Not 'glass': that holds marks from when nearly every hit left one, and they would now stay for ages. */
const KEY = 'glass.marks';
const el = h('div', { class: 'glass', 'aria-hidden': true }), hits = new Hits(), pictures = new Map<Mark['seed'], HTMLCanvasElement>();
let marks: Mark[] = [], wear = 1, changed = false;

function show() {
  // The scratches it came with are a picture of their own (base.css).
  document.documentElement.style.setProperty('--wear', wear.toFixed(3));
  for (const [seed, c] of pictures) if (!marks.some((m) => m.seed === seed)) { c.remove(); pictures.delete(seed); }
  for (const m of marks) {
    let c = pictures.get(m.seed);
    if (!c) {
      const size = Math.round(Math.max(110, m.size * Math.min(innerWidth, innerHeight)));
      c = drawMark(m.by, size, m.seed);
      c.style.cssText = `left:${m.x * 100}%;top:${m.y * 100}%;width:${size}px;height:${size}px`;
      pictures.set(m.seed, c); el.append(c);
    }
    c.style.opacity = m.strength.toFixed(3);
  }
}

/** Puts up the glass with the marks from last time. */
export function hangGlass(store: Pick<Store, 'recall'>) {
  ({ wear, marks } = readMarks(store.recall(KEY)));
  document.body.append(el); show();
}
export const freshFight = () => hits.start();
/** Call after every step of a fight. */
export function markGlass(state: BattleState, mine: number | null) {
  const fresh = hits.step(state, mine, Math.random);
  if (!fresh.length) return;
  for (const m of fresh) { marks = add(marks, m); wear *= FADE_WEAR; }
  changed = true;
  show();
}
/** After a fight, not after every hit. */
export function keepGlass(store: Pick<Store, 'remember'>) { if (changed) store.remember(KEY, { wear, marks }); changed = false; }
