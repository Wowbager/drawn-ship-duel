/** What a player without any ship sees first in a hangar: that ships are best drawn by hand. */
import { READY_SHIPS } from '../../core/content/index.ts';
import type { App } from '../types.ts';
import { dialog, h } from '../ui.ts';
import { penned, plated } from './ship-card.ts';

const EXAMPLE = 'wasp';
/** `photos`: drawings can be read here. Without that a ready-made ship is the better start. */
export function welcome(app: Pick<App, 'store'>, o: { photos: boolean; ready: string }): Promise<'draw' | 'take' | null> {
  const d = (READY_SHIPS.find((s) => s.id === EXAMPLE) ?? READY_SHIPS[0]).design, picture = h('div', { class: 'drawn-to-ship' }, penned(d), h('i', { 'aria-hidden': true }), plated(d));
  app.store.remember(WELCOMED, true);
  return o.photos
    ? dialog<'draw' | 'take'>({ title: 'Draw your own ship', class: 'welcome', body: [picture, h('p', null, 'Draw it on squared paper and show it to the camera. Then it flies.'), h('p', { class: 'hot' }, 'This is the best way to play. The game shows you how, box by box.')], choices: [{ value: 'draw', label: 'Draw a ship', look: 'main' }, { value: 'take', label: o.ready }] })
    : dialog<'draw' | 'take'>({ title: 'Your first ship', class: 'welcome', body: [picture, h('p', null, 'Photos of drawings can’t be read here right now, so start with a ready-made ship. You can change all of it.')], choices: [{ value: 'take', label: o.ready, look: 'main' }, { value: 'draw', label: 'See how to draw one' }] });
}
export const WELCOMED = 'learned.welcome', TOURED = 'learned.hangar';
