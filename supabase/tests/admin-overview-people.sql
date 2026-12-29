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

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now() + u.age, now()
from (values
  ('c7000000-0000-4000-8000-0000000000a1'::uuid, 'aop-admin@test.local', interval '1 min'),
  ('c7000000-0000-4000-8000-0000000000a2'::uuid, 'aop-teacher@test.local', interval '2 min'),
  ('c7000000-0000-4000-8000-0000000000a3'::uuid, 'aop-student@test.local', interval '3 min'),
  ('c7000000-0000-4000-8000-0000000000a4'::uuid, 'aop-no-profile@test.local', interval '4 min'),
  ('c7000000-0000-4000-8000-0000000000a5'::uuid, 'aop-no-student@test.local', interval '5 min'),
  ('c7000000-0000-4000-8000-0000000000a6'::uuid, 'aop-off-admin@test.local', interval '6 min')
) as u(id, email, age);

create temp table _before as
  select (select count(*) from classes) as classes;
grant select on _before to authenticated;

insert into profiles (user_id, role, is_disabled) values
  ('c7000000-0000-4000-8000-0000000000a1', 'admin', false),
  ('c7000000-0000-4000-8000-0000000000a2', 'teacher', false),
  ('c7000000-0000-4000-8000-0000000000a3', 'student', false),
  ('c7000000-0000-4000-8000-0000000000a5', 'student', false),
  ('c7000000-0000-4000-8000-0000000000a6', 'admin', true);

insert into classes (id, name, teacher_id) values
  ('c7000000-0000-4000-8000-0000000000c1', 'AOP lớp', 'c7000000-0000-4000-8000-0000000000a2');

insert into students (id, full_name, student_code, created_by, user_id, class_id, created_at) values
  ('c7000000-0000-4000-8000-000000000051', 'Aop Admin', null, 'c7000000-0000-4000-8000-0000000000a1', 'c7000000-0000-4000-8000-0000000000a1', null, now()),
  ('c7000000-0000-4000-8000-000000000052', 'Aop Giáo Viên', null, 'c7000000-0000-4000-8000-0000000000a1', 'c7000000-0000-4000-8000-0000000000a2', null, now()),
  ('c7000000-0000-4000-8000-000000000053', 'Aop Có Tài Khoản', null, 'c7000000-0000-4000-8000-0000000000a1', 'c7000000-0000-4000-8000-0000000000a3', 'c7000000-0000-4000-8000-0000000000c1', now()),
  ('c7000000-0000-4000-8000-000000000054', 'Aop Chưa Tài Khoản', 'AOP%01', 'c7000000-0000-4000-8000-0000000000a1', null, 'c7000000-0000-4000-8000-0000000000c1', now() + interval '7 min'),
  ('c7000000-0000-4000-8000-000000000055', 'Aop Trống Trơn', null, 'c7000000-0000-4000-8000-0000000000a1', null, null, now() + interval '8 min');

insert into exams (id, title, created_by, is_disabled) values
  ('c7000000-0000-4000-8000-0000000000e1', 'AOP đề', 'c7000000-0000-4000-8000-0000000000a1', false),
  ('c7000000-0000-4000-8000-0000000000e2', 'AOP đề ẩn', 'c7000000-0000-4000-8000-0000000000a1', true),
  ('c7000000-0000-4000-8000-0000000000e3', 'AOP đề của admin khác', 'c7000000-0000-4000-8000-0000000000a6', true);
insert into question_groups (id, exam_id, part, order_index) values
  ('c7000000-0000-4000-8000-0000000000f1', 'c7000000-0000-4000-8000-0000000000e1', 1, 1);

