# Phase 04 — H4 Luyện nghe xuyên đề: tab "Theo Part" trong `/dictation`

**Status: Done 2026-12-24 (đợt 1)**

## Context Links
- [plan.md](plan.md) · biên bản §H4 · CLAUDE.md §2 #2, #5, #7, #8; §8 (`dictation-start` là cổng đọc transcript duy nhất)
- Route: `src/app.tsx`, `src/routes/dictation-section-layout.tsx` (TabBar), `src/routes/student-breadcrumbs.ts` (thứ tự
  pattern quan trọng), `scripts/verify-breadcrumbs.ts`
- Tập đoạn luyện được: `fetchDictationGroupsIfEnabled` (`supabase/functions/_shared/dictation-payload.ts`: Part 1–4,
  `transcript is not null`, đề `is_disabled = false`); `assertPayloadKeysSubset` cùng file
- Nhãn/độ dài hiện có: `src/features/dictation/components/dictation-group-picker.tsx` (`PART_TITLE`, `itemLabel(part,
  i+1)` đếm trong Part, `formatDuration`); tiến độ "tốt nhất" ở `use-dictation-exam-progress.ts`
- Bảng `dictation_attempts` (`20260927090000_dictation_attempts.sql`, index `(student_id, submitted_at desc)`)
- Mẫu function học viên: `supabase/functions/practice-hub/index.ts`; mẫu e2e: `scripts/verify-dictation-fn.ts`

## Overview
- Priority P2 · Done (đợt 1) · 6h · không phụ thuộc · song song với 01, 02, 03.
- Route mới `/dictation/parts` (tab "Theo Part" giữa "Theo đề" và "Lịch sử"): danh sách đoạn Part 1–4 có audio của mọi
  đề đang hiện, lọc Part + "Chỉ đoạn chưa làm", 20/trang, trạng thái điểm tốt nhất. Bấm → `/dictation/:examId/:groupId`
  (route có sẵn, KHÔNG làm màn làm bài mới).

