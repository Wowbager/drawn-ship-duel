/** The settings, the same box from every screen. */
import { canFill, fills, needsHomeScreen, setFills } from './full-screen.ts';
import { volume } from './pieces.ts';
import type { Store } from './store/types.ts';
import { setTips, tipsOn } from './tips-on.ts';
import { dialog, h } from './ui.ts';

export async function openSettings(store: Store) {
  const list = h('div'), toggle = (name: string, on: () => boolean, set: (v: boolean) => void) => { const word = h('em'), el = h('button', { type: 'button', class: 'row', role: 'switch', onclick: () => { set(!on()); show(); } }, name, word), show = () => { word.textContent = on() ? 'On' : 'Off'; el.setAttribute('aria-checked', String(on())); }; show(); return el; };
  list.append(volume(store), toggle('Tips about ships', () => tipsOn(store), (on) => setTips(store, on)), toggle('Cracked screen', () => store.settings().worn, (worn) => store.setSettings({ worn })), toggle('Less movement', () => store.settings().reducedMotion === 'on', (on) => store.setSettings({ reducedMotion: on ? 'on' : 'system' })),
    ...(canFill() ? [toggle('Full screen when sideways', () => fills(store), (on) => setFills(store, on))] : []),
    toggle('Fire button on the left', () => store.recall('battle.fireLeft') === true, (left) => store.remember('battle.fireLeft', left)));
  if (needsHomeScreen()) list.append(h('p', { class: 'note' }, 'For full screen, press Share in Safari and choose Add to Home Screen. Then open the game from there. It keeps its own ships and progress, apart from Safari’s.'));
  await dialog({ title: 'Settings', body: list, choices: [{ value: 'close', label: 'Close', look: 'main' }] });
}
