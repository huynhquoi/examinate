\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('aaaaaaaa-0000-4000-8000-0000000000f0', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-exam-progress-test@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into exams (id, title, created_by, is_disabled) values
  ('ffffffff-0000-4000-8000-000000000001', '[PROG-TEST] Đề A', 'aaaaaaaa-0000-4000-8000-0000000000f0', false),
  ('ffffffff-0000-4000-8000-000000000002', '[PROG-TEST] Đề B ẩn', 'aaaaaaaa-0000-4000-8000-0000000000f0', true),
  ('ffffffff-0000-4000-8000-000000000003', '[PROG-TEST] Đề C không nghe', 'aaaaaaaa-0000-4000-8000-0000000000f0', false);

-- A: P1 order 0 and 1, P3 order 0 (3 segments), P2 without transcript, P5 reading.
insert into question_groups (id, exam_id, part, order_index, transcript, audio_url, audio_duration_seconds) values
  ('ffffffff-0000-4000-8000-0000000000a1', 'ffffffff-0000-4000-8000-000000000001', 1, 0, 'SECRET-T-A1', 'a/1.mp3', 10),
  ('ffffffff-0000-4000-8000-0000000000a2', 'ffffffff-0000-4000-8000-000000000001', 1, 1, 'SECRET-T-A2', 'a/2.mp3', 10),
  ('ffffffff-0000-4000-8000-0000000000a3', 'ffffffff-0000-4000-8000-000000000001', 3, 0, 'SECRET-T-A3', 'a/3.mp3', 40),
  ('ffffffff-0000-4000-8000-0000000000a4', 'ffffffff-0000-4000-8000-000000000001', 2, 0, null, 'a/4.mp3', 9),
  ('ffffffff-0000-4000-8000-0000000000a5', 'ffffffff-0000-4000-8000-000000000001', 5, 0, 'SECRET-T-A5', null, null),
  ('ffffffff-0000-4000-8000-0000000000b1', 'ffffffff-0000-4000-8000-000000000002', 1, 0, 'SECRET-T-B1', 'b/1.mp3', 10),
  ('ffffffff-0000-4000-8000-0000000000c1', 'ffffffff-0000-4000-8000-000000000003', 5, 0, 'SECRET-T-C1', null, null);

insert into students (id, full_name, created_by) values
  ('ffffffff-0000-4000-8000-0000000000d1', 'HS progress 1', 'aaaaaaaa-0000-4000-8000-0000000000f0'),
  ('ffffffff-0000-4000-8000-0000000000d2', 'HS progress 2', 'aaaaaaaa-0000-4000-8000-0000000000f0');

create or replace function pg_temp.mk_attempt(p_student uuid, p_exam uuid, p_group uuid, p_at timestamptz)
returns void as $f$
  insert into dictation_attempts
    (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count,
     duration_seconds, submitted_at)
  values
    (p_student, p_exam, p_group, 'auto', 'x [a] [b]', '["1","2"]'::jsonb, 2, 1, 30, p_at);
$f$ language sql;

-- Student 1: P1 order 0 twice (counts once) + P3 → next is P1 order 1. Student 2 did only A2.
select pg_temp.mk_attempt('ffffffff-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-0000000000a1', '2100-02-01');
select pg_temp.mk_attempt('ffffffff-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-0000000000a1', '2100-02-02');
select pg_temp.mk_attempt('ffffffff-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-0000000000a3', '2100-02-03');
select pg_temp.mk_attempt('ffffffff-0000-4000-8000-0000000000d2', 'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-0000000000a2', '2100-02-03');

create temp table _s1 as
  select * from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d1', array[
    'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-000000000002',
    'ffffffff-0000-4000-8000-000000000003']::uuid[]);

select pg_temp.want((select count(*) from _s1) = 1,
  'chỉ đề A có hàng: đề ẩn B (NEVER #8) và đề C không có đoạn nghe bị loại');
select pg_temp.want((select total_count from _s1 where exam_id = 'ffffffff-0000-4000-8000-000000000001') = 3,
  'total = 3 đoạn: loại Part 2 thiếu transcript và Part 5');
select pg_temp.want((select done_count from _s1 where exam_id = 'ffffffff-0000-4000-8000-000000000001') = 2,
  'done = 2: nhiều lượt cùng một đoạn chỉ tính một lần');
select pg_temp.want((select next_group_id from _s1) = 'ffffffff-0000-4000-8000-0000000000a2',
  'next = đoạn chưa làm đầu tiên theo (part, order): Part 1 đoạn 2');

select pg_temp.want(
  (select done_count from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d2',
     array['ffffffff-0000-4000-8000-000000000001']::uuid[])) = 1
  and (select next_group_id from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d2',
     array['ffffffff-0000-4000-8000-000000000001']::uuid[])) = 'ffffffff-0000-4000-8000-0000000000a1',
  'em khác chỉ thấy lượt của chính em: done = 1, next = Part 1 đoạn 1');

select pg_temp.want(
  (select count(*) from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d1', '{}'::uuid[])) = 0
  and (select count(*) from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d1', null)) = 0,
  'danh sách đề rỗng / null → không hàng');

select pg_temp.mk_attempt('ffffffff-0000-4000-8000-0000000000d1', 'ffffffff-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-0000000000a2', '2100-02-04');
select pg_temp.want(
  (select done_count = 3 and total_count = 3 and next_group_id is null
   from public.dictation_exam_progress('ffffffff-0000-4000-8000-0000000000d1',
     array['ffffffff-0000-4000-8000-000000000001']::uuid[])),
  'làm hết: done = total, next = null');

select pg_temp.want(
  position('transcript' in pg_get_function_result('public.dictation_exam_progress(uuid, uuid[])'::regprocedure)) = 0
  and position('dictation_template' in pg_get_function_result('public.dictation_exam_progress(uuid, uuid[])'::regprocedure)) = 0,
  'kết quả hàm KHÔNG có cột transcript/dictation_template');
select pg_temp.want(
  not has_function_privilege('anon', 'public.dictation_exam_progress(uuid, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'public.dictation_exam_progress(uuid, uuid[])', 'execute'),
  'anon/authenticated KHÔNG execute được');
select pg_temp.want(
  has_function_privilege('service_role', 'public.dictation_exam_progress(uuid, uuid[])', 'execute'),
  'ĐỐI CHỨNG: service_role execute được');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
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
  raise notice '  ✓ %/% phép thử dictation_exam_progress đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
