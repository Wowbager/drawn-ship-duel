import './intro.css';
import { ENEMIES, READY_SHIPS } from '../../../core/content/index.ts';
import type { Route, ScreenOf } from '../../types.ts';
import { dialog, h, usesTouch } from '../../ui.ts';
import { playBattle } from '../battle/play.ts';
import { Lesson, LESSONS } from './lesson.ts';

export const create: ScreenOf<'intro'> = async (app) => {
  const done = () => app.store.setSettings({ introDone: true }), home: Route = { screen: 'home' };
  const go = (to: Route) => { done(); app.go(to, { replace: true }); };
  const skip = h('button', { type: 'button', class: 'button', onclick: () => go(home) }, 'Skip');
  const dots = h('ol', { class: 'steps', 'aria-hidden': true }, LESSONS.map(() => h('li')));
  let lesson = new Lesson(), shown = -1;
  const mark = () => { const at = LESSONS.indexOf(lesson.at); if (at !== shown) [...dots.children].forEach((d, i) => { d.className = i < at ? 'done' : i === at ? 'now' : ''; }); shown = at; };

  const screen = await playBattle(app, {
    mode: 'intro', names: ['You', 'Dot'], back: home,
    setup: () => ({ teams: [[{ design: READY_SHIPS[0].design, metal: 'plain' }], [{ design: ENEMIES.dot.design, metal: 'dusk' }]], goal: { kind: 'lastStanding' }, seed: 7, noDraw: true, skill: ['hard', 'easy'],
      // Far enough apart that the practice shots don't reach the other ship.
      page: { w: 124, h: 80 } }),
    watchStep: (state, say) => {
      if (state.winner !== null) { say(null); return; }
      say(lesson.follow(state, state.ships[0], usesTouch()));
      // Practice shots don't count, or a good aim would end the lessons early. The only place outside the engine that touches a ship.
      if (lesson.waiting) state.ships[1].armour = state.ships[1].stats.armour;
      mark();
    },
    ended: () => ({ title: '' }),
  }, {
    buttons: [skip], hold: () => lesson.waiting, freely: true, leaveLabel: 'Skip the first flight',
    // A second try starts with the fight. The rest has been learned.
    started: () => { if (!lesson.waiting) lesson = new Lesson('fight'); },
    async result(state) {
      if (state.winner !== 0) {
        const again = await dialog({ title: state.winner === 1 ? 'Your ship is gone' : 'Nobody won', body: h('p', null, 'It happens. Shoot from further away, and fly off when your energy is empty.'), choices: [{ value: 'again', label: 'Try again', look: 'main' }, { value: 'on', label: 'Go on without winning' }], closable: false, wait: 900 });
        if (again === 'again') return 'again';
        if (again === null) return null;
      }
      done();
      const where = await dialog({
        title: state.winner === 0 ? 'Your first win' : 'That’s all you need', class: 'onwards', closable: false, wait: 900,
        body: h('p', null, 'In the campaign you build a fleet. In a quick battle every ship is yours.'),
        choices: [{ value: 'campaign', label: 'Campaign', look: 'main' }, { value: 'quick', label: 'Quick battle' }],
      });
      if (where) go({ screen: where as 'campaign' | 'quick' });
      return null;
    },
  });
  // Words and dots move together, however long the words are.
  const tip = screen.el.querySelector('.tip')!, advice = h('div', { class: 'advice' });
  tip.replaceWith(advice); advice.append(dots, tip);
  mark();
  return { ...screen, title: 'First flight' };
};
