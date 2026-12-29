\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

grant all on _r to authenticated;

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       u.email, 'x', now(), now() + u.age, now()
from (values
  ('c9000000-0000-4000-8000-0000000000a1'::uuid, 'aps-admin@test.local', interval '1 min'),
  ('c9000000-0000-4000-8000-0000000000a2'::uuid, 'aps-teacher@test.local', interval '2 min'),
  ('c9000000-0000-4000-8000-0000000000a3'::uuid, 'aps-active@test.local', interval '3 min'),
  ('c9000000-0000-4000-8000-0000000000a4'::uuid, 'aps-locked@test.local', interval '4 min'),
  ('c9000000-0000-4000-8000-0000000000a5'::uuid, 'aps-no-profile@test.local', interval '5 min'),
  ('c9000000-0000-4000-8000-0000000000a6'::uuid, 'aps-orphan-locked@test.local', interval '6 min'),
  ('c9000000-0000-4000-8000-0000000000a7'::uuid, 'aps-off-admin@test.local', interval '7 min'),
  ('c9000000-0000-4000-8000-0000000000a8'::uuid, 'aps-off-teacher@test.local', interval '8 min')
) as u(id, email, age);

insert into profiles (user_id, role, is_disabled) values
  ('c9000000-0000-4000-8000-0000000000a1', 'admin', false),
  ('c9000000-0000-4000-8000-0000000000a2', 'teacher', false),
  ('c9000000-0000-4000-8000-0000000000a3', 'student', false),
  ('c9000000-0000-4000-8000-0000000000a4', 'student', true),
  ('c9000000-0000-4000-8000-0000000000a6', 'student', true),
  ('c9000000-0000-4000-8000-0000000000a7', 'admin', true),
  ('c9000000-0000-4000-8000-0000000000a8', 'teacher', true);

insert into classes (id, name, teacher_id) values
  ('c9000000-0000-4000-8000-0000000000c1', 'APS lớp', 'c9000000-0000-4000-8000-0000000000a2');

