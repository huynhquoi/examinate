create table public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null check (role in ('admin', 'teacher', 'student')),
  is_disabled boolean not null default false,
  created_at  timestamptz not null default now()
);

comment on table public.profiles is
  'Role cua tai khoan Auth. Khong co hang hoac is_disabled = khong co quyen gi. Chi service_role ghi.';

alter table public.profiles enable row level security;

-- Never `grant all`: it includes TRUNCATE, which RLS cannot stop.
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- Every account that exists before roles were introduced is a trusted teacher account, so it becomes admin.
insert into public.profiles (user_id, role)
select id, 'admin' from auth.users;

do $$
begin
  if exists (select 1 from auth.users)
     and not exists (select 1 from public.profiles where role = 'admin' and not is_disabled) then
    raise exception 'user_roles: auth.users co tai khoan nhung khong co admin nao';
  end if;
end $$;

-- security definer: reading profiles as the caller would re-enter the profiles policy.
create function public.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
    from public.profiles p
   where p.user_id = (select auth.uid())
     and not p.is_disabled
$$;

-- coalesce: a missing profile must be false, never NULL.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.app_role() = 'admin', false)
$$;

revoke all on function public.app_role() from public, anon, authenticated, service_role;
revoke all on function public.is_admin() from public, anon, authenticated, service_role;
grant execute on function public.app_role() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

create policy "Doc profile cua minh, admin doc tat ca" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy "GV toan quyen tren de cua minh" on public.exams;
create policy "Admin toan quyen tren de cua minh" on public.exams for all to authenticated
  using      ((select public.is_admin()) and created_by = (select auth.uid()))
  with check ((select public.is_admin()) and created_by = (select auth.uid()));

drop policy "GV toan quyen tren hoc sinh cua minh" on public.students;
create policy "Admin toan quyen tren hoc sinh cua minh" on public.students for all to authenticated
  using      ((select public.is_admin()) and created_by = (select auth.uid()))
  with check ((select public.is_admin()) and created_by = (select auth.uid()));

drop policy "GV doc/them tag" on public.tags;
create policy "Admin doc/them tag" on public.tags for all to authenticated
  using      ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy "GV gan tag cho de cua minh" on public.exam_tags;
create policy "Admin gan tag cho de cua minh" on public.exam_tags for all to authenticated
  using ((select public.is_admin()) and exists (
    select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())
  ))
  with check ((select public.is_admin()) and exists (
    select 1 from public.exams e where e.id = exam_id and e.created_by = (select auth.uid())
  ));
