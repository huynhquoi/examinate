-- Test các bất biến tầng DB của schema.
--
-- Vì sao cần: những sai sót này KHÔNG crash, chỉ làm chấm sai — trùng số câu,
-- gán sai part, Part 2 có 4 đáp án. Validator ở phase 03 cũng kiểm, nhưng DB là
-- lớp cuối cùng: không ai bypass được nó, kể cả script chạy bằng service_role.
--
-- Chạy: npm run test:schema
-- Toàn bộ nằm trong một transaction, rollback ở cuối — không để lại dấu vết.

\set ON_ERROR_STOP on
\set QUIET on
begin;
set client_min_messages to notice;

create temp table _result (label text, passed boolean);

-- Chạy `sql`, kỳ vọng NÓ PHẢI LỖI — **VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO**.
--
-- `expected_sqlstate`: mã đầy đủ (`23514`) hoặc tiền tố class (`23`).
--   23505 unique_violation · 23503 foreign_key_violation · 23514 check_violation
--
-- ─── VÌ SAO PHẢI SO MÃ LỖI, KHÔNG CHỈ `when others` ────────────────────────
--
-- Bản trước bắt `when others` rồi ghi PASS cho MỌI exception. Đã chứng minh bằng
-- thực nghiệm: assertion viết sai tên cột (42703 undefined_column) và cả SQL vô
-- nghĩa hoàn toàn (42601 syntax_error) đều được ghi PASS.
--
-- Nghĩa là: một migration sau đổi tên `question_no` mà quên sửa file này sẽ làm
-- 10 bất biến dưới đây IM LẶNG NGỪNG KIỂM, trong khi suite vẫn in
-- "✓ N/N bất biến đúng" và exit 0. Đúng loại "suite luôn-xanh còn tệ hơn không có
-- suite" mà HANDOFF §6 tồn tại để diệt.
--
-- Lỗi sai lý do giờ in ra cả mã gặp được và `sqlerrm`, để người sửa biết ngay là
-- test hỏng chứ không phải bất biến hỏng.
create or replace function pg_temp.expect_error(sql text, label text, expected_sqlstate text)
  returns void as $fn$
declare
  actual text;
  msg    text;
begin
  begin
    execute sql;
    insert into _result values (label || ' [KHÔNG lỗi — bất biến KHÔNG được cưỡng chế]', false);
  exception when others then
    actual := sqlstate;
    msg    := sqlerrm;
    if left(actual, length(expected_sqlstate)) = expected_sqlstate then
      insert into _result values (label, true);
    else
      insert into _result values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg),
        false);
    end if;
  end;
end $fn$ language plpgsql;

-- Chạy `sql`, kỳ vọng NÓ PHẢI CHẠY ĐƯỢC.
create or replace function pg_temp.expect_ok(sql text, label text) returns void as $fn$
begin
  begin
    execute sql;
    insert into _result values (label, true);
  exception when others then
    insert into _result values (label || ' [' || sqlerrm || ']', false);
  end;
end $fn$ language plpgsql;

-- ── Bối cảnh ────────────────────────────────────────────────────────────────
insert into auth.users
  (id, instance_id, aud, role, email, encrypted_password,
   email_confirmed_at, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111',
   '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-test@examinate.local', 'x',
   now(), now(), now());

insert into exams (id, title, created_by) values
  ('22222222-2222-2222-2222-222222222222', 'Đề test',  '11111111-1111-1111-1111-111111111111'),
  ('55555555-5555-5555-5555-555555555555', 'Đề khác', '11111111-1111-1111-1111-111111111111');

insert into question_groups (id, exam_id, part, order_index) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 5, 0),
  ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 2, 0);

insert into questions (group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 5, 101,
   'a', 'b', 'c', 'd', 'A');

insert into students (id, full_name, created_by) values
  ('66666666-6666-6666-6666-666666666666', 'HS test', '11111111-1111-1111-1111-111111111111');

-- ── Bất biến ────────────────────────────────────────────────────────────────
select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,101,'a','b','c','d','B')
$$, 'trùng số câu trong cùng đề', '23505');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',3,101,'a','b','c','d','B')
$$, 'question_no 101 gán vào part 3 (sai dải §3)', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_d, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'D thừa','A')
$$, 'Part 2 có option_d', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,8,'D')
$$, 'Part 2 đáp án là D', '23514');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','55555555-5555-5555-5555-555555555555',5,102,'a','b','c','d','A')
$$, 'exam_id lệch group cha (composite FK)', '23503');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',6,131,'a','b','c','d','A')
$$, 'part lệch group cha (composite FK)', '23503');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,201,'a','b','c','d','A')
$$, 'question_no ngoài dải 1-200', '23514');

select pg_temp.expect_error($$
  insert into score_conversion (section, raw_correct, scaled)
  values ('listening', 100, 500)
$$, 'scaled vượt 495', '23514');

select pg_temp.expect_error($$
  insert into question_groups (exam_id, part, order_index, passages)
  values ('22222222-2222-2222-2222-222222222222', 7, 0, '"khong-phai-array"'::jsonb)
$$, 'passages không phải array', '23514');

