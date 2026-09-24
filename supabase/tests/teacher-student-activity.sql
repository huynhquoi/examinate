-- Test 3 RPC mới của trang GV "hoạt động của một học sinh" (phase 05 của
-- plans/260923-1557-chuyen-app-sang-luyen-tap/phase-05-trang-hoc-vien-gv.md):
-- `practice_history_page`, `practice_student_exams`, `dictation_history_page`.
--
-- BỐN THỨ FILE NÀY BẢO VỆ:
--
--   1. SỞ HỮU: GV chỉ đọc được hoạt động của HỌC SINH MÌNH — GV khác gọi trên một
--      học sinh không phải của mình (hoặc một id không tồn tại) → 42501, cả ba hàm.
--   2. PHÂN TRANG ĐÚNG, KHÔNG CẮT IM LẶNG: `practice_history(uuid)` cũ (đã DROP)
--      trả MỌI lượt qua PostgREST — vượt `max_rows=1000` là mất dữ liệu không ai
--      biết. 25 lượt → trang 1 (limit 20) = 20 hàng kèm `total_count=25`; trang 2
--      (offset 20) = 5 hàng CÒN LẠI, không hàng nào lặp giữa hai trang.
--   3. THỨ TỰ MỚI NHẤT TRƯỚC: 5 lượt CŨ NHẤT trong 25 lượt phải rơi vào trang 2,
--      không lẫn vào trang 1 — kiểm bằng NỘI DUNG (id nào ở trang nào), không dựa
--      vào thứ tự vật lý của bảng tạm (Postgres không đảm bảo `create table as`
--      giữ nguyên thứ tự hàng nếu không có `order by` ở chính câu lệnh đó).
--   4. LỌC ĐỀ: `p_exam_id` chỉ trả lượt của đúng đề đó; `practice_student_exams`
--      trả DISTINCT đề đã luyện (không lặp đề, không có đề chỉ có lượt dictation).
--
-- Chạy: npm run test:student-activity  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
-- Section role-switch cần ghi vào bảng tạm này khi đang đóng vai `authenticated`/`anon`.
grant all on _r to anon, authenticated;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (label || coalesce(' — ' || detail, ''), coalesce(cond, false));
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
-- GV A sở hữu học sinh S + 4 đề. GV B không sở hữu gì — dùng để kiểm sở hữu.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-0000000000e1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-a-activity@test.local', 'x', now(), now(), now()),
  ('bbbbbbbb-0000-4000-8000-0000000000e2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-b-activity@test.local', 'x', now(), now(), now());

insert into students (id, full_name, created_by) values
  ('cccccccc-0000-4000-8000-0000000000e1', 'HS Hoat Dong', 'aaaaaaaa-0000-4000-8000-0000000000e1');

-- e1: 3 lượt (lọc đề) · e2: 2 lượt (lọc đề) · e3: 25 lượt (phân trang) · e4: chỉ
-- có dictation, KHÔNG có practice_attempts nào — kiểm `practice_student_exams`
-- không lẫn đề này vào.
insert into exams (id, title, created_by) values
  ('e1000000-0000-4000-8000-0000000000a1', 'Đề Main',  'aaaaaaaa-0000-4000-8000-0000000000e1'),
  ('e1000000-0000-4000-8000-0000000000a2', 'Đề Other', 'aaaaaaaa-0000-4000-8000-0000000000e1'),
  ('e1000000-0000-4000-8000-0000000000a3', 'Đề Page',  'aaaaaaaa-0000-4000-8000-0000000000e1'),
  ('e1000000-0000-4000-8000-0000000000a4', 'Đề Dict',  'aaaaaaaa-0000-4000-8000-0000000000e1');

insert into question_groups (id, exam_id, part, order_index) values
  ('e3000000-0000-4000-8000-0000000000b1', 'e1000000-0000-4000-8000-0000000000a4', 2, 0),
  ('e3000000-0000-4000-8000-0000000000b2', 'e1000000-0000-4000-8000-0000000000a4', 3, 1);

-- Đề Main: 3 lượt ĐÃ NỘP, scope=part.
insert into practice_attempts
  (id, exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, duration_seconds)
values
  ('e5000000-0000-4000-8000-0000000000c1', 'e1000000-0000-4000-8000-0000000000a1',
   'cccccccc-0000-4000-8000-0000000000e1', 'part', array[5], now() - interval '3 hours',
   now() - interval '3 hours', 5, 10, 300),
  ('e5000000-0000-4000-8000-0000000000c2', 'e1000000-0000-4000-8000-0000000000a1',
   'cccccccc-0000-4000-8000-0000000000e1', 'part', array[5], now() - interval '2 hours',
   now() - interval '2 hours', 6, 10, 300),
  ('e5000000-0000-4000-8000-0000000000c3', 'e1000000-0000-4000-8000-0000000000a1',
   'cccccccc-0000-4000-8000-0000000000e1', 'part', array[5], now() - interval '1 hours',
   now() - interval '1 hours', 7, 10, 300);

