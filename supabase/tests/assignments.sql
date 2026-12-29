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

\o /dev/null
create function pg_temp.u(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('assign-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'assign-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5
  from generate_series(1, 5) n;
insert into classes (id, name, teacher_id) values
  (pg_temp.u('class', 1), 'Lớp A', pg_temp.u('user', 2)),
  (pg_temp.u('class', 2), 'Lớp B', pg_temp.u('user', 3)),
  (pg_temp.u('class', 3), 'Lớp GV khoá', pg_temp.u('user', 5));
insert into exams (id, title, created_by, is_disabled) values
  (pg_temp.u('exam', 1), 'Đề hiện', pg_temp.u('user', 1), false),
  (pg_temp.u('exam', 2), 'Đề ẩn', pg_temp.u('user', 1), true);
insert into vocab_books (id, name, is_hidden, word_count) values
  (pg_temp.u('book', 1), '[assign] Sổ 5 từ', false, 5),
  (pg_temp.u('book', 2), '[assign] Sổ ẩn', true, 5),
  (pg_temp.u('book', 3), '[assign] Sổ rỗng', false, 0);
insert into vocab_book_words (book_id, position, word, meaning)
select pg_temp.u('book', 1), n, 'Assignword' || n, 'nghĩa' from generate_series(1, 5) n;
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', case when n = 9 then 2 else 1 end),
       case when n = 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1)
  from generate_series(1, 9) n;
-- The teacher's own practice row must never be listed as a class member.
insert into students (id, full_name, class_id, user_id, created_by)
values (pg_temp.u('hs', 20), 'GV A tự làm', null, pg_temp.u('user', 2), pg_temp.u('user', 1));

create function pg_temp.outcome(p_a integer, p_s integer) returns text language sql as $f$
  select coalesce(extract(epoch from o.completed_at - now())::integer::text, '-') || '/' || coalesce(o.words_learned::text, '-')
    from public.assignment_outcome(pg_temp.u('as', p_a), pg_temp.u('hs', p_s)) o $f$;
create function pg_temp.attempt(p_s integer, p_scope text, p_parts integer[], p_sec integer) returns void language sql as $f$
  insert into practice_attempts (exam_id, student_id, scope, parts, started_at, submitted_at)
  values (pg_temp.u('exam', 1), pg_temp.u('hs', p_s), p_scope, p_parts, now() - interval '30 days', now() + make_interval(secs => p_sec)) $f$;
create function pg_temp.learn(p_s integer, p_word integer, p_sec integer, p_kind text default 'book') returns void
language plpgsql as $f$
declare v_id uuid;
begin
  insert into vocab_cards (student_id, word, meaning, source_kind, reps)
  values (pg_temp.u('hs', p_s), ' ASSIGNWORD' || p_word || ' ', 'x', p_kind, 1)
  on conflict (student_id, lower(btrim(word))) do update set reps = vocab_cards.reps + 1 returning id into v_id;
  insert into vocab_review_events (student_id, card_id, reviewed_at)
  values (pg_temp.u('hs', p_s), v_id, now() + make_interval(secs => p_sec));
end $f$;

-- Times are seconds from now(). Assigned at -1000, due at -100. 1: full exam, 2: Parts 3+4, 3: three new words.
insert into assignments (id, class_id, kind, exam_id, parts, book_id, new_words, due_at, created_at, assigned_by) values
  (pg_temp.u('as', 1), pg_temp.u('class', 1), 'exam', pg_temp.u('exam', 1), null, null, null, now() - interval '100 s', now() - interval '1000 s', pg_temp.u('user', 2)),
  (pg_temp.u('as', 2), pg_temp.u('class', 1), 'exam', pg_temp.u('exam', 1), '{3,4}', null, null, now() - interval '100 s', now() - interval '1000 s', pg_temp.u('user', 2)),
  (pg_temp.u('as', 3), pg_temp.u('class', 1), 'vocab_book', null, null, pg_temp.u('book', 1), 3, now() - interval '100 s', now() - interval '1000 s', pg_temp.u('user', 2));

select pg_temp.want(pg_temp.outcome(1, 1) = '-/-', 'chưa nộp gì: chưa xong');
select pg_temp.attempt(1, 'full', null, -1001);
select pg_temp.want(pg_temp.outcome(1, 1) = '-/-', 'nộp TRƯỚC lúc giao: không tính');
insert into practice_attempts (exam_id, student_id, scope, started_at) values (pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', now());
select pg_temp.want(pg_temp.outcome(1, 1) = '-/-', 'lượt đang dở: không tính');
select pg_temp.attempt(1, 'full', null, -1000);
select pg_temp.want(pg_temp.outcome(1, 1) = '-1000/-', 'nộp đúng thời điểm giao: tính');
select pg_temp.want(pg_temp.outcome(2, 1) = '-1000/-', 'Thi thử cả đề phủ mọi Part');

select pg_temp.attempt(2, 'part', '{3}', -500);
select pg_temp.attempt(2, 'part', '{4}', -400);
select pg_temp.want(pg_temp.outcome(2, 2) = '-/-', 'hai lượt rời KHÔNG cộng lại để phủ Part');
select pg_temp.attempt(2, 'part', '{2,3,4}', -100);
select pg_temp.want(pg_temp.outcome(2, 2) = '-100/-', 'lượt rộng hơn: tính', pg_temp.outcome(2, 2));
select pg_temp.want(pg_temp.outcome(1, 2) = '-/-', 'giao cả đề: lượt theo Part không tính');
select pg_temp.attempt(2, 'part', '{3,4}', -50);
select pg_temp.want(pg_temp.outcome(2, 2) = '-100/-', 'nộp lại sau: giữ lần hoàn thành ĐẦU');
select pg_temp.attempt(3, 'part', '{3,4}', -99);
select pg_temp.attempt(4, 'part', '{1,2,3,4,5,6,7}', -200);
select pg_temp.want(pg_temp.outcome(1, 4) = '-/-', 'giao cả đề: đủ 7 Part nhưng scope part vẫn không tính');
insert into study_sessions (student_id, exam_id, parts, total_count, done_count, correct_count)
values (pg_temp.u('hs', 5), pg_temp.u('exam', 1), '{3,4}', 69, 69, 69);
select pg_temp.want(pg_temp.outcome(2, 5) = '-/-', 'Luyện tập không tính');

select pg_temp.learn(1, 1, -2000), pg_temp.learn(1, 1, -900), pg_temp.learn(1, 2, -800), pg_temp.learn(1, 3, -700, 'manual');
select pg_temp.want(pg_temp.outcome(3, 1) = '-/2', 'từ đã học từ trước, ôn lại sau khi giao: không tính', pg_temp.outcome(3, 1));
select pg_temp.learn(1, 4, -600);
select pg_temp.want(pg_temp.outcome(3, 1) = '-600/3', 'đủ N: thời điểm của từ thứ N; từ tự thêm tính theo chữ', pg_temp.outcome(3, 1));
select pg_temp.learn(1, 5, -50);
select pg_temp.want(pg_temp.outcome(3, 1) = '-600/3', 'học thêm quá N: giữ nguyên thời điểm và không vượt N', pg_temp.outcome(3, 1));
select pg_temp.learn(2, n, -5000 - n) from generate_series(1, 4) n;
select pg_temp.want(pg_temp.outcome(3, 2) = '-/0', 'còn 1 từ chưa học: chưa xong');
select pg_temp.learn(2, 5, -300);
select pg_temp.want(pg_temp.outcome(3, 2) = '-300/1', 'sổ còn ít hơn N từ chưa học: học hết là xong', pg_temp.outcome(3, 2));
select pg_temp.learn(3, n, -5000) from generate_series(1, 5) n;
select pg_temp.want(pg_temp.outcome(3, 3) = '-1000/0', 'đã học hết sổ từ trước: xong ngay lúc giao', pg_temp.outcome(3, 3));
insert into vocab_cards (student_id, word, meaning, source_kind, reps) values (pg_temp.u('hs', 4), 'assignword1', 'x', 'manual', 0);
select pg_temp.want(pg_temp.outcome(3, 4) = '-/0', 'thẻ chưa ôn lần nào: chưa học');

set local role authenticated;
select pg_temp.act_as(2);
create temp table _p as select * from public.assignment_progress(pg_temp.u('as', 2));
select pg_temp.want((select string_agg(status, ',' order by full_name) from _p) =
  'done,done,late,done,overdue,overdue,overdue,overdue', 'trạng thái từng em: nộp đúng giây hạn là đúng hạn, trễ một giây là trễ',
  (select string_agg(status, ',' order by full_name) from _p));
select pg_temp.want((select format('%s/%s/%s/%s', student_count, done_count, late_count, total)
  from public.assignment_list(pg_temp.u('class', 1), null, 20, 0) where id = pg_temp.u('as', 2)) = '8/3/1/3', 'danh sách: 8 em, 3 đúng hạn, 1 trễ, 3 bài giao');
select pg_temp.want((select count(*) from public.assignment_list(pg_temp.u('class', 1), 'open', 20, 0)) = 0
  and (select count(*) from public.assignment_list(pg_temp.u('class', 1), 'closed', 20, 0)) = 3, 'lọc theo hạn');
select pg_temp.want((select count(*) || '/' || max(total) from public.assignment_list(pg_temp.u('class', 1), null, 1, 1)) = '1/3', 'phân trang giữ tổng');
select pg_temp.want((select count(*) from public.assignment_options() where id in (pg_temp.u('exam', 2), pg_temp.u('book', 2), pg_temp.u('book', 3))) = 0
  and (select count(*) from public.assignment_options() where id in (pg_temp.u('exam', 1), pg_temp.u('book', 1))) = 2, 'danh sách chọn: bỏ đề ẩn, sổ ẩn, sổ rỗng');

create function pg_temp.make(p_class integer, p_kind text, p_target uuid, p_parts integer[], p_n integer, p_due text) returns text language sql as
  $f$ select format('select public.assignment_create(%L, %L, %L, %L, %L, %s)', pg_temp.u('class', p_class), p_kind, p_target, p_parts, p_n, p_due) $f$;
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 2), null, null, $$now() + interval '1 day'$$), 'không giao được đề ẩn', '22023');
select pg_temp.want_error(pg_temp.make(1, 'vocab_book', pg_temp.u('book', 2), null, 1, $$now() + interval '1 day'$$), 'không giao được sổ ẩn', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), null, null, 'now()'), 'hạn phải ở tương lai', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), null, null, 'null'), 'thiếu hạn', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), null, null, $$'infinity'$$), 'hạn vô cực', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), '{8}', null, $$now() + interval '1 day'$$), 'Part ngoài 1-7', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), '{}', null, $$now() + interval '1 day'$$), 'mảng Part rỗng', '22023');
select pg_temp.want_error(pg_temp.make(1, 'exam', pg_temp.u('exam', 1), '{1,null}', null, $$now() + interval '1 day'$$), 'Part null', '22023');
select pg_temp.want_error(pg_temp.make(1, 'vocab_book', pg_temp.u('book', 1), null, 6, $$now() + interval '1 day'$$), 'nhiều từ hơn sổ có', '22023');
select pg_temp.want_error(pg_temp.make(1, 'vocab_book', pg_temp.u('book', 1), null, 0, $$now() + interval '1 day'$$), 'số từ bằng 0', '22023');
select pg_temp.want_error(pg_temp.make(1, 'khac', pg_temp.u('exam', 1), null, null, $$now() + interval '1 day'$$), 'loại lạ', '22023');

