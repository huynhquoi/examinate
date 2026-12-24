-- Classes replaced the free-text label in 20261228090000.
drop function public.admin_list_students();
alter table public.students drop column class_label;

create function public.admin_list_students()
returns table (
  id           uuid,
  full_name    text,
  student_code text,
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
  select s.id, s.full_name, s.student_code, u.email::text, s.created_at, c.id, c.name
    from public.students s
    left join auth.users u on u.id = s.user_id
    left join public.classes c on c.id = s.class_id
   where public.is_admin()
     and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id
$$;

revoke all on function public.admin_list_students() from public, anon, authenticated, service_role;
grant execute on function public.admin_list_students() to authenticated;

-- p_role: admin | teacher | student | staff (admin + teacher) | orphan (an account nobody can use) | null = all
create function public.admin_list_users(p_query text, p_role text, p_limit integer, p_offset integer)
returns table (
  user_id     uuid,
  email       text,
  full_name   text,
  role        text,
  is_disabled boolean,
  is_orphan   boolean,
  class_name  text,
  class_count integer,
  created_at  timestamptz,
  total       bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with accounts as (
    select u.id, u.email::text as email, s.full_name, p.role, coalesce(p.is_disabled, false) as is_disabled,
           p.role is null or (p.role <> 'admin' and s.id is null) as is_orphan,
           c.name as class_name,
           (select count(*) from public.classes own where own.teacher_id = u.id)::integer as class_count,
           u.created_at
      from auth.users u
      left join public.profiles p on p.user_id = u.id
      left join public.students s on s.user_id = u.id
      left join public.classes c on c.id = s.class_id
     where public.is_admin()
  )
  select a.id, a.email, a.full_name, a.role, a.is_disabled, a.is_orphan, a.class_name, a.class_count, a.created_at,
         count(*) over ()
    from accounts a
   where (p_role is null
          or (p_role = 'orphan' and a.is_orphan)
          or (p_role = 'staff' and a.role in ('admin', 'teacher') and not a.is_orphan)
          or (p_role = a.role and not a.is_orphan))
     and (coalesce(btrim(p_query), '') = ''
          or strpos(lower(a.email), lower(btrim(p_query))) > 0
          or strpos(lower(a.full_name), lower(btrim(p_query))) > 0)
   order by coalesce(a.full_name, a.email), a.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

revoke all on function public.admin_list_users(text, text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_users(text, text, integer, integer) to authenticated;
