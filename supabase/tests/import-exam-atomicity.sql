-- Test tính all-or-nothing của `import_exam(jsonb)` + các assert nội bộ của nó.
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

-- Kỳ vọng lỗi — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO.
--
-- Bản trước của file này dùng `exception when others` trong các khối `do $$` rời:
-- mọi exception đều ghi PASS, nên một assert mới làm hàm chết vì lý do hoàn toàn
-- khác vẫn "PASS". Cùng khuôn với `rls-teacher-policies.sql` và `schema-invariants.sql`.
--
-- `P0001` = `raise exception` không kèm errcode (mọi assert trong `import_exam`).
-- `23505` = unique_violation.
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
    -- Message PHẢI là ASCII thuần: PostgREST 14.15 không serialize được ký tự ngoài
    -- ASCII trong `raise exception` — nó trả text/plain "Something went wrong" và
    -- mất sạch code/message/hint. Nghĩa là đúng lúc assert bắt được lỗi thì importer
    -- lại không đọc được lỗi đó. Xem HANDOFF §2.
    if msg ~ '[^[:ascii:]]' then
      insert into _r values (label || format(' [MESSAGE KHÔNG ASCII: %s]', msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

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
       (select count(*) from question_groups where audio_url is not null) as audio;

-- Khuôn payload hợp lệ. Các phép thử dưới đây `jsonb_set` lên nó để đổi ĐÚNG MỘT
-- thứ — nếu mỗi phép thử tự viết payload riêng thì không biết nó fail vì thứ đang
-- test hay vì một field khác chép thiếu.
create or replace function pg_temp.base_payload() returns jsonb as $f$
  select jsonb_build_object(
    'created_by', 'cccccccc-0000-4000-8000-00000000000c',
    'title', '[ATOMICITY] De mau',
    'duration_listening', 2700, 'duration_reading', 4500,
    -- Audio nằm TRÊN GROUP từ migration `20260731160000` (một file mỗi group). Group
    -- Part 2 dưới đây là group Listening duy nhất của khuôn payload này.
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','G1','part',5,'order_index',0,
                         'image_url',null,'passages','[]'::jsonb,'transcript',null,
                         'audio_url',null,'audio_duration_seconds',null),
      jsonb_build_object('group_key','GA','part',2,'order_index',0,
                         'image_url',null,'passages','[]'::jsonb,'transcript',null,
                         'audio_url','x/p2-q7.mp3','audio_duration_seconds',10)
    ),
    'questions', jsonb_build_array(
      jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','cau 1',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null)
    )
  );
$f$ language sql;

\o /dev/null

-- ── Lỗi ở GIỮA vòng lặp insert → rollback trọn ──────────────────────────────
-- 2 câu trùng `question_no`: exam + group + câu thứ 1 ĐÃ insert trước khi lỗi.
select pg_temp.want_error($$
  select import_exam(jsonb_set(pg_temp.base_payload(), '{questions}', jsonb_build_array(
    jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','cau 1',
      'option_a','a','option_b','b','option_c','c','option_d','d','correct_answer','A','explanation',null),
    jsonb_build_object('group_key','G1','question_no',101,'part',5,'question_text','cau 2 TRUNG',
      'option_a','a','option_b','b','option_c','c','option_d','d','correct_answer','B','explanation',null)
  )))
$$, 'trùng question_no → unique_violation', '23505');

select pg_temp.want(
  (select count(*) from exams where title like '[ATOMICITY]%') = 0,
  'KHÔNG sót hàng exams (dù nó được insert TRƯỚC khi lỗi)');
select pg_temp.want(
  (select count(*) from question_groups) = (select groups from _before),
  'số question_groups không đổi (group đã insert trước khi lỗi)');
select pg_temp.want(
  (select count(*) from questions) = (select questions from _before),
  'số questions không đổi (câu thứ 1 đã insert trước khi lỗi)');
select pg_temp.want(
  (select count(*) from question_groups where audio_url is not null) = (select audio from _before),
  'số group có audio không đổi');

-- ── Assert nội bộ của hàm (M4/M5/M6) ────────────────────────────────────────
select pg_temp.want_error($$ select import_exam('{"title":"x","duration_listening":2700,"duration_reading":4500}'::jsonb) $$,
  'thiếu created_by → chặn', 'P0001');

-- M4: `jsonb_array_elements(NULL)` trả 0 row và KHÔNG lỗi — bản trước tạo ra một
-- đề "trông như thật" với 0 câu.
select pg_temp.want_error($$
  select import_exam(pg_temp.base_payload() - 'questions')
$$, 'thiếu hẳn key questions → chặn (không tạo đề 0 câu)', 'P0001');
select pg_temp.want_error($$
  select import_exam(pg_temp.base_payload() - 'groups')
$$, 'thiếu hẳn key groups → chặn', 'P0001');
select pg_temp.want_error($$
  select import_exam(jsonb_set(pg_temp.base_payload(), '{questions}', '[]'::jsonb))
$$, 'questions rỗng → chặn', 'P0001');
select pg_temp.want_error($$
  select import_exam(jsonb_set(pg_temp.base_payload(), '{questions}', '"khong-phai-array"'::jsonb))
$$, 'questions không phải array → chặn', 'P0001');