create temp table _new as
  select public.assignment_create(pg_temp.u('class', 1), 'exam', pg_temp.u('exam', 1), '{7,5,5}', null, now() + interval '1 day') as id;
select pg_temp.want((select parts = '{5,7}' and due_at > now() from public.assignment_list(pg_temp.u('class', 1), 'open', 20, 0)), 'giao mới: Part được sắp và bỏ trùng');
select pg_temp.want_error(format('select public.assignment_set_due(%L, now())', (select id from _new)), 'sửa hạn về trước hoặc bằng lúc giao', '22023');
select public.assignment_set_due((select id from _new), now() + interval '1 second');
select pg_temp.want((select due_at = now() + interval '1 second' from public.assignment_list(pg_temp.u('class', 1), 'open', 20, 0)), 'sửa hạn được');

create function pg_temp.want_denied(p_who text, p_class integer, p_assignment uuid) returns void language sql as $f$
  select pg_temp.want_error(pg_temp.make(p_class, 'exam', pg_temp.u('exam', 1), null, null, $$now() + interval '1 day'$$), p_who || ': assignment_create → 42501', '42501');
  select pg_temp.want_error(format('select * from public.assignment_list(%L, null, 20, 0)', pg_temp.u('class', p_class)), p_who || ': assignment_list → 42501', '42501');
  select pg_temp.want_error('select * from public.assignment_list(null, null, 20, 0)', p_who || ': assignment_list mọi lớp → 42501', '42501');
  select pg_temp.want_error(format('select * from public.assignment_progress(%L)', p_assignment), p_who || ': assignment_progress → 42501', '42501');
  select pg_temp.want_error(format('select public.assignment_set_due(%L, null)', p_assignment), p_who || ': assignment_set_due → 42501', '42501');
  select pg_temp.want_error(format('select public.assignment_delete(%L)', p_assignment), p_who || ': assignment_delete → 42501', '42501');
