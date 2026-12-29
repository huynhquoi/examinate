# Phase 3: menu, thanh chọn hàng loạt, focus

**Priority:** P3 · **Status:** Xong (chưa deploy) · Liên quan: [plan](./plan.md)

## Yêu cầu

- Menu admin: "Người học" → "Đào tạo", "Luyện tập" → "Học tập", "Xem trang học sinh" → "Trang học viên". Giữ "Bài giao". Breadcrumb và tiêu đề trang `/admin/practice` đổi theo; đường dẫn giữ nguyên.
- Thanh chọn hàng loạt ở 375px: khi đã chọn, chiếm tối đa hai hàng, nút vẫn cao 44px trên cảm ứng.
- Đóng hộp thoại "Xếp lớp" thì focus về nút đã mở; nếu nút không còn (đã chuyển xong, bỏ chọn) thì về bảng, không về đầu trang.

## File

`src/routes/staff/admin-shell.tsx`, `src/routes/admin/admin-breadcrumbs.*`, `src/routes/admin/practice-dashboard.tsx`, `src/features/teacher/table/bulk-action-bar.tsx`, `src/routes/admin/users.tsx`, `src/features/teacher/people/bulk-class-dialog.tsx`

## Todo

- [x] Đổi tên menu, breadcrumb, tiêu đề; tìm chữ cũ còn sót trong app và tài liệu
- [x] Thanh chọn hàng loạt ở trang Người dùng và trang Đề thi (cao 90 px ở 375, không tràn)
- [x] Focus: kiểm bằng bàn phím cả hai đường (huỷ, xếp lớp xong)
