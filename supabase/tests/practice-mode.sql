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
    insert into _r values (label || ' [KHONG loi - khong co gi chan]', false);
  exception when others then
    actual := sqlstate; msg := sqlerrm;
    if left(actual, length(expected_sqlstate)) <> expected_sqlstate then
      insert into _r values (
        label || format(' [LOI SAI LY DO: cho %s, gap %s - %s]', expected_sqlstate, actual, msg),
        false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

create or replace function pg_temp.want_ok(sql text, label text) returns void as $f$
begin
  execute sql;
  insert into _r values (label, true);
exception when others then
  insert into _r values (label || format(' [LOI KHONG MONG DOI: %s]', sqlerrm), false);
end $f$ language plpgsql;

create or replace function pg_temp.want_token_error(sql text, label text, expected_token text)
  returns void as $f$
declare msg text; got_token text;
begin
  begin
    execute sql;
    insert into _r values (label || ' [KHONG loi - khong co gi chan]', false);
  exception when others then
    msg := sqlerrm;
    if msg ~ '[^[:ascii:]]' then
      insert into _r values (label || format(' [MESSAGE KHONG ASCII: %s]', msg), false);
      return;
    end if;
    got_token := split_part(msg, ':', 1);
    if got_token <> expected_token then
      insert into _r values (
        label || format(' [TOKEN SAI: cho %s, gap "%s"]', expected_token, msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

create or replace function pg_temp.pid(p_name text) returns jsonb as $f$
  select public.practice_identify(p_name)
$f$ language sql;

create or replace function pg_temp.start(
  p_student uuid, p_exam uuid, p_scope text, p_parts integer[], p_timer integer
) returns uuid as $f$
  select public.practice_start_attempt(p_student, p_exam, p_scope, p_parts, p_timer)
$f$ language sql;

create or replace function pg_temp.grade(p_attempt uuid, p_answers jsonb, p_duration integer default null)
  returns jsonb as $f$
  select public.grade_practice_attempt(p_attempt, p_answers, p_duration)
$f$ language sql;

create or replace function pg_temp.q(p_exam uuid, p_no integer) returns uuid as $f$
  select id from public.questions where exam_id = p_exam and question_no = p_no
$f$ language sql;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('99990000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-practice-a@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', ''),
  ('99990000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-practice-b@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

insert into profiles (user_id, role) values
  ('99990000-0000-4000-8000-0000000000a1', 'admin'),
  ('99990000-0000-4000-8000-0000000000a2', 'admin');

insert into students (id, full_name, created_by) values
  ('99990000-1111-4000-8000-000000000001', 'Nguyen Van A',    '99990000-0000-4000-8000-0000000000a1'),
  ('99990000-1111-4000-8000-000000000002', 'Pham Duy Trung',  '99990000-0000-4000-8000-0000000000a1'),
  ('99990000-1111-4000-8000-000000000003', 'PHAM  duy Trung', '99990000-0000-4000-8000-0000000000a1'),
  ('99990000-1111-4000-8000-000000000004', 'Nguyễn Văn Hoà',  '99990000-0000-4000-8000-0000000000a1'),
  ('99990000-1111-4000-8000-000000000005', 'Le Van C',        '99990000-0000-4000-8000-0000000000a1'),
  ('99990000-1111-4000-8000-000000000006', 'Tran Thi B',      '99990000-0000-4000-8000-0000000000a1');

create temp table _fx as select
  (select import_exam(jsonb_build_object(
    'created_by', '99990000-0000-4000-8000-0000000000a1', 'title', '[PRACTICE] E main',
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
  ))) as e_main,
  (select import_exam(jsonb_build_object(
    'created_by', '99990000-0000-4000-8000-0000000000a1', 'title', '[PRACTICE] E reading-only',
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G5','question_no',101,'part',5,'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null),
      jsonb_build_object('group_key','G5','question_no',102,'part',5,'question_text','q102',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','B','explanation',null)
    )
  ))) as e_reading,
  (select import_exam(jsonb_build_object(
    'created_by', '99990000-0000-4000-8000-0000000000a1', 'title', '[PRACTICE] E closed',
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G5','question_no',101,'part',5,'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  ))) as e_closed,
  (select import_exam(jsonb_build_object(
    'created_by', '99990000-0000-4000-8000-0000000000a1', 'title', '[PRACTICE] E for delete',
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url',null,'audio_duration_seconds',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G5','question_no',101,'part',5,'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  ))) as e_delete;

create or replace function pg_temp.e_main()    returns uuid as $f$ select e_main    from _fx $f$ language sql;
create or replace function pg_temp.e_reading() returns uuid as $f$ select e_reading from _fx $f$ language sql;
create or replace function pg_temp.e_closed()  returns uuid as $f$ select e_closed  from _fx $f$ language sql;
create or replace function pg_temp.e_delete()  returns uuid as $f$ select e_delete  from _fx $f$ language sql;

update exams set is_disabled = true where id = pg_temp.e_closed();

insert into score_conversion (section, raw_correct, scaled) values
  ('listening', 0, 5), ('listening', 1, 50),
  ('reading',   0, 5), ('reading',   1, 70), ('reading', 2, 60), ('reading', 3, 90)
on conflict (section, raw_correct) do update set scaled = excluded.scaled;

create temp table _pi1 as select pg_temp.pid('Nguyen Van A') as r;

select pg_temp.want((select (r->>'token') is not null from _pi1),
  'A1: ten khop -> co token');
select pg_temp.want(
  (select (r->>'studentId')::uuid = '99990000-1111-4000-8000-000000000001' from _pi1),
  'A1: studentId dung em');
select pg_temp.want((select r->>'fullName' from _pi1) = 'Nguyen Van A',
  'A1: fullName lay tu roster');
select pg_temp.want(
  (select count(*) = 1 from practice_identity_tokens
    where student_id = '99990000-1111-4000-8000-000000000001'),
  'A1: bang chi 1 hang cho em nay');

update practice_identity_tokens set last_seen_at = now() - interval '1 hour'
 where student_id = '99990000-1111-4000-8000-000000000001';

create temp table _pi2 as select pg_temp.pid('Nguyen Van A') as r;

select pg_temp.want((select (select r->>'token' from _pi2) = (select r->>'token' from _pi1)),
  'A2: goi lai cung ten -> CUNG token');
select pg_temp.want(
  (select count(*) = 1 from practice_identity_tokens
    where student_id = '99990000-1111-4000-8000-000000000001'),
  'A2: van 1 hang, khong sinh them');
select pg_temp.want(
  (select last_seen_at > now() - interval '10 minutes' from practice_identity_tokens
    where student_id = '99990000-1111-4000-8000-000000000001'),
  'A2: last_seen_at duoc lam moi lai ve now() (khong con la ban backdate 1 gio truoc)');

create temp table _pi3 as select pg_temp.pid('  nguyen   VAN a  ') as r;

select pg_temp.want((select (select r->>'token' from _pi3) = (select r->>'token' from _pi1)),
  'A3: khac hoa/thuong + thua khoang trang -> CUNG token');

select pg_temp.want_token_error(
  $$ select pg_temp.pid('Nguyen Van Hoa') $$,
  'A4: go khong dau -> NAME_NOT_IN_ROSTER', 'NAME_NOT_IN_ROSTER');

create temp table _pi4b as select pg_temp.pid('Nguyễn Văn Hoà') as r;
select pg_temp.want((select (r->>'token') is not null from _pi4b),
  'A4b DOI CHUNG: go DUNG dau -> co token');

select pg_temp.want_token_error(
  $$ select pg_temp.pid('Pham Duy Trung') $$,
  'A5: hai em cung ten chuan hoa -> NAME_AMBIGUOUS', 'NAME_AMBIGUOUS');
select pg_temp.want(
  (select count(*) = 0 from practice_identity_tokens
    where student_id in ('99990000-1111-4000-8000-000000000002',
                         '99990000-1111-4000-8000-000000000003')),
  'A5: KHONG ghep bua - khong em nao trong hai em co token');

select pg_temp.want(
  (select bool_and(
      public.normalize_student_name(n) = lower(regexp_replace(btrim(n), '\s+', ' ', 'g'))
    )
   from unnest(array[
     '  Nguyễn  Văn   Hoà ', 'PHAM  duy Trung', ' tran THI b ',
     'Le Van C', 'Nguyen Van A', E'\tTab   Space\n', ''
   ]) as n),
  'A6 DOI CHUNG: normalize_student_name khop dung bieu thuc inline cua join_exam_link');

select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'full', null, null) $$,
    pg_temp.e_closed()),
  'B1: is_disabled=true -> PRACTICE_CLOSED', 'PRACTICE_CLOSED');

select pg_temp.want_token_error(
  $$ select pg_temp.start('99990000-1111-4000-8000-000000000001',
       'e0000000-0000-4000-8000-00000000dead', 'full', null, null) $$,
  'B2: de khong ton tai -> PRACTICE_CLOSED (cung ma voi B1)', 'PRACTICE_CLOSED');

create temp table _sa_full as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_main(), 'full', null, null) as id;

select pg_temp.want((select id is not null from _sa_full),
  'B3: e_main is_disabled=false (mac dinh) -> mo luot duoc');

select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'part', null, null) $$,
    pg_temp.e_main()),
  'B4: scope=part, part=null -> BAD_SCOPE', 'BAD_SCOPE');