## Key Insights
- Function MỚI `dictation-segments` (planner chốt e): gate `is_disabled` (luật luyện MỚI, NEVER #8), khác luật lịch sử
  của `dictation-history` → không trộn chung một function. Không có `action` → không thêm cặp vào `verify-action-contract`.
- Phân trang xuyên đề + JOIN tiến độ + `count(*) over ()` → RPC SQL một round-trip (bài học row-cap). RPC SELECT tường
  minh, KHÔNG có cột `transcript`/`dictation_template`; `transcript is not null` chỉ là điều kiện lọc.
- Tập đoạn PHẢI khớp `fetchDictationGroupsIfEnabled` (+ `audio_url is not null` theo "có audio"), không thì link dẫn tới
  đoạn mà `/dictation/:examId/:groupId` không tìm thấy. `seq` = `row_number() over (partition by exam_id, part order by
  order_index)` tính TRƯỚC khi lọc audio → khớp nhãn "Câu n / Hội thoại n / Bài nói n" của màn chọn đoạn theo đề.
- Điểm tốt nhất: lượt có `correct_count` lớn nhất (hoà → mới nhất), trả `correct` + `blanks_total` của lượt đó (gần
  cách `use-dictation-exam-progress` đang hiện "tốt nhất a/b").
- Bộ lọc + trang nằm trên URL (`?part=3&todo=1&page=2`): vào làm một đoạn rồi Back quay lại đúng chỗ.
- Static `/dictation/parts` thắng dynamic `/dictation/:examId` trong react-router; nhưng `STUDENT_BREADCRUMBS` khớp
  TUẦN TỰ → pattern mới phải đứng TRƯỚC `/dictation/:examId` (cùng lý do comment của `/dictation/history`).
- Function mới = thêm `[functions.dictation-segments] verify_jwt = false` vào `supabase/config.toml` + runbook (05).

## Requirements
**Backend** — migration `20261224110000_dictation_segments_page.sql` (`language sql stable security definer set
search_path = ''`; revoke public/anon/authenticated; grant service_role):
```sql
dictation_segments_page(p_student_id uuid, p_part smallint, p_unattempted_only boolean, p_limit integer, p_offset integer)
returns table (group_id uuid, exam_id uuid, exam_title text, part smallint, seq integer, audio_duration_seconds integer,
               attempt_count integer, best_correct integer, best_total integer, total_count bigint)
-- eligible: question_groups g JOIN exams e (e.is_disabled = false) where g.part between 1 and 4 and g.transcript is not null,
--           seq = row_number() over (partition by g.exam_id, g.part order by g.order_index)
-- counts/best: dictation_attempts where student_id = p_student_id (distinct on group_id order by correct_count desc, submitted_at desc)
-- filtered: g.audio_url is not null AND (p_part is null or part = p_part) AND (not p_unattempted_only or attempt_count = 0)
-- order by e.created_at desc, e.id, part, seq; limit least(coalesce(p_limit,20),50) offset greatest(coalesce(p_offset,0),0)
```
- Function `dictation-segments` (POST `{ identityToken, part?: 1|2|3|4|null, unattemptedOnly?: boolean, page?: 1..1000 }`):
  `resolveIdentity` → `rejectIdentity()` (403); tham số sai → 400; trả
  `{ segments: [{ groupId, examId, examTitle, part, seq, audioDurationSeconds, attempts, best: {correct,total} | null }],
  page, pageSize: 20, total }`; mỗi phần tử qua `assertPayloadKeysSubset` (allowlist đúng 8 khoá trên).

**Frontend**
1. TabBar: "Theo đề" (`/dictation`) · "Theo Part" (`/dictation/parts`) · "Lịch sử" (`/dictation/history`).
2. Hàng lọc: chip "Tất cả" / "Part 1" … "Part 4" (`FilterChip`, `role=tablist`) + chip bật/tắt "Chỉ đoạn chưa làm".
   Đổi lọc → `page=1`. Trang vượt tổng → về 1 (khuôn `practice.tsx`).
3. Card đoạn (`button` cả card, lưới `sm:grid-cols-2`): badge Part màu riêng (P1 primary-soft, P2 success-soft, P3
   accent-pink-soft, P4 amber như khung cảnh báo sẵn có) + "Part X · {PART_TITLE}"; nhãn `Câu n | Hội thoại n | Bài
   nói n`; nguồn `"{examTitle} · Part X"`; độ dài `m:ss`; trạng thái "Chưa làm" hoặc "Đã làm {k} lần · tốt nhất a/b"
   (viền success khi đã làm, như màn chọn đoạn).
4. Rỗng: "Chưa có đoạn nghe nào." / có lọc: "Không có đoạn nào khớp bộ lọc." Lỗi: khung destructive. `need-identify`
   → về `/` (như `DictationHub`). `NumericPagination` 20/trang.

## Architecture
```
DictationSectionLayout (TabBar 3 tab) ─▶ /dictation/parts ─▶ DictationPartsPage (đọc/ghi URL params)
   └─ useDictationSegmentsPage({part, unattemptedOnly, page}) ─▶ dictation-segments ─▶ rpc dictation_segments_page
        └─ <DictationSegmentsView> ─ chip lọc ─ <DictationSegmentCard> × ≤20 ─ NumericPagination
              └─ click ─▶ /dictation/:examId/:groupId  (DictationExamLayout + dictation-start có sẵn)
```

## Related Code Files (sở hữu của phase này)
**Tạo:** `supabase/migrations/20261224110000_dictation_segments_page.sql` · `supabase/functions/dictation-segments/index.ts`
· `supabase/tests/dictation-segments-page.sql` · `scripts/verify-dictation-segments-fn.ts` ·
`src/features/dictation/dictation-group-label.ts` (`PART_TITLE`, `dictationItemLabel`, `formatAudioDuration` — tách từ
group picker) · `src/features/dictation/dictation-segments-api.ts` · `src/features/dictation/use-dictation-segments-page.ts`
· `src/features/dictation/components/{dictation-part-badge,dictation-segment-card,dictation-segments-view}.tsx` ·
`src/routes/dictation-parts.tsx`

**Sửa:** `src/app.tsx` (route trong `DictationSectionLayout`) · `src/routes/dictation-section-layout.tsx` ·
`src/routes/student-breadcrumbs.ts` · `scripts/verify-breadcrumbs.ts` · `supabase/config.toml` ·
`src/features/dictation/components/dictation-group-picker.tsx` (import helper nhãn, không đổi hiển thị) ·
`src/features/dictation/dictation-types.ts` (`DictationSegment`, `DictationSegmentsPage`) ·
`src/routes/dictation-group-doing.tsx` + `src/routes/dictation-group-result.tsx` (đường về Theo Part, U2)

**Không đụng:** `dictation-exam-picker.tsx`, `dictation.tsx` (02), `dictation-player.tsx` (01), `package.json`,
`CLAUDE.md`, `docs/deployment.md` (05).

## Implementation Steps
1. Migration + `npx supabase migration up` (`--include-all` nếu phase 02/03 chưa áp). `dictation-segments-page.sql`
   (transaction, rollback; đề test `created_at = '2100-01-0X'` để đứng đầu, không phụ thuộc dữ liệu thật): đề A có Part 1
   ×2 (một nhóm không audio), Part 3 ×1, Part 5 ×1, một nhóm Part 2 không transcript; đề B bị ẩn → không hàng nào của B;
   không Part 5; nhóm thiếu audio/transcript bị loại; `seq` khớp đếm có-transcript; 2 lượt của em → `attempt_count = 2`,
   best = lượt nhiều câu đúng nhất; `p_unattempted_only` loại đoạn đã làm; `p_part` lọc đúng; em khác không thấy tiến độ;
   `total_count` ≥ số đoạn test; hàm không có cột tên `transcript`/`dictation_template` (kiểm `pg_get_function_result`);
   anon/authenticated không execute.
2. `dictation-segments/index.ts` + `config.toml`; `deno check`/`deno lint`; `npx supabase functions serve`.
3. `verify-dictation-segments-fn.ts` (khuôn `verify-dictation-fn.ts`): 200 + đúng shape; KHÔNG khoá ngoài allowlist,
   JSON body không chứa chuỗi transcript mẫu của fixture (đối chứng dương: `dictation-start` có chứa); ẩn đề → đoạn biến
   mất; token rác → 403; part=5/`page=0`/`unattemptedOnly='x'` → 400; nộp một lượt qua `dictation-submit` → đoạn đó có
   `best`, lọc chưa làm loại nó; không ghi gì (đếm `dictation_attempts` trước/sau).
4. `dictation-group-label.ts` + đổi `dictation-group-picker.tsx` sang import (hiển thị y nguyên).
5. Types, API (`fetch` thuần, AbortSignal, 403 → `IdentityExpiredError` như `practiceHub`), hook state thuần (KHÔNG TanStack).
6. Components + `dictation-parts.tsx`; route trong `app.tsx`; TabBar 3 tab; breadcrumb + case trong `verify-breadcrumbs.ts`
   (`npx tsx scripts/verify-breadcrumbs.ts`).
7. `npm run typecheck && npm run lint && npm run verify:student-bundle`. Test tay: lọc Part/chưa làm/phân trang, bấm đoạn
   → làm → Back về đúng trang + lọc; GV ẩn một đề → đoạn của đề đó biến mất; mobile 375.
8. Đường về Theo Part (U2): card đoạn điều hướng kèm `state: { returnTo: "/dictation/parts?<lọc+trang>" }`;
   `dictation-group-doing.tsx` chuyển tiếp `returnTo` sang `state` của trang kết quả; `dictation-group-result.tsx`:
   "Chọn đoạn khác" → `returnTo` nếu có (chỉ nhận chuỗi bắt đầu bằng `/dictation/parts`), không thì `/dictation/:examId`;
   "Làm lại" giữ `returnTo` trong `state`. Mở thẳng/bookmark (không state) → hành vi cũ.
9. Commit `feat: tab luyện nghe theo part xuyên đề`.

## Todo List
- [x] Migration RPC + test SQL xanh
- [x] Function `dictation-segments` + config + e2e xanh
- [x] Tách helper nhãn khỏi group picker
- [x] Types/API/hook/components/route/tab/breadcrumb
- [x] Đường về Theo Part sau khi nộp (`returnTo` qua `location.state`, sửa `dictation-group-doing.tsx` + `dictation-group-result.tsx`)
- [x] typecheck / lint / `verify:student-bundle` / `verify-breadcrumbs` (trình duyệt: tester chạy, pass)

## Success Criteria (study-context)
- Tab "Theo Part" liệt kê đoạn Part 1–4 có audio của đề đang hiện; lọc Part, chỉ chưa làm, 20/trang, trạng thái điểm
  tốt nhất; link tới `/dictation/:examId/:groupId` (route không đổi).
- Payload không có `transcript`/`dictation_template`; đề ẩn bị loại (NEVER #8) — test SQL + e2e chứng minh.
- Không TanStack ở route học viên; `verify:student-bundle` xanh.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| Tập đoạn lệch `dictation-start` → link hỏng | TB / TB | cùng điều kiện; e2e bấm thử đoạn đầu qua `dictation-start` |
| Lộ transcript qua payload mới | Thấp / Cao | RPC không có cột; allowlist `assertPayloadKeysSubset`; e2e đối chứng âm/dương |
| Breadcrumb hiểu "parts" là examId | TB / Thấp | pattern đứng trước `:examId`; case trong `verify-breadcrumbs` |
| Migration lệch thứ tự ở local khi làm song song | TB / Thấp | `migration up --include-all`; remote đẩy một lần theo thứ tự |
| Danh sách lớn chậm (≈ 300 đề × 54 nhóm) | Thấp / Thấp | window trên ~16K hàng, có index; đo `explain analyze` local, ghi Kết quả |

## Security Considerations
- Gate `identityToken` + `is_disabled = false`; `studentId` chỉ từ `resolveIdentity` (NEVER #7); function KHÔNG đọc
  `questions` (NEVER #2 giữ nguyên: đọc qua RPC service_role, không PostgREST từ client). Đáp án ô vẫn chỉ về qua
  `dictation-submit` (§8). RPC chỉ `service_role`.

## Rollback
- `vercel rollback` (tab biến mất); `supabase functions delete dictation-segments`; RPC để lại vô hại hoặc migration drop.

## Next Steps
- Phase 05: CLAUDE.md (NEVER #8 thêm `dictation-segments`, §8), runbook, wire test vào `package.json`.

## Kết quả
- SQL test 22/22 xanh; e2e `verify-dictation-segments-fn.ts` xanh; typecheck/lint/student-bundle/breadcrumbs/action-contract xanh. Thêm `src/features/dictation/dictation-return-to.ts` (helper `readReturnTo`, chỉ nhận `/dictation/parts[?…]`). Tester trình duyệt: lọc Theo Part + quay về đúng lọc sau nộp, payload không có transcript — pass. `explain analyze` chưa chạy.
