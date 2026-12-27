/** Drawing a ship: photo, read, check, ship. Each step is a view of its own in one frame; this file leads from one to the next. host.ts says where that happens. */
import './draw.css';
import { DesignError } from '../../../core/ship/design.ts';
import { evenSides } from '../../../core/ship/even.ts';
import type { Place } from '../../store/types.ts';
import type { Screen, ServerInfo } from '../../types.ts';
import { dialog, usesTouch } from '../../ui.ts';
import { ApiError, hullAround, isGone, pagePicture, readCloseup, readPhoto, sendResult, turnPage } from './api.ts';
import { checkView } from './check.ts';
import type { Finished, Flow } from './flow.ts';
import { frame } from './frame.ts';
import { sendWaiting, Waiting } from './handoff.ts';
import type { Host } from './host.ts';
import { lessonView } from './lesson.ts';
import { phoneView } from './phone.ts';
import { photoView } from './photo.ts';
import { cutOut, fromText, shrink } from './photos.ts';
import { readingView } from './reading.ts';
import type { View } from './types.ts';
import { blocksOf, carryOver, corrected, finish, freeName, openParcel, reopenWork, startWork, type Work } from './work.ts';

/** The server forgets a scan after an hour. */
const FRESH = 55 * 60_000;
type Kept = { work: Work; at: number; to: string | null; place?: Place };

