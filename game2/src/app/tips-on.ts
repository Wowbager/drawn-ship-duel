/** Tips about what to build can be switched off in the settings. Tips are on until then. */
import type { Store } from './store/types.ts';

export const tipsOn = (store: Pick<Store, 'recall'>) => store.recall('tips') !== false;
export const setTips = (store: Pick<Store, 'remember'>, on: boolean) => store.remember('tips', on);
