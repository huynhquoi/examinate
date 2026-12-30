-- One source of numbers for preview and finalise. It checks no permission, so no client role may call it.
create function public.learning_report_data(
  p_student_id uuid, p_class_id uuid, p_from date, p_to date, p_final_attempt_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select p_from::timestamp at time zone 'Asia/Saigon' as since,
           (p_to + 1)::timestamp at time zone 'Asia/Saigon' as until,
           -- Days that have not happened yet are not reported as days without study.
           least(p_to, (now() at time zone 'Asia/Saigon')::date) as last_day
  ), attempts as (
    select a.id, a.exam_id, a.scope, a.parts, a.submitted_at, a.total_score, a.scaled_listening, a.scaled_reading
      from public.practice_attempts a, bounds b
     where a.student_id = p_student_id and a.submitted_at >= b.since and a.submitted_at < b.until
  ), full_tests as (
    select a.id, a.submitted_at, a.total_score, a.scaled_listening, a.scaled_reading, e.title,
           row_number() over (order by a.submitted_at desc, a.id desc) as newest
      from attempts a
      join public.exams e on e.id = a.exam_id
     where a.scope = 'full' and a.total_score is not null
  ), final_test as (
    select f.* from full_tests f where f.id = p_final_attempt_id
  ), per_part as (
    -- Correct over answered; practice_answers has no row for a skipped question.
    select q.part, count(*) filter (where pa.is_correct) as correct,
           count(pa.question_id) as answered, count(*) - count(pa.question_id) as skipped
      from attempts a
      join public.questions q on q.exam_id = a.exam_id and (a.scope = 'full' or q.part = any(a.parts))
      left join public.practice_answers pa on pa.attempt_id = a.id and pa.question_id = q.id
     group by q.part
  ), assigned as (
    select a.id, a.kind, a.parts, a.new_words, a.created_at, a.due_at, coalesce(e.title, k.name) as title,
           coalesce(e.is_disabled, k.is_hidden) as hidden,
           -- Finished after the period counts as not finished in this report.
           case when o.completed_at < b.until then o.completed_at end as completed_at,
           a.due_at < least(now(), b.until) as past_due
      from bounds b
      join public.assignments a on a.class_id = p_class_id and a.created_at >= b.since and a.created_at < b.until
      left join public.exams e on e.id = a.exam_id
      left join public.vocab_books k on k.id = a.book_id
      cross join lateral public.assignment_outcome(a.id, p_student_id) o
  ), work as (
    select w.*, case
             when w.completed_at is not null then case when w.completed_at <= w.due_at then 'on_time' else 'late' end
             when w.past_due then 'overdue'
             else 'open' end as status
      from assigned w
     where w.completed_at is not null or not w.hidden
  ), study_days as (
    select distinct (t.at at time zone 'Asia/Saigon')::date as day
      from bounds b
      cross join lateral (
        select a.submitted_at as at from attempts a
        union all
        select c.checked_at from public.study_checks c where c.student_id = p_student_id
        union all
        select d.submitted_at from public.dictation_attempts d where d.student_id = p_student_id
        union all
        select v.reviewed_at from public.vocab_review_events v where v.student_id = p_student_id
      ) t
     where t.at >= b.since and t.at < b.until
  ), weeks as (
    -- date_trunc('week') starts on Monday.
    select g::date as monday, greatest(g::date, p_from) as first_day, least(g::date + 6, b.last_day) as last_day
      from bounds b
      cross join lateral generate_series(date_trunc('week', p_from::timestamp), b.last_day::timestamp, interval '7 days') g
     where b.last_day >= p_from
  )
  select jsonb_build_object(
    'schema', 1,
    'student', jsonb_build_object('name', s.full_name, 'code', s.student_code),
    'class', jsonb_build_object('id', c.id, 'name', c.name, 'teacher_name',
      (select ts.full_name from public.students ts where ts.user_id = c.teacher_id)),
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'target_total', (select g.target_total from public.student_goals g where g.student_id = s.id),
    'entry', jsonb_build_object('total', s.entry_total, 'listening', s.entry_listening, 'reading', s.entry_reading),
    'final', (select jsonb_build_object('attempt_id', f.id, 'title', f.title, 'submitted_at', f.submitted_at,
                'total', f.total_score, 'listening', f.scaled_listening, 'reading', f.scaled_reading) from final_test f),
    'gain', (select f.total_score - s.entry_total from final_test f),
    'full_count', (select count(*) from attempts a where a.scope = 'full'),
    'part_count', (select count(*) from attempts a where a.scope = 'part'),
    'best', (select max(f.total_score) from full_tests f),
    'average', (select round(avg(f.total_score)) from full_tests f),
    'recent_average', (select round(avg(f.total_score)) from full_tests f where f.newest <= 3),
    'recent_count', (select count(*) from full_tests f where f.newest <= 3),
    'trend', coalesce((select jsonb_agg(jsonb_build_object('attempt_id', f.id, 'title', f.title,
                'submitted_at', f.submitted_at, 'total', f.total_score, 'listening', f.scaled_listening,
                'reading', f.scaled_reading) order by f.newest desc) from full_tests f), '[]'::jsonb),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('part', p.part, 'correct', p.correct,
                'answered', p.answered, 'skipped', p.skipped) order by p.part) from per_part p), '[]'::jsonb),
    'assignment_counts', (select jsonb_build_object('total', count(*),
                'on_time', count(*) filter (where w.status = 'on_time'), 'late', count(*) filter (where w.status = 'late'),
                'open', count(*) filter (where w.status = 'open'), 'overdue', count(*) filter (where w.status = 'overdue'))
                from work w),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object('kind', w.kind, 'title', w.title, 'parts', w.parts,
                'new_words', w.new_words, 'created_at', w.created_at, 'due_at', w.due_at,
                'completed_at', w.completed_at, 'status', w.status) order by w.due_at, w.id) from work w), '[]'::jsonb),
    'study_days', (select count(*) from study_days),
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('from', k.first_day, 'to', k.last_day,
                'days', (select count(*) from study_days d where d.day between k.first_day and k.last_day))
                order by k.monday) from weeks k), '[]'::jsonb)
  )
  from public.students s
  join public.classes c on c.id = p_class_id
  where s.id = p_student_id
$$;
revoke all on function public.learning_report_data(uuid, uuid, date, date, uuid)
  from public, anon, authenticated, service_role;
