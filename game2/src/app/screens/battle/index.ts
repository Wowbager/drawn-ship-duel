import type { ScreenOf } from '../../types.ts';
import { playBattle } from './play.ts';

export const create: ScreenOf<'battle'> = (app, route) => playBattle(app, route.battle);
