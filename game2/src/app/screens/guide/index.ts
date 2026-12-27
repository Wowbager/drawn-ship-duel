/** How to play, all of it. One chapter at a time on the screen; on paper what helps with drawing. */
import './style.css';
import { button, dock, panel, tabs } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';
import { drawing } from './drawing.ts';
import { flying } from './flying.ts';
import { parts } from './parts.ts';
import { campaign } from './rules.ts';
import { ships } from './ships.ts';

const CHAPTERS = [['fly', 'Fly', flying], ['campaign', 'Campaign', campaign], ['ships', 'Ships', ships], ['draw', 'Draw', drawing], ['parts', 'Parts', parts]] as const;
type Chapter = (typeof CHAPTERS)[number][0];

export const create: ScreenOf<'guide'> = (app) => {
  const all = CHAPTERS.map(([id, name, make]) => h('article', { class: id, 'aria-label': name }, h('h3', { class: 'on-paper' }, name), make())), page = h('div', { class: 'scroll' }, all), pages = h('div');
  function show(now: Chapter, focus = false) {
    pages.replaceChildren(tabs('Chapters', CHAPTERS.map(([id, name]) => [id, name] as const), now, (id) => show(id, true)));
    for (const a of all) a.classList.toggle('off', !a.classList.contains(now));
    page.scrollTop = 0;
    // Remembered, so that somebody who looks something up twice doesn't have to find the page again.
    app.store.remember('guide', now);
    if (focus) pages.querySelector<HTMLElement>(`[data-tab=${now}]`)?.focus();
  }
  const last = app.store.recall<Chapter>('guide');
  show(CHAPTERS.some(([id]) => id === last) ? last! : 'fly');
  return {
    title: 'How to play',
    el: h('main', { class: 'deck' }, h('div', { class: 'room' }, h('h1', { class: 'sr-only' }, 'How to play'), panel('How to play', { class: 'solid' }, pages, page)),
      dock(h('nav', { 'aria-label': 'Menu' }, button('Menu', () => app.go({ screen: 'home' }))), button('First flight', () => app.go({ screen: 'intro' })), button('Draw a ship', () => app.go({ screen: 'draw' }), 'main'))),
  };
};
