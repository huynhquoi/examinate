# Sửa trang admin, đợt 2

Ngày 2026-12-29. Kế hoạch: `plans/261229-1125-sua-trang-admin/plan.md` (phase 4–6). Nhánh `feat/sua-trang-admin-dot-2`, chưa deploy.

## Đã làm
- "Cần kiểm tra" là số đếm tính từ dữ liệu (thiếu giải thích, thiếu transcript), không phải cờ mới. `is_disabled` vẫn là cờ duy nhất.
- Danh sách đề: lọc, ẩn/hiện và gắn tag hàng loạt. Nhập đề theo bốn bước, có ô ẩn đề sau khi nhập.
- Trang chi tiết sổ từ: tìm, lọc, sửa từng từ. Nhập lại Excel báo trước số từ sửa tay sẽ bị ghi đè.

## Bài học
- Lượt thử trên trình duyệt từng hỏng 6 bước vì sửa file `.md` trong repo giữa lúc chạy: Tailwind quét cả `.md` nên Vite tải lại trang. Không sửa file trong repo khi đang thử.
- `verify:all` từng bị báo nhầm là đạt, do đọc mã thoát của lệnh bọc ngoài. Phải ghi mã thoát của từng lệnh con.

## Còn lại
- Chưa thử mất mạng giữa lúc ẩn nhiều đề. Phân trang sổ từ mới có test, chưa bấm trên trình duyệt.
- Thẻ học viên tạo từ sổ giữ nghĩa cũ sau khi admin sửa từ (bản chép tại thời điểm học); chưa quyết có đồng bộ không.
- RPC danh sách người dùng cũ chưa xoá.
