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

create or replace function public.attempt_deadlines(p_attempt_id uuid)
returns table (listening_deadline timestamptz, reading_deadline timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- `stall_credit_seconds` chỉ nới Listening (§6) — mạng chập chờn làm mất giây
    -- nghe, không làm mất giây đọc.
    case when a.listening_started_at is not null then
      a.listening_started_at
        + pg_catalog.make_interval(secs => e.duration_listening + a.stall_credit_seconds)
    end,
    case when a.reading_started_at is not null then
      a.reading_started_at + pg_catalog.make_interval(secs => e.duration_reading)
    end
  from public.exam_attempts a
  join public.exams e on e.id = a.exam_id
  where a.id = p_attempt_id;
$$;

comment on function public.attempt_deadlines(uuid) is
  'Deadline mỗi section, KHÔNG kèm grace. Phải khớp attempt-state.ts — '
  'có test parity chặn trôi (verify:deadline-parity).';

revoke all on function public.attempt_deadlines(uuid) from public, anon, authenticated;
-- service_role: để test parity gọi được. Không lộ gì của đề — chỉ hai mốc thời gian.
grant execute on function public.attempt_deadlines(uuid) to service_role;
