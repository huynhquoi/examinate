-- One row per account, plus students who were never given one. Both admin RPCs below read it, so their numbers agree.
create function public.admin_people()
returns table (
  user_id      uuid,
  student_id   uuid,
  full_name    text,
  student_code text,
  email        text,
  role         text,
  is_disabled  boolean,
  is_orphan    boolean,
  has_account  boolean,
  class_id     uuid,
  class_name   text,
  class_count  integer,
  created_at   timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, s.id, s.full_name, s.student_code, u.email::text, p.role, coalesce(p.is_disabled, false),
         p.role is null or (p.role <> 'admin' and s.id is null), true,
         c.id, c.name,
         (select count(*) from public.classes own where own.teacher_id = u.id)::integer,
         u.created_at
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.students s on s.user_id = u.id
    left join public.classes c on c.id = s.class_id
   where public.is_admin()
  union all
  select null, s.id, s.full_name, s.student_code, null, 'student', false, false, false, c.id, c.name, 0, s.created_at
    from public.students s
    left join public.classes c on c.id = s.class_id
   where s.user_id is null
     and public.is_admin()
$$;

-- p_role: admin | teacher | student | orphan (an account nobody can use) | no-account | null = all
-- p_sort: name | -name | created | -created, anything else = name
create function public.admin_people_page(
  p_query text, p_role text, p_class_id uuid, p_no_class boolean, p_sort text, p_limit integer, p_offset integer
)
returns table (
  user_id      uuid,
  student_id   uuid,
  full_name    text,
  student_code text,
  email        text,
  role         text,
  is_disabled  boolean,
  is_orphan    boolean,
  has_account  boolean,
  class_id     uuid,
  class_name   text,
  class_count  integer,
  created_at   timestamptz,
  total        bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.student_id, a.full_name, a.student_code, a.email, a.role, a.is_disabled, a.is_orphan,
         a.has_account, a.class_id, a.class_name, a.class_count, a.created_at, count(*) over ()
    from public.admin_people() a
   where (p_role is null
          or (p_role = 'orphan' and a.is_orphan)
          or (p_role = 'no-account' and not a.has_account)
          or (p_role = a.role and not a.is_orphan))
     and (p_class_id is null or a.class_id = p_class_id)
     and (p_no_class is not true or (a.role = 'student' and not a.is_orphan and a.class_id is null))
     and (coalesce(btrim(p_query), '') = ''
          or strpos(lower(a.email), lower(btrim(p_query))) > 0
          or strpos(lower(a.full_name), lower(btrim(p_query))) > 0
          or strpos(lower(a.student_code), lower(btrim(p_query))) > 0)
   order by case when p_sort = 'created' then a.created_at end,
            case when p_sort = '-created' then a.created_at end desc,
            case when p_sort = '-name' then coalesce(a.full_name, a.email) end desc,
            coalesce(a.full_name, a.email),
            coalesce(a.student_id, a.user_id)
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Attempts made by teachers and the admin on their own practice rows are left out of every number.
-- Exams: only the caller's own, the same rows RLS lets /admin/exams list.
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'counts', jsonb_build_object(
      'exams', (select count(*) from public.exams e where e.created_by = (select auth.uid())),
      'hiddenExams', (
        select count(*) from public.exams e where e.created_by = (select auth.uid()) and e.is_disabled),
      'students', (select count(*) from public.admin_people() a where a.role = 'student' and not a.is_orphan),
      'classes', (select count(*) from public.classes),
      'submissions7d', (
        select count(*)
          from public.practice_attempts pa
          join public.students s on s.id = pa.student_id
         where pa.submitted_at >= now() - interval '7 days'
           and not public.is_staff_student(s.user_id))
    ),
    'todo', (
      select jsonb_build_object(
        'studentsNoClass', count(*) filter (where a.role = 'student' and not a.is_orphan and a.class_id is null),
        'studentsNoAccount', count(*) filter (where not a.has_account),
        'orphanAccounts', count(*) filter (where a.is_orphan))
        from public.admin_people() a
    ),
    'recent', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'kind', r.kind, 'studentId', r.student_id, 'studentName', r.full_name,
               'examTitle', r.title, 'correct', r.correct, 'total', r.total, 'score', r.score,
               'submittedAt', r.submitted_at) order by r.submitted_at desc, r.id), '[]'::jsonb)
        from (
          select x.*, s.full_name, e.title
            from (
              select pa.id, pa.scope as kind, pa.student_id, pa.exam_id, pa.raw_correct as correct,
                     pa.raw_total as total, pa.total_score::integer as score, pa.submitted_at
                from public.practice_attempts pa
               where pa.submitted_at is not null
              union all
              select da.id, 'dictation', da.student_id, da.exam_id, da.correct_count, da.blanks_total, null,
                     da.submitted_at
                from public.dictation_attempts da
            ) x
            join public.students s on s.id = x.student_id
            join public.exams e on e.id = x.exam_id
           where not public.is_staff_student(s.user_id)
           order by x.submitted_at desc, x.id
           limit 10
        ) r
    )
  );
end
$$;

revoke all on function public.admin_people() from public, anon, authenticated, service_role;
revoke all on function public.admin_people_page(text, text, uuid, boolean, text, integer, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.admin_overview() from public, anon, authenticated, service_role;
grant execute on function public.admin_people_page(text, text, uuid, boolean, text, integer, integer) to authenticated;
grant execute on function public.admin_overview() to authenticated;
