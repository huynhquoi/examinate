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
  ('c5000000-0000-4000-8000-0000000000a1'::uuid, 'admin-class@test.local'),
  ('c5000000-0000-4000-8000-0000000000a2'::uuid, 'teacher-a-class@test.local'),
  ('c5000000-0000-4000-8000-0000000000a3'::uuid, 'teacher-b-class@test.local'),
  ('c5000000-0000-4000-8000-0000000000a4'::uuid, 'student-class@test.local'),
  ('c5000000-0000-4000-8000-0000000000a5'::uuid, 'off-teacher-class@test.local'),
  ('c5000000-0000-4000-8000-0000000000a6'::uuid, 'off-admin-class@test.local')
) as u(id, email);

insert into profiles (user_id, role, is_disabled) values
  ('c5000000-0000-4000-8000-0000000000a1', 'admin', false), ('c5000000-0000-4000-8000-0000000000a2', 'teacher', false), ('c5000000-0000-4000-8000-0000000000a3', 'teacher', false),
  ('c5000000-0000-4000-8000-0000000000a4', 'student', false), ('c5000000-0000-4000-8000-0000000000a5', 'teacher', true), ('c5000000-0000-4000-8000-0000000000a6', 'admin', true);

insert into classes (id, name, teacher_id) values
  ('c5000000-0000-4000-8000-0000000000c1', 'Lớp A', 'c5000000-0000-4000-8000-0000000000a2'),
  ('c5000000-0000-4000-8000-0000000000c2', 'Lớp B', 'c5000000-0000-4000-8000-0000000000a3'),
  ('c5000000-0000-4000-8000-0000000000c5', 'Lớp GV bị tắt', 'c5000000-0000-4000-8000-0000000000a5');

insert into students (id, full_name, created_by, user_id, class_id) values
  ('c5000000-0000-4000-8000-000000000051', 'Class HV A1', 'c5000000-0000-4000-8000-0000000000a1', 'c5000000-0000-4000-8000-0000000000a4', 'c5000000-0000-4000-8000-0000000000c1'),
  ('c5000000-0000-4000-8000-000000000052', 'Class HV A2', 'c5000000-0000-4000-8000-0000000000a1', null, 'c5000000-0000-4000-8000-0000000000c1'),
  ('c5000000-0000-4000-8000-000000000053', 'Class HV B1', 'c5000000-0000-4000-8000-0000000000a2', null, 'c5000000-0000-4000-8000-0000000000c2'),
  ('c5000000-0000-4000-8000-000000000054', 'Class chua lop', 'c5000000-0000-4000-8000-0000000000a2', null, null),
  ('c5000000-0000-4000-8000-000000000055', 'Class HV E1', 'c5000000-0000-4000-8000-0000000000a5', null, 'c5000000-0000-4000-8000-0000000000c5'),
  ('c5000000-0000-4000-8000-000000000056', 'Class GV A tu luyen', 'c5000000-0000-4000-8000-0000000000a2', 'c5000000-0000-4000-8000-0000000000a2', null);

insert into exams (id, title, created_by) values
  ('c5000000-0000-4000-8000-0000000000e1', 'Đề lớp', 'c5000000-0000-4000-8000-0000000000a1'),
  ('c5000000-0000-4000-8000-0000000000e2', 'Đề của GV', 'c5000000-0000-4000-8000-0000000000a2'),
  ('c5000000-0000-4000-8000-0000000000e6', 'Đề của admin bị tắt', 'c5000000-0000-4000-8000-0000000000a6');

insert into practice_attempts (exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total,
                               scaled_listening, scaled_reading, total_score) values
  ('c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-000000000051', 'full', null, now() - interval '9 days', now() - interval '9 days', 150, 200, 400, 400, 800),
  ('c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-000000000051', 'full', null, now() - interval '2 days', now() - interval '2 days', 120, 200, 300, 300, 600),
  ('c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-000000000051', 'part', array[5], now() - interval '3 days', now() - interval '3 days', 10, 30, null, null, null),
  ('c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-000000000051', 'part', array[6], now() - interval '1 days', null, null, null, null, null, null),
  ('c5000000-0000-4000-8000-0000000000e2', 'c5000000-0000-4000-8000-000000000053', 'part', array[5], now(), now(), 10, 30, null, null, null),
  ('c5000000-0000-4000-8000-0000000000e6', 'c5000000-0000-4000-8000-000000000053', 'part', array[5], now(), now(), 10, 30, null, null, null);

