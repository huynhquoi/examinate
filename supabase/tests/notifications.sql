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
  $f$ select md5('notify-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;

-- 1 admin, 2 teacher A, 3 teacher B, 4-6 students of class 1, 7 student of class 2, 8 disabled student, 9 disabled teacher.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'notify-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 9) n;
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n),
       (array['admin', 'teacher', 'teacher', 'student', 'student', 'student', 'student', 'student', 'teacher'])[n], n in (8, 9)
  from generate_series(1, 9) n;
insert into classes (id, name, teacher_id) values
  (pg_temp.u('class', 1), 'Lớp A', pg_temp.u('user', 2)),
  (pg_temp.u('class', 2), 'Lớp B', pg_temp.u('user', 3)),
  (pg_temp.u('class', 3), 'Lớp GV khoá', pg_temp.u('user', 9));
insert into exams (id, title, created_by, is_disabled)
select pg_temp.u('exam', n), 'Đề ' || n, pg_temp.u('user', 1), false from generate_series(1, 2) n;
insert into vocab_books (id, name, is_hidden, word_count) values (pg_temp.u('book', 1), '[notify] Sổ', false, 3);
insert into vocab_book_words (book_id, position, word, meaning)
select pg_temp.u('book', 1), n, 'Notifyword' || n, 'nghĩa' from generate_series(1, 3) n;
-- hs 10 has no account.
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', case when n = 7 then 2 else 1 end),
       case when n < 9 then pg_temp.u('user', n) end, pg_temp.u('user', 1)
  from unnest(array[4, 5, 6, 7, 8, 10]) n;

create function pg_temp.assign(p_n integer, p_class integer, p_created interval, p_due interval, p_exam integer default 1) returns void
language sql as $f$
  insert into assignments (id, class_id, kind, exam_id, book_id, new_words, due_at, created_at, due_set_at)
  values (pg_temp.u('as', p_n), pg_temp.u('class', p_class), case when p_exam is null then 'vocab_book' else 'exam' end,
          case when p_exam is not null then pg_temp.u('exam', p_exam) end,
          case when p_exam is null then pg_temp.u('book', 1) end, case when p_exam is null then 1 end,
          now() + p_due, now() + p_created, now() + p_created) $f$;
create function pg_temp.attempt(p_s integer, p_at interval, p_exam integer default 1) returns void language sql as $f$
  insert into practice_attempts (exam_id, student_id, scope, started_at, submitted_at)
  values (pg_temp.u('exam', p_exam), pg_temp.u('hs', p_s), 'full', now() - interval '30 days', now() + p_at) $f$;
-- Who holds a row of this kind for this assignment, as user numbers.
create function pg_temp.holders(p_a uuid, p_kind text) returns text language sql as $f$
  select coalesce(string_agg(x.n::text, ',' order by x.n), '-')
    from notifications t join generate_series(1, 9) x(n) on pg_temp.u('user', x.n) = t.user_id
   where t.assignment_id = p_a and t.kind = p_kind $f$;
create function pg_temp.counts(p_a integer, p_kind text) returns text language sql as $f$
  select coalesce(string_agg(t.done_count || '/' || t.total_count || case when t.read_at is null then '' else ' đã đọc' end, ';'), '-')
    from notifications t where t.assignment_id = pg_temp.u('as', p_a) and t.kind = p_kind $f$;
create function pg_temp.seen(p_user integer, p_a uuid) returns text language plpgsql as $f$
begin
  perform pg_temp.act_as(p_user);
  return (select coalesce(string_agg(l.kind, ',' order by l.kind), '-') from public.notification_list(50) l where l.assignment_id = p_a);
end $f$;
create function pg_temp.unread(p_user integer) returns integer language plpgsql as $f$
begin
  perform pg_temp.act_as(p_user);
  return public.notification_unread_count();
end $f$;
create temp table _made (n integer primary key, id uuid);
grant select on _made to authenticated;
create function pg_temp.made(p_n integer) returns uuid language sql as $f$ select id from _made where n = p_n $f$;

-- Giao bài
select pg_temp.act_as(2);
insert into _made values (1, assignment_create(pg_temp.u('class', 1), 'exam', pg_temp.u('exam', 1), '{3,4}', null, now() + interval '3 days'));
select pg_temp.want(pg_temp.holders(pg_temp.made(1), 'assigned') = '4,5,6',
  'giao bài: đúng học viên đang bật của lớp (không em bị khoá, không em chưa có tài khoản, không GV)', pg_temp.holders(pg_temp.made(1), 'assigned'));
