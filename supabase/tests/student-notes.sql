\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to authenticated, anon;

create function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

create function pg_temp.id(kind text, n integer) returns uuid as $f$
  select ('cd' || lpad(to_hex(ascii(kind)), 6, '0') || '-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$f$ language sql immutable;

create function pg_temp.act_as(n integer) returns void as $f$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('u', n), 'role', 'authenticated')::text, true);
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select pg_temp.id('u', n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'sn-' || n || '@test.local', 'x', now(), now(), now()
from generate_series(1, 7) n;

-- 1 admin, 2 class teacher, 3 other teacher, 4 the student, 5 disabled teacher, 6 another student, 7 no profile.
insert into profiles (user_id, role, is_disabled) values
  (pg_temp.id('u', 1), 'admin', false), (pg_temp.id('u', 2), 'teacher', false), (pg_temp.id('u', 3), 'teacher', false),
  (pg_temp.id('u', 4), 'student', false), (pg_temp.id('u', 5), 'teacher', true), (pg_temp.id('u', 6), 'student', false);
insert into classes (id, name, teacher_id) values
  (pg_temp.id('c', 1), 'sn lớp 1', pg_temp.id('u', 2)),
  (pg_temp.id('c', 2), 'sn lớp 2', pg_temp.id('u', 3)),
  (pg_temp.id('c', 3), 'sn lớp khoá', pg_temp.id('u', 5));
insert into students (id, full_name, created_by, user_id, class_id) values
  (pg_temp.id('s', 1), 'Em Một', pg_temp.id('u', 1), pg_temp.id('u', 4), pg_temp.id('c', 1)),
  (pg_temp.id('s', 2), 'Em Hai', pg_temp.id('u', 1), pg_temp.id('u', 6), pg_temp.id('c', 1)),
  (pg_temp.id('s', 3), 'Em Lớp Khoá', pg_temp.id('u', 1), null, pg_temp.id('c', 3)),
  (pg_temp.id('s', 4), 'Cô Giáo', pg_temp.id('u', 1), pg_temp.id('u', 2), null);

-- true = the call was refused or returned nothing at all.
create function pg_temp.refused(call text) returns boolean as $f$
declare leaked integer;
begin
  execute format('select count(*) from (%s) r where r.v is not null', call) into leaked;
  return leaked = 0;
exception when insufficient_privilege then return true;
end $f$ language plpgsql;

create function pg_temp.blocked(call text) returns boolean as $f$
begin
  execute call;
  return false;
exception when insufficient_privilege or check_violation then return true;
end $f$ language plpgsql;

create function pg_temp.touched(call text) returns integer as $f$
declare n integer;
begin
  execute call;
  get diagnostics n = row_count;
  return n;
end $f$ language plpgsql;

create function pg_temp.note_id(p_content text) returns uuid as $f$
  select id from public.student_notes where content = p_content
$f$ language sql security definer;

create function pg_temp.add(n integer, content text) returns text as $f$
  select format('insert into public.student_notes (student_id, content) values (%L, %L)', pg_temp.id('s', n), content)
$f$ language sql;

\o /dev/null
set local role authenticated;

select pg_temp.want(not pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 1))), 'admin gọi được student_notes_list') from pg_temp.act_as(1);
select pg_temp.want(not pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 1))), 'giáo viên của lớp gọi được student_notes_list') from pg_temp.act_as(2);
select pg_temp.want(not pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 4))), 'admin xem được student_notes_list trên hàng của giáo viên') from pg_temp.act_as(1);
select pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 4))), 'giáo viên gọi student_notes_list trên hàng của chính mình → bị từ chối') from pg_temp.act_as(2);
select pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', gen_random_uuid())), 'student_notes_list học viên không tồn tại → bị từ chối') from pg_temp.act_as(2);
do $f$ declare n integer; begin
  foreach n in array array[3, 4, 5, 6, 7] loop
    perform pg_temp.act_as(n);
    perform pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 1))), 'student_notes_list: người dùng ' || n || ' bị từ chối');
  end loop;
  perform pg_temp.act_as(5);
  perform pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 3))), 'student_notes_list: giáo viên bị khoá không xem được lớp mình');
