\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

grant all on _r to authenticated, anon;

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
  ('f7000000-0000-4000-8000-0000000000a1'::uuid, 'admin-note@test.local'),
  ('f7000000-0000-4000-8000-0000000000a2'::uuid, 'teacher-a-note@test.local'),
  ('f7000000-0000-4000-8000-0000000000a3'::uuid, 'teacher-b-note@test.local'),
  ('f7000000-0000-4000-8000-0000000000a4'::uuid, 'student-note@test.local'),
  ('f7000000-0000-4000-8000-0000000000a5'::uuid, 'no-profile-note@test.local')
) as u(id, email);

insert into profiles (user_id, role) values
  ('f7000000-0000-4000-8000-0000000000a1', 'admin'), ('f7000000-0000-4000-8000-0000000000a2', 'teacher'), ('f7000000-0000-4000-8000-0000000000a3', 'teacher'), ('f7000000-0000-4000-8000-0000000000a4', 'student');

insert into exams (id, title, created_by) values
  ('f7000000-0000-4000-8000-0000000000e1', 'Đề ghi chú', 'f7000000-0000-4000-8000-0000000000a1'), ('f7000000-0000-4000-8000-0000000000e2', 'Đề khác', 'f7000000-0000-4000-8000-0000000000a1');
insert into question_groups (id, exam_id, part, order_index) values
  ('f7000000-0000-4000-8000-0000000000b1', 'f7000000-0000-4000-8000-0000000000e1', 5, 0), ('f7000000-0000-4000-8000-0000000000b2', 'f7000000-0000-4000-8000-0000000000e1', 6, 0), ('f7000000-0000-4000-8000-0000000000b3', 'f7000000-0000-4000-8000-0000000000e2', 5, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer) values
  ('f7000000-0000-4000-8000-0000000000d1', 'f7000000-0000-4000-8000-0000000000b1', 'f7000000-0000-4000-8000-0000000000e1', 5, 104, 'a', 'b', 'c', 'd', 'B'),
  ('f7000000-0000-4000-8000-0000000000d2', 'f7000000-0000-4000-8000-0000000000b2', 'f7000000-0000-4000-8000-0000000000e1', 6, 131, 'a', 'b', 'c', 'd', 'B'),
  ('f7000000-0000-4000-8000-0000000000d3', 'f7000000-0000-4000-8000-0000000000b3', 'f7000000-0000-4000-8000-0000000000e2', 5, 101, 'a', 'b', 'c', 'd', 'B');

-- Rows this caller can see among the fixtures.
create function pg_temp.seen() returns bigint as $f$ select count(*) from public.teacher_question_notes $f$ language sql;

