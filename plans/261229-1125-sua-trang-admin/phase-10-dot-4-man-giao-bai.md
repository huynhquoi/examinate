# Phase 10: Đợt 4, màn giao bài và trang chủ học viên

## Context Links
- [phase 9](./phase-09-dot-4-du-lieu-giao-bai.md) · `src/features/home/student-home-api.ts`, `src/routes/teacher/class-detail.tsx`, `src/routes/practice-exam-setup.tsx`

## Overview
- Ưu tiên: P2 · Trạng thái: Pending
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
- Form giao: loại → đề/sổ (tìm được) → Part hoặc số từ (1 tới số từ của sổ) → hạn. Chọn ngày = 23:59:59 giờ máy người giao; hiện lại đầy đủ ngày giờ.
- Dòng nhắc trong form: "Chỉ tính lượt Thi thử nộp sau khi giao, một lượt phải đủ các Part đã chọn."
- Màn chuẩn bị theo Part nhắc học viên chọn Thi thử; link trên mở đúng luồng đó.
- Xoá bài giao có xác nhận, nói rõ lượt làm của học viên vẫn còn.
- Trang chủ dùng state React như các mục khác.

## Related Code Files
- Tạo: `src/features/teacher/assignments/` (`use-assignments.ts`, `assignments-table.tsx`, `assignment-form-dialog.tsx`, `assignment-target-picker.tsx`, `assignment-progress-dialog.tsx`, `assignment-status.ts`), `src/routes/admin/assignments.tsx`, `src/features/home/components/home-assignments.tsx`
- Sửa: `class-detail.tsx`, `staff-app.tsx`, `admin-shell.tsx`, `admin-breadcrumbs.ts`, `scripts/verify-breadcrumbs.ts`, `student-home-api.ts`, `home-types.ts`, trang chủ học viên, chỗ hiện lỗi xoá đề và xoá sổ, `docs/deployment.md`, `CLAUDE.md`
- Xoá: không

## Implementation Steps
1. Hook, bảng, form, hộp thoại theo dõi; gắn vào tab lớp trước, trang admin sau.
2. Lỗi `has_assignments`: hiện tên lớp đang được giao.
3. Mục "Bài được giao" ở trang chủ học viên.
4. `CLAUDE.md`: §1 (có bài giao có hạn nhưng không khoá, không phải kỳ thi), §4 (bảng `assignments`, quy tắc hoàn thành), §8 (bài giao không phải cổng đọc đề), §2 NEVER #5 (route mới).
5. Mục deploy: `db push` → `student-home delete-exam vocab-books` → Vercel → smoke bằng một lớp thử.
6. Thử trọn luồng trên local: giáo viên giao → học viên thấy, nộp → giáo viên thấy Đúng hạn; lặp lại với quá hạn, sổ từ, đề ẩn.
7. `verify:all`, `verify:student-bundle`, review; cập nhật trạng thái plan.

## Todo List
- [ ] Tab và trang giao bài
- [ ] Theo dõi từng em
- [ ] Trang chủ học viên
- [ ] Lỗi xoá đề/sổ
- [ ] CLAUDE.md, deploy, kiểm thử, review

## Success Criteria
- Giao một bài cho lớp trong một hộp thoại. Học viên nộp xong, tải lại trang chủ thấy trạng thái mới.
- Bài giao cả đề không tự khởi động đồng hồ.

## Risk Assessment
- Học viên làm ở chế độ Luyện tập rồi thắc mắc chưa xong: câu nhắc ở mục Bài được giao ghi rõ "Thi thử".
- Múi giờ: lưu `timestamptz`, hiện theo giờ máy.

## Security Considerations
- Giáo viên chỉ thấy tên đề/sổ đang hiện, không thêm đường đọc nội dung nào.

## Next Steps
- Hết plan. Nhắc bài sắp hạn qua email: chưa làm, chờ nhu cầu thật.
