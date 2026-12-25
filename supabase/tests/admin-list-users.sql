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
  ('c6000000-0000-4000-8000-0000000000a1'::uuid, 'alu-admin@test.local'),
  ('c6000000-0000-4000-8000-0000000000a2'::uuid, 'alu-teacher@test.local'),
  ('c6000000-0000-4000-8000-0000000000a3'::uuid, 'alu-student@test.local'),
  ('c6000000-0000-4000-8000-0000000000a4'::uuid, 'alu-no-profile@test.local'),
  ('c6000000-0000-4000-8000-0000000000a5'::uuid, 'alu-no-student@test.local'),
  ('c6000000-0000-4000-8000-0000000000a6'::uuid, 'alu-off-admin@test.local'),
  ('c6000000-0000-4000-8000-0000000000a7'::uuid, 'alu-zz-gv@test.local')
) as u(id, email);

insert into profiles (user_id, role, is_disabled) values
  ('c6000000-0000-4000-8000-0000000000a1', 'admin', false),
  ('c6000000-0000-4000-8000-0000000000a2', 'teacher', false),
  ('c6000000-0000-4000-8000-0000000000a3', 'student', false),
  ('c6000000-0000-4000-8000-0000000000a5', 'student', false),
  ('c6000000-0000-4000-8000-0000000000a6', 'admin', true),
  ('c6000000-0000-4000-8000-0000000000a7', 'teacher', false);

insert into classes (id, name, teacher_id) values
  ('c6000000-0000-4000-8000-0000000000c1', 'ALU lớp', 'c6000000-0000-4000-8000-0000000000a2');

insert into students (full_name, created_by, user_id, class_id) values
  ('Alu Giáo Viên', 'c6000000-0000-4000-8000-0000000000a1', 'c6000000-0000-4000-8000-0000000000a2', null),
  ('Alu Học 100%', 'c6000000-0000-4000-8000-0000000000a1', 'c6000000-0000-4000-8000-0000000000a3', 'c6000000-0000-4000-8000-0000000000c1');

create function pg_temp.emails(q text, r text) returns text language sql as $f$
  select coalesce(string_agg(split_part(email, '@', 1), ',' order by email), '') from public.admin_list_users(q, r, 200, 0)
$f$;
grant execute on function pg_temp.emails(text, text) to authenticated;

\o /dev/null

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

select pg_temp.want(pg_temp.emails('alu-', null) = 'alu-admin,alu-no-profile,alu-no-student,alu-off-admin,alu-student,alu-teacher,alu-zz-gv', 'admin thấy mọi tài khoản, kể cả tài khoản thiếu hồ sơ');
select pg_temp.want(pg_temp.emails('alu-', 'teacher') = 'alu-teacher', 'lọc teacher');
select pg_temp.want(pg_temp.emails('alu-', 'student') = 'alu-student', 'lọc student không lẫn tài khoản thiếu hồ sơ');
select pg_temp.want(pg_temp.emails('alu-', 'staff') = 'alu-admin,alu-off-admin,alu-teacher', 'lọc staff = admin + teacher');
select pg_temp.want(pg_temp.emails('alu-', 'orphan') = 'alu-no-profile,alu-no-student,alu-zz-gv', 'lọc orphan = thiếu profiles hoặc thiếu students');
select pg_temp.want(pg_temp.emails('alu-', 'khong-co') = '', 'role lạ → 0 hàng');
select pg_temp.want(pg_temp.emails(' ALU HỌC ', null) = 'alu-student', 'tìm theo tên, bỏ khoảng trắng và hoa thường');
select pg_temp.want(pg_temp.emails('alu học 100%', null) = 'alu-student' and pg_temp.emails('alu%student', null) = '', 'ký tự % là chữ thường, không phải wildcard');
select pg_temp.want((select class_name = 'ALU lớp' and class_count = 0 from admin_list_users('alu-student', null, 50, 0)), 'học viên có tên lớp');
select pg_temp.want((select class_name is null and class_count = 1 from admin_list_users('alu-teacher', null, 50, 0)), 'giáo viên có số lớp đang dạy');
select pg_temp.want((select count(*) = 2 and min(total) = 7 from admin_list_users('alu-', null, 2, 2)), 'phân trang: 2 hàng, total đủ 7');
select pg_temp.want((select count(*) = 1 from admin_list_users('alu-', null, -5, -5)), 'limit/offset âm bị kẹp');

select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select pg_temp.want(pg_temp.emails(null, null) = '', 'teacher → 0 hàng');
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select pg_temp.want(pg_temp.emails(null, null) = '', 'student → 0 hàng');
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-4000-8000-0000000000a6","role":"authenticated"}', true);
select pg_temp.want(pg_temp.emails(null, null) = '', 'admin bị vô hiệu → 0 hàng');

reset role;
set local role anon;
do $$ begin
  perform * from public.admin_list_users(null, null, 50, 0);
  raise exception 'anon gọi được admin_list_users';
exception when insufficient_privilege then null; end $$;
reset role;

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
  raise notice '  ✓ %/% phép thử admin_list_users đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
