\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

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


create function pg_temp.u(n text) returns uuid language sql as $f$
  select ('c8000000-0000-4000-8000-' || lpad(n, 12, '0'))::uuid $f$;
-- Start of the Vietnamese day d days ago.
create function pg_temp.vn(d integer) returns timestamptz language sql stable as $f$
  select ((now() at time zone 'Asia/Saigon')::date - d)::timestamp at time zone 'Asia/Saigon' $f$;
create function pg_temp.act(cls uuid, days integer default 7) returns jsonb language sql stable as $f$
  select public.admin_learning_activity(cls, days) $f$;
create function pg_temp.cell(a jsonb, d integer, k text) returns integer language sql stable as $f$
  select (x ->> k)::integer from jsonb_array_elements(a -> 'days') x
   where (x ->> 'day')::date = (now() at time zone 'Asia/Saigon')::date - d $f$;
create function pg_temp.total(a jsonb, k text) returns integer language sql stable as $f$
  select sum((x ->> k)::integer)::integer from jsonb_array_elements(a -> 'days') x $f$;
create function pg_temp.login(n text) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true) $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
select pg_temp.u(x.n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'ala-' || x.n || '@test.local', 'x', now(), now(), now()
  from (values ('a1'), ('a2'), ('a3'), ('a4')) x(n);
insert into profiles (user_id, role, is_disabled) values
  (pg_temp.u('a1'), 'admin', false), (pg_temp.u('a2'), 'teacher', false),
  (pg_temp.u('a3'), 'student', false), (pg_temp.u('a4'), 'admin', true);

create temp table _before (a jsonb, o jsonb);
grant all on _before to authenticated;
\o /dev/null
set local role authenticated;
select pg_temp.login('a1');
insert into _before select pg_temp.act(null, 30), public.admin_overview();
reset role;

insert into classes (id, name, teacher_id) values
  (pg_temp.u('c1'), 'ALA lớp 1', pg_temp.u('a2')), (pg_temp.u('c2'), 'ALA lớp 2', pg_temp.u('a2')),
  (pg_temp.u('c3'), 'ALA lớp trống', pg_temp.u('a2'));
insert into students (id, full_name, created_by, user_id, class_id) values
  (pg_temp.u('51'), 'Ala Một', pg_temp.u('a1'), pg_temp.u('a3'), pg_temp.u('c1')),
  (pg_temp.u('52'), 'Ala Hai', pg_temp.u('a1'), null, pg_temp.u('c2')),
  (pg_temp.u('53'), 'Ala Giáo Viên', pg_temp.u('a1'), pg_temp.u('a2'), null),
  (pg_temp.u('54'), 'Ala Admin', pg_temp.u('a1'), pg_temp.u('a1'), null);
insert into exams (id, title, created_by, is_disabled) values (pg_temp.u('e1'), 'ALA đề', pg_temp.u('a1'), true);
insert into question_groups (id, exam_id, part, order_index) values
  (pg_temp.u('f1'), pg_temp.u('e1'), 5, 1), (pg_temp.u('f2'), pg_temp.u('e1'), 1, 1);

insert into practice_attempts (exam_id, student_id, scope, parts, started_at, submitted_at, duration_seconds,
                               raw_correct, raw_total)
select pg_temp.u('e1'), pg_temp.u(x.s), 'part', '{5}', x.at - interval '1 min', x.at, 60, x.c, 30
  from (values ('51', pg_temp.vn(2), 1), ('51', pg_temp.vn(2) - interval '1 second', 2),
               ('51', pg_temp.vn(6), 3), ('51', pg_temp.vn(6) - interval '1 second', 4),
               ('51', pg_temp.vn(29), 5), ('51', pg_temp.vn(29) - interval '1 second', 6),
               ('52', pg_temp.vn(2), 7), ('53', pg_temp.vn(2), 8), ('54', pg_temp.vn(2), 9)) x(s, at, c);
insert into practice_attempts (exam_id, student_id, scope, parts, started_at) values
  (pg_temp.u('e1'), pg_temp.u('51'), 'part', '{6}', pg_temp.vn(2));

insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count) values
  (pg_temp.u('91'), pg_temp.u('51'), pg_temp.u('e1'), '{5}', 30, 3, 2),
  (pg_temp.u('92'), pg_temp.u('51'), pg_temp.u('e1'), '{6}', 16, 1, 1),
  (pg_temp.u('93'), pg_temp.u('53'), pg_temp.u('e1'), '{5}', 30, 1, 1);
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
select pg_temp.u(x.s), pg_temp.u(x.ss), pg_temp.u('e1'), pg_temp.u('f1'), 5, 1, 1, 10, x.at
  from (values ('51', '91', pg_temp.vn(1)), ('51', '91', pg_temp.vn(1) + interval '1 hour'),
               ('51', '91', pg_temp.vn(1) + interval '2 hour'), ('51', '92', pg_temp.vn(1)),
               ('51', '91', pg_temp.vn(3)), ('53', '93', pg_temp.vn(1))) x(s, ss, at);

