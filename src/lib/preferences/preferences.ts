import { z } from 'zod';

/**
 * Appearance, language and avatar. They live on the account (public.profiles) and are cached on
 * the device so the first screen is right before the account loads. The values mirror the
 * profiles_appearance_known, profiles_language_known and profiles_avatar_known constraints.
 */
export const appearances = ['system', 'light', 'dark'] as const;
export const languages = ['en', 'fr', 'ar'] as const;
export const avatars = ['pebble', 'pebble_girl'] as const;

export type Appearance = (typeof appearances)[number];
export type Language = (typeof languages)[number];
export type Avatar = (typeof avatars)[number];

export type Preferences = {
  appearance: Appearance;
  /** Null means follow the phone's language. */
  language: Language | null;
  avatar: Avatar;
};

export const DEFAULT_PREFERENCES: Preferences = {
  appearance: 'system',
  language: null,
  avatar: 'pebble',
};

export const preferencesSchema = z.object({
  appearance: z.enum(appearances),
  language: z.enum(languages).nullable(),
  avatar: z.enum(avatars),
});

/** What the device remembers. `owner` is the account the values were last in step with. */
export type PreferenceCache = {
  /** Null: chosen before any account existed (for example on the first screen). */
  owner: string | null;
  /** True while a choice has not been saved to the account yet (offline, or a failed save). */
  dirty: boolean;
  preferences: Preferences;
};

const cacheSchema = z.object({
  owner: z.string().nullable(),
  dirty: z.boolean(),
  preferences: preferencesSchema,
});

export type AccountPreferences = { userId: string; preferences: Preferences };

export function emptyCache(): PreferenceCache {
  return { owner: null, dirty: false, preferences: { ...DEFAULT_PREFERENCES } };
}

/** Anything unreadable or out of range is ignored, never trusted. */
export function parsePreferenceCache(raw: string | null | undefined): PreferenceCache | null {
  if (!raw) return null;
  try {
    const result = cacheSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function serializePreferenceCache(cache: PreferenceCache): string {
  return JSON.stringify(cache);
}

export function samePreferences(a: Preferences, b: Preferences): boolean {
  return a.appearance === b.appearance && a.language === b.language && a.avatar === b.avatar;
}

export function sameCache(a: PreferenceCache, b: PreferenceCache): boolean {
  return (
    a.owner === b.owner && a.dirty === b.dirty && samePreferences(a.preferences, b.preferences)
  );
}

/** The fields of `to` that differ from `from`, or null when nothing differs. */
export function diffPreferences(from: Preferences, to: Preferences): Partial<Preferences> | null {
  const changes: Partial<Preferences> = {};
  if (from.appearance !== to.appearance) changes.appearance = to.appearance;
  if (from.language !== to.language) changes.language = to.language;
  if (from.avatar !== to.avatar) changes.avatar = to.avatar;
  return Object.keys(changes).length > 0 ? changes : null;
}

export type Reconciled = {
  /** What the app shows now. */
  effective: Preferences;
  /** What the device should remember. */
  cache: PreferenceCache;
  /** What still has to be saved to the account, if anything. */
  push: Partial<Preferences> | null;
};

/**
 * Decides what is shown and what is saved, from the device copy and the account.
 *
 * - Signed out or account not loaded yet: the device copy (or the defaults) is used.
 * - A choice not yet saved (dirty) for this same account wins, and is pushed.
 * - A choice made before any account existed fills in the account's untouched defaults and is
 *   pushed once, so a language picked on the first screen survives sign-up.
 * - Otherwise the account wins, and a different person's cached copy is replaced.
 *
 * The last saved choice wins; nothing else is merged.
 */
export function reconcilePreferences(
  cache: PreferenceCache | null,
  account: AccountPreferences | null,
): Reconciled {
  if (!account) {
    const current = cache ?? emptyCache();
    return { effective: current.preferences, cache: current, push: null };
  }

  const owned = (preferences: Preferences, dirty: boolean): PreferenceCache => ({
    owner: account.userId,
    dirty,
    preferences,
  });

  if (cache && cache.owner === account.userId && cache.dirty) {
    const push = diffPreferences(account.preferences, cache.preferences);
    return {
      effective: cache.preferences,
      cache: owned(cache.preferences, push !== null),
      push,
    };
  }

  if (cache && cache.owner === null) {
    const merged: Preferences = {
      appearance:
        cache.preferences.appearance !== DEFAULT_PREFERENCES.appearance
          ? cache.preferences.appearance
          : account.preferences.appearance,
      language:
        cache.preferences.language !== DEFAULT_PREFERENCES.language
          ? cache.preferences.language
          : account.preferences.language,
      avatar:
        cache.preferences.avatar !== DEFAULT_PREFERENCES.avatar
          ? cache.preferences.avatar
          : account.preferences.avatar,
    };
    const push = diffPreferences(account.preferences, merged);
    return { effective: merged, cache: owned(merged, push !== null), push };
  }

  return { effective: account.preferences, cache: owned(account.preferences, false), push: null };
}

/** The cache after the person chooses something. It stays dirty until the account has it. */
export function choosePreference(
  cache: PreferenceCache | null,
  owner: string | null,
  patch: Partial<Preferences>,
): PreferenceCache {
  const base = cache ?? emptyCache();
  return {
    owner,
    dirty: owner !== null,
    preferences: { ...base.preferences, ...patch },
  };
}

/** The cache after the account has accepted the saved values. */
export function markSynced(cache: PreferenceCache): PreferenceCache {
  return { ...cache, dirty: false };
}
