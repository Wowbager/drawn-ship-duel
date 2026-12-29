/** Puts the frame around a screen of the game. navigation.ts says what each screen gets. */
import { feet, placesBar, topBar, type Up } from './frame.ts';
import { openHelp } from './help.ts';
import { cameFrom, PLACES, SCREENS, spotOf, type ScreenName } from './navigation.ts';
import { openSettings } from './settings.ts';
import type { Place } from './store/types.ts';
import type { App } from './types.ts';
import { h, type Child } from './ui.ts';

export { feet };
/** `lesson` is what Help offers to show right here. */
type Around = { title: string; class?: string; lesson?: () => { label: string; run: () => void } | null };
const tools = (app: App, name: ScreenName, o: Around) => ({ report: app.report, help: () => void openHelp(app, name, o.lesson?.()), settings: () => void openSettings(app.store) });

/** A place: the bar at the bottom says where the player is. */
export function placeFrame(app: App, name: ScreenName, game: Place, o: Around, ...room: Child[]): HTMLElement {
  const { lit, up } = spotOf(name, game);
  // Back is the same as the browser's where it can be, so that the history doesn't pile up.
  const top = topBar({ title: o.title, up: { label: SCREENS[up].name, go: () => app.go({ screen: up }, { replace: true }) }, ...tools(app, name, o) });
  return h('main', { class: `deck ${o.class ?? ''}` }, top.el, h('div', { class: 'room' }, room), placesBar(game === 'campaign' ? 'Campaign' : 'Quick battle', PLACES[game], lit, (screen) => app.go({ screen })));
}
/** The way out of a task: to where it was opened. */
export function wayOut(app: App): Up { const to = cameFrom(app.from()); return { label: SCREENS[to.screen].name, go: () => app.go(to, { replace: true }) }; }
/** A task: no places, one way out. */
export const taskFrame = (app: App, name: ScreenName, o: Around, ...room: Child[]): HTMLElement =>
  h('main', { class: `deck ${o.class ?? ''}` }, topBar({ title: o.title, up: wayOut(app), ...tools(app, name, o) }).el, h('div', { class: 'room' }, room));
/** For the drawing screen, which changes its way back from step to step. */
export const toolsOf = tools;
