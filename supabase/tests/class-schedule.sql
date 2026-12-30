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
create function pg_temp.want_code(sql text, label text, code text) returns void as $f$
begin
  begin execute sql; insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    insert into _r values (label || case when sqlerrm = code and sqlstate = '22023' then '' else format(' [chờ %s, gặp %s %s]', code, sqlstate, sqlerrm) end,
                           sqlerrm = code and sqlstate = '22023');
  end;
end $f$ language plpgsql;

\o /dev/null
create function pg_temp.u(p_kind text, p_n integer) returns uuid language sql immutable as
  $f$ select md5('schedule-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;
create function pg_temp.today() returns date language sql stable as $f$ select (now() at time zone 'Asia/Saigon')::date $f$;
-- A Monday at least a week ahead.
create function pg_temp.monday() returns date language sql stable as $f$ select date_trunc('week', pg_temp.today() + 14)::date $f$;
create function pg_temp.slots(p_days integer[], p_time text default '19:00', p_minutes integer default 90) returns jsonb language sql as
  $f$ select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', p_time, 'duration_minutes', p_minutes)) from unnest(p_days) d $f$;
create function pg_temp.set_sql(p_n integer, p_from date, p_planned integer, p_slots jsonb, p_fn text default 'class_schedule_set') returns text language sql as
  $f$ select format('select %I(%L, %L, %L, %L)', p_fn, pg_temp.u('class', p_n), p_from, p_planned, p_slots) $f$;
create function pg_temp.live(p_n integer) returns table (id uuid, day date, at text, i bigint, s jsonb) language sql as
  $f$ select (e ->> 'id')::uuid, (e ->> 'date')::date, e ->> 'time', row_number() over (order by e ->> 'date', e ->> 'time'), e
        from jsonb_array_elements(class_schedule(pg_temp.u('class', p_n)) -> 'sessions') e where e ->> 'status' = 'scheduled' $f$;
create function pg_temp.nth(p_n integer, p_i integer) returns uuid language sql as $f$ select id from pg_temp.live(p_n) where i = p_i $f$;
create function pg_temp.sum(p_n integer) returns text language sql as
  $f$ select concat_ws(' ', c ->> 'planned', (select count(*) from pg_temp.live(p_n)), (c ->> 'ends_on')::date - (c ->> 'starts_on')::date)
        from class_schedule(pg_temp.u('class', p_n)) c $f$;
create function pg_temp.ends(p_n integer) returns boolean language sql as
  $f$ select (class_schedule(pg_temp.u('class', p_n)) ->> 'ends_on')::date = (select max(day) from pg_temp.live(p_n)) $f$;
create function pg_temp.move_sql(p_id uuid, p_day date, p_time text default '19:00', p_minutes integer default 90, p_reason text default 'teacher_busy', p_note text default null) returns text language sql as
  $f$ select format('select class_session_move(%L, %L, %L, %L, %L, %L)', p_id, p_day, p_time, p_minutes, p_reason, p_note) $f$;
create function pg_temp.cancel_sql(p_id uuid, p_reason text default 'holiday', p_note text default null) returns text language sql as
  $f$ select format('select class_session_cancel(%L, %L, %L)', p_id, p_reason, p_note) $f$;
create function pg_temp.add_sql(p_n integer, p_day date, p_time text default '08:00', p_minutes integer default 60, p_note text default null) returns text language sql as
  $f$ select format('select class_session_add(%L, %L, %L, %L, %L)', pg_temp.u('class', p_n), p_day, p_time, p_minutes, p_note) $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'schedule-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5 from generate_series(1, 5) n;
-- 1, 3 (ended), 5, 6, 7, 8 teacher A's; 2 teacher B's; 4 the disabled teacher's.
insert into classes (id, name, teacher_id, ended_at)
select pg_temp.u('class', n), 'Lớp lịch học ' || n, pg_temp.u('user', (array[2, 3, 2, 5, 2, 2, 2, 2])[n]), case when n = 3 then now() end
  from generate_series(1, 8) n;
insert into students (id, full_name, class_id, user_id, created_by)
values (pg_temp.u('hs', 1), 'HS 1', pg_temp.u('class', 1), pg_temp.u('user', 4), pg_temp.u('user', 1));

set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(class_schedule(pg_temp.u('class', 1)) @> '{"planned": null, "slots": [], "sessions": []}', 'chưa đặt lịch: planned NULL, không slot, không buổi');
select pg_temp.want_code(pg_temp.add_sql(1, pg_temp.monday()), 'thêm buổi khi chưa có lịch', 'no_schedule');

-- 36 sessions on Tue/Thu/Sat from a Monday: 12 weeks, last one on the Saturday of week 12 = start + 82 days.
select pg_temp.want(class_schedule_preview(pg_temp.u('class', 1), pg_temp.monday(), 36, pg_temp.slots('{2,4,6}')) ->> 'ends_on' = (pg_temp.monday() + 82)::text,
  'xem trước 36 buổi T3 T5 T7: kết thúc sau 82 ngày');
select pg_temp.want(jsonb_array_length(class_schedule(pg_temp.u('class', 1)) -> 'sessions') = 0, 'xem trước không ghi gì');
select pg_temp.want_ok(pg_temp.set_sql(1, pg_temp.monday(), 36, pg_temp.slots('{2,4,6}')), 'GV A đặt lịch lớp mình');
select pg_temp.want(pg_temp.sum(1) = '36 36 82', 'lưu ra đúng như xem trước', pg_temp.sum(1));
select pg_temp.want((select bool_and(at = '19:00' and extract(isodow from day) in (2, 4, 6)) from pg_temp.live(1)), 'mọi buổi 19:00 giờ VN, đúng thứ');
create temp table before1 as select id, day from pg_temp.live(1);
select pg_temp.want_ok(pg_temp.set_sql(1, pg_temp.monday(), 36, pg_temp.slots('{2,4,6}', '19:00', 120)), 'đổi thời lượng');
select pg_temp.want((select count(*) = 36 and bool_and((l.s ->> 'duration_minutes')::int = 120) from pg_temp.live(1) l join before1 using (id)), 'lưu lại cùng ngày giờ: giữ mã buổi, đổi thời lượng');
select pg_temp.want_code(format('select class_set_dates(%L, ''2027-01-05'', ''2027-03-30'')', pg_temp.u('class', 1)), 'sửa ngày học tay khi lớp có lịch', 'class_has_schedule');

-- Moving keeps the count.
select pg_temp.want_ok(pg_temp.move_sql(pg_temp.nth(1, 1), pg_temp.monday() + 2, '20:00', 60, 'other', ' Đi công tác '), 'dời buổi 1 từ T3 sang T4');
select pg_temp.want(pg_temp.sum(1) = '36 36 82', 'dời: vẫn 36 buổi, ngày kết thúc giữ nguyên', pg_temp.sum(1));
select pg_temp.want((select s ->> 'moved' = 'true' and s ->> 'original_date' = (pg_temp.monday() + 1)::text and s ->> 'original_time' = '19:00' and at = '20:00' and s ->> 'note' = 'Đi công tác'
  from pg_temp.live(1) where day = pg_temp.monday() + 2), 'buổi đã dời giữ ngày giờ gốc và lý do');
select pg_temp.want((select count(*) from pg_temp.live(1) where day = pg_temp.monday() + 1) = 0, 'ngày gốc của buổi đã dời không sinh lại');
select pg_temp.want_ok(pg_temp.move_sql(pg_temp.nth(1, 36), pg_temp.monday() + 90), 'dời buổi cuối ra sau');
select pg_temp.want(pg_temp.sum(1) = '36 36 90', 'dời buổi cuối: ngày kết thúc theo buổi muộn nhất', pg_temp.sum(1));
select pg_temp.want_ok(pg_temp.move_sql(pg_temp.nth(1, 36), pg_temp.monday() + 82), 'dời buổi cuối về ngày cũ');
select pg_temp.want(pg_temp.sum(1) = '36 36 82', 'ngày kết thúc về như cũ', pg_temp.sum(1));
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 5), 'dời trùng giờ buổi khác', 'session_time_taken');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), (select day from pg_temp.live(1) where i = 2), '19:00', 120), 'dời mà không đổi gì', 'session_unchanged');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() - 1), 'dời về trước ngày khai giảng', 'before_class_start');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 90, 'nghỉ chơi'), 'lý do ngoài danh sách', 'invalid_reason');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 90, null), 'thiếu lý do', 'invalid_reason');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 90, 'other', '  '), 'lý do Khác mà không ghi rõ', 'note_required');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 90, 'other', E'\n \t\n'), 'lý do Khác mà chỉ có xuống dòng', 'note_required');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 90, 'holiday', repeat('x', 301)), 'ghi chú 301 ký tự', 'note_too_long');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '19:00', 14), 'dời: thời lượng 14 phút', 'invalid_session');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), null), 'dời: thiếu ngày', 'invalid_session');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), 'infinity'), 'dời: ngày vô hạn', 'invalid_session');
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(1, 2), pg_temp.monday() + 6, '24:00'), 'dời: 24:00', 'invalid_session');
select pg_temp.want(pg_temp.sum(1) = '36 36 82', 'các lần bị từ chối không đổi gì', pg_temp.sum(1));

