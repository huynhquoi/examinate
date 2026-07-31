-- Mốc hết giờ của một lượt thi — NGUỒN DUY NHẤT phía SQL.
--
-- ─── VÌ SAO TÁCH RIÊNG ──────────────────────────────────────────────────────
--
-- Phép tính deadline giờ tồn tại ở HAI ngôn ngữ:
--   · `supabase/functions/_shared/attempt-state.ts` — client + Edge Function
--   · phía SQL — `grade_attempt` cần nó để clamp
--
-- Hai bản độc lập của cùng một công thức là bảo đảm sẽ trôi khỏi nhau: ai đó sửa
-- `stall_credit` ở một bên, hoặc đổi `duration_*`, và không có gì báo động. Lệch
-- deadline nghĩa là chấm sai — im lặng, cho cả lớp.
--
-- Không xoá được bản TS (client phải hiển thị đồng hồ mà không round-trip) và
-- không xoá được bản SQL (`grade_attempt` là plpgsql). Nên: gom bản SQL vào ĐÚNG
-- MỘT hàm, rồi bắt hai bên phải khớp bằng test — `npm run verify:deadline-parity`.
--
-- ─── KHÔNG CÓ GRACE 30s Ở ĐÂY ───────────────────────────────────────────────
--
-- Đây là deadline THẬT, đúng thứ học sinh thấy trên đồng hồ, khớp 1:1 với
-- `attempt-state.ts`. Grace 30s là dung sai riêng của lúc CHẤM (bù độ trễ mạng
-- của snapshot cuối) nên `grade_attempt` tự cộng. Nhét grace vào đây là làm hai
-- bên hết so sánh được, và là cho học sinh thêm 30 giây thật.

-- ─── PHẦN NGHE DÀI THEO BĂNG, KHÔNG THEO `duration_listening` ───────────────
--
-- TOEIC: phần Nghe kết thúc khi băng hết. 45 phút không phải khoảng thời gian được
-- cấp, nó là ĐỘ DÀI CỦA BĂNG. Neo vào con số cấu hình tạo ra khoảng chết — băng hết
-- ở giây 2650 nhưng học sinh bị giữ tới 2700, ngồi nhìn màn hình trống.
--
-- `least` giữ `duration_listening` làm trần cứng: một file lỗi metadata (dài 10
-- tiếng) không giam được học sinh. Đề chưa có audio → `coalesce(sum, 0)` = 0 →
-- rơi về con số cấu hình.
--
-- PHẢI khớp `effectiveListeningSeconds` trong `attempt-state.ts` —
-- `verify:deadline-parity` chặn hai bên trôi khỏi nhau.
--
-- `coalesce`/`least`/`sum`/`make_interval` để TRẦN dù có `search_path = ''`:
-- `coalesce` và `least` là cấu trúc của parser, KHÔNG phải hàm trong `pg_catalog`
-- (qualify chúng thì Postgres báo `function pg_catalog.coalesce does not exist`).
-- Còn `pg_catalog` thì luôn được tìm đầu tiên bất kể search_path, nên `sum` và
-- `make_interval` cũng an toàn khi không qualify.
create or replace function public.attempt_deadlines(p_attempt_id uuid)
returns table (listening_deadline timestamptz, reading_deadline timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with audio as (
    select a.id as attempt_id,
           coalesce(sum(p.duration_seconds), 0)::integer as total
      from public.exam_attempts a
      left join public.exam_audio_parts p on p.exam_id = a.exam_id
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
-- service_role: để test parity gọi được. Không lộ gì của đề — chỉ hai mốc thời gian.
grant execute on function public.attempt_deadlines(uuid) to service_role;
