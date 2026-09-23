# Brainstorm — Chuyển app từ "thi thử" sang "luyện tập"

Ngày: 2026-09-23 · Người chốt: chủ dự án (GV) · Trạng thái: ĐÃ CHỐT, chờ plan

## Bài toán

App không còn dùng để tổ chức thi. Mục đích mới: học viên (vẫn định danh bằng họ tên trong roster)
tự luyện tập + dictation trên kho đề; GV quản lý đề bằng tag và theo dõi từng học viên.
Bản vá `practice-hub` (row cap 1000, commit `5546ed7`, chưa deploy function) lên cùng đợt này.

## Quyết định đã chốt

### Kiến trúc
- **A1 — Xoá hẳn chế độ thi, kể cả dữ liệu.** Đa phần dữ liệu test, không cần dump.
  Gỡ: `/t/:token`, `/j/:slug`, 8 Edge Function thi (`join-exam`, `start-attempt`, `start-listening`,
  `sync-answers`, `submit-attempt`, `report-stall`, `get-result`, `dev-skip-listening`), action
  `edit-exam?regrade`, cron `auto-grade-expired-attempts`, bảng `exam_links`/`exam_attempts`/
  `attempt_answers`, hàm SQL `join_exam_link`/`attempt_deadlines`/`grade_attempt`/
  `grade_expired_attempts`/`add_stall_credit`/`exam_question_stats`/`remap_scaled_scores`,
  trigger `protect_submitted_attempt` (phải drop TRƯỚC khi drop bảng), trang GV Lượt thi/Kết quả thi,
  link lớp, các `verify:*` tương ứng. GIỮ: `score_conversion`, `result/components/*` (practice dùng
  lại), `use-sequential-audio`, `question-group`, `answer-options`.
- **A2 — Một cờ `is_disabled` (default `false`)** thay `is_published` + `practice_enabled`.
  Tạo đề xong là học viên thấy ngay; GV bật `is_disabled` để ẩn. Bỏ khoá "đề đang mở không sửa được"
  (`EDIT_PUBLISHED`, `PublishedLockBanner`). Lịch sử cũ không đổi điểm (is_correct ghi lúc nộp).
- **A3 — Đáp án/transcript xem tự do.** Trang đề có tab "Đáp án/transcript" cho học viên đã định danh
  xem bất cứ lúc nào. NEVER #1/#2/#3/#4 và gate §8 không còn lý do tồn tại → CLAUDE.md viết lại.
  (Rủi ro bản quyền §12 vẫn chấp nhận được vì hệ thống vẫn đóng: roster + noindex.)
- **A4 — Định danh giữ nguyên:** nhập họ tên khớp roster → `identityToken` (không tài khoản HS).

### Luyện tập
- **B1/B2 — Full đề: đếm ngược cứng 120 phút, KHÔNG cho chọn**, hết giờ tự nộp. Nghe vẫn phát theo
  audio và tiêu vào 120 phút chung; Đọc nhận phần còn lại.
- **Luyện theo part:** giữ preset Không giới hạn / 15 / 30 / 45 / 60 (mặc định Không giới hạn);
  part Nghe chạy theo độ dài audio như hiện tại.
- **Đo thời gian làm bài** (hiện không có): thêm cột thời lượng; sửa việc `started_at` bị reset khi
  resume (`practice_start_attempt … do update set started_at = now()`).
- **B3 — Trang kết quả (ảnh 1+2), không có "làm lại câu sai":** thẻ tổng (kết quả x/y, độ chính xác,
  thời gian) + 3 thẻ Đúng/Sai/Bỏ qua; "Phân tích chi tiết" theo **Part** (không có loại câu hỏi —
  dữ liệu không có); lưới đáp án từng câu kèm [Chi tiết] (giải thích). Bỏ qua ≠ sai (hiện đang gộp).
- **B4 — Bỏ** số "người đã luyện tập đề này".
- **Trang đề (ảnh 3), theo design hiện tại, bỏ Thảo luận:** tag, tiêu đề, thông tin (thời gian,
  số part, số câu), tab Thông tin đề / Đáp án-transcript, bảng "Kết quả làm bài của bạn" (CHỈ lượt
  luyện tập: ngày, badge part, kết quả, thời gian, Xem chi tiết), tab Luyện tập / Làm full test.

