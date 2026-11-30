-- G1: guided goal conversation, database side. Designed in docs/GUIDED_GOAL_CONVERSATION_PLAN.md
-- and docs/REMAINING_IMPLEMENTATION_ROADMAP.md (item G1). LOCAL ONLY until the owner approves a
-- hosted rollout gate.
--
-- What this adds
--   * Optional, nullable text fields on public.goals (why, success_note, starting_point,
--     obstacle, measure_target + measure_unit, five_year_vision). Existing goals and the quick
--     goal form are unaffected.
--   * public.goal_drafts: ONE open draft per person (conversation, slots, proposal). Drafts expire
--     30 days after their last change. Clients can read and delete their own; every write goes
--     through a function that validates it.
--   * public.discovery_usage_events + discovery_try_consume(): server-side limits for the AI
--     conversation (per day and per minute), service role only.
--   * coach_settings.discovery_ai_consent_at + set_discovery_ai_consent(): the person's consent.
--   * create_goal_from_draft(): ONE transaction that creates the goal and the plan items the
--     person confirmed, then deletes the draft (or keeps it, only if the person opted in).
--
-- One source of truth for the plan: the roadmap is written ONLY to the existing
-- public.plan_items levels (objective_1y, milestone_6m, monthly, weekly), obeying the parent
-- and period rules of private.plan_items_check_tree(). There is no second roadmap table. The
-- 5-year vision is one short text on the goal. Daily actions are text in the weekly item's
-- detail; this migration never creates a task.
--
-- Privacy: drafts and usage rows reference auth.users with ON DELETE CASCADE, so deleting an
-- account removes them. Gemini is never called from the database.
--
-- Rollback (local only): drop the functions below, then goal_drafts and discovery_usage_events,
-- the coach_settings column and the goals columns.

-- goals: optional "make it concrete" fields ------------------------------------------------------

alter table public.goals
  add column why text,
  add column success_note text,
  add column starting_point text,
  add column obstacle text,
  add column measure_target numeric,
  add column measure_unit text,
  add column five_year_vision text;

alter table public.goals
  add constraint goals_why_clean check (why is null or private.is_clean_text(why, 1, 300, true)),
  add constraint goals_success_note_clean check (
    success_note is null or private.is_clean_text(success_note, 1, 300, true)
  ),
  add constraint goals_starting_point_clean check (
    starting_point is null or private.is_clean_text(starting_point, 1, 300, true)
  ),
  add constraint goals_obstacle_clean check (
    obstacle is null or private.is_clean_text(obstacle, 1, 300, true)
  ),
  add constraint goals_five_year_vision_clean check (
    five_year_vision is null or private.is_clean_text(five_year_vision, 1, 300, true)
  ),
  add constraint goals_measure_unit_clean check (
    measure_unit is null or private.is_clean_text(measure_unit, 1, 20)
  ),
  add constraint goals_measure_target_positive check (
    measure_target is null or (measure_target > 0 and measure_target < 1000000000)
  ),
  add constraint goals_measure_pair check ((measure_unit is null) = (measure_target is null));

comment on column public.goals.five_year_vision is
  'Optional short text: where the person wants this to lead in five years. Not a plan level.';

-- The person can edit these later like the other goal fields.
grant insert (why, success_note, starting_point, obstacle, measure_target, measure_unit, five_year_vision)
  on table public.goals to authenticated;
grant update (why, success_note, starting_point, obstacle, measure_target, measure_unit, five_year_vision)
  on table public.goals to authenticated;

-- coach_settings: consent for the AI conversation ---------------------------------------------------

alter table public.coach_settings add column discovery_ai_consent_at timestamptz;

comment on column public.coach_settings.discovery_ai_consent_at is
  'When the person agreed to the AI goal conversation (null = not agreed). Set only through set_discovery_ai_consent().';

-- goal_drafts ----------------------------------------------------------------------------------------

