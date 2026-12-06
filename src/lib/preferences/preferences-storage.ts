import * as SecureStore from 'expo-secure-store';

import {
  type PreferenceCache,
  parsePreferenceCache,
  serializePreferenceCache,
} from './preferences';

const KEY = 'aicoach.preferences';

/**
 * Device settings, not secrets. Every failure resolves quietly: the choice still applies for
 * this session.
 */
export async function loadPreferenceCache(): Promise<PreferenceCache | null> {
  try {
    return parsePreferenceCache(await SecureStore.getItemAsync(KEY));
  } catch {
    return null;
  }
}

export async function savePreferenceCache(cache: PreferenceCache): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, serializePreferenceCache(cache));
  } catch {
    // The choice still applies for this session.
  }
}
