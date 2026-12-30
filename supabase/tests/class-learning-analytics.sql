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
  ('da000000-0000-4000-8000-000000000001'::uuid, 'admin-a-phantich@test.local'),
  ('da000000-0000-4000-8000-000000000002'::uuid, 'admin-b-phantich@test.local'),
  ('da000000-0000-4000-8000-000000000003'::uuid, 'gv-a-phantich@test.local'),
  ('da000000-0000-4000-8000-000000000004'::uuid, 'gv-b-phantich@test.local'),
  ('da000000-0000-4000-8000-000000000005'::uuid, 'hs-phantich@test.local'),
  ('da000000-0000-4000-8000-000000000006'::uuid, 'gv-khoa-phantich@test.local')
) as u(id, email);

insert into profiles (user_id, role, is_disabled) values
  ('da000000-0000-4000-8000-000000000001', 'admin', false),
  ('da000000-0000-4000-8000-000000000002', 'admin', false),
  ('da000000-0000-4000-8000-000000000003', 'teacher', false),
  ('da000000-0000-4000-8000-000000000004', 'teacher', false),
  ('da000000-0000-4000-8000-000000000005', 'student', false),
  ('da000000-0000-4000-8000-000000000006', 'teacher', true);

insert into classes (id, name, teacher_id) values
  ('dc000000-0000-4000-8000-00000000000a', 'Lớp A', 'da000000-0000-4000-8000-000000000003'),
  ('dc000000-0000-4000-8000-00000000000b', 'Lớp B', 'da000000-0000-4000-8000-000000000004'),
  ('dc000000-0000-4000-8000-00000000000c', 'Lớp GV khoá', 'da000000-0000-4000-8000-000000000006');

insert into exams (id, title, created_by, is_disabled) values
  ('de000000-0000-4000-8000-000000000001', 'Đề của admin A', 'da000000-0000-4000-8000-000000000001', false),
  ('de000000-0000-4000-8000-000000000002', 'Đề của admin B', 'da000000-0000-4000-8000-000000000002', false);

insert into question_groups (id, exam_id, part, order_index) values
  ('d6000000-0000-4000-8000-000000000002', 'de000000-0000-4000-8000-000000000001', 2, 0),
  ('d6000000-0000-4000-8000-000000000005', 'de000000-0000-4000-8000-000000000001', 5, 0),
  ('d6000000-0000-4000-8000-000000000015', 'de000000-0000-4000-8000-000000000002', 5, 0);

insert into questions (id, group_id, exam_id, part, question_no,
                       option_a, option_b, option_c, option_d, correct_answer) values
  ('d7000000-0000-4000-8000-000000000007', 'd6000000-0000-4000-8000-000000000002',
   'de000000-0000-4000-8000-000000000001', 2, 7, null, null, null, null, 'C'),
  ('d7000000-0000-4000-8000-000000000101', 'd6000000-0000-4000-8000-000000000005',
   'de000000-0000-4000-8000-000000000001', 5, 101, 'a', 'b', 'c', 'd', 'B'),
  ('d7000000-0000-4000-8000-000000000102', 'd6000000-0000-4000-8000-000000000005',
   'de000000-0000-4000-8000-000000000001', 5, 102, 'a', 'b', 'c', 'd', 'A'),
  ('d7000000-0000-4000-8000-000000000103', 'd6000000-0000-4000-8000-000000000005',
   'de000000-0000-4000-8000-000000000001', 5, 103, 'a', 'b', 'c', 'd', 'D'),
  ('d7000000-0000-4000-8000-000000000201', 'd6000000-0000-4000-8000-000000000015',
   'de000000-0000-4000-8000-000000000002', 5, 101, 'a', 'b', 'c', 'd', 'A');

insert into students (id, full_name, class_id, user_id, created_by)
select v.id::uuid, v.name, v.class_id::uuid, v.user_id::uuid, 'da000000-0000-4000-8000-000000000001'
from (values
  ('d2000000-0000-4000-8000-000000000001', 'HS A1', 'dc000000-0000-4000-8000-00000000000a', 'da000000-0000-4000-8000-000000000005'),
  ('d2000000-0000-4000-8000-000000000002', 'HS A2', 'dc000000-0000-4000-8000-00000000000a', null),
  ('d2000000-0000-4000-8000-000000000003', 'HS A3 chưa làm', 'dc000000-0000-4000-8000-00000000000a', null),
  ('d2000000-0000-4000-8000-000000000004', 'HS B1', 'dc000000-0000-4000-8000-00000000000b', null),
  ('d2000000-0000-4000-8000-000000000009', 'GV A tự làm', null, 'da000000-0000-4000-8000-000000000003')
) as v(id, name, class_id, user_id);