create table public.goal_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null default 'ai',
  status text not null default 'draft',
  current_phase text not null default 'open',
  turns smallint not null default 0,
  proposals_made smallint not null default 0,
  slots jsonb not null default '{}'::jsonb,
  messages jsonb not null default '[]'::jsonb,
  proposal jsonb,
  goal_id uuid references public.goals (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz,

  constraint goal_drafts_mode_known check (mode in ('ai', 'manual')),
  constraint goal_drafts_status_known check (status in ('draft', 'kept')),
  constraint goal_drafts_phase_known check (
    current_phase in ('open', 'clarify', 'explore', 'propose', 'review')
  ),
  constraint goal_drafts_turns_range check (turns between 0 and 14),
  constraint goal_drafts_proposals_range check (proposals_made between 0 and 2),
  constraint goal_drafts_slots_object check (pg_catalog.jsonb_typeof(slots) = 'object'),
  constraint goal_drafts_messages_array check (pg_catalog.jsonb_typeof(messages) = 'array'),
  constraint goal_drafts_proposal_object check (
    proposal is null or pg_catalog.jsonb_typeof(proposal) = 'object'
  ),
  constraint goal_drafts_size_limits check (
    pg_catalog.octet_length(slots::text) <= 8000
    and pg_catalog.octet_length(messages::text) <= 80000
    and (proposal is null or pg_catalog.octet_length(proposal::text) <= 20000)
  ),
  -- A draft is open and expires; a kept draft belongs to a saved goal and never expires.
  constraint goal_drafts_lifecycle check (
    (status = 'draft' and goal_id is null and expires_at is not null)
    or (status = 'kept' and goal_id is not null and expires_at is null)
  )
);

comment on table public.goal_drafts is
  'One open draft of the guided goal conversation per person (expires 30 days after the last change), or the original conversation kept after saving when the person opted in. Clients read and delete their own; writes go through functions.';

create unique index goal_drafts_one_open_per_person on public.goal_drafts (user_id) where status = 'draft';
create index goal_drafts_user_idx on public.goal_drafts (user_id, status);
create index goal_drafts_goal_idx on public.goal_drafts (goal_id) where goal_id is not null;
create index goal_drafts_expiry_idx on public.goal_drafts (expires_at) where status = 'draft';

