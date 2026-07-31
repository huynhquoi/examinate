-- Audio MỘT FILE MỖI GROUP Listening, không phải 4 file theo part.
--
-- ════════════════════════════════════════════════════════════════════════════
-- ĐÂY LÀ ĐẢO NGƯỢC MIGRATION `20260728120300_exam_audio_parts.sql`
-- ════════════════════════════════════════════════════════════════════════════
--
-- Migration đó bỏ `audio_url` khỏi `question_groups` với lý do đúng ở thời điểm ấy:
-- §6 cắt audio thành 4 file theo part, nên 54 group Listening sẽ cùng trỏ vào 4 file
-- → lặp, và lặp thì mở đường cho hai group cùng part mang duration khác nhau mà không
-- ràng buộc nào chặn.
--
-- TIỀN ĐỀ ĐÓ ĐÃ ĐỔI. Cấu trúc mới: MỖI GROUP Listening có audio RIÊNG.
--   · Part 1: 6 group, mỗi group 1 câu  → 6 file
--   · Part 2: 25 group, mỗi group 1 câu → 25 file
--   · Part 3: 13 group, mỗi group 3 câu → 13 file
--   · Part 4: 10 group, mỗi group 3 câu → 10 file
--   Tổng 54 file, MỖI FILE MỘT GROUP — không còn lặp gì để mà không nhất quán.
--
-- Nghĩa là `question_groups` giờ là ĐỘ MỊN ĐÚNG, và `exam_audio_parts` (PK theo part)
-- thành sai độ mịn theo chiều ngược lại: nó không diễn tả được 13 file của Part 3.
--
-- ─── VÌ SAO ĐỔI SANG CẤU TRÚC NÀY ──────────────────────────────────────────
--
-- Với một băng liền 45 phút, app KHÔNG BIẾT khi nào chuyển sang câu kế tiếp — nó chỉ
-- có một con số offset. Nên nó phải hiện cả 100 câu và để học sinh tự dò theo băng;
-- mất chỗ là mất luôn, giữa bài thi.
--
-- Một file mỗi group thì biên giữa các câu nằm TRONG DỮ LIỆU: hết file là hết nhóm
-- câu đó. Client hiện đúng nhóm đang được đọc (1 câu ở Part 1/2, 3 câu ở Part 3/4).
--
-- ─── KHOẢNG NGHỈ NẰM TRONG CHÍNH FILE ──────────────────────────────────────
--
-- KHÔNG có hằng số "nghỉ N giây giữa các câu" ở bất kỳ đâu. GV cắt file bao gồm cả
-- khoảng im lặng để trả lời — đúng như băng gốc. Timeline là phép NỐI THUẦN các file.
-- Một hằng số ở đây là một con số phải đoán đúng cho cả 4 part, và đoán sai thì lệch
-- dồn cho tới cuối bài.
--
-- Hệ quả tốt: toán deadline KHÔNG ĐỔI. `effectiveListeningSeconds` vẫn là
-- `min(duration_listening, tổng độ dài băng)`; chỉ NGUỒN của tổng đó đổi từ
-- `exam_audio_parts` sang `question_groups`. `attempt-state.ts` (bản TS) không phải
-- sửa một dòng — nó chỉ nhận một con số.

-- ── Hai cột trở lại `question_groups` ───────────────────────────────────────
alter table question_groups
  add column audio_url              text,
  add column audio_duration_seconds integer;

-- Có url thì PHẢI có duration, và ngược lại. Thiếu duration là không tính được
-- offset khi resume — học sinh reload xong nghe lại từ đầu hoặc nhảy mất một đoạn.
alter table question_groups add constraint question_groups_audio_needs_duration check (
  (audio_url is null and audio_duration_seconds is null)
  or (audio_url is not null and audio_duration_seconds is not null and audio_duration_seconds > 0)
);

-- Chỉ Listening có audio (§3). Part 5–7 mang audio là nhập lẫn dòng.
alter table question_groups add constraint question_groups_audio_listening_only check (
  audio_url is null or part between 1 and 4
);