-- Đề Other: 2 lượt ĐÃ NỘP.
insert into practice_attempts
  (id, exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, duration_seconds)
values
  ('e5000000-0000-4000-8000-0000000000d1', 'e1000000-0000-4000-8000-0000000000a2',
   'cccccccc-0000-4000-8000-0000000000e1', 'part', array[6], now() - interval '5 hours',
   now() - interval '5 hours', 3, 6, 120),
  ('e5000000-0000-4000-8000-0000000000d2', 'e1000000-0000-4000-8000-0000000000a2',
   'cccccccc-0000-4000-8000-0000000000e1', 'part', array[6], now() - interval '4 hours',
   now() - interval '4 hours', 4, 6, 120);

-- Đề Page: 25 lượt ĐÃ NỘP, `submitted_at` giảm dần theo `gs` (gs=1 mới nhất,
-- gs=25 cũ nhất) — dùng để kiểm phân trang + thứ tự.
create temp table _page_fixture as
with ins as (
  insert into practice_attempts
    (id, exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, duration_seconds)
  select
    gen_random_uuid(),
    'e1000000-0000-4000-8000-0000000000a3',
    'cccccccc-0000-4000-8000-0000000000e1',
    'part', array[5],
    now() - (gs || ' minutes')::interval - interval '10 minutes',
    now() - (gs || ' minutes')::interval,
    10, 30, 300
  from generate_series(1, 25) as gs
  returning id, submitted_at
)
select * from ins;

-- Đề Dict: 22 lượt dictation, xen kẽ 2 group (part 2 / part 3), mới nhất =
-- `gs=1`. `dictation_attempts` KHÔNG có hàng "đang dở" (CLAUDE.md §4) nên mọi
-- hàng chèn thẳng đều "đã nộp".
create temp table _dict_fixture as
with ins as (
  insert into dictation_attempts
    (id, student_id, exam_id, group_id, blank_source, marked_text, answers,
     blanks_total, correct_count, duration_seconds, submitted_at)
  select
    gen_random_uuid(),
    'cccccccc-0000-4000-8000-0000000000e1',
    'e1000000-0000-4000-8000-0000000000a4',
    case when gs % 2 = 0
      then 'e3000000-0000-4000-8000-0000000000b1'::uuid
      else 'e3000000-0000-4000-8000-0000000000b2'::uuid
    end,
    'auto', 'Hello [there] friend', '["there"]'::jsonb, 1, 1, 60,
    now() - (gs || ' minutes')::interval
  from generate_series(1, 22) as gs
  returning id, submitted_at
)
select * from ins;

\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-0000000000e1","role":"authenticated"}';

-- ════════════════════════════════════════════════════════════════════════════
-- practice_history_page — lọc đề
-- ════════════════════════════════════════════════════════════════════════════
create temp table _main as
select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1',
  'e1000000-0000-4000-8000-0000000000a1', 20, 0);
create temp table _other as
select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1',
  'e1000000-0000-4000-8000-0000000000a2', 20, 0);
create temp table _all as
select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1', null, 100, 0);

-- ════════════════════════════════════════════════════════════════════════════
-- practice_history_page — phân trang + thứ tự (đề Page, 25 lượt)
-- ════════════════════════════════════════════════════════════════════════════
create temp table _page1 as
select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1',
  'e1000000-0000-4000-8000-0000000000a3', 20, 0);
create temp table _page2 as
select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1',
  'e1000000-0000-4000-8000-0000000000a3', 20, 20);

-- ════════════════════════════════════════════════════════════════════════════
-- practice_student_exams
-- ════════════════════════════════════════════════════════════════════════════
create temp table _exams as
select * from public.practice_student_exams('cccccccc-0000-4000-8000-0000000000e1');

-- ════════════════════════════════════════════════════════════════════════════
-- dictation_history_page — phân trang + thứ tự (đề Dict, 22 lượt)
-- ════════════════════════════════════════════════════════════════════════════
create temp table _dpage1 as
select * from public.dictation_history_page('cccccccc-0000-4000-8000-0000000000e1', 20, 0);
create temp table _dpage2 as
select * from public.dictation_history_page('cccccccc-0000-4000-8000-0000000000e1', 20, 20);

