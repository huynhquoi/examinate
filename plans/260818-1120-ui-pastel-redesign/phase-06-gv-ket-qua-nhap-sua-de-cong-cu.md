# Phase 06 — GV: kết quả, bảng điểm, nhập/sửa đề, công cụ

## Context Links

- [plan.md](plan.md) · [phase 01](phase-01-design-tokens-va-co-lap-exam.md) · **`design-usage.md`**
- [CLAUDE.md](../../CLAUDE.md) §3 (hằng số TOEIC), §5 (validator báo lỗi **kèm số dòng Excel**),
  §8 (`review_unlocked_at` per-attempt), §10 (`edit-exam?action=read` là **lối ra thứ hai** của
  `correct_answer`; cấu trúc đề khoá cứng; chấm lại ≠ `grade_attempt`)
- [plan sửa đề](../260805-0859-sua-de-da-nhap/plan.md) · [plan cắt PDF](../260807-2103-cong-cu-cat-pdf/plan.md)

## Overview

- **Priority:** P2 · **Status:** ⚪ chưa · **Effort:** XL (~6h) — 23 file, phase nặng nhất

Bốn cụm: kết quả/bảng điểm, nhập đề, sửa đề, công cụ. Nhiều bảng dữ liệu và nhiều trạng thái lỗi
nhất trong app.

## Key Insights

1. **Trang sửa đề là màn hình dày đặc nhất app** (`edit-exam.tsx` 205 dòng + 7 component, kẹp
   `max-w-[90vw]` chia hai cột như trang thi). Card lồng nhiều tầng ở đây sẽ thành hộp-trong-hộp.
   Quy tắc: **tối đa một tầng Card**; tầng trong dùng `border-t border-border` chia section.
2. **Thông báo lỗi validator phải giữ được số dòng Excel** (§5). `import-issue-list.tsx` là màn
   hình duy nhất biến một file .xlsx hỏng thành việc sửa được. Redesign được làm nó dễ đọc hơn;
   không được rút gọn hay gộp lỗi lại.
3. **Đây là phase duy nhất chạm màn hình có `correct_answer` trên tay** (`edit-exam` đọc qua
   `edit-exam?action=read`, `results` qua `get-result`). Chỉ trình bày — **không thêm nơi hiển thị
   mới**, không thêm cột, không thêm export.
4. **`pdf-cutter-panel.tsx` có tiêu chí kiểm rất đặc thù** (§10 bước 11): DevTools Network gần như
   trống. Thêm icon lucide **không** phát request (SVG inline trong JS bundle). Nhưng nếu redesign
   kéo vào bất kỳ ảnh/font/CDN nào thì tiêu chí đó vỡ — **cấm**.
5. **9 trong 10 `<table>` thô của app nằm ở phase này.** `Table` primitive trả công ở đây nhiều nhất.
6. **Không file nào của phase này nằm trong vùng đóng băng.** `results.tsx` hiển thị kết quả nhưng
   dùng bảng riêng của khu GV, không import `features/result/components/*` của `/t/:token`.
7. **`tape-cutter-panel.tsx` (6 class hardcode) và `import-media-panel.tsx` (5)** là hai file bẩn
   màu nhất phase — ưu tiên dọn sớm để có ví dụ mẫu cho các file còn lại.

## Requirements

**Functional:** mọi `<table>` dùng `Table` primitive; mọi `<textarea>` dùng `Textarea`; badge trạng
thái theo bảng ánh xạ nhất quán với phase 05; danh sách lỗi import giữ số dòng; trang sửa đề tối đa
một tầng Card.
**Non-functional:** không đổi hook/mutation/query key; không đổi validator; không đổi luồng chấm
lại; `pdf-cutter` giữ **zero network request**.

## Architecture

```
/teacher/exams/:id/results     results.tsx        → score-summary GV, xuất CSV
/teacher/scores                scores.tsx         → score-conversion-table · question-stats-table
/teacher/students/:id/practice student-practice   → practice-history-table · practice-weak-questions-table
                                                  · score-table
/teacher/exams/new             import-exam.tsx    → import-issue-list · import-summary-table
                                                  · import-media-panel · tape-cutter-panel
/teacher/exams/:id/edit        edit-exam.tsx      → published-lock-banner · edit-navigator
                                                  · group-edit-card → group-media-panel
                                                                    → group-passages-panel
                                                  · question-edit-card · regrade-prompt
/teacher/tools/pdf-cutter      tools-pdf-cutter   → pdf-cutter-panel   (client-side thuần)
```