-- Slot names the conversation framework knows (docs/GUIDED_GOAL_CONVERSATION_PLAN.md, section 4).
create function private.goal_draft_slots_valid(s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  k text;
  v jsonb;
  item jsonb;
  slot_names constant text[] := array[
    'area', 'wish', 'why', 'measure', 'measure_target', 'measure_unit', 'starting',
    'horizon', 'daily_minutes', 'obstacles', 'first_step', 'first_step_minutes'
  ];
begin
  if s is null or pg_catalog.jsonb_typeof(s) <> 'object' then
    return false;
  end if;
  for k, v in select key, value from pg_catalog.jsonb_each(s) loop
    if k = 'declined' then
      -- The slots the person chose not to answer ("I'd rather not say", skipped).
      if pg_catalog.jsonb_typeof(v) <> 'array' or pg_catalog.jsonb_array_length(v) > 12 then
        return false;
      end if;
      for item in select value from pg_catalog.jsonb_array_elements(v) loop
        if pg_catalog.jsonb_typeof(item) <> 'string' or not (item #>> '{}') = any (slot_names) then
          return false;
        end if;
      end loop;
    elsif k = 'area' then
      if pg_catalog.jsonb_typeof(v) <> 'string'
        or not (v #>> '{}') in ('health', 'career', 'learning', 'finance', 'relationships', 'personal') then
        return false;
      end if;
    elsif k = 'horizon' then
      if pg_catalog.jsonb_typeof(v) <> 'string'
        or not (v #>> '{}') in ('3_months', '6_months', '1_year', '5_years') then
        return false;
      end if;
    elsif k in ('wish', 'first_step') then
      if pg_catalog.jsonb_typeof(v) <> 'string'
        or not private.is_clean_text(v #>> '{}', case when k = 'wish' then 1 else 3 end, 120) then
        return false;
      end if;
    elsif k = 'measure' then
      if pg_catalog.jsonb_typeof(v) <> 'string' or not private.is_clean_text(v #>> '{}', 1, 200, true) then
        return false;
      end if;
    elsif k = 'measure_unit' then
      if pg_catalog.jsonb_typeof(v) <> 'string' or not private.is_clean_text(v #>> '{}', 1, 20) then
        return false;
      end if;
    elsif k in ('why', 'starting', 'obstacles') then
      if pg_catalog.jsonb_typeof(v) <> 'string' or not private.is_clean_text(v #>> '{}', 1, 300, true) then
        return false;
      end if;
    elsif k = 'measure_target' then
      if pg_catalog.jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <= 0 or (v #>> '{}')::numeric >= 1000000000 then
        return false;
      end if;
    elsif k = 'daily_minutes' then
      if pg_catalog.jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> pg_catalog.trunc((v #>> '{}')::numeric)
        or (v #>> '{}')::numeric not between 5 and 240 then
        return false;
      end if;
    elsif k = 'first_step_minutes' then
      -- A first small action never takes more than 10 minutes.
      if pg_catalog.jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> pg_catalog.trunc((v #>> '{}')::numeric)
        or (v #>> '{}')::numeric not between 1 and 10 then
        return false;
      end if;
    else
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create function private.goal_draft_messages_valid(m jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  item jsonb;
begin
  if m is null or pg_catalog.jsonb_typeof(m) <> 'array' or pg_catalog.jsonb_array_length(m) > 30 then
    return false;
  end if;
  for item in select value from pg_catalog.jsonb_array_elements(m) loop
    if pg_catalog.jsonb_typeof(item) <> 'object'
      or exists (select 1 from pg_catalog.jsonb_object_keys(item) k where k not in ('role', 'content'))
      or (item ->> 'role') not in ('user', 'assistant')
      or pg_catalog.jsonb_typeof(item -> 'content') <> 'string'
      or pg_catalog.char_length(item ->> 'content') not between 1 and 2000 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function private.goal_draft_slots_valid(jsonb) from public, anon, authenticated;
revoke all on function private.goal_draft_messages_valid(jsonb) from public, anon, authenticated;

-- Whoever writes: valid contents, owner never changes, expiry follows the last change.
create function private.goal_drafts_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'draft owner cannot change' using errcode = '23514';
  end if;
  if not private.goal_draft_slots_valid(new.slots) then
    raise exception 'invalid draft slots' using errcode = '23514';
  end if;
  if not private.goal_draft_messages_valid(new.messages) then
    raise exception 'invalid draft messages' using errcode = '23514';
  end if;
  if new.goal_id is not null
    and not exists (select 1 from public.goals g where g.id = new.goal_id and g.user_id = new.user_id) then
    raise exception 'goal not found' using errcode = '23514';
  end if;
  new.updated_at := pg_catalog.now();
  new.expires_at := case when new.status = 'draft' then pg_catalog.now() + interval '30 days' else null end;
  return new;
end;
$$;

revoke all on function private.goal_drafts_before_write() from public, anon, authenticated;

create trigger goal_drafts_before_write
  before insert or update on public.goal_drafts
  for each row execute function private.goal_drafts_before_write();

revoke all on table public.goal_drafts from public, anon, authenticated;
grant select, delete on table public.goal_drafts to authenticated;
alter table public.goal_drafts enable row level security;

create policy "Users can read their own live drafts"
  on public.goal_drafts for select to authenticated
  using ((select auth.uid()) = user_id and (status = 'kept' or expires_at > pg_catalog.now()));
create policy "Users can delete their own drafts"
  on public.goal_drafts for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Usage limit for the AI conversation ---------------------------------------------------------------

create table public.discovery_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.discovery_usage_events is
  'One row per AI conversation call, for the daily and per-minute limits. Written only by discovery_try_consume(); old rows are pruned there.';

create index discovery_usage_events_user_idx on public.discovery_usage_events (user_id, created_at desc);

revoke all on table public.discovery_usage_events from public, anon, authenticated;
alter table public.discovery_usage_events enable row level security;

-- Counts one call if the person is under today's limit and the per-minute limit.
-- Returns 'ok', 'daily_limit' or 'too_fast'. Atomic per person.
create function public.discovery_try_consume(p_user uuid, p_daily_limit integer, p_per_minute integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := private.local_today(p_user);
  tz text := coalesce((select p.timezone from public.profiles p where p.id = p_user), 'UTC');
  used integer;
  recent integer;
begin
  if p_user is null then
    return 'daily_limit';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('discovery:' || p_user::text, 0));

  delete from public.discovery_usage_events e
  where e.user_id = p_user and e.created_at < pg_catalog.now() - interval '3 days';

  select pg_catalog.count(*) into used
  from public.discovery_usage_events e
  where e.user_id = p_user and (e.created_at at time zone tz)::date = today;
  if used >= p_daily_limit then
    return 'daily_limit';
  end if;

  select pg_catalog.count(*) into recent
  from public.discovery_usage_events e
  where e.user_id = p_user and e.created_at > pg_catalog.now() - interval '1 minute';
  if recent >= p_per_minute then
    return 'too_fast';
  end if;

  insert into public.discovery_usage_events (user_id) values (p_user);
  return 'ok';
end;
$$;

revoke all on function public.discovery_try_consume(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.discovery_try_consume(uuid, integer, integer) to service_role;

-- Consent ---------------------------------------------------------------------------------------------

-- The person agrees (true) or withdraws (false). Withdrawing deletes nothing already stored.
create function public.set_discovery_ai_consent(p_granted boolean)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  stamp timestamptz := case when p_granted then pg_catalog.now() else null end;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  insert into public.coach_settings (user_id, discovery_ai_consent_at)
  values (uid, stamp)
  on conflict (user_id) do update set discovery_ai_consent_at = excluded.discovery_ai_consent_at;
  return stamp;
end;
$$;

revoke all on function public.set_discovery_ai_consent(boolean) from public, anon, authenticated;
grant execute on function public.set_discovery_ai_consent(boolean) to authenticated;

-- Draft access ----------------------------------------------------------------------------------------

-- Service role (the Edge Function): the person's open draft, creating it when there is none.
-- An expired draft is removed first, so it can never block a new one.
create function public.goal_draft_start(p_user uuid, p_mode text default 'ai')
returns public.goal_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft public.goal_drafts;
begin
  if p_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('draft:' || p_user::text, 0));
  delete from public.goal_drafts d
  where d.user_id = p_user and d.status = 'draft' and d.expires_at <= pg_catalog.now();
  select d.* into draft from public.goal_drafts d where d.user_id = p_user and d.status = 'draft';
  if not found then
    insert into public.goal_drafts (user_id, mode) values (p_user, p_mode) returning * into draft;
  end if;
  return draft;
end;
$$;

revoke all on function public.goal_draft_start(uuid, text) from public, anon, authenticated;
grant execute on function public.goal_draft_start(uuid, text) to service_role;

-- The person (manual questions): save their own answers. Never touches the conversation, the
-- turn counters or the proposal. Switching to the simple questions keeps everything said so far.
create function public.save_goal_draft(p_slots jsonb, p_phase text default null)
returns public.goal_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  draft public.goal_drafts;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('draft:' || uid::text, 0));
  delete from public.goal_drafts d
  where d.user_id = uid and d.status = 'draft' and d.expires_at <= pg_catalog.now();
  select d.* into draft from public.goal_drafts d where d.user_id = uid and d.status = 'draft' for update;
  if not found then
    insert into public.goal_drafts (user_id, mode, slots)
    values (uid, 'manual', coalesce(p_slots, '{}'::jsonb))
    returning * into draft;
  else
    update public.goal_drafts
    set mode = 'manual',
        slots = coalesce(p_slots, '{}'::jsonb),
        current_phase = coalesce(p_phase, current_phase)
    where id = draft.id
    returning * into draft;
  end if;
  return draft;
end;
$$;

revoke all on function public.save_goal_draft(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_goal_draft(jsonb, text) to authenticated;

-- Removes the caller's expired draft (also hidden by the read policy before this runs).
create function public.purge_my_expired_goal_drafts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  removed integer;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.goal_drafts d
  where d.user_id = uid and d.status = 'draft' and d.expires_at <= pg_catalog.now();
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_my_expired_goal_drafts() from public, anon, authenticated;
grant execute on function public.purge_my_expired_goal_drafts() to authenticated;

-- Everyone's expired drafts, for a scheduled job on the hosted project (a separate rollout gate).
create function public.purge_expired_goal_drafts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.goal_drafts d where d.status = 'draft' and d.expires_at <= pg_catalog.now();
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_expired_goal_drafts() from public, anon, authenticated;
grant execute on function public.purge_expired_goal_drafts() to service_role;

-- Saving the goal ---------------------------------------------------------------------------------------

-- ONE transaction. p_goal is what the person confirmed on the review screen (not a copy of the
-- model's proposal): { title, category, horizon, why?, success_note?, starting_point?, obstacle?,
-- measure_target?, measure_unit?, five_year_vision?, description? }. Category is required here:
-- the person confirms it on the review screen even when it stayed unset during the conversation.
--
-- p_roadmap is the plan items the person kept: { objective_1y?, milestone_6m?, monthly?, weekly? },
-- each { title, detail? }. Periods are computed here from the person's own local date, never taken
-- from the model. A level is allowed only when it fits the goal's horizon:
--   3_months: monthly, weekly; 6_months: milestone_6m and below; 1_year and 5_years: all four.
-- A level's parent is the item one level above, when that level is present; otherwise it hangs
-- directly under the goal. Items are created active with source 'coach' because the person has
-- just confirmed them. No task is created. Daily actions belong in the weekly item's detail.
--
-- The draft is then deleted, unless p_keep is true: then the original conversation stays,
-- linked to the goal, and the person can delete it later. Errors: not_authenticated,
-- draft_not_found, invalid_goal, invalid_roadmap, roadmap_level_not_allowed.
create function public.create_goal_from_draft(
  p_draft_id uuid,
  p_goal jsonb,
  p_roadmap jsonb default '{}'::jsonb,
  p_keep boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  draft public.goal_drafts;
  created public.goals;
  today date;
  horizon text;
  levels constant text[] := array['objective_1y', 'milestone_6m', 'monthly', 'weekly'];
  allowed text[];
  lvl text;
  item jsonb;
  previous_id uuid;
  previous_present boolean := false;
  new_id uuid;
  ends date;
  key text;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select d.* into draft from public.goal_drafts d
  where d.id = p_draft_id and d.user_id = uid and d.status = 'draft' and d.expires_at > pg_catalog.now()
  for update;
  if not found then
    raise exception 'draft_not_found' using errcode = 'P0001';
  end if;

  if p_goal is null or pg_catalog.jsonb_typeof(p_goal) <> 'object'
    or p_goal ->> 'title' is null
    or pg_catalog.jsonb_typeof(p_goal -> 'title') <> 'string'
    or coalesce(p_goal ->> 'category', '') not in ('health', 'career', 'learning', 'finance', 'relationships', 'personal')
    or coalesce(p_goal ->> 'horizon', '') not in ('3_months', '6_months', '1_year', '5_years') then
    raise exception 'invalid_goal' using errcode = 'P0001';
  end if;
  for key in select k from pg_catalog.jsonb_object_keys(p_goal) k loop
    if key not in ('title', 'category', 'horizon', 'description', 'why', 'success_note', 'starting_point',
                   'obstacle', 'measure_target', 'measure_unit', 'five_year_vision') then
      raise exception 'invalid_goal' using errcode = 'P0001';
    end if;
  end loop;
  if (p_goal ? 'measure_target' and pg_catalog.jsonb_typeof(p_goal -> 'measure_target') <> 'number')
    or exists (
      select 1 from pg_catalog.jsonb_each(p_goal) e
      where e.key not in ('measure_target') and pg_catalog.jsonb_typeof(e.value) not in ('string', 'null')
    ) then
    raise exception 'invalid_goal' using errcode = 'P0001';
  end if;

  if p_roadmap is null or pg_catalog.jsonb_typeof(p_roadmap) <> 'object' then
    raise exception 'invalid_roadmap' using errcode = 'P0001';
  end if;
  horizon := p_goal ->> 'horizon';
  allowed := case horizon
    when '3_months' then array['monthly', 'weekly']
    when '6_months' then array['milestone_6m', 'monthly', 'weekly']
    else array['objective_1y', 'milestone_6m', 'monthly', 'weekly']
  end;
  for key in select k from pg_catalog.jsonb_object_keys(p_roadmap) k loop
    if not key = any (levels) then
      raise exception 'invalid_roadmap' using errcode = 'P0001';
    end if;
    if not key = any (allowed) then
      raise exception 'roadmap_level_not_allowed' using errcode = 'P0001';
    end if;
    if pg_catalog.jsonb_typeof(p_roadmap -> key) <> 'object' or p_roadmap -> key ->> 'title' is null then
      raise exception 'invalid_roadmap' using errcode = 'P0001';
    end if;
  end loop;

  today := private.local_today(uid);

  insert into public.goals (
    user_id, title, description, category, horizon, why, success_note, starting_point, obstacle,
    measure_target, measure_unit, five_year_vision
  ) values (
    uid,
    p_goal ->> 'title',
    p_goal ->> 'description',
    p_goal ->> 'category',
    horizon,
    p_goal ->> 'why',
    p_goal ->> 'success_note',
    p_goal ->> 'starting_point',
    p_goal ->> 'obstacle',
    case when p_goal ? 'measure_target' then (p_goal ->> 'measure_target')::numeric end,
    p_goal ->> 'measure_unit',
    p_goal ->> 'five_year_vision'
  ) returning * into created;

  foreach lvl in array levels loop
    if p_roadmap ? lvl then
      item := p_roadmap -> lvl;
      ends := case lvl
        when 'objective_1y' then ((today + interval '1 year')::date - 1)
        when 'milestone_6m' then ((today + interval '6 months')::date - 1)
        when 'monthly' then ((today + interval '1 month')::date - 1)
        else today + 6
      end;
      insert into public.plan_items (
        user_id, goal_id, parent_id, level, title, detail, period_start, period_end, status, source
      ) values (
        uid, created.id,
        case when previous_present then previous_id end,
        lvl, item ->> 'title', item ->> 'detail', today, ends, 'active', 'coach'
      ) returning id into new_id;
      previous_id := new_id;
      previous_present := true;
    else
      previous_present := false;
    end if;
  end loop;

  if p_keep then
    update public.goal_drafts set status = 'kept', goal_id = created.id where id = draft.id;
  else
    delete from public.goal_drafts where id = draft.id;
  end if;

  return created.id;
end;
$$;

revoke all on function public.create_goal_from_draft(uuid, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.create_goal_from_draft(uuid, jsonb, jsonb, boolean) to authenticated;
