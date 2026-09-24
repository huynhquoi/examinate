-- Dictation: cot dictation_template tren question_groups + bang dictation_attempts.
-- Phase 04 cua plans/260923-1557-chuyen-app-sang-luyen-tap/phase-04-dictation-luu-luot.md
-- (KI1, KI3, KI4). Xem brainstorm C1-C5.
--
-- ─── VÌ SAO `dictation_template` LÀ CỘT RIÊNG, KHÔNG NHÉT VÀO `transcript` ────
--
-- `transcript` hiện ở BA nơi (tab đáp án, review card, trang sửa đề) — nhét dấu
-- `[ ]` vào đó buộc STRIP ở mọi nơi hiển thị, và transcript import từ Excel có sẵn
-- ký tự `[` (hiếm nhưng có thể) sẽ đột nhiên biến thành một ô trống. Cái giá của
-- cột riêng: GV sửa `transcript` mà quên sửa `dictation_template` theo thì hai cột
-- LỆCH NỘI DUNG — trang sửa đề cảnh báo việc này ở tầng client
-- (`validateTemplate`/`stripMarks`, không phải CHECK ở đây — so sánh văn bản không
-- phải việc của một CHECK constraint).
--
-- ─── VÌ SAO `dictation_attempts` LÀ BẢNG RIÊNG, KHÔNG PHẢI MỘT SCOPE CỦA
--     `practice_attempts` ─────────────────────────────────────────────────────
--
-- Vòng đời khác hẳn: dictation KHÔNG có khái niệm "đang dở" — chỉ INSERT lúc nộp,
-- không resume, không cột `self_timer_seconds`. Nhét thêm một giá trị `scope` dùng
-- chung nghĩa là if-else rải rác ở nhiều chỗ, mỗi chỗ là một cơ hội để logic của
-- luồng này rò sang luồng kia (cùng nguyên tắc đã áp dụng khi tách `practice_attempts`
-- khỏi `exam_attempts` ở phase luyện tập đầu tiên).
--
-- ─── SNAPSHOT, KHÔNG PHẢI THAM CHIẾU SỐNG ────────────────────────────────────
--
-- `marked_text`/`answers` lưu NGUYÊN VĂN lúc nộp. Xem lại lượt CŨ dựng lại từ hai
-- cột này, KHÔNG đọc lại `question_groups.dictation_template` hiện tại — GV sửa mẫu
-- sau đó không làm sai lịch sử học sinh đã luyện (KI4).

-- ════════════════════════════════════════════════════════════════════════════
-- question_groups.dictation_template
-- ════════════════════════════════════════════════════════════════════════════
alter table public.question_groups
  add column dictation_template text,
  add constraint question_groups_dictation_listening_only
    check (dictation_template is null or part between 1 and 4);

comment on column public.question_groups.dictation_template is
  'GV danh dau [tu] tay cho luyen nghe dien tu. NULL = chua danh dau, he thong tu duc co dinh theo group id.';

-- ════════════════════════════════════════════════════════════════════════════
-- dictation_attempts — KHONG co hang "dang lam", chi INSERT luc nop
-- ════════════════════════════════════════════════════════════════════════════
create table public.dictation_attempts (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students (id) on delete cascade,
  -- restrict: cung ly do practice_attempts - lich su luyen tap cua hoc sinh di theo de.
  exam_id          uuid not null references public.exams (id) on delete restrict,
  -- cascade: mot doan bi xoa (import lai / sua cau truc) thi snapshot cua no
  -- khong con nghia gi de giu lai.
  group_id         uuid not null references public.question_groups (id) on delete cascade,
  blank_source     text not null check (blank_source in ('teacher', 'auto')),
  marked_text      text not null,
  answers          jsonb not null check (jsonb_typeof(answers) = 'array'),
  blanks_total     integer not null check (blanks_total > 0),
  correct_count    integer not null check (correct_count between 0 and blanks_total),
  duration_seconds integer not null check (duration_seconds between 0 and 10800),
  submitted_at     timestamptz not null default now(),

  -- `jsonb_array_length` NÉM LỖI THÔ (khác "false") trên giá trị không phải array —
  -- vế `jsonb_typeof(...) <> 'array'` đứng TRƯỚC để short-circuit, nhường việc báo
  -- lỗi đó cho CHECK `jsonb_typeof(answers) = 'array'` ở trên (check_violation sạch
  -- 23514, thay vì lỗi Postgres thô 22023).
  constraint dictation_answers_len check (
    jsonb_typeof(answers) <> 'array' or jsonb_array_length(answers) = blanks_total
  )
);

comment on table public.dictation_attempts is
  'Mot luot luyen nghe dien tu DA NOP - snapshot marked_text+answers, khong co hang dang do.';

create index dictation_attempts_student_idx
  on public.dictation_attempts (student_id, submitted_at desc);