-- `correct_answer` trỏ tới option RỖNG: câu không ai làm đúng được, mà mọi luật
-- đếm/format đều thấy hợp lệ. Miễn cho Part 1–2 (options nằm trong audio, §3).
select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,103,'a','b','c','D')
$$, 'Part 5 đáp án D nhưng option_d rỗng', '23514');

-- Chiều ngược lại: dữ liệu hợp lệ PHẢI vào được.
select pg_temp.expect_ok($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'a','b','c','C')
$$, 'HỢP LỆ: Part 2, 3 options, đáp án C');

-- ĐỐI CHỨNG cho phép thử trên: đủ 4 option thì đáp án D vào được.
select pg_temp.expect_ok($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,104,'a','b','c','d','D')
$$, 'HỢP LỆ: Part 5 đủ 4 option, đáp án D');

-- Part 1: 4 đáp án nhưng CẢ 4 ô option đều rỗng — nội dung nằm trong audio (§3).
-- Constraint mới KHÔNG được chặn oan trường hợp này.
select pg_temp.expect_ok($$
  insert into question_groups (id, exam_id, part, order_index)
  values ('77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222222',1,0);
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('77777777-7777-7777-7777-777777777777','22222222-2222-2222-2222-222222222222',1,1,'D')
$$, 'HỢP LỆ: Part 1 không có option text, đáp án D (§3)');

-- ── GRANT drift ─────────────────────────────────────────────────────────────
--
-- RLS và GRANT là hai lớp ĐỘC LẬP. GRANT quyết định "được chạm bảng nào", RLS
-- quyết định "được chạm dòng nào". Và **RLS KHÔNG áp dụng cho TRUNCATE** — nên
-- một policy chặt đến đâu cũng không cản nổi TRUNCATE nếu quyền đó bị cấp.
--
-- Mặc định của Supabase từng để lại TRUNCATE cho anon/authenticated. Migration
-- đã thu hồi; các assert dưới đây bảo đảm nó không lặng lẽ quay lại khi ai đó
-- thêm bảng mới ở migration sau.
create or replace function pg_temp.expect_true(cond boolean, label text) returns void as $fn$
begin
  insert into _result values (label, coalesce(cond, false));
end $fn$ language plpgsql;

-- ── Chế độ thi đã gỡ (phase 01) — bảng/cron KHÔNG được quay lại ─────────────
select pg_temp.expect_true(
  to_regclass('public.exam_attempts') is null,
  'CHẾ ĐỘ THI: bảng exam_attempts đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  to_regclass('public.exam_links') is null,
  'CHẾ ĐỘ THI: bảng exam_links đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  to_regclass('public.attempt_answers') is null,
  'CHẾ ĐỘ THI: bảng attempt_answers đã bị drop, không còn tồn tại');
select pg_temp.expect_true(
  not exists (select 1 from cron.job where jobname = 'auto-grade-expired-attempts'),
  'CHẾ ĐỘ THI: không còn cron job auto-grade-expired-attempts');
select pg_temp.expect_true(
  (select is_disabled from exams where id = '22222222-2222-2222-2222-222222222222') = false,
  'is_disabled: mặc định false (đề mới hiện ngay, A2)');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'
  ),
  'GRANT: anon không có quyền nào trên schema public');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      -- Phase 01: hai bảng lượt thi/link lớp của chế độ thi cũ đã bị drop. GV chỉ
      -- còn chạm PostgREST trực tiếp trên 2 bảng của chính mình.
      -- Phase 02: + `tags`/`exam_tags` (gắn tag cho đề — migration 20260925090000).
      and table_name not in ('exams', 'students', 'tags', 'exam_tags')
  ),
  'GRANT: authenticated chỉ chạm 4 bảng của GV (+ tags/exam_tags, phase 02)');

select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and privilege_type = 'TRUNCATE'
      and grantee in ('anon', 'authenticated', 'service_role')
  ),
  'GRANT: không role Data API nào có TRUNCATE (RLS không cản được TRUNCATE)');

select pg_temp.expect_true(
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) = 0,
  'RLS: bật trên MỌI bảng trong public');

select pg_temp.expect_true(
  not exists (
    select 1 from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      -- `exam_audio_parts` đã bị bỏ ở migration `20260731160000` — audio giờ là hai
      -- cột trên `question_groups`, bảng đã có trong danh sách này.
      -- `practice_identity_tokens`/`practice_attempts`/`practice_answers` thêm ở
      -- `20260805180000`: trang GV đi qua RPC security definer, không qua PostgREST.
      -- Bảng đáp án của chế độ thi cũ đã bị drop ở phase 01 — bỏ khỏi danh sách.
      -- `dictation_attempts` thêm ở phase 04 (20260927090000): cùng posture
      -- `practice_attempts` — chỉ service_role qua Edge Function `dictation-submit`/
      -- `dictation-history`, không policy nào cho anon/authenticated.
      and c.relname in ('questions', 'question_groups',
                        'score_conversion', 'practice_identity_tokens',
                        'practice_attempts', 'practice_answers', 'dictation_attempts')
  ),
  'RLS: 7 bảng cấm không có policy nào (deny-all)');