## Related Code Files

**Sửa (23, sở hữu độc quyền):**

| Cụm | File |
|---|---|
| Kết quả / điểm | `routes/teacher/{results, scores, student-practice}.tsx` · `features/teacher/components/{score-table, question-stats-table, practice-history-table, practice-weak-questions-table}.tsx` · `features/teacher/scores/score-conversion-table.tsx` |
| Nhập đề | `routes/teacher/import-exam.tsx` · `features/teacher/import/components/{import-issue-list, import-summary-table, import-media-panel, tape-cutter-panel}.tsx` |
| Sửa đề | `routes/teacher/edit-exam.tsx` · `features/teacher/edit/components/{published-lock-banner, edit-navigator, group-edit-card, group-media-panel, group-passages-panel, question-edit-card, regrade-prompt}.tsx` |
| Công cụ | `routes/teacher/tools-pdf-cutter.tsx` · `features/teacher/tools/pdf-cutter/pdf-cutter-panel.tsx` |

**KHÔNG sửa (phase 05):** `teacher-shell`, `exams`, `students`, `exam-attempts`, và mọi thứ trong
`features/teacher/components/` **không** nằm ở bảng trên.

## Implementation Steps

1. **Dọn hai file bẩn nhất trước** làm mẫu: `tape-cutter-panel.tsx` (6 class) và
   `import-media-panel.tsx` (5) → token. Ghi lại công thức đã dùng, áp cho phần còn lại.
2. Nhập đề: `import-exam.tsx` chia 3 bước rõ (chọn file → đối chiếu → ghi) bằng section có tiêu đề
   + icon (`Upload`, `ListChecks`, `Database`). `import-issue-list.tsx` → mỗi lỗi một hàng có
   `Badge` số dòng Excel + icon `AlertCircle`; **giữ nguyên nội dung và số lượng lỗi**.
   `import-summary-table.tsx` → `Table`, badge khớp/lệch so với hằng số §3.
3. Sửa đề: `published-lock-banner.tsx` → Card cảnh báo `destructive`-nhạt + icon `Lock`, giữ nguyên
   thông điệp. `edit-navigator.tsx` (8 class hardcode) → bảng ánh xạ trạng thái câu → variant, dọn
   sạch. `group-edit-card.tsx` (3) / `question-edit-card.tsx` (4) → **một tầng Card**, section chia
   bằng `border-t`. `group-media-panel` / `group-passages-panel` → `Input`/`Textarea`/`Button`.
   `regrade-prompt.tsx` (2) → Card hành động, giữ nguyên câu giải thích "điểm không đổi tới khi bấm
   chấm lại" (§10).
4. Kết quả/điểm: 5 bảng → `Table` primitive, header dính (`sticky top-0` trong `overflow-x-auto`),
   badge điểm dùng `--success-soft` / `--accent-pink-soft` theo ngưỡng nếu đã có ngưỡng; **không bịa
   ngưỡng mới**. Dọn hardcode ở `score-table` (3), `scores.tsx` (2), `results.tsx`, `exam-attempts`
   thuộc phase 05 — bỏ qua.
5. Công cụ: `pdf-cutter-panel.tsx` (3 class) → Card + `Input` số trang + `Button` + icon `Scissors`.
   **Không thêm ảnh, font, hay bất kỳ tài nguyên ngoài nào.**
6. `npm run typecheck && lint && build`.
7. `npm run verify:exam-validator && verify:import-exam-web && verify:edit-exam &&
   verify:edit-dirty-state && verify:pdf-cutter && verify:score-conversion-page && verify:results-csv`.
8. Chạy mắt: nhập một đề hỏng (xem số dòng lỗi), mở sửa một đề đang mở (khoá) và một đề đã đóng,
   cắt một khoảng PDF thật với DevTools Network mở.

