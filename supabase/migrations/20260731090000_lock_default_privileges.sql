-- Khoá DEFAULT PRIVILEGES: biến "phải nhớ revoke trên từng bảng mới" thành
-- "không thể sai".
--
-- ─── VẤN ĐỀ ĐANG SỬA ────────────────────────────────────────────────────────
--
-- Postgres cấp sẵn quyền cho mọi đối tượng TƯƠNG LAI theo `pg_default_acl`.
-- Trạng thái trước migration này (đã đo trên stack thật):
--
--   postgres | public | r (table)    | {postgres=arwdDxtm, anon=Dxtm,
--                                       authenticated=Dxtm, service_role=Dxtm}
--   postgres | public | S (sequence) | {postgres=rwU, anon=w,
--                                       authenticated=w, service_role=w}
--
-- `D` trong `Dxtm` là **TRUNCATE**. Và **RLS KHÔNG áp dụng cho TRUNCATE** — một
-- policy chặt đến đâu cũng không cản được nó xoá sạch bảng.
--
-- Nghĩa là: MỌI bảng mới do migration tạo ra đều tự động cấp TRUNCATE cho
-- `anon`, `authenticated`, `service_role`, và chỉ bị chặn nếu người viết migration
-- NHỚ gõ `revoke all ...` thủ công.
--
-- Kỷ luật đó đã thất bại HAI LẦN trong dự án này (xem HANDOFF §2 và ghi chú trong
-- `20260728120300_exam_audio_parts.sql`). Cả hai lần đều do drift-check trong
-- `test:schema` bắt được — nghĩa là ta đang dựa vào việc phát hiện sau, không phải
-- vào việc không thể xảy ra.
--
-- Sequence còn tệ hơn: `anon=w` (UPDATE) trên sequence tương lai, và drift-check
-- hiện tại dùng `information_schema.role_table_grants` — **không phủ sequence**,
-- nên lỗi đó sẽ không ai bắt được. Hôm nay schema chưa có sequence nào (mọi PK là
-- uuid), nhưng phase 06–09 còn thêm bảng.
--
-- ─── CÁCH SỬA ───────────────────────────────────────────────────────────────
--
-- Thu hồi ở tầng DEFAULT, một lần. Từ đây bảng mới sinh ra KHÔNG có quyền nào cho
-- ba role Data API; migration phải cấp tường minh đúng thứ cần (khuôn đã dùng ở
-- `20260728120300`). Quên cấp thì Edge Function lỗi ngay và ồn ào — fail-closed,
-- thay vì âm thầm mở TRUNCATE.
--
-- KHÔNG ảnh hưởng bảng đang có: default privileges chỉ tác động lên đối tượng
-- TƯƠNG LAI. Các GRANT hiện tại giữ nguyên (`test:schema` xác nhận).
--
-- `for role postgres`: migration chạy bằng `postgres` và mọi bảng trong `public`
-- do `postgres` sở hữu (đã kiểm). Còn tồn tại một entry của `supabase_admin` cấp
-- rộng hơn, nhưng nó chỉ áp cho đối tượng do CHÍNH `supabase_admin` tạo — không
-- phải đường đi của migration — và ta không có quyền sửa entry đó.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;

-- Function: hôm nay đã sạch (`{postgres=X/postgres}`), thu hồi thêm cho chắc —
-- phase 06 sẽ thêm `grade_attempt` là hàm `SECURITY DEFINER` ĐẦU TIÊN của dự án,
-- và nó đọc `correct_answer`. Quyền EXECUTE trên hàm đó rò là NEVER #1 sụp.
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
