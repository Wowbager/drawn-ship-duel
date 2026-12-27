/** Step 4 on the scanner page: the ship is finished and goes to the computer. Everything else about it happens there. */
import { classOf, classPoints } from '../../../core/ship/classes.ts';
import { button } from '../../pieces.ts';
import { armed } from '../../ships/ship-card.ts';
import { h } from '../../ui.ts';
import type { Finished, Flow } from './flow.ts';
import { sendShip, type Delivery } from './handoff.ts';
import { launch } from './launch.ts';
import type { View } from './types.ts';

const SENT: Record<Delivery, string> = {
  sending: 'Sending it to your computer…', done: 'It is on your computer now. Go on there.',
  waiting: 'Your computer doesn’t answer right now. The ship is safe on this phone and is sent as soon as it can be.',
  expired: 'The code on your computer has run out. The ship is safe on this phone. Scan the new code, and it is sent.',
  unlinked: 'The ship is safe on this phone. To send it, open the game on your computer, choose “New ship from a drawing” and “Use my phone as the camera”, then scan the code.',
  refused: 'Your computer could not take this ship. Please scan the drawing again.',
};
export function sentView(flow: Flow, f: Finished): View {
  const show = launch(f, {}), sent = h('p', { class: 'note', role: 'status' }), c = classOf(f.design), points = classPoints(f.design);
  void sendShip(flow, f, (d) => { sent.textContent = SENT[d]; sent.classList.toggle('warning', d !== 'sending' && d !== 'done'); }).catch(() => {});
  return {
    step: 'Ship', picture: show.el,
    words: [h('h3', { class: 'ask', 'data-start': true }, 'Your ship is ready.'), sent, h('div', { class: 'facts' }, h('p', null, c ? `${c.name}, ${points} of ${c.points} points` : `Too large for every class, ${points} points`), h('p', null, armed(f.design)))],
    acts: [button('Scan another', () => { if (flow.phone) flow.camera(); else flow.start(); }, 'main')],
    leave: () => show.stop(),
  };
}