select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'full', array[5], null) $$,
    pg_temp.e_main()),
  'B5: scope=full, co part -> BAD_SCOPE', 'BAD_SCOPE');

select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'part', array[3], null) $$,
    pg_temp.e_main()),
  'B6: scope=part, part=3 rong -> PART_EMPTY', 'PART_EMPTY');
select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'part', array[3,5], null) $$,
    pg_temp.e_main()),
  'B6b: mot trong nhieu part rong (3+5, chi 3 rong) -> VAN PART_EMPTY', 'PART_EMPTY');

create temp table _sa_p5_1 as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_main(), 'part', array[5], 300) as id;
create temp table _sa_p5_2 as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_main(), 'part', array[5], 600) as id;
create temp table _sa_p5_3 as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_main(), 'part', array[5], 900) as id;

select pg_temp.want(
  (select (select id from _sa_p5_1) = (select id from _sa_p5_2)
      and (select id from _sa_p5_2) = (select id from _sa_p5_3)),
  'B7: goi 3 lan lien cung tham so -> CUNG mot id');
select pg_temp.want(
  (select count(*) = 1 from practice_attempts
    where student_id = '99990000-1111-4000-8000-000000000001'
      and exam_id = pg_temp.e_main() and scope = 'part' and parts = array[5]),
  'B7: chi 1 hang trong bang');
