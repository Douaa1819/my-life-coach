import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionUser } from '@/features/auth/auth-provider';

import { getProfile, updateProfile } from './profile.api';
import { type Profile, type ProfileUpdateInput } from './profile.schema';

export const profileQueryKeys = {
  detail: (userId: string) => ['profile', userId] as const,
};

/**
 * The signed-in person's profile. Several parts of the app read the same query: the access guard
 * turns it off during a password recovery while a screen keeps it on. The query function is
 * therefore always defined and only `enabled` changes. With `skipToken` on one reader, a refetch
 * (for example when the app comes back to the foreground) could run the disabled reader's
 * options and fail with "queryFn when set to skipToken".
 */
export function useProfile({ enabled = true }: { enabled?: boolean } = {}) {
  const user = useSessionUser();
  return useQuery({
    queryKey: profileQueryKeys.detail(user?.id ?? 'signed-out'),
    queryFn: () => {
      if (!user) throw new Error('Not signed in');
      return getProfile(user.id);
    },
    enabled: enabled && user !== null,
  });
}

export function useUpdateProfile() {
  const user = useSessionUser();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ProfileUpdateInput) => {
      if (!user) throw new Error('Not signed in');
      return updateProfile(user.id, input);
    },
    onSuccess: (profile: Profile) => {
      queryClient.setQueryData(profileQueryKeys.detail(profile.id), profile);
    },
  });
}