$f$;
select pg_temp.act_as(3);
select pg_temp.want_denied('GV B với bài của A', 1, pg_temp.u('as', 1));
select pg_temp.want_denied('GV B, id không tồn tại', 99, pg_temp.u('as', 99));
select pg_temp.act_as(4);
select pg_temp.want_denied('học viên', 1, pg_temp.u('as', 1));
select pg_temp.want_error('select * from public.assignment_options()', 'học viên: assignment_options → 42501', '42501');
select pg_temp.act_as(5);
select pg_temp.want_denied('GV bị vô hiệu', 3, pg_temp.u('as', 1));
select pg_temp.want_error('select * from public.assignment_options()', 'GV bị vô hiệu: assignment_options → 42501', '42501');
select pg_temp.want_error('select * from public.assignments', 'authenticated không đọc thẳng bảng', '42501');
select pg_temp.want_error(format('select * from public.student_assignments(%L)', pg_temp.u('hs', 1)), 'student_assignments: authenticated không gọi được', '42501');
select pg_temp.want_error(format('select * from public.assignment_outcome(%L, %L)', pg_temp.u('as', 1), pg_temp.u('hs', 1)), 'assignment_outcome: authenticated không gọi được', '42501');

select pg_temp.act_as(1);
select pg_temp.want((select count(*) >= 4 from public.assignment_list(null, null, 50, 0)), 'admin xem được mọi lớp');
select pg_temp.want_error(format('select * from public.assignment_progress(%L)', pg_temp.u('as', 99)), 'admin, bài không tồn tại → 42501', '42501');
select pg_temp.want_error(pg_temp.make(99, 'exam', pg_temp.u('exam', 1), null, null, $$now() + interval '1 day'$$), 'admin, lớp không tồn tại → 42501', '42501');
select public.assignment_create(pg_temp.u('class', 2), 'vocab_book', pg_temp.u('book', 1), null, 5, now() + interval '2 days');

