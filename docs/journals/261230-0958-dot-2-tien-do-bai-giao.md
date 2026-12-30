# Đợt 2: Tiến độ, bài giao

Ngày 2026-12-30. Kế hoạch: `plans/261229-2146-quan-ly-lop-hoc-va-thong-bao/phase-02-tien-do-bai-giao.md`.
Trạng thái: đang mở PR. Chưa merge, chưa deploy.

## Đã làm

- Bảng Tiến độ: học gần nhất, số ngày học trong 7 ngày, điểm full test gần nhất và mức thay đổi so với lượt ngay trước, mục tiêu điểm, bài giao đã xong, trạng thái (Hoạt động / Ít hoạt động / Chưa học). Cột ẩn bật lại bằng nút chọn cột, nhớ trên máy.
- Thẻ bài giao có thanh tiến độ. Trang kết quả `:classId/assignments/:assignmentId`: đúng hạn, trễ, chưa làm, điểm, lúc nộp. Xuất Excel từ đó.
- Giao cho nhiều lớp một lần (`assignment_create_many`, một transaction: một lớp hỏng thì không lớp nào được giao). Giao lại và nhân bản mở form đã điền sẵn, bắt buộc nhập hạn mới.

## Quyết định

- Điểm trên trang kết quả lấy từ ĐÚNG lượt mà `assignment_outcome` coi là hoàn thành, không lấy lượt cao nhất. Hai chỗ cùng gọi một hàm nội bộ `assignment_attempt`, để không lệch nhau.
- `student_goals` là deny-all. Học viên không đọc được, không function học viên nào chạm vào.
- Một định nghĩa "hoạt động" dùng chung: `students_last_activity` nay đọc thêm `study_checks`. Reviewer bắt lỗi này: làm Luyện tập rồi "Làm lại từ đầu" thì bảng báo 1 ngày học nhưng "Học gần nhất" vẫn là "—". Sửa trước khi commit, có test SQL riêng.

## Bài học

- Bộ chọn đề khi giao lại không cuộn tới mục đã chọn. Lần sửa đầu dùng `getBoundingClientRect()`, sai vì hộp thoại đang chạy animation `zoom-in-95`, khoảng cách đo được chỉ bằng 95%. Reviewer dựng lại trên Chromium: với 100 đề, mục 81 và 100 nằm ngoài khung nhìn. Sửa đúng: list `relative` và `scrollTop = row.offsetTop - list.clientHeight / 2`, vì `offsetTop` không chịu transform.
- Đo vị trí khi đang có animation mở đầu là không đáng tin. Hoặc đợi animation xong, hoặc dùng offset layout.
- Chạy `test:xlsx-update` và `verify:dictation-fn` song song trên cùng DB local làm chúng fail (chúng đếm trạng thái toàn cục). Chạy một mình thì pass. Các suite này phải chạy tuần tự.

## Kiểm

- `test:class-results` 75/75 (sau khi reviewer yêu cầu thêm ca), `test:assignments` 89/89, `tsc -b`, `build` đạt. Lượt chạy đủ bộ cuối cùng: 92/93 lệnh đạt; lệnh còn lại là `verify:vocab-books-fn` (xem mục dưới), chạy lại thì đạt.

## Còn lại

- `verify:vocab-books-fn` timeout kết nối trong 2 trên 12 lần chạy local. Log runtime có 2 dòng `user body write aborted`. Giả thuyết: function từ chối role trước khi đọc file upload, nên client đang ghi body thì bị cắt. Chưa tái hiện riêng, chưa sửa.
- "Hoạt động cuối" ở trang học viên chỉ tính lượt đã nộp, nên có thể khác "Học gần nhất" trong bảng Tiến độ. Chưa chốt định nghĩa chung.
- Ở 1280 px cột Trạng thái của bảng Tiến độ phải cuộn ngang mới thấy.
- Lint còn 6 warning, trong đó 2 ở `progress-cells.tsx`. Chưa đối chiếu với main.
- `verify:all:remote` chưa chạy. Khi deploy: `db push` trước, rồi Vercel. Lên Vercel trước thì bảng Tiến độ và đặt mục tiêu hỏng (đã ghi trong `docs/deployment.md`).
- Việc tiếp theo: review và merge PR, rồi deploy theo runbook. Đợt 3 chưa bắt đầu.
