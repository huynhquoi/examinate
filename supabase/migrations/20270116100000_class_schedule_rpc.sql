-- Client RPCs over the class schedule. Every write locks the class row first, so two edits cannot replan at once.
create function public.class_schedule_gate(p_class_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true
     or public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.classes c where c.id = p_class_id) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
end;
$$;

create function public.class_schedule_open(p_class_id uuid)
returns public.classes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
begin
  perform public.class_schedule_gate(p_class_id);
  select * into v_class from public.classes c where c.id = p_class_id for update;
  if v_class.ended_at is not null then
    raise exception 'class_ended' using errcode = '22023';
  end if;
  return v_class;
end;
$$;

create function public.class_session_open(p_session_id uuid, p_reason text, p_note text)
returns public.class_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.class_sessions;
begin
  perform public.class_schedule_open((select s.class_id from public.class_sessions s where s.id = p_session_id));
  select * into v_session from public.class_sessions s where s.id = p_session_id;
  if not found then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'session_cancelled' using errcode = '22023';
  end if;
  if v_session.marked_at is not null then
    raise exception 'session_marked' using errcode = '22023';
  end if;
  if (p_reason in ('teacher_busy', 'holiday', 'class_request', 'technical', 'other')) is not true then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  if p_reason = 'other' and (p_note ~ '\S') is not true then
    raise exception 'note_required' using errcode = '22023';
  end if;
  if length(btrim(p_note, E' \t\n\r')) > 300 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  return v_session;
end;
$$;

create function public.class_session_time(p_date date, p_time time, p_duration integer)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if (p_date between '2020-01-01' and '2100-12-31') is not true
     or (p_time < '24:00') is not true
     or (p_duration between 15 and 480) is not true then
    raise exception 'invalid_session' using errcode = '22023';
  end if;
  return (p_date + date_trunc('minute', p_time)::time) at time zone 'Asia/Saigon';
end;
$$;

create function public.class_schedule_stored_slots(p_class_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('weekday', l.weekday, 'starts_at', to_char(l.starts_at, 'HH24:MI'),
                                               'duration_minutes', l.duration_minutes) order by l.weekday), '[]')
    from public.class_schedule_slots l where l.class_id = p_class_id
$$;

create function public.class_schedule(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_gate(p_class_id);
  return (
    select jsonb_build_object(
      'starts_on', c.starts_on, 'ends_on', c.ends_on, 'planned', c.planned_sessions, 'ended', c.ended_at is not null,
      'today', (now() at time zone 'Asia/Saigon')::date,
      'slots', public.class_schedule_stored_slots(c.id),
      'sessions', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id, 'source', s.source, 'status', s.status, 'duration_minutes', s.duration_minutes,
          'date', to_char(s.starts_at at time zone 'Asia/Saigon', 'YYYY-MM-DD'),
          'time', to_char(s.starts_at at time zone 'Asia/Saigon', 'HH24:MI'),
          'original_date', to_char(s.original_starts_at at time zone 'Asia/Saigon', 'YYYY-MM-DD'),
          'original_time', to_char(s.original_starts_at at time zone 'Asia/Saigon', 'HH24:MI'),
          'past', s.starts_at <= now(), 'moved', s.status = 'scheduled' and s.changed_at is not null,
          'marked', s.marked_at is not null, 'reason', s.change_reason, 'note', s.change_note) order by s.starts_at, s.created_at, s.id), '[]')
        from public.class_sessions s where s.class_id = c.id))
      from public.classes c where c.id = p_class_id);
end;
$$;

create function public.class_schedule_preview(p_class_id uuid, p_starts_on date, p_planned integer, p_slots jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_last timestamptz;
begin
  perform public.class_schedule_gate(p_class_id);
  select max(x.at) into v_last from (
    select p.starts_at as at from public.class_sessions_plan(p_class_id, p_starts_on, p_planned, p_slots) p
    union all
    select s.starts_at from public.class_sessions s
     where s.class_id = p_class_id and s.status = 'scheduled' and not public.class_session_untouched(s)) x;
  return jsonb_build_object('planned', p_planned, 'ends_on', (v_last at time zone 'Asia/Saigon')::date);
end;
$$;

create function public.class_schedule_set(p_class_id uuid, p_starts_on date, p_planned integer, p_slots jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_open(p_class_id);
  perform public.class_sessions_replan(p_class_id, p_starts_on, p_planned, p_slots);
  delete from public.class_schedule_slots l where l.class_id = p_class_id;
  insert into public.class_schedule_slots (class_id, weekday, starts_at, duration_minutes)
  select p_class_id, (e ->> 'weekday')::smallint, (e ->> 'starts_at')::time, (e ->> 'duration_minutes')::smallint
    from jsonb_array_elements(p_slots) e;
end;
$$;

create function public.class_schedule_clear(p_class_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_open(p_class_id);
  if exists (select 1 from public.class_sessions s where s.class_id = p_class_id and s.marked_at is not null) then
    raise exception 'schedule_has_attendance' using errcode = '22023';
  end if;
  delete from public.class_sessions s where s.class_id = p_class_id;
  delete from public.class_schedule_slots l where l.class_id = p_class_id;
  update public.classes c set planned_sessions = null where c.id = p_class_id;
end;
$$;
