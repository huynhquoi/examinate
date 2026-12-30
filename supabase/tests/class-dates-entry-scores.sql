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
  $f$ select md5('entry-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;
create function pg_temp.dates(p_n integer, p_from text, p_to text) returns text language sql as
  $f$ select format('select class_set_dates(%L, %L, %L)', pg_temp.u('class', p_n), p_from, p_to) $f$;
create function pg_temp.entry(p_n integer, p_t integer, p_l integer, p_r integer) returns text language sql as
  $f$ select format('select student_entry_score_set(%L, %L, %L, %L)', pg_temp.u('hs', p_n), p_t, p_l, p_r) $f$;
create function pg_temp.shown(p_n integer) returns text language sql as
  $f$ select concat_ws('/', coalesce(h ->> 'entry_total', '-'), coalesce(h ->> 'entry_listening', '-'), coalesce(h ->> 'entry_reading', '-'),
                       coalesce(h ->> 'class_starts_on', '-'), coalesce(h ->> 'class_ends_on', '-'))
        from student_profile_header(pg_temp.u('hs', p_n)) h $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'entry-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5
  from generate_series(1, 5) n;
-- 1 teacher A's, 2 teacher B's, 3 teacher A's ended class, 4 the disabled teacher's.
insert into classes (id, name, teacher_id, ended_at)
select pg_temp.u('class', n), 'Lớp ngày học ' || n, pg_temp.u('user', (array[2, 3, 2, 5])[n]), case when n = 3 then now() end
  from generate_series(1, 4) n;
-- 1 has the student account, 2 is in teacher B's class, 3 in the disabled teacher's, 4 in no class.
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, case n when 1 then pg_temp.u('class', 1) when 2 then pg_temp.u('class', 2) when 3 then pg_temp.u('class', 4) end,
       case n when 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1)
  from generate_series(1, 4) n;

-- The CHECK constraints, without the RPCs in front of them.
select pg_temp.want_error(format('update classes set starts_on = ''2027-03-30'', ends_on = ''2027-01-05'' where id = %L', pg_temp.u('class', 1)),
  'CHECK: ngày kết thúc trước ngày bắt đầu', '23514');
select pg_temp.want_error(format('update students set entry_total = %L, entry_listening = %L, entry_reading = %L where id = %L', v.t, v.l, v.r, pg_temp.u('hs', 1)),
    'CHECK điểm đầu vào: ' || v.why, '23514')
  from (values (7, null, null, 'không chia hết cho 5'), (5, null, null, 'tổng 5'), (995, null, null, 'tổng 995'),
               (300, 300, null, 'chỉ có Nghe'), (300, null, 300, 'chỉ có Đọc'), (null, 300, null, 'chỉ Nghe, không tổng'),
               (null, 300, 200, 'Nghe + Đọc không có tổng'), (505, 300, 200, 'tổng khác Nghe + Đọc'),
               (500, 0, 500, 'Nghe 0, Đọc 500'), (500, 252, 248, 'Nghe, Đọc lẻ')) v (t, l, r, why);

set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.shown(1) = '-/-/-/-/-', 'chưa nhập gì: đầu trang trả NULL cả năm ô', pg_temp.shown(1));

-- Class dates.
select pg_temp.want_ok(pg_temp.dates(1, '2027-01-05', '2027-03-30'), 'GV A đặt ngày cho lớp mình');
select pg_temp.want((select starts_on = '2027-01-05' and ends_on = '2027-03-30' from classes where id = pg_temp.u('class', 1)), 'đọc lại đúng ngày đã nhập');
select pg_temp.want(pg_temp.shown(1) = '-/-/-/2027-01-05/2027-03-30', 'ngày lớp hiện ở đầu trang chi tiết', pg_temp.shown(1));
select pg_temp.want_error(pg_temp.dates(1, '2027-03-30', '2027-03-29'), 'RPC: ngày ngược', '22023');
select pg_temp.want_ok(pg_temp.dates(1, '2027-02-01', '2027-02-01'), 'bắt đầu và kết thúc cùng ngày');
select pg_temp.want_ok(pg_temp.dates(1, '2027-02-01', null), 'chỉ có ngày bắt đầu');
select pg_temp.want_ok(pg_temp.dates(1, null, '2027-02-01'), 'chỉ có ngày kết thúc');
select pg_temp.want_ok(pg_temp.dates(1, null, null), 'xoá cả hai ngày');
select pg_temp.want((select starts_on is null and ends_on is null from classes where id = pg_temp.u('class', 1)), 'xoá rồi thì không còn ngày');
select pg_temp.want_ok(pg_temp.dates(3, '2026-01-05', '2026-03-30'), 'lớp đã kết thúc vẫn sửa được ngày');
select pg_temp.want((select ended_at is not null from classes where id = pg_temp.u('class', 3)), 'đặt ngày không mở lại lớp');
select pg_temp.want_error(pg_temp.dates(2, '2027-01-05', null), 'GV A: ngày của lớp B', '42501');
select pg_temp.want_error(format('update classes set starts_on = ''2027-01-05'' where id = %L', pg_temp.u('class', 1)), 'GV không ghi thẳng starts_on', '42501');
select pg_temp.want_error(format('update classes set ends_on = ''2027-01-05'' where id = %L', pg_temp.u('class', 1)), 'GV không ghi thẳng ends_on', '42501');
select pg_temp.want_error('insert into classes (name, starts_on) values (''Lớp chèn thẳng'', ''2027-01-05'')', 'GV không tạo lớp kèm ngày', '42501');

