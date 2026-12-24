# Phase 02 — H2 Card đề ngang + panel lịch sử + số đề theo tag

**Status: Done 2026-12-24 (đợt 1)**

## Context Links
- [plan.md](plan.md) · biên bản §H2 · handoff `plans/reports/handoff-261208-1047-ui-polish-session.md` §3.1 (lưới vuông cũ)
- Hub: `src/routes/practice.tsx`, `src/features/practice/components/{practice-hub-view,exam-card,tag-filter-bar}.tsx`,
  `src/features/practice/use-practice-hub-page.ts`, `src/features/practice/use-practice-history.ts`, `exam-progress.ts`
- `/dictation`: `src/routes/dictation.tsx`, `src/features/dictation/components/dictation-exam-picker.tsx`
- Backend: `supabase/functions/practice-hub/index.ts`, RPC `practice_hub_page`
  (`supabase/migrations/20260925090000_exam_tags_and_hub_page.sql`), test `supabase/tests/exam-tags-and-hub-page.sql`
- Full test: `buildPracticeDoSearch` (`practice-step-params.ts`), dialog mẫu `src/components/leave-attempt-confirm-dialog.tsx`

## Overview
- Priority P2 · Done (đợt 1) · 5h · không phụ thuộc · song song với 01, 04 · phase 03 chờ phase này.
- `/practice`: card ngang 1→2 cột, 2 nút trên card, dialog full test, panel "Lịch sử gần đây" sticky phải từ `lg`.
  Chip tag kèm số đề. `/dictation` (danh sách theo đề) dùng cùng card với một nút "Nghe điền từ".

## Key Insights
- `PracticeHubView` ĐÃ gọi `usePracticeHistoryList(null)` (tiến độ trên card) → panel dùng lại đúng state đó, 0 request thêm.
  Hàng về sắp `submitted_at desc` (nulls last), tối đa 200.
- `buildPracticeDoSearch(null, null)` = `''` → full test là `/practice/:id/do`. Huỷ dialog chỉ đóng dialog: lượt CHỈ được
  tạo khi `/do` gọi `practice-start` → huỷ không tạo lượt.
- Đổi API `ExamCard` (bỏ `onOpen`, thêm slot nút) sẽ làm `dictation-exam-picker.tsx` hỏng compile → phase này sở hữu luôn
  file đó (Q1 của plan).
- Số đề theo tag: thay `admin.from('tags')…` bằng RPC đếm trong MỘT truy vấn (bài học row-cap của `practice_hub_page`).
  Đếm theo `listeningOnly` của request để số trên chip khớp danh sách bấm ra (planner chốt a). ẨN tag `examCount = 0` (U1), trừ tag đang chọn.
- Điều kiện "đủ Nghe + Đọc" đang lặp ở `exam-info-tab.tsx` → tạo helper `canStartFullTest` (H3 dùng lại; KHÔNG refactor
  `exam-info-tab.tsx` ở phase này — file của H3).
- `scopeLabel` đang cục bộ trong `practice-history-table.tsx` → chuyển sang `exam-progress.ts` (export từ file `.tsx`
  component dính cảnh báo react-refresh).
- `<main>` của app shell là khung cuộn (`overflow-y-auto`) → `lg:sticky lg:top-4 lg:self-start` bám đúng khung đó.
- Hub vừa được tinh chỉnh 2026-12-08 → chụp ảnh 375/1024/1440 gửi user duyệt trước khi chốt (ảnh KHÔNG vào repo — repo PUBLIC).

## Requirements
**Hành vi**
1. Card ngang (`Card` hàng ngang): ô icon `FileText` · tiêu đề (`line-clamp-2`) · meta `"{n} câu · 120 phút"` (vế 120
   phút chỉ khi `canStartFullTest`) · tag (`Badge muted`) + Nghe/Đọc · trạng thái tiến độ như cũ · hàng nút.
   Toàn card KHÔNG còn là `<button>` (tránh lồng phần tử tương tác).
2. Hub: nút "Full test" (chỉ khi `canStartFullTest`) → dialog; nút "Luyện Part" → `/practice/:examId`.
3. Dialog (radix `AlertDialog`, khuôn `leave-attempt-confirm-dialog`): tiêu đề "Làm full test: {title}"; 4 dòng:
   `{questionCount} câu (Nghe + Đọc)` · "Đồng hồ {FULL_TEST_SECONDS/60} phút chạy liên tục, hết giờ tự nộp" · "Audio tự
   phát theo thứ tự, không tua lại được" · "F5 hoặc đóng tab: mất đáp án đang làm, nhưng đồng hồ vẫn chạy". Nút
   "Huỷ" / "Bắt đầu" → `navigate(`/practice/${id}/do${buildPracticeDoSearch(null, null)}`)`.
