/** What the ship earned, and which modifier the player takes for it. The swatches show what each does to the hull. */
import { levels, MODIFIERS, modsFor, modText, perLevel, type ModId } from '../../../core/ship/modifiers.ts';
import { h } from '../../ui.ts';
import { SOURCES } from './advice.ts';
import { renew, type Desk } from './desk.ts';
import { earned } from './shape.ts';

export function createModifiers(desk: Desk) {
  const { s } = desk, el = h('div', { class: 'scroll page' });
  let shown: unknown[] = [];
  function choice(m: ModId) {
    const { source, name } = MODIFIERS[m], on = s.mods.id === m, level = levels(s.design)[source];
    // Pressing the chosen one again lets go of it. Without a level there is nothing to choose, but what it would do is shown.
    return h('button', { type: 'button', class: `choice of-${m}`, 'data-k': m, disabled: !level, 'aria-pressed': on && level > 0, onclick: () => { const why = s.setMods(on ? {} : { id: m }); if (why) desk.say(why); } },
      h('i', { 'aria-hidden': true }), h('span', null, name), h('small', null, modText(s.design, m) ?? (on ? 'Picked, but not earned any more' : `${perLevel(m)} a level`)));
  }
  return {
    el,
    update() {
      const now = [s.design, s.mods, !desk.unlocked()];
      if (now.every((v, i) => v === shown[i])) return;
      shown = now;
      // A cheaper hull means nothing where building is free.
      renew(el, h('p', null, 'A ship can have one modifier.'), SOURCES.map((x) => h('section', null, earned(desk, x), h('div', { role: 'group', 'aria-label': x.name }, modsFor(x.id).filter((m) => m !== 'light' || desk.unlocked()).map(choice)))));
    },
  };
}
