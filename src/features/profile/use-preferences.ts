import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useSessionUser } from '@/features/auth/auth-provider';
import { usePreferenceStore } from '@/lib/preferences/preference-store';
import {
  type AccountPreferences,
  choosePreference,
  type Preferences,
  markSynced,
  reconcilePreferences,
} from '@/lib/preferences/preferences';

import { updatePreferences } from './profile.api';
import { type Profile } from './profile.schema';
import { profileQueryKeys, useProfile } from './use-profile';

/**
 * Appearance, language and avatar. The device copy shows the right values on the first screen;
 * once the account has loaded it takes over. A choice is applied at once, saved to the account,
 * and kept on the device if the save fails, so it is pushed again the next time the account loads.
 * This hook only provides the values and the way to change them: screens come later.
 */
export function usePreferences() {
  const user = useSessionUser();
  const profile = useProfile();
  const queryClient = useQueryClient();
  const cache = usePreferenceStore((state) => state.cache);
  const hydrated = usePreferenceStore((state) => state.hydrated);
  const hydrate = usePreferenceStore((state) => state.hydrate);
  const setCache = usePreferenceStore((state) => state.setCache);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const account: AccountPreferences | null = useMemo(
    () =>
      user && profile.data && profile.data.id === user.id
        ? { userId: profile.data.id, preferences: profile.data.preferences }
        : null,
    [user, profile.data],
  );

  const reconciled = useMemo(() => reconcilePreferences(cache, account), [cache, account]);

  const save = useMutation({
    mutationFn: (patch: Partial<Preferences>) => {
      if (!user) throw new Error('Not signed in');
      return updatePreferences(user.id, patch);
    },
    onSuccess: (updated: Profile) => {
      queryClient.setQueryData(profileQueryKeys.detail(updated.id), updated);
      const current = usePreferenceStore.getState().cache;
      if (current && current.owner === updated.id) {
        // Still dirty if the person changed something else while this save was running.
        const stillDifferent =
          current.preferences.appearance !== updated.preferences.appearance ||
          current.preferences.language !== updated.preferences.language ||
          current.preferences.avatar !== updated.preferences.avatar;
        setCache(stillDifferent ? current : markSynced(current));
      }
    },
  });

  // Keep the device copy in step with what was decided, once it has been read.
  useEffect(() => {
    if (!hydrated) return;
    setCache(reconciled.cache);
  }, [hydrated, reconciled.cache, setCache]);

  // Save what the account is missing (a choice made offline, or before the account existed).
  // Each pending change is tried once per reconciliation, so a failing network is not hammered.
  const { push } = reconciled;
  const { mutate, isPending } = save;
  const lastPush = useRef<typeof push>(null);
  useEffect(() => {
    if (!hydrated || !push || isPending || lastPush.current === push) return;
    lastPush.current = push;
    mutate(push);
  }, [hydrated, push, isPending, mutate]);

  const setPreference = useCallback(
    (patch: Partial<Preferences>) => {
      const next = choosePreference(
        usePreferenceStore.getState().cache ?? reconciled.cache,
        user?.id ?? null,
        patch,
      );
      setCache(next);
      if (user) mutate(patch);
    },
    [reconciled.cache, user, setCache, mutate],
  );

  return {
    preferences: reconciled.effective,
    setPreference,
    isSaving: isPending,
    /** True when the last save failed. The choice is kept and tried again later. */
    saveFailed: save.isError,
  };
}
