/** The star map: five pen stars joined by dotted ways. */
import { isOpen, STARS, type Star, type StarId } from '../../../core/campaign/rules.ts';
import { h } from '../../ui.ts';

const at = (id: StarId) => STARS.find((s) => s.id === id)!;
/** A five-pointed star in one pen stroke, each a bit different. */
export function starPath(k: number): string {
  const tip = (i: number) => { const t = (i * 4 * Math.PI) / 5 - Math.PI / 2 + Math.sin(k * 5 + i) * 0.07, r = 42 + Math.cos(k * 3 + i * 2) * 4; return `${(50 + Math.cos(t) * r).toFixed(1)} ${(52 + Math.sin(t) * r).toFixed(1)}`; };
  return `M${[0, 1, 2, 3, 4, 0].map(tip).join('L')}`;
}
export function ways(won: readonly string[]): string {
  return STARS.flatMap((s) => s.after.map((id) => {
    const a = at(id), bend = (a.y + s.y) / 2 + (s.y > a.y ? 7 : -7);
    return `<path class="way${won.includes(id) ? ' done' : ''}" d="M${a.x} ${a.y}Q${(a.x + s.x) / 2} ${bend} ${s.x} ${s.y}"/>`;
  })).join('');
}
/** Construction lines of the two factions: compass circles above, a ruler's edge below. */
const RULER = `<path class="guard" d="M20 95 78 89M20 95l.4 4M78 89l.4 4${Array.from({ length: 19 }, (_, i) => `M${23 + i * 3} ${(94.7 - i * 0.31).toFixed(2)}l.${i % 5 ? 2 : 3} ${i % 5 ? 2 : 3.4}`).join('')}"/>`;
const CIRCLES: [StarId, number][] = [['dot', 150], ['arc', 150], ['arc', 214]];

export function starMap(won: readonly string[], picked: Star, pick: (s: Star) => void): HTMLElement {
  return h('div', { class: 'map', role: 'group', 'aria-label': 'Stars' },
    CIRCLES.map(([id, size]) => h('i', { class: 'order', style: { left: `${at(id).x}%`, top: `${at(id).y}%`, width: `${size}px` } })),
    h('div', { class: 'lines', html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${RULER}${ways(won)}</svg>` }),
    STARS.map((s, k) => {
      const done = won.includes(s.id), open = isOpen(s, won);
      return h('button', { type: 'button', class: `star ${done ? 'won' : open ? 'open' : 'shut'}`, 'data-star': s.id, 'aria-pressed': s === picked, style: { left: `${s.x}%`, top: `${s.y}%` }, onclick: () => pick(s) },
        h('span', { class: 'shape', html: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${starPath(k)}"/></svg>` }),
        h('span', { class: 'name' }, s.name), h('small', null, done ? 'Won' : open ? 'Open' : 'Locked'));
    }));
}