-- Cancelling appends one make-up session: week 13 Tuesday = start + 85.
create temp table cancelled as select pg_temp.nth(1, 2) as id;
select pg_temp.want_ok(pg_temp.cancel_sql((select id from cancelled)), 'huỷ buổi 2');
select pg_temp.want(pg_temp.sum(1) = '36 36 85', 'huỷ: thêm một buổi bù ở cuối, vẫn 36 buổi', pg_temp.sum(1));
select pg_temp.want((select count(*) from jsonb_array_elements(class_schedule(pg_temp.u('class', 1)) -> 'sessions') e where e ->> 'status' = 'cancelled' and e ->> 'reason' = 'holiday') = 1, 'buổi huỷ vẫn còn trong lịch, có lý do');
select pg_temp.want_code(pg_temp.cancel_sql((select id from cancelled)), 'huỷ buổi đã huỷ', 'session_cancelled');
select pg_temp.want_code(pg_temp.move_sql((select id from cancelled), pg_temp.monday() + 6), 'dời buổi đã huỷ', 'session_cancelled');

-- Adding uses up the last untouched one.
select pg_temp.want_ok(pg_temp.add_sql(1, pg_temp.monday() + 4, '08:00', 60, 'Ôn thi'), 'thêm một buổi');
select pg_temp.want(pg_temp.sum(1) = '36 36 82', 'thêm: tính vào 36 buổi, khoá kết thúc sớm hơn', pg_temp.sum(1));
select pg_temp.want_code(pg_temp.add_sql(1, pg_temp.monday() + 4), 'thêm trùng giờ', 'session_time_taken');
select pg_temp.want_code(pg_temp.add_sql(1, pg_temp.monday() - 1), 'thêm trước ngày khai giảng', 'before_class_start');
select pg_temp.want_code(pg_temp.add_sql(1, pg_temp.monday() + 6, '08:00', 481), 'thêm: thời lượng 481 phút', 'invalid_session');

