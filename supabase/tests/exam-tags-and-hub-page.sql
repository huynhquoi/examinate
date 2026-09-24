-- Test bảng `tags`/`exam_tags` + RPC `practice_hub_page`. Phase 02
-- (plans/260923-1557-chuyen-app-sang-luyen-tap/phase-02-tag-hub-trang-de-dap-an.md,
-- Implementation Steps #1).
--
-- Ba mảng:
--   1. `tags`: seed 8 dòng, unique CASE-INSENSITIVE theo tên.
--   2. RLS `exam_tags`: GV A không gán/gỡ được tag cho đề của GV B (tag toàn cục,
--      nhưng QUYỀN GÁN vẫn theo chủ sở hữu đề — Key Insight 6).
--   3. `practice_hub_page`: phân trang 20/5 (25 đề), lọc tag, `is_disabled` bị
--      loại, `ilike` KHÔNG để `%`/`_` trong chuỗi tìm biến thành wildcard thật,
--      `listening_only`, `limit` kẹp 50.
--
-- UUID fixture dựng bằng `lpad(n::text, 12, '0')` ghép sau tiền tố cố định — chữ
-- số thập phân LUÔN là hex hợp lệ, nên không cần bảng tra tay từng UUID (nguồn
-- lỗi rẻ tiền nếu gõ tay 32 ký tự hex).
--
-- Chạy: npm run test:hub-page  /  npm run test:hub-page:remote
-- Toàn bộ trong MỘT transaction, rollback ở cuối — không để lại dấu vết.

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
-- Section 2 chuyển sang role `authenticated` để giả lập auth.uid() — role đó cần
-- quyền ghi vào bảng tạm này (cùng lý do rls-teacher-policies.sql).
grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (label || coalesce(' — ' || detail, ''), coalesce(cond, false));
end $f$ language plpgsql;

-- Kỳ vọng lỗi — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO (không bắt `when others` rồi ghi PASS
-- cho mọi exception — xem lý lẽ đầy đủ ở schema-invariants.sql).
create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi]', false);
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

-- ── Bối cảnh: hai GV ─────────────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('aaaaaaaa-9000-4000-8000-00000000a001'::uuid, 'gv-a-hubtest@test.local'),
  ('bbbbbbbb-9000-4000-8000-00000000b001'::uuid, 'gv-b-hubtest@test.local')
) as u(id, email);

insert into exams (id, title, created_by) values
  ('a0000000-9000-4000-8000-00000000a001', '[HUBTEST] Đề của A', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('b0000000-9000-4000-8000-00000000b001', '[HUBTEST] Đề của B', 'bbbbbbbb-9000-4000-8000-00000000b001');

-- Ẩn output của các câu `select pg_temp.want(...)` từ đây trở đi.
\o /dev/null

-- ════════════════════════════════════════════════════════════════════════════
-- 1. tags — seed 8 dòng + unique case-insensitive
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want((select count(*) from tags) = 8, 'seed đúng 8 tag', (select count(*)::text from tags));
select pg_temp.want(
  (select count(*) from tags where name in
    ('TOEIC', 'ETS 2020', 'ETS 2021', 'ETS 2022', 'ETS 2023', 'ETS 2024', 'ETS 2025', 'ETS 2026')) = 8,
  'đủ tên TOEIC + ETS 2020..2026');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-9000-4000-8000-00000000a001","role":"authenticated"}';

select pg_temp.want_error($$
  insert into tags (name) values ('toeic')
$$, 'tạo tag trùng tên khác hoa/thường (toeic vs TOEIC) → 23505 unique', '23505');

select pg_temp.want_ok($$
  insert into tags (name) values ('[HUBTEST] Tag riêng')
$$, 'GV tạo tag mới hợp lệ');

-- ════════════════════════════════════════════════════════════════════════════
-- 2. exam_tags RLS — GV A không gán/gỡ tag cho đề của GV B
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want_error($$
  insert into exam_tags (exam_id, tag_id)
  values ('b0000000-9000-4000-8000-00000000b001', (select id from tags where name = 'TOEIC'))
$$, 'A KHÔNG gán được tag cho đề của B (WITH CHECK)', '42501');

select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('a0000000-9000-4000-8000-00000000a001', (select id from tags where name = 'TOEIC'))
$$, 'A gán được tag TOEIC cho đề của chính mình');
select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('a0000000-9000-4000-8000-00000000a001', (select id from tags where name = '[HUBTEST] Tag riêng'))
$$, 'A gán thêm tag riêng cho đề của chính mình (2 tag)');

