---
status: completed
work_type: feature
spec_waived: "Tắt — không cần lớp spec (Recommended cho project này)"
created: 2026-08-05
completed: 2026-08-06
---

# Chế độ Luyện tập

Học sinh **đã có trong roster** gõ tên **một lần**, nhận token định danh, rồi vào hub luyện các đề GV đã bật `practice_enabled` — theo **từng part** (tự set giờ) hoặc **full test** (45' + 75'). Làm lại **vô hạn**, lịch sử giữ hết, **đáp án + giải thích + transcript hiện NGAY sau khi nộp**, không chờ GV mở. GV xem lịch sử + câu hay sai nhất **theo từng em**.

> **PHIÊN MỚI: đọc [HANDOFF.md](../260728-1303-toeic-test-platform/HANDOFF.md) của plan v1 TRƯỚC.** Port 553xx, psql trên host, restart edge runtime, và bẫy non-ASCII trong `raise` — không suy ra được từ code.

**Nguồn sự thật:** [CLAUDE.md](../../CLAUDE.md) — schema, NEVER list, cấu hình bắt buộc.
**Bối cảnh thiết kế:** [biên bản brainstorm](../reports/brainstorm-260805-2037-che-do-luyen-tap.md) — 9 quyết định, đường đã loại, và vì sao. **Đọc trước khi sửa bất kỳ quyết định nào ở đây.**

**KHÔNG `blockedBy` plan link lớp** ([260805-1422](../260805-1422-link-lop-thay-link-tung-em/plan.md)): hai tính năng độc lập về kiến trúc — luyện tập không đi qua `exam_links`, không đi qua `exam_attempts`, không đi qua `/j/:slug`. Chỗ duy nhất chúng gặp nhau là bảng `students` (chỉ ĐỌC) và quy ước khớp tên (dùng lại, có drift-guard — xem phase 01).

---

## Trục thiết kế — đọc trước mọi phase

**Bảng riêng. Dùng lại HÀM, không dùng lại TRẠNG THÁI.**

```
/practice ──gõ tên──> practice-join ──> token định danh (localStorage, dùng mãi)
                                             │
                              practice-hub ──┴──> practice-start ──> làm bài
                                                        │
                                    practice-submit ────┴──> chấm + TRẢ LUÔN
                                                              đáp án/giải thích/transcript
```

Hệ quả: **5 edge function thi (`start-attempt`, `sync-answers`, `submit-attempt`, `start-listening`, `report-stall`), `grade_attempt`, `grade_expired_attempts`, cron, `attempt_deadlines`, clamp, stall credit, `review_unlocked_at` — KHÔNG sửa một dòng.** Phase nào thấy mình đang mở một trong các file đó là đã đi chệch trục — dừng lại.

Cái CÓ dùng lại: `_shared/exam-payload.ts` (`fetchExamForClient` khi đang làm / `fetchExamForReview` sau khi nộp), `_shared/signed-urls.ts`, `filterToParts`, bảng `score_conversion`, component `QuestionGroup` + `AnswerReview`.

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Migration: `practice_enabled` + 3 bảng + 5 RPC](phase-01-migration-practice-tables-and-rpc.md) | 🟢 xong | L | — |
| 02 | [4 Edge Function luyện tập](phase-02-edge-functions-practice.md) | 🟢 xong | M | 01 |
| 03 | [Client HS: hub + nhập tên + luyện part Đọc + xem đáp án](phase-03-client-hub-and-reading-practice.md) | 🟢 xong | L | 02 |
| 04 | [Client HS: luyện part Nghe (1–4) + full test](phase-04-client-listening-and-full-test.md) | 🟢 xong | M | 03 |
| 05 | [Client GV: bật/tắt `practice_enabled` + lịch sử/thống kê theo em](phase-05-teacher-toggle-and-practice-stats.md) | 🟢 xong | M | 01 |
| 06 | [Verify E2E + browser thật + docs](phase-06-verify-and-docs.md) | 🟢 xong | S | 02, 03, 04, 05 |

