/** The battle picture. It reads the fight and never changes it. */
import 'pixi.js/unsafe-eval'; // lets PixiJS run on pages that forbid generated code
import { Container, WebGLRenderer } from 'pixi.js';
import { STEP, type BattleState } from '../core/battle/types.ts';
import type { BattleView, CreateBattleView } from './types.ts';
import { Camera, type Insets } from './battle/camera.ts';
import { drawMarks } from './battle/marks.ts';
import { drawingPixels } from './battle/drawing.ts';
import { sharpness } from './battle/sharpness.ts';
import { ShipLook } from './battle/ship.ts';
import { Space } from './battle/space.ts';
import { Effects } from './effects/index.ts';
import { Sparks } from './effects/sparks.ts';
import type { Stage } from './effects/stage.ts';
import { makeAtlas } from './gpu/atlas.ts';
import { Painter } from './gpu/painter.ts';
import { askHull, hullPlan } from './hull/index.ts';

/** Shown behind the canvas, so that a lost graphics card never means a white screen. */
const BACKDROP = 'linear-gradient(105deg, #0f1b20, #090c0f 50%, #1c130f)';

export const createBattleView: CreateBattleView = async (host) => {
  const renderer = new WebGLRenderer(), density = () => sharpness.on(window.devicePixelRatio || 1);
  await renderer.init({ width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight), background: 0x090c0f, antialias: false, resolution: density(), autoDensity: true, skipExtensionImports: true });
  const canvas = renderer.canvas, before = host.style.background;
  canvas.style.display = 'block'; canvas.setAttribute('aria-hidden', 'true');
  host.style.background = BACKDROP;
  host.append(canvas);

  const atlas = makeAtlas(), space = new Space(), effects = new Effects(), camera = new Camera(), sparks = new Sparks();
  const root = new Container(), scene = new Container(), fleet = new Container(), under = new Painter(atlas), over = new Painter(atlas), marks = new Painter(atlas);
  // From the bottom: clouds and bubbles, webs and trails, ships, the veil of acid, shots and sparks. Later objectives go right above the edge.
  scene.addChild(space.edge, ...effects.below, under.mesh, fleet, ...effects.above, over.mesh);
  root.addChild(space.layer, scene, marks.mesh);
  marks.pixel = 1;

  let stage: Stage | null = null, pilot: number | null = null, insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 }, calm = false, tremble = 0, clock = 0, part = 0, lost = false, closed = false;

  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (closed || w < 1 || h < 1) return;
    renderer.resize(w, h, density());
    if (stage) draw(0, part);
  };
  const watcher = new ResizeObserver(fit);
  watcher.observe(host);
  const onLost = () => { lost = true; canvas.style.visibility = 'hidden'; }, onBack = () => { lost = false; canvas.style.visibility = ''; };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);

  const clear = () => {
    effects.clear(); sparks.clear();
    for (const s of stage?.ships ?? []) s.destroy();
    stage = null;
  };

  const collect = () => {
    if (!stage) return;
    for (const e of stage.state.events) {
      if (e.kind === 'hurt') {
        const s = stage.ships[e.ship], at = s.damage.hit(e.local, e.damage);
        if (at) { const p = s.toWorld(at.x, at.y); s.ember(); s.flash(at.x, at.y, 1.8, 0xff7a2a, 0.8, 0.35); sparks.spray(p.x, p.y, 0, Math.PI, 5, 0xffc890, 0.8); sparks.smoke(p.x, p.y, 0.25, 0.8, 0x463e3a, 0.4, 0.8); }
      } else if (e.kind === 'shieldHit') { const s = stage.ships[e.ship], p = s.ship.toLocal(e.x, e.y); s.shieldHit(p.x, p.y, Math.min(0.8, 0.12 + e.damage * 0.1)); }
      effects.on(e, stage);
    }
    effects.step(stage);
  };

  function draw(dt: number, ahead: number) {
    if (!stage || lost || closed) return;
    const screen = { width: renderer.screen.width, height: renderer.screen.height }, { ships } = stage;
    part = ahead; clock += dt;
    for (const s of ships) s.place(ahead);
    camera.update(stage.state.ships, pilot, screen, insets, dt);
    tremble = Math.min(0.3, tremble) * Math.exp(-7 * dt);
    const z = camera.zoom, shake = calm ? 0 : tremble * z;
    scene.scale.set(z);
    // Two slow waves instead of random jumps: it should feel like a push, not like noise.
    scene.position.set(camera.midX - camera.x * z + Math.sin(clock * 47) * shake * 0.5, camera.midY - camera.y * z + Math.cos(clock * 39) * shake * 0.5);
    space.draw(screen.width, screen.height, camera.x, camera.y);
    stage.pixel = under.pixel = over.pixel = 1 / z / renderer.resolution;
    under.begin(); over.begin(); marks.begin();
    effects.draw(stage, dt);
    for (const s of ships) s.draw(stage, dt);
    sparks.draw(stage, dt);
    drawMarks(marks, atlas, ships, pilot, camera, screen, insets);
    under.end(); over.end(); marks.end();
    renderer.render(root);
  }

  const view: BattleView = {
    async prepare(state) {
      const ships = state.ships.map((s) => ({ design: s.entrant.design, coat: { metal: s.entrant.metal, mods: s.entrant.mods, side: s.team } })), arts = await Promise.allSettled(ships.map((s) => askHull(s.design, s.coat, { battle: true })));
      for (const [i, art] of arts.entries()) {
        // One that can't be painted tells `load` why.
        if (closed || art.status === 'rejected') continue;
        drawingPixels(ships[i].design, hullPlan(ships[i].design), [art.value.x, art.value.y]);
        await new Promise((r) => setTimeout(r, 0));
      }
    },
    warm() { const away = effects.warm(); try { draw(0, 0); } finally { away(); } },
    load(state: BattleState, mine) {
      clear();
      pilot = mine; tremble = 0; part = 0; sharpness.again();
      const random = Math.random;
      sparks.calm = calm;
      stage = {
        state, atlas, sparks, under, over, calm, pixel: 0.05, random, ships: state.ships.map((s) => new ShipLook(s, calm, random)),
        moved: (o) => ({ x: o.x + o.vx * part * STEP, y: o.y + o.vy * part * STEP }), shake: (k) => { tremble += k; },
      };
      fleet.addChild(...stage.ships.map((s) => s.root));
      space.load(state.page); camera.page = state.page;
      camera.update(state.ships, pilot, renderer.screen, insets, 0, true);
    },
    setPilot(ship) { pilot = ship; },
    collect,
    draw(dt, ahead) { if (!lost && sharpness.watch(dt, window.devicePixelRatio || 1)) renderer.resize(renderer.screen.width, renderer.screen.height, density()); draw(dt, ahead); },
    setInsets(i) { const same = Object.values(insets).every((v) => !v); insets = i; if (same && stage) camera.update(stage.state.ships, pilot, renderer.screen, insets, 0, true); },
    setCalm(v) { calm = sparks.calm = v; if (stage) stage.calm = v; },
    destroy() {
      if (closed) return;
      closed = true;
      watcher.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack);
      clear(); effects.destroy(); space.destroy();
      for (const p of [under, over, marks]) p.destroy();
      root.destroy({ children: true });
      atlas.texture.destroy(true);
      renderer.destroy({ removeView: true });
      host.style.background = before;
    },
  };
  return view;
};
