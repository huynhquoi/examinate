-- A class's weekly schedule and the sessions generated from it. Tracking only: nothing here touches assignments.
alter table public.classes
  add column planned_sessions smallint,
  add constraint classes_planned_sessions check (planned_sessions is null or (planned_sessions between 1 and 200 and starts_on is not null));

create table public.class_schedule_slots (
  class_id uuid not null references public.classes (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null check (starts_at < '24:00'),
  duration_minutes smallint not null check (duration_minutes between 15 and 480),
  primary key (class_id, weekday)
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  source text not null check (source in ('schedule', 'added')),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  original_starts_at timestamptz not null,
  starts_at timestamptz not null,
  duration_minutes smallint not null check (duration_minutes between 15 and 480),
  change_reason text check (change_reason in ('teacher_busy', 'holiday', 'class_request', 'technical', 'other')),
  change_note text check (length(change_note) <= 300),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz,
  marked_at timestamptz,
  marked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index class_sessions_one_per_time on public.class_sessions (class_id, starts_at) where status = 'scheduled';
create index class_sessions_class on public.class_sessions (class_id, starts_at);

alter table public.class_schedule_slots enable row level security;
alter table public.class_sessions enable row level security;
revoke all on public.class_schedule_slots, public.class_sessions from public, anon, authenticated;

-- The one definition of "the app may still replace this session".
create function public.class_session_untouched(s public.class_sessions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select s.source = 'schedule' and s.status = 'scheduled' and s.changed_at is null and s.marked_at is null and s.starts_at > now()
$$;

create function public.class_schedule_check(p_starts_on date, p_planned integer, p_slots jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if (p_starts_on between '2020-01-01' and '2100-01-01') is not true
     or (p_planned between 1 and 200) is not true
     or jsonb_typeof(p_slots) is distinct from 'array' then
    raise exception 'invalid_schedule' using errcode = '22023';
  end if;
  if jsonb_array_length(p_slots) not between 1 and 7
     or exists (select 1 from jsonb_array_elements(p_slots) e
                 where (e ->> 'weekday' ~ '^[1-7]$') is not true
                    or (e ->> 'starts_at' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') is not true
                    or (e ->> 'duration_minutes' ~ '^[0-9]{2,3}$' and lpad(e ->> 'duration_minutes', 3, '0') between '015' and '480') is not true)
     or (select count(distinct e ->> 'weekday') from jsonb_array_elements(p_slots) e) <> jsonb_array_length(p_slots) then
    raise exception 'invalid_schedule' using errcode = '22023';
  end if;
end;
$$;

-- The sessions the app should hold beside the kept ones. Preview and save both read this, so they cannot disagree.
create function public.class_sessions_plan(p_class_id uuid, p_starts_on date, p_planned integer, p_slots jsonb)
returns table (starts_at timestamptz, duration_minutes smallint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_kept integer;
  v_total integer;
  v_started boolean;
  v_same_start boolean;
  v_from_now boolean;
  v_first timestamptz;
  v_from date := p_starts_on;
begin
  perform public.class_schedule_check(p_starts_on, p_planned, p_slots);
  select count(*) filter (where s.status = 'scheduled' and not public.class_session_untouched(s)),
         count(*), coalesce(bool_or(s.starts_at <= now()), false),
         min(s.starts_at) filter (where s.status = 'scheduled' and not public.class_session_untouched(s))
    into v_kept, v_total, v_started, v_first
    from public.class_sessions s where s.class_id = p_class_id;
  v_same_start := p_starts_on is not distinct from (select c.starts_on from public.classes c where c.id = p_class_id);
  if v_started and not v_same_start then
    raise exception 'schedule_started' using errcode = '22023';
  end if;
  if v_first < (p_starts_on::timestamp at time zone 'Asia/Saigon') then
    raise exception 'before_class_start' using errcode = '22023';
  end if;
  if p_planned < v_kept then
    raise exception 'planned_below_held' using errcode = '22023';
  end if;
  -- Only a first schedule or a new start date may fill in past days.
  v_from_now := v_total > 0 and v_same_start;
  if v_from_now then
    v_from := greatest(p_starts_on, (now() at time zone 'Asia/Saigon')::date);
  end if;

  return query
  select t.at, t.minutes
    from generate_series(0, 7 * (p_planned - v_kept + v_total + 2)) i
    cross join lateral (select v_from + i as day) d
    join jsonb_array_elements(p_slots) e on (e ->> 'weekday')::integer = extract(isodow from d.day)
    cross join lateral (select (d.day + (e ->> 'starts_at')::time) at time zone 'Asia/Saigon' as at,
                               (e ->> 'duration_minutes')::smallint as minutes) t
   where (not v_from_now or t.at > now())
     -- A moved, cancelled or past session already used up its scheduled day.
     and not exists (select 1 from public.class_sessions s
                      where s.class_id = p_class_id and not public.class_session_untouched(s)
                        and ((s.source = 'schedule' and (s.original_starts_at at time zone 'Asia/Saigon')::date = d.day)
                             or (s.status = 'scheduled' and s.starts_at = t.at)))
   order by t.at
   limit p_planned - v_kept;
end;
$$;

-- Callers hold the lock on the class row.
create function public.class_sessions_replan(p_class_id uuid, p_starts_on date, p_planned integer, p_slots jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_at timestamptz[];
  v_minutes smallint[];
begin
  select coalesce(array_agg(p.starts_at order by p.starts_at), '{}'), coalesce(array_agg(p.duration_minutes order by p.starts_at), '{}')
    into v_at, v_minutes
    from public.class_sessions_plan(p_class_id, p_starts_on, p_planned, p_slots) p;

  delete from public.class_sessions s
   where s.class_id = p_class_id and public.class_session_untouched(s) and s.starts_at <> all (v_at);
  update public.class_sessions s set duration_minutes = n.minutes
    from unnest(v_at, v_minutes) n (at, minutes)
   where s.class_id = p_class_id and public.class_session_untouched(s) and s.starts_at = n.at and s.duration_minutes <> n.minutes;
  insert into public.class_sessions (class_id, source, original_starts_at, starts_at, duration_minutes)
  select p_class_id, 'schedule', n.at, n.at, n.minutes
    from unnest(v_at, v_minutes) n (at, minutes)
   where not exists (select 1 from public.class_sessions s
                      where s.class_id = p_class_id and s.status = 'scheduled' and s.starts_at = n.at);

  update public.classes c
     set starts_on = p_starts_on, planned_sessions = p_planned,
         ends_on = (select (max(s.starts_at) at time zone 'Asia/Saigon')::date
                      from public.class_sessions s where s.class_id = p_class_id and s.status = 'scheduled')
   where c.id = p_class_id;
end;
$$;

revoke all on function public.class_session_untouched(public.class_sessions) from public, anon, authenticated, service_role;
revoke all on function public.class_schedule_check(date, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.class_sessions_plan(uuid, date, integer, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.class_sessions_replan(uuid, date, integer, jsonb) from public, anon, authenticated, service_role;
