/** Materials on the page: always with a name, so that nobody has to know the colours. */
import './styles/materials.css';
import { MATERIAL_INFO, MATERIALS, type MaterialId, type Stock } from '../core/economy/materials.ts';
import { h } from './ui.ts';

const ICON: Record<MaterialId, string> = {
  metal: 'M4 15 7 8H17L20 15V18H4ZM4 15H20', crystal: 'M12 3 19 10 12 21 5 10ZM5 10H19M12 3 9 10 12 21 15 10Z', isotopes: 'M12 12h.01M12 5a7 7 0 1 0 7 7M12 8.5a3.5 3.5 0 1 1-3.5 3.5M18 5h.01',
  plasma: 'M13 3 6 13H11L10 21 18 10H12.5Z', antimatter: 'M12 12h.01M4 12a8 3.5 0 1 0 16 0a8 3.5 0 1 0-16 0M12 4a3.5 8 0 1 0 0 16a3.5 8 0 1 0 0-16',
};
export const materialIcon = (m: MaterialId) => h('span', { class: `material-icon ${m}`, 'aria-hidden': true, html: `<svg viewBox="0 0 24 24" stroke-width="2"><path d="${ICON[m]}"/></svg>` });
/** Such as "13 metal, 3 isotopes". */
export const inWords = (s: Partial<Stock>): string => MATERIALS.filter((m) => (s[m] ?? 0) > 0).map((m) => `${s[m]} ${MATERIAL_INFO[m].name.toLowerCase()}`).join(', ') || 'nothing';
/** The first material there is too little of, in words, or null. */
export function tooLittle(price: Stock, bank: Stock): string | null { const m = MATERIALS.find((k) => price[k] > bank[k]); return m ? `You need ${price[m] - bank[m]} more ${MATERIAL_INFO[m].name.toLowerCase()}` : null; }

/** A price or a reward with pictures. With `have`, what the player can't pay is marked. */
export const stockRow = (s: Stock, o: { have?: Stock; label?: string; plus?: boolean } = {}) => h('ul', { class: 'materials', 'aria-label': o.label }, MATERIALS.filter((m) => s[m] > 0).map((m) => { const short = !!o.have && o.have[m] < s[m]; return h('li', { class: `${m}${short ? ' short' : ''}`, title: MATERIAL_INFO[m].name }, materialIcon(m), h('b', null, `${o.plus ? '+' : ''}${s[m]}`), h('small', null, MATERIAL_INFO[m].name), short && h('span', { class: 'sr-only' }, `, you have ${o.have![m]}`)); }));
