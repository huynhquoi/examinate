-- Teachers' target score for a student. Students never read it: no student function selects from this table.
create table public.student_goals (
  student_id   uuid primary key references public.students(id) on delete cascade,
  target_total integer not null check (target_total between 10 and 990 and target_total % 5 = 0),
  set_by       uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now()
);
create index student_goals_set_by_idx on public.student_goals (set_by);
alter table public.student_goals enable row level security;
revoke all on public.student_goals from public, anon, authenticated, service_role;

create function public.student_goal_set(p_student_id uuid, p_target integer)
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
  if p_target is null then
    delete from public.student_goals g where g.student_id = p_student_id;
    return;
  end if;
  if p_target not between 10 and 990 or p_target % 5 <> 0 then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  insert into public.student_goals (student_id, target_total, set_by)
  values (p_student_id, p_target, (select auth.uid()))
  on conflict (student_id) do update
    set target_total = excluded.target_total, set_by = excluded.set_by, updated_at = now();
end;
$$;
revoke all on function public.student_goal_set(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.student_goal_set(uuid, integer) to authenticated;

-- Internal: the attempt that completes an exam assignment is the first one that qualifies, not the best one.
create function public.assignment_attempt(p_assignment_id uuid, p_student_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select pa.id
    from public.assignments a
    join public.practice_attempts pa
      on pa.exam_id = a.exam_id and pa.student_id = p_student_id and pa.submitted_at >= a.created_at
     -- parts is NULL for a whole-exam assignment, so only a full attempt can match it.
     and (pa.scope = 'full' or pa.parts @> a.parts)
   where a.id = p_assignment_id
   order by pa.submitted_at, pa.id
   limit 1
$$;
revoke all on function public.assignment_attempt(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function public.assignment_outcome(p_assignment_id uuid, p_student_id uuid)
returns table (completed_at timestamptz, words_learned integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  a public.assignments;
begin
  select x.* into a from public.assignments x where x.id = p_assignment_id;

  if a.kind = 'exam' then
    return query
    select (select pa.submitted_at from public.practice_attempts pa
             where pa.id = public.assignment_attempt(p_assignment_id, p_student_id)), null::integer;
    return;
  end if;

  return query
  with words as (
    select c.id is not null as learned, f.first_at
      from public.vocab_book_words w
      left join public.vocab_cards c
        on c.student_id = p_student_id and lower(btrim(c.word)) = w.word_key and c.reps > 0
      left join (
        select e.card_id, min(e.reviewed_at) as first_at
          from public.vocab_review_events e
         where e.student_id = p_student_id and e.card_id is not null
         group by e.card_id
      ) f on f.card_id = c.id
     where w.book_id = a.book_id
  ), fresh as (
    select first_at, row_number() over (order by first_at) as n from words where first_at >= a.created_at
  )
  select coalesce(
           (select f.first_at from fresh f where f.n = a.new_words),
           -- Fewer unlearned words than asked for: learning the whole book is enough.
           (select greatest(a.created_at, max(w.first_at)) from words w having count(*) > 0 and bool_and(w.learned))),
         least((select count(*) from fresh), a.new_words)::integer;
end;
$$;

-- study_answers keeps only the latest answer and "start over" deletes it; study_checks keeps every check.
create or replace function public.students_last_activity(p_student_ids uuid[])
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
      select sc.student_id, max(sc.checked_at)
        from public.study_checks sc where sc.student_id = any (p_student_ids) group by sc.student_id
      union all
      select ve.student_id, max(ve.reviewed_at)
        from public.vocab_review_events ve where ve.student_id = any (p_student_ids) group by ve.student_id
    ) x
   group by x.student_id
$$;

-- Internal: distinct Vietnam calendar days with work. Same sources and same rolling 7 days as "active", so 0 days means inactive.
create function public.students_active_days(p_student_ids uuid[])
returns table (student_id uuid, days integer)
language sql
stable
security definer
set search_path = ''
as $$
  -- Seven rolling days can touch eight calendar days.
  select x.student_id, least(count(distinct (x.at at time zone 'Asia/Saigon')::date), 7)::integer
    from (
      select pa.student_id, coalesce(pa.submitted_at, pa.started_at) as at
        from public.practice_attempts pa where pa.student_id = any (p_student_ids)
      union all
      select da.student_id, da.submitted_at
        from public.dictation_attempts da where da.student_id = any (p_student_ids)
      union all
      select sa.student_id, sa.answered_at
        from public.study_answers sa where sa.student_id = any (p_student_ids)
      union all
      select sc.student_id, sc.checked_at
        from public.study_checks sc where sc.student_id = any (p_student_ids)
      union all
      select ve.student_id, ve.reviewed_at
        from public.vocab_review_events ve where ve.student_id = any (p_student_ids)
    ) x
   where x.at >= now() - interval '7 days'
   group by x.student_id
$$;
revoke all on function public.students_active_days(uuid[]) from public, anon, authenticated, service_role;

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
  overdue_assignments integer,
  active_days_7       integer,
  previous_total      integer,
  target_total        integer,
  assignments_done    integer,
  assignments_total   integer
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
           (array_agg(pa.total_score order by pa.submitted_at desc)
              filter (where pa.scope = 'full'))[2]::integer as previous_total,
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
  ), active_days as (
    select x.student_id, x.days
      from public.students_active_days(array(select m.id from members m)) x
  ), given as (
    select count(*)::integer as n
      from public.assignments a
      left join public.exams e on e.id = a.exam_id
      left join public.vocab_books b on b.id = a.book_id
     where a.class_id = p_class_id and not coalesce(e.is_disabled, b.is_hidden)
  ), unfinished as (
    select o.student_id, count(*)::integer as n, (count(*) filter (where o.due_at < now()))::integer as overdue
      from public.class_unfinished(array[p_class_id]) o
     group by o.student_id
  )
  select m.id, m.full_name, m.student_code, m.email, l.last_at,
         coalesce(p.full_tests, 0), p.best_total, p.latest_total, coalesce(p.part_attempts, 0),
         coalesce(d.attempts, 0), coalesce(st.answered, 0), coalesce(o.overdue, 0),
         coalesce(ad.days, 0), p.previous_total, sg.target_total, gv.n - coalesce(o.n, 0), gv.n
    from members m
   cross join given gv
    left join activity l on l.student_id = m.id
    left join practice p on p.student_id = m.id
    left join dictation d on d.student_id = m.id
    left join study st on st.student_id = m.id
    left join unfinished o on o.student_id = m.id
    left join active_days ad on ad.student_id = m.id
    left join public.student_goals sg on sg.student_id = m.id
   order by 5 desc nulls last, m.full_name, m.id;
end;
$$;
revoke all on function public.class_progress(uuid) from public, anon, authenticated, service_role;
grant execute on function public.class_progress(uuid) to authenticated;

create function public.assignment_detail(p_assignment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.assignments := public.managed_assignment(p_assignment_id);
begin
  return (
    select jsonb_build_object(
      'id', a.id,
      'class_id', a.class_id,
      'class_name', c.name,
      'class_ended', c.ended_at is not null,
      'kind', a.kind,
      'target_id', coalesce(a.exam_id, a.book_id),
      'target_name', coalesce(e.title, b.name),
      'target_hidden', coalesce(e.is_disabled, b.is_hidden),
      'parts', a.parts,
      'new_words', a.new_words,
      'due_at', a.due_at,
      'created_at', a.created_at)
    from public.classes c
    left join public.exams e on e.id = a.exam_id
    left join public.vocab_books b on b.id = a.book_id
    where c.id = a.class_id
  );
end;
$$;
revoke all on function public.assignment_detail(uuid) from public, anon, authenticated, service_role;
grant execute on function public.assignment_detail(uuid) to authenticated;

drop function public.assignment_progress(uuid);
create function public.assignment_progress(p_assignment_id uuid)
returns table (
  student_id uuid, full_name text, student_code text, status text, completed_at timestamptz, words_learned integer,
  attempt_id uuid, total_score integer, correct integer, question_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a        public.assignments := public.managed_assignment(p_assignment_id);
  v_hidden boolean;
begin
  v_hidden := coalesce((select e.is_disabled from public.exams e where e.id = a.exam_id),
                       (select b.is_hidden from public.vocab_books b where b.id = a.book_id));
  return query
  select s.id, s.full_name, s.student_code, public.assignment_status(o.completed_at, a.due_at, v_hidden),
         o.completed_at, o.words_learned, pa.id,
         case when a.parts is null then pa.total_score::integer end,
         case when a.parts is null then pa.raw_correct else r.correct end::integer,
         case when a.parts is null then pa.raw_total else r.questions end::integer
    from public.students s
   cross join lateral public.assignment_outcome(a.id, s.id) o
    left join public.practice_attempts pa on pa.id = public.assignment_attempt(a.id, s.id)
    -- A wider attempt also completes a Part assignment, so count the assigned Parts only.
    left join lateral (
      select count(*) as questions, count(*) filter (where an.is_correct) as correct
        from public.questions q
        left join public.practice_answers an on an.attempt_id = pa.id and an.question_id = q.id
       where q.exam_id = a.exam_id and q.part = any (a.parts)
    ) r on pa.id is not null and a.parts is not null
   where s.class_id = a.class_id and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id;
end;
$$;
revoke all on function public.assignment_progress(uuid) from public, anon, authenticated, service_role;
grant execute on function public.assignment_progress(uuid) to authenticated;

-- One transaction: a refusal for any class leaves no class with the assignment.
create function public.assignment_create_many(
  p_class_ids uuid[], p_kind text, p_target_id uuid, p_parts integer[], p_new_words integer, p_due_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class uuid;
  v_count integer := 0;
begin
  if (public.app_role() in ('admin', 'teacher')) is not true then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;
  if (cardinality(p_class_ids) between 1 and 50) is not true then
    raise exception 'invalid_classes' using errcode = '22023';
  end if;
  for v_class in select distinct x from unnest(p_class_ids) x loop
    perform public.assignment_create(v_class, p_kind, p_target_id, p_parts, p_new_words, p_due_at);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.assignment_create_many(uuid[], text, uuid, integer[], integer, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.assignment_create_many(uuid[], text, uuid, integer[], integer, timestamptz) to authenticated;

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
      'target_total', (select g.target_total from public.student_goals g where g.student_id = s.id)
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
