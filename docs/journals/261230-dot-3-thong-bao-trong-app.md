# Đợt 3: Thông báo trong app

Ngày 2026-12-30. Kế hoạch: `plans/261229-2146-quan-ly-lop-hoc-va-thong-bao/phase-03-thong-bao.md`.
Trạng thái: đã xong code và review, chưa merge, chưa deploy. Đợt 4 (phân tích học tập) chưa bắt đầu.

## Đã làm

- Chuông thông báo ở đầu trang, cho cả ba role. Học viên nhận `assigned`, `due_changed`, `due_soon`. GV của lớp nhận `submitted`, `closed`.
- `notification_scan()` chạy qua pg_cron mỗi 5 phút.
- Tên đề, tên lớp, hạn không sao chép vào dòng thông báo mà đọc lúc xem.
- Một hàm nội bộ `visible_notifications()` quyết định ai còn thấy dòng nào. Danh sách và số chưa đọc dùng chung hàm này.
- Chuông nằm trong khung dùng chung với học viên nên dùng React state, không TanStack Query. Bấm thông báo bài đề thi đi tới trang đề, không tới `/do`, vì mở `/do` là bắt đầu đồng hồ 120 phút.

## Quyết định

- Thông báo không lưu tên, lớp, hạn: đổi tên đề hay hạn thì người xem thấy ngay giá trị mới.
- Hai quy tắc "bài sổ từ đã xong" (tính theo tập và `assignment_outcome`) phải đổi cùng lúc. Đã ghi vào CLAUDE.md.

## Bài học

- Review lượt đầu chấm 8/10. Hai lỗi chính, độc lập nhau: `due_soon` vẫn báo "chưa làm xong" dù học viên đã làm xong; và scan chậm vì gọi `assignment_outcome` cho từng cặp (học viên, bài), mất 1,5 s với 1 lớp, 30 học viên, 60 bài sổ từ cũ.
- Sửa phần chậm: tính theo tập hợp thay vì từng cặp. Đo tại máy: 27 ms (reviewer đo 61 ms). Đối chiếu 3.660 cặp ngẫu nhiên với `assignment_outcome`: 0 chênh lệch.
- Sáu lỗi nhỏ khác cũng đã sửa.
- Review lại đạt 9/10 và SEALED. Còn sót một lỗi nhỏ: nút "đọc tất cả" làm danh sách co còn 20 dòng. Đã sửa.
- Hai quy tắc "xong" phải khớp nhau. Lần sau đổi một chỗ thì đổi cả chỗ kia trong cùng commit, đừng để hai chỗ lệch.
- Runner kiểm thử trước đây chỉ giữ một dòng tóm tắt nên không đọc được lỗi đầu tiên. Nay giữ đủ log.

## Kiểm

- SQL 61/61. Browser 30/30. `verify:all` 95 lệnh.
- `verify:vocab-books-fn` timeout một lần khi chạy song song, ngay sau một dòng 401. Chạy riêng thì 3/3 đạt.
- `verify:role-matrix` cũng dừng một lần sau một dòng 401 ở lượt chạy trước. Không giữ được log.
- Nguyên nhân chưa chứng minh. Nghi ngờ edge runtime local. Đợt này không sửa Edge Function nào.

## Còn lại

- Chưa merge, chưa deploy. Khi deploy: `db push` trước, rồi Vercel, theo `docs/deployment.md`.
- Đợt 4 (phân tích học tập) chờ xác nhận bắt đầu.
