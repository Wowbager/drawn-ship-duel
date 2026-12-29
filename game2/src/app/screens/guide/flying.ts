/** The chapter on fighting: the controls, energy, which shots collide, and who is who. */
import { ENEMIES } from '../../../core/content/index.ts';
import { plated } from '../../ships/ship-card.ts';
import { h, usesTouch } from '../../ui.ts';
import { sample } from './samples.ts';
import { shots } from './shots.ts';

const list = (...lines: string[]) => h('ul', { class: 'dots' }, lines.map((l) => h('li', null, l)));
const card = (title: string, ...inside: HTMLElement[]) => h('section', null, h('h4', null, title), inside);
export const shown = (picture: HTMLElement, name: string, about: string) => h('li', { class: 'shown' }, picture, h('b', null, name), h('p', null, about));

export function flying(): HTMLElement[] {
  const keys = card('With the keyboard', list('Left and right arrows, or A and D, turn.', 'Up arrow, or W, pushes forward.', 'Hold the space bar to fire.', 'Escape pauses. R starts again.')), fingers = card('On a phone', list('Drag your thumb a little, anywhere. The ship turns that way.', 'Keep holding, and it flies there.', 'Let go to glide.', 'Hold Fire with the other thumb.', 'Fire can be on the left too. See Settings.'));
  return [
    h('div', { class: 'cards' }, ...(usesTouch() ? [fingers, keys] : [keys, fingers]),
      card('Gliding', h('p', null, 'There is no air to slow you down. A ship keeps moving until you push another way.')),
      card('Crashing', h('p', null, 'Running into an enemy hurts both ships, and small ones feel it most. Friends just push each other aside, and your shots never hurt them.')),
      card('Aiming', h('p', null, 'Weapons fire forward, so aim with the whole ship. Side guns look after one side by themselves.')),
      card('Energy', h('p', null, 'Firing empties your tanks. They only fill up again after you stop. So fire, fly off, fill up, come back.')),
      card('Bars', h('p', null, 'Yours are in the upper left corner: shield, armour and energy. The shield is hit first and grows back. When the armour is gone, so is the ship.'))),
    ...shots(),
    h('h3', null, 'Whose ship is it?'),
    h('ul', { class: 'pictures two' }, shown(plated(sample('wasp'), { side: 0 }), 'Yours', 'Blue lamps, blue engines, blue trails.'), shown(plated(ENEMIES.compass.design, { side: 1, metal: 'dusk' }), 'Enemy', 'Red lamps, red engines, red trails.')),
  ];
}
