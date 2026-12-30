\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to anon, authenticated, service_role;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (
    label || coalesce(' — ' || detail, ''),
    coalesce(cond, false));
end $f$ language plpgsql;

create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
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
create function pg_temp.want_code(sql text, label text, code text) returns void as $f$
begin
  begin execute sql; insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    insert into _r values (label || case when sqlerrm = code and sqlstate = '22023' then '' else format(' [chờ %s, gặp %s %s]', code, sqlstate, sqlerrm) end,
                           sqlerrm = code and sqlstate = '22023');
  end;
end $f$ language plpgsql;


\o /dev/null
create function pg_temp.u(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('attendance-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;
create function pg_temp.e(p_hs integer, p_present boolean, p_reason text default null, p_note text default null) returns jsonb language sql as
  $f$ select jsonb_build_object('student_id', pg_temp.u('hs', p_hs), 'is_present', p_present, 'reason', p_reason, 'note', p_note) $f$;
create function pg_temp.marked(p_s integer) returns timestamptz language sql as
  $f$ select (class_attendance(pg_temp.u('s', p_s)) ->> 'marked_at')::timestamptz $f$;
create function pg_temp.save_sql(p_s integer, p_entries jsonb, p_expected timestamptz default null) returns text language sql as
  $f$ select format('select class_attendance_save(%L, %L, %L)', pg_temp.u('s', p_s), p_entries, p_expected) $f$;
create function pg_temp.clear_sql(p_s integer, p_expected timestamptz default null) returns text language sql as
  $f$ select format('select class_attendance_clear(%L, %L)', pg_temp.u('s', p_s), p_expected) $f$;
-- "1:true,2:sick" by student name; a student without a row shows as "?".
create function pg_temp.rows(p_s integer) returns text language sql as
  $f$ select string_agg(right(t ->> 'full_name', 1) || ':' || coalesce(t ->> 'reason', t ->> 'is_present', '?'), ',' order by t ->> 'full_name')
        from jsonb_array_elements(class_attendance(pg_temp.u('s', p_s)) -> 'students') t $f$;
create function pg_temp.session(p_class integer, p_s integer) returns jsonb language sql as
  $f$ select e from jsonb_array_elements(class_schedule(pg_temp.u('class', p_class)) -> 'sessions') e where (e ->> 'id')::uuid = pg_temp.u('s', p_s) $f$;
create function pg_temp.due() returns text language sql as
  $f$ select coalesce(string_agg(n::text, ',' order by n), '')
        from generate_series(1, 20) n, jsonb_array_elements(attendance_due() -> 'sessions') e where (e ->> 'id')::uuid = pg_temp.u('s', n) $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'attendance-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5 from generate_series(1, 5) n;
-- 1, 3 (ended 2 days ago), 4 (no student) teacher A's; 2 teacher B's; 5 the disabled teacher's.
insert into classes (id, name, teacher_id, ended_at)
select pg_temp.u('class', n), 'Lớp điểm danh ' || n, pg_temp.u('user', (array[2, 3, 2, 2, 5])[n]), case when n = 3 then now() - interval '2 days' end
  from generate_series(1, 5) n;
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', (array[1, 1, 1, 2, 3, 5])[n]),
       case when n = 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1)
  from generate_series(1, 6) n;
insert into class_sessions (id, class_id, source, status, original_starts_at, starts_at, duration_minutes, change_reason, changed_at, created_at)
select pg_temp.u('s', n), pg_temp.u('class', c), 'schedule', st, now() + a, now() + a, 90,
       case when st = 'cancelled' then 'holiday' end, case when st = 'cancelled' then now() end, now() + cr
  from (values
    (1, 1, 'scheduled', interval '-7 days', interval '-30 days'),   -- taught
    (2, 1, 'scheduled', interval '-30 minutes', interval '-30 days'), -- running
    (3, 1, 'scheduled', interval '20 minutes', interval '-30 days'), -- soon
    (4, 1, 'scheduled', interval '40 minutes', interval '-30 days'), -- later
    (5, 1, 'cancelled', interval '-10 minutes', interval '-30 days'),
    (6, 2, 'scheduled', interval '-30 minutes', interval '-30 days'), -- teacher B's
    (7, 3, 'scheduled', interval '-9 days', interval '-30 days'),   -- ended class, taught before the end
    (8, 3, 'scheduled', interval '-1 hour', interval '-30 days'),   -- ended class, after the end
    (9, 4, 'scheduled', interval '-30 minutes', interval '-30 days'), -- class without students
    (10, 1, 'scheduled', interval '-14 days', interval '0'),        -- created after it happened
    (11, 1, 'scheduled', interval '-90 minutes', interval '-30 days'), -- ends exactly now
    (12, 1, 'scheduled', interval '0', interval '-30 days'),        -- starts exactly now
    (13, 5, 'scheduled', interval '-31 minutes', interval '-30 days')) v (n, c, st, a, cr);

set local role authenticated;
select pg_temp.act_as(2);

-- Opening the form.
select pg_temp.want(pg_temp.marked(1) is null and pg_temp.rows(1) = '1:?,2:?,3:?', 'chưa điểm danh: đủ học viên của lớp, chưa có trạng thái', pg_temp.rows(1));
select pg_temp.want(pg_temp.session(1, 1) @> '{"markable": true, "unmarked": true, "marked": false, "present": 0, "absent": 0}', 'buổi đã dạy chưa điểm danh: unmarked');
select pg_temp.want(pg_temp.session(1, 3) @> '{"markable": false, "unmarked": false}', 'buổi chưa tới giờ: không điểm danh được');
select pg_temp.want(pg_temp.session(1, 12) @> '{"markable": true}', 'đúng giờ bắt đầu: điểm danh được');
select pg_temp.want(pg_temp.session(1, 5) @> '{"markable": false, "unmarked": false}', 'buổi đã huỷ: không điểm danh, không nhắc');
select pg_temp.want(pg_temp.session(1, 10) @> '{"markable": true, "unmarked": false}', 'buổi tạo sau khi đã dạy: điểm danh được nhưng không nhắc');
select pg_temp.want(pg_temp.session(4, 9) @> '{"markable": true, "unmarked": false}', 'lớp chưa có học viên: không nhắc');
select pg_temp.want(pg_temp.session(3, 7) @> '{"markable": true, "unmarked": true}' and pg_temp.session(3, 8) @> '{"markable": false, "unmarked": false}',
  'lớp đã kết thúc: chỉ buổi trước lúc kết thúc còn điểm danh được');

-- Saving.
select pg_temp.want_ok(pg_temp.save_sql(1, jsonb_build_array(pg_temp.e(1, true), pg_temp.e(2, false, 'sick', '  Sốt  '))), 'lưu lần đầu, không tính HS 3');
select pg_temp.want(pg_temp.rows(1) = '1:true,2:sick,3:?', 'đọc lại đúng, HS 3 không có dòng', pg_temp.rows(1));
select pg_temp.want(class_attendance(pg_temp.u('s', 1)) #>> '{students,1,note}' = 'Sốt', 'ghi chú được cắt khoảng trắng');
select pg_temp.want(pg_temp.session(1, 1) @> '{"marked": true, "unmarked": false, "present": 1, "absent": 1}', 'lịch đếm có mặt 1, nghỉ 1');
reset role;
select pg_temp.want((select marked_by = pg_temp.u('user', 2) from class_sessions where id = pg_temp.u('s', 1)), 'ghi lại người điểm danh');
set local role authenticated;
select pg_temp.want_code(pg_temp.save_sql(1, jsonb_build_array(pg_temp.e(1, true))), 'tab thứ hai lưu bằng bản cũ', 'attendance_changed');
select pg_temp.want_code(pg_temp.clear_sql(1), 'tab thứ hai xoá bằng bản cũ', 'attendance_changed');
select pg_temp.want(pg_temp.rows(1) = '1:true,2:sick,3:?', 'bản cũ không ghi đè được gì');
select pg_temp.want_ok(pg_temp.save_sql(1, jsonb_build_array(pg_temp.e(1, false, 'other', 'Đám cưới'), pg_temp.e(3, true)), pg_temp.marked(1)), 'sửa lại với mốc mới nhất');
select pg_temp.want(pg_temp.rows(1) = '1:other,2:?,3:true', 'sửa thay toàn bộ, HS 2 thành không tính', pg_temp.rows(1));
select pg_temp.want_error(format('select class_session_move(%L, %L, ''19:00'', 90, ''holiday'', null)', pg_temp.u('s', 1), current_date + 9), 'dời buổi đã điểm danh', '22023');

-- Rejected input leaves nothing behind.
create temp table bad (entries jsonb, code text, label text);
insert into bad values
  ('{}', 'invalid_attendance', 'không phải mảng'),
  ('[]', 'invalid_attendance', 'mảng rỗng'),
  ('null', 'invalid_attendance', 'null'),
  ('[5]', 'invalid_attendance', 'phần tử không phải object'),
  ('[{"student_id": "x", "is_present": true}]', 'invalid_attendance', 'mã học viên sai dạng'),
  (jsonb_build_array(pg_temp.e(1, null)), 'invalid_attendance', 'thiếu trạng thái'),
  (jsonb_build_array(pg_temp.e(1, true) || '{"is_present": "true"}'), 'invalid_attendance', 'trạng thái là chữ'),
  (jsonb_build_array(pg_temp.e(1, true), pg_temp.e(1, true)), 'invalid_attendance', 'một em hai lần'),
  (jsonb_build_array(pg_temp.e(4, true)), 'invalid_attendance', 'em của lớp khác'),
  (jsonb_build_array(pg_temp.e(1, true, 'sick')), 'invalid_attendance', 'có mặt mà có lý do'),
  (jsonb_build_array(pg_temp.e(1, true, null, 'x')), 'invalid_attendance', 'có mặt mà có ghi chú'),
  (jsonb_build_array(pg_temp.e(1, false)), 'reason_required', 'nghỉ không lý do'),
  (jsonb_build_array(pg_temp.e(1, false, 'lazy')), 'reason_required', 'lý do lạ'),
  (jsonb_build_array(pg_temp.e(1, false, 'other', E' \n\t ')), 'note_required', 'lý do khác mà ghi chú trắng'),
  (jsonb_build_array(pg_temp.e(1, false, 'sick', repeat('a', 301))), 'note_too_long', 'ghi chú 301 ký tự'),
  (jsonb_build_array(pg_temp.e(2, true), pg_temp.e(1, false)), 'reason_required', 'một dòng hỏng trong nhiều dòng');
select pg_temp.want_code(pg_temp.save_sql(2, b.entries), 'từ chối: ' || b.label, b.code) from bad b;
select pg_temp.want(pg_temp.marked(2) is null and pg_temp.rows(2) = '1:?,2:?,3:?', 'lưu hỏng không để lại dòng nào');
select pg_temp.want_ok(pg_temp.save_sql(2, jsonb_build_array(pg_temp.e(1, false, 'no_notice', repeat('ă', 300)))), 'ghi chú đúng 300 ký tự');
select pg_temp.want_ok(pg_temp.clear_sql(2, pg_temp.marked(2)), 'xoá điểm danh');
select pg_temp.want(pg_temp.marked(2) is null and pg_temp.rows(2) = '1:?,2:?,3:?', 'xoá rồi thì về chưa điểm danh');

select pg_temp.want_code(pg_temp.save_sql(3, jsonb_build_array(pg_temp.e(1, true))), 'điểm danh trước giờ học', 'session_not_markable');
select pg_temp.want_code(pg_temp.save_sql(5, jsonb_build_array(pg_temp.e(1, true))), 'điểm danh buổi đã huỷ', 'session_not_markable');
select pg_temp.want_code(pg_temp.save_sql(8, jsonb_build_array(pg_temp.e(5, true))), 'lớp đã kết thúc: buổi sau lúc kết thúc', 'session_not_markable');
select pg_temp.want_ok(pg_temp.save_sql(7, jsonb_build_array(pg_temp.e(5, true))), 'lớp đã kết thúc: buổi cũ vẫn điểm danh được');

-- The popup's question.
select pg_temp.want(pg_temp.due() = '2,3,12', 'popup: buổi đang diễn ra và sắp tới 30 phút của lớp mình', pg_temp.due());
select pg_temp.want((select e ->> 'class_name' = 'Lớp điểm danh 1' and (e ->> 'ends_at')::timestamptz = now() + interval '60 minutes'
  from jsonb_array_elements(attendance_due() -> 'sessions') e where (e ->> 'id')::uuid = pg_temp.u('s', 2)), 'popup: tên lớp và giờ kết thúc đúng');
select pg_temp.want((attendance_due() ->> 'now')::timestamptz = now(), 'popup: kèm đồng hồ server');
select pg_temp.want_ok(pg_temp.save_sql(2, jsonb_build_array(pg_temp.e(1, true))), 'điểm danh buổi đang diễn ra');
select pg_temp.want(pg_temp.due() = '3,12', 'popup: điểm danh rồi thì thôi hỏi', pg_temp.due());

-- A student who changes class stays on the old class's sheet.
reset role;
update students set class_id = pg_temp.u('class', 2) where id = pg_temp.u('hs', 3);
set local role authenticated;
select pg_temp.want(pg_temp.rows(1) = '1:other,2:?,3:true', 'em chuyển lớp vẫn ở buổi cũ', pg_temp.rows(1));
select pg_temp.want((select t ->> 'in_class' = 'false' from jsonb_array_elements(class_attendance(pg_temp.u('s', 1)) -> 'students') t where t ->> 'full_name' = 'HS 3'), 'em chuyển lớp có dấu đã rời lớp');
select pg_temp.want(pg_temp.rows(10) = '1:?,2:?', 'em chuyển lớp không hiện ở buổi chưa điểm danh', pg_temp.rows(10));
select pg_temp.want_ok(pg_temp.save_sql(1, jsonb_build_array(pg_temp.e(3, false, 'busy')), pg_temp.marked(1)), 'sửa buổi cũ của em đã chuyển lớp');
select pg_temp.want_code(pg_temp.save_sql(10, jsonb_build_array(pg_temp.e(3, true))), 'thêm em đã chuyển lớp vào buổi khác', 'invalid_attendance');

-- Who may call what.
create function pg_temp.calls(p_s integer) returns table (sql text, name text) language sql as
  $f$ values (format('select class_attendance(%L)', pg_temp.u('s', p_s)), 'xem điểm danh'),
             (pg_temp.save_sql(p_s, jsonb_build_array(pg_temp.e(1, true))), 'lưu điểm danh'),
             (pg_temp.clear_sql(p_s), 'xoá điểm danh') $f$;
select pg_temp.want_error(c.sql, 'buổi không tồn tại: ' || c.name, '42501') from pg_temp.calls(99) c;
select pg_temp.want_error('select * from class_attendance', 'client đọc thẳng class_attendance', '42501');
select pg_temp.want_error('delete from class_attendance', 'client xoá thẳng class_attendance', '42501');
select pg_temp.want_error(format('select class_attendance_open(%L, null)', pg_temp.u('s', 1)), 'client gọi hàm nội bộ', '42501');
select pg_temp.act_as(3);
select pg_temp.want_error(c.sql, 'GV B với buổi của GV A: ' || c.name, '42501') from pg_temp.calls(1) c;
select pg_temp.want(pg_temp.due() = '6', 'popup của GV B chỉ có lớp GV B', pg_temp.due());
select pg_temp.act_as(4);
select pg_temp.want_error(c.sql, 'học viên với buổi của lớp mình: ' || c.name, '42501') from pg_temp.calls(1) c;
select pg_temp.want_error('select attendance_due()', 'học viên gọi popup', '42501');
select pg_temp.act_as(5);
select pg_temp.want_error(c.sql, 'GV bị khoá với buổi lớp mình: ' || c.name, '42501') from pg_temp.calls(13) c;
select pg_temp.want_error('select attendance_due()', 'GV bị khoá gọi popup', '42501');
select pg_temp.act_as(1);
select pg_temp.want_ok(format('select class_attendance(%L)', pg_temp.u('s', 1)), 'admin xem điểm danh lớp của GV A');
select pg_temp.want_ok(pg_temp.save_sql(1, jsonb_build_array(pg_temp.e(1, true)), pg_temp.marked(1)), 'admin sửa điểm danh lớp của GV A');
select pg_temp.want_error('select attendance_due()', 'admin không có popup', '42501');
set local role anon;
select pg_temp.want_error(c.sql, 'anon: ' || c.name, '42501') from pg_temp.calls(1) c;
select pg_temp.want_error('select attendance_due()', 'anon gọi popup', '42501');
reset role;

-- Attendance holds its class, not its student.
delete from students where class_id = pg_temp.u('class', 3);
select pg_temp.want((select count(*) = 0 from class_attendance where session_id = pg_temp.u('s', 7)), 'xoá học viên thì xoá dòng điểm danh của em đó');
update students set class_id = null where class_id = pg_temp.u('class', 1);
select pg_temp.want_error(format('delete from classes where id = %L', pg_temp.u('class', 1)), 'lớp đã có điểm danh thì không xoá được', '23503');
select pg_temp.want_ok(format('delete from classes where id = %L', pg_temp.u('class', 4)), 'lớp có buổi mà chưa điểm danh thì xoá được');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
delete from _r where label like 'PROBE%';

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
  raise notice '  ✓ %/% phép thử điểm danh đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
