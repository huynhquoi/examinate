# Phase 03 — H3 Trang chi tiết đề: card đầu trang, % theo Part, đề trước/sau

**Status: Done 2026-12-24 (đợt 1)**

## Context Links
- [plan.md](plan.md) · biên bản §H3 + "Rủi ro: % theo Part" · CLAUDE.md §2 #7 (studentId từ `resolveIdentity`), §8
  (lịch sử không qua `is_disabled`)
- Trang: `src/routes/{practice-exam,practice-exam-index}.tsx`, `src/features/practice/use-practice-exam-page.ts`,
  `practice-exam-outlet-context.ts`, `practice-exam-api.ts`, `practice-history-api.ts`, `practice-history-types.ts`,
  `components/{practice-exam-detail,exam-info-tab,exam-practice-history}.tsx`
- Backend: `supabase/functions/practice-exam/{index,detail-action}.ts`, `supabase/functions/practice-history/index.ts`;
  chấm điểm `grade_practice_attempt` (`20260926090000_practice_duration.sql`: `raw_total` = mọi câu trong phạm vi,
  `practice_answers` chỉ có câu đã trả lời); thứ tự hub ở `practice_hub_page` (`order by created_at desc, id`)
- Từ phase 02: `FullTestConfirmDialog`, `canStartFullTest` (`exam-capabilities.ts`)

## Overview
- Priority P2 · Done (đợt 1) · 6h · phụ thuộc 02 (chỉ phần frontend; bước 1–3 backend chạy song song 02 được).
- Thay `PageHeader` bằng card đầu trang 3 ô; thêm thẻ "Độ chính xác theo Part" (của chính em) ở tab Thông tin đề; link
  đề trước/sau cuối trang; nút full test ở trang đề đi qua cùng dialog của hub. GIỮ 2 tab.

## Key Insights
- Mẫu số PHẢI là số câu trong phạm vi từng lượt (full = mọi câu; part = `q.part = any(a.parts)`), tử số = hàng
  `practice_answers.is_correct`. Câu bỏ trống không có hàng → LEFT JOIN từ `questions`, không đếm hàng đáp án.
- Trang kết quả dùng `is_correct` đã lưu (`summarizePracticeResult` ← `practice-review-payload.ts`) → RPC cũng dùng
  `is_correct` đã lưu, không chấm lại theo `correct_answer` hiện tại (GV có thể đã sửa đáp án qua Excel) → cộng dồn khớp
  trang kết quả từng lượt. Cấu trúc đề khoá cứng (§5) nên tập câu hiện tại = tập lúc chấm.
- `part-stats` theo luật LỊCH SỬ: không lọc `is_disabled`, chỉ lượt `submitted_at is not null` của `studentId` suy từ token.
- Đề trước/sau: lag/lead trên đúng tập + thứ tự của hub (`is_disabled = false`, `created_at desc, id`, không lọc tag/
  `listeningOnly`). "Đề trước" = đề đứng TRÊN trong hub (mới hơn). Trả trong `practice-exam?action=detail` (đã gate
  `is_disabled`) → 0 request thêm. RPC thay vì `.order()` + tìm trong JS: không chạm trần 1000 hàng khi kho đề lớn.
- Số "Lượt bạn đã nộp" lấy từ cùng response part-stats (`submittedAttempts`) → header + thẻ % chung 1 request.
- Điều hướng đề trước/sau giữ nguyên layout route → `key={exam.id}` ở `PracticeExamDetail` để reset tab/part đã chọn/hook.
- Module thuần `part-accuracy.ts` dùng import tương đối (verify offline bằng `tsx`).

## Requirements
**Backend** (migration `20261224100000_practice_exam_part_stats_and_neighbors.sql`; cả 2 hàm `language sql stable
security definer set search_path = ''`, `revoke all … from public, anon, authenticated`, `grant execute … to service_role`)
```sql
practice_exam_part_stats(p_student_id uuid, p_exam_id uuid) returns jsonb
-- attempts := practice_attempts where student_id, exam_id, submitted_at is not null
-- scoped   := attempts a JOIN questions q ON q.exam_id = p_exam_id AND (a.scope = 'full' OR q.part = any(a.parts))
-- per_part := scoped LEFT JOIN practice_answers pa ON (attempt_id, question_id)
--             group by q.part → correct = count(*) filter (where pa.is_correct), total = count(*)
-- → {"submittedAttempts": n, "parts": [{"part":1,"correct":9,"total":12}, …]}  (parts sắp tăng, [] khi chưa có lượt)

practice_exam_neighbors(p_exam_id uuid) returns table (prev_id uuid, prev_title text, next_id uuid, next_title text)
-- lag/lead(id,title) over (order by created_at desc, id) trên exams where is_disabled = false; lọc id = p_exam_id.
-- Comment một dòng: thứ tự PHẢI khớp practice_hub_page.
```
- `practice-history` action mới `part-stats` (body `{ identityToken, action: 'part-stats', examId }`): examId sai UUID →
  400; RPC lỗi → 500 log mã lỗi (không log tên). `list`/`detail` giữ nguyên.
