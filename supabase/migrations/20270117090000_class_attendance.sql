-- Attendance per session. Tracking only; a missing row means "not counted", not a third status.
create table public.class_attendance (
  session_id uuid not null references public.class_sessions (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete cascade,
  is_present boolean not null,
  absence_reason text check (absence_reason in ('sick', 'busy', 'school_exam', 'technical', 'no_notice', 'other')),
  absence_note text check (length(absence_note) <= 300),
  primary key (session_id, student_id),
  constraint class_attendance_reason check (
    case when is_present then absence_reason is null and absence_note is null else absence_reason is not null end),
  constraint class_attendance_other_note check (absence_reason is distinct from 'other' or absence_note is not null and absence_note ~ '\S')
);
create index class_attendance_student on public.class_attendance (student_id);
alter table public.class_attendance enable row level security;
revoke all on public.class_attendance from public, anon, authenticated;

-- The one definition of "attendance may be written for this session"; an ended class keeps only what it had taught.
create function public.class_session_markable(s public.class_sessions, p_ended_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select s.status = 'scheduled' and s.starts_at <= now() and (p_ended_at is null or s.starts_at <= p_ended_at)
$$;

create function public.class_attendance_open(p_session_id uuid, p_expected_marked_at timestamptz)
returns public.class_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_session public.class_sessions;
begin
  select s.class_id into v_class.id from public.class_sessions s where s.id = p_session_id;
  perform public.class_schedule_gate(v_class.id);
  select * into v_class from public.classes c where c.id = v_class.id for update;
  select * into v_session from public.class_sessions s where s.id = p_session_id;
  if not found then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if v_session.marked_at is distinct from p_expected_marked_at then
    raise exception 'attendance_changed' using errcode = '22023';
  end if;
  if public.class_session_markable(v_session, v_class.ended_at) is not true then
    raise exception 'session_not_markable' using errcode = '22023';
  end if;
  return v_session;
end;
$$;

create function public.class_attendance(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.class_schedule_gate((select s.class_id from public.class_sessions s where s.id = p_session_id));
  return (
    select jsonb_build_object(
      'marked_at', s.marked_at,
      'students', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', t.id, 'full_name', t.full_name, 'in_class', t.class_id is not distinct from s.class_id,
          'is_present', a.is_present, 'reason', a.absence_reason, 'note', a.absence_note) order by t.full_name, t.id), '[]')
        from public.students t
        left join public.class_attendance a on a.student_id = t.id and a.session_id = s.id
       where t.class_id = s.class_id or a.session_id is not null))
      from public.class_sessions s where s.id = p_session_id);
end;
$$;

