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
  $f$ select md5('results-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'results-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5
  from generate_series(1, 5) n;
-- 1 teacher A's, 2 teacher B's, 3 teacher A's ended class, 4 the disabled teacher's, 5 teacher A's second class.
insert into classes (id, name, teacher_id, ended_at)
select pg_temp.u('class', n), 'Lớp kết quả ' || n, pg_temp.u('user', (array[2, 3, 2, 5, 2])[n]), case when n = 3 then now() end
  from generate_series(1, 5) n;
insert into exams (id, title, created_by, is_disabled) values
  (pg_temp.u('exam', 1), 'Đề hiện', pg_temp.u('user', 1), false),
  (pg_temp.u('exam', 2), 'Đề ẩn', pg_temp.u('user', 1), true);
-- Part 5 has two questions, Part 6 has one.
insert into question_groups (id, exam_id, part, order_index)
  select pg_temp.u('group', v.n), pg_temp.u('exam', 1), v.part, v.idx from (values (1, 5, 1), (2, 5, 2), (3, 6, 1)) v (n, part, idx);
insert into questions (id, exam_id, group_id, part, question_no, question_text, option_a, option_b, option_c, option_d, correct_answer)
  select pg_temp.u('q', v.n), pg_temp.u('exam', 1), pg_temp.u('group', v.n), v.part, v.no, 'q', 'a', 'b', 'c', 'd', 'A' from (values (1, 5, 101), (2, 5, 102), (3, 6, 131)) v (n, part, no);
-- 1 has the student account, 2 to 4 have none, 5 is in class 2, 6 is teacher A's own row planted in class 1.
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', case when n = 5 then 2 else 1 end),
       case n when 1 then pg_temp.u('user', 4) when 6 then pg_temp.u('user', 2) end, pg_temp.u('user', 1)
  from generate_series(1, 6) n;
-- Class 5: 7 learns the asked words, 8 finishes the whole book, 9 has only a study check at the edge of 7 days, 10 one just before it.
insert into students (id, full_name, class_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', 5), pg_temp.u('user', 1) from generate_series(7, 10) n;

-- HS1: a full test before the assignment, then 500 (the completing one), then a better 700. HS2: full test after the due date.
-- HS3: Part 5 before the assignment, Part 5+6 after it. HS4: nothing.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, raw_correct, raw_total,
                               scaled_listening, scaled_reading, total_score)
select pg_temp.u('pa', v.n), pg_temp.u('exam', 1), pg_temp.u('hs', v.hs), v.scope, v.parts, now() - v.ago - interval '1 minute', now() - v.ago,
       v.correct, v.total, v.score / 2, v.score - v.score / 2, v.score
  from (values (1, 1, 'full', null::integer[], interval '10 days', 3, 3, 600),
               (2, 1, 'full', null, interval '3 days', 2, 3, 500),
               (3, 1, 'full', null, interval '2 days', 3, 3, 700),
               (4, 2, 'full', null, interval '1 hour', 1, 3, 300),
               (5, 3, 'part', array[5], interval '8 days', 2, 2, null),
               (6, 3, 'part', array[5, 6], interval '2 days', 2, 3, null)) v (n, hs, scope, parts, ago, correct, total, score);
insert into practice_answers (attempt_id, question_id, selected, is_correct)
select pg_temp.u('pa', v.a), pg_temp.u('q', v.q), 'A', v.ok
  from (values (2, 1, true), (2, 2, false), (2, 3, true), (4, 1, false), (4, 2, false), (4, 3, true),
               (6, 1, true), (6, 2, false), (6, 3, true)) v (a, q, ok);

-- 1 whole exam past due, 2 Part 5 still open, 3 hidden exam, 4 class 2's, 5 a vocab book still open.
insert into assignments (id, class_id, kind, exam_id, parts, due_at, created_at, assigned_by)
select pg_temp.u('as', v.n), pg_temp.u('class', v.c), 'exam', pg_temp.u('exam', v.e), v.parts, now() + v.due, now() - interval '5 days', pg_temp.u('user', 2)
  from (values (1, 1, 1, null::integer[], interval '-1 day'), (2, 1, 1, array[5], interval '2 days'),
               (3, 1, 2, null, interval '-1 day'), (4, 2, 1, null, interval '2 days')) v (n, c, e, parts, due);
insert into vocab_books (id, name, word_count, created_by) values (pg_temp.u('book', 1), 'Sổ kết quả', 3, pg_temp.u('user', 1));
insert into vocab_book_words (book_id, position, word, meaning) select pg_temp.u('book', 1), n, 'rword' || n, 'nghĩa' from generate_series(1, 3) n;
insert into assignments (id, class_id, kind, book_id, new_words, due_at, created_at, assigned_by)
  values (pg_temp.u('as', 5), pg_temp.u('class', 1), 'vocab_book', pg_temp.u('book', 1), 1, now() + interval '2 days', now() - interval '5 days', pg_temp.u('user', 2));
insert into vocab_cards (id, student_id, word, source_kind, reps) values (pg_temp.u('card', 1), pg_temp.u('hs', 4), 'rword1', 'book', 1);
-- Two sides of a Vietnam midnight are two days (one day in UTC); the edge of the window counts; eight days ago does not.
insert into vocab_review_events (student_id, card_id, reviewed_at)
select pg_temp.u('hs', 4), pg_temp.u('card', 1), v.at
  from (select ((now() at time zone 'Asia/Saigon')::date - 3)::timestamp at time zone 'Asia/Saigon' as midnight) d
 cross join lateral (values (d.midnight), (d.midnight + interval '5 minutes'), (d.midnight - interval '1 second'),
                            (now() - interval '7 days'), (now() - interval '8 days')) v (at);
insert into assignments (id, class_id, kind, book_id, new_words, due_at, created_at, assigned_by)
  values (pg_temp.u('as', 6), pg_temp.u('class', 5), 'vocab_book', pg_temp.u('book', 1), 2, now() + interval '2 days', now() - interval '5 days', pg_temp.u('user', 2));
insert into vocab_cards (id, student_id, word, source_kind, reps)
select pg_temp.u('card', hs * 10 + w), pg_temp.u('hs', hs), 'rword' || w, 'book', 1
  from (values (7, 1), (7, 2), (8, 1), (8, 2), (8, 3)) v (hs, w);
insert into vocab_review_events (student_id, card_id, reviewed_at)
select pg_temp.u('hs', hs), pg_temp.u('card', hs * 10 + w), now() - ago
  from (values (7, 1, interval '3 days'), (7, 2, interval '2 days'),
               (8, 1, interval '9 days'), (8, 2, interval '9 days'), (8, 3, interval '1 day')) v (hs, w, ago);
insert into study_sessions (id, student_id, exam_id, parts, total_count, done_count, correct_count, closed_at)
select pg_temp.u('ss', n), pg_temp.u('hs', n), pg_temp.u('exam', 1), array[5], 2, 1, 1, now() from generate_series(9, 10) n;
insert into study_checks (student_id, session_id, exam_id, group_id, part, question_count, correct_count, seconds, checked_at)
select pg_temp.u('hs', n), pg_temp.u('ss', n), pg_temp.u('exam', 1), pg_temp.u('group', 1), 5, 1, 1, 10,
       now() - interval '7 days' - case when n = 10 then interval '1 second' else interval '0' end
  from generate_series(9, 10) n;

create function pg_temp.row_of(p_as integer, p_hs integer) returns text language sql as $f$
  select concat_ws('/', status, coalesce(total_score::text, '-'), coalesce(correct::text, '-'), coalesce(question_count::text, '-'),
                   coalesce(words_learned::text, '-'))
    from public.assignment_progress(pg_temp.u('as', p_as)) where student_id = pg_temp.u('hs', p_hs) $f$;
create function pg_temp.progress(p_hs integer) returns text language sql as $f$
  select concat_ws('/', coalesce(latest_total::text, '-'), coalesce(previous_total::text, '-'), coalesce(target_total::text, '-'),
                   assignments_done, assignments_total, overdue_assignments, active_days_7)
    from public.class_progress(pg_temp.u('class', 1)) where student_id = pg_temp.u('hs', p_hs) $f$;
create function pg_temp.many(p_classes integer[], p_exam integer) returns text language sql as $f$
  select format('select assignment_create_many(%L::uuid[], ''exam'', %L, null, null, now() + interval ''1 day'')',
                (select array_agg(pg_temp.u('class', c)) from unnest(p_classes) c), pg_temp.u('exam', p_exam)) $f$;
create temp table _before as select assignment_id, student_id from public.class_unfinished(array[pg_temp.u('class', 1), pg_temp.u('class', 5)]);
grant select on _before to authenticated;

set local role authenticated;
select pg_temp.act_as(2);
-- Results page: the completing attempt, not the best one.
select pg_temp.want(pg_temp.row_of(1, 1) = 'done/500/2/3/-', 'điểm lấy từ lượt hoàn thành (500), không phải lượt cao nhất (700)', pg_temp.row_of(1, 1));
select pg_temp.want((select attempt_id = pg_temp.u('pa', 2) and completed_at = now() - interval '3 days'
  from assignment_progress(pg_temp.u('as', 1)) where student_id = pg_temp.u('hs', 1)), 'attempt_id và lúc nộp cùng một lượt');
select pg_temp.want(pg_temp.row_of(1, 2) = 'late/300/1/3/-', 'nộp sau hạn: trễ, vẫn có điểm', pg_temp.row_of(1, 2));
select pg_temp.want(pg_temp.row_of(1, 3) = 'overdue/-/-/-/-', 'lượt theo Part không hoàn thành bài giao cả đề', pg_temp.row_of(1, 3));
select pg_temp.want(pg_temp.row_of(2, 3) = 'done/-/1/2/-', 'bài theo Part: chỉ đếm Part được giao, không có tổng điểm', pg_temp.row_of(2, 3));
select pg_temp.want(pg_temp.row_of(2, 1) = 'done/-/1/2/-', 'full test hoàn thành bài theo Part: vẫn chỉ đếm Part 5', pg_temp.row_of(2, 1));
select pg_temp.want(pg_temp.row_of(5, 4) = 'pending/-/-/-/0', 'sổ từ: học trước lúc giao không tính', pg_temp.row_of(5, 4));
select pg_temp.want(pg_temp.row_of(6, 7) = 'done/-/-/-/2', 'sổ từ: đủ số từ mới là xong', pg_temp.row_of(6, 7));
select pg_temp.want(pg_temp.row_of(6, 8) = 'done/-/-/-/1', 'sổ từ: còn ít từ hơn số được giao thì học hết sổ là xong', pg_temp.row_of(6, 8));
select pg_temp.want(pg_temp.row_of(2, 4) = 'pending/-/-/-/-', 'chưa làm, còn hạn: không có điểm', pg_temp.row_of(2, 4));
select pg_temp.want(pg_temp.row_of(3, 1) = 'hidden/-/-/-/-', 'đề ẩn: trạng thái riêng', pg_temp.row_of(3, 1));
select pg_temp.want((assignment_detail(pg_temp.u('as', 3)) -> 'target_hidden') = 'true', 'assignment_detail: báo đề đang ẩn');
select pg_temp.want((select count(*) from assignment_progress(pg_temp.u('as', 1))) = 4, 'kết quả: không có hàng của giáo viên');
select pg_temp.want((select d ->> 'target_id' = pg_temp.u('exam', 1)::text and d ->> 'target_name' = 'Đề hiện' and d -> 'parts' = '[5]'
     and d ->> 'class_id' = pg_temp.u('class', 1)::text and d -> 'class_ended' = 'false' and d -> 'target_hidden' = 'false'
  from assignment_detail(pg_temp.u('as', 2)) d), 'assignment_detail: đủ để điền sẵn form giao lại');
select pg_temp.want((select d ->> 'target_id' = pg_temp.u('book', 1)::text and d -> 'new_words' = '1' from assignment_detail(pg_temp.u('as', 5)) d),
  'assignment_detail: sổ từ');

-- Progress table: latest/previous/target/done/total/overdue/active days.
select pg_temp.want(pg_temp.progress(1) = '700/500/-/2/3/0/2', 'tiến độ HS1: thay đổi điểm so với lượt ngay trước', pg_temp.progress(1));
select pg_temp.want(pg_temp.progress(2) = '300/-/-/2/3/0/1', 'tiến độ HS2: một full test thì không có điểm trước', pg_temp.progress(2));
select pg_temp.want(pg_temp.progress(3) = '-/-/-/1/3/1/1', 'tiến độ HS3', pg_temp.progress(3));
select pg_temp.want(pg_temp.progress(4) = '-/-/-/0/3/1/3', 'tiến độ HS4: ngày học tính theo giờ Việt Nam, tính cả mép 7 ngày', pg_temp.progress(4));
select pg_temp.want((select bool_and(p.assignments_done = (select count(*) from generate_series(1, 5) n
     cross join lateral assignment_progress(pg_temp.u('as', n)) r
     where n in (1, 2, 5) and r.student_id = p.student_id and r.completed_at is not null))
  from class_progress(pg_temp.u('class', 1)) p), 'số bài đã xong khớp trang kết quả của từng bài');

select pg_temp.want((select active_days_7 = 1 and last_activity_at = now() - interval '7 days'
  from class_progress(pg_temp.u('class', 5)) where student_id = pg_temp.u('hs', 9)), 'chỉ còn study_checks (đã Làm lại từ đầu): vẫn có ngày học và lần học gần nhất');
select pg_temp.want((select active_days_7 = 0 and last_activity_at is not null
  from class_progress(pg_temp.u('class', 5)) where student_id = pg_temp.u('hs', 10)), 'quá 7 ngày một giây: 0 ngày học');
select pg_temp.want((select count(*) filter (where active_days_7 = 0) = (class_overview(pg_temp.u('class', 5)) ->> 'inactive')::integer
     and count(*) filter (where active_days_7 = 0) = 1 from class_progress(pg_temp.u('class', 5))), 'số em 0 ngày học khớp "chưa học 7 ngày" ở Tổng quan');

-- Goals.
select pg_temp.want_ok(format('select student_goal_set(%L, %s)', pg_temp.u('hs', 3), v), 'mục tiêu ở mép: ' || v) from unnest(array[10, 990]) v;
select pg_temp.want_ok(format('select student_goal_set(%L, 650)', pg_temp.u('hs', 1)), 'GV A đặt mục tiêu cho em lớp mình');
select pg_temp.want_ok(format('select student_goal_set(%L, 750)', pg_temp.u('hs', 1)), 'đặt lại mục tiêu');
select pg_temp.want(pg_temp.progress(1) = '700/500/750/2/3/0/2', 'mục tiêu hiện ở bảng tiến độ', pg_temp.progress(1));
select pg_temp.want((student_profile_header(pg_temp.u('hs', 1)) -> 'target_total') = '750', 'mục tiêu hiện ở đầu trang chi tiết');
select pg_temp.want_error(format('select student_goal_set(%L, %s)', pg_temp.u('hs', 1), v), 'mục tiêu không hợp lệ: ' || v, '22023')
  from unnest(array[5, 995, 652, 0, -10]) v;
select pg_temp.want_ok(format('select student_goal_set(%L, null)', pg_temp.u('hs', 1)), 'bỏ mục tiêu');
select pg_temp.want((student_profile_header(pg_temp.u('hs', 1)) -> 'target_total') = 'null', 'bỏ rồi thì không còn mục tiêu');
select pg_temp.want_error(format('select student_goal_set(%L, 600)', pg_temp.u('hs', 5)), 'GV A: mục tiêu của em lớp B', '42501');
select pg_temp.want_error('select * from student_goals', 'GV không đọc thẳng student_goals', '42501');
select pg_temp.want_error(format('insert into student_goals (student_id, target_total) values (%L, 600)', pg_temp.u('hs', 1)), 'GV không ghi thẳng student_goals', '42501');

-- Other teachers' assignments, internal functions.
select pg_temp.want_error(format('select assignment_detail(%L)', pg_temp.u('as', 4)), 'GV A: bài giao của lớp B', '42501');
select pg_temp.want_error(format('select * from class_progress(%L)', pg_temp.u('class', 2)), 'GV A: tiến độ lớp B', '42501');
select pg_temp.want_error(format('select student_profile_header(%L)', pg_temp.u('hs', 5)), 'GV A: mục tiêu của em lớp B qua đầu trang', '42501');
select pg_temp.want_error(format('select * from assignment_progress(%L)', pg_temp.u('as', 4)), 'GV A: kết quả của lớp B', '42501');
select pg_temp.want_error(format('select assignment_attempt(%L, %L)', pg_temp.u('as', 1), pg_temp.u('hs', 1)), 'hàm nội bộ assignment_attempt đóng', '42501');
select pg_temp.want_error('select * from students_active_days(array[]::uuid[])', 'hàm nội bộ students_active_days đóng', '42501');

-- Several classes at once: all or nothing.
create function pg_temp.given() returns bigint language sql as
  $f$ select sum(x.n) from (select count(*) as n from assignment_list(pg_temp.u('class', 1), null, 50, 0)
                            union all select count(*) from assignment_list(pg_temp.u('class', 5), null, 50, 0)) x $f$;
select pg_temp.want_error(pg_temp.many(array[1, 5, 2], 1), 'có lớp của GV khác: từ chối', '42501');
select pg_temp.want_error(pg_temp.many(array[1, 5, 3], 1), 'có lớp đã kết thúc: từ chối', '22023');
select pg_temp.want_error(pg_temp.many(array[1, 5], 2), 'đề ẩn: từ chối', '22023');
select pg_temp.want(pg_temp.given() = 5, 'hỏng một lớp thì không lớp nào có bài mới', pg_temp.given()::text);
select pg_temp.want_error('select assignment_create_many(array[]::uuid[], ''exam'', null, null, null, now())', 'không chọn lớp nào', '22023');
select pg_temp.want_error(format('select assignment_create_many(array(select gen_random_uuid() from generate_series(1, %s)), ''exam'', null, null, null, now())', n),
  n || ' lớp', case n when 50 then '42501' else '22023' end) from unnest(array[50, 51]) n;
select pg_temp.want_error('select assignment_create_many(null, ''exam'', null, null, null, now())', 'danh sách lớp NULL', '22023');
select pg_temp.want_error('select assignment_create_many(array[null]::uuid[], ''exam'', null, null, null, now())', 'lớp NULL', '42501');
select pg_temp.want_ok(pg_temp.many(array[1, 5, 5], 1), 'giao hai lớp một lần');
select pg_temp.want(pg_temp.given() = 7, 'mỗi lớp đúng một bài, lớp trùng chỉ giao một lần', pg_temp.given()::text);

select pg_temp.act_as(1);
select pg_temp.want_ok(format('select student_goal_set(%L, 600)', pg_temp.u('hs', 5)), 'admin đặt mục tiêu cho em bất kỳ');
select pg_temp.want((select count(*) from class_progress(pg_temp.u('class', 2))) = 1
  and (select count(*) from assignment_progress(pg_temp.u('as', 4))) = 1, 'admin đọc tiến độ và kết quả của lớp bất kỳ');
select pg_temp.want_error(format('select student_goal_set(%L, 600)', pg_temp.u('hs', 99)), 'admin: học viên không tồn tại', '42501');
select pg_temp.want_error(pg_temp.many(array[1, 99], 1), 'admin: lớp không tồn tại', '42501');
select pg_temp.want_error(format('select assignment_detail(%L)', pg_temp.u('as', 99)), 'admin: bài giao không tồn tại', '42501');
select pg_temp.act_as(4);
select pg_temp.want_error('select * from student_goals', 'học viên không đọc được student_goals', '42501');
select pg_temp.want_error(format('insert into student_goals (student_id, target_total) values (%L, 990)', pg_temp.u('hs', 1)), 'học viên không ghi được student_goals', '42501');
select pg_temp.want_error(format('select student_goal_set(%L, 990)', pg_temp.u('hs', 1)), 'học viên: tự đặt mục tiêu', '42501');
select pg_temp.want_error(format('select student_profile_header(%L)', pg_temp.u('hs', 1)), 'học viên: đọc mục tiêu qua student_profile_header', '42501');
select pg_temp.want_error(format('select assignment_detail(%L)', pg_temp.u('as', 1)), 'học viên: assignment_detail', '42501');
select pg_temp.want_error(format('select * from assignment_progress(%L)', pg_temp.u('as', 1)), 'học viên: assignment_progress', '42501');
select pg_temp.want_error(format('select * from class_progress(%L)', pg_temp.u('class', 1)), 'học viên: class_progress', '42501');
select pg_temp.want_error(pg_temp.many(array[1], 1), 'học viên: assignment_create_many', '42501');
select pg_temp.act_as(5);
select pg_temp.want_error(format('select * from class_progress(%L)', pg_temp.u('class', 4)), 'GV bị khoá: tiến độ lớp mình', '42501');
select pg_temp.want_error(pg_temp.many(array[4], 1), 'GV bị khoá: giao bài lớp mình', '42501');
select pg_temp.want_error(format('select student_goal_set(%L, 600)', pg_temp.u('hs', 1)), 'GV bị khoá: đặt mục tiêu', '42501');
reset role;

-- Both ways: 1, 2, 5 in class 1 (4 students) and 6 in class 5 (4 students); the hidden exam is in neither.
select pg_temp.want(count(*) = 16 and bool_and((b.student_id is not null) = (o.completed_at is null)),
    'class_unfinished khớp assignment_outcome cả hai chiều', count(*)::text)
  from assignments a
  join students s on s.class_id = a.class_id and s.id <> pg_temp.u('hs', 6)
 cross join lateral assignment_outcome(a.id, s.id) o
  left join _before b on b.assignment_id = a.id and b.student_id = s.id
 where a.id in (select pg_temp.u('as', n) from unnest(array[1, 2, 5, 6]) n);
select pg_temp.want(not exists (select 1 from _before where assignment_id = pg_temp.u('as', 3)), 'class_unfinished bỏ qua đề ẩn');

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
  raise notice '  ✓ %/% phép thử tiến độ và kết quả bài giao đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
