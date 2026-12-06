import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { type ReactNode } from 'react';

import { createTestQueryClient } from '@/test/render';

import { getProfile } from '../profile.api';
import { type Profile } from '../profile.schema';
import { profileQueryKeys, useProfile } from '../use-profile';

const USER = '11111111-1111-4111-8111-111111111111';
let mockUser: { id: string } | null = { id: USER };

jest.mock('@/features/auth/auth-provider', () => ({
  useSessionUser: () => mockUser,
}));

jest.mock('../profile.api', () => ({
  getProfile: jest.fn(),
  updateProfile: jest.fn(),
}));

const getProfileMock = jest.mocked(getProfile);

const profile: Profile = {
  id: USER,
  displayName: 'Sara',
  avatarUrl: null,
  timezone: 'UTC',
  onboardingCompleted: true,
  preferences: { appearance: 'system', language: null, avatar: 'pebble' },
};

function setup(hook: () => unknown) {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, rendered: renderHook(hook, { wrapper }) };
}

describe('useProfile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { id: USER };
    getProfileMock.mockResolvedValue(profile);
  });

  test('loads the signed-in profile', async () => {
    const { rendered } = setup(() => useProfile());
    const { result } = await rendered;

    await waitFor(() => expect((result.current as { data?: Profile }).data).toEqual(profile));
    expect(getProfileMock).toHaveBeenCalledWith(USER);
  });

  test('does not load while disabled', async () => {
    const { rendered } = setup(() => useProfile({ enabled: false }));
    await rendered;

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getProfileMock).not.toHaveBeenCalled();
  });

  test('does not load when signed out', async () => {
    mockUser = null;
    const { rendered } = setup(() => useProfile());
    await rendered;

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getProfileMock).not.toHaveBeenCalled();
  });

  test('a refetch with one reader turned off and another on does not fail', async () => {
    // The access guard turns the profile off during a password recovery while a screen reads it.
    const { queryClient, rendered } = setup(() => ({
      screen: useProfile(),
      guard: useProfile({ enabled: false }),
    }));
    await rendered;
    await waitFor(() => expect(getProfileMock).toHaveBeenCalledTimes(1));

    await queryClient.refetchQueries({ queryKey: profileQueryKeys.detail(USER) });

    const state = queryClient.getQueryState(profileQueryKeys.detail(USER));
    expect(state?.status).toBe('success');
    expect(state?.error).toBeNull();
    expect(getProfileMock).toHaveBeenCalledTimes(2);
  });

  test('the other order of readers is safe too', async () => {
    const { queryClient, rendered } = setup(() => ({
      guard: useProfile({ enabled: false }),
      screen: useProfile(),
    }));
    await rendered;
    await waitFor(() => expect(getProfileMock).toHaveBeenCalledTimes(1));

    await queryClient.refetchQueries({ queryKey: profileQueryKeys.detail(USER) });

    expect(queryClient.getQueryState(profileQueryKeys.detail(USER))?.status).toBe('success');
  });
});