-- Future submitted_at keeps these rows on top of whatever the database already holds.
insert into practice_attempts (id, exam_id, student_id, scope, parts, self_timer_seconds, started_at, submitted_at,
                               duration_seconds, raw_correct, raw_total, scaled_listening, scaled_reading, total_score) values
  ('c7000000-0000-4000-8000-0000000000b1', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000053', 'full', null, 7200, now(), now() + interval '4 day', 60, 100, 200, 250, 260, 510),
  ('c7000000-0000-4000-8000-0000000000b2', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000053', 'part', '{5}', null, now(), now() + interval '3 day', 60, 20, 30, null, null, null),
  ('c7000000-0000-4000-8000-0000000000b3', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000052', 'part', '{5}', null, now(), now() + interval '9 day', 60, 30, 30, null, null, null),
  ('c7000000-0000-4000-8000-0000000000b4', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000053', 'part', '{6}', null, now(), null, null, null, null, null, null, null),
  ('c7000000-0000-4000-8000-0000000000b5', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000054', 'part', '{5}', null, now() - interval '9 day', now() - interval '8 day', 60, 3, 30, null, null, null);
insert into dictation_attempts (id, student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total,
                                correct_count, duration_seconds, submitted_at) values
  ('c7000000-0000-4000-8000-0000000000d1', 'c7000000-0000-4000-8000-000000000054', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-0000000000f1', 'auto', '[a] [b]', '["a","x"]', 2, 1, 5, now() + interval '5 day'),
  ('c7000000-0000-4000-8000-0000000000d2', 'c7000000-0000-4000-8000-000000000052', 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-0000000000f1', 'auto', '[a]', '["a"]', 1, 1, 5, now() + interval '8 day');

create function pg_temp.people(q text, r text, sort text default 'name') returns text language sql as $f$
  select coalesce(string_agg(coalesce(full_name, split_part(email, '@', 1)), ',' order by n), '')
    from (select *, row_number() over () as n from public.admin_people_page(q, r, null, null, sort, 200, 0)) p
$f$;
create function pg_temp.total(r text, no_class boolean) returns bigint language sql as $f$
  select coalesce(max(total), 0) from public.admin_people_page(null, r, null, no_class, null, 1, 0)
$f$;
grant execute on function pg_temp.people(text, text, text), pg_temp.total(text, boolean) to authenticated;

\o /dev/null

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

select pg_temp.want((select count(*) = 1 and bool_and(not has_account and user_id is null and role = 'student') from admin_people_page('Aop Chưa', null, null, null, null, 50, 0)), 'học viên chưa có tài khoản hiện đúng một lần');
select pg_temp.want((select count(*) = 1 from admin_people_page('Aop Có Tài', null, null, null, null, 50, 0)), 'học viên có tài khoản hiện đúng một lần');
select pg_temp.want((select count(*) = 8 and min(total) = 8 from admin_people_page('aop', null, null, null, null, 200, 0)), 'không lọc: đủ mọi người');
select pg_temp.want(pg_temp.people('aop', 'teacher') = 'Aop Giáo Viên', 'lọc teacher');
select pg_temp.want((select count(*) = 3 from admin_people_page('aop', 'student', null, null, null, 200, 0)), 'lọc student gồm cả em chưa có tài khoản, không gồm hồ sơ thiếu');
select pg_temp.want((select count(*) = 2 from admin_people_page('aop', 'admin', null, null, null, 200, 0)), 'lọc admin gồm cả admin bị vô hiệu');
select pg_temp.want((select count(*) = 2 and bool_and(not has_account) from admin_people_page('aop', 'no-account', null, null, null, 200, 0)), 'lọc no-account');
select pg_temp.want((select count(*) = 2 and bool_and(is_orphan) from admin_people_page('aop', 'orphan', null, null, null, 200, 0)), 'lọc orphan');
select pg_temp.want(pg_temp.people('aop', 'khong-co') = '', 'role lạ → 0 hàng');
select pg_temp.want((select count(*) = 2 from admin_people_page('aop', null, 'c7000000-0000-4000-8000-0000000000c1', null, null, 200, 0)), 'lọc theo lớp');
select pg_temp.want((select count(*) = 1 and min(full_name) = 'Aop Trống Trơn' from admin_people_page('aop', null, null, true, null, 200, 0)), 'chưa xếp lớp: không lẫn giáo viên, admin, tài khoản thiếu hồ sơ');
select pg_temp.want(pg_temp.people(' AOP%01 ', null) = 'Aop Chưa Tài Khoản' and pg_temp.people('aop%tài', null) = '', 'tìm theo mã, % là chữ thường');
select pg_temp.want(pg_temp.people('aop', 'no-account', '-created') = 'Aop Trống Trơn,Aop Chưa Tài Khoản', 'sắp mới nhất trước');
select pg_temp.want(pg_temp.people('aop', 'no-account', 'created') = 'Aop Chưa Tài Khoản,Aop Trống Trơn', 'sắp cũ nhất trước');
select pg_temp.want(pg_temp.people('aop', 'no-account', '-name') = 'Aop Trống Trơn,Aop Chưa Tài Khoản' and pg_temp.people('aop', 'no-account', 'la') = 'Aop Chưa Tài Khoản,Aop Trống Trơn', 'sắp theo tên, giá trị lạ → tên tăng');
select pg_temp.want((select count(*) = 2 and min(total) = 8 from admin_people_page('aop', null, null, null, null, 2, 4)), 'phân trang: 2 hàng, total đủ');
select pg_temp.want((select count(distinct coalesce(student_id, user_id)) = 8 from (select * from admin_people_page('aop', null, null, null, null, 4, 0) union all select * from admin_people_page('aop', null, null, null, null, 4, 4)) p), 'hai trang không trùng không sót');
select pg_temp.want((select count(*) = 1 from admin_people_page('aop', null, null, null, null, -5, -5)), 'limit/offset âm bị kẹp');
select pg_temp.want((select class_name = 'AOP lớp' from admin_people_page('Aop Chưa', null, null, null, null, 1, 0)) and (select class_count = 1 from admin_people_page('aop-teacher', null, null, null, null, 1, 0)), 'có tên lớp và số lớp đang dạy');

create temp table _o as select public.admin_overview() as o;
select pg_temp.want((select (o->'counts'->>'students')::bigint = pg_temp.total('student', null) from _o), 'Tổng quan: số học viên = số hàng của danh sách');
select pg_temp.want((select (o->'todo'->>'studentsNoClass')::bigint = pg_temp.total(null, true) from _o), 'Tổng quan: chưa xếp lớp = danh sách lọc');
select pg_temp.want((select (o->'todo'->>'studentsNoAccount')::bigint = pg_temp.total('no-account', null) from _o), 'Tổng quan: chưa có tài khoản = danh sách lọc');
select pg_temp.want((select (o->'todo'->>'orphanAccounts')::bigint = pg_temp.total('orphan', null) from _o), 'Tổng quan: thiếu hồ sơ = danh sách lọc');
select pg_temp.want((select (o->'counts'->>'exams')::bigint = 2 and (o->'counts'->>'hiddenExams')::bigint = 1 and (o->'counts'->>'classes')::bigint = b.classes + 1 from _o, _before b), 'Tổng quan: đề và đề ẩn của chính mình, lớp');
select pg_temp.want((select o->'recent'->0->>'id' = 'c7000000-0000-4000-8000-0000000000d1' and o->'recent'->0->>'kind' = 'dictation' and o->'recent'->1->>'id' = 'c7000000-0000-4000-8000-0000000000b1' and (o->'recent'->1->>'score')::int = 510 and o->'recent'->2->>'id' = 'c7000000-0000-4000-8000-0000000000b2' from _o), 'lượt gần đây: đúng thứ tự, gộp ba loại');
select pg_temp.want((select o::text not like '%c7000000-0000-4000-8000-0000000000b3%' and o::text not like '%c7000000-0000-4000-8000-0000000000d2%' and o::text not like '%c7000000-0000-4000-8000-0000000000b4%' from _o), 'lượt gần đây: bỏ lượt của giáo viên và lượt đang dở');
select pg_temp.want((select jsonb_array_length(o->'recent') <= 10 from _o), 'lượt gần đây: tối đa 10');
select pg_temp.want_error('select * from public.admin_people()', 'không ai gọi thẳng được admin_people', '42501');

reset role;
create temp table _n as select count(*) as n from practice_attempts pa join students s on s.id = pa.student_id
  where pa.submitted_at >= now() - interval '7 days' and not exists (select 1 from profiles p where p.user_id = s.user_id and p.role <> 'student');
select pg_temp.want((select (o->'counts'->>'submissions7d')::bigint = n and n >= 2 from _o, _n), 'nộp 7 ngày: bỏ lượt cũ và lượt của giáo viên');
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select pg_temp.want(pg_temp.people(null, null) = '', 'teacher: danh sách 0 hàng');
select pg_temp.want_error('select public.admin_overview()', 'teacher: tổng quan bị từ chối', '42501');
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select pg_temp.want(pg_temp.people(null, null) = '', 'student: danh sách 0 hàng');
select pg_temp.want_error('select public.admin_overview()', 'student: tổng quan bị từ chối', '42501');
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a6","role":"authenticated"}', true);
select pg_temp.want(pg_temp.people(null, null) = '', 'admin bị vô hiệu: danh sách 0 hàng');
select pg_temp.want_error('select public.admin_overview()', 'admin bị vô hiệu: tổng quan bị từ chối', '42501');

reset role;

-- Same-named students and ten recent attempts: paging must neither repeat nor skip, and recent is capped at 10.
insert into students (id, full_name, student_code, created_by, user_id, class_id, created_at) values
  ('c7000000-0000-4000-8000-000000000061', 'Aop Trùng Tên', null, 'c7000000-0000-4000-8000-0000000000a1', null, null, now() + interval '11 min'),
  ('c7000000-0000-4000-8000-000000000062', 'Aop Trùng Tên', null, 'c7000000-0000-4000-8000-0000000000a1', null, null, now() + interval '12 min');
insert into practice_attempts (id, exam_id, student_id, scope, parts, self_timer_seconds, started_at, submitted_at,
                               duration_seconds, raw_correct, raw_total)
select gen_random_uuid(), 'c7000000-0000-4000-8000-0000000000e1', 'c7000000-0000-4000-8000-000000000053', 'part', '{5}',
       null, now(), now() + interval '20 day' + i * interval '1 hour', 60, 1, 2
  from generate_series(1, 10) i;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select pg_temp.want(pg_temp.people('%', null) = 'Aop Chưa Tài Khoản', '% là ký tự thường: khớp mã AOP%01');
select pg_temp.want(pg_temp.people('_', null) = '', '_ là ký tự thường: không khớp gì');
select pg_temp.want(pg_temp.people('aop\', null) = '', 'dấu \ cuối chuỗi không gây lỗi, không khớp gì');
select pg_temp.want(pg_temp.people('AOP CÓ', null) = 'Aop Có Tài Khoản', 'tìm không phân biệt hoa thường với tiếng Việt');
select pg_temp.want((select count(*) from admin_people_page(null, null, null, null, null, null, null)) = (select count(*) from admin_people_page(null, null, null, null, null, 50, 0)), 'mọi tham số null → mặc định 50 hàng, offset 0');
select pg_temp.want((select count(*) from admin_people_page('aop', null, null, false, null, 200, 0)) = (select count(*) from admin_people_page('aop', null, null, null, null, 200, 0)), 'p_no_class = false giống không lọc');
select pg_temp.want((select count(*) from admin_people_page('aop', null, 'c7000000-0000-4000-8000-0000000000c1', true, null, 200, 0)) = 0, 'lớp và chưa xếp lớp cùng lúc → rỗng');
select pg_temp.want((select count(*) from admin_people_page('aop', null, null, null, null, 50, 100)) = 0, 'offset quá cuối → 0 hàng (UI tự về trang 1)');
select pg_temp.want((select count(*) from admin_people_page('aop', null, null, null, null, 0, 0)) = 1, 'limit 0 bị kẹp thành 1');
select pg_temp.want((select count(distinct student_id) = 2 and count(*) = 2 from (
                       select * from admin_people_page('Trùng Tên', null, null, null, null, 1, 0)
                       union all select * from admin_people_page('Trùng Tên', null, null, null, null, 1, 1)) p), 'tên trùng: hai trang không lặp, không sót');
select pg_temp.want((select jsonb_array_length(admin_overview() -> 'recent') = 10), 'lượt gần đây đúng 10 khi có nhiều hơn 10');

select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select pg_temp.want((select count(*) = 0 from admin_people_page('aop', 'student', 'c7000000-0000-4000-8000-0000000000c1', false, '-name', 10, 0)), 'teacher gọi đủ tham số → rỗng');
select set_config('request.jwt.claims', '{"sub":"c7000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select pg_temp.want((select count(*) = 0 from admin_people_page('aop', 'student', 'c7000000-0000-4000-8000-0000000000c1', false, '-name', 10, 0)), 'student gọi đủ tham số → rỗng');
reset role;

set local role anon;
do $$ begin
  perform * from public.admin_people_page(null, null, null, null, null, 50, 0);
  raise exception 'anon gọi được admin_people_page';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.admin_overview();
  raise exception 'anon gọi được admin_overview';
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
  raise notice '  ✓ %/% phép thử admin_overview + admin_people_page đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
