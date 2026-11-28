-- The coach's Edge Function writes conversations and suggestions as the service role, and
-- their title check constraints call private.is_clean_text. That function is a pure,
-- side-effect-free validator (security definer, no table access), already callable by signed-in
-- users; the service role needs the same, or its inserts fail on the check.
--
-- Rollback (local only): revoke execute on function private.is_clean_text(text, integer, integer, boolean) from service_role;

grant execute on function private.is_clean_text(text, integer, integer, boolean) to service_role;