export function drawing(app: Flow['app'], server: ServerInfo | null, host: Host): Screen {
  let place = host.place;
  const box = frame((v, p) => host.dock(v, p, flow)), gone = new AbortController();
  /** Lasts as long as the view on show. */
  let step = new AbortController();
  let view: View | null = null, waiting: Waiting | null = null;
  /** The straightened page on show, by the version it belongs to. */
  let page: { version: string; blob: Blob; img: HTMLImageElement } | null = null;
  const names = () => app.store.ships(place).map((s) => s.design.name);
  const words = (e: unknown) => (e instanceof ApiError || e instanceof DesignError ? e.message : 'Something went wrong. Please try again.');

  async function load(w: Work) {
    if (page?.version === w.version) return page;
    const blob = await pagePicture(w, { stop: gone.signal, lost: flow.lost }), img = new Image(), url = URL.createObjectURL(blob);
    try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
    return (page = { version: w.version, blob, img });
  }
  /** Does something slow behind a view that says so. `stop` ends when the player has gone on to something else. */
  const busy = (photo: Blob, text: string, back: () => void, word?: string) => {
    const v = readingView(photo, text, back, word);
    flow.show(v);
    return { stop: flow.step(), fail: v.fail, found: v.found };
  };

  /** Goes on with a drawing that was left before its ship was made. */
  const unfinished = () => {
    const kept = app.store.recall<Kept | null>('draw:work'), work = kept && Date.now() - kept.at < FRESH ? reopenWork(kept.work) : null;
    return work && (() => { flow.setPlace(kept!.place ?? place); void flow.check(work); });
  };
  const flow: Flow = {
    app, server, phone: usesTouch(), scanner: host.scanner, to: host.to, gone: gone.signal,
    get place() { return place; },
    setPlace(p) {
      place = p;
      host.moved?.(p);
      if (view) box.redock(view, p);
    },
    step: () => AbortSignal.any([step.signal, gone.signal]),
    show(v) {
      if (gone.signal.aborted) return;
      step.abort(); step = new AbortController();
      view?.leave?.();
      view = v;
      box.show(v, place);
      flow.lost(false);
      const start = box.el.querySelector<HTMLElement>('[data-start]');
      if (box.el.isConnected && start) { start.tabIndex = -1; start.focus({ preventScroll: true }); }
    },
    lost(is) { box.offline.hidden = !is; },

    start() {
      if (!flow.server) { flow.show(host.without(flow)); return; }
      flow.show(photoView(flow, { resume: unfinished() }));
    },
    camera() { flow.show(photoView(flow, { now: true, resume: unfinished() })); },
    closeup(w) { flow.show(photoView(flow, { work: w, now: true })); },
    phoneCode() { flow.show(phoneView(flow, (waiting ??= new Waiting(flow)))); },
    lesson() { flow.show(lessonView(flow)); },

    async read(photo, closeup) {
      const { stop, fail, found } = busy(photo, closeup ? 'Adding the close-up.' : 'Reading your drawing.', () => void (closeup ? flow.check(closeup) : flow.start()), closeup ? 'Back' : undefined);
      try {
        const small = await shrink(photo), how = { stop, lost: flow.lost };
        const scan = closeup ? await readCloseup(closeup, small, how) : await readPhoto(small, how), w = closeup ? carryOver(closeup, startWork(scan), scan.shift) : startWork(scan);
        if (stop.aborted) return;
        const p = await load(w);
        if (stop.aborted) return;
        flow.keep(w);
        await found(w, p.img);
        if (!stop.aborted) void flow.check(w);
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
    reveal(f) { flow.show(host.ready(flow, f)); },

    parcel(v) {
      let f: Finished;
      try {
        const { ship, picture, other } = openParcel(v), blob = picture && fromText(picture.jpeg);
        const s = app.store.addShip({ place, source: 'drawn', design: { ...ship, name: names().includes(ship.name) ? freeName(names()) : ship.name }, ...(blob && { picture: blob, pictureAt: picture.at }) });
        f = { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt, arrived: true, ...(other && { other: { ...other.ship, name: s.design.name }, even: !other.even }) };
      } catch (e) { app.toast(`A ship arrived, but it can’t be used. ${words(e)}`); return; }
      // Someone who is busy with another drawing here isn't interrupted.
      if (view?.busy) app.toast(`${f.design.name} has arrived from your phone.`, { label: 'Look at it', run: () => flow.reveal(f) });
      else flow.reveal(f);
    },
    keep(w) { app.store.remember('draw:work', w && ({ work: w, at: Date.now(), to: flow.to, place } satisfies Kept)); },
  };

  async function turn(w: Work) {
    const before = flow.step();
    if (corrected(w) && (await dialog({ title: 'Turn the page?', body: 'The ship is read again, so your corrections are lost.', choices: [{ value: 'turn', label: 'Turn it', look: 'main' }, { value: 'no', label: 'Keep it like this' }] })) !== 'turn') return;
    const p = await load(w).catch(() => null);
    if (before.aborted) return;
    if (!p) { app.toast('The page can’t be turned right now. Please try again.'); return; }
    const { stop, fail, found } = busy(p.blob, 'Turning the page.', () => void flow.check(w), 'Back');
    try {
      const next = startWork(await turnPage(w, { stop, lost: flow.lost }));
      const turned = await load(next);
      if (stop.aborted) return;
      flow.keep(next);
      await found(next, turned.img);
      if (!stop.aborted) void flow.check(next);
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
        // The ship is as good as done: what the player corrected may help the scanner, but must never hold anything up.
        if (server?.keeps) void sendResult(w, blocks, hull ?? []).catch(() => {});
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
    const { design: drawn, cut, at } = made, even = evenSides(drawn), design = even ?? drawn, picture = blob && (await cutOut(blob, w.columns, cut).catch(() => null));
    if (stop.aborted) return null;
    try {
      const s = app.store.addShip({ place, source: 'drawn', design, ...(picture && { picture, pictureAt: at }) });
      flow.keep(null);
      return { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt, guessed: simple, ...(even && { other: { ...drawn, name: s.design.name }, even: true }) };
    } catch (e) { console.error(e); app.toast(words(e)); return null; }
  }
  /** What the player is told when the drawn outline can't be had. */
  function trouble(e: unknown): { title: string; body: string; again: boolean } {
    const instead = ' A simple outline goes along the boxes, and you can change it in the shipyard.';
    if (isGone(e)) return { title: 'That took a while', body: `The server only has a page ready for an hour, so it can’t follow the outline you drew any more. Your boxes are still here.${instead}`, again: false };
    if (e instanceof DesignError) return { title: 'The outline is unclear', body: `The outline you drew can’t be used: ${e.message}${instead}`, again: false };
    if (e instanceof ApiError && e.status === 0) return { title: 'No connection', body: `Your drawing is safe here. The server is needed once more, to follow the outline you drew.${instead}`, again: true };
    return { title: 'The server is busy', body: `Your drawing is safe here. The server could not follow the outline you drew just now.${instead}`, again: true };
  }

  if (!host.scanner || !server) flow.start();
  else {
    void sendWaiting(flow);
    // Someone who just scanned the code has a drawing in front of them. Someone whose phone closed the page goes on where they were.
    const kept = app.store.recall<Kept | null>('draw:work'), on = kept?.to === host.to ? unfinished() : null;
    if (on) { flow.start(); on(); } else if (flow.phone) flow.camera(); else flow.start();
  }
  return { el: box.el, title: host.scanner ? 'Scan a drawing' : 'Draw a ship', leave: () => { gone.abort(); view?.leave?.(); } };
}
