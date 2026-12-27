/** The start menu: the campaign, quick battles, and the few things that belong to neither. */
import './home.css';
import { isEndReached, isFinished, missionsWon, SECTORS } from '../../../core/campaign/progress.ts';
import { credits } from '../../credits.ts';
import { left } from '../../campaign/news.ts';
import { pickedMission } from '../../campaign/picked.ts';
import { READY_SHIPS } from '../../../core/content/index.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import type { Coat } from '../../../view/hull/looks.ts';
import { flightDeck, type Part } from '../../flight.ts';
import { canFill, fills, needsHomeScreen, setFills } from '../../full-screen.ts';
import { button, extent, volume } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h } from '../../ui.ts';

export const create: ScreenOf<'home'> = (app) => {
  const { store } = app, menu = h('nav', { 'aria-label': 'Start menu' }), warning = h('div'), where = h('div');
  const go = (screen: 'campaign' | 'quick' | 'intro' | 'guide' | 'draw') => () => app.go({ screen });
  const entry = (name: string, about: string, act: () => void, look = '') => button([name, h('small', null, about)], act, `big ${look}`);

  /** The player's own ships fly past, or the first ones on offer. */
  function flying(): { design: ShipDesign; coat: Coat }[] {
    const own = store.ships('campaign').flatMap((s) => (s.build ? [{ design: s.build.design, coat: { mods: s.build.mods } }] : [])), rest = READY_SHIPS.map((r) => ({ design: r.design, coat: {} }));
    return [...own, ...rest].slice(0, 3).sort((a, b) => extent(b.design).h - extent(a.design).h);
  }
  let ships = flying();
  const deck = flightDeck((t, w, tall) => {
    const wide = w > 760, spots = wide ? [[0.7, 0.36, 0.3], [0.54, 0.76, 0.2], [0.87, 0.78, 0.2]] : [[0.62, 0.66, 0.26], [0.2, 0.84, 0.15], [0.84, 0.9, 0.15]];
    return ships.map((s, i): Part => {
      const [x, y, size] = spots[i], e = extent(s.design), angle = 0.62 + Math.sin(t * 0.3 + i) * 0.03;
      return { key: `menu ${i}`, ...s, angle, zoom: Math.min(30, (Math.min(w, tall * 1.6) * size) / Math.max(e.w, e.h)), push: 1, x: x * w + Math.sin(t * 0.4 + i * 2) * 10, y: y * tall + Math.sin(t * 0.8 + i * 3.4) * 5, drift: [-Math.sin(angle) * 150, Math.cos(angle) * 150] };
    });
  });

  let reads = location.protocol.startsWith('http');
  function draw() {
    const p = store.progress(), fresh = !store.settings().introDone, started = missionsWon(p) > 0 || store.ships('campaign').some((s) => s.build), next = pickedMission(store, p);
    menu.replaceChildren(
      ...(fresh ? [entry('First flight', 'Learn to fly in two minutes', go('intro'), 'main')] : []),
      entry(started ? 'Continue' : 'Campaign', !started ? 'Build a fleet, fight by fight' : isFinished(p) ? 'Every mission is won' : isEndReached(p) ? left(p) : `Next fight: ${next.name}, ${SECTORS[next.sector].name.replace(/^The/, 'the')}`, go('campaign'), fresh ? '' : 'main'),
      // Without the scanner a drawing can't become a ship, so it isn't promised. `asked` draws the menu again.
      ...(reads ? [entry('Draw a ship', 'On squared paper. A photo makes it fly', go('draw'))] : []),
      entry('Quick battle', 'Any ships, nothing to unlock', go('quick')),
      h('div', { class: 'more' }, started && button('New campaign', () => void startOver()), button('How to play', () => void help()), button('Settings', () => void settings()), button('Credits', () => void credits(app))));
    warning.replaceChildren(...(store.lasting ? [] : [h('p', { class: 'note warning' }, 'This browser doesn’t let the game save anything. Ships and progress are gone when you close the page.')]));
  }
  async function startOver() {
    const yes = await dialog({ title: 'Start over?', body: h('p', null, 'You lose your materials, your won fights and every ship you built. The plans stay, and so does everything in quick battle.'), choices: [{ value: 'no', label: 'Keep playing', look: 'main' }, { value: 'yes', label: 'Start over', look: 'danger' }] });
    if (yes !== 'yes') return;
    store.remember('campaign.fleets', undefined); store.remember('campaign.mission', undefined);
    store.startOver();
    app.go({ screen: 'campaign' });
  }
  async function help() {
    const what = await dialog({ title: 'How to play', class: 'help-dialog', body: ['Draw a ship on squared paper, or change one you have.', 'Win fights on the map to get materials.', 'Better parts need rarer materials.', 'Losing costs you nothing but time.', 'Blue lamps are yours. Red lamps are enemies.'].map((t) => h('p', null, t)),
      choices: [{ value: 'close', label: 'Close', look: 'main' }, { value: 'guide', label: 'Read all of it' }, { value: 'intro', label: 'First flight' }] });
    if (what === 'guide' || what === 'intro') go(what)();
  }
  async function settings() {
    const list = h('div'), toggle = (name: string, on: () => boolean, set: (v: boolean) => void) => { const word = h('em'), el = h('button', { type: 'button', class: 'row', role: 'switch', onclick: () => { set(!on()); show(); } }, name, word), show = () => { word.textContent = on() ? 'On' : 'Off'; el.setAttribute('aria-checked', String(on())); }; show(); return el; };
    list.append(volume(store), toggle('Cracked screen', () => store.settings().worn, (worn) => store.setSettings({ worn })), toggle('Less movement', () => store.settings().reducedMotion === 'on', (on) => store.setSettings({ reducedMotion: on ? 'on' : 'system' })),
      ...(canFill() ? [toggle('Full screen', () => fills(store), (on) => setFills(store, on))] : []),
      toggle('Fire button on the left', () => store.recall('battle.fireLeft') === true, (left) => store.remember('battle.fireLeft', left)));
    if (needsHomeScreen()) list.append(h('p', { class: 'note' }, 'For full screen, press Share in Safari and choose Add to Home Screen. Then open the game from there. It keeps its own ships and progress, apart from Safari’s.'));
    await dialog({ title: 'Settings', body: list, choices: [{ value: 'close', label: 'Close', look: 'main' }] });
  }

  /** So that others at home can join without asking which numbers to type. */
  void app.asked.then(() => {
    if (reads !== !!app.server) { reads = !!app.server; draw(); }
    const url = app.server?.addresses.local;
    if (url) where.replaceChildren(h('p', { class: 'where' }, 'On your network: ', h('b', null, url)));
  });

  draw();
  const seen = () => JSON.stringify([store.progress(), store.ships('campaign').map((s) => [s.id, s.build]), store.settings(), store.lasting]);
  let was = seen();
  const stop = store.onChange(() => { if (seen() === was) return; was = seen(); ships = flying(); draw(); deck.refresh(); });
  return {
    title: 'Drawn ship duel', leave: () => { stop(); deck.stop(); },
    el: h('main', { class: 'deck' }, deck.el, h('div', { class: 'front' }, h('h1', null, 'Drawn', h('br'), 'ship duel'), menu, where, warning)),
  };
};
