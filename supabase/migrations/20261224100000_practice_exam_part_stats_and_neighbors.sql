-- Per-Part accuracy of one student on one exam, and prev/next exam in hub order.

-- Denominator = questions in each submitted attempt's scope (practice_answers only has answered rows);
-- numerator = stored is_correct, same source as the result page.
create function public.practice_exam_part_stats(p_student_id uuid, p_exam_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with attempts as (
    select a.id, a.scope, a.parts
    from public.practice_attempts a
    where a.student_id = p_student_id
      and a.exam_id = p_exam_id
      and a.submitted_at is not null
  ),
  per_part as (
    select q.part,
           count(*) filter (where pa.is_correct) as correct,
           count(*) as total
    from attempts a
    join public.questions q
      on q.exam_id = p_exam_id
     and (a.scope = 'full' or q.part = any(a.parts))
    left join public.practice_answers pa
      on pa.attempt_id = a.id and pa.question_id = q.id
    group by q.part
  )
  select jsonb_build_object(
    'submittedAttempts', (select count(*) from attempts),
    'parts', coalesce(
      (select jsonb_agg(jsonb_build_object('part', p.part, 'correct', p.correct, 'total', p.total)
                        order by p.part)
         from per_part p),
      '[]'::jsonb)
  )
$$;

comment on function public.practice_exam_part_stats(uuid, uuid) is
  'Thong ke dung/tong theo Part cua MOT em tren MOT de, chi luot da nop. Mau so tu questions trong pham vi luot.';

revoke all on function public.practice_exam_part_stats(uuid, uuid) from public, anon, authenticated;
grant execute on function public.practice_exam_part_stats(uuid, uuid) to service_role;

-- Order MUST match practice_hub_page (created_at desc, id); prev = the exam above in the hub.
create function public.practice_exam_neighbors(p_exam_id uuid)
returns table (prev_id uuid, prev_title text, next_id uuid, next_title text)
language sql
stable
security definer
set search_path = ''
as $$
  select n.prev_id, n.prev_title, n.next_id, n.next_title
  from (
    select e.id,
           lag(e.id)    over w as prev_id,
           lag(e.title) over w as prev_title,
           lead(e.id)    over w as next_id,
           lead(e.title) over w as next_title
    from public.exams e
    where e.is_disabled = false
    window w as (order by e.created_at desc, e.id)
  ) n
  where n.id = p_exam_id
$$;

comment on function public.practice_exam_neighbors(uuid) is
  'De truoc/sau theo thu tu hub (created_at desc, id), chi de is_disabled = false, bo qua loc tag.';

revoke all on function public.practice_exam_neighbors(uuid) from public, anon, authenticated;
grant execute on function public.practice_exam_neighbors(uuid) to service_role;
