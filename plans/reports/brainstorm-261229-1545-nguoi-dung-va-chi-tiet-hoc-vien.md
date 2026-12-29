# Trang Người dùng và chi tiết học viên — biên bản thiết kế

Ngày: 2026-12-29. Trạng thái: **đã duyệt**, chia 3 đợt. Nguồn ý kiến: `docs/lyn-toeic-user-management-redesign.md`.

## Vấn đề
- `/admin/users`: một hàng lọc trộn vai trò với trạng thái tài khoản; thao tác hàng loạt đẩy bảng xuống; không có số tổng.
- Chi tiết học viên: chỉ có danh sách lượt luyện tập và nghe điền từ, không trả lời được "em này đang yếu gì, có học đều không".

## Quyết định của người dùng
| Câu hỏi | Chọn |
|---|---|
| Phạm vi | Tất cả trừ Drawer |
| Thao tác hàng loạt | Không thêm gì (chỉ Xếp lớp + Bỏ chọn) |
| Tạo người dùng | Menu Học viên / Giáo viên; Học viên mở form sẵn có của trang lớp, thêm ô chọn lớp |
| Ghi chú học viên | Xem chung, mỗi người tự sửa/xoá của mình; đổi lớp thì giáo viên mới thấy ghi chú cũ, giáo viên cũ thì không |
| Mức chấm khi ôn từ | Bắt đầu lưu từ đợt C |
| Quy tắc Luyện tập trong `CLAUDE.md` | Đổi thành "chỉ đếm số việc, không hiện kết quả" ở trang giáo viên |

## Đợt A: trang Người dùng
- Tab vai trò: Tất cả, Học viên, Giáo viên, Quản trị. Ô trạng thái riêng: Đã có tài khoản, Chưa có tài khoản, Bị khoá, Thiếu hồ sơ.
- 4 ô số bấm được: Học viên, Chưa xếp lớp, Chưa có tài khoản, Thiếu hồ sơ.
- Bảng: tên + email một cột, nhãn vai trò, cột trạng thái, tiêu đề cột đứng yên, 20 người/trang.
- Thanh hàng loạt chỉ hiện khi đã chọn, cố định ở đáy, không đẩy bảng.

## Đợt B: chi tiết học viên
- Đầu trang: tên, mã, lớp, giáo viên, hoạt động cuối, nút Giao bài (giao cho CẢ LỚP, ghi rõ).
- 6 tab trong URL: Tổng quan, Luyện tập, Nghe điền từ, Từ vựng, Bài giao, Hồ sơ.
- Tổng quan: điểm gần nhất, % đúng, số bài thi thử, tiến bộ so với bài trước. Xu hướng chỉ tính bài cả đề. Part dưới 20 câu: "Chưa đủ dữ liệu".
- Nhãn câu sai (Sai lặp lại xếp đầu):

| Trường hợp | Nhãn |
|---|---|
| Làm 1 lần, sai | Đã trả lời sai |
| Làm từ 2 lần, sai hết | Sai lặp lại |
| Từng đúng, lần gần nhất sai | Cần ôn tập |
| Từng sai, lần gần nhất đúng | Đã cải thiện |

## Đợt C: từ vựng, lịch hoạt động, ghi chú
- Từ vựng: tổng, đến hạn, đang học, đã nhớ (đúng định nghĩa học viên đang thấy), lịch ôn 7 ngày tới.
- Lịch 12 tuần: số việc đã xong mỗi ngày giờ VN + chuỗi ngày.
- Ghi chú: admin và giáo viên của lớp hiện tại đọc được; học viên không thấy.
- Lưu mức Again/Hard/Good/Easy từ đợt này; dữ liệu cũ không dựng lại được, tỷ lệ chỉ hiện khi đủ dữ liệu.

## Cách lấy dữ liệu
- **Chọn:** mỗi tab một RPC, đều qua `can_view_student()`. Một tab lỗi không kéo cả trang.
- Loại: một RPC gộp (mở trang chậm, một lỗi hỏng cả trang); tính trên trình duyệt (phải tải toàn bộ lịch sử).

## Không làm
Drawer, xuất Excel, lưu trữ (archive), mời hàng loạt.

## Rủi ro
- RPC mới cho `authenticated` thiếu kiểm quyền là lộ dữ liệu học viên: mỗi hàm phải có test giáo viên lớp khác, học viên, tài khoản bị khoá.
- Các hàm hiện chỉ dành cho `service_role` không được mở quyền trực tiếp, phải qua hàm bọc.
- Trang chi tiết dùng chung cho `/students/:id` và `/admin/students/:id`: kiểm cả hai.
- Nhãn câu sai không được mang nội dung Luyện tập (không thi) lên trang giáo viên.

## Đo thành công
- Lọc vai trò và trạng thái kết hợp được; số trên ô khớp số hàng sau khi bấm.
- F5 giữ nguyên tab; giáo viên lớp khác bị chặn ở mọi hàm mới.
- Không tràn ngang ở 375, 768, 1440px; gói mã học viên không phình thêm thư viện quản lý.

## Thứ tự
B trước C; A độc lập. Nhánh hiện tại còn phần Tổng quan chưa commit, cần chốt trước khi viết code.
