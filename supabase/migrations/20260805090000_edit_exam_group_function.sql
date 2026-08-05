-- ════════════════════════════════════════════════════════════════════════════
-- Sửa đề đã nhập — hai hàm, hai việc tách bạch
--
--   edit_exam_group()      ghi một nhóm câu, all-or-nothing. KHÔNG chấm lại.
--   regrade_exam_answers() chấm lại — chỉ chạy khi GV BẤM, không tự động.
--
-- ─── VÌ SAO TÁCH LÀM HAI ────────────────────────────────────────────────────
--
-- Gộp lại thì mỗi lần sửa một dấu phẩy trong `explanation` cũng kéo theo một phép
-- kiểm "đáp án có đổi không" và một transaction dài. Tách ra thì đường ghi luôn
-- nhanh, và việc chấm lại — thứ ĐỔI ĐIỂM CỦA HỌC SINH — là một hành động GV nhìn
-- thấy và chủ động bấm, không phải hệ quả ngầm của việc gõ.
--
-- `edit_exam_group` vẫn trả `answers_changed` + `submitted_count` để trang GV biết
-- có nên hỏi hay không.
--
-- ─── MỌI `raise` Ở ĐÂY LÀ ASCII THUẦN ───────────────────────────────────────
--
-- PostgREST 14.15 không serialize được ký tự ngoài ASCII trong `raise exception`:
-- nó bỏ luôn JSON lỗi và trả text/plain "Something went wrong" — mất sạch code,
-- message, hint (xem HANDOFF §2, đã đo trực tiếp).
--
-- Định dạng: `TOKEN: mo ta ASCII`. Edge Function tách ở dấu `:` đầu tiên rồi dịch
-- sang tiếng Việt. Tiếng Việt để ở comment và ở tầng Edge Function.
-- ════════════════════════════════════════════════════════════════════════════


