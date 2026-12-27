/** The phone's camera, and the wait while a photo is read. */
import { h, isCalm } from '../../ui.ts';
import { Camera } from './camera.ts';
import type { Flow } from './flow.ts';
import type { View } from './types.ts';
import type { Work } from './work.ts';

const file = (camera: boolean, use: (f: File) => void) => {
  const input: HTMLInputElement = h('input', { type: 'file', accept: 'image/*', capture: camera && 'environment', onchange: () => { const f = input.files?.[0]; input.value = ''; if (f) use(f); } });
  return input;
};

/** `work` is there when this is a close-up of a blurry part. */
export function cameraView(flow: Flow, work: Work | null): View {
  const send = (photo: Blob) => flow.read(photo, work ?? undefined), away = () => (work ? flow.check(work) : flow.start());
  const video = h('video', { playsinline: true, autoplay: true, 'aria-label': 'Camera' }), hint = h('p', { class: 'hint', role: 'status' });
  video.muted = true;
  const shutter = h('button', { type: 'button', class: 'shutter', 'aria-label': 'Take the photo', disabled: true, onclick: async () => {
    shutter.disabled = true;
    const photo = await camera.take();
    if (photo) send(photo); else { shutter.disabled = false; flow.app.toast('The camera isn’t ready yet. Try again in a moment.'); }
  } });
  const cancel = h('button', { type: 'button', class: 'button', onclick: away }, 'Cancel');
  const choose = h('label', { class: 'button file' }, 'Choose photo', file(false, send));
  // Without a live picture, the phone's own camera app does it.
  const still = h('div', { class: 'still', hidden: true }, h('h1', null, work ? 'Take a close-up' : 'Take a photo of your ship'),
    h('ul', null, ...(work ? ['Go closer to the blurry part', 'Keep some clear blocks around it in view'] : ['Lay the page flat, in good light', 'Hold the phone straight above it', 'Fit the whole ship in the picture']).map((t) => h('li', null, t))),
    h('label', { class: 'button main file' }, 'Open the camera', file(true, send)));
  const el = h('div', { class: 'camera' }, video, still, hint, h('div', { class: 'shoot' }, choose, shutter, cancel));
  const camera = new Camera(video, (text, good) => { if (hint.textContent !== text) hint.textContent = text; hint.classList.toggle('good', good); });
  const open = async () => {
    const live = await camera.start(!!work);
    if (!el.isConnected) { camera.stop(); return; }
    video.hidden = shutter.hidden = !live; still.hidden = live; shutter.disabled = !live;
  };
  // Phones switch the camera off when the player looks at something else for a moment.
  const back = () => { if (document.visibilityState === 'visible') void open(); else camera.stop(); };
  document.addEventListener('visibilitychange', back);
  queueMicrotask(() => void open());
  return { el, full: true, leave: () => { document.removeEventListener('visibilitychange', back); camera.stop(); } };
}

/** Shows the photo itself with a pen line passing over it, so the wait has something to look at. */
export function readingView(photo: Blob, text: string, cancel: () => void): View & { fail: (why: string, again: () => void, other: () => void, instead?: string) => void } {
  const url = URL.createObjectURL(photo), title = h('h1', { 'data-start': true, tabindex: -1, role: 'status' }, text), note = h('p', { class: 'soft' }, 'This takes a few seconds.'), stop = h('p', null, h('button', { type: 'button', class: 'button quiet', onclick: cancel }, 'Cancel'));
  const slow = setTimeout(() => { note.textContent = 'Still reading. Big ships take a little longer.'; }, 9000);
  const words = h('div', { class: 'reading-words' }, title, note, stop), el = h('div', { class: 'sheet reading' }, h('div', { class: isCalm() ? 'scan-photo' : 'scan-photo moving' }, h('img', { src: url, alt: 'Your photo' })), words);
  return {
    el, leave: () => { clearTimeout(slow); URL.revokeObjectURL(url); },
    fail(why, again, other, instead = 'Take another photo') {
      clearTimeout(slow);
      el.classList.add('failed');
      words.replaceChildren(h('h1', { tabindex: -1 }, 'That didn’t work'), h('p', { class: 'note warning', role: 'alert' }, why), h('p', { class: 'row' }, h('button', { type: 'button', class: 'button main', onclick: other }, instead), h('button', { type: 'button', class: 'button', onclick: again }, 'Try this one again')));
    },
  };
}
