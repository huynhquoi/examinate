create or replace function public.apply_exam_content_update(payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_teacher uuid;
  v_exam    uuid;
  v_g_want  integer;
  v_q_want  integer;
  v_g_rows  integer;
  v_q_rows  integer;
begin
  if payload is null or jsonb_typeof(payload) <> 'object'
     or nullif(payload ->> 'teacher_id', '') is null
     or nullif(payload ->> 'exam_id', '') is null
     or jsonb_typeof(payload -> 'groups') is distinct from 'array'
     or jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'EDIT_BAD_PAYLOAD: need teacher_id, exam_id, groups[] and questions[]'
      using errcode = '22023';
  end if;

  v_teacher := (payload ->> 'teacher_id')::uuid;
  v_exam    := (payload ->> 'exam_id')::uuid;

  if not exists (select 1 from public.exams e where e.id = v_exam and e.created_by = v_teacher) then
    raise exception 'EDIT_NOT_OWNER: exam not found or not owned by this teacher'
      using errcode = '42501';
  end if;

  v_g_want := jsonb_array_length(payload -> 'groups');
  v_q_want := jsonb_array_length(payload -> 'questions');

  update public.question_groups g
     set passages   = coalesce(x.passages, '[]'::jsonb),
         transcript = x.transcript
    from jsonb_to_recordset(payload -> 'groups') as x(
      id uuid, passages jsonb, transcript text, old_passages jsonb, old_transcript text)
   where g.id = x.id and g.exam_id = v_exam
     -- Row must still hold the value the diff was computed against, else a concurrent edit is lost
     and (g.passages, g.transcript) is not distinct from (coalesce(x.old_passages, '[]'::jsonb), x.old_transcript);
  get diagnostics v_g_rows = row_count;

  -- Row count must equal payload length: unknown, foreign, duplicate or changed-since-preview rows all fall short
  if v_g_rows <> v_g_want then
    raise exception 'XLSX_TARGET_MISMATCH: updated % groups but payload had %', v_g_rows, v_g_want
      using errcode = '22023';
  end if;

  update public.questions q
     set question_text  = x.question_text,
         option_a       = x.option_a,
         option_b       = x.option_b,
         option_c       = x.option_c,
         option_d       = x.option_d,
         correct_answer = x.correct_answer,
         explanation    = x.explanation
    from jsonb_to_recordset(payload -> 'questions') as x(
      id uuid, question_text text, option_a text, option_b text, option_c text,
      option_d text, correct_answer text, explanation text,
      old_question_text text, old_option_a text, old_option_b text, old_option_c text,
      old_option_d text, old_correct_answer text, old_explanation text)
   where q.id = x.id and q.exam_id = v_exam
     and (q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer::text, q.explanation)
         is not distinct from (x.old_question_text, x.old_option_a, x.old_option_b, x.old_option_c,
                               x.old_option_d, x.old_correct_answer, x.old_explanation);
  get diagnostics v_q_rows = row_count;

  if v_q_rows <> v_q_want then
    raise exception 'XLSX_TARGET_MISMATCH: updated % questions but payload had %', v_q_rows, v_q_want
      using errcode = '22023';
  end if;

  return jsonb_build_object('ok', true, 'groups_updated', v_g_rows, 'questions_updated', v_q_rows);
end;
$$;

comment on function public.apply_exam_content_update(jsonb) is
  'Overwrite text content of listed groups and questions in one transaction. Structure and media are never touched.';

revoke all on function public.apply_exam_content_update(jsonb) from public, anon, authenticated;
grant execute on function public.apply_exam_content_update(jsonb) to service_role;