end $f$;

select pg_temp.act_as(2);
select pg_temp.want(pg_temp.touched(pg_temp.add(1, 'của cô')) = 1, 'giáo viên của lớp thêm được ghi chú');
select pg_temp.want(pg_temp.touched(pg_temp.add(1, repeat('ă', 2000))) = 1, 'đúng 2000 ký tự lưu được');
select pg_temp.want(pg_temp.blocked(pg_temp.add(1, repeat('a', 2001))), '2001 ký tự bị chặn');
select pg_temp.want(pg_temp.blocked(pg_temp.add(1, E' \n\t ')), 'chỉ có khoảng trắng bị chặn');
select pg_temp.want(pg_temp.blocked(pg_temp.add(4, 'x')), 'giáo viên không ghi được vào hàng của chính mình');
select pg_temp.want(pg_temp.blocked(format('insert into public.student_notes (student_id, content, author_id) values (%L, %L, %L)', pg_temp.id('s', 1), 'giả', pg_temp.id('u', 1))), 'giả người viết khi thêm bị chặn');
select pg_temp.want(pg_temp.blocked(format('update public.student_notes set author_id = %L', pg_temp.id('u', 1))), 'đổi người viết bị chặn');
select pg_temp.want(pg_temp.blocked(format('update public.student_notes set student_id = %L', pg_temp.id('s', 2))), 'chuyển ghi chú sang em khác bị chặn');
select pg_temp.want(pg_temp.blocked('update public.student_notes set created_at = now()'), 'đổi giờ tạo bị chặn');

select pg_temp.act_as(1);
select pg_temp.want(pg_temp.touched(pg_temp.add(1, 'của admin')) = 1, 'admin thêm được ghi chú');
select pg_temp.want(jsonb_array_length(public.student_notes_list(pg_temp.id('s', 1))) = 3, 'admin đọc được mọi ghi chú');
select pg_temp.want(pg_temp.touched(format('update public.student_notes set content = %L where id = %L', 'sửa trộm', pg_temp.note_id('của cô'))) = 0, 'admin không sửa được ghi chú của giáo viên');
select pg_temp.want(pg_temp.touched(format('delete from public.student_notes where id = %L', pg_temp.note_id('của cô'))) = 0, 'admin không xoá được ghi chú của giáo viên');

select pg_temp.act_as(2);
select pg_temp.want(count(*) = 3 and count(*) filter (where (r->>'is_mine')::boolean) = 2, 'giáo viên đọc cả hai, biết cái nào của mình')
from jsonb_array_elements(public.student_notes_list(pg_temp.id('s', 1))) r;
select pg_temp.want(max(r->>'author_name') filter (where (r->>'is_mine')::boolean) = 'Cô Giáo'
                    and max(r->>'author_name') filter (where r->>'content' = 'của admin') = 'sn-1@test.local', 'tên người viết: hồ sơ, không có thì email')
from jsonb_array_elements(public.student_notes_list(pg_temp.id('s', 1))) r;
select pg_temp.want(pg_temp.touched(format('update public.student_notes set content = %L where id = %L', 'x', pg_temp.note_id('của admin'))) = 0, 'giáo viên không sửa được ghi chú của admin');
select pg_temp.want(pg_temp.touched(format('delete from public.student_notes where id = %L', pg_temp.note_id('của admin'))) = 0, 'giáo viên không xoá được ghi chú của admin');
select pg_temp.want(pg_temp.touched(format('update public.student_notes set content = %L where id = %L', 'cô đã sửa', pg_temp.note_id('của cô'))) = 1, 'giáo viên sửa được ghi chú của mình');

