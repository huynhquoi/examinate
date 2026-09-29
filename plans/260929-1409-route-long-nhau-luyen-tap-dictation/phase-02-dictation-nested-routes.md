# Phase 02 — Route lồng nhau `/dictation/:examId`

## Context Links
- [plan.md](plan.md) · [phase 00](phase-00-data-router-and-leave-attempt-guard.md) (guard) · [brainstorm](../reports/brainstorm-260929-1409-route-long-nhau-luyen-tap-dictation.md)
- CLAUDE.md §6 (signed URL TTL 3h), §8 (`dictation-start` che ô, KHÔNG `assertNoSecretsInPayload`)
- Code hiện tại: `src/routes/dictation.tsx`, `src/features/dictation/use-dictation-flow.ts`, `use-dictation-audio-refresh.ts`

## Overview
- Priority: P2 · Status: pending · Cần phase 00 (hook guard); chạy song song được với 01 (không chung file).
- Tách `<Dictation>` dùng chung cho `/dictation` và `/dictation/:examId` thành: hub riêng + layout đề + 3 route con.
  `app.tsx` gắn ở phase 03.

## Key Insights
1. Gốc lỗi: `/dictation` và `/dictation/:examId` dùng CHUNG instance → không unmount. Hub riêng + layout riêng là đủ sửa.
2. Layout giữ `groups` (state) + `refreshAudioUrls` → refresh signed URL cập nhật ở layout, route con suy `group`
   theo `groupId` từ `groups` → nhận URL mới mà không remount (answers giữ nguyên vì nằm ở route con).
3. `useDictationAudioRefresh` đổi đầu vào `setScreen` → `setGroups: Dispatch<SetStateAction<DictationGroup[]>>`;
   giữ `refreshedExamsRef` (mỗi đề làm mới TỐI ĐA 1 lần — chống vòng lặp request).
