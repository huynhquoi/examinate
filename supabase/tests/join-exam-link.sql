-- Test `join_exam_link(uuid, text)` — cửa vào của link lớp.
--
-- BA THỨ FILE NÀY BẢO VỆ:
--
--   1. KHÔNG BAO GIỜ GHÉP SAI NGƯỜI. Hai em cùng tên phải LỖI, không được đoán.
--      `select ... into` gặp nhiều dòng thì lấy dòng đầu và không báo gì — em A làm
--      bài, điểm vào sổ em B, không ai phát hiện. Đó là lỗi tệ nhất hệ thống này
--      tạo ra được, nên nó cần test chứ không phải một dòng nhắc trong plan.
--
--   2. THỨ TỰ resume-TRƯỚC-cap. Em đã join thì đã tiêu một `use`. Kiểm cap trước
--      thì lớp đủ 30/30, một em reload mất localStorage là bị chặn khỏi CHÍNH bài
--      mình đang làm — giữa buổi thi.
--
--   3. MỌI MESSAGE LÀ ASCII, và TOKEN tách được ở dấu `:` đầu. Edge Function phase
--      02 dịch theo đúng token đó; PostgREST 14.15 thì nuốt sạch code/message/hint
--      khi có ký tự ngoài ASCII (HANDOFF §2). Cả hai điều kiện được kiểm ở
--      `want_join_error`, nên đây là hợp đồng có test, không phải quy ước.
--
-- Chạy: npm run test:join-link  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Kỳ vọng lỗi ở tầng DDL — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO. `exception when others` trơn
-- làm mọi exception thành PASS (xem `edit-exam-group.sql`).
create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHONG loi - khong co gi chan]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
    if left(actual, length(expected_sqlstate)) <> expected_sqlstate then
      insert into _r values (
        label || format(' [LOI SAI LY DO: cho %s, gap %s - %s]', expected_sqlstate, actual, msg),
        false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

-- Kỳ vọng lỗi TỪ HÀM JOIN. Kiểm ĐÚNG hai thứ Edge Function dựa vào:
--   · message ASCII thuần  → PostgREST serialize được (bằng không mất sạch)
--   · TOKEN trước dấu `:`  → thứ EF tách ra để chọn câu tiếng Việt
-- SQLSTATE một mình không đủ: cả bốn mã lỗi đều là P0002 có chủ đích.
create or replace function pg_temp.want_join_error(sql text, label text, expected_token text)
  returns void as $f$
declare msg text; got_token text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHONG loi - khong co gi chan]', false);
  exception when others then
    msg := sqlerrm;
    if msg ~ '[^[:ascii:]]' then
      insert into _r values (label || format(' [MESSAGE KHONG ASCII: %s]', msg), false);
      return;
    end if;
    got_token := split_part(msg, ':', 1);
    if got_token <> expected_token then
      insert into _r values (
        label || format(' [TOKEN SAI: cho %s, gap "%s"]', expected_token, msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

create or replace function pg_temp.jn(p_slug uuid, p_name text) returns jsonb as $f$
  select public.join_exam_link(p_slug, p_name)
$f$ language sql;

-- ════════════════════════════════════════════════════════════════════════════
-- FIXTURE
-- ════════════════════════════════════════════════════════════════════════════

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values ('aaaaaaaa-0000-4000-8000-0000000000aa', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'gv-join@test.local', 'x', now(), now(), now(),
        '', '', '', '', '', '', '', '');

-- Roster. Cố ý có:
--   · một tên có DẤU (S3) để chứng minh khớp tên KHÔNG bỏ dấu
--   · hai em chuẩn hoá về cùng một tên (S4/S5) để chứng minh nó LỖI, không đoán
--   · một em ở lớp khác (S6) để test `class_label` của link
insert into students (id, full_name, student_code, class_label, created_by) values
  ('11111111-0000-4000-8000-000000000001', 'Nguyen Van A',    'HS01', 'A1',
   'aaaaaaaa-0000-4000-8000-0000000000aa'),
  ('11111111-0000-4000-8000-000000000002', 'Tran Thi B',      'HS02', 'A1',
   'aaaaaaaa-0000-4000-8000-0000000000aa'),
  ('11111111-0000-4000-8000-000000000003', 'Nguyễn Văn Hoà',  'HS03', 'A1',
   'aaaaaaaa-0000-4000-8000-0000000000aa'),
  ('11111111-0000-4000-8000-000000000004', 'Pham Duy Trung',  'HS04', 'A1',
   'aaaaaaaa-0000-4000-8000-0000000000aa'),
  ('11111111-0000-4000-8000-000000000005', 'PHAM  duy Trung', 'HS05', 'A1',
   'aaaaaaaa-0000-4000-8000-0000000000aa'),
  ('11111111-0000-4000-8000-000000000006', 'Le Van C',        'HS06', 'B2',
   'aaaaaaaa-0000-4000-8000-0000000000aa');

-- Đề nhỏ nhất mà `import_exam` nhận (cùng khuôn `edit-exam-group.sql`).
create or replace function pg_temp.mk_exam(p_owner uuid, p_title text) returns uuid as $f$
  select import_exam(jsonb_build_object(
    'created_by', p_owner, 'title', p_title,
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','GA','part',2,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url','media/a.mp3','audio_duration_seconds',10),
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','GA','question_no',7,'part',2,'question_text','p2',
        'option_a','a','option_b','b','option_c','c','option_d',null,
        'correct_answer','A','explanation',null),
      jsonb_build_object('group_key','G5','question_no',101,'part',5,'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  ));
$f$ language sql;

-- Một đề RIÊNG cho mỗi nhóm phép thử. Bắt buộc, không phải cho gọn: bước 4 của hàm
-- tìm attempt sống theo ĐỀ, nên hai nhóm dùng chung đề thì nhóm sau luôn resume bài
-- của nhóm trước và không phép thử nào còn kiểm đúng thứ nó định kiểm.
create temp table _fx as select
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E1 happy')    as e1,
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E2 cap')      as e2,
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E3 revoke')   as e3,
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E4 resit')    as e4,
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E5 unpub')    as e5,
  pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000aa', '[JOIN] E6 probe')    as e6;

create or replace function pg_temp.e1() returns uuid as $f$ select e1 from _fx $f$ language sql;
create or replace function pg_temp.e2() returns uuid as $f$ select e2 from _fx $f$ language sql;
create or replace function pg_temp.e3() returns uuid as $f$ select e3 from _fx $f$ language sql;
create or replace function pg_temp.e4() returns uuid as $f$ select e4 from _fx $f$ language sql;
create or replace function pg_temp.e5() returns uuid as $f$ select e5 from _fx $f$ language sql;
create or replace function pg_temp.e6() returns uuid as $f$ select e6 from _fx $f$ language sql;

-- E5 cố ý ĐỂ ĐÓNG — nó là fixture cho phép thử "đề chưa mở thì link vô dụng".
update exams set is_published = true
 where id in (pg_temp.e1(), pg_temp.e2(), pg_temp.e3(), pg_temp.e4(), pg_temp.e6());

insert into exam_links (id, exam_id, slug, label, class_label, expires_at, max_uses) values
  ('c0000001-0000-4000-8000-000000000001', pg_temp.e1(),
   'd0000001-0000-4000-8000-000000000001', 'L1 happy',   null, now() + interval '1 day', 2),
  ('c0000002-0000-4000-8000-000000000002', pg_temp.e1(),
   'd0000002-0000-4000-8000-000000000002', 'L expired',  null, now() - interval '1 hour', 5),
  ('c0000003-0000-4000-8000-000000000003', pg_temp.e1(),
   'd0000003-0000-4000-8000-000000000003', 'L lop B2',   'B2', now() + interval '1 day', 5),
  ('c0000004-0000-4000-8000-000000000004', pg_temp.e1(),
   'd0000004-0000-4000-8000-000000000004', 'L trung ten',null, now() + interval '1 day', 5),
  ('c0000005-0000-4000-8000-000000000005', pg_temp.e2(),
   'd0000005-0000-4000-8000-000000000005', 'L cap 1',    null, now() + interval '1 day', 1),
  ('c0000006-0000-4000-8000-000000000006', pg_temp.e3(),
   'd0000006-0000-4000-8000-000000000006', 'L se bi rut',null, now() + interval '1 day', 5),
  ('c0000007-0000-4000-8000-000000000007', pg_temp.e3(),
   'd0000007-0000-4000-8000-000000000007', 'L thay the', null, now() + interval '1 day', 5),
  ('c0000008-0000-4000-8000-000000000008', pg_temp.e4(),
   'd0000008-0000-4000-8000-000000000008', 'L buoi 1',   null, now() + interval '1 day', 5),
  ('c0000009-0000-4000-8000-000000000009', pg_temp.e4(),
   'd0000009-0000-4000-8000-000000000009', 'L buoi 2',   null, now() + interval '1 day', 5),
  ('c000000a-0000-4000-8000-00000000000a', pg_temp.e5(),
   'd000000a-0000-4000-8000-00000000000a', 'L de dong',  null, now() + interval '1 day', 5),
  ('c000000b-0000-4000-8000-00000000000b', pg_temp.e6(),
   'd000000b-0000-4000-8000-00000000000b', 'L probe',    null, now() + interval '1 day', 5);

-- ════════════════════════════════════════════════════════════════════════════
-- A. Đường đi thẳng: join, join lại, chuẩn hoá tên
-- ════════════════════════════════════════════════════════════════════════════

create temp table _a1 as
select pg_temp.jn('d0000001-0000-4000-8000-000000000001', 'Nguyen Van A') as r;

select pg_temp.want((select (r->>'token') is not null from _a1),
  'A1: ten khop -> co token');
select pg_temp.want((select (r->>'rejoined')::boolean = false from _a1),
  'A1: lan dau -> rejoined = false');
select pg_temp.want(
  (select uses = 1 from exam_links where id = 'c0000001-0000-4000-8000-000000000001'),
  'A1: uses = 1');
select pg_temp.want(
  (select rejoin_count = 0
          and status = 'pending'
          and link_id = 'c0000001-0000-4000-8000-000000000001'
          and student_id = '11111111-0000-4000-8000-000000000001'
     from exam_attempts
    where token = (select (r->>'token')::uuid from _a1)),
  'A1: attempt moi - rejoin_count = 0, status pending, dung link va dung em');
-- `expires_at` phủ trọn 2700 + 4500 + 30 phút. Đặt hạn ngắn hơn thời lượng đề là em
-- ấy bị đẩy ra giữa bài mà không có gì báo trước.
select pg_temp.want(
  (select expires_at > now() + interval '2 hours 25 minutes'
     from exam_attempts where token = (select (r->>'token')::uuid from _a1)),
  'A1: expires_at phu tron thoi luong de + du');

create temp table _a2 as
select pg_temp.jn('d0000001-0000-4000-8000-000000000001', 'Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _a2) = (select r->>'token' from _a1)),
  'A2: goi lai cung ten -> CUNG token');
select pg_temp.want((select (r->>'rejoined')::boolean = true from _a2),
  'A2: goi lai -> rejoined = true');
select pg_temp.want(
  (select uses = 1 from exam_links where id = 'c0000001-0000-4000-8000-000000000001'),
  'A2: uses VAN 1 - resume khong tieu them luot');
select pg_temp.want(
  (select rejoin_count = 1 from exam_attempts
    where token = (select (r->>'token')::uuid from _a1)),
  'A2: rejoin_count = 1');

-- Chuẩn hoá: hạ chữ thường + gộp khoảng trắng. Học sinh gõ trên điện thoại thì thừa
-- khoảng trắng là chuyện thường; chặn vì lý do đó là chặn oan.
create temp table _a3 as
select pg_temp.jn('d0000001-0000-4000-8000-000000000001', '  nguyen   VAN a  ') as r;

select pg_temp.want((select (select r->>'token' from _a3) = (select r->>'token' from _a1)),
  'A3: khac hoa/thuong + thua khoang trang -> CUNG token');
select pg_temp.want(
  (select rejoin_count = 2 from exam_attempts
    where token = (select (r->>'token')::uuid from _a1)),
  'A3: rejoin_count = 2');
select pg_temp.want(
  (select count(*) = 1 from exam_attempts
    where exam_id = pg_temp.e1() and student_id = '11111111-0000-4000-8000-000000000001'),
  'A3: ba lan join -> VAN dung MOT attempt');

-- ════════════════════════════════════════════════════════════════════════════
-- B. Cap: `max_uses = 1`
-- ════════════════════════════════════════════════════════════════════════════

create temp table _b1 as
select pg_temp.jn('d0000005-0000-4000-8000-000000000005', 'Nguyen Van A') as r;

select pg_temp.want(
  (select uses = 1 from exam_links where id = 'c0000005-0000-4000-8000-000000000005'),
  'B1: em thu nhat vao duoc, uses = 1/1');

select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000005-0000-4000-8000-000000000005', 'Tran Thi B') $$,
  'B2: em thu hai -> LINK_FULL', 'LINK_FULL');

select pg_temp.want(
  (select count(*) = 0 from exam_attempts
    where exam_id = pg_temp.e2() and student_id = '11111111-0000-4000-8000-000000000002'),
  'B2: em bi chan KHONG de lai attempt rac');

-- Lý do thứ tự resume-trước-cap tồn tại. Link đã đầy mà em ĐÃ join phải vào lại được.
create temp table _b3 as
select pg_temp.jn('d0000005-0000-4000-8000-000000000005', 'Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _b3) = (select r->>'token' from _b1)),
  'B3: link DAY nhung em da join -> VAN vao lai duoc (resume TRUOC cap)');
select pg_temp.want(
  (select uses = 1 from exam_links where id = 'c0000005-0000-4000-8000-000000000005'),
  'B3: uses khong vuot cap');

-- ════════════════════════════════════════════════════════════════════════════
-- C. Rút link giữa buổi: bài đang làm không được chết theo
-- ════════════════════════════════════════════════════════════════════════════

create temp table _c1 as
select pg_temp.jn('d0000006-0000-4000-8000-000000000006', 'Nguyen Van A') as r;

update exam_attempts set status = 'in_progress'
 where token = (select (r->>'token')::uuid from _c1);

update exam_links set revoked_at = now()
 where id = 'c0000006-0000-4000-8000-000000000006';

select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000006-0000-4000-8000-000000000006', 'Nguyen Van A') $$,
  'C2: link da rut -> LINK_INVALID', 'LINK_INVALID');

create temp table _c3 as
select pg_temp.jn('d0000007-0000-4000-8000-000000000007', 'Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _c3) = (select r->>'token' from _c1)),
  'C3: link MOI cung de -> resume bai dang lam, khong phat bai trang');
select pg_temp.want(
  (select uses = 0 from exam_links where id = 'c0000007-0000-4000-8000-000000000007'),
  'C4: resume qua link moi -> link moi uses = 0');
select pg_temp.want(
  (select link_id = 'c0000006-0000-4000-8000-000000000006' from exam_attempts
    where token = (select (r->>'token')::uuid from _c1)),
  'C5: attempt giu nguyen link sinh ra no, khong bi doi chu');

-- ════════════════════════════════════════════════════════════════════════════
-- D. Đã nộp: cùng link thì về bài cũ, link MỚI thì thi lại
--
-- Đây là quyết định #6. Trigger `protect_submitted_attempt` chặn xoá bài đã nộp ở
-- MỌI role, nên khoá một-attempt-một-em theo ĐỀ là vĩnh viễn không thi lại được.
-- ════════════════════════════════════════════════════════════════════════════

create temp table _d1 as
select pg_temp.jn('d0000008-0000-4000-8000-000000000008', 'Nguyen Van A') as r;

update exam_attempts set status = 'submitted', submitted_at = now()
 where token = (select (r->>'token')::uuid from _d1);

create temp table _d2 as
select pg_temp.jn('d0000008-0000-4000-8000-000000000008', 'Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _d2) = (select r->>'token' from _d1)),
  'D2: da nop, join lai CUNG link -> cung token');
select pg_temp.want(
  (select count(*) = 1 from exam_attempts
    where exam_id = pg_temp.e4() and student_id = '11111111-0000-4000-8000-000000000001'),
  'D2: khong sinh bai trang thu hai');

create temp table _d3 as
select pg_temp.jn('d0000009-0000-4000-8000-000000000009', 'Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _d3) <> (select r->>'token' from _d1)),
  'D3: da nop, join link MOI -> attempt MOI (thi lai duoc)');
select pg_temp.want((select (r->>'rejoined')::boolean = false from _d3),
  'D3: attempt moi -> rejoined = false');
select pg_temp.want(
  (select uses = 1 from exam_links where id = 'c0000009-0000-4000-8000-000000000009'),
  'D3: link moi uses = 1');
select pg_temp.want(
  (select count(*) = 2 from exam_attempts
    where exam_id = pg_temp.e4() and student_id = '11111111-0000-4000-8000-000000000001'),
  'D3: dung 2 attempt tren de nay - bai cu con nguyen');

-- ════════════════════════════════════════════════════════════════════════════
-- E. LINK_INVALID gộp bốn lý do — không cho người dò slug biết mình dò đúng hướng
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want_join_error(
  $$ select public.join_exam_link('e0000000-0000-4000-8000-00000000dead', 'Nguyen Van A') $$,
  'E1: slug khong ton tai -> LINK_INVALID', 'LINK_INVALID');

select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000002-0000-4000-8000-000000000002', 'Nguyen Van A') $$,
  'E2: link het han -> LINK_INVALID', 'LINK_INVALID');

