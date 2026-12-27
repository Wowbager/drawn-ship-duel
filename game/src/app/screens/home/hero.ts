/** One ship, half pen and half plated, with the pen still on the paper. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import { shipSvg } from '../../../paper/index.ts';
import { hull } from '../../pieces.ts';
import { h } from '../../ui.ts';

export function hero(d: ShipDesign): HTMLElement {
  const art = hull(d, 'blue'), box = h('div', { class: 'hero', 'aria-hidden': true, html: shipSvg(d) }), svg = box.querySelector('svg')!;
  const [x, y, w, hh] = svg.getAttribute('viewBox')!.split(' ').map(Number), at = y + hh * 0.47;
  // The seam runs across the ship in a hand-torn line; in front of it is only pen, behind it metal.
  const seam = Array.from({ length: 13 }, (_, i) => `${(x + (w * i) / 12).toFixed(2)} ${(at + (i - 6) * 0.42 + (i % 2 ? 0.45 : -0.45) + Math.sin(i * 2.3) * 0.3).toFixed(2)}`);
  const pen = [...svg.children].map((c) => c.outerHTML).join(''), W = art.canvas.width / art.scale, H = art.canvas.height / art.scale;
  // Lying down, nose to the right: turned a quarter around its middle.
  const cx = x + w / 2, cy = y + hh / 2;
  svg.setAttribute('viewBox', `${cx - hh / 2} ${cy - w / 2} ${hh} ${w}`);
  svg.innerHTML = `<defs>
    <clipPath id="hero-metal"><path d="M${seam.join('L')}L${x + w + 3} ${y + hh + 4}L${x - 3} ${y + hh + 4}Z"/></clipPath>
    <clipPath id="hero-pen"><path d="M${seam.join('L')}L${x + w + 3} ${y - 3}L${x - 3} ${y - 3}Z"/></clipPath></defs>
    <clipPath id="hero-hull"><path d="${d.hull.map((o) => `M${o.map((q) => q.join(' ')).join('L')}Z`).join('')}"/></clipPath>
    <g transform="rotate(90 ${cx} ${cy})">
    <image clip-path="url(#hero-metal)" href="${art.canvas.toDataURL()}" x="${art.x}" y="${art.y}" width="${W}" height="${H}"/>
    <g clip-path="url(#hero-pen)">${pen}</g>
    <path clip-path="url(#hero-hull)" d="M${seam.join('L')}" stroke="#fffefa" stroke-width=".35"/></g>`;
  box.append(h('span', { class: 'pen', html: penSvg }));
  return box;
}
/** A ballpoint pen, tip at the bottom left. */
export const penSvg = '<svg viewBox="0 0 120 120" stroke-width="2.4"><g fill="#f8f5ec"><path d="M4 116 11 97 24 109Z"/><path d="M11 97 82 22c4-4 10-4 14 0s4 10 0 14L24 109Z" fill="#fffefa"/><path d="M66 39 82 22c4-4 10-4 14 0s4 10 0 14L80 53Z" fill="#1f3fa8"/></g><path d="M89 19 100 8c2-2 5-2 7 0s2 5 0 7L97 26M22 86l13 13M60 45l14 14M92 40 70 63"/><path d="M4 116l3-7 4 4Z" fill="#1f3fa8"/></svg>';
