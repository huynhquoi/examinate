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

-- Chạy `sql`, kỳ vọng NÓ PHẢI LỖI.
create or replace function pg_temp.expect_error(sql text, label text) returns void as $fn$
begin
  begin
    execute sql;
    insert into _result values (label, false);
  exception when others then
    insert into _result values (label, true);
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

insert into questions (group_id, exam_id, part, question_no, correct_answer) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 5, 101, 'A');

insert into students (id, full_name, created_by) values
  ('66666666-6666-6666-6666-666666666666', 'HS test', '11111111-1111-1111-1111-111111111111');

-- ── Bất biến ────────────────────────────────────────────────────────────────
select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,101,'B')
$$, 'trùng số câu trong cùng đề');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',3,101,'B')
$$, 'question_no 101 gán vào part 3 (sai dải §3)');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, option_d, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'D thừa','A')
$$, 'Part 2 có option_d');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,8,'D')
$$, 'Part 2 đáp án là D');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','55555555-5555-5555-5555-555555555555',5,102,'A')
$$, 'exam_id lệch group cha (composite FK)');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',6,131,'A')
$$, 'part lệch group cha (composite FK)');

select pg_temp.expect_error($$
  insert into exam_attempts (exam_id, student_id, expires_at, stall_credit_seconds)
  values ('22222222-2222-2222-2222-222222222222','66666666-6666-6666-6666-666666666666',now()+interval '1h',181)
$$, 'stall_credit_seconds vượt 180');

select pg_temp.expect_error($$
  insert into questions (group_id, exam_id, part, question_no, correct_answer)
  values ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222',5,201,'A')
$$, 'question_no ngoài dải 1-200');

select pg_temp.expect_error($$
  insert into score_conversion (section, raw_correct, scaled)
  values ('listening', 100, 500)
$$, 'scaled vượt 495');

select pg_temp.expect_error($$
  insert into question_groups (exam_id, part, order_index, passages)
  values ('22222222-2222-2222-2222-222222222222', 7, 0, '"khong-phai-array"'::jsonb)
$$, 'passages không phải array');

-- Chiều ngược lại: dữ liệu hợp lệ PHẢI vào được.
select pg_temp.expect_ok($$
  insert into questions (group_id, exam_id, part, question_no, option_a, option_b, option_c, correct_answer)
  values ('44444444-4444-4444-4444-444444444444','22222222-2222-2222-2222-222222222222',2,7,'a','b','c','C')
$$, 'HỢP LỆ: Part 2, 3 options, đáp án C');

select pg_temp.expect_ok($$
  insert into exam_attempts (exam_id, student_id, expires_at, stall_credit_seconds)
  values ('22222222-2222-2222-2222-222222222222','66666666-6666-6666-6666-666666666666',now()+interval '1h',180)
$$, 'HỢP LỆ: stall_credit đúng 180 (biên)');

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
      and table_name not in ('exams', 'students', 'exam_attempts')
  ),
  'GRANT: authenticated chỉ chạm 3 bảng của GV');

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
      and c.relname in ('questions', 'question_groups', 'attempt_answers', 'score_conversion')
  ),
  'RLS: 4 bảng cấm không có policy nào (deny-all)');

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
