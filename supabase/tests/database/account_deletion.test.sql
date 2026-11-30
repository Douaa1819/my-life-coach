begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

-- Two people with a row in every personal table --------------------------------------------

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"display_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{"display_name": "Bob"}');

create function pg_temp.seed_person(uid uuid, tag text) returns void language plpgsql as $$
declare
  goal uuid := gen_random_uuid();
  item uuid := gen_random_uuid();
  habit uuid := gen_random_uuid();
  review uuid := gen_random_uuid();
  convo uuid := gen_random_uuid();
begin
  insert into public.user_preferences (user_id, focus_areas, daily_minutes, coach_tone)
    values (uid, array['health'], 30, 'gentle');
  insert into public.goals (id, user_id, title, category, horizon) values (goal, uid, tag || ' goal', 'health', '1_year');
  insert into public.plan_items (id, user_id, goal_id, level, title, period_start, period_end)
    values (item, uid, goal, 'weekly', tag || ' item', '2026-11-23', '2026-11-29');
  insert into public.tasks (user_id, goal_id, task_date, title, duration_minutes, effort)
    values (uid, goal, '2026-11-28', tag || ' task', 10, 1);
  insert into public.habits (id, user_id, title) values (habit, uid, tag || ' habit');
  insert into public.habit_checkins (user_id, habit_id, local_date) values (uid, habit, '2026-11-28');
  insert into public.daily_checkins (user_id, local_date, mood, mood_emotion, note)
    values (uid, '2026-11-28', 4, 'happy', tag || ' private note');
  insert into public.weekly_reviews (id, user_id, week_start, planned, completed, wellness_confidence, checkin_days)
    values (review, uid, '2026-11-16', 5, 3, 'none', 1);
  insert into public.plan_adjustments (user_id, review_id, kind, percent_change, reason)
    values (uid, review, 'maintain', 0, 'Steady week');
  insert into public.xp_ledger (user_id, kind, ref_id, xp, occurred_on)
    values (uid, 'task_completed', gen_random_uuid(), 10, '2026-11-28');
  insert into public.notification_preferences (user_id) values (uid);
  insert into public.coach_settings (user_id, tone) values (uid, 'gentle');
  insert into public.coach_conversations (id, user_id, title) values (convo, uid, tag || ' chat');
  insert into public.coach_messages (conversation_id, user_id, role, content) values (convo, uid, 'user', tag || ' hello');
  insert into public.coach_suggestions (user_id, conversation_id, title, duration_minutes, effort)
    values (uid, convo, tag || ' step', 5, 1);
  insert into public.coach_usage (user_id, usage_date) values (uid, '2026-11-28');
  insert into public.account_export_requests (user_id) values (uid);
  insert into public.goal_drafts (user_id, slots, messages)
    values (uid, '{"wish": "Draft wish"}'::jsonb, '[{"role": "user", "content": "Draft hello"}]'::jsonb);
  insert into public.discovery_usage_events (user_id) values (uid);
end;
$$;

select pg_temp.seed_person('11111111-1111-4111-8111-111111111111', 'Alice');
select pg_temp.seed_person('22222222-2222-4222-8222-222222222222', 'Bob');

-- Every personal table, and the column that holds the owner.
create temp table personal_tables (name text, owner_column text);
insert into personal_tables values
  ('profiles', 'id'), ('user_preferences', 'user_id'), ('goals', 'user_id'), ('plan_items', 'user_id'),
  ('tasks', 'user_id'), ('habits', 'user_id'), ('habit_checkins', 'user_id'), ('daily_checkins', 'user_id'),
  ('weekly_reviews', 'user_id'), ('plan_adjustments', 'user_id'), ('xp_ledger', 'user_id'),
  ('notification_preferences', 'user_id'), ('coach_settings', 'user_id'), ('coach_conversations', 'user_id'),
  ('coach_messages', 'user_id'), ('coach_suggestions', 'user_id'), ('coach_usage', 'user_id'),
  ('account_export_requests', 'user_id'), ('goal_drafts', 'user_id'), ('discovery_usage_events', 'user_id');

