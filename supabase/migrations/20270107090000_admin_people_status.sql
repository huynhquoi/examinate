-- Replaces admin_people_page for the app: status is its own filter. The old function stays for a web build that still calls it.
-- p_role: admin | teacher | student | null = all. Orphans (accounts nobody can use) carry no usable role, so only "all" lists them.
-- p_status: orphan | disabled | no-account | active | null = all
-- p_sort: name | -name | created | -created, anything else = name
create function public.admin_people_list(
  p_query text, p_role text, p_status text, p_class_id uuid, p_no_class boolean, p_sort text,
  p_limit integer, p_offset integer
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
  status       text,
  total        bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.student_id, a.full_name, a.student_code, a.email, a.role, a.is_disabled, a.is_orphan,
         a.has_account, a.class_id, a.class_name, a.class_count, a.created_at, a.status, count(*) over ()
    from (
      select p.*,
             case when p.is_orphan then 'orphan'
                  when p.is_disabled then 'disabled'
                  when not p.has_account then 'no-account'
                  else 'active' end as status
        from public.admin_people() p
    ) a
   where (p_role is null or (p_role = a.role and not a.is_orphan))
     and (p_status is null or p_status = a.status)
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
   limit least(greatest(coalesce(p_limit, 20), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Same four formulas as admin_overview(), so the chips and the overview page never disagree. Not an admin = no row.
create function public.admin_people_counts()
returns table (students bigint, students_no_class bigint, students_no_account bigint, orphan_accounts bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where a.role = 'student' and not a.is_orphan),
         count(*) filter (where a.role = 'student' and not a.is_orphan and a.class_id is null),
         count(*) filter (where not a.has_account),
         count(*) filter (where a.is_orphan)
    from public.admin_people() a
  having public.is_admin()
$$;

revoke all on function public.admin_people_list(text, text, text, uuid, boolean, text, integer, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.admin_people_counts() from public, anon, authenticated, service_role;
grant execute on function public.admin_people_list(text, text, text, uuid, boolean, text, integer, integer) to authenticated;
grant execute on function public.admin_people_counts() to authenticated;
