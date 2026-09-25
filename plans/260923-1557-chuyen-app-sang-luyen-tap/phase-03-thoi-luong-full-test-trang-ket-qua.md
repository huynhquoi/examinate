# Phase 03 — Thời lượng làm bài + full test 120' + trang kết quả

## Context Links

- [plan.md](plan.md) · [brainstorm B1/B2, "Đo thời gian", B3](../reports/brainstorm-260923-1550-chuyen-app-sang-luyen-tap.md)
- RPC: `practice_start_attempt` (`20260806200000_practice_multi_part.sql` — `on conflict … do update set started_at = now()`,
  bản gate `is_disabled` ở migration phase 01), `grade_practice_attempt(uuid, jsonb)` (cùng file)
- Edge: `supabase/functions/practice-start/index.ts` (đọc lại `started_at`, trả `startedAt`), `practice-submit/index.ts`,
  `_shared/practice-review-payload.ts` (`PracticeReviewPayload` chưa có thời lượng), `practice-history/list-action.ts` (order `started_at desc`)
- Client đồng hồ: `src/features/practice/use-two-phase-session.ts` (Nghe trần `duration_listening`, Đọc `readingLimitSeconds` riêng),
  `components/practice-doing-view.tsx` (full = 2700 + 4500), `practice-session.tsx`, `practice-listening.tsx`, `part-picker.tsx` (preset)
- Kết quả hiện tại: `components/practice-review.tsx` (`ScoreLine` + `AnswerReview`), `practice-attempt-detail-view.tsx`, `routes/history-detail.tsx`
- Bảng lượt: `src/components/practice-history-table.tsx` (thời gian = `submitted_at − started_at`, dòng ~33), `components/exam-practice-history.tsx`
- Review cards: `src/features/result/components/{review-group-card,review-question-card,score-summary,part-breakdown,answer-review,review-navigator}.tsx`

## Overview

- **Priority:** P1 · **Status:** ✓ DONE local (commit ff5110d, verified offline/all) · **Effort:** 7h · **Phụ thuộc:** 02
- ✓ Cột `practice_attempts.duration_seconds`; thôi reset `started_at` khi mở lại lượt dở.
- ✓ Full test: đếm ngược CỨNG 7200s, không chọn, hết giờ tự nộp; Nghe tiêu vào đồng hồ chung, Đọc nhận phần còn lại.
  Luyện part giữ preset Không giới hạn/15/30/45/60 (mặc định Không giới hạn); part Nghe chạy theo audio.
- ✓ Trang kết quả mới (ảnh 1+2) dùng chung cho: ngay sau nộp, `/history/:attemptId`, (phase 05) GV. Bỏ qua ≠ Sai.
- ✓ Link "Xem chi tiết" từ bảng "Kết quả làm bài của bạn" (phase 02).
- **Deviation:** `selfTimerSeconds` → `timeLimitSeconds` trong response payload.
- **Remote deployment:** hoãn.

## Key Insights

1. **Vì sao `started_at` reset là sai sau phase này, và thời lượng lấy từ đâu (planner chốt).** Đáp án luyện tập sống
   trong React state (F5 = làm lại từ đầu trên CÙNG hàng dở). Chỉ client biết phiên HIỆU LỰC bắt đầu lúc nào ⇒
   **client báo `durationSeconds`** (từ lúc màn `doing` mount tới lúc bấm nộp/tự nộp), **server kẹp**
   `[0, least(now() − started_at, trần)]`, trần = 7200 (full) / 10800 (part — khớp CHECK `self_timer_seconds`).
   `started_at` thành mốc bất biến "mở lần đầu" → là cận trên trung thực cho phép kẹp. NEVER #4 cũ đã bỏ ở phase 01;
   luyện tập không có động cơ gian lận đáng kể, kẹp đủ chặn số rác.
   Phương án server tự đo (thêm cột `last_opened_at`) bị loại: hai cột cho một con số, và vẫn tính cả thời gian chờ tải đề.
2. **Backfill trung thực có sẵn:** với lượt ĐÃ nộp, `started_at` hiện tại CHÍNH LÀ mốc mở phiên cuối (do reset) ⇒
   `duration_seconds = least(greatest(extract(epoch from submitted_at − started_at), 0), 10800)` đúng cho dữ liệu cũ.
