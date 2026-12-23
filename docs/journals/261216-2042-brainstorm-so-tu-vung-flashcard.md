# Brainstorm + plan: sổ từ vựng và flashcard FSRS

**Ngày**: 2026-12-16 20:42
**Trạng thái**: Đã chốt thiết kế, plan 3 phase sẵn sàng; chưa code dòng nào

## Chuyện gì đã xảy ra

User chưa có hướng nâng cấp, nhờ xem cả dự án rồi đề xuất. Đọc docs/handoff/brainstorm cũ + cấu trúc code:
tính năng đã vượt xa nội dung — 70 đề mới chỉ có PDF scan + CD, ~210–420 giờ gõ tay, vài học viên đang dùng
thử. Đề xuất đầu tiên là CLI AI-extract PDF → Excel (nối brainstorm 2026-08 đang tạm dừng). **User bỏ qua**, chọn
sổ từ vựng + flashcard.

## Quyết định then chốt

- Lõi giá trị là bôi đen từ ngay trong câu TOEIC/transcript ở màn XEM LẠI → lưu kèm 1 câu ngữ cảnh. Chỉ gõ tay
  thì chỉ là Anki kém hơn — nói thẳng điều này với user trước khi chốt.
- FSRS-6 qua `ts-fsrs@6.0.1` (pin cứng — v6 mới ra vài ngày), chạy PHÍA SERVER trong Edge Function; client chỉ
  gửi rating, server trả 4 khoảng ôn cho nhãn nút.
- Bộ từ do học viên tự tạo, mỗi từ đúng 1 bộ; trần 1000 thẻ + 50 bộ mỗi em (trigger khoá hàng `students`).
- Cùng chủ thẻ/bộ được ép ở DB bằng FK ghép `(deck_id, student_id)` với `ON DELETE SET NULL (deck_id)` — thiếu
  danh sách cột thì xoá bộ sẽ null luôn `student_id` và vỡ.
- AI gợi ý nghĩa (Gemini free) HOÃN: free tier ~500 req/ngày (số bên thứ ba), Google được dùng dữ liệu + người
  đọc. Làm lại nếu tỉ lệ thẻ trống nghĩa cao.

## Bẫy phát hiện lúc lập plan

- `ReviewGroupCard`/`DictationResultView` được trang GV dùng lại → bôi đen chỉ bật qua provider trong
  `PracticeShell`, không thì GV (không có `identityToken`) thấy nút "Lưu từ".
- Hai màn xem lại nằm trong Radix Sheet modal → thanh "Lưu từ" ở body không bấm được và bấm vào là đóng sheet;
  phải portal vào `[role="dialog"]` gần nhất.
- Lưu từ ở `/history/:id` cần `examId`/`groupId` mà payload hiện chưa trả → đợt deploy phải gồm thêm 4 function
  cũ, không chỉ `vocab` + `student-home`.

## Việc tiếp

Thứ tự đã thống nhất: deploy dồn backlog B2 (PR #5–#9) trên máy cá nhân trước, ổn định rồi mới làm/deploy plan
này một đợt. Thử bôi đen trên iPhone + Android thật ở cuối phase 02 (user cầm máy).
