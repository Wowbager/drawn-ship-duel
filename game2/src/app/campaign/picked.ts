/** The mission the player looked at last on the map. */
import { isOpen, isWon, missionById, nextMission, type Mission, type Progress } from '../../core/campaign/progress.ts';
import type { Store } from '../store/types.ts';

const KEY = 'campaign.mission';
export const pickMission = (store: Pick<Store, 'remember'>, m: Mission) => store.remember(KEY, m.id);
/** Where the map opens. A mission that was won since is over, so the next one takes its place. From there on the mission travels in the address, so that every screen means the same one. */
export function pickedMission(store: Pick<Store, 'recall'>, p: Progress): Mission {
  const last = missionById(store.recall<string>(KEY) ?? '');
  return last && isOpen(p, last) && !isWon(p, last.id) ? last : nextMission(p);
}
