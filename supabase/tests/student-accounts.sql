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
  ('d0000000-0000-4000-8000-0000000000a1'::uuid, 'admin-acctest@test.local'),
  ('d0000000-0000-4000-8000-0000000000a3'::uuid, 'student-acctest@test.local')
) as u(id, email);

insert into profiles (user_id, role) values ('d0000000-0000-4000-8000-0000000000a1', 'admin'), ('d0000000-0000-4000-8000-0000000000a3', 'student');

insert into students (id, full_name, created_by, user_id) values
  ('d1000000-0000-4000-8000-0000000000b1', 'Acctest Quan Tri', 'd0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-0000000000a1'),
  ('d1000000-0000-4000-8000-0000000000b3', 'Acctest Hoc Vien', 'd0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-0000000000a3'),
  ('d1000000-0000-4000-8000-0000000000b4', 'Acctest Trung Ten', 'd0000000-0000-4000-8000-0000000000a1', null);
update students set full_name = 'Acctest Trung Ten' where user_id = 'd0000000-0000-4000-8000-0000000000a1';

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at) values
  (gen_random_uuid(), 'd0000000-0000-4000-8000-0000000000a3', 'd0000000-0000-4000-8000-0000000000a3', 'email', '{"sub":"x"}', now(), now()),
  (gen_random_uuid(), 'd0000000-0000-4000-8000-0000000000a3', 'google-sub-acctest', 'google', '{"sub":"x"}', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), 'd0000000-0000-4000-8000-0000000000a3', now(), now());

select pg_temp.want_error($$
  insert into students (full_name, created_by, user_id) values ('Hai hang mot tai khoan', 'd0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-0000000000a3')
$$, 'một tài khoản chỉ gắn một học viên', '23505');

select pg_temp.want(
  (practice_identify('acctest trung ten') ->> 'studentId') = 'd1000000-0000-4000-8000-0000000000b4',
  'gõ tên trùng hàng của admin → ra học viên thật, không báo trùng');
delete from students where id = 'd1000000-0000-4000-8000-0000000000b4';
select pg_temp.want_error($$ select practice_identify('Acctest Trung Ten') $$,
  'gõ đúng tên hàng của admin → NAME_NOT_IN_ROSTER', 'P0002');

select pg_temp.want(
  not has_function_privilege('authenticated', 'public.revoke_logins_on_email_change()', 'execute')
  and not has_function_privilege('authenticated', 'public.account_email_taken(text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.is_staff_student(uuid)', 'execute'),
  'authenticated KHÔNG gọi được 3 hàm nội bộ');

update auth.users set updated_at = now() where id = 'd0000000-0000-4000-8000-0000000000a3';
select pg_temp.want((select count(*) from auth.identities where user_id = 'd0000000-0000-4000-8000-0000000000a3') = 2,
  'sửa cột khác của auth.users → KHÔNG gỡ gì');
update auth.users set email = 'moi-acctest@test.local' where id = 'd0000000-0000-4000-8000-0000000000a3';
select pg_temp.want(
  (select array_agg(provider) from auth.identities where user_id = 'd0000000-0000-4000-8000-0000000000a3') = array['email']
  and not exists (select 1 from auth.sessions where user_id = 'd0000000-0000-4000-8000-0000000000a3'),
  'đổi email → gỡ Google + mọi phiên, giữ identity mật khẩu');

\o /dev/null

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d0000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select pg_temp.want((select count(*) from students) = 2, 'admin SELECT được students của mình');
select pg_temp.want(
  (select array_agg(email) from admin_list_students()) = array['moi-acctest@test.local'],
  'admin_list_students: có email, không có hàng của admin');
select pg_temp.want_error($$ insert into students (full_name, created_by) values ('x', 'd0000000-0000-4000-8000-0000000000a1') $$,
  'admin KHÔNG INSERT thẳng students', '42501');
select pg_temp.want_error($$ update students set user_id = null $$, 'admin KHÔNG UPDATE thẳng students', '42501');
select pg_temp.want_error($$ delete from students $$, 'admin KHÔNG DELETE thẳng students', '42501');

set local "request.jwt.claims" = '{"sub":"d0000000-0000-4000-8000-0000000000a3","role":"authenticated"}';
select pg_temp.want((select count(*) from admin_list_students()) = 0, 'học viên: admin_list_students rỗng');
select pg_temp.want((select count(*) from students) = 0, 'học viên: SELECT students rỗng');

reset role;
delete from auth.users where id = 'd0000000-0000-4000-8000-0000000000a3';
select pg_temp.want(
  (select user_id is null from students where id = 'd1000000-0000-4000-8000-0000000000b3'),
  'xoá tài khoản: học viên còn, user_id về NULL');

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
  raise notice '  ✓ %/% phép thử tài khoản học viên đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
