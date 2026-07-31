-- Sinh token hàng loạt — bất biến của phase 08.
--
-- CLAUDE.md §10 bước 7 verify: "30 token, mỗi token dùng đúng 1 lần".
-- File này kiểm đúng câu đó ở tầng DB, bằng quyền `authenticated` (đường đi thật
-- của client GV), không phải bằng service_role.
--
-- Vì sao không gộp vào `rls-teacher-policies.sql`: file đó kiểm CÁCH LY giữa hai
-- GV. File này kiểm HÀNH VI của một lần sinh 30 link — token do DB sinh, không
-- trùng, không đoán được từ id, và bài đã nộp không xoá được.
--
-- Chạy: npm run test:token-generation  /  npm run test:token-generation:remote
-- Toàn bộ trong một transaction, rollback ở cuối.

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Kỳ vọng lỗi — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO. Cùng khuôn với
-- `rls-teacher-policies.sql`: bắt `when others` là ghi PASS cho mọi lỗi, kể cả lỗi
-- do chính assertion viết sai.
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

-- ── Bối cảnh: GV A có 30 học sinh, GV B có 1 ────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-0000-4000-8000-00000000000a'::uuid, 'gv-a-tokentest@test.local'),
  ('bbbbbbbb-0000-4000-8000-00000000000b'::uuid, 'gv-b-tokentest@test.local')
) as u(id, email);

