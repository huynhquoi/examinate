-- Test 4 RPC thống kê luyện tập theo ĐỀ và theo GV:
--   `practice_exam_summary`, `practice_exam_weak_questions` (theo-đề, gate raise
--   42501), `practice_dashboard_overview`, `practice_top_wrong_questions` (toàn
--   hệ thống, gate là mệnh đề WHERE — 0 hàng, không lỗi, cho GV khác).
--
-- BỐN THỨ FILE NÀY BẢO VỆ:
--
--   1. GV chỉ đọc được thống kê luyện tập của ĐỀ MÌNH / GV MÌNH — không đọc được
--      của GV khác (2 hàm theo-đề raise 42501; 2 hàm toàn hệ thống trả 0 hàng).
--   2. `avg_raw_percent` là trung bình CÓ TRỌNG SỐ (sum/sum), KHÔNG PHẢI avg() của
--      tỷ lệ từng lượt — trộn 1 lượt full 40% với 1 lượt part 90% phải ra một con
--      số khác hẳn trung bình-của-tỷ-lệ (0.65).
--   3. `avg_total_score` CHỈ tính trên lượt `scope='full'` đã nộp — lượt `part`
--      không có `total_score` (CHECK `practice_scaled_only_for_full`).
--   4. Lượt CHƯA NỘP (`submitted_at is null`) không được tính vào bất kỳ con số nào.
--   5. `practice_top_wrong_questions` gộp theo `(exam_id, question_no, part)` —
--      hai đề cùng có câu 101 KHÔNG được trộn thành một hàng.
--   6. `practice_dashboard_overview` dùng LEFT JOIN — đề chưa ai luyện vẫn hiện
--      với số 0, không bị lọc mất.
--   7. Output 4 hàm KHÔNG chứa question_text/correct_answer/explanation/transcript.
--
-- Chạy: bash scripts/run-sql-tests.sh local supabase/tests/practice-dashboard-stats.sql

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
-- Section anon/authenticated cần ghi vào bảng tạm này khi đang đóng vai role đó.
grant all on _r to anon, authenticated;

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

-- ── Bối cảnh ─────────────────────────────────────────────────────────────────
-- GV A sở hữu 3 đề (A1: 3 lượt trộn full+part, có lượt chưa nộp; A2: 1 lượt full;
-- A3: 0 lượt — kiểm left join). GV B không sở hữu đề nào.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-0000-4000-8000-0000000000d1'::uuid, 'gv-a-dash@test.local'),
  ('bbbbbbbb-0000-4000-8000-0000000000d2'::uuid, 'gv-b-dash@test.local')
) as u(id, email);

insert into exams (id, title, created_by, practice_enabled) values
  ('d1000000-0000-4000-8000-00000000a001', 'Đề A1', 'aaaaaaaa-0000-4000-8000-0000000000d1', true),
  ('d1000000-0000-4000-8000-00000000a002', 'Đề A2', 'aaaaaaaa-0000-4000-8000-0000000000d1', true),
  -- A3: đã bật luyện tập nhưng CHƯA AI luyện — kiểm left join trong overview.
  ('d1000000-0000-4000-8000-00000000a003', 'Đề A3', 'aaaaaaaa-0000-4000-8000-0000000000d1', true);

insert into question_groups (id, exam_id, part, order_index) values
  ('d3000000-0000-4000-8000-0000000a1000', 'd1000000-0000-4000-8000-00000000a001', 5, 0),
  ('d3000000-0000-4000-8000-0000000a2000', 'd1000000-0000-4000-8000-00000000a002', 5, 0);