select pg_temp.want(pg_temp.seen(4, pg_temp.made(1)) = 'assigned', 'học viên thấy bài mới giao');
select pg_temp.want(pg_temp.unread(4) = 1, 'số chưa đọc của học viên = 1');
select pg_temp.want(pg_temp.unread(7) = 0 and pg_temp.unread(2) = 0, 'học viên lớp khác và giáo viên không nhận');
select pg_temp.act_as(4);
select pg_temp.want(exists (select 1 from notification_list() l
   where l.class_name = 'Lớp A' and l.target_kind = 'exam' and l.target_id = pg_temp.u('exam', 1) and l.target_name = 'Đề 1'
     and l.parts = '{3,4}' and l.due_at = now() + interval '3 days' and l.read_at is null and l.done_count is null),
  'danh sách trả đủ lớp, đề, Part, hạn');

select pg_temp.act_as(1);
select assignment_create_many(array[pg_temp.u('class', 1), pg_temp.u('class', 2)], 'vocab_book', pg_temp.u('book', 1), null, 2, now() + interval '3 days');
select pg_temp.want(pg_temp.unread(4) = 2 and pg_temp.unread(7) = 1, 'giao nhiều lớp: mỗi lớp nhận thông báo của lớp mình');

-- Đổi hạn
select pg_temp.act_as(2);
select assignment_set_due(pg_temp.made(1), now() + interval '3 days');
select pg_temp.want(pg_temp.holders(pg_temp.made(1), 'due_changed') = '-', 'lưu lại đúng hạn cũ: không báo gì');
select pg_temp.attempt(5, '1 second');
select assignment_set_due(pg_temp.made(1), now() + interval '4 days');
select pg_temp.want(pg_temp.holders(pg_temp.made(1), 'due_changed') = '4,6', 'đổi hạn: chỉ báo em chưa làm xong', pg_temp.holders(pg_temp.made(1), 'due_changed'));
select pg_temp.act_as(4);
select notification_mark_read();
select pg_temp.want(pg_temp.unread(4) = 0 and pg_temp.unread(6) = 3, 'đọc tất cả: chỉ của mình');
select pg_temp.act_as(2);
select assignment_set_due(pg_temp.made(1), now() + interval '5 days');
select pg_temp.want((select count(*) from notifications where assignment_id = pg_temp.made(1) and kind = 'due_changed') = 2
  and pg_temp.unread(4) = 1, 'đổi hạn lần nữa: vẫn một dòng mỗi em, thành chưa đọc lại');
select pg_temp.act_as(3);
select pg_temp.want_error(format('select assignment_set_due(%L, now() + interval ''6 days'')', pg_temp.made(1)), 'giáo viên lớp khác không đổi được hạn', '42501');

-- Đọc từng dòng, phân trang
select pg_temp.act_as(6);
select notification_mark_read(array(select id from notifications where user_id = pg_temp.u('user', 4) or (user_id = pg_temp.u('user', 6) and kind = 'due_changed')));
select pg_temp.want(pg_temp.unread(4) = 1 and pg_temp.unread(6) = 2, 'đánh dấu bằng id: không đụng dòng của người khác');
select pg_temp.act_as(6);
select pg_temp.want((select array_agg(x.id order by x.created_at desc) from (
    select * from notification_list(2) union all
    select * from notification_list(2, (select min(created_at) from notification_list(2)))) x)
  = (select array_agg(l.id order by l.created_at desc) from notification_list() l) and (select count(*) from notification_list()) = 3,
  'phân trang: nối hai trang ra đúng danh sách, không sót không trùng');
select pg_temp.want((select count(*) from notification_list(0)) = 1 and (select count(*) from notification_list(null)) = 3, 'giới hạn sai bị kẹp');

-- Quét: nhắc hạn, hết hạn, đã nộp
delete from practice_attempts where student_id = pg_temp.u('hs', 5);
select pg_temp.assign(1, 1, '-5 days', '20 hours'), pg_temp.assign(2, 1, '-1 hour', '20 hours'), pg_temp.assign(3, 1, '-5 days', '30 hours'),
       pg_temp.assign(4, 1, '-5 days', '-1 hour'), pg_temp.assign(5, 1, '-60 days', '-25 hours'), pg_temp.assign(6, 3, '-5 days', '-1 hour');