set local role anon;
select pg_temp.want_error('select * from public.assignment_options()', 'anon: assignment_options → 42501', '42501');

set local role service_role;
create function pg_temp.mine(p_s integer) returns text language sql as $f$
  select coalesce(string_agg(status || ':' || coalesce(words_learned::text, '-'), ',' order by ord), 'none')
    from public.student_assignments(pg_temp.u('hs', p_s)) with ordinality
         as t(id, kind, target_id, target_name, parts, new_words, words_learned, due_at, completed_at, status, ord) $f$;
select pg_temp.want(pg_temp.mine(5) = 'overdue:-,overdue:-,overdue:0,pending:-'
  or pg_temp.mine(5) ~ '^(overdue:(-|0),){3}pending:-$', 'học viên: bài quá hạn trước, bài còn hạn sau', pg_temp.mine(5));
select pg_temp.want(pg_temp.mine(1) ~ '^pending:-,(done:(-|3),?){3}$', 'học viên: bài đã xong xếp cuối', pg_temp.mine(1));
select pg_temp.want(pg_temp.mine(9) = 'pending:0', 'chỉ thấy bài của lớp mình', pg_temp.mine(9));
select pg_temp.want(pg_temp.mine(20) = 'none', 'GV tự làm bài: không có bài giao');
reset role;
update students set class_id = pg_temp.u('class', 2) where id = pg_temp.u('hs', 5);
select pg_temp.want(pg_temp.mine(5) = 'pending:0', 'chuyển lớp: thấy bài của lớp mới, hết bài lớp cũ', pg_temp.mine(5));
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want((select count(*) from public.assignment_progress(pg_temp.u('as', 1))) = 7, 'em rời lớp không còn trong danh sách theo dõi');
reset role;

