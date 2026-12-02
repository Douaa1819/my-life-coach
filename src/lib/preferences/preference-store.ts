import { create } from 'zustand';

import { type PreferenceCache, sameCache } from './preferences';
import { loadPreferenceCache, savePreferenceCache } from './preferences-storage';

type PreferenceStoreState = {
  /** The device copy. Null until it has been read (or when there is none). */
  cache: PreferenceCache | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setCache: (cache: PreferenceCache) => void;
};

export const usePreferenceStore = create<PreferenceStoreState>((set, get) => ({
  cache: null,
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const stored = await loadPreferenceCache();
    // A choice made while the copy was loading wins over the stored one.
    set((state) => (state.hydrated ? state : { hydrated: true, cache: state.cache ?? stored }));
  },
  setCache: (cache) => {
    const current = get().cache;
    if (current && sameCache(current, cache)) return;
    set({ cache, hydrated: true });
    void savePreferenceCache(cache);
  },
}));
