import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { type ReactNode } from 'react';

import { usePreferenceStore } from '@/lib/preferences/preference-store';
import { savePreferenceCache } from '@/lib/preferences/preferences-storage';
import { createTestQueryClient } from '@/test/render';

import { getProfile, updatePreferences } from '../profile.api';
import { type Profile } from '../profile.schema';
import { usePreferences } from '../use-preferences';

const USER = '11111111-1111-4111-8111-111111111111';
let mockUser: { id: string } | null = null;

jest.mock('@/features/auth/auth-provider', () => ({
  useSessionUser: () => mockUser,
}));

jest.mock('../profile.api', () => ({
  getProfile: jest.fn(),
  updatePreferences: jest.fn(),
  updateProfile: jest.fn(),
}));

jest.mock('@/lib/preferences/preferences-storage', () => ({
  loadPreferenceCache: jest.fn(() => Promise.resolve(null)),
  savePreferenceCache: jest.fn(() => Promise.resolve()),
}));

const getProfileMock = jest.mocked(getProfile);
const updateMock = jest.mocked(updatePreferences);
const saveMock = jest.mocked(savePreferenceCache);

function profile(overrides: Partial<Profile['preferences']> = {}): Profile {
  return {
    id: USER,
    displayName: 'Sara',
    avatarUrl: null,
    timezone: 'UTC',
    onboardingCompleted: true,
    preferences: { appearance: 'system', language: null, avatar: 'pebble', ...overrides },
  };
}

async function setup() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => usePreferences(), { wrapper });
}

describe('usePreferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = null;
    usePreferenceStore.setState({ cache: null, hydrated: false });
  });

  test('signed out: starts on the defaults and keeps a choice on the device only', async () => {
    const { result } = await setup();
    expect(result.current.preferences).toEqual({
      appearance: 'system',
      language: null,
      avatar: 'pebble',
    });

    await act(async () => {
      result.current.setPreference({ language: 'fr' });
    });

    expect(result.current.preferences.language).toBe('fr');
    expect(updateMock).not.toHaveBeenCalled();
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    expect(saveMock.mock.calls.at(-1)?.[0]).toMatchObject({
      owner: null,
      dirty: false,
      preferences: { language: 'fr' },
    });
  });

  test('signed in: shows the account values', async () => {
    mockUser = { id: USER };
    getProfileMock.mockResolvedValue(profile({ appearance: 'dark', avatar: 'pebble_girl' }));
    const { result } = await setup();

    await waitFor(() => expect(result.current.preferences.appearance).toBe('dark'));
    expect(result.current.preferences.avatar).toBe('pebble_girl');
    expect(updateMock).not.toHaveBeenCalled();
  });

  test('signed in: a choice applies at once and is saved to the account', async () => {
    mockUser = { id: USER };
    getProfileMock.mockResolvedValue(profile());
    updateMock.mockResolvedValue(profile({ appearance: 'light' }));
    const { result } = await setup();
    await waitFor(() => expect(getProfileMock).toHaveBeenCalled());
    await waitFor(() => expect(usePreferenceStore.getState().cache?.owner).toBe(USER));

    await act(async () => {
      result.current.setPreference({ appearance: 'light' });
    });

    expect(result.current.preferences.appearance).toBe('light');
    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(USER, { appearance: 'light' }));
    await waitFor(() => expect(usePreferenceStore.getState().cache?.dirty).toBe(false));
  });

  test('a failed save keeps the choice, marked as still to save', async () => {
    mockUser = { id: USER };
    getProfileMock.mockResolvedValue(profile());
    updateMock.mockRejectedValue(new Error('offline'));
    const { result } = await setup();
    await waitFor(() => expect(usePreferenceStore.getState().cache?.owner).toBe(USER));

    await act(async () => {
      result.current.setPreference({ language: 'ar' });
    });

    await waitFor(() => expect(result.current.saveFailed).toBe(true));
    expect(result.current.preferences.language).toBe('ar');
    expect(usePreferenceStore.getState().cache).toMatchObject({ owner: USER, dirty: true });
    // It is not retried in a loop.
    const calls = updateMock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(updateMock.mock.calls.length).toBe(calls);
    expect(calls).toBeLessThanOrEqual(2);
  });

  test('a language chosen before sign-up is saved to the new account', async () => {
    usePreferenceStore.setState({
      cache: {
        owner: null,
        dirty: false,
        preferences: { appearance: 'system', language: 'ar', avatar: 'pebble' },
      },
      hydrated: true,
    });
    mockUser = { id: USER };
    getProfileMock.mockResolvedValue(profile());
    updateMock.mockResolvedValue(profile({ language: 'ar' }));
    const { result } = await setup();

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(USER, { language: 'ar' }));
    expect(result.current.preferences.language).toBe('ar');
  });
});