3. **Đồng hồ full test chung:** `useTwoPhaseSession` thêm chế độ `totalLimitSeconds`: mốc = lúc HS bấm "Bắt đầu" phần Nghe
   (user gesture, §6); `remaining = 7200 − elapsed` hiển thị suốt cả hai phase; về 0 ở bất kỳ phase nào → `onTimeUp` (tự nộp).
   Trần phase Nghe = `min(tổng audio, 7200)`. Không dùng `exams.duration_listening/reading` nữa (cột giữ, xem phase 01 KI 9).
   `practice-start` với `scope='full'` bỏ qua `selfTimerSeconds` client, ghi `self_timer_seconds = 7200` (hàng tự mô tả giới hạn).
4. **Bỏ qua vs Sai:** `practice_answers` chỉ có hàng cho câu đã trả lời ⇒ payload `selected = null` ⇔ Bỏ qua,
   `isCorrect = false` ⇔ Sai. Hàm thuần `summarize-practice-result.ts` (không React) tính đúng/sai/bỏ qua tổng + theo part →
   test bằng Node (`verify:practice-result-summary`).
5. **Tái dùng thay vì viết lại:** [Chi tiết] mở `Sheet` (`ui/sheet.tsx`) chứa `ReviewGroupCard` (phase 02, mode `review`) của
   group chứa câu đó → passage/ảnh/audio/transcript/giải thích có sẵn. Lưới đáp án là component mới gọn (ô số câu + chọn/đúng).
   `AnswerReview`/`ReviewNavigator`/`ScoreLine`/`score-summary`/`part-breakdown`: file nào hết import sau phase này → xoá
   (A1 giữ `result/components/*` để TÁI DÙNG, không để lưu niệm — refinement, không đảo quyết định).
6. **Thứ tự lịch sử** khi `started_at` bất biến: lượt mở tuần trước nộp hôm nay phải lên đầu ⇒ `list-action.ts` order
   `submitted_at desc nulls last, started_at desc`; cột "Ngày" = `submitted_at ?? started_at`; thời gian = `duration_seconds` ("—" nếu null).
7. Không có "làm lại câu sai" (B3). Nút hiện có "Luyện lại" + "Về trang đề" giữ nguyên.

## Requirements

- Full test: màn "Làm full test" (phase 02) → bấm Bắt đầu → vào thẳng, không PartPicker; header đếm ngược 120:00 cả lúc Nghe; 0 → tự nộp, không hỏi.
- Part: PartPicker như cũ. Mọi scope gửi `durationSeconds` khi nộp.
- Trang kết quả:
  - Thẻ tổng: "Kết quả x/y", "Độ chính xác p%" (x/y), "Thời gian hh:mm:ss"; full test thêm điểm quy đổi L/R/tổng (nếu có).
  - 3 thẻ: Đúng · Sai · Bỏ qua (số câu).
  - "Phân tích chi tiết" theo Part: Part | Đúng | Sai | Bỏ qua | Độ chính xác | chip số câu (xanh đúng/đỏ sai/xám bỏ qua).
  - "Đáp án": lưới theo part, mỗi ô `số câu · bạn chọn → đáp án` + [Chi tiết].
- Bảng "Kết quả làm bài của bạn": ngày · badge part (hoặc "Full test") · x/y · thời gian · "Xem chi tiết" → `/history/:attemptId`.

## Architecture

### Migration `20260926090000_practice_duration.sql`

```sql
alter table public.practice_attempts
  add column duration_seconds integer check (duration_seconds between 0 and 10800);
update public.practice_attempts
   set duration_seconds = least(greatest(extract(epoch from submitted_at - started_at)::int, 0), 10800)
 where submitted_at is not null;

create or replace function public.practice_start_attempt(... integer[] ...)   -- chép bản phase 01, đổi:
  --   full: v_timer := 7200 (bỏ qua p_self_timer)
  --   on conflict ... do update set self_timer_seconds = excluded.self_timer_seconds   -- KHÔNG đụng started_at
drop function public.grade_practice_attempt(uuid, jsonb);
create function public.grade_practice_attempt(p_attempt_id uuid, p_answers jsonb, p_duration_seconds integer default null)
  -- thân như cũ; thêm trước update cuối:
  -- v_duration := least(greatest(coalesce(p_duration_seconds, 0), 0),
  --                     floor(extract(epoch from now() - v_attempt.started_at))::int,
  --                     case when v_attempt.scope = 'full' then 7200 else 10800 end);
  -- update ... duration_seconds = v_duration
  -- nhánh idempotent (đã nộp) trả thêm 'durationSeconds' từ hàng, không ghi lại
revoke/grant: chỉ service_role (y bản cũ).
```