\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{"type":"doc"}') $$, 'GV A thêm ghi chú, không gửi user_id');
select pg_temp.want((select (user_id, exam_id, part, question_no) = ('f7000000-0000-4000-8000-0000000000a2'::uuid, 'f7000000-0000-4000-8000-0000000000e1'::uuid, 5::smallint, 104::smallint)
  from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d1'), 'trigger điền đề, part, số câu; chủ là người viết');
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, exam_id, part, question_no, content) values ('f7000000-0000-4000-8000-0000000000d2', 'f7000000-0000-4000-8000-0000000000e2', 1, 1, '{"type":"doc"}') $$, 'GV A gửi vị trí sai vẫn lưu được');
select pg_temp.want((select (exam_id, part, question_no) = ('f7000000-0000-4000-8000-0000000000e1'::uuid, 6::smallint, 131::smallint)
  from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d2'), 'INSERT: vị trí sai client gửi bị ghi đè');
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{"v":2}')
  on conflict (user_id, question_id) do update set question_id = excluded.question_id, content = excluded.content $$, 'GV A lưu lại bằng upsert');
select pg_temp.want((select content = '{"v":2}' from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d1'), 'upsert ghi nội dung mới');
update teacher_question_notes set question_id = 'f7000000-0000-4000-8000-0000000000d3', exam_id = 'f7000000-0000-4000-8000-0000000000e2', part = 1, question_no = 9 where question_id = 'f7000000-0000-4000-8000-0000000000d1';
select pg_temp.want((select (exam_id, part, question_no) = ('f7000000-0000-4000-8000-0000000000e1'::uuid, 5::smallint, 104::smallint)
  from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d1'), 'UPDATE: không dời được ghi chú sang câu khác');
update teacher_question_notes set user_id = 'f7000000-0000-4000-8000-0000000000a3' where question_id = 'f7000000-0000-4000-8000-0000000000d1';
select pg_temp.want((select user_id = 'f7000000-0000-4000-8000-0000000000a2' from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d1'), 'UPDATE: không sang tên được cho người khác');
select pg_temp.want_error($$ insert into teacher_question_notes (user_id, question_id, content) values ('f7000000-0000-4000-8000-0000000000a3', 'f7000000-0000-4000-8000-0000000000d1', '{}') $$, 'GV A KHÔNG ghi hộ GV B', '42501');
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('00000000-0000-4000-8000-00000000dead', '{}') $$, 'câu không tồn tại', '23503');
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d3', '[]') $$, 'nội dung không phải object', '23514');
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d3', jsonb_build_object('t', repeat('a', 20000))) $$, 'nội dung quá 20.000 byte', '23514');
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d3', jsonb_build_object('t', repeat('a', 19000))) $$, 'ĐỐI CHỨNG: 19.000 byte thì được');
select pg_temp.want_error($$ select * from questions $$, 'GV A vẫn KHÔNG đọc được bảng questions', '42501');

set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a3","role":"authenticated"}';
select pg_temp.want(pg_temp.seen() = 0, 'GV B KHÔNG thấy ghi chú của GV A');
update teacher_question_notes set content = '{"hacked":true}';
delete from teacher_question_notes;
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{"of":"B"}') $$, 'GV B ghi chú CÙNG câu, hàng riêng');
select pg_temp.want(pg_temp.seen() = 1, 'GV B chỉ thấy hàng của mình');

set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select pg_temp.want(pg_temp.seen() = 0, 'admin cũng KHÔNG thấy ghi chú của giáo viên');
select pg_temp.want_ok($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{"of":"admin"}') $$, 'admin có sổ riêng');

set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a4","role":"authenticated"}';
select pg_temp.want(pg_temp.seen() = 0, 'học viên: không thấy gì');
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{}') $$, 'học viên KHÔNG ghi được', '42501');
set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a5","role":"authenticated"}';
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d1', '{}') $$, 'tài khoản không có profiles KHÔNG ghi được', '42501');

reset role;
select pg_temp.want((select count(*) from teacher_question_notes where user_id = 'f7000000-0000-4000-8000-0000000000a2') = 3
  and not exists (select 1 from teacher_question_notes where content ? 'hacked'), 'ghi chú của GV A nguyên vẹn sau khi GV B thử sửa và xoá');
insert into teacher_question_notes (user_id, question_id, content) values ('f7000000-0000-4000-8000-0000000000a4', 'f7000000-0000-4000-8000-0000000000d1', '{}');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a4","role":"authenticated"}';
select pg_temp.want(pg_temp.seen() = 0, 'học viên có sẵn hàng (GV bị hạ quyền): không đọc được');

reset role;
update profiles set is_disabled = true where user_id = 'f7000000-0000-4000-8000-0000000000a2';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"f7000000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select pg_temp.want(pg_temp.seen() = 0, 'GV bị vô hiệu: không đọc được ghi chú của mình');
select pg_temp.want_error($$ insert into teacher_question_notes (question_id, content) values ('f7000000-0000-4000-8000-0000000000d2', '{}') $$, 'GV bị vô hiệu: không ghi được', '42501');
reset role;
update profiles set is_disabled = false where user_id = 'f7000000-0000-4000-8000-0000000000a2';
set local role authenticated;
select pg_temp.want(pg_temp.seen() = 3, 'ĐỐI CHỨNG: bật lại thì thấy lại đủ');
select pg_temp.want_ok($$ delete from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d3' $$, 'GV A xoá ghi chú của mình');
select pg_temp.want(pg_temp.seen() = 2, 'xoá đúng một hàng');

set local role anon;
select pg_temp.want_error($$ select * from teacher_question_notes $$, 'anon: không đọc được', '42501');

reset role;
delete from questions where id = 'f7000000-0000-4000-8000-0000000000d2';
select pg_temp.want(not exists (select 1 from teacher_question_notes where question_id = 'f7000000-0000-4000-8000-0000000000d2'), 'xoá câu thì ghi chú mất theo');
delete from exams where id = 'f7000000-0000-4000-8000-0000000000e1';
select pg_temp.want(not exists (select 1 from teacher_question_notes where exam_id = 'f7000000-0000-4000-8000-0000000000e1'), 'xoá đề thì ghi chú mất theo');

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
  raise notice '  ✓ %/% phép thử ghi chú giáo viên đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
