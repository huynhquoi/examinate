-- Test tính all-or-nothing của `import_exam(jsonb)`.
--
-- Đây là LÝ DO TỒN TẠI của hàm plpgsql đó. supabase-js không có transaction
-- nhiều câu lệnh; ghi 1 exam + 103 group + 200 câu bằng 300 lời gọi riêng lẻ
-- nghĩa là mất mạng ở câu thứ 137 để lại một đề DỞ DANG — và đề dở dang trông
-- như đề thật, không ai phát hiện tới lúc học sinh mở bài ra thiếu câu.
--
-- Một lời gọi function = một statement = Postgres tự lo atomic. Test này kiểm
-- đúng điều đó, kể cả khi lỗi xảy ra ở GIỮA vòng lặp insert.
--
-- Chạy: npm run test:import-atomicity  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- GV để gán created_by.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values ('cccccccc-0000-4000-8000-00000000000c',
        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'gv-atomicity@test.local', 'x', now(), now(), now(),
        '', '', '', '', '', '', '', '');

create temp table _before as
select (select count(*) from exams)           as exams,
       (select count(*) from question_groups) as groups,
       (select count(*) from questions)       as questions,
       (select count(*) from exam_audio_parts) as audio;

\o /dev/null

-- ── Payload lỗi: 2 câu TRÙNG question_no, lỗi xảy ra ở câu thứ 2 ────────────
-- Nghĩa là exam + group + câu thứ 1 ĐÃ được insert trước khi gặp lỗi.
do $$
declare v_err text;
begin
  begin
    perform import_exam(jsonb_build_object(
      'created_by', 'cccccccc-0000-4000-8000-00000000000c',
      'title', '[ATOMICITY] Đề phải rollback',
      'duration_listening', 2700, 'duration_reading', 4500,
      'audio_parts', jsonb_build_array(
        jsonb_build_object('part', 1, 'audio_url', 'x/part1.mp3', 'duration_seconds', 10)
      ),
      'groups', jsonb_build_array(
        jsonb_build_object('group_key','G1','part',5,'order_index',0,
                           'image_url',null,'passages','[]'::jsonb,'transcript',null)
      ),
      'questions', jsonb_build_array(
        jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','câu 1',
          'option_a','a','option_b','b','option_c','c','option_d','d',
          'correct_answer','A','explanation',null),
        jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','câu 2 TRÙNG',
          'option_a','a','option_b','b','option_c','c','option_d','d',
          'correct_answer','B','explanation',null)
      )
    ));
    perform pg_temp.want(false, 'payload trùng question_no phải RAISE');
  exception when others then
    v_err := sqlerrm;
    perform pg_temp.want(true, 'payload trùng question_no → raise: ' || left(v_err, 45));
  end;
end $$;

-- ── Không được sót gì ───────────────────────────────────────────────────────
select pg_temp.want(
  (select count(*) from exams where title = '[ATOMICITY] Đề phải rollback') = 0,
  'KHÔNG sót hàng exams (dù nó được insert TRƯỚC khi lỗi)');
select pg_temp.want(
  (select count(*) from exams) = (select exams from _before),
  'số exams không đổi');
select pg_temp.want(
  (select count(*) from question_groups) = (select groups from _before),
  'số question_groups không đổi (group đã insert trước khi lỗi)');
select pg_temp.want(
  (select count(*) from questions) = (select questions from _before),
  'số questions không đổi (câu thứ 1 đã insert trước khi lỗi)');
select pg_temp.want(
  (select count(*) from exam_audio_parts) = (select audio from _before),
  'số exam_audio_parts không đổi');

-- ── Chiều ngược lại: payload hợp lệ PHẢI ghi được ───────────────────────────
do $$
declare v_id uuid;
begin
  v_id := import_exam(jsonb_build_object(
    'created_by', 'cccccccc-0000-4000-8000-00000000000c',
    'title', '[ATOMICITY] Đề hợp lệ',
    'duration_listening', 2700, 'duration_reading', 4500,
    'audio_parts', jsonb_build_array(
      jsonb_build_object('part', 1, 'audio_url', 'x/part1.mp3', 'duration_seconds', 10)
    ),
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G1','part',5,'order_index',0,
                         'image_url',null,'passages','[]'::jsonb,'transcript',null)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','câu 1',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  ));
  perform pg_temp.want(v_id is not null, 'payload hợp lệ → ghi được, trả về exam_id');
  perform pg_temp.want(
    (select count(*) from questions where exam_id = v_id) = 1,
    'đề hợp lệ có đúng 1 câu');
  perform pg_temp.want(
    (select count(*) from exam_audio_parts where exam_id = v_id) = 1,
    'đề hợp lệ có đúng 1 hàng audio');
exception when others then
  perform pg_temp.want(false, 'payload hợp lệ bị từ chối: ' || left(sqlerrm, 60));
end $$;

-- ── payload thiếu created_by phải bị chặn ───────────────────────────────────
do $$
begin
  begin
    perform import_exam('{"title":"x","duration_listening":2700,"duration_reading":4500}'::jsonb);
    perform pg_temp.want(false, 'payload thiếu created_by phải RAISE');
  exception when others then
    perform pg_temp.want(true, 'payload thiếu created_by → raise');
  end;
end $$;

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
  raise notice '  ✓ %/% phép thử atomicity đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
