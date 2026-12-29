# Sửa trang admin, đợt 3

Ngày 2026-12-29. Kế hoạch: `plans/261229-1125-sua-trang-admin/plan.md` (phase 7–8). Nhánh `feat/sua-trang-admin-dot-3`, chưa push, chưa deploy.

## Đã làm
- Bốn RPC thống kê lớp và luyện tập, dùng chung `can_manage_class` làm cổng: `class_list_stats`, `practice_stats_overview`, `practice_wrong_rate`, `practice_question_choices`.
- Danh sách lớp chuyển sang bảng. Trang lớp có ba tab: Học viên / Tiến độ / Thống kê.
- Trang luyện tập có bộ lọc theo thời gian, lớp và Part. Cùng một bảng thống kê hiện ở cả hai trang.
- Câu sai xếp theo tỷ lệ sai, có ngưỡng số lượt tối thiểu, không xếp theo số lần sai. Lượt của giáo viên và admin bị loại, nên số liệu khác trang cũ.

## Bài học
- Review bắt được lỗi: `practice_wrong_rate` trả 0 dòng thay vì lỗi `42501` khi Part không khớp câu hỏi nào. Không lộ dữ liệu. Sửa bằng cách cho hàm một guard riêng trong plpgsql.
- Guard nằm trong subquery join thì có thể bị bỏ qua khi phía còn lại rỗng. Đặt guard lên đầu thân hàm.
- Lượt thử trình duyệt hỏng một lần vì giáo viên giả trong script không có hàng `students`, nên trang chủ đăng xuất. Lỗi nằm ở script, không ở app. Tài khoản thật luôn có hàng đó. Sau khi sửa script: 38/38.
- `verify:dictation-segments` hỏng một lần khi chạy song song, chạy riêng thì qua. Nghi là đếm số dòng toàn cục, chưa chứng minh, chưa sửa.

## Kiểm tra
- 80/80 kiểm tra chính, `test:class-stats` 52/52.
- RPC chậm nhất khoảng 117 ms trên 540.122 câu trả lời.
- Review: 9/10.

## Còn lại
- Chưa push, chưa deploy đợt 1–3.
- "7 ngày qua" đếm mọi đề, nên có thể lớn hơn số trên trang luyện tập.
- Chưa thử chuyển tab khi mật khẩu vừa sinh còn hiện trên màn hình.
- Các RPC cũ sẽ gỡ ở đợt 4. Đợt 4 (giao bài) chưa bắt đầu.
