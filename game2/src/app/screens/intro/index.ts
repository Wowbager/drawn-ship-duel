import './intro.css';
import { ENEMIES, READY_SHIPS } from '../../../core/content/index.ts';
import type { Route, ScreenOf } from '../../types.ts';
import { lessonHead } from '../../frame.ts';
import { cameFrom } from '../../navigation.ts';
import { dialog, h, usesTouch, type Child } from '../../ui.ts';
import { playBattle } from '../battle/play.ts';
import { Lesson, LESSONS, type LessonId } from './lesson.ts';

/** The keys as they lie on the keyboard, with those to press lit up. */
const KEYS: Partial<Record<LessonId, string[]>> = { turn: ['←', '→'], push: ['↑'], fire: ['space'], empty: ['space'], refill: [] };
const keyboard = (at: LessonId): Child => KEYS[at] && h('div', { class: 'keyboard', 'aria-hidden': true }, ['←', '↑', '→', 'space'].map((k) => h('kbd', { class: KEYS[at]!.includes(k) ? 'now' : '' }, k)));
/** A thumb that shows how to drag. For firing, the button itself lights up. */
const thumb = (at: LessonId): Child => (at === 'turn' || at === 'push') && h('div', { class: `thumb ${at}`, 'aria-hidden': true }, h('i'));

export const create: ScreenOf<'intro'> = async (app) => {
  const done = () => app.store.setSettings({ introDone: true }), home: Route = cameFrom(app.from());
  const go = (to: Route) => { done(); app.go(to, { replace: true }); };
  const head = h('div'), cue = h('div', { class: 'cue' }), bar = h('i'), way = h('div', { class: 'way-done', 'aria-hidden': true }, bar);
  let lesson = new Lesson(), shown = -1, least = Infinity;
  const mark = () => { const at = LESSONS.indexOf(lesson.at); if (at === shown) return;
    head.replaceChildren(lessonHead({ at, of: LESSONS.length, skip: () => go(home) })); shown = at;
    const show = usesTouch() ? thumb(lesson.at) : keyboard(lesson.at);
    cue.replaceChildren(...(show instanceof Node ? [show] : [])); way.hidden = !lesson.waiting;
    // Lights up the energy bar and the Fire button while they are what this step is about (intro.css).
    screen.el.dataset.lesson = lesson.at;
  };

  const screen = await playBattle(app, {
    mode: 'intro', names: ['You', 'Dot'], back: home,
    setup: () => ({ teams: [[{ design: READY_SHIPS[0].design, metal: 'plain' }], [{ design: ENEMIES.dot.design, metal: 'dusk' }]], goal: { kind: 'lastStanding' }, seed: 7, noDraw: true, skill: ['hard', 'easy'],
      // Far enough apart that the practice shots don't reach the other ship.
      page: { w: 124, h: 80 } }),
    watchStep: (state, say) => {
      if (state.winner !== null) { say(null); return; }
      say(lesson.follow(state, state.ships[0], usesTouch()));
      bar.style.setProperty('--done', lesson.done(state.ships[0]).toFixed(3));
      // Nothing flows back while the tanks are to be emptied, so that firing in short bursts gets there too.
      least = lesson.at === 'empty' ? Math.min(least, state.ships[0].energy) : Infinity;
      if (lesson.at === 'empty') state.ships[0].energy = least;
      // Practice shots don't count, or a good aim would end the lessons early. This and the energy above are the only places outside the engine that touch a ship.
      if (lesson.waiting) state.ships[1].armour = state.ships[1].stats.armour;
      mark();
    },
    ended: () => ({ title: '' }),
  }, {
    hold: () => lesson.waiting, freely: true, leaveLabel: 'Skip the first flight',
    // A second try starts with the fight. The rest has been learned.
    started: () => { if (!lesson.waiting) lesson = new Lesson('fight'); },
    async result(state) {
      if (state.winner !== 0) {
        const again = await dialog({ title: state.winner === 1 ? 'Your ship is gone' : 'Nobody won', body: h('p', null, 'Shoot from further away, and fly off when your energy is empty.'), choices: [{ value: 'again', label: 'Try again', look: 'main' }, { value: 'on', label: 'Go on without winning' }], closable: false, wait: 900 });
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
  // The words of the lesson stand in one box with how far it is and the way out.
  const tip = screen.el.querySelector('.tip')!, advice = h('div', { class: 'advice' });
  tip.replaceWith(advice); advice.append(head, h('div', { class: 'to-do' }, cue, tip), way);
  mark();
  return { ...screen, title: 'First flight' };
};
