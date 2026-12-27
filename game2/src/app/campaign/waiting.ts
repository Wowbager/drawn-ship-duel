/** The fight the player was getting ready for when they went to the hangar, so that the hangar can lead back to it. Forgotten on the map and when the page is closed. */
import { isOpen, type Mission, type Progress } from '../../core/campaign/progress.ts';
import type { Route } from '../types.ts';

let mission: Mission | null = null;
export const waitingFor = () => mission;
/** Where a player with a ship goes next, in words and as a place. */
export const wayOn = (p: Progress): { label: string; route: Route } => (mission && isOpen(p, mission) ? { label: `Back to ${mission.name}`, route: { screen: 'ready', mission: mission.id } } : { label: 'Choose a fight', route: { screen: 'campaign' } });
export const waitFor = (m: Mission | null) => { mission = m; };
