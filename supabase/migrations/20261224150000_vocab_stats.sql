-- Vocab notebook stats: status split (due / learning / remembered) + reviews per day for the last 14 days.
-- Day maths use Asia/Saigon like student_home_progress; the three statuses are mutually exclusive and sum to total.

create or replace function public.vocab_stats(p_student_id uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (
    select (p_now at time zone 'Asia/Saigon')::date as d
  ),
  counts as (
    select count(*)::int as total,
           count(*) filter (where c.due_at <= p_now)::int as due,
           count(*) filter (where c.due_at > p_now and c.state <> 2)::int as learning,
           count(*) filter (where c.due_at > p_now and c.state = 2)::int as remembered
      from public.vocab_cards c
     where c.student_id = p_student_id
  ),
  days as (
    select (t.d - g.n) as day
      from today t, generate_series(0, 13) as g(n)
  ),
  per_day as (
    select (v.reviewed_at at time zone 'Asia/Saigon')::date as day, count(*)::int as n
      from public.vocab_review_events v, today t
     where v.student_id = p_student_id
       and v.reviewed_at <= p_now
       and (v.reviewed_at at time zone 'Asia/Saigon')::date >= t.d - 13
     group by 1
  )
  select jsonb_build_object(
           'total', (select total from counts),
           'due', (select due from counts),
           'learning', (select learning from counts),
           'remembered', (select remembered from counts),
           'reviewsPerDay', (
             select jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'count', coalesce(p.n, 0)) order by d.day)
               from days d
               left join per_day p on p.day = d.day
           )
         );
$$;

revoke all on function public.vocab_stats(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.vocab_stats(uuid, timestamptz) to service_role;