-- M6: trùng `group_key` — bản trước `jsonb_set` ghi đè nên câu của group đầu bị
-- gắn sang group cuối, KHÔNG lỗi gì.
select pg_temp.want_error($$
  select import_exam(jsonb_set(pg_temp.base_payload(), '{groups}', jsonb_build_array(
    jsonb_build_object('group_key','G1','part',5,'order_index',0,
                       'image_url',null,'passages','[]'::jsonb,'transcript',null),
    jsonb_build_object('group_key','G1','part',5,'order_index',1,
                       'image_url',null,'passages','[]'::jsonb,'transcript',null)
  )))
$$, 'group_key TRÙNG → chặn (không ghi đè im lặng)', 'P0001');

-- M5: bao duration. Ghi chú thẳng: bao này KHÔNG bắt lỗi gõ lệch 10 lần (270 thay
-- vì 2700) — control cho việc đó là hằng số hardcode ở `build-import-payload.ts`.
select pg_temp.want_error($$
  select import_exam(jsonb_set(pg_temp.base_payload(), '{duration_reading}', '0'::jsonb))
$$, 'duration_reading = 0 → chặn', 'P0001');
select pg_temp.want_error($$
  select import_exam(pg_temp.base_payload() - 'duration_listening')
$$, 'thiếu duration_listening → chặn', 'P0001');

-- ── ĐỐI CHỨNG: payload hợp lệ PHẢI ghi được ─────────────────────────────────
-- Không có khối này thì mọi phép thử trên vẫn PASS khi `import_exam` chặn TẤT CẢ.
do $$
declare v_id uuid;
begin
  v_id := import_exam(pg_temp.base_payload());
  perform pg_temp.want(v_id is not null, 'ĐỐI CHỨNG: payload hợp lệ ghi được, trả exam_id');
  perform pg_temp.want((select count(*) from questions where exam_id = v_id) = 1,
    'ĐỐI CHỨNG: đề hợp lệ có đúng 1 câu');
  perform pg_temp.want((select count(*) from question_groups where exam_id = v_id) = 2,
    'ĐỐI CHỨNG: đề hợp lệ có đúng 2 group');
  perform pg_temp.want(
    (select count(*) from question_groups where exam_id = v_id and audio_url is not null) = 1,
    'ĐỐI CHỨNG: đề hợp lệ có đúng 1 group mang audio');
exception when others then
  perform pg_temp.want(false, 'ĐỐI CHỨNG THẤT BẠI — payload hợp lệ bị từ chối: ' || left(sqlerrm, 70));
end $$;

-- Đề Reading-only (không group nào có audio) VẪN phải ghi được — audio là tuỳ chọn,
-- không phải payload thiếu. Fixture của phase 05/06 đều dạng này.
do $$
declare v_id uuid;
begin
  v_id := import_exam(jsonb_set(pg_temp.base_payload(), '{groups}', jsonb_build_array(
    jsonb_build_object('group_key','G1','part',5,'order_index',0,
                       'image_url',null,'passages','[]'::jsonb,'transcript',null,
                       'audio_url',null,'audio_duration_seconds',null)
  )));
  perform pg_temp.want(
    (select count(*) from question_groups where exam_id = v_id and audio_url is not null) = 0,
    'ĐỐI CHỨNG: đề Reading-only vẫn ghi được');
exception when others then
  perform pg_temp.want(false, 'đề Reading-only bị từ chối: ' || left(sqlerrm, 70));
end $$;

-- ── Tự kiểm bộ đo ───────────────────────────────────────────────────────────
-- Nhãn không chứa `_` vì `_` là ký tự đại diện của LIKE.
select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1/0 $$, 'PROBE-code', 'P0001');        -- thật ra 22012
select pg_temp.want_error($$ select import_exam('{}'::jsonb) $$, 'PROBE-ok-path', '99999');

select pg_temp.want((select not passed from _r where label = 'PROBE-want'),
  'TỰ KIỂM: want ĐẾM FAIL khi điều kiện sai');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-code%'),
  'TỰ KIỂM: want_error ĐẾM FAIL khi SQLSTATE lệch');
select pg_temp.want((select bool_and(not passed) from _r where label like 'PROBE-ok-path%'),
  'TỰ KIỂM: SQLSTATE không tồn tại thì không lọt được');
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
  raise notice '  ✓ %/% phép thử atomicity đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