insert into students (id, full_name, student_code, created_by, user_id, class_id, created_at) values
  ('c9000000-0000-4000-8000-000000000055', 'Aps Admin', null, 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a1', null, now()),
  ('c9000000-0000-4000-8000-000000000056', 'Aps Giáo Viên', null, 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a2', null, now()),
  ('c9000000-0000-4000-8000-000000000057', 'Aps Quản Trị Khoá', null, 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a7', null, now()),
  ('c9000000-0000-4000-8000-000000000058', 'Aps Giáo Viên Khoá', null, 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a8', null, now()),
  ('c9000000-0000-4000-8000-000000000051', 'Aps Đang Dùng', 'APS%01', 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a3', 'c9000000-0000-4000-8000-0000000000c1', now()),
  ('c9000000-0000-4000-8000-000000000052', 'Aps Bị Khoá', null, 'c9000000-0000-4000-8000-0000000000a1', 'c9000000-0000-4000-8000-0000000000a4', null, now()),
  ('c9000000-0000-4000-8000-000000000053', 'Aps Chưa Tài Khoản', null, 'c9000000-0000-4000-8000-0000000000a1', null, 'c9000000-0000-4000-8000-0000000000c1', now()),
  ('c9000000-0000-4000-8000-000000000054', 'Aps Chưa Có Gì', null, 'c9000000-0000-4000-8000-0000000000a1', null, null, now());

create function pg_temp.names(q text, r text, s text, c uuid default null, nc boolean default null) returns text[] as $f$
  select coalesce(array_agg(coalesce(full_name, email) order by coalesce(full_name, email) collate "C"), '{}')
    from public.admin_people_list(q, r, s, c, nc, null, 200, 0)
$f$ language sql;

\o /dev/null

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c9000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

select pg_temp.want((select status from public.admin_people_list('aps-active@', null, null, null, null, null, 20, 0)) = 'active', 'tài khoản đang dùng → active');
select pg_temp.want((select status from public.admin_people_list('aps-locked@', null, null, null, null, null, 20, 0)) = 'disabled', 'tài khoản bị khoá → disabled');
select pg_temp.want((select status from public.admin_people_list('Aps Chưa Có Gì', null, null, null, null, null, 20, 0)) = 'no-account', 'hồ sơ không tài khoản → no-account');
select pg_temp.want((select status from public.admin_people_list('aps-no-profile@', null, null, null, null, null, 20, 0)) = 'orphan', 'tài khoản không có profiles → orphan');
select pg_temp.want((select status from public.admin_people_list('aps-orphan-locked@', null, null, null, null, null, 20, 0)) = 'orphan', 'vừa thiếu hồ sơ vừa bị khoá → orphan thắng');

select pg_temp.want(pg_temp.names('aps', null, 'active') = array['Aps Admin', 'Aps Giáo Viên', 'Aps Đang Dùng'], 'lọc active trên mọi vai trò');
select pg_temp.want(pg_temp.names('aps', 'teacher', 'disabled') = array['Aps Giáo Viên Khoá'], 'giáo viên + bị khoá');
select pg_temp.want(pg_temp.names('aps', 'student', 'disabled') = array['Aps Bị Khoá'], 'học viên + bị khoá không lẫn tài khoản thiếu hồ sơ');
select pg_temp.want(pg_temp.names('aps', 'student', 'orphan') = '{}', 'học viên + thiếu hồ sơ → rỗng');
select pg_temp.want(pg_temp.names('aps', null, 'orphan') = array['aps-no-profile@test.local', 'aps-orphan-locked@test.local'], 'thiếu hồ sơ chỉ ở mọi vai trò');
select pg_temp.want(pg_temp.names('aps', 'student', 'no-account', 'c9000000-0000-4000-8000-0000000000c1') = array['Aps Chưa Tài Khoản'], 'chưa có tài khoản + một lớp');
select pg_temp.want(pg_temp.names('aps', 'student', 'no-account', null, true) = array['Aps Chưa Có Gì'], 'chưa có tài khoản + chưa xếp lớp');
select pg_temp.want(pg_temp.names('APS%01', null, null) = array['Aps Đang Dùng'], 'tìm theo mã HV, % là chữ thường');
select pg_temp.want(pg_temp.names('aps', null, 'khong-co') = '{}', 'trạng thái lạ → rỗng, không bỏ lọc');

select pg_temp.want((select count(*) from public.admin_people_list('aps', null, null, null, null, null, null, null)) = 10, 'không truyền limit/offset vẫn chạy');
select pg_temp.want((select full_name from public.admin_people_list('aps', 'student', null, null, null, '-name', 1, 0)) = (select max(full_name) from public.admin_people_list('aps', 'student', null, null, null, null, 200, 0)), 'sắp -name: tên lớn nhất đứng đầu');
select pg_temp.want((select email from public.admin_people_list('aps-', null, null, null, null, 'created', 1, 0)) = 'aps-admin@test.local', 'sắp created: tài khoản cũ nhất đứng đầu');
select pg_temp.want((select array_agg(coalesce(student_id, user_id)) from public.admin_people_list('aps', null, null, null, null, 'khong-co', 200, 0))
  = (select array_agg(coalesce(student_id, user_id)) from public.admin_people_list('aps', null, null, null, null, null, 200, 0)), 'kiểu sắp lạ → như mặc định');
select pg_temp.want((select count(*) from public.admin_people_list('aps', null, null, null, null, null, 20, 1000)) = 0, 'offset vượt cuối → rỗng');
select pg_temp.want(not (pg_temp.names('aps', null, null, null, true) && array['aps-no-profile@test.local', 'aps-orphan-locked@test.local']), 'chưa xếp lớp không lẫn tài khoản thiếu hồ sơ');
select pg_temp.want(pg_temp.names('aps', 'admin', null) = array['Aps Admin', 'Aps Quản Trị Khoá'], 'lọc vai trò admin');
select pg_temp.want(pg_temp.names('bị khoá', 'student', null) = array['Aps Bị Khoá'], 'tìm có dấu tiếng Việt');
select pg_temp.want((select count(*) = 2 and min(total) = 10 from public.admin_people_list('aps', null, null, null, null, null, 2, 8)), 'phân trang: 2 hàng cuối, total đủ 10');
select pg_temp.want((select count(*) from public.admin_people_list('aps', null, null, null, null, null, 0, -5)) = 1, 'limit 0 và offset âm bị kẹp');

select pg_temp.want((select students from public.admin_people_counts()) = coalesce((select max(total) from public.admin_people_list(null, 'student', null, null, null, null, 1, 0)), 0), 'chip Học viên = số hàng lọc');
select pg_temp.want((select students_no_class from public.admin_people_counts()) = coalesce((select max(total) from public.admin_people_list(null, null, null, null, true, null, 1, 0)), 0), 'chip Chưa xếp lớp = số hàng lọc');
select pg_temp.want((select students_no_account from public.admin_people_counts()) = coalesce((select max(total) from public.admin_people_list(null, null, 'no-account', null, null, null, 1, 0)), 0), 'chip Chưa có tài khoản = số hàng lọc');
select pg_temp.want((select orphan_accounts from public.admin_people_counts()) = coalesce((select max(total) from public.admin_people_list(null, null, 'orphan', null, null, null, 1, 0)), 0), 'chip Thiếu hồ sơ = số hàng lọc');
select pg_temp.want((select array[c.students, c.students_no_class, c.students_no_account, c.orphan_accounts] = array[
    (o->'counts'->>'students')::bigint, (o->'todo'->>'studentsNoClass')::bigint,
    (o->'todo'->>'studentsNoAccount')::bigint, (o->'todo'->>'orphanAccounts')::bigint]
  from public.admin_people_counts() c, (select to_jsonb(public.admin_overview()) as o) x), 'bốn chip khớp trang Tổng quan');

select set_config('request.jwt.claims', '{"sub":"c9000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select pg_temp.want((select count(*) from public.admin_people_list(null, null, null, null, null, null, 200, 0)) = 0, 'giáo viên đọc danh sách → rỗng');
select pg_temp.want((select count(*) from public.admin_people_counts()) = 0, 'giáo viên đọc số đếm → không có hàng');

select set_config('request.jwt.claims', '{"sub":"c9000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select pg_temp.want((select count(*) from public.admin_people_list(null, null, null, null, null, null, 200, 0)) = 0, 'học viên đọc danh sách → rỗng');
select pg_temp.want((select count(*) from public.admin_people_counts()) = 0, 'học viên đọc số đếm → không có hàng');

select set_config('request.jwt.claims', '{"sub":"c9000000-0000-4000-8000-0000000000a7","role":"authenticated"}', true);
select pg_temp.want((select count(*) from public.admin_people_list(null, null, null, null, null, null, 200, 0)) = 0, 'admin bị khoá đọc danh sách → rỗng');
select pg_temp.want((select count(*) from public.admin_people_counts()) = 0, 'admin bị khoá đọc số đếm → không có hàng');

select set_config('request.jwt.claims', '{"sub":"c9000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
select pg_temp.want((select count(*) from public.admin_people_list(null, null, null, null, null, null, 200, 0)) = 0, 'tài khoản không có profiles đọc danh sách → rỗng');
select pg_temp.want((select count(*) from public.admin_people_counts()) = 0, 'tài khoản không có profiles đọc số đếm → không có hàng');

reset role;

set local role anon;
do $$ begin
  perform * from public.admin_people_list(null, null, null, null, null, null, 20, 0);
  raise exception 'anon gọi được admin_people_list';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform * from public.admin_people_counts();
  raise exception 'anon gọi được admin_people_counts';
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
  raise notice '  ✓ %/% phép thử admin_people_list + admin_people_counts đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
