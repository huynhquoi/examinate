# Sửa trang admin, đợt 1

Ngày 2026-12-29. Kế hoạch: `plans/261229-1125-sua-trang-admin/plan.md` (phase 1–3). Nhánh `feat/sua-trang-admin-dot-1`, chưa deploy.

## Đã làm
- RPC cho trang Tổng quan và danh sách người dùng, thêm chuyển lớp hàng loạt trong `manage-users`.
- Menu admin mới, khung bảng dùng chung (lọc và phân trang nằm trên URL).
- Trang Tổng quan; trang Người dùng gộp trang Học viên cũ, link cũ được chuyển hướng.

## Bài học
- Phép đo tràn ngang ở 375px từng báo đạt sai: nó đo `documentElement`, trong khi phần cuộn là `<main>`. Reviewer đo lại mới thấy lỗi; sửa bằng `grid-cols-1`.
- Lần quét thông tin riêng tư đầu tiên không đọc file nào, vì zsh không tách biến chứa danh sách đường dẫn. Không có kết quả khớp chưa chắc là sạch: phải xem lệnh có đọc file không.
- Một báo cáo nói mất chức năng "tạo học viên lẻ". Đối chiếu mã cũ thì trang Học viên chưa từng có chức năng đó.

## Còn lại
- Thanh chọn hàng loạt lúc rỗng vẫn chiếm chỗ ở 375px.
- Đóng hộp thoại chuyển lớp thì focus rơi về `body`.
- Đợt 2–4 chưa bắt đầu.