-- ════════════════════════════════════════════════════════════════════════════
-- regrade_exam_answers — chấm lại sau khi GV sửa `correct_answer`
--
-- ─── VÌ SAO KHÔNG GỌI LẠI grade_attempt ─────────────────────────────────────
--
-- `grade_attempt` `return` sớm khi attempt đã `submitted` — đó CHÍNH LÀ điều kiện
-- để cron chạy mỗi 5 phút mà vô hại. Gọi lại nó trên bài đã nộp không làm gì cả.
-- `remap_scaled_scores` (migration 20260801170000) đã đụng đúng bức tường này và
-- giải bằng cách làm lại ĐÚNG bước đã đổi. Hàm này theo cùng tiền lệ.
--
-- ─── LÀM LẠI GÌ, VÀ KHÔNG LÀM LẠI GÌ ────────────────────────────────────────
--
-- Đổi `correct_answer` KHÔNG đổi: bài làm, mốc `server_synced_at`, deadline,
-- quyết định clamp. Thứ đổi là "câu này chọn đúng hay sai" và mọi thứ đếm từ đó.
--
--   LÀM LẠI:      is_correct (chỉ câu đã qua clamp) → raw → scaled → total
--   KHÔNG LÀM LẠI: clamp theo deadline, `submitted_at`, `status`
--
-- ─── `is_correct IS NOT NULL` LÀ DẤU CỦA "ĐÃ QUA CLAMP" ─────────────────────
--
-- `grade_attempt` chỉ SET `is_correct` cho câu thoả `server_synced_at <= deadline`;
-- câu bị clamp giữ NULL. Nên `is_correct is not null` chính là tập câu đã được tính
-- điểm — làm lại đúng tập đó thì giữ nguyên mọi quyết định clamp mà không phải đọc
-- lại deadline. Đó là lý do hàm này KHÔNG cần `attempt_deadlines`.
--
-- Hệ quả có chủ đích: câu gửi muộn vẫn không được tính, kể cả sau khi sửa đáp án.
--
-- ─── ĐỀ READING-ONLY GIỮ NGUYÊN HÌNH DẠNG ───────────────────────────────────
--
-- `raw_listening is null` = attempt của đề chưa có audio. Giữ NULL, không tính lại
-- — cùng quy ước `grade_attempt` và `remap_scaled_scores`. GV thêm audio vào đề sau
-- khi lớp đã thi thì những em đó VẪN chưa thi Listening; gán raw = 0 cho họ là ngụ ý
-- họ đã nghe và được điểm sàn.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.regrade_exam_answers(
  p_exam_id    uuid,
  p_teacher_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_before    jsonb;
  v_submitted integer := 0;
  v_regraded  integer := 0;
  v_changed   integer := 0;
begin
  if not exists (
    select 1 from public.exams e
     where e.id = p_exam_id and e.created_by = p_teacher_id
  ) then
    raise exception 'EDIT_NOT_OWNER: exam not found or not yours'
      using errcode = '42501';
  end if;

  -- Ảnh chụp điểm TRƯỚC — CẢ NĂM cột, không riêng `total_score`.
  --
  -- Đề Reading-only có `total_score` luôn NULL (quy ước của `grade_attempt`: không
  -- cộng điểm sàn Listening giả). So mình `total_score` thì mọi đề Reading-only đều
  -- báo "0 bài đổi điểm" dù `scaled_reading` vừa đổi — đúng loại nói dối im lặng.
  select coalesce(
           jsonb_object_agg(
             a.id::text,
             jsonb_build_array(a.raw_listening, a.raw_reading,
                               a.scaled_listening, a.scaled_reading, a.total_score)
           ),
           '{}'::jsonb)
    into v_before
    from public.exam_attempts a
   where a.exam_id = p_exam_id and a.status = 'submitted';

  v_submitted := (select count(*)::integer from jsonb_object_keys(v_before));
  if v_submitted = 0 then
    return jsonb_build_object('regraded', 0, 'changed', 0, 'skipped', 0);
  end if;

  -- ── 1. Làm lại is_correct, CHỈ trên câu đã qua clamp ──────────────────────
  update public.attempt_answers aa
     set is_correct = (aa.selected = q.correct_answer)
    from public.questions q,
         public.exam_attempts a
   where q.id = aa.question_id
     and a.id = aa.attempt_id
     and a.exam_id = p_exam_id
     and a.status = 'submitted'
     and aa.is_correct is not null;

  -- ── 2. Đếm lại raw, tra lại bảng quy đổi ──────────────────────────────────
  --
  -- `left join`: attempt chưa trả lời câu nào vẫn phải có dòng trong `counted`,
  -- bằng không nó rơi khỏi UPDATE và giữ điểm cũ trong im lặng.
  with counted as (
    select a.id,
           count(*) filter (where q.question_no <= 100 and aa.is_correct) as raw_l,
           count(*) filter (where q.question_no >  100 and aa.is_correct) as raw_r
      from public.exam_attempts a
      left join public.attempt_answers aa on aa.attempt_id = a.id
      left join public.questions q        on q.id = aa.question_id
     where a.exam_id = p_exam_id and a.status = 'submitted'
     group by a.id
  )
  update public.exam_attempts a set
    -- `a.raw_listening` ở vế phải là giá trị CŨ — Postgres tính mọi biểu thức SET
    -- trên hàng trước khi ghi. Đó là ý muốn: giữ nguyên hình dạng Reading-only.
    raw_listening = case when a.raw_listening is null then null else c.raw_l::smallint end,
    raw_reading   = c.raw_r::smallint,
    scaled_listening = case
      when a.raw_listening is null then null
      else (select s.scaled from public.score_conversion s
             where s.section = 'listening' and s.raw_correct = c.raw_l)
    end,
    scaled_reading = (
      select s.scaled from public.score_conversion s
       where s.section = 'reading' and s.raw_correct = c.raw_r
    ),
    total_score = case
      when a.raw_listening is null then null
      else (select s.scaled from public.score_conversion s
             where s.section = 'listening' and s.raw_correct = c.raw_l)
         + (select s.scaled from public.score_conversion s
             where s.section = 'reading'   and s.raw_correct = c.raw_r)
    end
  from counted c
  where c.id = a.id
    -- Thiếu dòng quy đổi thì BỎ QUA attempt đó thay vì ghi NULL đè lên điểm cũ.
    -- Cùng lý do đã ghi ở `remap_scaled_scores`: mất điểm đã chấm không hoàn tác được.
    and exists (
      select 1 from public.score_conversion s
       where s.section = 'reading' and s.raw_correct = c.raw_r
    )
    and (
      a.raw_listening is null
      or exists (
        select 1 from public.score_conversion s
         where s.section = 'listening' and s.raw_correct = c.raw_l
      )
    );

  -- Số bài THỰC SỰ chạm tới — không phải số bài đã nộp.
  --
  -- Hai con số đó lệch nhau khi bảng quy đổi thiếu dòng: điều kiện `exists` ở trên BỎ
  -- QUA attempt đó thay vì ghi NULL đè lên điểm cũ. Đó là chủ đích, nhưng báo "đã chấm
  -- lại 30 bài" trong khi mới chạm 25 thì nhánh phòng thủ thành nhánh nói dối. Trả
  -- `skipped` để trang GV nói ra được.
  get diagnostics v_regraded = row_count;

  -- ── 3. Đếm bài thực sự đổi điểm ───────────────────────────────────────────
  select count(*)::integer into v_changed
    from public.exam_attempts a
   where a.exam_id = p_exam_id
     and a.status = 'submitted'
     and jsonb_build_array(a.raw_listening, a.raw_reading,
                           a.scaled_listening, a.scaled_reading, a.total_score)
         is distinct from (v_before -> a.id::text);

  return jsonb_build_object(
    'regraded', v_regraded,
    'changed',  v_changed,
    'skipped',  v_submitted - v_regraded
  );
end;
$$;

comment on function public.regrade_exam_answers(uuid, uuid) is
  'Cham lai cac bai da nop sau khi GV sua correct_answer. Khong clamp lai, khong doi submitted_at. '
  'Chi chay khi GV bam - KHONG tu dong.';

revoke all on function public.regrade_exam_answers(uuid, uuid) from public, anon, authenticated;
grant execute on function public.regrade_exam_answers(uuid, uuid) to service_role;


-- ════════════════════════════════════════════════════════════════════════════
-- edit_exam_group — ghi một nhóm câu, all-or-nothing
--
-- ─── VÌ SAO PHẢI LÀ RPC, KHÔNG PHẢI HAI LẦN `.update()` TỪ EDGE FUNCTION ────
--
-- supabase-js không mở được transaction. Hai update rời nhau: update group thành
-- công, update questions hỏng → group mang audio mới trong khi các câu vẫn nội dung
-- cũ, và GV không biết. Cả repo đã trả giá cho all-or-nothing ở `import_exam`.
--
-- ─── CẤU TRÚC KHOÁ CỨNG ─────────────────────────────────────────────────────
--
-- Không thêm câu, không xoá câu, không đổi `question_no`/`part`/`group_id`. Tập
-- `questions[].id` gửi lên phải KHỚP CHÍNH XÁC tập câu đang thuộc group — thừa hay
-- thiếu một cái là từ chối cả lượt. Đó là thứ giữ hằng số §3 (200 câu, số group mỗi
-- part) không bị một lần sửa nào phá vỡ.
--
-- ─── VÌ SAO TRẢ `orphaned_media` THAY VÌ TỰ XOÁ ─────────────────────────────
--
-- SQL không chạm được Storage. Nhưng SQL là thứ DUY NHẤT biết chắc path nào vừa bị
-- thay. Trả danh sách rồi để Edge Function xoá SAU KHI commit: DB không bao giờ trỏ
-- vào chỗ trống, và client không thể quên dọn.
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

  v_published   boolean;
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

  v_answers_changed boolean;
  v_submitted   integer;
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
  select e.is_published into v_published
    from public.exams e
   where e.id = v_exam_id and e.created_by = v_teacher_id;

  if not found then
    raise exception 'EDIT_NOT_OWNER: exam not found or not yours'
      using errcode = '42501';
  end if;

  -- ── Cổng 2: đề đang mở thì không sửa ──────────────────────────────────────
  --
  -- Rút đề (`is_published = false`) làm token chết ngay, nên không ai đang thi khi
  -- cổng này mở. Cưỡng chế ở đây chứ không chỉ ở client: client là kỷ luật, đây là
  -- cấu trúc.
  if v_published then
    raise exception 'EDIT_PUBLISHED: exam is published - unpublish before editing'
      using errcode = '42501';
  end if;

  -- ── Cổng 3: group thuộc đúng đề này ───────────────────────────────────────
  select g.audio_url, g.image_url into v_old_audio, v_old_image
    from public.question_groups g
   where g.id = v_group_id and g.exam_id = v_exam_id;

  if not found then
    raise exception 'EDIT_GROUP_NOT_FOUND: group does not belong to this exam'
      using errcode = 'P0002';
  end if;

  -- ── Cổng 4: tập câu phải khớp CHÍNH XÁC ───────────────────────────────────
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

  -- ── Đáp án có đổi không — đo TRƯỚC khi ghi ────────────────────────────────
  select exists (
    select 1
      from jsonb_array_elements(payload -> 'questions') q
      join public.questions cur on cur.id = (q ->> 'id')::uuid
     where cur.correct_answer is distinct from (q ->> 'correct_answer')
  ) into v_answers_changed;

  -- ── Ghi ───────────────────────────────────────────────────────────────────
  update public.question_groups set
    audio_url              = v_new_audio,
    audio_duration_seconds = (v_group ->> 'audio_duration_seconds')::integer,
    image_url              = v_new_image,
    passages               = coalesce(v_group -> 'passages', '[]'::jsonb),
    transcript             = v_group ->> 'transcript'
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
  -- thêm vào vòng lặp ở phiên sau sẽ ghi thiếu trong im lặng. Cùng lý do M4 ở
  -- `import_exam_assertions`.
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

  select count(*)::integer into v_submitted
    from public.exam_attempts a
   where a.exam_id = v_exam_id and a.status = 'submitted';

  -- KHÔNG chấm lại ở đây. Trang GV dùng hai cờ dưới để hỏi, và chỉ gọi
  -- `regrade_exam_answers` khi GV bấm đồng ý.
  return jsonb_build_object(
    'answers_changed', v_answers_changed,
    'submitted_count', v_submitted,
    'orphaned_media',  v_orphaned
  );
end;
$$;

comment on function public.edit_exam_group(jsonb) is
  'Ghi tron mot nhom cau trong mot transaction. Khoa cau truc: tap question id phai khop chinh xac. '
  'KHONG cham lai - tra answers_changed de trang GV hoi.';

revoke all on function public.edit_exam_group(jsonb) from public, anon, authenticated;
grant execute on function public.edit_exam_group(jsonb) to service_role;
