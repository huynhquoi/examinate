alter table public.students
  add column user_id uuid unique references auth.users (id) on delete set null;

comment on column public.students.user_id is
  'Tai khoan Auth cua hoc vien. NULL = chua cap tai khoan. Chi function manage-users ghi.';

-- Staff practise too, so each admin/teacher account owns one students row.
insert into public.students (full_name, created_by, user_id)
select coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)), u.id, u.id
  from public.profiles p
  join auth.users u on u.id = p.user_id
 where p.role in ('admin', 'teacher');

-- A client that can write user_id could point a student's history at another account.
revoke insert, update, delete on public.students from authenticated;

drop policy "Admin toan quyen tren hoc sinh cua minh" on public.students;
create policy "Admin doc hoc sinh cua minh" on public.students for select to authenticated
  using ((select public.is_admin()) and created_by = (select auth.uid()));

create function public.is_staff_student(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.user_id = p_user_id and p.role <> 'student'
  )
$$;

revoke all on function public.is_staff_student(uuid) from public, anon, authenticated, service_role;

create function public.admin_list_students()
returns table (
  id           uuid,
  full_name    text,
  student_code text,
  class_label  text,
  email        text,
  created_at   timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.full_name, s.student_code, s.class_label, u.email::text, s.created_at
    from public.students s
    left join auth.users u on u.id = s.user_id
   where public.is_admin()
     and s.created_by = (select auth.uid())
     and not public.is_staff_student(s.user_id)
   order by s.full_name, s.id
$$;

revoke all on function public.admin_list_students() from public, anon, authenticated, service_role;
grant execute on function public.admin_list_students() to authenticated;

-- Changing a mistyped email must also lock out whoever already signed in with the old one:
-- a linked Google identity is matched by its own id, not by the account's current email.
-- A trigger keeps this in the same transaction as the email change.
create function public.revoke_logins_on_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.identities where user_id = new.id and provider <> 'email';
  delete from auth.sessions where user_id = new.id;
  return null;
end;
$$;

revoke all on function public.revoke_logins_on_email_change() from public, anon, authenticated, service_role;

create trigger revoke_logins_on_email_change
  after update of email on auth.users
  for each row
  when (old.email is not null and old.email is distinct from new.email)
  execute function public.revoke_logins_on_email_change();

create or replace function public.practice_identify(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm    text;
  v_ids     uuid[];
  v_student public.students%rowtype;
  v_token   uuid;
begin
  v_norm := public.normalize_student_name(p_name);

  if v_norm = '' then
    raise exception 'NAME_NOT_IN_ROSTER: name is empty after normalisation'
      using errcode = 'P0002';
  end if;

  -- array_agg, not select into: into silently keeps the first of several matches.
  select array_agg(s.id) into v_ids
    from public.students s
   where public.normalize_student_name(s.full_name) = v_norm
     and not public.is_staff_student(s.user_id);

  if v_ids is null then
    raise exception 'NAME_NOT_IN_ROSTER: no student in roster matches this name'
      using errcode = 'P0002';
  end if;

  if array_length(v_ids, 1) > 1 then
    raise exception 'NAME_AMBIGUOUS: % students share this normalised name',
      array_length(v_ids, 1)
      using errcode = 'P0002';
  end if;

  select * into v_student from public.students where id = v_ids[1];

  insert into public.practice_identity_tokens (student_id)
  values (v_student.id)
  on conflict (student_id) do update set last_seen_at = now()
  returning token into v_token;

  return jsonb_build_object(
    'token', v_token,
    'studentId', v_student.id,
    'fullName', v_student.full_name
  );
end;
$$;

-- Auth's admin API answers a duplicate email on update with a bare 500, so check first.
create function public.account_email_taken(p_email text, p_except uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where lower(u.email) = lower(p_email) and u.id <> p_except)
$$;

revoke all on function public.account_email_taken(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.account_email_taken(text, uuid) to service_role;