-- Thứ tự phát = (part, order_index). Đó là khoá đọc của mọi thứ liên quan audio.
create index question_groups_audio_order_idx
  on question_groups (exam_id, part, order_index)
  where audio_url is not null;

-- ── `attempt_deadlines`: chỉ đổi NGUỒN của tổng độ dài băng ─────────────────
--
-- Hai hàm dưới đây được SINH RA từ chính migration gốc bằng phép thay thế văn bản,
-- không chép tay: thân `grade_attempt` dài 130 dòng và có bốn nhánh clamp — chép lại
-- bằng mắt là cách chắc chắn nhất để đổi mất một điều kiện mà không ai thấy.
create or replace function public.attempt_deadlines(p_attempt_id uuid)
returns table (listening_deadline timestamptz, reading_deadline timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  -- Tổng độ dài băng = SUM độ dài audio của MỌI group Listening.
  --
  -- Trước đây đọc từ bảng audio-theo-part (4 hàng). Giờ audio là MỘT FILE MỖI GROUP
  -- (54 file cho đề đầy đủ) — xem migration `20260731160000`. Công thức bên dưới
  -- KHÔNG ĐỔI một ký tự; chỉ nguồn của `total` đổi.
  with audio as (
    select a.id as attempt_id,
           coalesce(sum(g.audio_duration_seconds), 0)::integer as total
      from public.exam_attempts a
      left join public.question_groups g
        on g.exam_id = a.exam_id and g.audio_url is not null
     where a.id = p_attempt_id
     group by a.id
  )
  select
    -- `stall_credit_seconds` chỉ nới Listening (§6) — mạng chập chờn làm mất giây
    -- nghe, không làm mất giây đọc.
    case when a.listening_started_at is not null then
      a.listening_started_at
        + make_interval(secs =>
            case when au.total > 0
                 then least(e.duration_listening, au.total)
                 else e.duration_listening end
            + a.stall_credit_seconds)
    end,
    case when a.reading_started_at is not null then
      a.reading_started_at + make_interval(secs => e.duration_reading)
    end
  from public.exam_attempts a
  join public.exams e on e.id = a.exam_id
  join audio au on au.attempt_id = a.id
  where a.id = p_attempt_id;
$$;

comment on function public.attempt_deadlines(uuid) is
  'Deadline mỗi section, KHÔNG kèm grace. Phải khớp attempt-state.ts — '
  'có test parity chặn trôi (verify:deadline-parity).';

revoke all on function public.attempt_deadlines(uuid) from public, anon, authenticated;
grant execute on function public.attempt_deadlines(uuid) to service_role;

-- ── `grade_attempt`: chỉ đổi câu "đề này có Listening không" ────────────────
create or replace function public.grade_attempt(p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt        public.exam_attempts%rowtype;
  v_has_listening  boolean;
  v_l_deadline     timestamptz;
  v_r_deadline     timestamptz;
  v_raw_l          smallint;
  v_raw_r          smallint;
  v_scaled_l       smallint;
  v_scaled_r       smallint;
begin
  -- FOR UPDATE: chặn race giữa `submit-attempt` và cron chạy đúng cùng lúc.
  -- Người đến sau chờ, rồi thấy status = 'submitted' và thoát.
  select * into v_attempt
    from public.exam_attempts where id = p_attempt_id for update;

  -- ─── MỌI THÔNG ĐIỆP `raise` Ở HÀM NÀY PHẢI LÀ ASCII THUẦN ────────────────
  --
  -- PostgREST 14.15 KHÔNG serialize được ký tự non-ASCII trong message/hint của
  -- exception: nó bỏ luôn JSON lỗi và trả `text/plain "Something went wrong"` với
  -- HTTP 500 — mất sạch `code`, `message`, `hint`.
  --
  -- Hậu quả nếu viết tiếng Việt ở đây: `submit-attempt` không đọc được `P0002`
  -- nên không phân biệt nổi "chưa nạp bảng điểm" với "server hỏng", và học sinh
  -- nhận thông báo sai. Đã đo trực tiếp — xem HANDOFF §2.
  --
  -- Tiếng Việt để ở comment và ở tầng Edge Function (nơi sinh câu chữ cho học sinh).
  if not found then
    raise exception 'grade_attempt: attempt % not found', p_attempt_id;
  end if;

  -- Idempotent. Nộp 2 lần / cron chạy trùng → lần sau không đổi gì, kể cả
  -- `submitted_at`. Đây là điều kiện để cron chạy mỗi 5 phút mà vô hại.
  if v_attempt.status = 'submitted' then
    return;
  end if;

  -- Đề Reading-only (chưa nhập audio) — xem phần tính `total_score` bên dưới.
  -- Audio nằm trên `question_groups` từ migration `20260731160000` (một file mỗi group).
  select exists (
    select 1 from public.question_groups
     where exam_id = v_attempt.exam_id and audio_url is not null
  ) into v_has_listening;

  -- ── Deadline ──────────────────────────────────────────────────────────────
  --
  -- Lấy từ `attempt_deadlines` — KHÔNG tính lại tại đây. Công thức nền đã tồn tại
  -- ở hai ngôn ngữ (bản TS trong `attempt-state.ts` cho đồng hồ client); thêm một
  -- bản thứ ba trong hàm này là mở đường cho việc chấm lệch với thứ học sinh nhìn
  -- thấy, âm thầm, cho cả lớp. `verify:deadline-parity` chặn TS ↔ SQL trôi khỏi nhau.
  select d.listening_deadline, d.reading_deadline
    into v_l_deadline, v_r_deadline
    from public.attempt_deadlines(p_attempt_id) d;

  -- Grace 30s cộng RIÊNG ở đây, sau khi đã lấy deadline thật.
  --
  -- Nó KHÔNG nằm trong `attempt_deadlines` có chủ đích: deadline thật là mốc học
  -- sinh thấy trên đồng hồ, phải khớp 1:1 với `attempt-state.ts`. Grace chỉ là dung
  -- sai cho độ trễ mạng của snapshot cuối — không phải thêm giờ làm bài, và không
  -- được hiển thị.
  --
  -- `NULL + interval` = NULL, nên section chưa bắt đầu vẫn giữ deadline NULL.
  v_l_deadline := v_l_deadline + interval '30 seconds';
  v_r_deadline := v_r_deadline + interval '30 seconds';

  -- ── CLAMP: chỉ chấm câu đã tới server TRƯỚC deadline ──────────────────────
  --
  -- Tin `server_synced_at`, KHÔNG tin `answered_at` (NEVER #4) — `answered_at` do
  -- client tự khai nên học sinh sửa được.
  --
  -- Câu không thoả điều kiện giữ `is_correct = NULL` → không vào raw. Deadline
  -- NULL (section chưa từng bắt đầu) làm phép so sánh ra NULL → cũng không tính.
  -- Đó là ý muốn: bỏ dở giữa Listening thì phần Reading không có gì để chấm.
  update public.attempt_answers aa
     set is_correct = (aa.selected = q.correct_answer)
    from public.questions q
   where q.id = aa.question_id
     and aa.attempt_id = p_attempt_id
     and aa.server_synced_at <= case
           when q.question_no <= 100 then v_l_deadline
           else v_r_deadline
         end;

  -- ── Đếm raw ───────────────────────────────────────────────────────────────
  -- `filter (where ... and aa.is_correct)`: NULL không tính là true, nên câu bị
  -- clamp tự động rơi ra ngoài.
  select
    coalesce(count(*) filter (where q.question_no <= 100 and aa.is_correct), 0),
    coalesce(count(*) filter (where q.question_no >  100 and aa.is_correct), 0)
  into v_raw_l, v_raw_r
  from public.attempt_answers aa
  join public.questions q on q.id = aa.question_id
  where aa.attempt_id = p_attempt_id;

  -- ── Quy đổi: TRA BẢNG, KHÔNG NHÂN 5 (NEVER #9) ────────────────────────────
  --
  -- TOEIC phi tuyến; mỗi form đề có bảng riêng. Thiếu dòng thì RAISE, tuyệt đối
  -- không im lặng trả NULL — điểm sai mà trông như đúng là hỏng nặng hơn không có
  -- điểm. Bảng rỗng (chưa nạp CSV) cũng rơi vào đây, có `hint` chỉ đúng việc cần làm.
  --
  -- Hệ quả có chủ đích: chưa nạp CSV thì attempt ở lại `in_progress` và cron thử
  -- lại mỗi 5 phút. Nạp CSV xong, cả lớp được chấm tự động trong vòng 5 phút mà
  -- không phải làm gì thêm.
  if v_has_listening then
    select scaled into v_scaled_l
      from public.score_conversion
     where section = 'listening' and raw_correct = v_raw_l;
    if not found then
      -- ASCII thuần — xem ghi chú về PostgREST ở đầu hàm.
      raise exception 'score_conversion missing listening raw=%', v_raw_l
        using errcode = 'P0002',
              hint = 'Load it: npx tsx scripts/import-score-conversion.ts <csv>';
    end if;
  end if;

  select scaled into v_scaled_r
    from public.score_conversion
   where section = 'reading' and raw_correct = v_raw_r;
  if not found then
    raise exception 'score_conversion missing reading raw=%', v_raw_r
      using errcode = 'P0002',
            hint = 'Load it: npx tsx scripts/import-score-conversion.ts <csv>';
  end if;

  -- ── Ghi kết quả ───────────────────────────────────────────────────────────
  --
  -- `total_score` để NULL với đề Reading-only. Cộng `scaled_listening` giả vào sẽ
  -- nói dối: tổng 5 + reading ngụ ý học sinh ĐÃ thi Listening và được điểm sàn.
  -- Với bài Reading-only thì con số có nghĩa duy nhất là điểm Reading.
  -- (CHECK `total_score between 10 and 990` cũng vỡ khi reading = 5 → tổng 5.)
  update public.exam_attempts set
    raw_listening    = case when v_has_listening then v_raw_l end,
    raw_reading      = v_raw_r,
    scaled_listening = v_scaled_l,
    scaled_reading   = v_scaled_r,
    total_score      = case when v_has_listening then v_scaled_l + v_scaled_r end,
    status           = 'submitted',
    -- `coalesce`: nộp lại không được dời mốc đã chốt.
    submitted_at     = coalesce(v_attempt.submitted_at, now())
  where id = p_attempt_id;
end;
$$;

revoke all on function public.grade_attempt(uuid) from public, anon, authenticated;
grant execute on function public.grade_attempt(uuid) to service_role;

-- ── `import_exam`: audio đi vào GROUP, không còn bảng riêng ─────────────────
--
-- Sinh từ chính migration `20260731130000` bằng phép thay thế văn bản. Mọi assert của
-- bản đó (payload phải là array không rỗng, group_key không trùng, bao duration, đếm
-- lại số row đã ghi) giữ nguyên nguyên văn.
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

    -- Audio nằm ở ĐÂY từ migration `20260731160000`: một file mỗi group Listening,
    -- không còn bảng audio-theo-part. CHECK của bảng cưỡng chế "có url thì phải có
    -- duration" và "chỉ Part 1-4 mới được có audio".
    insert into question_groups (
      exam_id, part, order_index, image_url, passages, transcript,
      audio_url, audio_duration_seconds
    )
    values (
      v_exam_id,
      (v_group ->> 'part')::smallint,
      (v_group ->> 'order_index')::integer,
      v_group ->> 'image_url',
      coalesce(v_group -> 'passages', '[]'::jsonb),
      v_group ->> 'transcript',
      v_group ->> 'audio_url',
      (v_group ->> 'audio_duration_seconds')::integer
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
  'Ghi tron mot de trong mot transaction, audio mot file moi group. Goi bang service_role.';

revoke all on function import_exam(jsonb) from public, anon, authenticated;
grant execute on function import_exam(jsonb) to service_role;

-- ── Bỏ bảng đã sai độ mịn ───────────────────────────────────────────────────
--
-- Cuối cùng, sau khi không hàm nào còn đọc nó.
drop table exam_audio_parts;
