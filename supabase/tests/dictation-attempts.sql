-- Test bảng `dictation_attempts` + cột `question_groups.dictation_template`.
--
-- THỨ FILE NÀY BẢO VỆ: ràng buộc TẦNG DB — thứ Edge Function `dictation-submit`
-- không lách qua được dù có bug. `blanks_total > 0`, `answers` khớp độ dài,
-- `correct_count` trong khoảng hợp lệ, `duration_seconds` kẹp [0, 10800],
-- `dictation_template` chỉ ở Part 1-4, FK cascade/restrict đúng hướng, và
-- anon/authenticated KHÔNG chạm được bảng này (chỉ service_role qua Edge Function).
--
-- Migration: 20260927090000_dictation_attempts.sql. Test qua Edge Function thật
-- (verify:dictation-submit) nằm ở file KHÁC — file này chỉ soi ràng buộc DB.
--
-- Chạy: npm run test:dictation  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Cùng khuôn `edit-exam-group.sql`/`schema-invariants.sql`: so SQLSTATE, không chỉ
-- "có lỗi hay không" — một assertion sai tên cột (42703) không được tính là PASS
-- cho một phép thử kỳ vọng CHECK violation (23514).
create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
    if left(actual, length(expected_sqlstate)) <> expected_sqlstate then
      insert into _r values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  begin
    execute sql;
    insert into _r values (label, true);
  exception when others then
    insert into _r values (label || ' [' || sqlerrm || ']', false);
  end;
end $f$ language plpgsql;

-- ════════════════════════════════════════════════════════════════════════════
-- FIXTURE
-- ════════════════════════════════════════════════════════════════════════════
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('aaaaaaaa-0000-4000-8000-00000000000d', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-dictation-test@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into exams (id, title, created_by) values
  ('dddddddd-0000-4000-8000-000000000001', '[DICT-TEST] Đề', 'aaaaaaaa-0000-4000-8000-00000000000d');

insert into question_groups (id, exam_id, part, order_index, transcript) values
  ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000001', 2, 0, 'Hello there friend'),
  ('dddddddd-0000-4000-8000-000000000003', 'dddddddd-0000-4000-8000-000000000001', 5, 0, null);

insert into students (id, full_name, created_by) values
  ('dddddddd-0000-4000-8000-000000000004', 'HS test dictation', 'aaaaaaaa-0000-4000-8000-00000000000d');

-- `p_blanks_total`/`p_correct`/`p_answers`/`p_duration` biến thiên — mọi phép thử
-- CHECK dưới đây chỉ đổi ĐÚNG MỘT tham số, để biết chắc nó fail vì thứ đang test.
create or replace function pg_temp.mk_attempt(
  p_blanks_total int, p_correct int, p_answers jsonb, p_duration int, p_source text default 'auto'
) returns uuid as $f$
  insert into dictation_attempts
    (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds)
  values
    ('dddddddd-0000-4000-8000-000000000004', 'dddddddd-0000-4000-8000-000000000001',
     'dddddddd-0000-4000-8000-000000000002', p_source, 'The [meeting] was moved.',
     p_answers, p_blanks_total, p_correct, p_duration)
  returning id;
$f$ language sql;

-- ════════════════════════════════════════════════════════════════════════════
-- ĐỐI CHỨNG: hàng hợp lệ PHẢI ghi được — không có nó, mọi phép thử want_error bên
-- dưới vẫn PASS khi hàm/bảng chặn TẤT CẢ (kể cả dữ liệu đúng).
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want_ok(
  $$ select pg_temp.mk_attempt(1, 1, '["meeting"]'::jsonb, 30) $$,
  'ĐỐI CHỨNG: hàng hợp lệ ghi được');

-- ════════════════════════════════════════════════════════════════════════════
-- CHECK
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(0, 0, '[]'::jsonb, 10) $$,
  'blanks_total = 0 → CHECK blanks_total > 0', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(2, 3, '["a","b"]'::jsonb, 10) $$,
  'correct_count > blanks_total → CHECK', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(2, -1, '["a","b"]'::jsonb, 10) $$,
  'correct_count âm → CHECK', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(2, 1, '["a"]'::jsonb, 10) $$,
  'answers NGẮN hơn blanks_total → CHECK dictation_answers_len', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(1, 1, '["a","b"]'::jsonb, 10) $$,
  'answers DÀI hơn blanks_total → CHECK dictation_answers_len', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(1, 1, '"khong-phai-array"'::jsonb, 10) $$,
  'answers không phải array → CHECK jsonb_typeof', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(1, 1, '["a"]'::jsonb, 10, 'khac') $$,
  'blank_source ngoài teacher/auto → CHECK', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(1, 1, '["a"]'::jsonb, 10801) $$,
  'duration_seconds > 10800 → CHECK', '23514');

