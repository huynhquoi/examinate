create table public.assignments (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  kind        text not null check (kind in ('exam', 'vocab_book')),
  exam_id     uuid references public.exams(id) on delete restrict,
  parts       integer[],
  book_id     uuid references public.vocab_books(id) on delete restrict,
  new_words   integer check (new_words > 0),
  due_at      timestamptz not null check (isfinite(due_at)),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),

  constraint assignments_target_matches_kind check (
    (kind = 'exam' and exam_id is not null and book_id is null and new_words is null)
    or (kind = 'vocab_book' and book_id is not null and new_words is not null and exam_id is null and parts is null)),
  constraint assignments_due_after_created check (due_at > created_at),
  constraint assignments_parts_valid check (
    parts is null
    or (cardinality(parts) > 0 and public.is_int_array_in_range(parts, 1, 7)
        and public.is_sorted_distinct_int_array(parts)))
);

create index assignments_class_created_idx on public.assignments (class_id, created_at desc);
create index assignments_exam_idx on public.assignments (exam_id);
create index assignments_book_idx on public.assignments (book_id);
create index assignments_assigned_by_idx on public.assignments (assigned_by);

alter table public.assignments enable row level security;
revoke all on public.assignments from public, anon, authenticated, service_role;
grant select on public.assignments to service_role;

-- Internal: the ONLY definition of "finished", shared by the teacher's and the student's side.
create function public.assignment_outcome(p_assignment_id uuid, p_student_id uuid)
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
    select min(pa.submitted_at), null::integer
      from public.practice_attempts pa
     where pa.student_id = p_student_id
       and pa.exam_id = a.exam_id
       and pa.submitted_at >= a.created_at
       -- parts is NULL for a whole-exam assignment, so only a full attempt can match it.
       and (pa.scope = 'full' or pa.parts @> a.parts);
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

create function public.assignment_status(p_completed_at timestamptz, p_due_at timestamptz, p_target_hidden boolean)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_completed_at <= p_due_at then 'done'
    when p_completed_at is not null then 'late'
    when p_target_hidden then 'hidden'
    when p_due_at < now() then 'overdue'
    else 'pending'
  end
$$;

-- Internal: same refusal for an unknown id and for another teacher's assignment.
create function public.managed_assignment(p_assignment_id uuid)
returns public.assignments
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.assignments;
begin
  select x.* into a from public.assignments x where x.id = p_assignment_id;
  if a.id is null or public.can_manage_class(a.class_id) is not true then
    raise exception 'assignment not found or not yours' using errcode = '42501';
  end if;
  return a;
end;
$$;

create function public.assignment_options()
returns table (kind text, id uuid, name text, word_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.app_role() in ('admin', 'teacher')) is not true then
    raise exception 'staff only' using errcode = '42501';
  end if;

  return query
  select 'exam', e.id, e.title, null::integer from public.exams e where not e.is_disabled
  union all
  select 'vocab_book', b.id, b.name, b.word_count
    from public.vocab_books b where not b.is_hidden and b.word_count > 0
  order by 1, 3, 2;
end;
$$;

create function public.assignment_create(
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

create function public.assignment_set_due(p_assignment_id uuid, p_due_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.assignments := public.managed_assignment(p_assignment_id);
begin
  if (p_due_at > a.created_at and isfinite(p_due_at)) is not true then
    raise exception 'due_before_created' using errcode = '22023';
  end if;
  update public.assignments set due_at = p_due_at where id = a.id;
end;
$$;

create function public.assignment_delete(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.assignments := public.managed_assignment(p_assignment_id);
begin
  delete from public.assignments where id = a.id;
end;
$$;

-- Counts are worked out for the returned page only; the page size keeps that bounded.
create function public.assignment_list(p_class_id uuid, p_state text, p_limit integer, p_offset integer)
returns table (
  id            uuid,
  class_id      uuid,
  class_name    text,
  kind          text,
  target_name   text,
  target_hidden boolean,
  parts         integer[],
  new_words     integer,
  due_at        timestamptz,
  created_at    timestamptz,
  student_count integer,
  done_count    integer,
  late_count    integer,
  total         bigint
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
  with page as (
    select a.*, c.name as class_name, coalesce(e.title, b.name) as target_name,
           coalesce(e.is_disabled, b.is_hidden) as target_hidden, count(*) over () as total
      from public.assignments a
      join public.classes c on c.id = a.class_id
      left join public.exams e on e.id = a.exam_id
      left join public.vocab_books b on b.id = a.book_id
     where (p_class_id is null or a.class_id = p_class_id)
       and (p_state is null
            or (p_state = 'open' and a.due_at >= now())
            or (p_state = 'closed' and a.due_at < now()))
     order by a.created_at desc, a.id
     limit least(greatest(coalesce(p_limit, 20), 1), 50)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select p.id, p.class_id, p.class_name, p.kind, p.target_name, p.target_hidden, p.parts, p.new_words,
         p.due_at, p.created_at, n.students, n.done, n.late, p.total
    from page p
   cross join lateral (
     select count(*)::integer as students,
            (count(*) filter (where o.completed_at <= p.due_at))::integer as done,
            (count(*) filter (where o.completed_at > p.due_at))::integer as late
       from public.students s
      cross join lateral public.assignment_outcome(p.id, s.id) o
      where s.class_id = p.class_id and not public.is_staff_student(s.user_id)
   ) n
   order by p.created_at desc, p.id;
end;
$$;

create function public.assignment_progress(p_assignment_id uuid)
returns table (
  student_id uuid, full_name text, student_code text, status text, completed_at timestamptz, words_learned integer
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
         o.completed_at, o.words_learned
    from public.students s
   cross join lateral public.assignment_outcome(a.id, s.id) o
   where s.class_id = a.class_id and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id;
end;
$$;

-- service_role only: student-home passes the student id it derived from the JWT.
create function public.student_assignments(p_student_id uuid)
returns table (
  id uuid, kind text, target_id uuid, target_name text, parts integer[], new_words integer,
  words_learned integer, due_at timestamptz, completed_at timestamptz, status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.kind, coalesce(a.exam_id, a.book_id), coalesce(e.title, b.name), a.parts, a.new_words,
         o.words_learned, a.due_at, o.completed_at, public.assignment_status(o.completed_at, a.due_at, false)
    from public.students s
    join public.assignments a on a.class_id = s.class_id
    left join public.exams e on e.id = a.exam_id
    left join public.vocab_books b on b.id = a.book_id
   cross join lateral public.assignment_outcome(a.id, s.id) o
   where s.id = p_student_id
     and not public.is_staff_student(s.user_id)
     and not coalesce(e.is_disabled, b.is_hidden)
     and (o.completed_at is null or o.completed_at >= now() - interval '7 days')
   order by o.completed_at is not null, a.due_at, a.id
$$;

revoke all on function
  public.assignment_outcome(uuid, uuid),
  public.assignment_status(timestamptz, timestamptz, boolean),
  public.managed_assignment(uuid),
  public.assignment_options(),
  public.assignment_create(uuid, text, uuid, integer[], integer, timestamptz),
  public.assignment_set_due(uuid, timestamptz),
  public.assignment_delete(uuid),
  public.assignment_list(uuid, text, integer, integer),
  public.assignment_progress(uuid),
  public.student_assignments(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.assignment_options(),
  public.assignment_create(uuid, text, uuid, integer[], integer, timestamptz),
  public.assignment_set_due(uuid, timestamptz),
  public.assignment_delete(uuid),
  public.assignment_list(uuid, text, integer, integer),
  public.assignment_progress(uuid)
to authenticated;
grant execute on function public.student_assignments(uuid) to service_role;