select pg_temp.want(
  (select self_timer_seconds = 900 from practice_attempts where id = (select id from _sa_p5_3)),
  'B7: self_timer_seconds = tham so cua LAN GOI CUOI (chung minh DO UPDATE that su chay)');

create temp table _sa_read_1 as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_reading(), 'full', null, null) as id;
create temp table _sa_read_2 as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_reading(), 'full', null, null) as id;

select pg_temp.want((select (select id from _sa_read_1) = (select id from _sa_read_2)),
  'B8: scope=full goi 2 lan -> CUNG mot id');
select pg_temp.want(
  (select count(*) = 1 from practice_attempts
    where student_id = '99990000-1111-4000-8000-000000000001'
      and exam_id = pg_temp.e_reading() and scope = 'full' and parts is null),
  'B8: chi 1 hang - partial unique chan duoc ca khi parts la NULL');

create temp table _sa_full_timer as
select pg_temp.start('99990000-1111-4000-8000-000000000004', pg_temp.e_main(), 'full', null, 300) as id;

select pg_temp.want(
  (select self_timer_seconds = 7200 from practice_attempts where id = (select id from _sa_full_timer)),
  'B9: scope=full -> self_timer_seconds luon la 7200, bo qua p_self_timer client (300)');

create temp table _sa_resume_1 as
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_reading(), 'full', null, null) as id;

update practice_attempts set started_at = now() - interval '1 hour'
 where id = (select id from _sa_resume_1);

create temp table _sa_resume_2 as
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_reading(), 'full', null, null) as id;

