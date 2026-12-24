\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
-- Only this test's fixture students: the DB may already hold real study_checks rows.
create temp view _checks as select * from public.study_checks where student_id::text like 'dddddddd-%';

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Passes only when the SQL raises an error whose message starts with the given token.
create or replace function pg_temp.err(sql text, label text, token text) returns void as $f$
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi]', false);
  exception when others then
    insert into _r values (label || ' [' || sqlerrm || ']', sqlerrm like token || '%');
  end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('dddddddd-0000-4000-8000-0000000000e0', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-study-test@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into exams (id, title, created_by, created_at, is_disabled) values
  ('dddddddd-0000-4000-8000-000000000001', '[STUDY-TEST] Đề A', 'dddddddd-0000-4000-8000-0000000000e0', '2100-01-02', false),
  ('dddddddd-0000-4000-8000-000000000002', '[STUDY-TEST] Đề B ẩn', 'dddddddd-0000-4000-8000-0000000000e0', '2100-01-01', true);

insert into question_groups (id, exam_id, part, order_index, transcript) values
  ('dddddddd-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000001', 5, 0, null),
  ('dddddddd-0000-4000-8000-0000000000a2', 'dddddddd-0000-4000-8000-000000000001', 5, 1, null),
  ('dddddddd-0000-4000-8000-0000000000a3', 'dddddddd-0000-4000-8000-000000000001', 3, 0, 'TRANSCRIPT-G3'),
  ('dddddddd-0000-4000-8000-0000000000a4', 'dddddddd-0000-4000-8000-000000000001', 2, 0, 'TRANSCRIPT-G2'),
  ('dddddddd-0000-4000-8000-0000000000b1', 'dddddddd-0000-4000-8000-000000000002', 5, 0, null);

insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer, explanation) values
  ('dddddddd-0000-4000-8000-000000000101', 'dddddddd-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000001', 5, 101, 'a', 'b', 'c', 'd', 'A', 'EXPL-101'),
  ('dddddddd-0000-4000-8000-000000000102', 'dddddddd-0000-4000-8000-0000000000a2', 'dddddddd-0000-4000-8000-000000000001', 5, 102, 'a', 'b', 'c', 'd', 'A', 'EXPL-102'),
  ('dddddddd-0000-4000-8000-000000000032', 'dddddddd-0000-4000-8000-0000000000a3', 'dddddddd-0000-4000-8000-000000000001', 3, 32, 'a', 'b', 'c', 'd', 'A', 'EXPL-32'),
  ('dddddddd-0000-4000-8000-000000000033', 'dddddddd-0000-4000-8000-0000000000a3', 'dddddddd-0000-4000-8000-000000000001', 3, 33, 'a', 'b', 'c', 'd', 'B', 'EXPL-33'),
  ('dddddddd-0000-4000-8000-000000000034', 'dddddddd-0000-4000-8000-0000000000a3', 'dddddddd-0000-4000-8000-000000000001', 3, 34, 'a', 'b', 'c', 'd', 'C', 'EXPL-34');
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer) values
  ('dddddddd-0000-4000-8000-000000000007', 'dddddddd-0000-4000-8000-0000000000a4', 'dddddddd-0000-4000-8000-000000000001', 2, 7, 'a', 'b', 'c', 'A');
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer) values
  ('dddddddd-0000-4000-8000-0000000000b2', 'dddddddd-0000-4000-8000-0000000000b1', 'dddddddd-0000-4000-8000-000000000002', 5, 101, 'a', 'b', 'c', 'd', 'A');

insert into students (id, full_name, created_by) values
  ('dddddddd-0000-4000-8000-0000000000c1', 'HS thử study 1', 'dddddddd-0000-4000-8000-0000000000e0'),
  ('dddddddd-0000-4000-8000-0000000000c2', 'HS thử study 2', 'dddddddd-0000-4000-8000-0000000000e0');

-- ── start ──
create temp table _s1 as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[5, 3, 5]);
select pg_temp.want((select total from _s1) = 5 and (select done from _s1) = 0 and not (select all_done from _s1),
  'start: total = 2 (Part 5) + 3 (Part 3), done 0, chưa all_done');
select pg_temp.want((select parts from study_sessions where id = (select session_id from _s1)) = array[3, 5],
  'start: parts được sort + bỏ trùng');
