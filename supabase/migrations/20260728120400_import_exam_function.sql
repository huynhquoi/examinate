-- `import_exam(jsonb)` — ghi trọn một đề trong MỘT transaction.
--
-- Vì sao là hàm plpgsql chứ không phải loạt insert từ TS:
--   supabase-js không có transaction nhiều câu lệnh. Ghi 1 exam + 54 group +
--   200 câu bằng 255 lời gọi riêng lẻ nghĩa là mất mạng ở câu thứ 137 để lại một
--   đề dở dang trong DB — trạng thái rác khó dọn, và tệ hơn: trông như đề thật.
--   Một lời gọi hàm = một transaction, Postgres tự lo atomic.
--
-- Validate KHÔNG làm ở đây. Nó đã xong ở TS (23 luật, có test) với thông báo lỗi
-- kèm SỐ DÒNG EXCEL — thứ mà plpgsql không biết. Hàm này chỉ ghi, và dựa vào
-- CHECK/FK/UNIQUE của schema làm lưới an toàn cuối.

create or replace function import_exam(payload jsonb)
returns uuid
language plpgsql
security invoker  -- chạy bằng quyền người gọi (service_role). KHÔNG cần definer.
as $$
declare
  v_exam_id     uuid := coalesce((payload ->> 'exam_id')::uuid, gen_random_uuid());
  v_created_by  uuid := (payload ->> 'created_by')::uuid;
  v_group_ids   jsonb := '{}'::jsonb;  -- group_key → uuid
  v_group       jsonb;
  v_question    jsonb;
  v_audio       jsonb;
  v_new_id      uuid;
begin
  if v_created_by is null then
    raise exception 'payload thiếu created_by (uuid của GV)';
  end if;

  insert into exams (id, title, created_by, duration_listening, duration_reading)
  values (
    v_exam_id,
    payload ->> 'title',
    v_created_by,
    (payload ->> 'duration_listening')::integer,
    (payload ->> 'duration_reading')::integer
  );

  -- Audio: đúng 4 hàng, PK (exam_id, part) chặn trùng part.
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

    v_group_ids := jsonb_set(v_group_ids, array[v_group ->> 'group_key'], to_jsonb(v_new_id));
  end loop;

  for v_question in select * from jsonb_array_elements(payload -> 'questions') loop
    if not v_group_ids ? (v_question ->> 'group_key') then
      raise exception 'câu % trỏ tới group_key "%" không có trong payload',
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

  return v_exam_id;
end;
$$;

comment on function import_exam(jsonb) is
  'Ghi trọn một đề trong một transaction. Gọi bằng service_role sau khi validate ở TS.';

-- Chỉ Edge Function / script import (service_role) được gọi.
-- GV client (authenticated) KHÔNG được: nhập đề đi qua script local, không qua web.
revoke all on function import_exam(jsonb) from public, anon, authenticated;
grant execute on function import_exam(jsonb) to service_role;