-- Changing the schedule replaces untouched sessions only.
select pg_temp.want_ok(pg_temp.set_sql(1, pg_temp.monday(), 36, pg_temp.slots('{1,3}', '18:00')), 'đổi sang T2 T4 lúc 18:00');
select pg_temp.want((select count(*) filter (where at = '18:00') = 33 and count(*) = 36 and count(*) filter (where s ->> 'moved' = 'true') = 2 and count(*) filter (where s ->> 'source' = 'added') = 1 from pg_temp.live(1)),
  'đổi lịch: 2 buổi dời và 1 buổi thêm giữ nguyên, 33 buổi theo lịch mới', (select string_agg(at, ',' order by i) from pg_temp.live(1)));
select pg_temp.want(pg_temp.ends(1), 'ngày kết thúc = buổi muộn nhất sau khi đổi lịch');
select pg_temp.want_code(pg_temp.set_sql(1, pg_temp.monday(), 2, pg_temp.slots('{1,3}')), 'số buổi ít hơn số buổi phải giữ', 'planned_below_held');
select pg_temp.want_ok(pg_temp.set_sql(1, pg_temp.monday(), 3, pg_temp.slots('{1,3}')), 'số buổi bằng số phải giữ');
select pg_temp.want_ok(pg_temp.add_sql(1, pg_temp.monday() + 6), 'thêm khi không còn buổi nguyên nào');
select pg_temp.want(pg_temp.sum(1) like '4 4 %', 'hết buổi để bớt: số buổi dự kiến tăng 1', pg_temp.sum(1));
select pg_temp.want_code(pg_temp.set_sql(1, pg_temp.monday() + 7, 36, pg_temp.slots('{1,3}')), 'lùi khai giảng qua buổi đang giữ', 'before_class_start');

