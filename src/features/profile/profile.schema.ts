import { z } from 'zod';

import { type Preferences, appearances, avatars, languages } from '@/lib/preferences/preferences';
import { type Tables } from '@/lib/supabase/database.types';

/** Mirrors the profiles_display_name_* constraints. The database is the authority. */
export const DISPLAY_NAME_MAX_LENGTH = 50;

/** Postgres [[:cntrl:]] in the UTF-8 locale also matches the C1 range U+0080–U+009F. */
function hasControlCharacters(value: string) {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter your first name.')
  .max(DISPLAY_NAME_MAX_LENGTH, `Keep it under ${DISPLAY_NAME_MAX_LENGTH} characters.`)
  .refine((value) => !hasControlCharacters(value), { error: 'Remove special characters.' });

export const PROFILE_COLUMNS =
  'id, display_name, avatar_url, timezone, onboarding_completed, appearance, language, avatar';

type ProfileRow = Pick<
  Tables<'profiles'>,
  | 'id'
  | 'display_name'
  | 'avatar_url'
  | 'timezone'
  | 'onboarding_completed'
  | 'appearance'
  | 'language'
  | 'avatar'
>;

/** Validates what the database returns before it reaches the UI. */
export const profileRowSchema = z
  .object({
    id: z.uuid(),
    display_name: z.string(),
    avatar_url: z.string().nullable(),
    timezone: z.string(),
    onboarding_completed: z.boolean(),
    appearance: z.enum(appearances),
    language: z.enum(languages).nullable(),
    avatar: z.enum(avatars),
  } satisfies { [Key in keyof ProfileRow]: z.ZodType<ProfileRow[Key]> })
  .transform((row) => ({
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    timezone: row.timezone,
    onboardingCompleted: row.onboarding_completed,
    preferences: {
      appearance: row.appearance,
      language: row.language,
      avatar: row.avatar,
    } satisfies Preferences,
  }));

export type Profile = z.output<typeof profileRowSchema>;

export const profileUpdateSchema = z.object({
  displayName: displayNameSchema,
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

/** A partial change to the three account preferences. Null language means follow the phone. */
export const preferencesUpdateSchema = z
  .object({
    appearance: z.enum(appearances),
    language: z.enum(languages).nullable(),
    avatar: z.enum(avatars),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: 'Nothing to save.' });

export type PreferencesUpdateInput = z.infer<typeof preferencesUpdateSchema>;
