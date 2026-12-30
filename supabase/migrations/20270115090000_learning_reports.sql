create function public.learning_report_comments_ok(p_comments jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- CASE keeps jsonb_each away from a value that is not an object.
  select case when jsonb_typeof(p_comments) is distinct from 'object' then false else not exists (
    select 1 from jsonb_each(p_comments) c
     where c.key not in ('general', 'strengths', 'improvements', 'next_plan', 'next_target', 'message')
        or jsonb_typeof(c.value) <> 'string'
        or char_length(c.value #>> '{}') > 2000) end
$$;
revoke all on function public.learning_report_comments_ok(jsonb) from public, anon, authenticated, service_role;

create table public.learning_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  period_from date not null,
  period_to date not null,
  final_attempt_id uuid references public.practice_attempts(id) on delete set null,
  comments jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'final')),
  version integer,
  snapshot jsonb,
  created_by uuid references auth.users(id) on delete set null,
  finalized_by uuid references auth.users(id) on delete set null,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_reports_period check (
    isfinite(period_from) and isfinite(period_to) and period_to >= period_from and period_to <= period_from + 730),
  constraint learning_reports_comments check (public.learning_report_comments_ok(comments)),
  constraint learning_reports_final check (
    case status
      when 'final' then snapshot is not null and version is not null and finalized_at is not null
      else snapshot is null and version is null and finalized_at is null end)
);
create unique index learning_reports_one_draft on public.learning_reports (student_id, class_id) where status = 'draft';
create unique index learning_reports_version on public.learning_reports (student_id, class_id, version) where status = 'final';
create index learning_reports_class on public.learning_reports (class_id);
create index learning_reports_final_attempt on public.learning_reports (final_attempt_id);
create index learning_reports_created_by on public.learning_reports (created_by);
create index learning_reports_finalized_by on public.learning_reports (finalized_by);

alter table public.learning_reports enable row level security;
revoke all on public.learning_reports from public, anon, authenticated, service_role;

-- Raises unless the caller may see this student; an id that does not exist gets the same error.
create function public.learning_report_gate(p_student_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true
     or public.can_view_student(p_student_id) is not true
     or not exists (select 1 from public.students s where s.id = p_student_id) then
    raise exception 'student not found or not yours' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.learning_report_gate(uuid) from public, anon, authenticated, service_role;

create function public.learning_report_attempt_ok(p_attempt_id uuid, p_student_id uuid, p_from date, p_to date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.practice_attempts a
     where a.id = p_attempt_id and a.student_id = p_student_id and a.scope = 'full' and a.total_score is not null
       and a.submitted_at >= p_from::timestamp at time zone 'Asia/Saigon'
       and a.submitted_at < (p_to + 1)::timestamp at time zone 'Asia/Saigon')
$$;
revoke all on function public.learning_report_attempt_ok(uuid, uuid, date, date)
  from public, anon, authenticated, service_role;

create function public.learning_report_list(p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.learning_report_gate(p_student_id);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'version', r.version, 'class_id', r.class_id,
      'class_name', coalesce(r.snapshot #>> '{class,name}', c.name),
      'period_from', r.period_from, 'period_to', r.period_to,
      'updated_at', r.updated_at, 'finalized_at', r.finalized_at)
      order by r.status = 'draft' desc, coalesce(r.finalized_at, r.updated_at) desc, r.id), '[]'::jsonb)
    from public.learning_reports r
    left join public.classes c on c.id = r.class_id
    where r.student_id = p_student_id
  );
end;
$$;
revoke all on function public.learning_report_list(uuid) from public, anon, authenticated, service_role;
grant execute on function public.learning_report_list(uuid) to authenticated;

create function public.learning_report_create(
  p_student_id uuid, p_from date, p_to date, p_copy_from uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class uuid;
  v_id uuid;
  v_source public.learning_reports;
begin
  perform public.learning_report_gate(p_student_id);
  -- The lock makes two clicks at once end in one draft.
  select s.class_id into v_class from public.students s where s.id = p_student_id for no key update;
  if v_class is null then
    raise exception 'student_has_no_class' using errcode = '22023';
  end if;

  select r.id into v_id from public.learning_reports r
   where r.student_id = p_student_id and r.class_id = v_class and r.status = 'draft';
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'created', false);
  end if;

  if p_copy_from is not null then
    select r.* into v_source from public.learning_reports r
     where r.id = p_copy_from and r.student_id = p_student_id and r.class_id = v_class;
    if v_source.id is null then
      raise exception 'invalid_copy_source' using errcode = '22023';
    end if;
  end if;

  insert into public.learning_reports (student_id, class_id, period_from, period_to, final_attempt_id, comments, created_by)
  values (p_student_id, v_class, coalesce(v_source.period_from, p_from), coalesce(v_source.period_to, p_to),
          v_source.final_attempt_id, coalesce(v_source.comments, '{}'::jsonb), auth.uid())
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'created', true);
exception
  when check_violation or not_null_violation or datetime_field_overflow then
    raise exception 'invalid_period' using errcode = '22023';
