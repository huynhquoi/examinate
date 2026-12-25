create table public.classes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 200),
  teacher_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create unique index classes_teacher_name_key on public.classes (teacher_id, lower(btrim(name)));

alter table public.classes enable row level security;
revoke all on public.classes from anon, authenticated;
-- No grant on teacher_id: a client can neither pick nor change the owner of a class.
grant select, delete on public.classes to authenticated;
grant insert (name), update (name) on public.classes to authenticated;
grant select, insert, update, delete on public.classes to service_role;

create policy "Admin hoac giao vien cua lop" on public.classes for all to authenticated
  using ((select public.is_admin()) or ((select public.app_role()) = 'teacher' and teacher_id = (select auth.uid())))
  with check ((select public.is_admin()) or ((select public.app_role()) = 'teacher' and teacher_id = (select auth.uid())));

alter table public.students
  add column class_id uuid references public.classes (id) on delete restrict;
create index students_class_id_idx on public.students (class_id);

comment on column public.students.class_id is
  'NULL = chua xep lop: chi admin thay. Hang luyen tap cua giao vien/admin luon NULL.';

insert into public.classes (name, teacher_id)
select min(left(btrim(s.class_label), 200)), s.created_by
  from public.students s
 where btrim(s.class_label) <> '' and not public.is_staff_student(s.user_id)
 group by s.created_by, lower(btrim(left(btrim(s.class_label), 200)));

update public.students s
   set class_id = c.id
  from public.classes c
 where c.teacher_id = s.created_by
   and lower(btrim(c.name)) = lower(btrim(left(btrim(s.class_label), 200)))
   and not public.is_staff_student(s.user_id);

-- The one rule for "may this caller see this student", shared by RLS, the RPCs and the functions.
create function public.can_view_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (public.app_role() is not distinct from 'teacher' and exists (
            select 1 from public.students s
              join public.classes c on c.id = s.class_id
             where s.id = p_student_id and c.teacher_id = (select auth.uid())))
$$;

revoke all on function public.can_view_student(uuid) from public, anon, authenticated, service_role;
grant execute on function public.can_view_student(uuid) to authenticated;

drop policy "Admin doc hoc sinh cua minh" on public.students;
create policy "Admin hoac giao vien cua lop doc hoc vien" on public.students for select to authenticated
  using (public.can_view_student(id));