### Edge contracts

| Function | Đổi |
|---|---|
| `practice-start` | Trả thêm `timeLimitSeconds` (`7200` full / `self_timer_seconds` part / `null`). Full: không validate `selfTimerSeconds`. |
| `practice-submit` | Body thêm `durationSeconds?: integer ≥ 0` (không phải số → 400); truyền `p_duration_seconds`. |
| `_shared/practice-review-payload.ts` | Select `duration_seconds, started_at`; payload thêm `durationSeconds: number \| null`, `startedAt`. |
| `practice-history?action=list` | Select + trả `duration_seconds`; order theo KI 6. |

### Frontend

```
src/features/result/practice-result/            (MỚI — presentational, KHÔNG import features/teacher, @tanstack, identity)
  summarize-practice-result.ts   (thuần) → {correct, wrong, skipped, total, accuracy, byPart[{part, correct, wrong, skipped, questionNos[]}]}
  practice-result-view.tsx       ← props {result, actions?: ReactNode}
    ├─ result-summary-card.tsx   x/y · % · thời gian (+ điểm quy đổi nếu full)
    ├─ result-outcome-cards.tsx  Đúng / Sai / Bỏ qua
    ├─ part-analysis-table.tsx   bảng theo Part + chip số câu
    ├─ answer-grid.tsx           ô từng câu + [Chi tiết]
    └─ question-detail-sheet.tsx Sheet → ReviewGroupCard (group chứa câu)
  (thời gian hiển thị bằng `formatCountdown` có sẵn ở `features/exam/timer-math.ts` — h:mm:ss; null → "—". KHÔNG file format mới)
Dùng ở: practice-review.tsx (sau nộp) · practice-attempt-detail-view.tsx (/history/:id) · phase 05 (GV)
```
- `use-two-phase-session.ts`: tham số `totalLimitSeconds: number | null`; khi có → đồng hồ chung (KI 3), thay `readingLimitSeconds`.
- `practice-doing-view.tsx`: full → `totalLimitSeconds = FULL_TEST_SECONDS`; mount time → `durationSeconds` khi nộp (một chỗ, truyền xuống 3 session).
- `use-practice-flow.ts`: full test gọi `startPractice(exam, null, null)` thẳng (bỏ `picking`).

## Related Code Files

### Tạo
- `supabase/migrations/20260926090000_practice_duration.sql`
- `src/features/result/practice-result/summarize-practice-result.ts`
- `src/features/result/practice-result/{practice-result-view,result-summary-card,result-outcome-cards,part-analysis-table,answer-grid,question-detail-sheet}.tsx`
- `scripts/verify-practice-result-summary.ts` (+ npm `verify:practice-result-summary`, thêm vào `verify:offline`)