insert into vocab_review_events (student_id, reviewed_at)
select pg_temp.u('51'), pg_temp.vn(1) + g * interval '1 min' from generate_series(1, 30) g;
insert into vocab_review_events (student_id, reviewed_at) values
  (pg_temp.u('52'), pg_temp.vn(1)), (pg_temp.u('53'), pg_temp.vn(1));

-- 22 future rows: on top of any existing data, and outside every counted day.
insert into dictation_attempts (id, student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total,
                                correct_count, duration_seconds, submitted_at)
select pg_temp.u('d' || g), pg_temp.u('51'), pg_temp.u('e1'), pg_temp.u('f2'), 'auto', '[a]', '["a"]', 1, 1, 5,
       now() + g * interval '1 day' from generate_series(2, 23) g;
insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total,
                                correct_count, duration_seconds, submitted_at)
select pg_temp.u(x.s), pg_temp.u('e1'), pg_temp.u('f2'), 'auto', '[a]', '["a"]', 1, 1, 5, x.at
  from (values ('51', pg_temp.vn(4)), ('51', pg_temp.vn(4)), ('53', now() + interval '40 day'),
               ('53', pg_temp.vn(4)), ('54', pg_temp.vn(4))) x(s, at);

set local role authenticated;
select pg_temp.login('a1');

select pg_temp.want(jsonb_array_length(pg_temp.act(pg_temp.u('c1')) -> 'days') = 7, '7 ngày → đủ 7 hàng kể cả ngày trống');
select pg_temp.want(jsonb_array_length(pg_temp.act(pg_temp.u('c1'), 30) -> 'days') = 30, '30 ngày → đủ 30 hàng');
select pg_temp.want((pg_temp.act(null) -> 'days' -> 6 ->> 'day')::date = (now() at time zone 'Asia/Saigon')::date,
  'ngày cuối là hôm nay theo giờ VN');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 2, 'exam') = 1, '00:00 giờ VN thuộc ngày mới');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 3, 'exam') = 1, '23:59:59 giờ VN thuộc ngày cũ');
select pg_temp.want(pg_temp.total(pg_temp.act(pg_temp.u('c1')), 'exam') = 3, 'ngoài cửa sổ 7 ngày bị loại, lượt dở không tính');
select pg_temp.want(pg_temp.total(pg_temp.act(pg_temp.u('c1'), 30), 'exam') = 5, 'ngoài cửa sổ 30 ngày bị loại');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 1, 'study') = 2, '3 nhóm của một phiên = 1, hai phiên = 2');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 3, 'study') = 1, 'cùng phiên, ngày khác → tính lại');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 1, 'vocab') = 1, '30 lần ôn của một em = 1');
select pg_temp.want(pg_temp.cell(pg_temp.act(pg_temp.u('c1')), 4, 'dictation') = 2, 'nghe điền từ đếm từng lần nộp');
select pg_temp.want(pg_temp.total(pg_temp.act(pg_temp.u('c2')), 'exam') = 1, 'lọc lớp 2 chỉ thấy lớp 2');
select pg_temp.want(pg_temp.total(a, 'study') = 0 and pg_temp.total(a, 'dictation') = 0 and pg_temp.total(a, 'vocab') = 1,
  'lọc lớp áp cho cả Luyện tập, Nghe điền từ, Flashcard') from (select pg_temp.act(pg_temp.u('c2')) as a) x;
