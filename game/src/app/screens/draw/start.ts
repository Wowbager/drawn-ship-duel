/** The first page: how to draw a ship, and how to show it to the game. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import type { SymbolId } from '../../../core/ship/design.ts';
import { blockSvg, shipSvg } from '../../../paper/index.ts';
import { topBar } from '../../pieces.ts';
import { h } from '../../ui.ts';
import type { Flow } from './flow.ts';
import type { Waiting } from './handoff.ts';
import { printSheet, saveSheet } from './sheet.ts';
import type { View } from './types.ts';

const icon = (symbol: SymbolId, w: number, height: number, side?: 'left' | 'right') => h('span', { class: 'icon', html: blockSvg({ symbol, w, h: height, side }) });
const rule = (picture: Node, title: string, text: string) => h('li', null, picture, h('div', null, h('h3', null, title), h('p', null, text)));

/** The rules that matter. Everything else is in the guide. */
const rules = () => h('ol', { class: 'rules' },
  rule(h('span', { class: 'icon', html: '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="faint-line" d="M4 0v40M14 0v40M24 0v40M34 0v40M0 4h40M0 14h40M0 24h40M0 34h40" stroke-width="1"/><path d="M20 3 34 24v11L24 32H16L6 35V24Z" stroke-width="2.6"/></svg>' }), 'Outline', 'Draw the ship from above on squared paper. The nose points up.'),
  rule(icon('reactor', 2, 2), 'Boxes', 'Fill it with boxes along the printed lines. Bigger boxes do more.'),
  rule(h('span', { class: 'icon pair' }, icon('cannon', 1, 2), icon('engine', 2, 2)), 'Symbols', 'One symbol in each box says what it is. Its size matters too.'),
  rule(icon('cannon', 2, 3, 'right'), 'Side guns', 'A small notch makes a weapon fire to that side. Leave it free.'));

const paper = (flow: Flow) => h('p', { class: 'paper-row' },
  h('button', { type: 'button', class: 'button', onclick: () => printSheet() }, 'Print squared paper'),
  h('button', { type: 'button', class: 'button quiet', onclick: () => void saveSheet().catch(() => flow.app.toast('This browser could not save the picture.')) }, 'Save it for a drawing app'),
  h('a', { class: 'button quiet', href: '#/guide' }, 'All symbols'));

const example = () => { const ship = READY_SHIPS.find((s) => s.id === 'raider') ?? READY_SHIPS[0]; return h('figure', { class: 'example', html: shipSvg(ship.design, { label: 'A drawn ship: an outline filled with boxes, one symbol in each' }) }); };

export function startView(flow: Flow, resume: (() => void) | null, waiting: Waiting | null): View {
  const lesson = h('section', { class: 'lesson' }, h('p', { class: 'lead' }, 'Draw a ship on squared paper, show it to the game, and fly it.'), h('div', { class: 'lesson-body' }, example(), rules()), paper(flow));
  const again = resume && h('p', { class: 'note again' }, 'Your last drawing isn’t finished. ', h('button', { type: 'button', class: 'button', onclick: resume }, 'Go on with it'));
  const page = (...more: (Node | null)[]) => h('div', { class: 'sheet' }, topBar('Draw a ship'), again, h('div', { class: 'halves' }, lesson, ...more));
  if (!flow.server) return { el: page(h('section', { class: 'show none' }, h('h2', null, 'Reading photos needs our server'),
    h('p', null, 'This copy of the game can’t read photos, so a drawing can’t become a ship here. Everything else works.'),
    h('p', null, 'Print a sheet and draw anyway: the paper keeps. Until then, fly one of the ready-made ships, or change a copy of one.'),
    h('a', { class: 'button main', href: '#/shipyard' }, 'Ready-made ships'))) };
  return waiting ? computerSide(flow, waiting, page) : { el: page(phoneSide(flow)) };
}

const phoneSide = (flow: Flow) => h('section', { class: 'show phone' }, h('button', { type: 'button', class: 'button main', onclick: () => flow.camera() }, 'Take a photo of your ship'));

/** The computer shows a code for the phone, and takes pictures itself by pasting, dropping or choosing. */
function computerSide(flow: Flow, waiting: Waiting, page: (...more: Node[]) => HTMLElement): View {
  const stop = new AbortController(), on = AbortSignal.any([stop.signal, flow.gone]);
  const pick = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Choose a picture of your drawing', onchange: () => { const f = pick.files?.[0]; pick.value = ''; if (f) flow.read(f); } });
  const key = /Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
  const drop = h('label', { class: 'drop' }, h('strong', null, 'Drawing on this computer?'), h('span', null, 'Copy it and press ', h('kbd', null, key), ', drop the file here, or ', h('u', null, 'choose it'), '.'), pick);
  const code = h('div', { class: 'qr' }), link = h('span', { class: 'link' }), over = h('div', { class: 'drop-here', hidden: true }, h('strong', null, 'Drop your drawing'));
  const status = h('p', { class: 'waiting', role: 'status' }, 'Making a code…');
  const el = page(h('section', { class: 'show' },
    h('h2', null, 'Drawn on paper?'), h('p', null, 'Point your phone’s camera at this code. The ship appears here when it is done.'), code, status,
    h('details', null, h('summary', null, 'It doesn’t work'), h('ul', null,
      h('li', null, 'Phone and computer must be on the same Wi-Fi.'),
      flow.server!.selfSigned && h('li', null, 'The phone warns that the connection isn’t private, because this server made its own certificate. Choose to continue.'),
      h('li', null, 'No code scanner? Type this on the phone: ', link))),
    drop), over);

  const take = (data: DataTransfer | null) => {
    const file = [...(data?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (file) flow.read(file); else flow.app.toast('That isn’t a picture. Copy the drawing itself or a screenshot of it, or choose the file.');
  };
  let depth = 0;
  const hover = (n: number) => { depth = Math.max(0, n); over.hidden = !depth; }, files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  addEventListener('paste', (e) => { e.preventDefault(); take(e.clipboardData); }, { signal: on });
  addEventListener('dragenter', (e) => { if (files(e)) { e.preventDefault(); hover(depth + 1); } }, { signal: on });
  addEventListener('dragleave', (e) => { if (files(e)) hover(depth - 1); }, { signal: on });
  addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); }, { signal: on });
  addEventListener('drop', (e) => { if (files(e)) { e.preventDefault(); hover(0); take(e.dataTransfer); } }, { signal: on });

  const quit = waiting.onCode(() => {
    const made = waiting.code;
    if (!made) { code.replaceChildren(); link.textContent = ''; status.textContent = waiting.trouble || 'Making a code…'; return; }
    code.innerHTML = made.qr;                                  // from our own server
    code.firstElementChild?.setAttribute('role', 'img'); code.firstElementChild?.setAttribute('aria-label', 'Code for your phone');
    link.textContent = made.url; status.textContent = 'Waiting for your phone';
  });
  return { el, leave: () => { stop.abort(); quit(); } };
}
