-- B6 and B7: AI Coach foundation. Designed in docs/BACKEND_PLAN.md, section 7.
--
-- The Gemini key lives only in Edge Function secrets, never in the app or in the database.
-- The app talks to the coach only through Edge Functions; clients can read their own
-- conversations but cannot write messages, usage or suggestions.
--
-- Privacy (product owner's decisions)
--   * The coach sees nothing about the person's goals, habits or check-ins unless they turn
--     that on in coach_settings. Every sharing switch is OFF by default.
--   * Check-in answers are never part of what the coach reads unless share_checkins is on.
--
-- Safety
--   * Model output is stored as text and shown as text. It can never change XP, status or
--     permissions. It can only propose steps (coach_suggestions), which the person accepts
--     or dismisses; nothing is added to their plan without their yes.
--   * Usage is limited per person per day and per minute, enforced in coach_try_consume().
--
-- Rollback (local only): drop the functions, then coach_suggestions, coach_messages,
-- coach_conversations, coach_usage and coach_settings.

-- coach_settings ------------------------------------------------------------------

create table public.coach_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  share_goals boolean not null default false,
  share_habits boolean not null default false,
  share_checkins boolean not null default false,
  tone text not null default 'gentle',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint coach_settings_tone_known check (tone in ('gentle', 'direct', 'energetic'))
);

comment on table public.coach_settings is
  'What the coach may see and how it speaks. Every sharing switch is off until the person turns it on.';

create trigger coach_settings_set_updated_at
  before update on public.coach_settings
  for each row execute function private.set_updated_at();

-- coach_conversations and coach_messages ---------------------------------------------

create table public.coach_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint coach_conversations_title_clean check (title is null or private.is_clean_text(title, 1, 120))
);

create index coach_conversations_user_idx on public.coach_conversations (user_id, updated_at desc);

create table public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.coach_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  content text not null,
  safety_flag text,
  created_at timestamptz not null default now(),

  constraint coach_messages_role_known check (role in ('user', 'assistant')),
  constraint coach_messages_content_length check (pg_catalog.char_length(content) between 1 and 4000),
  constraint coach_messages_flag_known check (safety_flag is null or safety_flag in ('crisis_redirect'))
);

create index coach_messages_conversation_idx on public.coach_messages (conversation_id, created_at);

-- A message must belong to the conversation's owner, whoever writes it.
create function private.coach_messages_check_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  owner uuid;
begin
  select c.user_id into owner from public.coach_conversations c where c.id = new.conversation_id;
  if owner is null or owner <> new.user_id then
    raise exception 'conversation not found' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.coach_messages_check_owner() from public, anon, authenticated;

create trigger coach_messages_check_owner
  before insert on public.coach_messages
  for each row execute function private.coach_messages_check_owner();

-- coach_usage -------------------------------------------------------------------------

create table public.coach_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  requests integer not null default 0,
  primary key (user_id, usage_date),

  constraint coach_usage_requests_non_negative check (requests >= 0)
);

comment on table public.coach_usage is
  'How many coach requests a person made on a local day. Written only by coach_try_consume().';

-- coach_suggestions ---------------------------------------------------------------------

create table public.coach_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid references public.coach_conversations (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null,
  duration_minutes smallint not null,
  effort smallint not null,
  status text not null default 'proposed',
  created_at timestamptz not null default now(),
  decided_at timestamptz,

  constraint coach_suggestions_title_clean check (private.is_clean_text(title, 1, 120)),
  constraint coach_suggestions_duration_range check (duration_minutes between 1 and 240),
  constraint coach_suggestions_effort_range check (effort between 1 and 3),
  constraint coach_suggestions_status_known check (status in ('proposed', 'accepted', 'dismissed')),
  constraint coach_suggestions_decided_matches_status check ((status = 'proposed') = (decided_at is null))
);

comment on table public.coach_suggestions is
  'A step the coach proposed. It joins the person''s plan only if they accept it.';

create index coach_suggestions_user_idx on public.coach_suggestions (user_id, status, created_at desc);

-- A suggestion can only point at a goal that belongs to the same person.
create function private.coach_suggestions_check_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  goal_owner uuid;
begin
  if new.goal_id is not null then
    select g.user_id into goal_owner from public.goals g where g.id = new.goal_id;
    if goal_owner is null or goal_owner <> new.user_id then
      raise exception 'goal not found' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.coach_suggestions_check_owner() from public, anon, authenticated;

create trigger coach_suggestions_check_owner
  before insert on public.coach_suggestions
  for each row execute function private.coach_suggestions_check_owner();

-- Privileges and RLS --------------------------------------------------------------------