## Todo List

- [ ] Dọn `tape-cutter-panel` + `import-media-panel` làm mẫu công thức
- [ ] `import-exam` 3 bước + `import-issue-list` giữ số dòng + `import-summary-table` → `Table`
- [ ] `published-lock-banner` + `regrade-prompt` — giữ nguyên thông điệp
- [ ] `edit-navigator` — bảng ánh xạ trạng thái, dọn 8 class
- [ ] `group-edit-card` / `question-edit-card` — **một tầng Card**
- [ ] `group-media-panel` / `group-passages-panel` → `Input`/`Textarea`
- [ ] `edit-exam.tsx` — giữ `max-w-[90vw]` hai cột
- [ ] 5 bảng kết quả/điểm → `Table` + header dính
- [ ] `pdf-cutter-panel` — không thêm tài nguyên ngoài
- [ ] typecheck/lint/build + 7 suite verify ở bước 7
- [ ] Chạy mắt 4 ca ở bước 8

## Success Criteria

- `git status` chỉ báo đúng 23 file trên.
- `grep -rE "(bg|text|border)-(emerald|amber|slate|gray|zinc|green|red)-[0-9]"` trên 23 file → **rỗng**.
- `grep -c "<table" ` trên 23 file → 0 (đã sang `Table` primitive).
- Nhập một file .xlsx sai → **vẫn báo đúng số lỗi và đúng số dòng Excel** như trước redesign.
- Mở `/teacher/exams/:id/edit` của đề **đang mở thi** → vẫn bị khoá, banner vẫn đọc được.
- Cắt PDF với DevTools Network mở → chỉ 2 request `.woff2` cùng nguồn gốc app (§10 bước 11).
- 7 suite ở bước 7 xanh.

## Risk Assessment

| Rủi ro | KN | TĐ | Đối sách |
|---|---|---|---|
| `import-issue-list` gộp/rút gọn lỗi cho "gọn" → mất số dòng Excel | Trung bình | **Cao** — mất đường sửa đề hỏng (§5) | Bước 2 + Success Criteria đối chiếu số lỗi |
| Card lồng nhiều tầng ở trang sửa đề → hộp-trong-hộp, mất mật độ | **Cao** | Trung bình | Quy tắc "tối đa một tầng Card" (Key Insight 1) |
| Kéo tài nguyên ngoài vào `pdf-cutter` → vỡ tiêu chí "Network gần như trống" | Thấp | Cao | Bước 5 + kiểm bằng DevTools ở bước 8 |
| `edit-exam.tsx` mất `max-w-[90vw]` khi "chuẩn hoá bề rộng" → hai cột sập | Trung bình | Trung bình | Ghi ở todo; `teacher-shell` cố ý không kẹp bề rộng (đọc comment trong file) |
| Thêm cột/export mới ở màn kết quả "cho tiện" → lộ `correct_answer` rộng hơn | Thấp | **Rất cao** (NEVER #1) | Key Insight 3 + §Security |
| Phase quá lớn, làm nửa chừng rồi bỏ | Trung bình | Trung bình | 4 cụm độc lập; commit theo từng cụm |

## Security Considerations

- **`edit-exam?action=read` là lối ra thứ hai của `correct_answer`, gác bằng quyền sở hữu đề**
  (`exams.created_by = auth.uid()`). Phase này **chỉ trình bày** dữ liệu đã về client — không sửa
  `_shared/exam-payload.ts`, không viết `select` mới, không thêm màn hình nào hiển thị đáp án ngoài
  các màn đã có.
- **`review_unlocked_at` là per-attempt** (§8). Không thêm nút "mở review cho cả đề" ở phase này —
  cờ per-exam là cái bẫy đã bị loại có chủ đích.
- **Chấm lại dùng `regrade_exam_answers`, không phải `grade_attempt`** (§10). Không đổi nút, không
  đổi endpoint, không đổi thông điệp giải thích.
- `pdf-cutter` xử lý sách có bản quyền hoàn toàn trong RAM tab (§12). Bất kỳ request nào rời máy là
  hồi quy bảo mật, không phải chuyện hiệu năng.

## Next Steps

Nạp kết quả vào phase 07.
