-- Test `edit_exam_group(jsonb)` và `regrade_exam_answers(uuid, uuid)`.
--
-- HAI THỨ FILE NÀY BẢO VỆ:
--
--   1. CẤU TRÚC ĐỀ KHÔNG SỬA ĐƯỢC. Tập `questions[].id` gửi lên phải khớp CHÍNH XÁC
--      tập câu đang thuộc group. Lọt một payload thiếu câu = câu đó giữ nội dung cũ
--      trong im lặng, và GV tưởng đã sửa. Lọt một payload thừa câu = ghi đè câu của
--      group khác.
--
--   2. CHẤM LẠI KHÔNG PHÁ QUYẾT ĐỊNH CLAMP. Câu gửi muộn (`is_correct` NULL) phải
--      VẪN không được tính sau khi GV sửa đáp án. Làm lại cả bài bằng `grade_attempt`
--      là cách chắc chắn nhất để mất điều đó — nên hàm này cố ý KHÔNG gọi nó, và test
--      dưới đây kiểm đúng chỗ đó.
--
-- Chạy: npm run test:edit-exam-group  /  :remote

\set ON_ERROR_STOP on
begin;
set client_min_messages to notice;

create temp table _r (label text, passed boolean);

create or replace function pg_temp.want(cond boolean, label text) returns void as $f$
begin insert into _r values (label, coalesce(cond, false)); end $f$ language plpgsql;

-- Kỳ vọng lỗi — VÀ PHẢI LỖI VÌ ĐÚNG LÝ DO. Cùng khuôn với `import-exam-atomicity.sql`:
-- `exception when others` trơn làm mọi exception thành PASS, nên một assert mới làm
-- hàm chết vì lý do hoàn toàn khác vẫn "PASS".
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
    -- Message PHẢI ASCII thuần — PostgREST 14.15 nuốt sạch code/message/hint khi có
    -- ký tự ngoài ASCII. Xem HANDOFF §2.
    if msg ~ '[^[:ascii:]]' then
      insert into _r values (label || format(' [MESSAGE KHÔNG ASCII: %s]', msg), false);
      return;
    end if;
    insert into _r values (label, true);
  end;
end $f$ language plpgsql;

-- ════════════════════════════════════════════════════════════════════════════
-- FIXTURE
-- ════════════════════════════════════════════════════════════════════════════

-- Hai GV: A sở hữu đề, B không. Cổng sở hữu cần cả hai để test được cả hai chiều.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, created_at, updated_at,
                        confirmation_token, recovery_token, email_change,
                        email_change_token_current, email_change_token_new,
                        phone_change, phone_change_token, reauthentication_token)
values
  ('aaaaaaaa-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-a-edit@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', ''),
  ('bbbbbbbb-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'gv-b-edit@test.local', 'x', now(), now(), now(),
   '', '', '', '', '', '', '', '');

-- Bảng quy đổi: đủ dòng cho raw 0..3 hai section. Thiếu dòng thì `regrade_exam_answers`
-- BỎ QUA attempt (có chủ đích) và mọi phép thử chấm lại sẽ im lặng không đổi gì.
insert into score_conversion (section, raw_correct, scaled)
select s, r, (5 + r * 10)::smallint
from unnest(array['listening','reading']) s, generate_series(0, 3) r
on conflict do nothing;

-- Đề: 1 group Part 2 (có audio, 1 câu) + 1 group Part 5 (2 câu). Nhỏ nhất mà vẫn
-- có đủ: một group Listening để test ràng buộc audio, một group nhiều câu để test
-- khoá cấu trúc.
create or replace function pg_temp.mk_exam(p_owner uuid, p_title text) returns uuid as $f$
  select import_exam(jsonb_build_object(
    'created_by', p_owner, 'title', p_title,
    'duration_listening', 2700, 'duration_reading', 4500,
    'groups', jsonb_build_array(
      jsonb_build_object('group_key','GA','part',2,'order_index',0,
        'image_url',null,'passages','[]'::jsonb,'transcript',null,
        'audio_url','media/old-audio.mp3','audio_duration_seconds',10),
      jsonb_build_object('group_key','G5','part',5,'order_index',0,
        'image_url','media/old-image.png','passages','[]'::jsonb,'transcript',null,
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
        'correct_answer','B','explanation',null)
    )
  ));
$f$ language sql;

