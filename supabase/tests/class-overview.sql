\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to anon, authenticated, service_role;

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

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  begin execute sql; insert into _r values (label, true);
  exception when others then insert into _r values (label || ' [' || sqlerrm || ']', false); end;
end $f$ language plpgsql;

\o /dev/null
create function pg_temp.u(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('overview-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'overview-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5
  from generate_series(1, 5) n;
-- 1 the class under test, 2 teacher B's, 3 empty, 4 the disabled teacher's.
insert into classes (id, name, teacher_id)
select pg_temp.u('class', n), 'Lớp tổng quan ' || n, pg_temp.u('user', (array[2, 3, 2, 5])[n]) from generate_series(1, 4) n;
insert into exams (id, title, created_by, is_disabled) values
  (pg_temp.u('exam', 1), 'Đề hiện', pg_temp.u('user', 1), false),
  (pg_temp.u('exam', 2), 'Đề ẩn', pg_temp.u('user', 1), true);
-- 1 has an account; 1 submitted, 2 only opened an attempt, 3 studied 8 days ago, 4 never studied, 5 is in class 2.
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', case when n = 5 then 2 else 1 end),
       case when n = 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1)
  from generate_series(1, 5) n;
-- Teacher A's own practice row (class_id NULL by convention) is planted INSIDE class 1 to prove it stays out of every count.
insert into students (id, full_name, class_id, user_id, created_by)
  values (pg_temp.u('hs', 6), 'GV A tự làm', pg_temp.u('class', 1), pg_temp.u('user', 2), pg_temp.u('user', 1));
insert into practice_attempts (exam_id, student_id, scope, started_at, submitted_at) values
  (pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', now() - interval '2 days', now() - interval '1 day'),
  (pg_temp.u('exam', 1), pg_temp.u('hs', 2), 'full', now() - interval '3 days', null),
  (pg_temp.u('exam', 1), pg_temp.u('hs', 3), 'full', now() - interval '9 days', now() - interval '8 days'),
  (pg_temp.u('exam', 1), pg_temp.u('hs', 5), 'full', now() - interval '2 days', now() - interval '1 day');

-- 1 past due (HS1 done, HS3 late-free: submitted before it was assigned), 2 past due but hidden, 3 due in 2 days,
-- 4 due in 5 days, 5 past due with nobody done, 6 belongs to class 2.
insert into assignments (id, class_id, kind, exam_id, due_at, created_at, assigned_by)
select pg_temp.u('as', v.n), pg_temp.u('class', v.c), 'exam', pg_temp.u('exam', v.e), now() + v.due, now() + v.made, pg_temp.u('user', 2)
  from (values (1, 1, 1, interval '-12 hours', interval '-5 days'),
               (2, 1, 2, interval '-1 hour', interval '-5 days'),
               (3, 1, 1, interval '2 days', interval '-1 hour'),
               (4, 1, 1, interval '5 days', interval '-1 hour'),
               (5, 1, 1, interval '-6 hours', interval '-10 hours'),
               (6, 2, 1, interval '-6 hours', interval '-10 hours')) v (n, c, e, due, made);
-- 7 a hidden vocab book, overdue for everyone in class 1: must not count anywhere.
insert into vocab_books (id, name, is_hidden, word_count, created_by)
  values (pg_temp.u('book', 1), 'Sổ ẩn tổng quan', true, 10, pg_temp.u('user', 1));
insert into assignments (id, class_id, kind, book_id, new_words, due_at, created_at, assigned_by)
  values (pg_temp.u('as', 7), pg_temp.u('class', 1), 'vocab_book', pg_temp.u('book', 1), 5,
          now() - interval '1 day', now() - interval '5 days', pg_temp.u('user', 2));

create function pg_temp.tally() returns text language sql as $f$
  select concat_ws('/', o ->> 'students', o ->> 'active', o ->> 'inactive', o ->> 'noAccount', o ->> 'submissions',
                   o ->> 'openAssignments', o ->> 'overdue')
    from public.class_overview(pg_temp.u('class', 1)) o $f$;
create function pg_temp.stats(p_class integer) returns text language sql as $f$
  select concat_ws('/', student_count, active_students, submissions, inactive_students, due_soon, overdue_students,
                   case when ended_at is null then 'open' else 'ended' end)
    from public.class_list_stats() where class_id = pg_temp.u('class', p_class) $f$;

set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.tally() = '4/2/2/3/1/2/4', 'class_overview: các số', pg_temp.tally());
select pg_temp.want((select string_agg(overdue_assignments::text, ',' order by full_name) from class_progress(pg_temp.u('class', 1))) = '1,2,2,2',
  'class_progress: số bài quá hạn từng em, đề ẩn không tính');
select pg_temp.want(not exists (select 1 from class_overview(pg_temp.u('class', 1)) o, jsonb_array_elements(o -> 'assignments') a
                                 where (a ->> 'id')::uuid = pg_temp.u('as', 7)),
  'sổ từ ẩn quá hạn: không vào bài cần theo dõi');
select pg_temp.want((select count(*) from class_progress(pg_temp.u('class', 1))) = 4,
  'tài khoản GV tự làm trong lớp không vào danh sách học viên');
select pg_temp.want((select (o ->> 'overdue')::int = (select count(*) from class_progress(pg_temp.u('class', 1)) p where p.overdue_assignments > 0)
     and (o ->> 'inactive')::int = (select count(*) from class_progress(pg_temp.u('class', 1)) p
                                     where p.last_activity_at is null or p.last_activity_at < now() - interval '7 days')
  from class_overview(pg_temp.u('class', 1)) o), 'Cần xử lý khớp số dòng lọc được từ class_progress');
select pg_temp.want(pg_temp.stats(1) = '4/2/1/2/1/4/open', 'class_list_stats khớp class_overview, sắp hạn = trong 3 ngày', pg_temp.stats(1));
select pg_temp.want(pg_temp.stats(3) = '0/0/0/0/0/0/open', 'lớp rỗng: toàn số 0', pg_temp.stats(3));
select pg_temp.want(pg_temp.stats(2) is null, 'GV A không thấy lớp B trong class_list_stats');
select pg_temp.want((select jsonb_path_query_array(o, '$.assignments[*].finished') = '[0, 1, 0, 0]'
     and (o -> 'assignments' -> 0 ->> 'id')::uuid = pg_temp.u('as', 5)
     and not o -> 'assignments' @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('as', 2)))
  from class_overview(pg_temp.u('class', 1)) o), 'bài cần để ý: gần hạn nhất trước, bỏ đề ẩn, đúng số em xong');
