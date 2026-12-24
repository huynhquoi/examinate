# Phase 09 — Trang chủ gọn: banner + chuỗi ngày, vào luyện nhanh, tiến độ + mục tiêu, tiếp tục học (K1–K5)

## Context Links
- [plan.md](plan.md) "Decisions đợt 4 (K)" · ảnh mẫu 4/5 (chỉ bố cục; KHÔNG linh vật, KHÔNG XP, không chép chữ)
- Hiện tại: `src/routes/student-home.tsx` + `src/features/home/components/home-{welcome,hero,stats,vocab-review,quick-links,
  exam-shelves}-card|links|shelves.tsx`, `latest-practice.ts`, `student-home-api.ts`, `use-student-home.ts`
- Backend: `supabase/functions/student-home/{index,home-stats,home-latest,home-shelves}.ts`; vocab chấm ôn
  `supabase/functions/vocab/review-action.ts` (chỉ có `vocab_cards.last_review_at`, KHÔNG có nhật ký ôn)
- Nguồn sự kiện: `practice_attempts` (`submitted_at`, `duration_seconds`) + `practice_answers` (câu đã trả lời) ·
  `study_checks` (07: `part`, `question_count`, `seconds`, `checked_at`) · `dictation_attempts` (`submitted_at`,
  `duration_seconds`) · `vocab_review_events` (MỚI, phase này)
- Card + dialog: phase 06 (`practice-exam-card.tsx`, `exam-mode-dialog.tsx`, `progress-ring.tsx`, `exam-activity.ts`)

## Overview
- Priority P2 · Done 2026-12-24 · 8h · backend sau 07 (cần `study_checks`) · frontend sau 06; link study cần route của 08 ·
  song song 08, 10.
- THAY 6 khối hiện tại bằng 5 khối: Banner chào · Vào luyện nhanh · Tiến độ học tập (gộp K3+K4) · Tiếp tục học · Kệ đề.

## Key Insights
- Đếm "từ đã ôn" theo kỳ và chuỗi ngày cần NHẬT KÝ: `last_review_at` bị ghi đè mỗi lần ôn → bảng append-only
  `vocab_review_events`; backfill 1 hàng/thẻ từ `last_review_at` (giữ được ít nhất ngày ôn gần nhất — ghi rõ là thiếu).
- Luyện tập không có đồng hồ → thời gian học lấy `study_checks.seconds` (client đo mỗi nhóm, server kẹp [0, 900]) — chỉ
  hiển thị, đúng luật `duration_seconds` §7. Thi thử/nghe điền từ: `duration_seconds` đã kẹp.
- MỘT RPC trả cả 4 kỳ + mục tiêu hôm nay + chuỗi ngày → đổi tab không gọi lại. Nhận `p_now timestamptz default now()`
  để test SQL ghim giờ quanh nửa đêm `Asia/Saigon` (UTC+7, không DST).
- Luật LỊCH SỬ: không lọc `is_disabled` (như `/history`); `studentId` chỉ từ `resolveIdentity`.
- Phiên Luyện tập dở + vocab đến hạn đã có sẵn: `practice-history` list (`studySessions`, 07) mà trang chủ đã gọi, và
  `stats.vocabDue` → khối Tiếp tục học/CTA banner không thêm request. Giữ nguyên field cũ của payload (`stats`,
  `latestAttempt`) cho frontend cũ đang cache; dọn sau (follow-up).