create temp table _fx as
select pg_temp.mk_exam('aaaaaaaa-0000-4000-8000-00000000000a', '[EDIT] de cua GV A') as exam_a,
       pg_temp.mk_exam('bbbbbbbb-0000-4000-8000-00000000000b', '[EDIT] de cua GV B') as exam_b;

create or replace function pg_temp.exam_a() returns uuid as
  $f$ select exam_a from _fx $f$ language sql;
create or replace function pg_temp.exam_b() returns uuid as
  $f$ select exam_b from _fx $f$ language sql;

-- Group Part 5 của đề A (2 câu) — đối tượng chính của mọi phép thử khoá cấu trúc.
create or replace function pg_temp.g5() returns uuid as $f$
  select id from question_groups where exam_id = pg_temp.exam_a() and part = 5
$f$ language sql;
create or replace function pg_temp.ga() returns uuid as $f$
  select id from question_groups where exam_id = pg_temp.exam_a() and part = 2
$f$ language sql;
create or replace function pg_temp.qid(p_no integer) returns uuid as $f$
  select id from questions where exam_id = pg_temp.exam_a() and question_no = p_no
$f$ language sql;

-- Payload hợp lệ cho group Part 5. Mọi phép thử `jsonb_set` lên đây để đổi ĐÚNG
-- MỘT thứ — payload viết riêng cho từng case thì không biết nó fail vì thứ đang
-- test hay vì một field chép thiếu.
create or replace function pg_temp.p5(p_teacher uuid default 'aaaaaaaa-0000-4000-8000-00000000000a')
  returns jsonb as $f$
  select jsonb_build_object(
    'teacher_id', p_teacher,
    'exam_id',    pg_temp.exam_a(),
    'group', jsonb_build_object(
      'id', pg_temp.g5(), 'audio_url', null, 'audio_duration_seconds', null,
      'image_url', 'media/old-image.png', 'passages', '[]'::jsonb, 'transcript', null),
    'questions', jsonb_build_array(
      jsonb_build_object('id', pg_temp.qid(101), 'question_text','q101',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','A','explanation',null),
      jsonb_build_object('id', pg_temp.qid(102), 'question_text','q102',
        'option_a','a','option_b','b','option_c','c','option_d','d',
        'correct_answer','B','explanation',null)
    )
  );
$f$ language sql;

-- Học sinh + 2 attempt trên đề A: một ĐÃ NỘP (chấm lại được), một ĐANG THI (không).
insert into students (id, full_name, created_by)
values ('11111111-0000-4000-8000-000000000001', 'HS Mot',
        'aaaaaaaa-0000-4000-8000-00000000000a');

insert into exam_attempts (id, exam_id, student_id, status, expires_at,
                           reading_started_at, submitted_at,
                           raw_listening, raw_reading, scaled_listening, scaled_reading, total_score)
select '22222222-0000-4000-8000-000000000002', exam_a, '11111111-0000-4000-8000-000000000001',
       'submitted', now() + interval '1 day', now() - interval '1 hour', now(),
       null, 2, null, 25, null   -- Reading-only: raw_listening NULL (§ quy ước grade_attempt)
from _fx;

insert into exam_attempts (id, exam_id, student_id, status, expires_at)
select '33333333-0000-4000-8000-000000000003', exam_a, '11111111-0000-4000-8000-000000000001',
       'in_progress', now() + interval '1 day'
from _fx;

-- Bài đã nộp: câu 101 chọn A (đúng, đã qua clamp), câu 102 chọn B (đúng, đã qua clamp),
-- câu 7 chọn A nhưng GỬI MUỘN → `is_correct` NULL. Câu muộn đó là phép thử quan trọng
-- nhất của phần chấm lại.
insert into attempt_answers (attempt_id, question_id, selected, is_correct)
values ('22222222-0000-4000-8000-000000000002', pg_temp.qid(101), 'A', true),
       ('22222222-0000-4000-8000-000000000002', pg_temp.qid(102), 'B', true),
       ('22222222-0000-4000-8000-000000000002', pg_temp.qid(7),   'A', null);

\o /dev/null

-- ════════════════════════════════════════════════════════════════════════════
-- edit_exam_group — CỔNG
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want_error(
  $$ select edit_exam_group(pg_temp.p5('bbbbbbbb-0000-4000-8000-00000000000b')) $$,
  'GV khác → EDIT_NOT_OWNER', '42501');

select pg_temp.want_error(
  $$ select edit_exam_group(jsonb_set(pg_temp.p5(), '{group,id}',
       to_jsonb((select id from question_groups where exam_id = pg_temp.exam_b() limit 1)))) $$,
  'group của đề khác → EDIT_GROUP_NOT_FOUND', 'P0002');

select pg_temp.want_error(
  $$ select edit_exam_group(pg_temp.p5() - 'teacher_id') $$,
  'thiếu teacher_id → EDIT_BAD_PAYLOAD', '22023');

select pg_temp.want_error(
  $$ select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions}', '"khong-phai-array"'::jsonb)) $$,
  'questions không phải array → EDIT_BAD_PAYLOAD', '22023');