-- The tables that have NO row for this person.
create function pg_temp.empty_tables_for(uid uuid) returns setof text language plpgsql as $$
declare t record; n bigint;
begin
  for t in select name, owner_column from personal_tables order by name loop
    execute format('select count(*) from public.%I where %I = $1', t.name, t.owner_column) into n using uid;
    if n = 0 then return next t.name; end if;
  end loop;
end;
$$;

-- The tables that DO have a row for this person.
create function pg_temp.filled_tables_for(uid uuid) returns setof text language plpgsql as $$
declare t record; n bigint;
begin
  for t in select name, owner_column from personal_tables order by name loop
    execute format('select count(*) from public.%I where %I = $1', t.name, t.owner_column) into n using uid;
    if n > 0 then return next t.name; end if;
  end loop;
end;
$$;

-- The inventory is complete ------------------------------------------------------------------

select is(
  (select count(*)::int from information_schema.columns c
     join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name = 'user_id'
      and c.table_name not in (select name from personal_tables)),
  0,
  'no table with a user_id column is missing from the deletion inventory');

select is(
  (select count(*)::int from pg_constraint
    where contype = 'f' and confrelid = 'auth.users'::regclass and connamespace = 'public'::regnamespace
      and confdeltype <> 'c'),
  0,
  'every foreign key from a public table to auth.users cascades on delete');

select is_empty(
  $$ select pg_temp.empty_tables_for('11111111-1111-4111-8111-111111111111') $$,
  'before deletion Alice has data in every personal table');
select is_empty(
  $$ select pg_temp.empty_tables_for('22222222-2222-4222-8222-222222222222') $$,
  'before deletion Bob has data in every personal table');

-- Privileges of the export limiter ------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.export_try_consume(uuid, interval)', 'execute'), 'anon cannot call the export limiter');
select ok(not has_function_privilege('authenticated', 'public.export_try_consume(uuid, interval)', 'execute'), 'signed-in users cannot call the export limiter');
select ok(has_function_privilege('service_role', 'public.export_try_consume(uuid, interval)', 'execute'), 'the Edge Function (service role) can call the export limiter');
select ok(not has_table_privilege('authenticated', 'public.account_export_requests', 'SELECT'), 'clients cannot read the export log');
select ok(not has_table_privilege('authenticated', 'public.account_export_requests', 'INSERT'), 'clients cannot write the export log');
select ok((select relrowsecurity from pg_catalog.pg_class where oid = 'public.account_export_requests'::regclass), 'the export log has row level security');

-- Export limit: one per window per person ---------------------------------------------------------

delete from public.account_export_requests;
select is(public.export_try_consume('11111111-1111-4111-8111-111111111111'), true, 'the first export is allowed');
select is(public.export_try_consume('11111111-1111-4111-8111-111111111111'), false, 'a second export right away is refused');
select is(public.export_try_consume('22222222-2222-4222-8222-222222222222'), true, 'another person is not affected by it');
update public.account_export_requests set requested_at = now() - interval '11 minutes'
 where user_id = '11111111-1111-4111-8111-111111111111';
select is(public.export_try_consume('11111111-1111-4111-8111-111111111111'), true, 'after the window the export is allowed again');
select is(public.export_try_consume(null), false, 'no person means no export');

-- Deleting the auth user removes everything of theirs ----------------------------------------------

select lives_ok($$ delete from auth.users where id = '11111111-1111-4111-8111-111111111111' $$, 'the account can be deleted');

select is_empty(
  $$ select pg_temp.filled_tables_for('11111111-1111-4111-8111-111111111111') $$,
  'after deletion no personal table has any row for Alice');
select is(
  (select count(*)::int from public.coach_messages where content like 'Alice%'),
  0,
  'her coach messages are gone');
select is(
  (select count(*)::int from public.daily_checkins where note like 'Alice%'),
  0,
  'her check-in notes are gone');
select is_empty(
  $$ select pg_temp.empty_tables_for('22222222-2222-4222-8222-222222222222') $$,
  'Bob still has all of his data');
select cmp_ok(
  (select count(*)::int from public.xp_rules), '>', 0,
  'global rules are untouched');
select is(
  (select count(*)::int from auth.users where id = '22222222-2222-4222-8222-222222222222'),
  1,
  'Bob still has his account');
select is(
  (select count(*)::int from public.goals where title like 'Bob%'),
  1,
  'Bob still has his goal');

select * from finish();
rollback;