select pg_temp.attempt(4, '-2 days');
select notification_scan();
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 1), 'due_soon') = '5,6', 'sắp hết hạn: chỉ em chưa xong và đang bật', pg_temp.holders(pg_temp.u('as', 1), 'due_soon'));
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 2), 'due_soon') = '-', 'hạn đặt sát dưới 24 giờ: không nhắc thêm');
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 3), 'due_soon') = '-', 'còn hơn 24 giờ: chưa nhắc');
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 4), 'closed') = '2' and pg_temp.counts(4, 'closed') = '1/5', 'hết hạn: báo giáo viên kèm số đã xong', pg_temp.counts(4, 'closed'));
select pg_temp.want(not exists (select 1 from notifications where assignment_id = pg_temp.u('as', 5)), 'lần quét đầu không dội thông báo của bài hết hạn từ lâu');
select pg_temp.want(not exists (select 1 from notifications where assignment_id = pg_temp.u('as', 6)), 'giáo viên bị khoá và lớp rỗng: không ghi gì');
select pg_temp.want(pg_temp.counts(1, 'submitted') = '-', 'bài nộp từ hơn 24 giờ trước: không báo muộn');
create temp table _snap as select * from notifications;
select notification_scan();
select pg_temp.want(not exists (select * from notifications except select * from _snap) and not exists (select * from _snap except select * from notifications),
  'quét hai lần liền: không thêm, không đổi dòng nào');

select pg_temp.attempt(5, '-1 hour');
select notification_scan();
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 1), 'submitted') = '2' and pg_temp.counts(1, 'submitted') = '2/5', 'có em nộp: báo giáo viên số đã xong', pg_temp.counts(1, 'submitted'));
select pg_temp.want(pg_temp.counts(4, 'submitted') = '2/5' and pg_temp.counts(4, 'closed') = '1/5', 'nộp trễ sau khi hết hạn: vẫn báo đã nộp, dòng hết hạn giữ nguyên');
select pg_temp.want(pg_temp.seen(2, pg_temp.u('as', 4)) = 'closed,submitted' and pg_temp.seen(1, pg_temp.u('as', 4)) = '-' and pg_temp.seen(3, pg_temp.u('as', 4)) = '-',
  'chỉ giáo viên của lớp thấy, admin và giáo viên khác thì không');
select pg_temp.act_as(2);
select notification_mark_read();
select pg_temp.attempt(6, '-30 minutes');
select notification_scan();
select pg_temp.want(pg_temp.counts(1, 'submitted') = '3/5', 'thêm em nộp: gộp vào một dòng, thành chưa đọc', pg_temp.counts(1, 'submitted'));

-- Em đã xong rời lớp, em khác xong: số không tăng nhưng vẫn phải báo.
select pg_temp.act_as(2);
select notification_mark_read();
update notifications set created_at = now() - interval '20 minutes' where assignment_id = pg_temp.u('as', 1) and kind = 'submitted';
update students set class_id = pg_temp.u('class', 2) where id = pg_temp.u('hs', 4);
select notification_scan();
select pg_temp.want(pg_temp.counts(1, 'submitted') = '3/5 đã đọc', 'chỉ có em rời lớp: không báo lại', pg_temp.counts(1, 'submitted'));
select pg_temp.attempt(10, '-10 minutes');
select notification_scan();
select pg_temp.want(pg_temp.counts(1, 'submitted') = '3/4', 'em khác vừa xong: báo dù tổng số không tăng', pg_temp.counts(1, 'submitted'));
select pg_temp.want(pg_temp.seen(4, pg_temp.made(1)) = '-', 'học viên chuyển lớp: hết thấy thông báo lớp cũ');

-- Đã xong thì lời nhắc biến mất, cả sau khi quá hạn.
select pg_temp.want(pg_temp.seen(6, pg_temp.u('as', 1)) = '-' and pg_temp.holders(pg_temp.u('as', 1), 'due_soon') like '%6%',
  'em đã xong sau khi được nhắc: không còn thấy lời nhắc', pg_temp.seen(6, pg_temp.u('as', 1)));

-- Sổ từ
select pg_temp.assign(7, 2, '-5 days', '3 days', null);
insert into vocab_cards (id, student_id, word, meaning, source_kind, reps) values (pg_temp.u('card', 1), pg_temp.u('hs', 7), 'notifyword1', 'x', 'book', 1);
insert into vocab_review_events (student_id, card_id, reviewed_at) values (pg_temp.u('hs', 7), pg_temp.u('card', 1), now() - interval '1 hour');
select notification_scan();
select pg_temp.want(pg_temp.counts(7, 'submitted') = '1/2' and pg_temp.holders(pg_temp.u('as', 7), 'submitted') = '3', 'bài sổ từ: học đủ từ thì báo giáo viên', pg_temp.counts(7, 'submitted'));