-- ── Khoá cấu trúc: bốn cách phá, bốn lần từ chối ────────────────────────────

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions}',
    (pg_temp.p5() -> 'questions') || jsonb_build_array(
      jsonb_build_object('id', pg_temp.qid(7), 'question_text','xen ngang',
        'option_a','a','option_b','b','option_c','c','option_d',null,
        'correct_answer','A','explanation',null))))
$$, 'THỪA một câu (của group khác) → MISMATCH', '22023');

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions}',
    jsonb_build_array((pg_temp.p5() -> 'questions') -> 0)))
$$, 'THIẾU một câu → MISMATCH', '22023');

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions}',
    jsonb_build_array((pg_temp.p5() -> 'questions') -> 0,
                      (pg_temp.p5() -> 'questions') -> 0)))
$$, 'TRÙNG id trong payload → MISMATCH', '22023');

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions,1,id}',
    to_jsonb(pg_temp.qid(7))))
$$, 'thay một câu bằng câu của group khác → MISMATCH', '22023');

-- ── Ràng buộc DB vẫn đứng sau lưng ──────────────────────────────────────────

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(jsonb_set(pg_temp.p5(),
    '{group,audio_url}', '"media/moi.mp3"'), '{group,audio_duration_seconds}', '30'))
$$, 'thêm audio vào group Part 5 → CHECK audio_listening_only', '23514');

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{questions,0,correct_answer}', '"Z"'))
$$, 'correct_answer ngoài A-D → CHECK', '23514');

-- ĐỀ A group Part 2: đáp án D trong khi chỉ có 3 option.
select pg_temp.want_error($$
  select edit_exam_group(jsonb_build_object(
    'teacher_id', 'aaaaaaaa-0000-4000-8000-00000000000a',
    'exam_id', pg_temp.exam_a(),
    'group', jsonb_build_object('id', pg_temp.ga(),
      'audio_url','media/old-audio.mp3','audio_duration_seconds',10,
      'image_url',null,'passages','[]'::jsonb,'transcript',null),
    'questions', jsonb_build_array(
      jsonb_build_object('id', pg_temp.qid(7), 'question_text','p2',
        'option_a','a','option_b','b','option_c','c','option_d',null,
        'correct_answer','D','explanation',null))))
$$, 'Part 2 đáp án D → CHECK part2_has_three_options', '23514');

select pg_temp.want_error($$
  select edit_exam_group(jsonb_set(pg_temp.p5(), '{group,audio_duration_seconds}', '30'))
$$, 'duration mà không có audio_url → CHECK audio_needs_duration', '23514');

-- ── Không gì bị ghi qua các phép thử trên ───────────────────────────────────
select pg_temp.want(
  (select question_text from questions where id = pg_temp.qid(101)) = 'q101'
  and (select correct_answer from questions where id = pg_temp.qid(102)) = 'B'
  and (select audio_url from question_groups where id = pg_temp.g5()) is null,
  'sau 12 lần từ chối: KHÔNG dòng nào bị ghi');

-- ════════════════════════════════════════════════════════════════════════════
-- edit_exam_group — ĐỐI CHỨNG: payload hợp lệ PHẢI ghi được
--
-- Không có khối này thì mọi phép thử trên vẫn PASS khi hàm chặn TẤT CẢ.
-- ════════════════════════════════════════════════════════════════════════════

