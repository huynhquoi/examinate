# Kiểm thử đợt 1: danh sách lớp, Tổng quan lớp, quản lý học viên

- Lần 1 (tester): 88 bước, 1 đỏ. `class_progress` không loại hàng `students` của GV/admin có `class_id`, nên lệch với `class_overview`.
- Đã sửa: CTE `members` của `class_progress` thêm `not public.is_staff_student(s.user_id)`.
- Lần 2, trên code cuối (có thêm nút "Giao bài" ở đầu trang lớp): 91/91 bước xanh, gồm toàn bộ `verify:all`, role-matrix, bulk-move-students, remove-from-class, assignments, lint (0 error, 6 warning), typecheck, build.
- Lần 3, sau khi sửa hết lỗi review: 91/91 bước xanh. Thêm ca tranh chấp thật cho 409 `partial_remove` (khoá hàng trong DB) và ca đối chiếu bài quá hạn (đề và sổ từ đang hiện) với `assignment_outcome`. Trình duyệt: lỗi tải danh sách lớp hiện thông báo, phần còn lại của trang vẫn chạy.
- Trình duyệt (GV, admin, 390 px): đúng một nút Giao bài ở mọi tab; giao xong Tổng quan tự cập nhật; lớp kết thúc thì ẩn nút.
- Sau soát lại: sửa L5 (tab Tổng quan luôn tải mới khi mở). Trình duyệt với lớp thử (admin, 1280 và 390 px): 3 số Cần xử lý khớp số dòng danh sách; typecheck, lint, build, student-bundle xanh.
- Trình duyệt, code cuối, bằng tài khoản giáo viên: cấp tài khoản, xuất Excel, đưa ra khỏi lớp, breadcrumb; bánh răng đổi tên, kết thúc, mở lại, xoá lớp trống, chặn xoá lớp còn học viên. Tất cả đạt. Lần chạy đầu có 3 mục đỏ 401 vì tài khoản giáo viên tạm thiếu hàng `students` (tài khoản do `manage-users` tạo luôn có), không phải lỗi app.
- Thêm phép thử: `scripts/verify-class-teaching-hints.ts` (17), hai ca trong `class-overview.sql` (sổ từ ẩn, GV trong lớp).

## Chưa phủ
- Dự án không có công cụ đo % coverage.
