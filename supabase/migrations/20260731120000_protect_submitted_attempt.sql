-- Bài đã nộp KHÔNG xoá được — cưỡng chế ở tầng DB.
--
-- ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
--
-- Phase 08 thêm nút "Xoá lượt" cho GV (dùng khi một em không kịp mở link, hoặc
-- khi cần sinh lại attempt sau sự cố). Nút đó ẩn khi `status = 'submitted'`, và
-- `useDeleteAttempt` từ chối thêm một lần nữa. Nhưng cả hai đều là kỷ luật phía
-- client: một lần sửa UI ở phiên sau, hoặc một câu `.delete()` gọi tay từ
-- DevTools bằng session GV hợp lệ, là mất một bài đã chấm.
--
-- `attempt_answers.attempt_id` là `on delete cascade` — nên xoá một attempt đã nộp
-- không chỉ mất dòng điểm, mà mất luôn toàn bộ đáp án đã sync. Không có đường
-- hoàn tác, và học sinh đã thi xong 2 tiếng.
--
-- ─── VÌ SAO TRIGGER, KHÔNG PHẢI POLICY RLS ──────────────────────────────────
--
-- `service_role` BYPASS RLS. Một policy chỉ chặn được `authenticated`, tức là chỉ
-- chặn đúng đường đi ít nguy hiểm nhất. Trigger áp cho MỌI role, kể cả
-- `service_role` và `postgres` — và Edge Function không có lý do gì để xoá một
-- attempt, nên chặn cả đường đó là mất mát bằng không.
--
-- Không cấp EXECUTE cho role nào: quyền trên hàm trigger được kiểm lúc TẠO
-- trigger, không phải lúc trigger chạy. Bất biến trong `schema-invariants.sql`
-- ("anon/authenticated không EXECUTE được function nào") vẫn đứng.

create or replace function protect_submitted_attempt()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if old.status = 'submitted' then
    -- Thông báo ASCII: PostgREST không serialize được ký tự ngoài ASCII trong
    -- `raise exception` — nó trả về text/plain "Something went wrong" và mất sạch
    -- code/message/hint. Bản dịch tiếng Việt nằm ở `useDeleteAttempt`.
    raise exception 'cannot delete a submitted attempt'
      using errcode = '42501',
            hint = 'set status to something else first, or keep the graded record';
  end if;
  return old;
end;
$$;

create trigger protect_submitted_attempt
  before delete on exam_attempts
  for each row
  execute function protect_submitted_attempt();