do $$
declare v_out jsonb;
begin
  v_out := edit_exam_group(jsonb_set(pg_temp.p5(), '{questions,0,explanation}', '"giai thich moi"'));
  perform pg_temp.want(
    (select explanation from questions where id = pg_temp.qid(101)) = 'giai thich moi',
    'ĐỐI CHỨNG: sửa explanation ghi được');
  perform pg_temp.want((v_out ->> 'answers_changed')::boolean = false,
    'answers_changed = false khi chỉ đổi explanation');
  perform pg_temp.want((v_out ->> 'submitted_count')::integer = 1,
    'submitted_count đếm đúng 1 bài đã nộp (không tính bài đang thi)');
  perform pg_temp.want(jsonb_array_length(v_out -> 'orphaned_media') = 0,
    'ĐỐI CHỨNG: không đổi media → orphaned_media rỗng');
exception when others then
  perform pg_temp.want(false, 'ĐỐI CHỨNG THẤT BẠI — payload hợp lệ bị từ chối: ' || left(sqlerrm, 90));
end $$;

do $$
declare v_out jsonb;
begin
  v_out := edit_exam_group(jsonb_set(pg_temp.p5(), '{group,image_url}', '"media/anh-moi.png"'));
  perform pg_temp.want(v_out -> 'orphaned_media' = '["media/old-image.png"]'::jsonb,
    'thay ảnh → orphaned_media chứa ĐÚNG path cũ');
  perform pg_temp.want(
    (select image_url from question_groups where id = pg_temp.g5()) = 'media/anh-moi.png',
    'thay ảnh → DB trỏ path mới');
exception when others then
  perform pg_temp.want(false, 'thay ảnh thất bại: ' || left(sqlerrm, 90));
end $$;

-- Xoá audio: url và duration phải cùng về NULL (CHECK bắt cặp).
do $$
declare v_out jsonb;
begin
  v_out := edit_exam_group(jsonb_build_object(
    'teacher_id', 'aaaaaaaa-0000-4000-8000-00000000000a',
    'exam_id', pg_temp.exam_a(),
    'group', jsonb_build_object('id', pg_temp.ga(),
      'audio_url', null, 'audio_duration_seconds', null,
      'image_url', null, 'passages', '[]'::jsonb, 'transcript', null),
    'questions', jsonb_build_array(
      jsonb_build_object('id', pg_temp.qid(7), 'question_text','p2',
        'option_a','a','option_b','b','option_c','c','option_d',null,
        'correct_answer','A','explanation',null))));
  perform pg_temp.want(v_out -> 'orphaned_media' = '["media/old-audio.mp3"]'::jsonb,
    'xoá audio → orphaned_media chứa path audio cũ');
  perform pg_temp.want(
    (select audio_url is null and audio_duration_seconds is null
       from question_groups where id = pg_temp.ga()),
    'xoá audio → cả url lẫn duration về NULL');
exception when others then
  perform pg_temp.want(false, 'xoá audio thất bại: ' || left(sqlerrm, 90));
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- regrade_exam_answers
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want_error(
  $$ select regrade_exam_answers(pg_temp.exam_a(), 'bbbbbbbb-0000-4000-8000-00000000000b') $$,
  'chấm lại đề của GV khác → EDIT_NOT_OWNER', '42501');

-- Đổi đáp án câu 102 từ B sang C → HS chọn B nên câu đó thành SAI. raw_reading 2 → 1.
do $$
declare v_edit jsonb; v_out jsonb;
begin
  v_edit := edit_exam_group(jsonb_set(pg_temp.p5(), '{questions,1,correct_answer}', '"C"'));
  perform pg_temp.want((v_edit ->> 'answers_changed')::boolean,
    'đổi correct_answer → answers_changed = true');

  -- TRƯỚC khi bấm chấm lại: điểm CHƯA đổi. Đây là điều kiện của "không tự động".
  perform pg_temp.want((select raw_reading from exam_attempts
                         where id = '22222222-0000-4000-8000-000000000002') = 2,
    'ghi xong mà CHƯA chấm lại → điểm giữ nguyên');

  v_out := regrade_exam_answers(pg_temp.exam_a(), 'aaaaaaaa-0000-4000-8000-00000000000a');
  perform pg_temp.want((v_out ->> 'regraded')::integer = 1, 'chấm lại đúng 1 bài đã nộp');
  perform pg_temp.want((v_out ->> 'changed')::integer = 1, 'đếm đúng 1 bài đổi điểm');
exception when others then
  perform pg_temp.want(false, 'chấm lại thất bại: ' || left(sqlerrm, 90));
end $$;

