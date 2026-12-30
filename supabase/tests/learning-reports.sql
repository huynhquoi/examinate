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

create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text, expected_msg text default null)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
    if left(actual, length(expected_sqlstate)) = expected_sqlstate and msg = coalesce(expected_msg, msg) then
      insert into _r values (label, true);
    else
      insert into _r values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', concat_ws(' ', expected_sqlstate, expected_msg), actual, msg),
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
  $f$ select md5('report-' || p_kind || p_n)::uuid $f$;
create function pg_temp.act_as(p_n integer) returns void language sql as
  $f$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('user', p_n), 'role', 'authenticated')::text, true) $f$;
create function pg_temp.new(p_n integer, p_from text, p_to text, p_copy uuid default null) returns text language sql as
  $f$ select format('select learning_report_create(%L, %L, %L, %L)', pg_temp.u('hs', p_n), p_from, p_to, p_copy) $f$;
-- The draft made for student n, kept in a table so that later calls can name it.
create temp table _draft (n integer, id uuid);
grant all on _draft to authenticated, anon;
create function pg_temp.d(p_n integer) returns uuid language sql stable as $f$ select id from _draft where n = p_n $f$;
create function pg_temp.got(p_n integer) returns jsonb language sql as $f$ select learning_report_get(pg_temp.d(p_n)) $f$;
create function pg_temp.save(p_n integer, p_from text, p_to text, p_attempt uuid, p_comments text) returns text language sql as
  $f$ select format('select learning_report_save(%L, %L, %L, %L, %L, %L)', pg_temp.d(p_n), p_from, p_to, p_attempt, p_comments,
                    learning_report_get(pg_temp.d(p_n)) ->> 'updated_at') $f$;
create function pg_temp.fin(p_n integer) returns text language sql as
  $f$ select format('select learning_report_finalize(%L, %L)', pg_temp.d(p_n), learning_report_get(pg_temp.d(p_n)) ->> 'updated_at') $f$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
