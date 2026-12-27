/** What the buttons on a ship do. Each asks where asking makes sense, and says what happened. */
import { ENEMIES } from '../../../core/content/index.ts';
import { MIXED } from '../../../core/campaign/progress.ts';
import { scrapValue } from '../../../core/economy/yard.ts';
import { canFly } from '../../../core/ship/problems.ts';
import { sparringFor, testFlight } from '../../campaign/test-flight.ts';
import { buildShip, refitShip, scrapShip, statusOf } from '../../campaign/yard.ts';
import { inWords } from '../../materials.ts';
import { facts, verdict } from '../../outcome.ts';
import { moreFor, removeShip, type Deed } from '../../ships/more.ts';
import type { SavedShip } from '../../store/types.ts';
import type { App } from '../../types.ts';
import { dialog, h } from '../../ui.ts';

export function actions(app: App, choose: (id: string) => void) {
  const { store } = app;
  const build = (s: SavedShip) => { if (buildShip(store, s.id)) app.toast(`${s.design.name} is built and ready to fly.`); };
  const refit = (s: SavedShip) => { if (refitShip(store, s.id)) app.toast(`${s.design.name} is up to date.`); };
  const edit = (s: SavedShip) => app.go({ screen: 'editor', ship: s.id });
  /** Nothing is lost by it, so it doesn't ask. */
  const copy = (s: SavedShip) => { if (buildShip(store, s.id)) app.toast(`You have ${store.ship(s.id)!.build!.copies} of ${s.design.name} now. A different ship would bring ${Math.round(MIXED.each * 100)}% more materials.`); };

  function test(s: SavedShip) {
    app.go({ screen: 'battle', battle: testFlight(s.design, s.mods, (state) => ({
      title: verdict(state, ['', '']),
      body: h('div', null, facts(state), h('p', { style: 'margin-top:10px' }, `This was a test flight against ${ENEMIES[sparringFor(s.design)].design.name}. It brings no materials and costs nothing.`)),
    })) });
  }
  async function scrap(s: SavedShip) {
    if (!s.build) return;
    const n = s.build.copies, name = s.design.name, back = inWords(scrapValue(s.build)), yes = await dialog({ title: n > 1 ? `Take one of ${n} apart?` : `Take ${name} apart?`, body: [h('p', null, `You get everything back: ${back}.`), h('p', { class: 'soft', style: 'margin-top:10px' }, statusOf(s) === 'changed' ? 'The changed plan stays, but not the ship as it was built.' : 'The plan stays, so you can build it again.')], choices: [{ value: 'yes', label: 'Take it apart' }, { value: 'no', label: 'Keep it', look: 'main' }] });
    if (yes === 'yes' && scrapShip(store, s.id)) app.toast(n > 1 ? `One ${name} was taken apart.` : `${name} is a plan again.`);
  }
  function more(s: SavedShip) {
    const own: Deed[] = [
      ...(canFly(s.design) ? [{ label: 'Test flight', run: test }] : []),
      { label: 'Copy to quick battle', run: (now) => { store.copyShip(now.id, 'quick'); app.toast(`A copy of ${now.design.name} is ready in quick battle.`); } },
    ];
    return moreFor(app, s, own, choose);
  }
  return { build, refit, edit, copy, scrap, more, remove: (s: SavedShip) => removeShip(app, s, choose) };
}
export type Actions = ReturnType<typeof actions>;