select pg_temp.want(
  (select raw_reading from exam_attempts where id = '22222222-0000-4000-8000-000000000002') = 1,
  'raw_reading 2 → 1 sau khi đáp án đổi');
-- So với CHÍNH bảng quy đổi, không với một con số cứng.
--
-- Bản trước hardcode 15 theo công thức giả `5 + raw*10` mà fixture chèn. Nhưng fixture
-- dùng `on conflict do nothing`: khi bảng THẬT đã nạp (`npm run seed:scores`), giá trị
-- thật thắng và phép thử đỏ — trong khi hàm chạy hoàn toàn đúng. Thứ cần kiểm là "có
-- tra bảng không", không phải "bảng chứa số nào".
select pg_temp.want(
  (select scaled_reading from exam_attempts where id = '22222222-0000-4000-8000-000000000002')
  = (select scaled from score_conversion where section = 'reading' and raw_correct = 1),
  'scaled_reading tra ĐÚNG bảng quy đổi cho raw = 1');
select pg_temp.want(
  (select is_correct from attempt_answers
    where attempt_id = '22222222-0000-4000-8000-000000000002' and question_id = pg_temp.qid(102))
  = false,
  'is_correct câu 102 đổi thành false');

-- ── PHÉP THỬ QUAN TRỌNG NHẤT ────────────────────────────────────────────────
-- Câu 7 gửi MUỘN (`is_correct` NULL = bị clamp). Nó chọn A và đáp án vẫn là A —
-- nếu chấm lại làm lại cả bài thì nó sẽ thành `true` và học sinh được thêm điểm
-- cho một câu đã quá hạn.
select pg_temp.want(
  (select is_correct from attempt_answers
    where attempt_id = '22222222-0000-4000-8000-000000000002' and question_id = pg_temp.qid(7))
  is null,
  'câu bị CLAMP giữ nguyên NULL sau khi chấm lại (không được hồi sinh)');

select pg_temp.want(
  (select raw_listening is null and total_score is null
     from exam_attempts where id = '22222222-0000-4000-8000-000000000002'),
  'đề Reading-only giữ raw_listening/total_score NULL');

select pg_temp.want(
  (select status from exam_attempts where id = '33333333-0000-4000-8000-000000000003')
  = 'in_progress'
  and (select raw_reading from exam_attempts
        where id = '33333333-0000-4000-8000-000000000003') is null,
  'ĐỐI CHỨNG: bài ĐANG THI không bị chạm');

select pg_temp.want(
  (select submitted_at is not null from exam_attempts
    where id = '22222222-0000-4000-8000-000000000002'),
  'submitted_at không bị xoá / dời');

-- Chấm lại lần hai không đổi gì thêm — idempotent.
do $$
declare v_out jsonb;
begin
  v_out := regrade_exam_answers(pg_temp.exam_a(), 'aaaaaaaa-0000-4000-8000-00000000000a');
  perform pg_temp.want((v_out ->> 'changed')::integer = 0,
    'chấm lại lần hai → changed = 0 (idempotent)');
exception when others then
  perform pg_temp.want(false, 'chấm lại lần hai thất bại: ' || left(sqlerrm, 90));
end $$;

-- ── Bảng quy đổi THIẾU dòng → BỎ QUA, và phải NÓI RA ───────────────────────
--
-- Điều kiện `exists` trong hàm cố ý bỏ qua attempt thiếu dòng thay vì ghi NULL đè
-- lên điểm cũ. Nhưng nếu vẫn đếm nó vào `regraded` thì nhánh phòng thủ thành nhánh
-- nói dối: GV thấy "đã chấm lại 30 bài" trong khi 5 bài không được chạm.
do $$
declare v_out jsonb; v_scaled_truoc smallint; v_raw smallint;
begin
  select raw_reading, scaled_reading into v_raw, v_scaled_truoc
    from exam_attempts where id = '22222222-0000-4000-8000-000000000002';

  delete from score_conversion where section = 'reading' and raw_correct = v_raw;

  v_out := regrade_exam_answers(pg_temp.exam_a(), 'aaaaaaaa-0000-4000-8000-00000000000a');
  perform pg_temp.want((v_out ->> 'skipped')::integer = 1,
    'thiếu dòng quy đổi → skipped = 1 (nói ra, không im lặng)');
  perform pg_temp.want((v_out ->> 'regraded')::integer = 0,
    'thiếu dòng quy đổi → regraded = 0, KHÔNG khai khống');
  perform pg_temp.want(
    (select scaled_reading from exam_attempts
      where id = '22222222-0000-4000-8000-000000000002') = v_scaled_truoc,
    'thiếu dòng quy đổi → điểm CŨ giữ nguyên, không bị ghi NULL đè');

  insert into score_conversion (section, raw_correct, scaled)
    values ('reading', v_raw, v_scaled_truoc);
