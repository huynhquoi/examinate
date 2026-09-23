---
title: "Thang cỡ chữ + dark mode + khung trang mới (GV/HS)"
description: "Chuẩn hoá cỡ chữ (base 14px, tiêu đề 20px, note 12px), bật dark/light mode, và dựng một layout chung header + sidebar dọc cho /teacher và khu học sinh. /t/:token giữ nguyên sáng."
status: completed except manual browser QA
priority: P2
effort: "11h"
branch: feat/ui-ux-improvements
tags: [frontend, ui, typography, dark-mode, layout]
blockedBy: []
blocks: []
work_type: feature
spec_waived: "SDD mode disabled (takumi.sddMode: off) — thay đổi thuần visual/layout"
created: 2026-09-23
completed: 2026-09-23
---

# Thang cỡ chữ + dark mode + khung trang mới

> **THUẦN VISUAL + LAYOUT.** Không Edge Function, không `supabase/`, không logic thi, timer,
> audio, sync, chấm điểm. Không dependency mới.

**Nguồn quyết định:** [biên bản brainstorm](../reports/brainstorm-260923-1330-typography-shell-dark-mode.md)
— đã chốt, không mở lại. **Luật dự án:** [CLAUDE.md](../../CLAUDE.md) NEVER list, §6, §7, §11.
**Tiền lệ cô lập màn thi:** [plan pastel phase 01](../260818-1120-ui-pastel-redesign/phase-01-design-tokens-va-co-lap-exam.md)
+ comment `@theme inline` ở `src/index.css`.

## Trục quyết định — đọc trước mọi phase

1. **`/t/:token` KHÔNG đổi layout, KHÔNG dark, KHÔNG header/sidebar mới.** Chỉ đổi cỡ tiêu đề
   (20px bold). `.theme-exam-neutral` giữ nguyên bộ token xám; phase 02 thêm rào cấu trúc
   chống `dark:` rò vào (button.tsx trong đóng bao ĐÃ có `dark:` variant).
2. **8 file dùng chung thi/luyện tập** (`button`, `answer-options`, `passage-panel`,
   `question-group`, `answer-review`, `review-group-card`, `review-navigator`,
   `review-question-card`): sửa ở đó = sửa cả hai vùng. Phase 01 quyết từng file (bảng trong phase).
3. **Không cài gì.** Drawer dùng `radix-ui` (đã có) qua `ui/sheet.tsx`; Montserrat 800 chỉ thêm
   2 dòng import `@fontsource` (package đã có).
4. **`QueryClientProvider` vẫn chỉ trong `teacher-app.tsx`.** Layout chung ở `src/components/app-shell/`
   là presentational thuần — KHÔNG import `features/teacher/*` hay `@tanstack/*` (canh bởi
   `verify:student-bundle`, vì `practice-shell.tsx` import tĩnh từ `main.tsx`).

## Quyết định đã chốt

- Q1 `text-base` ở root 3 session luyện tập: CÓ · Q2 sub-heading `h2 text-sm`: GIỮ 14px
- Q3 thu gọn sidebar HS: BỎ · Q4 `/j/` luôn sáng: CÓ · Q5 header 2 dòng trên mobile: CHẤP NHẬN

## Thay đổi ngoài plan (2026-09-23, dùng mid-implementation)

- Teacher account: email dropdown trigger; logout vào menu
- Aside p-0, nav items w-full (sửa reviewer H1)
- Logo thật public/logo-header.png, transparent bg; Montserrat 800 dropped
- Main full-width: xoá mx-auto max-w-* ở shell pages
- New page-header.tsx: shared component (edit-exam, results, practice pages)
- Radius: --radius 0.625rem; button/card rounded-md = 8px
- Inner <main> → <div> ở 3 practice session files (a11y nested landmarks)
- PageHeader cũng áp cho exam-attempts, import-exam, student-practice, dictation; edit-exam.tsx còn 200 dòng

## Phases

| # | Phase | Trạng thái | Effort | Phụ thuộc |
|---|-------|-----------|--------|-----------|
| 01 | [Thang cỡ chữ](phase-01-thang-co-chu.md) | ✅ hoàn thành | 4h | — |
| 02 | [Dark/light mode](phase-02-dark-light-mode.md) | ✅ hoàn thành | 3h | 01 |
| 03 | [Khung trang chung GV + HS](phase-03-khung-trang-chung-gv-hs.md) | ✅ hoàn thành | 4h | 02 |

**Các commit:** `ec9033d` (01) · `97041ba` (02) · `413931c` (03).
**Đôi chứng thi:** npm run build/lint/verify:offline ✅ · tester ✅ · reviewer (DONE_WITH_CONCERNS, H1 sửa) ✅

## Đường lùi

Mỗi phase ≥ 1 commit riêng (conventional, không trailer AI — CLAUDE.md §11). Revert ngược thứ tự
3 → 2 → 1. Revert 02 trước 03 = `theme-toggle` import gãy → lỗi build (ồn, không im lặng).

## Đo lường thành công

1. `npm run build` + `npm run lint` + `npm run verify:offline` xanh sau MỖI phase.
2. `verify:exam-theme-isolation` xanh; 2 script mới `verify:dark-mode-isolation` (02) + `verify:breadcrumbs` (03) xanh.
3. `grep -rn "text-lg\|text-\[11px\]" src --include='*.tsx'` = 0 (trừ ngoại lệ ghi trong phase 01).
4. `/t/:token` chụp trước/sau: chỉ tiêu đề đổi; bật dark ở `/practice` rồi vào `/t/:token` → vẫn sáng.
5. 375px: không cuộn ngang ở mọi route trong shell; sidebar là drawer.
6. `git diff --stat main -- supabase/ src/features/exam/*.ts src/features/exam/use-*` = rỗng.
