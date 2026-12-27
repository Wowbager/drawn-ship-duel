/** What is behind "More": the name, sharing, ways back, a test flight and the photo. */
import { ENEMIES } from '../../../core/content/index.ts';
import { isOutdated } from '../../../core/economy/yard.ts';
import { LIMITS, sameDrawing, type ShipDesign } from '../../../core/ship/design.ts';
import { evenSides } from '../../../core/ship/even.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { canFly } from '../../../core/ship/problems.ts';
import { sparringFor, testFlight } from '../../campaign/test-flight.ts';
import { facts, verdict } from '../../outcome.ts';
import { shareShip } from '../../ships/share.ts';
import type { SavedShip } from '../../store/types.ts';
import type { App } from '../../types.ts';
import { dialog, h, type Child } from '../../ui.ts';
import { compare } from './facts.ts';
import type { Session } from './session.ts';

type Act = { app: App; s: Session; ship: SavedShip; /** Modifiers when the shipyard was opened. */ before: Mods; say(text: string): void; back(d: ShipDesign, mods: Mods, text: string): void; shut(): void };

export function testShip({ app, s, ship }: Pick<Act, 'app' | 's' | 'ship'>) {
  const d = s.settled;
  const fight = testFlight(d, s.mods, (state) => ({ title: verdict(state, ['', '']), body: h('div', { class: 'test-news' }, facts(state), h('p', null, `This was a test flight against ${ENEMIES[sparringFor(d)].design.name}. It brings no materials and costs nothing.`)) }));
  app.go({ screen: 'battle', battle: { ...fight, back: { screen: 'editor', ship: ship.id } } });
}
async function photo(ship: SavedShip) {
  const url = URL.createObjectURL(ship.picture!);
  await dialog({ title: 'Your drawing', class: 'photo-dialog', body: h('img', { src: url, alt: `The photo ${ship.original.name} was made from` }), choices: [{ value: 'close', label: 'Close' }] });
  URL.revokeObjectURL(url);
}
const numbers = ({ s, ship, before }: Act) => dialog({ title: `${s.settled.name} in numbers`, body: h('dl', { class: 'numbers' }, h('p', { class: 'soft' }, ship.build ? 'Compared with the ship as it was built.' : 'Compared with the plan as you opened it.'), compare(ship.build?.design ?? s.start, s.settled, { was: ship.build?.mods ?? before, is: s.mods }).map((r) => h('div', null, h('dt', null, r.name), h('dd', null, r.change && h('small', { class: r.good ? 'better' : 'worse' }, r.change), ' ', r.now)))), choices: [{ value: 'close', label: 'Close' }] });

export function moreRows(a: Act): Child[] {
  const { s, ship } = a, d = s.settled, row = (label: string, act: () => void) => h('button', { type: 'button', class: 'row', onclick: () => { a.shut(); act(); } }, label);
  const name = h('input', { type: 'text', value: d.name, maxlength: LIMITS.name, autocomplete: 'off', enterkeyhint: 'done', onchange: () => { if (name.value.trim()) { const why = s.rename(name.value); if (why) a.say(why); } name.value = s.settled.name; }, onkeydown: (e) => { if (e.key === 'Enter') a.shut(); } });
  const built = ship.build, even = evenSides(d);
  return [
    h('label', null, 'Name', name),
    ship.place === 'campaign' && canFly(d) && row('Test flight', () => testShip(a)),
    row('All numbers', () => void numbers(a)),
    row('Share this ship', () => void shareShip(a.app, s.settled)),
    built && isOutdated({ design: d, mods: s.mods, build: built }) && row('Go back to the built version', () => a.back(built.design, built.mods, 'Back to what was built.')),
    even && row('Make both sides even', () => a.back(even, s.mods, 'Both sides of the hull are even now.')),
    !sameDrawing(ship.original, d) && row(ship.source === 'drawn' ? 'Go back to the first drawing' : 'Go back to how it came', () => a.back(ship.original, s.mods, 'Back to how it first was.')),
    ship.picture && row('See the photo', () => void photo(ship)),
  ];
}
