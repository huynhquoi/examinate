---
status: pending
work_type: feature
spec_waived: "Tắt — không cần lớp spec (Recommended cho project này)"
created: 2026-08-05
---

# Link lớp thay link từng em

GV sinh **link cho cả lớp** (nhiều link, mỗi link hạn riêng, cap số lượt, rút được). Học sinh mở link, **nhập họ tên**, tên phải khớp danh sách GV đã nhập → nhận token attempt và vào thi bằng đường cũ.

> **PHIÊN MỚI: đọc [HANDOFF.md](../260728-1303-toeic-test-platform/HANDOFF.md) của plan v1 TRƯỚC.** Port 553xx, psql trên host, restart edge runtime, và bẫy non-ASCII trong `raise` — không suy ra được từ code.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — schema, NEVER list, cấu hình bắt buộc.
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260805-1422-class-join-links.md) — 5 quyết định, các path đã loại, và vì sao. **Đọc trước khi sửa bất kỳ quyết định nào ở đây.**

**Dựng trên plan v1** ([260728-1303](../260728-1303-toeic-test-platform/plan.md)). **Thay thế** phần "sinh token hàng loạt" của phase 08 — không `blockedBy`, phase đó đã xong và mọi thứ plan này cần đã có.

---

## Trục thiết kế — đọc trước mọi phase

**Link là giấy vào cửa. Token attempt vẫn là credential phiên thi.**

```
/j/:slug ──nhập tên──> join-exam ──> token attempt ──> /t/:token  (đường cũ, nguyên vẹn)
```

Hệ quả: **5 edge function thi, logic giờ, clamp, cron auto-grade, chấm điểm, trang kết quả KHÔNG sửa một dòng.** Phase nào thấy mình đang sửa `start-attempt`/`sync-answers`/`submit-attempt`/`start-listening`/`report-stall`/`grade_attempt` là đã đi chệch trục — dừng lại.

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Migration: `exam_links` + RPC `join_exam_link`](phase-01-migration-exam-links-and-rpc.md) | ⚪ chưa làm | L | — |
| 02 | [Edge Function `join-exam`](phase-02-edge-function-join-exam.md) | ⚪ chưa làm | M | 01 |
| 03 | [Client HS: route `/j/:slug` + màn nhập tên](phase-03-client-join-screen.md) | ⚪ chưa làm | M | 02 |
| 04 | [Client GV: quản link, xoá đường cũ](phase-04-teacher-link-manager.md) | ⚪ chưa làm | M | 01 |
| 05 | [Verify E2E + browser thật + docs](phase-05-verify-and-docs.md) | ⚪ chưa làm | S | 02, 03, 04 |

## Chạy song song được

**04 chỉ cần 01.** Trang GV đọc/ghi `exam_links` qua PostgREST + RLS, không đi qua `join-exam`. Làm song song với 02–03 được. Còn lại tuyến tính; 05 cần cả ba nhánh.

## Quyết định đã chốt (không mở lại trong lúc code)

| # | Quyết định |
|---|---|
| 1 | Tên **phải khớp roster** GV đã nhập → giữ FK `student_id`, downstream không đụng |
| 2 | **Nhập lại đúng tên = vào lại bài cũ.** Hệ quả: tên là credential → **cấm liệt kê/autocomplete roster** ở trang join |
| 3 | **`max_uses` + `revoked_at`** — phanh bắt buộc cho endpoint ghi mở cho `anon` |
| 4 | **Bỏ hẳn đường sinh link từng em.** Link `max_uses = 1` làm được đúng việc đó |
| 5 | Khớp tên **chính xác** (hạ chữ thường + gộp khoảng trắng), **KHÔNG** bỏ dấu |
| 6 | Khoá một-attempt-một-em theo **LINK**, không theo ĐỀ — xem "Lỗ chí tử" dưới |
| 7 | `max_uses` auto-fill theo `class_label`, GV sửa được · **KHÔNG** có `opens_at` (`is_published` đã làm) · **CÓ** `rejoin_count` (dạng rẻ nhất) |

## Lỗ chí tử mà quyết định #6 bịt

Trigger `protect_submitted_attempt` chặn xoá bài đã nộp ở **mọi role, kể cả `service_role`**. Nếu khoá một-attempt-một-em theo ĐỀ thì em nào nộp rồi là **vĩnh viễn không thi lại được**, GV không có đường cứu. Khoá theo LINK → cho thi lại = tạo link mới. Quyết định #4 chỉ đúng *vì* điều này.

## Ba bẫy đã đo, không phải phỏng đoán

1. **Bảng mới KHÔNG có grant nào.** `20260731090000_lock_default_privileges.sql` thu hồi ở tầng default privileges. Quên `grant` cho `service_role` + `authenticated` → tính năng chết im lặng. Phase 01.
2. **`schema-invariants.sql:203` là allow-list 3 bảng.** Thêm bảng cho `authenticated` mà không sửa dòng đó → `npm run test:schema` đỏ. Phase 01.
3. **`raise` trong plpgsql phải ASCII thuần.** PostgREST không serialize non-ASCII → mất sạch code/message, trả `text/plain "Something went wrong"` (HANDOFF §2). Tiếng Việt để ở Edge Function. Phase 01 + 02.

## Rủi ro chính

| Rủi ro | Phase | Giảm thiểu |
|--------|-------|-----------|
| Endpoint ghi mở cho `anon` → bơm attempt rác | 01, 02 | `max_uses` + hạn + `is_published` + RPC atomic |
| Race 30 em join lúc 14:00 → vượt cap | 01 | `for update` trên hàng link + CHECK `uses_within_cap` ở DB |
| Chiếm bài bằng tên bạn cùng lớp | 03 | Rủi ro **đã chấp nhận** (quyết định #2). Không liệt kê roster; `rejoin_count` làm nó nhìn thấy được |
| Gõ lệch dấu → đứng ngoài giữa buổi thi | 04 | `useUpdateStudent` + trang join ghi rõ "gõ đúng như GV nhập, có dấu" |
| Rút link giữa buổi → em đang làm mất bài | 01 | Dòng 1 của quy tắc join: attempt sống của cùng đề luôn được resume, bất kể link |

## Chặn ngoài code

Không có. Mọi thứ plan này cần đã tồn tại trong repo.