## Requirements
**Backend** — migration `20261224130000_student_home_progress.sql`:
```sql
vocab_review_events(id, student_id → students cascade, card_id → vocab_cards on delete set null,
  reviewed_at timestamptz not null default now())  -- RLS, không policy, chỉ service_role; index (student_id, reviewed_at)
-- backfill: insert (student_id, id, last_review_at) from vocab_cards where last_review_at is not null
student_home_progress(p_student_id uuid, p_now timestamptz default now()) returns jsonb
-- ngày = (ts at time zone 'Asia/Saigon')::date; today = (p_now at time zone 'Asia/Saigon')::date
-- periods {today, d7 (today-6..today), d30, all}: seconds (attempt+dictation+study_checks), questions (practice_answers
--   của lượt đã nộp + sum study_checks.question_count), vocabReviews, dictationGroups
-- goalsToday: reading/listening câu (part 5–7 / 1–4, cả 2 nguồn), vocab (events), dictation (lượt)
-- streak: ngày hoạt động = distinct date từ 4 nguồn; current = chuỗi liền kết thúc hôm nay, hoặc hôm qua nếu hôm nay
--   chưa có; longest = đảo dài nhất (gaps-and-islands). security definer, search_path '', chỉ service_role.
```
`vocab/review-action.ts`: sau update thành công → insert event (lỗi insert chỉ log mã, không làm hỏng lượt ôn).
`student-home`: thêm `progress` (RPC) vào payload (additive). Mục tiêu CỐ ĐỊNH ở client: Đọc 30 câu, Nghe 30 câu, Từ
vựng 20 từ, Nghe điền từ 3 đoạn (không bảng).
**Frontend** (thứ tự khối)
1. **Banner**: "Chào {tên}" + 2 chip "Chuỗi {n} ngày" / "Dài nhất {m} ngày" + MỘT nút chính: "Tiếp tục" (phiên Luyện
   tập dở mới nhất → `/practice/:id/study?parts=`) nếu có, không thì "Thi thử" → `/practice`.
2. **Vào luyện nhanh** (6 ô icon, lưới 2→3→6 cột): Thi thử → `/practice` · Nghe Part 1–4 · Đọc Part 5–7 · Nghe điền từ →
   `/dictation` · Sổ từ → `/vocab` · Lịch sử → `/history`. Nghe/Đọc → `/practice/:id/study?parts=1,2,3,4|5,6,7` trên
   "đề gợi ý" = đề của phiên Luyện tập dở mới nhất có giao các Part đó, không thì đề đầu kệ "Đề mới nhất" (Nghe: đề
   `hasListening`); không có đề → `/practice` (planner chốt).