### Dictation
- **C1 — Đơn vị = một group Listening** (Part 1/2: 1 câu; Part 3/4: cả đoạn hội thoại).
- **C2 — GV đánh dấu từ đục bằng `[từ]`** trong trang sửa đề; group chưa đánh dấu → tự đục,
  **cố định** (deterministic, không random mỗi lần mở). Chấm không phân biệt hoa/thường, bỏ dấu câu.
- **C3/4 — Nghe lại tuỳ ý, KHÔNG có nút kiểm tra; bấm Nộp bài mới hiện đáp án + đúng/sai, nộp là lưu**
  một lượt (group, đúng x/y ô, thời gian, từ đã điền). Làm lại = lượt mới.
- **5 — Lịch sử dictation riêng trong khu dictation**, không gộp với bảng kết quả luyện tập.

### Tag + danh sách đề
- **D1** — Lọc MỘT tag mỗi lần + ô tìm theo tên đề, thanh tag ở trên cùng.
- **D2** — Seed sẵn TOEIC, ETS 2020 → ETS 2026; GV gán trong trang sửa đề; gõ tên mới = tạo tag.
- **D3** — Phân trang theo số, 20 đề/trang (server-side). Không làm trang danh sách lịch sử tổng.

### Giáo viên
- **E1** — Bấm tên học viên → trang riêng của học viên: danh sách lượt đã làm (luyện tập +
  dictation), xem chi tiết từng lượt (tái dùng trang kết quả).

## Thứ tự phase đề xuất (mỗi phase = 1 PR, deploy được riêng)

| # | Phase | Ghi chú |
|---|---|---|
| 0 | Deploy `practice-hub` | Cần Supabase access token mới (token `.env` đang 401) |
| 1 | Gỡ chế độ thi + `is_disabled` + viết lại CLAUDE.md | Dọn trước để phase sau không phải né code thi |
| 2 | Tag + hub (tìm, lọc, phân trang 20) + trang đề (ảnh 3) + tab đáp án | Cửa vào mới |
| 3 | Thời lượng + full 120' đếm ngược + trang kết quả (ảnh 1/2) | Gắn "Xem chi tiết" từ phase 2 |
| 4 | Dictation: đục cố định, GV `[từ]`, nộp bài + lưu + lịch sử riêng | Song song được với 3 |
| 5 | Trang quản lý học viên (GV) | Tái dùng trang kết quả phase 3 |

## Cần để ý
- Drop trigger `protect_submitted_attempt` trước khi drop bảng; `delete-exam` đang chặn xoá đề khi
  có `exam_attempts` → sửa cùng phase 1.
- `PracticeToggle` hiện chỉ render ở `exam-attempts.tsx` (trang bị gỡ) → nút ẩn/hiện đề chuyển về
  danh sách đề / trang sửa đề.
- Hai bug client còn mở từ phiên trước: `use-audio-preload.ts` không timeout,
  `use-dictation-flow.ts` `refreshAudioUrls` có thể lặp vô hạn — sửa trong phase 4.
- Mật khẩu DB prod bị lọt vào argv phiên trước → nên đổi (việc của chủ dự án, không chặn plan).
- `verify:all` sẽ mất ~20 script thi; giữ guard nào còn nghĩa (`student-bundle`, `row-cap`,
  `client-key`, theme isolation).

## Đo thành công
- Không còn route/function/bảng thi; `supabase db reset` + `verify:offline` xanh.
- Tạo đề → học viên thấy ngay; `is_disabled` → biến khỏi hub.
- Hub: lọc tag + tìm tên + 20/trang đúng với > 20 đề.
- Full test tự nộp đúng 120'; thời gian làm bài hiển thị đúng kể cả khi resume.
- Dictation: GV `[từ]` → đúng các ô đó; group không đánh dấu mở 2 lần ra cùng bộ ô.

## Câu hỏi mở
- Chưa có.