-- Entry scores.
select pg_temp.want_ok(pg_temp.entry(1, v.t, v.l, v.r), 'điểm đầu vào hợp lệ: ' || concat_ws('/', v.t, v.l, v.r))
  from (values (10, null, null), (990, null, null), (10, 5, 5), (990, 495, 495), (500, 5, 495)) v (t, l, r);
select pg_temp.want_ok(pg_temp.entry(1, 450, 250, 200), 'GV A nhập điểm cho em lớp mình');
select pg_temp.want(pg_temp.shown(1) = '450/250/200/-/-', 'điểm hiện ở đầu trang chi tiết', pg_temp.shown(1));
select pg_temp.want_error(pg_temp.entry(1, v.t, v.l, v.r), 'RPC điểm đầu vào: ' || v.why, '22023')
  from (values (7, null, null, 'không chia hết cho 5'), (5, null, null, 'tổng 5'), (995, null, null, 'tổng 995'), (0, null, null, 'tổng 0'), (-10, null, null, 'số âm'),
               (300, 300, null, 'chỉ có Nghe'), (300, null, 300, 'chỉ có Đọc'), (null, 300, null, 'chỉ Nghe, không tổng'),
               (null, 300, 200, 'Nghe + Đọc không có tổng'), (505, 300, 200, 'tổng khác Nghe + Đọc'),
               (500, 0, 500, 'Nghe 0, Đọc 500'), (500, 252, 248, 'Nghe, Đọc lẻ'), (2147483645, 2147483645, 2147483645, 'số tràn khi cộng')) v (t, l, r, why);
select pg_temp.want(pg_temp.shown(1) = '450/250/200/-/-', 'lần nhập sai không đụng điểm cũ', pg_temp.shown(1));
select pg_temp.want_ok(pg_temp.entry(1, 600, null, null), 'đổi sang chỉ có tổng');
select pg_temp.want(pg_temp.shown(1) = '600/-/-/-/-', 'chỉ có tổng thì Nghe và Đọc cũ bị xoá', pg_temp.shown(1));
select pg_temp.want_ok(pg_temp.entry(1, null, null, null), 'xoá điểm đầu vào');
select pg_temp.want(pg_temp.shown(1) = '-/-/-/-/-', 'xoá rồi thì không còn điểm', pg_temp.shown(1));
select pg_temp.want_error(pg_temp.entry(2, 500, null, null), 'GV A: điểm của em lớp B', '42501');
select pg_temp.want_error(pg_temp.entry(4, 500, null, null), 'GV A: điểm của em chưa xếp lớp', '42501');
select pg_temp.want_error(format('update students set %I = 500 where id = %L', c, pg_temp.u('hs', 1)), 'GV không ghi thẳng ' || c, '42501')
  from unnest(array['entry_total', 'entry_listening', 'entry_reading']) c;

select pg_temp.act_as(1);
select pg_temp.want_ok(pg_temp.entry(4, 500, null, null), 'admin nhập điểm cho em chưa xếp lớp');
select pg_temp.want(pg_temp.shown(4) = '500/-/-/-/-', 'em chưa xếp lớp: có điểm, không có ngày lớp', pg_temp.shown(4));
select pg_temp.want_ok(pg_temp.entry(1, 450, 250, 200), 'admin nhập điểm cho em bất kỳ');
select pg_temp.want_ok(pg_temp.dates(2, '2027-01-05', null), 'admin đặt ngày cho lớp bất kỳ');
select pg_temp.want_error(pg_temp.entry(99, 500, null, null), 'admin: học viên không tồn tại', '42501');
select pg_temp.want_error(pg_temp.dates(99, '2027-01-05', null), 'admin: lớp không tồn tại', '42501');

select pg_temp.act_as(3);
select pg_temp.want_error(pg_temp.entry(1, 500, null, null), 'GV B: điểm của em lớp A', '42501');
select pg_temp.want_error(pg_temp.dates(1, '2027-01-05', null), 'GV B: ngày của lớp A', '42501');
select pg_temp.want_error(format('select student_profile_header(%L)', pg_temp.u('hs', 1)), 'GV B: đọc điểm của em lớp A', '42501');
select pg_temp.want((select count(*) from students where id = pg_temp.u('hs', 1)) = 0, 'GV B không đọc được hàng của em lớp A');

select pg_temp.act_as(4);
select pg_temp.want_error(pg_temp.entry(1, 990, null, null), 'học viên: tự nhập điểm đầu vào', '42501');
select pg_temp.want_error(pg_temp.dates(1, '2027-01-05', null), 'học viên: đặt ngày lớp', '42501');
select pg_temp.want_error(format('select student_profile_header(%L)', pg_temp.u('hs', 1)), 'học viên: đọc điểm qua đầu trang', '42501');
select pg_temp.want((select count(*) from students) = 0, 'học viên không đọc được bảng students, kể cả hàng của mình');

select pg_temp.act_as(5);
select pg_temp.want_error(pg_temp.entry(3, 500, null, null), 'GV bị khoá: điểm của em lớp mình', '42501');
select pg_temp.want_error(pg_temp.dates(4, '2027-01-05', null), 'GV bị khoá: ngày lớp mình', '42501');

reset role;
set local role anon;
select pg_temp.want_error(pg_temp.entry(1, 500, null, null), 'anon: nhập điểm', '42501');
select pg_temp.want_error(pg_temp.dates(1, '2027-01-05', null), 'anon: đặt ngày', '42501');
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
  raise notice '  ✓ %/% phép thử ngày lớp và điểm đầu vào đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
