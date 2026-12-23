# Brainstorm: sổ từ vựng + flashcard cho học viên

Ngày 2026-12-16. Trạng thái: **ĐÃ CHỐT** — lập plan ngay sau biên bản này.

## Bối cảnh

- User chưa có hướng nâng cấp, nhờ đề xuất sau khi xem cả dự án.
- Hiện trạng: vài học viên dùng thử; prod là bản 2026-09-25; 5 PR (#5–#9) đã merge nhưng chưa deploy; 70 đề mới
  chỉ có PDF scan + CD. Mục tiêu 1–2 tháng tới: phục vụ lớp thật VÀ làm portfolio/CV, ngang nhau.

## Các hướng đã cân nhắc

| Hướng | Đánh giá | Kết quả |
|---|---|---|
| AI extract PDF → Excel (CLI pipeline) | Đề xuất ban đầu: điểm nghẽn thật là nhập 70 đề (~210–420 giờ gõ tay) | **User bỏ qua** |
| Sổ từ vựng + flashcard | User đề xuất; giá trị học tập + kéo học viên quay lại hằng ngày; CV tốt (FSRS) | **CHỌN** |
| Sổ câu sai, nút báo lỗi câu, thống kê cả lớp | Cần nhiều đề + dữ liệu luyện tập thật mới có giá trị | Để sau |

Nhận định thẳng: nếu chỉ cho gõ tay thì đây là một bản Anki kém hơn. Giá trị riêng nằm ở việc **bôi đen từ ngay
trong câu TOEIC/transcript → lưu kèm câu ngữ cảnh + đường dẫn về câu gốc**. Đây là lõi, không phải tính năng phụ.

## Quyết định đã chốt

| # | Câu hỏi | Chốt |
|---|---|---|
| D1 | Nguồn từ | Bôi đen ở màn XEM LẠI (tab Đáp án, `/history/:id`, kết quả + lịch sử dictation) + form thêm tay. KHÔNG đụng màn đang làm bài (audio, đồng hồ, chặn rời trang) |
| D2 | Nghĩa tiếng Việt | Học viên tự gõ, được để trống. AI gợi ý nghĩa HOÃN sang đợt sau |
| D3 | Lịch ôn | FSRS qua `ts-fsrs` (v6.0.1, MIT, cập nhật 2026-11) — 4 mức Quên/Khó/Được/Dễ |
| D4 | Phía GV | Chưa cần thấy sổ từ học viên (dữ liệu đã gắn `student_id`, thêm sau dễ) |
| D5 | AI | Hoãn. Làm sổ từ + flashcard trước, xem học viên có dùng thật không |

## Thiết kế

**Dữ liệu** — bảng `vocab_cards`, RLS deny-all, chỉ `service_role`:
- `id, student_id (cascade), word, meaning (nullable), context_sentence (nullable)`
- nguồn: `source_kind` (`practice` | `dictation` | `manual`), `exam_id` / `question_id` / `group_id` — FK
  `ON DELETE SET NULL` để không chặn `delete-exam`
- `context_sentence` là SNAPSHOT 1 câu (giới hạn độ dài), cùng nguyên tắc `dictation_attempts.marked_text`
- trạng thái FSRS trên cùng hàng (`due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses,
  state, last_review`); KHÔNG làm bảng review log (YAGNI — chỉ cần cho optimizer FSRS)
- unique `(student_id, lower(trim(word)))`: lưu lại từ đã có → báo "đã có trong sổ"
- trần số thẻ mỗi học viên (cái phanh, như `practice_identity_tokens.student_id UNIQUE`)

**Backend** — một Edge Function `vocab`, nhiều action (`list`, `create`, `update`, `delete`, `due`, `review`):
- gate `identityToken` → `resolveIdentity()`; `studentId` KHÔNG BAO GIỜ từ body (NEVER #7); thẻ của em khác → 403
  gộp `rejectIdentity()`
- FSRS chạy PHÍA SERVER (`npm:ts-fsrs` trong Deno): client chỉ gửi rating; server trả kèm 4 khoảng ôn kế tiếp
  để hiện trên nút. Đổi máy vẫn đồng bộ, `ts-fsrs` không vào bundle học viên
- KHÔNG đọc `questions`/`question_groups` — ngữ cảnh do client gửi từ màn xem lại (vốn đã được phép thấy, §8)

**Frontend**:
- điểm bôi đen gắn vào `review-group-card` / `review-question-card` / `dictation-result-view` → nút "Lưu từ"
  (thanh cố định dưới màn hình khi có vùng chọn, tránh đè menu chọn chữ của hệ điều hành trên mobile) → hộp lưu
  (từ, nghĩa, câu ngữ cảnh tự điền)
- route mới `/vocab` (sổ từ: tìm, sửa, xoá) + `/vocab/review` (phiên ôn các thẻ đến hạn); trang chủ thêm ô
  "Ôn hôm nay: N thẻ"
- phát âm: Web Speech API (`speechSynthesis`) — có sẵn trong trình duyệt, không tốn gì
- state thuần React/hook như các route học viên khác — KHÔNG TanStack Query (§7)

**Tài liệu phải sửa**: CLAUDE.md §2 NEVER #5 ("bốn nhóm route" → năm, thêm `/vocab*`), §4 schema, §7 (route
học viên); guard `verify:student-bundle`, `student-breadcrumbs.ts`, `noindex`.

## Phase

1. **Sổ từ** — migration `vocab_cards` + Edge Function `vocab` (CRUD) + bôi đen ở màn xem lại + `/vocab` + verify
2. **Flashcard FSRS** — action `due`/`review` + `/vocab/review` + ô trang chủ + phát âm + verify
3. *(Hoãn — đợt sau)* AI gợi ý nghĩa: Gemini Flash-Lite free tier, chỉ gọi khi học viên bấm nút, cache theo (từ,
   câu nguồn), giới hạn lượt/em/ngày, chỉ gửi từ + 1 câu (không tên/ID), key chỉ ở Edge Function secrets, project
   Google KHÔNG bật Billing, lỗi/429 → để trống ô nghĩa. Free tier: dữ liệu có thể bị Google dùng + người đọc.

Ước lượng thô phase 1 + 2: ~1–1,5 tuần.

## Rủi ro

- Ảnh đề (Part 1, Part 6/7 dạng ảnh crop) KHÔNG bôi đen được — chỉ lưu được từ phần chữ; thêm tay bù lại
- Bôi đen trên mobile: menu chọn chữ hệ điều hành dễ đè nút — đã chọn thanh cố định dưới màn hình, phải thử
  trên máy thật
- Thêm route học viên thứ 5 → sửa NEVER #5 và các guard, không được sót
- Công việc chưa deploy chồng thêm lên 5 PR tồn — nên deploy đợt B2 trước khi merge tính năng này
- Snapshot câu ngữ cảnh là bản sao nội dung sách: giữ ở mức 1 câu, chỉ chủ thẻ đọc được

## Đo thành công (sau 2–4 tuần dùng thật)

- Số học viên có ≥ 10 thẻ
- Số học viên ôn ≥ 3 ngày/tuần (`last_review`)
- Tỉ lệ thẻ để trống nghĩa — cao thì là tín hiệu nên làm phase 3 (AI)

## Bước tiếp

`/tkm:create-plan` với phase 1 + 2. Phase 3 không vào plan này.

## Quyết định bổ sung lúc lập plan (2026-12-16)

| # | Câu hỏi | Chốt |
|---|---|---|
| D6 | Trần thẻ | **1000 từ mỗi học viên** |
| D7 | Bộ từ vựng | **Học viên tự tạo bộ** (đặt tên, chọn bộ khi lưu, ôn theo bộ hoặc tất cả). Mỗi từ thuộc **đúng 1 bộ** hoặc "Chưa phân loại"; từ vẫn unique theo học viên (một lịch ôn mỗi từ); xoá bộ → thẻ về "Chưa phân loại" |
| D8 | Đề ẩn/xoá | Ẩn link "Mở đề", vẫn hiện câu ngữ cảnh + nhãn "(đề đã ẩn/xoá)" |
| D9 | Tìm ở `/vocab` | Chỉ theo từ (v1) |
| D10 | Thẻ "Quên" | Không lặp trong cùng phiên; "Ôn tiếp" cuối phiên tải lại thẻ đến hạn |
| D11 | Thử mobile | Thử trên máy thật SAU khi làm xong phase 02 (không spike trước) |
| D12 | Deploy | Một đợt, SAU khi đợt B2 đã deploy và ổn định |
| — | Trần thẻ mới/ngày | Không (YAGNI) |