-- class_label stays in the result until phase 6, for the frontend that is live during the deploy.
drop function public.admin_list_students();
create function public.admin_list_students()
returns table (
  id           uuid,
  full_name    text,
  student_code text,
  class_label  text,
  email        text,
  created_at   timestamptz,
  class_id     uuid,
  class_name   text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.full_name, s.student_code, s.class_label, u.email::text, s.created_at, c.id, c.name
    from public.students s
    left join auth.users u on u.id = s.user_id
    left join public.classes c on c.id = s.class_id
   where public.is_admin()
     and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id
$$;

revoke all on function public.admin_list_students() from public, anon, authenticated, service_role;
grant execute on function public.admin_list_students() to authenticated;

create function public.class_progress(p_class_id uuid)
returns table (
  student_id         uuid,
  full_name          text,
  student_code       text,
  email              text,
  last_activity_at   timestamptz,
  full_tests         integer,
  best_total         integer,
  latest_total       integer,
  part_attempts      integer,
  dictation_attempts integer,
  study_answered     integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or (public.app_role() is not distinct from 'teacher' and exists (
            select 1 from public.classes c where c.id = p_class_id and c.teacher_id = (select auth.uid())))) then
    raise exception 'class not found or not yours' using errcode = '42501';
  end if;

  return query
  with members as (
    select s.id, s.full_name, s.student_code, u.email::text as email
      from public.students s
      left join auth.users u on u.id = s.user_id
     where s.class_id = p_class_id
  ), practice as (
    select pa.student_id,
           max(coalesce(pa.submitted_at, pa.started_at)) as last_at,
           count(*) filter (where pa.scope = 'full' and pa.submitted_at is not null)::integer as full_tests,
           max(pa.total_score)::integer as best_total,
           (array_agg(pa.total_score order by pa.submitted_at desc)
              filter (where pa.scope = 'full' and pa.submitted_at is not null))[1]::integer as latest_total,
           count(*) filter (where pa.scope = 'part' and pa.submitted_at is not null)::integer as part_attempts
      from public.practice_attempts pa
     where pa.student_id in (select m.id from members m)
     group by pa.student_id
  ), dictation as (
    select da.student_id, max(da.submitted_at) as last_at, count(*)::integer as attempts
      from public.dictation_attempts da
     where da.student_id in (select m.id from members m)
     group by da.student_id
  ), study as (
    select sa.student_id, max(sa.answered_at) as last_at, count(*)::integer as answered
      from public.study_answers sa
     where sa.student_id in (select m.id from members m)
     group by sa.student_id
  ), vocab as (
    select ve.student_id, max(ve.reviewed_at) as last_at
      from public.vocab_review_events ve
     where ve.student_id in (select m.id from members m)
     group by ve.student_id
  )
  select m.id, m.full_name, m.student_code, m.email,
         greatest(p.last_at, d.last_at, st.last_at, v.last_at),
         coalesce(p.full_tests, 0), p.best_total, p.latest_total, coalesce(p.part_attempts, 0),
         coalesce(d.attempts, 0), coalesce(st.answered, 0)
    from members m
    left join practice p on p.student_id = m.id
    left join dictation d on d.student_id = m.id
    left join study st on st.student_id = m.id
    left join vocab v on v.student_id = m.id
   order by 5 desc nulls last, m.full_name, m.id;
end;
$$;

revoke all on function public.class_progress(uuid) from public, anon, authenticated, service_role;
grant execute on function public.class_progress(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.practice_history_page(p_student_id uuid, p_exam_id uuid, p_limit integer, p_offset integer)
 RETURNS TABLE(attempt_id uuid, exam_id uuid, exam_title text, scope text, parts integer[], started_at timestamp with time zone, submitted_at timestamp with time zone, raw_correct integer, raw_total integer, total_score smallint, duration_seconds integer, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_view_student(p_student_id) then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select pa.id, pa.exam_id, e.title, pa.scope, pa.parts,
         pa.started_at, pa.submitted_at, pa.raw_correct, pa.raw_total, pa.total_score,
         pa.duration_seconds,
         count(*) over ()::bigint as total_count
  from public.practice_attempts pa
  join public.exams e on e.id = pa.exam_id
  where pa.student_id = p_student_id
    and (p_exam_id is null or pa.exam_id = p_exam_id)
  order by pa.submitted_at desc nulls last, pa.started_at desc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_student_exams(p_student_id uuid)
 RETURNS TABLE(exam_id uuid, exam_title text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_view_student(p_student_id) then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select distinct pa.exam_id, e.title
  from public.practice_attempts pa
  join public.exams e on e.id = pa.exam_id
  where pa.student_id = p_student_id
  order by e.title;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dictation_history_page(p_student_id uuid, p_limit integer, p_offset integer)
 RETURNS TABLE(attempt_id uuid, exam_id uuid, exam_title text, part smallint, order_index integer, correct_count integer, blanks_total integer, duration_seconds integer, submitted_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_view_student(p_student_id) then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select da.id, da.exam_id, e.title, g.part, g.order_index,
         da.correct_count, da.blanks_total, da.duration_seconds, da.submitted_at,
         count(*) over ()::bigint as total_count
  from public.dictation_attempts da
  join public.exams e on e.id = da.exam_id
  join public.question_groups g on g.id = da.group_id
  where da.student_id = p_student_id
  order by da.submitted_at desc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_weak_questions(p_student_id uuid, p_exam_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(question_no smallint, part smallint, times_answered integer, times_wrong integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_view_student(p_student_id) then
    raise exception 'student not found or not yours'
      using errcode = '42501';
  end if;

  -- CHI dem tren luot da nop. Output KHONG co question_text/correct_answer/
  -- explanation — so lan sai khong noi ra dap an la gi (cung ly do exam_question_stats).
  return query
  select q.question_no, q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  where att.student_id = p_student_id
    and att.submitted_at is not null
    and (p_exam_id is null or att.exam_id = p_exam_id)
  group by q.question_no, q.part
  order by times_wrong desc, q.question_no;
end;
$function$;

-- Owning an exam is not enough: a demoted or disabled admin must stop seeing its numbers.
CREATE OR REPLACE FUNCTION public.practice_exam_summary(p_exam_id uuid)
 RETURNS TABLE(total_attempts integer, submitted_attempts integer, distinct_students integer, full_attempts integer, avg_total_score numeric, avg_raw_percent numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and e.created_by = (select auth.uid())
  ) into v_owned;

  if not (v_owned and public.is_admin()) then
    raise exception 'exam not found or not yours'
      using errcode = '42501';
  end if;

  return query
  select
    count(*)::integer as total_attempts,
    count(*) filter (where pa.submitted_at is not null)::integer as submitted_attempts,
    count(distinct pa.student_id)::integer as distinct_students,
    count(*) filter (where pa.scope = 'full' and pa.submitted_at is not null)::integer
      as full_attempts,
    avg(pa.total_score) filter (where pa.scope = 'full' and pa.submitted_at is not null)
      as avg_total_score,
    -- Trọng số theo tổng số câu — KHÔNG avg() của tỷ lệ từng lượt (xem chú thích đầu file).
    (sum(pa.raw_correct) filter (where pa.submitted_at is not null))::numeric
      / nullif(sum(pa.raw_total) filter (where pa.submitted_at is not null), 0)
      as avg_raw_percent
  from public.practice_attempts pa
  where pa.exam_id = p_exam_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_exam_weak_questions(p_exam_id uuid)
 RETURNS TABLE(question_no smallint, part smallint, times_answered integer, times_wrong integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owned boolean;
begin
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and e.created_by = (select auth.uid())
  ) into v_owned;

  if not (v_owned and public.is_admin()) then
    raise exception 'exam not found or not yours'
      using errcode = '42501';
  end if;

  -- CHI dem tren luot da nop. Output KHONG co question_text/correct_answer/
  -- explanation — so lan sai khong noi ra dap an la gi.
  return query
  select q.question_no, q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  where att.exam_id = p_exam_id
    and att.submitted_at is not null
  group by q.question_no, q.part
  order by times_wrong desc, q.question_no;
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_dashboard_overview()
 RETURNS TABLE(exam_id uuid, exam_title text, is_disabled boolean, total_attempts integer, submitted_attempts integer, distinct_students integer, avg_total_score numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Luoi an toan phu: gate that van la `where e.created_by = (select auth.uid())`
  -- ben duoi. Assert nay khong thay the menh de WHERE (van phai giu), nhung chan
  -- duoc ca service_role/JWT rong goi nham, va la tin hieu dau tien neu boi canh
  -- goi ham sai han.
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Left join de de chua ai luyen van hien voi so 0 — GV can thay "da bat ma chua
  -- ai luyen" la thong tin that, khong phai rac bi loc mat.
  return query
  select e.id as exam_id,
         e.title as exam_title,
         e.is_disabled,
         count(pa.id)::integer as total_attempts,
         count(pa.id) filter (where pa.submitted_at is not null)::integer
           as submitted_attempts,
         count(distinct pa.student_id)::integer as distinct_students,
         avg(pa.total_score) filter (where pa.scope = 'full' and pa.submitted_at is not null)
           as avg_total_score
  from public.exams e
  left join public.practice_attempts pa on pa.exam_id = e.id
  where e.created_by = (select auth.uid()) and (select public.is_admin())
  group by e.id, e.title, e.is_disabled
  order by e.created_at desc;
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_top_wrong_questions(p_limit integer DEFAULT 10)
 RETURNS TABLE(exam_id uuid, exam_title text, question_no smallint, part smallint, times_answered integer, times_wrong integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_limit integer;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Clamp phia server — khong tin so client gui.
  v_limit := least(greatest(p_limit, 1), 100);

  return query
  select att.exam_id,
         e.title as exam_title,
         q.question_no,
         q.part,
         count(*)::integer as times_answered,
         count(*) filter (where not pa.is_correct)::integer as times_wrong
  from public.practice_answers pa
  join public.practice_attempts att on att.id = pa.attempt_id
  join public.questions q on q.id = pa.question_id
  join public.exams e on e.id = att.exam_id
  where e.created_by = (select auth.uid()) and (select public.is_admin())
    and att.submitted_at is not null
  -- Gop thieu exam_id la tron "cau 101 de A" voi "cau 101 de B" (question_no co
  -- dinh theo cau truc TOEIC, lap lai o MOI de).
  group by att.exam_id, e.title, q.question_no, q.part
  order by times_wrong desc, e.title, q.question_no
  limit v_limit;
end;
$function$;
