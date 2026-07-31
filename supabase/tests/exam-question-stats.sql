-- Test `exam_question_stats(uuid)` — RPC duy nhất `authenticated` gọi được.
--
-- Ba thứ file này bảo vệ:
--   1. GV chỉ đọc được thống kê của ĐỀ MÌNH (SECURITY DEFINER không có ownership
--      check là mọi tài khoản đọc được mọi đề)
--   2. Chỉ đếm attempt ĐÃ NỘP — attempt đang thi có `is_correct` NULL, gộp vào là
--      biến "chưa chấm" thành "sai" và thống kê nói dối giữa buổi thi
--   3. Output KHÔNG có đáp án hay nội dung câu hỏi — chỉ con số
--
-- Chạy: npm run test:question-stats  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
-- Cấp cho CẢ `anon`: file này đóng vai anon để kiểm rằng nó không gọi được RPC, và
-- `want_error` vẫn phải ghi được kết quả trong lúc đang ở role đó.
grant all on _r to anon, authenticated;

-- `detail` để in giá trị thực tế khi FAIL — thống kê là những con số, và một dòng
-- "sai" không kèm số thì phải chạy lại bằng tay mới biết sai bao nhiêu.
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

-- ── Bối cảnh: 2 GV, đề của A có 2 câu và 3 lượt (2 đã nộp, 1 đang thi) ──────
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-0000-4000-8000-00000000000a'::uuid, 'gv-a-stats@test.local'),
  ('bbbbbbbb-0000-4000-8000-00000000000b'::uuid, 'gv-b-stats@test.local')
) as u(id, email);

insert into exams (id, title, created_by) values
  ('a0000000-0000-4000-8000-00000000000a', 'Đề của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-00000000000b', 'Đề của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into question_groups (id, exam_id, part, order_index) values
  ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', 5, 0);

insert into questions (id, group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer, explanation) values
  ('a4000000-0000-4000-8000-000000000101', 'a3000000-0000-4000-8000-00000000000a',
   'a0000000-0000-4000-8000-00000000000a', 5, 101, 'a', 'b', 'c', 'd', 'B', 'BI MAT 101'),
  ('a4000000-0000-4000-8000-000000000102', 'a3000000-0000-4000-8000-00000000000a',
   'a0000000-0000-4000-8000-00000000000a', 5, 102, 'a', 'b', 'c', 'd', 'C', 'BI MAT 102');

insert into students (id, full_name, created_by)
select ('c1000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'HS ' || i,
       'aaaaaaaa-0000-4000-8000-00000000000a'
from generate_series(1, 3) i;

insert into exam_attempts (id, exam_id, student_id, status, expires_at, submitted_at) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a',
   'c1000000-0000-4000-8000-000000000001', 'submitted', now() + interval '1 day', now()),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a',
   'c1000000-0000-4000-8000-000000000002', 'submitted', now() + interval '1 day', now()),
  -- Lượt thứ ba ĐANG THI: `is_correct` NULL vì chưa chấm. KHÔNG được tính vào.
  ('a2000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000a',
   'c1000000-0000-4000-8000-000000000003', 'in_progress', now() + interval '1 day', null);

insert into attempt_answers (attempt_id, question_id, selected, is_correct, server_synced_at) values
  -- HS 1: câu 101 ĐÚNG, câu 102 SAI
  ('a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000101', 'B', true, now()),
  ('a2000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000102', 'A', false, now()),
  -- HS 2: câu 101 SAI, câu 102 không trả lời
  ('a2000000-0000-4000-8000-000000000002', 'a4000000-0000-4000-8000-000000000101', 'A', false, now()),
  -- HS 3 (đang thi): trả lời câu 101, chưa chấm
  ('a2000000-0000-4000-8000-000000000003', 'a4000000-0000-4000-8000-000000000101', 'B', null, now());

\o /dev/null

-- ── GV A đọc thống kê đề của mình ───────────────────────────────────────────
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}';

create temp table _stats as
select * from public.exam_question_stats('a0000000-0000-4000-8000-00000000000a');

select pg_temp.want((select count(*) from _stats) = 2, 'trả về 2 câu',
  (select count(*)::text from _stats));

