# Phase 03 — Khung trang chung GV + HS

## Context Links

- [plan.md](plan.md) · [brainstorm §3 + "Cần để ý"](../reports/brainstorm-260923-1330-typography-shell-dark-mode.md)
- Hiện trạng: `src/routes/teacher/teacher-shell.tsx` (nav ngang), `src/routes/practice-shell.tsx` (sidebar thu gọn được, 194 dòng)
- Route: `src/routes/teacher/teacher-app.tsx`, `src/app.tsx` · CLAUDE.md §7 (TanStack chỉ `/teacher`)
- Gotcha: `ui/button.tsx` không `forwardRef` → trigger Radix `asChild` + `<Button>` gãy; dùng `buttonVariants()` thẳng lên trigger

## Overview

- **Priority:** P2 · **Status:** ✅ hoàn thành · **Effort:** 4h · **Commit:** 413931c
- MỘT layout presentational (`src/components/app-shell/`) cho cả hai shell: header 2 dòng (brand + breadcrumb),
  sidebar 220px (menu trên, tài khoản + toggle dưới), main. Mobile < 640px: drawer ☰.
- KHÔNG áp cho `/t/:token`, `/j/:slug`, `/teacher/login`, form nhập tên của `RequireIdentity`.

## Key Insights

1. App dùng `<BrowserRouter>` (không phải data router) → `useMatches()`/route `handle` KHÔNG dùng được.
   Breadcrumb = bảng cấu hình tĩnh khớp bằng `matchPath` (có sẵn trong `react-router-dom`) + **context
   nhãn động**: trang đã tải `exam.title`/`student.full_name` gọi `useBreadcrumbLabel(label)`. Không request thêm.
2. Cuộn: dùng **cuộn trong `main`** (root `h-dvh flex-col overflow-hidden`, thân `flex min-h-0 flex-1`,
   `main overflow-y-auto`). Sidebar tự cao = `100vh − header` mà không cần hằng số chiều cao header.
   Cuộn cửa sổ + header sticky sẽ vỡ header `sticky top-0` sẵn có của `practice-session`/
   `practice-two-phase-session`/`practice-listening` (trượt dưới header mới). `answer-review` (dùng chung,
   ĐÓNG BĂNG) có `lg:sticky lg:top-20` — vẫn chạy trong scroll container, chỉ lệch khoảng hở; chấp nhận.
3. `main` = `flex flex-col items-start gap-10 p-6 flex-[1_0_0] self-stretch min-w-0` (`min-w-0` bắt buộc,
   không thì bảng rộng đẩy tràn ngang ở 375px). `gap-10` chỉ chạm con trực tiếp = root của page
   (luôn 1 phần tử) → gần như vô hình; `items-start` làm root co → **mọi page root phải `w-full`**.
   GV pages đã `mx-auto w-full max-w-5xl`; HS pages (`history.tsx` `mx-auto max-w-3xl`, `practice.tsx`,
   `dictation.tsx`, `history-detail.tsx`) cần thêm `w-full`. `edit-exam` `max-w-[90vw]` + `w-full` → bị
   kẹp bởi bề rộng main (90vw > main khi có sidebar) — đúng tinh thần comment "shell không kẹp".
4. Màn chờ/lỗi của HS pages dùng `flex min-h-svh items-center justify-center` → trong main thấp hơn
   viewport sẽ sinh cuộn thừa. Đổi thành `min-h-[50vh]` (hoặc `flex-1`) ở các file chỉ-luyện-tập:
   `practice.tsx:40`, `dictation.tsx:30`, `history-detail.tsx:21`, `practice-session:111`,
   `practice-two-phase-session:122`, `practice-listening:88`. `require-identity`/`require-auth` nằm NGOÀI shell → giữ.
5. `practice-shell.tsx` import tĩnh từ `main.tsx` → layout chung nằm trong đóng bao bundle học sinh.
   `verify:student-bundle` cấm `@tanstack/react-query` → layout KHÔNG import `features/teacher/*`.
   Khối tài khoản GV (dùng `useTeacherSession`) do `teacher-shell` truyền vào qua prop `account`.
6. Montserrat 800 chưa nạp (`main.tsx` chỉ có 400–700) → thêm `latin-800.css` + `vietnamese-800.css`.
   `@font-face` chỉ tải file khi có chữ dùng weight đó → màn thi không tải thêm. 32px không có trên thang
   → `text-[2rem]` MỘT chỗ duy nhất (logo tạm), không tạo token.
