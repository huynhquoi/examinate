\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

create or replace function pg_temp.want_error(sql text, label text, expected_sqlstate text)
  returns void as $f$
declare actual text; msg text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHÔNG lỗi — không có gì chặn]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
    if left(actual, length(expected_sqlstate)) <> expected_sqlstate then
      insert into _r values (
        label || format(' [LỖI SAI LÝ DO: chờ %s, gặp %s — %s]', expected_sqlstate, actual, msg),
        false);
      return;
    end if;
    if msg ~ '[^[:ascii:]]' then
      insert into _r values (label || format(' [MESSAGE KHÔNG ASCII: %s]', msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-a-xlsx@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', ''),
  ('bbbbbbbb-0000-4000-8000-0000000000b1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-b-xlsx@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

create or replace function pg_temp.mk_exam(p_owner uuid, p_title text) returns uuid as $f$
  select import_exam(jsonb_build_object(
    'created_by', p_owner, 'title', p_title,
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G3','part',3,'order_index',0,
        'image_url','media/old-image.png','passages','["old passage"]'::jsonb,'transcript','old transcript',
        'audio_url','media/old-audio.mp3','audio_duration_seconds',30)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G3','question_no',32,'part',3,'question_text','old q32',
        'option_a','a','option_b','b','option_c','c','option_d','d','correct_answer','A','explanation','old e32'),
      jsonb_build_object('group_key','G3','question_no',33,'part',3,'question_text','old q33',
        'option_a','a','option_b','b','option_c','c','option_d','d','correct_answer','B','explanation','old e33'),
      jsonb_build_object('group_key','G3','question_no',34,'part',3,'question_text','old q34',
        'option_a','a','option_b','b','option_c','c','option_d','d','correct_answer','C','explanation','old e34')
    )
  ));
$f$ language sql;

create temp table _fx as
select pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-0000000000a1', '[XLSX] de cua GV A') as exam_a,
       pg_temp.mk_exam('bbbbbbbb-0000-4000-8000-0000000000b1', '[XLSX] de cua GV B') as exam_b;

create or replace function pg_temp.exam_a() returns uuid as $f$ select exam_a from _fx $f$ language sql;
create or replace function pg_temp.exam_b() returns uuid as $f$ select exam_b from _fx $f$ language sql;
create or replace function pg_temp.gid(p_exam uuid) returns uuid as $f$
  select id from question_groups where exam_id = p_exam $f$ language sql;
create or replace function pg_temp.qid(p_exam uuid, p_no integer) returns uuid as $f$
  select id from questions where exam_id = p_exam and question_no = p_no $f$ language sql;

update question_groups set dictation_template = 'The [old] template' where exam_id = pg_temp.exam_a();

insert into students (id, full_name, created_by) values
  ('cccccccc-0000-4000-8000-0000000000c1', 'HS test xlsx', 'aaaaaaaa-0000-4000-8000-0000000000a1');
insert into practice_attempts (id, exam_id, student_id, scope, parts,
                               started_at, submitted_at, raw_correct, raw_total, total_score) values
  ('cccccccc-0000-4000-8000-0000000000c2', pg_temp.exam_a(), 'cccccccc-0000-4000-8000-0000000000c1',
   'full', null, now(), now(), 1, 200, 10);
insert into practice_answers (attempt_id, question_id, selected, is_correct) values
  ('cccccccc-0000-4000-8000-0000000000c2', pg_temp.qid(pg_temp.exam_a(), 32), 'A', true),
  ('cccccccc-0000-4000-8000-0000000000c2', pg_temp.qid(pg_temp.exam_a(), 33), 'A', false),
  ('cccccccc-0000-4000-8000-0000000000c2', pg_temp.qid(pg_temp.exam_a(), 34), 'C', true);
insert into dictation_attempts
  (student_id, exam_id, group_id, blank_source, marked_text, answers, blanks_total, correct_count, duration_seconds)
values ('cccccccc-0000-4000-8000-0000000000c1', pg_temp.exam_a(), pg_temp.gid(pg_temp.exam_a()),
        'auto', 'The [old] template', '["old"]'::jsonb, 1, 1, 20);
insert into vocab_cards (student_id, word, source_kind, exam_id, question_id)
values ('cccccccc-0000-4000-8000-0000000000c1', 'fake', 'practice', pg_temp.exam_a(),
        pg_temp.qid(pg_temp.exam_a(), 32));

create or replace function pg_temp.attempts_sum() returns text as $f$
  select concat_ws('|',
    (select md5(coalesce(string_agg(t::text, ',' order by id), '')) from practice_attempts t),
    (select md5(coalesce(string_agg(t::text, ',' order by attempt_id, question_id), '')) from practice_answers t),
    (select md5(coalesce(string_agg(t::text, ',' order by id), '')) from dictation_attempts t),
    (select md5(coalesce(string_agg(t::text, ',' order by id), '')) from vocab_cards t));
