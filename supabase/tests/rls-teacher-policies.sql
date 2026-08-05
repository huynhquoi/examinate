-- Test policy RLS của GV.
--
-- Vì sao cần riêng file này: `verify-rls.ts` chỉ kiểm `anon` và `service_role`.
-- Nhưng policy `created_by = auth.uid()` trên exams/students/exam_attempts là
-- BỘ POLICY DUY NHẤT trong cả hệ thống — và nó chưa từng được test. Nếu nó sai,
-- GV này đọc được dữ liệu của GV khác, hoặc tệ hơn: không đọc được dữ liệu của
-- chính mình.
--
-- Cách giả lập user đã đăng nhập mà không cần mật khẩu: đặt `request.jwt.claims`
-- rồi `set local role authenticated`. Đó là đúng cách Supabase đọc auth.uid().
--
-- Chạy: npm run test:rls-teacher  /  npm run test:rls-teacher:remote
-- Toàn bộ trong một transaction, rollback ở cuối.

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

-- Cần grant: sau `set local role authenticated`, role đó không ghi được vào temp
-- table thuộc postgres.
--
-- CỐ Ý KHÔNG dùng SECURITY DEFINER cho các helper dưới đây — nếu làm vậy thì SQL
-- bên trong want_error/want_ok sẽ chạy bằng quyền postgres và phá đúng mục đích
-- test: ta cần nó chạy bằng quyền `authenticated` để RLS có hiệu lực.
grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Kỳ vọng lỗi — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO. `expected_sqlstate`: mã đầy đủ hoặc
-- tiền tố class. Ở file này luôn là `42501` insufficient_privilege (RLS WITH CHECK
-- từ chối, hoặc bảng không có GRANT cho `authenticated`).
--
-- Bản trước bắt `when others` nên ghi PASS cho MỌI exception: một assertion viết
-- sai tên bảng (42P01) hay vi phạm NOT NULL không liên quan (23502) đều "PASS",
-- trong khi policy RLS thật sự KHÔNG được kiểm. Xem ghi chú dài trong
-- `schema-invariants.sql`.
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

-- ── Bối cảnh: HAI giáo viên ─────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-0000-4000-8000-00000000000a'::uuid, 'gv-a-rlstest@test.local'),
  ('bbbbbbbb-0000-4000-8000-00000000000b'::uuid, 'gv-b-rlstest@test.local')
) as u(id, email);

insert into exams (id, title, created_by) values
  ('a0000000-0000-4000-8000-00000000000a', 'Đề của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-00000000000b', 'Đề của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into students (id, full_name, created_by) values
  ('a1000000-0000-4000-8000-00000000000a', 'HS của A', 'aaaaaaaa-0000-4000-8000-00000000000a'),
  ('b1000000-0000-4000-8000-00000000000b', 'HS của B', 'bbbbbbbb-0000-4000-8000-00000000000b');

insert into exam_attempts (id, exam_id, student_id, expires_at) values
  ('a2000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a',
   'a1000000-0000-4000-8000-00000000000a', now() + interval '1 day'),
  ('b2000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-00000000000b',
   'b1000000-0000-4000-8000-00000000000b', now() + interval '1 day');

-- Link lớp, mỗi GV một cái. `slug` là thứ nằm trong URL học sinh nhận — đọc được
-- slug của GV khác là VÀO ĐƯỢC đề của họ (chỉ cần thêm một tên trong roster của họ).
-- Nên với bảng này, "đọc" không nhẹ hơn "ghi".
insert into exam_links (id, exam_id, slug, expires_at, max_uses) values
  ('a4000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a',
   'a5000000-0000-4000-8000-00000000000a', now() + interval '1 day', 5),
  ('b4000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-00000000000b',
   'b5000000-0000-4000-8000-00000000000b', now() + interval '1 day', 5);

insert into question_groups (id, exam_id, part, order_index) values
  ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a', 5, 0);
insert into questions (group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer, explanation)
values ('a3000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000a',
        5, 101, 'a', 'b', 'c', 'd', 'B', 'BÍ MẬT');

-- Ẩn output của các câu `select pg_temp.want(...)`.
\o /dev/null

-- ── Đóng vai GV A ───────────────────────────────────────────────────────────
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}';

