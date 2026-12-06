import {
  type PreferenceCache,
  parsePreferenceCache,
  serializePreferenceCache,
} from './preferences';

const KEY = 'aicoach.preferences';

export async function loadPreferenceCache(): Promise<PreferenceCache | null> {
  try {
    return parsePreferenceCache(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export async function savePreferenceCache(cache: PreferenceCache): Promise<void> {
  try {
    window.localStorage.setItem(KEY, serializePreferenceCache(cache));
  } catch {
    // Private mode or blocked storage: the choice still applies for this session.
  }
}