-- One wrong answer per exam, so every dashboard and history RPC has a row to leak.
insert into question_groups (id, exam_id, part, order_index) values
  ('c5000000-0000-4000-8000-0000000000b1', 'c5000000-0000-4000-8000-0000000000e1', 5, 0),
  ('c5000000-0000-4000-8000-0000000000b2', 'c5000000-0000-4000-8000-0000000000e2', 5, 0),
  ('c5000000-0000-4000-8000-0000000000b6', 'c5000000-0000-4000-8000-0000000000e6', 5, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer) values
  ('c5000000-0000-4000-8000-0000000000d1', 'c5000000-0000-4000-8000-0000000000b1', 'c5000000-0000-4000-8000-0000000000e1', 5, 101, 'a', 'b', 'c', 'd', 'B'),
  ('c5000000-0000-4000-8000-0000000000d2', 'c5000000-0000-4000-8000-0000000000b2', 'c5000000-0000-4000-8000-0000000000e2', 5, 101, 'a', 'b', 'c', 'd', 'B'),
  ('c5000000-0000-4000-8000-0000000000d6', 'c5000000-0000-4000-8000-0000000000b6', 'c5000000-0000-4000-8000-0000000000e6', 5, 101, 'a', 'b', 'c', 'd', 'B');
insert into practice_answers (attempt_id, question_id, selected, is_correct)
  select a.id, q.id, 'A', false from practice_attempts a join questions q on q.exam_id = a.exam_id
  where a.exam_id in ('c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-0000000000e2', 'c5000000-0000-4000-8000-0000000000e6') and a.parts = array[5] and a.submitted_at is not null;
insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at)
  select s.id, 'c5000000-0000-4000-8000-0000000000e1', 'c5000000-0000-4000-8000-0000000000b1', 'auto', 'The [meeting] was moved.', '["meeting"]', 1, 1, 10, now() - interval '5 days'
  from students s where s.id in ('c5000000-0000-4000-8000-000000000051', 'c5000000-0000-4000-8000-000000000053');

select pg_temp.want_error($$ insert into classes (name, teacher_id) values ('  lớp a ', 'c5000000-0000-4000-8000-0000000000a2') $$,
  'tên lớp trùng (khác hoa/thường, khoảng trắng) trong cùng giáo viên', '23505');
select pg_temp.want_ok($$ insert into classes (name, teacher_id) values ('Lớp A', 'c5000000-0000-4000-8000-0000000000a1') $$,
  'giáo viên khác đặt cùng tên lớp thì được');
select pg_temp.want_error($$ insert into classes (name, teacher_id) values ('   ', 'c5000000-0000-4000-8000-0000000000a2') $$, 'tên lớp rỗng', '23514');
select pg_temp.want_error($$ delete from auth.users where id = 'c5000000-0000-4000-8000-0000000000a3' $$, 'không xoá được tài khoản giáo viên còn lớp', '23503');
select pg_temp.want(not has_function_privilege('anon', 'public.can_view_student(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.class_progress(uuid)', 'execute'), 'anon KHÔNG gọi được hàm lớp học');

-- Which of the 8 RPCs answer for one student / one exam; an error or an empty result both count as closed.
create function pg_temp.opens(sql text) returns boolean as $f$
declare n int;
begin
  execute 'select count(*) from (' || sql || ') q' into n;
  return n > 0;
exception when insufficient_privilege then return false;
end $f$ language plpgsql;
create function pg_temp.history_open(p_student uuid) returns int as $f$
  select pg_temp.opens(format('select * from practice_history_page(%L, null, 20, 0)', p_student))::int
       + pg_temp.opens(format('select * from practice_student_exams(%L)', p_student))::int
       + pg_temp.opens(format('select * from dictation_history_page(%L, 20, 0)', p_student))::int
       + pg_temp.opens(format('select * from practice_weak_questions(%L)', p_student))::int