alter table public.dictation_attempts enable row level security;
-- KHONG policy nao - deny-all cho anon/authenticated, cung posture practice_attempts.
-- service_role (Edge Function) la duong doc/ghi duy nhat.
grant select, insert, update, delete on public.dictation_attempts to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- edit_exam_group — them dictation_template vao payload group ghi
--
-- Than chep NGUYEN VEN tu `20260924090000_remove_exam_mode.sql` (ban song gan nhat),
-- chi them MOT dong gan `dictation_template`. Cau truc khoa cung (Cong 1-4, media
-- mo coi) GIU NGUYEN - khong doi phan do.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.edit_exam_group(payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_teacher_id  uuid := (payload ->> 'teacher_id')::uuid;
  v_exam_id     uuid := (payload ->> 'exam_id')::uuid;
  v_group       jsonb := payload -> 'group';
  v_group_id    uuid := (v_group ->> 'id')::uuid;

  v_old_audio   text;
  v_old_image   text;
  v_new_audio   text := v_group ->> 'audio_url';
  v_new_image   text := v_group ->> 'image_url';

  v_want        integer;
  v_distinct    integer;
  v_have        integer;
  v_matched     integer;
  v_written     integer := 0;
  v_rows        integer;

  v_orphaned    jsonb := '[]'::jsonb;
  v_question    jsonb;
begin
  if v_teacher_id is null or v_exam_id is null or v_group_id is null then
    raise exception 'EDIT_BAD_PAYLOAD: teacher_id, exam_id and group.id are required'
      using errcode = '22023';
  end if;
  if jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'EDIT_BAD_PAYLOAD: questions must be an array, got %',
      coalesce(jsonb_typeof(payload -> 'questions'), 'null')
      using errcode = '22023';
  end if;

  -- ── Cổng 1: đề có phải của GV này không ───────────────────────────────────
  if not exists (
    select 1 from public.exams e
     where e.id = v_exam_id and e.created_by = v_teacher_id
  ) then
    raise exception 'EDIT_NOT_OWNER: exam not found or not yours'
      using errcode = '42501';
  end if;

  -- ── Cổng 2: group thuộc đúng đề này ────────────────────────────────────────
  select g.audio_url, g.image_url into v_old_audio, v_old_image
    from public.question_groups g
   where g.id = v_group_id and g.exam_id = v_exam_id;

  if not found then
    raise exception 'EDIT_GROUP_NOT_FOUND: group does not belong to this exam'
      using errcode = 'P0002';
  end if;

  -- ── Cổng 3: tập câu phải khớp CHÍNH XÁC ────────────────────────────────────
  v_want := jsonb_array_length(payload -> 'questions');

  select count(distinct (q ->> 'id')::uuid)::integer into v_distinct
    from jsonb_array_elements(payload -> 'questions') q;
  if v_distinct <> v_want then
    raise exception 'EDIT_QUESTION_SET_MISMATCH: duplicate question id in payload'
      using errcode = '22023';
  end if;

  select count(*)::integer into v_have
    from public.questions cur where cur.group_id = v_group_id;

  select count(*)::integer into v_matched
    from jsonb_array_elements(payload -> 'questions') q
    join public.questions cur
      on cur.id = (q ->> 'id')::uuid and cur.group_id = v_group_id;

  -- Ba con số bằng nhau ⟺ hai tập trùng khít. Thiếu phép so `v_have` thì payload
  -- gửi 2/3 câu vẫn lọt, và câu thứ ba giữ nội dung cũ trong im lặng.
  if v_want <> v_have or v_matched <> v_want then
    raise exception 'EDIT_QUESTION_SET_MISMATCH: group has % questions, payload sent % (% matched)',
      v_have, v_want, v_matched
      using errcode = '22023';
  end if;

  -- ── Ghi ───────────────────────────────────────────────────────────────────
  update public.question_groups set
    audio_url              = v_new_audio,
    audio_duration_seconds = (v_group ->> 'audio_duration_seconds')::integer,
    image_url              = v_new_image,
    passages               = coalesce(v_group -> 'passages', '[]'::jsonb),
    transcript             = v_group ->> 'transcript',
    -- Chuoi rong ("" - textarea da xoa sach) -> NULL, cung quy uoc `normalizeText`
    -- phia client (`group-dirty-state.ts`).
    dictation_template     = nullif(btrim(v_group ->> 'dictation_template'), '')
  where id = v_group_id;

  for v_question in select * from jsonb_array_elements(payload -> 'questions') loop
    update public.questions set
      question_text  = v_question ->> 'question_text',
      option_a       = v_question ->> 'option_a',
      option_b       = v_question ->> 'option_b',
      option_c       = v_question ->> 'option_c',
      option_d       = v_question ->> 'option_d',
      correct_answer = v_question ->> 'correct_answer',
      explanation    = v_question ->> 'explanation'
    where id = (v_question ->> 'id')::uuid and group_id = v_group_id;

    get diagnostics v_rows = row_count;
    v_written := v_written + v_rows;
  end loop;

  -- Đếm lại thứ vừa ghi. Không phải nghi Postgres đếm sai — mà vì một `continue`
  -- thêm vào vòng lặp ở phiên sau sẽ ghi thiếu trong im lặng.
  if v_written <> v_want then
    raise exception 'EDIT_WRITE_MISMATCH: updated % rows but payload had %',
      v_written, v_want
      using errcode = '22023';
  end if;

  -- ── Media mồ côi: path CŨ nào không còn được trỏ tới ──────────────────────
  if v_old_audio is not null and v_old_audio is distinct from v_new_audio then
    v_orphaned := v_orphaned || to_jsonb(v_old_audio);
  end if;
  if v_old_image is not null and v_old_image is distinct from v_new_image then
    v_orphaned := v_orphaned || to_jsonb(v_old_image);
  end if;

  return jsonb_build_object('ok', true, 'orphaned_media', v_orphaned);
end;
$$;

comment on function public.edit_exam_group(jsonb) is
  'Ghi tron mot nhom cau trong mot transaction. Khoa cau truc: tap question id phai khop chinh xac. '
  'Them dictation_template (phase 04) - "" -> NULL cung quy uoc client.';

revoke all on function public.edit_exam_group(jsonb) from public, anon, authenticated;
grant execute on function public.edit_exam_group(jsonb) to service_role;
