import './style.css';
import type { Block } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { blockSvg } from '../../../paper/index.ts';
import { topBar } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h, usesTouch } from '../../ui.ts';
import { anySize } from '../editor/blocks.ts';
import { blockFacts, GROUPS } from '../editor/facts.ts';
import { boxOf, DRAW, ORDER, partsOf, RULES, symbolName } from './content.ts';

const EXAMPLE = '<svg viewBox="0 0 200 212" role="img" aria-label="An example: boxes with symbols, a notch to the side, and a thick outline"><g class="squares"><path d="M0 20H200M0 40H200M0 60H200M0 80H200M0 100H200M0 120H200M0 140H200M0 160H200M0 180H200M0 200H200M20 0V212M40 0V212M60 0V212M80 0V212M100 0V212M120 0V212M140 0V212M160 0V212M180 0V212"/></g><path class="thin" d="M80 41L121 40L120 80L80 81ZM80 81H120V121H81ZM60 100H40V141H60ZM60 80H80V140H60ZM120 80H140V141H120ZM140 100H160V140H141ZM80 140H121V180H80Z M41 113H33V127H40M160 113H168V128H160"/><path class="thin" d="M100 48V72M92 56L100 48L108 56 M89 90L111 89L111 111L89 112Z M67 92V128M74 92V128M127 92V128M134 91V128 M45 110V130H55V110M50 121v.1M145 110V130H155V110M150 121v.1 M90 171V151H111V172"/><path class="thick" d="M78 38L100 22L123 38L142 78L163 97L162 143L140 146L124 183L77 184L60 146L38 143L37 97L58 78Z"/></svg>';

export const create: ScreenOf<'guide'> = (app) => {
  const jump = (id: string, label: string) => h('button', { type: 'button', class: 'button', onclick: () => { const at = document.getElementById(id)!; at.scrollIntoView({ block: 'start' }); at.focus({ preventScroll: true }); } }, label);
  const heading = (id: string, text: string) => h('h2', { id, tabindex: -1 }, text);
  const touch = usesTouch(), keys = h('ul', null, h('li', null, 'Left and right arrows (or A and D) turn.'), h('li', null, 'Up arrow (or W) pushes forward.'), h('li', null, 'Hold the space bar to fire.')), fingers = h('ul', null, h('li', null, 'Drag your thumb anywhere: the ship turns that way.'), h('li', null, 'Drag further to push.'), h('li', null, 'Hold Fire with the other thumb.'));

  const versions = (s: Block['symbol']) => partsOf(s).map((id) => {
    const p = partInfo(id), [w, tall] = p.sizes[0], b: Block = { symbol: s, x: 0, y: 0, w, h: tall, ...(p.weapon?.fan && { side: 'right' }) };
    // The same box is another part with a notch, so check that the picture tells the truth.
    if (partOf(b) !== id) throw new Error(`The guide shows the wrong box for ${id}`);
    return h('li', null, h('span', { class: 'box', style: { '--w': w, '--h': tall }, html: blockSvg(b) }), h('div', null, h('b', null, p.name), h('span', { class: 'size' }, anySize(s) ? (s === 'engine' ? `such as ${w}×${tall}` : 'any size') : p.sizes.map(([a, c]) => `${a}×${c}`).join(' or ') + (p.weapon?.fan ? ' with a notch' : '')), h('p', null, p.about), h('p', { class: 'numbers' }, `${anySize(s) ? `At ${w}×${tall}: ` : ''}${blockFacts(b).join(', ').toLowerCase()}`)));
  });
  return {
    title: 'How to draw and fly',
    el: h('main', null, h('div', { class: 'sheet' }, topBar('How to draw and fly', h('button', { type: 'button', class: 'button print', onclick: () => print() }, 'Print cheat sheet')),
      h('nav', { class: 'jumps', 'aria-label': 'Chapters' }, jump('guide-fly', 'Fly'), jump('guide-draw', 'Draw'), jump('guide-parts', 'All parts')),

      h('section', { class: 'flying' }, heading('guide-fly', 'Fly'),
        h('div', { class: 'columns' }, h('div', { class: 'card' }, h('h3', null, touch ? 'On this phone' : 'With the keyboard'), touch ? fingers : keys), h('div', { class: 'card' }, h('h3', null, touch ? 'With a keyboard' : 'On a phone'), touch ? keys : fingers),
          h('div', { class: 'card' }, h('h3', null, 'Energy'), h('p', null, 'Firing empties your tanks. They only fill up again after you stop. So fire, fly off, fill up, come back.')),
          h('div', { class: 'card' }, h('h3', null, 'Aiming'), h('p', null, 'Weapons fire forward, so aim with the whole ship. Weapons with a notch look after one side by themselves.')))),

      h('section', { class: 'drawing' }, heading('guide-draw', 'Draw'),
        h('div', { class: 'rules' }, h('div', { class: 'example', html: EXAMPLE }), h('ol', null, RULES.map((r) => h('li', null, r)))),
        h('h3', null, 'The symbols'),
        h('ul', { class: 'symbols' }, ORDER.map((s) => { const [w, tall] = boxOf(s); return h('li', null, h('span', { class: 'icon', html: blockSvg({ symbol: s, w, h: tall }) }), h('div', null, h('b', null, symbolName(s)), h('p', null, DRAW[s]))); })),
        h('p', { class: 'note' }, 'Do you have ships from before, with the letters C, L, S and M? They can still be read.'),
        h('div', { class: 'go' }, h('button', { type: 'button', class: 'button main', onclick: () => app.go({ screen: 'draw' }) }, 'Draw a new ship'))),

      h('section', { class: 'catalogue' }, heading('guide-parts', 'All parts'), h('p', { class: 'soft' }, 'One big box is better than several small ones that cover the same squares.'),
        GROUPS.map((g) => h('div', { class: 'group' }, h('h3', null, g.name), h('p', { class: 'soft' }, g.about), h('ul', { class: 'versions' }, ORDER.filter((s) => g.has.includes(partInfo(partsOf(s)[0]).group)).map(versions))))))),
  };
};
