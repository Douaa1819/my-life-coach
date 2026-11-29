-- B8: account deletion and data export. See docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md.
--
-- Deleting an account needs no new table: every personal table already references auth.users
-- with `on delete cascade`, so removing the auth user removes the rows (proved by
-- supabase/tests/database/account_deletion.test.sql).
--
-- The export is rate limited so a heavy query cannot be hammered. The log below holds only a
-- user id and a time; it is removed with the account like everything else.
--
-- Rollback (local only): drop function public.export_try_consume; drop table
-- public.account_export_requests.

create table public.account_export_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);

create index account_export_requests_user_time_idx
  on public.account_export_requests (user_id, requested_at desc);

-- Only the server (service role) touches this table; the app has no access at all.
alter table public.account_export_requests enable row level security;
revoke all on table public.account_export_requests from public, anon, authenticated;

-- True when the export may run now, and records it. False when one already ran inside the window.
create function public.export_try_consume(p_user uuid, p_window interval default interval '10 minutes')
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null then
    return false;
  end if;

  -- Old entries have no use; keep the table tiny.
  delete from public.account_export_requests
   where user_id = p_user and requested_at < now() - interval '1 day';

  if exists (
    select 1 from public.account_export_requests
     where user_id = p_user and requested_at > now() - p_window
  ) then
    return false;
  end if;

  insert into public.account_export_requests (user_id) values (p_user);
  return true;
end;
$$;

revoke all on function public.export_try_consume(uuid, interval) from public, anon, authenticated;
grant execute on function public.export_try_consume(uuid, interval) to service_role;
grant select, insert, delete on table public.account_export_requests to service_role;