select pg_temp.want_join_error(
  $$ select public.join_exam_link('d000000a-0000-4000-8000-00000000000a', 'Nguyen Van A') $$,
  'E3: de chua mo -> LINK_INVALID', 'LINK_INVALID');

-- ════════════════════════════════════════════════════════════════════════════
-- F. Khớp tên — mỗi phép thử "bị chặn" kèm ĐỐI CHỨNG "vào được" (HANDOFF §6)
-- ════════════════════════════════════════════════════════════════════════════

-- Roster có 'Nguyễn Văn Hoà'. Gõ không dấu KHÔNG khớp — có chủ đích: `unaccent` làm
-- "Hoà" khớp "Hoa", và ghép sai người tệ hơn là bắt em ấy gõ lại.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000001-0000-4000-8000-000000000001', 'Nguyen Van Hoa') $$,
  'F1: go khong dau -> NAME_NOT_IN_ROSTER', 'NAME_NOT_IN_ROSTER');

create temp table _f1b as
select pg_temp.jn('d0000001-0000-4000-8000-000000000001', 'Nguyễn Văn Hoà') as r;

select pg_temp.want((select (r->>'token') is not null from _f1b),
  'F1b DOI CHUNG: go DUNG dau -> vao duoc (F1 fail vi dau, khong vi ly do khac)');

