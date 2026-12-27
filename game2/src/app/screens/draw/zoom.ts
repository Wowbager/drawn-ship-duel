/** Zoom for the live picture: a slider with two buttons, and two fingers on the picture. */
import { h } from '../../ui.ts';
import type { Camera } from './camera.ts';

/** `area` is where two fingers work. `show` puts the slider where the camera is, for example after it was switched on. */
export function zoomBar(camera: Camera, area: HTMLElement) {
  const set = (to: number) => { camera.setZoom(to); show(); };
  const slider = h('input', { type: 'range', min: 1, step: 0.05, 'aria-label': 'Zoom', oninput: () => set(Number(slider.value)) }), says = h('span', { 'aria-hidden': true });
  const by = (label: string, sign: string, k: number) => h('button', { type: 'button', class: 'button', 'aria-label': label, onclick: () => set(camera.zoom * k) }, sign);
  const less = by('Zoom out', '−', 1 / 1.25), more = by('Zoom in', '+', 1.25), el = h('div', { class: 'zoom', role: 'group', 'aria-label': 'Zoom', hidden: true }, less, slider, more, says);
  function show() {
    const { zoom, most } = camera;
    slider.max = String(most); slider.value = String(zoom); slider.setAttribute('aria-valuetext', `${zoom.toFixed(1)} times`); says.textContent = `${zoom.toFixed(1)}×`;
    less.disabled = zoom <= 1; more.disabled = zoom >= most;
  }

  const fingers = new Map<number, { x: number; y: number }>();
  let from: { gap: number; zoom: number } | null = null;
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  area.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || el.hidden || el.contains(e.target as Node)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    from = fingers.size === 2 ? { gap: gap(), zoom: camera.zoom } : null;
  });
  area.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (from && fingers.size === 2) set((from.zoom * gap()) / from.gap);
  });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) area.addEventListener(end, (e) => { fingers.delete(e.pointerId); from = null; });
  return { el, show };
}
