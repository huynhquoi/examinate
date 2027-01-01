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
  $f$ select md5('tuition-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;
create function pg_temp.today() returns date language sql as $f$ select (now() at time zone 'Asia/Saigon')::date $f$;
create function pg_temp.add_sql(p_req integer, p_class integer, p_hs integer, p_kind text, p_amount integer,
                                p_on date default pg_temp.today(), p_method text default 'cash', p_note text default null) returns text language sql as
  $f$ select format('select tuition_entry_add(%L, %L, %L, %L, %L, %L, %L, %L)',
                    pg_temp.u('req', p_req), pg_temp.u('class', p_class), pg_temp.u('hs', p_hs), p_kind, p_amount, p_on, p_method, p_note) $f$;
create function pg_temp.fee_sql(p_class integer, p_fee integer) returns text language sql as
  $f$ select format('select class_tuition_fee_set(%L, %L)', pg_temp.u('class', p_class), p_fee) $f$;
create function pg_temp.override_sql(p_class integer, p_hs integer, p_amount integer, p_reason text default 'lý do') returns text language sql as
  $f$ select format('select tuition_override_set(%L, %L, %L, %L)', pg_temp.u('class', p_class), pg_temp.u('hs', p_hs), p_amount, p_reason) $f$;
-- Reads through the RPC, so it needs a caller who manages the class.
create function pg_temp.entry(p_class integer, p_hs integer, p_nth integer default 1) returns jsonb language sql as
  $f$ select class_tuition_entries(pg_temp.u('class', p_class), pg_temp.u('hs', p_hs)) -> (p_nth - 1) $f$;
create function pg_temp.void_sql(p_entry jsonb, p_reason text default 'ghi nhầm') returns text language sql as
  $f$ select format('select tuition_entry_void(%L, %L)', p_entry ->> 'id', p_reason) $f$;
create function pg_temp.hs(p_class integer, p_hs integer) returns jsonb language sql as
  $f$ select e from jsonb_array_elements(class_tuition(pg_temp.u('class', p_class)) -> 'students') e where (e ->> 'student_id')::uuid = pg_temp.u('hs', p_hs) $f$;
-- "member/due/net/outstanding/overpaid/left_net"
create function pg_temp.row(p_class integer, p_hs integer) returns text language sql as
  $f$ select concat_ws('/', r ->> 'is_member', coalesce(r ->> 'due', '-'), r ->> 'net', r ->> 'outstanding', r ->> 'overpaid', r ->> 'left_net')
        from pg_temp.hs(p_class, p_hs) r $f$;
create function pg_temp.totals(p_class integer) returns jsonb language sql as
  $f$ select class_tuition(pg_temp.u('class', p_class)) -> 'totals' $f$;
create function pg_temp.balanced(t jsonb) returns boolean language sql as
  $f$ select (t ->> 'due')::bigint + (t ->> 'overpaid')::bigint + (t ->> 'left_net')::bigint
           = (t ->> 'collected')::bigint + (t ->> 'outstanding')::bigint $f$;
create function pg_temp.calls(p_class integer, p_hs integer, p_entry uuid) returns table (name text, sql text) language sql as $f$
  values ('đặt mức lớp', pg_temp.fee_sql(p_class, 5)),
         ('đặt mức riêng', pg_temp.override_sql(p_class, p_hs, 5)),
         ('ghi đóng', pg_temp.add_sql(900, p_class, p_hs, 'payment', 5)),
         ('ghi đóng dữ liệu sai', pg_temp.add_sql(900, p_class, p_hs, 'x', 0)),
         ('huỷ khoản', format('select tuition_entry_void(%L, %L)', p_entry, 'x')),
         ('huỷ khoản không tồn tại', format('select tuition_entry_void(%L, %L)', pg_temp.u('entry', 999), 'x')),
         ('xem lớp', format('select class_tuition(%L)', pg_temp.u('class', p_class))),
         ('xem lịch sử', format('select class_tuition_entries(%L, null)', pg_temp.u('class', p_class)))
$f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'tuition-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5 from generate_series(1, 5) n;
-- 1, 3 (ended), 4 (no fee, empty) teacher A's; 2 teacher B's; 5 the disabled teacher's.
insert into classes (id, name, teacher_id, ended_at)
select pg_temp.u('class', n), 'Lớp học phí ' || n, pg_temp.u('user', (array[2, 3, 2, 2, 5])[n]), case when n = 3 then now() end
  from generate_series(1, 5) n;
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, pg_temp.u('class', (array[1, 1, 1, 1, 2, 3, 5])[n]),
       case when n = 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1)
  from generate_series(1, 7) n;

