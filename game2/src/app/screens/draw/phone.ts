/** Step 1 on a computer with the phone as its camera: a code to scan, and what helps when that doesn't work. */
import { h } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { qrSvg } from '../../../share/index.ts';
import { chosen } from './chosen.ts';
import type { Waiting } from './handoff.ts';
import { meansFor, writeLink, type Tab } from './means.ts';
import { paperOf } from './paper-kind.ts';
import { plate } from './plate.ts';
import type { View } from './types.ts';

export function phoneView(flow: Flow, waiting: Waiting, open?: Tab): View {
  const bed = plate(flow, (f) => void flow.read(f)), code = h('div', { class: 'qr', 'data-private': true }), link = h('span', { class: 'link', 'data-private': true }), far = h('span', { class: 'link', 'data-private': true }), status = h('p', { class: 'hot', role: 'status' });
  const { local, tailscale } = flow.server!.addresses;
  const quit = waiting.onCode(() => {
    const made = waiting.code;
    if (!made) { code.replaceChildren(); link.textContent = far.textContent = ''; status.textContent = waiting.trouble || 'Making a code…'; return; }
    // The code also says what the player owns, so that the phone shows the same parts and the same list. A link that is typed stays short and goes without.
    const list = chosen(flow.app.store), paper = paperOf(flow.app.store), url = made.url.replace(/#.*$/, `#${writeLink({ to: made.id, means: meansFor(flow), open, ...(list && { pick: list }), ...(paper && { paper }) })}`);
    code.innerHTML = qrSvg(url) ?? made.qr;                    // our own, or from our own server
    code.firstElementChild?.setAttribute('role', 'img'); code.firstElementChild?.setAttribute('aria-label', 'Code for your phone');
    link.textContent = made.url; far.textContent = (tailscale ?? '') + made.url.slice(made.url.indexOf('/scan.html')); status.textContent = 'Waiting for your phone';
  });
  return {
    step: 'Photo', picture: bed.el,
    words: [
      h('h3', { class: 'ask', 'data-start': true }, 'Point your phone at this code.'), h('p', null, open ? 'It shows the same help there, and reads your drawing. Your ship appears here when it is done.' : 'It opens a scanner there, and help with drawing. Your ship appears here when it is done.'), code, status,
      h('details', null, h('summary', null, 'It doesn’t work'), h('ul', { class: 'lines' },
        h('li', null, 'Phone and computer must be on the same Wi-Fi', tailscale && ' or both on Tailscale', '.'),
        flow.server!.selfSigned && h('li', null, 'The phone warns that the connection isn’t private, because this server made its own certificate. Choose to continue.'),
        h('li', null, 'No code scanner? Type this on the phone: ', link),
        local && tailscale && flow.server!.publicUrl !== tailscale && h('li', null, 'Phone only on Tailscale? Type this instead: ', far))),
    ],
    acts: [], up: { label: open ? 'How to draw' : 'Photo', go: () => (open ? flow.help(open) : flow.start()) },
    leave: () => { quit(); bed.stop(); },
  };
}
