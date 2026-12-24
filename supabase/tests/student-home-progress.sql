\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Passes only when the SQL raises an error whose message starts with the given token.
create or replace function pg_temp.err(sql text, label text, token text) returns void as $f$
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi]', false);
  exception when others then
    insert into _r values (label || ' [' || sqlerrm || ']', sqlerrm like token || '%');
  end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('eeeeeeee-0000-4000-8000-0000000000e0', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-home-test@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

-- Hidden exam on purpose: home progress must count history even when is_disabled = true.
insert into exams (id, title, created_by, is_disabled) values
  ('eeeeeeee-0000-4000-8000-000000000001', '[HOME-TEST] Đề ẩn', 'eeeeeeee-0000-4000-8000-0000000000e0', true);
insert into question_groups (id, exam_id, part, order_index) values
  ('eeeeeeee-0000-4000-8000-0000000000a1', 'eeeeeeee-0000-4000-8000-000000000001', 5, 0),
  ('eeeeeeee-0000-4000-8000-0000000000a2', 'eeeeeeee-0000-4000-8000-000000000001', 5, 1),
  ('eeeeeeee-0000-4000-8000-0000000000a3', 'eeeeeeee-0000-4000-8000-000000000001', 3, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer) values
  ('eeeeeeee-0000-4000-8000-000000000101', 'eeeeeeee-0000-4000-8000-0000000000a1', 'eeeeeeee-0000-4000-8000-000000000001', 5, 101, 'a', 'b', 'c', 'd', 'A'),
  ('eeeeeeee-0000-4000-8000-000000000102', 'eeeeeeee-0000-4000-8000-0000000000a2', 'eeeeeeee-0000-4000-8000-000000000001', 5, 102, 'a', 'b', 'c', 'd', 'A'),
  ('eeeeeeee-0000-4000-8000-000000000032', 'eeeeeeee-0000-4000-8000-0000000000a3', 'eeeeeeee-0000-4000-8000-000000000001', 3, 32, 'a', 'b', 'c', 'd', 'A'),
  ('eeeeeeee-0000-4000-8000-000000000033', 'eeeeeeee-0000-4000-8000-0000000000a3', 'eeeeeeee-0000-4000-8000-000000000001', 3, 33, 'a', 'b', 'c', 'd', 'B');

insert into students (id, full_name, created_by) values
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'HS thử home 1', 'eeeeeeee-0000-4000-8000-0000000000e0'),
  ('eeeeeeee-0000-4000-8000-0000000000c2', 'HS thử home 2', 'eeeeeeee-0000-4000-8000-0000000000e0'),
  ('eeeeeeee-0000-4000-8000-0000000000c3', 'HS thử home 3', 'eeeeeeee-0000-4000-8000-0000000000e0'),
  ('eeeeeeee-0000-4000-8000-0000000000c4', 'HS thử home 4', 'eeeeeeee-0000-4000-8000-0000000000e0'),
  ('eeeeeeee-0000-4000-8000-0000000000c5', 'HS thử home 5', 'eeeeeeee-0000-4000-8000-0000000000e0');

-- Pinned "now": 2026-06-10 10:00 Asia/Saigon. VN today = 2026-06-10, d7 starts 2026-06-04, d30 starts 2026-05-12.
create or replace function pg_temp.p(s text) returns jsonb as $f$
  select public.student_home_progress(s::uuid, '2026-06-10T03:00:00Z');
$f$ language sql;
create or replace function pg_temp.qs(j jsonb, period text) returns int as $f$
  select (j -> 'periods' -> period ->> 'reading')::int + (j -> 'periods' -> period ->> 'listening')::int;
$f$ language sql;
create or replace function pg_temp.per(j jsonb, period text, k text) returns int as $f$
  select (j -> 'periods' -> period ->> k)::int;
$f$ language sql;

