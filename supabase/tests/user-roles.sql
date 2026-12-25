\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare
  actual text;
  msg    text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — policy KHÔNG chặn]', false);
  exception when others then
    actual := sqlstate;
    msg    := sqlerrm;
    if left(actual, length(expected_sqlstate)) = expected_sqlstate then
      insert into _r values (label, true);
    else
      insert into _r values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg),
        false);
    end if;
  end;
end $f$ language plpgsql;

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  begin execute sql; insert into _r values (label, true);
  exception when others then insert into _r values (label || ' [' || sqlerrm || ']', false); end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now()
from (values
  ('c0000000-0000-4000-8000-0000000000a1'::uuid, 'admin-roletest@test.local'),
  ('c0000000-0000-4000-8000-0000000000a2'::uuid, 'teacher-roletest@test.local'),
  ('c0000000-0000-4000-8000-0000000000a3'::uuid, 'student-roletest@test.local'),
  ('c0000000-0000-4000-8000-0000000000a4'::uuid, 'none-roletest@test.local'),
  ('c0000000-0000-4000-8000-0000000000a5'::uuid, 'disabled-roletest@test.local')
) as u(id, email);

insert into profiles (user_id, role, is_disabled) values
  ('c0000000-0000-4000-8000-0000000000a1', 'admin', false),
  ('c0000000-0000-4000-8000-0000000000a2', 'teacher', false),
  ('c0000000-0000-4000-8000-0000000000a3', 'student', false),
  ('c0000000-0000-4000-8000-0000000000a5', 'admin', true);

select pg_temp.want_error($$
  insert into profiles (user_id, role) values ('c0000000-0000-4000-8000-0000000000a4', 'superuser')
$$, 'role ngoài 3 giá trị bị CHECK chặn', '23514');

select pg_temp.want(
  not has_function_privilege('anon', 'public.app_role()', 'execute')
  and not has_function_privilege('anon', 'public.is_admin()', 'execute'),
  'anon KHÔNG execute được app_role/is_admin');

\o /dev/null

set local role authenticated;

set local "request.jwt.claims" = '{"sub":"c0000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select pg_temp.want(app_role() = 'admin', 'admin: app_role() = admin');
select pg_temp.want(is_admin() is true, 'admin: is_admin() is true');
select pg_temp.want((select count(*) from profiles) >= 4, 'admin: thấy profile của mọi người');
select pg_temp.want_error($$ update profiles set role = 'admin' where user_id = 'c0000000-0000-4000-8000-0000000000a1' $$,
  'admin: KHÔNG tự đổi được role', '42501');
select pg_temp.want_ok($$ insert into exams (title, created_by) values ('[ROLE] de', 'c0000000-0000-4000-8000-0000000000a1') $$,
  'admin: INSERT exams được');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('[ROLE] hs', 'c0000000-0000-4000-8000-0000000000a1') $$,
  'admin: INSERT students bị chặn, chỉ function ghi', '42501');
select pg_temp.want_ok($$ insert into tags (name) values ('[ROLE] admin') $$,
  'admin: INSERT tags được');

set local "request.jwt.claims" = '{"sub":"c0000000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select pg_temp.want(app_role() = 'teacher', 'teacher: app_role() = teacher');
select pg_temp.want(is_admin() is false, 'teacher: is_admin() is false');
select pg_temp.want((select count(*) from profiles) = 1, 'teacher: thấy đúng 1 profile (của mình)');
select pg_temp.want_error($$ update profiles set role = 'admin' where user_id = 'c0000000-0000-4000-8000-0000000000a2' $$,
  'teacher: KHÔNG tự đổi được role', '42501');
select pg_temp.want_error($$ insert into exams (title, created_by) values ('[ROLE] de', 'c0000000-0000-4000-8000-0000000000a2') $$,
  'teacher: INSERT exams bị chặn', '42501');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('[ROLE] hs', 'c0000000-0000-4000-8000-0000000000a2') $$,
  'teacher: INSERT students bị chặn', '42501');
