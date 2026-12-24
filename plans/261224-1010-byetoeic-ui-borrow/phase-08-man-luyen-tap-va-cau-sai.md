# Phase 08 — Màn Luyện tập, trang Câu sai, nối tab Luyện tập (F1, G3 Câu sai)

## Context Links
- [plan.md](plan.md) · phase 06 (dialog, `study-mode-tab.tsx`, link card) · phase 07 (hợp đồng `practice-study`, `wrong`)
- Khuôn client: `src/features/practice/practice-exam-api.ts` (fetch thuần, 403 → `IdentityExpiredError`, action trong
  body), `use-exam-part-stats.ts` (hook state thuần + cờ `cancelled`), `use-submit-guard.ts`
- Render: `src/features/exam/components/question-group.tsx` (chọn đáp án), `src/features/result/components/
  review-group-card.tsx` (đáp án + giải thích + transcript + vùng lưu từ), `src/components/listening-player/`
- Route: `src/app.tsx` (layout `/practice/:examId`), `src/routes/student-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`,
  `scripts/verify-action-contract.ts` (PAIRS), `practice-step-params.ts` (`parsePracticeStepParams`, `buildPracticeDoSearch`)

## Overview
- Priority P1 · Done 2026-12-24 (còn tay: Telex + Alt ở màn study) · 7h · phụ thuộc 06 + 07 merge · song song 09, 10 (file rời).
- Route `/practice/:examId/study?parts=` (làm từng nhóm, Kiểm tra → đáp án/giải thích/transcript → Tiếp), route
  `/practice/:examId/wrong` (Câu sai), tab Luyện tập trong dialog có tiến độ từng Part + "Làm lại từ đầu".

## Key Insights
- Cả hai route nằm trong layout `/practice/:examId` (đã gate `is_disabled` + định danh + `exam` trong outlet) → không
  cần màn need-identify riêng. URL study = `/practice/:id/study${buildPracticeDoSearch(parts, null)}`; parse bằng
  `parsePracticeStepParams(search, exam.parts)` (bắt buộc `parts`, cấm `timer`) → sai thì `Navigate` về trang đề.
- Đáp án lưu mỗi lần Kiểm tra → rời trang chỉ mất nhóm ĐANG làm chưa kiểm → KHÔNG `useBlocker`/`beforeunload`
  (planner chốt; khác `/do`/dictation vì không có gì đáng kể để mất). Vì không chặn nên route CÓ breadcrumb.
- Một `ListeningPlayer` cho nhóm Nghe giữ nguyên qua Kiểm tra (không phát lại từ đầu); `ReviewGroupCard` nhận nhóm với
  `audio_path: null` để không hiện player thứ hai. Player tự do (tua, tốc độ, A-B), KHÔNG `useSequentialAudio`.
- `start` chỉ trả nhóm còn câu chưa làm → thứ tự = `part, order_index`; hết nhóm → màn hoàn thành.
- Không TanStack (§7): state thuần trong `use-study-session.ts`; `verify:student-bundle` neo `practice-shell.tsx` không đổi.
- Thêm cặp `practice-study ↔ practice-study-api.ts` vào `verify-action-contract` (phase này tạo file client).

## Requirements
**Màn Luyện tập** (`/study`)
1. Đầu trang: "Luyện tập · Part 1, 5", thanh tiến độ `done/total câu` (cập nhật sau mỗi Kiểm tra), nút "Về trang đề".
2. Nhóm hiện tại: player (nếu có audio) + `QuestionGroup`. "Kiểm tra" bật khi chọn đủ câu của nhóm (một câu: chọn xong
   bấm Kiểm tra; Part 3/4/6/7: chọn đủ rồi bấm). "Bỏ qua" → nhóm kế, KHÔNG lưu (nhóm vẫn là "còn lại" lần sau).
3. Sau Kiểm tra: `ReviewGroupCard` (đúng/sai từng câu, đáp án, giải thích, transcript) + "Tiếp" (hoặc "Xong" ở nhóm cuối).
   `elapsedSeconds` = từ lúc hiện nhóm tới lúc bấm Kiểm tra.
4. Hoàn thành / `allDone`: "Bạn đã làm hết câu của Part đã chọn" + số đúng của phiên + nút "Làm lại từ đầu" (xác nhận
   `AlertDialog`, gọi `reset` rồi `start` lại) + "Về trang đề" + "Xem câu sai".
