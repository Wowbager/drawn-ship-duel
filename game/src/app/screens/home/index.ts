import './home.css';
import { STARS } from '../../../core/campaign/rules.ts';
import { READY_SHIPS } from '../../../core/content/index.ts';
import { blockSvg, frameFor, shipSvg } from '../../../paper/index.ts';
import { starPath, ways } from '../campaign/map.ts';
import { nextStar, starsWon } from '../campaign/progress.ts';
import { faceOff } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h, plural } from '../../ui.ts';
import { hero, penSvg } from './hero.ts';

const ready = (id: string) => (READY_SHIPS.find((s) => s.id === id) ?? READY_SHIPS[0]).design;

export const create: ScreenOf<'home'> = (app) => {
  const { store } = app, space = faceOff(), modes = h('nav', { class: 'modes', 'aria-label': 'Ways to play' }), greeting = h('div'), foot = h('footer');
  space.show([{ design: ready('raider'), metal: 'blue' }], [{ design: ready('fortress'), metal: 'rust' }]);

  function draw() {
    const won = store.won(), stars = starsWon(won), own = store.ships(), calm = store.settings().reducedMotion === 'on', isNew = !store.settings().introDone;
    greeting.className = isNew ? 'greeting' : '';
    greeting.replaceChildren(...(isNew ? [
      h('p', null, h('b', null, 'New here?'), ' Learn to fly in two minutes.'),
      h('a', { class: 'button main', href: '#/intro' }, 'First flight'),
      h('button', { type: 'button', class: 'button quiet', onclick: () => { store.setSettings({ introDone: true }); modes.querySelector('a')?.focus(); } }, 'I know how')] : []));

    const map = `<svg viewBox="-4 0 108 100" aria-hidden="true">${ways(won)}${STARS.map((s, k) => `<g class="${won.includes(s.id) ? 'won' : s === nextStar(won) ? 'next' : ''}" transform="translate(${s.x - 9.5} ${s.y - 9.5}) scale(.19)"><circle cx="50" cy="50" r="52"/><path d="${starPath(k)}"/></g>`).join('')}</svg>`;
    const shelf = own.length ? own.slice(0, 3).map((s) => s.design) : READY_SHIPS.slice(0, 3).map((s) => s.design), frame = frameFor(shelf);
    const mode = (to: string, name: string, about: string, now: string, picture: Node) => h('a', { class: `mode ${name.split(' ')[0].toLowerCase()}`, href: to }, h('span', { class: 'picture' }, picture), h('span', { class: 'words' }, h('span', { class: 'name' }, name), h('span', { class: 'what' }, about), h('span', { class: 'now' }, now)));
    modes.replaceChildren(
      mode('#/campaign', 'Campaign', 'Win stars, learn symbols, grow a fleet.', stars === STARS.length ? 'All stars won' : stars ? `${stars} of ${STARS.length} stars. Next: ${nextStar(won).name}` : `${STARS.length} stars to win`, h('span', { html: map })),
      mode('#/quick', 'Quick battle', 'Any ship against any others.', 'Everything works from the start', space.el),
      mode('#/shipyard', 'Shipyard', 'Look at ships, change them, share them.', own.length ? `${plural(own.length, 'ship')} of your own` : 'Start with a copy of a ready-made ship', h('span', { class: 'shelf' }, shelf.map((d) => h('span', { html: shipSvg(d, { frame }) })))));
    foot.replaceChildren(
      h('a', { href: '#/guide' }, 'Guide to symbols and fighting'), !isNew ? h('a', { href: '#/intro' }, 'First flight again') : '',
      h('label', null, h('input', { type: 'checkbox', checked: calm, onchange: (e) => store.setSettings({ reducedMotion: (e.currentTarget as HTMLInputElement).checked ? 'on' : 'system' }) }), 'Less movement'),
      store.lasting ? '' : h('p', { class: 'note warning' }, 'This browser doesn’t let the game save anything. Ships and stars are gone when you close the page.'));
  }
  draw();
  let seen = JSON.stringify([store.won(), store.ships().length, store.settings().introDone, store.lasting]);
  const stop = store.onChange(() => { const now = JSON.stringify([store.won(), store.ships().length, store.settings().introDone, store.lasting]); if (now !== seen) { seen = now; draw(); } });

  return {
    title: 'Drawn ship duel', leave: () => { stop(); space.stop(); },
    el: h('main', null, h('div', { class: 'sheet' },
      h('header', null, h('div', { class: 'title' }, h('h1', null, 'Drawn ship duel'), h('p', null, 'Ships from squared paper, built for space.'), greeting), hero(ready('charger'))),
      modes,
      h('a', { class: 'draw', href: '#/draw' },
        h('span', { class: 'pen', html: penSvg }), h('span', { class: 'words' }, h('span', { class: 'name' }, 'Draw a ship'), h('span', null, 'A pen, squared paper and a photo. What you draw is what flies.')),
        h('span', { class: 'samples', 'aria-hidden': true }, (['reactor', 'tank', 'engine', 'rocket', 'cannon', 'laser'] as const).map((symbol) => h('span', { html: blockSvg({ symbol, w: 1, h: 1 }) })))),
      foot)),
  };
};
