/** The quick battle's own ships. Nothing here costs anything, and nothing here is part of the campaign. */
import { CLASSES, classOf, classPoints } from '../../../core/ship/classes.ts';
import type { ShipDesign } from '../../../core/ship/design.ts';
import { problems } from '../../../core/ship/problems.ts';
import { button } from '../../pieces.ts';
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
    const free = button('Take a ship', () => void take(), '', { 'aria-haspopup': 'dialog' });
    const draw = button('Draw a ship', () => app.go({ screen: 'draw', place: 'quick' }));
    return {
      title: 'Hangar', first: app.server ? draw : free,
      start: { fresh: store.ships('quick').length < 2 && !store.recall('battle.count'), build: () => null, draw: () => app.go({ screen: 'draw', place: 'quick' }), take: () => void take(), ready: 'Take a ready-made ship' },
      note: (s) => (wrong(s.design) ? 'Not finished' : className(s.design)), flies: (s) => !wrong(s.design), kind: (s) => `${className(s.design)}, ${classPoints(s.design)} points`,
      empty: app.server ? 'You have no ship of your own yet. Draw one, that is the best way to play. Or take a ready-made one. Everything here is free.' : 'You have no ship of your own yet. Take one to start with. Everything here is free.',
      ways: [draw, free, file.el],
      about(s) { const why = wrong(s.design); return [why && h('p', { class: 'note error', id: 'why-not' }, `It can’t fly yet. ${why}`), h('div', { class: 'deeds' }, button('More', () => void moreFor(app, s, [{ label: 'Copy to the campaign', run: toCampaign }], choose), '', { 'data-k': 'more', 'aria-haspopup': 'dialog' }), button('Delete', () => removeShip(app, s, choose), '', { 'data-k': 'scrap' }))]; },
      deeds: (s) => { const why = wrong(s.design); return [button('Change this ship', () => edit(s), why ? 'main' : '', { 'data-k': 'edit' }), button('Use in a battle', () => app.go({ screen: 'quick', ship: s.id }), why ? '' : 'main', { 'data-k': 'fly', disabled: !!why, 'aria-describedby': why ? 'why-not' : undefined })]; },
    };
  });
};