-- Bad input.
select pg_temp.want_code(pg_temp.set_sql(5, v.d, v.n, v.s, f.fn), 'từ chối (' || f.fn || '): ' || v.why, 'invalid_schedule')
  from (values ('class_schedule_set'), ('class_schedule_preview')) f (fn),
       (values (pg_temp.monday(), 0, pg_temp.slots('{2}'), '0 buổi'), (pg_temp.monday(), 201, pg_temp.slots('{2}'), '201 buổi'), (pg_temp.monday(), null, pg_temp.slots('{2}'), 'thiếu số buổi'),
               (null, 36, pg_temp.slots('{2}'), 'thiếu ngày'), ('infinity', 36, pg_temp.slots('{2}'), 'ngày vô hạn'), ('2019-12-31', 36, pg_temp.slots('{2}'), 'ngày quá xa'),
               (pg_temp.monday(), 36, '[]', 'không có thứ nào'), (pg_temp.monday(), 36, null, 'slots NULL'), (pg_temp.monday(), 36, '{}', 'slots không phải mảng'), (pg_temp.monday(), 36, '[1, null]', 'phần tử không phải object'),
               (pg_temp.monday(), 36, pg_temp.slots('{2,2}'), 'trùng thứ'), (pg_temp.monday(), 36, pg_temp.slots('{8}'), 'thứ 8 theo ISO'), (pg_temp.monday(), 36, pg_temp.slots('{0}'), 'thứ 0'),
               (pg_temp.monday(), 36, pg_temp.slots('{2}', '24:00'), '24:00'), (pg_temp.monday(), 36, pg_temp.slots('{2}', '7pm'), 'giờ không đọc được'),
               (pg_temp.monday(), 36, pg_temp.slots('{2}', '19:00', 14), '14 phút'), (pg_temp.monday(), 36, pg_temp.slots('{2}', '19:00', 481), '481 phút'), (pg_temp.monday(), 36, pg_temp.slots('{2}', '19:00', null), 'thiếu thời lượng')) v (d, n, s, why);

-- A course already running: started 21 days ago, on the weekday two days from now.
select pg_temp.want_ok(pg_temp.set_sql(5, pg_temp.today() - 21, 10, pg_temp.slots(array[extract(isodow from pg_temp.today() + 2)::integer])), 'đặt lịch cho lớp đã học 3 tuần');
select pg_temp.want((select count(*) = 10 and count(*) filter (where s ->> 'past' = 'true') = 3 and min(day) = pg_temp.today() - 19 from pg_temp.live(5)), 'lần đầu: sinh cả 3 buổi đã qua');
select pg_temp.want_code(pg_temp.set_sql(5, pg_temp.today() - 14, 10, pg_temp.slots('{1}')), 'đổi ngày khai giảng khi đã học', 'schedule_started');
create temp table held5 as select id, day from pg_temp.live(5) where s ->> 'past' = 'true';
select pg_temp.want_ok(pg_temp.set_sql(5, pg_temp.today() - 21, 10, pg_temp.slots(array[extract(isodow from pg_temp.today() + 3)::integer], '07:30')), 'đổi lịch giữa khoá');
select pg_temp.want((select count(*) = 10 and count(h.id) = 3 and count(*) filter (where s ->> 'past' = 'false' and at = '07:30' and l.day >= pg_temp.today() + 3) = 7 from pg_temp.live(5) l left join held5 h using (id)),
  'đổi giữa khoá: 3 buổi đã qua giữ nguyên, 7 buổi sau theo lịch mới, không sinh thêm buổi quá khứ');
