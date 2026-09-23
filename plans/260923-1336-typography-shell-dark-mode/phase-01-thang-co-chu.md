# Phase 01 — Thang cỡ chữ

## Context Links

- [plan.md](plan.md) · [brainstorm §1](../reports/brainstorm-260923-1330-typography-shell-dark-mode.md)
- Quyết định cũ bị đảo có chủ đích: [phase-06 sàn 14px](../260820-2236-luyen-tap-dashboard-lich-su/phase-06-nang-san-co-chu-14px.md)
- Đóng bao `/t/:token` (21 file): `EXAM_CLOSURE_TSX_FILES` trong `scripts/verify-exam-theme-isolation.ts`

## Overview

- **Priority:** P2 · **Status:** ✅ hoàn thành · **Effort:** 4h · **Commit:** ec9033d
- Body 14px, tiêu đề trang/dialog/card 20px bold, note/badge/meta 12px (có duyệt), màn thi base 16px.
- **Không đụng nav của 2 shell** — phase 03 viết lại nav (menu 16px bold làm ở đó).

## Key Insights

1. `body` chưa đặt cỡ → 16px mặc định. Đặt `text-sm` ở `body` làm MỌI chữ không có class tụt 16→14,
   kể cả **nội dung câu hỏi trong `/practice`** (render qua `question-group`/`passage-panel` dùng chung).
2. Màn thi giữ base 16px bằng **thuộc tính thừa kế trên `.theme-exam-neutral`**: `display: contents`
   vẫn truyền `font-size`/`line-height` xuống con. Không cần sửa `app.tsx` (phép kiểm #4 của guard đọc
   JSX quanh `/t/:token` — đừng chạm). Phép kiểm #2/#3 chỉ đếm custom property `--*` → thêm
   `font-size` không làm lệch snapshot (implementer xác nhận bằng cách chạy guard).
3. Không có `text-xs` nào trong `src/` (đã bị nâng ở T8). 12px phải chọn tay — thay cơ học là lặp lại
   đúng lỗi phase-06 theo chiều ngược.
4. `text-lg` còn ở 25 file; không phải tất cả là tiêu đề: `practice-exam-section.tsx:22` là SỐ thống kê
   → giữ (ngoại lệ "số lớn"). Timer `font-mono text-xl/2xl` ở `exam-header`, `listening-header`,
   `practice-session:127`, `practice-two-phase-session:144` → giữ. `score-summary` 3xl/5xl,
   `practice-review` 2xl (số điểm) → giữ.
5. `Input`/`Textarea` đang `text-base md:text-sm` → mobile 16px, desktop 14px. Đúng yêu cầu chống
   iOS zoom — **giữ nguyên**.
6. `CardTitle` (`ui/card.tsx`) là MỘT chỗ cho mọi card title → đổi base ở đây (DRY), chỉ 2 file dùng.
   `Badge` (`ui/badge.tsx`, 15 file dùng, KHÔNG thuộc đóng bao thi) → đổi base `text-sm`→`text-xs` một chỗ.

## Requirements

- Functional: đúng bảng brainstorm §1. Không token cỡ chữ mới; chỉ thang Tailwind sẵn. `text-[11px]` → `text-xs`.
- Non-functional: `/t/:token` chỉ đổi tiêu đề; không file nào > 200 dòng vì phase này.
- **Cổng duyệt:** danh sách ứng viên 12px phải được user duyệt TRƯỚC khi áp.

## Architecture

```
index.css  body { text-sm }  ──thừa kế──> toàn app = 14px
           .theme-exam-neutral { font-size: 1rem; line-height: 1.5rem } ──> /t/:token = 16px
ui/card.tsx CardTitle  = text-xl font-bold      ui/badge.tsx base = text-xs
page/dialog h1/h2      = text-xl font-bold      (thay text-lg font-semibold)
```

### Quyết định từng file dùng chung thi/luyện tập

| File | Quyết định | Lý do |
|---|---|---|
| `ui/button.tsx` | Không đổi | `text-sm` đã là 14px ở cả hai vùng |
| `answer-options`, `passage-panel`, `question-group` | Không đổi | Chữ không class → thừa kế theo vùng |
| `answer-review`, `review-group-card`, `review-navigator`, `review-question-card` | Không đổi mặc định; ứng viên 12px trong đó ghi cờ **(dùng chung)** trong danh sách duyệt | Đổi = đổi cả `/t/:token` result |
| `practice-session`, `practice-two-phase-session`, `practice-listening` (chỉ luyện tập) | Thêm `text-base` ở root — **CHỜ user xác nhận (Q1)** | Giữ nội dung câu hỏi 16px như màn thi thật |

### Map tiêu đề (`text-lg|text-xl font-semibold` → `text-xl font-bold`)