select pg_temp.u('user', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'report-' || n || '@test.local', 'x', now(), now(), now(), '', '', '', '', '', '', '', ''
  from generate_series(1, 5) n;
-- 1 admin, 2 teacher A, 3 teacher B, 4 student, 5 disabled teacher.
insert into profiles (user_id, role, is_disabled)
select pg_temp.u('user', n), (array['admin', 'teacher', 'teacher', 'student', 'teacher'])[n], n = 5 from generate_series(1, 5) n;
insert into classes (id, name, teacher_id)
select pg_temp.u('class', n), 'Lớp báo cáo ' || n, pg_temp.u('user', (array[2, 3, 5])[n]) from generate_series(1, 3) n;
-- 1 has the student account, 2 is in teacher B's class, 3 in the disabled teacher's, 4 in no class, 5 a classmate of 1.
insert into students (id, full_name, class_id, user_id, created_by)
select pg_temp.u('hs', n), 'HS ' || n, case when n = 4 then null else pg_temp.u('class', (array[1, 2, 3, null, 1])[n]) end,
       case n when 1 then pg_temp.u('user', 4) end, pg_temp.u('user', 1) from generate_series(1, 5) n;
insert into exams (id, title, created_by) values (pg_temp.u('exam', 1), 'Đề báo cáo', pg_temp.u('user', 1));
-- 1 inside the period, 2 after it, 3 a Part attempt, 4 a classmate's, 5 not submitted.
insert into practice_attempts (id, exam_id, student_id, scope, parts, started_at, submitted_at, scaled_listening, scaled_reading, total_score) values
  (pg_temp.u('att', 1), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-05 08:00+07', '2026-11-05 10:00+07', 300, 250, 550),
  (pg_temp.u('att', 2), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-12-05 08:00+07', '2026-12-05 10:00+07', 400, 300, 700),
  (pg_temp.u('att', 3), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'part', '{5}', '2026-11-05 08:00+07', '2026-11-05 10:00+07', null, null, null),
  (pg_temp.u('att', 4), pg_temp.u('exam', 1), pg_temp.u('hs', 5), 'full', null, '2026-11-05 08:00+07', '2026-11-05 10:00+07', 100, 100, 200),
  (pg_temp.u('att', 5), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', null, '2026-11-06 08:00+07', null, null, null, null);
insert into assignments (id, class_id, kind, exam_id, created_at, due_at, assigned_by)
values (pg_temp.u('asg', 1), pg_temp.u('class', 1), 'exam', pg_temp.u('exam', 1), '2026-11-04 08:00+07', '2026-11-10 08:00+07', pg_temp.u('user', 2));

-- Nothing here may be reached except through the six RPCs.
select pg_temp.want(not has_table_privilege(r, 'public.learning_reports', p), format('%s không có quyền %s trên bảng', r, p))
  from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p;
select pg_temp.want(not has_function_privilege(r, p.oid, 'execute'), format('%s không gọi được hàm nội bộ %s', r, p.proname))
  from unnest(array['anon', 'authenticated', 'service_role']) r, pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('learning_report_data', 'learning_report_gate', 'learning_report_attempt_ok', 'learning_report_lock_draft', 'learning_report_comments_ok');
select pg_temp.want(count(*) = 5, 'thấy đủ năm hàm nội bộ') from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('learning_report_data', 'learning_report_gate', 'learning_report_attempt_ok', 'learning_report_lock_draft', 'learning_report_comments_ok');
select pg_temp.want(not has_function_privilege('anon', p.oid, 'execute'), 'anon không gọi được ' || p.proname)
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'learning\_report\_%';

set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(learning_report_list(pg_temp.u('hs', 1)) = '[]'::jsonb, 'chưa có báo cáo thì danh sách rỗng');
insert into _draft select 1, (learning_report_create(pg_temp.u('hs', 1), '2026-11-02', '2026-11-15') ->> 'id')::uuid;
select pg_temp.want(pg_temp.got(1) ->> 'status' = 'draft' and pg_temp.got(1) #>> '{data,class,name}' = 'Lớp báo cáo 1', 'giáo viên của lớp tạo và đọc được nháp');
select pg_temp.want((r ->> 'created')::boolean is false and (r ->> 'id')::uuid = pg_temp.d(1), 'đã có nháp thì trả lại nháp đó')
  from learning_report_create(pg_temp.u('hs', 1), '2026-01-01', '2026-01-02') r;
select pg_temp.want(pg_temp.got(1) ->> 'period_from' = '2026-11-02', 'gọi tạo lần hai không đổi kỳ của nháp');
select pg_temp.want_error(pg_temp.new(4, '2026-11-02', '2026-11-15'), 'giáo viên: em chưa có lớp', '42501');
select pg_temp.want_error(pg_temp.new(5, '2026-11-15', '2026-11-02'), 'ngày cuối trước ngày đầu', '22023');
select pg_temp.want_error(pg_temp.new(5, null, '2026-11-02'), 'thiếu ngày đầu', '22023');
select pg_temp.want_error(pg_temp.new(5, '2024-01-01', '2026-12-30'), 'kỳ dài quá 730 ngày', '22023');
select pg_temp.want_error(pg_temp.new(5, '2026-01-01', 'infinity'), 'ngày vô hạn', '22023');
select pg_temp.want_error(pg_temp.new(5, '2026-11-02', '2026-11-15', pg_temp.d(1)), 'chép từ báo cáo của em khác', '22023');
select pg_temp.act_as(1);
select pg_temp.want_error(pg_temp.new(4, '2026-11-02', '2026-11-15'), 'admin: em chưa có lớp', '22023');
select pg_temp.want_error(pg_temp.new(99, '2026-11-02', '2026-11-15'), 'admin: học viên không tồn tại', '42501');
select pg_temp.want_error(format('select learning_report_get(%L)', pg_temp.u('none', 1)), 'admin: báo cáo không tồn tại', '42501');
select pg_temp.want_ok(format('select learning_report_get(%L)', pg_temp.d(1)), 'admin đọc được báo cáo của mọi lớp');

-- Everyone else is refused by every RPC, with the same error for a real and a made-up report.
reset role;
create temp table _calls as
select x.label, x.call from (values
  ('list', format('select learning_report_list(%L)', pg_temp.u('hs', 1))),
  ('create', format('select learning_report_create(%L, %L, %L)', pg_temp.u('hs', 1), '2026-11-02', '2026-11-15')),
  ('get', format('select learning_report_get(%L)', pg_temp.d(1))),
  ('save', format('select learning_report_save(%L, %L, %L, null, %L, now())', pg_temp.d(1), '2026-11-02', '2026-11-15', '{}')),
  ('finalize', format('select learning_report_finalize(%L, now())', pg_temp.d(1))),
  ('delete', format('select learning_report_delete_draft(%L)', pg_temp.d(1))),
  ('get không tồn tại', format('select learning_report_get(%L)', pg_temp.u('none', 1)))) x(label, call);
grant select on _calls to authenticated, anon;
set local role authenticated;
select pg_temp.act_as(3); select pg_temp.want_error(call, 'giáo viên B bị chặn: ' || label, '42501') from _calls;
select pg_temp.act_as(4); select pg_temp.want_error(call, 'chính học viên bị chặn: ' || label, '42501') from _calls;
select pg_temp.act_as(5); select pg_temp.want_error(call, 'giáo viên bị khoá bị chặn: ' || label, '42501') from _calls;
select pg_temp.want_error(pg_temp.new(3, '2026-11-02', '2026-11-15'), 'giáo viên bị khoá: em của chính lớp mình', '42501');
select set_config('request.jwt.claims', '', true); select pg_temp.want_error(call, 'không có JWT bị chặn: ' || label, '42501') from _calls;
set local role anon;
select pg_temp.want_error(call, 'anon bị chặn: ' || label, '42501') from _calls;
set local role authenticated;

select pg_temp.act_as(2);
select pg_temp.want_ok(pg_temp.save(1, '2026-11-02', '2026-11-15', pg_temp.u('att', 1), '{"general": "Chăm học", "message": ""}'), 'lưu nháp');
select pg_temp.want(pg_temp.got(1) #>> '{comments,general}' = 'Chăm học' and pg_temp.got(1) #>> '{data,final,total}' = '550', 'đọc lại đúng nhận xét và bài cuối khoá');
select pg_temp.want_error(format('select learning_report_save(%L, %L, %L, null, %L, %L)', pg_temp.d(1), '2026-11-02', '2026-11-15', '{}', '2020-01-01'),
                          'lưu với mốc cũ', 'P0001', 'report_changed');
select pg_temp.want_error(format('select learning_report_save(%L, %L, %L, null, %L, null)', pg_temp.d(1), '2026-11-02', '2026-11-15', '{}'),
                          'lưu không kèm mốc', 'P0001', 'report_changed');
select pg_temp.want_error(pg_temp.save(1, '2026-11-02', '2026-11-15', pg_temp.u('att', x.n), '{}'), x.label, '22023')
  from (values (2, 'bài cuối khoá ngoài kỳ'), (3, 'bài cuối khoá là bài theo Part'), (4, 'bài cuối khoá của em khác'),
               (5, 'bài cuối khoá chưa nộp'), (99, 'bài cuối khoá không tồn tại')) x(n, label);
select pg_temp.want_error(pg_temp.save(1, '2026-11-15', '2026-11-02', null, '{}'), 'lưu kỳ ngược', '22023');
select pg_temp.want_error(pg_temp.save(1, null, '2026-11-02', null, '{}'), 'lưu kỳ thiếu ngày', '22023');
select pg_temp.want_error(pg_temp.save(1, '2026-11-02', '2026-11-15', null, x.c), 'nhận xét sai dạng: ' || x.label, '22023')
  from (values ('[]', 'mảng'), ('"a"', 'chuỗi'), (null, 'null'), ('{"other": "x"}', 'ô lạ'), ('{"general": 1}', 'số'),
               ('{"general": {"a": "b"}}', 'lồng'), (jsonb_build_object('general', repeat('ạ', 2001))::text, '2001 ký tự')) x(c, label);
select pg_temp.want_ok(pg_temp.save(1, '2026-11-02', '2026-11-15', pg_temp.u('att', 1),
  jsonb_build_object('general', repeat('ạ', 2000), 'next_plan', 'Ôn Part 7')::text), 'nhận xét đúng 2000 ký tự');

-- One absence inside the period, so the snapshot has something to keep.
reset role;
insert into class_sessions (id, class_id, source, status, original_starts_at, starts_at, duration_minutes, marked_at, created_at)
values (pg_temp.u('ses', 1), pg_temp.u('class', 1), 'schedule', 'scheduled', '2026-11-05 19:00+07', '2026-11-05 19:00+07', 90, '2026-11-05 20:00+07', '2026-10-01');
insert into class_attendance (session_id, student_id, is_present, absence_reason, absence_note)
values (pg_temp.u('ses', 1), pg_temp.u('hs', 1), false, 'other', 'về quê');
set local role authenticated;

-- Preview and snapshot are the same numbers.
create temp table _kept as select pg_temp.got(1) as preview, null::jsonb as final;
select pg_temp.want_error(format('select learning_report_finalize(%L, %L)', pg_temp.d(1), '2020-01-01'), 'chốt với mốc cũ', 'P0001', 'report_changed');
create temp table _fin as select pg_temp.fin(1) as call;
select pg_temp.want_ok(call, 'chốt') from _fin;
select pg_temp.want_error(call, 'chốt lần hai cùng một nháp', 'P0001', 'report_not_draft') from _fin;
update _kept set final = pg_temp.got(1);
select pg_temp.want(final -> 'data' = preview -> 'data' and final -> 'comments' = preview -> 'comments'
                    and final -> 'final_attempt_id' = preview -> 'final_attempt_id', 'số, nhận xét và bài cuối khoá lúc chốt bằng bản xem trước') from _kept;
select pg_temp.want(final ->> 'status' = 'final' and final ->> 'version' = '1', 'bản đầu là v1') from _kept;
select pg_temp.want(final #>> '{data,attendance,absences,0,note}' = 'về quê', 'bản chốt giữ lý do nghỉ') from _kept;
select pg_temp.want_error(format('select learning_report_save(%L, %L, %L, null, %L, %L)', pg_temp.d(1), '2026-11-02', '2026-11-15', '{}',
                                 (select final ->> 'updated_at' from _kept)), 'không sửa được bản đã chốt', 'P0001', 'report_not_draft');
select pg_temp.want_error(format('select learning_report_delete_draft(%L)', pg_temp.d(1)), 'không xoá được bản đã chốt', 'P0001', 'report_not_draft');

-- A new version copies the choices of the old one.
insert into _draft select 2, (learning_report_create(pg_temp.u('hs', 1), null, null, pg_temp.d(1)) ->> 'id')::uuid;
select pg_temp.want(g -> 'comments' = k.final -> 'comments' and g ->> 'period_to' = '2026-11-15'
                    and g -> 'final_attempt_id' = k.final -> 'final_attempt_id', 'bản mới chép kỳ, bài cuối khoá và nhận xét')
  from pg_temp.got(2) g, _kept k;
select pg_temp.want_ok(pg_temp.fin(2), 'chốt bản thứ hai');
select pg_temp.want(pg_temp.got(2) ->> 'version' = '2', 'bản thứ hai là v2');
insert into _draft select 3, (learning_report_create(pg_temp.u('hs', 1), '2026-11-02', '2026-11-30') ->> 'id')::uuid;
select pg_temp.want(array(select r ->> 'status' || coalesce(r ->> 'version', '') from jsonb_array_elements(learning_report_list(pg_temp.u('hs', 1))) r)
                    = '{draft,final2,final1}', 'danh sách: nháp trước, rồi bản chốt mới nhất');
select pg_temp.want_ok(format('select learning_report_delete_draft(%L)', pg_temp.d(3)), 'xoá nháp');
select pg_temp.want(jsonb_array_length(learning_report_list(pg_temp.u('hs', 1))) = 2, 'xoá nháp giữ nguyên bản đã chốt');
insert into _draft select 4, (learning_report_create(pg_temp.u('hs', 5), '2026-11-02', '2026-11-15') ->> 'id')::uuid;
insert into _draft select 6, (learning_report_create(pg_temp.u('hs', 1), '2026-11-02', '2026-11-15') ->> 'id')::uuid;

-- A final report never changes, whatever happens around it.
reset role;
update students set full_name = 'Tên mới', entry_total = 300 where id = pg_temp.u('hs', 1);
update classes set name = 'Tên lớp mới' where id = pg_temp.u('class', 1);
update exams set title = 'Tên đề mới' where id = pg_temp.u('exam', 1);
insert into student_goals (student_id, target_total) values (pg_temp.u('hs', 1), 800);
insert into practice_attempts (id, exam_id, student_id, scope, started_at, submitted_at, scaled_listening, scaled_reading, total_score)
values (pg_temp.u('att', 6), pg_temp.u('exam', 1), pg_temp.u('hs', 1), 'full', '2026-11-07 08:00+07', '2026-11-07 10:00+07', 450, 450, 900);
delete from assignments where id = pg_temp.u('asg', 1);
update class_attendance set is_present = true, absence_reason = null, absence_note = null where session_id = pg_temp.u('ses', 1);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.got(1) = k.final, 'bản đã chốt y nguyên sau khi đổi tên, mục tiêu, bài nộp, bài giao, điểm danh') from _kept k;
select pg_temp.want(pg_temp.got(6) #>> '{data,student,name}' = 'Tên mới' and pg_temp.got(6) #>> '{data,full_count}' = '2', 'nháp thì theo dữ liệu mới');

-- Moving the student moves the right to see every report.
reset role;
update students set class_id = pg_temp.u('class', 2) where id = pg_temp.u('hs', 1);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want_error(format('select learning_report_get(%L)', pg_temp.d(1)), 'em chuyển lớp: giáo viên cũ hết quyền', '42501');
select pg_temp.act_as(3);
select pg_temp.want(pg_temp.got(1) = k.final, 'em chuyển lớp: giáo viên mới xem được bản cũ') from _kept k;
select pg_temp.want(pg_temp.got(6) #>> '{data,class,name}' = 'Tên lớp mới', 'em chuyển lớp: giáo viên mới xem được nháp cũ');
select pg_temp.want_error(pg_temp.save(6, '2026-11-02', '2026-11-15', null, '{}'), 'nháp của lớp cũ không lưu được', '22023', 'report_class_changed');
select pg_temp.want_error(pg_temp.fin(6), 'nháp của lớp cũ không chốt được', '22023', 'report_class_changed');
insert into _draft select 5, (learning_report_create(pg_temp.u('hs', 1), '2026-11-02', '2026-11-15') ->> 'id')::uuid;
select pg_temp.want(pg_temp.got(5) #>> '{data,class,name}' = 'Lớp báo cáo 2', 'nháp mới thuộc lớp mới');
select pg_temp.want_ok(pg_temp.fin(5), 'chốt ở lớp mới');
select pg_temp.want(pg_temp.got(5) ->> 'version' = '1', 'số bản tính riêng theo lớp');
select pg_temp.want_error(pg_temp.new(1, null, null, pg_temp.d(1)), 'không chép từ báo cáo của lớp khác', '22023');
select pg_temp.want_ok(format('select learning_report_delete_draft(%L)', pg_temp.d(6)), 'nháp của lớp cũ xoá được');

-- The class goes away: the final report stays whole, the draft can only be deleted.
reset role;
update students set class_id = null where class_id = pg_temp.u('class', 1);
delete from class_attendance where session_id = pg_temp.u('ses', 1);
delete from classes where id = pg_temp.u('class', 1);
delete from practice_attempts where id = pg_temp.u('att', 1);
set local role authenticated;
select pg_temp.act_as(1);
select pg_temp.want(pg_temp.got(1) = k.final, 'bản đã chốt y nguyên sau khi xoá lớp và xoá bài cuối khoá') from _kept k;
select pg_temp.want(pg_temp.got(4) -> 'data' = 'null', 'nháp của lớp đã xoá không có số liệu');
select pg_temp.want_error(pg_temp.save(4, '2026-11-02', '2026-11-15', null, '{}'), 'nháp của lớp đã xoá không lưu được', '22023', 'report_class_gone');
select pg_temp.want_error(pg_temp.fin(4), 'nháp của lớp đã xoá không chốt được', '22023', 'report_class_gone');
select pg_temp.want_ok(format('select learning_report_delete_draft(%L)', pg_temp.d(4)), 'nháp của lớp đã xoá xoá được');
reset role;
delete from students where id = pg_temp.u('hs', 1);
select pg_temp.want(not exists (select 1 from learning_reports where student_id = pg_temp.u('hs', 1)), 'xoá học viên xoá luôn báo cáo');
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
  raise notice '  ✓ %/% phép thử quyền và vòng đời báo cáo đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