select pg_temp.want((select id from _sa_resume_1) = (select id from _sa_resume_2),
  'B10: resume -> CUNG mot id (khong sinh hang moi)');
select pg_temp.want(
  (select started_at < now() - interval '50 minutes' from practice_attempts
    where id = (select id from _sa_resume_1)),
  'B10: resume KHONG reset started_at ve now() - van la gia tri backdate');

update practice_attempts set started_at = now() - interval '7201 seconds'
 where id = (select id from _sa_resume_1);

create temp table _sa_stale as
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_reading(), 'full', null, null) as id;

select pg_temp.want((select id from _sa_stale) <> (select id from _sa_resume_1),
  'B11: full dang do qua 7200s -> luot MOI (id khac)');
select pg_temp.want(
  not exists (select 1 from practice_attempts where id = (select id from _sa_resume_1)),
  'B11: hang bo do cu da bi xoa (khong con hai luot dang do)');
select pg_temp.want(
  (select started_at > now() - interval '1 minute' from practice_attempts
    where id = (select id from _sa_stale)),
  'B11: luot moi co started_at = now()');

create temp table _sa_part_old as
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_reading(), 'part', array[5], null) as id;
update practice_attempts set started_at = now() - interval '3 days'
 where id = (select id from _sa_part_old);
create temp table _sa_part_old_2 as
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_reading(), 'part', array[5], null) as id;
select pg_temp.want((select id from _sa_part_old) = (select id from _sa_part_old_2),
  'B12: part dang do 3 ngay -> van resume CUNG hang (khong bo)');

create temp table _g1 as
select pg_temp.grade(
  (select id from _sa_p5_3),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 102)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 131)::text, 'A'
  )
) as r;

select pg_temp.want((select (r->>'rawTotal')::int = 2 from _g1),
  'C1: raw_total = so cau Part 5 trong de (2), KHONG tinh Part 6');
select pg_temp.want((select (r->>'rawCorrect')::int = 1 from _g1),
  'C1: raw_correct = 1 (chi q101 dung)');
select pg_temp.want((select r->'scaledListening' = 'null'::jsonb from _g1),
  'C1: scope=part -> scaledListening NULL');
select pg_temp.want((select r->'scaledReading' = 'null'::jsonb from _g1),
  'C1: scope=part -> scaledReading NULL');
select pg_temp.want((select r->'totalScore' = 'null'::jsonb from _g1),
  'C1: scope=part -> totalScore NULL');
select pg_temp.want(
  (select count(*) = 2 from practice_answers where attempt_id = (select id from _sa_p5_3)),
  'C1: practice_answers chi co 2 dong (q101, q102)');
select pg_temp.want(
  not exists (
    select 1 from practice_answers
     where attempt_id = (select id from _sa_p5_3)
       and question_id = pg_temp.q(pg_temp.e_main(), 131)
  ),
  'C1: cau Part 6 (q131) KHONG vao practice_answers');

create temp table _g2 as
select pg_temp.grade(
  (select id from _sa_p5_3),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 102)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 131)::text, 'A'
  )
) as r;

select pg_temp.want((select (r->>'rawCorrect')::int from _g2) = (select (r->>'rawCorrect')::int from _g1),
  'C2: cham lai cung payload -> rawCorrect khong doi');
select pg_temp.want((select r->>'submittedAt' from _g2) = (select r->>'submittedAt' from _g1),
  'C2: submittedAt KHONG doi');

create temp table _g3 as
select pg_temp.grade(
  (select id from _sa_p5_3),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 102)::text, 'B'
  )
) as r;

select pg_temp.want((select (r->>'rawCorrect')::int = 1 from _g3),
  'C3: payload KHAC sau khi da nop -> rawCorrect VAN la 1 (khong cham lai)');
select pg_temp.want((select r->>'submittedAt' from _g3) = (select r->>'submittedAt' from _g1),
  'C3: submittedAt VAN khong doi');
select pg_temp.want(
  (select count(*) = 2 from practice_answers where attempt_id = (select id from _sa_p5_3)),
  'C3: practice_answers khong bi dong them/sua sau khi da nop');

create temp table _g4 as
select pg_temp.grade(
  (select id from _sa_full),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 7)::text,   'A',
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 102)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 131)::text, 'A'
  )
) as r;