-- Sau F1b thì L1 đã 2/2. Cap chặn em thứ ba, và nó chặn SAU khi khớp tên xong.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000001-0000-4000-8000-000000000001', 'Tran Thi B') $$,
  'F1c: link happy da day -> LINK_FULL', 'LINK_FULL');

-- `class_label` trên link: chỉ HS lớp đó join được.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000003-0000-4000-8000-000000000003', 'Nguyen Van A') $$,
  'F2: link gan lop B2, em lop A1 -> NAME_NOT_IN_ROSTER', 'NAME_NOT_IN_ROSTER');

create temp table _f2b as
select pg_temp.jn('d0000003-0000-4000-8000-000000000003', 'Le Van C') as r;

select pg_temp.want((select (r->>'token') is not null from _f2b),
  'F2b DOI CHUNG: em DUNG lop B2 -> vao duoc');

-- Hai em chuẩn hoá về cùng một tên. PHẢI lỗi, và PHẢI không ghép bừa vào ai.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('d0000004-0000-4000-8000-000000000004', 'Pham Duy Trung') $$,
  'F3: hai em cung ten -> NAME_AMBIGUOUS', 'NAME_AMBIGUOUS');

select pg_temp.want(
  (select count(*) = 0 from exam_attempts
    where student_id in ('11111111-0000-4000-8000-000000000004',
                         '11111111-0000-4000-8000-000000000005')),
  'F3: KHONG ghep bua - khong em nao trong hai em co attempt');