$f$ language sql;

create or replace function pg_temp.frozen_cols(p_exam uuid) returns text as $f$
  select concat_ws('|',
    (select string_agg(concat_ws(',', audio_url, audio_duration_seconds, image_url, dictation_template,
                                 part, order_index, id), ';' order by id)
       from question_groups where exam_id = p_exam),
    (select string_agg(concat_ws(',', question_no, group_id, id), ';' order by id)
       from questions where exam_id = p_exam));
$f$ language sql;

create temp table _before as select pg_temp.attempts_sum() as s, pg_temp.frozen_cols(pg_temp.exam_a()) as f;

create or replace function pg_temp.content_sum(p_exam uuid) returns text as $f$
  select concat_ws('|',
    (select string_agg(concat_ws(',', passages::text, transcript), ';' order by id)
       from question_groups where exam_id = p_exam),
    (select string_agg(concat_ws(',', question_text, option_a, option_b, option_c, option_d,
                                 correct_answer, explanation), ';' order by id)
       from questions where exam_id = p_exam));
$f$ language sql;

-- Old values are read from the DB at call time, like the server does after its load
create or replace function pg_temp.pl(p_teacher uuid default 'aaaaaaaa-0000-4000-8000-0000000000a1')
  returns jsonb as $f$
  select jsonb_build_object(
    'teacher_id', p_teacher, 'exam_id', pg_temp.exam_a(),
    'groups', (select jsonb_agg(jsonb_build_object(
        'id', g.id, 'passages', '["new passage"]'::jsonb, 'transcript', 'new transcript',
        'old_passages', g.passages, 'old_transcript', g.transcript))
      from question_groups g where g.id = pg_temp.gid(pg_temp.exam_a())),
    'questions', (select jsonb_agg(jsonb_build_object(
        'id', q.id, 'question_text', 'new q' || q.question_no,
        'option_a','na','option_b','nb','option_c','nc','option_d','nd',
        'correct_answer', case q.question_no when 32 then 'D' when 33 then 'C' else 'B' end,
        'explanation', 'new e' || q.question_no,
        'old_question_text', q.question_text, 'old_option_a', q.option_a, 'old_option_b', q.option_b,
        'old_option_c', q.option_c, 'old_option_d', q.option_d,
        'old_correct_answer', q.correct_answer, 'old_explanation', q.explanation) order by q.question_no)
      from questions q where q.exam_id = pg_temp.exam_a()));
$f$ language sql;

create temp table _old as select pg_temp.content_sum(pg_temp.exam_a()) as c;

\o /dev/null

-- Gates that must leave exam A untouched (run before the happy path)
select pg_temp.want_error(
  $$ select apply_exam_content_update(pg_temp.pl('bbbbbbbb-0000-4000-8000-0000000000b1')) $$,
  'GV khác → EDIT_NOT_OWNER', '42501');
select pg_temp.want((select c from _old) = pg_temp.content_sum(pg_temp.exam_a()),
  'GV khác bị chặn → nội dung đề A không đổi');

select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{questions,0,id}',
       to_jsonb(pg_temp.qid(pg_temp.exam_b(), 32)))) $$,
  'id câu của đề B lẫn trong payload đề A → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want((select c from _old) = pg_temp.content_sum(pg_temp.exam_a()),
  'all-or-nothing: câu/nhóm hợp lệ cùng payload KHÔNG được ghi khi có id đề khác');

select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{groups,0,id}',
       to_jsonb(pg_temp.gid(pg_temp.exam_b())))) $$,
  'id nhóm của đề B → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{questions,0,id}',
       to_jsonb(gen_random_uuid()))) $$,
  'UUID ngẫu nhiên → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{questions,1,id}',
       to_jsonb(pg_temp.qid(pg_temp.exam_a(), 32)))) $$,
  'id câu lặp 2 lần → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want((select c from _old) = pg_temp.content_sum(pg_temp.exam_a()),
  'các lỗi mismatch không để lại gì');

-- Concurrent edit between preview and apply: payload built, then rows change underneath it
create temp table _stale as select pg_temp.pl() as p;
update questions set explanation = 'edited elsewhere' where id = pg_temp.qid(pg_temp.exam_a(), 33);
select pg_temp.want_error(
  $$ select apply_exam_content_update((select p from _stale)) $$,
  'câu đã đổi sau lúc xem trước → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want(
  (select explanation = 'edited elsewhere' from questions where id = pg_temp.qid(pg_temp.exam_a(), 33))
  and (select question_text = 'old q32' from questions where id = pg_temp.qid(pg_temp.exam_a(), 32))
  and (select transcript = 'old transcript' from question_groups where id = pg_temp.gid(pg_temp.exam_a())),
  'câu bị đổi → từ chối, KHÔNG ghi gì (cả nhóm và câu khác)');
update questions set explanation = 'old e33' where id = pg_temp.qid(pg_temp.exam_a(), 33);