7. Tính năng thu gọn sidebar HS: **đề xuất BỎ** (spec 220px cố định; mobile đã có drawer). Xoá
   `COLLAPSE_KEY` + `readCollapsed/saveCollapsed`; key cũ trong localStorage vô hại (Q3).

## Requirements

- Functional: bảng breadcrumb dưới; active item = `border-l-[3px] border-primary bg-primary-soft
  text-primary-soft-foreground`, inactive = `border-l-[3px] border-transparent`; item `w-[220px] px-4 py-5
  gap-2 text-base font-bold`. Drawer đóng khi chọn mục, Esc, bấm nền.
- Non-functional: 375px không cuộn ngang; drawer có focus trap + `SheetTitle` (ẩn trực quan); file < 200 dòng.

### Breadcrumb (crumb cha là link; crumb động là text, không link)

| Route | Breadcrumb |
|---|---|
| `/teacher/exams` | Đề thi |
| `/teacher/exams/new` | Đề thi › Nhập đề mới |
| `/teacher/exams/:examId/edit` | Đề thi › {exam.title} › Sửa đề |
| `/teacher/exams/:examId/attempts` | Đề thi › {exam.title} › Lượt thi |
| `/teacher/exams/:examId/results` | Đề thi › {exam.title} › Kết quả |
| `/teacher/students` | Học sinh |
| `/teacher/students/:studentId/practice` | Học sinh › {student.full_name} › Luyện tập |
| `/teacher/practice` | Luyện tập |
| `/teacher/scores` | Bảng quy đổi điểm |
| `/teacher/tools/pdf-cutter` | Công cụ › Cắt trang PDF |
| `/practice` · `/practice/:examId` | Luyện tập thi · Luyện tập thi › {examTitle} |
| `/dictation` · `/dictation/:examId` | Luyện nghe điền từ · Luyện nghe điền từ › {examTitle} |
| `/history` · `/history/:attemptId` | Lịch sử · Lịch sử › {examTitle nếu payload có, else "Chi tiết lượt"} |

Nhãn động chưa có (đang tải) → "…". Nhãn động do page đặt, tự xoá khi unmount.

## Architecture

```
TeacherShell ─┐ props: nav[], breadcrumbs[], account=<TeacherAccountBlock/>
PracticeShell ┴─> AppShellLayout (BreadcrumbLabelProvider)
                   ├─ AppShellHeader: [☰ sm:hidden] "Lyn TOEIC" │ AppShellBreadcrumb(resolveBreadcrumbs(pathname, cfg, dynLabel))
                   ├─ aside.hidden sm:flex w-[220px] justify-between: AppShellNav | account
                   ├─ Sheet (mobile): AppShellNav | account
                   └─ main > <Outlet/>   ← page gọi useBreadcrumbLabel(exam?.title)
QueryClientProvider vẫn bọc TeacherShell từ teacher-app.tsx — layout không biết tới nó.
```

## Related Code Files

- Create `src/components/app-shell/`: `app-shell-layout.tsx`, `app-shell-header.tsx`, `app-shell-nav.tsx`,
  `app-shell-breadcrumb.tsx`, `breadcrumb-label-context.tsx` (provider + `useBreadcrumbLabel`),
  `resolve-breadcrumbs.ts` (thuần, type `BreadcrumbRoute { pattern, crumbs }`)
- Create: `src/components/ui/sheet.tsx` (khuôn shadcn Sheet trên `radix-ui` Dialog)
- Create: `src/routes/teacher/teacher-breadcrumbs.ts`, `src/routes/student-breadcrumbs.ts`
- Create: `src/features/teacher/components/teacher-account-block.tsx` (email + đăng xuất + `ThemeToggle`)
- Create: `src/features/practice/components/student-account-block.tsx` (chuyển `avatarInitial/avatarColor/hashString/useShellStudentName` ra khỏi shell + `ThemeToggle`)
- Create: `scripts/verify-breadcrumbs.ts` + `verify:breadcrumbs` vào `verify:offline`/`verify:all` (bảng route → crumb, cả nhãn động null)
- Modify: `teacher-shell.tsx`, `practice-shell.tsx` (còn ~30 dòng mỗi file), `src/main.tsx` (2 import font 800), `package.json`
- Modify (1 dòng `useBreadcrumbLabel` mỗi file): `routes/teacher/{edit-exam,exam-attempts,results,student-practice}.tsx`,
  `routes/practice.tsx` hoặc `practice-exam-detail.tsx`, `routes/dictation.tsx`, `routes/history-detail.tsx`
  (`edit-exam.tsx` đã 201 dòng — không tăng thêm: gộp vào dòng sẵn có hoặc chấp nhận +1, ghi chú)