-- as 8 was finished long ago, as 9 asks for more new words than were left, as 10 is still unfinished.
insert into vocab_cards (id, student_id, word, meaning, source_kind, reps)
select pg_temp.u('card', n), pg_temp.u('hs', 7), 'notifyword' || n, 'x', 'book', 1 from generate_series(2, 3) n;
insert into vocab_review_events (student_id, card_id, reviewed_at) values
  (pg_temp.u('hs', 7), pg_temp.u('card', 2), now() - interval '10 days'), (pg_temp.u('hs', 7), pg_temp.u('card', 2), now() - interval '2 hours');
select pg_temp.assign(8, 2, '-20 days', '-9 days', null), pg_temp.assign(9, 2, '-6 days', '3 days', null), pg_temp.assign(10, 2, '-4 days', '3 days', null);
update assignments set new_words = 3 where id in (pg_temp.u('as', 9), pg_temp.u('as', 10));
update vocab_cards set reps = 0 where id = pg_temp.u('card', 3);
select notification_scan();
select pg_temp.want(pg_temp.counts(8, 'submitted') = '-', 'bài sổ từ xong từ lâu: ôn lại hôm nay không báo', pg_temp.counts(8, 'submitted'));
select pg_temp.want(pg_temp.counts(9, 'submitted') = '-' and pg_temp.counts(10, 'submitted') = '-', 'chưa học hết sổ: chưa báo');
update vocab_cards set reps = 1 where id = pg_temp.u('card', 3);
insert into vocab_review_events (student_id, card_id, reviewed_at) values (pg_temp.u('hs', 7), pg_temp.u('card', 3), now() - interval '30 minutes');
select notification_scan();
select pg_temp.want(pg_temp.counts(9, 'submitted') = '1/2' and pg_temp.counts(10, 'submitted') = '1/2' and pg_temp.counts(8, 'submitted') = '-',
  'học hết sổ dù chưa đủ số từ mới: báo giáo viên', pg_temp.counts(9, 'submitted'));

-- Đổi hạn làm lời nhắc cũ hết đúng
delete from practice_attempts where student_id = pg_temp.u('hs', 5);
select pg_temp.want(pg_temp.seen(5, pg_temp.u('as', 1)) = 'due_soon', 'học viên chưa xong thấy lời nhắc sắp hết hạn', pg_temp.seen(5, pg_temp.u('as', 1)));
select pg_temp.act_as(2);
select assignment_set_due(pg_temp.u('as', 1), now() + interval '10 days');
select pg_temp.want(pg_temp.seen(5, pg_temp.u('as', 1)) = 'due_changed', 'dời hạn: lời nhắc theo hạn cũ biến mất', pg_temp.seen(5, pg_temp.u('as', 1)));
update assignments set due_at = now() + interval '5 hours', due_set_at = now() - interval '2 days' where id = pg_temp.u('as', 1);
select notification_scan();
select pg_temp.want(pg_temp.seen(5, pg_temp.u('as', 1)) = 'due_changed,due_soon', 'tới gần hạn mới: nhắc lại một lần', pg_temp.seen(5, pg_temp.u('as', 1)));

-- Ẩn đề, đổi giáo viên, xoá bài, dọn cũ
update exams set is_disabled = true where id = pg_temp.u('exam', 1);
select pg_temp.act_as(5);
select notification_mark_read();
select pg_temp.want(not exists (select 1 from notifications where assignment_id = pg_temp.u('as', 1) and user_id = pg_temp.u('user', 5) and read_at is not null),
  'đọc tất cả lúc đề ẩn: dòng không thấy vẫn chưa đọc');