create temp table _s1b as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[3, 5]);
select pg_temp.want((select session_id from _s1b) = (select session_id from _s1)
  and (select count(*) from study_sessions where student_id = 'dddddddd-0000-4000-8000-0000000000c1') = 1,
  'start lại cùng (đề, parts) tái dùng phiên mở, không tạo hàng mới');

select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[8])$$,
  'start: part 8 → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[]::integer[])$$,
  'start: parts rỗng → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', null)$$,
  'start: parts null → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[4])$$,
  'start: part đề không có câu → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000002', array[5])$$,
  'start: đề ẩn → PRACTICE_CLOSED', 'PRACTICE_CLOSED');
select pg_temp.err($$select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-0000000000ff', array[5])$$,
  'start: đề không tồn tại → PRACTICE_CLOSED', 'PRACTICE_CLOSED');

-- A second open session on different parts, to prove every open session of the exam is recounted.
create temp table _s2 as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[5]);
select pg_temp.want((select session_id from _s2) <> (select session_id from _s1), 'start: parts khác → phiên mở thứ hai');

-- ── check: input validation ──
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":"A","dddddddd-0000-4000-8000-000000000033":"B"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: thiếu câu của nhóm → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":"A","dddddddd-0000-4000-8000-000000000033":"B","dddddddd-0000-4000-8000-000000000034":"C","dddddddd-0000-4000-8000-000000000101":"A"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: thừa câu ngoài nhóm → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":"A","dddddddd-0000-4000-8000-000000000033":"B","dddddddd-0000-4000-8000-000000000101":"C"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: đủ số khoá nhưng một khoá thuộc nhóm khác → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":"E","dddddddd-0000-4000-8000-000000000033":"B","dddddddd-0000-4000-8000-000000000034":"C"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: giá trị ngoài A-D → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":1,"dddddddd-0000-4000-8000-000000000033":"B","dddddddd-0000-4000-8000-000000000034":"C"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: giá trị không phải chuỗi → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a3', '[]'::jsonb, 5)$$,
  (select session_id from _s1)), 'check: answers không phải object → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a4',
  '{"dddddddd-0000-4000-8000-000000000007":"A"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: nhóm Part 2 ngoài parts của phiên [3,5] → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c2', %L, 'dddddddd-0000-4000-8000-0000000000a1',
  '{"dddddddd-0000-4000-8000-000000000101":"A"}'::jsonb, 5)$$, (select session_id from _s1)),
  'check: phiên của em khác → BAD_SCOPE', 'BAD_SCOPE');

-- Part 2 accepts only A-C: open a [2] session and try D.
create temp table _s3 as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[2]);
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a4',
  '{"dddddddd-0000-4000-8000-000000000007":"D"}'::jsonb, 5)$$, (select session_id from _s3)),
  'check: Part 2 đáp án D → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.want((select count(*) from study_answers where student_id = 'dddddddd-0000-4000-8000-0000000000c1') = 0
  and (select count(*) from _checks) = 0, 'mọi lần check hỏng KHÔNG ghi gì (atomic)');

-- ── check: grading ──
create temp table _c1 as
  select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', (select session_id from _s1), 'dddddddd-0000-4000-8000-0000000000a1',
    '{"dddddddd-0000-4000-8000-000000000101":"A"}'::jsonb, 5000) as res;
select pg_temp.want((select res -> 'questions' -> 0 ->> 'is_correct' from _c1) = 'true'
  and (select res -> 'questions' -> 0 ->> 'correct_answer' from _c1) = 'A'
  and (select res -> 'questions' -> 0 ->> 'explanation' from _c1) = 'EXPL-101',
  'check: chấm đúng, trả correct_answer + explanation của nhóm vừa kiểm');
select pg_temp.want((select res -> 'session' ->> 'done' from _c1) = '1' and (select res -> 'session' ->> 'correct' from _c1) = '1'
  and (select res -> 'session' ->> 'total' from _c1) = '5', 'check: session done=1 correct=1 total=5');
select pg_temp.want((select done_count from study_sessions where id = (select session_id from _s2)) = 1
  and (select correct_count from study_sessions where id = (select session_id from _s2)) = 1,
  'check: phiên mở KHÁC cùng đề (parts [5]) cũng được đếm lại');
