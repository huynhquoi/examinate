# Brainstorm: AI extract đề từ PDF scan (Piece B) — TẠM DỪNG, chưa chốt

Nối tiếp [biên bản Piece A](brainstorm-260807-2103-pdf-page-cutter-teacher-tool.md). Piece B: đọc PDF
sách scan bằng AI (Gemini) → JSON đề → điền vào template Excel có sẵn → GV soát → nhập đề như bình
thường. **Chưa chốt kiến trúc chạy nền — GV xin dừng lại suy nghĩ thêm, có thể tự prompt Claude lấy
JSON/sheet thủ công thay vì xây tính năng trong app.** Ghi lại đây để không phải làm lại phần nghiên
cứu khi quay lại.

## Đã chốt (giữ nguyên khi quay lại bàn tiếp)

1. **Input = 2 file PDF đã cắt theo đề** (1 file Listening, 1 file Reading), dùng công cụ cắt PDF
   (Piece A) để tách trước từ sách gốc — không đưa cả cuốn sách vào AI extract.
2. **Ảnh (Part 1/6/7) và audio — GV tự chuẩn bị, ngoài phạm vi AI.** AI không tự crop ảnh, không tự
   cắt audio. Hai cột `image_file`/`audio_file` AI luôn để trống.
3. **Không bỏ Excel.** AI → JSON → đổ vào ĐÚNG bộ sinh template đang có
   (`scripts/lib/exam-import/build-template-workbook.ts`) để ra file `.xlsx` đã điền sẵn (ô AI không
   chắc thì để trống, đúng luật cũ) → GV mở file đó soát/sửa như đề gõ tay → nộp qua **đúng luồng nhập
   đề hiện tại, không đổi gì**. Lý do: JSON thô không ai sửa tay được; xây UI review mới từ đầu tốn
   công hơn tái dùng cái đã có + đã test (26 case, `assertHeader`, validator).
4. **Đã kiểm TRỰC TIẾP 2 file PDF thật của GV** (`~/Downloads/TEST 1 LC (1).pdf` 13 trang,
   `TEST 1 RC (1).pdf` 29 trang) bằng PyMuPDF: **cả 2 file là scan 100%, `text_len = 0` mọi trang**,
   mỗi trang là 1 ảnh JPEG full trang (~966×1328 tới 3221×4428px). **Kết luận: không có lớp chữ nào để
   một thư viện "đọc text" lấy ra — hướng "trích text bằng thuật toán trước rồi gửi Gemini" không khả
   thi với đúng file GV đang có.**
5. **Chọn: gửi ảnh trang thẳng cho Gemini đọc**, bỏ ý định OCR riêng trước. Lý do: ít bước hơn, không
   cộng dồn lỗi qua 2 lượt đọc (OCR sai → Gemini đọc lại cái đã sai).
6. **Chi phí KHÔNG phải rào cản** — tính bằng số thật (giá Gemini 2.5 Flash-Lite, 8/2026:
   $0.10/1M token input gồm ảnh, $0.40/1M token output; ảnh tính theo tile 768×768 = 258 token/tile):

   | Số trang/đề | Chi phí ước tính |
   |---|---|
   | 42 (đúng 2 file GV có) | ~$0.02 |
   | 100 | ~$0.05 |
   | 200 | ~$0.10 |

   Quy mô 1 GV, nhập đề vài chục lần/đời dự án — vài nghìn đồng/đề không đáng chặn thiết kế.
7. **Rủi ro thật là TỐC ĐỘ, không phải tiền.** Free tier Gemini giới hạn request/phút → 200 trang xử
   lý tuần tự có thể mất 15-20 phút. Cần chạy nền + chịu được gián đoạn (đóng tab, mất mạng).

## Rủi ro kỹ thuật quan trọng nhất — CHƯA có giải pháp, phải nhớ khi thiết kế tiếp