- `practice-exam?action=detail` thêm top-level `neighbors: { prev: {id,title} | null, next: {id,title} | null }`
  (additive; `exam` giữ đúng shape `PracticeExamCard`).

**Frontend**
1. `ExamDetailHeader`: tiêu đề (h1), tag, 3 ô: "Số câu" `{questionCount}` · "Full test" `120 phút` (hoặc "Thiếu Nghe/Đọc"
   khi `!canStartFullTest`) · "Lượt bạn đã nộp" `{submittedAttempts}` ("…" khi tải, "—" khi lỗi).
2. `ExamPartAccuracy` (tab Thông tin đề, trên "Kết quả làm bài của bạn"): mỗi Part của đề một dòng `Part N`, thanh %
   (tone listening Part 1–4 / reading 5–7), `"{correct}/{total} câu · {Y}%"` hoặc "Chưa luyện". Dòng "Part yếu nhất của
   bạn: Part X (Y%)" khi ≥ 2 Part có dữ liệu (thấp nhất, hoà → Part số nhỏ). Empty: "Bạn chưa nộp lượt nào cho đề này —
   làm full test hoặc luyện Part để xem độ chính xác theo Part." Lỗi: câu mờ, trang vẫn dùng được.
3. `ExamNeighborLinks` cuối trang (cả 2 tab): "← Đề trước: {title}" / "Đề sau: {title} →" (`Link` → `/practice/:id`,
   `line-clamp-1`); thiếu một phía thì ẩn phía đó; field vắng (function cũ) → ẩn cả khối.
4. "Bắt đầu full test" ở tab Thông tin đề → mở `FullTestConfirmDialog` (state ở `PracticeExamDetail`), Bắt đầu → callback cũ.

## Architecture
```
PracticeExamPage ── usePracticeExamPage ─▶ practice-exam detail ─▶ exam + rpc practice_exam_neighbors
   └─ PracticeExamIndex ── <PracticeExamDetail key={exam.id}>
        ├─ useExamPartStats(token, examId) ─▶ practice-history {action:'part-stats'} ─▶ rpc practice_exam_part_stats
        ├─ <ExamDetailHeader exam stats/>          ├─ TabBar (giữ 2 tab)
        ├─ <ExamInfoTab … partStats/> ─▶ <ExamPartAccuracy> (buildPartAccuracy thuần)
        ├─ <ExamNeighborLinks neighbors/>          └─ <FullTestConfirmDialog/>
```

## Related Code Files (sở hữu của phase này)
**Tạo:** `supabase/migrations/20261224100000_practice_exam_part_stats_and_neighbors.sql` ·
`supabase/functions/practice-history/part-stats-action.ts` · `supabase/tests/exam-detail-stats.sql` ·
`scripts/verify-exam-detail-stats-fn.ts` · `scripts/verify-part-accuracy.ts` · `src/features/practice/part-accuracy.ts`
(`buildPartAccuracy(examParts, stats)` → `{ rows, weakest }`) · `src/features/practice/use-exam-part-stats.ts` ·
`src/features/practice/components/{exam-detail-header,exam-part-accuracy,exam-neighbor-links}.tsx`

**Sửa:** `supabase/functions/practice-history/index.ts` (ACTIONS + dispatch) · `supabase/functions/practice-exam/detail-action.ts` ·
`src/features/practice/practice-history-types.ts` (`ExamPartStat`, `ExamPartStats`) · `practice-history-api.ts`
(`practiceHistoryPartStats`, union action) · `practice-exam-api.ts` (`ExamNeighbors`, `PracticeExamDetailData`) ·
`practice-exam-outlet-context.ts` + `use-practice-exam-page.ts` (đổi type sang `PracticeExamDetailData`) ·
`components/practice-exam-detail.tsx` · `components/exam-info-tab.tsx` (prop `partStats` + 1 dòng render) ·
`src/routes/practice-exam-index.tsx` (`key`)

**Không đụng:** `practice-types.ts`, `exam-card.tsx` (02), `exam-practice-history.tsx` (giữ nguyên), `package.json` (05).

## Implementation Steps
1. Migration + `npx supabase migration up`. `exam-detail-stats.sql` (transaction + rollback, khuôn `practice-mode.sql`:
   `import_exam` đề mini Part 2 ×1, Part 5 ×2, Part 6 ×1 → `practice_start_attempt` → `grade_practice_attempt`): lượt
   full bỏ trống 1 câu Part 5 + lượt part `{5}` + 1 lượt dở → `submittedAttempts = 2`, Part 5 `total = 4` (KHÔNG phải 3
   = số hàng đáp án), Part 2 `total = 1`, lượt dở không tính, em khác → 0; 3 đề `created_at = '2100-01-0X'` (đề giữa ẩn)
   → neighbors bỏ đề ẩn, đúng chiều; anon/authenticated không execute. Chạy
   `bash scripts/run-sql-tests.sh local supabase/tests/exam-detail-stats.sql`.