set local "request.jwt.claims" = '{"sub":"bbbbbbbb-9000-4000-8000-00000000b001","role":"authenticated"}';
select pg_temp.want_ok($$
  insert into exam_tags (exam_id, tag_id)
  values ('b0000000-9000-4000-8000-00000000b001', (select id from tags where name = 'ETS 2024'))
$$, 'B gán được tag cho đề của chính mình');

-- B không THẤY dòng exam_tags của A (USING lọc) nên DELETE này khớp 0 dòng —
-- KHÔNG ném lỗi. Kiểm bằng đếm SAU khi reset role (cùng khuôn
-- rls-teacher-policies.sql, mục "Thử chiếm đề của B").
delete from exam_tags where exam_id = 'a0000000-9000-4000-8000-00000000a001';

reset role;
select pg_temp.want(
  (select count(*) from exam_tags where exam_id = 'a0000000-9000-4000-8000-00000000a001') = 2,
  '2 tag của A KHÔNG bị B xoá (kiểm bằng quyền cao, sau reset role)');

-- Hình dạng `tags` jsonb trả về đúng — không phụ thuộc thứ tự phần tử.
select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) @> '[{"name": "TOEIC"}]'::jsonb,
  'jsonb tags của A chứa TOEIC');
select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) @> '[{"name": "[HUBTEST] Tag riêng"}]'::jsonb,
  'jsonb tags của A chứa tag riêng vừa tạo');
select pg_temp.want(
  (select jsonb_array_length(tags) from practice_hub_page(null, '[HUBTEST] Đề của A', false, 20, 0)) = 2,
  'đề A: đúng 2 tag, không thừa không thiếu');
select pg_temp.want(
  (select tags from practice_hub_page(null, '[HUBTEST] Đề của B', false, 20, 0)) @> '[{"name": "ETS 2024"}]'::jsonb,
  'đề B vẫn có tag ETS 2024 (DELETE của chính B không liên quan)');
select pg_temp.want(
  (select jsonb_array_length(tags) from practice_hub_page(null, '[HUBTEST] Đề của B', false, 20, 0)) = 1,
  'đề B: đúng 1 tag');

-- ════════════════════════════════════════════════════════════════════════════
-- 3. practice_hub_page — phân trang, lọc tag, tìm an toàn, listening_only, limit
-- ════════════════════════════════════════════════════════════════════════════

-- 25 đề HIỆN (n=1..25) + 1 đề ẨN (n=9999), cùng tiền tố để cô lập khỏi mọi đề
-- khác trong DB qua `q`.
insert into exams (id, title, created_by)
select ('c0000000-9000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       '[HUBTEST-PAGE] Đề ' || lpad(n::text, 2, '0'),
       'aaaaaaaa-9000-4000-8000-00000000a001'
from generate_series(1, 25) as n;

insert into exams (id, title, created_by, is_disabled)
select ('c0000000-9000-4000-8000-' || lpad('9999', 12, '0'))::uuid,
       '[HUBTEST-PAGE] Đề ẩn', 'aaaaaaaa-9000-4000-8000-00000000a001', true;

select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0)) = 20,
  'trang 1: đúng 20 đề');
select pg_temp.want(
  (select total_count from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0) limit 1) = 25,
  '25 đề HIỆN khớp (đề ẨN KHÔNG được tính vào 26)');
select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 20)) = 5,
  'trang 2 (offset 20): đúng 5 đề còn lại');
select pg_temp.want(
  not exists (
    select 1 from practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 0) p1
    join practice_hub_page(null, '[HUBTEST-PAGE]', false, 20, 20) p2 using (id)
  ),
  'trang 1 và trang 2 KHÔNG trùng đề nào');
select pg_temp.want(
  not exists (
    select 1 from practice_hub_page(null, '[HUBTEST-PAGE]', false, 50, 0)
    where id = ('c0000000-9000-4000-8000-' || lpad('9999', 12, '0'))::uuid
  ),
  'đề is_disabled=true KHÔNG xuất hiện dù khớp q');

