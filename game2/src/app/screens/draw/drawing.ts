/** Drawing a ship: photo, read, check, ship. Each step is a view of its own in one frame; this file leads from one to the next. host.ts says where that happens. */
import './draw.css';
import { DesignError } from '../../../core/ship/design.ts';
import { evenSides } from '../../../core/ship/even.ts';
import type { Up } from '../../frame.ts';
import type { Place } from '../../store/types.ts';
import type { Screen, ServerInfo, Sight } from '../../types.ts';
import { dialog, usesTouch } from '../../ui.ts';
import { ApiError, hullAround, isGone, pagePicture, readCloseup, readPhoto, readSquares, sendResult, turnPage } from './api.ts';
import { checkView } from './check.ts';
import type { Finished, Flow } from './flow.ts';
import { frame } from './frame.ts';
import { sendWaiting, Waiting } from './handoff.ts';
import type { Host } from './host.ts';
import { keepList, takeOver } from './chosen.ts';
import { helpView } from './help.ts';
import { paperOf, per, sizeAfter } from './paper-kind.ts';
import { LEARNED, lessonDone } from './steps.ts';
import { phoneView } from './phone.ts';
import { photoView } from './photo.ts';
import { cutOut, fromText, shrink } from './photos.ts';
import { readingView } from './reading.ts';
import type { Scan, View } from './types.ts';
import { blocksOf, carryOver, corrected, finish, freeName, openParcel, reopenWork, startWork, type Work } from './work.ts';

/** The server forgets a scan after an hour. */
const FRESH = 55 * 60_000;
type Kept = { work: Work; at: number; to: string | null; place?: Place };