-- A1 có 2 câu (101, 102); A2 có 1 câu CÙNG question_no 101 — câu số cố định theo
-- cấu trúc TOEIC nên trùng question_no giữa 2 đề khác nhau là chuyện bình thường.
insert into questions (id, group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer, explanation) values
  ('d4000000-0000-4000-8000-0000000a1101', 'd3000000-0000-4000-8000-0000000a1000',
   'd1000000-0000-4000-8000-00000000a001', 5, 101, 'a', 'b', 'c', 'd', 'B', 'BI MAT A1-101'),
  ('d4000000-0000-4000-8000-0000000a1102', 'd3000000-0000-4000-8000-0000000a1000',
   'd1000000-0000-4000-8000-00000000a001', 5, 102, 'a', 'b', 'c', 'd', 'C', 'BI MAT A1-102'),
  ('d4000000-0000-4000-8000-0000000a2101', 'd3000000-0000-4000-8000-0000000a2000',
   'd1000000-0000-4000-8000-00000000a002', 5, 101, 'a', 'b', 'c', 'd', 'A', 'BI MAT A2-101');

insert into students (id, full_name, created_by) values
  ('d2000000-0000-4000-8000-000000000001', 'HS Mot', 'aaaaaaaa-0000-4000-8000-0000000000d1'),
  ('d2000000-0000-4000-8000-000000000002', 'HS Hai', 'aaaaaaaa-0000-4000-8000-0000000000d1');

-- attempt1: A1, HS1, scope=full, ĐÃ NỘP, 80/200, total_score=550
-- attempt2: A1, HS2, scope=part [5], ĐÃ NỘP, 27/30, không có total_score
-- attempt3: A1, HS1, scope=part [5], CHƯA NỘP — không được tính vào bất kỳ số nào
-- attempt4: A2, HS1, scope=full, ĐÃ NỘP, 100/200, total_score=400
insert into practice_attempts (id, exam_id, student_id, scope, parts,
                               started_at, submitted_at, raw_correct, raw_total, total_score) values
  ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-00000000a001',
   'd2000000-0000-4000-8000-000000000001', 'full', null, now(), now(), 80, 200, 550),
  ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-00000000a001',
   'd2000000-0000-4000-8000-000000000002', 'part', array[5], now(), now(), 27, 30, null),
  ('d5000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-00000000a001',
   'd2000000-0000-4000-8000-000000000001', 'part', array[5], now(), null, null, null, null),
  ('d5000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-00000000a002',
   'd2000000-0000-4000-8000-000000000001', 'full', null, now(), now(), 100, 200, 400);

insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  -- attempt1 (đã nộp): câu 101 ĐÚNG, câu 102 SAI
  ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-0000000a1101', 'B', true),
  ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-0000000a1102', 'A', false),
  -- attempt2 (đã nộp): câu 101 SAI, câu 102 SAI
  ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-0000000a1101', 'A', false),
  ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-0000000a1102', 'A', false),
  -- attempt3 (CHƯA NỘP): trả lời đúng câu 101, nhưng KHÔNG được tính
  ('d5000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-0000000a1101', 'B', true),
  -- attempt4 (A2, đã nộp): câu 101 SAI
  ('d5000000-0000-4000-8000-000000000004', 'd4000000-0000-4000-8000-0000000a2101', 'B', false);

\o /dev/null

-- ════════════════════════════════════════════════════════════════════════════
-- GV A đọc thống kê đề của mình
-- ════════════════════════════════════════════════════════════════════════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-0000000000d1","role":"authenticated"}';

-- ── practice_exam_summary ───────────────────────────────────────────────────
create temp table _sum_a1 as
select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a001');

select pg_temp.want((select total_attempts from _sum_a1) = 3,
  'A1: total_attempts = 3', (select total_attempts::text from _sum_a1));
select pg_temp.want((select submitted_attempts from _sum_a1) = 2,
  'A1: submitted_attempts = 2 — lượt chưa nộp không tính',
  (select submitted_attempts::text from _sum_a1));
select pg_temp.want((select distinct_students from _sum_a1) = 2,
  'A1: distinct_students = 2', (select distinct_students::text from _sum_a1));
select pg_temp.want((select full_attempts from _sum_a1) = 1,
  'A1: full_attempts = 1 (chỉ attempt1 scope=full đã nộp)',
  (select full_attempts::text from _sum_a1));
