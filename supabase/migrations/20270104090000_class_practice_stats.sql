create index practice_attempts_submitted_idx on public.practice_attempts (submitted_at)
  where submitted_at is not null;

-- A null class means "every student": only an admin passes, because no class row can match it.
create function public.can_manage_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (public.app_role() is not distinct from 'teacher' and exists (
            select 1 from public.classes c
             where c.id = p_class_id and c.teacher_id = (select auth.uid())))
$$;

revoke all on function public.can_manage_class(uuid) from public, anon, authenticated, service_role;
grant execute on function public.can_manage_class(uuid) to authenticated;

-- Internal: the one permission gate and the one definition of "attempts that count" for the RPCs below.
create function public.class_stat_attempts(p_class_id uuid, p_since timestamptz, p_exam_id uuid)
returns table (id uuid, exam_id uuid, student_id uuid, scope text, parts integer[], total_score integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  select pa.id, pa.exam_id, pa.student_id, pa.scope::text, pa.parts::integer[], pa.total_score::integer
    from public.practice_attempts pa
    join public.students s on s.id = pa.student_id
    join public.exams e on e.id = pa.exam_id
   where pa.submitted_at is not null
     and (p_since is null or pa.submitted_at >= p_since)
     and (p_exam_id is null or pa.exam_id = p_exam_id)
     and (p_class_id is null or s.class_id = p_class_id)
     and not public.is_staff_student(s.user_id)
     and (not (select public.is_admin()) or e.created_by = (select auth.uid()));
end;
$$;

revoke all on function public.class_stat_attempts(uuid, timestamptz, uuid)
  from public, anon, authenticated, service_role;

create function public.class_list_stats()
returns table (class_id uuid, student_count integer, active_students integer, submissions integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since constant timestamptz := now() - interval '7 days';
begin
  if public.app_role() is null or public.app_role() not in ('admin', 'teacher') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  with members as (
    select c.id as class_id, s.id as student_id
      from public.classes c
      left join public.students s on s.class_id = c.id and not public.is_staff_student(s.user_id)
     where public.is_admin() or c.teacher_id = (select auth.uid())
  ), submitted as (
    select pa.student_id, count(*)::integer as n
      from public.practice_attempts pa
     where pa.submitted_at >= v_since
     group by pa.student_id
  ), active as (
    select sb.student_id from submitted sb
    union select da.student_id from public.dictation_attempts da where da.submitted_at >= v_since
    union select sa.student_id from public.study_answers sa where sa.answered_at >= v_since
    union select ve.student_id from public.vocab_review_events ve where ve.reviewed_at >= v_since
  )
  select m.class_id, count(m.student_id)::integer, count(a.student_id)::integer,
         coalesce(sum(sb.n), 0)::integer
    from members m
    left join active a on a.student_id = m.student_id
    left join submitted sb on sb.student_id = m.student_id
   group by m.class_id;
end;
$$;

revoke all on function public.class_list_stats() from public, anon, authenticated, service_role;
grant execute on function public.class_list_stats() to authenticated;

create function public.practice_stats_overview(p_class_id uuid default null, p_since timestamptz default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with att as materialized (
    select * from public.class_stat_attempts(p_class_id, p_since, null)
  ), by_exam as (
    select a.exam_id, e.title, count(*) as attempts, count(distinct a.student_id) as students,
           count(*) filter (where a.scope = 'full') as full_tests,
           round(avg(a.total_score) filter (where a.scope = 'full')) as avg_total
      from att a
      join public.exams e on e.id = a.exam_id
     group by a.exam_id, e.title
  ), by_part as (
    select q.part, count(*) as answered, count(*) filter (where pa.is_correct) as correct
      from att a
      join public.practice_answers pa on pa.attempt_id = a.id
      join public.questions q on q.id = pa.question_id
     group by q.part
  )
  select jsonb_build_object(
    'attempts', (select count(*) from att),
    'students', (select count(distinct att.student_id) from att),
    'exams', coalesce((
      select jsonb_agg(jsonb_build_object('examId', b.exam_id, 'title', b.title, 'attempts', b.attempts,
                         'students', b.students, 'fullTests', b.full_tests, 'avgTotal', b.avg_total)
                       order by b.attempts desc, b.title, b.exam_id)
        from by_exam b), '[]'::jsonb),
    'parts', coalesce((
      select jsonb_agg(jsonb_build_object('part', b.part, 'answered', b.answered, 'correct', b.correct)
                       order by b.part)
        from by_part b), '[]'::jsonb))
$$;

revoke all on function public.practice_stats_overview(uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_stats_overview(uuid, timestamptz) to authenticated;

create function public.practice_wrong_rate(
  p_class_id uuid default null, p_since timestamptz default null, p_part integer default null,
  p_exam_id uuid default null, p_min_answered integer default 10, p_limit integer default 20)
returns table (exam_id uuid, exam_title text, question_no integer, part integer,
               answered integer, wrong integer, skipped integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Checked here too: the planner may never run the inner gate when no question matches the filters.
  if public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  with att as materialized (
    select * from public.class_stat_attempts(p_class_id, p_since, p_exam_id)
  ), covered as (
    select a.exam_id, p.part, count(*) as n
      from att a
      cross join lateral unnest(
        case when a.scope = 'full' then array[1, 2, 3, 4, 5, 6, 7] else a.parts end) as p(part)
     group by a.exam_id, p.part
  ), tally as (
    select pa.question_id, count(*) as answered, count(*) filter (where not pa.is_correct) as wrong
      from att a
      join public.practice_answers pa on pa.attempt_id = a.id
     group by pa.question_id
  )
  select q.exam_id, e.title, q.question_no::integer, q.part::integer,
         t.answered::integer, t.wrong::integer, greatest(c.n - t.answered, 0)::integer
    from tally t
    join public.questions q on q.id = t.question_id
    join public.exams e on e.id = q.exam_id
    join covered c on c.exam_id = q.exam_id and c.part = q.part
   where t.wrong > 0
     and t.answered >= least(greatest(coalesce(p_min_answered, 10), 1), 1000)
     and (p_part is null or q.part = p_part)
   order by t.wrong::numeric / t.answered desc, t.answered desc, e.title, q.exam_id, q.question_no
   limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

revoke all on function public.practice_wrong_rate(uuid, timestamptz, integer, uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_wrong_rate(uuid, timestamptz, integer, uuid, integer, integer)
  to authenticated;

-- Counts per letter only: which letter is right is never part of the result.
create function public.practice_question_choices(
  p_exam_id uuid, p_question_no integer, p_class_id uuid default null, p_since timestamptz default null)
returns table (part integer, answered integer, correct integer, skipped integer,
               chose_a integer, chose_b integer, chose_c integer, chose_d integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  with att as materialized (
    select * from public.class_stat_attempts(p_class_id, p_since, p_exam_id)
  ), question as (
    select q.id, q.part from public.questions q
     where q.exam_id = p_exam_id and q.question_no = p_question_no
  )
  select q.part::integer, count(pa.attempt_id)::integer,
         count(*) filter (where pa.is_correct)::integer,
         count(*) filter (where pa.attempt_id is null)::integer,
         count(*) filter (where pa.selected = 'A')::integer,
         count(*) filter (where pa.selected = 'B')::integer,
         count(*) filter (where pa.selected = 'C')::integer,
         case when q.part <> 2 then count(*) filter (where pa.selected = 'D')::integer end
    from question q
    join att a on a.scope = 'full' or q.part = any (a.parts)
    left join public.practice_answers pa on pa.attempt_id = a.id and pa.question_id = q.id
   group by q.part;
end;
$$;

revoke all on function public.practice_question_choices(uuid, integer, uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_question_choices(uuid, integer, uuid, timestamptz) to authenticated;
