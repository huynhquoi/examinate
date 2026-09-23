-- Gộp `parts` + `has_listening` cho nhiều đề, MỘT HÀNG MỖI ĐỀ.
--
-- ─── LỖI ĐANG SỬA: PostgREST cắt ở 1000 hàng, im lặng ───────────────────────
--
-- `practice-hub/index.ts` dựng `parts` bằng:
--
--   admin.from('questions').select('exam_id, part').in('exam_id', examIds)
--
-- Không `.range()`, không `.limit()`. PostgREST trả TỐI ĐA 1000 hàng và KHÔNG báo
-- rằng nó đã cắt. 10 đề x 200 câu = 2000 hàng → mất đúng một nửa.
--
-- Đo trên prod 2026-09-23: 4/10 đề trả `parts=[]`, 1 đề trả `parts=[3,4]` (cắt
-- giữa chừng), 5 đề đúng. Học sinh mở đề hỏng thấy màn hình chọn part TRỐNG —
-- không chỉ mất phần Nghe mà mất cả phần Đọc lẫn nút "Thi thử full"
-- (`showFullTest = hasListening && readingParts.length > 0`).
--
-- Trần 1000 / 200 câu mỗi đề = 5 ĐỀ. Đề thứ 6 trở đi bắt đầu mất. Bug to dần theo
-- số đề nhập vào, và GV dự kiến nhập 60-70 đề.
--
-- ─── VÌ SAO GỘP Ở POSTGRES, KHÔNG PHẢI `.range()` Ở EDGE FUNCTION ───────────
--
-- Phân trang thì vẫn kéo 2000 (rồi 14000 với 70 đề) hàng về Edge Function để vứt
-- gần hết. Gộp ở đây trả ĐÚNG MỘT HÀNG MỖI ĐỀ: trần 1000 nghĩa là 1000 đề, tức là
-- lỗi này không biểu diễn được nữa trong tầm nhìn của dự án.
--
-- Đọc `question_groups` chứ không `questions` cũng là sửa đúng cái sai gốc:
-- CLAUDE.md §4 nói MỌI part đều đi qua `question_groups` (kể cả group 1 câu), nên
-- `question_groups.part` là cột chính tắc; `questions.part` chỉ là bản sao phi
-- chuẩn hoá. Đã đối chiếu trên prod 2026-09-23: 11/11 đề cho cùng tập part.
--
-- Bonus: `has_listening` trước đây là truy vấn THỨ HAI trên cùng bảng
-- (`.not('audio_url','is',null)`). Gộp vào đây còn một lượt đọc.
--
-- ─── KHÔNG KIỂM `practice_enabled` Ở ĐÂY ────────────────────────────────────
--
-- `practice-hub` đã lọc `practice_enabled = true` trước khi dựng `examIds`. Kiểm
-- lại lần hai trong hàm này là hai nơi kiểm cùng một luật, và hai nơi sẽ lệch —
-- cùng lý lẽ đã ghi cho `join-exam`/`max_uses` (CLAUDE.md §10). Hàm này là phép
-- gộp thuần, không phải cổng quyền.
--
-- ─── QUYỀN ───────────────────────────────────────────────────────────────────
--
-- Chỉ `service_role` (Edge Function) gọi được, cùng khuôn `join_exam_link` /
-- `practice_start_attempt`. KHÔNG cấp cho `authenticated` nên allow-list trong
-- `supabase/tests/schema-invariants.sql` KHÔNG phải sửa.

create or replace function public.practice_hub_exam_parts(p_exam_ids uuid[])
returns table (
  exam_id       uuid,
  parts         smallint[],
  has_listening boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select g.exam_id,
         array_agg(distinct g.part order by g.part) as parts,
         bool_or(g.audio_url is not null) as has_listening
  from public.question_groups g
  where g.exam_id = any(p_exam_ids)
  group by g.exam_id;
end;
$$;

comment on function public.practice_hub_exam_parts(uuid[]) is
  'Gop parts + has_listening cho nhieu de, MOT HANG MOI DE. Tranh tran 1000 hang cua PostgREST. Khong tra dap an.';

revoke all on function public.practice_hub_exam_parts(uuid[]) from public, anon, authenticated;
grant execute on function public.practice_hub_exam_parts(uuid[]) to service_role;