-- S1 attempts: 16:59:59Z = 23:59:59 on Jun 9 VN, 17:00:00Z = 00:00:00 on Jun 10 VN.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, duration_seconds) values
  ('eeeeeeee-0000-4000-8000-0000000000d1', 'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c1', 'part', array[3, 5], '2026-06-09T15:00:00Z', '2026-06-09T16:59:59Z', 2, 6, 100),
  ('eeeeeeee-0000-4000-8000-0000000000d2', 'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c1', 'part', array[5], '2026-06-09T16:00:00Z', '2026-06-09T17:00:00Z', 1, 2, 200),
  ('eeeeeeee-0000-4000-8000-0000000000d3', 'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c1', 'part', array[3], '2026-01-01T01:00:00Z', '2026-01-01T02:00:00Z', 1, 1, 7);
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at) values
  ('eeeeeeee-0000-4000-8000-0000000000d4', 'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c1', 'part', array[3], '2026-06-10T01:00:00Z');
insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  ('eeeeeeee-0000-4000-8000-0000000000d1', 'eeeeeeee-0000-4000-8000-000000000101', 'A', true),
  ('eeeeeeee-0000-4000-8000-0000000000d1', 'eeeeeeee-0000-4000-8000-000000000032', 'A', true),
  ('eeeeeeee-0000-4000-8000-0000000000d2', 'eeeeeeee-0000-4000-8000-000000000102', 'A', true),
  ('eeeeeeee-0000-4000-8000-0000000000d3', 'eeeeeeee-0000-4000-8000-000000000033', 'B', true),
  ('eeeeeeee-0000-4000-8000-0000000000d4', 'eeeeeeee-0000-4000-8000-000000000033', 'B', true);

insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count) values
  ('eeeeeeee-0000-4000-8000-0000000000b1', 'eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-000000000001', array[3, 5], 4, 0, 0);
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
select 'eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000b1', 'eeeeeeee-0000-4000-8000-000000000001',
       g, p, qc, 0, s, at::timestamptz
  from (values
    ('eeeeeeee-0000-4000-8000-0000000000a3'::uuid, 3, 3, 50, '2026-06-10T01:00:00Z'),
    ('eeeeeeee-0000-4000-8000-0000000000a1'::uuid, 5, 2, 10, '2026-06-04T05:00:00Z'),
    ('eeeeeeee-0000-4000-8000-0000000000a1'::uuid, 5, 4, 20, '2026-06-03T05:00:00Z'),
    ('eeeeeeee-0000-4000-8000-0000000000a1'::uuid, 5, 1, 0, '2026-06-05T05:00:00Z'),
    ('eeeeeeee-0000-4000-8000-0000000000a1'::uuid, 5, 1, 0, '2026-06-06T05:00:00Z')
  ) as v (g, p, qc, s, at);

insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at) values
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000a3', 'auto', 'The [meeting] was moved.', '["meeting"]'::jsonb, 1, 1, 30, '2026-06-10T02:00:00Z');

insert into vocab_cards (id, student_id, word, source_kind) values
  ('eeeeeeee-0000-4000-8000-0000000000f1', 'eeeeeeee-0000-4000-8000-0000000000c1', 'word-home-1', 'manual');
insert into vocab_review_events (student_id, card_id, reviewed_at) values
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000f1', '2026-06-10T01:00:00Z'),
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000f1', '2026-06-10T02:00:00Z'),
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000f1', '2026-05-20T02:00:00Z');

create temp table _p1 as select pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c1') as j;

-- ── periods ──
select pg_temp.want(
  (select pg_temp.per(j, 'today', 'seconds') from _p1) = 280
  and (select pg_temp.qs(j, 'today') from _p1) = 4
  and (select pg_temp.per(j, 'today', 'vocabReviews') from _p1) = 2
  and (select pg_temp.per(j, 'today', 'dictationGroups') from _p1) = 1,
  'today: lượt 17:00:00Z (đã là ngày VN hôm nay) + check + dictation + 2 ôn từ; lượt 16:59:59Z (hôm qua) KHÔNG vào');
select pg_temp.want(
  (select pg_temp.per(j, 'd7', 'seconds') from _p1) = 390
  and (select pg_temp.qs(j, 'd7') from _p1) = 10
  and (select pg_temp.per(j, 'd7', 'vocabReviews') from _p1) = 2,
  'd7: đúng 7 ngày VN (04/06..10/06) — check 04/06 vào, check 03/06 ra');
select pg_temp.want(
  (select pg_temp.per(j, 'd30', 'seconds') from _p1) = 410
  and (select pg_temp.qs(j, 'd30') from _p1) = 14
  and (select pg_temp.per(j, 'd30', 'vocabReviews') from _p1) = 3,
  'd30: thêm check 03/06 và ôn từ 20/05');