select pg_temp.want(
  (select uses = 0 from exam_links where id = 'c0000004-0000-4000-8000-000000000004'),
  'F3: loi ten khong tieu luot cua link');

-- Message không được chứa tên nào trong roster: tên là credential vào lại bài
-- (quyết định #2), nên một message "co phai ban Le Van C khong?" là rò credential.
create or replace function pg_temp.join_msg(p_slug uuid, p_name text) returns text as $f$
begin
  perform public.join_exam_link(p_slug, p_name);
  return '(khong loi)';
exception when others then
  return sqlerrm;
end $f$ language plpgsql;

select pg_temp.want(
  (select pg_temp.join_msg('d0000004-0000-4000-8000-000000000004', 'Pham Duy Trung')
          not like '%HS0%'),
  'F4: message loi khong chua ma HS nao');
select pg_temp.want(
  (select pg_temp.join_msg('d0000001-0000-4000-8000-000000000001', 'Khong Ai Ca')
          not like '%Nguyen Van A%'),
  'F4: message loi khong liet ke ten nao trong roster');

-- ════════════════════════════════════════════════════════════════════════════
-- G. Ràng buộc DDL — lớp cuối, độc lập với hàm
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want_error(
  $$ insert into exam_links (exam_id, expires_at, max_uses, uses)
     select e1, now() + interval '1 day', 2, 3 from _fx $$,
  'G1: uses > max_uses -> 23514 (CHECK uses_within_cap)', '23514');

select pg_temp.want_error(
  $$ insert into exam_links (exam_id, expires_at, max_uses)
     select e1, now() + interval '1 day', 0 from _fx $$,
  'G2: max_uses = 0 -> 23514', '23514');

select pg_temp.want_error(
  $$ insert into exam_links (exam_id, expires_at, max_uses)
     select e1, now() + interval '1 day', 201 from _fx $$,
  'G3: max_uses = 201 -> 23514', '23514');

select pg_temp.want_error(
  $$ insert into exam_attempts (exam_id, student_id, link_id, expires_at)
     select e1, '11111111-0000-4000-8000-000000000001',
            'c0000001-0000-4000-8000-000000000001', now() + interval '1 day' from _fx $$,
  'G4: hai attempt cung (link_id, student_id) -> 23505', '23505');

-- Index là PARTIAL. Attempt tạo trước khi có link lớp (`link_id` null) vẫn hợp lệ, kể
-- cả nhiều bản — nếu không thì migration này vỡ trên DB đang có dữ liệu.
--
-- Bọc trong hàm chứ không viết CTE: một `with ... insert ... returning` chỉ chạy được
-- ở top level, không nằm được trong subquery của `want`.
create or replace function pg_temp.two_legacy_attempts() returns boolean as $f$
declare n integer;
begin
  insert into exam_attempts (exam_id, student_id, expires_at)
  values (pg_temp.e1(), '11111111-0000-4000-8000-000000000002', now() + interval '1 day'),
         (pg_temp.e1(), '11111111-0000-4000-8000-000000000002', now() + interval '1 day');
  select count(*) into n from exam_attempts
   where student_id = '11111111-0000-4000-8000-000000000002' and link_id is null;
  return n = 2;
exception when others then
  return false;
end $f$ language plpgsql;

select pg_temp.want(pg_temp.two_legacy_attempts(),
  'G5: link_id NULL khong bi unique index chan (index la PARTIAL)');

select pg_temp.want_error(
  $$ delete from exam_links where id = 'c0000001-0000-4000-8000-000000000001' $$,
  'G6: xoa link da co luot thi -> 23503 (rut chu khong xoa)', '23503');

-- ĐỐI CHỨNG: link CHƯA sinh attempt thì xoá cứng được. Không có phép thử này thì
-- một FK `restrict` gắn sai chỗ vẫn làm G6 pass.
insert into exam_links (id, exam_id, slug, expires_at, max_uses)
select 'c000000c-0000-4000-8000-00000000000c', e1,
       'd000000c-0000-4000-8000-00000000000c', now() + interval '1 day', 5 from _fx;

create or replace function pg_temp.delete_free_link() returns boolean as $f$
declare n integer;
begin
  delete from exam_links where id = 'c000000c-0000-4000-8000-00000000000c';
  get diagnostics n = row_count;
  return n = 1;
exception when others then
  return false;
end $f$ language plpgsql;

select pg_temp.want(pg_temp.delete_free_link(),
  'G7 DOI CHUNG: link chua co luot thi -> xoa cung duoc');

-- ════════════════════════════════════════════════════════════════════════════
-- Tự kiểm bộ đo — suite luôn-xanh còn tệ hơn không có suite (HANDOFF §6)
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want(false, 'PROBE-want');

-- Đường "không lỗi" phải bị đếm là FAIL: join này THÀNH CÔNG.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('d000000b-0000-4000-8000-00000000000b', 'Nguyen Van A') $$,
  'PROBE-ok-path', 'LINK_FULL');

-- Lỗi ĐÚNG nhưng TOKEN lệch phải bị đếm là FAIL.
select pg_temp.want_join_error(
  $$ select public.join_exam_link('e0000000-0000-4000-8000-00000000beef', 'Nguyen Van A') $$,
  'PROBE-token', 'LINK_FULL');

-- Message non-ASCII phải bị đếm là FAIL — đây là bẫy HANDOFF §2 dưới dạng phép thử.
select pg_temp.want_join_error(
  $$ do $x$ begin raise exception 'LINK_INVALID: link không dùng được'
       using errcode = 'P0002'; end $x$ $$,
  'PROBE-ascii', 'LINK_INVALID');

select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TU KIEM: want DEM FAIL khi dieu kien sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok-path%'),
  'TU KIEM: cau KHONG loi khong lot duoc want_join_error');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-token%'),
  'TU KIEM: want_join_error DEM FAIL khi TOKEN lech');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ascii%'),
  'TU KIEM: want_join_error DEM FAIL khi message co ky tu ngoai ASCII');
delete from _r where label like 'PROBE%';

-- ── Báo cáo ─────────────────────────────────────────────────────────────────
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
  raise notice '  ✓ %/% phép thử link lớp đúng',
    (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
