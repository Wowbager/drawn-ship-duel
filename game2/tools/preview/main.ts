/** Shows the real battle picture outside the game. Open with: npx vite --port 5302, then /tools/preview/ . Add #name to start with one scene. */
import { Pilot } from '../../src/core/battle/pilot.ts';
import { idle, STEP, type BattleState } from '../../src/core/battle/types.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { createBattleView } from '../../src/view/index.ts';
import { renderHull } from '../../src/view/hull/index.ts';
import type { BattleView } from '../../src/view/types.ts';
import { HULLS, SCENES } from './scenes.ts';

const $ = (id: string) => document.getElementById(id)!, stage = $('stage'), nav = $('scenes'), hulls = $('hulls');
let view: BattleView, state: BattleState | null = null, pilots: Pilot[] = [], key = '', paused = false, calm = false, slow = 1, spare = 0, last = 0;
/** Milliseconds of our own work per frame, and how often the graphics card was asked to draw. */
const cost = { frames: 0, ms: 0, worst: 0, draws: 0, drawsNow: 0 };
for (const name of ['drawElements', 'drawArrays'] as const) {
  const real = WebGL2RenderingContext.prototype[name] as (...a: number[]) => void;
  (WebGL2RenderingContext.prototype as unknown as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...a: number[]) { cost.drawsNow++; real.apply(this, a); };
}

function open(name: string) {
  key = name; location.hash = name;
  hulls.hidden = name !== 'hulls'; stage.hidden = name === 'hulls';
  for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.scene === name));
  if (name === 'hulls') { state = null; return showHulls(); }
  const scene = SCENES[name], side = (t: 0 | 1) => scene.ships.filter((s) => s.team === t).map(({ design, metal, mods }) => ({ design, metal, mods }));
  state = createBattle({ teams: [side(0), side(1)], goal: { kind: 'lastStanding' }, seed: 5, ...(scene.page && { page: scene.page }) });
  if (scene.page) hold();
  pilots = state.ships.map((s) => new Pilot(state!, s.index));
  Object.assign(cost, { frames: 0, ms: 0, worst: 0, draws: 0 });
  view.setCalm(calm); view.load(state, null);
}
/** Keeps posed ships where they belong, and in one piece. */
function hold() {
  const { ships, release, rest = 0.4 } = SCENES[key], order = [...ships.filter((s) => !s.team), ...ships.filter((s) => s.team)];
  state!.ships.forEach((s, i) => {
    const p = order[i], resting = !!release && state!.time % release > release - rest;
    Object.assign(s, { x: p.x, y: p.y, heading: (p.turn * Math.PI) / 180, vx: 0, vy: 0, spin: 0, energy: s.stats.energy, armour: Math.max(s.armour, s.stats.armour * 0.3) });
    s.controls = { ...idle(), fire: !!p.fire && !resting, broadside: !!p.fire };
  });
}
function step() {
  if (SCENES[key].page) hold();
  else for (const s of state!.ships) if (s.alive) s.controls = pilots[s.index].think(STEP);
  state!.step(STEP);
  view.collect();
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000) * slow;
  last = now;
  if (state && !paused) advance(dt);
}
function advance(dt: number) {
  let ours = 0;
  spare += dt;
  while (spare >= STEP) {
    if (SCENES[key].page) hold(); else for (const s of state!.ships) if (s.alive) s.controls = pilots[s.index].think(STEP);
    state!.step(STEP);
    const t = performance.now(); view.collect(); ours += performance.now() - t;
    spare -= STEP;
  }
  cost.drawsNow = 0;
  const t = performance.now(); view.draw(dt, spare / STEP); ours += performance.now() - t;
  cost.frames++; cost.ms += ours; cost.worst = Math.max(cost.worst, ours); cost.draws += cost.drawsNow;
  if (cost.frames % 30 === 0) $('stats').textContent = `${(cost.ms / cost.frames).toFixed(1)} ms a frame, ${Math.round(cost.draws / cost.frames)} draw calls`;
}
function showHulls() {
  hulls.replaceChildren(...HULLS.map(({ name, design, metal, mods }) => {
    const box = document.createElement('figure'), t = performance.now(), art = renderHull(design, { metal, mods }), c = document.createElement('canvas'), ms = performance.now() - t;
    c.width = art.canvas.width; c.height = art.canvas.height; c.getContext('2d')!.drawImage(art.canvas, 0, 0); c.style.width = `${c.width * 0.75}px`;
    box.append(c, document.createElement('br'), `${name}, ${ms.toFixed(0)} ms`);
    return box;
  }));
}
const button = (text: string, run: () => void) => { const b = document.createElement('button'); b.textContent = text; b.onclick = run; nav.append(b); return b; };

view = await createBattleView(stage);
for (const [id, s] of Object.entries(SCENES)) button(s.name, () => open(id)).dataset.scene = id;
button('Hulls', () => open('hulls')).dataset.scene = 'hulls';
button('Pause', () => { paused = !paused; });
button('One step', () => { paused = true; advance(STEP); });
button('Slow', () => { slow = slow === 1 ? 0.2 : 1; });
button('Reduced motion', () => { calm = !calm; view.setCalm(calm); });
nav.insertAdjacentHTML('beforeend', '<span id="stats"></span>');
const wanted = decodeURIComponent(location.hash.slice(1));
open(wanted in SCENES || wanted === 'hulls' ? wanted : 'duel');
/** For scripts that take pictures: stop the clock and move it by hand. */
Object.assign(window, { preview: {
  open, cost, advance, step, createBattleView, pause: (v = true) => { paused = v; }, calm: (v: boolean) => { calm = v; view.setCalm(v); },
  run: (seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { step(); view.draw(STEP, 0); } },
  /** Draws only now and then, but every frame of the last quarter of a second. */
  skip: (seconds: number) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { step(); if (i > n - 15) view.draw(STEP, 0); else if (i % 6 === 5) view.draw(STEP * 6, 0); } },
  get state() { return state; }, get view() { return view; }, ready: true,
} });
requestAnimationFrame(frame);