select pg_temp.want_ok(pg_temp.cancel_sql((select id from held5 order by day limit 1)), 'huỷ bù một buổi đã qua mà không dạy');
select pg_temp.want((select count(*) = 10 and max(day) = pg_temp.today() + 3 + 49 from pg_temp.live(5)), 'huỷ buổi đã qua: vẫn 10 buổi, bù ở cuối', pg_temp.sum(5));
select pg_temp.want_ok(pg_temp.add_sql(5, pg_temp.today() - 1), 'thêm buổi đã dạy hôm qua');
select pg_temp.want((select count(*) = 10 and max(day) = pg_temp.today() + 3 + 42 from pg_temp.live(5)), 'thêm buổi đã qua: bớt buổi cuối');

-- Started on paper yesterday, but no session has happened yet.
select pg_temp.want_ok(pg_temp.set_sql(8, pg_temp.today() - 1, 5, pg_temp.slots(array[extract(isodow from pg_temp.today() + 2)::integer])), 'khai giảng hôm qua, buổi đầu ngày kia');
select pg_temp.want_ok(pg_temp.set_sql(8, pg_temp.today() - 1, 5, pg_temp.slots(array[extract(isodow from pg_temp.today() - 1)::integer])), 'đổi sang thứ của hôm qua, giữ ngày khai giảng');
select pg_temp.want((select count(*) = 5 and min(day) = pg_temp.today() + 6 from pg_temp.live(8)), 'đã có lịch: đổi thứ không sinh buổi quá khứ', pg_temp.sum(8));

-- Midnight in Vietnam is the previous day in UTC.
select pg_temp.want_ok(pg_temp.set_sql(6, pg_temp.monday(), 1, pg_temp.slots('{1}', '00:30')), 'lịch 00:30 sáng');
select pg_temp.want((select day = pg_temp.monday() and at = '00:30' from pg_temp.live(6)) and pg_temp.sum(6) = '1 1 0', '00:30 thứ Hai vẫn là thứ Hai theo giờ VN', pg_temp.sum(6));
select pg_temp.want_ok(pg_temp.set_sql(7, pg_temp.monday(), 200, pg_temp.slots('{1,2,3,4,5,6,7}')), '200 buổi, học cả tuần');
select pg_temp.want(pg_temp.sum(7) = '200 200 199', '200 buổi liên tục', pg_temp.sum(7));

-- Shared calendar over every class the caller manages.
create function pg_temp.cal(p_from date, p_to date default null) returns table (n integer, day date, at text, s jsonb) language sql as
  $f$ select g.n, (e ->> 'date')::date, e ->> 'time', e from jsonb_array_elements(class_sessions_calendar(p_from, coalesce(p_to, p_from)) -> 'sessions') e
        left join generate_series(1, 8) g(n) on pg_temp.u('class', g.n) = (e ->> 'class_id')::uuid $f$;
grant execute on function pg_temp.cal(date, date) to anon;
reset role;
insert into class_sessions (class_id, source, status, original_starts_at, starts_at, duration_minutes, change_reason, changed_at)
select pg_temp.u('class', n), 'schedule', st, t, t, 90, case when st = 'cancelled' then 'holiday' end, case when st = 'cancelled' then now() end
  from (values (2, date '2035-03-01' + time '19:00', 'scheduled'), (5, date '2035-03-01' + time '00:30', 'scheduled'), (5, date '2035-03-01' + time '23:30', 'cancelled'),
               (5, date '2035-02-28' + time '23:30', 'scheduled'), (5, date '2035-03-02' + time '00:30', 'scheduled'),
               (3, date '2035-03-01' + time '08:00', 'scheduled'), (3, date '2020-03-01' + time '08:00', 'scheduled')) v(n, local, st),
       lateral (select v.local at time zone 'Asia/Saigon' as t) x;
set local role authenticated;
select pg_temp.want((select string_agg(n || '@' || at || ' ' || (s ->> 'status'), ', ' order by at) from pg_temp.cal('2035-03-01')) = '5@00:30 scheduled, 5@23:30 cancelled',
  'lịch chung GV A: chỉ lớp mình, đúng ngày VN 00:30 và 23:30, có buổi huỷ, bỏ buổi sau khi lớp kết thúc', (select string_agg(n || '@' || at, ', ') from pg_temp.cal('2035-03-01')));
