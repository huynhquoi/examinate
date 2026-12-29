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

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email, 'x', now(), now(), now()
from (values
  ('c8000000-0000-4000-8000-0000000000a1'::uuid, 'ers-admin@test.local'),
  ('c8000000-0000-4000-8000-0000000000a2'::uuid, 'ers-admin-2@test.local'),
  ('c8000000-0000-4000-8000-0000000000a3'::uuid, 'ers-teacher@test.local'),
  ('c8000000-0000-4000-8000-0000000000a4'::uuid, 'ers-student@test.local'),
  ('c8000000-0000-4000-8000-0000000000a5'::uuid, 'ers-off@test.local')
) as u(id, email);
insert into profiles (user_id, role, is_disabled) values
  ('c8000000-0000-4000-8000-0000000000a1', 'admin', false), ('c8000000-0000-4000-8000-0000000000a2', 'admin', false), ('c8000000-0000-4000-8000-0000000000a3', 'teacher', false),
  ('c8000000-0000-4000-8000-0000000000a4', 'student', false), ('c8000000-0000-4000-8000-0000000000a5', 'admin', true);

insert into exams (id, title, created_by) values
  ('c8000000-0000-4000-8000-0000000000e1', 'ERS đủ', 'c8000000-0000-4000-8000-0000000000a1'),
  ('c8000000-0000-4000-8000-0000000000e2', 'ERS thiếu', 'c8000000-0000-4000-8000-0000000000a1'),
  ('c8000000-0000-4000-8000-0000000000e3', 'ERS của admin khác', 'c8000000-0000-4000-8000-0000000000a2'),
  ('c8000000-0000-4000-8000-0000000000e4', 'ERS của giáo viên', 'c8000000-0000-4000-8000-0000000000a3'),
  ('c8000000-0000-4000-8000-0000000000e5', 'ERS của admin bị vô hiệu', 'c8000000-0000-4000-8000-0000000000a5');
insert into question_groups (id, exam_id, part, order_index, transcript) values
  ('c8000000-0000-4000-8000-0000000000f1', 'c8000000-0000-4000-8000-0000000000e1', 1, 0, 'hello'),
  ('c8000000-0000-4000-8000-0000000000f2', 'c8000000-0000-4000-8000-0000000000e1', 5, 0, null),
  ('c8000000-0000-4000-8000-0000000000f3', 'c8000000-0000-4000-8000-0000000000e2', 1, 0, null),
  ('c8000000-0000-4000-8000-0000000000f4', 'c8000000-0000-4000-8000-0000000000e2', 2, 0, E' \n\t '),
  ('c8000000-0000-4000-8000-0000000000f5', 'c8000000-0000-4000-8000-0000000000e2', 3, 0, 'ok'),
  ('c8000000-0000-4000-8000-0000000000f6', 'c8000000-0000-4000-8000-0000000000e2', 5, 0, null),
  ('c8000000-0000-4000-8000-0000000000f7', 'c8000000-0000-4000-8000-0000000000e3', 1, 0, null),
  ('c8000000-0000-4000-8000-0000000000f8', 'c8000000-0000-4000-8000-0000000000e4', 1, 0, null),
  ('c8000000-0000-4000-8000-0000000000f9', 'c8000000-0000-4000-8000-0000000000e5', 1, 0, null);
insert into questions (group_id, exam_id, part, question_no, question_text, option_a, option_b, option_c, option_d, correct_answer, explanation) values
  ('c8000000-0000-4000-8000-0000000000f2', 'c8000000-0000-4000-8000-0000000000e1', 5, 101, 'q', 'a', 'b', 'c', 'd', 'A', 'vì A'),
  ('c8000000-0000-4000-8000-0000000000f6', 'c8000000-0000-4000-8000-0000000000e2', 5, 101, 'q', 'a', 'b', 'c', 'd', 'A', null),
  ('c8000000-0000-4000-8000-0000000000f6', 'c8000000-0000-4000-8000-0000000000e2', 5, 102, 'q', 'a', 'b', 'c', 'd', 'A', E'  \n'),
  ('c8000000-0000-4000-8000-0000000000f6', 'c8000000-0000-4000-8000-0000000000e2', 5, 103, 'q', 'a', 'b', 'c', 'd', 'A', 'vì A');

\o /dev/null

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select pg_temp.want((select array_agg(exam_id) = array['c8000000-0000-4000-8000-0000000000e2'::uuid] from admin_exam_review_status()), 'chỉ trả đề của mình còn thiếu; đề đủ không có mặt');
select pg_temp.want((select missing_explanations = 2 from admin_exam_review_status()), 'giải thích null hoặc toàn khoảng trắng đều là thiếu');
select pg_temp.want((select missing_transcripts = 2 from admin_exam_review_status()), 'transcript thiếu chỉ tính Part 1-4, khoảng trắng là thiếu');
select pg_temp.want((admin_overview() -> 'todo' ->> 'examsToReview')::int = 1, 'Tổng quan: số đề cần kiểm tra = số hàng');

select set_config('request.jwt.claims', '{"sub":"c8000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select pg_temp.want((select array_agg(exam_id) = array['c8000000-0000-4000-8000-0000000000e3'::uuid] from admin_exam_review_status()), 'admin khác chỉ thấy đề của mình');
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select pg_temp.want((select count(*) = 0 from admin_exam_review_status()), 'teacher → 0 hàng');
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
select pg_temp.want((select count(*) = 0 from admin_exam_review_status()), 'student → 0 hàng');
select set_config('request.jwt.claims', '{"sub":"c8000000-0000-4000-8000-0000000000a5","role":"authenticated"}', true);
select pg_temp.want((select count(*) = 0 from admin_exam_review_status()), 'admin bị vô hiệu → 0 hàng');
reset role;

set local role anon;
do $$ begin
  perform * from public.admin_exam_review_status();
  raise exception 'anon gọi được admin_exam_review_status';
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
  raise notice '  ✓ %/% phép thử đề cần kiểm tra đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