select pg_temp.want((select (r->>'rawTotal')::int = 4 from _g4),
  'C4: raw_total = 4 (toan bo cau trong de, scope=full)');
select pg_temp.want((select (r->>'rawCorrect')::int = 3 from _g4),
  'C4: raw_correct = 3 (q7, q101, q131 dung; q102 sai)');
select pg_temp.want((select (r->>'scaledListening')::int = 50 from _g4),
  'C4: scaledListening tra dung bang (raw_l=1 -> 50)');
select pg_temp.want((select (r->>'scaledReading')::int = 60 from _g4),
  'C4: scaledReading tra dung bang (raw_r=2 -> 60)');
select pg_temp.want((select (r->>'totalScore')::int = 110 from _g4),
  'C4: totalScore = 50+60 = 110 (TRA BANG, KHONG phai raw_correct*5=15)');

create temp table _g5 as
select pg_temp.grade(
  (select id from _sa_read_1),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_reading(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_reading(), 102)::text, 'A'
  )
) as r;

select pg_temp.want((select (r->>'rawTotal')::int = 2 from _g5),
  'C5: raw_total = 2 (chi 2 cau trong de reading-only)');
select pg_temp.want((select (r->>'rawCorrect')::int = 1 from _g5),
  'C5: raw_correct = 1');
select pg_temp.want((select r->'scaledListening' = 'null'::jsonb from _g5),
  'C5: de khong co audio -> scaledListening NULL');
select pg_temp.want((select (r->>'scaledReading')::int = 70 from _g5),
  'C5: scaledReading = 70 (raw_r=1, tra bang)');
select pg_temp.want((select r->'totalScore' = 'null'::jsonb from _g5),
  'C5: de Reading-only -> totalScore NULL (khong cong diem san Listening)');

create temp table _sa_dur1 as
select pg_temp.start('99990000-1111-4000-8000-000000000005', pg_temp.e_main(), 'part', array[5], null) as id;

create temp table _gdur1 as
select pg_temp.grade((select id from _sa_dur1), '{}'::jsonb, -50) as r;

select pg_temp.want((select (r->>'durationSeconds')::int = 0 from _gdur1),
  'C6: p_duration_seconds am (-50) -> kep ve 0');
select pg_temp.want(
  (select duration_seconds = 0 from practice_attempts where id = (select id from _sa_dur1)),
  'C6: duration_seconds ghi vao bang cung la 0');

create temp table _sa_dur2 as
select pg_temp.start('99990000-1111-4000-8000-000000000005', pg_temp.e_main(), 'part', array[6], null) as id;

update practice_attempts set started_at = now() - interval '4 hours'
 where id = (select id from _sa_dur2);

create temp table _gdur2 as
select pg_temp.grade((select id from _sa_dur2), '{}'::jsonb, 99999) as r;

select pg_temp.want((select (r->>'durationSeconds')::int = 10800 from _gdur2),
  'C7: p_duration_seconds=99999, scope=part -> kep ve tran 10800 (elapsed backdate con lon hon tran)');

create temp table _sa_dur3 as
select pg_temp.start('99990000-1111-4000-8000-000000000005', pg_temp.e_reading(), 'full', null, null) as id;

update practice_attempts set started_at = now() - interval '500 seconds'
 where id = (select id from _sa_dur3);

create temp table _gdur3 as
select pg_temp.grade((select id from _sa_dur3), '{}'::jsonb, 5000) as r;

select pg_temp.want((select (r->>'durationSeconds')::int = 500 from _gdur3),
  'C8: p_duration_seconds=5000 nhung elapsed that chi ~500s -> kep theo elapsed (500), khong theo tran 7200');

create temp table _gdur4 as
select pg_temp.grade((select id from _sa_dur3), '{}'::jsonb, 1) as r;

select pg_temp.want((select (r->>'durationSeconds')::int = 500 from _gdur4),
  'C9: nop lai voi p_duration_seconds khac (1) -> durationSeconds VAN la 500 (khong cham lai)');

create temp table _sa_p5_again as
select pg_temp.start('99990000-1111-4000-8000-000000000001', pg_temp.e_main(), 'part', array[5], null) as id;

