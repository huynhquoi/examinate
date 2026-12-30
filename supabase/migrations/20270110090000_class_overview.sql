alter table public.classes add column ended_at timestamptz;

-- The one definition of "last studied"; an opened practice attempt counts, submitted or not.
create function public.students_last_activity(p_student_ids uuid[])
returns table (student_id uuid, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select x.student_id, max(x.at)
    from (
      select pa.student_id, max(coalesce(pa.submitted_at, pa.started_at)) as at
        from public.practice_attempts pa where pa.student_id = any (p_student_ids) group by pa.student_id
      union all
      select da.student_id, max(da.submitted_at)
        from public.dictation_attempts da where da.student_id = any (p_student_ids) group by da.student_id
      union all
      select sa.student_id, max(sa.answered_at)
        from public.study_answers sa where sa.student_id = any (p_student_ids) group by sa.student_id
      union all
      select ve.student_id, max(ve.reviewed_at)
        from public.vocab_review_events ve where ve.student_id = any (p_student_ids) group by ve.student_id
    ) x
   group by x.student_id
$$;
revoke all on function public.students_last_activity(uuid[]) from public, anon, authenticated, service_role;

-- Same rule as assignment_outcome(), set-based because one call per pair is too slow; class-overview.sql checks they agree.
create function public.class_unfinished(p_class_ids uuid[])
returns table (class_id uuid, student_id uuid, assignment_id uuid, due_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with given as materialized (
    select a.* from public.assignments a
      left join public.exams e on e.id = a.exam_id
      left join public.vocab_books b on b.id = a.book_id
     where a.class_id = any (p_class_ids) and not coalesce(e.is_disabled, b.is_hidden)
  ), members as materialized (
    select s.id, s.class_id from public.students s
     where s.class_id = any (p_class_ids) and not public.is_staff_student(s.user_id)
  ), pairs as materialized (
    select distinct m.id as student_id, g.book_id
      from given g join members m on m.class_id = g.class_id
     where g.kind = 'vocab_book'
  ), first_reviews as materialized (
    select e.student_id, e.card_id, min(e.reviewed_at) as first_at
      from public.vocab_review_events e
     where e.student_id in (select p.student_id from pairs p) and e.card_id is not null
     group by e.student_id, e.card_id
  ), learned as materialized (
    select p.student_id, p.book_id, count(*) as words,
           array_agg(f.first_at order by f.first_at desc) filter (where f.first_at is not null) as firsts
      from pairs p
      join public.vocab_book_words w on w.book_id = p.book_id
      join public.vocab_cards c on c.student_id = p.student_id and lower(btrim(c.word)) = w.word_key and c.reps > 0
      left join first_reviews f on f.student_id = c.student_id and f.card_id = c.id
     group by p.student_id, p.book_id
  ), sizes as materialized (
    select w.book_id, count(*) as words
      from public.vocab_book_words w where w.book_id in (select p.book_id from pairs p)
     group by w.book_id
  )
  select g.class_id, m.id, g.id, g.due_at
    from given g join members m on m.class_id = g.class_id
   where g.kind = 'exam'
     and not exists (
       select 1 from public.practice_attempts pa
        where pa.student_id = m.id and pa.exam_id = g.exam_id and pa.submitted_at >= g.created_at
          and (pa.scope = 'full' or pa.parts @> g.parts))
  union all
  select g.class_id, m.id, g.id, g.due_at
    from given g join members m on m.class_id = g.class_id
    left join learned l on l.student_id = m.id and l.book_id = g.book_id
    left join sizes z on z.book_id = g.book_id
   where g.kind = 'vocab_book'
     -- firsts is newest first, so its Nth entry tells whether N words were learned since the assignment.
     and (l.firsts[g.new_words] >= g.created_at) is not true
     and (l.words = z.words) is not true
$$;
revoke all on function public.class_unfinished(uuid[]) from public, anon, authenticated, service_role;

create function public.class_set_ended(p_class_id uuid, p_ended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.classes c where c.id = p_class_id) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if p_ended is null then
    raise exception 'invalid_ended' using errcode = '22023';
  end if;
  -- Ending twice keeps the first date.
  update public.classes c
     set ended_at = case when p_ended then coalesce(c.ended_at, now()) end
   where c.id = p_class_id;
end;
$$;
revoke all on function public.class_set_ended(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.class_set_ended(uuid, boolean) to authenticated;

drop function public.class_progress(uuid);
create function public.class_progress(p_class_id uuid)
returns table (
  student_id          uuid,
  full_name           text,
  student_code        text,
  email               text,
  last_activity_at    timestamptz,
  full_tests          integer,
  best_total          integer,
  latest_total        integer,
  part_attempts       integer,
  dictation_attempts  integer,
  study_answered      integer,
  overdue_assignments integer
)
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
  with members as (
    select s.id, s.full_name, s.student_code, u.email::text as email
      from public.students s
      left join auth.users u on u.id = s.user_id
     where s.class_id = p_class_id and not public.is_staff_student(s.user_id)
  ), activity as (
    select l.student_id, l.last_at
      from public.students_last_activity(array(select m.id from members m)) l
  ), practice as (
    select pa.student_id,
           count(*) filter (where pa.scope = 'full')::integer as full_tests,
           max(pa.total_score)::integer as best_total,
           (array_agg(pa.total_score order by pa.submitted_at desc)
              filter (where pa.scope = 'full'))[1]::integer as latest_total,
           count(*) filter (where pa.scope = 'part')::integer as part_attempts
      from public.practice_attempts pa
     where pa.student_id in (select m.id from members m) and pa.submitted_at is not null
     group by pa.student_id
  ), dictation as (
    select da.student_id, count(*)::integer as attempts
      from public.dictation_attempts da
     where da.student_id in (select m.id from members m)
     group by da.student_id
  ), study as (
    select sa.student_id, count(*)::integer as answered
      from public.study_answers sa
     where sa.student_id in (select m.id from members m)
     group by sa.student_id
  ), overdue as (
    select o.student_id, count(*)::integer as n
      from public.class_unfinished(array[p_class_id]) o
     where o.due_at < now()
     group by o.student_id
  )
  select m.id, m.full_name, m.student_code, m.email, l.last_at,
         coalesce(p.full_tests, 0), p.best_total, p.latest_total, coalesce(p.part_attempts, 0),
         coalesce(d.attempts, 0), coalesce(st.answered, 0), coalesce(o.n, 0)
    from members m
    left join activity l on l.student_id = m.id
    left join practice p on p.student_id = m.id
    left join dictation d on d.student_id = m.id
    left join study st on st.student_id = m.id
    left join overdue o on o.student_id = m.id
   order by 5 desc nulls last, m.full_name, m.id;
end;
$$;
revoke all on function public.class_progress(uuid) from public, anon, authenticated, service_role;
grant execute on function public.class_progress(uuid) to authenticated;

drop function public.class_list_stats();
create function public.class_list_stats()
returns table (
  class_id          uuid,
  student_count     integer,
  active_students   integer,
  submissions       integer,
  ended_at          timestamptz,
  inactive_students integer,
  due_soon          integer,
  overdue_students  integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_since constant timestamptz := now() - interval '7 days';
begin
  if public.app_role() is null or public.app_role() not in ('admin', 'teacher') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  with mine as (
    select c.id, c.ended_at from public.classes c
     where public.is_admin() or c.teacher_id = (select auth.uid())
  ), members as (
    select s.class_id, s.id as student_id
      from public.students s
     where s.class_id in (select m.id from mine m) and not public.is_staff_student(s.user_id)
  ), activity as (
    select l.student_id from public.students_last_activity(array(select m.student_id from members m)) l
     where l.last_at >= v_since
  ), submitted as (
    select pa.student_id, count(*)::integer as n
      from public.practice_attempts pa
     where pa.submitted_at >= v_since
     group by pa.student_id
  ), counted as (
    select m.class_id, count(*)::integer as students, count(a.student_id)::integer as active,
           coalesce(sum(sb.n), 0)::integer as submissions
      from members m
      left join activity a on a.student_id = m.student_id
      left join submitted sb on sb.student_id = m.student_id
     group by m.class_id
  ), soon as (
    select a.class_id, count(*)::integer as n
      from public.assignments a
      left join public.exams e on e.id = a.exam_id
      left join public.vocab_books b on b.id = a.book_id
     where a.due_at >= now() and a.due_at < now() + interval '3 days'
       and not coalesce(e.is_disabled, b.is_hidden)
     group by a.class_id
  ), overdue as (
    select o.class_id, count(distinct o.student_id)::integer as n
      from public.class_unfinished(array(select m.id from mine m)) o
     where o.due_at < now()
     group by o.class_id
  )
  select m.id, coalesce(c.students, 0), coalesce(c.active, 0), coalesce(c.submissions, 0), m.ended_at,
         coalesce(c.students - c.active, 0), coalesce(s.n, 0), coalesce(o.n, 0)
    from mine m
    left join counted c on c.class_id = m.id
    left join soon s on s.class_id = m.id
    left join overdue o on o.class_id = m.id;
end;
$$;
revoke all on function public.class_list_stats() from public, anon, authenticated, service_role;
grant execute on function public.class_list_stats() to authenticated;

create function public.class_overview(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since constant timestamptz := now() - interval '7 days';
begin
  if public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.classes c where c.id = p_class_id) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return (
    with members as (
      select s.id, s.user_id from public.students s
       where s.class_id = p_class_id and not public.is_staff_student(s.user_id)
    ), counted as (
      select count(*)::integer as students,
             (count(*) filter (where l.last_at >= v_since))::integer as active,
             (count(*) filter (where m.user_id is null))::integer as no_account
        from members m
        left join public.students_last_activity(array(select x.id from members x)) l on l.student_id = m.id
    ), targets as (
      select a.id, a.kind, a.due_at, a.parts, a.new_words, coalesce(e.title, b.name) as name
        from public.assignments a
        left join public.exams e on e.id = a.exam_id
        left join public.vocab_books b on b.id = a.book_id
       where a.class_id = p_class_id and not coalesce(e.is_disabled, b.is_hidden)
    ), unfinished as materialized (
      select u.student_id, u.assignment_id, u.due_at from public.class_unfinished(array[p_class_id]) u
    ), tallied as (
      select t.*, c.students - (select count(*) from unfinished u where u.assignment_id = t.id)::integer as finished
        from targets t cross join counted c
    ), watch as (
      -- Closest to its deadline first, before or after it.
      select t.* from tallied t, counted c
       where t.finished < c.students
       order by abs(extract(epoch from t.due_at - now())), t.id
       limit 5
    )
    select jsonb_build_object(
      'students', c.students,
      'active', c.active,
      'inactive', c.students - c.active,
      'noAccount', c.no_account,
      'submissions', (select count(*) from public.practice_attempts pa
                       where pa.student_id in (select m.id from members m) and pa.submitted_at >= v_since),
      'openAssignments', (select count(*) from targets t where t.due_at >= now()),
      'overdue', (select count(distinct u.student_id) from unfinished u where u.due_at < now()),
      'assignments', coalesce((
        select jsonb_agg(jsonb_build_object('id', w.id, 'kind', w.kind, 'name', w.name, 'parts', w.parts,
                           'newWords', w.new_words, 'dueAt', w.due_at, 'finished', w.finished)
                         order by abs(extract(epoch from w.due_at - now())), w.id)
          from watch w), '[]'::jsonb))
      from counted c);
end;
$$;
revoke all on function public.class_overview(uuid) from public, anon, authenticated, service_role;
grant execute on function public.class_overview(uuid) to authenticated;

create or replace function public.assignment_create(
  p_class_id uuid, p_kind text, p_target_id uuid, p_parts integer[], p_new_words integer, p_due_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_words integer;
begin
  if public.can_manage_class(p_class_id) is not true
     or not exists (select 1 from public.classes c where c.id = p_class_id) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if exists (select 1 from public.classes c where c.id = p_class_id and c.ended_at is not null) then
    raise exception 'class_ended' using errcode = '22023';
  end if;
  if (p_kind in ('exam', 'vocab_book')) is not true then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if (p_due_at > now() and isfinite(p_due_at)) is not true then
    raise exception 'due_not_in_future' using errcode = '22023';
  end if;

  if p_kind = 'exam' then
    perform 1 from public.exams e where e.id = p_target_id and not e.is_disabled;
    if not found then
      raise exception 'target_unavailable' using errcode = '22023';
    end if;
    if p_new_words is not null
       or (p_parts is not null and (cardinality(p_parts) > 0 and 1 <= all (p_parts) and 7 >= all (p_parts)) is not true) then
      raise exception 'invalid_parts' using errcode = '22023';
    end if;
  else
    select b.word_count into v_words from public.vocab_books b where b.id = p_target_id and not b.is_hidden;
    if not found then
      raise exception 'target_unavailable' using errcode = '22023';
    end if;
    if p_parts is not null or (p_new_words between 1 and v_words) is not true then
      raise exception 'invalid_new_words' using errcode = '22023';
    end if;
  end if;

  insert into public.assignments (class_id, kind, exam_id, parts, book_id, new_words, due_at, assigned_by)
  values (
    p_class_id, p_kind,
    case when p_kind = 'exam' then p_target_id end,
    case when p_parts is not null then array(select distinct x from unnest(p_parts) x order by x) end,
    case when p_kind = 'vocab_book' then p_target_id end,
    p_new_words, p_due_at, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;
