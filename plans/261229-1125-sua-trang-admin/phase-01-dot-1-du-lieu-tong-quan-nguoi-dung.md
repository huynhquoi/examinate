# Phase 1: Đợt 1, dữ liệu Tổng quan và Người dùng

## Context Links
- [plan.md](./plan.md) · [brainstorm](../reports/brainstorm-261229-1125-sua-trang-admin.md)
- `supabase/migrations/20261229090000_admin_users.sql` (`admin_list_users`), `20261228090000_classes.sql` (`can_view_student`, `class_progress`)
- `supabase/functions/manage-users/` (`index.ts`, `student-actions.ts`)

## Overview
- Ưu tiên: P2 · Trạng thái: Pending (code xong local, chưa commit, chưa deploy)
- Hai RPC đọc cho admin và một action xếp lớp hàng loạt.

## Key Insights
- `admin_list_users()` bắt đầu từ `auth.users`, nên học viên chưa có tài khoản không hiện.
- Đổi kiểu trả về của nó phải drop + create, giao diện cũ sẽ gãy trong lúc deploy → tạo RPC MỚI, giữ RPC cũ tới đợt 2.
- `moveStudent` đã kiểm `can_view_student` và RLS lớp cho một em. `MAX_BULK = 50`.

## Requirements
- `admin_people_page(p_query, p_role, p_class_id, p_no_class, p_sort, p_limit, p_offset)`: mọi tài khoản cộng học viên `user_id IS NULL`.
- `admin_overview()`: số đếm, việc cần xử lý, hoạt động gần đây.
- `manage-users` action `move-students`: nhận `studentIds` (1–50, uuid, không trùng) và `classId`; ghi tất cả hoặc không ghi gì.

## Architecture
- `admin_people_page` trả: `user_id, student_id, full_name, student_code, email, role, is_disabled, is_orphan, has_account, class_id, class_name, class_count, created_at, total`.
  - `p_role`: null / admin / teacher / student / orphan / `no-account`. Học viên không tài khoản có role `student`, `has_account = false`.
  - `p_sort` lấy từ danh sách cố định (`name`, `-name`, `created`, `-created`); giá trị lạ → `name`. Không ghép SQL động. Luôn chốt bằng khoá phụ để phân trang ổn định.
  - Tìm theo tên, email, mã học viên bằng `strpos`, như hàm cũ.
- `admin_overview` trả jsonb:
  - `counts`: đề, đề đang ẩn, học viên (trừ `is_staff_student`), lớp, lượt Thi thử nộp 7 ngày.
  - `todo`: học viên chưa xếp lớp, học viên chưa có tài khoản, tài khoản thiếu hồ sơ. Đợt 2 thêm đề cần kiểm tra.
  - `recent`: 10 lượt nộp mới nhất (Thi thử + nghe chép): `studentId`, tên, tên đề, loại, điểm, lúc nộp.
- Cả hai: `security definer`, `search_path = ''`, `is_admin()` ở trong hàm. `admin_overview` raise 42501, chuỗi raise ASCII; `admin_people_page` là `language sql`, không phải admin thì trả rỗng như hàm cũ.
- `move-students`: `requireRole` → kiểm body → `select id, user_id from students in (ids)` bằng client `asUser` (RLS = `can_view_student`). Thiếu một em là từ chối cả lô. Loại hàng của GV/admin, `loadClassId` như cũ, rồi MỘT câu `update … in (ids)` và đối chiếu số hàng.

## Related Code Files
- Tạo: `supabase/migrations/20270102090000_admin_overview_and_people.sql`, `supabase/tests/admin-overview-people.sql`, `supabase/functions/manage-users/bulk-move-action.ts`
- Sửa: `supabase/functions/manage-users/index.ts`, `scripts/verify-manage-users.ts`, `scripts/verify-role-matrix.ts`, `supabase/tests/schema-invariants.sql`, `package.json`
- Xoá: không

## Implementation Steps
1. Viết migration; `revoke all` khỏi mọi role rồi `grant execute` cho `authenticated`.
2. Thêm hai RPC vào allow-list của `schema-invariants.sql`.
3. Viết test SQL: học viên không tài khoản hiện đúng một lần; lọc, sắp xếp, phân trang, `total`; giáo viên và học viên gọi thì không có dữ liệu; hàng staff không bị đếm là học viên.
4. Viết `bulk-move-action.ts`, thêm vào `STUDENT_ACTIONS`.
5. Mở rộng `verify:manage-users`: 30 em trong một lần; lô lẫn một em lớp khác → từ chối và KHÔNG em nào đổi; giáo viên chuyển sang lớp người khác → từ chối.
6. Đăng ký `test:admin-overview` (+ `:remote`) vào `verify:all`, `verify:all:remote`.

## Todo List
- [x] Migration và grant (`20270102090000_admin_overview_and_people.sql`, revoke rồi grant `authenticated`)
- [x] Test SQL (`supabase/tests/admin-overview-people.sql`)
- [x] Action `move-students` (`bulk-move-action.ts`, đăng ký trong `index.ts`)
- [x] Verify script và allow-list (allow-list trong `schema-invariants.sql`; `verify-bulk-move-students.ts` vào `verify:all`)

## Success Criteria
- `test:admin-overview`, `test:schema`, `verify:manage-users`, `verify:role-matrix` xanh. Trạng thái: `test:admin-overview` exit 0 theo log reviewer; các lệnh còn lại theo log tester 78/78 exit 0, chưa đối chiếu từng lệnh.

## Ghi chú build (2026-12-29, chưa commit)
- Thêm `admin_people()` làm helper, phase không có. `admin_people_page` và `admin_overview` đều đọc từ đó nên số và danh sách khớp nhau.
- `admin_list_users` cũ còn giữ vì `useStaffUsers` vẫn gọi. Xoá ở đợt 2.
- Bước 5 (mở rộng `verify:manage-users`) không làm. `verify-manage-users.ts` không đổi. Kiểm chuyển lớp nằm ở `scripts/verify-bulk-move-students.ts` (30 em một lần, lô lẫn hồ sơ GV/admin hoặc id lạ → 403 và không em nào đổi, giáo viên kéo sang lớp người khác → 403).
- `verify-role-matrix.ts` có thêm kiểm `admin_people_page`/`admin_overview` (học viên, giáo viên đều 0 hàng hoặc bị từ chối).
- Chống đua: `move-students` trả 409 `partial_move` nếu em bị xoá giữa lúc kiểm và ghi. Phase chỉ nói đối chiếu số hàng.

## Risk Assessment
- Một em vừa bị chuyển lớp giữa lúc đọc và ghi: câu update vẫn nguyên tử; đối chiếu số hàng để phát hiện em bị xoá.
- `supabase db push` lên local có dữ liệu: dùng `migration up`, không `db:reset` khi chưa hỏi.

## Security Considerations
- Email và tên chỉ admin đọc được. Không log email. Không nhận `created_by` hay role từ body.

## Next Steps
- Phase 3 dùng cả ba.
