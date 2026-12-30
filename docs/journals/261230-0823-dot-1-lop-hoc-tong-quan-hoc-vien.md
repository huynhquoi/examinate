# Đợt 1: danh sách lớp, Tổng quan lớp, quản lý học viên

Ngày 2026-12-30. Kế hoạch: `plans/261229-2146-quan-ly-lop-hoc-va-thong-bao/plan.md`, phase 1.

## Đã làm

- Danh sách lớp: ô số, thẻ lớp, tìm kiếm, lọc Đang dạy / Đã kết thúc.
- Tab Tổng quan của lớp: việc cần xử lý, bài giao cần theo dõi, gợi ý dạy. Bấm vào một số thì mở đúng danh sách học viên đó.
- Tab Học viên: chọn nhiều em để chuyển lớp, đưa ra khỏi lớp hoặc xuất Excel.
- Nút bánh răng: đổi tên, kết thúc, mở lại, xoá lớp. Nút Giao bài nằm ở đầu trang lớp, có ở mọi tab.

## Quyết định

- Kết thúc lớp chỉ chặn giao bài mới. Học viên vẫn học và nộp bài đang có.
- Đưa ra khỏi lớp chỉ xoá liên kết lớp, giữ tài khoản và lịch sử. Sau đó chỉ admin xếp lớp lại được.
- "Có học 7 ngày qua" có một định nghĩa dùng chung cho danh sách lớp, Tổng quan và Tiến độ.

## Bài học

- Gọi `assignment_outcome` cho từng cặp bài và học viên làm danh sách lớp mất 10,5 giây với 8 lớp, 40 đề và 40 sổ mỗi lớp. Tính theo tập còn 81 ms. Hai cách tính phải luôn khớp nhau, nên có test đối chiếu.
- Hai số lấy từ hai truy vấn có thể lệch khi một bên dùng cache. Vào tab Tổng quan thì tải mới cả hai.
- Tài khoản giáo viên tạo tay để thử mà thiếu hàng `students` sẽ bị đăng xuất, rồi báo 401. Nên tạo qua `manage-users`.

## Còn lại

- Chưa deploy. Migration `20270110090000` lên trước, rồi function `manage-users`, rồi Vercel.
- Nếu một em rời lớp đúng lúc đang gỡ nhiều em, thao tác có thể chỉ xong một phần và báo 409 `partial_remove`.
- Lớp đã kết thúc vẫn hiện bài quá hạn và vẫn nhận thêm học viên (có nhãn). Chưa chốt có đổi hay không.
- Đợt 2 đến 4 chưa bắt đầu.
