/** What the result of a mission looks like: what was gained and what it opens, or a kind word and a hint. */
import { command, DEMO, isFinished, isWon, LAST, MISSIONS, missionsWon, mostPoints, mostShips, rewardFor, type Mission, type Progress } from '../../core/campaign/progress.ts';
import { isNothing, MATERIAL_INFO, type MaterialId } from '../../core/economy/materials.ts';
import type { Unlocks } from '../../core/economy/yard.ts';
import { partInfo } from '../../core/ship/parts.ts';
import { blockSvg } from '../../paper/index.ts';
import type { Result } from './mission-fight.ts';
import { NEW_SHIP, roomInWords, type Room } from './room.ts';
import { opened, unlocksOf } from './payout.ts';
import { inWords, materialIcon, stockRow } from '../materials.ts';
import { facts, verdict } from '../outcome.ts';
import type { BattleRequest } from '../types.ts';
import { h, plural } from '../ui.ts';

type Ending = ReturnType<BattleRequest['ended']>;
const MOST = 6;

/** New materials, each with what it is for, and the parts that can be built from now on. */
function finds(before: Unlocks, after: Unlocks, added: readonly MaterialId[]): HTMLElement | false {
  // New weapons are the best news, larger sizes of old parts the least.
  const worth = (o: ReturnType<typeof opened>[number]) => (o.large ? 0 : partInfo(o.part).weapon ? 2 : 1), parts = opened(before, after).sort((a, b) => worth(b) - worth(a));
  return (added.length > 0 || parts.length > 0) && h('section', { class: 'finds' },
    added.map((m) => h('p', null, materialIcon(m), h('span', null, h('b', null, `You found ${MATERIAL_INFO[m].name.toLowerCase()}. `), MATERIAL_INFO[m].about))),
    parts.length > 0 && [h('p', { class: 'soft' }, 'New parts for your ships:'), h('ul', null, parts.slice(0, MOST).map((o) => { const i = partInfo(o.part); return h('li', null, h('span', { html: blockSvg({ symbol: i.symbol, w: o.w, h: o.h, ...(o.part === 'shotgun' && { side: 'left' as const }) }) }), o.large ? `Large ${i.name.toLowerCase()}` : i.name); }), parts.length > MOST && h('li', { class: 'soft' }, `and ${parts.length - MOST} more`))]);
}

/** A patrol is other ships than the first fleet, so what was said about that one no longer fits. */
export const aboutMission = (p: Progress, m: Mission) => (isWon(p, m.id) ? 'You won this. A new patrol holds the place now, and after every win another one.' : m.about);
/** After the end: what was passed by on the way. */
export const left = (p: Progress) => { const n = MISSIONS.length - missionsWon(p); return `${plural(n, 'fight is', 'fights are')} left, if you want ${n === 1 ? 'it' : 'them'}.`; };
/** Whether the next ship can be built. The most important news of all, so it stands out and its button is the main one. */
const nextShip = (room: Room | null) => room && h('p', { class: `note${room.short ? '' : ' warning'}` }, roomInWords(room));
const wayTo = (room: Room | null) => room && !room.short && { first: NEW_SHIP };
function victory({ reward, before, state, mission, fleet }: Result, after: Progress, room: Room | null): Ending {
  const r = reward!, again = rewardFor(after, mission, fleet).stock, extra = Math.round((r.bonus - 1) * 100);
  return {
    title: r.finished ? (DEMO ? 'The Rim is yours' : isFinished(after) ? 'The whole map is yours' : 'The map is yours') : verdict(state, ['', '']), next: { label: 'Back to the map', route: { screen: 'campaign' } }, ...wayTo(room),
    body: h('div', { class: 'news' },
      stockRow(r.stock, { plus: true, label: 'Materials gained' }),
      extra > 0 && h('p', { class: 'soft' }, `Your mixed fleet brought ${extra}% more.`),
      r.unlocks && h('p', { class: 'hot' }, `You can build ${r.unlocks}s now. The first plans are waiting in the hangar.`),
      r.command > 0 && h('p', null, h('b', null, `${plural(r.command, 'more place', 'more places')} in your fleet. `), `It has ${command(after)} now.`),
      finds(before, unlocksOf(after), r.found),
      r.finished && h('p', null, isFinished(after) ? `You won every mission, from ${MISSIONS[0].name} to ${LAST.name}. New patrols keep coming, so there is always someone to fly against.` : `You made it from ${MISSIONS[0].name} to ${LAST.name}. ${left(after)}`),
      r.finished && DEMO && h('p', { class: 'hot' }, 'This is where the demo ends. In a quick battle you can fly and fight everything that comes later.'),
      nextShip(room),
      h('p', { class: 'soft' }, `Fighting here again brings ${inWords(again)}.`)),
  };
}

function defeat({ state, mission, fleet, scrap, down }: Result, p: Progress, used: number, room: Room | null): Ending {
  const most = mostPoints(p, mission), left = most - used;
  return {
    title: verdict(state, ['', '']), ...wayTo(room),
    body: h('div', { class: 'news' }, state.winner === -1 && facts(state),
      isNothing(scrap) ? h('p', null, 'Nothing is lost, and your ships are ready to go again. Every enemy you destroy brings scrap metal, even if you lose.')
        : [stockRow(scrap, { plus: true, label: 'Scrap metal gained' }), h('p', null, `Scrap from ${plural(down, 'ship')} you destroyed. Your own ships are ready to go again.`)],
      nextShip(room),
      h('p', { class: 'note' }, isWon(p, mission.id) ? 'Every patrol is different. Look at who is waiting before you choose your ships.' : mission.about),
      !room && h('p', { class: 'soft' }, left > 0 && fleet.length < mostShips(mission) ? `You used ${used} of ${plural(most, 'place')} in your fleet. Another ship would help.` : 'It can also help to change a ship in the hangar, or to win other fights first.')),
  };
}
/** Won, but the campaign was started over in another window meanwhile and this mission isn't open there. */
const unpaid = ({ state }: Result): Ending => ({
  title: verdict(state, ['', '']), next: { label: 'Back to the map', route: { screen: 'campaign' } },
  body: h('p', null, 'The campaign was started over while you were fighting, so this win brings nothing.'),
});
export const news = (r: Result, after: Progress, used: number, room: Room | null): Ending => (r.reward ? victory(r, after, room) : r.state.winner === 0 ? unpaid(r) : defeat(r, after, used, room));
