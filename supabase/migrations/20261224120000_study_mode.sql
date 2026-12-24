-- Study ("Luyen tap") mode: per-question answers across sessions, per-session snapshots, append-only check log.
-- Study never touches practice_attempts / practice_answers, so it stays out of part stats, best score and teacher pages.

create table public.study_sessions (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students (id) on delete cascade,
  -- restrict: history follows the exam, like practice_attempts / dictation_attempts (delete-exam counts these rows).
  exam_id          uuid not null references public.exams (id) on delete restrict,
  parts            integer[] not null check (cardinality(parts) > 0 and parts <@ array[1, 2, 3, 4, 5, 6, 7]),
  total_count      integer not null check (total_count >= 0),
  done_count       integer not null check (done_count >= 0),
  correct_count    integer not null check (correct_count >= 0),
  created_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  closed_at        timestamptz
);

comment on table public.study_sessions is
  'Phien Luyen tap (em, de, parts): snapshot done/correct/total cho lich su; dong khi Lam lai tu dau.';

create unique index study_sessions_open_unique
  on public.study_sessions (student_id, exam_id, parts)
  where closed_at is null;
create index study_sessions_student_activity_idx
  on public.study_sessions (student_id, last_activity_at desc);

create table public.study_answers (
  student_id  uuid not null references public.students (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected    text not null check (selected in ('A', 'B', 'C', 'D')),
  is_correct  boolean not null,
  answered_at timestamptz not null default now(),
  primary key (student_id, question_id)
);

comment on table public.study_answers is
  'Cau da lam o Luyen tap, theo CAU xuyen phien (upsert). Chi co cau da tra loi.';

create table public.study_checks (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.students (id) on delete cascade,
  session_id     uuid not null references public.study_sessions (id) on delete cascade,
  exam_id        uuid not null references public.exams (id) on delete restrict,
  group_id       uuid not null references public.question_groups (id) on delete cascade,
  part           smallint not null check (part between 1 and 7),
  question_count integer not null check (question_count > 0),
  correct_count  integer not null check (correct_count >= 0),
  seconds        integer not null check (seconds between 0 and 900),
  checked_at     timestamptz not null default now()
);

comment on table public.study_checks is
  'Nhat ky append-only moi lan Kiem tra mot nhom (khong xoa khi Lam lai); nguon cho tien do/streak/thoi gian hoc.';

create index study_checks_student_checked_idx on public.study_checks (student_id, checked_at);

alter table public.study_sessions enable row level security;
alter table public.study_answers enable row level security;
alter table public.study_checks enable row level security;
grant select, insert, update, delete on public.study_sessions to service_role;
grant select, insert, update, delete on public.study_answers to service_role;
grant select, insert, update, delete on public.study_checks to service_role;

-- Internal helper: recompute snapshots of every OPEN session of (student, exam) from study_answers.
create or replace function public.study_recount_sessions(p_student_id uuid, p_exam_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.study_sessions s
     set (total_count, done_count, correct_count) = (
       select count(*), count(sa.question_id), count(sa.question_id) filter (where sa.is_correct)
         from public.questions q
         left join public.study_answers sa
           on sa.question_id = q.id and sa.student_id = s.student_id
        where q.exam_id = s.exam_id and q.part = any (s.parts)
     )
   where s.student_id = p_student_id and s.exam_id = p_exam_id and s.closed_at is null;
$$;

revoke all on function public.study_recount_sessions(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function public.study_start_session(p_student_id uuid, p_exam_id uuid, p_parts integer[])
returns table (session_id uuid, total integer, done integer, all_done boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_disabled boolean;
  v_parts    integer[];
  v_total    integer;
  v_done     integer;
  v_session  uuid;
begin
  select e.is_disabled into v_disabled from public.exams e where e.id = p_exam_id;
  if not found or v_disabled then
    raise exception 'PRACTICE_CLOSED: exam not found or disabled' using errcode = 'P0002';
  end if;

  select array_agg(distinct p order by p) into v_parts from unnest(p_parts) as p;
  if v_parts is null or not (v_parts <@ array[1, 2, 3, 4, 5, 6, 7]) then
    raise exception 'BAD_SCOPE: parts must be 1..7' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from unnest(v_parts) as up(part)
     where not exists (select 1 from public.questions q where q.exam_id = p_exam_id and q.part = up.part)
  ) then
    raise exception 'BAD_SCOPE: exam has no questions in a requested part' using errcode = 'P0002';
  end if;

  select count(*)::integer, count(sa.question_id)::integer into v_total, v_done
    from public.questions q
    left join public.study_answers sa on sa.question_id = q.id and sa.student_id = p_student_id
   where q.exam_id = p_exam_id and q.part = any (v_parts);

  if v_done >= v_total then
    return query select null::uuid, v_total, v_done, true;
    return;
  end if;

  insert into public.study_sessions (student_id, exam_id, parts, total_count, done_count, correct_count)
  values (p_student_id, p_exam_id, v_parts, v_total, v_done, 0)
  on conflict (student_id, exam_id, parts) where closed_at is null
  do update set last_activity_at = now()
  returning id into v_session;

  perform public.study_recount_sessions(p_student_id, p_exam_id);
  return query select v_session, v_total, v_done, false;
end;
$$;

create or replace function public.study_check_group(
  p_student_id uuid,
  p_session_id uuid,
  p_group_id   uuid,
  p_answers    jsonb,
  p_seconds    integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session    public.study_sessions%rowtype;
  v_part       integer;
  v_transcript text;
  v_qcount     integer;
  v_bad        integer;
  v_correct    integer;
  v_result     jsonb;
begin
  select * into v_session from public.study_sessions s
   where s.id = p_session_id and s.student_id = p_student_id and s.closed_at is null;
  if not found then
    raise exception 'BAD_SCOPE: session not found or closed' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.exams e where e.id = v_session.exam_id and not e.is_disabled) then
    raise exception 'PRACTICE_CLOSED: exam disabled' using errcode = 'P0002';
  end if;

  select g.part, g.transcript into v_part, v_transcript
    from public.question_groups g where g.id = p_group_id and g.exam_id = v_session.exam_id;
  if not found or not (v_part = any (v_session.parts)) then
    raise exception 'BAD_SCOPE: group not in this session' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'BAD_SCOPE: answers must be an object' using errcode = 'P0002';
  end if;

  select count(*)::integer into v_qcount from public.questions q where q.group_id = p_group_id;

  -- Keys must be questions of THIS group and values valid options for the part (Part 2 has A-C only).
  select count(*)::integer into v_bad
    from jsonb_each(p_answers) a
    left join public.questions q on q.id::text = a.key and q.group_id = p_group_id
   where q.id is null
      or jsonb_typeof(a.value) <> 'string'
      or (a.value #>> '{}') <> all (case when q.part = 2 then array['A', 'B', 'C'] else array['A', 'B', 'C', 'D'] end);

  -- Equal counts + every key valid = the key set is EXACTLY the group's questions.
  if v_qcount = 0 or v_bad > 0 or (select count(*) from jsonb_object_keys(p_answers)) <> v_qcount then
    raise exception 'BAD_SCOPE: answers must cover exactly the questions of the group' using errcode = 'P0002';
  end if;

  insert into public.study_answers (student_id, question_id, selected, is_correct, answered_at)
  select p_student_id, q.id, a.value #>> '{}', (a.value #>> '{}') = q.correct_answer, now()
    from public.questions q
    join jsonb_each(p_answers) a on a.key = q.id::text
   where q.group_id = p_group_id
  on conflict (student_id, question_id)
  do update set selected = excluded.selected, is_correct = excluded.is_correct, answered_at = excluded.answered_at;

  select count(*)::integer into v_correct
    from public.study_answers sa join public.questions q on q.id = sa.question_id
   where sa.student_id = p_student_id and q.group_id = p_group_id and sa.is_correct;

  insert into public.study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds)
  values (p_student_id, p_session_id, v_session.exam_id, p_group_id, v_part, v_qcount, v_correct,
          greatest(0, least(900, coalesce(p_seconds, 0))));

  perform public.study_recount_sessions(p_student_id, v_session.exam_id);

  select jsonb_build_object(
           'questions', coalesce(jsonb_agg(jsonb_build_object(
             'id', q.id, 'selected', sa.selected, 'is_correct', sa.is_correct,
             'correct_answer', q.correct_answer, 'explanation', q.explanation
           ) order by q.question_no), '[]'::jsonb),
           'transcript', v_transcript
         )
    into v_result
    from public.questions q
    join public.study_answers sa on sa.question_id = q.id and sa.student_id = p_student_id
   where q.group_id = p_group_id;

  return v_result || (
    select jsonb_build_object('session', jsonb_build_object(
             'done', s.done_count, 'total', s.total_count, 'correct', s.correct_count))
      from public.study_sessions s where s.id = p_session_id
  );
end;
$$;

create or replace function public.study_progress(p_student_id uuid, p_exam_id uuid)
returns table (part integer, done integer, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.part::integer, count(sa.question_id)::integer, count(*)::integer
    from public.questions q
    left join public.study_answers sa on sa.question_id = q.id and sa.student_id = p_student_id
   where q.exam_id = p_exam_id
   group by q.part
   order by q.part;
$$;

create or replace function public.study_reset_parts(p_student_id uuid, p_exam_id uuid, p_parts integer[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts   integer[];
  v_deleted integer;
begin
  select array_agg(distinct p order by p) into v_parts from unnest(p_parts) as p;
  if v_parts is null or not (v_parts <@ array[1, 2, 3, 4, 5, 6, 7]) then
    raise exception 'BAD_SCOPE: parts must be 1..7' using errcode = 'P0002';
  end if;

  delete from public.study_answers sa
   using public.questions q
   where sa.question_id = q.id and sa.student_id = p_student_id
     and q.exam_id = p_exam_id and q.part = any (v_parts);
  get diagnostics v_deleted = row_count;

  -- Closed sessions keep their snapshot (history); study_checks is never touched.
  update public.study_sessions s set closed_at = now()
   where s.student_id = p_student_id and s.exam_id = p_exam_id and s.closed_at is null and s.parts && v_parts;

  return v_deleted;
end;
$$;

-- Wrong = latest answer per question (submitted practice or study) that differs from the CURRENT correct_answer.
create or replace function public.student_wrong_questions(p_student_id uuid, p_exam_id uuid)
returns table (question_id uuid, selected text, answered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (u.question_id) u.question_id, u.selected, u.at
      from (
        select pa.question_id, pa.selected, a.submitted_at as at
          from public.practice_answers pa
          join public.practice_attempts a on a.id = pa.attempt_id
         where a.student_id = p_student_id and a.exam_id = p_exam_id and a.submitted_at is not null
        union all
        select sa.question_id, sa.selected, sa.answered_at
          from public.study_answers sa
          join public.questions sq on sq.id = sa.question_id
         where sa.student_id = p_student_id and sq.exam_id = p_exam_id
      ) u
     order by u.question_id, u.at desc
  )
  select l.question_id, l.selected, l.at
    from latest l
    join public.questions q on q.id = l.question_id
   where l.selected <> q.correct_answer
   order by q.question_no;
$$;

create or replace function public.vocab_exam_counts(p_student_id uuid)
returns table (exam_id uuid, card_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.exam_id, count(*)::integer
    from public.vocab_cards c
   where c.student_id = p_student_id and c.exam_id is not null
   group by c.exam_id;
$$;

revoke all on function public.study_start_session(uuid, uuid, integer[]) from public, anon, authenticated;
revoke all on function public.study_check_group(uuid, uuid, uuid, jsonb, integer) from public, anon, authenticated;
revoke all on function public.study_progress(uuid, uuid) from public, anon, authenticated;
revoke all on function public.study_reset_parts(uuid, uuid, integer[]) from public, anon, authenticated;
revoke all on function public.student_wrong_questions(uuid, uuid) from public, anon, authenticated;
revoke all on function public.vocab_exam_counts(uuid) from public, anon, authenticated;
grant execute on function public.study_start_session(uuid, uuid, integer[]) to service_role;
grant execute on function public.study_check_group(uuid, uuid, uuid, jsonb, integer) to service_role;
grant execute on function public.study_progress(uuid, uuid) to service_role;
grant execute on function public.study_reset_parts(uuid, uuid, integer[]) to service_role;
grant execute on function public.student_wrong_questions(uuid, uuid) to service_role;
grant execute on function public.vocab_exam_counts(uuid) to service_role;
