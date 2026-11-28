-- Mood check-in: remember which of eight emotions the person picked, not only a 1 to 5 score.
--
-- The 1 to 5 `mood` is still what the weekly review reads (it carries the wellness score), so
-- it is derived from the emotion by this fixed table, on the server, and a constraint keeps
-- the two from ever disagreeing:
--
--   loved 5   thrilled 5   happy 4   calm 4   okay 3   down 2   frustrated 2   overwhelmed 1
--
-- Energy and stress are separate questions, so "calm" and "frustrated" are not mixed up with
-- them: this is only how pleasant the person feels. Additive; existing check-ins keep their
-- mood and simply have no emotion.
--
-- Rollback (local only): restore the previous log_checkin from 20261128140000, drop the
-- two constraints and the column.

alter table public.daily_checkins add column mood_emotion text;

alter table public.daily_checkins add constraint daily_checkins_emotion_known check (
  mood_emotion is null
  or mood_emotion in ('loved', 'thrilled', 'happy', 'calm', 'okay', 'down', 'overwhelmed', 'frustrated')
);

alter table public.daily_checkins add constraint daily_checkins_emotion_matches_mood check (
  mood_emotion is null
  or mood = case mood_emotion
    when 'loved' then 5
    when 'thrilled' then 5
    when 'happy' then 4
    when 'calm' then 4
    when 'okay' then 3
    when 'down' then 2
    when 'frustrated' then 2
    when 'overwhelmed' then 1
  end
);

comment on column public.daily_checkins.mood_emotion is
  'Which emotion the person picked. mood (1 to 5) is derived from it and cannot disagree.';

drop function public.log_checkin(smallint, smallint, smallint, smallint, smallint, text);

-- Saves today's check-in (the person's local date); saving again the same day replaces the
-- answers. Every answer is optional but at least one is needed. When an emotion is given,
-- mood is set from it (any mood sent with it is ignored). Errors: not_authenticated,
-- invalid_checkin.
create function public.log_checkin(
  p_mood smallint default null,
  p_energy smallint default null,
  p_stress smallint default null,
  p_sleep_quality smallint default null,
  p_effort_vs_results smallint default null,
  p_note text default null,
  p_emotion text default null
)
returns public.daily_checkins
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_note text := nullif(pg_catalog.btrim(p_note), '');
  mood_value smallint := p_mood;
  saved public.daily_checkins;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_emotion is not null then
    mood_value := case p_emotion
      when 'loved' then 5
      when 'thrilled' then 5
      when 'happy' then 4
      when 'calm' then 4
      when 'okay' then 3
      when 'down' then 2
      when 'frustrated' then 2
      when 'overwhelmed' then 1
    end;
    if mood_value is null then
      raise exception 'invalid_checkin' using errcode = 'P0001';
    end if;
  end if;

  if (mood_value is not null and mood_value not between 1 and 5)
    or (p_energy is not null and p_energy not between 1 and 5)
    or (p_stress is not null and p_stress not between 1 and 5)
    or (p_sleep_quality is not null and p_sleep_quality not between 1 and 5)
    or (p_effort_vs_results is not null and p_effort_vs_results not between 1 and 5)
    or (clean_note is not null and not private.is_clean_text(clean_note, 1, 280, true))
    or (mood_value is null and p_energy is null and p_stress is null
        and p_sleep_quality is null and p_effort_vs_results is null and clean_note is null) then
    raise exception 'invalid_checkin' using errcode = 'P0001';
  end if;

  insert into public.daily_checkins as c
    (user_id, local_date, mood, mood_emotion, energy, stress, sleep_quality, effort_vs_results, note)
  values
    (uid, private.local_today(uid), mood_value, p_emotion, p_energy, p_stress, p_sleep_quality,
     p_effort_vs_results, clean_note)
  on conflict (user_id, local_date) do update
    set mood = excluded.mood,
        mood_emotion = excluded.mood_emotion,
        energy = excluded.energy,
        stress = excluded.stress,
        sleep_quality = excluded.sleep_quality,
        effort_vs_results = excluded.effort_vs_results,
        note = excluded.note
  returning c.* into saved;

  return saved;
end;
$$;

revoke all on function public.log_checkin(smallint, smallint, smallint, smallint, smallint, text, text) from public, anon, authenticated;
grant execute on function public.log_checkin(smallint, smallint, smallint, smallint, smallint, text, text) to authenticated;