4. Ngữ nghĩa lỗi giữ NGUYÊN (Red Team #1/#12): token null → `window.location.assign('/')`; `practiceExamDetail`
   `IdentityExpiredError` → `forgetIdentityToken()` + `assign('/')`; `detail` lỗi khác → về hub (`navigate('/dictation', {replace})`);
   `dictationStart` `PracticeRejectedError` → lỗi nguyên văn, không thử lại; lỗi mạng/5xx → nút "Thử lại".
5. Route `:groupId` phải remount khi đổi đoạn → route bọc ngoài đọc `groupId`, render `<Inner key={groupId} …/>`.
6. Hub dictation: bỏ nhánh `screen.kind === 'hub'` → chỉ còn `usePracticeHubPage({ listeningOnly: true })` + tab bar.
   Giữ effect `need-identify → navigate('/')`.
7. **Brainstorm #2 đã đảo:** `:groupId` là trang làm bài → `useLeaveAttemptGuard` + dialog (chặn LUÔN). Mặc định do
   coordinator (dictation cũng mất đáp án khi rời) — cần user xác nhận (plan.md). Route `result` KHÔNG guard.
8. `:groupId` chỉ mount khi layout `ready` → nhánh token chết `window.location.assign('/')` của layout chạy TRƯỚC khi
   guard gắn `beforeunload` → không bật hộp thoại native nhầm.

## Requirements
- `/dictation` hub: như màn hub hiện tại; bấm thẻ → `/dictation/:examId`.
- `/dictation/:examId` (index): `PageHeader` (back "Đề khác" → `/dictation`) + `DictationGroupPicker`; chọn đoạn → `/dictation/:examId/:groupId`.
- `:groupId`: `DictationPlayer key={group.id}` + `ClozeTranscript` + Nộp bài; `groupId` không có trong `groups` →
  `<Navigate to="/dictation/:examId" replace />` (trước khi guard mount). `PageHeader` chỉ còn tiêu đề — BỎ nút back "Chọn đoạn khác"
  (user chốt: trang làm bài không có lối back trong trang; rời bằng sidebar/Back → modal). KHÔNG tự `play()`. Breadcrumb ẩn (phase 03).
- Guard: `useLeaveAttemptGuard()` + `<LeaveAttemptConfirmDialog/>` trong component inner (keyed `groupId`).
- Nộp → `allowLeave()` rồi `navigate('/dictation/:examId/:groupId/result', { replace: true, state: { groupId, result } })`.
- `:groupId/result`: `DictationResultView`; "Làm lại" → `:groupId` (push, ô trống); "Chọn đoạn khác" → index.
  State thiếu/`groupId` lệch → `<Navigate to="/dictation/:examId" replace />`.
- `/dictation/history*` không đổi, vẫn khớp trước `:examId` (react-router xếp hạng segment tĩnh cao hơn).

## Architecture
```
/dictation                    DictationHub (routes/dictation.tsx) — usePracticeHubPage(listeningOnly)
/dictation/history[/:id]      không đổi
/dictation/:examId            DictationExamLayout — useDictationExam(examId): detail + dictationStart 1 lần
                              Outlet ctx {examId, examTitle, groups, identityToken, refreshAudioUrls}
  index                       DictationExamGroups  → DictationGroupPicker
  :groupId                    DictationGroupDoing  → key=groupId → useDictationGroupAttempt → Player + Cloze
  :groupId/result             DictationGroupResult → location.state.result → DictationResultView
```
Data flow: `examId` → `practiceExamDetail` → `dictationStart` → `groups` (state layout) → con chọn `group` theo id →
answers (state con) → `dictationSubmit` → `DictationResult` → `history.state` của `result`.
`<audio onError>` → `refreshAudioUrls(examId)` → `setGroups(fresh)` → con re-render với URL mới.

## Related Code Files
**Tạo**
- `src/routes/dictation-exam.tsx` — layout (~90: loading/error/Outlet + `useBreadcrumbLabel(examTitle)`)
- `src/routes/dictation-exam-groups.tsx` (~35)
- `src/routes/dictation-group-doing.tsx` (~90, gồm guard + dialog)
- `src/routes/dictation-group-result.tsx` (~55)
- `src/features/dictation/dictation-exam-outlet-context.ts` — type + `useDictationExamOutlet()`
- `src/features/dictation/use-dictation-exam.ts` — effect tải (chép từ `use-dictation-flow.ts`, cờ `cancelled`) + `retry` + `groups` + refresh
- `src/features/dictation/use-dictation-group-attempt.ts` — `answers`, `startedAt` (lúc mount), `submit` (`useSubmitGuard`), `submitError`, `pending`

**Sửa**
- `src/routes/dictation.tsx` → chỉ hub, đổi export thành `DictationHub`; viết lại doc-comment
- `src/features/dictation/use-dictation-audio-refresh.ts` — nhận `setGroups`, bỏ import `Screen`
- `src/features/dictation/components/dictation-player.tsx`, `dictation-result-view.tsx`, `dictation-exam-picker.tsx` — CHỈ doc-comment
  nhắc `dictation.tsx`/`use-dictation-flow.ts` (nơi truyền `key` giờ là `dictation-group-doing.tsx`)

**Xoá**
- `src/features/dictation/use-dictation-flow.ts` (`DictationExamCard` không ai import — xoá cùng)

## Implementation Steps
1. Tạo `use-dictation-exam.ts`: chép effect tải + thông báo lỗi nguyên văn + doc-comment Red Team #1/#12 sang; trả
   `{ state: loading|ready|error, groups, identityToken, retry, refreshAudioUrls }`; nhánh "detail lỗi → hub" gọi `navigate`.
2. Sửa `use-dictation-audio-refresh.ts` sang `setGroups`.
3. Tạo outlet context + layout `dictation-exam.tsx` (màn lỗi giữ nút "Thử lại"/"Quay lại danh sách đề").
4. Tạo `use-dictation-group-attempt.ts` (chép `submit`: đếm ô bằng `parseMarkedText`, `durationSeconds` từ `startedAt`).
5. Tạo 3 route con; `:groupId` gắn guard, `allowLeave()` ngay trước `navigate(result)`. `retryGroup` cũ = điều hướng về `:groupId` (mount mới → ô trống, `startedAt` mới).
6. Rút `dictation.tsx` còn hub; xoá `use-dictation-flow.ts`; sửa doc-comment.
7. `npx tsc -b` + `npx eslint src` + `wc -l` (< 200).

## Todo List
- [x] use-dictation-exam.ts (giữ 403 → quên token + `/`)
- [x] use-dictation-audio-refresh.ts → setGroups
- [x] dictation-exam-outlet-context.ts + layout dictation-exam.tsx
- [x] use-dictation-group-attempt.ts
- [x] 3 route con groups/doing/result (guard ở doing)
- [x] dictation.tsx chỉ hub; xoá use-dictation-flow.ts; sửa comment
- [x] tsc + eslint xanh; mọi file < 200 dòng

## Success Criteria
- `grep -rn "useDictationFlow\|use-dictation-flow" src` rỗng.
- `tsc`/`eslint` xanh. Runtime kiểm ở phase 03.

## Risk Assessment
| Rủi ro | Khả năng | Tác động | Đối sách |
|--------|----------|----------|----------|
| Refresh URL không tới màn con | TB | TB | `groups` ở layout, con suy `group` theo id mỗi render |
| Refresh làm remount → mất answers | Thấp | TB | answers ở route con keyed `groupId` (không đổi khi refresh) |
| Vòng lặp refresh khi file hỏng vĩnh viễn | Thấp | Cao | giữ `refreshedExamsRef` |
| Hub mất bộ lọc khi Back | Chắc chắn | Thấp | USER ĐÃ CHẤP NHẬN (plan.md, quyết định đã chốt) |
| Modal hiện sau khi nộp | TB | TB | `allowLeave()` trước `navigate(result)`; manual test |
| Response đề cũ đè đề mới khi đổi `examId` | Thấp | TB | cờ `cancelled` như cũ |

## Security Considerations
- Không đọc bảng `questions` (không đổi `dictation-start`); `markedText` vẫn đã che (§8).
- Token chỉ qua context, không vào URL/`history.state`. `result` state = lượt đã nộp của chính HS.

## Next Steps
- Phase 03 gắn route, ẩn breadcrumb ở `:groupId`, manual test.
