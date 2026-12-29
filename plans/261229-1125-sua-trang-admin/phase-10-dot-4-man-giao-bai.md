# Phase 10: Đợt 4, màn giao bài và trang chủ học viên

## Context Links
- [phase 9](./phase-09-dot-4-du-lieu-giao-bai.md) · `src/features/home/student-home-api.ts`, `src/routes/teacher/class-detail.tsx`, `src/routes/practice-exam-setup.tsx`
- Bằng chứng: [tester](../reports/tester-261229-dot-4-giao-bai.md) · [reviewer lần 1](../reports/reviewer-261229-dot-4-giao-bai.md)

## Overview
- Ưu tiên: P2 · Trạng thái: Xong (2026-12-29), đã commit trên nhánh `feat/sua-trang-admin-dot-4`, chưa deploy
- Giao bài, theo dõi, và mục "Bài được giao" của học viên; khép plan.

## Key Insights
- `student-home-api.ts` coi trường mới là tuỳ chọn: làm giống vậy để function cũ và mới đều chạy.
- Mở thẳng `/do` sẽ chạy đồng hồ 120 phút ngay. Bài giao cả đề phải dẫn tới trang đề, không tự bắt đầu.
- Phần học viên không được dùng TanStack Query.

## Requirements
- Tab "Bài giao" trong lớp: danh sách, tạo, sửa hạn, xoá; mở một bài thấy từng em Đúng hạn / Trễ / Chưa làm.
- `/admin/assignments`: mọi bài giao, lọc lớp và trạng thái; thêm mục menu trong nhóm Người học.
- Trang chủ học viên: "Bài được giao", bài gần hạn trước, có nhãn quá hạn. Không có bài thì ẩn cả mục.
- Link: cả đề → `/practice/:examId`; theo Part → `/practice/:examId/setup?parts=…`; sổ → trang sổ trong `/vocab/books`.

## Architecture
- Form giao: loại → đề/sổ (tìm được) → Part hoặc số từ (1 tới số từ của sổ) → hạn. Chọn ngày = 23:59:59 giờ máy người giao (`assignment-status.ts`); hiện lại đầy đủ ngày giờ.
- Dòng nhắc trong form: "Chỉ tính lượt Thi thử nộp sau khi giao, một lượt phải đủ các Part đã chọn." (`assignment-parts-field.tsx`).
- Màn chuẩn bị theo Part nhắc học viên chọn Thi thử; link trên mở đúng luồng đó.
- Xoá bài giao có xác nhận, nói rõ lượt làm của học viên vẫn còn (`assignment-row-dialogs.tsx`).
- Trang chủ dùng state React như các mục khác; trang chủ học viên không dùng TanStack Query.

## Related Code Files
- Tạo: `src/features/teacher/assignments/` (`use-assignments.ts`, `assignments-table.tsx`, `assignments-panel.tsx`, `assignment-form-dialog.tsx`, `assignment-target-picker.tsx`, `assignment-progress-dialog.tsx`, `assignment-row-dialogs.tsx`, `assignment-status.ts`, cùng các field và select phụ), `src/routes/admin/assignments.tsx`, `src/features/home/components/home-assignments.tsx`
- Sửa: `class-detail.tsx` (tab 3 "Bài giao"), `staff-app.tsx`, `admin-shell.tsx`, `admin-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`, `student-home-api.ts`, `home-types.ts`, `student-home.tsx`, `student-home/index.ts`, `docs/deployment.md`, `CLAUDE.md`
- Xoá: không

## Implementation Steps
1. Hook, bảng, form, hộp thoại theo dõi; gắn vào tab lớp trước, trang admin sau.
2. Lỗi `has_assignments`: hiện tên lớp đang được giao.
3. Mục "Bài được giao" ở trang chủ học viên.
4. `CLAUDE.md`: §1 (có bài giao có hạn nhưng không khoá, không phải kỳ thi), §4 (bảng `assignments`, quy tắc hoàn thành), §8 (bài giao không phải cổng đọc đề), §2 NEVER #5 (route mới). Đã làm; §8 ghi bài giao RPC không trả nội dung đề.
5. Mục deploy: `db push` → `student-home delete-exam vocab-books` → Vercel → smoke bằng một lớp thử. Đã viết vào `docs/deployment.md`; CHƯA chạy.
6. Thử trọn luồng trên local: giáo viên giao → học viên thấy, nộp → giáo viên thấy Đúng hạn; lặp lại với quá hạn, sổ từ, đề ẩn. Đã làm trên trình duyệt (báo cáo chủ dự án).
7. `verify:all` (82/82 với build và eslint), `verify:student-bundle` pass; review lần 1 8/10 REWORK; review lần 2 SEALED 9/10.

## Todo List
- [x] Tab và trang giao bài: tab "Bài giao" trong lớp, `/admin/assignments` có mục menu; trình duyệt đạt.
- [x] Theo dõi từng em: `assignment-progress-dialog.tsx`; trình duyệt thấy trạng thái Đúng hạn và Trễ.
- [x] Trang chủ học viên: `home-assignments.tsx`, ẩn khi rỗng; trình duyệt đạt.
- [x] Lỗi xoá đề/sổ: server trả message có tên lớp; UI hiện qua `unwrapFunctionResponse`. Trình duyệt đạt với sổ; với đề chỉ kiểm qua HTTP (`verify-delete-exam`) và đường UI chung.
- [x] CLAUDE.md, runbook deploy, kiểm thử, review (lần 2 SEALED 9/10)
- [ ] Deploy và smoke một lớp thử (chủ dự án)

## Success Criteria
- [x] Giao một bài cho lớp trong một hộp thoại; học viên nộp xong, tải lại trang chủ thấy trạng thái mới (trình duyệt, báo cáo chủ dự án, không có file bằng chứng).
- [x] Bài giao cả đề không tự khởi động đồng hồ: link trang chủ trỏ `/practice/:examId`, không `/do` (`home-assignments.tsx`).

## Chưa chứng minh
- Deploy và smoke prod: chưa làm, chỉ có runbook.
- Giao diện xoá đề trên trình duyệt: chưa kiểm riêng.

## Risk Assessment
- Học viên làm ở chế độ Luyện tập rồi thắc mắc chưa xong: câu nhắc ở mục Bài được giao ghi rõ "Thi thử".
- Múi giờ: lưu `timestamptz`, hiện theo giờ máy.
- Không thêm guard `(data ?? [])` ở `home-assignments.ts` như reviewer gợi ý: RPC trả tập hàng nên không có hàng thì `data` là `[]`, còn lỗi thì đã xử lý.

## Security Considerations
- Giáo viên chỉ thấy tên đề/sổ đang hiện, không thêm đường đọc nội dung nào.

## Next Steps
- Chủ dự án deploy theo `docs/deployment.md`.
- Hết plan sau khi smoke prod. Nhắc bài sắp hạn qua email: chưa làm, chờ nhu cầu thật.