insert into assignments (id, class_id, kind, exam_id, due_at, created_at) values
  (pg_temp.u('as', 10), pg_temp.u('class', 2), 'exam', pg_temp.u('exam', 1), now() - interval '8 days', now() - interval '20 days');
select pg_temp.attempt(9, 'full', null, -8 * 86400);
select pg_temp.want(pg_temp.mine(9) = 'pending:0', 'bài xong quá 7 ngày: không hiện nữa', pg_temp.mine(9));
update exams set is_disabled = true where id = pg_temp.u('exam', 1);
select pg_temp.want(pg_temp.mine(1) = 'done:3', 'đề bị ẩn: học viên không thấy bài đó', pg_temp.mine(1));
set local role authenticated;
select pg_temp.want((select string_agg(distinct status, ',' order by status) from public.assignment_progress(pg_temp.u('as', 1))) = 'done,hidden',
  'đề bị ẩn: em chưa làm có trạng thái hidden, em đã xong giữ nguyên');
select public.assignment_delete((select id from _new));
select pg_temp.want_error(format('select public.assignment_delete(%L)', (select id from _new)), 'xoá lần hai → 42501', '42501');
reset role;
select pg_temp.want((select count(*) > 0 from practice_attempts where exam_id = pg_temp.u('exam', 1)), 'xoá bài giao: lượt làm còn nguyên');
update vocab_books set is_hidden = true where id = pg_temp.u('book', 1);
select pg_temp.want(pg_temp.mine(1) = 'none' and pg_temp.mine(5) = 'none', 'sổ đã giao rồi mới ẩn: học viên không thấy bài đó', pg_temp.mine(1) || ' | ' || pg_temp.mine(5));
set local role authenticated;
select pg_temp.want((select target_hidden from public.assignment_list(pg_temp.u('class', 1), null, 20, 0) where id = pg_temp.u('as', 3)), 'sổ đã giao rồi mới ẩn: danh sách của giáo viên có nhãn đang ẩn');
select pg_temp.want((select bool_or(status = 'hidden') and bool_or(status in ('done', 'late')) from public.assignment_progress(pg_temp.u('as', 3))),
  'sổ đã giao rồi mới ẩn: em chưa làm có trạng thái hidden, em đã xong giữ nguyên');
reset role;
select pg_temp.want_error(format('delete from exams where id = %L', pg_temp.u('exam', 1)), 'FK chặn xoá đề đang giao', '23');
select pg_temp.want_error(format('delete from vocab_books where id = %L', pg_temp.u('book', 1)), 'FK chặn xoá sổ đang giao', '23');
delete from classes where id = pg_temp.u('class', 3);
select pg_temp.want_error(format('insert into assignments (class_id, kind, exam_id, book_id, new_words, due_at) values (%L, ''exam'', %L, %L, 1, now() + interval ''1 day'')',
  pg_temp.u('class', 1), pg_temp.u('exam', 1), pg_temp.u('book', 1)), 'CHECK: không vừa đề vừa sổ', '23514');
select pg_temp.want((select relrowsecurity from pg_class where oid = 'public.assignments'::regclass)
  and not exists (select 1 from pg_policy where polrelid = 'public.assignments'::regclass), 'RLS bật, không policy nào');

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
  raise notice '  ✓ %/% phép thử giao bài đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