select pg_temp.want((select seconds from _checks limit 1) = 900, 'check: seconds 5000 bị kẹp về 900');

create temp table _c2 as
  select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', (select session_id from _s1), 'dddddddd-0000-4000-8000-0000000000a1',
    '{"dddddddd-0000-4000-8000-000000000101":"B"}'::jsonb, -5) as res;
select pg_temp.want((select res -> 'questions' -> 0 ->> 'is_correct' from _c2) = 'false'
  and (select count(*) from study_answers where student_id = 'dddddddd-0000-4000-8000-0000000000c1') = 1
  and (select selected from study_answers where student_id = 'dddddddd-0000-4000-8000-0000000000c1') = 'B',
  'check lại cùng nhóm ghi đè (vẫn 1 hàng study_answers)');
select pg_temp.want((select correct_count from study_sessions where id = (select session_id from _s1)) = 0
  and (select count(*) from _checks) = 2 and (select min(seconds) from _checks) = 0,
  'ghi đè → correct_count về 0; study_checks append-only (2 hàng), seconds -5 kẹp về 0');

-- Group of 3 + the other Part 5 group.
select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', (select session_id from _s1), 'dddddddd-0000-4000-8000-0000000000a3',
  '{"dddddddd-0000-4000-8000-000000000032":"A","dddddddd-0000-4000-8000-000000000033":"A","dddddddd-0000-4000-8000-000000000034":"C"}'::jsonb, null);
create temp table _c3 as
  select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', (select session_id from _s1), 'dddddddd-0000-4000-8000-0000000000a2',
    '{"dddddddd-0000-4000-8000-000000000102":"A"}'::jsonb, 10) as res;
select pg_temp.want((select res ->> 'transcript' from _c3) is null
  and (select res -> 'session' ->> 'done' from _c3) = '5' and (select res -> 'session' ->> 'correct' from _c3) = '3',
  'check nhóm 1 câu: transcript null; phiên [3,5] done 5/5, correct 3 (101 sai, 33 sai)');
select pg_temp.want((select (public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', (select session_id from _s1),
  'dddddddd-0000-4000-8000-0000000000a3', '{"dddddddd-0000-4000-8000-000000000032":"A","dddddddd-0000-4000-8000-000000000033":"B","dddddddd-0000-4000-8000-000000000034":"C"}'::jsonb, 1)) ->> 'transcript') = 'TRANSCRIPT-G3',
  'check nhóm Part 3: trả transcript của đúng nhóm đó');

-- ── all_done ──
create temp table _sessions_before as select count(*) as n from study_sessions;
create temp table _done as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[3, 5]);
select pg_temp.want((select all_done from _done) and (select session_id from _done) is null
  and (select count(*) from study_sessions) = (select n from _sessions_before),
  'start khi đã làm hết: all_done, session_id null, KHÔNG insert');

-- ── progress ──
select pg_temp.want((select done from public.study_progress('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001') where part = 5) = 2
  and (select total from public.study_progress('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001') where part = 3) = 3
  and (select done from public.study_progress('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001') where part = 2) = 0
  and (select count(*) from public.study_progress('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001')) = 3,
  'progress: done/total theo part, chỉ part có câu');
select pg_temp.want((select count(*) from public.study_progress('dddddddd-0000-4000-8000-0000000000c2', 'dddddddd-0000-4000-8000-000000000001') where done > 0) = 0,
  'progress: em khác không thấy tiến độ của em 1');

