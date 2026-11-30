begin;
create extension if not exists pgtap with schema extensions;

select plan(78);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"display_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{"display_name": "Bob"}');

-- Structure and privileges ---------------------------------------------------------------

select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.goal_drafts'::regclass), 'goal_drafts has row level security');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.discovery_usage_events'::regclass), 'discovery_usage_events has row level security');
select ok(not has_table_privilege('anon', 'public.goal_drafts', 'SELECT'), 'anon cannot read drafts');
select ok(has_table_privilege('authenticated', 'public.goal_drafts', 'SELECT'), 'clients can read their drafts');
select ok(has_table_privilege('authenticated', 'public.goal_drafts', 'DELETE'), 'clients can delete their drafts');
select ok(not has_table_privilege('authenticated', 'public.goal_drafts', 'INSERT'), 'clients cannot insert drafts directly');
select ok(not has_table_privilege('authenticated', 'public.goal_drafts', 'UPDATE'), 'clients cannot edit drafts directly (no forged conversation or counters)');
select ok(not has_table_privilege('authenticated', 'public.discovery_usage_events', 'SELECT'), 'clients cannot read the usage log');
select ok(not has_table_privilege('authenticated', 'public.discovery_usage_events', 'INSERT'), 'clients cannot write the usage log');
select ok(not has_function_privilege('authenticated', 'public.discovery_try_consume(uuid, integer, integer)', 'execute'), 'signed-in users cannot call the usage limiter');
select ok(not has_function_privilege('anon', 'public.discovery_try_consume(uuid, integer, integer)', 'execute'), 'anon cannot call the usage limiter');
select ok(has_function_privilege('service_role', 'public.discovery_try_consume(uuid, integer, integer)', 'execute'), 'the Edge Function (service role) can call the usage limiter');
select ok(not has_function_privilege('authenticated', 'public.goal_draft_start(uuid, text)', 'execute'), 'signed-in users cannot start a draft for someone else');
select ok(has_function_privilege('service_role', 'public.goal_draft_start(uuid, text)', 'execute'), 'the Edge Function can start a draft');
select ok(not has_function_privilege('authenticated', 'public.purge_expired_goal_drafts()', 'execute'), 'signed-in users cannot purge everyone''s drafts');
select ok(has_function_privilege('authenticated', 'public.create_goal_from_draft(uuid, jsonb, jsonb, boolean)', 'execute'), 'signed-in users can save a goal from a draft');
select ok(not has_function_privilege('anon', 'public.create_goal_from_draft(uuid, jsonb, jsonb, boolean)', 'execute'), 'anon cannot save a goal from a draft');
select ok(has_function_privilege('authenticated', 'public.set_discovery_ai_consent(boolean)', 'execute'), 'signed-in users can set their consent');
select ok(not has_function_privilege('anon', 'public.set_discovery_ai_consent(boolean)', 'execute'), 'anon cannot set consent');

-- Draft lifecycle (service role path) --------------------------------------------------------

select is((public.goal_draft_start('11111111-1111-4111-8111-111111111111')).status, 'draft', 'starting creates an open draft for Alice');
select is(
  (select count(*)::int from public.goal_drafts where user_id = '11111111-1111-4111-8111-111111111111'),
  1, 'there is exactly one draft');
select is(
  (public.goal_draft_start('11111111-1111-4111-8111-111111111111')).id,
  (select id from public.goal_drafts where user_id = '11111111-1111-4111-8111-111111111111'),
  'starting again returns the same open draft');
select ok(
  (select expires_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour'
     from public.goal_drafts where user_id = '11111111-1111-4111-8111-111111111111'),
  'a new draft expires about 30 days from now');
select throws_ok(
  $$ insert into public.goal_drafts (user_id) values ('11111111-1111-4111-8111-111111111111') $$,
  '23505', null, 'a second open draft for the same person is refused');

-- Validation: slots, messages, size ------------------------------------------------------------

select lives_ok(
  $$ update public.goal_drafts set slots = '{"wish": "Feel calmer", "area": "personal", "horizon": "6_months", "daily_minutes": 20, "first_step": "Write down why", "first_step_minutes": 10, "declined": ["starting"]}'
      where user_id = '11111111-1111-4111-8111-111111111111' $$,
  'valid slots are accepted');
