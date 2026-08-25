# Phase 03 — UI GV: tab Luyện tập + trang tổng quan

## Context Links

- [plan.md](./plan.md) · [phase-01](./phase-01-rpc-thong-ke-luyen-tap.md)
- Trang cần thêm tab: `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/results.tsx`
- Khuôn hook + dịch lỗi 42501: `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/use-practice-stats.ts`, `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/use-results.ts`
- Bảng dùng lại: `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-weak-questions-table.tsx`
- Bảng cần DI CHUYỂN: `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-history-table.tsx`
- Route + provider: `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/teacher-app.tsx`
- Nav: `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/teacher-shell.tsx` (dòng 16-21)
- Rào bundle: `/Users/huynh.van.quoi/Documents/examinate/scripts/verify-student-bundle.ts`
- CLAUDE.md §7 (TanStack Query chỉ trong `/teacher`)

## Overview

- **Priority:** P2
- **Status:** Pending
- **Effort:** 4h
- **Mô tả:** Tab "Luyện tập" trong `results.tsx` (thanh tab ĐẦU TIÊN của trang này) + trang tổng
  quan `/teacher/practice` + nav entry + 4 hook TanStack Query. Kèm hai việc hạ tầng dùng chung
  mà phase này SỞ HỮU: `src/components/tab-bar.tsx` và việc di chuyển
  `practice-history-table.tsx` ra khỏi subtree `/teacher`.

## Key Insights

- **KHÔNG có `src/components/ui/tabs.tsx`, và KHÔNG thêm `@radix-ui/react-tabs`.** Repo chỉ có 8
  primitive shadcn (`badge, button, card, dropdown-menu, input, label, table, textarea`); tab bar
  cần đúng "một hàng nút + state" — thêm một dependency Radix cho việc đó là phá KISS/YAGNI. Thêm
  nữa `button.tsx` đã bị đóng băng **không có `forwardRef`**, nên `asChild` của Radix vỡ ở repo
  này. → **`src/components/tab-bar.tsx` tự viết (~30 dòng)**, dùng lại đúng công thức active state
  đã có ở `teacher-shell.tsx` dòng 36-42 (`border-primary-soft-border bg-primary-soft
  text-primary-soft-foreground`). Hai chỗ dùng (P3 + P4) nên đặt ở `src/components/` (tiền lệ:
  `error-boundary.tsx`) — trung lập, không thuộc bên nào.
- **`practice-history-table.tsx` BẮT BUỘC rời `src/features/teacher/`.** Nó
  `import type { PracticeAttemptRow } from '../use-practice-stats'`, và `use-practice-stats.ts`
  import `@tanstack/react-query`. `scripts/verify-student-bundle.ts` đi đồ thị import TĨNH từ
  `src/main.tsx` bằng regex **có khớp cả `import type`** (dòng ~50) → P4 dùng file này tại chỗ
  hiện tại sẽ làm `verify:student-bundle` **ĐỎ**, dù `import type` bị xoá lúc build. Vì P3 là
  phase sở hữu `src/features/teacher/`, **P3 làm việc di chuyển**, P4 chỉ tiêu thụ. Đây là lý do
  P4 `blockedBy` P3.
- **`practice_exam_weak_questions` trả cùng 4 cột với `practice_weak_questions`** (ràng buộc thiết
  kế ở P1) → dùng lại `PracticeWeakQuestionsTable` NGUYÊN VẸN. Chỉ một vướng: dòng chữ rỗng của nó
  là "Đề này **em ấy** chưa sai câu nào" — sai ngữ cảnh khi gộp cả lớp. → thêm prop
  `emptyMessage?: string` (mặc định giữ nguyên câu cũ). Đổi 2 dòng, không fork component.
- **`PracticeWeakQuestionsTable` và `QuestionStatsTable` là hai component riêng CÓ CHỦ ĐÍCH** (mẫu
  số khác nghĩa — xem comment đầu file). Đừng gộp.
- **Comment đầu `teacher-shell.tsx` nói "Không có dashboard, không có trang tổng quan"** — phase
  này làm câu đó thành sai. Phải sửa comment, không để lại một tuyên bố đã hết đúng.
- `useQuestionStats` được gọi qua component con `StatsSection` để có thể **điều kiện hoá** (không
  gọi hook có điều kiện). Bốn hook mới theo cùng khuôn: điều kiện nằm ở biên component.

## Requirements

**Functional**
- `results.tsx` có 2 tab: **"Điểm thi thật"** (toàn bộ nội dung hiện tại, mặc định) và
  **"Luyện tập"** (thẻ tổng quan + bảng câu hay sai của mọi HS cho đề này). Tab là state cục bộ,
  KHÔNG đổi URL (giữ `results.tsx` khỏi phải quản lý query param cho một thứ không cần bookmark).
