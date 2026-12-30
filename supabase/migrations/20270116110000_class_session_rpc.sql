-- Move, cancel and add one session. Each ends in a replan, which keeps the planned count and the end date right.
create function public.class_session_move(p_session_id uuid, p_date date, p_time time, p_duration integer, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.class_sessions := public.class_session_open(p_session_id, p_reason, p_note);
  v_at timestamptz := public.class_session_time(p_date, p_time, p_duration);
begin
  if v_at = v_session.starts_at and p_duration = v_session.duration_minutes then
    raise exception 'session_unchanged' using errcode = '22023';
  end if;
  update public.class_sessions s
     set starts_at = v_at, duration_minutes = p_duration, change_reason = p_reason, change_note = nullif(btrim(p_note, E' \t\n\r'), ''),
         changed_by = auth.uid(), changed_at = now()
   where s.id = p_session_id;
  perform public.class_sessions_replan(c.id, c.starts_on, c.planned_sessions, public.class_schedule_stored_slots(c.id))
    from public.classes c where c.id = v_session.class_id;
exception
  when unique_violation then
    raise exception 'session_time_taken' using errcode = '22023';
end;
$$;

create function public.class_session_cancel(p_session_id uuid, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.class_sessions := public.class_session_open(p_session_id, p_reason, p_note);
begin
  update public.class_sessions s
     set status = 'cancelled', change_reason = p_reason, change_note = nullif(btrim(p_note, E' \t\n\r'), ''),
         changed_by = auth.uid(), changed_at = now()
   where s.id = p_session_id;
  perform public.class_sessions_replan(c.id, c.starts_on, c.planned_sessions, public.class_schedule_stored_slots(c.id))
    from public.classes c where c.id = v_session.class_id;
end;
$$;

create function public.class_session_add(p_class_id uuid, p_date date, p_time time, p_duration integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes := public.class_schedule_open(p_class_id);
  v_at timestamptz := public.class_session_time(p_date, p_time, p_duration);
  v_kept integer;
begin
  if v_class.planned_sessions is null then
    raise exception 'no_schedule' using errcode = '22023';
  end if;
  if length(btrim(p_note, E' \t\n\r')) > 300 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  insert into public.class_sessions (class_id, source, original_starts_at, starts_at, duration_minutes, change_note)
  values (p_class_id, 'added', v_at, v_at, p_duration, nullif(btrim(p_note, E' \t\n\r'), ''));
  select count(*) into v_kept from public.class_sessions s
   where s.class_id = p_class_id and s.status = 'scheduled' and not public.class_session_untouched(s);
  if v_kept > 200 then
    raise exception 'too_many_sessions' using errcode = '22023';
  end if;
  -- With no untouched session left to give up, the added one raises the planned count.
  perform public.class_sessions_replan(p_class_id, v_class.starts_on, greatest(v_class.planned_sessions, v_kept),
                                       public.class_schedule_stored_slots(p_class_id));
exception
  when unique_violation then
    raise exception 'session_time_taken' using errcode = '22023';
end;
$$;

create or replace function public.class_set_dates(p_class_id uuid, p_starts_on date, p_ends_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true
     or public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.classes c where c.id = p_class_id) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'invalid_dates' using errcode = '22023';
  end if;
  update public.classes c set starts_on = p_starts_on, ends_on = p_ends_on where c.id = p_class_id and c.planned_sessions is null;
  if not found then
    raise exception 'class_has_schedule' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.class_schedule_gate(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_open(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_session_open(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.class_session_time(date, time, integer) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_stored_slots(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_preview(uuid, date, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_set(uuid, date, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_clear(uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_session_move(uuid, date, time, integer, text, text) from public, anon, authenticated, service_role;
revoke all on function public.class_session_cancel(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.class_session_add(uuid, date, time, integer, text) from public, anon, authenticated, service_role;
grant execute on function public.class_schedule(uuid) to authenticated;
grant execute on function public.class_schedule_preview(uuid, date, integer, jsonb) to authenticated;
grant execute on function public.class_schedule_set(uuid, date, integer, jsonb) to authenticated;
grant execute on function public.class_schedule_clear(uuid) to authenticated;
grant execute on function public.class_session_move(uuid, date, time, integer, text, text) to authenticated;
grant execute on function public.class_session_cancel(uuid, text, text) to authenticated;
grant execute on function public.class_session_add(uuid, date, time, integer, text) to authenticated;