- Modify (page root `w-full` / bỏ `min-h-svh`): danh sách Key Insight #3, #4
- Delete: không file; xoá code collapse trong `practice-shell.tsx`

## Implementation Steps

1. `resolve-breadcrumbs.ts` + `verify-breadcrumbs.ts` trước (TDD nhẹ, thuần).
2. `breadcrumb-label-context.tsx`, `sheet.tsx`, `app-shell-nav.tsx` (NavLink, `onNavigate` để đóng drawer).
3. `app-shell-header.tsx`: dòng 1 `px-4 py-1 flex justify-between items-center`, brand `text-[2rem] font-extrabold tracking-tight`;
   dòng 2 `px-4 py-3` breadcrumb (`<nav aria-label="Breadcrumb">`, `aria-current="page"` crumb cuối, truncate trên mobile).
   Trigger ☰: `<SheetTrigger className={buttonVariants({variant:'ghost', size:'icon'})}>` — KHÔNG `asChild`+`Button`.
4. `app-shell-layout.tsx` ráp theo Architecture + scroll-in-main (Key Insight #2, #3).
5. Account blocks (GV/HS) + mount `ThemeToggle`. Viết lại 2 shell thành cấu hình mỏng; giữ comment "không kẹp bề rộng".
6. Thêm `useBreadcrumbLabel` ở 7 page; `w-full` + đổi `min-h-svh` ở page HS.
7. Font 800 ở `main.tsx`.
8. Soát tay: mọi route bảng breadcrumb ở 1280px và 375px, light + dark; `/t/:token`, `/j/:slug`, `/teacher/login` không có khung mới.
9. `npm run build && npm run lint && npm run verify:offline`.

## Todo List

- [x] resolve-breadcrumbs + guard
- [x] context, sheet, nav, header, layout
- [x] account blocks + ThemeToggle
- [x] 2 shell viết lại, bỏ collapse
- [x] nhãn động 7 page
- [x] page root `w-full`, bỏ `min-h-svh` trong shell
- [x] font 800
- [x] build/lint/verify:offline xanh
- [ ] Soát tay 1280px + 375px × light/dark (FOUC, tương phản, sticky header dưới header mới, sheet dialog nesting)

## Success Criteria

- Bảng breadcrumb đúng từng dòng; Network không thêm request khi vào trang có nhãn động.
- 375px: `document.documentElement.scrollWidth === 375` ở mọi route trong shell; ☰ mở drawer, Tab bị giữ trong drawer.
- `/practice` làm bài: header timer sticky dưới header mới, không bị che.
- `verify:student-bundle` xanh (layout không kéo TanStack vào bundle HS).
- `teacher-app.tsx` không đổi dòng nào.

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Page co hẹp do `items-start` | Cao | TB | `w-full` từng page root, soát ảnh |
| Header 2 dòng (~100px) ăn chiều cao màn làm bài luyện tập trên mobile | TB | TB | Chấp nhận theo spec; ghi nhận nếu user phàn nàn (Q5) |
| Layout vô tình import TanStack → bundle HS phình | Thấp | Cao | Account qua prop; `verify:student-bundle` |
| `asChild` + `Button` làm trigger chết | TB | TB | `buttonVariants` thẳng lên trigger |
| Nhãn động kẹt khi rời trang | Thấp | Thấp | cleanup trong effect của `useBreadcrumbLabel` |

## Security Considerations

Breadcrumb chỉ hiển thị data trang ĐÃ được phép thấy (tên đề/học sinh GV đã tải; tên đề HS đã có từ hub).
Không log, không đưa vào URL/title. Không route mới (NEVER #8). Tên học sinh vẫn chỉ ở state React, không localStorage.

## Next Steps

Review bởi `reviewer`; cập nhật `docs/` nếu có mô tả shell (Docs impact: minor). Logo thật thay "Lyn TOEIC" — việc sau.
