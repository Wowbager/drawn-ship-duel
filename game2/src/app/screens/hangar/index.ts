/** The quick battle's own ships. Nothing here costs anything, and nothing here is part of the campaign. */
import { CLASSES, classOf, classPoints } from '../../../core/ship/classes.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import { problems } from '../../../core/ship/problems.ts';
import { button, dock } from '../../pieces.ts';
import { classicShips, readyShips } from '../../quick/ships.ts';
import { className } from '../../ships/facts.ts';
import { hangar } from '../../ships/hangar.ts';
import { moreFor, removeShip } from '../../ships/more.ts';
import { shipFile } from '../../ships/open-file.ts';
import { choosePlan } from '../../ships/plans.ts';
import type { SavedShip } from '../../store/types.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';

const wrong = (d: ShipDesign) => problems(d).find((p) => p.level === 'error')?.text ?? null;

export const create: ScreenOf<'hangar'> = (game) => {
  const { store } = game, ready = readyShips(), classic = classicShips();
  const shelves = [...CLASSES.map((c) => ({ id: c.id, name: `${c.name}s`, ships: ready.filter((s) => s.classId === c.id) })), { id: 'classic', name: 'Classic', ships: classic }].map((s) => ({ ...s, ships: s.ships.map((q) => ({ ...q, id: q.key })) }));
  return hangar(game, 'quick', (choose, app) => {
    const file = shipFile(app, 'quick', (s) => choose(s.id)), edit = (s: SavedShip) => app.go({ screen: 'editor', ship: s.id });
    async function take() {
      const got = await choosePlan({ title: 'Take a ship', intro: 'Your own copy, to change as you like. It costs nothing.', shelves, start: 'scout' });
      if (got === 'file') file.open();
      const r = got && got !== 'file' && [...ready, ...classic].find((x) => x.key === got.take);
      if (r) { choose(store.addShip({ place: 'quick', source: 'copy', design: r.design, again: true }).id); app.toast(`${r.design.name} is in your hangar now.`); }
    }
    const toCampaign = (s: SavedShip) => { store.copyShip(s.id, 'campaign'); app.toast(`${s.design.name} is a plan in the campaign now. ${classOf(s.design) ? 'Build it there to fly it.' : 'It is too large to be built there. Make it smaller first.'}`, { label: 'Show it', run: () => app.go({ screen: 'shipyard' }) }); };
    return {
      title: 'My ships', note: (s) => (wrong(s.design) ? 'Not finished' : className(s.design)), flies: (s) => !wrong(s.design), kind: (s) => `${className(s.design)}, ${classPoints(s.design)} points`,
      empty: 'You have no ship of your own yet. Take one to start with, or draw one. Everything here is free.',
      ways: [button('New ship from a drawing', () => app.go({ screen: 'draw', place: 'quick' })), button('Take a ship', () => void take(), '', { 'aria-haspopup': 'dialog' }), file.el],
      about(s) { const why = wrong(s.design); return [why && h('p', { class: 'note error', id: 'why-not' }, `It can’t fly yet. ${why}`), h('div', { class: 'deeds' }, button('More', () => void moreFor(app, s, [{ label: 'Copy to the campaign', run: toCampaign }], choose), '', { 'data-k': 'more', 'aria-haspopup': 'dialog' }), button('Delete', () => removeShip(app, s, choose), '', { 'data-k': 'scrap' }))]; },
      deeds: (s) => [button('Change this ship', () => edit(s), wrong(s.design) ? 'main' : '', { 'data-k': 'edit' })],
      dock: (s) => { const why = s && wrong(s.design); return dock(h('nav', { 'aria-label': 'Quick battle' }, button('Menu', () => app.go({ screen: 'home' })), button('Quick battle', () => app.go({ screen: 'quick' }))),
        s ? [button('Use in a battle', () => app.go({ screen: 'quick', ship: s.id }), why ? '' : 'main', { 'data-k': 'fly', disabled: !!why, 'aria-describedby': why ? 'why-not' : undefined })] : button('Take a ship', () => void take(), 'main', { 'aria-haspopup': 'dialog' })); },
    };
  });
};