$f$ language sql;
create function pg_temp.raises(sql text) returns boolean as $f$
begin
  execute sql; return false;
exception when insufficient_privilege then return true;
end $f$ language plpgsql;
create function pg_temp.dashboard_open(p_exam uuid) returns int as $f$
  select pg_temp.opens('select * from practice_dashboard_overview()')::int
       + pg_temp.opens('select * from practice_top_wrong_questions(10)')::int
       + pg_temp.opens(format('select * from practice_exam_summary(%L)', p_exam))::int
       + pg_temp.opens(format('select * from practice_exam_weak_questions(%L)', p_exam))::int
$f$ language sql;
create function pg_temp.dashboard_closed(p_exam uuid) returns boolean as $f$
  select not pg_temp.opens('select * from practice_dashboard_overview()')
     and not pg_temp.opens('select * from practice_top_wrong_questions(10)')
     and pg_temp.raises(format('select * from practice_exam_summary(%L)', p_exam))
     and pg_temp.raises(format('select * from practice_exam_weak_questions(%L)', p_exam))
$f$ language sql;

\o /dev/null
set local role authenticated;

set local "request.jwt.claims" = '{"sub":"c5000000-0000-4000-8000-0000000000a2","role":"authenticated"}';
select pg_temp.want((select array_agg(name) from classes) = array['Lớp A'], 'GV A chỉ thấy lớp của mình');
select pg_temp.want((select count(*) from students) = 2 and (select bool_and(class_id = 'c5000000-0000-4000-8000-0000000000c1') from students),
  'GV A chỉ thấy học viên lớp mình, KHÔNG thấy em mình tạo nhưng ở lớp khác/chưa có lớp');
select pg_temp.want(can_view_student('c5000000-0000-4000-8000-000000000051') and not can_view_student('c5000000-0000-4000-8000-000000000053')
  and not can_view_student('c5000000-0000-4000-8000-000000000054') and not can_view_student('c5000000-0000-4000-8000-000000000056'), 'GV A: can_view_student đúng 4 ca');
select pg_temp.want(pg_temp.history_open('c5000000-0000-4000-8000-000000000051') = 4, 'ĐỐI CHỨNG GV A: cả 4 hàm lịch sử mở với lớp mình');
select pg_temp.want(pg_temp.history_open('c5000000-0000-4000-8000-000000000053') = 0, 'GV A: hàm lịch sử đóng với lớp B');
select pg_temp.want_error($$ select * from dictation_history_page('c5000000-0000-4000-8000-000000000053', 20, 0) $$, 'GV A: dictation_history_page lớp B', '42501');
select pg_temp.want_error($$ select * from practice_weak_questions('c5000000-0000-4000-8000-000000000053') $$, 'GV A: practice_weak_questions lớp B', '42501');
select pg_temp.want_error($$ select * from class_progress('c5000000-0000-4000-8000-0000000000c2') $$, 'GV A: class_progress lớp B', '42501');
select pg_temp.want_error($$ select * from class_progress('00000000-0000-4000-8000-00000000dead') $$, 'GV A: lớp không tồn tại, cùng lỗi', '42501');
select pg_temp.want((select (full_tests, best_total, latest_total, part_attempts, email) = (2, 800, 600, 1, 'student-class@test.local'::text)
    and last_activity_at = now() - interval '1 days'
  from class_progress('c5000000-0000-4000-8000-0000000000c1') where student_id = 'c5000000-0000-4000-8000-000000000051'), 'class_progress: số liệu đúng, lượt dở không tính là lượt');
select pg_temp.want((select array_agg(full_name) from class_progress('c5000000-0000-4000-8000-0000000000c1')) = array['Class HV A1', 'Class HV A2'],
  'class_progress: đủ cả em chưa học, em học gần nhất đứng trước');