set local role authenticated;
select pg_temp.act_as(2);

-- Fee and overrides.
select pg_temp.want(pg_temp.row(1, 1) = 'true/-/0/0/0/0', 'chưa đặt mức: phải đóng là NULL', pg_temp.row(1, 1));
select pg_temp.want((pg_temp.totals(1) ->> 'unset_count')::int = 4, 'đếm đủ 4 em chưa có mức');
select pg_temp.want_ok(pg_temp.fee_sql(1, 1000), 'đặt mức lớp');
select pg_temp.want_ok(pg_temp.override_sql(1, 2, 600, '  anh em  '), 'đặt mức riêng');
select pg_temp.want_ok(pg_temp.override_sql(1, 3, 0, 'miễn phí'), 'mức riêng 0 đồng');
select pg_temp.want(pg_temp.hs(1, 2) ->> 'override_reason' = 'anh em', 'lý do được cắt khoảng trắng');
select pg_temp.want_ok(pg_temp.fee_sql(1, 1200), 'đổi mức lớp');
select pg_temp.want(pg_temp.row(1, 1) = 'true/1200/0/1200/0/0' and pg_temp.row(1, 2) = 'true/600/0/600/0/0' and pg_temp.row(1, 3) = 'true/0/0/0/0/0',
  'đổi mức lớp không đụng mức riêng, mức 0 khác chưa đặt');
select pg_temp.want_ok(pg_temp.fee_sql(1, null), 'bỏ mức lớp');
select pg_temp.want(pg_temp.row(1, 1) = 'true/-/0/0/0/0' and pg_temp.row(1, 3) = 'true/0/0/0/0/0', 'bỏ mức lớp: mức riêng còn nguyên');
select pg_temp.want((pg_temp.totals(1) ->> 'unset_count')::int = 2, 'mức 0 không bị đếm là chưa đặt');
select pg_temp.want_ok(pg_temp.fee_sql(1, 1000), 'đặt lại mức lớp');
select pg_temp.want_ok(pg_temp.override_sql(1, 3, null, null), 'bỏ mức riêng không cần lý do');
select pg_temp.want(pg_temp.row(1, 3) = 'true/1000/0/1000/0/0', 'bỏ mức riêng thì về mức lớp');
select pg_temp.want_code(pg_temp.fee_sql(1, -1), 'mức lớp âm', 'fee_invalid');
select pg_temp.want_code(pg_temp.fee_sql(1, 1000000001), 'mức lớp quá 1 tỷ', 'fee_invalid');
select pg_temp.want_code(pg_temp.override_sql(1, 2, -1), 'mức riêng âm', 'amount_invalid');
select pg_temp.want_code(pg_temp.override_sql(1, 2, 5, '  '), 'mức riêng thiếu lý do', 'reason_required');
select pg_temp.want_code(pg_temp.override_sql(1, 2, 5, repeat('a', 301)), 'lý do quá dài', 'reason_too_long');
select pg_temp.want_code(pg_temp.override_sql(1, 5, 5), 'mức riêng cho em lớp khác', 'student_not_in_class');

-- Payments and refunds.
select pg_temp.want_ok(pg_temp.add_sql(1, 1, 1, 'payment', 1500, '2026-03-31', 'transfer', ' đợt 1 '), 'ghi đóng 1500');
select pg_temp.want(pg_temp.row(1, 1) = 'true/1000/1500/0/500/0', 'đóng thừa 500', pg_temp.row(1, 1));
select pg_temp.want(pg_temp.entry(1, 1) ->> 'note' = 'đợt 1' and pg_temp.entry(1, 1) ->> 'student_name' = 'HS 1'
  and pg_temp.entry(1, 1) ->> 'method' = 'transfer' and pg_temp.entry(1, 1) ->> 'recorded_by_name' is not null, 'khoản ghi đủ thông tin');