revoke all on table public.coach_settings from public, anon, authenticated;
revoke all on table public.coach_conversations from public, anon, authenticated;
revoke all on table public.coach_messages from public, anon, authenticated;
revoke all on table public.coach_usage from public, anon, authenticated;
revoke all on table public.coach_suggestions from public, anon, authenticated;

grant select on table public.coach_settings to authenticated;
grant insert (share_goals, share_habits, share_checkins, tone) on table public.coach_settings to authenticated;
grant update (share_goals, share_habits, share_checkins, tone) on table public.coach_settings to authenticated;
grant delete on table public.coach_settings to authenticated;
grant select, delete on table public.coach_conversations to authenticated;
grant select on table public.coach_messages to authenticated;
grant select on table public.coach_usage to authenticated;
grant select on table public.coach_suggestions to authenticated;

alter table public.coach_settings enable row level security;
alter table public.coach_conversations enable row level security;
alter table public.coach_messages enable row level security;
alter table public.coach_usage enable row level security;
alter table public.coach_suggestions enable row level security;

create policy "Users can read their own coach settings"
  on public.coach_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert their own coach settings"
  on public.coach_settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own coach settings"
  on public.coach_settings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own coach settings"
  on public.coach_settings for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their own conversations"
  on public.coach_conversations for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can delete their own conversations"
  on public.coach_conversations for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their own coach messages"
  on public.coach_messages for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their own coach usage"
  on public.coach_usage for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can read their own coach suggestions"
  on public.coach_suggestions for select to authenticated using ((select auth.uid()) = user_id);

-- Usage limit (called only by the Edge Function, with the service role) ---------------------

-- Counts one request if the person is under today's limit and the per-minute limit.
-- Returns 'ok', 'daily_limit' or 'too_fast'. Atomic: concurrent calls cannot exceed the limit.
create function public.coach_try_consume(p_user uuid, p_daily_limit integer, p_per_minute integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := private.local_today(p_user);
  used integer;
  recent integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('coach:' || p_user::text, 0));

  select coalesce(u.requests, 0) into used
  from public.coach_usage u where u.user_id = p_user and u.usage_date = today;
  used := coalesce(used, 0);
  if used >= p_daily_limit then
    return 'daily_limit';
  end if;

  select pg_catalog.count(*) into recent
  from public.coach_messages m
  where m.user_id = p_user and m.role = 'user' and m.created_at > pg_catalog.now() - interval '1 minute';
  if recent >= p_per_minute then
    return 'too_fast';
  end if;

  insert into public.coach_usage (user_id, usage_date, requests)
  values (p_user, today, 1)
  on conflict (user_id, usage_date) do update set requests = public.coach_usage.requests + 1;
  return 'ok';
end;
$$;

revoke all on function public.coach_try_consume(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.coach_try_consume(uuid, integer, integer) to service_role;

-- Suggestions: accept or dismiss ----------------------------------------------------------

-- Accepting adds the step to today's plan (as a coach-sourced task). Errors: not_authenticated,
-- suggestion_not_found, suggestion_not_proposed.
create function public.accept_coach_suggestion(p_suggestion_id uuid)
returns public.tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  suggestion public.coach_suggestions;
  created public.tasks;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select s.* into suggestion from public.coach_suggestions s
  where s.id = p_suggestion_id and s.user_id = uid for update;
  if not found then
    raise exception 'suggestion_not_found' using errcode = 'P0001';
  end if;
  if suggestion.status <> 'proposed' then
    raise exception 'suggestion_not_proposed' using errcode = 'P0001';
  end if;

  insert into public.tasks (user_id, goal_id, task_date, title, duration_minutes, effort, source)
  values (uid, suggestion.goal_id, private.local_today(uid), suggestion.title,
          suggestion.duration_minutes, suggestion.effort, 'coach')
  returning * into created;

  update public.coach_suggestions set status = 'accepted', decided_at = pg_catalog.now()
  where id = suggestion.id;
  return created;
end;
$$;

create function public.dismiss_coach_suggestion(p_suggestion_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  suggestion public.coach_suggestions;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select s.* into suggestion from public.coach_suggestions s
  where s.id = p_suggestion_id and s.user_id = uid for update;
  if not found then
    raise exception 'suggestion_not_found' using errcode = 'P0001';
  end if;
  if suggestion.status <> 'proposed' then
    raise exception 'suggestion_not_proposed' using errcode = 'P0001';
  end if;
  update public.coach_suggestions set status = 'dismissed', decided_at = pg_catalog.now()
  where id = suggestion.id;
end;
$$;

revoke all on function public.accept_coach_suggestion(uuid) from public, anon, authenticated;
revoke all on function public.dismiss_coach_suggestion(uuid) from public, anon, authenticated;
grant execute on function public.accept_coach_suggestion(uuid) to authenticated;
grant execute on function public.dismiss_coach_suggestion(uuid) to authenticated;