-- ── DEFAULT PRIVILEGES: chặn lỗi TRUNCATE ở gốc, không phải chờ bắt sau ──────
--
-- Ba assert trên chỉ soi các bảng ĐANG CÓ. Cái tạo ra lỗi TRUNCATE hai lần là
-- default privileges: bảng MỚI tự động được cấp `Dxtm` (D = TRUNCATE) cho ba role
-- Data API. Migration 20260731090000 đã thu hồi ở tầng default; các assert dưới
-- đây giữ cho nó không quay lại.
select pg_temp.expect_true(
  not exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace,
         aclexplode(d.defaclacl) a
    where n.nspname = 'public'
      and a.grantee::regrole::text in ('anon', 'authenticated', 'service_role')
      and d.defaclrole = 'postgres'::regrole
  ),
  'DEFAULT PRIVILEGES: bảng/sequence/function MỚI không tự được cấp quyền nào');

-- `role_table_grants` KHÔNG phủ sequence — một `anon=w` trên sequence tương lai
-- sẽ lọt hết ba assert GRANT ở trên. Hôm nay schema chưa có sequence nào (PK đều
-- là uuid), nên assert này canh cho tương lai.
select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_usage_grants
    where object_schema = 'public'
      and grantee in ('anon', 'authenticated')
  ),
  'GRANT: anon/authenticated không có quyền trên sequence nào');

-- `practice_weak_questions` thêm ở `20260805180000`: trang GV đọc thống kê "câu
-- hay sai" của HS mình sở hữu — SECURITY DEFINER, gate `created_by` dòng đầu.
--
-- `practice_exam_summary`/`practice_exam_weak_questions`/`practice_dashboard_overview`/
-- `practice_top_wrong_questions` thêm ở `20260820230000`: thống kê luyện tập gộp
-- THEO ĐỀ và THEO GV (trực giao với `practice_weak_questions` gộp theo HỌC SINH) —
-- cùng posture SECURITY DEFINER, chỉ khác gate ("raise 42501" với 2 hàm theo-đề,
-- "0 hàng" với 2 hàm toàn-hệ-thống, xem migration).
--
-- `practice_history_page`/`practice_student_exams`/`dictation_history_page` thêm ở
-- `20260928090000` (phase 05): `practice_history(uuid)` cũ đã DROP (PostgREST cắt
-- im lặng ở `max_rows=1000` — row cap) — thay bằng RPC phân trang, cùng gate
-- `created_by` dòng đầu, cho trang GV "hoạt động của một học sinh".
--
-- `exam_question_stats` đã bị drop ở phase 01 cùng chế độ thi — bỏ khỏi allow-list.
-- Allow-list vẫn bắt được drift, và nó nói rõ cái gì được phép — thêm hàm mới cho
-- authenticated là phải sửa dòng này, thấy trong diff.
select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee in ('anon', 'authenticated')
      and routine_name not in ('practice_weak_questions', 'practice_exam_summary',
                                'practice_exam_weak_questions', 'practice_dashboard_overview',
                                'practice_top_wrong_questions', 'practice_history_page',
                                'practice_student_exams', 'dictation_history_page')
  ),
  'GRANT: authenticated chỉ EXECUTE được 8 hàm cho phép, không hàm nào khác');

-- `anon` thì KHÔNG được gì cả, kể cả hàm trong allow-list.
select pg_temp.expect_true(
  not exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public' and grantee = 'anon'
  ),
  'GRANT: anon không EXECUTE được function nào');

-- ĐỐI CHỨNG cho hai câu trên: phép truy vấn này THẤY được grant thật. Không có nó
-- thì một `information_schema` view đổi tên cột làm cả hai pass vì lý do sai.
select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_history_page'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_history_page');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_student_exams'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_student_exams');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'dictation_history_page'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của dictation_history_page');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_weak_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_weak_questions');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_exam_summary'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_exam_summary');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_exam_weak_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_exam_weak_questions');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_dashboard_overview'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_dashboard_overview');

select pg_temp.expect_true(
  exists (
    select 1 from information_schema.role_routine_grants
    where routine_schema = 'public'
      and grantee = 'authenticated'
      and routine_name = 'practice_top_wrong_questions'
  ),
  'ĐỐI CHỨNG: truy vấn grant nhìn thấy được EXECUTE của practice_top_wrong_questions');

-- ── Báo cáo ─────────────────────────────────────────────────────────────────
\set QUIET off
do $$
declare r record; n_fail int;
begin
  for r in select * from _result order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n_fail from _result where not passed;
  if n_fail > 0 then
    raise exception '% / % bất biến FAIL', n_fail, (select count(*) from _result);
  end if;
  raise notice '';
  raise notice '  ✓ %/% bất biến đúng', (select count(*) from _result), (select count(*) from _result);
end $$;

rollback;
