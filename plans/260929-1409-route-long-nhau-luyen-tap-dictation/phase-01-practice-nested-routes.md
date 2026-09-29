# Phase 01 — Route lồng nhau `/practice/:examId`

## Context Links
- [plan.md](plan.md) · [phase 00](phase-00-data-router-and-leave-attempt-guard.md) (guard) · [brainstorm](../reports/brainstorm-260929-1409-route-long-nhau-luyen-tap-dictation.md) (#1–#4)
- CLAUDE.md §3 (full test 7200s, `elapsedSeconds` server), §6 (nút "Bắt đầu"), §7 (state thuần, không TanStack)
- Code hiện tại: `src/routes/practice-exam.tsx`, `src/features/practice/use-practice-flow.ts`, `use-practice-exam-page.ts`

## Overview
- Priority: P2 · Status: pending · Cần phase 00 (hook guard); chạy song song được với 02.
- Thay máy trạng thái `detail → picking → doing → review` (một URL) bằng layout + 4 route con.
  `app.tsx` CHƯA gắn ở phase này (phase 03) — phase này chỉ tạo/sửa component + hook.

## Key Insights
1. `usePracticeExamPage` đã tải đề 1 lần theo `examId` + xử lý `need-identify/unavailable/error` →
   giữ NGUYÊN, chỉ đổi phần render `ready` thành `<Outlet context={{ exam, identityToken }} />`.
2. `useBreadcrumbLabel(exam.title)` gọi ở LAYOUT (sống suốt các bước) → nhãn không nháy khi đổi bước.
3. `practice_start_attempt` là `INSERT … ON CONFLICT` → gọi 2 lần (StrictMode dev mount kép, F5) an toàn,
   cùng hàng lượt. Effect dùng cờ `cancelled` để bỏ response của lần mount đầu.
4. Full test giờ KHÔNG gọi RPC ở trang đề — nút chỉ `navigate('do')`; RPC chạy ở `do`. Prop `starting`
   của `PracticeExamDetail`/`ExamInfoTab` và `starting`/`error` của `PartPicker` thành chết → xoá (YAGNI).
5. `<audio>` nằm trong JSX (`listening-playback-view.tsx`) + cleanup ở `use-sequential-audio.ts:169` →
   unmount `do` = media element bị gỡ khỏi document = trình duyệt pause (HTML spec). Không cần code thêm.
6. Effect bắt đầu lượt phụ thuộc chuỗi `search` (không phụ thuộc mảng `parts`) — mảng mới mỗi render = vòng lặp gọi RPC.
7. **Brainstorm #2 đã đảo:** `do` dùng `useLeaveAttemptGuard` (phase 00) — chặn LUÔN (modal in-app + `beforeunload`),
   thay `beforeunload` chỉ-khi-dirty cũ. `onDirtyChange`/`sessionDirty` thành chết → xoá khỏi `PracticeDoingView` và 3
   component session (mỗi file bớt 1 prop + 1 effect). Các session gọi `onSubmitted` CẢ khi hết giờ tự nộp → một
   điểm `allowLeave()` duy nhất ở `do` phủ cả nộp tay lẫn tự nộp.

## Requirements
- `/practice/:examId` (index): `PracticeExamDetail`; chọn part → `/practice/:id/setup?parts=1,2`; full test → `/practice/:id/do`.
- `setup?parts=`: `PartPicker`; "Bắt đầu" → `do?parts=..[&timer=..]` (push); "Quay lại" → index.
- `do[?parts=..&timer=..]`: mount → `practiceStart` → `PracticeDoingView`. Lỗi: `PracticeRejectedError` hiện
  NGUYÊN VĂN; khác → "Không bắt đầu được lượt luyện tập này. Thử lại." + nút Thử lại (KHÔNG có nút "Về trang đề" — user chốt: trang làm bài không có lối back trong trang; rời bằng sidebar/Back → modal).
- `do` gọi `useLeaveAttemptGuard()` + render `<LeaveAttemptConfirmDialog/>` ở MỌI trạng thái của route (kể cả starting/error
  — chặn đơn giản, một luật). Breadcrumb ẩn ở `do` (phase 03).
- Nộp xong / tự nộp → `allowLeave()` rồi `navigate('/practice/:id/result', { replace: true, state: { examId, result } })` — không modal.
- setup → do là điều hướng TỪ trang không có guard → không bị chặn.
- `result`: đọc `location.state`; thiếu/sai hình dạng/`examId` lệch → `<Navigate to="/practice/:id" replace />`.
  "Luyện lại" → `do` (full) hoặc `do?parts=result.parts` (KHÔNG timer — đúng hành vi `startDirect` cũ). "Về danh sách" → `/practice`.
- **Validate query** (dùng chung `setup` + `do`): `parts` = số nguyên 1–7, không trùng, ⊆ `exam.parts`, chuẩn hoá
  sắp tăng; `timer` ∈ {900, 1800, 2700, 3600} hoặc vắng, CHỈ hợp lệ khi có part Đọc; `do` không `parts` mà có
  `timer` → sai. Sai → `<Navigate to="/practice/:id" replace />`.

## Architecture
```
/practice/:examId          PracticeExamPage (layout) — usePracticeExamPage → Outlet ctx {exam, identityToken}
  index                    PracticeExamIndex   → PracticeExamDetail
  setup?parts=1,2          PracticeExamSetup   → parsePracticeStepParams → PartPicker
  do?parts=..&timer=..     PracticeExamDo      → usePracticeStartSession → PracticeDoingView (key = examId+search)
  result                   PracticeExamResult  → location.state.result → PracticeReview
```
Data flow: URL `search` → `parsePracticeStepParams(search, exam.parts)` → `{ parts|null, timer|null }` |
`invalid` → `practiceStart(token, input)` → `session` (React state của route `do`) → nộp → `PracticeResult`
→ `history.state` của `result`. History: index → setup → do ⟶(replace) result; Back từ `do` = modal → Thoát → setup/index;
Back từ result = setup (part) / index (full), không modal.

## Related Code Files
**Tạo**
- `src/routes/practice-exam-index.tsx` (~40 dòng)
- `src/routes/practice-exam-setup.tsx` (~50)
- `src/routes/practice-exam-do.tsx` (~110 — trạng thái starting/error/ready + guard + dialog + onSubmitted)
- `src/routes/practice-exam-result.tsx` (~50)
- `src/features/practice/practice-exam-outlet-context.ts` — type + `usePracticeExamOutlet()` (`useOutletContext`)
- `src/features/practice/practice-step-params.ts` — `TIMER_PRESET_SECONDS`, `parsePracticeStepParams`, `buildPracticeDoSearch`
- `src/features/practice/use-practice-start-session.ts` — effect `practiceStart` + `retry` (reloadKey), `cancelled`

**Sửa**
- `src/routes/practice-exam.tsx` → layout (bỏ `PracticeExamPageReady`; `ready` → `<Outlet context>`; doc-comment mới)
- `src/features/practice/components/practice-exam-detail.tsx` — bỏ prop `starting`; sửa doc-comment "không remount"
- `src/features/practice/components/exam-info-tab.tsx` — bỏ prop `starting` (nút full test luôn bật)
- `src/features/practice/components/part-picker.tsx` — bỏ `starting`/`error`; `PRESETS` lấy giây từ `practice-step-params.ts` (DRY với validator)
- `src/features/practice/components/practice-doing-view.tsx` — prop `screen` đổi type sang `{ examTitle, parts, session }`
  (export `PracticeDoingInput` từ `use-practice-start-session.ts`), bỏ import `Screen`; bỏ prop `onDirtyChange`
- `src/features/practice/components/practice-session.tsx`, `practice-two-phase-session.tsx`, `practice-listening.tsx` —
  bỏ prop `onDirtyChange` + effect báo dirty (chỉ xoá; `practice-two-phase-session.tsx` đang 223 dòng → giảm, không tăng)

**Xoá**
- `src/features/practice/use-practice-flow.ts`

Không đụng: `practice-review.tsx`, `practice-*-session.tsx`, `use-practice-exam-page.ts`, `practice-api.ts`.

## Implementation Steps
1. Tạo `practice-step-params.ts`: parse `URLSearchParams` → `{ ok: true, parts, timer } | { ok: false }`; hàm build search.
2. Tạo `practice-exam-outlet-context.ts`.
3. Tạo `use-practice-start-session.ts` — chép nguyên logic gọi `practiceStart` + thông báo lỗi từ `startPractice`
   cũ; state `starting | ready(session) | error(message)`; deps `[identityToken, examId, searchKey, reloadKey]`.
4. Sửa `practice-exam.tsx` thành layout; giữ nguyên 4 nhánh loading/need-identify/unavailable/error.
5. Tạo 4 route con; `do` dùng `useLeaveAttemptGuard` + dialog; `onSubmitted` = `allowLeave()` → `navigate(result)`.
6. Sửa `PartPicker`, `ExamInfoTab`, `PracticeExamDetail`, `PracticeDoingView` như trên; xoá `use-practice-flow.ts`.
7. Cập nhật doc-comment nhắc `use-practice-flow.ts` trong `practice-doing-view.tsx`, `use-identity-expiry.ts`,
   `use-listening-playback.ts` (chỉ comment). `app.tsx` comment để phase 03.
8. `npx tsc -b` + `npx eslint src` + `wc -l` mọi file tạo/sửa (< 200).

## Todo List
- [ ] practice-step-params.ts (+ ca biên: `parts=0`, `parts=1,1`, `parts=8`, `parts=abc`, timer lạ, timer + chỉ Nghe)
- [ ] practice-exam-outlet-context.ts
- [ ] use-practice-start-session.ts
- [ ] practice-exam.tsx → layout
- [ ] 4 route con index/setup/do/result
- [ ] Bỏ prop chết ở PartPicker/ExamInfoTab/PracticeExamDetail; đổi type PracticeDoingView
- [ ] Guard ở `do` (allowLeave trước navigate result); xoá `onDirtyChange` ở 4 component
- [ ] Xoá use-practice-flow.ts; sửa comment tham chiếu
- [ ] tsc + eslint xanh; mọi file < 200 dòng

## Success Criteria
- `grep -rn "use-practice-flow\|usePracticeFlow" src` rỗng (comment `app.tsx` để phase 03 dọn).
- `npx tsc -b`, `npx eslint src` xanh. Kiểm runtime ở phase 03.

## Risk Assessment
| Rủi ro | Khả năng | Tác động | Đối sách |
|--------|----------|----------|----------|
| Effect `do` lặp gọi RPC (deps mảng) | TB | Cao | deps là chuỗi `search`; kiểm Network tab ở 03 |
| F5 `do` full test reset 120' | Thấp | Cao | session không bao giờ vào `location.state`; `totalLimitSeconds` vẫn trừ `elapsedSeconds` (không đổi `PracticeDoingView`) |
| StrictMode gọi `practiceStart` 2 lần | Chắc chắn (dev) | Thấp | upsert ON CONFLICT + cờ `cancelled` |
| Mất thông báo lỗi start (trước hiện ở PartPicker) | TB | TB | hiện tại `do`, nguyên văn `PracticeRejectedError` |
| `location.state` giả/cũ ở `result` | Thấp | Thấp | kiểm hình dạng + `examId` khớp, sai → về index |
| Quên `allowLeave()` → modal hiện sau khi nộp | TB | TB | một chỗ duy nhất (`onSubmitted` của `do`); manual test nộp tay + hết giờ |

## Security Considerations
- `identityToken` chỉ từ `useIdentityExpiry` (localStorage) qua Outlet context; KHÔNG vào URL/`history.state`.
- `studentId` không bao giờ gửi từ client (NEVER #7) — `practiceStart` không đổi.
- `result` state chứa đáp án của lượt ĐÃ NỘP — cùng dữ liệu HS đã thấy (A3), nằm trong history của chính tab.
- Query param chỉ là gợi ý phạm vi; server vẫn gate `is_disabled` + token (NEVER #8).

## Next Steps
- Phase 03 gắn route vào `app.tsx`, ẩn breadcrumb ở `do`, chạy manual test.