select pg_temp.want((select o ->> 'students' = '0' and o -> 'assignments' = '[]' from class_overview(pg_temp.u('class', 3)) o), 'class_overview lớp rỗng');
select pg_temp.want_error(format('select class_overview(%L)', pg_temp.u('class', 2)), 'GV A: class_overview lớp B', '42501');
select pg_temp.want_error(format('select class_set_ended(%L, true)', pg_temp.u('class', 2)), 'GV A: kết thúc lớp B', '42501');
select pg_temp.want_error(format('select class_set_ended(%L, null)', pg_temp.u('class', 1)), 'class_set_ended: thiếu giá trị', '22023');
select pg_temp.want_error(format('update classes set ended_at = now() where id = %L', pg_temp.u('class', 1)), 'client không ghi thẳng ended_at', '42501');
select pg_temp.want_error('select * from students_last_activity(array[]::uuid[])', 'hàm nội bộ students_last_activity đóng', '42501');
select pg_temp.want_error('select * from class_unfinished(array[]::uuid[])', 'hàm nội bộ class_unfinished đóng', '42501');

select pg_temp.want_ok(format('select class_set_ended(%L, true)', pg_temp.u('class', 1)), 'GV A kết thúc lớp mình');
select pg_temp.want(pg_temp.stats(1) = '4/2/1/2/1/4/ended', 'lớp đã kết thúc: có ended_at, số liệu còn nguyên', pg_temp.stats(1));
select pg_temp.want_error(format('select assignment_create(%L, ''exam'', %L, null, null, now() + interval ''1 day'')', pg_temp.u('class', 1), pg_temp.u('exam', 1)),
  'lớp đã kết thúc: không giao bài mới', '22023');