2. `part-stats-action.ts` + dispatch; `detail-action.ts` gọi neighbors trong `Promise.all`. `deno check`/`deno lint`.
3. `verify-exam-detail-stats-fn.ts` (khuôn `verify-practice-history-fn.ts`, fixture `scripts/lib/exam-fixtures.ts`):
   part-stats khớp tổng `raw_total`/`raw_correct` theo Part từ `detail` từng lượt; token rác → 403; examId sai → 400;
   `studentId` trong body bị bỏ qua; bật `is_disabled` → part-stats vẫn 200 cùng số; detail trả `neighbors` đúng shape.
4. `part-accuracy.ts` + `scripts/verify-part-accuracy.ts` (Part chưa luyện → null %, làm tròn, weakest hoà, < 2 Part →
   không weakest, Part lạ ngoài `exam.parts` vẫn hiện).
5. Types + API + `use-exam-part-stats.ts` (state thuần, cờ `cancelled`, KHÔNG TanStack).
6. 3 component mới; sửa `practice-exam-detail.tsx` (header, hook, dialog, neighbor links), `exam-info-tab.tsx`,
   `practice-exam-index.tsx`. Mỗi file < 200 dòng.
7. `npm run typecheck && npm run lint && npm run verify:student-bundle`; `npx tsx scripts/verify-part-accuracy.ts`.
   Test tay: đề chưa làm (empty state), đề có 2 lượt (so % với trang kết quả từng lượt), bấm đề trước/sau (tab về
   "Thông tin đề", Part đã chọn reset, cuộn về đầu — nếu không, ghi Kết quả và xử lý), full test qua dialog.
8. Commit `feat: chi tiết đề có thống kê theo part và đề trước sau`.

## Todo List
- [x] Migration 2 RPC + test SQL xanh
- [x] Action `part-stats` + `neighbors` trong detail + e2e xanh
- [x] `part-accuracy.ts` + verify offline xanh
- [x] Types/API/hook; header, thẻ %, link đề trước/sau, dialog full test
- [x] typecheck / lint / `verify:student-bundle`; test tay (screenshot 375/1440 xong; dialog full test do tester chạy: Huỷ không tạo lượt, Bắt đầu vào /do 7200s)

## Success Criteria (study-context)
- Card đầu trang: số câu, 120' full test, số lượt đã nộp của em. Thanh % theo Part từ lượt đã nộp, dòng Part yếu nhất,
  empty state; mẫu số = câu trong phạm vi lượt (test SQL + e2e chứng minh với câu bỏ trống).
- `part-stats` lấy studentId từ `identityToken` (NEVER #7), không qua `is_disabled` (luật lịch sử).
- Đề trước/sau theo `created_at desc, id` trên đề hiện, bỏ qua lọc tag. Hợp đồng `list`/`detail` không đổi.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Mẫu số đếm hàng đáp án → % phồng | TB / Cao | JOIN từ `questions`; test câu bỏ trống |
| Thứ tự neighbors lệch hub | Thấp / TB | cùng `order by`; comment ràng; test SQL |
| Function cũ + frontend mới → 400 part-stats | TB / Thấp | thẻ % hiện lỗi mờ, trang vẫn chạy; runbook: function trước frontend |
| Đổi type outlet làm vỡ setup/do/result | Thấp / TB | subtype (thêm field tuỳ chọn); typecheck |

## Security Considerations
- `studentId` CHỈ từ `resolveIdentity`; RPC nhận `p_student_id` do function truyền, không bao giờ từ body. RPC chỉ
  `service_role`. Payload không chứa đáp án/câu hỏi — chỉ con số. Neighbors chỉ đề `is_disabled = false` (NEVER #8).

## Rollback
- `vercel rollback`; deploy lại `practice-history` + `practice-exam` bản trước (frontend cũ không gọi `part-stats`, bỏ
  qua `neighbors`). RPC để lại vô hại.

## Next Steps
- Phase 05 wire `verify:part-accuracy`, `test:exam-detail-stats`, `verify:exam-detail-stats`.

## Kết quả
- Tester (Chromium headless, 2026-12-24, bằng chứng `evidence/temper-raw.json`): trang đề 375/1440 hiển thị đúng; dialog full test pass; biểu đồ điểm (lỗi cắt nhãn trục có từ trước) sửa margin/width, chạy lại xanh.
- Chưa đối chiếu tay % theo Part với trang kết quả từng lượt (checklist phase 05 mục 7) — SQL test 17/17 + e2e 27 đã kiểm phép tính.