create function pg_temp.attempt(p_key text) returns uuid language sql immutable as
  $f$ select md5('phantich-' || p_key)::uuid $f$;

-- Times are UTC. f3 is Sunday 17:30 UTC = Monday in Vietnam, so it belongs to the week of 2026-06-15.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at,
                               scaled_listening, scaled_reading, total_score)
select pg_temp.attempt(v.key), v.exam::uuid, v.student::uuid, v.scope, v.parts, v.at::timestamptz, 
       case when v.key = 'open' then null else v.at::timestamptz end, v.l, v.r, v.l + v.r
from (values
  ('f1', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'full', null::int[], '2026-06-02 03:00+00', 200, 100),
  ('f2', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'full', null, '2026-06-03 03:00+00', 300, 200),
  ('f2b', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000002', 'full', null, '2026-06-03 04:00+00', 400, 400),
  ('f3', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'full', null, '2026-06-14 17:30+00', 350, 250),
  ('p1', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'part', array[5], '2026-06-20 03:00+00', null, null),
  ('open', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'part', array[5], '2026-06-25 03:00+00', null, null),
  ('b1', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000004', 'full', null, '2026-06-02 03:00+00', 495, 495),
  ('x1', 'de000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000002', 'part', array[5], '2026-06-05 03:00+00', null, null),
  ('staff', 'de000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000009', 'full', null, '2026-06-02 03:00+00', 5, 5)
) as v(key, exam, student, scope, parts, at, l, r);

-- HS A1, câu 101: A sai, B đúng, A sai, C sai. Câu 102: A đúng (f1), B sai (p1). Câu 103: chỉ f2, sai.
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.attempt(v.key), ('d7000000-0000-4000-8000-000000000' || v.q)::uuid, v.selected, v.ok
from (values
  ('f1', '101', 'A', false), ('f2', '101', 'B', true), ('f3', '101', 'A', false), ('p1', '101', 'C', false),
  ('f1', '102', 'A', true), ('p1', '102', 'B', false),
  ('f2', '103', 'A', false),
  ('f1', '007', 'C', true),
  ('f2b', '101', 'A', false), ('f2b', '007', 'A', false),
  ('x1', '201', 'A', true),
  ('open', '101', 'D', false), ('b1', '101', 'B', true), ('staff', '101', 'D', false)
) as v(key, q, selected, ok);

create function pg_temp.parts(p_mode text) returns text language sql as $f$
  select string_agg(format('%s:%s/%s', p->>'part', p->>'correct', p->>'answered'), ' ' order by (p->>'part')::int)
    from jsonb_array_elements(public.practice_stats_overview('dc000000-0000-4000-8000-00000000000a', null, p_mode)->'parts') p $f$;
create function pg_temp.matrix_parts(p_mode text) returns text language sql as $f$
  select string_agg(format('%s:%s/%s', m.part, m.c, m.a), ' ' order by m.part)
    from (select part, sum(correct) as c, sum(answered) as a
            from public.class_part_matrix('dc000000-0000-4000-8000-00000000000a', null, p_mode)
           where part is not null group by part) m $f$;
create function pg_temp.cell(p_mode text, p_since timestamptz default null) returns jsonb language sql as $f$
  select public.class_student_part('dc000000-0000-4000-8000-00000000000a', 'd2000000-0000-4000-8000-000000000001', 5, p_since, p_mode) $f$;
create function pg_temp.cell_text(c jsonb) returns text language sql as $f$
  select format('%s lượt, %s đúng %s sai %s bỏ, ', c->>'attempts', c->>'correct', c->>'wrong', c->>'skipped')
    || coalesce((select string_agg(format('%s=%s', r->>'question_no', r->>'label'), ' ' order by n)
                   from jsonb_array_elements(c->'rows') with ordinality x(r, n)), 'không câu sai') $f$;
create function pg_temp.wrong(p_mode text) returns text language sql as $f$
  select string_agg(format('%s:%s/%s/%s,%s/%s', question_no, wrong, answered, skipped, students_wrong, students_answered), ' ' order by question_no)
    from public.practice_wrong_rate('dc000000-0000-4000-8000-00000000000a', null, 5, 'de000000-0000-4000-8000-000000000001', 1, 100, p_mode) $f$;
create function pg_temp.trend(p_class text, p_bucket text, p_since timestamptz default null) returns text language sql as $f$
  select string_agg(format('%s=%s/%s/%s(%s em, %s bài)', to_char(bucket_start, 'MM-DD'), coalesce(avg_total::text, '-'),
           coalesce(avg_listening::text, '-'), coalesce(avg_reading::text, '-'), students, attempts), ' ' order by bucket_start)
    from public.class_score_trend(p_class::uuid, p_bucket, p_since) $f$;
create function pg_temp.want_is(actual text, expected text, label text) returns void language sql as $f$
  select pg_temp.want(actual is not distinct from expected, label, coalesce(actual, 'null')) $f$;

\o /dev/null

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"da000000-0000-4000-8000-000000000003","role":"authenticated"}';

select pg_temp.want_is(pg_temp.parts('all'), '2:1/2 5:3/9', 'Part, tất cả lượt');
select pg_temp.want_is(pg_temp.parts('first'), '2:1/2 5:2/5', 'Part, lần đầu: mỗi em mỗi câu một câu trả lời');
select pg_temp.want_is(pg_temp.parts('latest'), '2:1/2 5:1/5', 'Part, gần nhất');
select pg_temp.want(public.practice_stats_overview('dc000000-0000-4000-8000-00000000000a')
  = public.practice_stats_overview('dc000000-0000-4000-8000-00000000000a', null, 'all'), 'không gửi chế độ = tất cả lượt (web cũ)');
select pg_temp.want((select bool_and(public.practice_stats_overview('dc000000-0000-4000-8000-00000000000a', null, m)->'attempts' = '6'::jsonb)
  from unnest(array['all', 'first', 'latest']) m), 'số lượt nộp không đổi theo chế độ');
select pg_temp.want_is(pg_temp.matrix_parts(m), pg_temp.parts(m), 'tổng ma trận khớp bảng Part, chế độ ' || m)
  from unnest(array['all', 'first', 'latest']) m;
select pg_temp.want_is((select string_agg(format('%s:%s', full_name, coalesce(part::text, '-')), ' ' order by full_name, part)
  from public.class_part_matrix('dc000000-0000-4000-8000-00000000000a')), 'HS A1:2 HS A1:5 HS A2:2 HS A2:5 HS A3 chưa làm:-',
  'ma trận có cả em chưa làm bài, không có em lớp khác hay hàng của GV');

select pg_temp.want_is(pg_temp.wrong('all'), '101:4/5/0,2/2 102:1/2/3,1/1 103:1/1/4,1/1', 'câu hay sai, tất cả lượt: sai/trả lời/bỏ qua, em sai/em trả lời');
select pg_temp.want_is(pg_temp.wrong('first'), '101:2/2/0,2/2 103:1/1/1,1/1', 'câu hay sai, lần đầu: bỏ qua đếm theo em');
select pg_temp.want_is(pg_temp.wrong('latest'), '101:2/2/0,2/2 102:1/1/1,1/1 103:1/1/1,1/1', 'câu hay sai, gần nhất');
select pg_temp.want_is((select string_agg(format('%s:A%s B%s C%s D%s, %s đúng, %s bỏ', m, c.chose_a, c.chose_b, c.chose_c, c.chose_d, c.correct, c.skipped), ' | ' order by o)
  from unnest(array['all', 'first', 'latest']) with ordinality u(m, o)
  cross join lateral public.practice_question_choices('de000000-0000-4000-8000-000000000001', 101, 'dc000000-0000-4000-8000-00000000000a', null, m) c),
  'all:A3 B1 C1 D0, 1 đúng, 0 bỏ | first:A2 B0 C0 D0, 0 đúng, 0 bỏ | latest:A1 B0 C1 D0, 0 đúng, 0 bỏ', 'phân bố lựa chọn theo chế độ');
select pg_temp.want_is((select string_agg(format('%s %s/%s %s', full_name, wrong, answered, wrong_choices), ' | ' order by rn)
  from (select row_number() over () rn, * from public.class_question_wrong_students(
    'dc000000-0000-4000-8000-00000000000a', 'de000000-0000-4000-8000-000000000001', 101)) w),
  'HS A1 3/4 {A,C} | HS A2 1/1 {A}', 'ai làm sai câu 101');
select pg_temp.want(not exists (select 1 from public.class_question_wrong_students(
  'dc000000-0000-4000-8000-00000000000a', 'de000000-0000-4000-8000-000000000001', 102, null, 'first')), 'lần đầu làm đúng câu 102: không nằm trong danh sách sai');

select pg_temp.want_is(pg_temp.cell_text(pg_temp.cell('all')), '4 lượt, 2 đúng 5 sai 5 bỏ, 101=review 102=review 103=wrong_once', 'chi tiết ô, tất cả lượt');
select pg_temp.want_is(pg_temp.cell_text(pg_temp.cell('first')), '4 lượt, 1 đúng 2 sai 0 bỏ, 101=review 103=wrong_once', 'chi tiết ô, lần đầu');
select pg_temp.want_is(pg_temp.cell_text(pg_temp.cell('latest')), '4 lượt, 0 đúng 3 sai 0 bỏ, 101=review 102=review 103=wrong_once', 'chi tiết ô, gần nhất');
select pg_temp.want_is(pg_temp.cell_text(pg_temp.cell('first', '2026-06-10')), '2 lượt, 0 đúng 2 sai 1 bỏ, 101=repeated 102=wrong_once',
  'lần đầu tính trong khoảng thời gian đang lọc; nhãn cũng vậy');
select pg_temp.want_is(pg_temp.cell_text(public.class_student_part('dc000000-0000-4000-8000-00000000000a', 'd2000000-0000-4000-8000-000000000003', 5)),
  '0 lượt, 0 đúng 0 sai 0 bỏ, không câu sai', 'em chưa làm bài: toàn số 0');

select pg_temp.want_is(pg_temp.trend('dc000000-0000-4000-8000-00000000000a', 'week'),
  '06-01=600/325/275(2 em, 3 bài) 06-08=-/-/-(0 em, 0 bài) 06-15=600/350/250(1 em, 1 bài)',
  'xu hướng tuần: mỗi em một điểm trung bình, tuần trống để null, ranh giới tuần theo giờ VN');
select pg_temp.want_is(pg_temp.trend('dc000000-0000-4000-8000-00000000000a', 'month'), '06-01=633/342/292(2 em, 4 bài)', 'xu hướng tháng');
select pg_temp.want_is(pg_temp.trend('dc000000-0000-4000-8000-00000000000a', 'week', '2026-06-10'), '06-15=600/350/250(1 em, 1 bài)', 'xu hướng lọc theo thời gian');
select pg_temp.want_is(pg_temp.trend('dc000000-0000-4000-8000-00000000000a', 'week', '2027-01-01'), null, 'chưa có full test: không hàng nào');

select pg_temp.want_error($$select * from public.class_score_trend('dc000000-0000-4000-8000-00000000000a', 'day')$$, 'bucket lạ → 22023', '22023');
select pg_temp.want_error($$select public.practice_stats_overview('dc000000-0000-4000-8000-00000000000a', null, 'best')$$, 'chế độ lạ → 22023', '22023');
select pg_temp.want_error($$select public.class_student_part('dc000000-0000-4000-8000-00000000000a', 'd2000000-0000-4000-8000-000000000001', 8)$$, 'Part 8 → 22023', '22023');
select pg_temp.want_error($$select public.class_student_part('dc000000-0000-4000-8000-00000000000a', 'd2000000-0000-4000-8000-000000000004', 5)$$, 'em lớp khác qua lớp của mình → 42501', '42501');
select pg_temp.want_error('select * from public.class_stat_answers(null, null, null, null)', 'hàm nội bộ class_stat_answers: không ai gọi thẳng được', '42501');

create function pg_temp.want_denied(p_who text, p_class text) returns void language sql as $f$
  select pg_temp.want_error(format(c.sql, p_class), p_who || ': ' || c.name || ' → 42501', '42501')
    from (values
      ('class_score_trend', 'select * from public.class_score_trend(%s)'),
      ('class_part_matrix', 'select * from public.class_part_matrix(%s)'),
      ('class_student_part', $q$select public.class_student_part(%s, 'd2000000-0000-4000-8000-000000000001', 5)$q$),
      ('class_question_wrong_students', $q$select * from public.class_question_wrong_students(%s, 'de000000-0000-4000-8000-000000000001', 101)$q$)
    ) as c(name, sql);
$f$;
select pg_temp.want_denied('GV A xem lớp B', $$'dc000000-0000-4000-8000-00000000000b'$$);
select pg_temp.want_denied('GV A, lớp null', 'null');
select pg_temp.want_error(format('select * from public.%s', c), 'GV A xem lớp B: ' || split_part(c, '(', 1) || ' → 42501', '42501')
  from unnest(array[
    $$practice_stats_overview('dc000000-0000-4000-8000-00000000000b')$$,
    $$practice_wrong_rate('dc000000-0000-4000-8000-00000000000b')$$,
    $$practice_question_choices('de000000-0000-4000-8000-000000000001', 101, 'dc000000-0000-4000-8000-00000000000b')$$]) c;
select pg_temp.want_is((select format('%s trả lời, %s đúng, A%s C%s D%s', answered, correct, chose_a, chose_c, coalesce(chose_d::text, '-'))
  from public.practice_question_choices('de000000-0000-4000-8000-000000000001', 7, 'dc000000-0000-4000-8000-00000000000a')),
  '2 trả lời, 1 đúng, A1 C1 D-', 'câu Part 2 không có lựa chọn D');

-- Even if a staff row were ever placed in a class, its attempts must not count.
reset role;
update students set class_id = 'dc000000-0000-4000-8000-00000000000a' where id = 'd2000000-0000-4000-8000-000000000009';
set local role authenticated;
select pg_temp.want_is(pg_temp.parts(m) || ' ' || pg_temp.matrix_parts(m), v, 'hàng của GV nằm trong lớp: số liệu không đổi, chế độ ' || m)
  from (values ('all', '2:1/2 5:3/9 2:1/2 5:3/9'), ('first', '2:1/2 5:2/5 2:1/2 5:2/5')) x(m, v);
select pg_temp.want(not exists (select 1 from public.class_part_matrix('dc000000-0000-4000-8000-00000000000a')
  where student_id = 'd2000000-0000-4000-8000-000000000009'), 'hàng của GV nằm trong lớp: không hiện trong ma trận');
select pg_temp.want_error($$select public.class_student_part('dc000000-0000-4000-8000-00000000000a', 'd2000000-0000-4000-8000-000000000009', 5)$$,
  'hàng của GV nằm trong lớp: không mở được chi tiết ô', '42501');
reset role;
update students set class_id = null where id = 'd2000000-0000-4000-8000-000000000009';
set local role authenticated;

set local "request.jwt.claims" = '{"sub":"da000000-0000-4000-8000-000000000005","role":"authenticated"}';
select pg_temp.want_denied('học viên xem lớp mình', $$'dc000000-0000-4000-8000-00000000000a'$$);
set local "request.jwt.claims" = '{"sub":"da000000-0000-4000-8000-000000000006","role":"authenticated"}';
select pg_temp.want_denied('GV bị vô hiệu xem lớp mình', $$'dc000000-0000-4000-8000-00000000000c'$$);

set local "request.jwt.claims" = '{"sub":"da000000-0000-4000-8000-000000000001","role":"authenticated"}';
select pg_temp.want_denied('admin, lớp null', 'null');
select pg_temp.want_is(pg_temp.matrix_parts('all'), '2:1/2 5:2/8', 'admin A: không tính đề của admin khác');
select pg_temp.want(not exists (select 1 from public.class_question_wrong_students(gen_random_uuid(), 'de000000-0000-4000-8000-000000000001', 101)),
  'admin hỏi lớp không tồn tại: không hàng nào');
set local "request.jwt.claims" = '{"sub":"da000000-0000-4000-8000-000000000002","role":"authenticated"}';
select pg_temp.want(not exists (select 1 from public.practice_question_choices(
  'de000000-0000-4000-8000-000000000001', 101, 'dc000000-0000-4000-8000-00000000000a')), 'admin B hỏi câu trong đề của admin A: không hàng nào');

reset role;
select pg_temp.want((select count(*) = 3 and count(distinct proname) = 3 from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname in ('practice_stats_overview', 'practice_wrong_rate', 'practice_question_choices')), 'không còn bản hàm cũ trùng tên');
select pg_temp.want((select bool_and(pg_get_functiondef(oid) !~ 'correct_answer|question_text|explanation|transcript') from pg_proc
  where pronamespace = 'public'::regnamespace
    and proname in ('class_score_trend', 'class_part_matrix', 'class_student_part', 'class_question_wrong_students', 'class_stat_answers')),
  'hàm mới không đụng nội dung câu hay đáp án');

set local role anon;
select pg_temp.want_denied('anon', 'null');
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
  raise notice '  ✓ %/% phép thử phân tích học tập đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
