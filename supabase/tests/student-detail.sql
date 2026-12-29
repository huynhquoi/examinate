\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to authenticated, anon;

create function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Short handle → fixture uuid: u = account, c = class, s = student, e = exam, g = group, a = attempt, b = book, t = assignment.
create function pg_temp.id(kind text, n integer) returns uuid as $f$
  select ('ca' || lpad(to_hex(ascii(kind)), 6, '0') || '-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$f$ language sql immutable;

create function pg_temp.act_as(n integer) returns void as $f$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('u', n), 'role', 'authenticated')::text, true);
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select pg_temp.id('u', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'sdt-' || n || '@test.local', 'x', now(), now(), now()
from generate_series(1, 7) n;

-- 1 admin, 2 class teacher, 3 other teacher, 4 student with an account, 5 disabled teacher, 6 disabled student, 7 no profile.
insert into profiles (user_id, role, is_disabled) values
  (pg_temp.id('u', 1), 'admin', false), (pg_temp.id('u', 2), 'teacher', false), (pg_temp.id('u', 3), 'teacher', false),
  (pg_temp.id('u', 4), 'student', false), (pg_temp.id('u', 5), 'teacher', true), (pg_temp.id('u', 6), 'student', true);

insert into classes (id, name, teacher_id) values
  (pg_temp.id('c', 1), 'SDT lớp 1', pg_temp.id('u', 2)),
  (pg_temp.id('c', 2), 'SDT lớp 2', pg_temp.id('u', 3)),
  (pg_temp.id('c', 3), 'SDT lớp khoá', pg_temp.id('u', 5));

insert into students (id, full_name, student_code, created_by, user_id, class_id) values
  (pg_temp.id('s', 1), 'Sdt Có Bài', 'SDT1', pg_temp.id('u', 1), pg_temp.id('u', 4), pg_temp.id('c', 1)),
  (pg_temp.id('s', 2), 'Sdt Chưa Làm Gì', null, pg_temp.id('u', 1), null, null),
  (pg_temp.id('s', 3), 'Sdt Chỉ Luyện Tập', null, pg_temp.id('u', 1), pg_temp.id('u', 6), pg_temp.id('c', 1)),
  (pg_temp.id('s', 4), 'Sdt Mười Chín', null, pg_temp.id('u', 1), pg_temp.id('u', 7), pg_temp.id('c', 1)),
  (pg_temp.id('s', 5), 'Sdt Hai Mươi', null, pg_temp.id('u', 1), null, pg_temp.id('c', 1)),
  (pg_temp.id('s', 6), 'Sdt Lớp Khoá', null, pg_temp.id('u', 1), null, pg_temp.id('c', 3)),
  (pg_temp.id('s', 7), 'Sdt Cô Giáo', null, pg_temp.id('u', 1), pg_temp.id('u', 2), null);

-- Exam 1: 6 Part 1 + 30 Part 5. Exams 3 and 4: exactly 19 and 20 Part 5 questions. Exam 5 is hidden, exam 6 never touched.
insert into exams (id, title, created_by, is_disabled)
select pg_temp.id('e', n), 'SDT đề ' || n, pg_temp.id('u', 1), n = 5 from generate_series(1, 6) n;
insert into question_groups (id, exam_id, part, order_index)
select pg_temp.id('g', n), pg_temp.id('e', n), 5, 0 from unnest(array[1, 3, 4]) n;
insert into question_groups (id, exam_id, part, order_index) values (pg_temp.id('g', 10), pg_temp.id('e', 1), 1, 0);
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
select pg_temp.id('q', x.e * 1000 + no), pg_temp.id('g', x.e), pg_temp.id('e', x.e), 5, no, 'a', 'b', 'c', 'd', 'A'
from (values (1, 130), (3, 119), (4, 120)) x(e, last_no), generate_series(101, x.last_no) no;
insert into questions (id, group_id, exam_id, part, question_no, correct_answer)
select pg_temp.id('q', 1000 + no), pg_temp.id('g', 10), pg_temp.id('e', 1), 1, no, 'A' from generate_series(1, 6) no;

-- Attempts 3 and 4 share one submitted_at, so only the id can order them.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at,
                               scaled_listening, scaled_reading, total_score) values
  (pg_temp.id('a', 1), pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', null, now() - interval '26 days', now() - interval '25 days', 200, 200, 400),
  (pg_temp.id('a', 2), pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', null, now() - interval '5 days', now() - interval '4 days', 250, 250, 500),
  (pg_temp.id('a', 3), pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', null, now() - interval '4 days', now() - interval '3 days', 300, 250, 550),
  (pg_temp.id('a', 4), pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', null, now() - interval '4 days', now() - interval '3 days', 300, 300, 600),
  (pg_temp.id('a', 5), pg_temp.id('e', 1), pg_temp.id('s', 1), 'part', '{5}', now() - interval '3 days', now() - interval '2 days', null, null, null),
  (pg_temp.id('a', 6), pg_temp.id('e', 3), pg_temp.id('s', 1), 'full', null, now() - interval '9 days', now() - interval '8 days', 100, 100, 200),
  (pg_temp.id('a', 7), pg_temp.id('e', 1), pg_temp.id('s', 1), 'full', null, now(), null, null, null, null),
  (pg_temp.id('a', 8), pg_temp.id('e', 3), pg_temp.id('s', 4), 'full', null, now() - interval '2 days', now() - interval '1 day', 150, 150, 300),
  (pg_temp.id('a', 9), pg_temp.id('e', 4), pg_temp.id('s', 5), 'part', '{5}', now() - interval '2 days', now() - interval '1 day', null, null, null);

-- R = right, W = wrong, . = blank (no row), one character per attempt 1..5 of student 1.
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.id('a', i), pg_temp.id('q', 1000 + no), case when c = 'R' then 'A' else 'B' end, c = 'R'
from (values (101, 'WW...'), (102, 'RW...'), (103, 'W....'), (104, 'W.W..'), (105, 'WR...'), (106, 'RR...'),
             (107, '..WR.'), (108, '..RW.'), (109, 'WRW..'), (110, '.....'), (1, 'W....')) v(no, marks),
     generate_series(1, 5) i, substr(marks, i, 1) c
where c <> '.';
insert into practice_answers (attempt_id, question_id, selected, is_correct)
values (pg_temp.id('a', 7), pg_temp.id('q', 1120), 'B', false);

-- Student 3 only used Luyện tập, and got it wrong.
insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count)
values (pg_temp.id('n', 1), pg_temp.id('s', 3), pg_temp.id('e', 1), '{5}', 30, 1, 0);
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
values (pg_temp.id('s', 3), pg_temp.id('n', 1), pg_temp.id('e', 1), pg_temp.id('g', 1), 5, 1, 0, 5, '2026-12-01 08:00+07');
insert into study_answers (student_id, question_id, selected, is_correct)
values (pg_temp.id('s', 3), pg_temp.id('q', 1101), 'B', false), (pg_temp.id('s', 1), pg_temp.id('q', 1110), 'B', false);
insert into vocab_review_events (student_id, reviewed_at) values (pg_temp.id('s', 1), now() - interval '1 hour');

insert into vocab_books (id, name, word_count, created_by) values (pg_temp.id('b', 1), 'SDT sổ', 0, pg_temp.id('u', 1));
insert into assignments (id, class_id, kind, exam_id, book_id, parts, new_words, created_at, due_at, assigned_by) values
  (pg_temp.id('t', 1), pg_temp.id('c', 1), 'exam', pg_temp.id('e', 1), null, null, null, now() - interval '30 days', now() - interval '20 days', pg_temp.id('u', 2)),
  (pg_temp.id('t', 2), pg_temp.id('c', 1), 'exam', pg_temp.id('e', 3), null, null, null, now() - interval '15 days', now() - interval '10 days', pg_temp.id('u', 2)),
  (pg_temp.id('t', 3), pg_temp.id('c', 1), 'exam', pg_temp.id('e', 4), null, '{5}', null, now() - interval '9 days', now() - interval '5 days', pg_temp.id('u', 2)),
  (pg_temp.id('t', 4), pg_temp.id('c', 1), 'exam', pg_temp.id('e', 5), null, null, null, now() - interval '2 days', now() + interval '1 day', pg_temp.id('u', 2)),
  (pg_temp.id('t', 5), pg_temp.id('c', 1), 'vocab_book', null, pg_temp.id('b', 1), null, 10, now() - interval '1 day', now() + interval '2 days', pg_temp.id('u', 2)),
  (pg_temp.id('t', 6), pg_temp.id('c', 2), 'exam', pg_temp.id('e', 6), null, null, null, now() - interval '1 day', now() + interval '3 days', pg_temp.id('u', 3));

create function pg_temp.label_of(no integer) returns text as $f$
  select r->>'label' from jsonb_array_elements(public.student_question_labels(pg_temp.id('s', 1), null, 100, 0)->'rows') r
   where (r->>'question_no')::integer = no
$f$ language sql;

-- Student 6: 120 wrong questions in two halves (the higher numbers more recent), 21 full tests, a dictation as the latest work.
insert into exams (id, title, created_by) values (pg_temp.id('e', 7), 'SDT đề 7', pg_temp.id('u', 1));
insert into question_groups (id, exam_id, part, order_index) select pg_temp.id('g', 70 + p), pg_temp.id('e', 7), p, 0 from generate_series(4, 7) p;
insert into questions (id, group_id, exam_id, part, question_no, option_a, option_b, option_c, option_d, correct_answer)
select pg_temp.id('q', 7000 + no), pg_temp.id('g', 70 + p), pg_temp.id('e', 7), p, no, 'a', 'b', 'c', 'd', 'A'
from (values (4, 81, 100), (5, 101, 130), (6, 131, 146), (7, 147, 200)) x(p, first_no, last_no), generate_series(first_no, last_no) no;
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, scaled_listening, scaled_reading, total_score)
select pg_temp.id('a', 100 + n), pg_temp.id('e', 7), pg_temp.id('s', 6), 'full', null, now() - interval '61 days',
       now() - interval '60 days' + n * interval '1 day', 100, n * 5, 100 + n * 5 from generate_series(1, 21) n;
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.id('a', case when no <= 140 then 101 else 102 end), pg_temp.id('q', 7000 + no), 'B', false from generate_series(81, 200) no;
insert into dictation_attempts (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at)
values (pg_temp.id('s', 6), pg_temp.id('e', 7), pg_temp.id('g', 74), 'auto', 'a [b]', '["b"]', 1, 1, 5, now() - interval '2 hours');

-- true = the call was refused or returned nothing at all.
create function pg_temp.refused(call text) returns boolean as $f$
declare leaked integer;
begin
  execute format('select count(*) from (%s) r where r.v is not null', call) into leaked;
  return leaked = 0;
exception when insufficient_privilege then return true;
end $f$ language plpgsql;

-- Every function a signed-in user may call with a student id, so a new one cannot skip this test.
create temp table _calls as
select p.proname, format('select to_jsonb(x) as v from public.%I(%s) x', p.proname, (
         select string_agg(format('%I => %s', p.proargnames[i],
                  case when p.proargnames[i] = 'p_student_id' then '%L' else 'null::' || format_type(p.proargtypes[i - 1], null) end), ', ')
           from generate_series(1, p.pronargs) i
          where p.proargnames[i] = 'p_student_id' or i <= p.pronargs - p.pronargdefaults)) as template
from pg_proc p
where p.pronamespace = 'public'::regnamespace and 'p_student_id' = any (p.proargnames)
  and has_function_privilege('authenticated', p.oid, 'execute') and p.proname <> 'can_view_student';
grant select on _calls to authenticated, anon;

\o /dev/null
select pg_temp.want((select count(*) from _calls) >= 8, 'vòng lặp quyền thấy đủ các hàm nhận p_student_id');

set local role authenticated;

select pg_temp.act_as(2);
select pg_temp.want(not pg_temp.refused(format(template, pg_temp.id('s', 1))), 'giáo viên của lớp gọi được ' || proname)
from _calls where proname like 'student\_%';

select pg_temp.want(h->>'full_name' = 'Sdt Có Bài' and h->>'student_code' = 'SDT1' and h->>'class_name' = 'SDT lớp 1'
                    and h->>'email' = 'sdt-4@test.local', 'đầu trang: tên, mã, lớp, email') from public.student_profile_header(pg_temp.id('s', 1)) h;
select pg_temp.want(h->>'teacher_name' = 'Sdt Cô Giáo', 'đầu trang: tên giáo viên lấy từ hồ sơ') from public.student_profile_header(pg_temp.id('s', 1)) h;
select pg_temp.want((h->>'last_activity_at')::timestamptz = now() - interval '1 hour', 'hoạt động cuối tính cả ôn từ') from public.student_profile_header(pg_temp.id('s', 1)) h;
select pg_temp.want((h->>'last_activity_at')::timestamptz = '2026-12-01 08:00+07' and h->>'account_status' = 'disabled',
                    'chỉ Luyện tập vẫn có hoạt động cuối; tài khoản khoá → disabled') from public.student_profile_header(pg_temp.id('s', 3)) h;
select pg_temp.want(public.student_profile_header(pg_temp.id('s', 1))->>'account_status' = 'active'
                    and public.student_profile_header(pg_temp.id('s', 4))->>'account_status' = 'orphan'
                    and public.student_profile_header(pg_temp.id('s', 5))->>'account_status' = 'no-account', 'trạng thái active / orphan / no-account');

select pg_temp.want((o->>'submitted')::int = 6 and (o->>'submitted_full')::int = 5, 'đếm lượt đã nộp, bỏ lượt đang dở') from public.student_overview(pg_temp.id('s', 1)) o;
select pg_temp.want((select array_agg((t->>'total')::int order by n) from jsonb_array_elements(o->'trend') with ordinality x(t, n)) = '{400,200,500,550,600}',
                    'xu hướng cũ → mới, chỉ lượt cả đề, cùng giờ nộp thì theo id') from public.student_overview(pg_temp.id('s', 1)) o;
select pg_temp.want(jsonb_array_length(o->'trend') = 1 and (o->'parts'->0->>'total')::int = 19, 'một lượt cả đề, đúng 19 câu') from public.student_overview(pg_temp.id('s', 4)) o;
select pg_temp.want(jsonb_array_length(o->'trend') = 0 and (o->'parts'->0->>'total')::int = 20 and (o->>'submitted_full')::int = 0,
                    'luyện theo Part: đúng 20 câu, không có điểm') from public.student_overview(pg_temp.id('s', 5)) o;
select pg_temp.want((o->>'submitted')::int = 0 and o->'parts' = '[]' and o->'trend' = '[]', 'Luyện tập không vào số bài, % hay điểm') from public.student_overview(pg_temp.id('s', 3)) o;
select pg_temp.want((l->>'total')::int = 0 and l->'rows' = '[]', 'Luyện tập không sinh nhãn') from public.student_question_labels(pg_temp.id('s', 3)) l;

select pg_temp.want(pg_temp.label_of(101) = 'repeated', 'sai 2/2 → Sai lặp lại');
select pg_temp.want(pg_temp.label_of(104) = 'repeated', 'bỏ trống xen giữa hai lần sai vẫn là Sai lặp lại');
select pg_temp.want(pg_temp.label_of(102) = 'review', 'đúng rồi sai → Cần ôn tập');
select pg_temp.want(pg_temp.label_of(109) = 'review', 'sai, đúng, sai → Cần ôn tập');
select pg_temp.want(pg_temp.label_of(103) = 'wrong_once', 'sai 1/1 → Đã trả lời sai');
select pg_temp.want(pg_temp.label_of(105) = 'improved', 'sai rồi đúng → Đã cải thiện');
select pg_temp.want(pg_temp.label_of(107) = 'improved' and pg_temp.label_of(108) = 'review', 'hai lượt cùng giờ nộp: lượt có id lớn hơn là lần cuối');
select pg_temp.want(pg_temp.label_of(106) is null and pg_temp.label_of(110) is null, 'luôn đúng hoặc luôn bỏ trống → không có nhãn');
select pg_temp.want(pg_temp.label_of(120) is null, 'lượt đang dở không sinh nhãn');
select pg_temp.want((l->>'total')::int = 9 and (select array_agg((r->>'question_no')::int order by n) from jsonb_array_elements(l->'rows') with ordinality x(r, n))
                    = '{104,101,109,108,102,1,103,107,105}', 'thứ tự: nhãn, số lần sai, lần cuối, số câu') from public.student_question_labels(pg_temp.id('s', 1)) l;
select pg_temp.want((l->>'total')::int = 9 and (l->'rows'->0->>'question_no')::int = 108 and jsonb_array_length(l->'rows') = 2, 'phân trang giữ nguyên tổng')
from public.student_question_labels(pg_temp.id('s', 1), pg_temp.id('e', 1), 2, 3) l;
select pg_temp.want((public.student_question_labels(pg_temp.id('s', 1), pg_temp.id('e', 3))->>'total')::int = 0, 'lọc theo đề khác → rỗng');
select pg_temp.want(jsonb_array_length(public.student_question_labels(pg_temp.id('s', 1), null, -5, -5)->'rows') = 1, 'giới hạn và vị trí âm được kẹp lại');

select pg_temp.want((select jsonb_object_agg(right(x->>'id', 1), x->>'status') from jsonb_array_elements(l) x)
                    = '{"1":"done","2":"late","3":"overdue","4":"hidden","5":"pending"}', 'bài giao: xong lâu, trễ, quá hạn, ẩn, chưa làm đều có mặt')
from public.student_assignment_list(pg_temp.id('s', 1)) l;
select pg_temp.want(right(l->0->>'id', 1) = '5' and right(l->4->>'id', 1) = '1', 'bài giao xếp hạn mới trước') from public.student_assignment_list(pg_temp.id('s', 1)) l;

select pg_temp.act_as(1);
select pg_temp.want(not pg_temp.refused(format(template, pg_temp.id('s', 1))), 'admin gọi được ' || proname)
from _calls where proname like 'student\_%';
select pg_temp.want(h->>'class_id' is null and h->>'teacher_name' is null and h->>'last_activity_at' is null
                    and public.student_assignment_list(pg_temp.id('s', 2)) = '[]', 'em chưa có lớp, chưa làm gì') from public.student_profile_header(pg_temp.id('s', 2)) h;
select pg_temp.want(o = '{"submitted": 0, "submitted_full": 0, "parts": [], "trend": []}', 'em chưa làm gì → tổng quan rỗng') from public.student_overview(pg_temp.id('s', 2)) o;
select pg_temp.want(public.student_profile_header(pg_temp.id('s', 99)) is null, 'học viên không tồn tại → null');
select pg_temp.want(public.student_profile_header(pg_temp.id('s', 6))->>'teacher_name' = 'sdt-5@test.local', 'giáo viên chưa có hồ sơ → hiện email');

select pg_temp.want((public.student_profile_header(pg_temp.id('s', 6))->>'last_activity_at')::timestamptz = now() - interval '2 hours', 'hoạt động cuối tính cả nghe điền từ');
select pg_temp.want(jsonb_array_length(o->'trend') = 20 and (o->'trend'->0->>'total')::int = 110 and (o->'trend'->19->>'total')::int = 205
                    and (o->>'submitted_full')::int = 21, '21 lượt cả đề → xu hướng giữ 20 lượt mới nhất') from public.student_overview(pg_temp.id('s', 6)) o;
select pg_temp.want((l->>'total')::int = 120 and jsonb_array_length(l->'rows') = 100, 'một trang nhiều nhất 100 câu, tổng vẫn đủ')
from public.student_question_labels(pg_temp.id('s', 6), null, 5000, 0) l;
select pg_temp.want((select array_agg((r->>'question_no')::int order by n) from jsonb_array_elements(l->'rows') with ordinality x(r, n)) = '{199,200,81,82}',
                    'trang giữa cắt theo lần sai mới nhất') from public.student_question_labels(pg_temp.id('s', 6), null, 4, 58) l;

select pg_temp.act_as(3);
select pg_temp.want(pg_temp.refused(format(template, pg_temp.id('s', 1))), 'giáo viên lớp khác bị chặn: ' || proname) from _calls;
select pg_temp.act_as(4);
select pg_temp.want(pg_temp.refused(format(template, pg_temp.id('s', 1))), 'chính học viên bị chặn: ' || proname) from _calls;
select pg_temp.act_as(5);
select pg_temp.want(pg_temp.refused(format(template, pg_temp.id('s', 6))), 'giáo viên bị khoá không xem được lớp mình: ' || proname) from _calls;
select pg_temp.act_as(7);
select pg_temp.want(pg_temp.refused(format(template, pg_temp.id('s', 1))), 'tài khoản không có profile bị chặn: ' || proname) from _calls;

reset role;
select pg_temp.want(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('service_role', p.oid, 'execute'),
                    'anon và service_role không gọi được ' || p.proname)
from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('student_profile_header', 'student_overview', 'student_question_labels', 'student_assignment_list');

create temp table _overview as select null::jsonb as o;
grant all on _overview to authenticated;
set local role authenticated;
select pg_temp.act_as(2);
update _overview set o = public.student_overview(pg_temp.id('s', 4));
reset role;
select pg_temp.want(o->'parts' = public.practice_exam_part_stats(pg_temp.id('s', 4), pg_temp.id('e', 3))->'parts', 'theo Part khớp màn của học viên (một đề)') from _overview;
set local role authenticated;
update _overview set o = public.student_overview(pg_temp.id('s', 1));
reset role;
select pg_temp.want((select jsonb_object_agg(p->>'part', array[p->'correct', p->'total']) from jsonb_array_elements(o->'parts') p) = (
         select jsonb_object_agg(part, array[to_jsonb(correct), to_jsonb(total)]) from (
           select p->>'part' as part, sum((p->>'correct')::int) as correct, sum((p->>'total')::int) as total
             from unnest(array[1, 3]) e, jsonb_array_elements(public.practice_exam_part_stats(pg_temp.id('s', 1), pg_temp.id('e', e))->'parts') p
            group by 1) z), 'theo Part = cộng màn của học viên trên mọi đề') from _overview;

-- Moving class hands the student over at once.
update students set class_id = pg_temp.id('c', 2) where id = pg_temp.id('s', 1);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.refused(format(template, pg_temp.id('s', 1))), 'chuyển lớp: giáo viên cũ mất quyền ' || proname) from _calls;
select pg_temp.act_as(3);
select pg_temp.want(jsonb_array_length(l) = 1 and right(l->0->>'id', 1) = '6', 'chuyển lớp: chỉ còn bài của lớp mới') from public.student_assignment_list(pg_temp.id('s', 1)) l;
reset role;
\o

do $$
declare r record; failed integer := 0;
begin
  for r in select * from _r loop
    if r.passed then raise notice 'PASS  %', r.label; else raise notice 'FAIL  %', r.label; failed := failed + 1; end if;
  end loop;
  if failed > 0 then raise exception '% kỳ vọng sai', failed; end if;
  raise notice 'Tất cả % kỳ vọng đúng', (select count(*) from _r);
end $$;

rollback;