update question_groups set transcript = 'edited elsewhere' where id = pg_temp.gid(pg_temp.exam_a());
select pg_temp.want_error(
  $$ select apply_exam_content_update((select p from _stale)) $$,
  'nhóm đã đổi sau lúc xem trước → XLSX_TARGET_MISMATCH', '22023');
select pg_temp.want(
  (select question_text = 'old q32' from questions where id = pg_temp.qid(pg_temp.exam_a(), 32)),
  'nhóm bị đổi → câu cùng payload cũng không được ghi');
update question_groups set transcript = 'old transcript' where id = pg_temp.gid(pg_temp.exam_a());

select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{questions}', '"x"')) $$,
  'questions không phải array → EDIT_BAD_PAYLOAD', '22023');
select pg_temp.want_error(
  $$ select apply_exam_content_update(pg_temp.pl() - 'exam_id') $$,
  'thiếu exam_id → EDIT_BAD_PAYLOAD', '22023');

select pg_temp.want_error(
  $$ select apply_exam_content_update(jsonb_set(pg_temp.pl(), '{questions,0,correct_answer}', '"E"')) $$,
  'correct_answer = E → CHECK 23514', '23514');
select pg_temp.want((select c from _old) = pg_temp.content_sum(pg_temp.exam_a()),
  'CHECK fail → cả lệnh rollback, nhóm cùng payload không đổi');

do $$
declare v_out jsonb;
begin
  v_out := apply_exam_content_update(jsonb_build_object(
    'teacher_id','aaaaaaaa-0000-4000-8000-0000000000a1','exam_id',pg_temp.exam_a(),
    'groups','[]'::jsonb,'questions','[]'::jsonb));
  perform pg_temp.want(v_out = '{"ok":true,"groups_updated":0,"questions_updated":0}'::jsonb,
    'hai mảng rỗng → ok, 0/0');
exception when others then
  perform pg_temp.want(false, 'mảng rỗng thất bại: ' || left(sqlerrm, 90));
end $$;

do $$
declare v_out jsonb;
begin
  v_out := apply_exam_content_update(pg_temp.pl());
  perform pg_temp.want(v_out = '{"ok":true,"groups_updated":1,"questions_updated":3}'::jsonb,
    'happy path → ok, 1 nhóm, 3 câu');
exception when others then
  perform pg_temp.want(false, 'happy path thất bại: ' || left(sqlerrm, 90));
end $$;

select pg_temp.want(
  (select passages = '["new passage"]'::jsonb and transcript = 'new transcript'
     from question_groups where id = pg_temp.gid(pg_temp.exam_a())),
  'nhóm: passages + transcript đã đổi');
select pg_temp.want(
  (select bool_and(question_text like 'new q%' and option_a = 'na' and option_b = 'nb'
                   and option_c = 'nc' and option_d = 'nd' and explanation like 'new e%')
     from questions where exam_id = pg_temp.exam_a())
  and (select array_agg(correct_answer::text order by question_no) = array['D','C','B']
         from questions where exam_id = pg_temp.exam_a()),
  'câu: 7 cột nội dung đã đổi');
select pg_temp.want(pg_temp.frozen_cols(pg_temp.exam_a()) = (select f from _before),
  'cột cấm (media, dictation_template, part, order_index, question_no, group_id) không đổi');
select pg_temp.want(pg_temp.attempts_sum() = (select s from _before),
  'checksum practice_attempts/answers, dictation_attempts, vocab_cards trước = sau');
select pg_temp.want(
  (select count(*) = 2 from practice_answers where is_correct and attempt_id = 'cccccccc-0000-4000-8000-0000000000c2')
  and (select not is_correct from practice_answers where question_id = pg_temp.qid(pg_temp.exam_a(), 33)),
  'đổi correct_answer → practice_answers.is_correct y nguyên (không chấm lại)');
select pg_temp.want(pg_temp.content_sum(pg_temp.exam_b()) like '%old q32%',
  'đề B không bị ảnh hưởng');

select pg_temp.want(
  not has_function_privilege('authenticated', 'public.apply_exam_content_update(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.apply_exam_content_update(jsonb)', 'execute'),
  'GRANT: apply_exam_content_update KHÔNG cấp cho authenticated/anon');
select pg_temp.want(
  has_function_privilege('service_role', 'public.apply_exam_content_update(jsonb)', 'execute'),
  'ĐỐI CHỨNG: service_role EXECUTE được');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1/0 $$, 'PROBE-code', 'P0001');
select pg_temp.want_error($$ select 1 $$, 'PROBE-ok-path', '42501');

select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-code%'),
  'TỰ KIỂM: want_error ĐẾM FAIL khi SQLSTATE lệch');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok-path%'),
  'TỰ KIỂM: câu không lỗi thì không lọt được want_error');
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
  raise notice '  ✓ %/% phép thử cập nhật nội dung đề đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