select pg_temp.want_error(
  $$ select pg_temp.mk_attempt(1, 1, '["a"]'::jsonb, -1) $$,
  'duration_seconds âm → CHECK', '23514');

select pg_temp.want_ok(
  $$ select pg_temp.mk_attempt(1, 0, '["sai"]'::jsonb, 0, 'teacher') $$,
  'ĐỐI CHỨNG: duration_seconds = 0 và correct_count = 0 vẫn hợp lệ (biên dưới)');

select pg_temp.want_ok(
  $$ select pg_temp.mk_attempt(1, 1, '["dung"]'::jsonb, 10800) $$,
  'ĐỐI CHỨNG: duration_seconds = 10800 vẫn hợp lệ (biên trên)');

-- ── question_groups.dictation_template — CHECK Part 1-4 only ────────────────
select pg_temp.want_error($$
  update question_groups set dictation_template = 'The [meeting] was moved.'
  where id = 'dddddddd-0000-4000-8000-000000000003'
$$, 'dictation_template trên group Part 5 → CHECK dictation_listening_only', '23514');

select pg_temp.want_ok($$
  update question_groups set dictation_template = 'Hello [there] friend'
  where id = 'dddddddd-0000-4000-8000-000000000002'
$$, 'ĐỐI CHỨNG: dictation_template trên group Part 2 (Listening) ghi được');

select pg_temp.want_ok($$
  update question_groups set dictation_template = null
  where id = 'dddddddd-0000-4000-8000-000000000003'
$$, 'ĐỐI CHỨNG: dictation_template = NULL luôn hợp lệ ở MỌI part');

-- ════════════════════════════════════════════════════════════════════════════
-- FK — restrict trên exam_id (lịch sử đi theo đề), cascade trên group_id (snapshot
-- hết nghĩa khi group bị xoá)
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want_error(
  $$ delete from exams where id = 'dddddddd-0000-4000-8000-000000000001' $$,
  'xoá exam còn dictation_attempts → FK restrict', '23503');

do $$
declare v_before int; v_after int;
begin
  select count(*) into v_before from dictation_attempts
    where group_id = 'dddddddd-0000-4000-8000-000000000002';
  delete from question_groups where id = 'dddddddd-0000-4000-8000-000000000002';
  select count(*) into v_after from dictation_attempts
    where group_id = 'dddddddd-0000-4000-8000-000000000002';
  perform pg_temp.want(
    v_before > 0 and v_after = 0,
    format('xoá group → CASCADE xoá luôn dictation_attempts của group đó (%s → %s)', v_before, v_after));
exception when others then
  perform pg_temp.want(false, 'cascade xoá group thất bại: ' || left(sqlerrm, 90));
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- RLS + GRANT — chỉ service_role chạm được bảng này
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want(
  (select relrowsecurity from pg_class where relname = 'dictation_attempts'),
  'RLS: bật trên dictation_attempts');

select pg_temp.want(
  not exists (
    select 1 from pg_policy p join pg_class c on c.oid = p.polrelid
    where c.relname = 'dictation_attempts'
  ),
  'RLS: dictation_attempts KHÔNG có policy nào (deny-all)');

select pg_temp.want(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'dictation_attempts'
      and grantee in ('anon', 'authenticated')
  ),
  'GRANT: anon/authenticated không có quyền nào trên dictation_attempts');

select pg_temp.want(
  exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'dictation_attempts'
      and grantee = 'service_role' and privilege_type = 'SELECT'
  ),
  'ĐỐI CHỨNG: service_role SELECT được dictation_attempts');

-- ════════════════════════════════════════════════════════════════════════════
-- Tự kiểm bộ đo — suite luôn-xanh còn tệ hơn không có suite
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1 $$, 'PROBE-ok-path', '23514');

select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok-path%'),
  'TỰ KIỂM: câu không lỗi thì không lọt được want_error');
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
  raise notice '  ✓ %/% phép thử dictation_attempts đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