## Chạy song song được

**05 chỉ cần 01.** Trang GV đọc qua 2 RPC `authenticated` + ghi `exams.practice_enabled` qua PostgREST đã có RLS; nó không chạm Edge Function nào. Làm song song với 02–04 được — cùng hình dạng như phase 04 của plan link lớp.

**03 → 04 là tuyến tính có chủ đích.** Chia đôi client HS theo Đọc/Nghe là đúng tiền lệ CLAUDE.md §10 (bước 4 = UI Reading, bước 6 = audio): xong 03 là đã có một tính năng luyện tập chạy được thật (Part 5/6/7 — 100 câu, không cần audio), phát cho lớp dùng ngay, trước khi động vào phần nặng nhất.

## Quyết định đã chốt (không mở lại trong lúc code)

| # | Quyết định |
|---|---|
| 1 | Chỉ HS **có trong roster** `students`. Không public, không tự đăng ký |
| 2 | GV bật/tắt **theo từng đề** — cờ `practice_enabled` trên `exams` |
| 3 | Bảng **tách biệt hoàn toàn**: `practice_attempts` + `practice_answers` + `practice_identity_tokens` |
| 4 | **Làm lại vô hạn** — không unique theo `(student_id, exam_id, part)` |
| 5 | **Lịch sử giữ hết**, không ghi đè |
| 6 | **Đáp án + giải thích + transcript hiện NGAY** sau khi nộp — ngoại lệ hẹp cho §8, KHÔNG cho NEVER #1 (xem dưới) |
| 7 | Timer: HS tự set khi luyện part; full test theo cấu trúc thật. **KHÔNG cưỡng chế phía server** |
| 8 | Định danh: gõ tên 1 lần → token uuid trong localStorage, dùng cho mọi đề/part sau |
| 9 | Thống kê GV: **per-student**, không gộp lớp (YAGNI bây giờ) |

### Bốn câu để ngỏ trong brainstorm — chốt như sau

| Câu | Chốt | Lý do |
|---|---|---|
| Thống kê gộp lớp? | **Không.** Per-student, qua 2 RPC | Đúng phạm vi đã yêu cầu. `exam_question_stats` đã lo phần gộp lớp cho THI THẬT — gộp lớp cho luyện tập là câu hỏi khác (mỗi em luyện số lượt khác nhau nên mẫu số lệch), để khi nào GV hỏi thật |
| Audio resume-by-offset cho full test? | **Không.** Reload = về hub, làm phát khác | Resume cần neo wall-clock server + stall credit + clamp — đúng bộ máy quyết định #3 gỡ bỏ. Bù bằng `beforeunload` confirm (phase 04) |
| Token định danh có hạn? | **Không hạn.** Có `last_seen_at` để nhìn thấy | Hạn nghĩa là giữa buổi luyện em ấy bị hỏi tên lại mà không hiểu vì sao. Rủi ro lộ token đã cân ở bảng dưới |
| Cảnh báo UI khi bật? | **Cảnh báo CÓ ĐIỀU KIỆN**, mạnh hẳn khi `is_published = true` | Nội dung + lý do ở phase 05. Bật trên đề đã đóng là việc bình thường; bật trên đề ĐANG THI là tai hoạ, và UI biết chính xác lúc nào đang ở tình huống nào |

## Ngoại lệ có chủ đích — nói cho đúng chỗ

Quyết định #6 **KHÔNG** phá NEVER #1. NEVER #1 cấm gửi `correct_answer`/`explanation` **"trong lúc làm bài"**, và luyện tập tôn trọng đúng điều đó: `practice-start` đi qua **cùng cổng** `fetchExamForClient` như `start-attempt`.

Thứ được nới là **§8** — cụ thể là cái gate `review_unlocked_at`. Ở luyện tập nó bị thay bằng ba điều kiện khác, và cả ba phải đúng:

