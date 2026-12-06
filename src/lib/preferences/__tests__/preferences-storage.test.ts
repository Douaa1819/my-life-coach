import * as SecureStore from 'expo-secure-store';

import { loadPreferenceCache, savePreferenceCache } from '../preferences-storage';
import { type PreferenceCache } from '../preferences';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

const getItem = jest.mocked(SecureStore.getItemAsync);
const setItem = jest.mocked(SecureStore.setItemAsync);

const saved: PreferenceCache = {
  owner: '11111111-1111-4111-8111-111111111111',
  dirty: true,
  preferences: { appearance: 'dark', language: 'ar', avatar: 'pebble_girl' },
};

describe('preference storage', () => {
  beforeEach(() => jest.clearAllMocks());

  test('writes the device copy under one key', async () => {
    setItem.mockResolvedValue();
    await savePreferenceCache(saved);

    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem.mock.calls[0]?.[0]).toBe('aicoach.preferences');
    expect(JSON.parse(setItem.mock.calls[0]?.[1] ?? 'null')).toEqual(saved);
  });

  test('reads it back', async () => {
    getItem.mockResolvedValue(JSON.stringify(saved));
    expect(await loadPreferenceCache()).toEqual(saved);
  });

  test('nothing stored, corrupt or tampered data all read as nothing', async () => {
    getItem.mockResolvedValueOnce(null);
    expect(await loadPreferenceCache()).toBeNull();
    getItem.mockResolvedValueOnce('{broken');
    expect(await loadPreferenceCache()).toBeNull();
    getItem.mockResolvedValueOnce(
      JSON.stringify({ ...saved, preferences: { ...saved.preferences, appearance: 'blue' } }),
    );
    expect(await loadPreferenceCache()).toBeNull();
  });

  test('a storage failure never throws', async () => {
    getItem.mockRejectedValue(new Error('keystore unavailable'));
    setItem.mockRejectedValue(new Error('keystore unavailable'));

    await expect(loadPreferenceCache()).resolves.toBeNull();
    await expect(savePreferenceCache(saved)).resolves.toBeUndefined();
  });
});