select pg_temp.want((select avg_total_score from _sum_a1) = 550,
  'A1: avg_total_score = 550 (chỉ tính lượt full đã nộp)',
  (select avg_total_score::text from _sum_a1));
select pg_temp.want(
  (select round(avg_raw_percent, 4) from _sum_a1) = 0.4652,
  'A1: avg_raw_percent = 107/230 ≈ 0.4652 — TRỌNG SỐ, không phải avg(0.4, 0.9)=0.65',
  (select avg_raw_percent::text from _sum_a1));

create temp table _sum_a2 as
select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a002');
select pg_temp.want((select total_attempts from _sum_a2) = 1 and (select avg_total_score from _sum_a2) = 400,
  'A2: 1 lượt, avg_total_score = 400',
  (select format('%s/%s', total_attempts, avg_total_score) from _sum_a2));

create temp table _sum_a3 as
select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a003');
select pg_temp.want(
  (select total_attempts from _sum_a3) = 0
  and (select avg_total_score from _sum_a3) is null
  and (select avg_raw_percent from _sum_a3) is null,
  'A3: 0 lượt — mọi con số 0/NULL, không lỗi chia-cho-0',
  (select format('%s/%s/%s', total_attempts, avg_total_score, avg_raw_percent) from _sum_a3));

-- ── practice_exam_weak_questions ────────────────────────────────────────────
create temp table _weak_a1 as
select * from public.practice_exam_weak_questions('d1000000-0000-4000-8000-00000000a001');

select pg_temp.want((select count(*) from _weak_a1) = 2, 'A1 weak: 2 câu',
  (select count(*)::text from _weak_a1));
select pg_temp.want(
  (select times_answered from _weak_a1 where question_no = 101) = 2
  and (select times_wrong from _weak_a1 where question_no = 101) = 1,
  'A1 weak câu 101: 2 lượt trả lời (đã nộp), 1 sai — lượt chưa nộp KHÔNG tính',
  (select format('%s/%s', times_answered, times_wrong) from _weak_a1 where question_no = 101));
select pg_temp.want(
  (select times_answered from _weak_a1 where question_no = 102) = 2
  and (select times_wrong from _weak_a1 where question_no = 102) = 2,
  'A1 weak câu 102: 2/2 sai',
  (select format('%s/%s', times_answered, times_wrong) from _weak_a1 where question_no = 102));
select pg_temp.want(
  (select question_no from _weak_a1 order by times_wrong desc, question_no limit 1) = 102,
  'A1 weak: câu sai nhiều nhất (102) xếp đầu');

-- ════════════════════════════════════════════════════════════════════════════
-- practice_dashboard_overview() — toàn hệ thống, gọi bởi GV A
-- ════════════════════════════════════════════════════════════════════════════
create temp table _overview_a as
select * from public.practice_dashboard_overview();

select pg_temp.want((select count(*) from _overview_a) = 3,
  'overview GV A: 3 đề (A1, A2, A3) — không thấy đề của GV B',
  (select count(*)::text from _overview_a));
