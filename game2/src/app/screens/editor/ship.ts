/** The window about the whole ship: how much of its class it uses, what to aim for, and how it flies. */
import { CHEAT_SHEETS, compareSheet, type CheatSheet } from '../../../core/ship/cheatsheets.ts';
import { CLASSES, classOf, classPoints, type ClassId } from '../../../core/ship/classes.ts';
import { flies, gauge, seg, tabs } from '../../pieces.ts';
import { h } from '../../ui.ts';
import { nearestSheet } from './advice.ts';
import { placesText } from './class.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { renew, type Desk } from './desk.ts';

/** `wanted` is the cheat sheet the player picked for this ship, if any. */
export function createShip(desk: Desk, wanted: CheatSheet['id'] | null, keep: (id: CheatSheet['id']) => void) {
  const { s } = desk, el = h('div', { class: 'scroll about' });
  let shown: unknown[] = [], picked = wanted, usual: Partial<Record<ClassId, CheatSheet['id']>> = {};
  return {
    el,
    update() {
      const now = [s.design, s.mods, picked];
      if (now.every((v, i) => v === shown[i])) return;
      shown = now;
      const d = s.design, own = classOf(d), c = own ?? CLASSES[CLASSES.length - 1], used = classPoints(d), all = CHEAT_SHEETS[c.id];
      // The suggestion stays while the ship is changed, or the goal would run ahead of the player.
      const sheet = all.find((x) => x.id === picked) ?? all.find((x) => x.id === usual[c.id]) ?? nearestSheet(d, c.id);
      usual[c.id] = sheet.id;
      renew(el,
        h('p', null, own ? `${own.name}: ${used} of ${own.points} points` : 'Too big for any class'), seg(used / c.points, 'var(--hot)'),
        h('p', { class: 'soft' }, own ? placesText(own) : desk.unlocked() ? 'Take something out' : 'That is fine in a quick battle'),
        h('h3', null, 'Compare it with'), tabs('Compare it with', all.map((x) => [x.id, x.name] as const), sheet.id, (id) => { picked = id; keep(id); this.update(); }),
        h('p', { class: 'soft sheet-about' }, sheet.about),
        compareSheet(d, sheet).map((r) => h('div', { class: 'gauge want' }, h('span', null, FIELD_NAMES[r.type]), seg(r.have / Math.max(1, r.want), `var(--${r.type === 'energy' ? 'energy-field' : r.type})`), h('span', null, `${r.have} of ${r.want}`))),
        h('h3', null, own ? `How it flies for a ${own.name.toLowerCase()}` : 'How it flies'), flies(d, s.mods, own).map(([name, share]) => gauge(name, share)));
    },
  };
}
