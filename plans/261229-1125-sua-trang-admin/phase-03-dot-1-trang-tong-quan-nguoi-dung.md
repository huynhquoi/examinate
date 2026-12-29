# Phase 3: Đợt 1, trang Tổng quan và Người dùng

## Context Links
- [phase 1](./phase-01-dot-1-du-lieu-tong-quan-nguoi-dung.md) · [phase 2](./phase-02-dot-1-menu-va-khung-bang.md)
- `src/routes/admin/users.tsx`, `students.tsx`, `src/features/teacher/use-users.ts`, `use-students.ts`, `src/routes/staff/staff-app.tsx`

## Overview
- Ưu tiên: P2 · Trạng thái: Pending (code xong local, chưa commit, chưa deploy)
- `/admin` mở Tổng quan; một trang Người dùng thay cho hai trang.

## Key Insights
- `/admin/students` còn được nhắc ở `class-breadcrumbs.ts`, `admin-breadcrumbs.ts`, `students.tsx`, `verify-breadcrumbs.ts`.
- `/admin/students/:studentId…` là trang chi tiết, phải giữ.
- Trang Học viên đang có sửa, chuyển lớp, cấp tài khoản, cấp lại mật khẩu, xoá. Gom trang không được làm mất chức năng nào.

## Requirements
- Tổng quan: 4 ô số, danh sách việc cần xử lý, hoạt động gần đây. Mỗi số là link tới danh sách đã lọc; việc bằng 0 thì ẩn; không còn việc nào thì ghi rõ.
- Người dùng: lọc vai trò, "Chưa có tài khoản", "Thiếu hồ sơ", lớp (gồm Chưa xếp lớp); tìm; sắp xếp; 50 dòng/trang.
- Chọn nhiều học viên → "Xếp lớp". Dòng giáo viên/admin không chọn được.
- Bấm tên học viên → trang chi tiết.

## Architecture
- `use-admin-overview.ts` (key `['teacher','overview']`), `use-people.ts` thay `use-users.ts`. Mutation nào đổi người hoặc lớp đều invalidate cả people, classes, overview.
- Dòng có `student_id` dùng `StudentActions`, dòng giáo viên dùng `UserActions`; dòng thiếu hồ sơ giữ nút xoá sẵn có.
- `/admin/students` → `<Navigate replace>` tới `/admin/users?role=student`. `*` và index của khu admin → Tổng quan.

## Related Code Files
- Tạo: `src/routes/admin/overview.tsx`, `src/features/teacher/overview/` (`use-admin-overview.ts`, `overview-counts.tsx`, `overview-todo.tsx`, `overview-recent.tsx`), `src/features/teacher/people/` (`use-people.ts`, `people-table.tsx`, `people-filters.tsx`, `bulk-class-dialog.tsx`)
- Sửa: `users.tsx`, `staff-app.tsx`, `admin-shell.tsx`, `admin-breadcrumbs.ts`, `class-breadcrumbs.ts`, `manage-users-api.ts`, `scripts/verify-breadcrumbs.ts`, `docs/deployment.md`, `CLAUDE.md` (§2 NEVER #5: `/admin` mở Tổng quan; §4: tên RPC mới)
- Xoá: `src/routes/admin/students.tsx`, `src/features/teacher/use-users.ts`; `use-students.ts` chỉ xoá nếu `grep` không còn nơi dùng

## Implementation Steps
1. Trang Tổng quan và route index; kiểm điều hướng sau đăng nhập vẫn vào `/admin`.
2. Bảng Người dùng, chuyển đủ hành động của trang Học viên sang, đối chiếu từng nút với trang cũ.
3. Hộp thoại xếp lớp: ghi số em, lớp đích, cảnh báo số em đang ở lớp khác. Lỗi thì giữ lựa chọn để thử lại.
4. Chuyển hướng, breadcrumb, xoá file thừa.
5. Mục deploy: `db push` → `manage-users` → Vercel → `verify:all:remote` và smoke.
6. Mở app local, đi hết luồng bằng admin và bằng giáo viên. Chạy `verify:all`, rồi review.

## Todo List
- [x] Tổng quan (`overview.tsx`, `src/features/teacher/overview/`; route index của `/admin`)
- [x] Người dùng gộp (`users.tsx`, `people/`: lọc, sắp, 50 dòng/trang, hành động học viên và giáo viên).
- [x] Xếp lớp hàng loạt (`bulk-class-dialog.tsx`, action `move-students`; lỗi thì giữ lựa chọn)
- [x] Chuyển hướng và breadcrumb (`/admin/students` → `/admin/users?role=student`; `*` → `/admin`; `students.tsx` đã xoá)
- [x] Tài liệu (`docs/deployment.md`, `CLAUDE.md`), kiểm thử, review (lượt 3 SEALED). Đi luồng bằng trình duyệt tự động trên app local: đủ luồng admin; giáo viên mới kiểm menu và trang lớp
- [ ] Commit, deploy

## Success Criteria
- 30 học viên vào lớp trong một thao tác: có kiểm tự động (`verify-bulk-move-students.ts`). Học viên chưa có tài khoản hiện và cấp tài khoản được từ trang này (menu hồ sơ có "Cấp tài khoản").
- Link cũ `/admin/students` và link chi tiết học viên đều chạy: có trong `staff-app.tsx`; link chi tiết giữ nguyên `/admin/students/:studentId…`.

## Risk Assessment
- Sót chức năng khi gộp trang: lập bảng đối chiếu nút trong PR.
- Số ở Tổng quan lệch danh sách: dùng cùng điều kiện SQL, test SQL so hai bên.

## Security Considerations
- Mật khẩu vừa sinh vẫn hiện một lần qua `PasswordOnce`, không vào cache, không vào URL.

## Next Steps
- Đợt 2 thêm "Đề cần kiểm tra" vào Tổng quan.

## Ghi chú build (2026-12-29, chưa commit)
- Thêm học viên (`StudentBulkImport`) vẫn ở trang chi tiết lớp như trước đợt này; trang Học viên cũ không có chức năng đó, bản đầu của phase ghi nhầm.
- Lệch phase: xoá `user-actions.tsx`, thay bằng `person-actions.tsx`. Dòng giáo viên dùng `PersonActions` (Architecture ở trên ghi `UserActions`). Phase không liệt kê file này khi xoá.
- `use-students.ts` giữ lại vì nhiều nơi còn dùng. `use-users.ts` đã xoá.
- `useStaffUsers` còn gọi RPC cũ `admin_list_users`. Đợt 2 xoá cùng RPC.
- Tổng quan UI hiện 4 ô số (đề, học viên, lớp, thi thử 7 ngày). API trả thêm `hiddenExams`.
- 375px: thêm `grid-cols-1` vào `overview.tsx`; reviewer đo lại từ 320 đến 1280px, không tràn.
- Bảng đối chiếu nút: [so-sanh-nut-dot-1](./reports/so-sanh-nut-dot-1.md). Deploy chưa làm.
