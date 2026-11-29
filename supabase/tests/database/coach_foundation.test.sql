begin;
create extension if not exists pgtap with schema extensions;

select plan(69);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"display_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{"display_name": "Bob"}'),
  ('33333333-3333-4333-8333-333333333333', 'carol@example.test', '{"display_name": "Carol"}');

insert into public.goals (id, user_id, title, category, horizon)
values
  ('a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Alice goal', 'health', '1_year'),
  ('b1000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Bob goal', 'career', '1_year');

insert into public.coach_conversations (id, user_id, title)
values
  ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Alice chat'),
  ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Bob chat');
insert into public.coach_messages (conversation_id, user_id, role, content)
values
  ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'user', 'Hello coach'),
  ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'assistant', 'Hello Alice'),
  ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'user', 'Bob question');
insert into public.coach_suggestions (id, user_id, conversation_id, goal_id, title, duration_minutes, effort)
values
  ('a5000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a4000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Walk for ten minutes', 10, 1),
  ('a5000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a4000000-0000-4000-8000-000000000001', null, 'Stretch', 5, 1),
  ('b5000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'b4000000-0000-4000-8000-000000000001', null, 'Bob step', 15, 2);

-- Structure and privileges ---------------------------------------------------------

select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.coach_messages'::regclass), 'coach_messages has row level security');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.coach_conversations'::regclass), 'coach_conversations has row level security');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.coach_suggestions'::regclass), 'coach_suggestions has row level security');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.coach_usage'::regclass), 'coach_usage has row level security');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.coach_settings'::regclass), 'coach_settings has row level security');
select ok(not has_table_privilege('anon', 'public.coach_messages', 'SELECT'), 'anon cannot read coach messages');
select ok(not has_table_privilege('authenticated', 'public.coach_messages', 'INSERT'), 'clients cannot write coach messages');
select ok(not has_table_privilege('authenticated', 'public.coach_conversations', 'INSERT'), 'clients cannot create conversations directly');
select ok(has_table_privilege('authenticated', 'public.coach_conversations', 'DELETE'), 'clients can delete their own conversations');
select ok(not has_table_privilege('authenticated', 'public.coach_usage', 'INSERT'), 'clients cannot write usage');
select ok(not has_table_privilege('authenticated', 'public.coach_usage', 'UPDATE'), 'clients cannot reset their own usage');
select ok(not has_table_privilege('authenticated', 'public.coach_suggestions', 'INSERT'), 'clients cannot create suggestions');
select ok(not has_table_privilege('authenticated', 'public.coach_suggestions', 'UPDATE'), 'clients cannot change suggestions directly');
select ok(not has_function_privilege('authenticated', 'public.coach_try_consume(uuid, integer, integer)', 'execute'), 'signed-in users cannot call the usage limiter');
select ok(not has_function_privilege('anon', 'public.coach_try_consume(uuid, integer, integer)', 'execute'), 'anon cannot call the usage limiter');
select ok(has_function_privilege('service_role', 'public.coach_try_consume(uuid, integer, integer)', 'execute'), 'the Edge Function (service role) can call the usage limiter');
select ok(has_function_privilege('authenticated', 'public.accept_coach_suggestion(uuid)', 'execute'), 'authenticated can accept a suggestion');
select ok(not has_function_privilege('anon', 'public.accept_coach_suggestion(uuid)', 'execute'), 'anon cannot accept a suggestion');

-- Alice: settings ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

select is_empty($$ select * from public.coach_settings $$, 'a new person has no settings row yet');
select lives_ok($$ insert into public.coach_settings (tone) values ('gentle') $$, 'Alice can create her coach settings');
select results_eq(
  $$ select share_goals, share_habits, share_checkins, tone from public.coach_settings $$,
  $$ values (false, false, false, 'gentle'::text) $$,
  'the coach sees nothing by default: goals, habits and check-ins are all off');
