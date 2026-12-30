create function public.class_sessions_calendar(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (isfinite(p_from) and isfinite(p_to) and p_to - p_from between 0 and 61) is not true then
    raise exception 'invalid_range' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'today', (now() at time zone 'Asia/Saigon')::date,
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'class_id', s.class_id, 'source', s.source, 'status', s.status, 'duration_minutes', s.duration_minutes,
        'date', to_char(s.starts_at at time zone 'Asia/Saigon', 'YYYY-MM-DD'),
        'time', to_char(s.starts_at at time zone 'Asia/Saigon', 'HH24:MI'),
        'original_date', to_char(s.original_starts_at at time zone 'Asia/Saigon', 'YYYY-MM-DD'),
        'original_time', to_char(s.original_starts_at at time zone 'Asia/Saigon', 'HH24:MI'),
        'past', s.starts_at <= now(), 'moved', s.status = 'scheduled' and s.changed_at is not null,
        'marked', s.marked_at is not null) order by s.starts_at, c.name, s.created_at, s.id), '[]')
      from public.classes c
      join public.class_sessions s on s.class_id = c.id
     where public.can_manage_class(c.id)
       and s.starts_at >= p_from::timestamp at time zone 'Asia/Saigon'
       and s.starts_at < (p_to + 1)::timestamp at time zone 'Asia/Saigon'
       -- An ended class no longer teaches the sessions left on its schedule.
       and (c.ended_at is null or s.starts_at <= c.ended_at)));
end;
$$;

revoke all on function public.class_sessions_calendar(date, date) from public, anon, authenticated, service_role;
grant execute on function public.class_sessions_calendar(date, date) to authenticated;
