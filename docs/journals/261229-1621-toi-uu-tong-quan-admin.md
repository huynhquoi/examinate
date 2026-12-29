# Tối ưu trang Tổng quan admin

Ngày 2026-12-29. Kế hoạch: `plans/261229-1514-toi-uu-tong-quan-admin/plan.md`. Nhánh `feat/toi-uu-ui-admin`, chưa deploy. Migration `20270106090000`.

## Đã làm
- Tổng quan có bộ lọc lớp và 7/30 ngày, bốn thẻ số liệu, thao tác nhanh, biểu đồ hoạt động, tỷ lệ đúng theo Part, bài nộp gần đây.
- RPC `admin_learning_activity`: số việc đã xong mỗi ngày giờ Việt Nam và 20 bài nộp mới nhất. Chỉ admin gọi được, bỏ lượt của giáo viên và admin.
- Menu đổi tên: "Đào tạo", "Học tập", "Trang học viên". Tiêu đề trang dùng chung lên 24px.
- Thanh thao tác hàng loạt gọn hơn ở 375px. Đóng hộp thoại hay bấm thao tác xong thì focus về thanh, không rơi về đầu trang.

## Quyết định
- Biểu đồ đếm việc đã hoàn thành, không đếm lượt mở. Flashcard đếm theo học viên có ôn trong ngày, vì đếm từng thẻ sẽ lấn hết cột khác.
- 7 ngày vẽ cột nhóm, 30 ngày vẽ cột chồng.
- Năng lực theo Part chỉ tính Thi thử; dưới 20 câu trả lời thì ghi "Chưa đủ dữ liệu".

## Bài học
- `transition-all` làm `visibility` đổi trễ, nên thanh vừa hiện chưa nhận được focus. Lỗi chỉ lộ khi thao tác bằng bàn phím ở 1280px; review bắt được, test tự động thì không. Sửa bằng `transition-none` lúc thanh đang ẩn.
- "7 ngày" có hai nghĩa trong app: ngày theo lịch Việt Nam và cửa sổ trượt 168 giờ. Đã thống nhất cho Tổng quan và trang thống kê; bảng lớp vẫn dùng cửa sổ trượt.

## Kiểm tra
- Bộ đầy đủ 83/83. `test:admin-activity` 27/27. RPC dưới 300 ms trên dữ liệu đo.
- Review lần 1: 8/10, REWORK (focus). Lần 2: SEALED 9/10, 0 critical.

## Còn lại
- Deploy: `db push` rồi Vercel, sau 4 migration của PR #14.
- Frontend cũ với DB mới chỉ kiểm bằng đọc code, chưa chạy thật.
- Hai lỗi 403 từ `practice-hub` trong console khi một admin mới tạo mở `/admin`: chưa tìm nguyên nhân.
