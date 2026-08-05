---
status: completed
work_type: feature
spec_waived: "Tắt — không cần lớp spec (Recommended cho project này)"
created: 2026-08-05
---

# Sửa đề đã nhập

Trang GV xem lại toàn bộ đề và sửa tại chỗ: ảnh, audio, đáp án, lời giải, và mọi trường nội dung khác. Cấu trúc đề (số câu, part, cách chia group) **khoá cứng**.

> **PHIÊN MỚI: đọc [HANDOFF.md](../260728-1303-toeic-test-platform/HANDOFF.md) của plan v1 TRƯỚC.** Port 553xx, psql trên host, và các bẫy edge runtime — không suy ra được từ code.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — schema, hằng số TOEIC, NEVER list.
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260804-2205-sua-de-da-nhap.md) — vì sao chọn Edge Function thay vì RPC, vì sao ghi path media mới thay vì đè.

**Dựng trên plan v1** ([260728-1303](../260728-1303-toeic-test-platform/plan.md), phase 02–09 đã xong). Không `blockedBy` — mọi thứ nó cần đã có: validator của phase 03, `grade_attempt` của phase 06, hình dạng lưới câu của phase 09.

---

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Migration: `edit_exam_group` + `regrade_exam_answers`](phase-01-migration-edit-exam-group.md) | 🟢 xong | M | — |
| 02 | [Edge Function `edit-exam`](phase-02-edge-function-edit-exam.md) | 🟢 xong | L | 01 |
| 03 | [Client: API + trạng thái sửa](phase-03-client-data-layer.md) | 🟢 xong | M | 02 |
| 04 | [Client: trang sửa đề](phase-04-client-ui-trang-sua-de.md) | 🟢 xong | L | 03 |
| 05 | [Browser thật + docs](phase-05-browser-and-docs.md) | 🟢 xong | S | 04 |

Chuỗi tuyến tính. Phase 03 định nghĩa type trước nên phase 04 đọc được ngay khi 03 xong, không cần chờ 02 chạy thật.

## Quyết định đã chốt (không mở lại)

| Việc | Chốt | Lý do ngắn |
|---|---|---|
| Phạm vi sửa | Toàn bộ nội dung, cấu trúc khoá cứng | Sai chính tả ở `question_text` mà phải nhập lại cả đề là vô lý |
| Cổng chặn | `is_published = true` → read-only | Không thêm cờ mới; nút rút đề đã có |
| Media | Path MỚI `{examId}/{uuid}-{tên}`, upload → ghi DB → xoá cũ | Đè path cũ thì upload đứt = mất file đang dùng |
| Lưu | Nút "Lưu nhóm này" mỗi group | Group là đơn vị tự nhiên; mất nhiều nhất 1 nhóm |
| Chấm lại | **Hỏi sau khi lưu, GV bấm mới chạy** | Đổi điểm học sinh phải là hành động nhìn thấy được, không phải hệ quả ngầm của việc gõ |
| Kiến trúc | Edge Function `edit-exam`, 4 action | `questions` deny-all với `authenticated`; storage không có policy nào |

## Lệch so với thiết kế ban đầu (phát hiện lúc code)

1. **`grade_attempt` KHÔNG chấm lại được bài đã nộp.** Nó `return` sớm khi `status = 'submitted'` — đó chính là điều kiện để cron chạy 5 phút/lần mà vô hại. Repo đã đụng đúng bức tường này ở `remap_scaled_scores` và giải bằng cách làm lại ĐÚNG bước đã đổi. Phase 01 theo tiền lệ đó: hàm riêng `regrade_exam_answers`, không gọi `grade_attempt`, không clamp lại.
2. **Chấm lại tách khỏi việc ghi.** GV bấm mới chạy. `edit_exam_group` trả `answers_changed` + `submitted_count` để trang GV biết có nên hỏi hay không.
3. **`attempt_answers.question_id` là RESTRICT, không phải CASCADE** (migration M8 đã đổi). Kết luận cũ vẫn đúng — xoá-rồi-nhập-lại không dùng được với đề đã thi — nhưng vì bị DB chặn, không phải vì mất dữ liệu âm thầm.

## Rủi ro chính

1. **`action=read` là lối ra THỨ HAI của `correct_answer`** trong cả hệ thống. Thiếu kiểm sở hữu = mọi tài khoản đọc được đề của mọi GV. Phase 02 có phép thử riêng cho đúng chuyện này.
2. **Thêm function mới → `db:stop && db:start`**, `docker restart` KHÔNG đủ (HANDOFF §2). Sẽ mất một lượt debug nếu quên.
3. **Đổi đáp án khi `review_unlocked_at` đã mở** — HS đã chép đáp án cũ về. Code không cứu được, chỉ cảnh báo được. Phase 04 hiện cảnh báo.

## Ngoài phạm vi

- Thêm/xoá câu, đổi part, tách/gộp group — phá hằng số §3 và phá FK sang `attempt_answers`.
- Sửa `title` đề: làm thẳng ở danh sách đề (`exams` là bảng GV **có** GRANT, không cần EF). Việc riêng, không thuộc plan này.
- Nút "xem trước như học sinh thấy" — chưa ai cần.