select pg_temp.want(
  (select (select id from _sa_p5_again) <> (select id from _sa_p5_3)),
  'D1: sau khi nop, goi lai practice_start_attempt -> ID MOI');
select pg_temp.want(
  (select count(*) = 2 from practice_attempts
    where student_id = '99990000-1111-4000-8000-000000000001'
      and exam_id = pg_temp.e_main() and scope = 'part' and parts = array[5]),
  'D1: dung 2 hang cho (em, de, scope, parts) nay - hang cu con nguyen');
select pg_temp.want(
  (select raw_correct = 1 and submitted_at is not null
     from practice_attempts where id = (select id from _sa_p5_3)),
  'D1: hang CU van giu nguyen ket qua da cham');
select pg_temp.want(
  (select submitted_at is null from practice_attempts where id = (select id from _sa_p5_again)),
  'D1: hang MOI chua nop, san sang lam lai');

select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts, total_score)
            values (%L, %L, 'part', array[5], 300) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E1: scope=part + total_score set -> 23514 (CHECK practice_scaled_only_for_full)',
  '23514');

select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', null) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E2: scope=part + parts NULL -> 23514 (CHECK practice_parts_matches_scope)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'full', array[5]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E3: scope=full + parts KHONG null -> 23514 (CHECK practice_parts_matches_scope)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', array[6,5]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E4: parts CHUA sap (6,5) -> 23514 (CHECK practice_parts_normalized)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', array[5,5]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E5: parts CO trung (5,5) -> 23514 (CHECK practice_parts_normalized)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', array[8]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E6: part=8 ngoai dai 1-7 -> 23514 (CHECK practice_parts_in_range)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', array[0]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E7: part=0 ngoai dai 1-7 -> 23514 (CHECK practice_parts_in_range)',
  '23514');
select pg_temp.want_error(
  format($$ insert into practice_attempts (exam_id, student_id, scope, parts)
            values (%L, %L, 'part', array[5, null]) $$,
    pg_temp.e_closed(), '99990000-1111-4000-8000-000000000001'),
  'E8: parts chua NULL -> 23514 (three-valued logic khong duoc lach CHECK)',
  '23514');

create temp table _sh1 as
select pg_temp.start('99990000-1111-4000-8000-000000000004', pg_temp.e_main(), 'part', array[6,5], null) as id;

select pg_temp.want(
  (select parts from practice_attempts where id = (select id from _sh1)) = array[5,6],
  'H1: goi voi (6,5) -> luu lai da chuan hoa thanh (5,6)');

create temp table _sh2 as
select pg_temp.start('99990000-1111-4000-8000-000000000004', pg_temp.e_main(), 'part', array[5,6], null) as id;

select pg_temp.want((select id from _sh2) = (select id from _sh1),
  'H2: (5,6) va (6,5) la CUNG mot lua chon -> cham vao CUNG mot lượt dang do');

create temp table _sh3 as
select pg_temp.grade(
  (select id from _sh1),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 131)::text, 'A',
    pg_temp.q(pg_temp.e_main(), 7)::text,   'A'
  )
) as r;

select pg_temp.want((select (r->>'rawTotal')::int = 3 from _sh3),
  'H3: rawTotal = 3 (2 cau Part 5 + 1 cau Part 6, KHONG tinh Part 2)');
select pg_temp.want((select (r->>'rawCorrect')::int = 2 from _sh3),
  'H3: rawCorrect = 2 (q101 + q131 dung; q102 chua tra loi)');
select pg_temp.want(
  not exists (
    select 1 from practice_answers
     where attempt_id = (select id from _sh1)
       and question_id = pg_temp.q(pg_temp.e_main(), 7)
  ),
  'H3: cau Part 2 (q7, ngoai scope nhieu-part) KHONG vao practice_answers');
select pg_temp.want((select r->'totalScore' = 'null'::jsonb from _sh3),
  'H3: nhieu part (khong phai full) -> totalScore VAN NULL du co ca Doc+Doc');

create temp table _sh4 as
select pg_temp.start('99990000-1111-4000-8000-000000000004', pg_temp.e_main(), 'part', array[2,5], null) as id;