select pg_temp.want((select count(*) from exams) = 1, 'A thấy ĐÚNG 1 đề (của mình)');
select pg_temp.want(
  (select count(*) from exams where id = 'b0000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy đề của B');
select pg_temp.want((select count(*) from students) = 1, 'A thấy ĐÚNG 1 học sinh');
select pg_temp.want(
  (select count(*) from students where id = 'b1000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy học sinh của B');
select pg_temp.want((select count(*) from exam_attempts) = 1, 'A thấy ĐÚNG 1 attempt');
select pg_temp.want(
  (select count(*) from exam_attempts where id = 'b2000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy attempt trên đề của B');

select pg_temp.want((select count(*) from exam_links) = 1, 'A thấy ĐÚNG 1 link (của mình)');
select pg_temp.want(
  (select count(*) from exam_links where id = 'b4000000-0000-4000-8000-00000000000b') = 0,
  'A KHÔNG thấy link của B (đọc slug của B = vào được đề của B)');

-- Thử chiếm đề của B. Kết quả KIỂM SAU khi reset role — vì A vốn không thấy dòng
-- của B, nên kiểm ngay ở đây sẽ pass kể cả khi update THÀNH CÔNG.
update exams set title = 'BỊ CHIẾM' where id = 'b0000000-0000-4000-8000-00000000000b';

-- Cùng lý do: rút link của B phải KHÔNG có tác dụng. Rút được link của người khác là
-- đẩy cả lớp họ ra khỏi buổi thi.
update exam_links set revoked_at = now()
 where id = 'b4000000-0000-4000-8000-00000000000b';

-- WITH CHECK: không được treo link lên đề của người khác.
select pg_temp.want_error($$
  insert into exam_links (exam_id, expires_at, max_uses)
  values ('b0000000-0000-4000-8000-00000000000b', now() + interval '1 day', 5)
$$, 'A KHÔNG tạo được link trên đề của B (WITH CHECK)', '42501');

select pg_temp.want_ok($$
  insert into exam_links (exam_id, expires_at, max_uses)
  values ('a0000000-0000-4000-8000-00000000000a', now() + interval '1 day', 5)
$$, 'A tạo được link trên đề của chính mình');

-- WITH CHECK: không được tạo đề rồi gán cho người khác.
select pg_temp.want_error($$
  insert into exams (title, created_by)
  values ('Mượn tên B', 'bbbbbbbb-0000-4000-8000-00000000000b')
$$, 'A KHÔNG tạo được đề mang tên B (WITH CHECK)', '42501');

select pg_temp.want_ok($$
  insert into exams (id, title, created_by)
  values ('a9000000-0000-4000-8000-00000000000a', 'Đề mới của A',
          'aaaaaaaa-0000-4000-8000-00000000000a')
$$, 'A tạo được đề cho chính mình');
select pg_temp.want((select count(*) from exams) = 2, 'A thấy 2 đề sau khi tự tạo thêm');

-- ĐIỂM QUAN TRỌNG NHẤT: GV đã đăng nhập vẫn không chạm được đề/đáp án.
select pg_temp.want_error($$ select count(*) from questions $$,
  'A KHÔNG đọc được questions — NEVER #2 đứng cả với session hợp lệ', '42501');
select pg_temp.want_error($$ select count(*) from question_groups $$,
  'A KHÔNG đọc được question_groups', '42501');
select pg_temp.want_error($$ select count(*) from attempt_answers $$,
  'A KHÔNG đọc được attempt_answers', '42501');
select pg_temp.want_error($$ select count(*) from score_conversion $$,
  'A KHÔNG đọc được score_conversion', '42501');

-- ── Đóng vai GV B: đối xứng ─────────────────────────────────────────────────
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}';
select pg_temp.want((select count(*) from exams) = 1, 'B thấy ĐÚNG 1 đề (không thấy 2 đề của A)');

-- ── Không có JWT ────────────────────────────────────────────────────────────
set local "request.jwt.claims" = '';
select pg_temp.want((select count(*) from exams) = 0, 'không có JWT → thấy 0 đề');

-- ── Về quyền cao nhất để kiểm những gì GV không thấy được ───────────────────
reset role;
select pg_temp.want(
  (select title from exams where id = 'b0000000-0000-4000-8000-00000000000b') = 'Đề của B',
  'đề của B KHÔNG bị A sửa (kiểm bằng quyền cao, sau reset role)');
select pg_temp.want(
  (select count(*) from exams where title = 'Mượn tên B') = 0,
  'không có đề nào bị A gán sang tên B');
select pg_temp.want(
  (select revoked_at is null from exam_links
    where id = 'b4000000-0000-4000-8000-00000000000b'),
  'link của B KHÔNG bị A rút (kiểm bằng quyền cao, sau reset role)');
select pg_temp.want(
  (select count(*) from exam_links
    where exam_id = 'b0000000-0000-4000-8000-00000000000b') = 1,
  'đề của B vẫn đúng 1 link — A không treo thêm được link nào lên đó');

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
  raise notice '  ✓ %/% policy GV đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