4. Lưới: `ExamCardGrid` container query 1 cột → 2 cột (bắt đầu `@2xl`, đo lại ở 1024/1280/1440, ghi số vào Kết quả).
5. Bố cục hub: `grid lg:grid-cols-[minmax(0,1fr)_18rem] gap-6`; cột trái = lọc + tìm + lưới + phân trang; `aside`
   `hidden lg:block lg:sticky lg:top-4 lg:self-start`.
6. Panel "Lịch sử gần đây": ≤ 5 lượt ĐÃ NỘP mới nhất; mỗi dòng là `Link` → `/history/:attemptId`: tên đề (1 dòng),
   `"{Full test | Part 1, 3} · {785 điểm | 12/37 đúng} · dd/MM"`. Cuối: "Xem tất cả" → `/history`. Loading "Đang tải…",
   lỗi = câu mờ (không chặn hub), rỗng "Chưa có lượt nào đã nộp."
7. Chip tag: `"{name} · {examCount}"` (`tabular-nums`) khi có `examCount`; "Tất cả" không số. Function cũ chưa trả
   `examCount` → chỉ hiện tên. Tag `examCount === 0` bị ẩn, TRỪ tag đang chọn (`activeTagId`) để còn bỏ chọn được (U1).
8. `/dictation` danh sách đề: cùng card (không trạng thái tiến độ, meta chỉ `"{n} câu"`), một nút "Nghe điền từ" →
   `/dictation/:examId`.

**Backend**: response `tags[]` thêm `examCount` (additive). Phi chức năng: file < 200 dòng, chữ tiếng Việt, không lib mới.

## Architecture
```
practice.tsx ── usePracticeHubPage ──▶ practice-hub ──▶ rpc practice_hub_tags(p_listening_only)  (MỚI)
     │                                              └─▶ rpc practice_hub_page(...)               (giữ nguyên)
     └─ <PracticeHubView onOpenExam onStartFullTest>
          ├─ usePracticeHistoryList(null) ─┬─▶ progress (card)
          │                                └─▶ <RecentHistoryPanel state>   (aside, lg+)
          ├─ <TagFilterBar> (examCount) · <ExamSearchInput> · <ExamCardGrid><ExamCard actions=…/></ExamCardGrid>
          └─ <FullTestConfirmDialog exam open onCancel onStart>
dictation.tsx ── <DictationExamPicker> ── <ExamCard actions={<Button>Nghe điền từ</Button>}/>
```
RPC (migration `20261224090000_practice_hub_tag_counts.sql`, `language sql stable security definer set search_path = ''`):
```sql
practice_hub_tags(p_listening_only boolean) returns table (id uuid, name text, exam_count integer)
-- tags t LEFT JOIN exam_tags LEFT JOIN exams e ON e.is_disabled = false
--   AND (not p_listening_only OR exists(question_groups g where g.exam_id = e.id and g.audio_url is not null))
-- group by t.id, t.name order by t.name; count(e.id). Điều kiện audio PHẢI khớp has_listening của practice_hub_page.
-- revoke all … from public, anon, authenticated; grant execute … to service_role.
```

## Related Code Files (sở hữu của phase này)
**Tạo:** `supabase/migrations/20261224090000_practice_hub_tag_counts.sql` ·
`src/features/practice/exam-capabilities.ts` (`examHasReading`, `canStartFullTest`) ·
`src/features/practice/components/full-test-confirm-dialog.tsx` · `src/features/practice/components/recent-history-panel.tsx`

**Sửa:** `supabase/functions/practice-hub/index.ts` · `supabase/tests/exam-tags-and-hub-page.sql` ·
`scripts/verify-practice-flow.ts` (mục hub) · `src/features/practice/practice-types.ts` (`PracticeTag.examCount?: number`) ·
`src/features/practice/components/{exam-card,practice-hub-view,tag-filter-bar}.tsx` · `src/routes/practice.tsx` ·
`src/features/practice/exam-progress.ts` (+`attemptScopeLabel`) · `src/components/practice-history-table.tsx` (import
helper) · `src/features/dictation/components/dictation-exam-picker.tsx`

**Không đụng:** `exam-info-tab.tsx`, `practice-exam-detail.tsx` (03), `dictation-section-layout.tsx` (04), `package.json` (05).

## Implementation Steps
1. Migration + `npx supabase migration up`. Mở rộng `exam-tags-and-hub-page.sql` (trong transaction, tag test riêng):
   2 đề hiện + 1 đề ẩn gắn tag → count 2; đề không audio không tính khi `p_listening_only = true`; tag không đề → 0; anon/
   authenticated không execute được. Chạy `npm run test:hub-page`.
