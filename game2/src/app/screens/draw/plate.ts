/** The metal plate a page is laid on: with the live camera in it, or an empty sheet that takes dropped and pasted pictures. */
import { h } from '../../ui.ts';
import type { Flow } from './flow.ts';

/** `use` gets a picture that was dropped or pasted anywhere on the screen. */
export function plate(flow: Flow, use: (f: Blob) => void, ...inside: HTMLElement[]) {
  const stop = new AbortController(), on = { signal: AbortSignal.any([stop.signal, flow.gone]) }, key = /Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
  const sheet = h('div', { class: 'blank-sheet' }, h('p', null, flow.phone ? 'Lay your page flat.' : `Drop a picture of your drawing here, or copy it and press ${key}.`)), over = h('div', { class: 'drop-here', hidden: true }, 'Drop your drawing');
  const el = h('div', { class: 'plate' }, sheet, inside, h('div', { class: 'corners', 'aria-hidden': true }, h('i'), h('i'), h('i'), h('i')), over);
  if (flow.server) {
    const take = (data: DataTransfer | null) => {
      const file = [...(data?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) use(file); else flow.app.toast('That isn’t a picture. Copy the drawing itself or a screenshot of it, or choose the file.');
    };
    let depth = 0;
    const hover = (n: number) => { depth = Math.max(0, n); over.hidden = !depth; }, files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    // In an open box, such as the one for reporting a bug, pasting is for that box.
    addEventListener('paste', (e) => { if (document.querySelector('dialog[open]')) return; e.preventDefault(); take(e.clipboardData); }, on);
    addEventListener('dragenter', (e) => { if (files(e)) { e.preventDefault(); hover(depth + 1); } }, on);
    addEventListener('dragleave', (e) => { if (files(e)) hover(depth - 1); }, on);
    addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); }, on);
    addEventListener('drop', (e) => { if (files(e)) { e.preventDefault(); hover(0); take(e.dataTransfer); } }, on);
  }
  return { el, sheet, stop: () => stop.abort() };
}