select pg_temp.want(
  (select pg_temp.per(j, 'all', 'seconds') from _p1) = 417
  and (select pg_temp.qs(j, 'all') from _p1) = 15
  and (select pg_temp.per(j, 'all', 'dictationGroups') from _p1) = 1,
  'all: gồm cả lượt 01/01; câu bỏ trống (raw_total 6, 2 câu trả lời) chỉ đếm câu đã trả lời; lượt chưa nộp không tính');

-- ── goals ──
select pg_temp.want(
  (select j -> 'goalsToday' ->> 'reading' from _p1) = '1'
  and (select j -> 'goalsToday' ->> 'listening' from _p1) = '3'
  and (select j -> 'goalsToday' ->> 'vocab' from _p1) = '2'
  and (select j -> 'goalsToday' ->> 'dictation' from _p1) = '1',
  'goalsToday: Đọc = Part 5-7 (lượt nộp), Nghe = Part 1-4 (study_checks), từ, đoạn nghe');

select pg_temp.want(
  (select pg_temp.per(j, 'today', 'reading') from _p1) = 1
  and (select pg_temp.per(j, 'today', 'listening') from _p1) = 3,
  'periods.today tách Đọc/Nghe cùng luật với goalsToday');

-- ── streak ──
select pg_temp.want(
  (select (j -> 'streak' ->> 'current')::int from _p1) = 2
  and (select (j -> 'streak' ->> 'longest')::int from _p1) = 4,
  'streak: nhiều hoạt động một ngày đếm 1 (current 2: 09-10/06), longest 4 (03-06/06) > current');

-- ── reset does not lower counts ──
insert into study_answers (student_id, question_id, selected, is_correct) values
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-000000000032', 'A', true);
create temp table _p1b as select pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c1') as j;
select public.study_reset_parts('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-000000000001', array[3, 5]);
select pg_temp.want((select j from _p1b) = pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c1'),
  'Làm lại từ đầu (reset Luyện tập) không làm giảm số đã đếm');

-- ── streak edge cases ──
insert into practice_attempts (exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total, duration_seconds) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c3', 'part', array[5], '2026-06-09T05:00:00Z', '2026-06-09T05:30:00Z', 0, 1, 10),
  ('eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000c4', 'part', array[5], '2026-06-08T05:00:00Z', '2026-06-08T05:30:00Z', 0, 1, 10);
select pg_temp.want(
  (select (pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c3') -> 'streak' ->> 'current')::int) = 1,
  'streak: hôm nay chưa làm + hôm qua có → current giữ 1');
select pg_temp.want(
  (select (pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c4') -> 'streak' ->> 'current')::int) = 0
  and (select (pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c4') -> 'streak' ->> 'longest')::int) = 1,
  'streak: hở 1 ngày (hoạt động cuối 08/06) → current 0, longest vẫn 1');

-- ── isolation, empty, privileges ──
select pg_temp.want(
  (select pg_temp.qs(pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c2'), 'all')) = 0
  and (select (pg_temp.p('eeeeeeee-0000-4000-8000-0000000000c2') -> 'streak' ->> 'longest')::int) = 0,
  'em khác không lẫn số của em 1; em chưa có gì → 0 hết');
select pg_temp.want(
  not has_function_privilege('anon', 'public.student_home_progress(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.student_home_progress(uuid, timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.student_home_progress(uuid, timestamptz)', 'execute'),
  'privileges: anon/authenticated không execute, service_role có');
select pg_temp.want(
  (select count(*) from pg_policy p join pg_class c on c.oid = p.polrelid where c.relname = 'vocab_review_events') = 0
  and (select relrowsecurity from pg_class where relname = 'vocab_review_events'),
  'vocab_review_events: RLS bật, không có policy (deny-all)');
select pg_temp.want(
  (select count(*) from vocab_review_events e join vocab_cards c on c.id = e.card_id
    where c.last_review_at is not null and e.reviewed_at = c.last_review_at) = (select count(*) from vocab_cards where last_review_at is not null),
  'backfill: mỗi thẻ đã từng ôn có một event ở last_review_at');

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
  raise notice '  ✓ %/% phép thử student-home-progress đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
