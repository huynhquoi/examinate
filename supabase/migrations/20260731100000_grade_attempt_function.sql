-- Chấm điểm. CLAUDE.md §7 (clamp, không reject) · NEVER #4 · NEVER #9.
--
-- ─── VÌ SAO LÀ plpgsql, KHÔNG PHẢI Edge Function ────────────────────────────
--
-- `submit-attempt` và cron auto-grade cùng cần chấm. Viết hai lần là CHẮC CHẮN
-- lệch. Ở đây một implementation, hai đường vào.
--
-- Chấm điểm vốn là SQL thuần: đếm câu đúng, join `score_conversion`. Không có lý
-- do gì rời khỏi Postgres.
--
-- ─── SECURITY DEFINER: vì sao, và rào gì ────────────────────────────────────
--
-- Hàm này PHẢI đọc `questions.correct_answer` — bảng deny-all mà không role Data
-- API nào chạm được. Nên nó chạy bằng quyền owner (`postgres`).
--
-- Đây là hàm SECURITY DEFINER ĐẦU TIÊN của dự án, và nó là đường gián tiếp tới
-- đáp án. Rào:
--   · `revoke execute from public, anon, authenticated` — chỉ `service_role` gọi được
--   · `set search_path = ''` + tên bảng ghi đủ schema → không thể bị chiếm quyền
--     bằng cách dựng bảng giả trong schema đứng trước trên search_path
--   · `test:schema` có drift-check chặn EXECUTE rò ra anon/authenticated
--
-- KHÔNG trả về gì ngoài `void`. Điểm đọc lại từ `exam_attempts`; đáp án từng câu
-- chỉ lộ ở trang xem lại (phase 09) và chỉ khi GV mở `review_unlocked_at` (§8).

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
  select exists (
    select 1 from public.exam_audio_parts where exam_id = v_attempt.exam_id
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

comment on function public.grade_attempt(uuid) is
  'Chấm một lượt thi. Idempotent. Clamp theo server_synced_at + 30s grace. '
  'Tra score_conversion (NEVER #9), thiếu dòng thì RAISE chứ không trả NULL.';

-- ════════════════════════════════════════════════════════════════════════════
-- Quét attempt quá hạn còn dở — cron gọi hàm này.
--
-- Viết thành hàm thay vì nhét SQL vào chuỗi `cron.schedule`:
--   · test được trực tiếp, không phải chờ 5 phút
--   · không lặp lại phép tính deadline trong một string literal
--   · sửa logic không cần `cron.unschedule` rồi schedule lại
--
-- BIÊN RỘNG HƠN deadline thật 5 phút: cron không được cắt ngang học sinh đang
-- bấm nộp. Chấm muộn vài phút không hại ai; cắt sớm thì mất bài.
-- ════════════════════════════════════════════════════════════════════════════
create or replace function public.grade_expired_attempts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_count integer := 0;
begin
  for v_id in
    select a.id
      from public.exam_attempts a
      join public.exams e on e.id = a.exam_id
     where a.status = 'in_progress'
       and (
         -- Đã sang Reading: quá deadline Reading.
         (a.reading_started_at is not null
          and now() > a.reading_started_at
                      + make_interval(secs => e.duration_reading)
                      + interval '5 minutes')
         -- Bỏ dở giữa Listening: quá deadline Listening mà chưa từng sang Reading.
         -- Không có nhánh này thì attempt đó kẹt `in_progress` vĩnh viễn.
         or (a.reading_started_at is null
             and a.listening_started_at is not null
             and now() > a.listening_started_at
                         + make_interval(secs => e.duration_listening + a.stall_credit_seconds)
                         + interval '5 minutes')
       )
  loop
    -- Một attempt lỗi (ví dụ chưa nạp score_conversion) không được chặn cả lượt
    -- quét. Ghi log rồi đi tiếp; lượt cron sau thử lại.
    begin
      perform public.grade_attempt(v_id);
      v_count := v_count + 1;
    exception when others then
      raise warning 'grade_expired_attempts: attempt % failed: %', v_id, sqlerrm;
    end;
  end loop;

  return v_count;
end;
$$;

comment on function public.grade_expired_attempts() is
  'Cron mỗi 5 phút: chấm các attempt quá hạn còn in_progress. Trả số attempt đã chấm.';

-- ════════════════════════════════════════════════════════════════════════════
-- Quyền: chỉ service_role (Edge Function) và cron (chạy bằng superuser) gọi được.
--
-- Migration 20260731090000 đã thu hồi default privileges trên function, nên
-- KHÔNG cấp tường minh ở đây là `submit-attempt` gọi RPC sẽ lỗi ngay — fail-closed
-- đúng như thiết kế.
-- ════════════════════════════════════════════════════════════════════════════
revoke all on function public.grade_attempt(uuid)      from public, anon, authenticated;
revoke all on function public.grade_expired_attempts() from public, anon, authenticated;

grant execute on function public.grade_attempt(uuid) to service_role;

-- `grade_expired_attempts` CŨNG cấp cho service_role.
--
-- Bản đầu cố ý KHÔNG cấp ("việc của cron thôi"), nhưng cân lại thì đó là rào giả:
-- service_role đã gọi `grade_attempt` cho BẤT KỲ attempt id nào, tức nó vốn làm
-- được mọi thứ hàm quét này làm, chỉ tốn thêm vài lời gọi. Giữ nguyên chỉ đổi được
-- một thứ: hàm quét thành KHÔNG TEST ĐƯỢC qua RPC — mà đây đúng là hàm quyết định
-- "học sinh bỏ dở có được chấm hay không".
--
-- Không đánh đổi bảo mật nào ở đây: hàm chỉ trả về SỐ LƯỢNG, không trả mảnh đề nào,
-- và chỉ chạm attempt đã quá hạn. Ranh giới thật vẫn là anon/authenticated — đã
-- revoke ở trên và có test 42501 trong `verify:grade-cron`.
grant execute on function public.grade_expired_attempts() to service_role;