select pg_temp.want_ok(format('select class_set_ended(%L, false)', pg_temp.u('class', 1)), 'GV A mở lại lớp');
select pg_temp.want_ok(format('select assignment_create(%L, ''exam'', %L, null, null, now() + interval ''1 day'')', pg_temp.u('class', 1), pg_temp.u('exam', 1)),
  'mở lại rồi: giao được bài');

select pg_temp.act_as(1);
select pg_temp.want(pg_temp.stats(2) = '1/1/1/0/0/1/open', 'admin thấy lớp B', pg_temp.stats(2));
select pg_temp.want_error(format('select class_overview(%L)', pg_temp.u('class', 99)), 'admin: class_overview lớp không tồn tại', '42501');
select pg_temp.want_error(format('select class_set_ended(%L, true)', pg_temp.u('class', 99)), 'admin: kết thúc lớp không tồn tại', '42501');
select pg_temp.act_as(4);
select pg_temp.want_error(format('select class_overview(%L)', pg_temp.u('class', 1)), 'học viên: class_overview', '42501');
select pg_temp.want_error(format('select class_set_ended(%L, true)', pg_temp.u('class', 1)), 'học viên: class_set_ended', '42501');
select pg_temp.act_as(5);
select pg_temp.want_error(format('select class_overview(%L)', pg_temp.u('class', 4)), 'GV bị khoá: lớp của chính mình', '42501');
select pg_temp.want_error(format('select class_set_ended(%L, true)', pg_temp.u('class', 4)), 'GV bị khoá: class_set_ended', '42501');
reset role;

-- Vocab books: class 5, all past due. Words 1-3 in the book; HS11 learned 2 since assigning, HS12 the whole book
-- before it, HS13 one, HS14 two but before it, HS15 has unreviewed cards only.
insert into classes (id, name, teacher_id) values (pg_temp.u('class', 5), 'Lớp sổ từ', pg_temp.u('user', 2));
insert into students (id, full_name, class_id, created_by)
  select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', 5), pg_temp.u('user', 1) from generate_series(11, 15) n;
insert into vocab_books (id, name, word_count, created_by) values (pg_temp.u('book', 2), 'Sổ hiện tổng quan', 3, pg_temp.u('user', 1)),
                                                                  (pg_temp.u('book', 3), 'Sổ trống tổng quan', 3, pg_temp.u('user', 1));
insert into vocab_book_words (book_id, position, word, meaning)
  select pg_temp.u('book', 2), n, 'Word' || n, 'nghĩa' from generate_series(1, 3) n;
insert into vocab_cards (id, student_id, word, source_kind, reps)
  select pg_temp.u('card', v.s * 10 + v.w), pg_temp.u('hs', v.s), ' word' || v.w, 'book', v.reps
    from (values (11, 1, 1), (11, 2, 2), (12, 1, 1), (12, 2, 1), (12, 3, 1), (13, 1, 1), (14, 1, 3), (14, 2, 3), (15, 1, 0)) v (s, w, reps);
insert into vocab_review_events (student_id, card_id, reviewed_at)
  select pg_temp.u('hs', v.s), pg_temp.u('card', v.s * 10 + v.w), now() - v.ago
    from (values (11, 1, interval '2 days'), (11, 2, interval '3 days'), (12, 1, interval '20 days'), (12, 2, interval '20 days'),
                 (13, 1, interval '2 days'), (14, 1, interval '20 days'), (14, 2, interval '20 days'), (14, 1, interval '1 day')) v (s, w, ago);