5. Lỗi: 403 `practice_closed` → "Đề không còn mở"; 403 định danh → luồng `IdentityExpiredError` hiện có; mạng lỗi khi
   Kiểm tra → báo tại chỗ, giữ lựa chọn, bấm lại được (`useSubmitGuard` chống bấm đúp).
**Tab Luyện tập (dialog)**: `useStudyProgress(examId)` khi mở tab → mỗi Part "x/y câu đã làm" (+ thanh nhỏ), Part xong
hết có dấu ✓; "Làm lại từ đầu" (bật khi đã chọn Part có tiến độ, xác nhận) → `reset` → cập nhật tiến độ tại chỗ. Lỗi
tải tiến độ: câu mờ, vẫn Bắt đầu được.
**Trang Câu sai** (`/wrong`): "Câu sai của bạn · {title}" + đếm; nhóm theo Part, mỗi nhóm `ReviewGroupCard` (câu của
em sai lần gần nhất, đáp án em chọn, đáp án đúng, giải thích, transcript, player tự do). Rỗng: "Chưa có câu sai nào —
làm Thi thử hoặc Luyện tập để bắt đầu." Nút "Luyện lại các Part này" → dialog tab Luyện tập (YAGNI: không có chế độ
"chỉ luyện câu sai").
**Breadcrumb**: `/practice/:examId/study` → Luyện tập thi › {đề} › Luyện tập; `/practice/:examId/wrong` → … › Câu sai.

## Architecture
```
PracticeExamPage (layout, gate) ─┬─ study ─ PracticeExamStudy ─ useStudySession(examId, parts)
                                 │            ├─ practice-study start ─▶ {session, groups, questions, allDone}
                                 │            ├─ StudyGroupStep (player + QuestionGroup | ReviewGroupCard) ─ check
                                 │            └─ StudyCompleteView ─ reset → start
                                 └─ wrong ─ PracticeExamWrong ─ useWrongQuestions ─▶ practice-exam {action:'wrong'}
ExamModeDialog ─ StudyModeTab ─ useStudyProgress ─▶ practice-study progress / reset
```

## Related Code Files (sở hữu)
**Tạo:** `src/features/practice/practice-study-api.ts` · `practice-study-types.ts` · `use-study-session.ts` ·
`use-study-progress.ts` · `use-wrong-questions.ts` · `study-session-logic.ts` (thuần: nhóm kế, đủ câu chưa, map kết
quả check → `ReviewQuestion`) · `scripts/verify-study-session-logic.ts` · `components/{study-session-view,
study-group-step,study-complete-view,wrong-questions-view}.tsx` · `src/routes/{practice-exam-study,practice-exam-wrong}.tsx`
**Sửa:** `src/app.tsx` · `src/routes/student-breadcrumbs.ts` · `scripts/verify-breadcrumbs.ts` ·
`scripts/verify-action-contract.ts` · `src/features/practice/components/study-mode-tab.tsx` (06 tạo) ·
`practice-exam-api.ts` (`practiceExamWrong`, union action)
**Không đụng:** `exam-card*`, `practice-hub-view.tsx`, home, history, vocab (09/10), `supabase/**` (07), `package.json`.

## Implementation Steps
1. Types + `practice-study-api.ts` (start/check/progress/reset; lỗi theo `error`), `practiceExamWrong`; cặp action-contract;
   `npx tsx scripts/verify-action-contract.ts`.
2. `study-session-logic.ts` + `verify-study-session-logic.ts` (`npx tsx`): đủ câu mới cho Kiểm tra, Part 2 3 lựa chọn,
   Bỏ qua không đổi tiến độ, nhóm cuối → hoàn thành, map check → review đúng shape.
3. `use-study-session` (start một lần theo `examId+parts`, giữ media đã ký trong state, không ký lại), `use-study-progress`,
   `use-wrong-questions` — cờ `cancelled`, KHÔNG TanStack.
4. Components + 2 route + `app.tsx` + breadcrumb + case `verify-breadcrumbs` (`npx tsx scripts/verify-breadcrumbs.ts`).
5. Nối `study-mode-tab.tsx`: tiến độ + Làm lại từ đầu.
6. `npm run typecheck && npm run lint && npm run verify:student-bundle`. Test tay (functions serve local): Part 1 (player,
   Kiểm tra từng câu), Part 3 (Kiểm tra cả nhóm), Part 7 nhiều đoạn, F5 giữa phiên → tiếp từ nhóm chưa làm, đóng tab rồi
   Tiếp tục từ card hub, Làm lại từ đầu, `/history` KHÔNG có lượt Thi thử mới, trang đề % theo Part không đổi, Câu sai
   (sai ở Thi thử → hiện; Luyện tập đúng → mất), Alt+P/J khi đang ở màn study, 375px.
