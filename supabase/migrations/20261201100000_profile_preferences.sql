-- Preferences stored on the account: appearance, language and avatar.
--
-- Three small columns on public.profiles, each with a fixed list of allowed values. The app keeps
-- a local copy so the first screen is right before the account loads; the account is the source
-- of truth once signed in. Designed in docs/MOCKUP_PARITY_PLAN.md, section 6.
--
--   appearance  system (follow the phone), light or dark. Default: system.
--   language    en, fr or ar, or null to follow the phone's language. Default: null.
--   avatar      pebble (the original) or pebble_girl. Default: pebble.
--
-- Additive and defaulted: existing rows and the existing app keep working. No personal data is
-- added. Clients may update only these three columns, on their own row, through the existing
-- "Users can update their own profile" policy. The row is already part of "Download my data"
-- (the export reads whole rows) and is removed with the account.
--
-- Rollback (local only):
--   alter table public.profiles
--     drop column appearance, drop column language, drop column avatar;
-- Only preference values are lost. On a hosted project the policy is forward-fix.

alter table public.profiles
  add column appearance text not null default 'system',
  add column language text,
  add column avatar text not null default 'pebble';

alter table public.profiles
  add constraint profiles_appearance_known check (appearance in ('system', 'light', 'dark')),
  add constraint profiles_language_known check (language is null or language in ('en', 'fr', 'ar')),
  add constraint profiles_avatar_known check (avatar in ('pebble', 'pebble_girl'));

comment on column public.profiles.appearance is
  'Light, dark or follow the phone (system). Chosen by the user in Profile.';
comment on column public.profiles.language is
  'en, fr or ar. Null means follow the phone''s language.';
comment on column public.profiles.avatar is
  'pebble (the original) or pebble_girl (Pebble with a butterfly clip). Chosen by the user in Profile.';

-- Same pattern as the other editable columns: a column grant, then the row policy applies.
grant update (appearance, language, avatar) on table public.profiles to authenticated;
