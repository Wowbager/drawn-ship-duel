/** Which shots collide, in three pictures: rockets and missiles hit everything, balls and streaks of light pass through each other. */
import { MATERIALS, SMOKE, css } from '../../../view/palette.ts';
import { h } from '../../ui.ts';
import { shown } from './flying.ts';

/** Everything is drawn flying to the right, around its nose at 0, 0. */
const { fire, plasma } = MATERIALS;
const missile = `<path d="M-46 0H-20" stroke="${css(SMOKE.dull)}" stroke-width="7" stroke-linecap="round" opacity=".45"/><path d="M-18 0H-24" stroke="${css(fire.glow)}" stroke-width="5" stroke-linecap="round"/><path d="M0 0L-6 -4H-18V4H-6Z" fill="#c9d3d6"/>`;
const shot = `<path d="M0 0H-26" stroke="${css(fire.glow)}" stroke-width="5" stroke-linecap="round" opacity=".6"/><path d="M0 0H-9" stroke="${css(fire.hot)}" stroke-width="4" stroke-linecap="round"/>`;
const torpedo = `<circle cx="-9" r="13" fill="${css(plasma.glow)}" opacity=".4"/><circle cx="-9" r="9" fill="none" stroke="${css(plasma.glow)}" stroke-width="2"/><circle cx="-9" r="5" fill="${css(plasma.hot)}"/>`;
const bang = `<path d="M0 -24L6 -8L22 -12L11 0L22 12L6 8L0 24L-6 8L-22 12L-11 0L-22 -12L-6 -8Z" fill="${css(fire.glow)}"/><circle r="8" fill="${css(fire.hot)}"/>`;
const scene = (label: string, ...inside: string[]) => h('span', { class: 'meeting', role: 'img', 'aria-label': label, html: `<svg viewBox="0 0 160 60">${inside.join('')}</svg>` });
const put = (what: string, x: number, y: number, left = false) => `<g transform="translate(${x} ${y})${left ? ' scale(-1 1)' : ''}">${what}</g>`;
const crash = (label: string, a: string, b: string) => scene(label, put(a, 60, 30), put(b, 100, 30, true), put(bang, 80, 30));

export const shots = (): HTMLElement[] => [
  h('h3', null, 'Which shots collide?'),
  h('p', null, 'Rockets and missiles are physical: they leave smoke, and they collide with every enemy shot. All other shots are energy: they glow, and they pass through each other.'),
  h('ul', { class: 'pictures' },
    shown(crash('Two missiles collide and explode', missile, missile), 'Physical and physical', 'They collide. Your missile and an enemy missile blow each other up.'),
    shown(crash('A cannon shot hits a missile, which explodes', shot, missile), 'Energy and physical', 'They collide. Shoot missiles down, or stop a torpedo with a missile.'),
    shown(scene('A cannon shot and a torpedo fly past each other', put(shot, 112, 22), put(torpedo, 44, 38, true)), 'Energy and energy', 'They pass through. Cannon shots and torpedoes don’t stop each other.')),
  h('p', null, 'Lasers, pulsars, webs, acid and explosions destroy enemy rockets and missiles too. They do nothing to energy shots.'),
];
