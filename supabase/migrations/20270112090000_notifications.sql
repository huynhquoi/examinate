-- Reminders compare the due date with the moment it was set, not with the moment the work was assigned.
alter table public.assignments add column due_set_at timestamptz;
update public.assignments set due_set_at = created_at;
alter table public.assignments alter column due_set_at set default now(), alter column due_set_at set not null;

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('assigned', 'due_changed', 'due_soon', 'submitted', 'closed')),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  due_mark      timestamptz check ((due_mark is not null) = (kind in ('due_soon', 'closed'))),
  done_count    integer,
  total_count   integer,
  read_at       timestamptz,
  -- clock_timestamp keeps rows written by one statement apart, so paging by this column skips none.
  created_at    timestamptz not null default clock_timestamp(),
  check ((done_count is not null and total_count is not null) = (kind in ('submitted', 'closed'))),
  unique nulls not distinct (user_id, assignment_id, kind, due_mark)
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_assignment_idx on public.notifications (assignment_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to service_role;

-- The one rule for what a person may see now; the list and the unread count both read it.
create function public.visible_notifications()
returns table (
  id uuid, kind text, created_at timestamptz, read_at timestamptz, done_count integer, total_count integer,
  assignment_id uuid, class_id uuid, class_name text, target_kind text, target_id uuid, target_name text,
  parts integer[], new_words integer, due_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at, n.done_count, n.total_count,
         a.id, c.id, c.name, a.kind, coalesce(a.exam_id, a.book_id), coalesce(e.title, b.name),
         a.parts, a.new_words, a.due_at
    from public.notifications n
    join public.assignments a on a.id = n.assignment_id
    join public.classes c on c.id = a.class_id
    left join public.exams e on e.id = a.exam_id
    left join public.vocab_books b on b.id = a.book_id
   where n.user_id = (select auth.uid())
     and not coalesce(e.is_disabled, b.is_hidden)
     -- A reminder about a due date that has since moved is no longer true.
     and (n.due_mark is null or n.due_mark = a.due_at)
     and case
           when n.kind in ('submitted', 'closed')
             then c.teacher_id = n.user_id and (select public.app_role()) in ('admin', 'teacher')
           else (select public.app_role()) = 'student'
             and exists (
               select 1 from public.students s
                where s.user_id = n.user_id and s.class_id = a.class_id
                  -- A reminder stops being true once the work is done.
                  and case when n.kind = 'due_soon'
                        then (select o.completed_at from public.assignment_outcome(a.id, s.id) o) is null else true end)
         end
$$;

create function public.notification_list(p_limit integer default 20, p_before timestamptz default null)
returns table (
  id uuid, kind text, created_at timestamptz, read_at timestamptz, done_count integer, total_count integer,
  assignment_id uuid, class_id uuid, class_name text, target_kind text, target_id uuid, target_name text,
  parts integer[], new_words integer, due_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.* from public.visible_notifications() v
   where p_before is null or v.created_at < p_before
   order by v.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

create function public.notification_unread_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.visible_notifications() v where v.read_at is null
$$;

create function public.notification_mark_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
     set read_at = now()
   where n.user_id = (select auth.uid())
     and n.read_at is null
     -- "All" means every row the person can see: a hidden exam's rows come back unread.
     and n.id in (select v.id from public.visible_notifications() v)
     and (p_ids is null or n.id = any (p_ids))
$$;

create function public.notification_scan()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - interval '24 hours';
begin
  delete from public.notifications n where n.created_at < now() - interval '60 days';

  with active as materialized (
    -- exam_id is NULL for a vocabulary review.
    select distinct s.class_id, s.id as student_id, pa.exam_id
      from public.practice_attempts pa join public.students s on s.id = pa.student_id
     where pa.submitted_at >= v_since and s.class_id is not null and not public.is_staff_student(s.user_id)
    union all
    select distinct s.class_id, s.id, null::uuid
      from public.vocab_review_events e join public.students s on s.id = e.student_id
     where e.reviewed_at >= v_since and s.class_id is not null and not public.is_staff_student(s.user_id)
  ), watched as materialized (
    select w.* from (
      select a.id, a.class_id, a.exam_id, a.book_id, a.new_words, a.created_at, a.due_at,
             (select p.user_id from public.profiles p
               where p.user_id = c.teacher_id and p.role <> 'student' and not p.is_disabled) as teacher_id,
             a.due_at > now() and a.due_at <= now() + interval '24 hours'
               and a.due_set_at < a.due_at - interval '24 hours' as due_soon,
             a.due_at <= now() and a.due_at > v_since as closed,
             exists (select 1 from active x
                      where x.class_id = a.class_id and x.exam_id is not distinct from a.exam_id) as recent
        from public.assignments a
        join public.classes c on c.id = a.class_id
        left join public.exams e on e.id = a.exam_id
        left join public.vocab_books b on b.id = a.book_id
       where not coalesce(e.is_disabled, b.is_hidden)
    ) w
    where w.due_soon or w.closed or w.recent
  ), unfinished as materialized (
    select u.assignment_id, u.student_id
      from public.class_unfinished(array(select distinct w.class_id from watched w)) u
     where u.assignment_id in (select w.id from watched w)
  ), totals as materialized (
    select w.*, m.total::integer as total,
           (m.total - (select count(*) from unfinished u where u.assignment_id = w.id))::integer as done
      from watched w
     cross join lateral (
       select count(*) as total from public.students s
        where s.class_id = w.class_id and not public.is_staff_student(s.user_id)
     ) m
     where m.total > 0
  ), first_reviews as materialized (
    select e.student_id, e.card_id, min(e.reviewed_at) as first_at
      from public.vocab_review_events e
     where e.student_id in (select x.student_id from active x where x.exam_id is null) and e.card_id is not null
     group by e.student_id, e.card_id
  ), learned as materialized (
    select f.student_id, w.book_id, array_agg(f.first_at order by f.first_at) as firsts
      from first_reviews f
      join public.vocab_cards c on c.id = f.card_id and c.reps > 0
      join public.vocab_book_words w on w.word_key = lower(btrim(c.word))
     where w.book_id in (select r.book_id from watched r where r.recent)
     group by f.student_id, w.book_id
  ), completions as (
    select w.id, x.student_id, o.completed_at
      from watched w
      join active x on x.class_id = w.class_id and x.exam_id = w.exam_id
     cross join lateral public.assignment_outcome(w.id, x.student_id) o
     where w.recent
    union all
    -- The same time assignment_outcome gives a finished student, without one call per old assignment.
    select w.id, x.student_id,
           coalesce(l.firsts[width_bucket(w.created_at - interval '1 microsecond', l.firsts) + w.new_words],
                    greatest(w.created_at, l.firsts[cardinality(l.firsts)]))
      from watched w
      join active x on x.class_id = w.class_id and x.exam_id is null
      left join learned l on l.student_id = x.student_id and l.book_id = w.book_id
     where w.recent and w.book_id is not null
  ), finished as materialized (
    select k.id, max(k.completed_at) as latest
      from completions k
     where k.completed_at >= v_since
       and not exists (select 1 from unfinished u where u.assignment_id = k.id and u.student_id = k.student_id)
     group by k.id
  ), remind as (
    insert into public.notifications (user_id, kind, assignment_id, due_mark)
    select s.user_id, 'due_soon', w.id, w.due_at
      from watched w
      join unfinished u on u.assignment_id = w.id
      join public.students s on s.id = u.student_id
      join public.profiles p on p.user_id = s.user_id and not p.is_disabled
     where w.due_soon
    on conflict do nothing
  ), close as (
    insert into public.notifications (user_id, kind, assignment_id, due_mark, done_count, total_count)
    select t.teacher_id, 'closed', t.id, t.due_at, t.done, t.total
      from totals t where t.closed and t.teacher_id is not null
    on conflict do nothing
  )
  insert into public.notifications as n (user_id, kind, assignment_id, done_count, total_count)
  select t.teacher_id, 'submitted', t.id, t.done, t.total
    from totals t join finished f on f.id = t.id
    left join public.notifications o
      on o.user_id = t.teacher_id and o.assignment_id = t.id and o.kind = 'submitted'
   -- The count alone misses a new finisher when an earlier one has left the class.
   where t.teacher_id is not null and (o.id is null or t.done > o.done_count or f.latest > o.created_at)
  on conflict (user_id, assignment_id, kind, due_mark) do update
     set done_count = excluded.done_count, total_count = excluded.total_count,
         created_at = excluded.created_at, read_at = null;
end;
$$;

revoke all on function
  public.visible_notifications(),
  public.notification_list(integer, timestamptz),
  public.notification_unread_count(),
  public.notification_mark_read(uuid[]),
  public.notification_scan()
from public, anon, authenticated, service_role;
grant execute on function
  public.notification_list(integer, timestamptz),
  public.notification_unread_count(),
  public.notification_mark_read(uuid[])
to authenticated;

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

  insert into public.notifications (user_id, kind, assignment_id)
  select s.user_id, 'assigned', v_id
    from public.students s
    join public.profiles p on p.user_id = s.user_id and p.role = 'student' and not p.is_disabled
   where s.class_id = p_class_id;
  return v_id;
end;
$$;

create or replace function public.assignment_set_due(p_assignment_id uuid, p_due_at timestamptz)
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
  if p_due_at = a.due_at then
    return;
  end if;
  update public.assignments set due_at = p_due_at, due_set_at = now() where id = a.id;

  insert into public.notifications as n (user_id, kind, assignment_id)
  select s.user_id, 'due_changed', a.id
    from public.students s
    join public.profiles p on p.user_id = s.user_id and p.role = 'student' and not p.is_disabled
   -- Not class_unfinished: it skips a hidden exam, and the student must learn the new date once it is shown again.
   where s.class_id = a.class_id
     and (select o.completed_at from public.assignment_outcome(a.id, s.id) o) is null
  on conflict (user_id, assignment_id, kind, due_mark) do update
     set created_at = excluded.created_at, read_at = null;
end;
$$;

create extension if not exists pg_cron;
select cron.schedule('notification-scan', '*/5 * * * *', 'select public.notification_scan()');
