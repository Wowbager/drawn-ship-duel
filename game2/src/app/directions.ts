/** Five arrows to say where a weapon fires. The shipyard and the scan share them. */
import { DIRECTIONS, type Direction } from '../core/ship/aiming.ts';
import { h } from './ui.ts';

export const DIRECTION_NAMES: Record<Direction, string> = { left: 'Left', 'half-left': 'Half left', forward: 'Forward', 'half-right': 'Half right', right: 'Right' };
const arrow = (turn: number) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="rotate(${turn} 12 12)" d="M12 20V5M6 11l6-6 6 6"/></svg>`;

export const directionButtons = (now: Direction, choose: (d: Direction) => void) => h('div', { class: 'directions', role: 'group', 'aria-label': 'Where it fires' },
  DIRECTIONS.map((v) => h('button', { type: 'button', 'data-k': `to ${v.id}`, title: DIRECTION_NAMES[v.id], 'aria-label': DIRECTION_NAMES[v.id], 'aria-pressed': now === v.id, html: arrow(v.turn), onclick: () => choose(v.id) })));
