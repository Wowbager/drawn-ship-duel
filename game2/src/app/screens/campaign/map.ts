/** The missions of one sector and the lanes between them. Everything is placed in percent, so that the map fits any window. */
import { isOpen, isSectorOpen, isWon, missionById, MISSIONS, nextMission, SECTORS, type Mission, type Progress, type SectorId } from '../../../core/campaign/progress.ts';
import { h } from '../../ui.ts';

export const missionsIn = (s: SectorId) => MISSIONS.filter((m) => m.sector === s);
/** A demo only has the first. */
export const SECTOR_IDS = (Object.keys(SECTORS) as SectorId[]).filter((s) => missionsIn(s).length > 0);
/** What opens a sector, or a mission: the names of the missions one of which must be won. */
export const before = (m: Mission) => m.after.map((id) => missionById(id)!.name).join(' or ');

const lanes = (p: Progress, s: SectorId) => missionsIn(s).flatMap((m) => m.after.flatMap((id) => {
  const a = missionById(id)!;
  return a.sector === s ? [`<line class="${isWon(p, id) ? (isWon(p, m.id) ? 'done' : 'ahead') : ''}" x1="${a.x}" y1="${a.y}" x2="${m.x}" y2="${m.y}"/>`] : [];
})).join('');

export type StarMap = { el: HTMLElement; choose: (m: Mission) => void; /** The mark of a mission, to fly around. */ mark: (m: Mission) => HTMLElement | undefined };
export function starMap(p: Progress, s: SectorId, pick: (m: Mission) => void): StarMap {
  const next = nextMission(p), marks = new Map<string, HTMLElement>(), places = missionsIn(s).map((m) => {
    const won = isWon(p, m.id), open = isOpen(p, m), mark = h('i', { 'aria-hidden': true });
    marks.set(m.id, mark);
    return h('button', { type: 'button', class: `place ${won ? 'won' : open ? (m === next ? 'open next' : 'open') : 'shut'}${Math.abs(m.y - 50) < 10 ? ' central' : m.y > 50 ? ' lower' : ''}`, style: { '--x': m.x, '--y': m.y }, 'data-id': m.id, onclick: () => pick(m) },
      mark, h('b', null, m.name), h('span', { class: 'sr-only' }, won ? ', won' : open ? ', open' : ', locked'));
  });
  return {
    el: h('div', { class: `field${isSectorOpen(p, s) ? '' : ' shut'}` }, h('div', { class: 'lanes', 'aria-hidden': true, html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><g>${lanes(p, s)}</g></svg>` }), places),
    choose(m) { for (const b of places) b.setAttribute('aria-pressed', String(b.dataset.id === m.id)); },
    mark: (m) => marks.get(m.id),
  };
}
