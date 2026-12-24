-- Home progress: append-only vocab review log (last_review_at is overwritten on every review) + one RPC
-- returning every period, today's goals and the day streak. All day maths run in Asia/Saigon (UTC+7, no DST).

create table public.vocab_review_events (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  card_id     uuid references public.vocab_cards (id) on delete set null,
  reviewed_at timestamptz not null default now()
);

comment on table public.vocab_review_events is
  'Nhat ky append-only moi lan on mot the tu; nguon cho tien do/streak trang chu. Backfill 1 hang/the tu last_review_at.';

create index vocab_review_events_student_reviewed_idx
  on public.vocab_review_events (student_id, reviewed_at);

alter table public.vocab_review_events enable row level security;
grant select, insert, update, delete on public.vocab_review_events to service_role;

-- Reviews before this migration are only known by their latest date: one event per card.
insert into public.vocab_review_events (student_id, card_id, reviewed_at)
select c.student_id, c.id, c.last_review_at
  from public.vocab_cards c
 where c.last_review_at is not null;

create or replace function public.student_home_progress(p_student_id uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (
    select (p_now at time zone 'Asia/Saigon')::date as d
  ),
  -- One row per activity slice; every column but day defaults to 0 so slices sum cleanly.
  acts as (
    select (a.submitted_at at time zone 'Asia/Saigon')::date as day,
           coalesce(a.duration_seconds, 0) as secs, 0 as qs, 0 as part, 0 as vocab, 0 as dict
      from public.practice_attempts a
     where a.student_id = p_student_id and a.submitted_at is not null and a.submitted_at <= p_now
    union all
    select (a.submitted_at at time zone 'Asia/Saigon')::date, 0, count(*)::int, q.part, 0, 0
      from public.practice_answers pa
      join public.practice_attempts a on a.id = pa.attempt_id
      join public.questions q on q.id = pa.question_id
     where a.student_id = p_student_id and a.submitted_at is not null and a.submitted_at <= p_now
     group by 1, q.part
    union all
    select (c.checked_at at time zone 'Asia/Saigon')::date, c.seconds, c.question_count, c.part, 0, 0
      from public.study_checks c
     where c.student_id = p_student_id and c.checked_at <= p_now
    union all
    select (d.submitted_at at time zone 'Asia/Saigon')::date, coalesce(d.duration_seconds, 0), 0, 0, 0, 1
      from public.dictation_attempts d
     where d.student_id = p_student_id and d.submitted_at <= p_now
    union all
    select (v.reviewed_at at time zone 'Asia/Saigon')::date, 0, 0, 0, 1, 0
      from public.vocab_review_events v
     where v.student_id = p_student_id and v.reviewed_at <= p_now
  ),
  periods(name, lo) as (
    select 'today', d from today
    union all select 'd7', d - 6 from today
    union all select 'd30', d - 29 from today
    union all select 'all', date '0001-01-01'
  ),
  per as (
    select p.name,
           jsonb_build_object(
             'seconds', coalesce(sum(a.secs), 0),
             'reading', coalesce(sum(a.qs) filter (where a.part between 5 and 7), 0),
             'listening', coalesce(sum(a.qs) filter (where a.part between 1 and 4), 0),
             'vocabReviews', coalesce(sum(a.vocab), 0),
             'dictationGroups', coalesce(sum(a.dict), 0)
           ) as v
      from periods p
      left join acts a on a.day >= p.lo
     group by p.name
  ),
  goals as (
    select jsonb_build_object(
             'reading', coalesce(sum(a.qs) filter (where a.part between 5 and 7), 0),
             'listening', coalesce(sum(a.qs) filter (where a.part between 1 and 4), 0),
             'vocab', coalesce(sum(a.vocab), 0),
             'dictation', coalesce(sum(a.dict), 0)
           ) as v
      from acts a, today t
     where a.day = t.d
  ),
  active as (
    select distinct day from acts
  ),
  islands as (
    select min(day) as first_day, max(day) as last_day, count(*)::int as len
      from (select day, day - (row_number() over (order by day))::int as grp from active) g
     group by grp
  ),
  streak as (
    select jsonb_build_object(
             'current', coalesce((select i.len from islands i, today t where i.last_day >= t.d - 1 limit 1), 0),
             'longest', coalesce((select max(len) from islands), 0)
           ) as v
  )
  select jsonb_build_object(
           'periods', (select jsonb_object_agg(name, v) from per),
           'goalsToday', (select v from goals),
           'streak', (select v from streak)
         );
$$;

revoke all on function public.student_home_progress(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.student_home_progress(uuid, timestamptz) to service_role;
