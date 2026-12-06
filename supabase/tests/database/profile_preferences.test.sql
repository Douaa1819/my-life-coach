begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- Fixtures: two users created the way Auth creates them.
insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"display_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{"display_name": "Bob"}');

-- Structure -----------------------------------------------------------------------------
select has_column('public', 'profiles', 'appearance', 'profiles has appearance');
select has_column('public', 'profiles', 'language', 'profiles has language');
select has_column('public', 'profiles', 'avatar', 'profiles has avatar');
select col_not_null('public', 'profiles', 'appearance', 'appearance is never empty');
select col_is_null('public', 'profiles', 'language', 'language may be null (follow the phone)');
select col_not_null('public', 'profiles', 'avatar', 'avatar is never empty');

-- Defaults ------------------------------------------------------------------------------
select results_eq(
  $$ select appearance, language, avatar from public.profiles
     where id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('system'::text, null::text, 'pebble'::text) $$,
  'a new profile follows the phone and shows the original Pebble'
);

-- Privileges ----------------------------------------------------------------------------
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'appearance', 'UPDATE')
  and has_column_privilege('authenticated', 'public.profiles', 'language', 'UPDATE')
  and has_column_privilege('authenticated', 'public.profiles', 'avatar', 'UPDATE'),
  'signed-in users can update the three preference columns'
);
select ok(
  not has_column_privilege('anon', 'public.profiles', 'appearance', 'UPDATE')
  and not has_column_privilege('anon', 'public.profiles', 'language', 'UPDATE')
  and not has_column_privilege('anon', 'public.profiles', 'avatar', 'UPDATE'),
  'anonymous users cannot update them'
);

-- Anonymous role ------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ update public.profiles set appearance = 'dark' $$,
  '42501', null,
  'anon cannot change a preference'
);
reset role;

-- Authenticated as Alice ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

select lives_ok(
  $$ update public.profiles set appearance = 'dark', language = 'ar', avatar = 'pebble_girl'
     where id = '11111111-1111-4111-8111-111111111111' $$,
  'a user can set all three preferences on their own row'
);
select results_eq(
  $$ select appearance, language, avatar from public.profiles $$,
  $$ values ('dark'::text, 'ar'::text, 'pebble_girl'::text) $$,
  'the saved values are read back'
);
select lives_ok(
  $$ update public.profiles set language = 'fr' where id = '11111111-1111-4111-8111-111111111111' $$,
  'language can be French'
);
select lives_ok(
  $$ update public.profiles set language = 'en' where id = '11111111-1111-4111-8111-111111111111' $$,
  'language can be English'
);
select lives_ok(
  $$ update public.profiles set language = null where id = '11111111-1111-4111-8111-111111111111' $$,
  'language can go back to following the phone'
);
select lives_ok(
  $$ update public.profiles set appearance = 'light', avatar = 'pebble'
     where id = '11111111-1111-4111-8111-111111111111' $$,
  'appearance and avatar can be changed again'
);

-- Validation ----------------------------------------------------------------------------
select throws_ok(
  $$ update public.profiles set appearance = 'blue' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an unknown appearance is rejected'
);
select throws_ok(
  $$ update public.profiles set appearance = 'Dark' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'values are case-sensitive'
);
select throws_ok(
  $$ update public.profiles set appearance = null where id = '11111111-1111-4111-8111-111111111111' $$,
  '23502', null,
  'appearance cannot be emptied'
);
select throws_ok(
  $$ update public.profiles set language = 'de' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an unsupported language is rejected'
);
select throws_ok(
  $$ update public.profiles set language = '' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an empty language is rejected (null means follow the phone)'
);
select throws_ok(
  $$ update public.profiles set language = 'AR' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'language codes are lower case'
);
select throws_ok(
  $$ update public.profiles set avatar = 'boy' where id = '11111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an unknown avatar is rejected'
);
select throws_ok(
  $$ update public.profiles set avatar = null where id = '11111111-1111-4111-8111-111111111111' $$,
  '23502', null,
  'avatar cannot be emptied'
);

-- Isolation -----------------------------------------------------------------------------
select is_empty(
  $$ update public.profiles set appearance = 'dark', language = 'fr', avatar = 'pebble_girl'
     where id = '22222222-2222-4222-8222-222222222222' returning id $$,
  'updating another person''s preferences affects no rows'
);
select is_empty(
  $$ select * from public.profiles where id = '22222222-2222-4222-8222-222222222222' $$,
  'another person''s profile is not readable'
);
reset role;

select results_eq(
  $$ select appearance, language, avatar from public.profiles
     where id = '22222222-2222-4222-8222-222222222222' $$,
  $$ values ('system'::text, null::text, 'pebble'::text) $$,
  'the other person''s preferences are unchanged'
);

-- The other editable columns and the protected ones keep their rules.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
select throws_ok(
  $$ update public.profiles set onboarding_completed = true
     where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null,
  'onboarding_completed is still not writable by clients'
);
select lives_ok(
  $$ update public.profiles set display_name = 'Alice B.' where id = '11111111-1111-4111-8111-111111111111' $$,
  'the existing editable columns still work'
);
select throws_ok(
  $$ insert into public.profiles (id, display_name, appearance)
     values ('33333333-3333-4333-8333-333333333333', 'Mallory', 'dark') $$,
  '42501', null,
  'clients still cannot insert profiles'
);
reset role;

select * from finish();
rollback;
