-- ════════════════════════════════════════════════════════════════════════════
-- remap_scaled_scores() — chấm lại ĐIỂM QUY ĐỔI sau khi GV sửa bảng
--
-- ─── VÌ SAO RE-MAP CHỨ KHÔNG GỌI LẠI grade_attempt ─────────────────────────
--
-- `grade_attempt` đếm lại câu đúng, tra `attempt_deadlines`, clamp theo
-- `server_synced_at`. Sửa bảng quy đổi KHÔNG đổi thứ nào trong số đó — bài làm y
-- nguyên, số câu đúng y nguyên. Thứ duy nhất đổi là phép ánh xạ raw → scaled.
--
-- Và `grade_attempt` `return` sớm khi attempt đã `submitted` (điều kiện để cron
-- chạy mỗi 5 phút mà vô hại), nên gọi lại nó còn KHÔNG làm gì cả.
--
-- ─── CHỈ ĐỘNG VÀO ATTEMPT ĐÃ CHẤM ──────────────────────────────────────────
--
-- `status = 'submitted'` và `raw_reading is not null`. Attempt đang thi dở không
-- có điểm để ánh xạ lại; chúng sẽ được chấm lần đầu bằng bảng MỚI như thường.
--
-- `raw_listening is null` = đề Reading-only. Giữ đúng quy ước của `grade_attempt`:
-- `scaled_listening` và `total_score` để NULL, vì cộng điểm sàn Listening giả vào
-- sẽ ngụ ý học sinh đã thi phần nghe.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.remap_scaled_scores()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  update public.exam_attempts a set
    scaled_listening = case
      when a.raw_listening is null then null
      else (select c.scaled from public.score_conversion c
             where c.section = 'listening' and c.raw_correct = a.raw_listening)
    end,
    scaled_reading = (
      select c.scaled from public.score_conversion c
       where c.section = 'reading' and c.raw_correct = a.raw_reading
    ),
    total_score = case
      when a.raw_listening is null then null
      else (select c.scaled from public.score_conversion c
             where c.section = 'listening' and c.raw_correct = a.raw_listening)
         + (select c.scaled from public.score_conversion c
             where c.section = 'reading'   and c.raw_correct = a.raw_reading)
    end
  where a.status = 'submitted'
    and a.raw_reading is not null
    -- Thiếu dòng quy đổi thì BỎ QUA attempt đó thay vì ghi NULL đè lên điểm cũ.
    -- Validator không cho lưu bảng thiếu dòng, nhưng mất điểm đã chấm là hậu quả
    -- không hoàn tác được — không đánh cược vào một bất biến ở tầng khác.
    and exists (
      select 1 from public.score_conversion c
       where c.section = 'reading' and c.raw_correct = a.raw_reading
    )
    and (
      a.raw_listening is null
      or exists (
        select 1 from public.score_conversion c
         where c.section = 'listening' and c.raw_correct = a.raw_listening
      )
    );

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

comment on function public.remap_scaled_scores() is
  'Anh xa lai raw -> scaled cho cac attempt da cham, sau khi GV sua score_conversion. '
  'Khong dem lai cau dung, khong clamp lai. Bo qua attempt thieu dong quy doi.';

revoke all on function public.remap_scaled_scores() from public, anon, authenticated;
grant execute on function public.remap_scaled_scores() to service_role;