**Cột `answer_check` hiện không có gì bắt buộc nó "độc lập" khỏi `answer`** — validator chỉ so sánh 2
giá trị bằng nhau (`validate-question-rows.ts`), tin rằng GV tự tay gõ 2 lần thật. Đây là **an toàn
DUY NHẤT** chống lỗi sai đáp án trong toàn hệ thống (không có DB constraint nào bắt được "B thay vì
C"). Nếu AI điền cả 2 cột từ CÙNG một lần đọc trang đáp án, validator vẫn xanh (2 cột tự nhất quán)
nhưng an toàn đó **bị vô hiệu hoá âm thầm**. Bắt buộc: `answer` và `answer_check` phải ra từ **2 lượt
gọi Gemini riêng biệt** trên trang đáp án cuối sách (khác prompt/lần chạy), không phải 1 lượt điền 2
chỗ. Chưa thiết kế chi tiết prompt/luồng cho việc này.

## Đường chạy nền — 2 hướng đã nêu, CHƯA CHỌN

Edge Function có trần thời gian chạy (~150s free tier) — không thể "upload rồi để nó tự chạy 15-20
phút trong 1 lời gọi".

**Hướng A — job queue + cron (đầy đủ, bền hơn):**
- Client render từng trang ra ảnh bằng `pdfjs-dist` (hợp lý ở ĐÂY, khác Piece A không cần nó) → upload
  ảnh (không phải PDF gốc) lên bucket private tạm
- Bảng job mới (status, cursor trang, kết quả từng trang) — **schema mới đầu tiên của Piece B**
- Cron quét job đang chạy, xử lý vài trang mỗi tick (né trần Edge Function + tự nhiên né rate-limit
  Gemini)
- Xoá ảnh ngay sau khi dùng xong + cron dọn job bị bỏ dở (tab đóng giữa đường)
- GV upload xong đóng tab được, quay lại xem kết quả sau

**Hướng B — client tự lặp, không schema/cron mới (nhẹ hơn):**
- Client gọi Edge Function từng trang một (function không biết gì về "job", chỉ nhận 1 ảnh trả 1 JSON)
- Tiến độ + kết quả từng phần lưu `localStorage` (đúng khuôn trang thi đang làm)
- GV phải mở lại ĐÚNG tab/máy đó để resume — không "bỏ đấy, quay lại từ máy khác" được như hướng A

Chưa chọn hướng nào. Đây là điểm cần quyết TRƯỚC khi viết plan, không phải chi tiết implementation.

## Đường thay thế GV đang cân nhắc — không xây gì trong app

GV có thể tự prompt một cuộc chat Claude riêng (dán ảnh/nội dung trang, xin JSON hoặc sheet) — bỏ qua
hoàn toàn việc xây tính năng tự động trong app. Nếu chọn đường này: **JSON/sheet tự tạo vẫn nên khớp
đúng hình dạng cột đã có** (`GROUPS_HEADER`/`QUESTIONS_HEADER` ở
`scripts/lib/exam-import/parse-workbook.ts:38-47` — xem quyết định #3) để còn nộp qua đúng luồng nhập
đề hiện tại, không cần đổi importer. Không cần AI extract "tự động trong app" thì mọi phần backend ở
mục trên (job/cron/bucket) đều KHÔNG cần xây — đây là lý do chính đáng để hoãn toàn bộ phần đó, không
chỉ là trì hoãn quyết định.

## Việc tiếp theo

Không có — dừng theo yêu cầu GV. Khi quay lại: đọc phần "Đã chốt" trước, không hỏi lại; quyết hướng
chạy nền (A hay B) là câu hỏi mở đầu tiên; thiết kế 2-lượt-độc-lập cho `answer_check` là câu hỏi mở
thứ hai. Nếu GV chọn đường "tự prompt Claude" thì bỏ qua toàn bộ brainstorm này, không cần quay lại.

## Câu hỏi chưa giải quyết

1. Hướng A (job+cron) hay B (client-loop+localStorage)?
2. Prompt/luồng cụ thể cho 2 lượt đọc đáp án độc lập — chưa thiết kế.
3. GV còn cân nhắc bỏ hẳn đường AI-extract-trong-app, tự prompt Claude riêng — nếu chọn vậy, mọi mục
   trên đều không cần làm.