select pg_temp.want((select count(*) = 1 and min(n) = 3 from pg_temp.cal('2020-03-01')), 'lịch chung: lớp đã kết thúc vẫn còn buổi trước lúc kết thúc');
select pg_temp.want((select count(distinct n) > 1 and bool_and(n in (1, 5, 6, 7, 8)) from pg_temp.cal(pg_temp.monday(), pg_temp.monday() + 41)), 'lịch chung cả tháng: nhiều lớp, đều của GV A');
select pg_temp.want((select bool_and(c.s = l.s - '{reason,note,markable,unmarked,present,absent}'::text[] || jsonb_build_object('class_id', pg_temp.u('class', 1))) and count(*) > 0
  from pg_temp.cal(pg_temp.monday(), pg_temp.monday() + 41) c join pg_temp.live(1) l on l.id = (c.s ->> 'id')::uuid), 'lịch chung: từng buổi giống hệt lịch của lớp, không kèm lý do và ghi chú');
select pg_temp.want(not exists (select 1 from pg_temp.cal(pg_temp.monday(), pg_temp.monday() + 41) c where c.s ? 'reason' or c.s ? 'note'), 'lịch chung không trả lý do, ghi chú');
select pg_temp.want(class_sessions_calendar('2035-03-01', '2035-03-01') ->> 'today' = pg_temp.today()::text, 'lịch chung: hôm nay theo giờ VN');
select pg_temp.want_ok('select class_sessions_calendar(''2035-03-01'', ''2035-05-01'')', 'lịch chung: tối đa 62 ngày');
select pg_temp.want_code(format('select class_sessions_calendar(%L, %L)', f, t), 'lịch chung: khoảng ngày sai ' || coalesce(f, 'NULL') || ' → ' || coalesce(t, 'NULL'), 'invalid_range')
  from (values ('2035-03-01', '2035-05-02'), ('2035-03-02', '2035-03-01'), (null, '2035-03-01'), ('2035-03-01', null), ('-infinity', 'infinity'), ('2035-03-01', 'infinity')) v(f, t);
select pg_temp.act_as(3);
select pg_temp.want((select string_agg(n || '@' || at, ', ') from pg_temp.cal('2035-03-01')) = '2@19:00', 'lịch chung GV B: chỉ lớp của GV B');
select pg_temp.act_as(1);
select pg_temp.want((select string_agg(n || '@' || at, ', ' order by at) from pg_temp.cal('2035-03-01') where n is not null) = '5@00:30, 2@19:00, 5@23:30', 'lịch chung admin: lớp của mọi GV');
select pg_temp.act_as(4);
select pg_temp.want_error('select class_sessions_calendar(''2035-03-01'', ''2035-03-01'')', 'lịch chung: học viên', '42501');
select pg_temp.act_as(5);
select pg_temp.want_error('select class_sessions_calendar(''2035-03-01'', ''2035-03-01'')', 'lịch chung: GV bị khoá', '42501');
set local role anon;
select pg_temp.want_error('select class_sessions_calendar(''2035-03-01'', ''2035-03-01'')', 'lịch chung: anon', '42501');
reset role;
delete from class_sessions where starts_at >= '2035-01-01' or starts_at < '2021-01-01';
set local role authenticated;
select pg_temp.act_as(2);

-- Attendance (batch 2) freezes a session.
reset role;
update class_sessions set marked_at = now() where class_id = pg_temp.u('class', 6);
set local role authenticated;
select pg_temp.want_code(pg_temp.move_sql(pg_temp.nth(6, 1), pg_temp.monday() + 1), 'dời buổi đã điểm danh', 'session_marked');
select pg_temp.want_code(pg_temp.cancel_sql(pg_temp.nth(6, 1)), 'huỷ buổi đã điểm danh', 'session_marked');
select pg_temp.want_code(format('select class_schedule_clear(%L)', pg_temp.u('class', 6)), 'bỏ lịch đã có điểm danh', 'schedule_has_attendance');
select pg_temp.want_ok(pg_temp.set_sql(6, pg_temp.monday(), 2, pg_temp.slots('{1}', '09:00')), 'đổi giờ khi đã có buổi điểm danh');
select pg_temp.want((select string_agg(at || (day - pg_temp.monday()), ' ' order by i) from pg_temp.live(6)) = '00:300 09:007', 'buổi đã điểm danh giữ nguyên, ngày đó không sinh lại');
select pg_temp.want_ok(format('select class_schedule_clear(%L)', pg_temp.u('class', 7)), 'bỏ lịch');
select pg_temp.want(class_schedule(pg_temp.u('class', 7)) @> jsonb_build_object('planned', null, 'slots', '[]'::jsonb, 'starts_on', pg_temp.monday(), 'ends_on', pg_temp.monday() + 199)
  and jsonb_array_length(class_schedule(pg_temp.u('class', 7)) -> 'sessions') = 0, 'bỏ lịch: xoá buổi, giữ ngày học');
