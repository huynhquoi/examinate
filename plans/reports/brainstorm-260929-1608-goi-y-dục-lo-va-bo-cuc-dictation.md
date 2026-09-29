# Brainstorm — gợi ý mẫu đục lỗ + bố cục trang luyện nghe điền từ

**Ngày:** 2026-09-29 · **Nhánh:** làm thẳng trên `main` (GV yêu cầu) · **Phạm vi:** frontend + lib dùng chung, không migration

## Yêu cầu
1. Ô "Mẫu đục lỗ" ở trang sửa đề tự điền sẵn — GV chỉ sửa dấu `[ ]`. Kèm điều kiện: ưu tiên đục danh/động từ, KHÔNG đục tên riêng, đại từ/sở hữu (he, she, it, they, their…). Làm được thì làm, không thì bỏ cả yêu cầu.
2. Trang `/dictation/:examId/:groupId`: ảnh full-width quá to. Có ảnh → 2 cột 1-1 (ô điền trái, ảnh phải); không ảnh → full-width.

## Phương án đã cân nhắc (yêu cầu 1)
| Phương án | Kết luận |
|---|---|
| A. Ô hiện sẵn bản tự đục khi `dictation_template` NULL, không ghi DB | **Chọn** — cùng `resolveMarkedText` + seed với server nên đúng bản HS thấy; không migration |
| B. Nút "Tự đục gợi ý" | Loại — GV vẫn phải tự bấm từng đoạn |
| C. Backfill DB | Loại — cần migration remote, mọi đoạn thành "teacher", hết tự theo transcript |
| POS tagger (compromise…) cho "danh/động từ" | Loại — phải chạy cả Deno + Vite, nặng, vẫn sai ~10% |

## Thiết kế chốt
- Hư từ loại bằng danh sách `src/lib/dictation/dictation-function-words.ts` (đại từ/sở hữu/phản thân, mạo từ/lượng từ, giới từ, liên từ, trợ động từ/khuyết thiếu, từ để hỏi, trạng từ chức năng). Dạng rút gọn xét nửa trước dấu nháy.
- Từ viết hoa chữ đầu KHÔNG đục → tên riêng, thứ/tháng, tag giọng đọc, từ đầu câu (thường là chủ ngữ).
- `-ly` xếp ưu tiên thấp: chỉ đục khi câu không còn từ khác.
- Trang GV: nút "Chép từ transcript" → "Về gợi ý tự động" (đặt lại NULL). Sửa lại y hệt gợi ý → coi như NULL.
- Bố cục: audio full-width trên; có ảnh → `md:grid-cols-2`, ảnh sticky; mobile xếp dọc, ảnh trên.

## Rủi ro / cần theo dõi
- Đổi thuật toán → bộ ô tự đục của MỌI đoạn chưa đánh dấu đổi theo. Lịch sử an toàn (snapshot `marked_text`). HS đang làm dở lúc deploy có thể nộp lệch số ô → nộp lại.
- PHẢI deploy `dictation-start` + `dictation-submit` (Edge Function) TRƯỚC frontend, không thì gợi ý ở trang GV (thuật toán mới) lệch bản HS thấy (thuật toán cũ).
- Tính từ vẫn có thể bị đục (không có POS). Chủ ngữ là danh từ giữa câu vẫn có thể bị đục.

## Kiểm chứng
- `verify:dictation-blanks` thêm ca: không đại từ/sở hữu, không từ viết hoa, không dạng rút gọn, ưu tiên không `-ly`. `tsc`, eslint, `verify:offline` xanh.
- Chưa chạy `verify:dictation-submit` (Supabase local tắt) và chưa bấm thử trên trình duyệt.