export function drawing(app: Flow['app'], server: ServerInfo | null, host: Host): Screen {
  let place = host.place;
  const gone = new AbortController();
  let aside: Up | null = null, made: Finished | null = null;
  /** Lasts as long as the view on show. */
  let step = new AbortController();
  let view: View | null = null, waiting: Waiting | null = null;
  /** The straightened page on show, by the version it belongs to. */
  /** The photo or page this is about right now. One that couldn't be read says most. */
  let shown: Blob | null = null;
  let page: { version: string; blob: Blob; img: HTMLImageElement } | null = null;
  const names = () => app.store.ships(place).map((s) => s.design.name);
  const words = (e: unknown) => (e instanceof ApiError || e instanceof DesignError ? e.message : 'Something went wrong. Please try again.');

  async function load(w: Work) {
    if (page?.version === w.version) { shown = page.blob; return page; }
    const blob = await pagePicture(w, { stop: gone.signal, lost: flow.lost }), img = new Image(), url = URL.createObjectURL(blob);
    try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
    shown = blob;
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
  const drew = () => app.store.recall(LEARNED) === true || (['campaign', 'quick'] as const).some((p) => app.store.ships(p).some((s) => s.source === 'drawn'));
  const flow: Flow = {
    app, server, phone: usesTouch(), scanner: host.scanner, to: host.to, given: host.given ?? null, gone: gone.signal,
    get place() { return place; }, get aside() { return aside; }, asks: host.asks,
    setPlace(p) {
      place = p;
      host.moved?.(p);
    },
    step: () => AbortSignal.any([step.signal, gone.signal]),
    show(v) {
      if (gone.signal.aborted) return;
      step.abort(); step = new AbortController();
      view?.leave?.();
      view = v;
      box.show(v);
      flow.lost(false);
      const start = box.el.querySelector<HTMLElement>('[data-start]');
      if (box.el.isConnected && start) { start.tabIndex = -1; start.focus({ preventScroll: true }); }
    },
    lost(is) { box.offline.hidden = !is; },

    start() {
      if (!flow.server) { flow.show(host.without(flow)); return; }
      const resume = unfinished();
      // Someone who never drew a ship has nothing to show the camera yet. The scanner page is opened with a drawing in hand.
      if (!host.scanner && !resume && !drew()) { flow.help(); return; }
      aside = null;
      flow.show(photoView(flow, { resume }));
    },
    camera() { flow.show(photoView(flow, { now: true, resume: unfinished() })); },
    closeup(w) { flow.show(photoView(flow, { work: w, now: true })); },
    phoneCode(open) { flow.show(phoneView(flow, (waiting ??= new Waiting(flow)), open)); },
    help(tab = 'steps') {
      // From one page of the help to the next the way back stays the same.
      if (view && !view.aside) {
        const resume = view.step === 'Check' ? unfinished() : null, ship = view.step === 'Ship' ? made : null;
        aside = resume ? { label: 'Check', go: resume } : ship ? { label: 'New ship', go: () => flow.reveal({ ...ship, again: true }) } : { label: flow.server ? 'Photo' : 'Back', go: () => lessonDone(flow) };
      }
      flow.show(helpView(flow, tab));
    },

    async read(photo, closeup) {
      shown = photo;
      const { stop, fail, found } = busy(photo, closeup ? 'Adding the close-up.' : 'Reading your drawing.', () => void (closeup ? flow.check(closeup) : flow.start()), closeup ? 'Check' : undefined);
      try {
        const small = await shrink(photo), how = { stop, lost: flow.lost };
        const scan = closeup ? await readCloseup(closeup, small, how) : await sized(await readPhoto(small, how), how), w = closeup ? carryOver(closeup, startWork(scan), scan.shift) : startWork(scan);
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
      try { const p = await load(w); if (!stop.aborted) flow.show(checkView(flow, w, p.img, (now) => void again(now, 'turn'), (now, scale) => void again(now, scale))); } catch (e) {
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
    reveal(f) { made = f; flow.show(host.ready(flow, f)); },

    parcel(v) {
      let f: Finished;
      try {
        const { ship, picture, other } = openParcel(v), blob = picture && fromText(picture.jpeg);
        const s = app.store.addShip({ place, source: 'drawn', design: { ...ship, name: names().includes(ship.name) ? freeName(names()) : ship.name }, ...(blob && { picture: blob, pictureAt: picture.at }) });
        keepList(app.store, null);
        f = { id: s.id, design: s.design, picture: s.picture, at: s.pictureAt, arrived: true, ...(other && { other: { ...other.ship, name: s.design.name }, even: !other.even }) };
      } catch (e) { app.toast(`A ship arrived, but it can’t be used. ${words(e)}`); return; }
      // Someone who is busy with another drawing here isn't interrupted.
      if (view?.busy) app.toast(`${f.design.name} has arrived from your phone.`, { label: 'Look at it', run: () => flow.reveal(f) });
      else flow.reveal(f);
    },
    keep(w) { app.store.remember('draw:work', w && ({ work: w, at: Date.now(), to: flow.to, place } satisfies Kept)); },
  };

  const box = frame({ title: host.title, ...host.tools(flow) }, () => host.out(flow));

  /** What the player said about their paper settles the size of the squares where the drawing alone doesn't. */
  async function sized(scan: Scan, how: Parameters<typeof readPhoto>[1]): Promise<Scan> {
    const paper = paperOf(app.store), what = sizeAfter(paper, scan);
    if (what === 'reread') try { return await readSquares(scan, per(paper), how); } catch (e) { if (how.stop?.aborted) throw e; return scan; }
    return { ...scan, maybe: what === 'ask' };
  }
  /** Reads the same page again: turned, or with squares of another size. */
  async function again(w: Work, how: 'turn' | 1 | 2) {
    const turning = how === 'turn';
    const before = flow.step();
    if (corrected(w) && (await dialog({ title: turning ? 'Turn the page?' : 'Change the size of the squares?', body: 'The ship is read again, so your corrections are lost.', choices: [{ value: 'yes', label: turning ? 'Turn it' : 'Change it', look: 'main' }, { value: 'no', label: 'Keep it like this' }] })) !== 'yes') return;
    const p = await load(w).catch(() => null);
    if (before.aborted) return;
    if (!p) { app.toast('The page can’t be read again right now. Please try again.'); return; }
    const { stop, fail, found } = busy(p.blob, turning ? 'Turning the page.' : 'Reading it with the other squares.', () => void flow.check(w), 'Check');
    try {
      const quiet = { stop, lost: flow.lost }, read = startWork(await (turning ? turnPage(w, quiet) : readSquares(w, how, quiet))), next = turning && w.maybe ? { ...read, maybe: true } : read, fresh = await load(next);
      if (stop.aborted) return;
      flow.keep(next);
      await found(next, fresh.img);
      if (!stop.aborted) void flow.check(next);
    } catch (e) { if (!stop.aborted) { flow.lost(false); fail(words(e), () => void again(w, how), () => void flow.check(w), 'Keep it as it was'); } }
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
      flow.keep(null); keepList(app.store, null);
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

  function sight(): Sight {
    const kept = app.store.recall<Kept | null>('draw:work'), scan = (view?.step === 'Ship' && made?.picture) || shown;
    // The id and the version open the page on the server, so they stay here.
    const { id: _, version: __, ...work } = kept?.work ?? { id: '', version: '' };
    return { ...(scan && { scan }), state: { step: view?.aside ? 'Help' : view?.step, place, ...(kept && { work }) }, names: made ? [made.design.name] : [] };
  }

  if (host.help) flow.help();
  else if (!host.scanner || !server) flow.start();
  else {
    if (host.given) takeOver(app.store, host.given);
    void sendWaiting(flow);
    // Someone who just scanned the code has a drawing in front of them. Someone whose phone closed the page goes on where they were.
    const kept = app.store.recall<Kept | null>('draw:work'), on = kept?.to === host.to ? unfinished() : null;
    if (on) { flow.start(); on(); } else if (host.given?.open) flow.help(host.given.open); else if (flow.phone) flow.camera(); else flow.start();
  }
  return { el: box.el, title: host.scanner ? 'Scan a drawing' : 'Draw a ship', leave: () => { gone.abort(); view?.leave?.(); }, report: sight };
}