create function public.class_attendance_save(p_session_id uuid, p_entries jsonb, p_expected_marked_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.class_sessions;
  v_entry record;
  v_seen uuid[] := '{}';
begin
  v_session := public.class_attendance_open(p_session_id, p_expected_marked_at);
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) not between 1 and 500 then
    raise exception 'invalid_attendance' using errcode = '22023';
  end if;
  for v_entry in
    select e ->> 'student_id' as student_id, e -> 'is_present' as is_present, e ->> 'reason' as reason,
           nullif(btrim(e ->> 'note', E' \t\n\r'), '') as note
      from jsonb_array_elements(p_entries) e
  loop
    if (v_entry.student_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') is not true
       or (jsonb_typeof(v_entry.is_present) = 'boolean') is not true then
      raise exception 'invalid_attendance' using errcode = '22023';
    end if;
    if v_entry.student_id::uuid = any (v_seen)
       or not exists (select 1 from public.students t where t.id = v_entry.student_id::uuid and t.class_id = v_session.class_id)
          and not exists (select 1 from public.class_attendance a
                           where a.session_id = v_session.id and a.student_id = v_entry.student_id::uuid)
       or v_entry.is_present::boolean and (v_entry.reason is not null or v_entry.note is not null) then
      raise exception 'invalid_attendance' using errcode = '22023';
    end if;
    if not v_entry.is_present::boolean then
      if (v_entry.reason in ('sick', 'busy', 'school_exam', 'technical', 'no_notice', 'other')) is not true then
        raise exception 'reason_required' using errcode = '22023';
      end if;
      if v_entry.reason = 'other' and v_entry.note is null then
        raise exception 'note_required' using errcode = '22023';
      end if;
      if length(v_entry.note) > 300 then
        raise exception 'note_too_long' using errcode = '22023';
      end if;
    end if;
    v_seen := v_seen || v_entry.student_id::uuid;
  end loop;

  delete from public.class_attendance a where a.session_id = v_session.id;
  insert into public.class_attendance (session_id, student_id, is_present, absence_reason, absence_note)
  select v_session.id, (e ->> 'student_id')::uuid, (e ->> 'is_present')::boolean, e ->> 'reason',
         nullif(btrim(e ->> 'note', E' \t\n\r'), '')
    from jsonb_array_elements(p_entries) e;
  update public.class_sessions s set marked_at = clock_timestamp(), marked_by = auth.uid() where s.id = v_session.id;
end;
$$;

create function public.class_attendance_clear(p_session_id uuid, p_expected_marked_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.class_attendance_open(p_session_id, p_expected_marked_at);
  delete from public.class_attendance a where a.session_id = p_session_id;
  update public.class_sessions s set marked_at = null, marked_by = null where s.id = p_session_id;
end;
$$;

-- What the teacher's own screen should ask about now or within 30 minutes; takes no id from the client.
create function public.attendance_due()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() = 'teacher') is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'now', now(),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'class_id', c.id, 'class_name', c.name,
        'starts_at', s.starts_at, 'ends_at', s.starts_at + make_interval(mins => s.duration_minutes),
        'date', to_char(s.starts_at at time zone 'Asia/Saigon', 'YYYY-MM-DD'),
        'time', to_char(s.starts_at at time zone 'Asia/Saigon', 'HH24:MI'),
        'duration_minutes', s.duration_minutes) order by s.starts_at, c.name, s.id), '[]')
      from public.classes c
      join public.class_sessions s on s.class_id = c.id
     where c.teacher_id = auth.uid() and c.ended_at is null
       and s.status = 'scheduled' and s.marked_at is null
       and s.starts_at <= now() + interval '30 minutes'
       and s.starts_at + make_interval(mins => s.duration_minutes) > now()
       and exists (select 1 from public.students t where t.class_id = c.id)));
end;
$$;

create or replace function public.class_schedule(p_class_id uuid)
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
          'marked', s.marked_at is not null, 'reason', s.change_reason, 'note', s.change_note,
          'markable', public.class_session_markable(s, c.ended_at),
          -- Sessions created after they happened (a schedule set mid-course) are not chased.
          'unmarked', public.class_session_markable(s, c.ended_at) and s.marked_at is null and s.created_at <= s.starts_at
                      and exists (select 1 from public.students t where t.class_id = c.id),
          'present', coalesce(n.present, 0), 'absent', coalesce(n.absent, 0)) order by s.starts_at, s.created_at, s.id), '[]')
        from public.class_sessions s
        left join (select a.session_id, count(*) filter (where a.is_present) as present, count(*) filter (where not a.is_present) as absent
                     from public.class_attendance a join public.class_sessions x on x.id = a.session_id
                    where x.class_id = p_class_id group by a.session_id) n on n.session_id = s.id
       where s.class_id = c.id))
      from public.classes c where c.id = p_class_id);
end;
$$;

revoke all on function public.class_session_markable(public.class_sessions, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.class_attendance_open(uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.class_attendance(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_attendance_save(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.class_attendance_clear(uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.attendance_due() from public, anon, authenticated, service_role;
grant execute on function public.class_attendance(uuid) to authenticated;
grant execute on function public.class_attendance_save(uuid, jsonb, timestamptz) to authenticated;
grant execute on function public.class_attendance_clear(uuid, timestamptz) to authenticated;
grant execute on function public.attendance_due() to authenticated;
