/**
 * The frame of every screen: at the top one step back, the title, Report a bug, Help and Settings; at the bottom the places, and nothing else. What belongs to the screen itself goes into its windows.
 * Nothing but this file may make these bars. Screens of the game use it through game-frame.ts, the scanner page directly.
 */
import type { Stop } from './navigation.ts';
import { h, type Child } from './ui.ts';

export type Up = { label: string; go: () => void };
export type Top = { title: string; /** One step back, by the name of where it leads. */ up: Up | null; report?: () => void; help?: () => void; settings?: () => void };

const ICONS = {
  back: 'M15 5L8 12L15 19',
  help: 'M8 9A4 4 0 1 1 13 12.5C12 13 12 14 12 15M12 19h.01',
  report: 'M8 10A4 4 0 0 1 16 10V15A4 4 0 0 1 8 15ZM8 12.5H3M21 12.5H16M8 9L4 6M16 9L20 6M8 16L4 19.5M16 16L20 19.5M12 11V19',
  settings: 'M4 7H9M15 7H20M12 4.5V9.5M4 17H13M19 17H20M16 14.5V19.5',
};
const icon = (name: keyof typeof ICONS) => h('span', { class: 'icon', 'aria-hidden': true, html: `<svg viewBox="0 0 24 24" stroke-width="2.4"><path d="${ICONS[name]}"/></svg>` });

export function topBar(o: Top) {
  const title = h('h1', null, o.title), tool = (name: 'report' | 'help' | 'settings', label: string, act?: () => void) => act && h('button', { type: 'button', class: 'button tool-of-all', 'aria-label': label, onclick: act }, icon(name), h('span', { class: 'word' }, label));
  const left = h('div', { class: 'back-to' });
  function setUp(up: Up | null) { left.hidden = !up; left.replaceChildren(...(up ? [h('button', { type: 'button', class: 'button', 'aria-label': `Back to ${up.label}`, onclick: up.go }, icon('back'), h('span', null, up.label))] : [])); }
  setUp(o.up);
  const el = h('header', { class: 'top' }, left, title, h('div', { class: 'always' }, tool('report', 'Report a bug', o.report), tool('help', 'Help', o.help), tool('settings', 'Settings', o.settings)));
  return { el, setUp, setTitle: (t: string) => { title.textContent = t; } };
}
/** Takes places and nothing else, on purpose. */
export const placesBar = (name: string, list: readonly Stop[], lit: Stop['screen'], go: (to: Stop['screen']) => void): HTMLElement =>
  h('footer', { class: 'places' }, h('nav', { 'aria-label': name }, list.map((p) => h('button', { type: 'button', class: 'button', 'aria-current': p.screen === lit ? 'page' : null, onclick: () => { if (p.screen !== lit) go(p.screen); } }, p.name))));

/** The buttons of a window, at its bottom right. The main one comes last. */
export const feet = (...acts: Child[]) => h('div', { class: 'feet' }, acts);

/** The head of every lesson: how far it is, and the way out of it. Back and Next stand in the feet of the same window. */
export function lessonHead(o: { at: number; of: number; skip?: (() => void) | null }) {
  return h('div', { class: 'lesson-head' }, h('p', { class: 'marks', role: 'img', 'aria-label': `Step ${o.at + 1} of ${o.of}` }, Array.from({ length: o.of }, (_, i) => h('i', { class: i <= o.at ? 'on' : '' }))),
    o.skip && h('button', { type: 'button', class: 'button quiet', 'data-k': 'skip', onclick: o.skip }, 'Skip'));
}