select lives_ok($$ update public.coach_settings set share_goals = true $$, 'Alice can let the coach see her goals');
select is((select share_checkins from public.coach_settings), false, '... without that sharing her check-ins');
select throws_ok($$ update public.coach_settings set tone = 'bossy' $$, '23514', null, 'an unknown tone is rejected');
select throws_ok($$ update public.coach_settings set user_id = '22222222-2222-4222-8222-222222222222' $$, '42501', null, 'settings cannot be handed to someone else');

-- Alice: conversations and messages ------------------------------------------------------------

select is((select count(*)::int from public.coach_conversations), 1, 'Alice sees only her own conversation');
select is((select count(*)::int from public.coach_messages), 2, '... and only her own messages');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'user', 'forged') $$, '42501', null, 'Alice cannot write a message');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'assistant', 'Fake coach reply') $$, '42501', null, 'Alice cannot forge a coach reply');
select throws_ok($$ update public.coach_usage set requests = 0 $$, '42501', null, 'Alice cannot reset her usage');
select throws_ok($$ insert into public.coach_suggestions (user_id, title, duration_minutes, effort) values ('11111111-1111-4111-8111-111111111111', 'Self-made', 10, 1) $$, '42501', null, 'Alice cannot create her own coach suggestion');

-- Suggestions: accept and dismiss ------------------------------------------------------------

