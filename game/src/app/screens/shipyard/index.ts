import './style.css';
import { READY_SHIPS } from '../../../core/content/index.ts';
import { cleanName, DesignError, LIMITS, sameDrawing } from '../../../core/ship/design.ts';
import { problems } from '../../../core/ship/problems.ts';
import { readShipFile, saveShipFile } from '../../../share/index.ts';
import { topBar } from '../../pieces.ts';
import type { SavedShip, ShipSource } from '../../store/types.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h } from '../../ui.ts';
import { askName } from './rename.ts';
import { shareShip } from './share.ts';
import { armed, brief, penned, plated } from './ship-card.ts';

const FROM: Record<ShipSource, string> = { drawn: 'Drawn on paper', copy: 'Your own version', received: 'Given to you' };

export const create: ScreenOf<'shipyard'> = (app) => {
  const { store } = app, photos = new Map<string, string>(), own = h('div', { class: 'ships' });
  const photoOf = (s: SavedShip) => { if (!s.picture) return null; let u = photos.get(s.id); if (!u) photos.set(s.id, (u = URL.createObjectURL(s.picture))); return u; };
  const button = (label: string, onclick: () => void, look = '', more: Record<string, unknown> = {}) => h('button', { type: 'button', class: `button ${look}`, onclick, ...more }, label);

  const look = (s: SavedShip) => void dialog({ title: s.design.name, class: 'ship-look', body: h('div', { class: 'both' }, h('figure', null, h('img', { src: photoOf(s)!, alt: `Your drawing of ${s.design.name}` }), h('figcaption', null, 'Your drawing')), h('figure', null, plated(s.design), h('figcaption', null, 'The finished ship'))), choices: [{ value: 'ok', label: 'Close' }] });
  async function more(s: SavedShip) {
    const what = await dialog({ title: s.design.name, choices: [
      { value: 'rename', label: 'Rename' }, { value: 'copy', label: 'Make a copy' }, { value: 'file', label: 'Save as a file' },
      { value: 'delete', label: 'Delete', look: 'danger' }, { value: 'close', label: 'Close', look: 'quiet' },
    ] });
    if (what === 'rename') { const name = await askName(s.design.name); const now = store.ship(s.id); if (name && now) store.updateShip(s.id, { ...now.design, name }); }
    else if (what === 'copy') { const name = `${s.design.name.slice(0, LIMITS.name - 5).trim()} copy`; store.addShip({ source: 'copy', design: { ...s.design, name }, again: true }); app.toast(`${name} is in your shipyard now.`); }
    else if (what === 'file') saveShipFile(s.design);
    else if (what === 'delete') { const gone = store.removeShip(s.id); if (gone) app.toast(`${gone.design.name} was deleted.`, { label: 'Undo', run: () => store.restoreShip(gone) }); }
  }

  function card(s: SavedShip) {
    const d = s.design, wrong = problems(d).find((p) => p.level === 'error'), photo = photoOf(s);
    return h('article', { class: `card ship ${s.source}`, 'aria-label': d.name },
      photo ? h('button', { type: 'button', class: 'pictures', 'data-k': `look ${s.id}`, 'aria-label': `Look at your drawing of ${d.name}`, onclick: () => look(s) }, h('span', { class: 'photo' }, cropped(s, photo)), plated(d)) : h('div', { class: 'pictures' }, penned(d), plated(d)),
      h('div', { class: 'words' },
        h('h3', null, d.name), h('p', { class: 'from' }, FROM[s.source], !sameDrawing(d, s.original) && ', changed since'),
        wrong ? h('p', { class: 'note error' }, `Can’t fly yet. ${wrong.text}`) : [h('p', { class: 'arms' }, armed(d)), brief(d)],
        h('div', { class: 'acts' },
          wrong ? button('Finish it', () => app.go({ screen: 'editor', ship: s.id }), 'main', { 'data-k': `edit ${s.id}` }) : [button('Fly', () => app.go({ screen: 'quick', ship: s.id }), 'main', { 'data-k': `fly ${s.id}` }), button('Edit', () => app.go({ screen: 'editor', ship: s.id }), '', { 'data-k': `edit ${s.id}` }), button('Share', () => shareShip(app, d), '', { 'data-k': `share ${s.id}` })],
          h('button', { type: 'button', class: 'icon-button', 'data-k': `more ${s.id}`, 'aria-label': `More for ${d.name}`, onclick: () => more(s), html: '<svg viewBox="0 0 24 24" stroke-width="4" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>' }))));
  }
  function show() {
    const ships = store.ships(), had = own.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined;
    for (const [id, u] of photos) if (!store.ship(id)) { URL.revokeObjectURL(u); photos.delete(id); }
    const drawn = ships.filter((s) => s.source === 'drawn'), rest = ships.filter((s) => s.source !== 'drawn');
    own.replaceChildren(...(ships.length ? [...drawn, ...rest].map(card) : [h('div', { class: 'empty' }, h('p', null, 'Your own ships will live here.'), h('p', { class: 'soft' }, 'Draw one on paper, or take a ready-made ship below and press “Make it yours”. You can change every block of it.'))]));
    if (had) (own.querySelector<HTMLElement>(`[data-k="${had}"]`) ?? title).focus({ preventScroll: true });
  }

  const makeMine = (r: (typeof READY_SHIPS)[number]) => { const s = store.addShip({ source: 'copy', design: { ...r.design, name: cleanName(`My ${r.design.name}`) } }); app.go({ screen: 'editor', ship: s.id }); };
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try { const s = store.addShip({ source: 'received', design: await readShipFile(f) }); app.toast(`${s.design.name} is in your shipyard now.`); own.scrollIntoView({ block: 'nearest' }); }
    catch (e) { app.toast(e instanceof DesignError ? e.message : 'This file could not be opened.'); }
  } });
  const title = h('h2', { tabindex: -1 }, 'Your ships');
  const el = h('main', null, h('div', { class: 'sheet' },
    topBar('Shipyard', button('How to draw and fly', () => app.go({ screen: 'guide' }), 'quiet')),
    h('section', { class: 'draw-one' },
      h('div', { class: 'sketch', 'aria-hidden': true, html: SKETCH }),
      h('div', null, h('h2', null, 'Draw a ship of your own'), h('p', null, 'Squared paper, a pen and a photo. That is all it takes to fly it.')),
      button('Draw a new ship', () => app.go({ screen: 'draw' }), 'main big')),
    !store.lasting && h('p', { class: 'note warning' }, 'This browser doesn’t let the game save anything. Ships are gone when you close the page, so save them as files.'),
    h('section', null, h('div', { class: 'heading' }, title, button('Open a ship file', () => file.click(), 'quiet'), file), own),
    h('section', null, h('div', { class: 'heading' }, h('h2', null, 'Ready-made ships')), h('p', { class: 'soft' }, 'These always stay as they are. Make one yours to change it.'),
      h('div', { class: 'ships' }, READY_SHIPS.map((r) => h('article', { class: 'card ship', 'aria-label': r.design.name }, h('div', { class: 'pictures' }, penned(r.design), plated(r.design)),
        h('div', { class: 'words' }, h('h3', null, r.design.name), h('p', { class: 'from' }, r.role), h('p', { class: 'arms' }, armed(r.design)), brief(r.design),
          h('div', { class: 'acts' }, button('Fly', () => app.go({ screen: 'quick', ship: r.id }), 'main'), button('Make it yours', () => makeMine(r)), button('Share', () => shareShip(app, r.design))))))))));
  show();
  const stop = store.onChange(show);
  return { el, title: 'Shipyard', leave() { stop(); for (const u of photos.values()) URL.revokeObjectURL(u); } };
};
/** Only the part of the page with the ship on it, as it was drawn. */
function cropped(s: SavedShip, src: string): HTMLElement {
  const img = h('img', { src, alt: '' }), at = s.pictureAt;
  if (!at || !(at.w > 0 && at.h > 0)) return h('span', { class: 'print whole' }, img);
  const p = s.original.hull.flat(), xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), room = 1.5;
  const x = Math.max(at.x, Math.min(...xs) - room), y = Math.max(at.y, Math.min(...ys) - room), w = Math.min(at.x + at.w, Math.max(...xs) + room) - x, tall = Math.min(at.y + at.h, Math.max(...ys) + room) - y;
  if (w <= 0 || tall <= 0) return h('span', { class: 'print whole' }, img);
  img.style.cssText = `position:absolute;width:${(at.w / w) * 100}%;height:${(at.h / tall) * 100}%;left:${((at.x - x) / w) * 100}%;top:${((at.y - y) / tall) * 100}%`;
  return h('span', { class: 'print', style: { '--shape': w / tall } }, h('span', { class: 'cut' }, img));
}
const SKETCH = '<svg viewBox="0 0 120 96" stroke-width="2.6"><path d="M43 12L59 5L76 13L88 52L85 78L62 71L36 79L31 51Z"/><path d="M52 18H68V33H52ZM60 22V29M56 29H64M47 38H72V58H47ZM53 43H66V53H53ZM42 63H54V73H42ZM45 71V66H51V71M66 63H78V73H66ZM69 71V66H75V71" stroke-width="1.7"/><path d="M112 40L92 72L88 86L99 77L118 45Z M92 72L99 77" stroke-width="2"/></svg>';
