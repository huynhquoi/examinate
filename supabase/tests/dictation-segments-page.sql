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
  ('aaaaaaaa-0000-4000-8000-0000000000e0', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-segments-test@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into exams (id, title, created_by, created_at, is_disabled) values
  ('eeeeeeee-0000-4000-8000-000000000001', '[SEG-TEST] Đề A', 'aaaaaaaa-0000-4000-8000-0000000000e0', '2100-01-02', false),
  ('eeeeeeee-0000-4000-8000-000000000002', '[SEG-TEST] Đề B ẩn', 'aaaaaaaa-0000-4000-8000-0000000000e0', '2100-01-01', true);

insert into question_groups (id, exam_id, part, order_index, transcript, audio_url, audio_duration_seconds) values
  ('eeeeeeee-0000-4000-8000-0000000000a1', 'eeeeeeee-0000-4000-8000-000000000001', 1, 0, 'SECRET-T-A1 one', 'a/1.mp3', 10),
  ('eeeeeeee-0000-4000-8000-0000000000a2', 'eeeeeeee-0000-4000-8000-000000000001', 1, 1, 'SECRET-T-A2 two', null, null),
  ('eeeeeeee-0000-4000-8000-0000000000a3', 'eeeeeeee-0000-4000-8000-000000000001', 1, 2, 'SECRET-T-A3 three', 'a/3.mp3', 12),
  ('eeeeeeee-0000-4000-8000-0000000000a4', 'eeeeeeee-0000-4000-8000-000000000001', 3, 0, 'SECRET-T-A4 four', 'a/4.mp3', 40),
  ('eeeeeeee-0000-4000-8000-0000000000a5', 'eeeeeeee-0000-4000-8000-000000000001', 5, 0, 'SECRET-T-A5 five', null, null),
  ('eeeeeeee-0000-4000-8000-0000000000a6', 'eeeeeeee-0000-4000-8000-000000000001', 2, 0, null, 'a/6.mp3', 9),
  ('eeeeeeee-0000-4000-8000-0000000000b1', 'eeeeeeee-0000-4000-8000-000000000002', 1, 0, 'SECRET-T-B1 one', 'b/1.mp3', 10);

insert into students (id, full_name, created_by) values
  ('eeeeeeee-0000-4000-8000-0000000000c1', 'HS segments 1', 'aaaaaaaa-0000-4000-8000-0000000000e0'),
  ('eeeeeeee-0000-4000-8000-0000000000c2', 'HS segments 2', 'aaaaaaaa-0000-4000-8000-0000000000e0');

create or replace function pg_temp.mk_attempt(p_student uuid, p_group uuid, p_correct int, p_at timestamptz)
returns void as $f$
  insert into dictation_attempts
    (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count,
     duration_seconds, submitted_at)
  values
    (p_student, 'eeeeeeee-0000-4000-8000-000000000001', p_group, 'auto', 'x [a] [b] [c] [d] [e]',
     '["1","2","3","4","5"]'::jsonb, 5, p_correct, 30, p_at);
$f$ language sql;

select pg_temp.mk_attempt('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000a1', 2, '2100-02-01');
select pg_temp.mk_attempt('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000a1', 4, '2100-02-02');
select pg_temp.mk_attempt('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000a1', 3, '2100-02-03');
select pg_temp.mk_attempt('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000a3', 1, '2100-02-01');
select pg_temp.mk_attempt('eeeeeeee-0000-4000-8000-0000000000c1', 'eeeeeeee-0000-4000-8000-0000000000a3', 1, '2100-02-05');

create temp table _all as
  select * from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c1', null, false, 50, 0)
  where exam_id in ('eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002');

select pg_temp.want((select count(*) from _all) = 3,
  'chỉ 3 đoạn của đề A: loại không-audio, không-transcript, Part 5; đề ẩn B không có hàng nào');
select pg_temp.want(not exists (select 1 from _all where exam_id = 'eeeeeeee-0000-4000-8000-000000000002'),
  'đề is_disabled = true bị loại (NEVER #8)');
select pg_temp.want(not exists (select 1 from _all where part = 5), 'không có Part 5');
select pg_temp.want(not exists (select 1 from _all where group_id in
  ('eeeeeeee-0000-4000-8000-0000000000a2', 'eeeeeeee-0000-4000-8000-0000000000a6')),
  'nhóm thiếu audio / thiếu transcript bị loại');
select pg_temp.want((select seq from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a3') = 3,
  'seq đếm trước lọc audio: đoạn thứ 3 có transcript của Part 1 có seq = 3');
select pg_temp.want((select seq from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a4') = 1,
  'seq reset theo Part: Part 3 đoạn đầu seq = 1');
select pg_temp.want((select attempt_count from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a1') = 3,
  '3 lượt của em → attempt_count = 3');
select pg_temp.want((select best_correct from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a1') = 4
  and (select best_total from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a1') = 5,
  'best = lượt nhiều câu đúng nhất (4/5), không phải lượt mới nhất');
select pg_temp.want((select best_correct from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a3') = 1
  and (select attempt_count from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a3') = 2,
  'hoà điểm vẫn ra một hàng duy nhất (hoà → mới nhất), attempt_count = 2');
select pg_temp.want((select attempt_count from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a4') = 0
  and (select best_correct from _all where group_id = 'eeeeeeee-0000-4000-8000-0000000000a4') is null,
  'đoạn chưa làm: attempt_count = 0, best = null');
select pg_temp.want((select count(*) from _all) = (select count(distinct group_id) from _all),
  'mỗi đoạn đúng một hàng (join best không nhân hàng)');
select pg_temp.want((select min(total_count) from _all) >= 3, 'total_count >= số đoạn test');

select pg_temp.want(
  (select count(*) from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c2', null, false, 50, 0)
   where group_id in ('eeeeeeee-0000-4000-8000-0000000000a1', 'eeeeeeee-0000-4000-8000-0000000000a3')
     and attempt_count = 0 and best_correct is null) = 2,
  'em khác không thấy tiến độ của em này');

select pg_temp.want(
  (select array_agg(group_id order by group_id) from public.dictation_segments_page(
     'eeeeeeee-0000-4000-8000-0000000000c1', null, true, 50, 0)
   where exam_id = 'eeeeeeee-0000-4000-8000-000000000001')
  = array['eeeeeeee-0000-4000-8000-0000000000a4'::uuid],
  'p_unattempted_only loại đoạn đã làm');
select pg_temp.want(
  (select count(*) from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c1', 3::smallint, false, 50, 0)
   where exam_id = 'eeeeeeee-0000-4000-8000-000000000001') = 1
  and not exists (select 1 from public.dictation_segments_page(
     'eeeeeeee-0000-4000-8000-0000000000c1', 3::smallint, false, 50, 0) where part <> 3),
  'p_part = 3 chỉ trả Part 3');
select pg_temp.want(
  (select count(*) from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c1', null, false, 1, 1)) = 1
  and (select group_id from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c1', null, false, 1, 1))
      = 'eeeeeeee-0000-4000-8000-0000000000a3',
  'limit/offset: thứ tự (part, seq) trong đề — trang 2 cỡ 1 là Part 1 đoạn 3');
select pg_temp.want(
  (select count(*) from public.dictation_segments_page('eeeeeeee-0000-4000-8000-0000000000c1', null, false, 1000, 0)) <= 50,
  'limit bị kẹp tối đa 50');

select pg_temp.want(
  position('transcript' in pg_get_function_result('public.dictation_segments_page(uuid, smallint, boolean, integer, integer)'::regprocedure)) = 0
  and position('dictation_template' in pg_get_function_result('public.dictation_segments_page(uuid, smallint, boolean, integer, integer)'::regprocedure)) = 0,
  'kết quả hàm KHÔNG có cột transcript/dictation_template');
select pg_temp.want(not exists (select 1 from _all where to_jsonb(_all)::text like '%SECRET-T-%'),
  'dữ liệu trả về không chứa chuỗi transcript mẫu');

select pg_temp.want(
  not has_function_privilege('anon', 'public.dictation_segments_page(uuid, smallint, boolean, integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.dictation_segments_page(uuid, smallint, boolean, integer, integer)', 'execute'),
  'anon/authenticated KHÔNG execute được');
select pg_temp.want(
  has_function_privilege('service_role', 'public.dictation_segments_page(uuid, smallint, boolean, integer, integer)', 'execute'),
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
  raise notice '  ✓ %/% phép thử dictation_segments_page đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