select pg_temp.want_ok(pg_temp.add_sql(1, 1, 1, 'payment', 1500, '2026-03-31', 'transfer', 'đợt 1'), 'gửi lại cùng yêu cầu');
select pg_temp.want(jsonb_array_length(class_tuition_entries(pg_temp.u('class', 1), pg_temp.u('hs', 1))) = 1, 'gửi lại chỉ có một dòng');
select pg_temp.want_code(pg_temp.add_sql(1, 1, 1, 'payment', 1501, '2026-03-31', 'transfer', 'đợt 1'), 'cùng yêu cầu, khác số tiền', 'request_conflict');
select pg_temp.want_code(pg_temp.add_sql(1, 3, 6, 'payment', 1500, '2026-03-31', 'transfer', 'đợt 1'), 'cùng yêu cầu, khác lớp', 'request_conflict');
select pg_temp.act_as(1);
select pg_temp.want_code(pg_temp.add_sql(1, 1, 1, 'payment', 1500, '2026-03-31', 'transfer', 'đợt 1'), 'cùng yêu cầu, khác người ghi', 'request_conflict');
select pg_temp.act_as(2);
select pg_temp.want_code(pg_temp.add_sql(2, 1, 1, 'refund', 1501), 'hoàn quá số đã đóng', 'refund_exceeds_paid');
select pg_temp.want_ok(pg_temp.add_sql(2, 1, 1, 'refund', 700, '2026-04-01'), 'hoàn 700');
select pg_temp.want(pg_temp.row(1, 1) = 'true/1000/800/200/0/0', 'hoàn xong còn nợ 200', pg_temp.row(1, 1));
select pg_temp.want_code(pg_temp.void_sql(pg_temp.entry(1, 1, 2)), 'huỷ khoản đóng làm số ròng âm', 'void_makes_negative');
select pg_temp.want_code(pg_temp.void_sql(pg_temp.entry(1, 1, 1), ' '), 'huỷ thiếu lý do', 'reason_required');
select pg_temp.want_code(pg_temp.void_sql(pg_temp.entry(1, 1, 1), repeat('a', 301)), 'huỷ lý do quá dài', 'reason_too_long');
select pg_temp.want_ok(pg_temp.void_sql(pg_temp.entry(1, 1, 1)), 'huỷ khoản hoàn');
select pg_temp.want_code(pg_temp.void_sql(pg_temp.entry(1, 1, 1)), 'huỷ lần hai', 'entry_already_voided');
select pg_temp.want(pg_temp.row(1, 1) = 'true/1000/1500/0/500/0', 'dòng đã huỷ không tính', pg_temp.row(1, 1));
select pg_temp.want(jsonb_array_length(class_tuition_entries(pg_temp.u('class', 1), pg_temp.u('hs', 1))) = 2
  and pg_temp.entry(1, 1) ->> 'void_reason' = 'ghi nhầm' and pg_temp.entry(1, 1) ->> 'voided_by_name' is not null, 'dòng đã huỷ vẫn ở lịch sử');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'x', 1), 'loại sai', 'kind_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, null, 1), 'loại NULL', 'kind_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 0), 'số tiền 0', 'amount_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', null), 'số tiền NULL', 'amount_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1000000001), 'số tiền quá 1 tỷ', 'amount_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1, pg_temp.today() + 1), 'ngày mai', 'date_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1, '2019-12-31'), 'trước 2020', 'date_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1, null), 'ngày NULL', 'date_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1, pg_temp.today(), 'thẻ'), 'hình thức sai', 'method_invalid');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 1, 'payment', 1, pg_temp.today(), 'cash', repeat('a', 301)), 'ghi chú quá dài', 'note_too_long');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 5, 'payment', 1), 'em chưa từng ở lớp', 'student_not_in_class');
select pg_temp.want_code(pg_temp.add_sql(3, 1, 99, 'payment', 1), 'học viên không có thật', 'student_not_in_class');
select pg_temp.want_code(pg_temp.add_sql(null, 1, 1, 'payment', 1), 'thiếu mã yêu cầu', 'request_conflict');
select pg_temp.want_ok(pg_temp.add_sql(4, 1, 2, 'payment', 600), 'em 2 đóng đủ mức riêng');
select pg_temp.want_ok(pg_temp.add_sql(5, 1, 3, 'payment', 300), 'em 3 đóng một phần');

