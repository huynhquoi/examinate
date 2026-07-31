-- Cron auto-grade. CLAUDE.md §7: "Học sinh sập máy giữa chừng vẫn có điểm cho
-- phần đã sync. Reject = mất trắng 2 tiếng, không chấp nhận."
--
-- Không có cron thì một attempt bị bỏ dở nằm `in_progress` VĨNH VIỄN: không điểm,
-- không xuất hiện ở bảng kết quả, và GV không có cách nào biết ngoài việc tự dò.
--
-- `pg_cron` đã nằm sẵn trong `shared_preload_libraries` của Supabase (kiểm cả ở
-- local lẫn hosted, mọi tier kể cả free) — không cần bật tay, không cần ticket.
-- Cron gọi THẲNG plpgsql, không cần `pg_net`, không hop qua Edge Function.

create extension if not exists pg_cron;

-- `cron.schedule` là upsert theo tên job (pg_cron >= 1.4): chạy lại migration
-- không sinh job trùng.
--
-- Mỗi 5 phút. Nhịp này quyết định "học sinh bỏ dở bao lâu thì có điểm", và 5 phút
-- là đủ nhanh để GV không phải chờ, đủ chậm để không quét bảng vô ích.
-- Bản thân hàm đã có biên rộng hơn deadline 5 phút nên cron KHÔNG cắt ngang ai.
select cron.schedule(
  'auto-grade-expired-attempts',
  '*/5 * * * *',
  $$ select public.grade_expired_attempts() $$
);
