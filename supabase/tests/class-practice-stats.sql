\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to anon, authenticated;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (
    label || coalesce(' — ' || detail, ''),
    coalesce(cond, false));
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

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
from (values
  ('ca000000-0000-4000-8000-000000000001'::uuid, 'admin-a-stats@test.local'),
  ('ca000000-0000-4000-8000-000000000002'::uuid, 'admin-b-stats@test.local'),
  ('ca000000-0000-4000-8000-000000000003'::uuid, 'gv-a-stats@test.local'),
  ('ca000000-0000-4000-8000-000000000004'::uuid, 'gv-b-stats@test.local'),
  ('ca000000-0000-4000-8000-000000000005'::uuid, 'hs-stats@test.local'),
  ('ca000000-0000-4000-8000-000000000006'::uuid, 'gv-khoa-stats@test.local')
) as u(id, email);

insert into profiles (user_id, role, is_disabled) values
  ('ca000000-0000-4000-8000-000000000001', 'admin', false),
  ('ca000000-0000-4000-8000-000000000002', 'admin', false),
  ('ca000000-0000-4000-8000-000000000003', 'teacher', false),
  ('ca000000-0000-4000-8000-000000000004', 'teacher', false),
  ('ca000000-0000-4000-8000-000000000005', 'student', false),
  ('ca000000-0000-4000-8000-000000000006', 'teacher', true);

insert into classes (id, name, teacher_id) values
  ('cc000000-0000-4000-8000-00000000000a', 'Lớp A', 'ca000000-0000-4000-8000-000000000003'),
  ('cc000000-0000-4000-8000-00000000000b', 'Lớp B', 'ca000000-0000-4000-8000-000000000004'),
  ('cc000000-0000-4000-8000-00000000000c', 'Lớp GV khoá', 'ca000000-0000-4000-8000-000000000006');

insert into exams (id, title, created_by, is_disabled) values
  ('ce000000-0000-4000-8000-000000000001', 'Đề của admin A', 'ca000000-0000-4000-8000-000000000001', false),
  ('ce000000-0000-4000-8000-000000000002', 'Đề của admin B', 'ca000000-0000-4000-8000-000000000002', false);

insert into question_groups (id, exam_id, part, order_index) values
  ('c6000000-0000-4000-8000-000000000002', 'ce000000-0000-4000-8000-000000000001', 2, 0),
  ('c6000000-0000-4000-8000-000000000005', 'ce000000-0000-4000-8000-000000000001', 5, 0);

insert into questions (id, group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer) values
  ('c7000000-0000-4000-8000-000000000007', 'c6000000-0000-4000-8000-000000000002',
   'ce000000-0000-4000-8000-000000000001', 2, 7, null, null, null, null, 'C'),
  ('c7000000-0000-4000-8000-000000000101', 'c6000000-0000-4000-8000-000000000005',
   'ce000000-0000-4000-8000-000000000001', 5, 101, 'a', 'b', 'c', 'd', 'B'),
  ('c7000000-0000-4000-8000-000000000102', 'c6000000-0000-4000-8000-000000000005',
   'ce000000-0000-4000-8000-000000000001', 5, 102, 'a', 'b', 'c', 'd', 'A'),
  ('c7000000-0000-4000-8000-000000000103', 'c6000000-0000-4000-8000-000000000005',
   'ce000000-0000-4000-8000-000000000001', 5, 103, 'a', 'b', 'c', 'd', 'D');

insert into students (id, full_name, class_id, user_id, created_by)
select v.id::uuid, v.name, v.class_id::uuid, v.user_id::uuid, 'ca000000-0000-4000-8000-000000000001'
from (values
  ('c2000000-0000-4000-8000-000000000001', 'HS A1', 'cc000000-0000-4000-8000-00000000000a', 'ca000000-0000-4000-8000-000000000005'),
  ('c2000000-0000-4000-8000-000000000002', 'HS A2', 'cc000000-0000-4000-8000-00000000000a', null),
  ('c2000000-0000-4000-8000-000000000003', 'HS B1', 'cc000000-0000-4000-8000-00000000000b', null),
  ('c2000000-0000-4000-8000-000000000004', 'HS chưa xếp lớp', null, null),
  ('c2000000-0000-4000-8000-000000000005', 'HS B2', 'cc000000-0000-4000-8000-00000000000b', null),
  ('c2000000-0000-4000-8000-000000000006', 'HS B3', 'cc000000-0000-4000-8000-00000000000b', null),
  ('c2000000-0000-4000-8000-000000000009', 'GV A tự làm', null, 'ca000000-0000-4000-8000-000000000003')
) as v(id, name, class_id, user_id);