-- Leaving and changing class.
reset role;
update students set class_id = pg_temp.u('class', 3) where id = pg_temp.u('hs', 3);
set local role authenticated;
select pg_temp.want_ok(pg_temp.fee_sql(3, 2000), 'lớp đã kết thúc vẫn đặt được mức');
select pg_temp.want(pg_temp.row(1, 3) = 'false/-/300/0/0/300', 'em chuyển lớp: lớp cũ giữ khoản đã thu, không còn nợ', pg_temp.row(1, 3));
select pg_temp.want(pg_temp.row(3, 3) = 'true/2000/0/2000/0/0', 'em chuyển lớp: lớp mới tính theo mức lớp mới', pg_temp.row(3, 3));
select pg_temp.want_code(pg_temp.override_sql(1, 3, 5), 'mức riêng cho em đã rời lớp', 'student_not_in_class');
select pg_temp.want_ok(pg_temp.add_sql(6, 1, 3, 'payment', 50), 'em đã rời lớp vẫn ghi đóng được');
select pg_temp.want_ok(pg_temp.add_sql(7, 1, 3, 'refund', 100), 'em đã rời lớp vẫn hoàn được');
select pg_temp.want_code(pg_temp.void_sql((select e from jsonb_array_elements(class_tuition_entries(pg_temp.u('class', 1), pg_temp.u('hs', 3))) e where (e ->> 'amount')::int = 300)),
  'huỷ khoản đóng của em đã rời lớp làm số ròng âm', 'void_makes_negative');
select pg_temp.want_ok(pg_temp.add_sql(8, 3, 6, 'payment', 2500), 'lớp đã kết thúc vẫn ghi đóng được');
select pg_temp.want(pg_temp.totals(1) @> '{"due":2600,"collected":2350,"outstanding":1000,"overpaid":500,"left_net":250,"member_count":3,"debtor_count":1,"unset_count":0}',
  'tổng của lớp 1', pg_temp.totals(1)::text);
select pg_temp.want(pg_temp.balanced(pg_temp.totals(1)) and pg_temp.balanced(pg_temp.totals(3)) and pg_temp.balanced(pg_temp.totals(4)), 'đẳng thức đúng ở mọi lớp');
select pg_temp.want_ok(pg_temp.fee_sql(1, null), 'bỏ mức lớp khi đã có khoản thu');
select pg_temp.want(pg_temp.balanced(pg_temp.totals(1)) and (pg_temp.totals(1) ->> 'collected')::int = 2350, 'đẳng thức đúng khi lớp chưa đặt mức', pg_temp.totals(1)::text);
select pg_temp.want_ok(pg_temp.fee_sql(1, 1000), 'đặt lại mức lớp lần nữa');

-- Overview and months.
select pg_temp.act_as(3);
select pg_temp.want_ok(pg_temp.add_sql(9, 2, 5, 'payment', 70), 'GV B ghi đóng lớp mình');
select pg_temp.want((select array_agg(c ->> 'class_id') from jsonb_array_elements(tuition_overview(null) -> 'classes') c) = array[pg_temp.u('class', 2)::text],
  'GV B chỉ thấy lớp mình');
select pg_temp.want(jsonb_array_length(tuition_overview(pg_temp.u('user', 2)) -> 'classes') = 0, 'GV B lọc theo GV A thì không thấy gì');
select pg_temp.want((select sum((m ->> 'net')::int) from jsonb_array_elements(tuition_monthly((pg_temp.today() - interval '12 months')::date, pg_temp.today(), pg_temp.u('user', 2))) m) = 0, 'GV B lọc biểu đồ theo GV A thì toàn số 0');
select pg_temp.act_as(1);
create temp table _o as select tuition_overview(pg_temp.u('user', 2)) as o;
select pg_temp.want((select jsonb_array_length(o -> 'classes') from _o) = 3, 'admin lọc theo GV A thấy 3 lớp');
select pg_temp.want((select bool_and((o -> 'totals' ->> k)::bigint = (select sum((pg_temp.totals(n) ->> k)::bigint) from unnest(array[1, 3, 4]) n))
  from _o, unnest(array['due', 'collected', 'outstanding', 'overpaid', 'left_net', 'member_count', 'debtor_count', 'unset_count']) k), 'tổng chung bằng tổng từng lớp');