select pg_temp.want_error($$ insert into tags (name) values ('[ROLE] teacher') $$,
  'teacher: INSERT tags bị chặn', '42501');

set local "request.jwt.claims" = '{"sub":"c0000000-0000-4000-8000-0000000000a3","role":"authenticated"}';
select pg_temp.want(app_role() = 'student', 'student: app_role() = student');
select pg_temp.want(is_admin() is false, 'student: is_admin() is false');
select pg_temp.want((select count(*) from profiles) = 1, 'student: thấy đúng 1 profile (của mình)');
select pg_temp.want_error($$ update profiles set role = 'admin' where user_id = 'c0000000-0000-4000-8000-0000000000a3' $$,
  'student: KHÔNG tự đổi được role', '42501');
select pg_temp.want_error($$ insert into exams (title, created_by) values ('[ROLE] de', 'c0000000-0000-4000-8000-0000000000a3') $$,
  'student: INSERT exams bị chặn', '42501');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('[ROLE] hs', 'c0000000-0000-4000-8000-0000000000a3') $$,
  'student: INSERT students bị chặn', '42501');
select pg_temp.want_error($$ insert into tags (name) values ('[ROLE] student') $$,
  'student: INSERT tags bị chặn', '42501');

set local "request.jwt.claims" = '{"sub":"c0000000-0000-4000-8000-0000000000a4","role":"authenticated"}';
select pg_temp.want(app_role() is null, 'none: app_role() is null');
select pg_temp.want(is_admin() is false, 'none: is_admin() is false');
select pg_temp.want((select count(*) from profiles) = 0, 'none: thấy đúng 0 profile (của mình)');
select pg_temp.want_error($$ update profiles set role = 'admin' where user_id = 'c0000000-0000-4000-8000-0000000000a4' $$,
  'none: KHÔNG tự đổi được role', '42501');
select pg_temp.want_error($$ insert into exams (title, created_by) values ('[ROLE] de', 'c0000000-0000-4000-8000-0000000000a4') $$,
  'none: INSERT exams bị chặn', '42501');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('[ROLE] hs', 'c0000000-0000-4000-8000-0000000000a4') $$,
  'none: INSERT students bị chặn', '42501');
select pg_temp.want_error($$ insert into tags (name) values ('[ROLE] none') $$,
  'none: INSERT tags bị chặn', '42501');

set local "request.jwt.claims" = '{"sub":"c0000000-0000-4000-8000-0000000000a5","role":"authenticated"}';
select pg_temp.want(app_role() is null, 'disabled: app_role() is null');
select pg_temp.want(is_admin() is false, 'disabled: is_admin() is false');
select pg_temp.want((select count(*) from profiles) = 1, 'disabled: thấy đúng 1 profile (của mình)');
select pg_temp.want_error($$ update profiles set role = 'admin' where user_id = 'c0000000-0000-4000-8000-0000000000a5' $$,
  'disabled: KHÔNG tự đổi được role', '42501');
select pg_temp.want_error($$ insert into exams (title, created_by) values ('[ROLE] de', 'c0000000-0000-4000-8000-0000000000a5') $$,
  'disabled: INSERT exams bị chặn', '42501');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('[ROLE] hs', 'c0000000-0000-4000-8000-0000000000a5') $$,
  'disabled: INSERT students bị chặn', '42501');
select pg_temp.want_error($$ insert into tags (name) values ('[ROLE] disabled') $$,
  'disabled: INSERT tags bị chặn', '42501');

set local "request.jwt.claims" = '';
select pg_temp.want(app_role() is null, 'không có JWT: app_role() null');
select pg_temp.want(is_admin() is false, 'không có JWT: is_admin() false, không phải null');
select pg_temp.want((select count(*) from profiles) = 0, 'không có JWT: 0 profile');

reset role;
delete from auth.users where id = 'c0000000-0000-4000-8000-0000000000a3';
select pg_temp.want(
  not exists (select 1 from profiles where user_id = 'c0000000-0000-4000-8000-0000000000a3'),
  'xoá auth.users kéo theo profiles');

\o

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% phép thử role đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