### Sửa
- `supabase/functions/{practice-start/index.ts,practice-submit/index.ts,practice-history/list-action.ts,_shared/practice-review-payload.ts}`
- `src/features/practice/{practice-api,practice-types,practice-history-types,use-practice-flow,use-two-phase-session}.ts`
- `src/features/practice/components/{practice-doing-view,practice-two-phase-session,practice-session,practice-listening,practice-review,practice-attempt-detail-view,exam-practice-history,exam-info-tab}.tsx`
- `src/components/practice-history-table.tsx` (thời gian = `duration_seconds`; cột "Xem chi tiết"; ngày = `submitted_at ?? started_at`)
- `supabase/tests/practice-mode.sql` (case mới dưới), `scripts/verify-practice-{functions,flow,scope,history-fn}.ts`
- `package.json`, `CLAUDE.md` (§3 full 120', §4 `duration_seconds`, §10)

### Xoá (nếu hết import sau khi thay — `npm run build`/lint xác nhận)
- `src/features/result/components/{answer-review,review-navigator,score-summary,part-breakdown}.tsx`; `ScoreLine` trong `practice-review.tsx`

## Implementation Steps

1. Migration + SQL test (`practice-mode.sql`): resume lượt dở KHÔNG đổi `started_at`; full ghi `self_timer_seconds=7200`;
   `p_duration_seconds` âm → 0, 99999 → trần, > `now()−started_at` → kẹp; nộp lại (idempotent) không đổi `duration_seconds`; backfill đúng.
2. Edge: 4 file theo bảng contracts. Cập nhật verify practice (submit có/không `durationSeconds`, `timeLimitSeconds`).
3. `summarize-practice-result.ts` + verify script (câu bỏ qua không tính sai; accuracy tổng = đúng/tổng câu phạm vi; theo part đủ 7 part khi full).
4. Đồng hồ: `use-two-phase-session.ts` chế độ tổng; `practice-doing-view.tsx`; flow full không qua picker.
5. Components kết quả; thay trong `practice-review.tsx` + `practice-attempt-detail-view.tsx`; xoá file mồ côi.
6. Bảng lượt: cột thời gian + "Xem chi tiết".
7. `npm run build && npm run lint && npm run verify:offline && npm run test:practice && npm run verify:practice-fn && npm run verify:practice-flow`.

## Todo List

- [x] Migration duration + start/grade RPC + backfill
- [x] SQL test kẹp/idempotent/không reset started_at
- [x] Edge start/submit/list/review payload
- [x] `summarize-practice-result.ts` + verify
- [x] Đồng hồ chung 7200s, tự nộp
- [x] Trang kết quả (5 component + sheet), gắn 2 chỗ dùng
- [x] Bảng lượt: thời gian + Xem chi tiết
- [x] Dọn component hết import; CLAUDE.md
- [ ] **Remote:** `supabase db push` + functions deploy + Vercel (hoãn)

## Success Criteria

```bash
npm run db:reset && npm run test:practice
npm run build && npm run lint && npm run verify:offline       # gồm verify:practice-result-summary
npm run verify:practice-fn && npm run verify:practice-flow && npm run verify:practice-scope && npm run verify:practice-history
```
- Tay: full test — header hiện 120:00 ngay khi bấm Bắt đầu Nghe, vẫn chạy khi sang Đọc; hạ tạm hằng số (dev) xuống 90s → tự nộp đúng lúc về 0.
  Làm Part 5 bỏ trống 3 câu → thẻ Bỏ qua = 3, Sai không gồm 3 câu đó. Mở lượt dở, F5, làm lại 2 phút, nộp → thời gian ≈ 2 phút (không tính từ lần mở đầu).
  Bảng trang đề → "Xem chi tiết" → đúng trang kết quả; [Chi tiết] hiện giải thích + transcript.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Đổi chữ ký `grade_practice_attempt` làm gãy function đang deploy (remote) giữa push và deploy | Cao | Trung bình | Runbook: push → deploy `practice-submit` ngay; hoặc tham số `p_duration_seconds integer default null` để bản cũ vẫn gọi được — CHỌN `default null` (tương thích ngược, không tốn gì) |
| Đồng hồ chung lệch khi tab nền (setInterval bị throttle) | Trung bình | Thấp | Tính `remaining` từ `Date.now() − mốc`, không đếm tick |
| Xoá nhầm component result còn dùng (phase 02 answer tab dùng `ReviewGroupCard`) | Thấp | Trung bình | Chỉ xoá file tsc báo không import; `ReviewGroupCard`/`ReviewQuestionCard` KHÔNG trong danh sách xoá |
| Full test đề thiếu audio | Thấp | Thấp | Nút full test chỉ hiện khi có Nghe + Đọc (logic `showFullTest` hiện có) |

## Security Considerations

- Thời lượng do client báo — chỉ để hiển thị/thống kê luyện tập, không quyết định điểm; server kẹp theo `started_at` + trần.
- Payload kết quả vẫn qua `buildPracticeReviewPayload` (kiểm sở hữu + `submitted_at` theo cấu trúc) — không lối lộ mới.

## Triển khai remote (hoãn)

```bash
supabase db push                                          # 20260926090000 (grade RPC có default → bản function cũ vẫn gọi được)
supabase functions deploy practice-start practice-submit practice-history
vercel --prod --token "$VERCEL_ACCESS_TOKEN"
npm run test:practice:remote
```

## Next Steps

- Phase 05 tái dùng `PracticeResultView` cho GV. Phase 04 KHÔNG phụ thuộc file nào của phase này (chạy song song).