7. Commit `feat: màn luyện tập xem đáp án từng nhóm và trang câu sai`.

## Todo List
- [x] API/types + action-contract
- [x] Logic thuần + verify offline
- [x] Hooks (state thuần)
- [x] Màn study + hoàn thành; trang Câu sai; route + breadcrumb
- [x] Tab Luyện tập: tiến độ + làm lại
- [x] typecheck/lint/student-bundle; test tay

## Success Criteria (study-context)
- Nhóm một câu: phản hồi sau câu; nhóm nhiều câu: sau "Kiểm tra" cả nhóm; hiện đáp án, giải thích, transcript rồi "Tiếp".
- Nghe dùng `ListeningPlayer` tự do, không đồng hồ. F5/quay lại chỉ còn câu chưa làm; "Làm lại từ đầu" reset đúng Part.
- Dialog hiện "x/y câu đã làm" mỗi Part. Câu sai = lần trả lời gần nhất sai (cả 2 chế độ), trả lời đúng sau → mất.
- Không TanStack; `verify:student-bundle`, `verify-breadcrumbs`, `verify-action-contract` xanh.

## Risk Assessment
| Rủi ro | K/T | Giảm thiểu |
|---|---|---|
| Ký lại URL mỗi render → tải lại audio | TB/TB | giữ `groups` đã ký trong state một lần (§6) |
| Rời trang mất nhóm đang làm | Cao/Thấp | chủ ý: chỉ mất nhóm chưa kiểm |
| Breadcrumb hiểu `study`/`wrong` sai | Thấp/Thấp | pattern tĩnh dưới `/practice/:examId/…` + case verify |
| Signed URL hết hạn (phiên > 3h) | Thấp/TB | lỗi audio → nút "Tải lại" gọi `start` lại (nhóm đã xong không mất) |

## Security Considerations
- Đáp án chỉ về theo nhóm đã kiểm (07). Token từ `practice-identity-store`; 403 định danh không xoá token (NEVER #7).

## Rollback
- `vercel rollback` (route biến mất; dữ liệu Luyện tập còn nguyên trong DB).

## Kết quả
- Đã làm: route `/practice/:examId/study?parts=` + `/wrong` (lồng trong layout đã gate), breadcrumb (không có blocker, P9), client `practice-study-api.ts`
  (403 `practice_closed` → `ExamUnavailableError`, 403 khác → `IdentityExpiredError`), hooks state thuần (không TanStack), tab Luyện tập của dialog
  có tiến độ từng Part + "Làm lại từ đầu" (xác nhận, tái dùng `VocabConfirmDialog`), cặp `practice-study` trong `verify-action-contract`.
- Kiểm: typecheck 0, lint 0 lỗi (4 warning có sẵn), `verify-study-session-logic` 0, `verify-breadcrumbs` 0 (36 ca), `verify-action-contract` 0, `verify:student-bundle` 0.
- Trình duyệt headless (ETS 2020 T1, HS tạm đã xoá): Part 1 nghe (player một lần, giữ nguyên sau Kiểm tra, Bỏ qua không lưu), Part 3 (cần đủ 3 câu), Part 5, Part 7;
  F5 giữa phiên chỉ còn câu chưa làm; màn "đã làm hết" + Làm lại từ đầu (cả từ màn hoàn thành lẫn dialog); Câu sai rỗng dần sau khi trả lời đúng ở Luyện tập; 375 + 1440 không tràn ngang.
- Lệch spec: (1) lỗi định danh giữa phiên hiện nút "Nhập lại họ tên" (xoá token + về `/`) vì outlet context không phơi `reportExpired` (file ngoài quyền sở hữu);
  (2) "Luyện lại các Part này" mở dialog tab Luyện tập nhưng không chọn sẵn Part (dialog không có prop); (3) có thêm `study-load-error-view.tsx` (dùng chung 2 route).
- Chưa kiểm tay: lỗi mạng khi Kiểm tra, `practice_closed` giữa phiên, ký URL audio hết hạn (nút "Tải lại" chưa làm; lỗi tải bài có nút Thử lại).
