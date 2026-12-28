/** Storage: what the player has, what each material is for, and which fight brings most of it. */
import './storage.css';
import { MISSIONS } from '../../../core/campaign/missions.ts';
import { command } from '../../../core/campaign/progress.ts';
import { MATERIAL_INFO, MATERIALS } from '../../../core/economy/materials.ts';
import { bringsMost } from '../../campaign/next.ts';
import { placeFrame } from '../../game-frame.ts';
import { materialIcon } from '../../materials.ts';
import { panel } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';

export const create: ScreenOf<'storage'> = (app) => {
  const { store } = app, list = h('ul', { class: 'scroll' }), places = h('p');
  function show() {
    const p = store.progress();
    list.replaceChildren(...MATERIALS.map((m) => {
      // A demo ends before some materials turn up.
      const known = p.found.includes(m), from = known ? bringsMost(p, m) : null, later = MISSIONS.some((x) => x.reward[m]);
      return h('li', { class: known ? '' : 'unknown' }, known && materialIcon(m), h('div', null, h('b', null, MATERIAL_INFO[m].name), h('p', { class: 'soft' }, known ? MATERIAL_INFO[m].about : later ? 'Fights further on bring it.' : 'The full game has fights that bring it.'), from && h('p', null, `${from.name} brings most of it now.`)), h('span', { class: 'much' }, known ? p.bank[m] : later ? 'Not found yet' : 'Not in this demo'));
    }));
    places.textContent = `It has ${command(p)} places. A scout takes 1, a frigate 3, a cruiser 10.`;
  }
  show();
  return { title: 'Storage', leave: store.onChange(show), el: placeFrame(app, 'storage', 'campaign', { title: 'Storage' }, panel('Materials', {}, list), panel('Your fleet', {}, places)) };
};