create function pg_temp.attempt(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('stats-' || p_kind || p_n)::uuid $f$;

-- Class A: 100 Part 5 attempts; question 101 answered in ten of them, 102 in all.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at)
select pg_temp.attempt('p5', n), 'ce000000-0000-4000-8000-000000000001',
       (case when n <= 10 then 'c2000000-0000-4000-8000-000000000001'
             else 'c2000000-0000-4000-8000-000000000002' end)::uuid,
       'part', array[5], now(), now()
  from generate_series(1, 100) n;
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.attempt('p5', n), 'c7000000-0000-4000-8000-000000000101'::uuid,
       case when n = 1 then 'B' when n <= 6 then 'A' else 'D' end, n = 1
  from generate_series(1, 10) n
union all
select pg_temp.attempt('p5', n), 'c7000000-0000-4000-8000-000000000102'::uuid,
       case when n <= 20 then 'B' else 'A' end, n > 20
  from generate_series(1, 100) n;

insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, total_score)
select pg_temp.attempt(v.kind, 0), v.exam::uuid, v.student::uuid, v.scope, v.parts, v.at, v.submitted, v.total
from (values
  ('full', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'full', null::int[], now(), now(), 600),
  ('p2', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 'part', array[2], now(), now(), null),
  ('open', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'part', array[5], now(), null, null),
  ('old', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'part', array[5], now() - interval '60 days', now() - interval '60 days', null),
  ('other', 'ce000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000001', 'full', null, now(), now(), 400),
  ('b1', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000003', 'part', array[5], now(), now(), null),
  ('none', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000004', 'part', array[5], now(), now(), null),
  ('staff', 'ce000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000009', 'part', array[5], now(), now(), null)
) as v(kind, exam, student, scope, parts, at, submitted, total);

insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.attempt(v.kind, 0), v.question::uuid, v.selected, v.ok
from (values
  ('full', 'c7000000-0000-4000-8000-000000000007', 'C', true),
  ('full', 'c7000000-0000-4000-8000-000000000103', 'A', false),
  ('open', 'c7000000-0000-4000-8000-000000000101', 'A', false),
  ('old', 'c7000000-0000-4000-8000-000000000101', 'B', true),
  ('b1', 'c7000000-0000-4000-8000-000000000101', 'B', true),
  ('staff', 'c7000000-0000-4000-8000-000000000101', 'A', false)
) as v(kind, question, selected, ok);

-- Luyện tập counts as activity but never as an attempt.
insert into study_answers (student_id, question_id, selected, is_correct, answered_at) values
  ('c2000000-0000-4000-8000-000000000005', 'c7000000-0000-4000-8000-000000000103', 'A', false, now());

\o /dev/null

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000003","role":"authenticated"}';

create temp table _ta as select public.practice_stats_overview(
  'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days') as o;
select pg_temp.want((o->>'attempts')::int = 103 and (o->>'students')::int = 2,
  'GV A: 103 lượt, 2 em; lượt chưa nộp, lượt cũ, lớp khác không tính',
  format('%s/%s', o->>'attempts', o->>'students')) from _ta;
select pg_temp.want(o->'exams'->0 @> '{"attempts":102,"students":2,"fullTests":1,"avgTotal":600}'
  and jsonb_array_length(o->'exams') = 2,
  'GV A: đề của mọi admin, đề nhiều lượt đứng trước, điểm trung bình chỉ tính full', (o->'exams')::text) from _ta;
select pg_temp.want(o->'parts' = '[{"part":2,"answered":1,"correct":1},{"part":5,"answered":111,"correct":81}]',
  'GV A: tỷ lệ đúng theo Part', (o->'parts')::text) from _ta;

create temp table _w as select row_number() over () as rn, w.* from public.practice_wrong_rate(
  'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days') w;
select pg_temp.want((select string_agg(format('%s:%s/%s/%s', question_no, wrong, answered, skipped), ' ' order by rn) from _w)
  = '101:9/10/91 102:20/100/1',
  'xếp theo tỷ lệ: 9/10 đứng trên 20/100; bỏ qua tính cả lượt full lẫn theo Part; câu dưới ngưỡng bị loại',
  (select string_agg(format('%s:%s/%s/%s', question_no, wrong, answered, skipped), ' ' order by rn) from _w));
select pg_temp.want((select string_agg(question_no::text, ' ' order by rn) from (
    select row_number() over () rn, w.* from public.practice_wrong_rate(
      'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days', 5, null, 0, 0) w) x) = '103',
  'ngưỡng 0 kẹp lên 1 (câu 103 sai 1/1 lên đầu), giới hạn 0 kẹp lên 1 hàng');
select pg_temp.want(
  (select array_agg(question_no order by question_no) from public.practice_wrong_rate(
    'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days', 5, null, 10)) = array[101, 102]
  and (select array_agg(question_no) from public.practice_wrong_rate(
    'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days', 5, null, 11)) = array[102],
  'mép ngưỡng: câu có đúng 10 lượt trả lời còn ở ngưỡng 10, mất ở ngưỡng 11');
select pg_temp.want(not exists (select 1 from public.practice_wrong_rate(
  'cc000000-0000-4000-8000-00000000000a', null, 2, null, 1)), 'lọc Part 2: không có câu sai nào');
select pg_temp.want((select answered from public.practice_wrong_rate(
  'cc000000-0000-4000-8000-00000000000a', null) where question_no = 101) = 11,
  'mọi thời gian: lượt 60 ngày trước được tính');

select pg_temp.want((select to_jsonb(c) from public.practice_question_choices(
    'ce000000-0000-4000-8000-000000000001', 101, 'cc000000-0000-4000-8000-00000000000a', now() - interval '30 days') c)
  = '{"part":5,"answered":10,"correct":1,"skipped":91,"chose_a":5,"chose_b":1,"chose_c":0,"chose_d":4}',
  'câu 101: phân bố lựa chọn');
select pg_temp.want((select to_jsonb(c) from public.practice_question_choices(
    'ce000000-0000-4000-8000-000000000001', 7, 'cc000000-0000-4000-8000-00000000000a', null) c)
  = '{"part":2,"answered":1,"correct":1,"skipped":1,"chose_a":0,"chose_b":0,"chose_c":1,"chose_d":null}',
  'câu Part 2: không có lựa chọn D');
select pg_temp.want(not exists (select 1 from public.practice_question_choices(
  null, 101, 'cc000000-0000-4000-8000-00000000000a')), 'không có đề: không hàng nào, không lỗi');

select pg_temp.want((select string_agg(format('%s/%s/%s', student_count, active_students, submissions), ' ')
  from public.class_list_stats()) = '2/2/103', 'class_list_stats của GV A: chỉ lớp mình',
  (select string_agg(format('%s/%s/%s', student_count, active_students, submissions), ' ') from public.class_list_stats()));

select pg_temp.want(public.can_manage_class('cc000000-0000-4000-8000-00000000000a')
  and not public.can_manage_class('cc000000-0000-4000-8000-00000000000b')
  and not public.can_manage_class(null), 'can_manage_class: GV A chỉ quản lý lớp A, null thì không');

create function pg_temp.want_denied(p_who text, p_class text) returns void language sql as $f$
  select pg_temp.want_error(format('select public.practice_stats_overview(%s)', p_class), p_who || ': practice_stats_overview → 42501', '42501');
  select pg_temp.want_error(format('select * from public.practice_wrong_rate(%s)', p_class), p_who || ': practice_wrong_rate → 42501', '42501');
  select pg_temp.want_error(format('select * from public.practice_wrong_rate(%s, p_part => 99)', p_class),
    p_who || ': practice_wrong_rate, Part không có câu nào → 42501', '42501');
  select pg_temp.want_error(format('select * from public.practice_question_choices(%L, 101, %s)', 'ce000000-0000-4000-8000-000000000001', p_class),
    p_who || ': practice_question_choices → 42501', '42501');
$f$;
select pg_temp.want_denied('GV A xem lớp B', $$'cc000000-0000-4000-8000-00000000000b'$$);
select pg_temp.want_denied('GV A, lớp null', 'null');
select pg_temp.want_error('select * from public.practice_question_choices(null, 1, null)',
  'GV A hỏi câu không tồn tại, lớp null: vẫn 42501', '42501');
select pg_temp.want_error('select * from public.class_stat_attempts(null, null, null)',
  'hàm nội bộ class_stat_attempts: không ai gọi thẳng được', '42501');

set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000005","role":"authenticated"}';
select pg_temp.want_denied('học viên xem lớp mình', $$'cc000000-0000-4000-8000-00000000000a'$$);
select pg_temp.want_denied('học viên, lớp null', 'null');
select pg_temp.want_error('select * from public.class_list_stats()', 'học viên: class_list_stats → 42501', '42501');

set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000006","role":"authenticated"}';
select pg_temp.want_denied('GV bị vô hiệu xem lớp mình', $$'cc000000-0000-4000-8000-00000000000c'$$);
select pg_temp.want_error('select * from public.class_list_stats()', 'GV bị vô hiệu: class_list_stats → 42501', '42501');

set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000001","role":"authenticated"}';
select pg_temp.want((o->>'attempts')::int = 104 and jsonb_array_length(o->'exams') = 1,
  'admin A, mọi lớp: có em chưa xếp lớp, bỏ lượt của GV và đề của admin khác', o->>'attempts')
  from (select public.practice_stats_overview(null, now() - interval '30 days') as o) x;
select pg_temp.want((o->>'attempts')::int = 102, 'admin A lọc lớp A', o->>'attempts')
  from (select public.practice_stats_overview('cc000000-0000-4000-8000-00000000000a', now() - interval '30 days') as o) x;
select pg_temp.want((select format('%s/%s/%s', student_count, active_students, submissions)
  from public.class_list_stats() where class_id = 'cc000000-0000-4000-8000-00000000000b') = '3/2/1',
  'lớp B: 3 em, 2 em hoạt động (một em chỉ Luyện tập), 1 lượt nộp');

select pg_temp.want((select format('%s/%s/%s', student_count, active_students, submissions)
  from public.class_list_stats() where class_id = 'cc000000-0000-4000-8000-00000000000c') = '0/0/0',
  'lớp chưa có học viên vẫn có hàng, toàn số 0');
select pg_temp.want(o = '{"attempts":0,"students":0,"exams":[],"parts":[]}', 'lớp trống: tổng quan rỗng, không null', o::text)
  from (select public.practice_stats_overview('cc000000-0000-4000-8000-00000000000c') as o) x;

reset role;
update students set class_id = 'cc000000-0000-4000-8000-00000000000b' where id = 'c2000000-0000-4000-8000-000000000002';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000003","role":"authenticated"}';
select pg_temp.want((o->>'attempts')::int = 12 and (o->>'students')::int = 1,
  'em chuyển lớp: GV cũ không còn thấy lượt của em', o->>'attempts')
  from (select public.practice_stats_overview('cc000000-0000-4000-8000-00000000000a', now() - interval '30 days') as o) x;
set local "request.jwt.claims" = '{"sub":"ca000000-0000-4000-8000-000000000004","role":"authenticated"}';
select pg_temp.want((o->>'attempts')::int = 92 and (o->>'students')::int = 2,
  'em chuyển lớp: GV mới thấy cả lượt cũ của em', o->>'attempts')
  from (select public.practice_stats_overview('cc000000-0000-4000-8000-00000000000b', now() - interval '30 days') as o) x;

reset role;
select pg_temp.want((select bool_and(pg_get_function_result(p.oid) not like '%correct_answer%'
    and pg_get_function_result(p.oid) not like '%question_text%') and count(*) = 4
  from pg_proc p where p.pronamespace = 'public'::regnamespace
   and p.proname in ('class_list_stats', 'practice_stats_overview', 'practice_wrong_rate', 'practice_question_choices')),
  'kết quả không có cột nội dung câu hay đáp án');

set local role anon;
select pg_temp.want_denied('anon', 'null');
select pg_temp.want_error('select * from public.class_list_stats()', 'anon: class_list_stats → 42501', '42501');
select pg_temp.want_error('select public.can_manage_class(null)', 'anon: can_manage_class → 42501', '42501');

reset role;

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
delete from _r where label like 'PROBE%';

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
  raise notice '  ✓ %/% phép thử thống kê theo lớp đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
