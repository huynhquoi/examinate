# Brainstorm: Công cụ cắt trang PDF cho GV (client-side)

## Đề bài

GV cần cắt một khoảng trang từ file PDF (sách scan) và tải xuống ngay trên trình duyệt —
không upload lên server/DB. Đây là bước dọn đường: sau khi công cụ này chạy ổn, GV muốn làm
tiếp tính năng đưa nội dung PDF qua Gemini API để tự sinh JSON đề, rồi từ JSON đó tạo sheet
Excel mẫu, giúp nhập đề nhanh hơn.

→ Tách 2 việc, làm nối tiếp: **(A) cắt PDF** (plan này) → **(B) AI extract qua Gemini**
(consultation riêng, sau khi A chạy ổn).

## Vì sao client-side hợp lý ở đây

Đề nguồn là sách in có bản quyền (CLAUDE.md §12) — nguyên tắc xuyên suốt dự án là nội dung đề
càng ít chạm server càng tốt. Repo đã có tiền lệ đúng kiểu này:
[tape-cutter-panel.tsx](../../src/features/teacher/import/components/tape-cutter-panel.tsx) cắt
audio 45 phút thành 54 file hoàn toàn trong RAM tab, không có gì lên bucket trước khi GV bấm
đồng ý. Cắt PDF theo trang dùng đúng tinh thần đó với `pdf-lib`.

## Các hướng đã xét (Piece A)

| Hướng | Ưu | Nhược |
|---|---|---|
| **Chỉ nhập số trang (khuyến nghị)** | Nhanh, ít code, không thêm bundle | GV phải tự dò đúng số trang PDF bằng trình xem PDF có sẵn trên máy trước |
| Thêm khung xem trước trang (`pdfjs-dist`) | Tránh lệch trang do bìa/mục lục làm số trang PDF khác số trang in | Thêm ~vài trăm KB bundle, thêm state/component, chỉ dùng cho việc làm 1 lần/đề |

**Chọn:** chỉ nhập số trang. OS đã có trình xem PDF, xây lại là làm trùng — vi phạm YAGNI. Thêm
khung xem trước sau nếu thực tế hay bị cắt lệch.

## Thiết kế đã chốt

- **Route:** `/teacher/tools/pdf-cutter`, trong `RequireAuth` như mọi route `/teacher` khác.
  Thêm mục nav "Công cụ" trong `TeacherShell`. Chưa làm trang hub liệt kê công cụ (chỉ có 1 công
  cụ, làm hub khi Piece B xong).
- **Luồng:** chọn file (`accept=".pdf,application/pdf"`) → chặn ngay nếu `file.size > 500MB` →
  `pdf-lib` `PDFDocument.load` → hiện tổng số trang → 2 ô số "Từ trang/Đến trang"
  (validate `1 ≤ start ≤ end ≤ N`) → bấm cắt → `copyPages` + `save()` → Blob → `<a download>`.
- **Một khoảng mỗi lần** (không cắt nhiều khoảng cùng lúc — theo yêu cầu).
- **Không Web Worker ở bản đầu.** `pdf-lib` là code đồng bộ (Promise chỉ bọc quanh, không có I/O
  thật) — file lớn có thể đứng hình tab vài giây tới vài chục giây. Chấp nhận ở bản đầu, chỉ hiện
  cảnh báo "File lớn, giữ tab mở". Đẩy qua Worker sau nếu test thực tế thấy quá chậm.

## Rủi ro cần theo dõi

- File sát ngưỡng 500MB có thể đẩy bộ nhớ tab lên hơn 1GB (buffer gốc + cấu trúc parse + buffer
  xuất cùng tồn tại) — không chặn được từ code, chỉ có thể catch lỗi và báo GV thử khoảng nhỏ hơn.
- Số trang PDF có thể lệch số trang in (bìa, mục lục) — chấp nhận rủi ro, GV tự đối chiếu bằng
  trình xem PDF ngoài trước khi nhập số.

## Đo thành công

- Cắt được 1 khoảng trang từ file PDF thật (sách scan), tải xuống đúng nội dung, đúng số trang.
- File > 500MB bị chặn với thông báo rõ, không crash tab.
- Không có request nào rời trình duyệt trong toàn luồng (verify bằng Network tab: 0 request khi
  chọn file/cắt/tải xuống).

## Việc tiếp theo

- Piece A → `/tkm:create-plan` ngay (yêu cầu của GV).
- Piece B (AI extract qua Gemini) — **2 điểm kiến trúc cần biết trước khi thiết kế**, chưa quyết
  ở phiên này:
  1. Key Gemini không thể nằm frontend → cần Edge Function proxy (giống nguyên tắc `service_role`
     ở NEVER #7) → nội dung trang sách sẽ đi qua server của mình, không còn "chỉ client".
  2. Nội dung có bản quyền sẽ đi tiếp qua Gemini (bên thứ ba) — vượt ngoài mọi NEVER hiện có
     trong CLAUDE.md (các NEVER đó chỉ nói DB/bucket/Git của chính mình). Cần quyết định có ý
     thức, không nên trôi vào lặng lẽ.
  - Điểm tốt: JSON Gemini trả về vẫn phải qua đúng validator Excel đã có ở §5 — AI chỉ tăng tốc
    gõ đề, không tắt cổng kiểm tra nào.

## Câu hỏi chưa chốt

- (Không có — Piece A đã chốt đủ để lên plan. Piece B để dành consultation riêng.)
