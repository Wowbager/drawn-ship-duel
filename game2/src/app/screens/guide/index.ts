/** How to play, all of it. One chapter at a time on the screen; on paper what helps with drawing. */
import './style.css';
import { taskFrame } from '../../game-frame.ts';
import { button, panel, tabs } from '../../pieces.ts';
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
  /** The lesson that belongs to a chapter. Drawing is explained in one place only, the drawing screen; the chapter here is what is printed. */
  const ways: Partial<Record<Chapter, HTMLElement>> = {
    fly: h('div', { class: 'on-screen' }, button('First flight', () => app.go({ screen: 'intro' }))),
    draw: h('div', { class: 'on-screen' }, h('p', null, 'Draw boxes on squared paper with one symbol in each, then one line around them. A photo of the page becomes a ship.'), h('p', { class: 'soft' }, 'The drawing screen shows it step by step, with every symbol.'), h('div', { class: 'both' }, button('How to draw a ship', () => app.go({ screen: 'draw', help: true })), button('Print symbols and parts', () => print()))),
  };
  const all = CHAPTERS.map(([id, name, make]) => h('article', { class: id, 'aria-label': name }, h('h3', { class: 'on-paper' }, name), ways[id], make())), page = h('div', { class: 'scroll can-copy' }, all), pages = h('div');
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
    el: taskFrame(app, 'guide', { title: 'Help' }, panel('How to play', { class: 'solid' }, pages, page)),
  };
};
