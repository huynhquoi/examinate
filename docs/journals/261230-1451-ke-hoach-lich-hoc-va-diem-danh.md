# Kế hoạch lịch học và điểm danh

Ngày: 2026-12-30. Chỉ có thiết kế và [kế hoạch](../../plans/261230-1451-lich-hoc-va-diem-danh/plan.md), chưa viết code.

## Đã quyết định

- Phần này chỉ để giáo viên theo dõi lớp, tách hẳn khỏi bài giao. Học viên không thấy gì trong app.
- Giáo viên nhập số buổi dự kiến, server tính ngày kết thúc. Nhờ vậy buổi học sinh hết một lần, bỏ được job định kỳ ở thiết kế đầu.
- Buổi huỷ được bù một buổi ở cuối, buổi thêm tính vào tổng. Đây là giả định của người lập kế hoạch, chủ dự án chưa xác nhận.
- Xem trước và lưu dùng chung một hàm SQL, để ngày kết thúc trên form không lệch với kết quả.

## Bài học

- Hỏi sớm độ dài thật của một khoá. Con số 36–40 buổi làm thiết kế gọn hơn hẳn.
- Buổi đã dời phải tiếp tục chiếm ngày gốc, nếu không lần sinh lại sau sẽ tạo thêm một buổi ở đó.