create temp table _all as select tuition_overview(null) as o;
select pg_temp.want((select jsonb_array_length(o -> 'classes') from _all) >= 5
  and (select bool_and((o -> 'totals' ->> k)::bigint = (select sum((class_tuition((c ->> 'class_id')::uuid) -> 'totals' ->> k)::bigint) from jsonb_array_elements(o -> 'classes') c))
         from _all, unnest(array['due', 'collected', 'outstanding', 'overpaid', 'left_net', 'member_count', 'debtor_count', 'unset_count']) k)
  and (select pg_temp.balanced(o -> 'totals') from _all), 'admin không lọc: tổng chung bằng tổng mọi lớp');
select pg_temp.want((select array_agg((d ->> 'outstanding')::int) from _o, jsonb_array_elements(o -> 'debtors') d) = array[2000, 1000], 'danh sách nợ xếp nhiều trước');
select pg_temp.want((select jsonb_agg(m) from jsonb_array_elements(tuition_monthly('2026-02-15', '2026-05-01', pg_temp.u('user', 2))) m)
  = '[{"month":"2026-02","paid":0,"refunded":0,"net":0},{"month":"2026-03","paid":1500,"refunded":0,"net":1500},{"month":"2026-04","paid":0,"refunded":0,"net":0},{"month":"2026-05","paid":0,"refunded":0,"net":0}]',
  'tháng tính theo ngày đóng, đủ tháng 0 đồng, bỏ khoản đã huỷ');
select pg_temp.want(jsonb_array_length(tuition_monthly('2025-01-01', '2026-12-31', null)) = 24, '24 tháng thì được');
select pg_temp.want_code('select tuition_monthly(''2025-01-01'', ''2027-01-01'', null)', '25 tháng', 'range_invalid');
select pg_temp.want_code('select tuition_monthly(''2026-02-01'', ''2026-01-01'', null)', 'ngược khoảng', 'range_invalid');
select pg_temp.want_code('select tuition_monthly(null, ''2026-01-01'', null)', 'khoảng NULL', 'range_invalid');
select pg_temp.want_code('select tuition_monthly(''-infinity'', ''2026-01-01'', null)', 'khoảng vô hạn', 'range_invalid');

-- Permissions.
select pg_temp.act_as(2);
create temp table _e as select (pg_temp.entry(1, 2) ->> 'id')::uuid as id;
grant select on _e to anon;
select pg_temp.want_error('select * from tuition_entries', 'GV đọc thẳng sổ thu', '42501');
select pg_temp.want_error('select * from class_tuition_overrides', 'GV đọc thẳng mức riêng', '42501');
select pg_temp.want_error('update classes set tuition_fee = 1', 'GV ghi thẳng mức lớp', '42501');
select pg_temp.want_error('select * from tuition_student_rows(array[]::uuid[])', 'GV gọi hàm nội bộ từng em', '42501');
select pg_temp.want_error('select * from tuition_class_totals(array[]::uuid[])', 'GV gọi hàm nội bộ tổng lớp', '42501');
select pg_temp.want_error(c.sql, 'lớp không tồn tại: ' || c.name, '42501') from pg_temp.calls(99, 1, pg_temp.u('entry', 999)) c;
select pg_temp.act_as(3);
select pg_temp.want_error(c.sql, 'GV B với lớp của GV A: ' || c.name, '42501') from _e, pg_temp.calls(1, 2, _e.id) c;
select pg_temp.act_as(4);
select pg_temp.want_error(c.sql, 'học viên với lớp mình: ' || c.name, '42501') from _e, pg_temp.calls(1, 1, _e.id) c;
select pg_temp.want_error('select tuition_overview(null)', 'học viên xem tổng', '42501');
select pg_temp.want_error('select tuition_monthly(''2026-01-01'', ''2026-02-01'', null)', 'học viên xem theo tháng', '42501');
select pg_temp.act_as(5);
select pg_temp.want_error(c.sql, 'GV bị khoá với lớp mình: ' || c.name, '42501') from _e, pg_temp.calls(5, 7, _e.id) c;
select pg_temp.want_error('select tuition_overview(null)', 'GV bị khoá xem tổng', '42501');
select pg_temp.want_error('select tuition_monthly(''2026-01-01'', ''2026-02-01'', null)', 'GV bị khoá xem theo tháng', '42501');
set local role anon;
select pg_temp.want_error(c.sql, 'anon: ' || c.name, '42501') from _e, pg_temp.calls(1, 1, _e.id) c;
select pg_temp.want_error('select tuition_overview(null)', 'anon xem tổng', '42501');
select pg_temp.want_error('select tuition_monthly(''2026-01-01'', ''2026-02-01'', null)', 'anon xem theo tháng', '42501');
set local role service_role;
select pg_temp.want_error('select * from tuition_entries', 'service_role cũng không đọc thẳng sổ thu', '42501');

