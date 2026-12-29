\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);
grant all on _r to anon, authenticated;

create or replace function pg_temp.want(cond boolean, label text, detail text default null)
  returns void as $f$
begin
  insert into _r values (label || coalesce(' — ' || detail, ''), coalesce(cond, false));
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

create or replace function pg_temp.q(p_exam uuid, p_no integer) returns uuid as $f$
  select id from public.questions where exam_id = p_exam and question_no = p_no
$f$ language sql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values ('99990000-0000-4000-8000-0000000000e1', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'gv-detail-stats@test.local', 'x', now(), now(), now(),
        '', '', '', '', '', '', '', '');

insert into profiles (user_id, role) values
  ('99990000-0000-4000-8000-0000000000e1', 'admin');

insert into students (id, full_name, created_by) values
  ('99990000-1111-4000-8000-0000000000e1', 'Detail Stats Mot', '99990000-0000-4000-8000-0000000000e1'),
  ('99990000-1111-4000-8000-0000000000e2', 'Detail Stats Hai', '99990000-0000-4000-8000-0000000000e1');

create temp table _fx as select
  (select import_exam(jsonb_build_object(
    'created_by', '99990000-0000-4000-8000-0000000000e1', 'title', '[STATS] E main',
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','GA','part',2,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url','media/a.mp3','audio_duration_seconds',10),
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null),
      jsonb_build_object('group_key','G6','part',6,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','GA','question_no',7,'part',2,'question_text','p2',
        'option_a','a','option_b','b','option_c','c','option_d',null,
        'correct_answer','A','explanation',null),
      jsonb_build_object('group_key','G5','question_no',101,'part',5,'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null),
      jsonb_build_object('group_key','G5','question_no',102,'part',5,'question_text','q102',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','B','explanation',null),
      jsonb_build_object('group_key','G6','question_no',131,'part',6,'question_text','q131',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  ))) as e_main;

create or replace function pg_temp.e_main() returns uuid as $f$ select e_main from _fx $f$ language sql;

insert into score_conversion (section, raw_correct, scaled) values
  ('listening', 0, 5), ('listening', 1, 50),
  ('reading',   0, 5), ('reading',   1, 70), ('reading', 2, 60), ('reading', 3, 90)
on conflict (section, raw_correct) do update set scaled = excluded.scaled;

-- Full attempt leaves q102 UNANSWERED; part-5 attempt answers both; a third part-5 attempt stays open.
select public.grade_practice_attempt(
  public.practice_start_attempt('99990000-1111-4000-8000-0000000000e1', pg_temp.e_main(), 'full', null, null),
  jsonb_build_object(pg_temp.q(pg_temp.e_main(), 7)::text, 'A',
                     pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
                     pg_temp.q(pg_temp.e_main(), 131)::text, 'B'),
  60);
select public.grade_practice_attempt(
  public.practice_start_attempt('99990000-1111-4000-8000-0000000000e1', pg_temp.e_main(), 'part', array[5], null),
  jsonb_build_object(pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
                     pg_temp.q(pg_temp.e_main(), 102)::text, 'A'),
  30);
select public.practice_start_attempt('99990000-1111-4000-8000-0000000000e1', pg_temp.e_main(), 'part', array[5], null);

create temp table _s1 as
  select public.practice_exam_part_stats('99990000-1111-4000-8000-0000000000e1', pg_temp.e_main()) as j;

select pg_temp.want((select (j->>'submittedAttempts')::int from _s1) = 2,
  'chỉ đếm lượt ĐÃ NỘP (lượt dở bị bỏ)', (select j->>'submittedAttempts' from _s1));
select pg_temp.want((select jsonb_array_length(j->'parts') from _s1) = 3,
  'có đủ 3 Part (2, 5, 6), sắp tăng');
select pg_temp.want((select j->'parts'->0 from _s1) = '{"part":2,"correct":1,"total":1}'::jsonb,
  'Part 2: 1/1 (chỉ lượt full chạm tới)', (select (j->'parts'->0)::text from _s1));
select pg_temp.want((select j->'parts'->1 from _s1) = '{"part":5,"correct":2,"total":4}'::jsonb,
  'Part 5: mẫu số 4 (gồm câu bỏ trống), KHÔNG phải 3 = số hàng đáp án', (select (j->'parts'->1)::text from _s1));
select pg_temp.want((select j->'parts'->2 from _s1) = '{"part":6,"correct":0,"total":1}'::jsonb,
  'Part 6: 0/1 (trả lời sai)', (select (j->'parts'->2)::text from _s1));
select pg_temp.want(
  (select count(*) from practice_answers pa join practice_attempts a on a.id = pa.attempt_id
    where a.exam_id = pg_temp.e_main() and a.scope = 'full' and pa.question_id = pg_temp.q(pg_temp.e_main(), 102)) = 0,
  'tiền đề: câu bỏ trống KHÔNG có hàng practice_answers');

select pg_temp.want(
  public.practice_exam_part_stats('99990000-1111-4000-8000-0000000000e2', pg_temp.e_main())
    = '{"submittedAttempts":0,"parts":[]}'::jsonb,
  'em khác chưa nộp gì → 0 lượt, parts rỗng');
select pg_temp.want(
  public.practice_exam_part_stats('99990000-1111-4000-8000-0000000000e1', '99990000-0000-4000-8000-00000000ffff')
    = '{"submittedAttempts":0,"parts":[]}'::jsonb,
  'đề không tồn tại → rỗng');

update exams set is_disabled = true where id = pg_temp.e_main();
select pg_temp.want(
  public.practice_exam_part_stats('99990000-1111-4000-8000-0000000000e1', pg_temp.e_main()) = (select j from _s1),
  'đề bị ẩn (is_disabled) vẫn trả cùng số liệu — luật lịch sử');
update exams set is_disabled = false where id = pg_temp.e_main();

-- Neighbors: X3 (newest) > X2 (hidden) > X1 in hub order.
insert into exams (id, title, created_by, is_disabled, created_at) values
  ('99990000-2222-4000-8000-0000000000e1', 'NB X1', '99990000-0000-4000-8000-0000000000e1', false, '2100-01-01'),
  ('99990000-2222-4000-8000-0000000000e2', 'NB X2 ẩn', '99990000-0000-4000-8000-0000000000e1', true, '2100-01-02'),
  ('99990000-2222-4000-8000-0000000000e3', 'NB X3', '99990000-0000-4000-8000-0000000000e1', false, '2100-01-03');

select pg_temp.want((select prev_id is null and next_id = '99990000-2222-4000-8000-0000000000e1'
                            and next_title = 'NB X1'
                       from public.practice_exam_neighbors('99990000-2222-4000-8000-0000000000e3')),
  'X3 (mới nhất): không có đề trước, đề sau = X1, BỎ QUA đề ẩn X2');
select pg_temp.want((select prev_id = '99990000-2222-4000-8000-0000000000e3' and prev_title = 'NB X3'
                            and next_id is distinct from '99990000-2222-4000-8000-0000000000e2'
                       from public.practice_exam_neighbors('99990000-2222-4000-8000-0000000000e1')),
  'X1: đề trước = X3 (bỏ qua X2 ẩn), đề sau không phải X2');
select pg_temp.want(
  (select count(*) from public.practice_exam_neighbors('99990000-2222-4000-8000-0000000000e2')) = 0,
  'đề ẩn → không có hàng neighbors');
select pg_temp.want(
  (select count(*) from public.practice_exam_neighbors('99990000-0000-4000-8000-00000000ffff')) = 0,
  'đề không tồn tại → không có hàng neighbors');

set local role anon;
select pg_temp.want_error($$ select public.practice_exam_part_stats(gen_random_uuid(), gen_random_uuid()) $$,
  'anon KHÔNG gọi được practice_exam_part_stats', '42501');
select pg_temp.want_error($$ select * from public.practice_exam_neighbors(gen_random_uuid()) $$,
  'anon KHÔNG gọi được practice_exam_neighbors', '42501');
reset role;
set local role authenticated;
select pg_temp.want_error($$ select public.practice_exam_part_stats(gen_random_uuid(), gen_random_uuid()) $$,
  'authenticated KHÔNG gọi được practice_exam_part_stats', '42501');
select pg_temp.want_error($$ select * from public.practice_exam_neighbors(gen_random_uuid()) $$,
  'authenticated KHÔNG gọi được practice_exam_neighbors', '42501');
reset role;

do $$
declare r record; n int;
begin
  for r in select * from _r order by passed, label loop
    raise notice '  %  %', case when r.passed then 'PASS' else 'FAIL' end, r.label;
  end loop;
  select count(*) into n from _r where not passed;
  if n > 0 then raise exception '% / % phép thử FAIL', n, (select count(*) from _r); end if;
  raise notice '  ✓ %/% phép thử thống kê Part + đề trước/sau đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
