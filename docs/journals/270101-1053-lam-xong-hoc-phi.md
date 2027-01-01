# Làm xong học phí theo lớp và theo học viên

2027-01-01 · [Kế hoạch](../../plans/270101-0625-hoc-phi-lop-va-hoc-vien/plan.md) · PR #28, chưa merge, chưa deploy

Cả ba đợt đã xong: dữ liệu và RPC; tab "Học phí" trong lớp; trang "Học phí" chung kèm hai file Excel.

## Bài học

- **Bảng chỉ có khoá chính là cặp hai khoá ngoại** bị PostgREST coi là bảng nối, làm hỏng `students(count)` của lớp.
  `class_tuition_overrides` vì vậy có `id` riêng và unique trên cặp `(class_id, student_id)`.
- **Hộp thoại đang mở không được phụ thuộc vào danh sách vừa tải lại.** Học viên rời lớp giữa chừng làm hộp "Ghi đóng"
  tự đóng. Giờ giữ lại học viên lúc mở hộp.
- **Dữ liệu test thiếu hàng `students` cho giáo viên** thì giáo viên đó là tài khoản mồ côi, không hiện trong bộ lọc.
  Script trình duyệt báo lỗi lọc vì lý do này, không phải do app.
- Chạy song song nhiều lệnh `verify:*` gây lỗi giả ở hai lệnh nặng; chạy lại tuần tự thì qua.

## Còn mở

- Em đã đóng tiền khi lớp chưa đặt học phí: dòng ghi "Chưa đặt" nhưng tiền được cộng vào "Đóng thừa". Chờ quyết định.
- Chưa thử Safari, máy thật, production.