select pg_temp.want(
  (select scope = 'part' and parts = array[2,5] from practice_attempts
    where id = (select id from _sh4)),
  'H4: chon Part 2 (Nghe) + Part 5 (Doc) -> scope VAN la part, parts=(2,5)');

create temp table _sh4g as
select pg_temp.grade(
  (select id from _sh4),
  jsonb_build_object(
    pg_temp.q(pg_temp.e_main(), 7)::text,   'A',
    pg_temp.q(pg_temp.e_main(), 101)::text, 'A'
  )
) as r;

select pg_temp.want((select (r->>'rawTotal')::int = 3 from _sh4g),
  'H4: rawTotal = 3 (1 cau Part 2 + 2 cau Part 5)');
select pg_temp.want((select (r->>'rawCorrect')::int = 2 from _sh4g),
  'H4: rawCorrect = 2 (q7 + q101 dung, q102 chua tra loi)');
select pg_temp.want(
  (select r->'scaledListening' = 'null'::jsonb
     and r->'scaledReading' = 'null'::jsonb
     and r->'totalScore' = 'null'::jsonb
   from _sh4g),
  'H4: tron Nghe+Doc nhung KHONG phai full -> ca ba cot quy doi VAN NULL (NEVER #9)');

create temp table _sh5 as
select pg_temp.start('99990000-1111-4000-8000-000000000004', pg_temp.e_main(), 'part', array[6,6,5,5], null) as id;

select pg_temp.want(
  (select parts from practice_attempts where id = (select id from _sh5)) = array[5,6],
  'H5: dau vao thua (6,6,5,5) -> tu bo trung + sap thanh (5,6), khong loi');
select pg_temp.want((select id from _sh5) <> (select id from _sh1),
  'H5: la HANG MOI, khac luot [5,6] cu da nop o H3 (lam lai vo han)');

select pg_temp.want(
  pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    not like '%correct_answer%'
  and pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    not like '%question_text%',
  'F1: practice_history_page KHONG co correct_answer/question_text trong kieu tra ve');
select pg_temp.want(
  pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    like '%exam_title%'
  and pg_get_function_result('public.practice_history_page(uuid,uuid,integer,integer)'::regprocedure)
    like '%parts%',
  'F1 DOI CHUNG: doc duoc kieu tra ve that (co exam_title, co parts dang mang)');

select pg_temp.want(
  pg_get_function_result('public.practice_weak_questions(uuid, uuid)'::regprocedure)
    not like '%correct_answer%'
  and pg_get_function_result('public.practice_weak_questions(uuid, uuid)'::regprocedure)
    not like '%question_text%'
  and pg_get_function_result('public.practice_weak_questions(uuid, uuid)'::regprocedure)
    not like '%explanation%',
  'F2: practice_weak_questions KHONG co correct_answer/question_text/explanation');
select pg_temp.want(
  pg_get_function_result('public.practice_weak_questions(uuid, uuid)'::regprocedure)
    like '%times_wrong%',
  'F2 DOI CHUNG: doc duoc kieu tra ve that (co times_wrong)');

\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"99990000-0000-4000-8000-0000000000a1","role":"authenticated"}';

create temp table _ph1 as
select * from public.practice_history_page('99990000-1111-4000-8000-000000000001', null, 50, 0);
create temp table _pw1 as
select * from public.practice_weak_questions('99990000-1111-4000-8000-000000000001');

reset role;
\o

select pg_temp.want((select count(*) from _ph1) >= 4,
  'F3: GV so huu doc duoc lich su luyen tap cua em minh (>= 4 luot)',
  (select count(*)::text from _ph1));

select pg_temp.want(
  (select times_answered = 3 and times_wrong = 0
     from _pw1 where question_no = 101),
  'F4: q101 dung ca 3 lan (times_answered=3, times_wrong=0)');
select pg_temp.want(
  (select times_answered = 3 and times_wrong = 3
     from _pw1 where question_no = 102),
  'F4: q102 sai ca 3 lan (times_answered=3, times_wrong=3)');
