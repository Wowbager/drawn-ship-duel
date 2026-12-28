/**
 * Where every screen belongs. The rules are in docs/navigation.md. A new screen doesn't compile before it is entered here, and there are only three kinds:
 * the menu; a place, which has the bar with the places at the bottom; and a task, which has a start and an end, no bar, and one way out to where it was opened.
 */
import type { Place } from './store/types.ts';
import type { Route } from './types.ts';

export type ScreenName = Route['screen'];
/** Screens that can be gone to without saying more. */
export type Plain = 'home' | 'campaign' | 'shipyard' | 'storage' | 'quick' | 'hangar';
export type Stop = { screen: Exclude<Plain, 'home'>; name: string };
/** The bar at the bottom of each game. Always all of them, in this order. */
export const PLACES: Record<Place, readonly Stop[]> = {
  campaign: [{ screen: 'campaign', name: 'Map' }, { screen: 'shipyard', name: 'Hangar' }, { screen: 'storage', name: 'Storage' }],
  quick: [{ screen: 'quick', name: 'Battle' }, { screen: 'hangar', name: 'Hangar' }],
};
/** `lit` is the place in the bar it belongs to, `up` where one step back leads. */
export type Spot = { lit: Stop['screen']; up: Plain };
/** `name` is what a way back to it is called. */
export type Entry = { name: string } & ({ kind: 'menu' | 'task' } | { kind: 'place'; in: Partial<Record<Place, Spot>> });

export const SCREENS: Record<ScreenName, Entry> = {
  home: { name: 'Menu', kind: 'menu' },
  campaign: { name: 'Map', kind: 'place', in: { campaign: { lit: 'campaign', up: 'home' } } },
  ready: { name: 'Get ready', kind: 'place', in: { campaign: { lit: 'campaign', up: 'campaign' } } },
  shipyard: { name: 'Hangar', kind: 'place', in: { campaign: { lit: 'shipyard', up: 'campaign' } } },
  storage: { name: 'Storage', kind: 'place', in: { campaign: { lit: 'storage', up: 'campaign' } } },
  quick: { name: 'Battle', kind: 'place', in: { quick: { lit: 'quick', up: 'home' } } },
  hangar: { name: 'Hangar', kind: 'place', in: { quick: { lit: 'hangar', up: 'quick' } } },
  editor: { name: 'Shipyard', kind: 'place', in: { campaign: { lit: 'shipyard', up: 'shipyard' }, quick: { lit: 'hangar', up: 'hangar' } } },
  intro: { name: 'First flight', kind: 'task' },
  draw: { name: 'Drawing', kind: 'task' },
  receive: { name: 'New ship', kind: 'task' },
  guide: { name: 'Help', kind: 'task' },
  battle: { name: 'Fight', kind: 'task' },
};
/** A place in one of the games. Throws for a screen that isn't there, so that a mistake shows at once. */
export function spotOf(name: ScreenName, game: Place): Spot {
  const e = SCREENS[name], spot = e.kind === 'place' ? e.in[game] : undefined;
  if (!spot) throw new Error(`${name} is no place of ${game}`);
  return spot;
}
/** Where a task goes back to: the screen it was opened from. A fight is over by then, and a page that was opened directly has nothing before it. */
export const cameFrom = (from: Route | null): Route => (from && from.screen !== 'battle' ? from : { screen: 'home' });
