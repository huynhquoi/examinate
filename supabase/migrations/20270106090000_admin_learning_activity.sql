create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'counts', jsonb_build_object(
      'exams', (select count(*) from public.exams e where e.created_by = (select auth.uid())),
      'hiddenExams', (
        select count(*) from public.exams e where e.created_by = (select auth.uid()) and e.is_disabled),
      'students', (select count(*) from public.admin_people() a where a.role = 'student' and not a.is_orphan),
      'classes', (select count(*) from public.classes),
      'classesWithStudents', (
        select count(*) from public.classes c
         where exists (
           select 1 from public.students s
            where s.class_id = c.id and not public.is_staff_student(s.user_id))),
      'submissions7d', (
        select count(*)
          from public.practice_attempts pa
          join public.students s on s.id = pa.student_id
         where pa.submitted_at >= now() - interval '7 days'
           and not public.is_staff_student(s.user_id))
    ),
    'todo', (
      select jsonb_build_object(
        'studentsNoClass', count(*) filter (where a.role = 'student' and not a.is_orphan and a.class_id is null),
        'studentsNoAccount', count(*) filter (where not a.has_account),
        'orphanAccounts', count(*) filter (where a.is_orphan),
        'examsToReview', (select count(*) from public.admin_exam_review_status()))
        from public.admin_people() a
    ),
    'recent', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'kind', r.kind, 'studentId', r.student_id, 'studentName', r.full_name,
               'examTitle', r.title, 'correct', r.correct, 'total', r.total, 'score', r.score,
               'submittedAt', r.submitted_at) order by r.submitted_at desc, r.id), '[]'::jsonb)
        from (
          select x.*, s.full_name, e.title
            from (
              select pa.id, pa.scope as kind, pa.student_id, pa.exam_id, pa.raw_correct as correct,
                     pa.raw_total as total, pa.total_score::integer as score, pa.submitted_at
                from public.practice_attempts pa
               where pa.submitted_at is not null
              union all
              select da.id, 'dictation', da.student_id, da.exam_id, da.correct_count, da.blanks_total, null,
                     da.submitted_at
                from public.dictation_attempts da
            ) x
            join public.students s on s.id = x.student_id
            join public.exams e on e.id = x.exam_id
           where not public.is_staff_student(s.user_id)
           order by x.submitted_at desc, x.id
           limit 10
        ) r
    )
  );
end
$$;

-- Completed work per Vietnamese calendar day. study = sessions with a checked group, vocab = students who reviewed.
create function public.admin_learning_activity(p_class_id uuid default null, p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date;
  v_since timestamptz;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'p_days must be 7 or 30' using errcode = '22023';
  end if;

  v_first := (now() at time zone 'Asia/Saigon')::date - (p_days - 1);
  v_since := v_first::timestamp at time zone 'Asia/Saigon';

  return (
    with people as materialized (
      select s.id, s.full_name
        from public.students s
       where (p_class_id is null or s.class_id = p_class_id)
         and not public.is_staff_student(s.user_id)
    ), exam as (
      select (pa.submitted_at at time zone 'Asia/Saigon')::date as day, count(*) as n
        from public.practice_attempts pa
        join people p on p.id = pa.student_id
       where pa.submitted_at >= v_since
       group by 1
    ), study as (
      select (sc.checked_at at time zone 'Asia/Saigon')::date as day, count(distinct sc.session_id) as n
        from public.study_checks sc
        join people p on p.id = sc.student_id
       where sc.checked_at >= v_since
       group by 1
    ), dictation as (
      select (da.submitted_at at time zone 'Asia/Saigon')::date as day, count(*) as n
        from public.dictation_attempts da
        join people p on p.id = da.student_id
       where da.submitted_at >= v_since
       group by 1
    ), vocab as (
      select (ve.reviewed_at at time zone 'Asia/Saigon')::date as day, count(distinct ve.student_id) as n
        from public.vocab_review_events ve
        join people p on p.id = ve.student_id
       where ve.reviewed_at >= v_since
       group by 1
    ), recent as (
      select x.*, p.full_name, e.title
        from (
          select pa.id, pa.scope as kind, pa.parts, pa.student_id, pa.exam_id, pa.raw_correct as correct,
                 pa.raw_total as total, pa.total_score::integer as score, pa.submitted_at
            from public.practice_attempts pa
           where pa.submitted_at is not null
          union all
          select da.id, 'dictation', null, da.student_id, da.exam_id, da.correct_count, da.blanks_total, null,
                 da.submitted_at
            from public.dictation_attempts da
        ) x
        join people p on p.id = x.student_id
        join public.exams e on e.id = x.exam_id
       order by x.submitted_at desc, x.id
       limit 20
    )
    select jsonb_build_object(
      'days', (
        select jsonb_agg(jsonb_build_object(
                 'day', d.day, 'exam', coalesce(exam.n, 0), 'study', coalesce(study.n, 0),
                 'dictation', coalesce(dictation.n, 0), 'vocab', coalesce(vocab.n, 0)) order by d.day)
          from (select v_first + g as day from generate_series(0, p_days - 1) g) d
          left join exam on exam.day = d.day
          left join study on study.day = d.day
          left join dictation on dictation.day = d.day
          left join vocab on vocab.day = d.day),
      'recent', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', r.id, 'kind', r.kind, 'parts', r.parts, 'studentId', r.student_id,
                 'studentName', r.full_name, 'examTitle', r.title, 'correct', r.correct, 'total', r.total,
                 'score', r.score, 'submittedAt', r.submitted_at) order by r.submitted_at desc, r.id), '[]'::jsonb)
          from recent r))
  );
end
$$;

revoke all on function public.admin_learning_activity(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_learning_activity(uuid, integer) to authenticated;