select pg_temp.act_as(2);
select assignment_set_due(pg_temp.u('as', 3), now() + interval '2 days');
select pg_temp.want(pg_temp.holders(pg_temp.u('as', 3), 'due_changed') = '5' and pg_temp.seen(5, pg_temp.u('as', 3)) = '-', 'đổi hạn lúc đề ẩn: ghi sẵn, chưa hiện', pg_temp.holders(pg_temp.u('as', 3), 'due_changed'));
select pg_temp.want(pg_temp.seen(5, pg_temp.u('as', 1)) = '-' and pg_temp.seen(2, pg_temp.u('as', 4)) = '-', 'đề bị ẩn: thông báo biến mất với cả hai phía');
update assignments set due_at = now() - interval '1 minute' where id = pg_temp.u('as', 3);
select notification_scan();
select pg_temp.want(pg_temp.counts(3, 'closed') = '-', 'đề bị ẩn: quét bỏ qua');
update exams set is_disabled = false where id = pg_temp.u('exam', 1);
select pg_temp.want(pg_temp.seen(5, pg_temp.u('as', 3)) = 'due_changed', 'đề hiện lại: học viên thấy hạn mới', pg_temp.seen(5, pg_temp.u('as', 3)));
update classes set teacher_id = pg_temp.u('user', 3) where id = pg_temp.u('class', 1);
select pg_temp.want(pg_temp.seen(2, pg_temp.u('as', 4)) = '-', 'đổi giáo viên: giáo viên cũ hết thấy');
select notification_scan();
select pg_temp.want(pg_temp.seen(3, pg_temp.u('as', 3)) like '%closed%', 'giáo viên mới nhận thông báo từ đây', pg_temp.seen(3, pg_temp.u('as', 3)));
select pg_temp.act_as(3);
select assignment_delete(pg_temp.u('as', 1));
select pg_temp.want(not exists (select 1 from notifications where assignment_id = pg_temp.u('as', 1)), 'xoá bài giao: xoá luôn thông báo');
update notifications set created_at = now() - interval '61 days' where assignment_id = pg_temp.made(1) and user_id = pg_temp.u('user', 6) and kind = 'assigned';
update notifications set created_at = now() - interval '59 days' where assignment_id = pg_temp.made(1) and user_id = pg_temp.u('user', 5) and kind = 'assigned';
select notification_scan();
select pg_temp.want(pg_temp.holders(pg_temp.made(1), 'assigned') = '4,5', 'quá 60 ngày thì dọn, 59 ngày thì giữ', pg_temp.holders(pg_temp.made(1), 'assigned'));

-- Em vào lớp sau lúc giao, admin dạy lớp, xoá lớp
insert into classes (id, name, teacher_id) values (pg_temp.u('class', 4), 'Lớp admin', pg_temp.u('user', 1));
select pg_temp.assign(11, 4, '-3 days', '5 hours', 2);
update students set class_id = pg_temp.u('class', 4) where id = pg_temp.u('hs', 6);
select notification_scan();
select pg_temp.want(pg_temp.seen(6, pg_temp.u('as', 11)) = 'due_soon', 'em vào lớp sau lúc giao vẫn được nhắc hạn', pg_temp.seen(6, pg_temp.u('as', 11)));
select pg_temp.attempt(6, '-1 minute', 2);
select notification_scan();
select pg_temp.want(pg_temp.seen(1, pg_temp.u('as', 11)) = 'submitted' and pg_temp.counts(11, 'submitted') = '1/1', 'admin dạy lớp nhận như giáo viên', pg_temp.seen(1, pg_temp.u('as', 11)));
update students set class_id = pg_temp.u('class', 1) where id = pg_temp.u('hs', 6);
delete from classes where id = pg_temp.u('class', 4);
select pg_temp.want(not exists (select 1 from notifications where assignment_id = pg_temp.u('as', 11)), 'xoá lớp thì thông báo đi theo');

-- Quyền
update profiles set is_disabled = true where user_id = pg_temp.u('user', 5);
select pg_temp.act_as(5);
select notification_mark_read();
select pg_temp.want(pg_temp.unread(5) = 0 and (select count(*) from notification_list()) = 0
  and exists (select 1 from notifications where user_id = pg_temp.u('user', 5) and read_at is null), 'tài khoản bị khoá: rỗng, không ghi được gì');
select set_config('request.jwt.claims', '', true);
select pg_temp.want(notification_unread_count() = 0 and (select count(*) from notification_list()) = 0, 'không có phiên: rỗng');
select pg_temp.want((select count(*) from cron.job where jobname = 'notification-scan' and active) = 1, 'việc quét định kỳ đã đặt đúng một lần');

select pg_temp.act_as(6);
set local role authenticated;
select pg_temp.want((select count(*) from notification_list()) > 0, 'role authenticated gọi được danh sách của mình');
select pg_temp.want_error('select 1 from notifications', 'không đọc thẳng bảng', '42501');
select pg_temp.want_error('update notifications set read_at = now()', 'không ghi thẳng bảng', '42501');
select pg_temp.want_error('select notification_scan()', 'authenticated không gọi được hàm quét', '42501');
select pg_temp.want_error('select * from visible_notifications()', 'authenticated không gọi được hàm nội bộ', '42501');
set local role anon;
select pg_temp.want_error('select notification_unread_count()', 'anon không gọi được số chưa đọc', '42501');
select pg_temp.want_error('select * from notification_list()', 'anon không gọi được danh sách', '42501');
set local role service_role;
select pg_temp.want_error('select notification_scan()', 'service_role cũng không gọi được hàm quét', '42501');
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
  raise notice '  ✓ %/% phép thử thông báo đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
