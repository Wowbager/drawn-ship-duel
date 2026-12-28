/** The drawing turns into a ship, which then floats there with its engines on. */
import type { Mods } from '../../../core/ship/modifiers.ts';
import { flightDeck } from '../../flight.ts';
import { button } from '../../pieces.ts';
import { h, isCalm } from '../../ui.ts';
import type { Finished } from './flow.ts';
import { floats, LENGTH, Stage } from './stage.ts';

export function launch(f: Finished, mods: Mods) {
  let stage: Stage | null = null, frame = 0, start = 0, done = false, left = false, lit = 0, shown = mods;
  /** While a new coat is painted, the old one stays on show. */
  let coming: { mods: Mods; seen: number } | null = null;

  const deck = flightDeck((t, w, tall) => {
    const p = floats(f.design, w, tall), here = { key: 'new', design: f.design, x: p.x, y: p.y + Math.sin(t * 0.8) * 4 * lit, angle: 0, zoom: p.zoom, drift: [0, 110] as [number, number] };
    lit = done ? (isCalm() ? 1 : Math.min(1, lit + 0.02)) : 0;
    // Two rounds are enough for the painter, which works between frames.
    if (coming && ++coming.seen > 3) { shown = coming.mods; coming = null; }
    // Before its time the ship is there already, but unseen, so that it is painted when it is needed.
    return [{ ...here, coat: { mods: shown }, push: lit * 0.65, alpha: done ? 1 : 0 }, ...(coming ? [{ ...here, key: 'next', coat: { mods: coming.mods }, push: 0, alpha: 0 }] : [])];
  });
  const skip = button('Skip', () => end(), 'skip'), host = h('div', { class: 'stage', onclick: () => end() }, deck.el);
  const url = f.picture && URL.createObjectURL(f.picture), print = url ? h('button', { type: 'button', class: 'print', title: 'Show it again', 'aria-label': 'Show again how it turned into a ship', hidden: true, onclick: (e: MouseEvent) => { e.stopPropagation(); play(); } }, h('img', { src: url, alt: 'Your drawing' })) : null;
  host.append(skip, ...(print ? [print] : []));

  const end = () => {
    cancelAnimationFrame(frame);
    if (done || !stage) return;
    done = true; host.classList.add('done'); skip.hidden = true; if (print) print.hidden = false;
    deck.refresh();
  };
  const play = () => {
    if (!stage) return;
    done = false; start = 0; lit = 0; host.classList.remove('done');
    if (isCalm()) { end(); return; }
    skip.hidden = false; if (print) print.hidden = true;
    stage.fit(); deck.clear();
    const tick = (now: number) => {
      start ||= now;
      const t = (now - start) / 1000;
      stage!.paint(t);
      if (t >= LENGTH) end(); else frame = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
  };
  const sized = new ResizeObserver(() => { if (!done) stage?.fit(); });
  let photo: ImageBitmap | null = null;
  void (async () => {
    photo = f.picture ? await createImageBitmap(f.picture).catch(() => null) : null;
    if (left) { photo?.close(); return; }
    stage = new Stage(f.design, { mods }, photo, f.at);
    stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', `${f.design.name}, finished`);
    host.prepend(stage.canvas);
    sized.observe(stage.canvas);
    if (f.again) end(); else play();
  })();
  return {
    el: host,
    repaint(m: Mods) { mods = m; coming = { mods: m, seen: 0 }; deck.refresh(); },
    stop() { left = true; cancelAnimationFrame(frame); sized.disconnect(); deck.stop(); photo?.close(); if (url) URL.revokeObjectURL(url); },
  };
}