do $f$ declare n integer; begin
  foreach n in array array[3, 4, 5, 6, 7] loop
    perform pg_temp.act_as(n);
    perform pg_temp.want((select count(*) from public.student_notes) = 0, 'người dùng ' || n || ' không đọc được dòng nào trong bảng');
    perform pg_temp.want(pg_temp.blocked(pg_temp.add(1, 'x')), 'người dùng ' || n || ' không thêm được');
  end loop;
end $f$;

reset role;
-- Backdated so an edit inside this one transaction still shows a later updated_at.
alter table public.student_notes disable trigger touch_student_note;
update public.student_notes set created_at = now() - interval '2 days', updated_at = now() - interval '2 days' where content = 'cô đã sửa';
update public.student_notes set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where content = 'của admin';
alter table public.student_notes enable trigger touch_student_note;
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.touched(format('update public.student_notes set content = %L where id = %L', 'sửa lần nữa', pg_temp.note_id('cô đã sửa')));
select pg_temp.want((l->2->>'content') = 'sửa lần nữa' and (l->2->>'updated_at')::timestamptz = now() and (l->2->>'created_at')::timestamptz = now() - interval '2 days',
                    'mới nhất lên đầu theo giờ tạo; sửa thì đổi giờ sửa, giữ giờ tạo') from public.student_notes_list(pg_temp.id('s', 1)) l;
reset role;

update public.students set class_id = pg_temp.id('c', 2) where id = pg_temp.id('s', 1);
set local role authenticated;
select pg_temp.act_as(2);
select pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 1))) and (select count(*) from public.student_notes) = 0, 'chuyển lớp: giáo viên cũ hết đọc được');
select pg_temp.want(pg_temp.touched(format('delete from public.student_notes where id = %L', pg_temp.note_id('sửa lần nữa'))) = 0, 'chuyển lớp: giáo viên cũ hết xoá được ghi chú cũ của mình');
select pg_temp.act_as(3);
select pg_temp.want(jsonb_array_length(public.student_notes_list(pg_temp.id('s', 1))) = 3, 'chuyển lớp: giáo viên mới đọc được ghi chú cũ');
select pg_temp.want(pg_temp.touched(pg_temp.add(1, 'xoá được')) = 1 and pg_temp.touched('delete from public.student_notes where content = ''xoá được''') = 1, 'người viết xoá được ghi chú của mình');
reset role;

update public.students set class_id = null where class_id = pg_temp.id('c', 1);
delete from public.classes where teacher_id = pg_temp.id('u', 2);
delete from auth.users where id = pg_temp.id('u', 2);
set local role authenticated;
select pg_temp.act_as(1);
select pg_temp.want(r->>'author_name' = 'Tài khoản đã xoá' and not (r->>'is_mine')::boolean and (r->>'updated_at')::timestamptz = now(), 'xoá tài khoản người viết: ghi chú còn, tên đổi')
from jsonb_array_elements(public.student_notes_list(pg_temp.id('s', 1))) r where r->>'content' = 'sửa lần nữa';
reset role;
delete from public.students where id = pg_temp.id('s', 1);
select pg_temp.want((select count(*) from public.student_notes where student_id = pg_temp.id('s', 1)) = 0, 'xoá học viên thì ghi chú đi theo');

set local role anon;
select pg_temp.want(pg_temp.refused(format('select public.student_notes_list(%L) as v', pg_temp.id('s', 1))), 'anon không gọi được student_notes_list');
select pg_temp.want(pg_temp.blocked('select 1 from public.student_notes'), 'anon không đọc được bảng ghi chú');
reset role;
\o

do $$
declare r record; failed integer := 0;
begin
  for r in select * from _r loop
    if r.passed then raise notice 'PASS  %', r.label; else raise notice 'FAIL  %', r.label; failed := failed + 1; end if;
  end loop;
  if failed > 0 then raise exception '% kỳ vọng sai', failed; end if;
  raise notice 'Tất cả % kỳ vọng đúng', (select count(*) from _r);
end $$;

rollback;