3. **Tiến độ học tập** (một card): tab Hôm nay / 7 ngày / 30 ngày / Tất cả → hàng 4 số: Thời gian học (`1h 05m`), Câu
   đã luyện, Từ đã ôn, Đoạn nghe đã làm. Dưới: 4 thẻ mục tiêu HÔM NAY (icon, `x / mục tiêu`, thanh, "Còn N" hoặc "Đạt
   mục tiêu", mũi tên → đích như ô nhanh). Một dòng nhắc cho kỹ năng đầu tiên (Đọc → Nghe → Từ vựng → Nghe điền từ)
   hôm nay = 0 + nút tới đích đó; mọi kỹ năng đã có → ẩn dòng.
4. **Tiếp tục học** (2 card): phiên Luyện tập dở (ring % + tên đề + "Luyện tập · Part 1 · 1/6 câu" + Tiếp tục; không
   có → câu ngắn + nút "Chọn đề" → `/practice`) · Ôn từ đến hạn ("N từ đến hạn" + Ôn ngay → `/vocab/review`; 0 → "Không
   có từ đến hạn"; `vocabDue` vắng → ẩn card).
5. **Kệ đề** giữ ở cuối (card 06, ẩn hàng link). Xoá welcome/hero/stats/vocab-review/quick-links + `latest-practice.ts`.
Lỗi `progress` (function cũ thiếu field) → ẩn chip chuỗi ngày + card Tiến độ hiện câu mờ; trang vẫn dùng được.

## Architecture
```
StudentHome ─ useStudentHome ─▶ student-home {studentName, stats, shelves, progress?}
            └ usePracticeHistoryList ─▶ {attempts, studySessions} ─▶ exam-activity (dở mới nhất, đề gợi ý)
  HomeGreetingBanner · HomeQuickStartTiles · HomeProgressCard(periods, goals, nudge) · HomeContinueCards · HomeExamShelves
home-goals.ts (thuần): DAILY_GOALS, goalRows(goalsToday), pickNudge(goalsToday), formatStudyTime(sec), suggestStudyExam(...)
```

## Related Code Files (sở hữu)
**Tạo:** `supabase/migrations/20261224130000_student_home_progress.sql` · `supabase/functions/student-home/home-progress.ts`
· `supabase/tests/student-home-progress.sql` · `src/features/home/home-goals.ts` · `scripts/verify-home-goals.ts` ·
`src/features/home/components/{home-greeting-banner,home-quick-start-tiles,home-progress-card,home-goal-card,
home-continue-cards}.tsx`
**Sửa:** `supabase/functions/student-home/index.ts` · `supabase/functions/vocab/review-action.ts` ·
`supabase/tests/schema-invariants.sql` (14 bảng deny-all) · `scripts/verify-rls.ts` · `scripts/verify-vocab-review-fn.ts`
(có event) · `src/features/home/student-home-api.ts` (`HomeProgress`, parse tuỳ chọn) · `src/routes/student-home.tsx` ·
`src/features/home/components/home-exam-shelves.tsx`
**Xoá:** `home-welcome-card.tsx`, `home-hero-card.tsx`, `home-stats-card.tsx`, `home-vocab-review-card.tsx`,
`home-quick-links.tsx`, `src/features/home/latest-practice.ts` (grep trước: không còn import)
**Không đụng:** `app.tsx`/breadcrumb (08), history/panel/vocab UI (10), `package.json`/`CLAUDE.md`/`docs/` (10).

## Implementation Steps
1. Migration + `npx supabase migration up [--include-all]`. `student-home-progress.sql` (transaction + rollback, học viên
   test riêng, `p_now` ghim): lượt nộp 16:59:59Z và 17:00:00Z rơi 2 ngày VN khác nhau; d7 gồm đúng 7 ngày; câu bỏ trống
   không tính; lượt chưa nộp không tính; reset Luyện tập không làm giảm số đã đếm (đọc `study_checks`); streak: hôm nay
   chưa làm + hôm qua có → current giữ; hở 1 ngày → 0; nhiều hoạt động một ngày đếm 1; longest > current; em khác không
   lẫn; đề ẩn vẫn đếm; anon/authenticated không execute; schema-invariants + verify-rls thêm bảng mới.
2. `home-progress.ts` + `index.ts`; `review-action.ts` ghi event; `deno check`/`deno lint`; e2e
   `npx tsx scripts/verify-vocab-review-fn.ts` (một lần ôn → +1 event, 409 conflict → không event).
3. `home-goals.ts` + `verify-home-goals.ts` (`npx tsx`): còn N/đạt, chọn nhắc, format giờ, đề gợi ý.
4. Components + `student-home.tsx` mới; xoá 6 file cũ; mỗi file < 200 dòng.
5. `npm run typecheck && npm run lint && npm run verify:student-bundle`. Test tay 375/1024/1440: số khớp `/history`
   + dictation history trong ngày; đổi tab không gọi mạng; CTA đúng khi có/không phiên dở; dark mode đọc được.
   Ảnh gửi user (không commit) — tiêu chí: ít khối hơn hôm nay, không cuộn ngang ngoài kệ đề.
6. Commit `feat: trang chủ gọn với chuỗi ngày, tiến độ và mục tiêu hôm nay`.

## Todo List
- [x] Migration nhật ký ôn + RPC tiến độ + test SQL (ranh giới ngày, streak)
- [x] student-home `progress`; vocab review ghi event + e2e
- [x] `home-goals.ts` + verify offline
- [x] Khối mới (4 khối sau yêu cầu user, xem Kết quả); xoá file cũ
- [x] typecheck/lint/student-bundle; test tay + ảnh

## Success Criteria (study-context)
- Trang chủ còn 5 khối (banner, vào nhanh, tiến độ, tiếp tục học, kệ đề); không còn hero/welcome/stats/quick-links/
  vocab-review cũ; không XP/linh vật.
- Chuỗi ngày + số theo kỳ đúng theo ngày `Asia/Saigon` (test SQL ghim giờ); 4 mục tiêu cố định có "Còn N"; dòng nhắc.
- Luyện tập vào "câu đã luyện" nhưng KHÔNG vào điểm/H3/trang GV; studentId từ token; không lọc `is_disabled`.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Sai ranh giới ngày (UTC vs VN) | TB/TB | mọi phép ngày qua `at time zone 'Asia/Saigon'`; test 16:59/17:00Z |
| Từ đã ôn trước phase này thiếu | Cao/Thấp | backfill 1 event/thẻ; ghi rõ |
| RPC chậm khi lịch sử dài | Thấp/Thấp | index theo `(student_id, thời điểm)`; `explain analyze` local ghi Kết quả |
| Frontend mới + function cũ | TB/Thấp | `progress` tuỳ chọn, ẩn khối số |

## Security Considerations
- Bảng mới deny-all, RPC chỉ `service_role`, chỉ số liệu của chính em; không đọc nội dung đề. Repo PUBLIC: test SQL
  dùng tên giả.

## Rollback
- `vercel rollback`; deploy lại `student-home` + `vocab` bản trước; bảng/RPC để lại vô hại.

## Kết quả
- Backend: migration `20261224130000_student_home_progress` (bảng `vocab_review_events` deny-all + backfill 1 event/thẻ từ
  `last_review_at`; RPC `student_home_progress(p_student_id, p_now)` service_role only). `student-home` trả thêm `progress`
  (additive, field cũ giữ nguyên, kể cả `shelves` vì ô Nghe/Đọc cần "đề mới nhất"). `vocab` review ghi event (lỗi chỉ log).
  `explain analyze` RPC local ~4ms (dữ liệu nhỏ).
- Test: `student-home-progress.sql` 13/13; `schema-invariants.sql` 35/35 (14 bảng deny-all); `verify-rls` exit 0 (31);
  `verify-vocab-review-fn` exit 0 (38, +event/409 không event); `verify-home-goals` exit 0; deno check/lint sạch;
  typecheck exit 0; lint 0 lỗi (4 warning có sẵn); `verify:student-bundle` exit 0.
- Frontend: banner + chip chuỗi, 6 ô nhanh, card Tiến độ (4 kỳ, 4 mục tiêu cố định, dòng nhắc), Tiếp tục học. Đổi tab
  0 request mạng. Ảnh 375/1024/1440 × sáng/tối (tối ép class `dark` vì app đang tạm tắt dark mode) không cuộn ngang.
- THAY ĐỔI THEO YÊU CẦU USER (2026-12-24): (1) giữ minh hoạ mèo `src/assets/home-hero.svg` trong banner chào (bên phải,
  cố định cao 96/128/144px theo breakpoint); (2) BỎ khối "Bộ đề luyện tập" (xoá `home-exam-shelves.tsx`) → trang chủ còn
  4 khối (tiêu chí 10 thành 4 khối, không kệ đề). Học viên vào đề qua `/practice`.
- Lệch spec: `useExamModeDialog` không còn dùng ở trang chủ (vẫn dùng ở /practice). Phiên dở gợi ý không lọc đề ẩn
  (history list không có cờ) — link study của đề ẩn sẽ bị chặn bởi 08. Chưa có verify e2e riêng cho field `progress` của
  student-home (đã kiểm tay bằng curl + trình duyệt). Backfill chỉ có 1 event/thẻ (thiếu lịch sử ôn cũ).
- Bố cục v2 theo ảnh mẫu (2026-12-24): banner gradient đào, KHÔNG nút (chào + tiêu đề + 2 chip Chuỗi/Dài nhất + mèo); "Bắt đầu luyện tập"
  = ô Thi thử đặc + 5 ô pastel; hai card cạnh nhau từ xl (xếp dọc dưới đó): "Tiến độ học tập" theo kỳ (vòng = trung bình 4 tỉ lệ
  kẹp 1 so với mục tiêu ngày × số ngày, giữa vòng là thời gian học; "Tất cả" không đích → vòng đầy trung tính) + "Mục tiêu hôm nay"
  (4 mục tiêu cố định, pill "Hoàn thành x/4", hàng đạt thì xanh + dấu tick); "Tiếp tục học" giữ bên dưới. RPC: `periods.*.questions`
  → `reading` + `listening` (sửa tại chỗ migration chưa deploy; áp lại local bằng `create or replace`). Bỏ dòng nhắc (không có trong
  ảnh). Mobile: banner xếp dọc, Thi thử trải 2 cột, ô lẻ cuối trải 2 cột, tab kỳ co đều, % pill dưới số đếm; kiểm 360–1440 không cuộn ngang.
