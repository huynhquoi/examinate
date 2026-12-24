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
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-0000-4000-8000-00000000000a'::uuid, 'gv-a-rlstest@test.local'),
  ('bbbbbbbb-0000-4000-8000-00000000000b'::uuid, 'gv-b-rlstest@test.local')
) as u(id, email);

insert into profiles (user_id, role) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'admin'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'admin');

insert into exams (id, title, created_by) values
  ('a0000000-0000-4000-8000-00000000000a', 'Đề của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-00000000000b', 'Đề của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into students (id, full_name, created_by) values
  ('a1000000-0000-4000-8000-00000000000a', 'HS của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b1000000-0000-4000-8000-00000000000b', 'HS của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into question_groups (id, exam_id, part, order_index) values
  ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', 5, 0);
insert into questions (group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer, explanation)
values ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a',
        5, 101, 'a', 'b', 'c', 'd', 'B', 'BÍ MẬT');

\o /dev/null

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}';

select pg_temp.want((select count(*) from exams) = 1, 'A thấy ĐÚNG 1 đề (của mình)');
select pg_temp.want(
  (select count(*) from exams where id = 'b0000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy đề của B');
select pg_temp.want((select count(*) from students) = 1, 'A thấy ĐÚNG 1 học sinh');
select pg_temp.want(
  (select count(*) from students where id = 'b1000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy học sinh của B');

update exams set title = 'BỊ CHIẾM' where id = 'b0000000-0000-4000-8000-00000000000b';

select pg_temp.want_error($$
  insert into exams (title, created_by)
  values ('Mượn tên B', 'bbbbbbbb-0000-4000-8000-00000000000b')
$$, 'A KHÔNG tạo được đề mang tên B (WITH CHECK)', '42501');

select pg_temp.want_ok($$
  insert into exams (id, title, created_by)
  values ('a9000000-0000-4000-8000-00000000000a', 'Đề mới của A',
          'aaaaaaaa-0000-4000-8000-00000000000a')
$$, 'A tạo được đề cho chính mình');
select pg_temp.want((select count(*) from exams) = 2, 'A thấy 2 đề sau khi tự tạo thêm');

select pg_temp.want_error($$ select count(*) from questions $$,
  'A KHÔNG đọc được questions — NEVER #2 đứng cả với session hợp lệ', '42501');
select pg_temp.want_error($$ select count(*) from question_groups $$,
  'A KHÔNG đọc được question_groups', '42501');
select pg_temp.want_error($$ select count(*) from score_conversion $$,
  'A KHÔNG đọc được score_conversion', '42501');

set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}';
select pg_temp.want((select count(*) from exams) = 1, 'B thấy ĐÚNG 1 đề (không thấy 2 đề của A)');

set local "request.jwt.claims" = '';
select pg_temp.want((select count(*) from exams) = 0, 'không có JWT → thấy 0 đề');

reset role;
select pg_temp.want(
  (select title from exams where id = 'b0000000-0000-4000-8000-00000000000b') = 'Đề của B',
  'đề của B KHÔNG bị A sửa (kiểm bằng quyền cao, sau reset role)');
select pg_temp.want(
  (select count(*) from exams where title = 'Mượn tên B') = 0,
  'không có đề nào bị A gán sang tên B');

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
  raise notice '  ✓ %/% policy GV đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