exception when others then
  perform pg_temp.want(false, 'nhánh thiếu dòng quy đổi lỗi: ' || left(sqlerrm, 90));
end $$;

-- ĐỐI CHỨNG: nạp lại dòng đó thì chấm lại chạm tới bài đó như thường.
do $$
declare v_out jsonb;
begin
  v_out := regrade_exam_answers(pg_temp.exam_a(), 'aaaaaaaa-0000-4000-8000-00000000000a');
  perform pg_temp.want((v_out ->> 'skipped')::integer = 0,
    'ĐỐI CHỨNG: bảng đủ dòng → skipped = 0');
  perform pg_temp.want((v_out ->> 'regraded')::integer = 1,
    'ĐỐI CHỨNG: bảng đủ dòng → regraded = 1');
exception when others then
  perform pg_temp.want(false, 'đối chứng skipped lỗi: ' || left(sqlerrm, 90));
end $$;

-- Đề không có bài nộp nào → 0/0, không lỗi.
do $$
declare v_out jsonb;
begin
  v_out := regrade_exam_answers(pg_temp.exam_b(), 'bbbbbbbb-0000-4000-8000-00000000000b');
  perform pg_temp.want((v_out ->> 'regraded')::integer = 0,
    'đề chưa ai nộp → regraded = 0, không lỗi');
exception when others then
  perform pg_temp.want(false, 'đề chưa ai nộp bị lỗi: ' || left(sqlerrm, 90));
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Cổng `is_published` — để CUỐI vì nó khoá đề lại
-- ════════════════════════════════════════════════════════════════════════════

update exams set is_published = true where id = pg_temp.exam_a();

select pg_temp.want_error($$ select edit_exam_group(pg_temp.p5()) $$,
  'đề đang mở → EDIT_PUBLISHED', '42501');

-- Chấm lại KHÔNG bị cổng này chặn: nó không sửa đề, và GV cần chấm lại được sau khi
-- đã mở đề lại cho lớp sau.
do $$
begin
  perform regrade_exam_answers(pg_temp.exam_a(), 'aaaaaaaa-0000-4000-8000-00000000000a');
  perform pg_temp.want(true, 'ĐỐI CHỨNG: đề đang mở VẪN chấm lại được');
exception when others then
  perform pg_temp.want(false, 'chấm lại bị chặn oan khi đề đang mở: ' || left(sqlerrm, 90));
end $$;

update exams set is_published = false where id = pg_temp.exam_a();

-- ════════════════════════════════════════════════════════════════════════════
-- GRANT — hai hàm mới KHÔNG được lọt ra `authenticated`
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want(
  not has_function_privilege('authenticated', 'public.edit_exam_group(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.edit_exam_group(jsonb)', 'execute'),
  'GRANT: edit_exam_group KHÔNG cấp cho authenticated/anon');
select pg_temp.want(
  not has_function_privilege('authenticated', 'public.regrade_exam_answers(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.regrade_exam_answers(uuid,uuid)', 'execute'),
  'GRANT: regrade_exam_answers KHÔNG cấp cho authenticated/anon');
select pg_temp.want(
  has_function_privilege('service_role', 'public.edit_exam_group(jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.regrade_exam_answers(uuid,uuid)', 'execute'),
  'ĐỐI CHỨNG: service_role EXECUTE được cả hai');

-- ════════════════════════════════════════════════════════════════════════════
-- Tự kiểm bộ đo — suite luôn-xanh còn tệ hơn không có suite
-- ════════════════════════════════════════════════════════════════════════════

select pg_temp.want(false, 'PROBE-want');
select pg_temp.want_error($$ select 1/0 $$, 'PROBE-code', 'P0001');   -- thật ra 22012
select pg_temp.want_error($$ select 1 $$, 'PROBE-ok-path', '42501');  -- không lỗi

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
  raise notice '  ✓ %/% phép thử sửa đề đúng', (select count(*) from _r), (select count(*) from _r);
end $$;

rollback;