insert into exams (id, title, created_by) values
  ('a0000000-0000-4000-8000-00000000000a', 'Đề của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-00000000000b', 'Đề của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into students (id, full_name, student_code, created_by)
select ('c1000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       'Học sinh ' || i, 'HS' || lpad(i::text, 3, '0'),
       'aaaaaaaa-0000-4000-8000-00000000000a'
from generate_series(1, 30) i;

insert into students (id, full_name, created_by) values
  ('b1000000-0000-4000-8000-00000000000b', 'HS của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

\o /dev/null

-- ── Sinh 30 link trong MỘT câu insert (đúng như `useCreateAttempts`) ────────
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}';

-- CỐ Ý không truyền `token` và `status` — cả hai là DEFAULT của DB. Client không
-- được sinh token: `crypto.randomUUID()` phía trình duyệt phụ thuộc vào một môi
-- trường ta không kiểm soát, và một client bị sửa có thể chọn token trùng ý muốn.
select pg_temp.want_ok($$
  insert into exam_attempts (exam_id, student_id, expires_at)
  select 'a0000000-0000-4000-8000-00000000000a', s.id, now() + interval '1 hour'
  from students s
$$, 'GV sinh được 30 lượt trong MỘT câu insert');

select pg_temp.want((select count(*) from exam_attempts) = 30,
  'đúng 30 lượt (RLS chỉ thấy học sinh của A → không dính HS của B)');
select pg_temp.want((select count(distinct token) from exam_attempts) = 30,
  'ĐÚNG 30 TOKEN KHÁC NHAU — mỗi em một link');
select pg_temp.want((select count(*) from exam_attempts where token is null) = 0,
  'không lượt nào thiếu token');
select pg_temp.want((select count(*) from exam_attempts where status <> 'pending') = 0,
  'mọi lượt bắt đầu ở pending (DEFAULT, không do client khai)');
select pg_temp.want((select count(*) from exam_attempts where token = id) = 0,
  'token KHÁC id — biết id không suy ra được token');
select pg_temp.want(
  (select count(*) from exam_attempts where expires_at > now() + interval '55 minutes'
                                        and expires_at < now() + interval '65 minutes') = 30,
  'expires_at đúng mốc 1 giờ đã chọn');

-- "Mỗi token dùng đúng 1 lần" — bất biến đứng sau câu đó là UNIQUE trên token.
select pg_temp.want_error($$
  insert into exam_attempts (exam_id, student_id, expires_at, token)
  values ('a0000000-0000-4000-8000-00000000000a',
          'c1000000-0000-4000-8000-000000000001',
          now() + interval '1 hour',
          (select token from exam_attempts limit 1))
$$, 'token TRÙNG bị DB từ chối (UNIQUE)', '23505');

-- ── Không sinh được link trên đề của người khác ─────────────────────────────
select pg_temp.want_error($$
  insert into exam_attempts (exam_id, student_id, expires_at)
  values ('b0000000-0000-4000-8000-00000000000b',
          'c1000000-0000-4000-8000-000000000001',
          now() + interval '1 hour')
$$, 'A KHÔNG sinh được lượt trên đề của B (WITH CHECK)', '42501');

-- ĐỐI CHỨNG cho phép thử trên: cùng câu insert, chỉ đổi exam_id sang đề của A thì
-- PHẢI được. Không có đối chứng này thì "42501" ở trên có thể chỉ là thiếu GRANT.
select pg_temp.want_ok($$
  insert into exam_attempts (id, exam_id, student_id, expires_at)
  values ('a2000000-0000-4000-8000-00000000000a',
          'a0000000-0000-4000-8000-00000000000a',
          'c1000000-0000-4000-8000-000000000001',
          now() + interval '1 hour')
$$, 'ĐỐI CHỨNG: cùng câu đó trên đề của A thì được');

-- ── Bài đã nộp KHÔNG xoá được (trigger phase 08) ────────────────────────────
reset role;
update exam_attempts set status = 'submitted', submitted_at = now()
  where id = 'a2000000-0000-4000-8000-00000000000a';

-- Một đáp án đã sync, để kiểm cascade KHÔNG chạy.
insert into question_groups (id, exam_id, part, order_index) values
  ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', 5, 0);
insert into questions (id, group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer)
values ('a4000000-0000-4000-8000-00000000000a', 'a3000000-0000-4000-8000-00000000000a',
        'a0000000-0000-4000-8000-00000000000a', 5, 101, 'a', 'b', 'c', 'd', 'B');
insert into attempt_answers (attempt_id, question_id, selected, server_synced_at)
values ('a2000000-0000-4000-8000-00000000000a', 'a4000000-0000-4000-8000-00000000000a',
        'B', now());

set local role authenticated;
select pg_temp.want_error($$
  delete from exam_attempts where id = 'a2000000-0000-4000-8000-00000000000a'
$$, 'GV KHÔNG xoá được bài đã nộp', '42501');
select pg_temp.want(
  (select count(*) from exam_attempts where id = 'a2000000-0000-4000-8000-00000000000a') = 1,
  'bài đã nộp vẫn còn nguyên');

-- ĐỐI CHỨNG: lượt CHƯA nộp thì xoá được — trigger không được chặn oan việc GV
-- dọn lượt của em không kịp mở link.
select pg_temp.want_ok($$
  delete from exam_attempts
  where status = 'pending' and id in (select id from exam_attempts where status = 'pending' limit 1)
$$, 'ĐỐI CHỨNG: lượt pending thì xoá được');
select pg_temp.want((select count(*) from exam_attempts) = 30,
  'xoá đúng một lượt pending (31 → 30)');

-- Trigger, KHÔNG phải policy: `service_role` bypass RLS nhưng KHÔNG bypass trigger.
reset role;
select pg_temp.want_error($$
  delete from exam_attempts where id = 'a2000000-0000-4000-8000-00000000000a'
$$, 'quyền cao nhất cũng KHÔNG xoá được bài đã nộp (trigger, không phải RLS)', '42501');
select pg_temp.want(
  (select count(*) from attempt_answers
   where attempt_id = 'a2000000-0000-4000-8000-00000000000a') = 1,
  'đáp án đã sync không bị cascade xoá theo');

-- ── Tự kiểm bộ đo ───────────────────────────────────────────────────────────
-- Nhãn không chứa `_` vì `_` là ký tự đại diện của LIKE.
select pg_temp.want(false, 'PROBE-want-false');
select pg_temp.want(null::boolean, 'PROBE-want-null');
select pg_temp.want_error($$ select 1/0 $$, 'PROBE-error', '42501');  -- thật ra 22012
select pg_temp.want_ok($$ select 1/0 $$, 'PROBE-ok');

select pg_temp.want((select not passed from _r where label = 'PROBE-want-false'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select not passed from _r where label = 'PROBE-want-null'),
  'TỰ KIỂM: điều kiện NULL bị tính là FAIL, không phải bỏ qua');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-error%'),
  'TỰ KIỂM: want_error ĐẾM FAIL khi lỗi SAI LÝ DO (không bắt when others)');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok%'),
  'TỰ KIỂM: want_ok ĐẾM FAIL khi câu SQL lỗi');
delete from _r where label like 'PROBE%';

\o

-- ── Báo cáo ─────────────────────────────────────────────────────────────────
do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '';
  raise notice '  ✓ %/% bất biến sinh token đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