insert into assignments (id, class_id, kind, exam_id, book_id, parts, new_words, due_at, created_at, assigned_by)
select pg_temp.u('as', v.n), pg_temp.u('class', 5), v.kind, case when v.kind = 'exam' then pg_temp.u('exam', 1) end,
       case when v.kind = 'vocab_book' then pg_temp.u('book', v.book) end, v.parts, v.words, now() + v.due, now() - interval '5 days', pg_temp.u('user', 2)
  from (values (11, 'vocab_book', 2, null::integer[], 2, interval '-1 day'), (12, 'vocab_book', 2, null, 1, interval '1 day'),
               (13, 'vocab_book', 3, null, 1, interval '-1 day'), (14, 'exam', null, array[1, 2], null, interval '-1 day'),
               (15, 'exam', null, null, null, interval '-1 day')) v (n, kind, book, parts, words, due);
insert into practice_attempts (exam_id, student_id, scope, parts, started_at, submitted_at) values
  (pg_temp.u('exam', 1), pg_temp.u('hs', 11), 'part', array[1, 2, 3], now() - interval '2 days', now() - interval '1 day'),
  (pg_temp.u('exam', 1), pg_temp.u('hs', 12), 'part', array[1], now() - interval '2 days', now() - interval '1 day');

create function pg_temp.unfinished(p_n integer) returns text language sql as $f$
  select string_agg(right(s.full_name, 2), ',' order by s.full_name)
    from class_unfinished(array[pg_temp.u('class', 5)]) u join students s on s.id = u.student_id
   where u.assignment_id = pg_temp.u('as', p_n) $f$;
select pg_temp.want(pg_temp.unfinished(11) = '13,14,15', 'sổ từ: xong khi đủ từ mới, hoặc đã học hết sổ', pg_temp.unfinished(11));
select pg_temp.want(pg_temp.unfinished(13) = '11,12,13,14,15', 'sổ không có từ nào: chưa ai xong', pg_temp.unfinished(13));
select pg_temp.want(pg_temp.unfinished(14) = '12,13,14,15' and pg_temp.unfinished(15) = '11,12,13,14,15', 'đề theo Part: phủ đủ Part mới xong');
select pg_temp.want((select count(*) > 0 from class_unfinished(array(select id from classes)))
    and not exists (
      (select assignment_id, student_id from class_unfinished(array(select id from classes)))
      except all
      (select a.id, s.id from assignments a join students s on s.class_id = a.class_id and not is_staff_student(s.user_id)
         left join exams e on e.id = a.exam_id left join vocab_books b on b.id = a.book_id
        cross join lateral assignment_outcome(a.id, s.id) o
        where not coalesce(e.is_disabled, b.is_hidden) and o.completed_at is null))
    and not exists (
      (select a.id, s.id from assignments a join students s on s.class_id = a.class_id and not is_staff_student(s.user_id)
         left join exams e on e.id = a.exam_id left join vocab_books b on b.id = a.book_id
        cross join lateral assignment_outcome(a.id, s.id) o
        where not coalesce(e.is_disabled, b.is_hidden) and o.completed_at is null)
      except all
      (select assignment_id, student_id from class_unfinished(array(select id from classes)))),
  'class_unfinished khớp assignment_outcome trên mọi lớp');
set local role authenticated;
select pg_temp.act_as(2);
-- Active in 7 days: HS11 and HS12 by exam, HS13 and HS14 by vocab reviews alone.
select pg_temp.want(pg_temp.stats(5) = '5/4/2/1/1/5/open', 'chỉ ôn từ vẫn tính là có học; sổ từ quá hạn được đếm', pg_temp.stats(5));
select pg_temp.want((select string_agg(overdue_assignments::text, ',' order by full_name) from class_progress(pg_temp.u('class', 5))) = '2,3,4,4,4',
  'class_progress: đếm cả sổ từ quá hạn');
select pg_temp.want((select (o ->> 'overdue')::int = 5 and (select sum((x ->> 'finished')::int) from jsonb_array_elements(o -> 'assignments') x) = 6
  from class_overview(pg_temp.u('class', 5)) o), 'class_overview: số em xong tính cả sổ từ');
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
  raise notice '  ✓ %/% phép thử tổng quan lớp đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
