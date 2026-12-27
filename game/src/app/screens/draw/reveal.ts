/** Shows the drawing turning into a ship; then the player names it, sees what it can do, and flies it. */
import { cleanName, LIMITS, type ShipDesign } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { canFly, problems } from '../../../core/ship/problems.ts';
import { h, isCalm, plural, statsList } from '../../ui.ts';
import type { Finished, Flow } from './flow.ts';
import { sendShip, type Delivery } from './handoff.ts';
import { LENGTH, Stage } from './stage.ts';
import type { View } from './types.ts';

/** "2 × pulse cannon, 1 × laser beam": what comes out of it. */
function weapons(d: ShipDesign): string {
  const count = new Map<string, number>();
  for (const b of d.blocks) { const p = partInfo(partOf(b)); if (p.weapon) count.set(p.name, (count.get(p.name) ?? 0) + 1); }
  return [...count].map(([name, n]) => `${n} × ${name.toLowerCase()}`).join(', ');
}
const SENT: Record<Delivery, string> = {
  sending: 'Sending it to your computer…', waiting: 'It can’t be sent right now. Your ship is safe on this phone and goes to your computer as soon as it can.',
  done: 'It is on your computer now too. You can name and fly it there.', expired: 'The code on your computer has run out. Your ship is safe on this phone. Scan the new code, or send it as a link from the shipyard.',
  refused: 'Your computer could not be given this ship. It is safe on this phone. Send it as a link from the shipyard.',
};

export function revealView(flow: Flow, f: Finished): View {
  const { app } = flow, warnings = problems(f.design), ready = canFly(f.design), known = weapons(f.design);
  const name = h('input', { id: 'ship-name', type: 'text', maxlength: LIMITS.name, autocomplete: 'off', enterkeyhint: 'done', value: f.design.name, onchange: () => save(), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') name.blur(); }, onfocus: () => name.select() });
  const save = () => {
    const s = app.store.ship(f.id), text = cleanName(name.value);
    if (name.value.trim() && s && s.design.name !== text) app.store.updateShip(f.id, { ...s.design, name: text });
  };
  const go = (route: Parameters<typeof app.go>[0]) => () => { save(); app.go(route); };
  const fly = h('button', { type: 'button', class: `button ${ready ? 'main' : ''}`, disabled: !ready, onclick: go({ screen: 'quick', ship: f.id }) }, 'Fly it');
  const edit = h('button', { type: 'button', class: `button ${ready ? '' : 'main'}`, onclick: go({ screen: 'editor', ship: f.id }) }, ready ? 'Edit it' : 'Fix it in the editor');
  const sent = h('p', { class: 'note', role: 'status', hidden: true });
  const panel = h('section', { class: 'made' },
    h('h1', { 'data-start': true, tabindex: -1 }, f.arrived ? 'Your ship has arrived' : 'Your ship is ready'),
    h('label', { class: 'name', for: 'ship-name' }, 'Its name', name),
    statsList(f.design), known && h('p', null, `Weapons: ${known}.`), h('p', { class: 'soft' }, `${plural(f.design.blocks.length, 'block')}. You can change everything in the shipyard later.`),
    f.guessed && h('p', { class: 'note warning' }, 'The outline follows the boxes, because the drawing was no longer at hand. You can change it in the editor.'),
    warnings.length > 0 && h('ul', { class: 'problems' }, warnings.map((p) => h('li', { class: `note ${p.level}` }, p.text))),
    sent, h('div', { class: 'row' }, fly, edit, h('button', { type: 'button', class: 'button quiet', onclick: () => { save(); if (flow.phone) flow.camera(); else flow.start(); } }, 'Draw another')));

  const skip = h('button', { type: 'button', class: 'button skip', onclick: () => end() }, 'Skip'), host = h('div', { class: 'stage', onclick: () => end() });
  const url = f.picture && URL.createObjectURL(f.picture), print = url ? h('button', { type: 'button', class: 'print', 'aria-label': 'Show it again', onclick: (e: MouseEvent) => { e.stopPropagation(); play(); } }, h('img', { src: url, alt: 'Your drawing' })) : null;
  const el = h('div', { class: 'reveal' }, host, panel);
  let stage: Stage | null = null, frame = 0, start = 0, done = false, left = false;
  const end = () => {
    cancelAnimationFrame(frame);
    if (done || !stage) return;
    done = true;
    stage.paint(LENGTH); el.classList.add('done'); skip.remove(); panel.inert = false;
    if (!flow.phone) name.focus({ preventScroll: true });
  };
  const play = () => {
    if (isCalm()) { done = false; end(); return; }
    done = false; start = 0; el.classList.remove('done'); host.append(skip); panel.inert = true;
    const tick = (now: number) => {
      start ||= now;
      const t = (now - start) / 1000;
      if (t >= LENGTH) end(); else { stage!.paint(t); frame = requestAnimationFrame(tick); }
    };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  };
  const sized = new ResizeObserver(() => { if (stage?.fit() && done) stage.paint(LENGTH); });
  panel.inert = true;
  void (async () => {
    const photo = f.picture ? await createImageBitmap(f.picture).catch(() => null) : null;
    if (left) return;
    stage = new Stage(f.design, photo, f.at);
    stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', `${f.design.name}, plated and ready`);
    host.append(stage.canvas, ...(print ? [print] : []));
    stage.fit(); sized.observe(stage.canvas);
    play();
  })();
  if (flow.to && !f.arrived) void sendShip(flow, flow.to, f, (d) => { sent.hidden = false; sent.textContent = SENT[d]; sent.classList.toggle('warning', d === 'waiting' || d === 'expired' || d === 'refused'); }).catch(() => {});
  return { el, full: true, leave: () => { left = true; save(); cancelAnimationFrame(frame); sized.disconnect(); if (url) URL.revokeObjectURL(url); } };
}