-- ── wrong (before reset) ──
insert into practice_attempts (id, exam_id, student_id, scope, parts, submitted_at, raw_correct, raw_total) values
  ('dddddddd-0000-4000-8000-0000000000d1', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000c1', 'part', array[7], '2020-01-01', 0, 1);
insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  ('dddddddd-0000-4000-8000-0000000000d1', 'dddddddd-0000-4000-8000-000000000032', 'D', false);
insert into practice_attempts (id, exam_id, student_id, scope, parts) values
  ('dddddddd-0000-4000-8000-0000000000d2', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000c1', 'part', array[2]);
insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  ('dddddddd-0000-4000-8000-0000000000d2', 'dddddddd-0000-4000-8000-000000000007', 'B', false);

update study_answers set selected = 'A', is_correct = false
 where student_id = 'dddddddd-0000-4000-8000-0000000000c1' and question_id = 'dddddddd-0000-4000-8000-000000000033';
-- State now: study 101=B(wrong) 102=A 32=A 33=A(wrong) 34=C; practice(2020, submitted) 32=D(wrong); unsubmitted attempt 7=B.
create temp table _w1 as select * from public.student_wrong_questions('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001');
select pg_temp.want((select array_agg(question_id order by question_id) from _w1)
  = array['dddddddd-0000-4000-8000-000000000033', 'dddddddd-0000-4000-8000-000000000101']::uuid[],
  'wrong: study mới hơn thắng practice cũ (32 đúng lại → mất); lượt CHƯA nộp không tính; câu 33, 101 sai');
select pg_temp.want((select selected from _w1 where question_id = 'dddddddd-0000-4000-8000-000000000101') = 'B',
  'wrong: trả lựa chọn của em');
update questions set correct_answer = 'B' where id = 'dddddddd-0000-4000-8000-000000000101';
select pg_temp.want(not exists (select 1 from public.student_wrong_questions('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001')
  where question_id = 'dddddddd-0000-4000-8000-000000000101'),
  'wrong: GV sửa đáp án thành B → câu 101 tự rời danh sách (chấm lại theo đáp án hiện tại)');
update questions set correct_answer = 'A' where id = 'dddddddd-0000-4000-8000-000000000101';
select pg_temp.want((select count(*) from public.student_wrong_questions('dddddddd-0000-4000-8000-0000000000c2', 'dddddddd-0000-4000-8000-000000000001')) = 0,
  'wrong: em khác không thấy câu sai của em 1');
-- Practice newer than study: flip q33's practice attempt to the future so it wins.
insert into practice_attempts (id, exam_id, student_id, scope, parts, submitted_at, raw_correct, raw_total) values
  ('dddddddd-0000-4000-8000-0000000000d3', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000c1', 'part', array[3], '2100-01-01', 1, 1);
insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  ('dddddddd-0000-4000-8000-0000000000d3', 'dddddddd-0000-4000-8000-000000000033', 'B', true);
select pg_temp.want(not exists (select 1 from public.student_wrong_questions('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001')
  where question_id = 'dddddddd-0000-4000-8000-000000000033'),
  'wrong: thi thử nộp mới hơn study → thắng (33 đúng lại → mất)');

-- ── reset ──
select pg_temp.want(public.study_reset_parts('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[5]) = 2,
  'reset [5]: xoá đúng 2 đáp án Part 5');
select pg_temp.want((select count(*) from study_answers where student_id = 'dddddddd-0000-4000-8000-0000000000c1') = 3,
  'reset: đáp án Part 3 còn nguyên');
select pg_temp.want((select closed_at is not null from study_sessions where id = (select session_id from _s1))
  and (select closed_at is not null from study_sessions where id = (select session_id from _s2))
  and (select closed_at is null from study_sessions where id = (select session_id from _s3)),
  'reset: đóng phiên giao với Part 5 ([3,5], [5]); phiên [2] vẫn mở');
select pg_temp.want((select done_count from study_sessions where id = (select session_id from _s1)) = 5
  and (select total_count from study_sessions where id = (select session_id from _s1)) = 5,
  'reset: phiên đã đóng GIỮ snapshot cho lịch sử (5/5)');
select pg_temp.want((select count(*) from _checks) = 5, 'reset: study_checks không bị đụng');
create temp table _s4 as
  select * from public.study_start_session('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[3, 5]);
select pg_temp.want((select session_id from _s4) not in (select session_id from _s1) and (select done from _s4) = 3 and (select total from _s4) = 5,
  'start sau reset: phiên MỚI (done 3/5: Part 3 còn nguyên)');
select pg_temp.err($$select public.study_reset_parts('dddddddd-0000-4000-8000-0000000000c1', 'dddddddd-0000-4000-8000-000000000001', array[9])$$,
  'reset: part 9 → BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a1',
  '{"dddddddd-0000-4000-8000-000000000101":"A"}'::jsonb, 1)$$, (select session_id from _s1)),
  'check trên phiên ĐÃ ĐÓNG → BAD_SCOPE', 'BAD_SCOPE');

-- Hidden exam blocks check on an already open session.
update exams set is_disabled = true where id = 'dddddddd-0000-4000-8000-000000000001';
select pg_temp.err(format($$select public.study_check_group('dddddddd-0000-4000-8000-0000000000c1', %L, 'dddddddd-0000-4000-8000-0000000000a1',
  '{"dddddddd-0000-4000-8000-000000000101":"A"}'::jsonb, 1)$$, (select session_id from _s4)),
  'check khi đề bị ẩn → PRACTICE_CLOSED', 'PRACTICE_CLOSED');
update exams set is_disabled = false where id = 'dddddddd-0000-4000-8000-000000000001';

-- ── vocab_exam_counts ──
insert into vocab_cards (student_id, word, source_kind, exam_id, group_id, question_id) values
  ('dddddddd-0000-4000-8000-0000000000c1', 'study-test-a', 'practice', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000101'),
  ('dddddddd-0000-4000-8000-0000000000c1', 'study-test-b', 'practice', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000101'),
  ('dddddddd-0000-4000-8000-0000000000c1', 'study-test-d', 'practice', 'dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-0000000000b1', 'dddddddd-0000-4000-8000-0000000000b2'),
  ('dddddddd-0000-4000-8000-0000000000c2', 'study-test-e', 'practice', 'dddddddd-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-0000000000a1', 'dddddddd-0000-4000-8000-000000000101');
insert into vocab_cards (student_id, word, source_kind) values
  ('dddddddd-0000-4000-8000-0000000000c1', 'study-test-c', 'manual');
select pg_temp.want((select card_count from public.vocab_exam_counts('dddddddd-0000-4000-8000-0000000000c1') where exam_id = 'dddddddd-0000-4000-8000-000000000001') = 2
  and (select card_count from public.vocab_exam_counts('dddddddd-0000-4000-8000-0000000000c1') where exam_id = 'dddddddd-0000-4000-8000-000000000002') = 1
  and (select count(*) from public.vocab_exam_counts('dddddddd-0000-4000-8000-0000000000c1')) = 2,
  'vocab_exam_counts: đếm theo đề, bỏ thẻ không có đề, không lẫn em khác');

-- ── privileges + RLS ──
select pg_temp.want(
  not exists (
    select 1 from (values
      ('public.study_start_session(uuid, uuid, integer[])'),
      ('public.study_check_group(uuid, uuid, uuid, jsonb, integer)'),
      ('public.study_progress(uuid, uuid)'),
      ('public.study_reset_parts(uuid, uuid, integer[])'),
      ('public.student_wrong_questions(uuid, uuid)'),
      ('public.vocab_exam_counts(uuid)'),
      ('public.study_recount_sessions(uuid, uuid)')
    ) f(sig)
    where has_function_privilege('anon', f.sig, 'execute') or has_function_privilege('authenticated', f.sig, 'execute')
  ), 'anon/authenticated KHÔNG execute được 7 hàm');
select pg_temp.want(
  has_function_privilege('service_role', 'public.study_check_group(uuid, uuid, uuid, jsonb, integer)', 'execute')
  and has_function_privilege('service_role', 'public.student_wrong_questions(uuid, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.study_recount_sessions(uuid, uuid)', 'execute'),
  'ĐỐI CHỨNG: service_role execute được RPC công khai, KHÔNG execute helper nội bộ');
select pg_temp.want(
  (select count(*) from pg_tables where schemaname = 'public' and tablename in ('study_sessions', 'study_answers', 'study_checks') and rowsecurity) = 3
  and not exists (select 1 from pg_policy p join pg_class c on c.oid = p.polrelid
                   where c.relname in ('study_sessions', 'study_answers', 'study_checks')),
  '3 bảng study: RLS bật, KHÔNG policy (deny-all)');
select pg_temp.err($$insert into study_answers (student_id, question_id, selected, is_correct)
  values ('dddddddd-0000-4000-8000-0000000000c2', 'dddddddd-0000-4000-8000-000000000101', 'E', false)$$, 'study_answers: selected ngoài A-D bị CHECK chặn', 'new row');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want((select not passed from _r where label = 'PROBE-want'), 'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
delete from _r where label like 'PROBE%';

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% phép thử study-mode đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
