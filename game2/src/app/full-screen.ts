/**
 * On phones held sideways the game fills the whole screen: no address bar, and the picture reaches around the camera instead of leaving a black strip beside it.
 * Upright there is room enough, so there it never does, and turning the phone upright ends it.
 * Turning the phone sideways is enough where the browser allows that, as Chrome does. Otherwise it takes a press, so every press asks again until it is so. That also brings it back after a photo, a file or another app.
 * iPhones don't let web pages do this. There the game has to be put on the home screen, which index.html prepares.
 */
import type { Store } from './store/types.ts';

const KEY = 'screen.window', touch = () => matchMedia('(pointer: coarse)').matches;
/** Asked of the screen, not of the page: the keyboard can make an upright page wider than tall. */
const upright = () => (screen.orientation?.type ?? (matchMedia('(orientation: portrait)').matches ? 'portrait' : '')).startsWith('portrait');
export const canFill = () => !!document.documentElement.requestFullscreen && document.fullscreenEnabled && touch();
/** Only the home screen gives this phone the whole screen, and the game wasn't opened from there. */
export const needsHomeScreen = () => !canFill() && touch() && 'standalone' in navigator && !navigator.standalone;
export const fills = (store: Pick<Store, 'recall'>) => store.recall(KEY) !== true;
export function setFills(store: Pick<Store, 'remember'>, on: boolean) {
  store.remember(KEY, !on);
  // Switched on, it waits for the press that closes the settings.
  if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

export function keepFull(store: Pick<Store, 'recall'>) {
  if (!canFill()) return;
  // Browsers draw a page that goes full screen over every dialog that was open already, so the dialog would be there but out of sight.
  const asking = () => !!document.querySelector('dialog[open]');
  const fill = () => { if (fills(store) && !upright() && !document.fullscreenElement && !asking()) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
  // A little later: a press allows only one such thing, and a file picker or the share window needs it more. Some of those wait for a dialog to close first.
  addEventListener('click', (e) => { if (!(e.target as Element).closest?.('label, input, a[download]')) setTimeout(fill, 200); });
  // One that opened in between is saved by going back; the next press tries again.
  addEventListener('fullscreenchange', () => { if (document.fullscreenElement && asking()) void document.exitFullscreen().catch(() => {}); });
  const turned = () => { if (upright() && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  // Browsers allow it without a press only while they are telling that the phone was turned, so not a moment later.
  screen.orientation?.addEventListener?.('change', () => { turned(); fill(); });
  // For browsers that don't tell.
  addEventListener('resize', turned);
  // Steering is no click.
  addEventListener('pointerup', (e) => { if ((e.target as Element).closest?.('.fight')) fill(); });
}