-- ── Tag filter (exam n=1, n=2 mang tag riêng) ────────────────────────────────
insert into tags (name) values ('[HUBTEST-PAGE] TagX');
insert into exam_tags (exam_id, tag_id)
select ('c0000000-9000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (select id from tags where name = '[HUBTEST-PAGE] TagX')
from (values (1), (2)) as v(n);

select pg_temp.want(
  (select count(*) from practice_hub_page(
    (select id from tags where name = '[HUBTEST-PAGE] TagX'), '[HUBTEST-PAGE]', false, 20, 0)) = 2,
  'lọc theo tag: đúng 2 đề mang tag đó');

-- ── listening_only (exam n=3 gắn audio) ──────────────────────────────────────
insert into question_groups (exam_id, part, order_index, audio_url, audio_duration_seconds)
values (('c0000000-9000-4000-8000-' || lpad('3', 12, '0'))::uuid, 1, 0, 'fake/audio.mp3', 10);

select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-PAGE]', true, 20, 0)) = 1,
  'listening_only: đúng 1 đề có audio');
select pg_temp.want(
  (select has_listening from practice_hub_page(null, '[HUBTEST-PAGE]', true, 20, 0) limit 1) = true,
  'has_listening = true cho đề vừa gắn audio');

-- ── ilike KHÔNG để %/_ trong chuỗi tìm biến thành wildcard thật ─────────────
-- Cặp LITERAL/DECOY: nếu escape đúng, tìm 'A%B' chỉ khớp đề chứa ĐÚNG chuỗi
-- "A%B" — đề "AxyzB" (thay % bằng vài ký tự bất kỳ) KHÔNG được khớp. Escape SAI
-- (% vẫn là wildcard thật) sẽ khớp CẢ HAI, vì "xyz" thoả "không-hoặc-nhiều ký tự".
-- Tương tự "_" (khớp ĐÚNG MỘT ký tự bất kỳ) với cặp "C_D"/"CqD".
insert into exams (id, title, created_by) values
  ('c0000000-9000-4000-8000-0000e0000001', '[HUBTEST-ESCAPE] A%B', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000002', '[HUBTEST-ESCAPE] AxyzB', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000003', '[HUBTEST-ESCAPE] C_D', 'aaaaaaaa-9000-4000-8000-00000000a001'),
  ('c0000000-9000-4000-8000-0000e0000004', '[HUBTEST-ESCAPE] CqD', 'aaaaaaaa-9000-4000-8000-00000000a001');

select pg_temp.want(
  (select count(*) from practice_hub_page(null, 'A%B', false, 20, 0)) = 1,
  'q chứa "%" literal: CHỈ khớp đề có đúng chuỗi "A%B", không khớp "AxyzB"');
select pg_temp.want(
  exists (select 1 from practice_hub_page(null, 'A%B', false, 20, 0)
          where id = 'c0000000-9000-4000-8000-0000e0000001'),
  'đúng đề "A%B" nằm trong kết quả');

select pg_temp.want(
  (select count(*) from practice_hub_page(null, 'C_D', false, 20, 0)) = 1,
  'q chứa "_" literal: CHỈ khớp đề có đúng chuỗi "C_D", không khớp "CqD"');
select pg_temp.want(
  exists (select 1 from practice_hub_page(null, 'C_D', false, 20, 0)
          where id = 'c0000000-9000-4000-8000-0000e0000003'),
  'đúng đề "C_D" nằm trong kết quả');

-- ── p_limit > 50 bị kẹp ──────────────────────────────────────────────────────
insert into exams (id, title, created_by)
select ('c0000000-9000-4000-8000-' || lpad((200000 + n)::text, 12, '0'))::uuid,
       '[HUBTEST-CLAMP] Đề ' || lpad(n::text, 2, '0'),
       'aaaaaaaa-9000-4000-8000-00000000a001'
from generate_series(1, 55) as n;

select pg_temp.want(
  (select total_count from practice_hub_page(null, '[HUBTEST-CLAMP]', false, 1000, 0) limit 1) = 55,
  'total_count đúng 55 (không bị ảnh hưởng bởi limit kẹp)');
select pg_temp.want(
  (select count(*) from practice_hub_page(null, '[HUBTEST-CLAMP]', false, 1000, 0)) = 50,
  'p_limit = 1000 bị KẸP về 50, không trả 55 dòng');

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
  raise notice '  ✓ %/% phép thử tags/exam_tags/practice_hub_page đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
