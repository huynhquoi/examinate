-- `import_exam` tự kiểm thứ nó vừa ghi — findings M4, M5, M6 của bản review 01–05.
--
-- ─── BA LỖ ĐANG BỊT ─────────────────────────────────────────────────────────
--
-- M4 — KHÔNG assert số row sau khi chèn. `jsonb_array_elements(NULL)` trả 0 row và
--      KHÔNG lỗi, nên một payload thiếu hẳn key `questions` tạo ra một hàng `exams`
--      "trông như thật" với 0 câu. Validator TS chặn trước, nhưng lưới an toàn cuối
--      thì không được dựa vào lưới trước.
--
-- M6 — `group_key` TRÙNG trong payload: `jsonb_set` ghi đè, nên map chỉ giữ group
--      cuối và mọi câu của group đầu bị gắn sang group cuối. Không CHECK nào chặn,
--      không lỗi nào bật lên — đề vào DB với câu nằm sai group.
--
-- M5 — `duration_*` nhận từ payload, CHECK của bảng chỉ `> 0`.
--      LƯU Ý THẲNG: bao dưới đây KHÔNG bắt được lỗi gõ lệch 10 lần (270 thay vì
--      2700) — nó vẫn trong bao. Control thật cho việc đó là `build-import-payload.ts`
--      hardcode `DURATION_LISTENING_SECONDS`/`DURATION_READING_SECONDS` từ
--      `toeic-constants.ts`; ở đây chỉ chặn null / 0 / âm / vô lý.
--
-- ─── MỌI `raise` Ở ĐÂY LÀ ASCII THUẦN ───────────────────────────────────────
--
-- PostgREST 14.15 không serialize được ký tự ngoài ASCII trong `raise exception`:
-- nó bỏ luôn JSON lỗi và trả text/plain "Something went wrong" — mất sạch code,
-- message, hint. Bản trước của hàm này raise tiếng Việt, nên đúng lúc nó bắt được
-- lỗi thì importer lại không đọc được lỗi đó. Tiếng Việt để ở comment.

create or replace function import_exam(payload jsonb)
returns uuid
language plpgsql
security invoker  -- chạy bằng quyền người gọi (service_role). KHÔNG cần definer.
as $$
declare
  v_exam_id     uuid := coalesce((payload ->> 'exam_id')::uuid, gen_random_uuid());
  v_created_by  uuid := (payload ->> 'created_by')::uuid;
  v_dur_listen  integer := (payload ->> 'duration_listening')::integer;
  v_dur_read    integer := (payload ->> 'duration_reading')::integer;
  v_group_ids   jsonb := '{}'::jsonb;  -- group_key → uuid
  v_group       jsonb;
  v_question    jsonb;
  v_audio       jsonb;
  v_new_id      uuid;
  v_key         text;
  v_want_groups integer;
  v_want_qs     integer;
  v_got         integer;