select is((select count(*)::int from public.coach_suggestions), 2, 'Alice sees her two suggestions');
select results_eq(
  $$ select title, source, status, goal_id from public.accept_coach_suggestion('a5000000-0000-4000-8000-000000000001') $$,
  $$ values ('Walk for ten minutes'::text, 'coach'::text, 'pending'::text, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'accepting adds a coach-sourced pending step to her plan, linked to the goal');
select results_eq(
  $$ select t.task_date = (now() at time zone 'UTC')::date from public.tasks t where t.title = 'Walk for ten minutes' $$,
  $$ values (true) $$,
  '... dated today');
select is((select status from public.coach_suggestions where id = 'a5000000-0000-4000-8000-000000000001'), 'accepted', 'the suggestion is marked accepted');
select ok((select decided_at is not null from public.coach_suggestions where id = 'a5000000-0000-4000-8000-000000000001'), '... with a decision time');
select throws_ok($$ select public.accept_coach_suggestion('a5000000-0000-4000-8000-000000000001') $$, 'P0001', 'suggestion_not_proposed', 'it cannot be accepted twice');
select is((select count(*)::int from public.tasks where title = 'Walk for ten minutes'), 1, '... and does not add a second step');
select lives_ok($$ select public.dismiss_coach_suggestion('a5000000-0000-4000-8000-000000000002') $$, 'Alice can dismiss a suggestion');
select is((select status from public.coach_suggestions where id = 'a5000000-0000-4000-8000-000000000002'), 'dismissed', 'it is marked dismissed');
select is((select count(*)::int from public.tasks where title = 'Stretch'), 0, '... and nothing is added to her plan');
select throws_ok($$ select public.accept_coach_suggestion('a5000000-0000-4000-8000-000000000002') $$, 'P0001', 'suggestion_not_proposed', 'a dismissed suggestion cannot be accepted');
select throws_ok($$ select public.accept_coach_suggestion('b5000000-0000-4000-8000-000000000001') $$, 'P0001', 'suggestion_not_found', 'Alice cannot accept Bob''s suggestion');
select is((select count(*)::int from public.xp_ledger), 0, 'accepting a suggestion awards no XP');

-- Bob ---------------------------------------------------------------------------------------

select set_config('request.jwt.claims', '{"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"}', true);
select is((select count(*)::int from public.coach_messages), 1, 'Bob sees only his own message');
select is_empty($$ select * from public.coach_messages where content like 'Hello%' $$, '... none of Alice''s');
select is_empty($$ select * from public.coach_settings $$, 'Bob cannot see Alice''s settings');
select throws_ok($$ select public.dismiss_coach_suggestion('a5000000-0000-4000-8000-000000000002') $$, 'P0001', 'suggestion_not_found', 'Bob cannot dismiss Alice''s suggestion');
delete from public.coach_conversations where id = 'a4000000-0000-4000-8000-000000000001';
reset role;
select is((select count(*)::int from public.coach_conversations where id = 'a4000000-0000-4000-8000-000000000001'), 1, 'Bob''s delete left Alice''s conversation alone');

-- Alice deletes her conversation: messages go with it ---------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
delete from public.coach_conversations where id = 'a4000000-0000-4000-8000-000000000001';
reset role;
select is((select count(*)::int from public.coach_messages where conversation_id = 'a4000000-0000-4000-8000-000000000001'), 0, 'deleting a conversation deletes its messages');

-- Integrity (owner) --------------------------------------------------------------------------

select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('b4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'user', 'wrong owner') $$, '23514', 'conversation not found', 'a message must belong to the conversation''s owner');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'robot', 'x') $$, '23514', null, 'an unknown role is rejected');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'user', '') $$, '23514', null, 'an empty message is rejected');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content) values ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'user', repeat('x', 4001)) $$, '23514', null, 'an over-long message is rejected');
select throws_ok($$ insert into public.coach_messages (conversation_id, user_id, role, content, safety_flag) values ('b4000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'assistant', 'x', 'made_up') $$, '23514', null, 'an unknown safety flag is rejected');
select throws_ok($$ insert into public.coach_suggestions (user_id, goal_id, title, duration_minutes, effort) values ('11111111-1111-4111-8111-111111111111', 'b1000000-0000-4000-8000-000000000001', 'Steal a goal', 10, 1) $$, '23514', 'goal not found', 'a suggestion cannot point at someone else''s goal');
select throws_ok($$ insert into public.coach_suggestions (user_id, title, duration_minutes, effort) values ('11111111-1111-4111-8111-111111111111', 'Too long', 241, 1) $$, '23514', null, 'a suggested step cannot last over 240 minutes');
select throws_ok($$ insert into public.coach_suggestions (user_id, title, duration_minutes, effort) values ('11111111-1111-4111-8111-111111111111', E'bad\ttitle', 10, 1) $$, '23514', null, 'control characters in a suggestion are rejected');

-- Usage limiter (service role) ---------------------------------------------------------------

set local role service_role;
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 3, 100), 'ok', 'first request of the day is allowed');
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 3, 100), 'ok', 'second is allowed');
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 3, 100), 'ok', 'third is allowed');
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 3, 100), 'daily_limit', 'the fourth is over the daily limit');
select is((select requests from public.coach_usage where user_id = '33333333-3333-4333-8333-333333333333'), 3, 'a refused request is not counted');
select is(public.coach_try_consume('22222222-2222-4222-8222-222222222222', 3, 100), 'ok', 'one person''s limit does not affect another');
reset role;

insert into public.coach_conversations (id, user_id) values ('c4000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333');
insert into public.coach_messages (conversation_id, user_id, role, content)
select 'c4000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'user', 'msg ' || n from generate_series(1, 2) n;
delete from public.coach_usage where user_id = '33333333-3333-4333-8333-333333333333';
set local role service_role;
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 100, 2), 'too_fast', 'two messages in the last minute reach a per-minute limit of 2');
select is(public.coach_try_consume('33333333-3333-4333-8333-333333333333', 100, 3), 'ok', 'a higher per-minute limit still lets them through');
reset role;

-- Anonymous and cleanup -------------------------------------------------------------------------

set local role anon;
select throws_ok($$ select * from public.coach_messages $$, '42501', null, 'anon cannot read messages');
select throws_ok($$ select public.accept_coach_suggestion('a5000000-0000-4000-8000-000000000001') $$, '42501', null, 'anon cannot accept suggestions');
reset role;

delete from auth.users where id = '22222222-2222-4222-8222-222222222222';
select is((select count(*)::int from public.coach_messages where user_id = '22222222-2222-4222-8222-222222222222'), 0, 'deleting a user deletes their coach data');

select * from finish();
rollback;