reset role;
\o

select pg_temp.want((select count(*) from _main) = 3,
  'lọc đề Main: đúng 3 lượt', (select count(*)::text from _main));
select pg_temp.want((select count(*) filter (where exam_id <> 'e1000000-0000-4000-8000-0000000000a1') from _main) = 0,
  'lọc đề Main: MỌI hàng đều thuộc đề Main, không lẫn đề khác');
select pg_temp.want((select distinct total_count from _main) = 3,
  'lọc đề Main: total_count = 3 (đúng số lượt khớp lọc, không phải tổng mọi đề)');

select pg_temp.want((select count(*) from _other) = 2,
  'lọc đề Other: đúng 2 lượt', (select count(*)::text from _other));

select pg_temp.want((select count(*) from _all) = 30,
  'không lọc đề (p_exam_id=null): 3+2+25 = 30 lượt', (select count(*)::text from _all));
select pg_temp.want((select distinct total_count from _all) = 30,
  'không lọc đề: total_count = 30');

select pg_temp.want((select count(*) from _page1) = 20,
  'phân trang đề Page: trang 1 (limit 20, offset 0) = 20 hàng', (select count(*)::text from _page1));
select pg_temp.want((select count(*) from _page2) = 5,
  'phân trang đề Page: trang 2 (offset 20) = 5 hàng CÒN LẠI', (select count(*)::text from _page2));
select pg_temp.want((select distinct total_count from _page1) = 25,
  'phân trang đề Page: total_count = 25 ở trang 1');
select pg_temp.want((select distinct total_count from _page2) = 25,
  'phân trang đề Page: total_count = 25 ở trang 2 (CÙNG một con số, không đổi theo trang)');
select pg_temp.want(
  (select count(*) from _page1 p join _page2 q on p.attempt_id = q.attempt_id) = 0,
  'phân trang đề Page: không hàng nào LẶP giữa 2 trang');

-- Thứ tự "mới nhất trước": 5 lượt CŨ NHẤT (submitted_at nhỏ nhất) trong 25 lượt
-- phải rơi HẾT vào trang 2, KHÔNG lẫn hàng nào vào trang 1.
create temp table _oldest5 as
select id from _page_fixture order by submitted_at asc limit 5;

select pg_temp.want(
  (select count(*) from _page1 where attempt_id in (select id from _oldest5)) = 0,
  '5 lượt CŨ NHẤT không lẫn vào trang 1 (mới nhất trước)');
select pg_temp.want(
  (select count(*) from _page2 where attempt_id in (select id from _oldest5)) = 5,
  '5 lượt CŨ NHẤT nằm ĐỦ trong trang 2');

-- ════════════════════════════════════════════════════════════════════════════
-- practice_student_exams
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want((select count(*) from _exams) = 3,
  'practice_student_exams: đúng 3 đề (Main, Other, Page) — Đề Dict KHÔNG có practice_attempts nên không lẫn vào',
  (select count(*)::text from _exams));
select pg_temp.want(
  (select count(*) from _exams where exam_id = 'e1000000-0000-4000-8000-0000000000a4') = 0,
  'practice_student_exams: Đề Dict (chỉ có dictation) KHÔNG xuất hiện');
select pg_temp.want(
  (select count(distinct exam_id) from _exams) = (select count(*) from _exams),
  'practice_student_exams: DISTINCT — mỗi đề đúng một dòng dù có nhiều lượt');

-- ════════════════════════════════════════════════════════════════════════════
-- dictation_history_page
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want((select count(*) from _dpage1) = 20,
  'dictation phân trang: trang 1 = 20 hàng', (select count(*)::text from _dpage1));
select pg_temp.want((select count(*) from _dpage2) = 2,
  'dictation phân trang: trang 2 = 2 hàng CÒN LẠI', (select count(*)::text from _dpage2));
select pg_temp.want((select distinct total_count from _dpage1) = 22,
  'dictation phân trang: total_count = 22');
select pg_temp.want(
  (select count(*) from _dpage1 p join _dpage2 q on p.attempt_id = q.attempt_id) = 0,
  'dictation phân trang: không hàng nào LẶP giữa 2 trang');
select pg_temp.want(
  (select bool_and(part in (2, 3)) from _dpage1) and (select bool_and(part in (2, 3)) from _dpage2),
  'dictation: part join đúng từ question_groups (2 hoặc 3, khớp 2 group fixture)');

create temp table _doldest2 as
select id from _dict_fixture order by submitted_at asc limit 2;

