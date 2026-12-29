/** Step 1: show the page. With the camera of this device where there is one, or a picture from it, or the phone. */
import { button } from '../../pieces.ts';
import { privacyButton } from '../../privacy.ts';
import type { Place } from '../../store/types.ts';
import { h } from '../../ui.ts';
import { Camera } from './camera.ts';
import type { Flow } from './flow.ts';
import { chosen } from './chosen.ts';
import { drawables, meansFor } from './means.ts';
import { plate } from './plate.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';
import type { Work } from './work.ts';
import { zoomBar } from './zoom.ts';

/** The way to a photo that is offered first: the live camera, the phone's own camera app, or a file. */
export type Way = 'live' | 'app' | 'file';
export const firstWay = (has: { live: boolean; phone: boolean }): Way => (has.live ? 'live' : has.phone ? 'app' : 'file');

/** A file picker that looks like a button. */
function picker(label: string, look: string, camera: boolean, use: (f: File) => void) {
  const input: HTMLInputElement = h('input', { type: 'file', accept: 'image/*', capture: camera && 'environment', onchange: () => { const f = input.files?.[0]; input.value = ''; if (f) use(f); } });
  return h('label', { class: `button file ${look}` }, label, input);
}
const PLACES: readonly [Place, string][] = [['campaign', 'Campaign'], ['quick', 'Quick battle']];

/** `work` is there when this is a close-up of a blurry part, `resume` when an earlier drawing isn't finished. */
export function photoView(flow: Flow, o: { work?: Work; /** Open the camera at once. */ now?: boolean; resume?: (() => void) | null } = {}): View {
  const { work } = o, send = (photo: Blob) => void flow.read(photo, work);
  const video = h('video', { playsinline: true, autoplay: true, 'aria-label': 'Camera', hidden: true }), hint = h('p', { class: 'hint', role: 'status' });
  video.muted = true;
  const camera = new Camera(video, (text, good) => { if (hint.textContent !== text) hint.textContent = text; hint.classList.toggle('good', good); });
  const picture = h('div', { class: 'live' }, video), zoom = zoomBar(camera, picture), bed = plate(flow, send, picture, zoom.el, hint);
  const no = h('p', { class: 'note warning', role: 'status', hidden: true });

  let has = !!navigator.mediaDevices?.getUserMedia, live = false, left = false;
  const main = h('div', { class: 'way' }), choose = picker('Choose a picture instead', '', false, send);
  const show = () => {
    const way = firstWay({ live: has, phone: flow.phone });
    main.replaceChildren(way === 'live' ? button(live ? 'Take the photo' : 'Open the camera', () => void (live ? take() : open(true)), 'main') : way === 'app' ? picker('Take the photo', 'main', true, send) : picker('Choose a picture', 'main', false, send));
    choose.hidden = way === 'file';
    video.hidden = zoom.el.hidden = !live; bed.sheet.hidden = live;
    if (live) zoom.show();
    if (!live) hint.textContent = '';
  };
  async function open(asked = false) {
    const ok = await camera.start(!!work);
    if (left) { camera.stop(); return; }
    live = ok;
    if (!ok) { has = false; no.hidden = !asked; no.textContent = `The camera can’t be used here. Allow it in your browser, or ${flow.phone ? 'use the button below' : 'choose a picture'}.`; }
    show();
    // The button that was pressed is another one now.
    if (asked) main.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  }
  async function take() {
    const b = main.querySelector('button');
    if (b) b.disabled = true;
    const photo = await camera.take();
    if (left) return;
    if (photo) send(photo); else { if (b) b.disabled = false; flow.app.toast('The camera isn’t ready yet. Try again in a moment.'); }
  }
  // Phones switch the camera off when the player looks at something else for a moment.
  const back = () => { if (!live) return; if (document.visibilityState === 'visible') void open(); else camera.stop(); };
  document.addEventListener('visibilitychange', back);
  show();
  void (async () => {
    // Nobody is asked for the camera before they want it. Where they allowed it once, it is simply on.
    const allowed = has && (o.now || (await navigator.permissions?.query({ name: 'camera' as PermissionName }).then((p) => p.state === 'granted', () => false)));
    if (has && !flow.phone && !(await navigator.mediaDevices.enumerateDevices().then((l) => l.some((d) => d.kind === 'videoinput'), () => false))) { has = false; if (!left) show(); return; }
    if (allowed && !left) await open();
  })();

  const lines = work ? ['Move close to it, or zoom in.', 'Keep some clear boxes around it in view.'] : ['One free square around it is enough.', 'Blurry up close? Move back and zoom in.', 'Good light, no shadow of your hand.'];
  /** What there is to draw with, in the place the ship is for, and the list that was chosen. */
  const kit = h('section', { class: 'kit' }), have = () => {
    const list = chosen(flow.app.store), { now, later } = drawables(meansFor(flow));
    kit.replaceChildren(h('h4', null, `You can draw these${later.length ? `. ${later.length} more come later` : ''}.`), h('button', { type: 'button', class: 'button tiles-of', 'aria-label': 'What you can draw', onclick: () => flow.help('parts') }, now.flatMap(([, l]) => l.map((d) => tile(d.symbol)))),
      h('div', { class: 'ways' }, button(list ? `My list: ${list.name}, ${list.done.length} of ${list.pieces.length} done` : 'A list for a ship', () => flow.help('lists')), button('How to draw a ship', () => flow.help())));
  };
  have();
  const purpose = h('div', { class: 'tabs', role: 'group', 'aria-label': 'What the ship is for' }, PLACES.map(([place, label]) => h('button', { type: 'button', 'aria-pressed': flow.place === place, onclick: () => { flow.setPlace(place); have(); for (const b of purpose.children) b.setAttribute('aria-pressed', String(b.textContent === label)); } }, label)));
  return {
    step: 'Photo', picture: bed.el, busy: !!work,
    words: [
      h('h3', { class: 'ask', 'data-start': true }, work ? 'Show the blurry part.' : 'Show the whole ship.'), h('div', { class: 'lines' }, lines.map((t) => h('p', null, t))), no,
      !!o.resume && h('div', { class: 'note' }, h('p', null, 'Your last drawing isn’t finished.'), button('Go on with it', o.resume)),
      h('div', { class: 'ways' }, choose, !work && !flow.phone && !flow.scanner && button('Use my phone as the camera', () => flow.phoneCode())),
      !work && !flow.scanner && [flow.asks && h('div', null, h('p', { class: 'soft' }, 'The ship is for'), purpose), kit],
      !work && h('p', { class: 'soft' }, flow.server?.keeps ? 'The server keeps your photo and your corrections, so that mistakes in reading can be found and repaired.' : 'The photo is only used to read your ship. It is deleted within an hour.', ' ', privacyButton(flow.server)),
      !work && flow.scanner && h('p', { class: 'soft' }, 'The ship goes to your computer when it is done.'),
    ],
    acts: [main], ...(work && { up: { label: 'Check', go: () => void flow.check(work) } }),
    leave: () => { left = true; document.removeEventListener('visibilitychange', back); camera.stop(); bed.stop(); },
  };
}