select pg_temp.want(
  (select total_attempts from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a001') = 3
  and (select submitted_attempts from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a001') = 2
  and (select distinct_students from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a001') = 2
  and (select avg_total_score from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a001') = 550,
  'overview A1: đúng total/submitted/distinct_students/avg_total_score');
select pg_temp.want(
  (select total_attempts from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a003') = 0
  and (select submitted_attempts from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a003') = 0
  and (select distinct_students from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a003') = 0
  and (select avg_total_score from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a003') is null,
  'overview A3 (0 lượt): LEFT JOIN vẫn hiện hàng với số 0, không bị lọc mất');
select pg_temp.want(
  (select practice_enabled from _overview_a where exam_id = 'd1000000-0000-4000-8000-00000000a003') = true,
  'overview A3: practice_enabled đúng giá trị thật (true)');

-- ════════════════════════════════════════════════════════════════════════════
-- practice_top_wrong_questions(p_limit) — toàn hệ thống, gọi bởi GV A
-- ════════════════════════════════════════════════════════════════════════════
create temp table _top_a as
select * from public.practice_top_wrong_questions(10);

select pg_temp.want((select count(*) from _top_a) = 3,
  'top_wrong GV A: 3 hàng — câu 101 của A1 và A2 KHÔNG bị trộn làm một',
  (select count(*)::text from _top_a));
select pg_temp.want(
  (select count(*) from _top_a where question_no = 101) = 2,
  'top_wrong: đúng 2 hàng question_no=101 (một của A1, một của A2) — group by CÓ exam_id',
  (select count(*)::text from _top_a where question_no = 101));
select pg_temp.want(
  (select times_wrong from _top_a
     where exam_id = 'd1000000-0000-4000-8000-00000000a001' and question_no = 101) = 1
  and (select times_wrong from _top_a
     where exam_id = 'd1000000-0000-4000-8000-00000000a002' and question_no = 101) = 1,
  'top_wrong: câu 101 của A1 và A2 có times_wrong riêng biệt, không cộng dồn');

-- Thứ tự: sai nhiều nhất trước — (A1,102,wrong=2) rồi tới 2 hàng wrong=1.
select pg_temp.want(
  (select row(exam_id, question_no) from _top_a order by times_wrong desc, exam_title, question_no limit 1)
    = row('d1000000-0000-4000-8000-00000000a001'::uuid, 102::smallint),
  'top_wrong: hàng đầu là (A1, câu 102) — sai nhiều nhất');

-- p_limit clamp: 0 -> least(greatest(0,1),100) = 1 -> đúng 1 hàng.
select pg_temp.want(
  (select count(*) from public.practice_top_wrong_questions(0)) = 1,
  'top_wrong: p_limit=0 bị clamp lên 1, trả đúng 1 hàng');
-- p_limit rất lớn: clamp xuống 100, không lỗi, không vượt số hàng có sẵn (3).
select pg_temp.want(
  (select count(*) from public.practice_top_wrong_questions(999999)) = 3,
  'top_wrong: p_limit khổng lồ bị clamp, không lỗi, trả hết 3 hàng có sẵn');

-- ── Output KHÔNG mang đáp án hay nội dung câu hỏi ───────────────────────────
reset role;
select pg_temp.want(
  pg_get_function_result('public.practice_exam_summary(uuid)'::regprocedure) not like '%correct_answer%'
  and pg_get_function_result('public.practice_exam_summary(uuid)'::regprocedure) not like '%question_text%'
  and pg_get_function_result('public.practice_exam_summary(uuid)'::regprocedure) not like '%explanation%'
  and pg_get_function_result('public.practice_exam_summary(uuid)'::regprocedure) not like '%transcript%',
  'practice_exam_summary: kiểu trả về KHÔNG có cột bí mật');
select pg_temp.want(
  pg_get_function_result('public.practice_exam_weak_questions(uuid)'::regprocedure) not like '%correct_answer%'
  and pg_get_function_result('public.practice_exam_weak_questions(uuid)'::regprocedure) not like '%question_text%'
  and pg_get_function_result('public.practice_exam_weak_questions(uuid)'::regprocedure) not like '%explanation%'
  and pg_get_function_result('public.practice_exam_weak_questions(uuid)'::regprocedure) not like '%transcript%',
  'practice_exam_weak_questions: kiểu trả về KHÔNG có cột bí mật');
select pg_temp.want(
  pg_get_function_result('public.practice_dashboard_overview()'::regprocedure) not like '%correct_answer%'
  and pg_get_function_result('public.practice_dashboard_overview()'::regprocedure) not like '%question_text%'
  and pg_get_function_result('public.practice_dashboard_overview()'::regprocedure) not like '%explanation%'
  and pg_get_function_result('public.practice_dashboard_overview()'::regprocedure) not like '%transcript%',
  'practice_dashboard_overview: kiểu trả về KHÔNG có cột bí mật');
select pg_temp.want(
  pg_get_function_result('public.practice_top_wrong_questions(integer)'::regprocedure) not like '%correct_answer%'
  and pg_get_function_result('public.practice_top_wrong_questions(integer)'::regprocedure) not like '%question_text%'
  and pg_get_function_result('public.practice_top_wrong_questions(integer)'::regprocedure) not like '%explanation%'
  and pg_get_function_result('public.practice_top_wrong_questions(integer)'::regprocedure) not like '%transcript%',
  'practice_top_wrong_questions: kiểu trả về KHÔNG có cột bí mật');
-- ĐỐI CHỨNG: phép kiểm trên đọc được kiểu thật, không phải chuỗi rỗng.
select pg_temp.want(
  pg_get_function_result('public.practice_exam_summary(uuid)'::regprocedure) like '%total_attempts%',
  'ĐỐI CHỨNG: đọc được kiểu trả về thật (có total_attempts)');

-- ════════════════════════════════════════════════════════════════════════════
-- GV B (không sở hữu đề nào) gọi vào dữ liệu của GV A
-- ════════════════════════════════════════════════════════════════════════════
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-0000000000d2","role":"authenticated"}';

select pg_temp.want_error($$
  select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a001')
$$, 'GV B gọi practice_exam_summary trên đề của A → 42501', '42501');

select pg_temp.want_error($$
  select * from public.practice_exam_weak_questions('d1000000-0000-4000-8000-00000000a001')
$$, 'GV B gọi practice_exam_weak_questions trên đề của A → 42501', '42501');

-- Hai hàm toàn hệ thống: GV B không sở hữu đề nào → 0 hàng, KHÔNG lỗi.
select pg_temp.want(
  (select count(*) from public.practice_dashboard_overview()) = 0,
  'GV B gọi practice_dashboard_overview → 0 hàng, không lỗi (không sở hữu đề nào)');
select pg_temp.want(
  (select count(*) from public.practice_top_wrong_questions(10)) = 0,
  'GV B gọi practice_top_wrong_questions → 0 hàng, không lỗi (không sở hữu đề nào)');

-- ── Không có JWT (auth.uid() null) ──────────────────────────────────────────
set local "request.jwt.claims" = '';

select pg_temp.want_error($$
  select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a001')
$$, 'không có JWT → practice_exam_summary → 42501', '42501');

select pg_temp.want_error($$
  select * from public.practice_dashboard_overview()
$$, 'không có JWT → practice_dashboard_overview (assert auth.uid()) → 42501', '42501');

select pg_temp.want_error($$
  select * from public.practice_top_wrong_questions(10)
$$, 'không có JWT → practice_top_wrong_questions (assert auth.uid()) → 42501', '42501');

reset role;

-- ════════════════════════════════════════════════════════════════════════════
-- anon KHÔNG có EXECUTE trên bất kỳ hàm nào trong 4 hàm
-- ════════════════════════════════════════════════════════════════════════════
set local role anon;

select pg_temp.want_error($$
  select * from public.practice_exam_summary('d1000000-0000-4000-8000-00000000a001')
$$, 'anon KHÔNG gọi được practice_exam_summary', '42501');
select pg_temp.want_error($$
  select * from public.practice_exam_weak_questions('d1000000-0000-4000-8000-00000000a001')
$$, 'anon KHÔNG gọi được practice_exam_weak_questions', '42501');
select pg_temp.want_error($$
  select * from public.practice_dashboard_overview()
$$, 'anon KHÔNG gọi được practice_dashboard_overview', '42501');
select pg_temp.want_error($$
  select * from public.practice_top_wrong_questions(10)
$$, 'anon KHÔNG gọi được practice_top_wrong_questions', '42501');

reset role;

-- ── Tự kiểm bộ đo ────────────────────────────────────────────────────────────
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
  raise notice '  ✓ %/% phép thử dashboard luyện tập đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