select pg_temp.want(
  (select count(*) from _dpage1 where attempt_id in (select id from _doldest2)) = 0,
  'dictation: 2 lượt CŨ NHẤT không lẫn vào trang 1');
select pg_temp.want(
  (select count(*) from _dpage2 where attempt_id in (select id from _doldest2)) = 2,
  'dictation: 2 lượt CŨ NHẤT nằm ĐỦ trong trang 2');

-- ════════════════════════════════════════════════════════════════════════════
-- Sở hữu: GV A gọi trên học sinh KHÔNG TỒN TẠI → gộp CÙNG lý do "not yours"
-- ════════════════════════════════════════════════════════════════════════════
\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-0000-4000-8000-0000000000e1","role":"authenticated"}';

select pg_temp.want_error(
  $$ select * from public.practice_history_page('00000000-0000-4000-8000-00000000dead', null, 20, 0) $$,
  'GV A gọi practice_history_page trên học sinh KHÔNG TỒN TẠI -> 42501 (gộp lý do)', '42501');
select pg_temp.want_error(
  $$ select * from public.practice_student_exams('00000000-0000-4000-8000-00000000dead') $$,
  'GV A gọi practice_student_exams trên học sinh KHÔNG TỒN TẠI -> 42501', '42501');
select pg_temp.want_error(
  $$ select * from public.dictation_history_page('00000000-0000-4000-8000-00000000dead', 20, 0) $$,
  'GV A gọi dictation_history_page trên học sinh KHÔNG TỒN TẠI -> 42501', '42501');

reset role;
\o

-- ════════════════════════════════════════════════════════════════════════════
-- Sở hữu: GV B (không sở hữu học sinh S) gọi trên S -> 42501 cả ba hàm
-- ════════════════════════════════════════════════════════════════════════════
\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-0000-4000-8000-0000000000e2","role":"authenticated"}';

select pg_temp.want_error(
  $$ select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1', null, 20, 0) $$,
  'GV B KHÔNG sở hữu HS S -> practice_history_page 42501', '42501');
select pg_temp.want_error(
  $$ select * from public.practice_student_exams('cccccccc-0000-4000-8000-0000000000e1') $$,
  'GV B KHÔNG sở hữu HS S -> practice_student_exams 42501', '42501');
select pg_temp.want_error(
  $$ select * from public.dictation_history_page('cccccccc-0000-4000-8000-0000000000e1', 20, 0) $$,
  'GV B KHÔNG sở hữu HS S -> dictation_history_page 42501', '42501');

reset role;
\o

-- ════════════════════════════════════════════════════════════════════════════
-- anon KHÔNG có EXECUTE trên bất kỳ hàm nào trong 3 hàm
-- ════════════════════════════════════════════════════════════════════════════
set local role anon;

select pg_temp.want_error(
  $$ select * from public.practice_history_page('cccccccc-0000-4000-8000-0000000000e1', null, 20, 0) $$,
  'anon KHÔNG gọi được practice_history_page', '42501');
select pg_temp.want_error(
  $$ select * from public.practice_student_exams('cccccccc-0000-4000-8000-0000000000e1') $$,
  'anon KHÔNG gọi được practice_student_exams', '42501');
select pg_temp.want_error(
  $$ select * from public.dictation_history_page('cccccccc-0000-4000-8000-0000000000e1', 20, 0) $$,
  'anon KHÔNG gọi được dictation_history_page', '42501');

reset role;

-- ── Output KHÔNG mang đáp án hay nội dung câu hỏi/transcript ────────────────
select pg_temp.want(
  pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    not like '%correct_answer%'
  and pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    not like '%question_text%',
  'practice_history_page: kiểu trả về KHÔNG có cột bí mật');
select pg_temp.want(
  pg_get_function_result('public.dictation_history_page(uuid,integer,integer)'::regprocedure)
    not like '%marked_text%'
  and pg_get_function_result('public.dictation_history_page(uuid,integer,integer)'::regprocedure)
    not like '%answers%',
  'dictation_history_page: kiểu trả về KHÔNG có marked_text/answers (snapshot đáp án)');

-- ════════════════════════════════════════════════════════════════════════════
-- Tự kiểm bộ đo — suite luôn-xanh còn tệ hơn không có suite (HANDOFF §6)
-- ════════════════════════════════════════════════════════════════════════════
select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1 $$, 'PROBE-error', '42501');
select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select not passed from _r where label like 'PROBE-error%'),
  'TỰ KIỂM: want_error ĐẾM FAIL khi không có lỗi');
delete from _r where label like 'PROBE%';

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
  raise notice '  ✓ %/% phép thử hoạt động học sinh (GV) đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
