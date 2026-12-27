/** Drawing a ship: how to, photo, check, reveal. Each step is a view of its own; this file leads from one to the next. */
import './draw.css';
import { DesignError } from '../../../core/ship/design.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h, usesTouch } from '../../ui.ts';
import { ApiError, hullAround, isGone, pagePicture, readCloseup, readPhoto, turnPage } from './api.ts';
import { cameraView, readingView } from './capture.ts';
import { checkView } from './check.ts';
import type { Finished, Flow } from './flow.ts';
import { sendLeftover, Waiting } from './handoff.ts';
import { cutOut, fromText, shrink } from './photos.ts';
import { revealView } from './reveal.ts';
import { startView } from './start.ts';
import type { View } from './types.ts';
import { blocksOf, carryOver, corrected, finish, freeName, openParcel, reopenWork, startWork, type Work } from './work.ts';

/** The server forgets a scan after an hour. */
const FRESH = 55 * 60_000;
type Kept = { work: Work; at: number; to: string | null };

export const create: ScreenOf<'draw'> = (app) => {
  const el = h('main'), host = h('div', { class: 'view' }), offline = h('p', { class: 'offline', role: 'status', hidden: true }, 'No connection. Trying again…'), gone = new AbortController();
  /** Lasts as long as the view on show. */
  let step = new AbortController();
  el.append(host, offline);
  let view: View | null = null, waiting: Waiting | null = null;
  /** The straightened page on show, by the version it belongs to. */
  let page: { version: string; blob: Blob; img: HTMLImageElement } | null = null;
  const names = () => app.store.ships().map((s) => s.design.name);
  const words = (e: unknown) => (e instanceof ApiError || e instanceof DesignError ? e.message : 'Something went wrong. Please try again.');

  async function load(w: Work) {
    if (page?.version === w.version) return page;
    const blob = await pagePicture(w, { stop: gone.signal, lost: flow.lost }), img = new Image(), url = URL.createObjectURL(blob);
    try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
    return (page = { version: w.version, blob, img });
  }
  /** Does something slow behind a view that says so. `stop` ends when the player has gone on to something else. */
  const busy = (photo: Blob, text: string, back: () => void) => {
    const v = readingView(photo, text, back);
    flow.show(v);
    return { stop: flow.step(), fail: v.fail };
  };

  const flow: Flow = {
    app, server: app.server, phone: usesTouch(), gone: gone.signal, to: new URLSearchParams(location.hash.split('?')[1] ?? '').get('to'),
    step: () => AbortSignal.any([step.signal, gone.signal]),
    show(v) {
      if (gone.signal.aborted) return;
      step.abort(); step = new AbortController();
      view?.leave?.();
      view = v;
      el.classList.toggle('full', !!v.full);
      host.replaceChildren(v.el);
      flow.lost(false);
      scrollTo(0, 0);
      const start = v.el.querySelector<HTMLElement>('[data-start], h1');
      if (el.isConnected && start) { start.tabIndex = -1; start.focus({ preventScroll: true }); }
    },
    lost(is) { offline.hidden = !is; },

    start() {
      const kept = app.store.recall<Kept | null>('draw:work'), work = kept && Date.now() - kept.at < FRESH && flow.server ? reopenWork(kept.work) : null;
      if (flow.server && !flow.phone) waiting ??= new Waiting(flow);
      flow.show(startView(flow, work && (() => flow.check(work)), waiting));
    },
    camera() { flow.show(cameraView(flow, null)); },
    closeup(w) { flow.show(cameraView(flow, w)); },

    async read(photo, closeup) {
      const { stop, fail } = busy(photo, closeup ? 'Adding the close-up' : 'Reading your ship', () => (closeup ? flow.check(closeup) : flow.start()));
      try {
        const small = await shrink(photo), how = { stop, lost: flow.lost };
        const scan = closeup ? await readCloseup(closeup, small, how) : await readPhoto(small, how), w = closeup ? carryOver(closeup, startWork(scan), scan.shift) : startWork(scan);
        if (stop.aborted) return;
        await load(w);
        if (!stop.aborted) { flow.keep(w); void flow.check(w); }
      } catch (e) { if (!stop.aborted) { flow.lost(false); fail(words(e), () => flow.read(photo, closeup), () => (closeup ? flow.closeup(closeup) : flow.phone ? flow.camera() : flow.start())); } }
    },

    async check(w) {
      const stop = flow.step();
      try { const p = await load(w); if (!stop.aborted) flow.show(checkView(flow, w, p.img, (now) => void turn(now))); } catch (e) {
        if (stop.aborted) return;
        // The server forgot the page, but what the player checked is still here.
        if (isGone(e) && blocksOf(w).length) { await flow.finish(w); if (!stop.aborted) flow.start(); return; }
        app.toast(words(e));
      }
    },
    async finish(w) {
      const stop = flow.step(), built = await build(w, stop);
      if (built && !stop.aborted) flow.reveal(built);
    },
    reveal(f) { flow.show(revealView(flow, f)); },

    parcel(v) {
      let f: Finished;
      try {
        const { ship, picture } = openParcel(v), blob = picture && fromText(picture.jpeg);
        const s = app.store.addShip({ source: 'drawn', design: { ...ship, name: names().includes(ship.name) ? freeName(names()) : ship.name }, ...(blob && { picture: blob, pictureAt: picture.at }) });
        f = { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt, arrived: true };
      } catch (e) { app.toast(`A ship arrived, but it can’t be used. ${words(e)}`); return; }
      // Someone who is busy with another drawing here isn't interrupted.
      if (view?.el.classList.contains('check') || view?.el.classList.contains('reading')) app.toast(`${f.design.name} has arrived from your phone.`, { label: 'Look at it', run: () => flow.reveal(f) });
      else flow.reveal(f);
    },
    keep(w) { app.store.remember('draw:work', w && ({ work: w, at: Date.now(), to: flow.to } satisfies Kept)); },
  };

  async function turn(w: Work) {
    const before = flow.step();
    if (corrected(w) && (await dialog({ title: 'Turn the page?', body: 'The ship is read again, so your corrections are lost.', choices: [{ value: 'turn', label: 'Turn it', look: 'main' }, { value: 'no', label: 'Keep it like this' }] })) !== 'turn') return;
    const p = await load(w).catch(() => null);
    if (before.aborted) return;
    if (!p) { app.toast('The page can’t be turned right now. Please try again.'); return; }
    const { stop, fail } = busy(p.blob, 'Turning the page', () => void flow.check(w));
    try {
      const next = startWork(await turnPage(w, { stop, lost: flow.lost }));
      await load(next);
      if (!stop.aborted) { flow.keep(next); void flow.check(next); }
    } catch (e) { if (!stop.aborted) { flow.lost(false); fail(words(e), () => void turn(w), () => void flow.check(w), 'Keep it as it was'); } }
  }

  /**
   * From checked blocks to a saved ship, or null when the player goes back. The work is only forgotten once the ship is saved with
   * the outline that was drawn, or when the player chose to do without it.
   */
  async function build(w: Work, stop: AbortSignal): Promise<Finished | null> {
    const blocks = blocksOf(w);
    let blob: Blob | null = null, made: ReturnType<typeof finish> | null = null, simple = false;
    while (!made) {
      try {
        if (!simple) blob ??= (await load(w)).blob;
        const hull = simple ? null : await hullAround(w, blocks, { stop, lost: flow.lost, patience: 12_000 });
        if (stop.aborted) return null;
        made = finish(w, hull, freeName(names()));
      } catch (e) {
        if (stop.aborted) return null;
        flow.lost(false);
        if (simple) { console.error(e); app.toast(words(e)); return null; }
        const { title, body, again } = trouble(e);
        const next = await dialog({ title, body, choices: [...(again ? [{ value: 'again', label: 'Try again', look: 'main' as const }] : []), { value: 'simple', label: 'Use a simple outline' }, { value: 'back', label: 'Not now' }] });
        if (stop.aborted || (next !== 'again' && next !== 'simple')) return null;
        simple = next === 'simple';
      }
    }
    const { design, cut, at } = made, picture = blob && (await cutOut(blob, w.columns, cut).catch(() => null));
    if (stop.aborted) return null;
    try {
      const s = app.store.addShip({ source: 'drawn', design, ...(picture && { picture, pictureAt: at }) });
      flow.keep(null);
      return { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt, guessed: simple };
    } catch (e) { console.error(e); app.toast(words(e)); return null; }
  }
  /** What the player is told when the drawn outline can't be had. */
  function trouble(e: unknown): { title: string; body: string; again: boolean } {
    const instead = ' A simple outline goes along the blocks, and you can change it in the editor.';
    if (isGone(e)) return { title: 'The photo is gone', body: `The server only keeps photos for an hour, so it can’t follow the outline you drew any more. Your blocks are still here.${instead}`, again: false };
    if (e instanceof DesignError) return { title: 'The outline is unclear', body: `The outline you drew can’t be used: ${e.message}${instead}`, again: false };
    if (e instanceof ApiError && e.status === 0) return { title: 'No connection', body: `Your drawing is safe here. The server is needed once more, to follow the outline you drew.${instead}`, again: true };
    return { title: 'The server is busy', body: `Your drawing is safe here. The server could not follow the outline you drew just now.${instead}`, again: true };
  }

  if (flow.server) sendLeftover(flow);
  const kept = flow.to ? app.store.recall<Kept | null>('draw:work') : null, open = kept && kept.to === flow.to && Date.now() - kept.at < FRESH ? reopenWork(kept.work) : null;
  // Someone who just scanned the code has a drawing in front of them.
  if (flow.server && flow.to && flow.phone) { if (open) { flow.start(); void flow.check(open); } else flow.camera(); } else flow.start();
  return { el, title: 'Draw a ship', leave: () => { gone.abort(); view?.leave?.(); } };
};
