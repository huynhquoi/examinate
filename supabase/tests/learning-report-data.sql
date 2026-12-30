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

\o /dev/null
create function pg_temp.u(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('rdata-' || p_kind || p_n)::uuid $f$;
create function pg_temp.data(p_n integer, p_from date default '2026-11-04', p_to date default '2026-11-17', p_final uuid default null)
returns jsonb language sql stable as
  $f$ select learning_report_data(pg_temp.u('hs', p_n), pg_temp.u('class', 1), p_from, p_to, p_final) $f$;
create function pg_temp.part(d jsonb, p integer) returns text language sql immutable as
  $f$ select concat_ws('/', x ->> 'correct', x ->> 'answered', x ->> 'skipped') from jsonb_array_elements(d -> 'parts') x where (x ->> 'part')::integer = p $f$;
create function pg_temp.status(d jsonb, p_due text) returns text language sql stable as
  $f$ select x ->> 'status' from jsonb_array_elements(d -> 'assignments') x where (x ->> 'due_at')::timestamptz = p_due::timestamptz $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'rdata-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 2) n;
insert into profiles (user_id, role) select pg_temp.u('user', n), (array['admin', 'teacher'])[n] from generate_series(1, 2) n;
insert into classes (id, name, teacher_id) values (pg_temp.u('class', 1), 'Lớp số liệu', pg_temp.u('user', 2)), (pg_temp.u('class', 2), 'Lớp số liệu khác', pg_temp.u('user', 2));
-- 1 has everything, 2 has nothing at all, 3 only a total entry score and one full test.
insert into students (id, full_name, student_code, class_id, created_by, entry_total, entry_listening, entry_reading) values
  (pg_temp.u('hs', 1), 'Rd Đủ Số Liệu', 'RD1', pg_temp.u('class', 1), pg_temp.u('user', 1), 400, 200, 200),
  (pg_temp.u('hs', 2), 'Rd Trống', null, pg_temp.u('class', 1), pg_temp.u('user', 1), null, null, null),
  (pg_temp.u('hs', 3), 'Rd Chỉ Tổng', null, pg_temp.u('class', 1), pg_temp.u('user', 1), 600, null, null);
insert into student_goals (student_id, target_total) values (pg_temp.u('hs', 1), 750);

-- Exam 1: 4 questions of Part 5 and 3 of Part 1. Exam 2 is hidden. Exam 3 is never done.
insert into exams (id, title, created_by, is_disabled) select pg_temp.u('exam', n), 'Rd đề ' || n, pg_temp.u('user', 1), n in (2, 4) from generate_series(1, 4) n;
insert into question_groups (id, exam_id, part, order_index) values
  (pg_temp.u('grp', 1), pg_temp.u('exam', 1), 1, 0), (pg_temp.u('grp', 5), pg_temp.u('exam', 1), 5, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
select pg_temp.u('q', no), pg_temp.u('grp', p), pg_temp.u('exam', 1), p, no, 'a', 'b', 'c', 'd', 'A'
  from (values (1, 1), (1, 2), (1, 3), (5, 101), (5, 102), (5, 103), (5, 104)) x(p, no);

-- 1 and 2 sit exactly on the first and last instant of the period, 3 and 4 just outside, 5 and 6 inside, 7 by Part, 8 unfinished.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, scaled_listening, scaled_reading, total_score) values
  (pg_temp.u('att', 1), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-03 20:00+07', '2026-11-04 00:00+07', 200, 210, 410),
  (pg_temp.u('att', 2), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-17 20:00+07', '2026-11-17 23:59:59.999998+07', 300, 300, 600),
  (pg_temp.u('att', 3), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-03 20:00+07', '2026-11-03 23:59:59.999999+07', 5, 5, 10),
  (pg_temp.u('att', 4), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-17 20:00+07', '2026-11-18 00:00+07', 495, 495, 990),
  (pg_temp.u('att', 5), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-10 08:00+07', '2026-11-10 10:00+07', 350, 350, 700),
  (pg_temp.u('att', 6), pg_temp.u('exam', 2), pg_temp.u('hs', 1), 'full', null, '2026-11-12 08:00+07', '2026-11-12 10:00+07', 250, 251, 501),
  (pg_temp.u('att', 7), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'part', '{5}', '2026-11-11 08:00+07', '2026-11-11 10:00+07', null, null, null),
  (pg_temp.u('att', 8), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-13 08:00+07', null, null, null, null),
  (pg_temp.u('att', 9), pg_temp.u('exam', 1), pg_temp.u('hs', 3), 'full', null, '2026-11-10 08:00+07', '2026-11-10 10:00+07', 250, 250, 500);
-- Attempt 1: Part 1 is 1 right 1 wrong 1 skipped, Part 5 is 2 right 2 skipped. Attempt 7: 1 right, 3 wrong. Attempts 2 and 5: all skipped.
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.u('att', a), pg_temp.u('q', no), case when ok then 'A' else 'B' end, ok
  from (values (1, 1, true), (1, 2, false), (1, 101, true), (1, 102, true),
               (7, 101, true), (7, 102, false), (7, 103, false), (7, 104, false), (3, 1, true), (8, 1, true)) x(a, no, ok);

-- Told apart by due time: done on time, done late, done only after the period, overdue, hidden and done, hidden and not done,
-- made before the period, made after it, another class's.
insert into assignments (id, class_id, kind, exam_id, parts, created_at, due_at, assigned_by)
select pg_temp.u('asg', n), pg_temp.u('class', c), 'exam', pg_temp.u('exam', e), parts::integer[], made::timestamptz, due::timestamptz, pg_temp.u('user', 2)
  from (values (1, 1, 1, null, '2026-11-09 08:00+07', '2026-11-20 08:00+07'), (2, 1, 1, '{5}', '2026-11-04 08:00+07', '2026-11-08 08:00+07'),
               (3, 1, 1, null, '2026-11-17 23:59:59.999999+07', '2026-11-30 08:00+07'), (4, 1, 3, null, '2026-11-05 08:00+07', '2026-11-06 08:00+07'),
               (5, 1, 2, null, '2026-11-05 08:00+07', '2026-11-13 08:00+07'), (6, 1, 4, null, '2026-11-05 08:00+07', '2026-11-14 08:00+07'),
               (7, 1, 1, null, '2026-11-03 23:00+07', '2026-11-15 08:00+07'), (8, 1, 1, null, '2026-11-18 00:00+07', '2026-11-21 08:00+07'),
               (9, 2, 1, null, '2026-11-09 08:00+07', '2026-11-16 08:00+07')) x(n, c, e, parts, made, due);

-- Three kinds of work on one day are one day; 13 November 00:30 is still the 12th in UTC; the work on 1 November is outside.
insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count)
values (pg_temp.u('ses', 1), pg_temp.u('hs', 1), pg_temp.u('exam', 1), '{5}', 4, 1, 0);
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
select pg_temp.u('hs', 1), pg_temp.u('ses', 1), pg_temp.u('exam', 1), pg_temp.u('grp', 5), 5, 1, 0, 5, t::timestamptz
  from unnest(array['2026-11-10 09:00+07', '2026-11-13 00:30+07', '2026-11-16 00:30+07', '2026-11-01 09:00+07']) t;
insert into vocab_review_events (student_id, reviewed_at) values (pg_temp.u('hs', 1), '2026-11-10 21:00+07'), (pg_temp.u('hs', 1), '2026-11-06 21:00+07');
insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at)
values (pg_temp.u('hs', 1), pg_temp.u('exam', 1), pg_temp.u('grp', 1), 'auto', 'a [b]', '["b"]', 1, 1, 5, '2026-11-10 22:00+07');

create temp table _d as select pg_temp.data(1) as d;
select pg_temp.want(d #>> '{student,name}' = 'Rd Đủ Số Liệu' and d #>> '{student,code}' = 'RD1' and d #>> '{class,name}' = 'Lớp số liệu', 'tên, mã, lớp') from _d;
select pg_temp.want(d #> '{class,teacher_name}' = 'null', 'giáo viên chưa có tên thì để trống, không lộ email') from _d;
select pg_temp.want((select count(*) from _d where d::text like '%@%') = 0, 'báo cáo không chứa email nào');
insert into students (id, full_name, user_id, created_by) values (pg_temp.u('hs', 9), 'Cô Số Liệu', pg_temp.u('user', 2), pg_temp.u('user', 1));
select pg_temp.want(pg_temp.data(1) #>> '{class,teacher_name}' = 'Cô Số Liệu', 'tên giáo viên lấy từ hồ sơ');
select pg_temp.want(array(select (t ->> 'total')::integer from jsonb_array_elements(d -> 'trend') t) = '{410,700,501,600}',
                    'full test cũ tới mới, gồm đúng hai mép ngày, bỏ ngoài kỳ và lượt dở') from _d;
select pg_temp.want(d ->> 'full_count' = '4' and d ->> 'part_count' = '1', 'số bài đã nộp trong kỳ') from _d;
select pg_temp.want(d ->> 'best' = '700' and d ->> 'average' = '553' and d ->> 'recent_average' = '600' and d ->> 'recent_count' = '3',
                    'cao nhất, trung bình, trung bình 3 bài gần nhất', concat_ws('/', d ->> 'best', d ->> 'average', d ->> 'recent_average')) from _d;
select pg_temp.want(d -> 'final' = 'null' and d -> 'gain' = 'null', 'chưa chọn bài cuối khoá') from _d;
select pg_temp.want(d ->> 'target_total' = '750' and d #>> '{entry,total}' = '400', 'mục tiêu và điểm đầu vào') from _d;
select pg_temp.want(d #>> '{final,total}' = '501' and d ->> 'gain' = '101', 'mức tăng = bài cuối khoá trừ đầu vào') from pg_temp.data(1, p_final => pg_temp.u('att', 6)) d;
select pg_temp.want(d ->> 'gain' = '-100' and d #> '{entry,listening}' = 'null' and d ->> 'recent_count' = '1', 'điểm giảm; đầu vào chỉ có tổng; một full test')
  from pg_temp.data(3, p_final => pg_temp.u('att', 9)) d;
select pg_temp.want(d -> 'final' = 'null' and d -> 'gain' = 'null', 'bài cuối khoá ngoài kỳ thì coi như chưa có') from pg_temp.data(1, p_final => pg_temp.u('att', 4)) d;

-- Part 1: four full tests, exam 2 has no questions, so 3 x 3 = 9 questions, 2 answered. Part 5: 3 x 4 + 4 = 16, 6 answered.
select pg_temp.want(pg_temp.part(d, 1) = '1/2/7', 'Part 1 đúng/đã trả lời/bỏ trống', pg_temp.part(d, 1)) from _d;
select pg_temp.want(pg_temp.part(d, 5) = '3/6/10', 'Part 5 cộng cả bài theo Part', pg_temp.part(d, 5)) from _d;
select pg_temp.want(jsonb_array_length(d -> 'parts') = 2, 'Part không có câu thì không có dòng') from _d;

select pg_temp.want(pg_temp.status(d, '2026-11-20 08:00+07') = 'on_time', 'bài giao xong đúng hạn') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-08 08:00+07') = 'late', 'bài giao theo Part xong trễ') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-30 08:00+07') = 'open' and not exists (
  select 1 from jsonb_array_elements(d -> 'assignments') x where x ->> 'due_at' like '2026-11-30%' and x -> 'completed_at' <> 'null'),
  'bài giao cuối kỳ, làm sau kỳ thì tính là chưa xong') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-30 08:00+07') = 'open', 'hạn sau kỳ thì không phải quá hạn của kỳ này') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-06 08:00+07') = 'overdue', 'quá hạn chưa làm') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-13 08:00+07') = 'on_time', 'đề đã ẩn nhưng đã làm thì vẫn có') from _d;
select pg_temp.want(pg_temp.status(d, '2026-11-14 08:00+07') is null, 'đề đã ẩn và chưa làm thì không có') from _d;
select pg_temp.want(d -> 'assignment_counts' = '{"total": 5, "on_time": 2, "late": 1, "open": 1, "overdue": 1}', 'tổng hợp bài giao, bỏ bài ngoài kỳ và lớp khác',
                    (d -> 'assignment_counts')::text) from _d;

select pg_temp.want(d ->> 'study_days' = '8', 'số ngày học theo giờ Việt Nam, mỗi ngày đếm một lần', d ->> 'study_days') from _d;

select pg_temp.want(d ->> 'full_count' = '0' and d -> 'trend' = '[]' and d -> 'parts' = '[]' and d -> 'best' = 'null' and d -> 'average' = 'null'
                    and d ->> 'recent_count' = '0' and d ->> 'study_days' = '0' and d -> 'target_total' = 'null' and d #> '{entry,total}' = 'null'
                    and d #>> '{assignment_counts,overdue}' is not null, 'em chưa có gì: số đếm là 0, điểm là null') from pg_temp.data(2) d;
select pg_temp.want(d #>> '{assignment_counts,total}' = '0' and d -> 'assignments' = '[]',
                    'kỳ một ngày, không có bài giao') from pg_temp.data(2, '2025-01-01', '2025-01-01') d;
select pg_temp.want(d ->> 'study_days' = '0' and d -> 'parts' = '[]', 'kỳ hoàn toàn trong tương lai không có số nào')
  from pg_temp.data(1, (now() at time zone 'Asia/Saigon')::date + 5, (now() at time zone 'Asia/Saigon')::date + 9) d;

-- One rule for "done": a period up to today must agree with the list on the student page.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', 2), 'role', 'authenticated')::text, true);
create temp table _both as
  select pg_temp.data(1, '2026-11-01', (now() at time zone 'Asia/Saigon')::date) as report,
         public.student_assignment_list(pg_temp.u('hs', 1)) as list;
select pg_temp.want((report #>> '{assignment_counts,on_time}')::integer + (report #>> '{assignment_counts,late}')::integer
    = (select count(*) from jsonb_array_elements(list) x where x -> 'completed_at' <> 'null'), 'số bài đã xong khớp trang học viên') from _both;
select pg_temp.want(not exists (
    select 1 from jsonb_array_elements(list) x where not (x ->> 'is_hidden')::boolean and not exists (
      select 1 from jsonb_array_elements(report -> 'assignments') y
       where y ->> 'due_at' = x ->> 'due_at' and y -> 'completed_at' = x -> 'completed_at')), 'từng bài giao có cùng lúc xong') from _both;

-- Attendance. The class of the fixtures above had no session yet.
select pg_temp.want(d ? 'attendance' and d -> 'attendance' = 'null', 'lớp không có buổi nào trong kỳ thì attendance là null') from pg_temp.data(1) d;
insert into class_sessions (id, class_id, source, status, original_starts_at, starts_at, duration_minutes, change_reason, changed_at, marked_at, created_at)
select pg_temp.u('s', n), pg_temp.u('class', c), 'schedule', st, at::timestamptz, at::timestamptz, 90,
       case when st = 'cancelled' then 'holiday' end, case when st = 'cancelled' then now() end,
       case when marked then at::timestamptz + interval '1 hour' end, made::timestamptz
  from (values
    (1, 1, 'scheduled', '2026-11-04 00:00+07', true, '2026-10-01'),   -- first minute of the period
    (2, 1, 'scheduled', '2026-11-03 23:59+07', true, '2026-10-01'),   -- one minute too early
    (3, 1, 'scheduled', '2026-11-17 23:59+07', true, '2026-10-01'),   -- last minute
    (4, 1, 'scheduled', '2026-11-18 00:00+07', true, '2026-10-01'),   -- one minute too late
    (5, 1, 'scheduled', '2026-11-10 19:00+07', true, '2026-10-01'),
    (6, 1, 'cancelled', '2026-11-11 19:00+07', false, '2026-10-01'),
    (7, 1, 'scheduled', '2026-11-12 19:00+07', false, '2026-10-01'),  -- forgotten
    (8, 1, 'scheduled', '2026-11-13 19:00+07', false, '2026-11-20'),  -- created after it happened
    (9, 2, 'scheduled', '2026-11-12 19:00+07', false, '2026-10-01'),  -- another class, below
    (10, 2, 'scheduled', '2026-11-10 19:00+07', true, '2026-10-01')
  ) x(n, c, st, at, marked, made);
insert into class_attendance (session_id, student_id, is_present, absence_reason, absence_note) values
  (pg_temp.u('s', 3), pg_temp.u('hs', 1), false, 'other', 'về quê'),
  (pg_temp.u('s', 1), pg_temp.u('hs', 1), false, 'sick', null),
  (pg_temp.u('s', 2), pg_temp.u('hs', 1), false, 'busy', null),
  (pg_temp.u('s', 4), pg_temp.u('hs', 1), false, 'busy', null),
  (pg_temp.u('s', 5), pg_temp.u('hs', 1), true, null, null),
  (pg_temp.u('s', 10), pg_temp.u('hs', 1), false, 'busy', null),
  (pg_temp.u('s', 3), pg_temp.u('hs', 3), true, null, null);
create temp table _att as select pg_temp.data(1) -> 'attendance' as a;
select pg_temp.want(a - 'absences' = '{"marked": 3, "present": 1, "absent": 2, "unmarked": 1}',
  'đếm buổi trong kỳ theo giờ Việt Nam, bỏ buổi huỷ, buổi sinh cho ngày đã qua và lớp khác', a::text) from _att;
select pg_temp.want(a -> 'absences' = jsonb_build_array(
    jsonb_build_object('starts_at', '2026-11-04 00:00+07'::timestamptz, 'reason', 'sick', 'note', null),
    jsonb_build_object('starts_at', '2026-11-17 23:59+07'::timestamptz, 'reason', 'other', 'note', 'về quê')),
  'buổi nghỉ xếp theo ngày, kèm mã lý do và ghi chú') from _att;
select pg_temp.want(d -> 'attendance' = '{"marked": 1, "present": 1, "absent": 0, "unmarked": 0, "absences": []}',
  'em vào lớp giữa chừng chỉ tính từ buổi có tên em, kể cả buổi quên điểm danh', d ->> 'attendance') from pg_temp.data(3) d;
select pg_temp.want(d -> 'attendance' = '{"marked": 0, "present": 0, "absent": 0, "unmarked": 1, "absences": []}',
  'em chưa được điểm danh buổi nào', d ->> 'attendance') from pg_temp.data(2) d;
select pg_temp.want(d -> 'attendance' = 'null', 'kỳ không có buổi nào thì null, dù lớp có buổi ở kỳ khác')
  from pg_temp.data(1, '2026-11-05', '2026-11-09') d;
select pg_temp.want(d -> 'attendance' = 'null', 'kỳ chỉ có buổi đã huỷ thì null') from pg_temp.data(1, '2026-11-11', '2026-11-11') d;
update classes set ended_at = '2026-11-12 12:00+07' where id = pg_temp.u('class', 1);
select pg_temp.want(d #>> '{attendance,unmarked}' = '0', 'lớp kết thúc trước buổi đó thì không tính là chưa điểm danh') from pg_temp.data(1) d;
update classes set ended_at = null where id = pg_temp.u('class', 1);
select pg_temp.want(sum((x ->> 'unmarked')::boolean::integer) = 1, 'chưa điểm danh khớp với tab Lịch học', sum((x ->> 'unmarked')::boolean::integer)::text)
  from jsonb_array_elements(public.class_schedule(pg_temp.u('class', 1)) -> 'sessions') x;
update students set class_id = pg_temp.u('class', 2) where id = pg_temp.u('hs', 1);
select pg_temp.want(d -> 'attendance' = a, 'em chuyển lớp: báo cáo lớp cũ vẫn đúng buổi của lớp cũ') from pg_temp.data(1) d, _att;
-- Moved across the period end: session 5 (present) goes out, session 4 (absent) comes in.
update class_sessions set starts_at = '2026-11-18 19:00+07', change_reason = 'holiday', changed_at = now() where id = pg_temp.u('s', 5);
update class_sessions set starts_at = '2026-11-16 19:00+07', change_reason = 'holiday', changed_at = now() where id = pg_temp.u('s', 4);
select pg_temp.want((d -> 'attendance') - 'absences' = '{"marked": 3, "present": 0, "absent": 3, "unmarked": 1}',
  'buổi đã dời tính theo ngày học thật, không theo ngày gốc', d ->> 'attendance') from pg_temp.data(1) d;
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
  raise notice '  ✓ %/% phép thử số liệu báo cáo đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