-- Coming back to an old class.
reset role;
update students set class_id = pg_temp.u('class', 1) where id = pg_temp.u('hs', 3);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.row(1, 3) = 'true/1000/250/750/0/0', 'em quay lại lớp cũ: khoản đã đóng được tính tiếp', pg_temp.row(1, 3));
select pg_temp.want(pg_temp.hs(3, 3) is null and pg_temp.balanced(pg_temp.totals(1)) and pg_temp.balanced(pg_temp.totals(3)), 'em quay lại lớp cũ: lớp kia không còn tính em');
select pg_temp.act_as(1);
select pg_temp.want_ok(pg_temp.add_sql(11, 1, 3, 'payment', 10), 'admin ghi đóng lớp của GV');
select pg_temp.want_ok(pg_temp.void_sql((select e from jsonb_array_elements(class_tuition_entries(pg_temp.u('class', 1), pg_temp.u('hs', 3))) e where (e ->> 'amount')::int = 10)), 'admin huỷ khoản của lớp GV');
select pg_temp.want(pg_temp.row(1, 3) = 'true/1000/250/750/0/0', 'admin huỷ xong thì số ròng về như cũ', pg_temp.row(1, 3));

-- Deleting students and classes.
reset role;
delete from students where id = pg_temp.u('hs', 2);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.row(1, 2) = 'false/-/600/0/0/600' and pg_temp.hs(1, 2) ->> 'full_name' = 'HS 2', 'xoá học viên: khoản thu và tên còn nguyên', pg_temp.row(1, 2));
select pg_temp.want((pg_temp.totals(1) ->> 'collected')::int = 2350 and pg_temp.balanced(pg_temp.totals(1)), 'xoá học viên: tổng đã thu không đổi');
select pg_temp.want_ok(pg_temp.add_sql(10, 1, 2, 'refund', 600), 'em đã bị xoá vẫn hoàn được');
select pg_temp.want(pg_temp.entry(1, 2) ->> 'student_name' = 'HS 2', 'khoản hoàn lấy tên từ khoản ghi trước');
reset role;
update students set class_id = null where class_id in (pg_temp.u('class', 1), pg_temp.u('class', 2));
select pg_temp.want_error(format('delete from classes where id = %L', pg_temp.u('class', 1)), 'lớp có khoản ghi thì không xoá được', '23503');
select pg_temp.want_ok(format('delete from classes where id = %L', pg_temp.u('class', 4)), 'lớp chưa có khoản ghi thì xoá được');
update students set created_by = pg_temp.u('user', 2) where created_by = pg_temp.u('user', 1);
update tuition_entries set recorded_by = pg_temp.u('user', 1) where id = (select id from tuition_entries where class_id = pg_temp.u('class', 1) limit 1);
select pg_temp.want_ok(format('delete from auth.users where id = %L', pg_temp.u('user', 1)), 'xoá tài khoản người ghi không vướng sổ thu');
select pg_temp.want(exists (select 1 from tuition_entries where class_id = pg_temp.u('class', 1) and recorded_by is null), 'khoản của người ghi đã xoá vẫn còn');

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
  raise notice '  ✓ %/% phép thử học phí đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