- GV h1: `routes/teacher/{exams,students,student-practice,import-exam,edit-exam,exam-attempts,results,practice-dashboard,scores,tools-pdf-cutter,login}.tsx`
- HS h1: `routes/{history,dictation(×2),join-exam}.tsx`, `features/practice/components/{practice-exam-detail,practice-attempt-detail-view,practice-review,identify-form,part-picker(h2)}.tsx`
- Dialog: `features/teacher/components/unlock-review-dialog.tsx:88`, `features/exam/components/submit-confirm.tsx`
- Đóng bao thi (20px bold được phép): `routes/take-exam.tsx` (×2), `features/result/result-view.tsx` (×2), `listening-start-screen.tsx:46`, `listening-intro.tsx:77` (đã xl → thêm bold)
- Khác: `app.tsx` (`ExamNotFound`), `components/error-boundary.tsx`
- Sub-heading `h2 text-sm font-semibold` (`import-exam` ×2, `exam-attempts:172`, `practice-dashboard` ×2): **không đổi**, ghi vào danh sách duyệt (Q2).

## Related Code Files

- Modify: `src/index.css`, `src/components/ui/card.tsx`, `src/components/ui/badge.tsx`, mọi file ở map tiêu đề,
  `src/features/practice/components/practice-score-trend-chart.tsx`, `src/features/teacher/components/{practice-top-wrong-chart,practice-weak-questions-chart}.tsx`,
  `src/components/practice-history-table.tsx` (`text-[11px]` → `text-xs`), các file ứng viên 12px đã duyệt
- Modify (ghi chú, không sửa lịch sử): `plans/260820-2236-luyen-tap-dashboard-lich-su/phase-06-nang-san-co-chu-14px.md` — thêm 1 đoạn "Đảo có chủ đích 2026-09-23, xem plan này"
- Create: `plans/260923-1336-typography-shell-dark-mode/typography-12px-candidates.md` (danh sách duyệt — input cho user, không phải report)
- Delete: không

## Implementation Steps

1. Chụp màn hình trước: `/teacher/exams`, `/teacher/exams/:id/edit`, `/practice`, `/t/:token` (Reading + màn kết quả).
2. `index.css`: `body` thêm `text-sm`; `.theme-exam-neutral` thêm `font-size: 1rem; line-height: 1.5rem;` + comment 1 dòng. Chạy `npm run verify:exam-theme-isolation`.
3. `card.tsx` CardTitle → `text-xl leading-none font-bold`; `badge.tsx` base `text-sm` → `text-xs`.
4. Áp map tiêu đề file-by-file (Edit từng chỗ, không sed toàn cục). `text-[11px]` → `text-xs` (4 chỗ).
5. Sinh danh sách ứng viên 12px: grep `text-muted-foreground` + `text-sm` cùng dòng, `role="status"`, `aria-live`,
   chú thích dưới input, meta (ngày giờ, "bỏ dở", đếm số), banner thông báo. Mỗi dòng: `file:line — trích — lý do — (dùng chung?)`.
   **DỪNG, gửi user duyệt.** Áp đúng những dòng được duyệt.
6. Thêm ghi chú đảo quyết định vào phase-06 cũ.
7. `npm run build && npm run lint && npm run verify:offline`. Chụp lại, so sánh.

## Todo List

- [x] Ảnh trước — bỏ qua, không chạy backend
- [x] `index.css` body + exam 16px, guard xanh
- [x] CardTitle + Badge base
- [x] Map tiêu đề (từng file)
- [x] `text-[11px]` → `text-xs`
- [x] Danh sách 12px → user duyệt → áp — duyệt 2026-09-23, áp 24 dòng (1–13,17,19,22,24,27–31,38–39), xem `typography-12px-candidates.md`
- [x] Ghi chú phase-06 cũ
- [x] build/lint/verify:offline — xanh; ảnh sau bỏ qua, không chạy backend

## Success Criteria

- `grep -rn "text-lg" src --include='*.tsx'` chỉ còn `practice-exam-section.tsx:22` (số); `text-\[11px\]` = 0.
- DevTools: `body` computed 14px; phần tử con trong `/t/:token` không class computed 16px.
- `/t/:token` ảnh trước/sau: khác biệt duy nhất là tiêu đề 20px bold.
- `git diff` đóng bao 21 file chỉ chạm dòng tiêu đề + dòng 12px đã duyệt có cờ (dùng chung).

## Risk Assessment

| Rủi ro | Khả năng | Tác động | Đối sách |
|---|---|---|---|
| Nội dung câu hỏi `/practice` tụt 14px, khó đọc | Cao | TB | Q1: `text-base` ở root session luyện tập |
| 12px áp tràn lan, chữ khó đọc trên mobile | TB | TB | Cổng duyệt danh sách, không thay cơ học |
| `font-size` trên `.theme-exam-neutral` làm guard lệch | Thấp | Cao | Chạy guard ngay bước 2; nếu lệch, cập nhật guard có giải thích, không đổi giá trị token |
| CardTitle 20px vỡ card nhỏ | Thấp | Thấp | Chỉ 2 file dùng, soát ảnh |

## Security Considerations

Không bề mặt bảo mật. Không đụng payload/Edge Function (NEVER #1–#4 không liên quan).

## Next Steps

Phase 02. Menu 16px bold → phase 03.