select pg_temp.want((select question_no from _pw1 order by times_wrong desc, question_no limit 1) = 102,
  'F4: cau sai nhieu nhat (q102) xep dau');

\o /dev/null
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"99990000-0000-4000-8000-0000000000a2","role":"authenticated"}';

select pg_temp.want_error(
  $$ select * from public.practice_history_page('99990000-1111-4000-8000-000000000001', null, 50, 0) $$,
  'F5: GV KHAC goi practice_history_page tren HS khong phai cua minh -> 42501', '42501');
select pg_temp.want_error(
  $$ select * from public.practice_weak_questions('99990000-1111-4000-8000-000000000001') $$,
  'F6: GV KHAC goi practice_weak_questions tren HS khong phai cua minh -> 42501', '42501');

reset role;
\o

select pg_temp.start('99990000-1111-4000-8000-000000000005', pg_temp.e_delete(), 'full', null, null) as id;
select pg_temp.start('99990000-1111-4000-8000-000000000006', pg_temp.e_delete(), 'full', null, null) as id;

select pg_temp.want_ok(
  $$ delete from students where id = '99990000-1111-4000-8000-000000000005' $$,
  'G1: xoa HS chi co luot LUYEN -> xoa duoc (cascade)');
select pg_temp.want(
  not exists (
    select 1 from practice_attempts where student_id = '99990000-1111-4000-8000-000000000005'
  ),
  'G1: practice_attempts cua em do cung bi xoa theo (cascade)');

select pg_temp.want_error(
  format($$ delete from exams where id = %L $$, pg_temp.e_delete()),
  'G2: xoa de con luot luyen (cua s6) -> 23503 (FK restrict)', '23503');

create temp table _hub as
select * from practice_hub_page(null, null, false, 50, 0)
where id in (pg_temp.e_main(), pg_temp.e_reading(), pg_temp.e_closed());

select pg_temp.want(
  (select parts = array[2,5,6]::smallint[] from _hub where id = pg_temp.e_main()),
  'HUB1: e_main (group Part 2/5/6) -> parts = {2,5,6}, da sap va bo trung');

select pg_temp.want(
  (select has_listening from _hub where id = pg_temp.e_main()),
  'HUB2: e_main co group mang audio_url -> has_listening = true');

select pg_temp.want(
  (select parts = array[5]::smallint[] from _hub where id = pg_temp.e_reading()),
  'HUB3: e_reading (chi Part 5) -> parts = {5}');

select pg_temp.want(
  (select not has_listening from _hub where id = pg_temp.e_reading()),
  'HUB4: e_reading khong audio o dau -> has_listening = false');

select pg_temp.want(
  (select count(*) = 0 from _hub where id = pg_temp.e_closed()),
  'HUB5: e_closed (is_disabled = true) -> KHONG ra hang');

select pg_temp.want(
  (select question_count = 4 from _hub where id = pg_temp.e_main()),
  'HUB6: e_main 3 group / 4 cau -> question_count = 4');

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_ok($$ select 1/0 $$, 'PROBE-ok');
select pg_temp.want_error($$ select 1 $$, 'PROBE-error', '23514');
select pg_temp.want_token_error(
  format($$ select pg_temp.start('99990000-1111-4000-8000-000000000001', %L, 'full', null, null) $$,
    pg_temp.e_main()),
  'PROBE-token-ok-path', 'PRACTICE_CLOSED');
select pg_temp.want_token_error(
  $$ do $x$ begin raise exception 'PRACTICE_CLOSED: không dùng được'
       using errcode = 'P0002'; end $x$ $$,
  'PROBE-token-ascii', 'PRACTICE_CLOSED');

select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TU KIEM: want DEM FAIL khi dieu kien sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok%'),
  'TU KIEM: want_ok DEM FAIL khi co loi');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-error%'),
  'TU KIEM: want_error DEM FAIL khi khong co loi');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-token-ok-path%'),
  'TU KIEM: cau THANH CONG khong lot duoc want_token_error');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-token-ascii%'),
  'TU KIEM: want_token_error DEM FAIL khi message co ky tu ngoai ASCII');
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
  raise notice '  ✓ %/% phép thử chế độ luyện tập đúng',
    (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
