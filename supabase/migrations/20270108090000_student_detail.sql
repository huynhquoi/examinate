-- Student detail page: header, overview, wrong-question labels, assignments. Every function is gated by can_view_student().

create function public.student_profile_header(p_student_id uuid)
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
        (select max(v.reviewed_at) from public.vocab_review_events v where v.student_id = s.id))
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

-- Submitted Thi thử attempts only; study_* rows never reach a score or a percentage here.
create function public.student_overview(p_student_id uuid)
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
    with attempts as (
      select a.id, a.exam_id, a.scope, a.parts, a.submitted_at, a.total_score, a.scaled_listening, a.scaled_reading
      from public.practice_attempts a
      where a.student_id = p_student_id and a.submitted_at is not null
    ),
    -- Same denominator as practice_exam_part_stats: blanks count as not correct.
    per_part as (
      select q.part, count(*) filter (where pa.is_correct) as correct, count(*) as total
      from attempts a
      join public.questions q on q.exam_id = a.exam_id and (a.scope = 'full' or q.part = any(a.parts))
      left join public.practice_answers pa on pa.attempt_id = a.id and pa.question_id = q.id
      group by q.part
    ),
    recent_full as (
      select a.id, a.submitted_at, a.total_score, a.scaled_listening, a.scaled_reading, e.title
      from attempts a
      join public.exams e on e.id = a.exam_id
      where a.scope = 'full' and a.total_score is not null
      order by a.submitted_at desc, a.id desc
      limit 20
    )
    select jsonb_build_object(
      'submitted', (select count(*) from attempts),
      'submitted_full', (select count(*) from attempts a where a.scope = 'full'),
      'parts', coalesce((
        select jsonb_agg(jsonb_build_object('part', p.part, 'correct', p.correct, 'total', p.total) order by p.part)
        from per_part p), '[]'::jsonb),
      'trend', coalesce((
        select jsonb_agg(jsonb_build_object(
          'attempt_id', f.id, 'exam_title', f.title, 'submitted_at', f.submitted_at,
          'total', f.total_score, 'listening', f.scaled_listening, 'reading', f.scaled_reading)
          order by f.submitted_at, f.id)
        from recent_full f), '[]'::jsonb)
    )
  );
end;
$$;

-- p_exam_id NULL = every exam. Blanks have no practice_answers row, so they are not an attempt at the question.
create function public.student_question_labels(
  p_student_id uuid, p_exam_id uuid default null, p_limit integer default 20, p_offset integer default 0)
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
    with per_question as (
      select pa.question_id,
             count(*) as attempts,
             count(*) filter (where not pa.is_correct) as wrong,
             (array_agg(pa.is_correct order by a.submitted_at desc, a.id desc))[1] as last_correct,
             max(a.submitted_at) as last_at
      from public.practice_attempts a
      join public.practice_answers pa on pa.attempt_id = a.id
      where a.student_id = p_student_id
        and a.submitted_at is not null
        and (p_exam_id is null or a.exam_id = p_exam_id)
      group by pa.question_id
      having bool_or(not pa.is_correct)
    ),
    labelled as (
      select x.*,
             case
               when x.wrong = x.attempts and x.attempts >= 2 then 1
               when x.wrong < x.attempts and not x.last_correct then 2
               when x.wrong = x.attempts then 3
               else 4
             end as rank
      from per_question x
    ),
    page as (
      select l.*, q.question_no, q.part, q.exam_id, e.title
      from labelled l
      join public.questions q on q.id = l.question_id
      join public.exams e on e.id = q.exam_id
      order by l.rank, l.wrong desc, l.last_at desc, q.question_no, l.question_id
      limit least(greatest(coalesce(p_limit, 20), 1), 100)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from labelled),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
          'question_id', g.question_id, 'question_no', g.question_no, 'part', g.part,
          'exam_id', g.exam_id, 'exam_title', g.title,
          'attempts', g.attempts, 'wrong', g.wrong, 'last_at', g.last_at,
          'label', (array['repeated', 'review', 'wrong_once', 'improved'])[g.rank])
          order by g.rank, g.wrong desc, g.last_at desc, g.question_no, g.question_id)
        from page g), '[]'::jsonb))
  );
end;
$$;

-- Assignments of the CURRENT class. Unlike student_assignments(): hidden targets and long-finished work stay listed.
create function public.student_assignment_list(p_student_id uuid)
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
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'target_id', coalesce(a.exam_id, a.book_id),
      'title', coalesce(e.title, b.name), 'parts', a.parts, 'new_words', a.new_words,
      'words_learned', o.words_learned, 'due_at', a.due_at, 'created_at', a.created_at,
      'completed_at', o.completed_at, 'is_hidden', coalesce(e.is_disabled, b.is_hidden),
      'status', public.assignment_status(o.completed_at, a.due_at, coalesce(e.is_disabled, b.is_hidden)))
      order by a.due_at desc, a.id), '[]'::jsonb)
    from public.students s
    join public.assignments a on a.class_id = s.class_id
    left join public.exams e on e.id = a.exam_id
    left join public.vocab_books b on b.id = a.book_id
    cross join lateral public.assignment_outcome(a.id, s.id) o
    where s.id = p_student_id and not public.is_staff_student(s.user_id)
  );
end;
$$;

revoke all on function public.student_profile_header(uuid) from public, anon, authenticated, service_role;
revoke all on function public.student_overview(uuid) from public, anon, authenticated, service_role;
revoke all on function public.student_question_labels(uuid, uuid, integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.student_assignment_list(uuid) from public, anon, authenticated, service_role;
grant execute on function public.student_profile_header(uuid) to authenticated;
grant execute on function public.student_overview(uuid) to authenticated;
grant execute on function public.student_question_labels(uuid, uuid, integer, integer) to authenticated;
grant execute on function public.student_assignment_list(uuid) to authenticated;