begin
  if v_created_by is null then
    raise exception 'payload is missing created_by (teacher uuid)';
  end if;

  -- ── Payload phải có hình dạng đúng TRƯỚC khi ghi dòng nào ─────────────────
  if jsonb_typeof(payload -> 'groups') is distinct from 'array' then
    raise exception 'payload.groups must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'groups'), 'null');
  end if;
  if jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'payload.questions must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'questions'), 'null');
  end if;

  v_want_groups := jsonb_array_length(payload -> 'groups');
  v_want_qs     := jsonb_array_length(payload -> 'questions');

  if v_want_groups = 0 then
    raise exception 'payload.groups is empty - refusing to create an exam with no groups';
  end if;
  if v_want_qs = 0 then
    raise exception 'payload.questions is empty - refusing to create an exam with no questions';
  end if;

  if v_dur_listen is null or v_dur_read is null then
    raise exception 'payload is missing duration_listening or duration_reading';
  end if;
  -- Bao rộng có chủ đích: 60s..4h. Xem ghi chú M5 ở đầu file.
  if v_dur_listen not between 60 and 14400 or v_dur_read not between 60 and 14400 then
    raise exception 'duration out of range: listening=%, reading=% (expected 60..14400 seconds)',
      v_dur_listen, v_dur_read;
  end if;

  insert into exams (id, title, created_by, duration_listening, duration_reading)
  values (v_exam_id, payload ->> 'title', v_created_by, v_dur_listen, v_dur_read);

  -- Audio: PK (exam_id, part) chặn trùng part.
  for v_audio in select * from jsonb_array_elements(payload -> 'audio_parts') loop
    insert into exam_audio_parts (exam_id, part, audio_url, duration_seconds)
    values (
      v_exam_id,
      (v_audio ->> 'part')::smallint,
      v_audio ->> 'audio_url',
      (v_audio ->> 'duration_seconds')::integer
    );
  end loop;

  -- Groups: giữ map group_key → uuid để nối câu hỏi ở vòng sau.
  for v_group in select * from jsonb_array_elements(payload -> 'groups') loop
    v_key := v_group ->> 'group_key';
    if v_key is null or v_key = '' then
      raise exception 'a group row has an empty group_key';
    end if;
    -- M6: trùng key thì DỪNG, không ghi đè. Ghi đè là gắn câu sai group trong im lặng.
    if v_group_ids ? v_key then
      raise exception 'duplicate group_key "%" in payload', v_key;
    end if;

    insert into question_groups (exam_id, part, order_index, image_url, passages, transcript)
    values (
      v_exam_id,
      (v_group ->> 'part')::smallint,
      (v_group ->> 'order_index')::integer,
      v_group ->> 'image_url',
      coalesce(v_group -> 'passages', '[]'::jsonb),
      v_group ->> 'transcript'
    )
    returning id into v_new_id;

    v_group_ids := jsonb_set(v_group_ids, array[v_key], to_jsonb(v_new_id));
  end loop;

  for v_question in select * from jsonb_array_elements(payload -> 'questions') loop
    if not v_group_ids ? (v_question ->> 'group_key') then
      raise exception 'question % references group_key "%" that is not in the payload',
        v_question ->> 'question_no', v_question ->> 'group_key';
    end if;

    insert into questions (
      group_id, exam_id, part, question_no, question_text,
      option_a, option_b, option_c, option_d, correct_answer, explanation
    ) values (
      (v_group_ids ->> (v_question ->> 'group_key'))::uuid,
      v_exam_id,
      (v_question ->> 'part')::smallint,
      (v_question ->> 'question_no')::smallint,
      v_question ->> 'question_text',
      v_question ->> 'option_a',
      v_question ->> 'option_b',
      v_question ->> 'option_c',
      v_question ->> 'option_d',
      v_question ->> 'correct_answer',
      v_question ->> 'explanation'
    );
  end loop;

  -- ── M4: đếm lại thứ đã ghi ────────────────────────────────────────────────
  --
  -- Không phải nghi Postgres đếm sai — mà vì `jsonb_array_elements` trên giá trị
  -- không-phải-array bỏ qua trong im lặng, và một `continue` thêm vào vòng lặp ở
  -- phiên sau cũng vậy. Assert ở đây làm "ghi thiếu" thành rollback, không thành
  -- một đề trông như thật.
  select count(*) into v_got from question_groups where exam_id = v_exam_id;
  if v_got <> v_want_groups then
    raise exception 'wrote % groups but payload had %', v_got, v_want_groups;
  end if;

  select count(*) into v_got from questions where exam_id = v_exam_id;
  if v_got <> v_want_qs then
    raise exception 'wrote % questions but payload had %', v_got, v_want_qs;
  end if;

  return v_exam_id;
end;
$$;

comment on function import_exam(jsonb) is
  'Ghi tron mot de trong mot transaction, tu assert so row da ghi. Goi bang service_role sau khi validate o TS.';

revoke all on function import_exam(jsonb) from public, anon, authenticated;
grant execute on function import_exam(jsonb) to service_role;