select pg_temp.want(
  (select graded_total from _stats limit 1) = 2,
  'graded_total = 2 — KHÔNG tính lượt đang thi',
  (select graded_total::text from _stats limit 1));

select pg_temp.want(
  (select wrong from _stats where question_no = 101) = 1,
  'câu 101: 1/2 HS sai', (select wrong::text from _stats where question_no = 101));
select pg_temp.want(
  (select answered from _stats where question_no = 101) = 2,
  'câu 101: 2 HS đã nộp có trả lời (không tính HS đang thi)',
  (select answered::text from _stats where question_no = 101));

-- Câu 102: HS 1 sai, HS 2 KHÔNG trả lời → cả hai đều không được điểm.
select pg_temp.want(
  (select wrong from _stats where question_no = 102) = 2,
  'câu 102: 2/2 sai (một chọn sai, một bỏ trống)',
  (select wrong::text from _stats where question_no = 102));
select pg_temp.want(
  (select answered from _stats where question_no = 102) = 1,
  'câu 102: chỉ 1 HS có trả lời',
  (select answered::text from _stats where question_no = 102));

-- Sắp xếp: câu sai nhiều lên trước — đó là lý do tồn tại của hàm này.
select pg_temp.want(
  (select question_no from public.exam_question_stats('a0000000-0000-4000-8000-00000000000a') limit 1) = 102,
  'câu sai nhiều nhất xếp đầu');

-- ── Output KHÔNG mang đáp án hay nội dung câu hỏi ───────────────────────────
reset role;
select pg_temp.want(
  pg_get_function_result('public.exam_question_stats(uuid)'::regprocedure)
    not like '%correct_answer%',
  'kiểu trả về KHÔNG có correct_answer',
  pg_get_function_result('public.exam_question_stats(uuid)'::regprocedure));
select pg_temp.want(
  pg_get_function_result('public.exam_question_stats(uuid)'::regprocedure)
    not like '%question_text%'
  and pg_get_function_result('public.exam_question_stats(uuid)'::regprocedure)
    not like '%explanation%',
  'kiểu trả về KHÔNG có question_text/explanation');
-- ĐỐI CHỨNG: phép kiểm trên đọc được kiểu thật, không phải chuỗi rỗng.
select pg_temp.want(
  pg_get_function_result('public.exam_question_stats(uuid)'::regprocedure) like '%question_no%',
  'ĐỐI CHỨNG: đọc được kiểu trả về (có question_no)');

-- ── GV B KHÔNG đọc được đề của A ────────────────────────────────────────────
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}';

select pg_temp.want_error($$
  select * from public.exam_question_stats('a0000000-0000-4000-8000-00000000000a')
$$, 'GV B gọi trên đề của A → 42501', '42501');

-- ĐỐI CHỨNG: B gọi trên đề CỦA MÌNH thì được (hàm không chặn oan mọi người).
select pg_temp.want(
  (select count(*) from public.exam_question_stats('b0000000-0000-4000-8000-00000000000b')) = 0,
  'ĐỐI CHỨNG: B đọc được đề của mình (0 câu vì đề rỗng)');

-- ── Không có JWT ────────────────────────────────────────────────────────────
set local "request.jwt.claims" = '';
select pg_temp.want_error($$
  select * from public.exam_question_stats('a0000000-0000-4000-8000-00000000000a')
$$, 'không có JWT → 42501', '42501');

-- ── anon KHÔNG có EXECUTE ───────────────────────────────────────────────────
reset role;
set local role anon;
select pg_temp.want_error($$
  select * from public.exam_question_stats('a0000000-0000-4000-8000-00000000000a')
$$, 'anon KHÔNG gọi được hàm này', '42501');
reset role;

-- ── Tự kiểm bộ đo ───────────────────────────────────────────────────────────
select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1/0 $$, 'PROBE-code', '42501');  -- thật ra 22012
select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-code%'),
  'TỰ KIỂM: want_error ĐẾM FAIL khi SQLSTATE lệch');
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
  raise notice '  ✓ %/% phép thử thống kê đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