select pg_temp.want(pg_temp.total(pg_temp.act(pg_temp.u('c3')), 'exam') = 0
  and pg_temp.act(pg_temp.u('c3')) -> 'recent' = '[]'::jsonb, 'lớp trống → số 0 và danh sách rỗng');
select pg_temp.want(pg_temp.total(pg_temp.act(null, 30), 'exam') - pg_temp.total(b.a, 'exam') = 6
  and pg_temp.cell(pg_temp.act(null), 1, 'study') - pg_temp.cell(b.a, 1, 'study') = 2
  and pg_temp.cell(pg_temp.act(null), 1, 'vocab') - pg_temp.cell(b.a, 1, 'vocab') = 2
  and pg_temp.cell(pg_temp.act(null), 4, 'dictation') - pg_temp.cell(b.a, 4, 'dictation') = 2,
  'mọi lớp: bỏ hoạt động của GV và admin')
  from _before b;
select pg_temp.want(jsonb_array_length(pg_temp.act(null) -> 'recent') = 20, 'gần đây tối đa 20 dòng');
select pg_temp.want((pg_temp.act(null) -> 'recent' -> 0 ->> 'id')::uuid = pg_temp.u('d23')
  and (pg_temp.act(null) -> 'recent' -> 19 ->> 'id')::uuid = pg_temp.u('d4'), 'gần đây mới nhất trước, bỏ lượt GV');
select pg_temp.want(r ->> 'kind' = 'part' and r -> 'parts' = '[5]'::jsonb and r ->> 'studentName' = 'Ala Hai'
  and r ->> 'examTitle' = 'ALA đề' and (r ->> 'correct')::int = 7 and (r ->> 'total')::int = 30
  and r ? 'score' and r ? 'submittedAt' and r ? 'studentId', 'dòng gần đây đủ trường, có parts')
  from (select pg_temp.act(pg_temp.u('c2')) -> 'recent' -> 0 as r) x;

select pg_temp.want((select array_agg(k order by k) from jsonb_object_keys(a) k) = '{days,recent}'
  and (select array_agg(distinct k order by k) from jsonb_array_elements(a -> 'days') d, jsonb_object_keys(d) k)
    = '{day,dictation,exam,study,vocab}'
  and (select array_agg(distinct k order by k) from jsonb_array_elements(a -> 'recent') r, jsonb_object_keys(r) k)
    = '{correct,examTitle,id,kind,parts,score,studentId,studentName,submittedAt,total}',
  'payload chỉ có đúng các trường đã khai, không nội dung câu hỏi') from (select pg_temp.act(null) as a) x;

select pg_temp.want((x.o -> 'counts' ->> 'classesWithStudents')::int - (b.o -> 'counts' ->> 'classesWithStudents')::int = 2
  and (x.o -> 'counts' ->> 'classes')::int - (b.o -> 'counts' ->> 'classes')::int = 3, 'classesWithStudents bỏ lớp trống')
  from _before b, (select public.admin_overview() as o) x;

select pg_temp.want_error('select public.admin_learning_activity(null, 0)', 'p_days = 0 → 22023', '22023');
select pg_temp.want_error('select public.admin_learning_activity(null, 90)', 'p_days = 90 → 22023', '22023');
select pg_temp.want_error('select public.admin_learning_activity(null, null)', 'p_days null → 22023', '22023');

select pg_temp.login('a2');
select pg_temp.want_error('select public.admin_learning_activity()', 'giáo viên → 42501', '42501');
select pg_temp.want_error(format('select public.admin_learning_activity(%L)', pg_temp.u('c1')), 'giáo viên, lớp của mình → 42501', '42501');
select pg_temp.login('a3');
select pg_temp.want_error('select public.admin_learning_activity()', 'học viên → 42501', '42501');
select pg_temp.login('a4');
select pg_temp.want_error('select public.admin_learning_activity()', 'admin bị vô hiệu → 42501', '42501');
reset role;

set local role anon;
do $$ begin
  perform public.admin_learning_activity();
  raise exception 'anon gọi được admin_learning_activity';
exception when insufficient_privilege then null; end $$;
reset role;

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
  raise notice '  ✓ %/% phép thử admin_learning_activity đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