select pg_temp.want_ok(format('select class_set_dates(%L, ''2027-01-05'', ''2027-03-30'')', pg_temp.u('class', 7)), 'bỏ lịch rồi thì sửa ngày học tay được');

-- Who may do what.
select pg_temp.want_code(pg_temp.set_sql(3, pg_temp.monday(), 5, pg_temp.slots('{2}')), 'lớp đã kết thúc: đặt lịch', 'class_ended');
select pg_temp.want_code(pg_temp.add_sql(3, pg_temp.monday()), 'lớp đã kết thúc: thêm buổi', 'class_ended');
select pg_temp.want_ok(format('select class_schedule(%L)', pg_temp.u('class', 3)), 'lớp đã kết thúc: vẫn xem được');
select pg_temp.want_error('select * from class_sessions', 'client đọc thẳng class_sessions', '42501');
select pg_temp.want_error('select * from class_schedule_slots', 'client đọc thẳng class_schedule_slots', '42501');
select pg_temp.want_error(format('update classes set planned_sessions = 5 where id = %L', pg_temp.u('class', 1)), 'client ghi thẳng planned_sessions', '42501');
select pg_temp.want_error(format('select class_sessions_replan(%L, %L, 5, %L)', pg_temp.u('class', 1), pg_temp.monday(), pg_temp.slots('{2}')), 'client gọi hàm nội bộ', '42501');
create temp table one as select pg_temp.nth(1, 1) as id;
grant all on one to anon;
create function pg_temp.calls(p_n integer) returns table (sql text, name text) language sql as
  $f$ values (format('select class_schedule(%L)', pg_temp.u('class', p_n)), 'xem lịch'),
             (pg_temp.set_sql(p_n, pg_temp.monday(), 5, pg_temp.slots('{2}')), 'đặt lịch'),
             (pg_temp.set_sql(p_n, pg_temp.monday(), 5, pg_temp.slots('{2}'), 'class_schedule_preview'), 'xem trước'),
             (format('select class_schedule_clear(%L)', pg_temp.u('class', p_n)), 'bỏ lịch'),
             (pg_temp.add_sql(p_n, pg_temp.monday()), 'thêm buổi'),
             (pg_temp.move_sql((select id from one), pg_temp.monday() + 9), 'dời buổi'),
             (pg_temp.cancel_sql((select id from one)), 'huỷ buổi') $f$;
select pg_temp.want_error(pg_temp.cancel_sql(pg_temp.u('none', 1)), 'buổi không tồn tại: cùng lỗi với buổi của lớp khác', '42501');
select pg_temp.act_as(3);
select pg_temp.want_error(c.sql, 'GV B với lớp của GV A: ' || c.name, '42501') from pg_temp.calls(1) c;
select pg_temp.act_as(4);
select pg_temp.want_error(c.sql, 'học viên với lớp của mình: ' || c.name, '42501') from pg_temp.calls(1) c;
select pg_temp.act_as(5);
select pg_temp.want_error(c.sql, 'GV bị khoá với lớp mình: ' || c.name, '42501') from pg_temp.calls(4) c;
select pg_temp.act_as(1);
select pg_temp.want_ok(c.sql, 'admin với lớp của GV A: ' || c.name) from pg_temp.calls(1) c where c.name in ('xem lịch', 'xem trước', 'dời buổi');
set local role anon;
select pg_temp.want_error(c.sql, 'anon: ' || c.name, '42501') from pg_temp.calls(1) c;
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
  raise notice '  ✓ %/% phép thử lịch học đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