end;
$$;
revoke all on function public.learning_report_create(uuid, date, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.learning_report_create(uuid, date, date, uuid) to authenticated;

create function public.learning_report_get(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.learning_reports;
begin
  select x.* into r from public.learning_reports x where x.id = p_report_id;
  perform public.learning_report_gate(r.student_id);
  return jsonb_build_object(
    'id', r.id, 'student_id', r.student_id, 'status', r.status, 'version', r.version,
    'period_from', r.period_from, 'period_to', r.period_to, 'comments', r.comments,
    'final_attempt_id', case when r.status = 'final' then r.snapshot #> '{final,attempt_id}' else to_jsonb(r.final_attempt_id) end,
    'updated_at', r.updated_at, 'finalized_at', r.finalized_at,
    -- NULL when the class of a draft was deleted; such a draft can only be deleted.
    'data', case when r.status = 'final' then r.snapshot
                 else public.learning_report_data(r.student_id, r.class_id, r.period_from, r.period_to, r.final_attempt_id) end);
end;
$$;
revoke all on function public.learning_report_get(uuid) from public, anon, authenticated, service_role;
grant execute on function public.learning_report_get(uuid) to authenticated;

-- Locks the student, then the draft, always in that order, and returns the draft.
create function public.learning_report_lock_draft(p_report_id uuid, p_updated_at timestamptz)
returns public.learning_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_class uuid;
  r public.learning_reports;
begin
  select x.student_id into v_student from public.learning_reports x where x.id = p_report_id;
  perform public.learning_report_gate(v_student);
  select s.class_id into v_class from public.students s where s.id = v_student for no key update;
  select x.* into r from public.learning_reports x where x.id = p_report_id for update;
  -- P0001, not 40001: a client or proxy may retry a serialization error by itself.
  if r.id is null or r.status <> 'draft' then
    raise exception 'report_not_draft' using errcode = 'P0001';
  end if;
  if r.updated_at is distinct from p_updated_at then
    raise exception 'report_changed' using errcode = 'P0001';
  end if;
  if r.class_id is null then
    raise exception 'report_class_gone' using errcode = '22023';
  end if;
  -- Otherwise the final report would carry the old teacher's name over the new teacher's words, for good.
  if r.class_id is distinct from v_class then
    raise exception 'report_class_changed' using errcode = '22023';
  end if;
  return r;
end;
$$;
revoke all on function public.learning_report_lock_draft(uuid, timestamptz)
  from public, anon, authenticated, service_role;

create function public.learning_report_save(
  p_report_id uuid, p_from date, p_to date, p_final_attempt_id uuid, p_comments jsonb, p_updated_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.learning_reports;
begin
  r := public.learning_report_lock_draft(p_report_id, p_updated_at);
  if public.learning_report_comments_ok(p_comments) is not true then
    raise exception 'invalid_comments' using errcode = '22023';
  end if;
  -- The update runs first so that a bad period is reported as one, not as a bad attempt.
  update public.learning_reports x
     set period_from = p_from, period_to = p_to, final_attempt_id = p_final_attempt_id, comments = p_comments,
         updated_at = clock_timestamp()
   where x.id = r.id;
  if p_final_attempt_id is not null
     and not public.learning_report_attempt_ok(p_final_attempt_id, r.student_id, p_from, p_to) then
    raise exception 'invalid_final_attempt' using errcode = '22023';
  end if;
exception
  when check_violation or not_null_violation or datetime_field_overflow then
    raise exception 'invalid_period' using errcode = '22023';
  when foreign_key_violation then
    raise exception 'invalid_final_attempt' using errcode = '22023';
end;
$$;
revoke all on function public.learning_report_save(uuid, date, date, uuid, jsonb, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.learning_report_save(uuid, date, date, uuid, jsonb, timestamptz) to authenticated;

create function public.learning_report_finalize(p_report_id uuid, p_updated_at timestamptz)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.learning_reports;
  v_version integer;
begin
  r := public.learning_report_lock_draft(p_report_id, p_updated_at);
  if r.final_attempt_id is not null
     and not public.learning_report_attempt_ok(r.final_attempt_id, r.student_id, r.period_from, r.period_to) then
    raise exception 'invalid_final_attempt' using errcode = '22023';
  end if;
  select coalesce(max(x.version), 0) + 1 into v_version from public.learning_reports x
   where x.student_id = r.student_id and x.class_id = r.class_id and x.status = 'final';
  update public.learning_reports x
     set status = 'final', version = v_version, finalized_by = auth.uid(),
         finalized_at = clock_timestamp(), updated_at = clock_timestamp(),
         snapshot = public.learning_report_data(r.student_id, r.class_id, r.period_from, r.period_to, r.final_attempt_id)
   where x.id = r.id;
  return v_version;
end;
$$;
revoke all on function public.learning_report_finalize(uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.learning_report_finalize(uuid, timestamptz) to authenticated;

create function public.learning_report_delete_draft(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  select x.student_id into v_student from public.learning_reports x where x.id = p_report_id;
  perform public.learning_report_gate(v_student);
  delete from public.learning_reports x where x.id = p_report_id and x.status = 'draft';
  if not found then
    raise exception 'report_not_draft' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.learning_report_delete_draft(uuid) from public, anon, authenticated, service_role;
grant execute on function public.learning_report_delete_draft(uuid) to authenticated;