- Trang `/teacher/practice`: bảng mọi đề của GV (tên đề, badge `practice_enabled`, số lượt, số HS,
  điểm TB) + bảng top câu sai toàn hệ thống (mặc định 10 dòng), mỗi dòng đề link sang
  `/teacher/exams/:examId/results`.
- Nav thêm mục **"Luyện tập"** (icon `BarChart3`) vào `NAV` của `TeacherShell`.
- Lỗi `42501` dịch sang tiếng Việt như 2 hook cũ; 2 hàm toàn-hệ-thống trả 0 hàng thì hiện trạng
  thái rỗng, không phải lỗi.

**Non-functional**
- 4 hook mới trong **một file** `use-practice-dashboard.ts` (song song `use-practice-stats.ts`),
  query key theo khuôn `['teacher', <tên>, <id>]`.
- Mỗi file `.tsx` dưới 200 dòng.
- Dùng style/component shadcn **hiện tại** (pre-redesign) — không đi trước plan pastel.

## Architecture

```
TeacherShell NAV ──► /teacher/practice ──► TeacherPracticeDashboard
                                              ├─ usePracticeDashboardOverview()   → practice_dashboard_overview()
                                              └─ usePracticeTopWrongQuestions(10) → practice_top_wrong_questions(10)

/teacher/exams/:id/results ──► TeacherResults
   └─ <TabBar tabs=["Điểm thi thật","Luyện tập"] />
        ├─ tab 1: nội dung hiện tại (ScoreTable + StatsSection) — KHÔNG sửa gì bên trong
        └─ tab 2: <PracticeExamSection examId>
                    ├─ usePracticeExamSummary(examId)        → practice_exam_summary(examId)
                    └─ usePracticeExamWeakQuestions(examId)  → practice_exam_weak_questions(examId)
                        └─ <PracticeWeakQuestionsTable stats emptyMessage="Chưa em nào sai câu nào." />
```

Dòng dữ liệu mỗi hook: `supabase.rpc(name, params)` → lỗi? `translateOwnershipError` → throw →
component hiện dòng đỏ. Không kiểm quyền lại ở client (server đã gate).

