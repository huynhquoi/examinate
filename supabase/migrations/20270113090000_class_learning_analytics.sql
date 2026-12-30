-- Internal: answers that count for one mode. first/latest pick ONE answer per student and question inside the time range.
create function public.class_stat_answers(p_class_id uuid, p_since timestamptz, p_exam_id uuid, p_mode text)
returns table (attempt_id uuid, exam_id uuid, student_id uuid, question_id uuid, selected text, is_correct boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_mode is null or p_mode not in ('all', 'first', 'latest') then
    raise exception 'invalid mode' using errcode = '22023';
  end if;

  if p_mode = 'all' then
    return query
    select a.id, a.exam_id, a.student_id, pa.question_id, pa.selected::text, pa.is_correct
      from public.class_stat_attempts(p_class_id, p_since, p_exam_id) a
      join public.practice_answers pa on pa.attempt_id = a.id;
    return;
  end if;

  return query
  select distinct on (a.student_id, pa.question_id)
         a.id, a.exam_id, a.student_id, pa.question_id, pa.selected::text, pa.is_correct
    from public.class_stat_attempts(p_class_id, p_since, p_exam_id) a
    join public.practice_attempts t on t.id = a.id
    join public.practice_answers pa on pa.attempt_id = a.id
   order by a.student_id, pa.question_id,
            case when p_mode = 'first' then t.submitted_at end,
            case when p_mode = 'latest' then t.submitted_at end desc,
            case when p_mode = 'first' then a.id end,
            case when p_mode = 'latest' then a.id end desc;
end;
$$;

revoke all on function public.class_stat_answers(uuid, timestamptz, uuid, text)
  from public, anon, authenticated, service_role;

-- Dropped first: an extra default parameter would otherwise create an ambiguous overload.
drop function public.practice_stats_overview(uuid, timestamptz);
drop function public.practice_wrong_rate(uuid, timestamptz, integer, uuid, integer, integer);
drop function public.practice_question_choices(uuid, integer, uuid, timestamptz);

create function public.practice_stats_overview(
  p_class_id uuid default null, p_since timestamptz default null, p_mode text default 'all')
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
      from public.class_stat_answers(p_class_id, p_since, null, p_mode) pa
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

revoke all on function public.practice_stats_overview(uuid, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_stats_overview(uuid, timestamptz, text) to authenticated;

create function public.practice_wrong_rate(
  p_class_id uuid default null, p_since timestamptz default null, p_part integer default null,
  p_exam_id uuid default null, p_min_answered integer default 10, p_limit integer default 20,
  p_mode text default 'all')
returns table (exam_id uuid, exam_title text, question_no integer, part integer,
               answered integer, wrong integer, skipped integer,
               students_answered integer, students_wrong integer)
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
  with covered as (
    select a.exam_id, p.part,
           case when p_mode = 'all' then count(*) else count(distinct a.student_id) end as n
      from public.class_stat_attempts(p_class_id, p_since, p_exam_id) a
      cross join lateral unnest(
        case when a.scope = 'full' then array[1, 2, 3, 4, 5, 6, 7] else a.parts end) as p(part)
     group by a.exam_id, p.part
  ), tally as (
    select pa.question_id, count(*) as answered, count(*) filter (where not pa.is_correct) as wrong,
           count(distinct pa.student_id) as students_answered,
           count(distinct pa.student_id) filter (where not pa.is_correct) as students_wrong
      from public.class_stat_answers(p_class_id, p_since, p_exam_id, p_mode) pa
     group by pa.question_id
  )
  select q.exam_id, e.title, q.question_no::integer, q.part::integer,
         t.answered::integer, t.wrong::integer, greatest(c.n - t.answered, 0)::integer,
         t.students_answered::integer, t.students_wrong::integer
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

revoke all on function public.practice_wrong_rate(uuid, timestamptz, integer, uuid, integer, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_wrong_rate(uuid, timestamptz, integer, uuid, integer, integer, text)
  to authenticated;

-- Counts per letter only: which letter is right is never part of the result. No row = nobody was given this question.
create function public.practice_question_choices(
  p_exam_id uuid, p_question_no integer, p_class_id uuid default null, p_since timestamptz default null,
  p_mode text default 'all')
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
  with question as (
    select q.id, q.part from public.questions q
     where q.exam_id = p_exam_id and q.question_no = p_question_no
  ), covered as (
    select q.id, q.part,
           case when p_mode = 'all' then count(*) else count(distinct a.student_id) end as n
      from question q
      join public.class_stat_attempts(p_class_id, p_since, p_exam_id) a
        on a.scope = 'full' or q.part = any (a.parts)
     group by q.id, q.part
  )
  select c.part::integer, count(pa.attempt_id)::integer,
         count(*) filter (where pa.is_correct)::integer,
         greatest(c.n - count(pa.attempt_id), 0)::integer,
         count(*) filter (where pa.selected = 'A')::integer,
         count(*) filter (where pa.selected = 'B')::integer,
         count(*) filter (where pa.selected = 'C')::integer,
         case when c.part <> 2 then count(*) filter (where pa.selected = 'D')::integer end
    from covered c
    left join public.class_stat_answers(p_class_id, p_since, p_exam_id, p_mode) pa on pa.question_id = c.id
   group by c.id, c.part, c.n;
end;
$$;

revoke all on function public.practice_question_choices(uuid, integer, uuid, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.practice_question_choices(uuid, integer, uuid, timestamptz, text) to authenticated;

create function public.class_question_wrong_students(
  p_class_id uuid, p_exam_id uuid, p_question_no integer, p_since timestamptz default null, p_mode text default 'all')
returns table (student_id uuid, full_name text, answered integer, wrong integer, wrong_choices text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_class_id is null or public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  select s.id, s.full_name, count(*)::integer, count(*) filter (where not pa.is_correct)::integer,
         array_agg(distinct pa.selected order by pa.selected)
           filter (where not pa.is_correct and pa.selected is not null)
    from public.class_stat_answers(p_class_id, p_since, p_exam_id, p_mode) pa
    join public.questions q on q.id = pa.question_id
    join public.students s on s.id = pa.student_id
   where q.exam_id = p_exam_id and q.question_no = p_question_no
   group by s.id, s.full_name
  having bool_or(not pa.is_correct)
   order by 4 desc, s.full_name, s.id;
end;
$$;

revoke all on function public.class_question_wrong_students(uuid, uuid, integer, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.class_question_wrong_students(uuid, uuid, integer, timestamptz, text) to authenticated;

-- One average per student per bucket, so a student who tests every day does not outweigh the class.
create function public.class_score_trend(
  p_class_id uuid, p_bucket text default 'week', p_since timestamptz default null)
returns table (bucket_start date, avg_total integer, avg_listening integer, avg_reading integer,
               students integer, attempts integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_class_id is null or public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if p_bucket is null or p_bucket not in ('week', 'month') then
    raise exception 'invalid bucket' using errcode = '22023';
  end if;

  return query
  with per_student as (
    select date_trunc(p_bucket, t.submitted_at at time zone 'Asia/Ho_Chi_Minh')::date as bucket, a.student_id,
           avg(t.total_score) as total, avg(t.scaled_listening) as listening, avg(t.scaled_reading) as reading,
           count(*) as n
      from public.class_stat_attempts(p_class_id, p_since, null) a
      join public.practice_attempts t on t.id = a.id
     where a.scope = 'full' and t.total_score is not null
     group by 1, a.student_id
  ), buckets as (
    -- Weeks without a test keep their place on the axis, with null scores.
    select g::date as bucket
      from (select min(p.bucket) as lo, max(p.bucket) as hi from per_student p) r
      cross join lateral generate_series(r.lo::timestamp, r.hi::timestamp, ('1 ' || p_bucket)::interval) g
  )
  select b.bucket, round(avg(p.total))::integer, round(avg(p.listening))::integer, round(avg(p.reading))::integer,
         count(p.student_id)::integer, coalesce(sum(p.n), 0)::integer
    from buckets b
    left join per_student p on p.bucket = b.bucket
   group by b.bucket
   order by b.bucket;
end;
$$;

revoke all on function public.class_score_trend(uuid, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.class_score_trend(uuid, text, timestamptz) to authenticated;

-- A student with no answer still has one row, with a null part.
create function public.class_part_matrix(
  p_class_id uuid, p_since timestamptz default null, p_mode text default 'all')
returns table (student_id uuid, full_name text, part integer, answered integer, correct integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_class_id is null or public.can_manage_class(p_class_id) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  with tally as (
    select pa.student_id, q.part, count(*) as answered, count(*) filter (where pa.is_correct) as correct
      from public.class_stat_answers(p_class_id, p_since, null, p_mode) pa
      join public.questions q on q.id = pa.question_id
     group by pa.student_id, q.part
  )
  select s.id, s.full_name, t.part::integer, coalesce(t.answered, 0)::integer, coalesce(t.correct, 0)::integer
    from public.students s
    left join tally t on t.student_id = s.id
   where s.class_id = p_class_id and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id, t.part;
end;
$$;

revoke all on function public.class_part_matrix(uuid, timestamptz, text) from public, anon, authenticated, service_role;
grant execute on function public.class_part_matrix(uuid, timestamptz, text) to authenticated;

-- Labels follow the whole time range; the mode only decides which answers count and which questions are listed.
create function public.class_student_part(
  p_class_id uuid, p_student_id uuid, p_part integer, p_since timestamptz default null, p_mode text default 'all')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_class_id is null or public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.students s
                     where s.id = p_student_id and s.class_id = p_class_id
                       and not public.is_staff_student(s.user_id)) then
    raise exception 'class or student not found or not yours' using errcode = '42501';
  end if;
  if p_part is null or p_part not between 1 and 7 then
    raise exception 'invalid part' using errcode = '22023';
  end if;

  return (
    with att as materialized (
      select a.id, a.exam_id, t.submitted_at
        from public.class_stat_attempts(p_class_id, p_since, null) a
        join public.practice_attempts t on t.id = a.id
       where a.student_id = p_student_id and (a.scope = 'full' or p_part = any (a.parts))
    ), given as (
      select case when p_mode = 'all' then count(*) else count(distinct q.id) end as n
        from att a
        join public.questions q on q.exam_id = a.exam_id and q.part = p_part
    ), counted as materialized (
      select pa.question_id, pa.is_correct
        from public.class_stat_answers(p_class_id, p_since, null, p_mode) pa
        join public.questions q on q.id = pa.question_id
       where pa.student_id = p_student_id and q.part = p_part
    ), history as (
      select pa.question_id, count(*) as attempts, count(*) filter (where not pa.is_correct) as wrong,
             (array_agg(pa.is_correct order by a.submitted_at desc, a.id desc))[1] as last_correct
        from att a
        join public.practice_answers pa on pa.attempt_id = a.id
       where pa.question_id in (select c.question_id from counted c where not c.is_correct)
       group by pa.question_id
    ), labelled as (
      select h.*, q.question_no, q.exam_id, e.title,
             case
               when h.wrong = h.attempts and h.attempts >= 2 then 1
               when h.wrong < h.attempts and not h.last_correct then 2
               when h.wrong = h.attempts then 3
               else 4
             end as rank
        from history h
        join public.questions q on q.id = h.question_id
        join public.exams e on e.id = q.exam_id
    ), page as (
      select l.* from labelled l order by l.rank, l.wrong desc, l.title, l.question_no, l.question_id limit 100
    )
    select jsonb_build_object(
      'attempts', (select count(*) from att),
      'answered', (select count(*) from counted),
      'correct', (select count(*) from counted c where c.is_correct),
      'wrong', (select count(*) from counted c where not c.is_correct),
      'skipped', greatest((select g.n from given g) - (select count(*) from counted), 0),
      'wrong_questions', (select count(*) from labelled),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
          'question_id', g.question_id, 'question_no', g.question_no, 'part', p_part,
          'exam_id', g.exam_id, 'exam_title', g.title, 'attempts', g.attempts, 'wrong', g.wrong,
          'label', (array['repeated', 'review', 'wrong_once', 'improved'])[g.rank])
          order by g.rank, g.wrong desc, g.title, g.question_no, g.question_id)
        from page g), '[]'::jsonb))
  );
end;
$$;

revoke all on function public.class_student_part(uuid, uuid, integer, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.class_student_part(uuid, uuid, integer, timestamptz, text) to authenticated;
