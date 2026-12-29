/** Runs one fight after another on the same picture: steps, controls, bars, pause and result. Knows nothing about where the fight comes from. */
import './battle.css';
import { Pilot } from '../../../core/battle/pilot.ts';
import { idle, STEP, type BattleSetup, type BattleState } from '../../../core/battle/types.ts';
import { secondsToDraw } from '../../../core/battle/goals.ts';
import { createBattle } from '../../../core/battle/world.ts';
import { createBattleView } from '../../../view/index.ts';
import type { App, BattleRequest, Route, Screen, Sight } from '../../types.ts';
import { dialog, h, isCalm, usesTouch, type Choice } from '../../ui.ts';
import { BattleSound } from '../../../sound/index.ts';
import { button, volume } from '../../pieces.ts';
import { freshFight, keepGlass, markGlass } from '../../glass/index.ts';
import { Clock } from './clock.ts';
import { Hud } from './hud.ts';
import { Input } from './input.ts';

const LEAVE: Partial<Record<Route['screen'], string>> = { campaign: 'Back to the map', ready: 'Change the fleet', quick: 'Change ships', hangar: 'Back to the hangar', shipyard: 'Back to the hangar', editor: 'Back to the ship', home: 'Back to the menu' };
/** Seconds the fight goes on after it is decided, and milliseconds the result waits so that nobody still tapping Fire presses a button. */
const AFTERWARDS = 1.6, WAIT = 900;

export type Extras = {
  /** While true, the other side does nothing. */
  hold?: () => boolean;
  /** Shown while paused instead of the usual way out. */
  leaveLabel?: string;
  /** Takes the place of the usual result box. Answer 'again' for another round; anything else means it has left by itself. */
  result?: (state: BattleState) => Promise<'again' | null>;
  /** The browser's back button leaves without a question. */
  freely?: boolean;
  /** A new round begins. */
  started?: (state: BattleState) => void;
};

