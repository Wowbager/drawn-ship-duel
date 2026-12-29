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
import { openHelp } from '../../help.ts';
import { button, extent } from '../../pieces.ts';
import { openSettings } from '../../settings.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h } from '../../ui.ts';
import { Play } from './play.ts';

export const create: ScreenOf<'home'> = (app) => {
  const { store } = app, menu = h('nav', { 'aria-label': 'Start menu' }), warning = h('div'), where = h('div');
  const go = (screen: 'campaign' | 'quick' | 'intro' | 'draw') => () => app.go({ screen });
  const entry = (name: string, about: string, act: () => void, look = '') => button([name, h('small', null, about)], act, `big ${look}`);

  /** The player's own ships fly past, or the first ones on offer. */
  function flying(): { design: ShipDesign; coat: Coat }[] {
    const own = store.ships('campaign').flatMap((s) => (s.build ? [{ design: s.build.design, coat: { mods: s.build.mods } }] : [])), rest = READY_SHIPS.map((r) => ({ design: r.design, coat: {} }));
    return [...own, ...rest].slice(0, 3).sort((a, b) => extent(b.design).h - extent(a.design).h);
  }
  let ships = flying();
  const screen = h('main', { class: 'deck' }), play = new Play(screen, () => deck.el);
  const deck = flightDeck((t, w, tall) => {
    // Always beside the buttons, never behind them: home.css keeps those on the left.
    const spots = tall > w ? [[0.81, 0.42, 0.26], [0.81, 0.64, 0.2], [0.81, 0.84, 0.2]] : w > 1150 && tall > 480 ? [[0.7, 0.36, 0.3], [0.54, 0.76, 0.2], [0.87, 0.78, 0.2]] : [[0.75, 0.33, 0.27], [0.62, 0.78, 0.17], [0.88, 0.78, 0.17]];
    return play.move(ships.map((s, i): Part => {
      const [x, y, size] = spots[i], e = extent(s.design), angle = 0.62 + Math.sin(t * 0.3 + i) * 0.03;
      return { key: `menu ${i}`, ...s, angle, zoom: Math.min(30, (Math.min(w, tall * 1.6) * size) / Math.max(e.w, e.h)), push: 1, x: x * w + Math.sin(t * 0.4 + i * 2) * 10, y: y * tall + Math.sin(t * 0.8 + i * 3.4) * 5, drift: [-Math.sin(angle) * 150, Math.cos(angle) * 150] };
    }), t);
  }, (g, dt) => play.draw(g, dt));

  let reads = location.protocol.startsWith('http');
  function draw() {
    const p = store.progress(), fresh = !store.settings().introDone, started = missionsWon(p) > 0 || store.ships('campaign').some((s) => s.build), next = pickedMission(store, p);
    menu.replaceChildren(
      ...(fresh ? [entry('First flight', 'Learn to fly in two minutes', go('intro'), 'main')] : []),
      entry(started ? 'Continue' : 'Campaign', !started ? 'Build a fleet, fight by fight' : isFinished(p) ? 'Every mission is won' : isEndReached(p) ? left(p) : `Next fight: ${next.name}, ${SECTORS[next.sector].name.replace(/^The/, 'the')}`, go('campaign'), fresh ? '' : 'main'),
      // Without the scanner a drawing can't become a ship, so it isn't promised. `asked` draws the menu again.
      ...(reads ? [entry('Draw a ship', 'On squared paper. A photo makes it fly', go('draw'))] : []),
      entry('Quick battle', 'Any ships, nothing to unlock', go('quick')),
      h('div', { class: 'more' }, started && button('New campaign', () => void startOver()), button('Help', () => void openHelp(app, 'home', { label: 'First flight', run: go('intro') })), button('Settings', () => void openSettings(store)), button('About and privacy', () => void credits(app)), button('Report a bug', app.report)));
    warning.replaceChildren(...(store.lasting ? [] : [h('p', { class: 'note warning' }, 'This browser doesn’t let the game save anything. Ships and progress are gone when you close the page.')]));
  }
  async function startOver() {
    const yes = await dialog({ title: 'Start over?', body: h('p', null, 'You lose your materials, your won fights and every ship you built. The plans stay, and so does everything in quick battle.'), choices: [{ value: 'no', label: 'Keep playing', look: 'main' }, { value: 'yes', label: 'Start over', look: 'danger' }] });
    if (yes !== 'yes') return;
    store.remember('campaign.fleets', undefined); store.remember('campaign.mission', undefined);
    store.startOver();
    app.go({ screen: 'campaign' });
  }

  /** So that others at home can join without asking which numbers to type. */
  void app.asked.then(() => {
    if (reads !== !!app.server) { reads = !!app.server; draw(); }
    const url = app.server?.addresses.local;
    if (url) where.replaceChildren(h('p', { class: 'where can-copy', 'data-private': true }, 'On your network: ', h('b', null, url)));
  });

  draw();
  const seen = () => JSON.stringify([store.progress(), store.ships('campaign').map((s) => [s.id, s.build]), store.settings(), store.lasting]);
  let was = seen();
  const stop = store.onChange(() => { if (seen() === was) return; was = seen(); ships = flying(); play.clear(); draw(); deck.refresh(); });
  screen.append(deck.el, h('div', { class: 'front' }, h('h1', null, 'Drawn ', h('br'), 'ship duel'), menu, where, warning));
  return { title: 'Drawn ship duel', el: screen, leave: () => { stop(); play.end(); deck.stop(); } };
};
