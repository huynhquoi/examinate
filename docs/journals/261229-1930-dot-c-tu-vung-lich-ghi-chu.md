# Đợt C: từ vựng, lịch hoạt động, ghi chú học viên

Ngày 2026-12-29. Kế hoạch: `plans/261229-1545-nguoi-dung-va-chi-tiet-hoc-vien/plan.md`, phase 3.

## Đã làm

- Tab Từ vựng: tổng thẻ, đến hạn, đang học, đã nhớ, lịch ôn 7 ngày tới. Chỉ có số đếm, không có chữ hay nghĩa của thẻ.
- Lịch 12 tuần và chuỗi ngày ở tab Tổng quan: đếm số việc mỗi ngày, không có kết quả.
- Ghi chú về học viên ở tab Hồ sơ: admin và giáo viên của lớp cùng đọc, mỗi người chỉ sửa, xoá của mình.
- Function `vocab` ghi thêm mức chấm vào nhật ký ôn từ.

## Quyết định

- Lượt ôn cũ để mức chấm là NULL, không đoán lại. Khi chưa đủ 20 lượt có mức, tab ghi "Chưa đủ dữ liệu".
- Client ghi thẳng bảng `student_notes` qua RLS, vì đây là chữ của người viết, không có nội dung đề.
- Quyền đọc dùng lại `can_view_student()`. Em chuyển lớp thì giáo viên cũ mất quyền ngay.

## Bài học

- Nút bị vô hiệu hoặc biến mất sau khi bấm làm mất tiêu điểm bàn phím. Phải chuyển tiêu điểm tới chỗ còn tồn tại.
- Hai test cùng `ALTER TABLE vocab_cards` chạy song song thì deadlock. Hai test này phải chạy lần lượt.
- `verify:edit-exam` gặp HTTP 504 một lần trong bộ đầy đủ, chạy lại đều đạt. Chưa rõ nguyên nhân.

## Còn lại

- Chưa deploy. Migration `20270109090000` phải lên trước function `vocab`, rồi mới tới Vercel.
- Ghi chú chỉ người viết xoá được, kể cả khi người đó không còn dạy em.
- Chưa có test cho ranh giới 19 và 20 lượt có mức.