export async function playBattle(app: App, request: BattleRequest, extras: Extras = {}): Promise<Screen> {
  const stage = h('div', { class: 'stage' }), field = h('div', { class: 'field' });
  const knob = h('div', { class: 'stick', hidden: true }, h('i')), fire = h('button', { type: 'button', class: 'button main fire', tabindex: -1 }, 'Fire');
  const pause = h('button', { type: 'button', class: 'button', onclick: () => { pause.blur(); void ask(); } }, 'Pause');
  const tip = h('p', { class: 'tip', role: 'status' });
  const hud = new Hud(request.names);
  const el = h('main', { class: 'fight', 'aria-label': 'Fight' }, h('h1', { class: 'sr-only' }, `${request.names[0]} against ${request.names[1]}`), stage, field, knob, hud.el, tip, h('div', { class: 'keys' }, pause), !request.watch && fire);
  const left = () => app.store.recall<boolean>('battle.fireLeft') === true;
  el.toggleAttribute('data-fire-left', left());

  const view = await createBattleView(stage).catch((e) => { throw new Error(`The picture of the fight could not be started. ${e}`); });
  const input = new Input(field, knob, fire), clock = new Clock(STEP), sound = new BattleSound();
  let state!: BattleState, pilots: Pilot[] = [], mine: number | null = null;
  let fought: BattleSetup | null = null;
  let ended: ReturnType<BattleRequest['ended']> | null = null;
  let mode: 'fight' | 'asking' | 'over' = 'fight', gone = false, sure = false, since = 0, last = 0, handle = 0, tipUntil = 0, then: string | null = null;

  const say = (text: string | null, seconds = Infinity) => { tip.removeAttribute('data-how'); if (text) tip.textContent = text; tip.toggleAttribute('data-gone', !text); tipUntil = text && state ? state.time + seconds : 0; };
  const leave = (to: Route = request.back) => { sure = true; app.go(to, { replace: true }); };

  /** The fight as it stands. With its seed and ships it can be fought again. */
  const sight = (): Sight => ({
    names: state.ships.map((s) => s.entrant.design.name), repaint: () => view.draw(0, clock.ahead),
    state: { mode: request.mode, watch: !!request.watch, setup: fought, seconds: Math.round(state.time * 10) / 10, winner: state.winner, flying: mine, ships: state.ships.map((s) => ({ team: s.team, alive: s.alive, x: Math.round(s.x * 100) / 100, y: Math.round(s.y * 100) / 100, heading: Math.round(s.heading * 1000) / 1000, armour: s.armour, shield: s.shield, energy: s.energy })) },
  });
  const fresh = () => createBattle(fought = request.setup());
  function start(fight = fresh()) {
    state = fight;
    pilots = state.ships.map((s) => new Pilot(state, s.index));
    mine = request.watch ? null : state.ships.find((s) => s.team === 0)?.index ?? null;
    view.setCalm(isCalm());
    view.load(state, mine);
    clock.reset(); input.clear(); sound.start(); freshFight();
    since = 0; mode = 'fight'; ended = null;
    const fights = app.store.recall<number>('battle.count') ?? 0;
    const keys = request.watch || request.mode === 'intro' || fights >= 3 ? '' : usesTouch() ? 'Drag where you want to go. Hold Fire to shoot.' : 'Steer with the arrow keys, fire with space.';
    if (!request.watch) app.store.remember('battle.count', fights + 1);
    // One thing at a time: how to fly, then what to do in this fight.
    then = keys ? request.tip ?? null : null;
    say(keys || request.tip || null, keys ? 6 : 8);
    // Nobody needs to be told how to steer while steering.
    tip.toggleAttribute('data-how', !!keys);
    extras.started?.(state);
    hud.show(state, mine);
    resize();
  }

  function restart() {
    try { last = 0; start(); handle ||= requestAnimationFrame(frame); } catch (e) { console.error(e); void broken(); }
  }

  function step() {
    for (const s of state.ships) {
      if (!s.alive) continue;
      s.controls = s.index === mine ? (state.winner === null ? input.read(s.heading) : { ...idle(), broadside: true }) : s.team === 1 && extras.hold?.() ? idle() : pilots[s.index].think(STEP);
    }
    state.step(STEP);
    view.collect();
    sound.step(state, mine);
    markGlass(state, mine);
    // At once, not when the result shows: a won star must be kept even if the player leaves before that.
    if (state.winner !== null && !ended) { ended = request.ended(state); keepGlass(app.store); }
    if (mine !== null && !state.ships[mine].alive && state.winner === null) {
      const next = state.ships.find((s) => s.team === 0 && s.alive);
      if (next) { mine = next.index; view.setPilot(mine); say(`That ship is lost. You now fly ${next.entrant.design.name}.`, 5); }
    }
    request.watchStep?.(state, (text) => say(text));
  }

  function frame(now: number) {
    handle = requestAnimationFrame(frame);
    const seconds = last ? Math.max(0, (now - last) / 1000) : 0;
    last = now;
    if (mode === 'asking') return;
    try {
      for (let n = clock.advance(seconds); n > 0; n--) step();
      view.draw(Math.min(0.1, seconds), clock.ahead);
      hud.show(state, mine);
      const quiet = state.winner === null ? Math.ceil(secondsToDraw(state)) : 99;
      if (quiet <= 15) say(`Nobody is doing damage. Draw in ${quiet}.`, 1.5);
      if (state.time > tipUntil) { if (then) { say(then, 8); then = null; } else tip.toggleAttribute('data-gone', true); }
      if (mode === 'fight' && state.winner !== null && (since += Math.min(0.4, seconds)) > AFTERWARDS) void result();
    } catch (e) { cancelAnimationFrame(handle); handle = 0; sound.hush(); console.error(e); void broken(); }
  }

  const controls = () => (request.watch ? null : h('div', { class: 'help' },
    usesTouch()
      ? [h('p', null, 'Drag anywhere. The ship turns that way, then flies there while you hold. Hold Fire to shoot.'),
        h('button', { type: 'button', class: 'button quiet', onclick: (e) => { const now = !left(); app.store.remember('battle.fireLeft', now); el.toggleAttribute('data-fire-left', now); (e.currentTarget as HTMLElement).textContent = moveFire(now); resize(); } }, moveFire(left()))]
      : h('p', null, 'Arrow keys or WASD steer and push. Space fires. Escape pauses, R starts again.'),
    h('p', null, 'Side weapons fire by themselves. They wait while the tanks are low.')));
  const bug = () => button('Report a bug', app.report, 'quiet');
  const moveFire = (isLeft: boolean) => `Put Fire on the ${isLeft ? 'right' : 'left'}`;
  const leaveLabel = extras.leaveLabel ?? LEAVE[request.back.screen] ?? 'Leave';

  const toMap = request.back.screen === 'ready' ? [{ value: 'map' as const, label: 'Back to the map' }] : [];

  /** Pauses. With `leaving`, somebody pressed the browser's back button. Gives back whether they go. */
  async function ask(leaving = false): Promise<boolean> {
    if (mode !== 'fight' || gone || state.winner !== null) return mode === 'over' || state.winner !== null;
    mode = 'asking';
    input.clear(); sound.hush();
    const choices: Choice<'on' | 'again' | 'map' | 'leave'>[] = [{ value: 'on', label: leaving ? 'Keep fighting' : 'Go on', look: 'main' }, ...(leaving ? [] : [{ value: 'again' as const, label: 'Start again' }]), { value: 'leave', label: leaveLabel }, ...(leaving ? [] : toMap)];
    asked = dialog({ title: leaving ? 'Leave this fight?' : 'Paused', body: leaving ? undefined : [controls(), h('div', { class: 'also' }, volume(app.store), bug())], choices, class: 'paused' });
    const answer = await asked;
    if (gone) return true;
    // Pressing back while paused asks the other question instead.
    if (swapping) { swapping = false; mode = 'fight'; return false; }
    mode = 'fight'; clock.reset(); last = 0;
    if (answer === 'again') restart();
    if (answer === 'leave') { if (leaving) return true; leave(); }
    if (answer === 'map') leave({ screen: 'campaign' });
    return false;
  }
  let asked: Promise<unknown> | null = null, swapping = false;

  async function result() {
    mode = 'over';
    input.clear();
    if (extras.result) { if (await extras.result(state) === 'again' && !gone) restart(); return; }
    const r = (ended ??= request.ended(state)), choices: Choice<'first' | 'next' | 'again' | 'map' | 'leave'>[] = [];
    if (r.first) choices.push({ value: 'first', label: r.first.label, look: 'main' });
    if (r.next) choices.push({ value: 'next', label: r.next.label, ...(!r.first && { look: 'main' }) });
    choices.push({ value: 'again', label: request.watch ? 'Watch again' : 'Fight again', ...(!r.next && !r.first && { look: 'main' }) });
    if (!r.next) choices.push({ value: 'leave', label: leaveLabel }, ...toMap);
    const answer = await dialog({ title: r.title, body: [r.body, bug()], choices, closable: false, wait: WAIT, class: 'result' });
    if (gone) return;
    if (answer === 'again') restart(); else leave(answer === 'first' ? r.first!.route : answer === 'next' ? r.next!.route : answer === 'map' ? { screen: 'campaign' } : undefined);
  }
  async function broken() {
    mode = 'over';
    const answer = await dialog({ title: 'The fight stopped', body: [h('p', null, 'Something went wrong in this fight. Your ships and your progress are safe.'), bug()], choices: [{ value: 'again', label: 'Fight again', look: 'main' }, { value: 'leave', label: leaveLabel }], closable: false });
    if (gone) return;
    if (answer === 'again') restart(); else leave();
  }

  const stop = new AbortController(), o = { signal: stop.signal };
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); void ask(); }
    if (e.code === 'KeyR' && mode === 'fight' && state.winner === null) restart();
  }, o);
  // R works on the pause and result boxes too, once the result has been there for a moment.
  addEventListener('keydown', (e) => {
    // Somebody typing a bug report over a paused fight means the letter.
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || document.querySelector('dialog.report[open]')) return;
    const labels = ['Start again', 'Fight again', 'Watch again'];
    [...document.querySelectorAll<HTMLButtonElement>('dialog[open] .dialog-choices button')].find((b) => labels.includes(b.textContent ?? ''))?.click();
  }, { ...o, capture: true });
  addEventListener('blur', () => { if (!request.watch) void ask(); }, o);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ask(); }, o);
  const unwatch = app.store.onChange(() => view.setCalm(isCalm()));

  const resize = () => {
    const box = el.getBoundingClientRect();
    if (!box.width) return;
    const upright = box.height > box.width;
    // Held upright, thumbs work in the lowest third, so the fight stays above it. Sideways it keeps clear of Fire and Pause; on a low screen ships may still pass behind the bars.
    const thumbs = !!fire.offsetParent, side = thumbs && !upright ? 90 : 0, tall = box.height > 600;
    const bars = hud.reach(box);
    el.style.setProperty('--bars', `${bars}px`);
    view.setInsets({ left: left() ? side : 0, right: left() ? 0 : side, top: upright || tall ? bars + (upright && thumbs ? 24 : 0) : 56, bottom: upright && thumbs ? Math.max(190, box.height * 0.3) : 0 });
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(el);

  function tidyUp() {
    gone = true;
    cancelAnimationFrame(handle);
    keepGlass(app.store); stop.abort(); input.destroy(); sound.end(); watcher.disconnect(); unwatch(); view.destroy();
    delete (window as { duel?: unknown }).duel;
  }

  // Without a first fight there is no screen that could be left later, so nothing may stay behind.
  try {
    const first = fresh();
    await view.prepare(first);
    start(first); view.warm();
  } catch (e) { tidyUp(); throw e; }
  handle = requestAnimationFrame(frame);
  // For poking at a fight from the browser's console, and for our own checks in the browser.
  Object.assign(window, { duel: { get state() { return state; }, get mode() { return mode; }, get mine() { return mine; } } });

  return {
    el, title: 'Fight',
    mayLeave: async () => {
      if (sure || extras.freely || mode === 'over' || request.watch || state.winner !== null) return true;
      if (mode === 'asking') { swapping = true; document.querySelector<HTMLDialogElement>('dialog.paused[open]')?.close(); await asked; await Promise.resolve(); }
      return ask(true);
    },
    leave: tidyUp, report: sight,
  };
}