1. `exams.practice_enabled = true`
2. `practice_attempts.submitted_at is not null` — của CHÍNH lượt đang xem
3. **Lọc theo `scope` của lượt đó** — luyện Part 5 chỉ nhận đáp án Part 5

Điều kiện 3 là chỗ dễ sai nhất của cả plan: quên nó thì luyện 1 part = nhận trọn 200 đáp án. Có test grep ở phase 02 và phase 06.

## Rủi ro chính

| Rủi ro | Mức | Phase | Giảm thiểu |
|--------|-----|-------|-----------|
| Luyện 1 part nhưng nhận đáp án cả đề | **Cao** | 02 | Lọc review theo `scope`/`part` ở server; grep test đếm đúng số câu |
| `practice_enabled` bật nhầm đề đang thi thật | Trung | 05 | Cảnh báo có điều kiện + badge ở danh sách đề + checklist §9 |
| `/practice` không có slug gác (yếu hơn `/j/:slug`) | Trung | 03, 06 | Tên LÀ credential: không liệt kê, không autocomplete, lỗi chung chung. `noindex`. Payoff giới hạn ở đề GV đã chủ động bật |
| Hai endpoint GHI mới mở cho `anon` | Trung | 01, 02 | `unique (student_id)` trên token (bảng chặn ở cỡ roster) + partial unique trên lượt chưa nộp. Xem phase 01 |
| Ghép sai người khi hai em trùng tên | Trung | 01 | `array_agg` + đếm → `NAME_AMBIGUOUS`, KHÔNG đoán. Cùng khuôn `join_exam_link` |
| Bịa điểm quy đổi cho một part lẻ (NEVER #9) | Trung | 01 | CHECK `practice_scaled_only_for_full` ở DB — không code path nào lách được |
| Quy tắc khớp tên trôi khỏi `join_exam_link` | Trung | 01 | Helper `normalize_student_name` + assert đối chứng trong `practice-mode.sql` |
| Mất bài giữa buổi luyện | Thấp | 04 | Đã chấp nhận (quyết định #3). `beforeunload` confirm là lối ra duy nhất được cấp |

## Chặn ngoài code

Không có. Mọi thứ plan này cần đã tồn tại trong repo.

## Câu chưa giải quyết

1. **Điểm quy đổi cho full-test luyện tập** — plan chọn CÓ (tra `score_conversion`, 3 cột nullable, chỉ khi `scope = 'full'`). Brainstorm chỉ phác `raw_correct/raw_total`. Nếu GV không cần con số 990 khi luyện thì bỏ 3 cột đó và phase 01 nhẹ đi.
2. **Khớp tên trên TOÀN BỘ `students`, không theo `created_by`** — đúng với §1 ("một giáo viên"), và trùng tên thì `NAME_AMBIGUOUS` chặn thay vì đoán. Nếu sau này có GV thứ hai thì đây là chỗ phải sửa trước.
3. **Đề đã luyện thì KHÔNG xoá được** (`practice_attempts.exam_id` là `restrict`) — `scripts/delete-exam.ts` sẽ từ chối, cùng luật như lượt thi. Lối ra là tắt `practice_enabled` (đảo được), không phải xoá đề.
4. **Xác nhận với user (2026-08-05):** cả 3 điểm mới phát sinh đã chốt — (a) điểm quy đổi TOEIC CHỈ áp dụng `scope='full'`, part lẻ chỉ hiện đúng/tổng thô, giữ nguyên như plan; (b) route đổi tên thành `/practice` (đã sửa toàn bộ plan); (c) chấp nhận rủi ro đọc trước Part 5-7 qua DevTools khi luyện full test — **user dự định lên plan riêng sau này để full test cũng load đề theo từng part đang làm** (giống bộ máy `attempt-state` mà quyết định #3 cố tình chưa xây). Ghi lại đây để phiên plan sau không cần suy lại lý do.
