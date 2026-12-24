# Cập nhật nội dung đề từ Excel: ghi đè giải thích mà không xoá đề, đã merge, chưa deploy

**Ngày**: 2026-12-24 09:58
**Trạng thái**: Merge PR #11 vào `main` (719d860), chưa deploy

## Chuyện gì đã xảy ra

Đề đã có học viên làm thì không được xoá rồi nhập lại, vì sẽ mất toàn bộ lượt làm và đáp án đã nộp. Nhu cầu thật là
thay giải thích và nội dung câu cho đề đã nhập. Đã làm xong luồng "Cập nhật từ Excel" trên trang sửa đề
(`edit-exam?action=xlsx-preview|xlsx-apply`). Cùng mẫu, cùng parser, cùng validator với nhập đề (bỏ qua cột media).
Reviewer chấm 8, sau hai vòng sửa lên 9, không có critical.

## Quyết định

- **Cấu trúc phải khớp đúng.** Câu theo `question_no`, nhóm theo `(part, order)`. Lệch là từ chối kèm số dòng Excel.
  Không cho thêm, xoá câu hay đổi chia nhóm, vì FK sang `practice_answers` và `dictation_attempts` dựa vào đó.
- **Chặn file nhầm đề.** Mọi đề ETS cùng cấu trúc, nên kiểm cấu trúc không bắt được file của đề khác. Thêm guard:
  nếu hơn 10% ô tiếng Anh khác đề hiện tại thì chặn cứng (422 `wrong_file`), chặn ở server chứ không chỉ ở UI.
- **Xem trước rồi mới ghi.** Server tính diff và `diffHash` (SHA-256 trên examId, các dòng sẽ ghi và giá trị DB hiện tại).
  Apply tính lại hash từ file gửi lên; lệch thì 409 `stale_preview`.
- **Ghi trong một transaction** qua RPC `apply_exam_content_update`, chỉ `service_role`. Không đụng audio, ảnh,
  `dictation_template`, cấu trúc, và không chấm lại lượt cũ.

## Bẫy đã gặp

- **TOCTOU giữa xem trước và ghi.** Hash chỉ chứng minh DB khớp preview tại thời điểm load. Một lần lưu nhóm từ tab
  thứ hai có thể bị ghi đè âm thầm trong khoảng vài ms. Sửa: truyền giá trị cũ xuống RPC, `UPDATE ... WHERE
  (cols) IS NOT DISTINCT FROM (old_cols)`. Nếu số dòng khớp ít hơn, raise `XLSX_TARGET_MISMATCH` (22023), map
  ra 409, transaction rollback hết, không dòng nào bị ghi.
- **Ngõ cụt sau 409.** Preview bị xoá nhưng file vẫn giữ, input không đổi key, nên chọn lại đúng file đó không
  kích hoạt `onChange`. Sửa: remount input khi có lỗi, hiện nút "Xem trước lại".
- **Body đọc trước khi có trần.** `req.clone().formData()` buffer cả multipart trước khi kiểm 5 MB.

## Khoảnh khắc đáng nhớ

Muốn chặn sớm bằng `Content-Length` (trả 413 trước khi đọc body). Không test được ở local: edge runtime local buffer
đủ phần body khai báo trước khi gọi handler, nên request khai `Content-Length` giả không bao giờ tới code kiểm tra.
Đã gỡ test thử, ghi vào báo cáo là **skipped**. Trần 5 MB trong `readUpload` vẫn là chốt thật. Với upload chunked
(không có Content-Length), body vẫn bị buffer hết trước khi chạm trần. Chấp nhận vì edge platform có giới hạn body,
nhưng đây là khoảng hở đã biết, không phải đã đóng.

## Lesson

- Một lớp phòng thủ không test được ở local thì đừng ghi là "đã kiểm". Ghi rõ là skipped, và nêu môi trường cần để
  test (ở đây là deploy thật với file khai báo sai).
- Preview rồi apply luôn cần một ràng buộc ở tầng ghi (`IS NOT DISTINCT FROM`), không chỉ hash ở tầng đọc.

## Kết quả

- Tester (local stack): `verify:all` xanh 1977 PASS, 0 FAIL, không flake khi chạy lại. Đề 200 câu: 103 giải thích đổi,
  0 đổi câu hỏi, đáp án, transcript; lượt đã nộp giữ nguyên điểm; ghi đè 0.31 giây.
- UI: 17/17 PASS (Puppeteer), gồm khoá panel khi nhóm đang sửa dở và ô tick xác nhận khi đổi đáp án.

## Việc tiếp theo

1. **Deploy** theo `docs/deployment.md`, từ máy cá nhân: `db push` trước, rồi `edit-exam` và `import-exam`, cuối cùng
   frontend. Người chạy: chủ repo. Hạn: chưa đặt.
2. Sau deploy: thử một file gửi sai đề và một file > 5 MB trên remote, xác nhận 422 `wrong_file` và 413 `too_large`.
   Đây là việc test local không làm được.
3. Mở ticket cho ba điểm reviewer ghi nhận: guard không bắt file chỉ đổi đáp án (phụ thuộc ô tick xác nhận); nên đếm
   số thay đổi đáp án để yêu cầu xác nhận khi vượt ngưỡng; re-export `excerpt, hashUpdatePlan` thừa, nên bỏ.
4. Câu hỏi còn mở: ngưỡng bao nhiêu đáp án đổi thì buộc gõ xác nhận thay vì chỉ tick? Chưa có số liệu, cần GV dùng thật.
