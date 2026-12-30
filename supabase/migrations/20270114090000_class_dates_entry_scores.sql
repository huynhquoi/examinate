alter table public.classes
  add column starts_on date,
  add column ends_on date,
  add constraint classes_dates_in_order check (ends_on >= starts_on);

-- A CHECK that evaluates to NULL passes, so every case with a missing score is spelled out.
alter table public.students
  add column entry_total integer,
  add column entry_listening integer,
  add column entry_reading integer,
  add constraint students_entry_scores_valid check (
    (entry_total is null or (entry_total between 10 and 990 and entry_total % 5 = 0))
    and (entry_listening is null) = (entry_reading is null)
    and (entry_listening is null or (
      entry_listening between 5 and 495 and entry_listening % 5 = 0
      and entry_reading between 5 and 495 and entry_reading % 5 = 0
      and entry_total is not null and entry_total = entry_listening + entry_reading))
  );

create function public.class_set_dates(p_class_id uuid, p_starts_on date, p_ends_on date)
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
  update public.classes c set starts_on = p_starts_on, ends_on = p_ends_on where c.id = p_class_id;
end;
$$;
revoke all on function public.class_set_dates(uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function public.class_set_dates(uuid, date, date) to authenticated;

create function public.student_entry_score_set(p_student_id uuid, p_total integer, p_listening integer, p_reading integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true
     or public.can_view_student(p_student_id) is not true
     or not exists (select 1 from public.students s where s.id = p_student_id) then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;
  update public.students s
     set entry_total = p_total, entry_listening = p_listening, entry_reading = p_reading
   where s.id = p_student_id;
exception
  -- The table's CHECK is the only copy of the score rules.
  when check_violation or numeric_value_out_of_range then
    raise exception 'invalid_entry_score' using errcode = '22023';
end;
$$;
revoke all on function public.student_entry_score_set(uuid, integer, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.student_entry_score_set(uuid, integer, integer, integer) to authenticated;

create or replace function public.student_profile_header(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.can_view_student(p_student_id) is not true then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'id', s.id,
      'full_name', s.full_name,
      'student_code', s.student_code,
      'email', su.email::text,
      'class_id', s.class_id,
      'class_name', c.name,
      'teacher_name', case when c.id is not null then coalesce(
        (select ts.full_name from public.students ts where ts.user_id = c.teacher_id), tu.email::text) end,
      'account_status', case
        when s.user_id is null then 'no-account'
        when p.user_id is null then 'orphan'
        when p.is_disabled then 'disabled'
        else 'active' end,
      -- Counts work of any kind, so a student who only revises words is not shown as idle.
      'last_activity_at', greatest(
        (select max(a.submitted_at) from public.practice_attempts a where a.student_id = s.id),
        (select max(k.checked_at) from public.study_checks k where k.student_id = s.id),
        (select max(d.submitted_at) from public.dictation_attempts d where d.student_id = s.id),
        (select max(v.reviewed_at) from public.vocab_review_events v where v.student_id = s.id)),
      'target_total', (select g.target_total from public.student_goals g where g.student_id = s.id),
      'entry_total', s.entry_total,
      'entry_listening', s.entry_listening,
      'entry_reading', s.entry_reading,
      'class_starts_on', c.starts_on,
      'class_ends_on', c.ends_on
    )
    from public.students s
    left join public.classes c on c.id = s.class_id
    left join auth.users tu on tu.id = c.teacher_id
    left join auth.users su on su.id = s.user_id
    left join public.profiles p on p.user_id = s.user_id
    where s.id = p_student_id
  );
end;
$$;