select throws_ok($$ update public.goal_drafts set slots = '{"unknown": "x"}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'an unknown slot is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"area": "sport"}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'an unknown area is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"horizon": "2_years"}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'an unknown horizon is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"first_step_minutes": 11}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a first action over 10 minutes is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"daily_minutes": 3}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a daily time under 5 minutes is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"wish": " padded "}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'text with edge spaces is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"declined": ["nonsense"]}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'declining an unknown slot is refused');
select throws_ok($$ update public.goal_drafts set slots = '{"measure_target": -1}' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a negative target is refused');
select lives_ok(
  $$ update public.goal_drafts set messages = '[{"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello"}]'
      where user_id = '11111111-1111-4111-8111-111111111111' $$,
  'valid messages are accepted');
select throws_ok($$ update public.goal_drafts set messages = '[{"role": "system", "content": "x"}]' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a message with an unknown role is refused');
select throws_ok($$ update public.goal_drafts set messages = '[{"role": "user", "content": "x", "extra": 1}]' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a message with extra keys is refused');
select throws_ok($$ update public.goal_drafts set turns = 15 where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'more than 14 turns is refused');
select throws_ok($$ update public.goal_drafts set proposals_made = 3 where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'more than 2 proposals is refused');
select throws_ok($$ update public.goal_drafts set user_id = '22222222-2222-4222-8222-222222222222' where user_id = '11111111-1111-4111-8111-111111111111' $$, '23514', null, 'a draft cannot change owner');

-- Isolation between two people ---------------------------------------------------------------------

select is((public.goal_draft_start('22222222-2222-4222-8222-222222222222')).status, 'draft', 'Bob has his own draft');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

select is((select count(*)::int from public.goal_drafts), 1, 'Alice sees only her own draft');
select is((select count(*)::int from public.goal_drafts where user_id = '22222222-2222-4222-8222-222222222222'), 0, 'Alice cannot see Bob''s draft');
select throws_ok($$ insert into public.goal_drafts (user_id) values ('11111111-1111-4111-8111-111111111111') $$, '42501', null, 'Alice cannot insert a draft directly');
select throws_ok($$ select public.create_goal_from_draft('00000000-0000-4000-8000-000000000000', '{}'::jsonb) $$, 'P0001', 'draft_not_found', 'a missing draft cannot be saved');

-- Saving a goal -----------------------------------------------------------------------------------------

reset role;
create temp table ids as select id as alice_draft from public.goal_drafts where user_id = '11111111-1111-4111-8111-111111111111';
create temp table bob_ids as select id as bob_draft from public.goal_drafts where user_id = '22222222-2222-4222-8222-222222222222';
grant select on ids, bob_ids to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

select throws_ok(
  $$ select public.create_goal_from_draft((select bob_draft from bob_ids), '{"title": "Stolen goal", "category": "health", "horizon": "1_year"}'::jsonb) $$,
  'P0001', 'draft_not_found', 'Alice cannot save a goal from Bob''s draft');
select throws_ok(
  $$ select public.create_goal_from_draft((select alice_draft from ids), '{"title": "No area", "horizon": "1_year"}'::jsonb) $$,
  'P0001', 'invalid_goal', 'a goal without a confirmed area is refused');
select throws_ok(
  $$ select public.create_goal_from_draft((select alice_draft from ids), '{"title": "Bad", "category": "health", "horizon": "1_year", "user_id": "22222222-2222-4222-8222-222222222222"}'::jsonb) $$,
  'P0001', 'invalid_goal', 'unknown goal fields (such as another owner) are refused');
select throws_ok(
  $$ select public.create_goal_from_draft((select alice_draft from ids), '{"title": "Short", "category": "health", "horizon": "3_months"}'::jsonb, '{"objective_1y": {"title": "Year plan"}}'::jsonb) $$,
  'P0001', 'roadmap_level_not_allowed', 'a 3-month goal cannot have a 1-year objective');
select throws_ok(
  $$ select public.create_goal_from_draft((select alice_draft from ids), '{"title": "Odd", "category": "health", "horizon": "1_year"}'::jsonb, '{"daily": {"title": "Every day"}}'::jsonb) $$,
  'P0001', 'invalid_roadmap', 'an unknown roadmap level is refused (there is no separate daily level)');
select is(
  (select count(*)::int from public.goals where title in ('Stolen goal', 'No area', 'Bad', 'Short', 'Odd')), 0,
  'none of the refused saves left a goal behind');
select is((select count(*)::int from public.goal_drafts), 1, 'and the draft is still there');

select lives_ok(
  $$ select public.create_goal_from_draft(
       (select alice_draft from ids),
       '{"title": "Feel calmer in the evenings", "category": "personal", "horizon": "1_year", "why": "More energy for my family", "measure_target": 5, "measure_unit": "evenings", "five_year_vision": "A calm, steady life"}'::jsonb,
       '{"objective_1y": {"title": "Calm evenings most days"}, "milestone_6m": {"title": "Three calm evenings a week"}, "monthly": {"title": "Try a wind-down routine"}, "weekly": {"title": "Two quiet evenings", "detail": "Daily: 10 minutes of stretching after dinner"}}'::jsonb
     ) $$,
  'Alice saves a goal with a full roadmap');
select is((select count(*)::int from public.goal_drafts), 0, 'the draft is deleted after saving (raw answers not kept by default)');
select is((select count(*)::int from public.goals where title = 'Feel calmer in the evenings' and five_year_vision = 'A calm, steady life'), 1, 'the goal exists with its vision text');
select is((select count(*)::int from public.plan_items where level in ('objective_1y', 'milestone_6m', 'monthly', 'weekly')), 4, 'one plan item per level was created, in the existing plan_items table');
select is(
  (select count(*)::int from public.plan_items c join public.plan_items p on p.id = c.parent_id
    where (p.level, c.level) in (('objective_1y', 'milestone_6m'), ('milestone_6m', 'monthly'), ('monthly', 'weekly'))), 3,
  'the items form a chain, each one level below its parent');
select is((select count(*)::int from public.plan_items where source = 'coach' and status = 'active'), 4, 'items are active and marked as coach-sourced (the person confirmed them)');
select is((select count(*)::int from public.tasks), 0, 'no task was created');

-- Keeping the conversation is an explicit opt-in -------------------------------------------------------------

reset role;
select public.goal_draft_start('11111111-1111-4111-8111-111111111111');
update public.goal_drafts set messages = '[{"role": "user", "content": "kept words"}]' where user_id = '11111111-1111-4111-8111-111111111111';
create temp table ids2 as select id as d from public.goal_drafts where user_id = '11111111-1111-4111-8111-111111111111';
grant select on ids2 to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

select lives_ok(
  $$ select public.create_goal_from_draft((select d from ids2), '{"title": "Read more books", "category": "learning", "horizon": "3_months"}'::jsonb, '{"weekly": {"title": "Read two chapters"}}'::jsonb, true) $$,
  'Alice saves a second goal and keeps the original conversation');
select is((select count(*)::int from public.goal_drafts where status = 'kept' and goal_id is not null and expires_at is null), 1, 'the kept conversation is linked to the goal and no longer expires');
select is((select count(*)::int from public.plan_items where level = 'weekly' and parent_id is null), 1, 'a level without a level above it hangs directly under the goal');
select lives_ok($$ delete from public.goal_drafts where status = 'kept' $$, 'the person can delete the kept conversation later');
select is((select count(*)::int from public.goals where title = 'Read more books'), 1, 'deleting the kept conversation keeps the goal');

-- Expiry -------------------------------------------------------------------------------------------------------------

reset role;
select public.goal_draft_start('11111111-1111-4111-8111-111111111111');
update public.goal_drafts set slots = '{"wish": "Old wish"}' where user_id = '11111111-1111-4111-8111-111111111111';
alter table public.goal_drafts disable trigger goal_drafts_before_write;
update public.goal_drafts set expires_at = now() - interval '1 day' where user_id = '11111111-1111-4111-8111-111111111111';
alter table public.goal_drafts enable trigger goal_drafts_before_write;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
select is((select count(*)::int from public.goal_drafts), 0, 'an expired draft is hidden from its owner');
select is(public.purge_my_expired_goal_drafts(), 1, 'the owner can purge their expired draft');
reset role;

select public.goal_draft_start('11111111-1111-4111-8111-111111111111');
alter table public.goal_drafts disable trigger goal_drafts_before_write;
update public.goal_drafts set expires_at = now() - interval '1 day' where user_id = '11111111-1111-4111-8111-111111111111';
alter table public.goal_drafts enable trigger goal_drafts_before_write;
select is((public.goal_draft_start('11111111-1111-4111-8111-111111111111')).expires_at > now(), true, 'starting after expiry replaces the expired draft with a fresh one');

-- Limits (service role) -------------------------------------------------------------------------------------------------

select is(public.discovery_try_consume('11111111-1111-4111-8111-111111111111', 3, 6), 'ok', 'the first call is allowed');
select is(public.discovery_try_consume('11111111-1111-4111-8111-111111111111', 3, 6), 'ok', 'the second call is allowed');
select is(public.discovery_try_consume('11111111-1111-4111-8111-111111111111', 3, 6), 'ok', 'the third call is allowed');
select is(public.discovery_try_consume('11111111-1111-4111-8111-111111111111', 3, 6), 'daily_limit', 'the fourth call hits the daily limit');
select is(public.discovery_try_consume('22222222-2222-4222-8222-222222222222', 3, 1), 'ok', 'another person is not affected');
select is(public.discovery_try_consume('22222222-2222-4222-8222-222222222222', 3, 1), 'too_fast', 'the per-minute limit applies');
select is(public.discovery_try_consume(null, 3, 6), 'daily_limit', 'no person means no call');

-- Consent -------------------------------------------------------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
select ok(public.set_discovery_ai_consent(true) is not null, 'Alice can agree');
select is((select discovery_ai_consent_at is not null from public.coach_settings), true, 'her consent is stored');
select is(public.set_discovery_ai_consent(false), null::timestamptz, 'she can withdraw');
select is((select discovery_ai_consent_at is null from public.coach_settings), true, 'the withdrawal is stored');
select throws_ok($$ update public.coach_settings set discovery_ai_consent_at = now() $$, '42501', null, 'she cannot write the consent column directly');

select * from finish();
rollback;
