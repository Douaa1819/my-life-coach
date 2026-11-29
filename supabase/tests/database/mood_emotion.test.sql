begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"display_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{"display_name": "Bob"}');

select ok(not has_column_privilege('authenticated', 'public.daily_checkins', 'mood_emotion', 'UPDATE'), 'clients cannot write the emotion directly');
select ok(not has_column_privilege('authenticated', 'public.daily_checkins', 'mood_emotion', 'INSERT'), '... or insert it');
select ok(has_function_privilege('authenticated', 'public.log_checkin(smallint, smallint, smallint, smallint, smallint, text, text)', 'execute'), 'signed-in users can save a check-in');
select ok(not has_function_privilege('anon', 'public.log_checkin(smallint, smallint, smallint, smallint, smallint, text, text)', 'execute'), 'anon cannot');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

-- Every emotion sets the matching 1 to 5 mood, on the server.
select is((select mood from public.log_checkin(p_emotion => 'loved')), 5::smallint, 'loved is 5');
select is((select mood from public.log_checkin(p_emotion => 'thrilled')), 5::smallint, 'thrilled is 5');
select is((select mood from public.log_checkin(p_emotion => 'happy')), 4::smallint, 'happy is 4');
select is((select mood from public.log_checkin(p_emotion => 'calm')), 4::smallint, 'calm is 4');
select is((select mood from public.log_checkin(p_emotion => 'okay')), 3::smallint, 'okay is 3');
select is((select mood from public.log_checkin(p_emotion => 'down')), 2::smallint, 'down is 2');
select is((select mood from public.log_checkin(p_emotion => 'frustrated')), 2::smallint, 'frustrated is 2');
select is((select mood from public.log_checkin(p_emotion => 'overwhelmed')), 1::smallint, 'overwhelmed is 1');

select results_eq(
  $$ select mood_emotion, mood from public.daily_checkins $$,
  $$ values ('overwhelmed'::text, 1::smallint) $$,
  'the emotion is stored and replaces the day''s earlier answer (still one row)');

-- A mood sent with an emotion cannot contradict it.
select is((select mood from public.log_checkin(p_mood => 1::smallint, p_emotion => 'happy')), 4::smallint, 'a mood sent alongside an emotion is ignored in favour of the emotion');
select is((select mood_emotion from public.log_checkin(p_emotion => 'happy', p_energy => 3::smallint)), 'happy', 'other answers can be saved with an emotion');

-- Without an emotion the old behaviour is unchanged.
select is((select mood_emotion from public.log_checkin(p_mood => 3::smallint)), null, 'a plain mood score saves with no emotion');
select is((select mood from public.daily_checkins), 3::smallint, '... and keeps that score');

-- Invalid input.
select throws_ok($$ select public.log_checkin(p_emotion => 'ecstatic') $$, 'P0001', 'invalid_checkin', 'an unknown emotion is rejected');
select throws_ok($$ select public.log_checkin(p_emotion => '') $$, 'P0001', 'invalid_checkin', 'an empty emotion is rejected');
select throws_ok($$ update public.daily_checkins set mood_emotion = 'happy' $$, '42501', null, 'the emotion cannot be edited directly');

-- Bob cannot see Alice's emotion.
select set_config('request.jwt.claims', '{"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"}', true);
select is_empty($$ select * from public.daily_checkins $$, 'Bob cannot see Alice''s check-in');

-- The database itself refuses an emotion that does not match its mood (owner insert).
reset role;
select throws_ok(
  $$ insert into public.daily_checkins (user_id, local_date, mood, mood_emotion)
     values ('22222222-2222-4222-8222-222222222222', '2027-01-01', 5, 'overwhelmed') $$,
  '23514', null, 'an emotion that contradicts its mood is rejected by the database');
select throws_ok(
  $$ insert into public.daily_checkins (user_id, local_date, mood, mood_emotion)
     values ('22222222-2222-4222-8222-222222222222', '2027-01-02', null, 'happy') $$,
  '23514', null, 'an emotion with no mood is rejected');
select lives_ok(
  $$ insert into public.daily_checkins (user_id, local_date, mood, mood_emotion)
     values ('22222222-2222-4222-8222-222222222222', '2027-01-03', 2, 'down') $$,
  'a matching emotion and mood is accepted');

select * from finish();
rollback;