`enabled` của 2 hook theo-đề: `examId !== null`. **Không** thêm điều kiện "đã có lượt luyện" —
khác `useQuestionStats`: ở đây `practice_exam_summary` trả về số 0 có nghĩa thật ("chưa ai luyện
đề này"), không phải bảng toàn 0 trông như hệ thống hỏng.

## Related Code Files

**Create**
- `/Users/huynh.van.quoi/Documents/examinate/src/components/tab-bar.tsx` — `{ tabs: string[],
  active: number, onChange: (i:number)=>void }`. Không phụ thuộc feature nào (P4 dùng lại).
- `/Users/huynh.van.quoi/Documents/examinate/src/components/practice-history-table.tsx` — file đích
  của việc di chuyển (nội dung giữ nguyên, chỉ đổi đường import type).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/practice/practice-history-types.ts` —
  `PracticeAttemptRow` chuyển về đây (file thuần type, không import runtime nào → cả hai bên dùng
  được, `verify:student-bundle` không vướng).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/use-practice-dashboard.ts` —
  4 hook: `usePracticeExamSummary`, `usePracticeExamWeakQuestions`,
  `usePracticeDashboardOverview`, `usePracticeTopWrongQuestions`.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-exam-section.tsx`
  — nội dung tab "Luyện tập" của `results.tsx` (thẻ số + bảng câu hay sai). Tách ra để
  `results.tsx` không phình quá 200 dòng.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-overview-table.tsx`
  — bảng mọi đề.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-top-wrong-table.tsx`
  — bảng top câu sai toàn hệ thống (có cột Đề — khác `PracticeWeakQuestionsTable`, nên là component
  riêng, không cố nhồi thêm cột vào bảng cũ).
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/practice-dashboard.tsx` —
  `TeacherPracticeDashboard`.

**Modify**
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/results.tsx` — bọc nội dung hiện có
  vào tab 1, thêm tab 2. **Không sửa logic unlock/lock/CSV/`StatsSection`.**
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/teacher-app.tsx` — thêm
  `<Route path="practice" element={<TeacherPracticeDashboard />} />` trong khối `RequireAuth`.
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/teacher-shell.tsx` — thêm mục NAV +
  **sửa comment dòng 4-6** (câu "Không có dashboard" đã hết đúng).
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/use-practice-stats.ts` — bỏ
  định nghĩa `PracticeAttemptRow`, import từ `@/features/practice/practice-history-types`, giữ
  `export type { PracticeAttemptRow }` để chỗ khác không vỡ.
- `/Users/huynh.van.quoi/Documents/examinate/src/routes/teacher/student-practice.tsx` — đổi đường
  import `PracticeHistoryTable` sang `@/components/practice-history-table`.
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-weak-questions-table.tsx`
  — thêm prop `emptyMessage?: string`.

**Delete**
- `/Users/huynh.van.quoi/Documents/examinate/src/features/teacher/components/practice-history-table.tsx`
  — sau khi di chuyển (dùng `git mv` để giữ history).

## Implementation Steps

1. **Di chuyển trước, tính năng sau.** `git mv src/features/teacher/components/practice-history-table.tsx
   src/components/practice-history-table.tsx`. Tạo
   `src/features/practice/practice-history-types.ts` chứa `PracticeAttemptRow` (copy nguyên comment
   về `parts`/`total_score`). Sửa 3 đường import (`use-practice-stats.ts`, bảng đã move,
   `student-practice.tsx`).
2. `npm run typecheck` + `npm run verify:student-bundle` → XANH. Trang
   `/teacher/students/:id/practice` mở lên vẫn đúng như trước.
3. Tạo `src/components/tab-bar.tsx`. Copy công thức class active từ `teacher-shell.tsx` dòng 36-42.
   `role="tablist"` + `role="tab"` + `aria-selected` (a11y tối thiểu, không thư viện).
4. Thêm prop `emptyMessage` vào `PracticeWeakQuestionsTable` (mặc định giữ câu cũ để
   `student-practice.tsx` không đổi).
5. Viết `use-practice-dashboard.ts`. Copy `translateOwnershipError` từ `use-practice-stats.ts` —
   **hoặc** export nó từ file cũ và import (chọn export, DRY, 1 dòng). Khai type
   `PracticeExamSummary`, `PracticeOverviewRow`, `PracticeTopWrongRow` khớp đúng cột RPC ở P1.
6. Viết `practice-exam-section.tsx`: 4-5 thẻ số (`Card`) + `PracticeWeakQuestionsTable`. Trạng thái
   rỗng: "Chưa có lượt luyện tập nào cho đề này."
7. Sửa `results.tsx`: thêm `const [tab, setTab] = useState(0)`, `<TabBar/>`, bọc block hiện có
   trong `{tab === 0 && (...)}`, thêm `{tab === 1 && <PracticeExamSection examId={examId ?? null}/>}`.
   Thanh tab đặt **dưới** header/`<h1>`, trên khối Card hành động. Nếu `results.tsx` vượt 180 dòng,
   tách phần tab 1 ra component `RealExamSection` trong cùng file hoặc file riêng.
   **Thêm `useEffect(() => setTab(0), [examId])`** (hoặc tương đương) ngay sau khai báo `useState` —
   `results.tsx` là component gắn theo path param `examId`, React Router KHÔNG tự remount khi GV
   điều hướng từ kết quả đề này sang đề khác trong cùng route; thiếu effect này, tab "Luyện tập"
   đang chọn ở đề A sẽ giữ nguyên khi GV mở đề B, hiện nhầm ngữ cảnh cho tới khi tự bấm lại tab.
8. Viết `practice-overview-table.tsx` + `practice-top-wrong-table.tsx` theo đúng khuôn bảng đã có
   (`Table`/`TableHeader`/`tabular-nums`, số NULL hiện `—` **không hiện 0**).
9. Viết `practice-dashboard.tsx`: `max-w-5xl space-y-6`, `<h1>Luyện tập</h1>`, 2 bảng, mỗi bảng
   có nhánh `isPending`/`isError`/rỗng theo khuôn `results.tsx` dòng 74-87.
10. Đăng ký route trong `teacher-app.tsx` + nav trong `teacher-shell.tsx` (thứ tự đề nghị: Đề thi,
    Học sinh, **Luyện tập**, Bảng điểm, Công cụ). Sửa comment đầu shell.
11. `npm run typecheck` + `npm run lint` + `npm run verify:student-bundle` +
    `npm run verify:client-guards`.
12. Chạy thủ công: mở `/teacher/practice`, mở tab Luyện tập của một đề đã có lượt luyện, đối chiếu
    số với `psql` đếm tay.

## Todo List

- [x] `git mv` bảng lịch sử + tạo `practice-history-types.ts` + sửa 3 import
- [x] `typecheck` + `verify:student-bundle` XANH sau khi move (cửa chặn)
- [x] `src/components/tab-bar.tsx` (+ a11y role/aria)
- [x] prop `emptyMessage` cho `PracticeWeakQuestionsTable`
- [x] `use-practice-dashboard.ts` — 4 hook + 3 type + dịch 42501
- [x] `practice-exam-section.tsx` — thẻ số + bảng câu hay sai
- [x] `results.tsx` — 2 tab, nội dung cũ nguyên vẹn trong tab 1, reset về tab 0 khi đổi `examId`
- [x] `practice-overview-table.tsx` + `practice-top-wrong-table.tsx`
- [x] `practice-dashboard.tsx` + route + nav + sửa comment shell
- [x] `typecheck` / `lint` / `verify:student-bundle` / `verify:client-guards`
- [x] Đối chiếu số bằng `psql`

## Success Criteria

- `/teacher/practice` liệt kê mọi đề của GV kèm số lượt/số HS/điểm TB; đề chưa ai luyện hiện 0.
- Tab "Luyện tập" của một đề hiện đúng tổng lượt, số HS khác nhau, và bảng câu hay sai gộp cả lớp.
- Tab "Điểm thi thật" giữ **nguyên** mọi hành vi cũ (mở/đóng review, CSV, ScoreTable, StatsSection).
- `verify:student-bundle` XANH — không có TanStack Query nào lọt vào đồ thị import của học sinh.
- `typecheck` + `lint` sạch, không file `.tsx` mới nào vượt 200 dòng.
- Số trên UI khớp đếm tay bằng `psql`.

## Risk Assessment

| Rủi ro | Khả năng | Ảnh hưởng | Đối phó |
|---|---|---|---|
| Việc di chuyển bảng làm vỡ `student-practice.tsx` | Trung bình | Trang GV đang chạy chết | Bước 1-2 là bước riêng, `typecheck` + mở trang thật trước khi làm tính năng |
| Thêm `@radix-ui/react-tabs` | Trung bình | Dep mới + `asChild` vỡ vì `button.tsx` không forwardRef | Key Insights nói rõ; `tab-bar.tsx` tự viết |
| Bọc `results.tsx` vào tab làm lệch logic unlock | Trung bình | **Cao** — mở review sai là lộ đáp án giữa buổi | Chỉ bọc JSX, KHÔNG chạm hook/handler; thử tay mở+đóng review sau khi sửa |
| `results.tsx` phình quá 200 dòng | Cao | Vi phạm dev-rules | Tách `PracticeExamSection` ra file riêng ngay từ đầu |
| Điểm TB trộn `scope='part'` (NULL) hiện thành 0 | Trung bình | GV đọc sai | Hiện `—` khi NULL; P1 đã tách 2 cột |
| Nav thêm mục làm thanh nav tràn ở màn hẹp | Thấp | Thẩm mỹ | `flex-wrap` đã có sẵn ở shell; thử ở 375px |
| Tab không reset khi đổi `examId` giữa 2 lần điều hướng không remount | Trung bình | GV thấy nhầm tab "Luyện tập" của đề cũ khi vừa mở đề mới | `useEffect` reset về tab 0 theo `examId` ở bước 7 |

**Rollback:** revert commit của phase. Việc di chuyển file là `git mv` nên revert sạch. Không có
migration, không có dữ liệu → không cascade. Phase 04 phụ thuộc bước 1-3 của phase này, nên revert
P3 sau khi P4 xong thì phải revert cả hai.

## Security Considerations

- 4 hook gọi RPC **đã gate `auth.uid()` ở server** (P1). Client không kiểm lại, không có gì để kiểm.
- Không hook nào nhận `created_by`/`teacherId` từ UI — quyền suy ra từ JWT phía DB.
- Bảng mới **không** cột nào chứa `question_text`/`correct_answer`/`explanation`: RPC không trả
  chúng. Đừng thêm cột "xem câu hỏi" ở đây — đó sẽ là một lối ra mới của `correct_answer`, và
  `edit-exam?action=read` đã là lối ra được kiểm soát cho việc đó.
- `/teacher/practice` nằm trong `RequireAuth` + `TeacherShell` như mọi route GV khác (NEVER #8).
- Toàn bộ TanStack Query vẫn nằm trong subtree `/teacher` (§7). `verify:student-bundle` là phép đo.

## Next Steps

- **Cần trước:** Phase 01 (4 RPC).
- **Mở khoá:** Phase 04 — cần `src/components/tab-bar.tsx` và bảng lịch sử đã di chuyển.
- **Bàn giao cho P4:** đường import `@/components/tab-bar`,
  `@/components/practice-history-table`, `@/features/practice/practice-history-types`.
</content>