select pg_temp.want(pg_temp.dashboard_closed('c5000000-0000-4000-8000-0000000000e2'), 'GV A: 4 hàm dashboard đóng, kể cả với đề mang tên mình');
select pg_temp.want((select count(*) from admin_list_students()) = 0, 'GV A: admin_list_students rỗng');
select pg_temp.want_ok($$ insert into classes (name) values ('Lớp A mới') $$, 'GV A tạo lớp cho mình');
select pg_temp.want((select teacher_id from classes where name = 'Lớp A mới') = 'c5000000-0000-4000-8000-0000000000a2', 'chủ lớp mặc định là người tạo');
select pg_temp.want_error($$ insert into classes (name, teacher_id) values ('Mạo danh', 'c5000000-0000-4000-8000-0000000000a3') $$, 'GV A KHÔNG chọn được chủ lớp', '42501');
select pg_temp.want_error($$ update classes set teacher_id = 'c5000000-0000-4000-8000-0000000000a3' $$, 'GV A KHÔNG đổi được chủ lớp', '42501');
update classes set name = 'Bị chiếm' where id = 'c5000000-0000-4000-8000-0000000000c2';
delete from classes where id = 'c5000000-0000-4000-8000-0000000000c2';
select pg_temp.want_error($$ delete from classes where id = 'c5000000-0000-4000-8000-0000000000c1' $$, 'xoá lớp còn học viên bị chặn', '23503');
select pg_temp.want_error($$ update students set class_id = null $$, 'GV A KHÔNG tự chuyển lớp qua PostgREST', '42501');

set local "request.jwt.claims" = '{"sub":"c5000000-0000-4000-8000-0000000000a4","role":"authenticated"}';
select pg_temp.want((select count(*) from classes) = 0 and (select count(*) from students) = 0
  and pg_temp.history_open('c5000000-0000-4000-8000-000000000051') = 0 and pg_temp.dashboard_closed('c5000000-0000-4000-8000-0000000000e1'), 'học viên: không lớp, không hồ sơ (kể cả của mình), không RPC nào');
select pg_temp.want_error($$ insert into classes (name) values ('HV') $$, 'học viên KHÔNG tạo được lớp', '42501');

set local "request.jwt.claims" = '{"sub":"c5000000-0000-4000-8000-0000000000a5","role":"authenticated"}';
select pg_temp.want((select count(*) from classes) = 0 and (select count(*) from students) = 0 and not can_view_student('c5000000-0000-4000-8000-000000000055'),
  'giáo viên bị vô hiệu: mất quyền với cả lớp của mình');
select pg_temp.want_error($$ select * from class_progress('c5000000-0000-4000-8000-0000000000c5') $$, 'giáo viên bị vô hiệu: class_progress', '42501');

set local "request.jwt.claims" = '{"sub":"c5000000-0000-4000-8000-0000000000a6","role":"authenticated"}';
select pg_temp.want(pg_temp.dashboard_closed('c5000000-0000-4000-8000-0000000000e6') and pg_temp.history_open('c5000000-0000-4000-8000-000000000053') = 0,
  'admin bị vô hiệu CÓ đề và CÓ lượt làm: mọi RPC đóng');

set local "request.jwt.claims" = '{"sub":"c5000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select pg_temp.want((select count(*) from classes where id in ('c5000000-0000-4000-8000-0000000000c1', 'c5000000-0000-4000-8000-0000000000c2')) = 2, 'admin thấy mọi lớp');
select pg_temp.want(can_view_student('c5000000-0000-4000-8000-000000000053') and can_view_student('c5000000-0000-4000-8000-000000000054'), 'admin xem được mọi học viên');
select pg_temp.want(pg_temp.history_open('c5000000-0000-4000-8000-000000000053') = 4 and pg_temp.dashboard_open('c5000000-0000-4000-8000-0000000000e1') = 4, 'ĐỐI CHỨNG admin: cả 8 RPC mở');
select pg_temp.want((select class_name from admin_list_students() where id = 'c5000000-0000-4000-8000-000000000051') = 'Lớp A'
  and not exists (select 1 from admin_list_students() where id = 'c5000000-0000-4000-8000-000000000056'), 'admin_list_students: có tên lớp, không có hàng của giáo viên');

reset role;
select pg_temp.want((select name from classes where id = 'c5000000-0000-4000-8000-0000000000c2') = 'Lớp B', 'lớp B không bị GV A sửa hay xoá');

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
  raise notice '  ✓ %/% phép thử lớp học đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