2. `practice-hub/index.ts`: gọi `practice_hub_tags(listeningOnly)` thay truy vấn `tags`; map `{ id, name, examCount }`.
   `deno check` + `deno lint` thư mục function. Thêm vào `verify-practice-flow.ts` mục 3: mọi tag có `examCount` là số;
   đề vừa ẩn không làm tăng count của tag nó. Chạy `npx tsx scripts/verify-practice-flow.ts` (functions serve local).
3. `exam-capabilities.ts`, `attemptScopeLabel` (+ đổi `practice-history-table.tsx` sang import), `PracticeTag.examCount`.
4. `exam-card.tsx`: card ngang + `ExamCardGrid` 1→2 cột; props `{ exam, progress?, showProgress?, showFullTestMeta?,
   actions: ReactNode }`. `tag-filter-bar.tsx`: số đề.
5. `full-test-confirm-dialog.tsx`, `recent-history-panel.tsx` (props `state: ReturnType<typeof usePracticeHistoryList>`,
   dùng `attemptScoreText`, `attemptScopeLabel`).
6. `practice-hub-view.tsx`: bố cục 2 cột, state `confirmExam`, nút trên card, prop `onStartFullTest(examId)`;
   `practice.tsx` truyền callback điều hướng `/do`. `dictation-exam-picker.tsx`: card mới + nút "Nghe điền từ".
7. `npm run typecheck && npm run lint && npm run verify:student-bundle`. Test tay: hub 375/1024/1440 (panel ẩn < lg),
   Full test → Huỷ (kiểm `/history` không có lượt dở mới) → Full test → Bắt đầu → vào `/do` (≤ 2 thao tác); Luyện Part;
   chip số đề; `/dictation` card + nút. Chụp ảnh gửi user duyệt (không commit).
8. Commit `feat: card đề ngang, panel lịch sử gần đây, số đề theo tag`.

## Todo List
- [x] Migration `practice_hub_tags` + test SQL xanh
- [x] `practice-hub` trả `examCount` + e2e mục hub
- [x] `exam-capabilities.ts`, `attemptScopeLabel`, type `examCount`
- [x] Card ngang + lưới 1→2, chip số đề, ẩn tag 0 đề (trừ tag đang chọn)
- [x] Dialog full test, panel lịch sử, bố cục hub
- [x] `/dictation` card mới
- [x] typecheck / lint / `verify:student-bundle`; test tay + ảnh cho user

## Success Criteria (study-context)
- `/practice` card ngang 1→2 cột, Full test (chỉ khi đủ Nghe+Đọc) + Luyện Part; Full test → dialog, Huỷ không tạo lượt,
  Bắt đầu → `/do` qua `buildPracticeDoSearch`.
- Panel sticky phải từ `lg`, ẩn dưới `lg`, không thêm request (Network tab: đúng 1 lần `practice-history` list khi vào hub).
- Chip tag hiện số đề `is_disabled=false`. `/dictation` dùng card mới, một nút "Nghe điền từ".
- Hợp đồng `practice-hub` chỉ thêm field; `verify:student-bundle` xanh.

## Risk Assessment
| Rủi ro | Khả năng / Tác động | Giảm thiểu |
|---|---|---|
| User không ưng bố cục mới (vừa chỉnh 12/08) | TB / TB | ảnh 3 cỡ màn gửi duyệt trước khi merge |
| Frontend mới deploy trước function → không có `examCount` | Thấp / Thấp | field tuỳ chọn, chỉ ẩn số |
| Function mới deploy trước migration → 500 hub | TB / Cao | runbook 05: `db push` TRƯỚC `practice-hub` |
| Count lệch danh sách (điều kiện audio khác `practice_hub_page`) | Thấp / TB | cùng biểu thức `audio_url is not null`; test SQL đối chứng |

## Security Considerations
- RPC chỉ `service_role`; chỉ đếm `is_disabled=false` (NEVER #8 — không lộ đề ẩn, kể cả qua con số). Panel dùng dữ liệu
  lịch sử của chính em (studentId từ token). Không TanStack ở route HS (§7).

## Rollback
- `vercel rollback`; deploy lại `practice-hub` bản trước (RPC mới để lại vô hại, hoặc migration drop riêng).

## Next Steps
- Phase 03 dùng `FullTestConfirmDialog` + `canStartFullTest`. Phase 05: runbook deploy.

## Kết quả
- Lưới 1→2 cột bắt đầu `@2xl` (container 672px): 375 và 1024 = 1 cột (cột trái ~424px ở 1024), 1440 = 2 cột (~840px). Panel hiện từ `lg` (1024), ẩn ở 375.
- Ngoài danh sách file của phase: `src/features/home/components/home-exam-shelves.tsx` cũng dùng `ExamCard` → đổi sang `actions` (một nút "Mở đề") và nới ô kệ `w-44/w-52` → `w-72/w-80` cho vừa card ngang.
- Ảnh 375/1024/1440 + dialog + /dictation lưu ở scratchpad (không vào repo); chưa commit theo chỉ đạo.
